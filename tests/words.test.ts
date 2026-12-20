import { describe, expect, it } from 'vitest';
import { nameFor, type Seat } from '../src/players';
import { newGame, type Game } from '../src/rules';
import { headline, hint, wrongCell } from '../src/words';

const person: Seat = { kind: 'person', custom: '' };
const computer: Seat = { kind: 'computer', custom: '' };
const names = (...s: Seat[]) => s.map((_, i) => nameFor(s, i));
const game = (o: Partial<Game> = {}): Game => ({ ...newGame(8, 2, () => 0.5), ...o });
const full = (g: Game, n: string[], m: Parameters<typeof headline>[2]) => { const h = headline(g, n, m); return h.name + h.rest; };

describe('names', () => {
  it('fills in names by who is playing', () => {
    expect(names(person, computer)).toEqual(['You', 'Computer']);
    expect(names(person, person)).toEqual(['Player 1', 'Player 2']);
    expect(names(person, computer, computer)).toEqual(['You', 'Bot 1', 'Bot 2']);
    expect(names({ ...person, custom: ' Robin ' }, computer)).toEqual(['Robin', 'Computer']);
  });
});

describe('what the game says', () => {
  const n = ['You', 'Robin'];
  it('speaks to one person as "you"', () => {
    expect(full(game(), n, 'ready')).toBe('Your turn.');
    expect(full(game({ turn: 1 }), n, 'ready')).toBe('Robin’s turn.');
    expect(full(game({ die: 4 }), n, 'claim')).toBe('You rolled a 4.');
    expect(full(game({ winners: [0] }), n, 'over')).toBe('You win!');
    expect(full(game({ winners: [1] }), n, 'over')).toBe('Robin wins!');
    expect(full(game({ winners: [0, 1] }), n, 'over')).toBe('It’s a tie.');
  });
  it('explains an automatic reroll', () => {
    expect(hint(game({ die: 4, missed: [3] }), n, 'claim')).toBe('No 3s left, rolled again. Claim any 4.');
    expect(hint(game({ die: 4, missed: [5, 3, 5] }), n, 'claim')).toBe('No 3s or 5s left, rolled again. Claim any 4.');
    expect(hint(game({ die: 4, missed: [1, 2, 3, 5] }), n, 'claim')).toBe('Few numbers left, rolled again. Claim any 4.');
  });
  it('says what the last player did', () => {
    expect(hint(game({ last: { player: 1, cell: 0, die: 2, line: null } }), n, 'ready')).toBe('Robin claimed a 2.');
    expect(hint(game({ last: { player: 1, cell: 0, die: 2, line: [0, 1, 2, 3] } }), n, 'ready')).toBe('Robin scored: 4 in a line.');
  });
  it('explains a wrong tap', () => {
    const g = game({ die: 4 });
    g.cells[0] = 2;
    expect(wrongCell(g, 0)).toBe('That’s a 2. Claim any 4.');
    g.owner[0] = 1;
    expect(wrongCell(g, 0)).toBe('That cell is taken. Claim any 4.');
  });
  it('reports the result, and says when the board ran out', () => {
    expect(hint(game({ scores: [5, 3], winners: [0] }), n, 'over')).toBe('Final score 5 to 3.');
    expect(hint(game({ scores: [2, 2], winners: [0, 1] }), n, 'over')).toBe('The board is full. You and Robin share 2 points.');
  });
});
