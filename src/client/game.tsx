import './index.css';

import { showToast } from '@devvit/web/client';
import {
  StrictMode,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createRoot } from 'react-dom/client';
import type {
  InitResponse,
  ShareResponse,
  StreakInfo,
  LeaderboardEntry,
  StartResponse,
  SubmitResponse,
} from '../shared/api';
import {
  getPuzzleById,
  getPuzzleForDate,
  PINNED_PUZZLE_NUMBER,
  tracePuzzle,
  type Orientation,
  type Orientations,
  type Puzzle,
  type TraceResult,
} from '../shared/puzzle';

type GameState = 'playing' | 'running' | 'won' | 'stopped';
type Tab = 'jeu' | 'classement' | 'profil';

const api = async <T,>(path: string, options?: RequestInit): Promise<T> => {
  const response = await fetch(`/api/${path}`, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    let message = 'The signal is not responding. Please try again in a moment.';
    try {
      const body = await response.json();
      if (typeof body?.message === 'string') message = body.message;
    } catch {
      // réponse sans contenu lisible : on garde le message par défaut
    }
    throw new Error(message);
  }
  return response.json();
};

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`.padStart(
    5,
    '0'
  );

const TabGlyph = ({ tab }: { tab: Tab }) => {
  if (tab === 'jeu')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
        <path d="M7 7h.01M17 17h.01" />
      </svg>
    );
  if (tab === 'classement')
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20h16M5 15h4v5H5zM10 10h4v10h-4zM15 5h4v15h-4z" />
        <path d="m12 3 1 2.1 2.3.3-1.7 1.6.4 2.3L12 8.2 10 9.3l.4-2.3-1.7-1.6 2.3-.3L12 3Z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c.6-3.4 3.2-5.2 7-5.2s6.4 1.8 7 5.2" />
      <path d="M4 7.5a2.2 2.2 0 0 1 2.2-2.2M20 7.5a2.2 2.2 0 0 0-2.2-2.2" />
    </svg>
  );
};

const backgroundFor = (puzzle: Puzzle) =>
  `url(/bg/bg-${String(puzzle.number).padStart(3, '0')}.webp)`;

/** Points du faisceau (centres de cases, 100 unités par case), prolongé jusqu'au bord ou arrêté au mur. */
const beamPoints = (puzzle: Puzzle, trace: TraceResult): string => {
  const center = (index: number): [number, number] => [
    (index % puzzle.size) * 100 + 50,
    Math.floor(index / puzzle.size) * 100 + 50,
  ];
  const source = puzzle.cells.findIndex((cell) => cell.kind === 'source');
  const points = [center(source), ...trace.path.map(center)];
  const last = points[points.length - 1];
  const before = points[points.length - 2];
  if (last && before) {
    if (trace.stopped === 'edge') {
      const dx = Math.sign(last[0] - before[0]);
      const dy = Math.sign(last[1] - before[1]);
      points.push([last[0] + dx * 50, last[1] + dy * 50]);
    } else if (trace.stopped === 'wall') {
      points[points.length - 1] = [
        (last[0] + before[0]) / 2,
        (last[1] + before[1]) / 2,
      ];
    }
  }
  return points.map((point) => point.join(',')).join(' ');
};

const Beam = ({
  puzzle,
  trace,
  animate,
}: {
  puzzle: Puzzle;
  trace: TraceResult;
  animate: boolean;
}) => {
  const points = beamPoints(puzzle, trace);
  const box = puzzle.size * 100;
  return (
    <svg
      key={points}
      className={animate ? 'beam' : 'beam static'}
      viewBox={`0 0 ${box} ${box}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline className="glow" points={points} pathLength={1} />
      <polyline className="core" points={points} pathLength={1} />
    </svg>
  );
};

const Leaderboard = ({
  entries,
  username,
  rank,
  players,
}: {
  entries: LeaderboardEntry[];
  username: string | null;
  rank: number | null;
  players: number;
}) => (
  <section className="card leaderboard" aria-label="Daily leaderboard">
    <header>
      <div>
        <span className="section-label">DAILY LEADERBOARD</span>
        <h3>
          {players} player{players === 1 ? '' : 's'}
        </h3>
      </div>
      {rank !== null && <span className="you-rank">Your rank: #{rank}</span>}
    </header>
    {entries.length === 0 ? (
      <p className="empty-board">
        Nobody has solved today’s grid yet. Be the first star.
      </p>
    ) : (
      <ol>
        {entries.map((entry) => (
          <li
            key={entry.username}
            className={entry.username === username ? 'me' : undefined}
          >
            <span className="pos">#{entry.rank}</span>
            <span className="name">u/{entry.username}</span>
            <span>{entry.rotations} rot.</span>
            <span>{formatTime(entry.seconds)}</span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

const Game = ({
  puzzle,
  init,
  offline,
}: {
  puzzle: Puzzle;
  init: InitResponse | null;
  offline: boolean;
}) => {
  const [tab, setTab] = useState<Tab>('jeu');
  const [orientations, setOrientations] = useState<Orientations>({
    ...puzzle.initial,
  });
  const [rotations, setRotations] = useState(0);
  const [timing, setTiming] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [state, setState] = useState<GameState>('playing');
  const [trace, setTrace] = useState<TraceResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const startRequest = useRef<Promise<StartResponse> | null>(null);
  const resolveTimeout = useRef<number | null>(null);
  // Aide contextuelle, seulement pour une première partie (pas de résultat ni de série).
  const firstTime = !init?.best && (init?.streak.current ?? 0) === 0;
  const [message, setMessage] = useState(
    firstTime
      ? 'Follow the beam from its source: turn a mirror to guide it, then launch when all three receivers glow.'
      : 'Connect the three receivers.'
  );
  const [streak, setStreak] = useState<StreakInfo>(
    init?.streak ?? { current: 0, best: 0 }
  );
  const [hasShared, setHasShared] = useState(init?.hasShared ?? false);
  const [constellation, setConstellation] = useState(init?.constellation ?? 0);
  const [hasSparked, setHasSparked] = useState(init?.hasSparked ?? false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(
    init?.leaderboard ?? []
  );
  const [players, setPlayers] = useState(init?.players ?? 0);
  const [rank, setRank] = useState<number | null>(init?.rank ?? null);
  const [best, setBest] = useState(init?.best ?? null);
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const username = init?.username ?? null;
  const path = trace?.path ?? [];
  const reached = trace?.reached ?? [];

  const requestStart = () => {
    if (!startRequest.current) {
      const request = api<StartResponse>('start', { method: 'POST' });
      startRequest.current = request;
      void request.catch(() => {
        if (startRequest.current === request) startRequest.current = null;
      });
    }
    return startRequest.current;
  };

  const ensureServerStart = async () => {
    if (!username) return;
    const previous = startRequest.current;
    if (previous) {
      try {
        const response = await previous;
        if (response.recorded) return;
      } catch {
        if (startRequest.current === previous) startRequest.current = null;
      }
    }
    const response = await requestStart();
    if (!response.recorded)
      throw new Error('The server timer could not be started.');
  };

  useEffect(() => {
    if (!timing || state === 'won') return;
    const timer = window.setInterval(
      () => setElapsed((seconds) => seconds + 1),
      1000
    );
    return () => window.clearInterval(timer);
  }, [timing, state]);

  useEffect(
    () => () => {
      if (resolveTimeout.current !== null)
        window.clearTimeout(resolveTimeout.current);
    },
    []
  );

  const describeStop = (traced: TraceResult) =>
    traced.stopped === 'wall'
      ? 'The beam hits a block. Rotate the mirrors.'
      : traced.stopped === 'loop'
        ? 'The beam is stuck in a loop. Try another route.'
        : 'The beam leaves the field. Try another route.';

  const finishWin = (snapshot: Orientations, count: number) => {
    setState('won');
    setMessage('Constellation powered.');
    void submit(snapshot, count);
  };

  const rotate = (index: number) => {
    if (state === 'running' || state === 'won') return;
    if (!timing) {
      setTiming(true);
      // Le chrono officiel est mesuré par le serveur, à partir de ce premier geste.
      void requestStart().catch(() => undefined);
    }
    const flipped: Orientation = orientations[index] === 0 ? 1 : 0;
    const next: Orientations = { ...orientations, [index]: flipped };
    const count = rotations + 1;
    setOrientations(next);
    setRotations(count);
    // Le faisceau s'éteint dès qu'on touche un miroir : il faut relancer le signal.
    setState('playing');
    setTrace(null);
    setMessage('Mirror adjusted. Launch the signal when you are ready.');
  };

  const submit = async (snapshot: Orientations, count: number) => {
    setSyncError(null);
    setSubmitting(true);
    try {
      await ensureServerStart();
      const data = await api<SubmitResponse>('submit', {
        method: 'POST',
        body: JSON.stringify({ orientations: snapshot, rotations: count }),
      });
      setResult(data);
      setConstellation(data.constellation);
      setHasSparked(data.hasSparked);
      setHasShared(data.hasShared);
      setStreak(data.streak);
      setLeaderboard(data.leaderboard);
      setPlayers(data.players);
      setRank(data.rank);
      setBest(data.best);
      setMessage(data.message);
    } catch (error) {
      setSyncError(
        error instanceof Error ? error.message : 'Synchronisation impossible.'
      );
    } finally {
      setSubmitting(false);
      startRequest.current = null;
    }
  };

  const launch = () => {
    if (state === 'running' || state === 'won') return;
    const next = tracePuzzle(puzzle, orientations);
    const snapshot = { ...orientations };
    const count = rotations;
    setState('running');
    setTrace(next);
    setMessage(
      next.solved
        ? 'The signal crosses the constellation…'
        : 'The beam is looking for a way out…'
    );
    resolveTimeout.current = window.setTimeout(() => {
      resolveTimeout.current = null;
      if (!next.solved) {
        setState('stopped');
        setMessage(describeStop(next));
        return;
      }
      finishWin(snapshot, count);
    }, 380);
  };

  const reset = () => {
    if (resolveTimeout.current !== null) {
      window.clearTimeout(resolveTimeout.current);
      resolveTimeout.current = null;
    }
    if (result) {
      startRequest.current = null;
      setTiming(false);
      setElapsed(0);
    }
    setOrientations({ ...puzzle.initial });
    setRotations(0);
    setTrace(null);
    setState('playing');
    setResult(null);
    setSyncError(null);
    setMessage('New attempt. Your best result of the day is kept.');
  };

  const share = async () => {
    if (!result) return;
    const text = `Signal Bloom · ${puzzle.label} ✦ ${result.rotations} rotations${result.recorded ? ` in ${formatTime(result.seconds)}` : ''}${result.rank ? ` · #${result.rank}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Result copied: paste it in the comments.');
    } catch {
      showToast(text);
    }
  };

  const postComment = async () => {
    try {
      await api<ShareResponse>('share', { method: 'POST' });
      setHasShared(true);
      showToast('Result posted in the comments.');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Could not post your result.'
      );
    }
  };

  const community = (
    <section className="card community">
      <div className="constellation">
        <div className="constellation-orbit orbit-one" />
        <div className="constellation-orbit orbit-two" />
        <span className="star star-a" />
        <span className="star star-b" />
        <span className="star star-c" />
        <span className="star star-d" />
        <span className="star star-e" />
        <div className="constellation-core">✦</div>
      </div>
      <div>
        <span className="section-label">SUBREDDIT CONSTELLATION</span>
        <h3>
          {constellation} spark{constellation === 1 ? '' : 's'} lit
        </h3>
        <p>
          {hasSparked
            ? 'Your spark is already counted for today.'
            : 'Solve the puzzle to add your spark.'}
        </p>
      </div>
    </section>
  );

  return (
    <main className="app-shell">
      <div
        className="cosmos"
        style={{ backgroundImage: backgroundFor(puzzle) }}
      />
      <header className="hero">
        <div className="game-brand-line">
          <img className="logo" src="/logo.webp" alt="Signal Bloom" />
          <span className="game-live">
            <span className="signal-live-dot" /> LIVE TRANSMISSION
          </span>
        </div>
        <div className="chapter">
          {puzzle.label.toUpperCase()}
          {PINNED_PUZZLE_NUMBER !== null && ' · TEST MODE'}
        </div>
      </header>

      {tab === 'jeu' && (
        <>
          <section className="game-heading">
            <div>
              <span className="section-label">
                TODAY’S SHARED CONSTELLATION
              </span>
              <h1>Make the signal bloom.</h1>
              <p>
                Turn the mirrors. Trace the beam. Reach all three receivers.
              </p>
            </div>
            <div
              className="puzzle-metric"
              aria-label={`${puzzle.size} by ${puzzle.size} grid with ${puzzle.mirrorIndices.length} mirrors`}
            >
              <strong>
                {String(puzzle.mirrorIndices.length).padStart(2, '0')}
              </strong>
              <span>
                mirrors
                <br />
                in this grid
              </span>
            </div>
          </section>
          {streak.current > 0 && (
            <div className="streak-chip">
              <span aria-hidden="true">✦</span> {streak.current}-day streak
            </div>
          )}
          <div className="status-pill" aria-live="polite">
            <span className="spark">✦</span>
            <span>{message}</span>
          </div>
          <div className="play-layout">
            <div className="board-column">
              {offline && (
                <p className="offline-note">
                  Offline mode: your game will not be saved.
                </p>
              )}
              <div className="board-wrap">
                <div
                  className="board"
                  style={{ '--size': puzzle.size } as CSSProperties}
                  role="group"
                  aria-label="Light routing grid"
                >
                  {puzzle.cells.map((cell, index) => {
                    const isPath = path.includes(index);
                    const isReached = reached.includes(index);
                    const row = Math.floor(index / puzzle.size) + 1;
                    const col = (index % puzzle.size) + 1;
                    if (cell.kind === 'mirror') {
                      const orientation =
                        orientations[index] ?? cell.orientation;
                      return (
                        <button
                          key={index}
                          className={`cell mirror orientation-${orientation} ${isPath ? 'path' : ''}`}
                          onClick={() => rotate(index)}
                          aria-label={`Mirror row ${row}, column ${col}, orientation ${orientation === 0 ? 'rising diagonal' : 'falling diagonal'}`}
                        >
                          <span />
                        </button>
                      );
                    }
                    return (
                      <div
                        key={index}
                        className={`cell ${cell.kind} ${isReached ? 'reached' : ''}`}
                      >
                        {cell.kind === 'source' && (
                          <span
                            className="source-glyph"
                            role="img"
                            aria-label="Source"
                          />
                        )}
                        {cell.kind === 'receiver' && (
                          <span
                            className="receiver-glyph"
                            role="img"
                            aria-label={`Receiver ${cell.label}`}
                          >
                            ✦
                          </span>
                        )}
                        {cell.kind === 'wall' && <span />}
                      </div>
                    );
                  })}
                  {trace && (
                    <Beam
                      puzzle={puzzle}
                      trace={trace}
                      animate={state === 'running'}
                    />
                  )}
                </div>
              </div>
            </div>
            <aside className="control-column">
              <div className="goal-card">
                <span className="goal-emblem" aria-hidden="true">
                  ✦
                </span>
                <div>
                  <span className="section-label">ROUTE OBJECTIVE</span>
                  <strong>Connect every receiver.</strong>
                </div>
                <span className="goal-stars" aria-hidden="true">
                  ✦ ✦ ✦
                </span>
              </div>

              <div className="hud">
                <div className="hud-pill">
                  <span className="icon">↺</span>
                  <div>
                    <strong>{rotations}</strong>
                    <small>ROTATIONS</small>
                  </div>
                </div>
                <div className="hud-pill time">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="13" r="8" />
                    <path d="M12 9v4l3 2M10 2h4" />
                  </svg>
                  <strong>{formatTime(elapsed)}</strong>
                </div>
                <button
                  className="hud-pill"
                  onClick={reset}
                  disabled={submitting}
                >
                  <span className="icon">⟳</span>
                  {state === 'won' ? 'Replay' : 'Reset'}
                </button>
              </div>
              <button
                className="launch"
                onClick={launch}
                disabled={state === 'running' || state === 'won'}
              >
                <span>▶</span>{' '}
                {state === 'won' ? 'Signal received' : 'Launch the signal'}
              </button>

              {state === 'won' && (
                <section className="card result-card" aria-live="polite">
                  <span className="section-label">RESULT</span>
                  {result ? (
                    <>
                      <h3>
                        {result.rotations} rotation
                        {result.rotations === 1 ? '' : 's'}
                        {result.recorded && ` · ${formatTime(result.seconds)}`}
                        {result.rotations === result.par && (
                          <span className="badge">PERFECT</span>
                        )}
                      </h3>
                      <p>
                        {result.rotations === result.par
                          ? 'You found the shortest route.'
                          : `The shortest route takes ${result.par} rotations.`}{' '}
                        {result.message}
                      </p>
                      <div className="result-actions">
                        <button
                          className="ghost-button"
                          onClick={() => void share()}
                        >
                          Copy my result
                        </button>
                        {result.recorded && (
                          <button
                            className="ghost-button"
                            onClick={() => void postComment()}
                            disabled={hasShared}
                          >
                            {hasShared ? 'Posted ✓' : 'Post as a comment'}
                          </button>
                        )}
                        <button
                          className="ghost-button"
                          onClick={() => setTab('classement')}
                        >
                          See the leaderboard
                        </button>
                      </div>
                    </>
                  ) : syncError ? (
                    <>
                      <p className="sync-error">{syncError}</p>
                      <div className="result-actions">
                        <button
                          className="primary-button"
                          onClick={() => void submit(orientations, rotations)}
                        >
                          Retry sending
                        </button>
                      </div>
                    </>
                  ) : (
                    <p>Checking with the server…</p>
                  )}
                </section>
              )}
              {community}
            </aside>
          </div>
        </>
      )}

      {tab === 'classement' && (
        <>
          {community}
          <Leaderboard
            entries={leaderboard}
            username={username}
            rank={rank}
            players={players}
          />
        </>
      )}

      {tab === 'profil' && (
        <section className="card">
          <span className="section-label">PROFILE</span>
          <h3>{username ? `u/${username}` : 'Not logged in'}</h3>
          {!username && (
            <p>Log in to Reddit to save your scores and add your spark.</p>
          )}
          <div className="profile-row">
            <span>Daily streak</span>
            <strong>
              {streak.current} day{streak.current === 1 ? '' : 's'} · best{' '}
              {streak.best}
            </strong>
          </div>
          <div className="profile-row">
            <span>Best result today</span>
            <strong>
              {best
                ? `${best.rotations} rot. · ${formatTime(best.seconds)}`
                : '—'}
            </strong>
          </div>
          <div className="profile-row">
            <span>Rank</span>
            <strong>{rank ? `#${rank} / ${players}` : '—'}</strong>
          </div>
          <div className="profile-row">
            <span>Today’s spark</span>
            <strong>{hasSparked ? 'Lit ✦' : 'Not yet'}</strong>
          </div>
          <div className="profile-row">
            <span>Grid</span>
            <strong>{puzzle.label}</strong>
          </div>
        </section>
      )}

      <p className="page-footer">ONE SHARED GRID · A NEW SIGNAL EACH UTC DAY</p>

      <nav className="tabbar" role="tablist" aria-label="Navigation">
        {(
          [
            ['jeu', 'Play'],
            ['classement', 'Leaderboard'],
            ['profil', 'Profile'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className="tab"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            <TabGlyph tab={id} />
            {label}
          </button>
        ))}
      </nav>
    </main>
  );
};

export const App = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<InitResponse>('init')
      .then(setInit)
      .catch(() => setFailed(true));
  }, []);

  if (!init && !failed)
    return (
      <main className="app-shell">
        <div className="loading">LOADING SIGNAL…</div>
      </main>
    );
  const puzzle = (init && getPuzzleById(init.puzzleId)) ?? getPuzzleForDate();
  return <Game key={puzzle.id} puzzle={puzzle} init={init} offline={failed} />;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
