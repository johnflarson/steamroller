import { claimable, DIRECTIONS, lineFrom, type Game, type Rng } from './rules';

/** How promising `cell` is for building: open three-cell windows, weighted by cells already held. */
function potential(g: Game, cell: number, player: number): number {
  const row = Math.floor(cell / g.size);
  const col = cell % g.size;
  let value = 0;
  for (const [dr, dc] of DIRECTIONS) {
    for (const start of [-2, -1, 0]) {
      let held = 0;
      let open = true;
      for (let k = start; k < start + 3 && open; k++) {
        const r = row + dr * k;
        const c = col + dc * k;
        if (r < 0 || r >= g.size || c < 0 || c >= g.size) open = false;
        else if (k !== 0) {
          const i = r * g.size + c;
          if (g.owner[i] === player && !g.used[i]) held++;
          else if (g.owner[i] !== -1) open = false;
        }
      }
      if (open) value += 1 + held * 4;
    }
  }
  return value;
}

/** The computer's move: finish a line, else stop someone else's, else build. */
export function chooseCell(g: Game, rng: Rng): number {
  const me = g.turn;
  let best = -1;
  let bestValue = -Infinity;
  for (const cell of claimable(g)) {
    let value = potential(g, cell, me) + rng();
    if (lineFrom(g, cell, me)) value += 1000;
    for (let p = 0; p < g.scores.length; p++) if (p !== me && lineFrom(g, cell, p)) value += 100;
    if (value > bestValue) [best, bestValue] = [cell, value];
  }
  return best;
}
