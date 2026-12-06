import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAILY_PUZZLES,
  distanceFromStart,
  getPuzzleForDate,
  isPlausibleRotations,
  parRotations,
  solveAll,
  tracePuzzle,
} from './puzzle.ts';

test('le paquet contient au moins 14 grilles aux identifiants uniques', () => {
  assert.ok(DAILY_PUZZLES.length >= 14);
  assert.equal(
    new Set(DAILY_PUZZLES.map((puzzle) => puzzle.id)).size,
    DAILY_PUZZLES.length
  );
});

test('chaque grille a 3 récepteurs, une source et part d’un état non résolu', () => {
  for (const puzzle of DAILY_PUZZLES) {
    assert.equal(puzzle.receiverIndices.length, 3, puzzle.id);
    assert.equal(
      puzzle.cells.filter((cell) => cell.kind === 'source').length,
      1,
      puzzle.id
    );
    assert.equal(tracePuzzle(puzzle, puzzle.initial).solved, false, puzzle.id);
  }
});

test('chaque grille a exactement une solution', () => {
  for (const puzzle of DAILY_PUZZLES) {
    const solutions = solveAll(puzzle);
    assert.equal(
      solutions.length,
      1,
      `${puzzle.id} a ${solutions.length} solutions`
    );
  }
});

test('toutes les grilles sont difficiles : 8×8 minimum, 9 miroirs, 5 rotations optimales', () => {
  for (const puzzle of DAILY_PUZZLES) {
    assert.ok(puzzle.size >= 8, `${puzzle.id} trop petite`);
    assert.ok(
      puzzle.mirrorIndices.length >= 9,
      `${puzzle.id} trop peu de miroirs`
    );
    assert.ok(parRotations(puzzle) >= 5, `${puzzle.id} trop facile`);
  }
});

test('la validation des rotations refuse les scores impossibles', () => {
  const puzzle = DAILY_PUZZLES[1]!;
  const solution = solveAll(puzzle)[0]!;
  const par = distanceFromStart(puzzle, solution);
  assert.ok(isPlausibleRotations(puzzle, solution, par));
  assert.ok(isPlausibleRotations(puzzle, solution, par + 2));
  assert.equal(isPlausibleRotations(puzzle, solution, par - 1), false);
  assert.equal(isPlausibleRotations(puzzle, solution, par + 1), false);
  assert.equal(isPlausibleRotations(puzzle, solution, 0), false);
});

test('la grille du jour est la même pour tout le monde et change chaque jour', () => {
  const a = getPuzzleForDate(new Date('2026-12-01T00:00:01Z'), null);
  const b = getPuzzleForDate(new Date('2026-12-01T23:59:59Z'), null);
  const c = getPuzzleForDate(new Date('2026-12-02T00:00:01Z'), null);
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, c.id);
  assert.equal(
    getPuzzleForDate(new Date('2026-11-23T12:00:00Z'), null).number,
    1
  );
});
