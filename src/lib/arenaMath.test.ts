import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRACTICE_GEMS,
  buildPracticeJackpotField,
  createInitialPracticeBank,
  drawWeightedJackpotWinner,
  filterAndSortRapPets,
  flipPracticeCoin,
  loadPracticeBank,
  rollPracticeDicePair,
  savePracticeBank,
  settlePracticeMatch,
} from './arenaMath.ts';
import type { PetItem } from '../types.ts';

test('practice bank loads default when storage missing and round-trips safely', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const initial = loadPracticeBank(mockStorage);
  assert.equal(initial.gems, DEFAULT_PRACTICE_GEMS);

  const afterWin = settlePracticeMatch(initial, 10_000_000, 20_000_000);
  assert.equal(afterWin.gems, DEFAULT_PRACTICE_GEMS + 10_000_000);
  assert.equal(afterWin.won, 1);
  assert.equal(afterWin.biggestWin, 10_000_000);

  savePracticeBank(afterWin, mockStorage);
  const reloaded = loadPracticeBank(mockStorage);
  assert.deepEqual(reloaded, afterWin);
});

test('settlePracticeMatch handles losses without going below zero', () => {
  const start = { ...createInitialPracticeBank(), gems: 5_000 };
  const afterLoss = settlePracticeMatch(start, 5_000, 0);
  assert.equal(afterLoss.gems, 0);
  assert.equal(afterLoss.lost, 1);
  assert.equal(afterLoss.netProfit, -5_000);
});

test('rollPracticeDicePair produces bounded 1-6 rolls and accurate winner', () => {
  const fixedLeftWins = [0.99, 0.99, 0.01, 0.01];
  let idx = 0;
  const res = rollPracticeDicePair(() => fixedLeftWins[idx++] ?? 0.5);
  assert.equal(res.left1, 6);
  assert.equal(res.left2, 6);
  assert.equal(res.right1, 1);
  assert.equal(res.right2, 1);
  assert.equal(res.round.leftTotal, 12);
  assert.equal(res.round.rightTotal, 2);
  assert.equal(res.round.winner, 'left');
});

test('flipPracticeCoin resolves Ruby < 0.5 and Sapphire >= 0.5', () => {
  const winRuby = flipPracticeCoin('Ruby', 2_500_000, () => 0.12);
  assert.equal(winRuby.winningSide, 'Ruby');
  assert.equal(winRuby.won, true);
  assert.equal(winRuby.payout, 5_000_000);

  const loseRuby = flipPracticeCoin('Ruby', 2_500_000, () => 0.78);
  assert.equal(loseRuby.winningSide, 'Sapphire');
  assert.equal(loseRuby.won, false);
  assert.equal(loseRuby.payout, 0);
});

test('buildPracticeJackpotField & drawWeightedJackpotWinner select proportional winners', () => {
  const field = buildPracticeJackpotField('littlechimp_og', 1_000_000, () => 0.5);
  assert.equal(field.length, 4);
  assert.equal(field[0].isUser, true);

  const pickFirst = drawWeightedJackpotWinner(field, () => 0.01);
  assert.equal(pickFirst.winner.uid, 'practice-you');
  assert.ok(pickFirst.totalPot > 1_000_000);

  const pickLast = drawWeightedJackpotWinner(field, () => 0.999);
  assert.equal(pickLast.winner.uid, field[field.length - 1].uid);
});

test('filterAndSortRapPets filters by search query and rarity descending by value', () => {
  const sample: PetItem[] = [
    { id: '1', name: 'Huge Happy Rock', rarity: 'Huge', value: 45_000_000, accentColor: '#fff' },
    { id: '2', name: 'Titanic Hippomelon', rarity: 'Titanic', value: 8_200_000_000, accentColor: '#fff' },
    { id: '3', name: 'Huge Hell Rock', rarity: 'Huge', value: 52_000_000, accentColor: '#fff' },
  ];

  const hugeRock = filterAndSortRapPets(sample, 'rock', 'Huge');
  assert.equal(hugeRock.length, 2);
  assert.equal(hugeRock[0].name, 'Huge Hell Rock');

  const titanic = filterAndSortRapPets(sample, '', 'Titanic');
  assert.equal(titanic.length, 1);
  assert.equal(titanic[0].name, 'Titanic Hippomelon');
});
