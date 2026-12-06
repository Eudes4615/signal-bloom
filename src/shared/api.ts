import type { Orientations } from './puzzle';

export type LeaderboardEntry = {
  rank: number;
  username: string;
  rotations: number;
  seconds: number;
};

export type StreakInfo = { current: number; best: number };

export type InitResponse = {
  type: 'init';
  dateKey: string;
  puzzleId: string;
  /** Pseudo Reddit, ou null si la personne n'est pas connectée. */
  username: string | null;
  constellation: number;
  best: { rotations: number; seconds: number } | null;
  rank: number | null;
  players: number;
  hasSparked: boolean;
  hasShared: boolean;
  streak: StreakInfo;
  leaderboard: LeaderboardEntry[];
};

export type StartResponse = { type: 'start'; recorded: boolean };

export type SubmitRequest = {
  orientations: Orientations;
  rotations: number;
};

export type SubmitResponse = {
  type: 'submit';
  solved: true;
  /** false si la personne n'est pas connectée : la victoire n'est pas enregistrée. */
  recorded: boolean;
  rotations: number;
  seconds: number;
  par: number;
  isNewBest: boolean;
  constellation: number;
  best: { rotations: number; seconds: number } | null;
  rank: number | null;
  players: number;
  hasSparked: boolean;
  hasShared: boolean;
  streak: StreakInfo;
  leaderboard: LeaderboardEntry[];
  message: string;
};

export type ShareResponse = { type: 'share'; posted: true };

export type ErrorResponse = { status: 'error'; message: string };
