import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Clock, Crown, Lock, Play, Plus, RefreshCw, Sparkles, Users } from 'lucide-react';
import type { JackpotRound, UserProfile } from '../types';
import { formatGems } from '../data/mockData';
import {
  DEFAULT_PRACTICE_GEMS,
  REFILL_PRACTICE_THRESHOLD,
  buildPracticeJackpotField,
  drawWeightedJackpotWinner,
  type PracticeBankState,
  type PracticePotParticipant,
} from '../lib/arenaMath';
import { playClick, playCoinTick, playWinFanfare } from '../lib/soundFx';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface JackpotViewProps {
  activeRound: JackpotRound | null;
  recentRounds: JackpotRound[];
  user: UserProfile | null;
  avatars: Record<number, string>;
  practiceBank: PracticeBankState;
  onSettlePractice: (wager: number, payout: number) => void;
  onRefillPractice: () => void;
  onJoinPot: () => void;
  onFinalizeRound: (round: JackpotRound) => Promise<void>;
  onCelebrate?: () => void;
}

interface TapeTile {
  uid: string;
  username: string;
  avatarUrl?: string;
  userId: number;
  color: string;
}

const PRESET_POT_WAGERS = [1_000_000, 5_000_000, 15_000_000, 30_000_000];

function buildSpinTape(
  participants: Array<{
    uid: string;
    username: string;
    avatarUrl?: string;
    userId: number;
    color: string;
    wagerValue: number;
  }>,
  winnerUid: string | null
): TapeTile[] {
  if (participants.length === 0) return [];
  const total = participants.reduce((s, e) => s + e.wagerValue, 0) || 1;
  const pickWeighted = () => {
    let r = Math.random() * total;
    for (const e of participants) {
      r -= e.wagerValue;
      if (r <= 0) return e;
    }
    return participants[0];
  };
  const winEntry = participants.find((e) => e.uid === winnerUid) || participants[0];
  const tiles: TapeTile[] = [];
  for (let i = 0; i < 42; i++) {
    const src = i === 34 ? winEntry : pickWeighted();
    tiles.push({
      uid: src.uid,
      username: src.username,
      avatarUrl: src.avatarUrl,
      userId: src.userId,
      color: src.color,
    });
  }
  return tiles;
}

export function JackpotView({
  activeRound,
  recentRounds,
  user,
  avatars,
  practiceBank,
  onSettlePractice,
  onRefillPractice,
  onJoinPot,
  onFinalizeRound,
  onCelebrate,
}: JackpotViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const finalizingIdRef = useRef<string | null>(null);
  const seenLatestIdRef = useRef<string | null>(recentRounds[0]?.id || null);
  const timeoutsRef = useRef<number[]>([]);

  const [spinRound, setSpinRound] = useState<JackpotRound | null>(null);
  const [spinTape, setSpinTape] = useState<TapeTile[]>([]);
  const [spinningActive, setSpinningActive] = useState(false);

  // Instant Practice Jackpot Spin vs Bots State
  const [practiceWager, setPracticeWager] = useState<number>(5_000_000);
  const [practiceSpinning, setPracticeSpinning] = useState(false);
  const [practiceField, setPracticeField] = useState<PracticePotParticipant[]>([]);
  const [practiceTape, setPracticeTape] = useState<TapeTile[]>([]);
  const [practiceTapeActive, setPracticeTapeActive] = useState(false);
  const [practiceResult, setPracticeResult] = useState<{
    winner: PracticePotParticipant;
    totalPot: number;
  } | null>(null);

  const clearScheduledTimeouts = () => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearScheduledTimeouts();
    };
  }, []);

  const triggerReelAnimation = (round: JackpotRound) => {
    if (round.entries.length === 0) return;
    clearScheduledTimeouts();
    const tape = buildSpinTape(round.entries, round.winnerUid);
    setSpinRound(round);
    setSpinTape(tape);
    setSpinningActive(false);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setSpinningActive(true);
      });
    });

    const ticks = [180, 420, 700, 1020, 1400, 1840, 2320, 2820];
    ticks.forEach((ms, i) => {
      const id = window.setTimeout(() => playCoinTick(i), ms);
      timeoutsRef.current.push(id);
    });

    const endId = window.setTimeout(() => {
      playWinFanfare();
      onCelebrate?.();
    }, 3250);
    timeoutsRef.current.push(endId);
  };

  const handlePracticeSpin = () => {
    if (practiceSpinning || practiceWager <= 0 || practiceBank.gems < practiceWager) return;
    playClick();
    clearScheduledTimeouts();

    const wagerUsed = practiceWager;
    const field = buildPracticeJackpotField(user?.username || 'You', wagerUsed);
    const { winner, totalPot } = drawWeightedJackpotWinner(field);

    const tapeParticipants = field.map((p, idx) => ({
      uid: p.uid,
      username: p.username,
      userId: idx + 1,
      color: p.color,
      wagerValue: p.wagerValue,
    }));

    setPracticeField(field);
    setPracticeResult(null);
    setPracticeTape(buildSpinTape(tapeParticipants, winner.uid));
    setPracticeTapeActive(false);
    setPracticeSpinning(true);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setPracticeTapeActive(true);
      });
    });

    const ticks = [180, 420, 700, 1020, 1400, 1840, 2320, 2820];
    ticks.forEach((ms, i) => {
      const id = window.setTimeout(() => playCoinTick(i), ms);
      timeoutsRef.current.push(id);
    });

    const endId = window.setTimeout(() => {
      setPracticeSpinning(false);
      setPracticeResult({ winner, totalPot });
      const payout = winner.isUser ? totalPot : 0;
      onSettlePractice(wagerUsed, payout);
      if (winner.isUser) {
        playWinFanfare();
        onCelebrate?.();
      }
    }, 3250);
    timeoutsRef.current.push(endId);
  };

  useEffect(() => {
    const newest = recentRounds[0];
    if (!newest) return;
    if (seenLatestIdRef.current && seenLatestIdRef.current !== newest.id) {
      seenLatestIdRef.current = newest.id;
      triggerReelAnimation(newest);
    } else if (!seenLatestIdRef.current) {
      seenLatestIdRef.current = newest.id;
    }
  }, [recentRounds[0]?.id]);

  useEffect(() => {
    if (!activeRound || activeRound.status !== 'waiting' || activeRound.endsAtMs <= 0) {
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => clearInterval(id);
  }, [activeRound?.id, activeRound?.status, activeRound?.endsAtMs]);

  useEffect(() => {
    if (
      activeRound &&
      activeRound.status === 'waiting' &&
      activeRound.endsAtMs > 0 &&
      nowMs >= activeRound.endsAtMs &&
      finalizingIdRef.current !== activeRound.id
    ) {
      finalizingIdRef.current = activeRound.id;
      onFinalizeRound(activeRound).catch(() => {
        finalizingIdRef.current = null;
      });
    }
  }, [activeRound, nowMs, onFinalizeRound]);

  const totalPot = activeRound?.totalValue || 0;
  const entries = activeRound?.entries || [];

  const uniquePlayerCount = useMemo(
    () => new Set(entries.map((e) => e.uid)).size,
    [entries]
  );

  const aggregatedPlayers = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        userId: number;
        username: string;
        avatarUrl?: string;
        color: string;
        totalValue: number;
      }
    >();
    for (const entry of entries) {
      const prev = map.get(entry.uid);
      if (prev) {
        prev.totalValue += entry.wagerValue;
      } else {
        map.set(entry.uid, {
          uid: entry.uid,
          userId: entry.userId,
          username: entry.username,
          avatarUrl: entry.avatarUrl,
          color: entry.color,
          totalValue: entry.wagerValue,
        });
      }
    }
    return Array.from(map.values());
  }, [entries]);

  const mySharePct = useMemo(() => {
    if (!user || totalPot <= 0) return 0;
    const myVal = entries
      .filter((e) => e.uid === user.uid)
      .reduce((acc, e) => acc + e.wagerValue, 0);
    return (myVal / totalPot) * 100;
  }, [entries, totalPot, user]);

  const secondsLeft =
    activeRound && activeRound.endsAtMs > 0
      ? Math.max(0, Math.ceil((activeRound.endsAtMs - nowMs) / 1000))
      : null;

  const latestCompleted = recentRounds[0] || null;

  const practiceTotalPot = useMemo(
    () => practiceField.reduce((s, p) => s + p.wagerValue, 0),
    [practiceField]
  );

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-5 lg:p-6 space-y-5 pb-20 md:pb-8">
      {/* Instant Practice Jackpot vs Bots */}
      <section className="vault-card rounded-2xl border-amber-500/35 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Bot className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Instant Practice Jackpot vs Bots
              </h2>
              <p className="text-xs text-slate-400">
                Spin the weighted prize reel against 3 bots with Practice Gems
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

        {/* Practice Odds Bar & Spin Reel */}
        {practiceField.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {practiceField.map((p) => {
                  const pct =
                    practiceTotalPot > 0 ? ((p.wagerValue / practiceTotalPot) * 100).toFixed(1) : '0';
                  return (
                    <span
                      key={p.uid}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#080c14] border border-slate-800 px-2.5 py-1"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="font-semibold text-white">{p.username}</span>
                      <span className="font-mono-num text-sky-400">{pct}%</span>
                    </span>
                  );
                })}
              </div>
              <span className="font-mono-num font-bold text-amber-300">
                Pot: {formatGems(practiceTotalPot)}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-xl bg-[#080c14] border border-slate-800 h-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_12px_#fbbf24] z-20"
              />
              <div
                style={{
                  transform: practiceTapeActive
                    ? 'translate3d(-2484px, -50%, 0)'
                    : 'translate3d(-36px, -50%, 0)',
                  transition: practiceTapeActive
                    ? 'transform 3.2s cubic-bezier(0.12, 0.85, 0.16, 1)'
                    : 'none',
                }}
                className="absolute top-1/2 left-1/2 flex items-center gap-2 px-1"
              >
                {practiceTape.map((tile, idx) => (
                  <div
                    key={`pt-${idx}`}
                    style={{ borderColor: tile.color }}
                    className={`w-16 h-12 shrink-0 rounded-lg bg-[#101724] border-2 flex flex-col items-center justify-center p-1 ${
                      idx === 34 ? 'ring-2 ring-amber-400/70' : ''
                    }`}
                  >
                    <AvatarImage username={tile.username} sizeClass="w-6 h-6" />
                    <span className="text-[9px] text-slate-200 truncate w-full text-center mt-0.5 font-semibold">
                      {tile.username}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {practiceResult && (
              <div
                className={`rounded-xl px-4 py-2.5 border text-xs font-bold flex items-center justify-between ${
                  practiceResult.winner.isUser
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                }`}
              >
                <span>
                  {practiceResult.winner.isUser
                    ? `You won the ${formatGems(practiceResult.totalPot)} Practice Pot!`
                    : `${practiceResult.winner.username} drew the winning ticket.`}
                </span>
                <span className="font-mono-num">
                  {practiceResult.winner.isUser
                    ? `+${formatGems(practiceResult.totalPot - practiceWager)}`
                    : `-${formatGems(practiceWager)}`}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400 mr-1 font-medium">Practice Entry:</span>
            {PRESET_POT_WAGERS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={practiceSpinning || practiceBank.gems < amt}
                onClick={() => {
                  playClick();
                  setPracticeWager(amt);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                  practiceWager === amt
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-[#080c14] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {formatGems(amt)}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={practiceSpinning || practiceBank.gems < practiceWager}
            onClick={handlePracticeSpin}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-45 text-slate-950 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-lg shadow-amber-950/40 cursor-pointer"
          >
            <Crown className="w-4 h-4" />
            <span>
              {practiceSpinning
                ? 'Drawing Winner...'
                : `Enter & Spin (${formatGems(practiceWager)})`}
            </span>
          </button>
        </div>
      </section>

      {/* Main Live PvP Jackpot Vault Card */}
      <div className="vault-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shadow-inner">
              <Crown className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-white">Live Jackpot Vault</h1>
              <p className="text-xs text-slate-400">
                PvP multi-player pot · Deposit PS99 Pets or Gems · Winner takes all
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Current Pot</p>
              <div className="flex items-center justify-end gap-1.5 font-mono-num text-xl font-extrabold text-white">
                <GemIcon className="w-4 h-4" />
                <span>{formatGems(totalPot)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playClick();
                onJoinPot();
              }}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white text-xs sm:text-sm font-semibold px-5 py-3 rounded-xl transition-all cursor-pointer whitespace-nowrap shadow-lg shadow-rose-950/50"
            >
              <Plus className="w-4 h-4" />
              <span>Join Pot</span>
            </button>
          </div>
        </div>

        {/* Countdown & Player Odds Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#080c14] border border-slate-800 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>Draw Timer</span>
            </div>
            <span
              className={`font-mono-num text-sm font-bold ${
                secondsLeft !== null && secondsLeft <= 5 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {secondsLeft !== null
                ? `${secondsLeft}s`
                : uniquePlayerCount === 1
                  ? 'Waiting 2nd Player'
                  : 'Open Round'}
            </span>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Users className="w-4 h-4 text-sky-400" />
              <span>Players in Pot</span>
            </div>
            <span className="font-mono-num text-sm font-bold text-white">
              {uniquePlayerCount}
            </span>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 px-4 py-3 flex items-center justify-between">
            <span className="text-xs text-slate-400">Your Win Chance</span>
            <span className="font-mono-num text-sm font-bold text-emerald-400">
              {mySharePct.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Proportional Color Odds Bar with Shimmer */}
        <div className="space-y-2">
          <div className="relative h-6 w-full rounded-xl bg-[#080c14] border border-slate-800 overflow-hidden flex">
            {aggregatedPlayers.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-semibold">
                Live pot is open — click Join Pot with Vault Pets or Gems
              </div>
            ) : (
              aggregatedPlayers.map((p) => {
                const widthPct = totalPot > 0 ? (p.totalValue / totalPot) * 100 : 0;
                return (
                  <div
                    key={p.uid}
                    style={{ width: `${widthPct}%`, backgroundColor: p.color }}
                    title={`${p.username}: ${widthPct.toFixed(1)}%`}
                    className="h-full transition-all duration-300 border-r border-[#080c14]/60 last:border-r-0"
                  />
                );
              })
            )}
            {aggregatedPlayers.length > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-pot-shimmer"
              />
            )}
          </div>

          {aggregatedPlayers.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {aggregatedPlayers.map((p) => {
                const pct = totalPot > 0 ? ((p.totalValue / totalPot) * 100).toFixed(1) : '0.0';
                return (
                  <div
                    key={`legend-${p.uid}`}
                    className="inline-flex items-center gap-2 bg-[#080c14] border border-slate-800 rounded-lg px-2.5 py-1 text-xs"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="font-semibold text-white">{p.username}</span>
                    <span className="font-mono-num text-sky-400">{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Animated Winner Reel Tape (triggers on round completion or Replay Draw) */}
        {spinRound && spinTape.length > 0 && (
          <div className="rounded-xl bg-[#080c14] border border-amber-500/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-300">
                Winner Draw Reel · {formatGems(spinRound.totalValue)} Pot
              </span>
              <span className="font-semibold text-emerald-400">
                Winner: {spinRound.winnerUsername}
              </span>
            </div>
            <div className="relative overflow-hidden rounded-lg bg-[#0d1421] border border-slate-800 h-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_12px_#fbbf24] z-20"
              />
              <div
                style={{
                  transform: spinningActive
                    ? 'translate3d(-2484px, -50%, 0)'
                    : 'translate3d(-36px, -50%, 0)',
                  transition: spinningActive
                    ? 'transform 3.2s cubic-bezier(0.12, 0.85, 0.16, 1)'
                    : 'none',
                }}
                className="absolute top-1/2 left-1/2 flex items-center gap-2 px-1"
              >
                {spinTape.map((tile, idx) => (
                  <div
                    key={`${spinRound.id}-tile-${idx}`}
                    style={{ borderColor: tile.color }}
                    className={`w-16 h-12 shrink-0 rounded-lg bg-[#101724] border-2 flex flex-col items-center justify-center p-1 ${
                      idx === 34 ? 'ring-2 ring-amber-400/70' : ''
                    }`}
                  >
                    <AvatarImage
                      src={tile.avatarUrl || avatars[tile.userId]}
                      username={tile.username}
                      sizeClass="w-6 h-6"
                    />
                    <span className="text-[9px] text-slate-200 truncate w-full text-center mt-0.5 font-semibold">
                      {tile.username}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Entries Feed */}
        <div className="space-y-2.5">
          {entries.length === 0 ? (
            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-8 text-center space-y-2">
              <Crown className="w-6 h-6 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-white">Live pot is currently empty</p>
              <p className="text-xs text-slate-400">
                Click <strong className="text-white">Join Pot</strong> with Vault Pets/Gems, or spin the Practice Jackpot above right away.
              </p>
            </div>
          ) : (
            entries.map((entry, idx) => {
              const pct = totalPot > 0 ? ((entry.wagerValue / totalPot) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={`${entry.uid}-${idx}`}
                  className="rounded-xl bg-[#080c14] border border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-1.5 h-9 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <AvatarImage
                      src={entry.avatarUrl || avatars[entry.userId]}
                      username={entry.username}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{entry.username}</p>
                      <p className="text-[11px] font-mono-num text-slate-400">
                        {entry.pets.length > 0 && `${entry.pets.length} Pet(s)`}
                        {entry.pets.length > 0 && entry.gemAmount > 0 && ' + '}
                        {entry.gemAmount > 0 && `${formatGems(entry.gemAmount)} Gems`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {entry.pets.slice(0, 4).map((pet, pIdx) => (
                      <PetThumbnail
                        key={`jp-pet-${idx}-${pIdx}`}
                        pet={pet}
                        sizeClass="w-8 h-8"
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 font-mono-num shrink-0">
                    <span className="text-xs font-bold text-sky-400">{pct}%</span>
                    <div className="flex items-center gap-1 text-sm font-bold text-white">
                      <GemIcon className="w-3.5 h-3.5" />
                      <span>{formatGems(entry.wagerValue)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {activeRound && (
          <div className="px-3.5 py-2 rounded-xl bg-[#080c14] border border-slate-800 flex items-center justify-between gap-3 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-slate-400 shrink-0">Round hash:</span>
              <span className="font-mono-num text-slate-300 truncate">
                {activeRound.seedCommitment}
              </span>
            </div>
            <span className="text-emerald-400 font-semibold shrink-0">Provably Fair</span>
          </div>
        )}
      </div>

      {/* Latest Winner Spotlight + Recent Rounds */}
      {latestCompleted && (
        <div className="vault-card rounded-2xl border-emerald-500/30 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Last Jackpot Winner: {latestCompleted.winnerUsername}
                </h2>
                <p className="text-xs text-slate-400">
                  Won {formatGems(latestCompleted.totalValue)} Pot ({latestCompleted.entries.length}{' '}
                  entries)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {latestCompleted.entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    triggerReelAnimation(latestCompleted);
                  }}
                  className="inline-flex items-center gap-1.5 bg-[#172133] hover:bg-[#1f2d45] border border-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  <Play className="w-3 h-3 text-amber-400" />
                  <span>Replay Draw</span>
                </button>
              )}
              <div className="flex items-center gap-1.5 font-mono-num text-base font-bold text-emerald-400">
                <GemIcon className="w-4 h-4" />
                <span>+{formatGems(latestCompleted.totalValue)}</span>
              </div>
            </div>
          </div>

          {recentRounds.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
              {recentRounds.slice(1, 7).map((rd) => (
                <div
                  key={rd.id}
                  className="rounded-xl bg-[#080c14] border border-slate-800 px-3 py-2.5 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-white truncate">
                    {rd.winnerUsername || 'Winner'}
                  </span>
                  <span className="font-mono-num font-bold text-emerald-400 shrink-0">
                    {formatGems(rd.totalValue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
