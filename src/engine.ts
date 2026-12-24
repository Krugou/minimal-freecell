/** Pure FreeCell rules. No DOM access, so everything here is unit-testable. */

/** 0..51, ordered AC AD AH AS 2C ... KS (the order the classic deal numbers rely on). */
export type Card = number;
export type Zone = 'cell' | 'foundation' | 'column';
export interface Loc { zone: Zone; index: number }
export interface Move { from: Loc; to: Loc; count: number; auto?: boolean }
export interface State {
  cells: (Card | null)[];
  /** Highest rank placed per suit; 0 means empty. */
  foundations: number[];
  columns: Card[][];
}

export const MAX_DEAL = 1_000_000;
/** The only deals in 1..1,000,000 known to be impossible; never picked at random. */
const UNSOLVABLE = new Set([11982, 146692, 186216, 455889, 495505, 512118, 517776, 781948]);

export const rankOf = (c: Card): number => (c >> 2) + 1;
export const suitOf = (c: Card): number => c & 3;
export const isRed = (c: Card): boolean => suitOf(c) === 1 || suitOf(c) === 2;
export const cardOf = (rank: number, suit: number): Card => (rank - 1) * 4 + suit;

export const isDealNumber = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAX_DEAL;

export function randomDeal(): number {
  let n: number;
  do n = 1 + Math.floor(Math.random() * MAX_DEAL);
  while (UNSOLVABLE.has(n));
  return n;
}

/** The classic Microsoft FreeCell shuffle, so deal numbers match other FreeCell games. */
export function deal(seed: number): State {
  let r = seed;
  const deck = Array.from({ length: 52 }, (_, i) => i);
  const columns: Card[][] = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < 52; i++) {
    r = (Math.imul(r, 214013) + 2531011) & 0x7fffffff;
    const left = 52 - i;
    const j = (r >> 16) % left;
    columns[i % 8].push(deck[j]);
    deck[j] = deck[left - 1];
  }
  return { cells: [null, null, null, null], foundations: [0, 0, 0, 0], columns };
}

/** Can `upper` be placed on `lower` in the tableau? */
export const stacks = (upper: Card, lower: Card): boolean =>
  rankOf(upper) === rankOf(lower) - 1 && isRed(upper) !== isRed(lower);

export function isRun(cards: Card[]): boolean {
  return cards.length > 0 && cards.every((c, i) => i === 0 || stacks(c, cards[i - 1]));
}

/**
 * Supermove limit: (empty cells + 1) * 2^(empty columns).
 * An empty destination column cannot double as a staging area, so it is not counted.
 */
export function maxMovable(s: State, toEmptyColumn = false): number {
  const cells = s.cells.filter((c) => c === null).length;
  const cols = s.columns.filter((c) => c.length === 0).length - (toEmptyColumn ? 1 : 0);
  return (cells + 1) * 2 ** Math.max(0, cols);
}

export function cardsAt(s: State, loc: Loc, count = 1): Card[] {
  if (loc.zone === 'column') return s.columns[loc.index].slice(-count);
  if (loc.zone === 'cell') {
    const c = s.cells[loc.index];
    return c === null ? [] : [c];
  }
  const rank = s.foundations[loc.index];
  return rank ? [cardOf(rank, loc.index)] : [];
}

export function locate(s: State, card: Card): { loc: Loc; count: number } {
  const cell = s.cells.indexOf(card);
  if (cell >= 0) return { loc: { zone: 'cell', index: cell }, count: 1 };
  for (let i = 0; i < 8; i++) {
    const at = s.columns[i].indexOf(card);
    if (at >= 0) return { loc: { zone: 'column', index: i }, count: s.columns[i].length - at };
  }
  return { loc: { zone: 'foundation', index: suitOf(card) }, count: 1 };
}

export const fitsFoundation = (s: State, c: Card): boolean => s.foundations[suitOf(c)] === rankOf(c) - 1;

export function canMove(s: State, m: Move, ignoreLimit = false): boolean {
  const { from, to, count } = m;
  if (from.zone === 'foundation' || count < 1) return false;
  if (from.zone === to.zone && (from.zone === 'cell' || from.index === to.index)) return false;
  const cards = cardsAt(s, from, count);
  if (cards.length !== count || !isRun(cards)) return false;
  if (to.zone === 'cell') return count === 1 && s.cells[to.index] === null;
  if (to.zone === 'foundation') {
    return count === 1 && to.index === suitOf(cards[0]) && fitsFoundation(s, cards[0]);
  }
  const target = s.columns[to.index];
  if (target.length && !stacks(cards[0], target[target.length - 1])) return false;
  return ignoreLimit || count <= maxMovable(s, target.length === 0);
}

function take(s: State, loc: Loc, count: number): Card[] {
  const cards = cardsAt(s, loc, count);
  if (loc.zone === 'column') s.columns[loc.index].length -= count;
  else if (loc.zone === 'cell') s.cells[loc.index] = null;
  else s.foundations[loc.index]--;
  return cards;
}

function put(s: State, loc: Loc, cards: Card[]): void {
  if (loc.zone === 'column') s.columns[loc.index].push(...cards);
  else if (loc.zone === 'cell') s.cells[loc.index] = cards[0];
  else s.foundations[loc.index]++;
}

export const applyMove = (s: State, m: Move): void => put(s, m.to, take(s, m.from, m.count));
export const revertMove = (s: State, m: Move): void => put(s, m.from, take(s, m.to, m.count));

/** Length of the ordered run at the bottom of a column. */
export function runLength(col: Card[]): number {
  let n = Math.min(1, col.length);
  while (n < col.length && stacks(col[col.length - n], col[col.length - n - 1])) n++;
  return n;
}

/** Click-to-move: foundation, then tableau build, then free cell, then empty column. */
export function bestMove(s: State, from: Loc, count: number): Move | null {
  const legal = (zone: Zone, index: number): Move | null => {
    const m: Move = { from, to: { zone, index }, count };
    return canMove(s, m) ? m : null;
  };
  const [card] = cardsAt(s, from, count);
  if (card === undefined) return null;

  const home = legal('foundation', suitOf(card));
  if (home) return home;

  const builds = s.columns
    .map((col, i) => ({ i, run: runLength(col) }))
    .filter(({ i, run }) => run > 0 && legal('column', i))
    .sort((a, b) => b.run - a.run);
  if (builds.length) return legal('column', builds[0].i);

  const cell = s.cells.indexOf(null);
  if (cell >= 0) {
    const m = legal('cell', cell);
    if (m) return m;
  }
  // Moving a whole column to another empty column achieves nothing.
  const wholeColumn = from.zone === 'column' && s.columns[from.index].length === count;
  const empty = s.columns.findIndex((c) => c.length === 0);
  return empty >= 0 && !wholeColumn ? legal('column', empty) : null;
}

/** Safe when both opposite-colour cards one rank lower are already on the foundations. */
export function isSafe(s: State, c: Card): boolean {
  const opposite = isRed(c) ? [0, 3] : [1, 2];
  return opposite.every((suit) => s.foundations[suit] >= rankOf(c) - 1);
}

export function nextAutoMove(s: State): Move | null {
  const sources: Loc[] = [
    ...s.cells.map((_, index): Loc => ({ zone: 'cell', index })),
    ...s.columns.map((_, index): Loc => ({ zone: 'column', index })),
  ];
  let best: Move | null = null;
  let bestRank = 99;
  for (const from of sources) {
    const [c] = cardsAt(s, from);
    if (c === undefined || !fitsFoundation(s, c) || !isSafe(s, c) || rankOf(c) >= bestRank) continue;
    best = { from, to: { zone: 'foundation', index: suitOf(c) }, count: 1, auto: true };
    bestRank = rankOf(c);
  }
  return best;
}

export const isWon = (s: State): boolean => s.foundations.every((r) => r === 13);

export function hasMoves(s: State): boolean {
  if (s.cells.includes(null) || s.columns.some((c) => !c.length)) return true;
  const tops = s.columns.map((c) => c[c.length - 1]);
  return [...tops, ...(s.cells as Card[])].some((c) => fitsFoundation(s, c) || tops.some((t) => stacks(c, t)));
}
