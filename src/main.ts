import '@fontsource-variable/open-sans/wght.css';
import '@fontsource-variable/fraunces/wght.css';
import './style.css';
import { chooseCell } from './ai';
import { boardSizeFor, layoutFor } from './layout';
import { nameFor, type Seat } from './players';
import { claim, claimable, newGame, roll, type Game } from './rules';
import { drawTerms, startSetup } from './setup';
import { $, applyLayout, buildBoard, calm, drawBoard, drawDie, drawLanes, pave, setTabStop, shape } from './view';
import { headline, hint, wrongCell, type Moment } from './words';

const rng = Math.random;
let seats: Seat[] = [];
let names: string[] = [];
let game: Game;
let moment: Moment = 'ready';
let first = 0;
/** Goes up whenever a game starts or ends, so anything still waiting from before stops. */
let session = 0;
let byKeyboard = false;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const person = (i: number) => seats[i]!.kind === 'person';
const anyPerson = () => seats.some((s) => s.kind === 'person');

function say(text: string): void {
  $('say').textContent = text;
}

function drumState(): { text: string; mode: 'roll' | 'next' | 'again' | 'idle' } {
  const mine = person(game.turn);
  if (moment === 'ready') return mine ? { text: 'Roll', mode: 'roll' } : { text: `${names[game.turn]} is up`, mode: 'idle' };
  if (moment === 'rolling') return { text: 'Rolling', mode: 'idle' };
  if (moment === 'claim') return mine ? { text: `Claim any ${game.die}`, mode: 'idle' } : { text: `${names[game.turn]} is picking`, mode: 'idle' };
  if (moment === 'over') return { text: 'Play again', mode: 'again' };
  return person(game.last!.player) ? { text: `Next: ${names[game.turn]}`, mode: 'next' } : { text: `Line of ${game.last!.line!.length}`, mode: 'idle' };
}

function draw(note?: string): void {
  const h = headline(game, names, moment);
  const who = moment === 'scored' ? game.last!.player : moment === 'over' ? game.winners[0]! : game.turn;
  const title = $('headline');
  title.innerHTML = `${shape(who)}<span class="nm"></span><span class="rest"></span>`;
  title.querySelector('.nm')!.textContent = h.name;
  title.querySelector('.rest')!.textContent = h.rest;
  // Longer sentences step down a size so names stay whole.
  const length = h.name.length + h.rest.length;
  title.dataset.length = length > 21 ? 'long' : length > 16 ? 'medium' : 'short';
  $('hint').textContent = note ?? hint(game, names, moment);
  say(`${h.name}${h.rest} ${$('hint').textContent}`);
  drawLanes(game, names, moment === 'over' ? null : who);
  drawBoard(game, names, moment === 'claim' ? (person(game.turn) ? 'person' : 'computer') : null);
  const d = drumState();
  const drum = $<HTMLButtonElement>('drum');
  drum.dataset.mode = d.mode;
  drum.disabled = d.mode === 'idle';
  $('drum-text').textContent = d.text;
  if (moment !== 'rolling') drawDie(moment === 'ready' ? null : moment === 'scored' || moment === 'over' ? game.last!.die : game.die);
}

/** The die tumbles through random faces, then the caller draws where it landed. */
async function tumble(): Promise<void> {
  if (calm()) return;
  $('die').classList.add('tumbling');
  for (let k = 0; k < 8; k++) {
    drawDie(1 + Math.floor(Math.random() * 6));
    await wait(55 + k * 9);
  }
  $('die').classList.remove('tumbling');
}

async function rollDie(): Promise<void> {
  const mine = session;
  moment = 'rolling';
  draw();
  await tumble();
  if (mine !== session) return;
  game = roll(game, rng);
  moment = 'claim';
  draw();
  const open = claimable(game);
  if (person(game.turn)) setTabStop(open[0]!, byKeyboard);
}

async function take(cell: number): Promise<void> {
  const mine = session;
  const scorer = game.turn;
  game = claim(game, cell);
  const line = game.last!.line;
  if (line) {
    moment = 'scored';
    draw();
    // Hold the button until the roller has passed.
    $<HTMLButtonElement>('drum').disabled = true;
    await pave(game.lines.at(-1)!);
    if (mine !== session) return;
  }
  if (game.phase === 'over') {
    if (line) await wait(500);
    if (mine !== session) return;
    moment = 'over';
    draw();
    focusDrum();
    return;
  }
  if (line && person(scorer)) {
    draw();
    focusDrum();
    return; // the Next button carries on
  }
  if (line) await wait(anyPerson() ? 1100 : 700);
  if (mine !== session) return;
  await nextTurn();
}

const focusDrum = () => { if (byKeyboard) $('drum').focus(); };

async function nextTurn(): Promise<void> {
  const mine = session;
  moment = 'ready';
  draw();
  if (person(game.turn)) return focusDrum();
  await wait(650);
  if (mine !== session) return;
  await rollDie();
  if (mine !== session) return;
  await wait(900);
  if (mine !== session) return;
  await take(chooseCell(game, rng));
}

function play(): void {
  session++;
  const size = boardSizeFor(innerWidth, innerHeight);
  game = { ...newGame(size, seats.length, rng), turn: first % seats.length };
  $('app').dataset.screen = 'game';
  $('setup').hidden = true;
  $('game').hidden = false;
  $('rule').innerHTML = `<strong>Line of 3</strong> of your own cells, any numbers, scores a point. First to ${game.target} wins.`;
  buildBoard(game);
  applyLayout(layoutFor(innerWidth, innerHeight, size));
  scrollTo(0, 0);
  void nextTurn();
}

function toSetup(): void {
  session++;
  $('app').dataset.screen = 'setup';
  $('game').hidden = true;
  $('setup').hidden = false;
  drawTerms();
  if (byKeyboard) document.querySelector<HTMLElement>('#counts [aria-pressed=true]')?.focus();
}

$('drum').addEventListener('click', () => {
  if (moment === 'ready' && person(game.turn)) void rollDie();
  else if (moment === 'scored') void nextTurn();
  else if (moment === 'over') { first++; play(); }
});

$('board').addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.cell');
  if (!b || moment !== 'claim' || !person(game.turn)) return;
  const i = Number(b.dataset.i);
  if (claimable(game).includes(i)) void take(i);
  else {
    $('hint').textContent = wrongCell(game, i);
    say(wrongCell(game, i));
  }
});

// Arrow keys move around the board; Tab reaches it once.
$('board').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  const b = (e.target as Element).closest<HTMLElement>('.cell');
  if (!step || !b) return;
  e.preventDefault();
  const i = Number(b.dataset.i);
  const r = Math.floor(i / game.size) + step[0]!;
  const c = (i % game.size) + step[1]!;
  if (r >= 0 && r < game.size && c >= 0 && c < game.size) setTabStop(r * game.size + c, true);
});

addEventListener('keydown', () => (byKeyboard = true), true);
addEventListener('pointerdown', () => (byKeyboard = false), true);

const leave = $<HTMLDialogElement>('leave');
$('quit').addEventListener('click', () => {
  if (moment === 'over' || !game.last) toSetup();
  else leave.showModal();
});
leave.addEventListener('close', () => {
  if (leave.returnValue === 'leave') toSetup();
  leave.returnValue = '';
});

addEventListener('resize', () => {
  if ($('game').hidden) drawTerms();
  else applyLayout(layoutFor(innerWidth, innerHeight, game.size), game);
});

startSetup((chosen) => {
  seats = chosen.map((s) => ({ ...s }));
  names = seats.map((_, i) => nameFor(seats, i));
  first = 0;
  play();
});
