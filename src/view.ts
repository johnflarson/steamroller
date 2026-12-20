import type { Layout } from './layout';
import { COLORS } from './players';
import { claimable, type Game, type Line } from './rules';

const SVG = 'http://www.w3.org/2000/svg';
export const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reduced.matches;

const SHAPES = [
  '<circle cx="10" cy="10" r="8"/>',
  '<rect x="3" y="3" width="14" height="14" rx="1.5"/>',
  '<path d="M10 2 19 17.5H1Z"/>',
  '<path d="M10 .5 19.5 10 10 19.5.5 10Z"/>',
];
export const SHAPE_NAMES = ['circle', 'square', 'triangle', 'diamond'];
export const shape = (player: number) =>
  `<svg class="shape ${COLORS[player]}" aria-hidden="true" viewBox="0 0 20 20">${SHAPES[player]}</svg>`;

const PIPS: Record<number, number[][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};
export function drawDie(n: number | null): void {
  const marks = n
    ? PIPS[n]!.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')
    : '<path class="spin" d="M32 58a20 20 0 1 1 8 9M32 58l-5-13M32 58l13-4"/>';
  $('die').innerHTML = `<svg aria-hidden="true" viewBox="0 0 100 100"><rect x="2" y="2" width="96" height="96" rx="20"/>${marks}</svg>`;
}

let cells: HTMLButtonElement[] = [];
let overlay: SVGSVGElement;
let layout: Layout;
let size = 8;

export function buildBoard(g: Game): void {
  size = g.size;
  const board = $('board');
  board.style.setProperty('--n', String(size));
  board.replaceChildren();
  cells = g.cells.map((n, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cell';
    b.dataset.i = String(i);
    b.tabIndex = i === 0 ? 0 : -1;
    b.innerHTML = `<span>${n}</span>`;
    board.append(b);
    return b;
  });
  overlay = document.createElementNS(SVG, 'svg');
  overlay.setAttribute('class', 'lines');
  overlay.setAttribute('aria-hidden', 'true');
  board.append(overlay);
}

export function applyLayout(l: Layout, g?: Game): void {
  layout = l;
  const app = $('app');
  app.dataset.mode = l.mode;
  app.toggleAttribute('data-compact', l.compact);
  for (const [k, v] of Object.entries({ '--cw': l.cellW, '--ch': l.cellH, '--gap': l.gap, '--panel': l.panel }))
    app.style.setProperty(k, `${v}px`);
  if (g) drawLines(g.lines);
}

const center = (cell: number) => ({
  x: (cell % size) * (layout.cellW + layout.gap) + layout.cellW / 2,
  y: Math.floor(cell / size) * (layout.cellH + layout.gap) + layout.cellH / 2,
});

function lineGroup(line: Line): SVGGElement {
  const a = center(line.cells[0]!);
  const b = center(line.cells.at(-1)!);
  const short = Math.min(layout.cellW, layout.cellH);
  const mark = short * 0.36;
  const g = document.createElementNS(SVG, 'g');
  g.setAttribute('class', `paved ${COLORS[line.player]}`);
  g.innerHTML =
    `<line pathLength="1" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke-width="${short * 0.74}"/>` +
    line.cells.map((c) => {
      const p = center(c);
      return `<g class="mark" transform="translate(${p.x - mark / 2} ${p.y - mark / 2}) scale(${mark / 20})">${SHAPES[line.player]}</g>`;
    }).join('');
  return g;
}

function drawLines(lines: Line[]): void {
  overlay.setAttribute('viewBox', `0 0 ${size * layout.cellW + (size - 1) * layout.gap} ${size * layout.cellH + (size - 1) * layout.gap}`);
  overlay.replaceChildren(...lines.map(lineGroup));
}

/** Rolls the newest line flat: a drum travels along it and leaves the bar behind. */
export async function pave(line: Line): Promise<void> {
  const group = overlay.lastElementChild as SVGGElement;
  if (calm() || !group?.animate) return;
  const a = center(line.cells[0]!);
  const b = center(line.cells.at(-1)!);
  const short = Math.min(layout.cellW, layout.cellH);
  const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const timing: KeyframeAnimationOptions = { duration: 260 * line.cells.length, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' };
  const bar = group.querySelector('line')!;
  bar.style.strokeDasharray = '1';
  bar.animate({ strokeDashoffset: ['1', '0'] }, timing);
  group.querySelectorAll('.mark').forEach((m, i) =>
    m.animate({ opacity: [0, 1] }, { duration: 120, delay: (timing.duration as number) * ((i + 0.6) / line.cells.length), fill: 'both' }));
  // Cells keep their number until the drum reaches them.
  line.cells.forEach((c, i) => {
    const cell = cells[c]!;
    cell.classList.add('ahead', COLORS[line.player]!);
    const until = cell.animate([], { duration: (timing.duration as number) * ((i + 0.4) / line.cells.length) });
    void until.finished.then(() => cell.classList.remove('ahead', COLORS[line.player]!), () => undefined);
  });
  const drum = document.createElementNS(SVG, 'g');
  drum.setAttribute('class', 'roller');
  drum.innerHTML = `<rect x="${-short * 0.17}" y="${-short * 0.5}" width="${short * 0.34}" height="${short}" rx="${short * 0.1}"/><path d="M0 ${-short * 0.36}V${short * 0.36}"/>`;
  overlay.append(drum);
  const at = (p: { x: number; y: number }) => `translate(${p.x}px, ${p.y}px) rotate(${turn}deg)`;
  await drum.animate({ transform: [at(a), at(b)] }, timing).finished.catch(() => undefined);
  await drum.animate({ opacity: [1, 0] }, { duration: 160, fill: 'both' }).finished.catch(() => undefined);
  drum.remove();
  bar.style.strokeDasharray = '';
}

/** Draws cells and lines. `picking` is who may claim now: the person at the screen or the computer. */
export function drawBoard(g: Game, names: string[], picking: 'person' | 'computer' | null): void {
  const open = new Set(picking ? claimable(g) : []);
  cells.forEach((b, i) => {
    const owner = g.owner[i]!;
    const free = owner === -1;
    const state = !free ? (g.used[i] ? 'used' : 'owned') : open.has(i) ? (picking === 'person' ? 'open' : 'eyed') : picking ? 'dim' : '';
    b.className = `cell ${state} ${state === 'owned' ? COLORS[owner] : ''} ${g.last?.cell === i && !g.used[i] ? 'latest' : ''}`;
    b.setAttribute('aria-disabled', String(state !== 'open'));
    const mark = b.querySelector('.shape');
    if (state === 'owned' && !mark) b.insertAdjacentHTML('beforeend', shape(owner));
    else if (state !== 'owned') mark?.remove();
    b.setAttribute('aria-label',
      `${g.cells[i]}, row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}` +
      (state === 'open' ? ', you can claim this' : free ? '' : `, ${names[owner]}${state === 'used' ? ', scored' : ''}`));
  });
  drawLines(g.lines);
}

export function drawLanes(g: Game, names: string[], current: number | null): void {
  const lanes = $('lanes');
  lanes.dataset.players = String(names.length);
  lanes.innerHTML = names.map((_, i) => {
    const score = g.scores[i]!;
    const steps = Array.from({ length: g.target }, (_x, k) => `<i${k < score ? ' class="on"' : ''}></i>`).join('');
    return `<div class="lane ${COLORS[i]} ${i === current ? 'now' : ''}">${shape(i)}<span class="who"></span>` +
      `<span class="steps" aria-hidden="true">${steps}</span><b>${score}<span class="sr"> of ${g.target} points</span></b></div>`;
  }).join('');
  // Names are typed by players, so they go in as text.
  lanes.querySelectorAll('.who').forEach((el, i) => (el.textContent = names[i]!));
}

export function setTabStop(i: number, focus = false): void {
  cells.forEach((b, k) => (b.tabIndex = k === i ? 0 : -1));
  if (focus) cells[i]?.focus();
}
