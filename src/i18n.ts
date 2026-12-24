import { rankOf, suitOf, type Card } from './engine.ts';

export type Lang = 'en' | 'fi';

const en = {
  deal: 'Deal', dealTitle: 'Choose or share a deal', time: 'Time', moves: 'Moves', streak: 'Streak',
  controls: 'Game controls', table: 'FreeCell table',
  undo: 'Undo', undoTitle: 'Undo (U or Ctrl+Z)', restart: 'Restart', restartTitle: 'Restart this deal (R)',
  newGame: 'New game', newGameTitle: 'New game (N)', sound: 'Sound', statistics: 'Statistics', settings: 'Settings',
  dealNumber: 'Deal number', dealHelp: 'Every number from 1 to 1,000,000 is always the same deal.',
  playDeal: 'Play deal', play: 'Play', close: 'Close',
  copyLink: 'Copy link to this deal', copied: 'Link copied', copyFailed: 'Copy from the address bar',
  dealError: 'Enter a whole number from 1 to 1,000,000.',
  leaveTitle: 'Leave this game?', keepPlaying: 'Keep playing',
  leaveText: "Deal #{n} isn't solved yet. Leaving counts as a loss and ends your streak.",
  playDealNo: 'Play deal #{n}',
  resetStats: 'Reset statistics', statsReset: 'Statistics reset.', done: 'Done',
  won: 'Won', lost: 'Lost', winRate: 'Win rate', winStreak: 'Win streak', bestStreak: 'Best streak', bestTime: 'Best time',
  tableColour: 'Table', charcoal: 'Charcoal', green: 'Green', navy: 'Navy', language: 'Language',
  auto: 'Auto-foundation', autoHelp: 'Send cards up once they can no longer be needed below',
  solved: 'Solved', replay: 'Replay deal', winText: 'Deal #{n}.', winFastest: 'Deal #{n}, your fastest yet.',
  winReplay: "Deal #{n} again. Replays don't change your statistics.",
  noMoves: 'No legal moves left.', restarted: 'Deal restarted.',
  limitOne: 'Only 1 card can move at once right now.', limit: 'Only {n} cards can move at once right now.',
};
export type Key = keyof typeof en;

const fi: Record<Key, string> = {
  deal: 'Jako', dealTitle: 'Valitse jako tai kopioi linkki', time: 'Aika', moves: 'Siirrot', streak: 'Putki',
  controls: 'Pelin ohjaimet', table: 'FreeCell-pöytä',
  undo: 'Kumoa', undoTitle: 'Kumoa (U tai Ctrl+Z)', restart: 'Alusta', restartTitle: 'Aloita sama jako alusta (R)',
  newGame: 'Uusi peli', newGameTitle: 'Uusi peli (N)', sound: 'Äänet', statistics: 'Tilastot', settings: 'Asetukset',
  dealNumber: 'Jaon numero', dealHelp: 'Sama numero väliltä 1–1 000 000 antaa aina saman jaon.',
  playDeal: 'Pelaa jako', play: 'Pelaa', close: 'Sulje',
  copyLink: 'Kopioi linkki tähän jakoon', copied: 'Linkki kopioitu', copyFailed: 'Kopioi osoiteriviltä',
  dealError: 'Anna kokonaisluku väliltä 1–1 000 000.',
  leaveTitle: 'Lopetetaanko peli?', keepPlaying: 'Jatka peliä',
  leaveText: 'Jako #{n} on vielä kesken. Lopettaminen lasketaan tappioksi ja katkaisee voittoputken.',
  playDealNo: 'Pelaa jako #{n}',
  resetStats: 'Nollaa tilastot', statsReset: 'Tilastot nollattu.', done: 'Valmis',
  won: 'Voitot', lost: 'Tappiot', winRate: 'Voittoprosentti', winStreak: 'Voittoputki', bestStreak: 'Paras putki', bestTime: 'Paras aika',
  tableColour: 'Pöytä', charcoal: 'Hiili', green: 'Vihreä', navy: 'Sininen', language: 'Kieli',
  auto: 'Automaattinen nosto', autoHelp: 'Siirrä kortit peruspinoihin, kun niitä ei enää tarvita pöydällä',
  solved: 'Ratkaistu', replay: 'Pelaa uudelleen', winText: 'Jako #{n}.', winFastest: 'Jako #{n}, nopein aikasi tähän mennessä.',
  winReplay: 'Jako #{n} uudelleen. Uusinnat eivät muuta tilastoja.',
  noMoves: 'Ei enää sallittuja siirtoja.', restarted: 'Jako aloitettu alusta.',
  limitOne: 'Voit nyt siirtää vain yhden kortin kerrallaan.', limit: 'Voit nyt siirtää enintään {n} korttia kerrallaan.',
};

let lang: Lang = 'en';

/** An explicit choice wins; otherwise Finnish when it is the browser's language. */
export const resolveLang = (chosen: string): Lang =>
  chosen === 'fi' || chosen === 'en' ? chosen : /^fi\b/i.test(navigator.language) ? 'fi' : 'en';
export const setLang = (l: Lang): void => { lang = l; };

export const t = (key: Key, n?: number): string => (lang === 'fi' ? fi : en)[key].replace('{n}', String(n));

/** data-t sets text; data-t-title sets the tooltip; data-t-label sets the accessible name. */
export function translatePage(): void {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t(el.dataset.tTitle as Key);
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) {
    el.setAttribute('aria-label', t(el.dataset.tLabel as Key));
  }
}

const RANK_NAMES = {
  en: { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' } as Record<number, string>,
  fi: { 1: 'ässä', 11: 'sotamies', 12: 'rouva', 13: 'kuningas' } as Record<number, string>,
};
const SUIT_NAMES = { en: ['clubs', 'diamonds', 'hearts', 'spades'], fi: ['Risti', 'Ruutu', 'Hertta', 'Pata'] };

export function cardName(c: Card): string {
  const rank = rankOf(c);
  const suit = SUIT_NAMES[lang][suitOf(c)];
  const name = RANK_NAMES[lang][rank];
  if (lang === 'fi') return name ? suit + name : `${suit} ${rank}`; // Herttarouva, Hertta 7
  return `${name ?? rank} of ${suit}`;
}
