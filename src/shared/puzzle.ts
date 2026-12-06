export type Direction = 0 | 1 | 2 | 3; // up, right, down, left
export type Orientation = 0 | 1; // 0 = "/" miroir, 1 = "\" miroir

export type Cell =
  | { kind: 'empty' }
  | { kind: 'wall' }
  | { kind: 'mirror'; orientation: Orientation }
  | { kind: 'source' }
  | { kind: 'receiver'; label: string };

export type Puzzle = {
  id: string;
  number: number;
  label: string;
  size: number;
  cells: Cell[];
  mirrorIndices: number[];
  receiverIndices: number[];
  /** Orientation de départ (mélangée) de chaque miroir. */
  initial: Record<number, Orientation>;
};

export type Orientations = Record<number, Orientation>;

/*
 * Format des grilles : une chaîne par ligne.
 *   .  case vide        #  mur         S  source (le faisceau part vers la droite)
 *   R  récepteur        /  miroir "/"   \  miroir "\"  (orientation de départ)
 * Le paquet ci-dessous est intégré au code; les tests vérifient chaque grille par force brute.
 * Le générateur peut produire un nouveau paquet avec `npm run generate-puzzles`.
 */
// <pack:begin>
export const PACK_ROWS: string[][] = [
  [
    '##....\\R',
    '....../\\',
    '..##....',
    '..#..##.',
    '.#\\..R/.',
    '.....\\/R',
    '.#.../.\\',
    '.S\\.#...',
  ],
  [
    '.....##.',
    '.#......',
    '...##..#',
    '.###.\\.\\',
    '..#.\\./.',
    'S..//\\R.',
    '/....R.\\',
    'R../../.',
  ],
  [
    '\\.\\.....',
    '\\.../.##',
    'S/..\\R./',
    '...#.#..',
    '...#....',
    '#/...\\..',
    '##R...#.',
    '....#/R\\',
  ],
  [
    '#.R.\\...',
    '.S..\\../',
    '..\\R\\#..',
    '....#.#R',
    '...##...',
    '.#\\./...',
    '.##.\\..\\',
    '......#.',
  ],
  [
    '.#..#...',
    '.#/\\....',
    '....#.#.',
    '../.../#',
    '#R.\\.R\\.',
    '..#..#.#',
    'S.....R\\',
    '...\\...\\',
  ],
  [
    '..\\..\\#.',
    '....#...',
    '.R/R/..#',
    '..\\/....',
    'S.R\\....',
    '......#.',
    '#..#//##',
    '#.....#.',
  ],
  [
    '....\\\\.#',
    '.##./.R/',
    '#.##....',
    '.#......',
    '..\\..R.\\',
    '.#..#...',
    '..\\../.R',
    '.S...\\#.',
  ],
  [
    '#S/.#\\\\.',
    '##..#..#',
    '........',
    '...##..#',
    '\\.\\.....',
    '..##..\\/',
    '/R.../R\\',
    '.#...R..',
  ],
  [
    '#//.##..',
    '....#...',
    '/\\R#.\\\\.',
    '/....\\.#',
    '../.R.//',
    '.S..../R',
    '##.#....',
    '.##....#',
  ],
  [
    '#\\/#\\.\\.',
    'S\\.R/..#',
    '.R./../.',
    '#....##.',
    '..R.#.#.',
    '../\\...#',
    '.##..#..',
    '........',
  ],
  [
    '\\.R../#.',
    '.#....#.',
    '/.R.\\...',
    '\\...\\/.#',
    '..##.#..',
    '\\..\\....',
    '.S.\\R.#.',
    '##..#..#',
  ],
  [
    'S..//./.',
    '.#.R.#/\\',
    '........',
    '##....#.',
    '#....#..',
    '###.....',
    'R...\\R/.',
    '.##/\\./\\',
  ],
  [
    '#......#',
    '#..../R\\',
    '..##....',
    '.S../...',
    '#/../.#.',
    '#\\...\\.\\',
    '.##.#//.',
    '.#R..R\\.',
  ],
  [
    '.#.#../\\',
    '\\...R.\\.',
    'R..####.',
    '...#....',
    '\\./.\\..\\',
    '.S/.\\.##',
    '..R#....',
    '.#.....#',
  ],
  [
    'S......./',
    '#...###..',
    '#...\\R\\..',
    '.......#.',
    '..#.....R',
    '..#..#.#.',
    '#R.\\\\.\\#.',
    '#.#\\\\...\\',
    '.\\..\\..#.',
  ],
  [
    '#...#\\./.',
    '.S.....\\/',
    '#.#......',
    '#........',
    '......#R.',
    '##../\\R./',
    '.##..R#..',
    '#./.\\.#.#',
    '../../.#.',
  ],
  [
    '...#..#..',
    '...#\\..\\.',
    '..##/./.#',
    '..R....\\.',
    '..#...R#.',
    '...##...#',
    '#S....\\./',
    '##\\..R/./',
    '../...\\.#',
  ],
  [
    'S..../.##',
    '..\\R.\\...',
    '...#...#.',
    '#..R.\\..#',
    '##\\../../',
    '...#..#..',
    '/....\\..\\',
    '..##..#.#',
    '/...R/.#.',
  ],
  [
    './/\\R.#.#',
    'S..//..#.',
    '././/#..#',
    '...\\.R\\..',
    '#......#.',
    '.......#.',
    '#..#..R..',
    '##/...\\.#',
    '.#......#',
  ],
  [
    '.#\\../..#',
    '....#....',
    '\\.\\\\#....',
    '...R.....',
    '.#....###',
    '...##.#..',
    '.S.../..#',
    '/./..R/..',
    '#.\\..R/##',
  ],
  [
    '....R.#..',
    '#....#.##',
    '......\\/.',
    '..#..//R/',
    '#S.R.\\/\\\\',
    '..##.....',
    '..../\\...',
    '.....##..',
    '.##..#.#.',
  ],
];
// <pack:end>

const RECEIVER_LABELS = 'ABCDEFGH';

export const parsePuzzle = (rows: string[], number: number): Puzzle => {
  const size = rows.length;
  const cells: Cell[] = [];
  const mirrorIndices: number[] = [];
  const receiverIndices: number[] = [];
  const initial: Orientations = {};
  rows.forEach((row, r) => {
    if (row.length !== size)
      throw new Error(
        `Grille ${number} : la ligne ${r} n'est pas de largeur ${size}`
      );
    [...row].forEach((ch, c) => {
      const index = r * size + c;
      if (ch === '#') cells.push({ kind: 'wall' });
      else if (ch === 'S') cells.push({ kind: 'source' });
      else if (ch === 'R') {
        cells.push({
          kind: 'receiver',
          label: RECEIVER_LABELS[receiverIndices.length] ?? '?',
        });
        receiverIndices.push(index);
      } else if (ch === '/' || ch === '\\') {
        const orientation: Orientation = ch === '/' ? 0 : 1;
        cells.push({ kind: 'mirror', orientation });
        mirrorIndices.push(index);
        initial[index] = orientation;
      } else if (ch === '.') cells.push({ kind: 'empty' });
      else throw new Error(`Grille ${number} : caractère inconnu "${ch}"`);
    });
  });
  return {
    id: `bloom-${String(number).padStart(3, '0')}`,
    number,
    label: `Constellation ${String(number).padStart(3, '0')}`,
    size,
    cells,
    mirrorIndices,
    receiverIndices,
    initial,
  };
};

export const DAILY_PUZZLES: Puzzle[] = PACK_ROWS.map((rows, i) =>
  parsePuzzle(rows, i + 1)
);

/** Premier jour (UTC) du cycle : le puzzle 001 est celui du 23 novembre 2026. */
const LAUNCH_DAY = Date.UTC(2026, 10, 23) / 86_400_000;

const mod = (n: number, m: number) => ((n % m) + m) % m;

export const dayNumber = (date = new Date()) =>
  Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      86_400_000
  );

/**
 * Mode test : fixe la grille affichée (1 = Constellation 001).
 * Mettre `null` avant la soumission pour retrouver une grille différente chaque jour.
 */
export const PINNED_PUZZLE_NUMBER: number | null = null;

export const getPuzzleForDate = (
  date = new Date(),
  pinned: number | null = PINNED_PUZZLE_NUMBER
): Puzzle => {
  const fixed =
    pinned === null
      ? undefined
      : DAILY_PUZZLES.find((puzzle) => puzzle.number === pinned);
  return (
    fixed ??
    DAILY_PUZZLES[mod(dayNumber(date) - LAUNCH_DAY, DAILY_PUZZLES.length)]!
  );
};

export const getPuzzleById = (id: string): Puzzle | undefined =>
  DAILY_PUZZLES.find((puzzle) => puzzle.id === id);

export const dateKey = (date = new Date()) => date.toISOString().slice(0, 10);

export const dailyReference = (date = new Date()) => ({
  dateKey: dateKey(date),
  puzzle: getPuzzleForDate(date),
});

const DELTAS: Record<Direction, [number, number]> = {
  0: [-1, 0],
  1: [0, 1],
  2: [1, 0],
  3: [0, -1],
};

export const reflect = (
  direction: Direction,
  orientation: Orientation
): Direction => {
  if (orientation === 0) {
    return ({ 0: 1, 1: 0, 2: 3, 3: 2 } as const)[direction];
  }
  return ({ 0: 3, 1: 2, 2: 1, 3: 0 } as const)[direction];
};

export type TraceResult = {
  path: number[];
  reached: number[];
  solved: boolean;
  stopped: 'edge' | 'wall' | 'loop' | 'solved';
};

export const tracePuzzle = (
  puzzle: Puzzle,
  orientations: Orientations
): TraceResult => {
  const source = puzzle.cells.findIndex((cell) => cell.kind === 'source');
  let row = Math.floor(source / puzzle.size);
  let col = source % puzzle.size;
  let direction: Direction = 1;
  const path: number[] = [];
  const reached: number[] = [];
  const visited = new Set<string>();

  for (let steps = 0; steps < puzzle.size * puzzle.size * 4; steps += 1) {
    const [dr, dc] = DELTAS[direction];
    row += dr;
    col += dc;
    if (row < 0 || row >= puzzle.size || col < 0 || col >= puzzle.size) {
      return { path, reached, solved: false, stopped: 'edge' };
    }
    const index = row * puzzle.size + col;
    const state = `${index}:${direction}`;
    if (visited.has(state))
      return { path, reached, solved: false, stopped: 'loop' };
    visited.add(state);
    path.push(index);
    const cell = puzzle.cells[index]!;
    if (cell.kind === 'wall')
      return { path, reached, solved: false, stopped: 'wall' };
    if (cell.kind === 'receiver' && !reached.includes(index))
      reached.push(index);
    if (cell.kind === 'mirror')
      direction = reflect(direction, orientations[index] ?? cell.orientation);
    if (puzzle.receiverIndices.every((target) => reached.includes(target))) {
      return { path, reached, solved: true, stopped: 'solved' };
    }
  }
  return { path, reached, solved: false, stopped: 'loop' };
};

/** Nombre de miroirs dont l'orientation diffère de celle de départ. */
export const distanceFromStart = (
  puzzle: Puzzle,
  orientations: Orientations
): number =>
  puzzle.mirrorIndices.filter(
    (index) =>
      (orientations[index] ?? puzzle.initial[index]) !== puzzle.initial[index]
  ).length;

const solutionCache = new Map<string, Orientations[]>();

/** Clé de cache fondée sur le contenu de la grille (et pas seulement son identifiant). */
const signature = (puzzle: Puzzle) =>
  `${puzzle.id}:${puzzle.cells.map((cell) => (cell.kind === 'mirror' ? (cell.orientation === 0 ? '/' : '\\') : cell.kind[0])).join('')}`;

/** Toutes les configurations gagnantes par énumération exhaustive (coût 2^n). */
export const solveAll = (puzzle: Puzzle): Orientations[] => {
  const key = signature(puzzle);
  const cached = solutionCache.get(key);
  if (cached) return cached;
  const solutions: Orientations[] = [];
  const count = puzzle.mirrorIndices.length;
  for (let mask = 0; mask < 1 << count; mask += 1) {
    const orientations: Orientations = {};
    puzzle.mirrorIndices.forEach((index, bit) => {
      orientations[index] = (mask >> bit) & 1 ? 1 : 0;
    });
    if (tracePuzzle(puzzle, orientations).solved) solutions.push(orientations);
  }
  solutionCache.set(key, solutions);
  return solutions;
};

/** Nombre minimal de rotations pour résoudre la grille depuis sa position de départ. */
export const parRotations = (puzzle: Puzzle): number =>
  Math.min(
    ...solveAll(puzzle).map((solution) => distanceFromStart(puzzle, solution))
  );

/** Les rotations annoncées doivent être au moins la distance, et de même parité (un miroir retourné deux fois ne change rien). */
export const isPlausibleRotations = (
  puzzle: Puzzle,
  orientations: Orientations,
  rotations: number
): boolean => {
  const distance = distanceFromStart(puzzle, orientations);
  return (
    Number.isInteger(rotations) &&
    rotations >= distance &&
    (rotations - distance) % 2 === 0
  );
};
