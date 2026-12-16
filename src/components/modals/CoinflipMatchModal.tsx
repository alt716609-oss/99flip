import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
import type { CoinflipGame } from '../../types';
import { formatGems } from '../../data/mockData';
import { playCoinTick, playLossThud, playWinFanfare } from '../../lib/soundFx';
import { AvatarImage, GemIcon, PetThumbnail } from '../Icons';
import { ModalShell } from './ModalShell';

interface CoinflipMatchModalProps {
  open: boolean;
  onClose: () => void;
  game: CoinflipGame | null;
  currentUid?: string;
  avatars: Record<number, string>;
  onCelebrate?: () => void;
}

export function CoinflipMatchModal({
  open,
  onClose,
  game,
  currentUid,
  avatars,
  onCelebrate,
}: CoinflipMatchModalProps) {
  const [animating, setAnimating] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!open || !game) {
      setAnimating(false);
      setRevealed(false);
      return;
    }

    if (game.status === 'completed') {
      setAnimating(true);
      setRevealed(false);

      const tickOffsets = [120, 320, 560, 840, 1160, 1520, 1900];
      const tickTimers = tickOffsets.map((ms, idx) =>
        window.setTimeout(() => playCoinTick(idx), ms)
      );

      const finishTimer = window.setTimeout(() => {
        setAnimating(false);
        setRevealed(true);
        const isParticipant =
          Boolean(currentUid) &&
          (game.leftPlayer.uid === currentUid || game.rightPlayer?.uid === currentUid);
        if (isParticipant && game.winnerUid !== currentUid) {
          playLossThud();
        } else {
          playWinFanfare();
          onCelebrate?.();
        }
      }, 2400);

      return () => {
        tickTimers.forEach((id) => window.clearTimeout(id));
        window.clearTimeout(finishTimer);
      };
    } else {
      setAnimating(false);
      setRevealed(false);
    }
  }, [open, game?.id, game?.status, currentUid]);

  if (!game) return null;

  const oppositeSide = game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby';
  const targetSide =
    game.status === 'completed' && game.winnerSide ? game.winnerSide : game.creatorSide;

  const winnerName =
    game.winnerUid === game.leftPlayer.uid
      ? game.leftPlayer.username
      : game.rightPlayer?.username;

  const spinClass = animating
    ? targetSide === 'Sapphire'
      ? 'animate-coin-sapphire'
      : 'animate-coin-ruby'
    : '';

  const restingTransform = !animating
    ? targetSide === 'Sapphire'
      ? 'rotateY(180deg)'
      : 'rotateY(0deg)'
    : undefined;

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close coinflip modal"
          className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer z-10"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Dual-Sided 3D Metallic Coin */}
        <div className="pt-2 flex flex-col items-center justify-center">
          <div className="relative" style={{ perspective: '900px' }}>
            <div
              key={animating ? `spin-${game.id}` : `idle-${game.id}-${targetSide}`}
              style={restingTransform ? { transform: restingTransform } : undefined}
              className={`relative w-32 h-32 preserve-3d ${spinClass}`}
            >
              {/* Front Face: RUBY */}
              <div
                className="backface-hidden absolute inset-0 rounded-full border-[5px] border-amber-300/75 bg-gradient-to-br from-rose-500 via-rose-700 to-red-950 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(244,63,94,0.45)]"
              >
                <div className="w-24 h-24 rounded-full border border-rose-200/40 bg-gradient-to-b from-white/15 to-transparent flex flex-col items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-8 h-8 text-rose-100 drop-shadow" fill="currentColor">
                    <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
                  </svg>
                  <span className="font-display text-sm font-extrabold tracking-widest text-white mt-0.5">
                    RUBY
                  </span>
                </div>
              </div>

              {/* Back Face: SAPPHIRE */}
              <div
                style={{ transform: 'rotateY(180deg)' }}
                className="backface-hidden absolute inset-0 rounded-full border-[5px] border-sky-200/75 bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-950 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(56,189,248,0.45)]"
              >
                <div className="w-24 h-24 rounded-full border border-sky-200/40 bg-gradient-to-b from-white/15 to-transparent flex flex-col items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-8 h-8 text-sky-100 drop-shadow" fill="currentColor">
                    <path d="M12 2l8 6-8 14L4 8l8-6z" />
                  </svg>
                  <span className="font-display text-xs font-extrabold tracking-widest text-white mt-0.5">
                    SAPPHIRE
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 text-center">
            {game.status === 'waiting' ? (
              <p className="text-xs font-semibold text-slate-400">
                Waiting for a player to join <strong className="text-white">{oppositeSide}</strong> side...
              </p>
            ) : animating ? (
              <p className="text-sm font-bold text-amber-300">
                Flipping coin for {formatGems(game.totalValue)} Pot...
              </p>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm font-bold shadow-lg shadow-emerald-950/30">
                <Sparkles className="w-4 h-4" />
                <span>
                  {winnerName} won {formatGems(game.totalValue)} ({game.winnerSide})!
                </span>
              </div>
            )}
          </div>
        </div>

        {/* VS Players Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Player */}
          <div
            className={`rounded-xl bg-[#080c14] border p-4 space-y-3 transition-colors ${
              revealed && game.winnerUid === game.leftPlayer.uid
                ? 'border-emerald-500/70 shadow-lg shadow-emerald-950/30'
                : 'border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarImage
                  src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                  username={game.leftPlayer.username}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {game.leftPlayer.username}
                  </p>
                  <span
                    className={`text-[11px] font-bold ${
                      game.leftPlayer.side === 'Ruby' ? 'text-rose-400' : 'text-sky-400'
                    }`}
                  >
                    {game.leftPlayer.side} Side
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white shrink-0">
                <GemIcon className="w-3.5 h-3.5" />
                <span>{formatGems(game.leftPlayer.wagerValue)}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              {game.leftPlayer.pets.map((pet, idx) => (
                <div
                  key={`cf-l-${idx}`}
                  className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PetThumbnail pet={pet} sizeClass="w-7 h-7" />
                    <span className="text-xs text-white truncate">{pet.name}</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-sky-400 shrink-0">
                    {formatGems(pet.value)}
                  </span>
                </div>
              ))}
              {game.leftPlayer.gemAmount > 0 && (
                <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800 text-xs">
                  <span className="text-slate-300">Gems Wager</span>
                  <span className="font-mono-num text-sky-400 font-bold">
                    {formatGems(game.leftPlayer.gemAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Player */}
          <div
            className={`rounded-xl bg-[#080c14] border p-4 space-y-3 transition-colors ${
              revealed && game.rightPlayer && game.winnerUid === game.rightPlayer.uid
                ? 'border-emerald-500/70 shadow-lg shadow-emerald-950/30'
                : 'border-slate-800'
            }`}
          >
            {game.rightPlayer ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarImage
                      src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                      username={game.rightPlayer.username}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {game.rightPlayer.username}
                      </p>
                      <span
                        className={`text-[11px] font-bold ${
                          game.rightPlayer.side === 'Ruby' ? 'text-rose-400' : 'text-sky-400'
                        }`}
                      >
                        {game.rightPlayer.side} Side
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white shrink-0">
                    <GemIcon className="w-3.5 h-3.5" />
                    <span>{formatGems(game.rightPlayer.wagerValue)}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {game.rightPlayer.pets.map((pet, idx) => (
                    <div
                      key={`cf-r-${idx}`}
                      className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PetThumbnail pet={pet} sizeClass="w-7 h-7" />
                        <span className="text-xs text-white truncate">{pet.name}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-sky-400 shrink-0">
                        {formatGems(pet.value)}
                      </span>
                    </div>
                  ))}
                  {game.rightPlayer.gemAmount > 0 && (
                    <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800 text-xs">
                      <span className="text-slate-300">Gems Wager</span>
                      <span className="font-mono-num text-sky-400 font-bold">
                        {formatGems(game.rightPlayer.gemAmount)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center py-6 text-center">
                <div className="w-10 h-10 rounded-lg bg-slate-800 border border-dashed border-slate-700 flex items-center justify-center text-slate-500 font-bold mb-2">
                  ?
                </div>
                <p className="text-xs font-semibold text-slate-300">Open {oppositeSide} Seat</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Waiting for challenger</p>
              </div>
            )}
          </div>
        </div>

        {/* Seed Commitment */}
        <div className="px-3.5 py-2.5 rounded-xl bg-[#080c14] border border-slate-800 flex items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400 shrink-0">Seed commitment:</span>
            <span className="font-mono-num text-slate-300 truncate">{game.seedCommitment}</span>
          </div>
          <span className="text-emerald-400 font-semibold shrink-0">Locked</span>
        </div>
      </div>
    </ModalShell>
  );
}
