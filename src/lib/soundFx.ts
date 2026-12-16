const SFX_STORAGE_KEY = 'ps99flip_sfx_muted';

let audioCtx: AudioContext | null = null;
let mutedState = false;

try {
  mutedState = window.localStorage.getItem(SFX_STORAGE_KEY) === '1';
} catch {
  mutedState = false;
}

function getAudioContext(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.06,
  delaySec = 0,
  freqEnd?: number
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore Web Audio errors when autoplay is blocked
  }
}

export function isSfxMuted(): boolean {
  return mutedState;
}

export function setSfxMuted(next: boolean): boolean {
  mutedState = next;
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  if (!next) {
    playClick();
  }
  return mutedState;
}

export function playClick(): void {
  playTone(620, 0.045, 'triangle', 0.04, 0, 480);
}

export function playCoinTick(pitchBoost = 0): void {
  playTone(760 + pitchBoost * 45, 0.04, 'sine', 0.045, 0, 980 + pitchBoost * 45);
}

export function playDiceClatter(): void {
  playTone(260, 0.05, 'square', 0.03, 0, 180);
  playTone(340, 0.05, 'triangle', 0.035, 0.06, 220);
  playTone(420, 0.055, 'triangle', 0.04, 0.13, 300);
  playTone(510, 0.06, 'sine', 0.04, 0.21, 640);
}

export function playSuccessChime(): void {
  playTone(523.25, 0.14, 'sine', 0.055, 0);
  playTone(659.25, 0.16, 'sine', 0.055, 0.08);
  playTone(783.99, 0.22, 'triangle', 0.06, 0.16);
}

export function playWinFanfare(): void {
  playTone(523.25, 0.14, 'triangle', 0.06, 0);
  playTone(659.25, 0.14, 'triangle', 0.06, 0.09);
  playTone(783.99, 0.16, 'triangle', 0.065, 0.18);
  playTone(1046.5, 0.34, 'sine', 0.07, 0.27);
}

export function playLossThud(): void {
  playTone(210, 0.18, 'sawtooth', 0.035, 0, 110);
  playTone(145, 0.24, 'triangle', 0.04, 0.09, 85);
}
