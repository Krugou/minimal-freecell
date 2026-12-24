import { isRed, rankOf, suitOf, type Card } from './engine.ts';

const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Court emblems, drawn above the suit in a 100 x 140 card. */
const COURT: Record<number, string> = {
  // Plumed cap
  11: '<path d="M30 82c0-13 8-21 20-21 7 0 13 3 16 8l-5 13z"/><path d="M62 74c2-11 9-17 19-18-2 12-7 19-17 24z"/><rect x="26" y="85" width="44" height="7" rx="2"/>',
  // Coronet
  12: '<path d="m27 65 10 11 13-17 13 17 10-11-5 18H32z"/><circle cx="27" cy="62" r="4"/><circle cx="50" cy="55" r="4.500"/><circle cx="73" cy="62" r="4"/><rect x="32" y="86" width="36" height="6" rx="2"/>',
  // Crown with cross
  13: '<path d="M47.500 48h5v5h5v5h-5v7h-5v-7h-5v-5h5z"/><path d="M31 83c-11-10-6-20 4-20 7 0 12 4 15 10 3-6 8-10 15-10 10 0 15 10 4 20z"/><rect x="30" y="86" width="40" height="6" rx="2"/>',
};

export function cardFace(c: Card): string {
  const rank = rankOf(c);
  const suit = (x: number, y: number, size: number) =>
    `<use href="#s${suitOf(c)}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
  const body = COURT[rank] ? COURT[rank] + suit(35, 98, 30) : rank === 1 ? suit(19, 58, 62) : suit(27, 68, 46);
  const ten = rank === 10 ? ' textLength="40" lengthAdjust="spacingAndGlyphs"' : '';
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><text x="8" y="37"${ten}>${RANKS[rank]}</text>${suit(63, 10, 28)}<g>${body}</g></svg>`;
}

export function createCard(c: Card): HTMLElement {
  const el = document.createElement('div');
  el.className = `card${isRed(c) ? ' red' : ''}`;
  el.dataset.card = String(c);
  el.setAttribute('role', 'button');
  el.innerHTML = cardFace(c);
  return el;
}
