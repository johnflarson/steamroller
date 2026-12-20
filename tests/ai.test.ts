import { describe, expect, it } from 'vitest';
import { chooseCell } from '../src/ai';
import { claim, claimable, newGame, roll, type Game } from '../src/rules';

const seeded = (seed: number) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const at = (rows: string[], turn = 0): Game => ({
  ...newGame(rows.length, 2, seeded(1)),
  cells: rows.join('').split('').map(() => 1),
  owner: rows.join('').split('').map((ch) => (ch === '.' ? -1 : ch.charCodeAt(0) - 97)),
  phase: 'claim', die: 1, turn,
});

describe('the computer', () => {
  it('finishes its own line before blocking', () => {
    expect(chooseCell(at(['bb...', '.....', 'aa...', '.....', '.....'], 1), seeded(2))).toBe(2);
  });
  it('blocks when it cannot score', () => {
    expect(chooseCell(at(['aa...', '.....', '.....', '.....', '....b'], 1), seeded(2))).toBe(2);
  });
  it('builds next to its own cells otherwise', () => {
    const cell = chooseCell(at(['.....', '.....', '..b..', '.....', '.....'], 1), seeded(2));
    expect(Math.max(Math.abs(Math.floor(cell / 5) - 2), Math.abs((cell % 5) - 2))).toBeLessThanOrEqual(2);
  });
});

describe('whole games between computers', () => {
  // [board, players, most turns on average, most games that fill the board]
  it.each([[8, 2, 45, 0.05], [8, 3, 45, 0.1], [8, 4, 58, 0.4], [10, 2, 45, 0.02], [10, 3, 60, 0.05], [10, 4, 80, 0.15]])(
    'board size %i with %i players: games finish in good time', (size, players, maxTurns, maxFull) => {
      const rng = seeded(size * 100 + players);
      const games = 150;
      let turns = 0;
      let full = 0;
      for (let k = 0; k < games; k++) {
        let g = newGame(size, players, rng);
        while (g.phase !== 'over') {
          g = roll(g, rng);
          const cell = chooseCell(g, rng);
          expect(claimable(g)).toContain(cell);
          g = claim(g, cell);
          turns++;
        }
        expect(g.winners.length).toBeGreaterThan(0);
        expect(g.lines.length).toBe(g.scores.reduce((a, b) => a + b));
        const used = g.lines.flatMap((l) => l.cells);
        expect(new Set(used).size).toBe(used.length);
        if (Math.max(...g.scores) < g.target) full++;
      }
      console.log(`${size}x${size} ${players}p: ${(turns / games).toFixed(0)} turns, board full ${((100 * full) / games).toFixed(0)}%`);
      expect(turns / games).toBeLessThan(maxTurns);
      expect(full / games).toBeLessThanOrEqual(maxFull);
    });
});
