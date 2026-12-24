import {
  applyMove, bestMove, canMove, cardsAt, deal, hasMoves, isDealNumber, isRun, isWon, locate, maxMovable,
  nextAutoMove, randomDeal, revertMove, suitOf, type Card, type Loc, type Move, type State, type Zone,
} from './engine.ts';
import { createCard } from './cards.ts';
import { cardName, resolveLang, setLang, t, translatePage } from './i18n.ts';
import * as sound from './audio.ts';
import { DEFAULTS, load, NO_STATS, save, type SavedGame, type Settings, type Stats } from './storage.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const board = $('board');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const FLIGHT = 220;

const settings: Settings = load('settings', DEFAULTS);
let stats: Stats = load('stats', NO_STATS);
let game: SavedGame = { deal: 0, moves: [], elapsed: 0, started: false, counted: false };
let state: State = deal(1);

// ---------------------------------------------------------------- table

const cards = Array.from({ length: 52 }, (_, c) => createCard(c));
const allLocs: Loc[] = (['cell', 'foundation', 'column'] as Zone[]).flatMap((zone) =>
  Array.from({ length: zone === 'column' ? 8 : 4 }, (_, index): Loc => ({ zone, index })));
const slots = allLocs.map((loc) => {
  const el = document.createElement('div');
  el.className = `slot ${loc.zone}`;
  if (loc.zone === 'foundation') el.innerHTML = `<svg aria-hidden="true"><use href="#s${loc.index}"/></svg>`;
  return { loc, el };
});
board.append(...slots.map((s) => s.el), ...cards);

const L = { w: 0, h: 0, gap: 0, left: 0, top: 0, tableau: 0, width: 0, height: 0, fan: 0 };

function measure(): void {
  const { clientWidth: W, clientHeight: H } = board;
  const small = W <= 640;
  const pad = small ? 6 : 16;
  const top = H < 420 ? 8 : small ? 10 : 24;
  const minGap = small ? 4 : 10;
  // Height budget: top row, a gap, and a seven-card column.
  const byHeight = (H - top * 2) / (2.16 + 6 * 0.27) / 1.4;
  L.w = Math.max(24, Math.floor(Math.min((W - pad * 2 - minGap * 7) / 8, byHeight, 132)));
  L.h = Math.round(L.w * 1.4);
  L.gap = Math.floor(Math.min((W - pad * 2 - L.w * 8) / 7, Math.max(minGap, L.w * 0.24)));
  L.left = Math.round((W - L.w * 8 - L.gap * 7) / 2);
  L.top = top;
  L.tableau = top + L.h + Math.max(10, Math.round(L.h * 0.16));
  L.width = W;
  L.height = H;
  L.fan = L.h * (small ? 0.54 : 0.31);
  board.style.setProperty('--w', `${L.w}px`);
  board.style.setProperty('--h', `${L.h}px`);
  board.style.setProperty('--r', `${Math.max(4, Math.round(L.w * 0.075))}px`);
  for (const { loc, el } of slots) {
    const p = position(loc, 0);
    el.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }
}

function position(loc: Loc, depth: number): { x: number; y: number } {
  const col = loc.zone === 'foundation' ? loc.index + 4 : loc.index;
  const x = L.left + col * (L.w + L.gap);
  if (loc.zone !== 'column') return { x, y: L.top };
  const n = state.columns[loc.index].length;
  const fan = n > 1 ? Math.min(L.fan, (L.height - 10 - L.h - L.tableau) / (n - 1)) : 0;
  return { x, y: L.tableau + Math.round(depth * fan) };
}

let settle = 0;

/** Place every card. `flights` maps moving cards to a start delay in ms; they fly above the rest. */
function render(flights: Map<Card, number> = new Map()): void {
  clearTimeout(settle);
  const base: number[] = [];
  let last = 0;
  let order = 0;
  for (const c of flights.keys()) {
    cards[c].style.setProperty('--order', String(1000 + order++));
  }
  cards.forEach((el, c) => {
    const { loc, count } = locate(state, c);
    const column = loc.zone === 'column' ? state.columns[loc.index] : null;
    const depth = column ? column.length - count : 0;
    const p = position(loc, depth);
    const rank = (c >> 2) + 1;
    base[c] = column ? depth + 1 : loc.zone === 'foundation' ? rank : 1;
    const delay = reducedMotion.matches ? 0 : flights.get(c) ?? 0;
    last = Math.max(last, delay);
    el.classList.remove('drag');
    el.style.transitionDelay = `${delay}ms`;
    el.style.zIndex = flights.has(c) ? 'var(--order)' : String(base[c]);
    el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    const live = loc.zone !== 'foundation' && isRun(cardsAt(state, loc, count));
    el.classList.toggle('live', live);
    el.classList.toggle('covered', !!column && count > 1);
    el.tabIndex = live ? 0 : -1;
    const buried = loc.zone === 'foundation' && rank < state.foundations[loc.index];
    if (!buried) el.classList.remove('buried');
    el.toggleAttribute('aria-hidden', buried);
    el.dataset.buried = buried ? '1' : '';
  });
  settle = window.setTimeout(() => {
    cards.forEach((el, c) => {
      el.style.transitionDelay = '0ms';
      el.style.zIndex = String(base[c]);
      el.classList.toggle('buried', el.dataset.buried === '1');
    });
  }, last + FLIGHT + 20);
}

function renderStatus(): void {
  const count = game.moves.filter((m) => !m.auto).length;
  $('moves').textContent = String(count);
  $('deal-no').textContent = `#${game.deal}`;
  $('streak').textContent = String(stats.streak);
  $<HTMLButtonElement>('undo').disabled = !game.moves.length || isWon(state);
  $<HTMLButtonElement>('restart').disabled = !game.moves.length;
  renderTime();
}

// ---------------------------------------------------------------- timer

const formatTime = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
};
const renderTime = () => { $('time').textContent = formatTime(game.elapsed); };

let lastTick = performance.now();
/** Bank the time since the last tick, unless the game is idle, solved, hidden or behind a dialog. */
function tick(running = !document.hidden && !document.querySelector('dialog[open]')): void {
  const now = performance.now();
  if (running && game.started && !isWon(state)) game.elapsed += now - lastTick;
  lastTick = now;
  renderTime();
}
setInterval(tick, 250);
const saveGame = () => save('game', game);
document.addEventListener('visibilitychange', () => { tick(document.hidden); saveGame(); });
addEventListener('pagehide', saveGame);

// ---------------------------------------------------------------- toast

let toastTimer = 0;
function toast(text: string, action?: { label: string; run: () => void }, sticky = false): void {
  const el = $('toast');
  clearTimeout(toastTimer);
  el.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { hideToast(); action.run(); };
    el.append(b);
  }
  el.classList.add('show');
  if (!sticky) toastTimer = window.setTimeout(hideToast, action ? 6000 : 2600);
}
function hideToast(): void {
  clearTimeout(toastTimer);
  $('toast').classList.remove('show');
}

// ---------------------------------------------------------------- moves

function record(m: Move): void {
  applyMove(state, m);
  game.moves.push(m);
}

/** Send every safe card up, adding each to `flights` one beat after the previous. */
function autoFoundation(flights: Map<Card, number>, start: number): void {
  if (!settings.auto) return;
  let delay = start;
  for (let m = nextAutoMove(state); m; m = nextAutoMove(state)) {
    const [c] = cardsAt(state, m.from);
    flights.delete(c); // Re-insert so later flights stack above earlier ones.
    flights.set(c, delay);
    record(m);
    sound.snap((delay + FLIGHT * 0.7) / 1000);
    delay += 90;
  }
}

function play(m: Move, dragged = false): void {
  tick();
  hideToast();
  const flights = new Map(cardsAt(state, m.from, m.count).map((c, i) => [c, dragged ? 0 : i * 12]));
  record(m);
  game.started = true;
  if (!dragged) sound.slide();
  sound.snap(dragged ? 0 : 0.15);
  autoFoundation(flights, dragged ? 90 : 170);
  render(flights);
  afterMove(Math.max(...flights.values()));
}

function afterMove(delay: number): void {
  if (isWon(state)) win(delay);
  else if (!hasMoves(state)) toast(t('noMoves'), { label: t('undo'), run: undo }, true);
  renderStatus();
  saveGame();
}

function undo(): void {
  if (!game.moves.length || isWon(state)) return;
  tick();
  hideToast();
  const flights = new Map<Card, number>();
  let m: Move | undefined;
  do {
    m = game.moves.pop();
    if (!m) break;
    const moved = cardsAt(state, m.to, m.count);
    revertMove(state, m);
    for (const c of moved) flights.set(c, 0);
  } while (m.auto);
  sound.slide();
  render(flights);
  renderStatus();
  saveGame();
}

function win(delay: number): void {
  const counted = game.counted;
  const record = !counted && (stats.bestTime === null || game.elapsed < stats.bestTime);
  if (!counted) {
    stats.won++;
    stats.streak++;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
    if (record) stats.bestTime = game.elapsed;
    save('stats', stats);
    game.counted = true;
  }
  const played = game.moves.filter((m) => !m.auto).length;
  $('win-text').textContent = counted
    ? t('winReplay', game.deal)
    : t(record && stats.won > 1 ? 'winFastest' : 'winText', game.deal);
  grid('win-grid', [[formatTime(game.elapsed), t('time')], [played, t('moves')], [stats.streak, t('winStreak')]]);
  const wait = (reducedMotion.matches ? 0 : delay + FLIGHT) + 250;
  sound.fanfare(wait / 1000);
  const solved = game;
  setTimeout(async () => {
    if (game !== solved || !isWon(state)) return;
    const choice = await ask('dlg-win');
    if (choice === 'new') startDeal(randomDeal());
    else if (choice === 'again') restart();
  }, wait);
}

// ---------------------------------------------------------------- games

function dealOut(): void {
  hideToast();
  // Gather the deck below the table, then deal row by row.
  for (const el of cards) {
    el.classList.add('drag');
    el.style.transform = `translate(${(L.width - L.w) / 2}px, ${L.height + 20}px)`;
  }
  void board.offsetHeight;
  const flights = new Map<Card, number>();
  for (let row = 0; row < 7; row++) {
    for (const col of state.columns) if (row < col.length) flights.set(col[row], flights.size * 9);
  }
  for (let i = 0; i < 6; i++) sound.slide(i * 0.08);
  render(flights);
  renderStatus();
  saveGame();
}

function startDeal(n: number): void {
  // Leaving an unfinished game is a loss.
  if (game.started && !game.counted) {
    stats.lost++;
    stats.streak = 0;
    save('stats', stats);
  }
  game = { deal: n, moves: [], elapsed: 0, started: false, counted: false };
  state = deal(n);
  history.replaceState(null, '', `#${n}`);
  dealOut();
}

function restart(): void {
  if (!game.moves.length) return;
  tick();
  const before = { ...game };
  const canRestore = !isWon(state);
  state = deal(game.deal);
  // A solved deal starts afresh; an unfinished attempt stays on the clock.
  game = { ...game, moves: [], elapsed: canRestore ? game.elapsed : 0, started: canRestore };
  dealOut();
  if (!canRestore) return;
  toast(t('restarted'), {
    label: t('undo'),
    run: () => {
      if (game.deal !== before.deal || game.moves.length) return;
      game = { ...before, elapsed: game.elapsed };
      for (const m of game.moves) applyMove(state, m);
      render(new Map(game.moves.flatMap((m) => cardsAt(state, m.to, m.count)).map((c) => [c, 0])));
      renderStatus();
      saveGame();
    },
  });
}

/** Switch deals, confirming first when it would cost the player a loss. */
async function requestDeal(n: number, label: string): Promise<void> {
  if (document.querySelector('dialog[open]')) return;
  if (game.started && !game.counted) {
    $('confirm-text').textContent = t('leaveText', game.deal);
    $('confirm-ok').textContent = label;
    if ((await ask('dlg-confirm')) !== 'ok') {
      history.replaceState(null, '', `#${game.deal}`);
      return;
    }
  }
  startDeal(n);
}

const hashDeal = (): number | null => {
  const n = Number(location.hash.slice(1));
  return isDealNumber(n) ? n : null;
};

function resume(): boolean {
  const saved = load<SavedGame>('game', game);
  if (!isDealNumber(saved.deal) || !Array.isArray(saved.moves)) return false;
  try {
    const s = deal(saved.deal);
    for (const m of saved.moves) {
      if (!canMove(s, m)) return false;
      applyMove(s, m);
    }
    state = s;
    game = { ...saved, elapsed: Number(saved.elapsed) || 0 };
    return !isWon(s);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- dialogs

function ask(id: string): Promise<string> {
  const d = $<HTMLDialogElement>(id);
  tick();
  d.returnValue = '';
  d.showModal();
  return new Promise((done) => d.addEventListener('close', () => { tick(false); done(d.returnValue); }, { once: true }));
}

function grid(id: string, items: [string | number, string][]): void {
  $(id).replaceChildren(...items.map(([value, label]) => {
    const div = document.createElement('div');
    const b = document.createElement('b');
    const span = document.createElement('span');
    b.textContent = String(value);
    span.textContent = label;
    div.append(b, span);
    return div;
  }));
}

function renderStats(): void {
  const total = stats.won + stats.lost;
  grid('stats-grid', [
    [stats.won, t('won')], [stats.lost, t('lost')], [total ? `${Math.round((stats.won / total) * 100)}%` : '–', t('winRate')],
    [stats.streak, t('winStreak')], [stats.bestStreak, t('bestStreak')],
    [stats.bestTime === null ? '–' : formatTime(stats.bestTime), t('bestTime')],
  ]);
}

function applySettings(): void {
  const lang = resolveLang(settings.lang);
  setLang(lang);
  translatePage();
  cards.forEach((el, c) => el.setAttribute('aria-label', cardName(c)));
  for (const r of document.querySelectorAll<HTMLInputElement>('[name=lang]')) r.checked = r.value === lang;
  document.documentElement.dataset.theme = settings.theme;
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--bar').trim();
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', bar);
  sound.setSound(settings.sound);
  $('mute').classList.toggle('muted', !settings.sound);
  $('mute').setAttribute('aria-pressed', String(settings.sound));
  $<HTMLInputElement>('opt-sound').checked = settings.sound;
  $<HTMLInputElement>('opt-auto').checked = settings.auto;
  for (const r of document.querySelectorAll<HTMLInputElement>('[name=theme]')) r.checked = r.value === settings.theme;
  save('settings', settings);
}

function toggleSound(): void {
  settings.sound = !settings.sound;
  applySettings();
  sound.snap();
}

const newGame = () => void requestDeal(randomDeal(), t('newGame'));

$('undo').onclick = undo;
$('restart').onclick = restart;
$('new').onclick = newGame;
$('mute').onclick = toggleSound;
$('stats').onclick = () => { renderStats(); void ask('dlg-stats'); };
$('settings').onclick = () => void ask('dlg-settings');
$('opt-sound').onchange = toggleSound;
$('opt-auto').onchange = () => { settings.auto = !settings.auto; applySettings(); };
for (const r of document.querySelectorAll<HTMLInputElement>('[name=theme]')) {
  r.onchange = () => { settings.theme = r.value; applySettings(); };
}
for (const r of document.querySelectorAll<HTMLInputElement>('[name=lang]')) {
  r.onchange = () => { settings.lang = r.value; hideToast(); applySettings(); };
}
$('reset-stats').onclick = () => {
  const before = stats;
  stats = { ...NO_STATS };
  save('stats', stats);
  renderStats();
  renderStatus();
  $<HTMLDialogElement>('dlg-stats').close();
  toast(t('statsReset'), { label: t('undo'), run: () => { stats = before; save('stats', stats); renderStatus(); } });
};

const dealInput = $<HTMLInputElement>('deal-input');
const parseDeal = () => Number(dealInput.value.replace(/[#,\s]/g, '') || NaN);
$('deal').onclick = async () => {
  dealInput.value = String(game.deal);
  $('deal-error').textContent = '';
  const choice = ask('dlg-deal');
  dealInput.select();
  if ((await choice) === 'ok') void requestDeal(parseDeal(), t('playDeal'));
};
dealInput.form!.addEventListener('submit', (e) => {
  if (isDealNumber(parseDeal())) return;
  e.preventDefault();
  $('deal-error').textContent = t('dealError');
});
$('dlg-deal').querySelector<HTMLButtonElement>('.close')!.onclick = () => $<HTMLDialogElement>('dlg-deal').close();
$('share').onclick = async () => {
  const url = `${location.href.split('#')[0]}#${game.deal}`;
  let copied = true;
  try { await navigator.clipboard.writeText(url); } catch { copied = false; }
  $('share').textContent = t(copied ? 'copied' : 'copyFailed');
  setTimeout(() => { $('share').textContent = t('copyLink'); }, 2000);
};
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}

// ---------------------------------------------------------------- pointer and keyboard

interface Press { card: Card; loc: Loc; group: Card[]; valid: boolean; x: number; y: number; id: number; dragging: boolean }
let press: Press | null = null;

function refuse(group: Card[]): void {
  sound.nope();
  for (const c of group) {
    cards[c].classList.remove('no');
    void cards[c].offsetWidth;
    cards[c].classList.add('no');
  }
}
board.addEventListener('animationend', (e) => (e.target as Element).classList.remove('no'));

const limitText = (n: number) => t(n === 1 ? 'limitOne' : 'limit', n);

/** Is some destination ruled out only by the supermove limit? Returns that limit. */
function limitFor(from: Loc, count: number, to: Loc[]): number | null {
  const blocked = to.filter((l) => l.zone === 'column' && canMove(state, { from, to: l, count }, true));
  if (!blocked.length) return null;
  return Math.max(...blocked.map((l) => maxMovable(state, !state.columns[l.index].length)));
}

function smartMove(card: Card): void {
  const { loc, count } = locate(state, card);
  if (loc.zone === 'foundation') return;
  const m = bestMove(state, loc, count);
  if (m) return play(m);
  refuse(cardsAt(state, loc, count));
  const limit = limitFor(loc, count, allLocs);
  if (limit !== null && limit < count) toast(limitText(limit));
}

board.addEventListener('pointerdown', (e) => {
  if (press || e.button !== 0) return;
  const el = (e.target as Element).closest<HTMLElement>('.card');
  if (!el) return;
  const card = Number(el.dataset.card);
  const { loc, count } = locate(state, card);
  if (loc.zone === 'foundation') return;
  const group = cardsAt(state, loc, count);
  press = { card, loc, group, valid: isRun(group), x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false };
  board.setPointerCapture(e.pointerId);
});

function targets(p: Press): Loc[] {
  return allLocs.filter((to) => canMove(state, { from: p.loc, to, count: p.group.length }));
}

board.addEventListener('pointermove', (e) => {
  if (!press || e.pointerId !== press.id || !press.valid) return;
  const dx = e.clientX - press.x;
  const dy = e.clientY - press.y;
  if (!press.dragging) {
    if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 5 : 9)) return;
    press.dragging = true;
    press.group.forEach((c, i) => {
      cards[c].classList.add('drag');
      cards[c].style.zIndex = String(2000 + i);
      cards[c].style.transitionDelay = '0ms';
    });
    if (press.loc.zone === 'column') {
      const below = state.columns[press.loc.index].at(-1 - press.group.length);
      if (below !== undefined) cards[below].classList.remove('covered');
    }
    for (const to of targets(press)) {
      const top = to.zone === 'column' ? state.columns[to.index].at(-1) : undefined;
      const el = top === undefined ? slots.find((s) => s.loc.zone === to.zone && s.loc.index === to.index)!.el : cards[top];
      el.classList.add('target');
    }
    const top = state.foundations[suitOf(press.card)];
    if (top && targets(press).some((to) => to.zone === 'foundation')) {
      cards[(top - 1) * 4 + suitOf(press.card)].classList.add('target');
    }
  }
  const depth = press.loc.zone === 'column' ? state.columns[press.loc.index].length - press.group.length : 0;
  press.group.forEach((c, i) => {
    const p = position(press!.loc, depth + i);
    cards[c].style.transform = `translate(${p.x + dx}px, ${p.y + dy}px)`;
  });
});

/** Place cards without animation, for first paint and resizes. */
function renderStill(): void {
  board.classList.add('still');
  render();
  void board.offsetHeight;
  board.classList.remove('still');
}

/** Fraction of the dragged card's width/height covering a drop zone. Columns catch drops all the way down. */
function overlap(x: number, y: number, to: Loc): number {
  const p = position(to, 0);
  const ox = Math.min(x, p.x) + L.w - Math.max(x, p.x);
  const oy = to.zone === 'column'
    ? Math.min(L.h, y + L.h - p.y)
    : Math.min(y, p.y) + L.h - Math.max(y, p.y);
  return ox > 0 && oy > 0 ? (ox * oy) / (L.w * L.h) : 0;
}

function endPress(e: PointerEvent, cancelled: boolean): void {
  if (!press || e.pointerId !== press.id) return;
  const p = press;
  press = null;
  for (const el of board.querySelectorAll('.target')) el.classList.remove('target');
  if (!p.dragging) {
    const still = Math.hypot(e.clientX - p.x, e.clientY - p.y) < 12;
    if (!cancelled && still) p.valid ? smartMove(p.card) : refuse(p.group.slice(0, 1));
    return;
  }
  const count = p.group.length;
  const depth = p.loc.zone === 'column' ? state.columns[p.loc.index].length - count : 0;
  const start = position(p.loc, depth);
  const x = start.x + e.clientX - p.x;
  const y = start.y + e.clientY - p.y;
  const near = cancelled ? [] : allLocs
    .map((to) => ({ to, area: overlap(x, y, to) }))
    .filter((n) => n.area > 0.2)
    .sort((a, b) => b.area - a.area)
    .map((n) => n.to);
  const to = near.find((l) => canMove(state, { from: p.loc, to: l, count }));
  if (to) return play({ from: p.loc, to, count }, true);
  render(new Map(p.group.map((c) => [c, 0])));
  sound.slide();
  const limit = limitFor(p.loc, count, near);
  if (limit !== null) toast(limitText(limit));
}
board.addEventListener('pointerup', (e) => endPress(e, false));
board.addEventListener('pointercancel', (e) => endPress(e, true));
board.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || press || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    return;
  }
  const card = (e.target as Element).closest<HTMLElement>('.card');
  if (card && (k === 'enter' || k === ' ')) {
    e.preventDefault();
    smartMove(Number(card.dataset.card));
  } else if (e.repeat && k !== 'u') return;
  else if (k === 'u') undo();
  else if (k === 'r') restart();
  else if (k === 'n') newGame();
  else if (k === 'm') toggleSound();
});

// ---------------------------------------------------------------- start

applySettings();
measure();
const linked = hashDeal();
if (resume()) {
  renderStill();
  renderStatus();
  if (linked && linked !== game.deal) void requestDeal(linked, t('playDealNo', linked));
  else history.replaceState(null, '', `#${game.deal}`);
} else {
  // Nothing valid to resume. A solved game is already counted, so it never becomes a loss.
  game = { deal: 0, moves: [], elapsed: 0, started: false, counted: false };
  startDeal(linked ?? randomDeal());
}
new ResizeObserver(() => {
  if (board.clientWidth === L.width && board.clientHeight === L.height) return;
  measure();
  renderStill();
}).observe(board);
addEventListener('hashchange', () => {
  const n = hashDeal();
  if (n && n !== game.deal) void requestDeal(n, t('playDealNo', n));
  else history.replaceState(null, '', `#${game.deal}`);
});
