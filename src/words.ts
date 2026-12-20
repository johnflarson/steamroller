import { isYou } from './players';
import type { Game } from './rules';

// Every sentence the game shows, in one place.

/** The name is separate so a long one can be shortened without hiding the number. */
export interface Headline { name: string; rest: string }

export type Moment = 'ready' | 'rolling' | 'claim' | 'scored' | 'over';

const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const listed = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);

export function headline(g: Game, names: string[], moment: Moment): Headline {
  const you = isYou(names[g.turn]!);
  const name = names[g.turn]!;
  if (moment === 'ready' || moment === 'rolling') return you ? { name: 'Your', rest: ' turn.' } : { name, rest: '’s turn.' };
  if (moment === 'claim') return { name: you ? 'You' : name, rest: ` rolled a ${g.die}.` };
  if (moment === 'scored') {
    const who = names[g.last!.player]!;
    return isYou(who) ? { name: '', rest: '+1 for your line.' } : { name: who, rest: ' scores +1.' };
  }
  if (g.winners.length > 1) return { name: '', rest: 'It’s a tie.' };
  const winner = names[g.winners[0]!]!;
  return isYou(winner) ? { name: 'You', rest: ' win!' } : { name: winner, rest: ' wins!' };
}

export function hint(g: Game, names: string[], moment: Moment): string {
  const last = g.last;
  if (moment === 'ready' || moment === 'rolling') {
    if (!last) return `Lines of 3 score. First to ${g.target} wins.`;
    const who = names[last.player]!;
    if (last.line) return `${isYou(who) ? 'You' : who} scored: ${last.line.length} in a line.`;
    return `${isYou(who) ? 'You' : who} claimed a ${last.die}.`;
  }
  if (moment === 'claim') {
    const missing = [...new Set(g.missed)].sort();
    if (!missing.length) return `Claim any ${g.die} on the board.`;
    const gone = missing.length > 3 ? 'Few numbers left' : `No ${listed(missing.map((n) => `${n}s`))} left`;
    return `${gone}, rolled again. Claim any ${g.die}.`;
  }
  if (moment === 'scored') return `${last!.line!.length} cells in a line, rolled flat and used up.`;
  const top = Math.max(...g.scores);
  const full = top < g.target ? 'The board is full. ' : '';
  if (g.winners.length > 1) return `${full}${listed(g.winners.map((w) => names[w]!)).replace(' or ', ' and ')} share ${many(top, 'point')}.`;
  const rest = g.scores.filter((_, i) => i !== g.winners[0]).sort((a, b) => b - a);
  return `${full}Final score ${[top, ...rest].join(' to ')}.`;
}

export const wrongCell = (g: Game, cell: number) =>
  g.owner[cell] === -1 ? `That’s a ${g.cells[cell]}. Claim any ${g.die}.` : `That cell is taken. Claim any ${g.die}.`;

export const terms = (size: number, target: number) => `${size} by ${size} board to fit this screen. First to ${target} points wins.`;
