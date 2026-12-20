import { boardSizeFor } from './layout';
import { nameFor, type Seat } from './players';
import { targetFor } from './rules';
import { $, shape, SHAPE_NAMES } from './view';
import { terms } from './words';

const KEY = 'steamroller-seats';
const NAME_MAX = 12;
const fresh = (): Seat[] => [
  { kind: 'person', custom: '' }, { kind: 'computer', custom: '' },
  { kind: 'person', custom: '' }, { kind: 'person', custom: '' },
];

let seats = fresh();
let count = 2;

/** Last time's players, if this browser remembers them. Anything odd is ignored. */
function recall(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as { count: number; seats: Seat[] };
    if (![2, 3, 4].includes(saved.count) || saved.seats.length !== 4) return;
    seats = saved.seats.map((s) => ({
      kind: s.kind === 'computer' ? 'computer' : 'person',
      custom: String(s.custom ?? '').slice(0, NAME_MAX),
    }));
    count = saved.count;
  } catch { /* first visit, or storage is off */ }
}

export const playing = () => seats.slice(0, count);

function draw(): void {
  const now = playing();
  $('counts').innerHTML = [2, 3, 4].map((n) => `<button type="button" data-count="${n}" aria-pressed="${n === count}">${n}</button>`).join('');
  $('seats').innerHTML = now.map((s, i) => `<div class="seat">${shape(i)}
      <input id="name-${i}" aria-label="Name of player ${i + 1}, ${SHAPE_NAMES[i]}" maxlength="${NAME_MAX}" data-seat="${i}" enterkeyhint="done">
      <div class="kind" role="group" aria-label="Who plays seat ${i + 1}">
        <button type="button" data-seat="${i}" data-kind="person" aria-pressed="${s.kind === 'person'}">Person</button>
        <button type="button" data-seat="${i}" data-kind="computer" aria-pressed="${s.kind === 'computer'}">Computer</button>
      </div></div>`).join('');
  now.forEach((_, i) => ($<HTMLInputElement>(`name-${i}`).value = nameFor(now, i)));
  drawTerms();
}

export function drawTerms(): void {
  const size = boardSizeFor(innerWidth, innerHeight);
  $('terms').textContent = terms(size, targetFor(size, count));
}

export function startSetup(onStart: (seats: Seat[]) => void): void {
  recall();
  draw();
  const form = $('setup');
  form.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[type=button]');
    if (!b) return;
    if (b.dataset.count) count = Number(b.dataset.count);
    else seats[Number(b.dataset.seat)]!.kind = b.dataset.kind as Seat['kind'];
    const again = b.dataset.count ? `[data-count="${b.dataset.count}"]` : `[data-seat="${b.dataset.seat}"][data-kind="${b.dataset.kind}"]`;
    draw();
    form.querySelector<HTMLElement>(again)?.focus();
  });
  form.addEventListener('focusin', (e) => e.target instanceof HTMLInputElement && e.target.select());
  form.addEventListener('change', (e) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    const i = Number(e.target.dataset.seat);
    const typed = e.target.value.trim();
    seats[i]!.custom = '';
    // Typing the automatic name back is the same as not typing one.
    if (typed !== nameFor(playing(), i)) seats[i]!.custom = typed;
    playing().forEach((_, k) => ($<HTMLInputElement>(`name-${k}`).value = nameFor(playing(), k)));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    try { localStorage.setItem(KEY, JSON.stringify({ count, seats })); } catch { /* storage is off */ }
    onStart(playing());
  });
}
