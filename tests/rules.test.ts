import { describe, expect, it } from 'vitest';
import { claim, claimable, newGame, roll, targetFor, type Game } from '../src/rules';

// A deterministic random source (mulberry32).
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** An rng that makes the next die show `face`. */
const face = (n: number) => () => (n - 0.5) / 6;

/** A game drawn as text: letters are owners, dots are free. Every cell shows `num` unless given. */
function board(rows: string[], opts: Partial<Game> = {}): Game {
  const size = rows.length;
  const owner = rows.join('').split('').map((ch) => (ch === '.' ? -1 : ch.charCodeAt(0) - 97));
  return { ...newGame(size, 2, seeded(1)), cells: owner.map(() => 1), owner, ...opts };
}
const claiming = (g: Game, die = 1): Game => ({ ...g, phase: 'claim', die });

describe('setup', () => {
  it.each([[8, 64], [10, 100]])('fills a %ix%i board with an even spread of 1 to 6', (size, total) => {
    const g = newGame(size, 2, seeded(7));
    expect(g.cells).toHaveLength(total);
    const counts = [1, 2, 3, 4, 5, 6].map((n) => g.cells.filter((c) => c === n).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(counts.reduce((a, b) => a + b)).toBe(total);
  });
  it('shuffles', () => {
    expect(newGame(8, 2, seeded(1)).cells).not.toEqual(newGame(8, 2, seeded(2)).cells);
  });
  it('sets the winning score by players and board', () => {
    expect([targetFor(8, 2), targetFor(8, 3), targetFor(8, 4)]).toEqual([5, 3, 3]);
    expect([targetFor(10, 2), targetFor(10, 3), targetFor(10, 4)]).toEqual([5, 4, 4]);
  });
});

describe('rolling', () => {
  it('shows every face equally often', () => {
    const rng = seeded(3);
    const counts = Array(7).fill(0);
    const g = newGame(10, 2, rng);
    for (let i = 0; i < 12000; i++) counts[roll(g, rng).die!]++;
    for (let n = 1; n <= 6; n++) expect(Math.abs(counts[n] - 2000)).toBeLessThan(200);
  });
  it('offers exactly the free cells with that number', () => {
    const g = roll(newGame(8, 2, seeded(5)), face(4));
    expect(g.die).toBe(4);
    expect(claimable(g)).toEqual(g.cells.flatMap((n, i) => (n === 4 ? [i] : [])));
  });
  it('rolls again when no cell is left for the number, and remembers the misses', () => {
    const g = board(['...', '...', '...'], { cells: [1, 1, 1, 1, 1, 1, 1, 1, 2] });
    const faces = [5, 3, 2];
    const g2 = roll(g, () => (faces.shift()! - 0.5) / 6);
    expect(g2.die).toBe(2);
    expect(g2.missed).toEqual([5, 3]);
    expect(claimable(g2)).toEqual([8]);
  });
  it('always ends on a claimable number, even with a stuck random source', () => {
    const g = board(['...', '...', '...'], { cells: Array(9).fill(6) });
    expect(roll(g, () => 0).die).toBe(6);
  });
  it('is refused out of turn order', () => {
    const g = roll(newGame(8, 2, seeded(5)), face(4));
    expect(() => roll(g, face(1))).toThrow();
  });
});

describe('claiming', () => {
  it('takes the cell and passes the turn', () => {
    const g = claim(claiming(board(['...', '...', '...'])), 4);
    expect(g.owner[4]).toBe(0);
    expect([g.turn, g.phase, g.die]).toEqual([1, 'roll', null]);
    expect(g.last).toMatchObject({ player: 0, cell: 4, line: null });
  });
  it('refuses taken cells, wrong numbers and claims before a roll', () => {
    const g = board(['a..', '...', '...'], { cells: [1, 2, 1, 1, 1, 1, 1, 1, 1] });
    expect(() => claim(claiming(g), 0)).toThrow();
    expect(() => claim(claiming(g), 1)).toThrow();
    expect(() => claim(g, 4)).toThrow();
  });
  it('does not change the game it was given', () => {
    const g = claiming(board(['aa.', '...', '...']));
    const before = structuredClone(g);
    claim(g, 2);
    expect(g).toEqual(before);
  });
});

describe('scoring', () => {
  it.each([
    ['across', ['aa..', '....', '....', '....'], 2, [0, 1, 2]],
    ['down', ['.a..', '....', '.a..', '....'], 5, [1, 5, 9]],
    ['diagonal down', ['a...', '.a..', '....', '....'], 10, [0, 5, 10]],
    ['diagonal up', ['...a', '..a.', '....', '....'], 9, [3, 6, 9]],
    ['filling the gap', ['a.a.', '....', '....', '....'], 1, [0, 1, 2]],
    ['four at once', ['aa.a', '....', '....', '....'], 2, [0, 1, 2, 3]],
  ])('scores a line %s', (_n, rows, cell, line) => {
    const g = claim(claiming(board(rows as string[])), cell as number);
    expect(g.scores).toEqual([1, 0]);
    expect(g.last!.line).toEqual(line);
    expect(g.lines).toEqual([{ player: 0, cells: line }]);
  });
  it('ignores numbers: any three of your cells count', () => {
    const g = board(['aa.', '...', '...'], { cells: [6, 3, 1, 1, 1, 1, 1, 1, 1] });
    expect(claim(claiming(g), 2).scores[0]).toBe(1);
  });
  it('does not score two in a row, mixed owners or lines that wrap round the edge', () => {
    expect(claim(claiming(board(['a...', '....', '....', '....'])), 1).scores[0]).toBe(0);
    expect(claim(claiming(board(['ab..', '....', '....', '....'])), 2).scores[0]).toBe(0);
    expect(claim(claiming(board(['..aa', '....', '....', '....'])), 4).scores[0]).toBe(0);
  });
  it('gives one point a turn and uses up only the longest line', () => {
    // Cell 3 finishes 0-3 (four) and 3-11 (three).
    const g = claim(claiming(board(['aaa.', '...a', '...a', '....'])), 3);
    expect(g.scores[0]).toBe(1);
    expect(g.last!.line).toEqual([0, 1, 2, 3]);
    expect(g.lines).toHaveLength(1);
  });
  it('never counts used cells again', () => {
    let g = claim(claiming(board(['aa...', '.....', '.....', '.....', '.....'])), 2);
    g = claim(claiming({ ...g, turn: 0 }), 3);
    g = claim(claiming({ ...g, turn: 0 }), 4);
    expect(g.scores[0]).toBe(1);
  });
});

describe('ending', () => {
  it('ends when a player reaches the target', () => {
    const g = claim(claiming(board(['aa.', '...', '...'], { scores: [4, 4], target: 5 })), 2);
    expect([g.phase, g.winners]).toEqual(['over', [0]]);
  });
  it('gives a full board to the highest score', () => {
    const g = claim(claiming(board(['aba', 'bab', 'ba.'], { scores: [1, 2] })), 8);
    // a takes 8 and completes 0-4-8, so it is level on 2 points.
    expect([g.phase, g.scores, g.winners]).toEqual(['over', [2, 2], [0, 1]]);
    const h = claim(claiming(board(['aba', 'bbb', 'ab.'], { scores: [0, 2] })), 8);
    expect([h.phase, h.winners]).toEqual(['over', [1]]);
  });
});
