export interface Seat {
  kind: 'person' | 'computer';
  /** A name the player typed, or '' to use the automatic one. */
  custom: string;
}

export const COLORS = ['rose', 'sky', 'moss', 'violet'] as const;

/** One person is "You"; more people are numbered by seat. Several computers get a short name that fits a phone. */
export function nameFor(seats: Seat[], i: number): string {
  const seat = seats[i]!;
  if (seat.custom.trim()) return seat.custom.trim();
  const same = seats.filter((s) => s.kind === seat.kind).length;
  if (seat.kind === 'person') return same === 1 ? 'You' : `Player ${i + 1}`;
  const nth = seats.slice(0, i + 1).filter((s) => s.kind === 'computer').length;
  return same === 1 ? 'Computer' : `Bot ${nth}`;
}

export const isYou = (name: string) => name.toLowerCase() === 'you';
