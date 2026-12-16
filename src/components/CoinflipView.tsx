import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Coins,
  Eye,
  Filter,
  History,
  Plus,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import type { CoinSide, CoinflipGame } from '../types';
import { formatGems } from '../data/mockData';
import {
  DEFAULT_PRACTICE_GEMS,
  REFILL_PRACTICE_THRESHOLD,
  flipPracticeCoin,
  type PracticeBankState,
} from '../lib/arenaMath';
import { playClick, playCoinTick, playWinFanfare } from '../lib/soundFx';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface CoinflipViewProps {
  games: CoinflipGame[];
  currentUid?: string;
  avatars: Record<number, string>;
  practiceBank: PracticeBankState;
  onSettlePractice: (wager: number, payout: number) => void;
  onRefillPractice: () => void;
  onCelebrate?: () => void;
  onCreateGame: () => void;
  onJoinGame: (game: CoinflipGame) => void;
  onCancelGame: (game: CoinflipGame) => void;
  onViewGame: (game: CoinflipGame) => void;
}

const PRESET_WAGERS = [500_000, 2_500_000, 10_000_000, 25_000_000];

export function CoinflipView({
  games,
  currentUid,
  avatars,
  practiceBank,
  onSettlePractice,
  onRefillPractice,
  onCelebrate,
  onCreateGame,
  onJoinGame,
  onCancelGame,
  onViewGame,
}: CoinflipViewProps) {
  const [tab, setTab] = useState<'active' | 'history' | 'top-wins'>('active');
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);

  // Interactive 3D Practice Coinflip State
  const [chosenSide, setChosenSide] = useState<CoinSide>('Ruby');
  const [practiceWager, setPracticeWager] = useState<number>(2_500_000);
  const [flipping, setFlipping] = useState(false);
  const [flipOutcome, setFlipOutcome] = useState<{
    winningSide: CoinSide;
    won: boolean;
    wager: number;
  } | null>(null);
  const [coinAnimClass, setCoinAnimClass] = useState<string>('');
  const timeoutsRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((id) => window.clearTimeout(id));
      timeoutsRef.current = [];
    };
  }, []);

  const handlePracticeFlip = () => {
    if (flipping || practiceWager <= 0 || practiceBank.gems < practiceWager) return;
    playClick();
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];

    const wagerUsed = practiceWager;
    const pickedSide = chosenSide;
    const outcome = flipPracticeCoin(pickedSide, wagerUsed);

    setFlipping(true);
    setFlipOutcome(null);
    setCoinAnimClass('');

    window.requestAnimationFrame(() => {
      setCoinAnimClass(
        outcome.winningSide === 'Ruby' ? 'animate-coin-ruby' : 'animate-coin-sapphire'
      );
    });

    [150, 420, 720, 1050, 1420, 1820].forEach((ms, i) => {
      const tid = window.setTimeout(() => playCoinTick(i), ms);
      timeoutsRef.current.push(tid);
    });

    const endId = window.setTimeout(() => {
      setCoinAnimClass('');
      setFlipping(false);
      setFlipOutcome({
        winningSide: outcome.winningSide,
        won: outcome.won,
        wager: wagerUsed,
      });
      onSettlePractice(wagerUsed, outcome.payout);
      if (outcome.won) {
        playWinFanfare();
        onCelebrate?.();
      }
    }, 2400);
    timeoutsRef.current.push(endId);
  };

  const displayedGames = useMemo(() => {
    let list = [...games];
    if (tab === 'active') {
      list = list.filter((g) => g.status !== 'completed');
      if (waitingOnly) {
        list = list.filter((g) => g.status === 'waiting');
      }
    } else if (tab === 'history') {
      list = list.filter((g) => g.status === 'completed');
    } else if (tab === 'top-wins') {
      list = list
        .filter((g) => g.status === 'completed')
        .sort((a, b) => b.totalValue - a.totalValue);
      return list;
    }

    list.sort((a, b) => (sortDesc ? b.totalValue - a.totalValue : a.totalValue - b.totalValue));
    return list;
  }, [games, tab, waitingOnly, sortDesc]);

  const activeCount = games.filter((g) => g.status !== 'completed').length;
  const totalActiveValue = games
    .filter((g) => g.status !== 'completed')
    .reduce((acc, g) => acc + g.totalValue, 0);
  const totalItems = games
    .filter((g) => g.status !== 'completed')
    .reduce(
      (acc, g) => acc + g.leftPlayer.pets.length + (g.rightPlayer?.pets.length || 0),
      0
    );

  const restingCoinTransform =
    flipOutcome?.winningSide === 'Sapphire' || (!flipOutcome && chosenSide === 'Sapphire')
      ? 'rotateY(180deg)'
      : 'rotateY(0deg)';

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-5 lg:p-6 space-y-5 pb-20 md:pb-8">
      {/* Instant 3D Practice Coinflip Table */}
      <section className="vault-card rounded-2xl border-sky-500/30 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center">
              <Coins className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                Instant 3D Coinflip vs House Bot
              </h1>
              <p className="text-xs text-slate-400">
                Pick Ruby or Sapphire and flip immediately with Practice Gems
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

        {/* 3D Coin Stage */}
        <div className="rounded-xl bg-[#080c14] border border-slate-800/90 p-5 flex flex-col md:flex-row items-center justify-between gap-5">
          {/* Side Picker */}
          <div className="w-full md:w-64 space-y-2">
            <p className="text-xs font-semibold text-slate-300">Your Coin Side</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={flipping}
                onClick={() => {
                  playClick();
                  setChosenSide('Ruby');
                  setFlipOutcome(null);
                }}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
                  chosenSide === 'Ruby'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300 shadow-lg shadow-rose-950/40'
                    : 'bg-[#101724] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Ruby (R)
              </button>
              <button
                type="button"
                disabled={flipping}
                onClick={() => {
                  playClick();
                  setChosenSide('Sapphire');
                  setFlipOutcome(null);
                }}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
                  chosenSide === 'Sapphire'
                    ? 'bg-sky-500/20 border-sky-500 text-sky-300 shadow-lg shadow-sky-950/40'
                    : 'bg-[#101724] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Sapphire (S)
              </button>
            </div>
          </div>

          {/* 3D Metallic Coin */}
          <div className="flex flex-col items-center justify-center gap-2 shrink-0">
            <div className="w-24 h-24" style={{ perspective: '800px' }}>
              <div
                style={{ transform: coinAnimClass ? undefined : restingCoinTransform }}
                className={`relative w-full h-full preserve-3d ${coinAnimClass}`}
              >
                {/* Ruby Face */}
                <div className="absolute inset-0 rounded-full backface-hidden bg-gradient-to-br from-rose-400 via-rose-600 to-rose-900 border-4 border-rose-300/60 shadow-[0_0_24px_rgba(244,63,94,0.45)] flex items-center justify-center">
                  <span className="font-display text-2xl font-black text-white drop-shadow">R</span>
                </div>
                {/* Sapphire Face */}
                <div
                  style={{ transform: 'rotateY(180deg)' }}
                  className="absolute inset-0 rounded-full backface-hidden bg-gradient-to-br from-sky-300 via-sky-500 to-blue-900 border-4 border-sky-200/60 shadow-[0_0_24px_rgba(56,189,248,0.45)] flex items-center justify-center"
                >
                  <span className="font-display text-2xl font-black text-white drop-shadow">S</span>
                </div>
              </div>
            </div>
            <p className="text-xs font-bold font-mono-num text-center min-h-[18px]">
              {flipping ? (
                <span className="text-amber-300">Flipping coin...</span>
              ) : flipOutcome ? (
                <span className={flipOutcome.won ? 'text-emerald-400' : 'text-rose-400'}>
                  {flipOutcome.winningSide} Landed —{' '}
                  {flipOutcome.won ? `Won +${formatGems(flipOutcome.wager)}` : 'Bot Won'}
                </span>
              ) : (
                <span className="text-slate-400">50 / 50 Fair Toss</span>
              )}
            </p>
          </div>

          {/* Wager Presets & Flip CTA */}
          <div className="w-full md:w-72 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_WAGERS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={flipping || practiceBank.gems < amt}
                  onClick={() => {
                    playClick();
                    setPracticeWager(amt);
                  }}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-mono-num font-bold border transition-colors cursor-pointer disabled:opacity-40 ${
                    practiceWager === amt
                      ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                      : 'bg-[#101724] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {formatGems(amt)}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={flipping || practiceBank.gems < practiceWager}
              onClick={handlePracticeFlip}
              className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-sky-600 to-blue-500 hover:from-sky-500 hover:to-blue-400 disabled:opacity-45 text-white text-xs sm:text-sm font-bold py-2.5 px-4 rounded-xl shadow-lg shadow-sky-950/60 cursor-pointer"
            >
              <Coins className="w-4 h-4" />
              <span>
                {flipping ? 'Tossing...' : `Flip ${chosenSide} (${formatGems(practiceWager)})`}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Live Flip Ticker Strip */}
      {games.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {games.slice(0, 4).map((game) => (
            <button
              key={`cf-ticker-${game.id}`}
              type="button"
              onClick={() => {
                playClick();
                onViewGame(game);
              }}
              className="vault-card vault-card-interactive rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-left hover:border-sky-500/50"
            >
              <div className="flex items-center -space-x-2 shrink-0">
                <AvatarImage
                  src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                  username={game.leftPlayer.username}
                  sizeClass="w-7 h-7"
                />
                {game.rightPlayer ? (
                  <AvatarImage
                    src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                    username={game.rightPlayer.username}
                    sizeClass="w-7 h-7"
                  />
                ) : (
                  <div
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center text-[11px] font-bold ${
                      game.creatorSide === 'Ruby'
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    ?
                  </div>
                )}
              </div>
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1">
                  <GemIcon className="w-3 h-3" />
                  <span className="font-mono-num text-xs font-bold text-white">
                    {formatGems(game.totalValue)}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    game.status === 'waiting' ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {game.status === 'waiting'
                    ? `Open (${game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby'})`
                    : `${game.winnerSide} Won`}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playClick();
              onCreateGame();
            }}
            className="inline-flex items-center gap-1.5 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shadow-md shadow-rose-950/50"
          >
            <Plus className="w-4 h-4" />
            <span>Create Live Coinflip</span>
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
          <Coins className="w-4 h-4 text-sky-400" />
          <span className="font-mono-num font-bold text-white">{activeCount}</span>
          <span>Live PvP Coinflips</span>
        </div>
        <div className="flex items-center gap-1.5">
          <GemIcon className="w-3.5 h-3.5" />
          <span className="font-mono-num font-bold text-white">{formatGems(totalActiveValue)}</span>
          <span>Total Value</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono-num font-bold text-white">{totalItems}</span>
          <span>Vaulted Pets</span>
        </div>
      </div>

      {/* Coinflip Lobby List */}
      <div className="space-y-3">
        {displayedGames.length === 0 ? (
          <div className="vault-card rounded-2xl p-8 text-center space-y-2.5">
            <Coins className="w-7 h-7 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">
              {games.length === 0
                ? 'No Live PvP Coinflips posted yet'
                : 'No Coinflip games match this filter.'}
            </p>
            <p className="text-xs text-slate-400">
              Post a Vault Pets/Gems Coinflip for another player to join, or flip instantly against the House Bot above!
            </p>
          </div>
        ) : (
          displayedGames.map((game) => {
            const isCreator = Boolean(currentUid && game.createdByUid === currentUid);
            const oppositeSide = game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby';
            const winnerName =
              game.winnerUid === game.leftPlayer.uid
                ? game.leftPlayer.username
                : game.rightPlayer?.username;

            return (
              <div
                key={game.id}
                className="vault-card vault-card-interactive rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-sky-500/40"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                      <AvatarImage
                        src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                        username={game.leftPlayer.username}
                        sizeClass="w-11 h-11"
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#101724] ${
                          game.creatorSide === 'Ruby' ? 'bg-rose-500' : 'bg-sky-500'
                        }`}
                        title={`${game.creatorSide} Side`}
                      />
                    </div>

                    <span className="text-xs font-bold text-slate-500">VS</span>

                    {game.rightPlayer ? (
                      <div className="relative">
                        <AvatarImage
                          src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                          username={game.rightPlayer.username}
                          sizeClass="w-11 h-11"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#101724] ${
                            oppositeSide === 'Ruby' ? 'bg-rose-500' : 'bg-sky-500'
                          }`}
                          title={`${oppositeSide} Side`}
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-11 h-11 rounded-lg border border-dashed flex items-center justify-center text-xs font-bold ${
                          oppositeSide === 'Ruby'
                            ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                            : 'bg-sky-500/10 border-sky-500/40 text-sky-300'
                        }`}
                      >
                        {oppositeSide === 'Ruby' ? 'R' : 'S'}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {game.leftPlayer.pets.slice(0, 3).map((pet, i) => (
                      <PetThumbnail key={`${game.id}-lp-${i}`} pet={pet} sizeClass="w-10 h-10" />
                    ))}
                    {game.leftPlayer.gemAmount > 0 && (
                      <div className="h-10 px-2.5 rounded-lg bg-[#080c14] border border-sky-500/30 flex items-center gap-1 shrink-0">
                        <GemIcon className="w-3.5 h-3.5" />
                        <span className="font-mono-num text-[11px] font-bold text-sky-300">
                          {formatGems(game.leftPlayer.gemAmount)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <GemIcon className="w-4 h-4 shrink-0" />
                      <span className="font-mono-num text-base font-bold text-white">
                        {formatGems(game.totalValue)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {game.leftPlayer.username} ({game.creatorSide})
                      {game.rightPlayer
                        ? ` vs ${game.rightPlayer.username} (${oppositeSide})`
                        : ' · Waiting'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div className="text-left md:text-right">
                    <p className="text-xs font-bold text-slate-300 tracking-wide">
                      50 / 50 PVP
                    </p>
                    <p className="font-mono-num text-xs mt-0.5">
                      {game.status === 'waiting' ? (
                        <span className="text-slate-400">Open {oppositeSide} (±10%)</span>
                      ) : (
                        <span className="text-emerald-400 font-semibold">
                          {winnerName} won ({game.winnerSide})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {game.status === 'waiting' && !isCreator && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          onJoinGame(game);
                        }}
                        className={`text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                          oppositeSide === 'Ruby'
                            ? 'bg-[#e11d48] hover:bg-[#f43f5e]'
                            : 'bg-sky-600 hover:bg-sky-500'
                        }`}
                      >
                        Join {oppositeSide}
                      </button>
                    )}
                    {game.status === 'waiting' && isCreator && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          onCancelGame(game);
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
                        onViewGame(game);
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
