import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultComment } from './result.ts';
import {
  NO_STREAK,
  activeStreak,
  bumpStreak,
  parseStreak,
  previousDay,
} from './streak.ts';

test('previousDay gère les fins de mois et d’année', () => {
  assert.equal(previousDay('2026-12-01'), '2026-11-30');
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
});

test('la série monte d’un jour à la fois et repart à 1 après une pause', () => {
  let s = bumpStreak(NO_STREAK, '2026-12-01');
  assert.deepEqual([s.current, s.best], [1, 1]);
  s = bumpStreak(s, '2026-12-01'); // même jour : inchangé
  assert.equal(s.current, 1);
  s = bumpStreak(s, '2026-12-02');
  s = bumpStreak(s, '2026-12-03');
  assert.deepEqual([s.current, s.best], [3, 3]);
  s = bumpStreak(s, '2026-12-06'); // trou de deux jours
  assert.deepEqual([s.current, s.best], [1, 3]);
});

test('la série reste affichée la veille mais tombe à 0 après deux jours sans jouer', () => {
  const s = bumpStreak(NO_STREAK, '2026-12-01');
  assert.equal(activeStreak(s, '2026-12-02').current, 1);
  assert.equal(activeStreak(s, '2026-12-03').current, 0);
  assert.equal(activeStreak(s, '2026-12-03').best, 1);
});

test('une requête retardée de la veille ne fait pas reculer le dernier jour joué', () => {
  const current = bumpStreak(NO_STREAK, '2026-12-02');
  assert.deepEqual(bumpStreak(current, '2026-12-01'), current);
});

test('parseStreak ignore les contenus invalides', () => {
  assert.deepEqual(parseStreak(undefined), NO_STREAK);
  assert.deepEqual(parseStreak('pas du json'), NO_STREAK);
  assert.deepEqual(parseStreak('{"last":1}'), NO_STREAK);
  const ok = { last: '2026-12-01', current: 2, best: 4 };
  assert.deepEqual(parseStreak(JSON.stringify(ok)), ok);
});

test('le commentaire mentionne le score, le par parfait et la série', () => {
  const text = resultComment({
    username: 'alice',
    label: 'Constellation 001',
    rotations: 7,
    seconds: 65,
    par: 7,
    streak: 3,
  });
  assert.match(text, /u\/alice/);
  assert.match(text, /7 rotations/);
  assert.match(text, /1:05/);
  assert.match(text, /Perfect route!/);
  assert.match(text, /3-day streak/);
});
