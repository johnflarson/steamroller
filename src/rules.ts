// The rules of Steamroller, with no drawing or timing. Every function returns a new game.

export type Rng = () => number;

export interface Line {
  player: number;
  /** Cell indexes in order along the line. */
  cells: number[];
}

export interface Game {
  size: number;
  /** Points needed to win. */
  target: number;
  /** The number in each cell, row by row. */
  cells: number[];
  /** The player who claimed each cell, or -1. */
  owner: number[];
  /** Scored lines. Their cells are used up. */
  lines: Line[];
  /** Cells that are part of a scored line. */
  used: boolean[];
  scores: number[];
  turn: number;
  phase: 'roll' | 'claim' | 'over';
  die: number | null;
  /** Numbers rolled this turn that had no free cell, so the die rolled again. */
  missed: number[];
  last: { player: number; cell: number; die: number; line: number[] | null } | null;
  winners: number[];
}

const FACES = 6;
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

export function targetFor(size: number, players: number): number {
  if (players === 2) return 5;
  return size >= 10 ? 4 : 3;
}

export function newGame(size: number, players: number, rng: Rng): Game {
  const cells = Array.from({ length: size * size }, (_, i) => (i % FACES) + 1);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  return {
    size,
    target: targetFor(size, players),
    cells,
    owner: cells.map(() => -1),
    lines: [],
    used: cells.map(() => false),
    scores: Array(players).fill(0),
    turn: 0,
    phase: 'roll',
    die: null,
    missed: [],
    last: null,
    winners: [],
  };
}

const freeWith = (g: Game, n: number) =>
  g.cells.flatMap((c, i) => (c === n && g.owner[i] === -1 ? [i] : []));

/** The cells the current player may claim. */
export const claimable = (g: Game): number[] =>
  g.phase === 'claim' && g.die !== null ? freeWith(g, g.die) : [];

export function roll(g: Game, rng: Rng): Game {
  if (g.phase !== 'roll') throw new Error('Not time to roll');
  const missed: number[] = [];
  // The cap only matters for a broken random source; then take any number that is left.
  for (let tries = 0; tries < 500; tries++) {
    const die = Math.min(FACES, Math.floor(rng() * FACES) + 1);
    if (freeWith(g, die).length) return { ...g, phase: 'claim', die, missed };
    missed.push(die);
  }
  const die = g.cells[g.owner.indexOf(-1)]!;
  return { ...g, phase: 'claim', die, missed };
}

/** The player's unused cells in line with `cell`, including it. Assumes the player holds `cell`. */
export function runThrough(g: Game, cell: number, player: number, [dr, dc]: readonly [number, number]): number[] {
  const walk = (sign: number) => {
    const out: number[] = [];
    let r = Math.floor(cell / g.size) + dr * sign;
    let c = (cell % g.size) + dc * sign;
    while (r >= 0 && r < g.size && c >= 0 && c < g.size) {
      const i = r * g.size + c;
      if (g.owner[i] !== player || g.used[i]) break;
      out.push(i);
      r += dr * sign;
      c += dc * sign;
    }
    return out;
  };
  return [...walk(-1).reverse(), cell, ...walk(1)];
}

/** The longest line of 3 or more that `player` would make by taking `cell`, or null. */
export function lineFrom(g: Game, cell: number, player: number): number[] | null {
  let best: number[] | null = null;
  for (const d of DIRECTIONS) {
    const run = runThrough(g, cell, player, d);
    if (run.length >= 3 && run.length > (best?.length ?? 0)) best = run;
  }
  return best;
}

export function claim(g: Game, cell: number): Game {
  if (!claimable(g).includes(cell)) throw new Error('That cell cannot be claimed');
  const player = g.turn;
  const line = lineFrom(g, cell, player);
  const owner = g.owner.with(cell, player);
  const scores = line ? g.scores.with(player, g.scores[player]! + 1) : g.scores;
  const next: Game = {
    ...g,
    owner,
    scores,
    lines: line ? [...g.lines, { player, cells: line }] : g.lines,
    used: line ? g.used.map((u, i) => u || line.includes(i)) : g.used,
    last: { player, cell, die: g.die!, line },
    die: null,
    missed: [],
  };
  const won = scores[player]! >= g.target;
  if (won || !owner.includes(-1)) {
    const top = Math.max(...scores);
    return { ...next, phase: 'over', winners: won ? [player] : scores.flatMap((s, i) => (s === top ? [i] : [])) };
  }
  return { ...next, phase: 'roll', turn: (player + 1) % scores.length };
}

export { DIRECTIONS };
