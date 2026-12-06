import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import {
  dateKey,
  getPuzzleForDate,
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

api.get('/init', async (c) => {
  const day = dateKey(new Date());
  const puzzle = getPuzzleForDate();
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
  const k = keys(dateKey(new Date()));
  await redis.set(k.start(user), String(Date.now()), {
    expiration: new Date(Date.now() + TTL_SECONDS * 1000),
  });
  return c.json<StartResponse>({ type: 'start', recorded: true });
});

api.post('/submit', async (c) => {
  const day = dateKey(new Date());
  const puzzle = getPuzzleForDate();
  const user = await currentUser();
  const k = keys(day);
  try {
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
          Math.max(0, Math.round((Date.now() - Number(startedRaw)) / 1000))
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

    const score = encodeScore(rotations, seconds);
    const previous = await redis.zScore(k.leaderboard, user);
    const isNewBest = previous === undefined || score < previous;
    if (isNewBest) {
      await redis.zAdd(k.leaderboard, { member: user, score });
      await redis.expire(k.leaderboard, TTL_SECONDS);
    }

    let hasSparked = (await redis.get(k.spark(user))) === '1';
    if (!hasSparked) {
      await redis.set(k.spark(user), '1', {
        expiration: new Date(Date.now() + TTL_SECONDS * 1000),
      });
      await redis.incrBy(k.constellation, 1);
      await redis.expire(k.constellation, TTL_SECONDS);
      hasSparked = true;
    }

    const streakState = bumpStreak(
      parseStreak(await redis.get(streakKey(user))),
      day
    );
    await redis.set(streakKey(user), JSON.stringify(streakState));
    const hasShared = (await redis.get(k.shared(user))) === '1';
    const constellation = Number((await redis.get(k.constellation)) ?? 0);
    const board = await readLeaderboard(day, user);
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
  const day = dateKey(new Date());
  const puzzle = getPuzzleForDate();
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
    if ((await redis.get(k.shared(user))) === '1') {
      return fail('You already shared your result today.', 409);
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
      expiration: new Date(Date.now() + TTL_SECONDS * 1000),
    });
    return c.json<ShareResponse>({ type: 'share', posted: true });
  } catch (error) {
    console.error('Signal Bloom share error', error);
    return fail('Could not post your result. Please try again.', 500);
  }
});
