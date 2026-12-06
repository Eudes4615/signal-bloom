import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import { context, reddit, redis } from '@devvit/web/server';
import {
  dateKey,
  dailyReference,
  isPlausibleRotations,
  parRotations,
  tracePuzzle,
  type Orientations,
  type Puzzle,
} from '../../shared/puzzle';
import { resultComment } from '../../shared/result';
import { activeStreak, bumpStreak, parseStreak } from '../../shared/streak';
import type {
  ErrorResponse,
  InitResponse,
  LeaderboardEntry,
  ShareResponse,
  StartResponse,
  SubmitResponse,
} from '../../shared/api';

export const api = new Hono();

const TTL_SECONDS = 60 * 60 * 24 * 30;
const MAX_SECONDS = 9_999;
const SCORE_BASE = 10_000;

const keys = (day: string) => ({
  leaderboard: `signal-bloom:lb:${day}`,
  constellation: `signal-bloom:constellation:${day}`,
  spark: (user: string) => `signal-bloom:spark:${day}:${user}`,
  start: (user: string) => `signal-bloom:start:${day}:${user}`,
  shared: (user: string) => `signal-bloom:shared:${day}:${user}`,
});

const streakKey = (user: string) => `signal-bloom:streak:${user}`;

const readStreak = async (user: string | null, day: string) => {
  if (!user) return { current: 0, best: 0 };
  const active = activeStreak(
    parseStreak(await redis.get(streakKey(user))),
    day
  );
  return { current: active.current, best: active.best };
};

/** Score unique, plus petit = meilleur : les rotations d'abord, puis le temps mesuré par le serveur. */
const encodeScore = (rotations: number, seconds: number) =>
  rotations * SCORE_BASE + Math.min(seconds, MAX_SECONDS);
const decodeScore = (score: number) => ({
  rotations: Math.floor(score / SCORE_BASE),
  seconds: score % SCORE_BASE,
});

const currentUser = async (): Promise<string | null> =>
  (await reddit.getCurrentUsername()) ?? null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Lit et valide le corps d'une soumission, sans rien supposer du client. */
const parseSubmission = (
  body: unknown,
  puzzle: Puzzle
): { orientations: Orientations; rotations: number } | null => {
  if (!isRecord(body) || !isRecord(body['orientations'])) return null;
  const rotations = body['rotations'];
  if (
    typeof rotations !== 'number' ||
    !Number.isInteger(rotations) ||
    rotations < 0 ||
    rotations > 999
  )
    return null;
  const raw = body['orientations'];
  const orientations: Orientations = {};
  for (const index of puzzle.mirrorIndices) {
    const value = raw[String(index)];
    if (value !== 0 && value !== 1) return null;
    orientations[index] = value;
  }
  return { orientations, rotations };
};

const readLeaderboard = async (day: string, user: string | null) => {
  const k = keys(day);
  const [top, players, myScore, myRank] = await Promise.all([
    redis.zRange(k.leaderboard, 0, 9, { by: 'rank' }),
    redis.zCard(k.leaderboard),
    user ? redis.zScore(k.leaderboard, user) : Promise.resolve(undefined),
    user ? redis.zRank(k.leaderboard, user) : Promise.resolve(undefined),
  ]);
  const leaderboard: LeaderboardEntry[] = top.map((entry, position) => ({
    rank: position + 1,
    username: entry.member,
    ...decodeScore(entry.score),
  }));
  return {
    leaderboard,
    players,
    best: myScore === undefined ? null : decodeScore(myScore),
    rank: myRank === undefined ? null : myRank + 1,
  };
};

const updateBestScore = async (
  leaderboardKey: string,
  user: string,
  score: number
): Promise<boolean> => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const transaction = await redis.watch(leaderboardKey);
    const previous = await redis.zScore(leaderboardKey, user);
    if (previous !== undefined && score >= previous) {
      await transaction.unwatch();
      return false;
    }
    await transaction.multi();
    await transaction.zAdd(leaderboardKey, { member: user, score });
    await transaction.expire(leaderboardKey, TTL_SECONDS);
    const result = await transaction.exec();
    if (result.length === 2) return true;
  }
  throw new Error('Leaderboard update conflicted too many times.');
};

const addSparkOnce = async (
  sparkKey: string,
  constellationKey: string,
  expiresAt: Date
): Promise<boolean> => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const transaction = await redis.watch(sparkKey);
    if ((await redis.get(sparkKey)) === '1') {
      await transaction.unwatch();
      return true;
    }
    await transaction.multi();
    await transaction.set(sparkKey, '1', { expiration: expiresAt });
    await transaction.incrBy(constellationKey, 1);
    await transaction.expire(constellationKey, TTL_SECONDS);
    const result = await transaction.exec();
    if (result.length === 3) return true;
  }
  throw new Error('Spark update conflicted too many times.');
};

const updateStreakOnce = async (user: string, day: string) => {
  const key = streakKey(user);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const transaction = await redis.watch(key);
    const previous = parseStreak(await redis.get(key));
    if (previous.last >= day) {
      await transaction.unwatch();
      return previous;
    }
    const updated = bumpStreak(previous, day);
    await transaction.multi();
    await transaction.set(key, JSON.stringify(updated));
    const result = await transaction.exec();
    if (result.length === 1) return updated;
  }
  throw new Error('Streak update conflicted too many times.');
};

api.get('/init', async (c) => {
  const { dateKey: day, puzzle } = dailyReference(new Date());
  const user = await currentUser();
  const k = keys(day);
  const [constellation, sparked, shared, streak, board] = await Promise.all([
    redis.get(k.constellation),
    user ? redis.get(k.spark(user)) : Promise.resolve(undefined),
    user ? redis.get(k.shared(user)) : Promise.resolve(undefined),
    readStreak(user, day),
    readLeaderboard(day, user),
  ]);
  return c.json<InitResponse>({
    type: 'init',
    dateKey: day,
    puzzleId: puzzle.id,
    username: user,
    constellation: constellation ? Number(constellation) : 0,
    hasSparked: sparked === '1',
    hasShared: shared === '1',
    streak,
    ...board,
  });
});

/** Le chronomètre officiel démarre au premier miroir touché : c'est le serveur qui mesure. */
api.post('/start', async (c) => {
  const user = await currentUser();
  if (!user) return c.json<StartResponse>({ type: 'start', recorded: false });
  const now = new Date();
  const k = keys(dateKey(now));
  await redis.set(k.start(user), String(now.getTime()), {
    nx: true,
    expiration: new Date(now.getTime() + TTL_SECONDS * 1000),
  });
  return c.json<StartResponse>({ type: 'start', recorded: true });
});

api.post('/submit', async (c) => {
  const now = new Date();
  let { dateKey: day, puzzle } = dailyReference(now);
  const user = await currentUser();
  let k = keys(day);
  try {
    // Une tentative commencée juste avant minuit garde son puzzle jusqu'à la
    // limite du chrono; les nouvelles parties utilisent déjà la nouvelle date.
    if (user && (await redis.get(k.start(user))) === undefined) {
      const previousDay = dailyReference(new Date(now.getTime() - 86_400_000));
      const previousKeys = keys(previousDay.dateKey);
      const previousStart = await redis.get(previousKeys.start(user));
      const previousStartMs = Number(previousStart);
      if (
        previousStart &&
        Number.isFinite(previousStartMs) &&
        now.getTime() - previousStartMs >= 0 &&
        now.getTime() - previousStartMs <= MAX_SECONDS * 1000
      ) {
        day = previousDay.dateKey;
        puzzle = previousDay.puzzle;
        k = previousKeys;
      }
    }
    const parsed = parseSubmission(await c.req.json(), puzzle);
    if (!parsed)
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Invalid game data.' },
        400
      );
    const { orientations, rotations } = parsed;

    if (!tracePuzzle(puzzle, orientations).solved) {
      return c.json<ErrorResponse>(
        {
          status: 'error',
          message: 'The server does not validate this route.',
        },
        400
      );
    }
    if (!isPlausibleRotations(puzzle, orientations, rotations)) {
      return c.json<ErrorResponse>(
        {
          status: 'error',
          message: 'Rotation count is inconsistent with this grid.',
        },
        400
      );
    }

    const par = parRotations(puzzle);
    const startedRaw = user ? await redis.get(k.start(user)) : undefined;
    const seconds = startedRaw
      ? Math.min(
          MAX_SECONDS,
          Math.max(0, Math.round((now.getTime() - Number(startedRaw)) / 1000))
        )
      : MAX_SECONDS;

    if (!user) {
      const board = await readLeaderboard(day, null);
      const constellation = Number((await redis.get(k.constellation)) ?? 0);
      return c.json<SubmitResponse>({
        type: 'submit',
        solved: true,
        recorded: false,
        rotations,
        seconds,
        par,
        isNewBest: false,
        constellation,
        hasSparked: false,
        hasShared: false,
        streak: { current: 0, best: 0 },
        ...board,
        message: 'Nice one! Log in to Reddit to save your score.',
      });
    }
    if (!startedRaw) {
      return c.json<ErrorResponse>(
        {
          status: 'error',
          message:
            'No active timed attempt. Start a new attempt before submitting.',
        },
        409
      );
    }

    const score = encodeScore(rotations, seconds);
    const isNewBest = await updateBestScore(k.leaderboard, user, score);

    const hasSparked = await addSparkOnce(
      k.spark(user),
      k.constellation,
      new Date(now.getTime() + TTL_SECONDS * 1000)
    );

    const streakState = await updateStreakOnce(user, day);
    const hasShared = (await redis.get(k.shared(user))) === '1';
    const constellation = Number((await redis.get(k.constellation)) ?? 0);
    const board = await readLeaderboard(day, user);
    await redis.del(k.start(user));
    return c.json<SubmitResponse>({
      type: 'submit',
      solved: true,
      recorded: true,
      rotations,
      seconds,
      par,
      isNewBest,
      constellation,
      hasSparked,
      hasShared,
      streak: { current: streakState.current, best: streakState.best },
      ...board,
      message: isNewBest
        ? 'Signal confirmed. New best result for today.'
        : 'Signal confirmed. Your best result for today is unchanged.',
    });
  } catch (error) {
    console.error('Signal Bloom submit error', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'Server error. Please try again in a moment.',
      },
      500
    );
  }
});

/** Publie le résultat du joueur en commentaire du post (une fois par jour). */
api.post('/share', async (c) => {
  const now = new Date();
  const { dateKey: day, puzzle } = dailyReference(now);
  const user = await currentUser();
  const k = keys(day);
  const fail = (message: string, status: 400 | 409 | 500) =>
    c.json<ErrorResponse>({ status: 'error', message }, status);
  try {
    if (!user) return fail('Log in to Reddit to share your result.', 400);
    const postId = context.postId;
    if (!postId) return fail('Open this from a Signal Bloom post.', 400);
    const score = await redis.zScore(k.leaderboard, user);
    if (score === undefined) return fail('Solve today’s grid first.', 400);
    const claimToken = `pending:${randomUUID()}`;
    await redis.set(k.shared(user), claimToken, {
      nx: true,
      expiration: new Date(now.getTime() + TTL_SECONDS * 1000),
    });
    if ((await redis.get(k.shared(user))) !== claimToken) {
      return fail(
        'A share is already being processed or was already posted today.',
        409
      );
    }
    const best = decodeScore(score);
    const streak = await readStreak(user, day);
    await reddit.submitComment({
      id: postId,
      text: resultComment({
        username: user,
        label: puzzle.label,
        rotations: best.rotations,
        seconds: best.seconds,
        par: parRotations(puzzle),
        streak: streak.current,
      }),
      runAs: 'APP',
    });
    await redis.set(k.shared(user), '1', {
      expiration: new Date(now.getTime() + TTL_SECONDS * 1000),
    });
    return c.json<ShareResponse>({ type: 'share', posted: true });
  } catch (error) {
    console.error('Signal Bloom share error', error);
    return fail(
      'The share could not be confirmed. Check the comments before trying again.',
      500
    );
  }
});
