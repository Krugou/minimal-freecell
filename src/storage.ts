import type { Move } from './engine.ts';

export interface Stats { won: number; lost: number; streak: number; bestStreak: number; bestTime: number | null }
export interface Settings { theme: string; sound: boolean; auto: boolean; /** Empty follows the browser. */ lang: string }
export interface SavedGame {
  deal: number;
  moves: Move[];
  elapsed: number;
  /** A move has been made, so leaving counts as a loss. */
  started: boolean;
  /** This deal already produced a result; replays do not count again. */
  counted: boolean;
}

export const NO_STATS: Stats = { won: 0, lost: 0, streak: 0, bestStreak: 0, bestTime: null };
export const DEFAULTS: Settings = { theme: 'charcoal', sound: true, auto: true, lang: '' };

const key = (name: string) => `minimal-freecell:${name}`;

/** Storage may be blocked or corrupted; the game must still run. */
export function load<T extends object>(name: string, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(name)) ?? 'null');
    return value && typeof value === 'object' ? { ...fallback, ...value } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

export function save(name: string, value: object): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value));
  } catch { /* private mode or quota: play on without saving */ }
}
