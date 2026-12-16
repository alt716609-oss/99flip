import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Crown,
  ExternalLink,
  Flame,
  LogIn,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  UserCheck,
  Zap,
} from 'lucide-react';
import type {
  ActivePage,
  CoinflipGame,
  DiceRoom,
  JackpotRound,
  PetItem,
  UserProfile,
} from '../types';
import {
  GAME_COINFLIP_IMG,
  GAME_DICE_IMG,
  GAME_JACKPOT_IMG,
  HERO_BANNER_IMG,
  formatGems,
} from '../data/mockData';
import { filterAndSortRapPets } from '../lib/arenaMath';
import { playClick } from '../lib/soundFx';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface HomeViewProps {
  user: UserProfile | null;
  isOwner: boolean;
  petRapTotal: number;
  avatars: Record<number, string>;
  rooms: DiceRoom[];
  coinflips: CoinflipGame[];
  activeJackpot: JackpotRound | null;
  liveRapPets: PetItem[];
  rapSource: 'biggames' | 'fallback';
  onNavigate: (page: ActivePage) => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onOpenDiscordInfo: () => void;
}

export function HomeView({
  user,
  isOwner,
  petRapTotal,
  avatars,
  rooms,
  coinflips,
  activeJackpot,
  liveRapPets,
  rapSource,
  onNavigate,
  onOpenProfile,
  onOpenAuth,
  onOpenDeposit,
  onOpenDiscordInfo,
}: HomeViewProps) {
  const [rapSearch, setRapSearch] = useState('');
  const [rapRarity, setRapRarity] = useState<'All' | 'Titanic' | 'Huge' | 'Exclusive'>('All');

  const avatarSrc = user ? user.avatarUrl || avatars[user.id] : undefined;

  const activeDuelsCount = rooms.filter((r) => r.status !== 'completed').length;
  const activeDuelsValue = rooms
    .filter((r) => r.status !== 'completed')
    .reduce((acc, r) => acc + r.totalValue, 0);

  const activeFlipsCount = coinflips.filter((g) => g.status !== 'completed').length;
  const activeFlipsValue = coinflips
    .filter((g) => g.status !== 'completed')
    .reduce((acc, g) => acc + g.totalValue, 0);

  const potValue = activeJackpot?.totalValue || 0;
  const potPlayers = activeJackpot ? new Set(activeJackpot.entries.map((e) => e.uid)).size : 0;

  const tickerPets = useMemo(() => liveRapPets.slice(0, 12), [liveRapPets]);
  const filteredRapPets = useMemo(
    () => filterAndSortRapPets(liveRapPets, rapSearch, rapRarity).slice(0, 12),
    [liveRapPets, rapSearch, rapRarity]
  );

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-5 lg:p-6 space-y-5 pb-20 md:pb-8">
      {/* Compact High-Impact Arena Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-sky-500/30 bg-[#0d182d] shadow-2xl shadow-slate-950/80">
        <img
          src={HERO_BANNER_IMG}
          alt="99flip Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40 scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#070b14]/95 via-[#0c1a36]/85 to-[#081020]/70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-44 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-hero-sheen pointer-events-none"
        />

        <div className="relative z-10 p-5 sm:p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="max-w-xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-sky-300 font-mono-num">
              <span>{rapSource === 'biggames' ? 'Big Games RAP Live' : 'PS99 RAP Index'}</span>
              <span className="text-slate-600">·</span>
              <span>100% PvP Only</span>
              <span className="text-slate-600">·</span>
              <span>{activeDuelsCount + activeFlipsCount} Open Tables</span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-300">{formatGems(potValue)} Vault Pot</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight text-balance">
              100% PvP PS99 Arena — Zero House Bets
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-lg">
              Battle real players with PS99 Pets &amp; Gems in auto-roll Classic &amp; Color Dice Duels, 3D Coinflip, and Jackpot Vault synced to live Big Games RAP.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onNavigate('dice-duels');
                }}
                className="inline-flex items-center gap-2 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm px-4 sm:px-5 py-2.5 rounded-xl shadow-lg shadow-rose-950/60 transition-all cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                <span>Play Dice Duels</span>
              </button>

              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onOpenAuth();
                  }}
                  className="inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-500 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm px-4 sm:px-5 py-2.5 rounded-xl shadow-lg shadow-sky-950/60 transition-all cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In (Safest)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onOpenDeposit();
                  }}
                  className="inline-flex items-center gap-2 bg-[#16233a] hover:bg-[#1e2f4d] border border-sky-500/40 text-sky-200 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-4 h-4 text-sky-400" />
                  <span>Deposit PS99</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playClick();
                  onOpenDiscordInfo();
                }}
                className="inline-flex items-center gap-1.5 bg-[#5865F2]/90 hover:bg-[#6975ff] text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Discord</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Compact Vault / PvP Status HUD */}
          {user ? (
            <div className="vault-card rounded-xl p-4 w-full lg:w-80 shrink-0 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarImage src={avatarSrc} username={user.username} sizeClass="w-11 h-11" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-display text-sm font-bold text-white truncate">
                        {user.username}
                      </p>
                      {isOwner && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      {user.isVerified && <UserCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </div>
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {user.played} PvP Played · RAP {formatGems(petRapTotal)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onOpenProfile();
                  }}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 shrink-0 cursor-pointer"
                >
                  Profile
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <GemIcon className="w-3.5 h-3.5" />
                  Vault Gems:{' '}
                  <strong className="font-mono-num text-emerald-400">
                    {formatGems(user.gems)}
                  </strong>
                </span>
                {(!user.robloxId || !user.discordUsername) && (
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      onOpenAuth();
                    }}
                    className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                  >
                    {!user.discordUsername ? 'Link Discord →' : 'Link Roblox →'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="vault-card rounded-xl p-4 w-full lg:w-76 shrink-0 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Pure PvP Arena</span>
                </span>
                <span className="font-mono-num text-[11px] text-amber-300">5% Tax → Events</span>
              </div>
              <div className="flex items-center gap-2 font-mono-num text-lg font-extrabold text-white">
                <Swords className="w-5 h-5 text-rose-400" />
                <span>{activeDuelsCount + activeFlipsCount} Live PvP Matches</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Zero house bots or house bets. Every match is player-vs-player with auto-roll fairness and a 5% community event tax.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Live PS99 Big Games RAP Ticker Strip */}
      {tickerPets.length > 0 && (
        <div className="vault-card rounded-xl py-2.5 overflow-hidden">
          <div className="flex items-center w-max animate-marquee">
            {[...tickerPets, ...tickerPets].map((pet, idx) => (
              <div
                key={`mq-${pet.id}-${idx}`}
                className="flex items-center gap-2.5 px-4 border-r border-slate-800/80 shrink-0"
              >
                <PetThumbnail pet={pet} sizeClass="w-7 h-7" />
                <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
                  {pet.name}
                </span>
                <span className="font-mono-num text-xs font-bold text-amber-300 whitespace-nowrap">
                  {formatGems(pet.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Games Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-rose-500" />
            <h2 className="font-display text-lg font-bold text-white">PvP Arena Modes</h2>
          </div>
          <span className="text-xs text-slate-400 font-mono-num">
            {activeDuelsCount + activeFlipsCount + (potPlayers > 0 ? 1 : 0)} Live Tables · Player vs Player Only
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => {
              playClick();
              onNavigate('dice-duels');
            }}
            className="group vault-card vault-card-interactive text-left rounded-2xl hover:border-rose-500/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
              <img
                src={GAME_DICE_IMG}
                alt="Dice Duels"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0d1421] via-[#0d1421]/30 to-transparent"
              />
              <span className="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 backdrop-blur-sm">
                Auto-Roll · Classic &amp; Color
              </span>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white">Dice Duels</h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {activeDuelsCount > 0
                    ? `${activeDuelsCount} Live · ${formatGems(activeDuelsValue)} Pot`
                    : 'Auto-roll Classic & Color Dice PvP'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                Enter <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              onNavigate('coinflip');
            }}
            className="group vault-card vault-card-interactive text-left rounded-2xl hover:border-sky-500/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
              <img
                src={GAME_COINFLIP_IMG}
                alt="Coinflip"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0d1421] via-[#0d1421]/30 to-transparent"
              />
              <span className="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-500/40 text-sky-300 backdrop-blur-sm">
                1v1 PvP Flip
              </span>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white">Coinflip</h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {activeFlipsCount > 0
                    ? `${activeFlipsCount} Open · ${formatGems(activeFlipsValue)} Pot`
                    : 'Ruby vs Sapphire 3D PvP toss'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                Enter <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              onNavigate('jackpot');
            }}
            className="group vault-card vault-card-interactive text-left rounded-2xl hover:border-amber-500/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:col-span-2 lg:col-span-1"
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
              <img
                src={GAME_JACKPOT_IMG}
                alt="Jackpot Vault"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0d1421] via-[#0d1421]/30 to-transparent"
              />
              <span className="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 backdrop-blur-sm">
                Multi-Player PvP Pot
              </span>
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white">Jackpot Vault</h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {potValue > 0
                    ? `${potPlayers} Players · ${formatGems(potValue)} Pot`
                    : 'Live multi-player PvP prize reel'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 group-hover:translate-x-0.5 transition-transform shrink-0">
                Enter <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Searchable Live Big Games RAP Catalog */}
      {liveRapPets.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-white">
                Live Big Games RAP Index
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rapSearch}
                  onChange={(e) => setRapSearch(e.target.value)}
                  placeholder="Search Huge / Titanic..."
                  className="bg-[#0d1421] border border-slate-800 focus:border-sky-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none w-44 sm:w-52"
                />
              </div>

              <div className="flex items-center bg-[#0d1421] border border-slate-800 rounded-lg p-0.5 text-[11px] font-semibold">
                {(['All', 'Titanic', 'Huge'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      playClick();
                      setRapRarity(tab);
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      rapRarity === tab
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  user ? onOpenDeposit() : onOpenAuth();
                }}
                className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer ml-1"
              >
                Deposit Pets →
              </button>
            </div>
          </div>

          {filteredRapPets.length === 0 ? (
            <div className="vault-card rounded-xl p-8 text-center text-xs text-slate-400">
              No PS99 pets match &quot;{rapSearch}&quot;.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {filteredRapPets.map((pet) => (
                <div
                  key={`showcase-${pet.id}`}
                  className="vault-card rounded-xl p-3 flex flex-col items-center text-center gap-2 hover:border-slate-600/80 transition-colors"
                >
                  <PetThumbnail pet={pet} sizeClass="w-12 h-12" />
                  <div className="w-full min-w-0">
                    <p className="text-xs font-bold text-white truncate">{pet.name}</p>
                    <p className="text-[10px] text-slate-400">{pet.rarity}</p>
                  </div>
                  <div className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300">
                    <GemIcon className="w-3 h-3 shrink-0" />
                    <span>{formatGems(pet.value)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
