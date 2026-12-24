import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove, bestMove, canMove, cardOf, deal, hasMoves, isSafe, maxMovable, nextAutoMove, revertMove,
  type Card, type Loc, type Move, type State,
} from '../src/engine.ts';

const c = (name: string): Card => cardOf('A23456789TJQK'.indexOf(name[0]) + 1, 'CDHS'.indexOf(name[1]));
const name = (n: Card) => 'A23456789TJQK'[n >> 2] + 'CDHS'[n & 3];
const col = (index: number): Loc => ({ zone: 'column', index });
const cell = (index: number): Loc => ({ zone: 'cell', index });
const state = (columns: string[], cells: string[] = [], foundations = [0, 0, 0, 0]): State => ({
  columns: Array.from({ length: 8 }, (_, i) => (columns[i] ? columns[i].split(' ').map(c) : [])),
  cells: Array.from({ length: 4 }, (_, i) => (cells[i] ? c(cells[i]) : null)),
  foundations,
});

test('deal #1 matches the classic Microsoft layout', () => {
  assert.deepEqual(deal(1).columns.map((x) => x.map(name).join(' ')), [
    'JD KD 2S 4C 3S 6D 6S', '2D KC KS 5C TD 8S 9C', '9H 9S 9D TS 4S 8D 2H', 'JC 5S QD QH TH QS 6H',
    '5D AD JS 4H 8H 6C', '7H QC AS AC 2C 3D', '7C KH AH 4D JH 8C', '5H 3H 3C 7S 7D TC',
  ]);
});

test('every deal holds 52 unique cards', () => {
  for (const n of [1, 617, 11982, 1_000_000]) assert.equal(new Set(deal(n).columns.flat()).size, 52);
});

test('supermove limit counts cells and columns, not an empty destination', () => {
  const s = state(['KS', 'KH', 'KD', 'KC', 'QS', 'QH'], ['2S', '3S']);
  assert.equal(maxMovable(s), 12);
  assert.equal(maxMovable(s, true), 6);
  const full = state(['KS', 'KH', 'KD', 'KC', 'QS', 'QH', 'QD', 'QC'], ['2S', '3S', '4S', '5S']);
  assert.equal(maxMovable(full), 1);
});

test('canMove enforces the supermove limit and ordering', () => {
  const cols = ['9H 8S 7H 6S', 'TC', 'KD', 'KC', 'QS', 'QH', 'QD', 'QC'];
  const m: Move = { from: col(0), to: col(1), count: 4 };
  assert.equal(canMove(state(cols, ['2S']), m), true);
  assert.equal(canMove(state(cols, ['2S', '3S']), m), false);
  assert.equal(canMove(state(['9H 8S 7S', 'TC']), { ...m, count: 3 }), false);
  assert.equal(canMove(state(['9H', 'TD']), { ...m, count: 1 }), false);
});

test('click-to-move prefers foundation, then build, then cell', () => {
  assert.equal(bestMove(state(['2H', '3S'], [], [0, 0, 1, 0]), col(0), 1)?.to.zone, 'foundation');
  assert.deepEqual(bestMove(state(['5C 2H', '3S']), col(0), 1)?.to, col(1));
  assert.deepEqual(bestMove(state(['5C 2H', '9S']), col(0), 1)?.to, cell(0));
  assert.deepEqual(bestMove(state(['5C 9H 8S', 'KS']), col(0), 2)?.to, col(2));
});

test('auto-foundation waits for both opposite-colour cards of rank - 1', () => {
  assert.equal(isSafe(state([], [], [2, 2, 2, 1]), c('3H')), false);
  assert.equal(nextAutoMove(state(['3H'], [], [2, 2, 2, 1])), null);
  assert.equal(nextAutoMove(state(['3H'], [], [2, 2, 2, 2]))?.to.index, 2);
});

test('detects a dead position', () => {
  const cols = ['KS', 'KH', 'KD', 'KC', 'JS', 'JH', 'JD', 'JC'];
  assert.equal(hasMoves(state(cols, ['9S', '9H', '9D', '9C'])), false);
  assert.equal(hasMoves(state(cols, ['TS', '9H', '9D', '9C'])), true);
});

test('random play keeps all 52 cards and undoes back to the deal', () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let n = 1; n <= 100; n++) {
    const s = deal(n);
    const done: Move[] = [];
    for (let k = 0; k < 200; k++) {
      const from = rnd(3) ? col(rnd(8)) : cell(rnd(4));
      const m = bestMove(s, from, 1 + rnd(3));
      if (!m) continue;
      assert.ok(canMove(s, m));
      applyMove(s, m);
      done.push(m);
      const placed = s.foundations.reduce((a, b) => a + b, 0);
      assert.equal(s.columns.flat().length + s.cells.filter((x) => x !== null).length + placed, 52);
    }
    while (done.length) revertMove(s, done.pop()!);
    assert.deepEqual(s, deal(n));
  }
});
