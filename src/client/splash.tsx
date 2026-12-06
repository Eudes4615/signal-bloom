import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getPuzzleForDate, PINNED_PUZZLE_NUMBER } from '../shared/puzzle';

const backgroundFor = (number: number) =>
  `url(/bg/bg-${String(number).padStart(3, '0')}.webp)`;

const currentUsername = (): string | undefined => {
  try {
    return context.username;
  } catch {
    return undefined;
  }
};

export const Splash = () => {
  const puzzle = getPuzzleForDate();
  const username = currentUsername();
  return (
    <main className="splash-shell">
      <div
        className="cosmos"
        style={{ backgroundImage: backgroundFor(puzzle.number) }}
      />
      <section className="splash-panel" aria-labelledby="splash-title">
        <div className="splash-brand-row">
          <img className="logo" src="/logo.webp" alt="Signal Bloom" />
          <span className="splash-orbit-mark" aria-hidden="true">
            ✦
          </span>
        </div>
        <div className="splash-kicker">
          <span className="signal-live-dot" />
          TODAY’S COMMUNITY RELAY
        </div>
        <div className="chapter">
          {puzzle.label.toUpperCase()}
          {PINNED_PUZZLE_NUMBER !== null && ' · TEST MODE'}
        </div>
        <h1 id="splash-title" className="splash-title">
          Trace the signal.
          <span>Wake the Bloom.</span>
        </h1>
        <p className="splash-copy">
          {username ? `Welcome, u/${username}. ` : ''}Turn the glass mirrors to
          guide one beam through three receivers. Solve the shared grid and add
          your spark to the subreddit’s constellation.
        </p>
        <div className="splash-facts" aria-label="Today’s puzzle at a glance">
          <div>
            <strong>01</strong>
            <span>shared grid</span>
          </div>
          <i aria-hidden="true" />
          <div>
            <strong>03</strong>
            <span>receivers</span>
          </div>
          <i aria-hidden="true" />
          <div>
            <strong>01</strong>
            <span>spark per day</span>
          </div>
        </div>
        <button
          className="launch splash-launch"
          onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}
        >
          Begin today’s relay <span aria-hidden="true">↗</span>
        </button>
        <p className="splash-footnote">
          One UTC grid. One spark from you. A brighter constellation for all.
        </p>
      </section>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
