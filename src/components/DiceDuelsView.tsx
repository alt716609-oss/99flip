import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Bot,
  Dices,
  Eye,
  Filter,
  History,
  Plus,
  RefreshCw,
  Swords,
  Trophy,
} from 'lucide-react';
import type { DiceRoom } from '../types';
import { formatGems } from '../data/mockData';
import {
  DEFAULT_PRACTICE_GEMS,
  REFILL_PRACTICE_THRESHOLD,
  rollPracticeDicePair,
  type PracticeBankState,
  type PracticeDiceRound,
} from '../lib/arenaMath';
import { playClick, playDiceClatter, playWinFanfare } from '../lib/soundFx';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface DiceDuelsViewProps {
  rooms: DiceRoom[];
  currentUid?: string;
  avatars: Record<number, string>;
  practiceBank: PracticeBankState;
  onSettlePractice: (wager: number, payout: number) => void;
  onRefillPractice: () => void;
  onCelebrate?: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (room: DiceRoom) => void;
  onCancelRoom: (room: DiceRoom) => void;
  onViewRoom: (room: DiceRoom) => void;
}

const PRESET_WAGERS = [500_000, 2_500_000, 10_000_000, 25_000_000];

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function PipDie({
  value,
  rolling,
  tone,
}: {
  value: number;
  rolling: boolean;
  tone: 'rose' | 'sky';
}) {
  const activePips = PIP_POSITIONS[value] || PIP_POSITIONS[1];
  return (
    <div
      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border p-2 grid grid-cols-3 grid-rows-3 gap-1 shadow-inner ${
        rolling ? 'animate-dice-roll' : ''
      } ${
        tone === 'rose'
          ? 'bg-gradient-to-br from-[#1f1220] to-[#120b15] border-rose-500/45'
          : 'bg-gradient-to-br from-[#0f1c2e] to-[#0a121f] border-sky-500/45'
      }`}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`w-full h-full rounded-full ${
            activePips.includes(idx)
              ? tone === 'rose'
                ? 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.7)]'
                : 'bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.7)]'
              : 'bg-transparent'
          }`}
        />
      ))}
    </div>
  );
}

export function DiceDuelsView({
  rooms,
  currentUid,
  avatars,
  practiceBank,
  onSettlePractice,
  onRefillPractice,
  onCelebrate,
  onCreateRoom,
  onJoinRoom,
  onCancelRoom,
  onViewRoom,
}: DiceDuelsViewProps) {
  const [tab, setTab] = useState<'active' | 'history' | 'top-wins'>('active');
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);

  // Instant Interactive Practice Duel State
  const [practiceWager, setPracticeWager] = useState<number>(2_500_000);
  const [rolling, setRolling] = useState(false);
  const [diceState, setDiceState] = useState<{
    left1: number;
    left2: number;
    right1: number;
    right2: number;
    result: PracticeDiceRound | null;
    payout: number | null;
  }>({
    left1: 6,
    left2: 5,
    right1: 4,
    right2: 3,
    result: null,
    payout: null,
  });

  const timeoutsRef = useRef<number[]>([]);
  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((id) => window.clearTimeout(id));
      timeoutsRef.current = [];
    };
  }, []);

  const handlePracticeRoll = () => {
    if (rolling || practiceWager <= 0 || practiceBank.gems < practiceWager) return;
    playClick();
    playDiceClatter();
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];

    setRolling(true);
    const wagerUsed = practiceWager;
    const outcome = rollPracticeDicePair();

    [120, 260, 400, 560].forEach((ms, i) => {
      const id = window.setTimeout(() => {
        setDiceState((prev) => ({
          ...prev,
          left1: ((prev.left1 + i) % 6) + 1,
          left2: ((prev.left2 + i + 2) % 6) + 1,
          right1: ((prev.right1 + i + 1) % 6) + 1,
          right2: ((prev.right2 + i + 3) % 6) + 1,
          result: null,
          payout: null,
        }));
      }, ms);
      timeoutsRef.current.push(id);
    });

    const settleId = window.setTimeout(() => {
      const payout =
        outcome.round.winner === 'left'
          ? wagerUsed * 2
          : outcome.round.winner === 'tie'
            ? wagerUsed
            : 0;
      setDiceState({
        left1: outcome.left1,
        left2: outcome.left2,
        right1: outcome.right1,
        right2: outcome.right2,
        result: outcome.round,
        payout,
      });
      onSettlePractice(wagerUsed, payout);
      if (outcome.round.winner === 'left') {
        playWinFanfare();
        onCelebrate?.();
      }
      setRolling(false);
    }, 720);
    timeoutsRef.current.push(settleId);
  };

  const displayedRooms = useMemo(() => {
    let list = [...rooms];
    if (tab === 'active') {
      list = list.filter((r) => r.status !== 'completed');
      if (waitingOnly) {
        list = list.filter((r) => r.status === 'waiting');
      }
    } else if (tab === 'history') {
      list = list.filter((r) => r.status === 'completed');
    } else if (tab === 'top-wins') {
      list = list.filter((r) => r.status === 'completed').sort((a, b) => b.totalValue - a.totalValue);
      return list;
    }

    list.sort((a, b) => (sortDesc ? b.totalValue - a.totalValue : a.totalValue - b.totalValue));
    return list;
  }, [rooms, tab, waitingOnly, sortDesc]);

  const activeRoomsCount = rooms.filter((r) => r.status !== 'completed').length;
  const totalActiveValue = rooms
    .filter((r) => r.status !== 'completed')
    .reduce((acc, r) => acc + r.totalValue, 0);
  const totalItems = rooms
    .filter((r) => r.status !== 'completed')
    .reduce(
      (acc, r) => acc + r.leftPlayer.pets.length + (r.rightPlayer?.pets.length || 0),
      0
    );

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-5 lg:p-6 space-y-5 pb-20 md:pb-8">
      {/* Instant Playable Practice vs House Bot Dice Table */}
      <section className="vault-card rounded-2xl border-rose-500/30 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
              <Bot className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                Instant Dice Duel vs House Bot
              </h1>
              <p className="text-xs text-slate-400">
                Play immediately with Practice Gems — separate from your real Cloud Vault
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-[#080c14] border border-slate-800 px-3.5 py-2 flex items-center gap-2">
              <GemIcon className="w-4 h-4" />
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Practice Bank
                </p>
                <p className="font-mono-num text-sm font-bold text-emerald-400">
                  {formatGems(practiceBank.gems)}
                </p>
              </div>
            </div>

            {practiceBank.gems < REFILL_PRACTICE_THRESHOLD && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onRefillPractice();
                }}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2.5 rounded-xl cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refill {formatGems(DEFAULT_PRACTICE_GEMS)}</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Dice Felt */}
        <div className="rounded-xl bg-[#080c14] border border-slate-800/90 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Player Side */}
          <div className="flex items-center justify-between md:justify-center gap-4">
            <div className="text-left md:text-right">
              <p className="text-xs font-bold text-rose-400 uppercase tracking-wider">You</p>
              <p className="font-mono-num text-xl font-extrabold text-white">
                {diceState.left1 + diceState.left2}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <PipDie value={diceState.left1} rolling={rolling} tone="rose" />
              <PipDie value={diceState.left2} rolling={rolling} tone="rose" />
            </div>
          </div>

          {/* Center Result / VS */}
          <div className="text-center px-2 space-y-1">
            {diceState.result ? (
              <>
                <p
                  className={`font-display text-sm font-extrabold uppercase tracking-wide ${
                    diceState.result.winner === 'left'
                      ? 'text-emerald-400'
                      : diceState.result.winner === 'tie'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {diceState.result.winner === 'left'
                    ? `You Won +${formatGems(practiceWager)}`
                    : diceState.result.winner === 'tie'
                      ? 'Tie — Refunded'
                      : `Bot Won (${diceState.result.rightTotal} vs ${diceState.result.leftTotal})`}
                </p>
                <p className="font-mono-num text-[11px] text-slate-500">
                  W/L: {practiceBank.won}/{practiceBank.lost}
                </p>
              </>
            ) : (
              <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                {rolling ? 'Rolling...' : 'VS'}
              </span>
            )}
          </div>

          {/* Bot Side */}
          <div className="flex items-center justify-between md:justify-center gap-4">
            <div className="flex items-center gap-2">
              <PipDie value={diceState.right1} rolling={rolling} tone="sky" />
              <PipDie value={diceState.right2} rolling={rolling} tone="sky" />
            </div>
            <div className="text-right md:text-left">
              <p className="text-xs font-bold text-sky-400 uppercase tracking-wider">House Bot</p>
              <p className="font-mono-num text-xl font-extrabold text-white">
                {diceState.right1 + diceState.right2}
              </p>
            </div>
          </div>
        </div>

        {/* Wager Controls & Roll Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400 mr-1 font-medium">Practice Wager:</span>
            {PRESET_WAGERS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={rolling || practiceBank.gems < amt}
                onClick={() => {
                  playClick();
                  setPracticeWager(amt);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                  practiceWager === amt
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-[#080c14] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {formatGems(amt)}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={rolling || practiceBank.gems < practiceWager}
            onClick={handlePracticeRoll}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 disabled:opacity-45 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-lg shadow-rose-950/60 cursor-pointer"
          >
            <Dices className="w-4 h-4" />
            <span>{rolling ? 'Rolling Dice...' : `Roll Duel (${formatGems(practiceWager)})`}</span>
          </button>
        </div>
      </section>

      {/* Live Match Ticker Strip (shown only when real rooms exist) */}
      {rooms.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {rooms.slice(0, 4).map((room) => (
            <button
              key={`ticker-${room.id}`}
              type="button"
              onClick={() => {
                playClick();
                onViewRoom(room);
              }}
              className="vault-card vault-card-interactive rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-left hover:border-rose-500/50"
            >
              <div className="flex items-center -space-x-2 shrink-0">
                <AvatarImage
                  src={room.leftPlayer.avatarUrl || avatars[room.leftPlayer.userId]}
                  username={room.leftPlayer.username}
                  sizeClass="w-7 h-7"
                />
                {room.rightPlayer ? (
                  <AvatarImage
                    src={room.rightPlayer.avatarUrl || avatars[room.rightPlayer.userId]}
                    username={room.rightPlayer.username}
                    sizeClass="w-7 h-7"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-[11px] font-bold text-slate-400">
                    ?
                  </div>
                )}
              </div>
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1">
                  <GemIcon className="w-3 h-3" />
                  <span className="font-mono-num text-xs font-bold text-white">
                    {formatGems(room.leftPlayer.wagerValue)}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    room.status === 'waiting'
                      ? 'text-emerald-400'
                      : room.status === 'live'
                        ? 'text-rose-400'
                        : 'text-slate-400'
                  }`}
                >
                  {room.status === 'waiting' ? 'Joinable' : room.status === 'live' ? 'Live' : 'Done'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Live PvP Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playClick();
              onCreateRoom();
            }}
            className="inline-flex items-center gap-1.5 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shadow-md shadow-rose-950/50"
          >
            <Plus className="w-4 h-4" />
            <span>Create Live PvP Duel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playClick();
              setTab(tab === 'history' ? 'active' : 'history');
            }}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'history'
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playClick();
              setTab(tab === 'top-wins' ? 'active' : 'top-wins');
            }}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'top-wins'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Top Wins</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playClick();
              setTab('active');
              setWaitingOnly((w) => !w);
            }}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              waitingOnly
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Waiting Only</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playClick();
              setSortDesc((s) => !s);
            }}
            className="inline-flex items-center gap-1.5 bg-[#101724] border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
            <span>{sortDesc ? 'Highest to Lowest' : 'Lowest to Highest'}</span>
          </button>
        </div>
      </div>

      {/* Stats Summary Line */}
      <div className="flex flex-wrap items-center gap-6 px-1 text-xs text-slate-400">
        <div className="flex items-center gap-1.5">
          <Swords className="w-4 h-4 text-rose-400" />
          <span className="font-mono-num font-bold text-white">{activeRoomsCount}</span>
          <span>Live PvP Rooms</span>
        </div>
        <div className="flex items-center gap-1.5">
          <GemIcon className="w-3.5 h-3.5" />
          <span className="font-mono-num font-bold text-white">{formatGems(totalActiveValue)}</span>
          <span>Live Pot Value</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono-num font-bold text-white">{totalItems}</span>
          <span>Vaulted Pets</span>
        </div>
      </div>

      {/* Rooms List */}
      <div className="space-y-3">
        {displayedRooms.length === 0 ? (
          <div className="vault-card rounded-2xl p-8 text-center space-y-2.5">
            <Swords className="w-7 h-7 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">
              {rooms.length === 0
                ? 'No Live PvP Dice Duel rooms posted yet'
                : 'No Dice Duel rooms match this filter.'}
            </p>
            <p className="text-xs text-slate-400">
              Post a PvP room with Vault Pets or Gems so another player can join, or keep rolling in the Practice table above!
            </p>
          </div>
        ) : (
          displayedRooms.map((room) => {
            const isCreator = Boolean(currentUid && room.createdByUid === currentUid);
            const leftGems =
              room.leftPlayer.gemAmount ??
              (room.leftPlayer.pets.length === 0 ? room.leftPlayer.wagerValue : 0);

            return (
              <div
                key={room.id}
                className="vault-card vault-card-interactive rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-rose-500/40"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <AvatarImage
                      src={room.leftPlayer.avatarUrl || avatars[room.leftPlayer.userId]}
                      username={room.leftPlayer.username}
                      sizeClass="w-11 h-11"
                    />
                    <span className="text-xs font-bold text-slate-500">VS</span>
                    {room.rightPlayer ? (
                      <AvatarImage
                        src={room.rightPlayer.avatarUrl || avatars[room.rightPlayer.userId]}
                        username={room.rightPlayer.username}
                        sizeClass="w-11 h-11"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[#080c14] border border-dashed border-slate-700 flex items-center justify-center text-sm font-bold text-slate-500">
                        ?
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {room.leftPlayer.pets.slice(0, 3).map((pet, i) => (
                      <PetThumbnail key={`${room.id}-lp-${i}`} pet={pet} sizeClass="w-10 h-10" />
                    ))}
                    {leftGems > 0 && (
                      <div className="h-10 px-2.5 rounded-lg bg-[#080c14] border border-sky-500/30 flex items-center gap-1 shrink-0">
                        <GemIcon className="w-3.5 h-3.5" />
                        <span className="font-mono-num text-[11px] font-bold text-sky-300">
                          {formatGems(leftGems)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <GemIcon className="w-4 h-4 shrink-0" />
                      <span className="font-mono-num text-base font-bold text-white">
                        {formatGems(room.leftPlayer.wagerValue)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {room.leftPlayer.username}
                      {room.rightPlayer ? ` vs ${room.rightPlayer.username}` : ' · Waiting'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div className="text-left md:text-right">
                    <p className="text-xs font-bold text-slate-300 tracking-wide">
                      FIRST TO {room.firstTo}
                    </p>
                    <p className="font-mono-num text-xs text-slate-400 mt-0.5">
                      {room.status === 'waiting'
                        ? 'Open Slot (±10%)'
                        : `Score ${room.leftScore} - ${room.rightScore}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {room.status === 'waiting' && !isCreator && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          onJoinRoom(room);
                        }}
                        className="bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Join
                      </button>
                    )}
                    {room.status === 'waiting' && isCreator && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          onCancelRoom(room);
                        }}
                        className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        onViewRoom(room);
                      }}
                      className="inline-flex items-center gap-1.5 bg-[#172133] hover:bg-[#1f2d45] border border-slate-700 text-slate-200 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
