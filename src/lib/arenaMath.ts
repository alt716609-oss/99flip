import type { CoinSide, PetItem } from '../types';

export interface PracticeDiceRound {
  roundNumber: number;
  leftRolls: [number, number];
  rightRolls: [number, number];
  leftTotal: number;
  rightTotal: number;
  winner: 'left' | 'right' | 'tie';
}

export const PRACTICE_STORAGE_KEY = 'ps99flip_practice_bank_v1';
export const DEFAULT_PRACTICE_GEMS = 250_000_000; // 250M Practice Gems sandbox
export const REFILL_PRACTICE_THRESHOLD = 10_000_000;

export interface PracticeBankState {
  gems: number;
  played: number;
  won: number;
  lost: number;
  biggestWin: number;
  netProfit: number;
}

export function createInitialPracticeBank(): PracticeBankState {
  return {
    gems: DEFAULT_PRACTICE_GEMS,
    played: 0,
    won: 0,
    lost: 0,
    biggestWin: 0,
    netProfit: 0,
  };
}

export function loadPracticeBank(storage?: Pick<Storage, 'getItem'> | null): PracticeBankState {
  const fallback = createInitialPracticeBank();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(PRACTICE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PracticeBankState>;
    return {
      gems: Math.max(0, Math.round(Number(parsed.gems) || 0)),
      played: Math.max(0, Math.round(Number(parsed.played) || 0)),
      won: Math.max(0, Math.round(Number(parsed.won) || 0)),
      lost: Math.max(0, Math.round(Number(parsed.lost) || 0)),
      biggestWin: Math.max(0, Math.round(Number(parsed.biggestWin) || 0)),
      netProfit: Math.round(Number(parsed.netProfit) || 0),
    };
  } catch {
    return fallback;
  }
}

export function savePracticeBank(
  state: PracticeBankState,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  if (!storage) return;
  try {
    storage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function settlePracticeMatch(
  bank: PracticeBankState,
  wager: number,
  payout: number
): PracticeBankState {
  const safeWager = Math.max(0, Math.round(wager));
  const safePayout = Math.max(0, Math.round(payout));
  const net = safePayout - safeWager;
  const didWin = safePayout > safeWager;
  const didLose = safePayout < safeWager;
  return {
    gems: Math.max(0, bank.gems - safeWager + safePayout),
    played: bank.played + 1,
    won: bank.won + (didWin ? 1 : 0),
    lost: bank.lost + (didLose ? 1 : 0),
    biggestWin: didWin ? Math.max(bank.biggestWin, net) : bank.biggestWin,
    netProfit: bank.netProfit + net,
  };
}

export function rollPracticeDicePair(rng: () => number = Math.random): {
  left1: number;
  left2: number;
  right1: number;
  right2: number;
  round: PracticeDiceRound;
} {
  const d = () => Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
  const left1 = d();
  const left2 = d();
  const right1 = d();
  const right2 = d();
  const leftTotal = left1 + left2;
  const rightTotal = right1 + right2;
  const winner: PracticeDiceRound['winner'] =
    leftTotal > rightTotal ? 'left' : rightTotal > leftTotal ? 'right' : 'tie';

  return {
    left1,
    left2,
    right1,
    right2,
    round: {
      roundNumber: 1,
      leftRolls: [left1, left2],
      rightRolls: [right1, right2],
      leftTotal,
      rightTotal,
      winner,
    },
  };
}

export function flipPracticeCoin(
  chosenSide: CoinSide,
  wager: number,
  rng: () => number = Math.random
): {
  winningSide: CoinSide;
  won: boolean;
  payout: number;
} {
  const winningSide: CoinSide = rng() < 0.5 ? 'Ruby' : 'Sapphire';
  const won = winningSide === chosenSide;
  return {
    winningSide,
    won,
    payout: won ? Math.round(wager) * 2 : 0,
  };
}

export interface PracticePotParticipant {
  uid: string;
  username: string;
  color: string;
  wagerValue: number;
  isUser: boolean;
}

export function buildPracticeJackpotField(
  userName: string,
  userWager: number,
  rng: () => number = Math.random
): PracticePotParticipant[] {
  const safeUserWager = Math.max(1_000, Math.round(userWager));
  const bots = [
    { uid: 'bot-titanic', username: 'TitanicVault', color: '#f43f5e' },
    { uid: 'bot-huge', username: 'HugeHunter99', color: '#38bdf8' },
    { uid: 'bot-clover', username: 'CloverAxolotl', color: '#f59e0b' },
  ];

  const multipliers = [0.65 + rng() * 0.75, 0.5 + rng() * 0.85, 0.4 + rng() * 0.9];
  const botEntries: PracticePotParticipant[] = bots.map((bot, idx) => ({
    uid: bot.uid,
    username: bot.username,
    color: bot.color,
    wagerValue: Math.max(1_000, Math.round(safeUserWager * multipliers[idx])),
    isUser: false,
  }));

  return [
    {
      uid: 'practice-you',
      username: userName || 'You',
      color: '#10b981',
      wagerValue: safeUserWager,
      isUser: true,
    },
    ...botEntries,
  ];
}

export function drawWeightedJackpotWinner(
  participants: PracticePotParticipant[],
  rng: () => number = Math.random
): { winner: PracticePotParticipant; totalPot: number } {
  const totalPot = participants.reduce((acc, p) => acc + Math.max(0, p.wagerValue), 0);
  if (participants.length === 0) {
    throw new Error('Cannot draw winner from empty participant list.');
  }
  let ticket = rng() * totalPot;
  for (const p of participants) {
    ticket -= Math.max(0, p.wagerValue);
    if (ticket <= 0) {
      return { winner: p, totalPot };
    }
  }
  return { winner: participants[participants.length - 1], totalPot };
}

export function filterAndSortRapPets(
  pets: PetItem[],
  search: string,
  rarity: 'All' | 'Titanic' | 'Huge' | 'Exclusive'
): PetItem[] {
  const q = search.trim().toLowerCase();
  return pets
    .filter((p) => {
      if (rarity !== 'All' && p.rarity !== rarity) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.value - a.value);
}
