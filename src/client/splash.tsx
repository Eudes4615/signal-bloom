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
    return undefined; // hors d'un post Reddit (aperçu local)
  }
};

export const Splash = () => {
  const puzzle = getPuzzleForDate();
  const username = currentUsername();
  return (
    <div className="splash-shell">
      <div
        className="cosmos"
        style={{ backgroundImage: backgroundFor(puzzle.number) }}
      />
      <img className="logo" src="/logo.webp" alt="Signal Bloom" />
      <div className="chapter">
        {puzzle.label.toUpperCase()}
        {PINNED_PUZZLE_NUMBER !== null && ' · TEST MODE'}
      </div>
      <p className="splash-copy">
        Rotate the mirrors to power today’s three receivers
        {username ? `, u/${username}` : ''}. Every solve adds a spark to the
        community constellation.
      </p>
      <button
        className="launch"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        Open the network <span>↗</span>
      </button>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
