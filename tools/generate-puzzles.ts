// Génère le paquet de grilles quotidiennes : node --experimental-strip-types tools/generate-puzzles.ts
// Déterministe (PRNG avec graine) ; chaque grille générée a exactement UNE solution, vérifiée par force brute.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parsePuzzle,
  reflect,
  solveAll,
  tracePuzzle,
  distanceFromStart,
} from '../src/shared/puzzle.ts';
import type { Direction, Orientation } from '../src/shared/puzzle.ts';

type Spec = {
  size: number;
  turnsMin: number;
  turnsMax: number;
  minMirrors: number;
  maxMirrors: number;
  minTaps: number;
  /** Nombre minimal de miroirs que le faisceau doit toucher deux fois. */
  doubles: number;
  walls: number;
};

/** Toutes les grilles sont difficiles : 8×8 et 9×9, 9 à 14 miroirs, une seule solution. */
const specFor = (n: number): Spec => {
  if (n <= 7)
    return {
      size: 8,
      turnsMin: 9,
      turnsMax: 11,
      minMirrors: 9,
      maxMirrors: 11,
      minTaps: 5,
      doubles: n >= 4 ? 1 : 0,
      walls: 0.16,
    };
  if (n <= 14)
    return {
      size: 8,
      turnsMin: 11,
      turnsMax: 13,
      minMirrors: 10,
      maxMirrors: 13,
      minTaps: 6,
      doubles: 1,
      walls: 0.18,
    };
  return {
    size: 9,
    turnsMin: 12,
    turnsMax: 14,
    minMirrors: 11,
    maxMirrors: 14,
    minTaps: 7,
    doubles: 2,
    walls: 0.18,
  };
};

const mulberry32 = (seed: number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];

const orientFor = (din: Direction, dout: Direction): Orientation | null => {
  for (const o of [0, 1] as const) if (reflect(din, o) === dout) return o;
  return null;
};

const tryBuild = (
  rand: () => number,
  spec: Spec,
  n: number
): string[] | null => {
  const { size } = spec;
  const mirrors = new Map<number, Orientation>();
  const sr = Math.floor(rand() * size);
  const sc = Math.floor(rand() * 2);
  const source = sr * size + sc;
  let r = sr;
  let c = sc;
  let dir: Direction = 1;
  const visits: { idx: number; mirror: boolean }[] = [];
  const turns =
    spec.turnsMin + Math.floor(rand() * (spec.turnsMax - spec.turnsMin + 1));

  const room = (rr: number, cc: number, d: Direction) =>
    d === 1 ? size - 1 - cc : d === 3 ? cc : d === 0 ? rr : size - 1 - rr;

  for (let t = 0; t <= turns; t += 1) {
    const maxLen = room(r, c, dir);
    if (maxLen < 1) return null;
    const len = 1 + Math.floor(rand() * maxLen);
    const seg: number[] = [];
    let rr = r;
    let cc = c;
    for (let s = 0; s < len; s += 1) {
      rr += DR[dir]!;
      cc += DC[dir]!;
      const idx = rr * size + cc;
      if (idx === source) return null;
      seg.push(idx);
    }
    const last = t === turns;
    const straight = last ? seg : seg.slice(0, -1);
    if (straight.some((idx) => mirrors.has(idx))) return null;
    straight.forEach((idx) => visits.push({ idx, mirror: false }));
    if (last) break;
    const end = seg[seg.length - 1]!;
    const options = rand() < 0.5 ? [1, 3] : [3, 1];
    let placed = false;
    for (const d of options) {
      const nd = ((dir + d) % 4) as Direction;
      const o = orientFor(dir, nd);
      const existing = mirrors.get(end);
      if (room(rr, cc, nd) < 1) continue; // le faisceau doit pouvoir repartir
      if (o !== null && (existing === undefined || existing === o)) {
        mirrors.set(end, o);
        visits.push({ idx: end, mirror: true });
        dir = nd;
        r = rr;
        c = cc;
        placed = true;
        break;
      }
    }
    if (!placed) return null;
  }

  // Récepteurs : le dernier pas du faisceau + deux autres cases traversées en ligne droite.
  const lastVisit = visits[visits.length - 1];
  if (!lastVisit || lastVisit.mirror) return null;
  const third = lastVisit.idx;
  const straightCells = [
    ...new Set(
      visits.filter((v) => !v.mirror && v.idx !== third).map((v) => v.idx)
    ),
  ].filter((idx) => !mirrors.has(idx));
  if (straightCells.length < 2) return null;
  const receivers = new Set<number>([third]);
  while (receivers.size < 3)
    receivers.add(straightCells[Math.floor(rand() * straightCells.length)]!);

  const onPath = new Set(visits.map((v) => v.idx));
  onPath.add(source);
  const free: number[] = [];
  for (let i = 0; i < size * size; i += 1) if (!onPath.has(i)) free.push(i);
  const wallCount = Math.round(size * size * spec.walls);
  const walls = new Set<number>();
  while (walls.size < Math.min(wallCount, free.length))
    walls.add(free[Math.floor(rand() * free.length)]!);

  if (mirrors.size < spec.minMirrors || mirrors.size > spec.maxMirrors)
    return null;

  // Mélange de départ : au moins `minTaps` miroirs retournés par rapport à la solution.
  const solution = new Map(mirrors);
  const idxs = [...mirrors.keys()];
  const flipped = new Set<number>();
  for (const idx of idxs) if (rand() < 0.6) flipped.add(idx);
  while (flipped.size < spec.minTaps)
    flipped.add(idxs[Math.floor(rand() * idxs.length)]!);
  const start = new Map<number, Orientation>();
  for (const idx of idxs)
    start.set(
      idx,
      flipped.has(idx) ? (solution.get(idx) === 0 ? 1 : 0) : solution.get(idx)!
    );

  const rows: string[] = [];
  for (let row = 0; row < size; row += 1) {
    let line = '';
    for (let col = 0; col < size; col += 1) {
      const idx = row * size + col;
      if (idx === source) line += 'S';
      else if (receivers.has(idx)) line += 'R';
      else if (start.has(idx)) line += start.get(idx) === 0 ? '/' : '\\';
      else if (walls.has(idx)) line += '#';
      else line += '.';
    }
    rows.push(line);
  }

  const puzzle = parsePuzzle(rows, n);
  const solutions = solveAll(puzzle);
  if (solutions.length !== 1) return null;
  const sol = solutions[0]!;
  if (puzzle.mirrorIndices.some((idx) => sol[idx] !== solution.get(idx)))
    return null;
  if (distanceFromStart(puzzle, sol) < spec.minTaps) return null;
  if (tracePuzzle(puzzle, puzzle.initial).solved) return null;
  if (spec.doubles > 0) {
    const path = tracePuzzle(puzzle, sol).path;
    const hits = puzzle.mirrorIndices.filter(
      (idx) => path.filter((p) => p === idx).length >= 2
    );
    if (hits.length < spec.doubles) return null;
  }
  return rows;
};

const build = (n: number): string[] => {
  const spec = specFor(n);
  const rand = mulberry32(7000 + n * 101);
  for (let attempt = 0; attempt < 3_000_000; attempt += 1) {
    const rows = tryBuild(rand, spec, n);
    if (rows) return rows;
  }
  throw new Error(`Aucune grille trouvée pour le n°${n}`);
};

const COUNT = 21;
const pack: string[][] = [];
for (let n = 1; n <= COUNT; n += 1) {
  pack.push(build(n));
  console.log(`grille ${n}/${COUNT} ok`);
}

const body = `export const PACK_ROWS: string[][] = [\n${pack.map((rows) => `  [${rows.map((row) => JSON.stringify(row).replace(/"/g, "'")).join(', ')}],`).join('\n')}\n];`;
const file = fileURLToPath(new URL('../src/shared/puzzle.ts', import.meta.url));
const source = readFileSync(file, 'utf8');
const next = source.replace(
  /\/\/ <pack:begin>[\s\S]*?\/\/ <pack:end>/,
  `// <pack:begin>\n${body}\n// <pack:end>`
);
writeFileSync(file, next);
console.log(`${pack.length} grilles écrites dans src/shared/puzzle.ts`);
