import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAILY_PUZZLES,
  dailyReference,
  distanceFromStart,
  getPuzzleForDate,
  isPlausibleRotations,
  parRotations,
  solveAll,
  tracePuzzle,
} from './puzzle.ts';

test('le paquet contient exactement 21 grilles aux identifiants uniques', () => {
  assert.equal(DAILY_PUZZLES.length, 21);
  assert.equal(
    new Set(DAILY_PUZZLES.map((puzzle) => puzzle.id)).size,
    DAILY_PUZZLES.length
  );
  const sizes = DAILY_PUZZLES.map((puzzle) => puzzle.size);
  assert.equal(sizes.filter((size) => size === 8).length, 14);
  assert.equal(sizes.filter((size) => size === 9).length, 7);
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

test('les grilles respectent les dimensions, miroirs et difficulté annoncés', () => {
  for (const puzzle of DAILY_PUZZLES) {
    assert.ok(
      puzzle.size === 8 || puzzle.size === 9,
      `${puzzle.id} dimensions`
    );
    assert.ok(
      puzzle.mirrorIndices.length >= 9 && puzzle.mirrorIndices.length <= 12,
      `${puzzle.id} nombre de miroirs hors plage`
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
  const before = new Date('2026-12-01T23:59:59.999Z');
  const after = new Date('2026-12-02T00:00:00.000Z');
  const a = dailyReference(before);
  const b = dailyReference(after);
  assert.equal(a.dateKey, '2026-12-01');
  assert.equal(a.puzzle.id, getPuzzleForDate(before, null).id);
  assert.equal(b.dateKey, '2026-12-02');
  assert.equal(b.puzzle.id, getPuzzleForDate(after, null).id);
  assert.notEqual(a.puzzle.id, b.puzzle.id);
  assert.equal(
    getPuzzleForDate(new Date('2026-11-23T12:00:00Z'), null).number,
    1
  );
});
