let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function setAudioMuted(next: boolean) {
  muted = next;
}

export function isAudioMuted(): boolean {
  return muted;
}

function playTone(freq: number, delaySec: number, durationSec: number, type: OscillatorType = 'triangle', gainVal = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playTapChime() {
  playTone(587.33, 0, 0.09, 'sine', 0.05);
}

export function playCelebrationFanfare() {
  playTone(523.25, 0, 0.16, 'triangle', 0.09);
  playTone(659.25, 0.11, 0.16, 'triangle', 0.09);
  playTone(783.99, 0.22, 0.2, 'triangle', 0.1);
  playTone(1046.5, 0.34, 0.35, 'triangle', 0.11);
}

export function playSnackSparkle() {
  playTone(659.25, 0, 0.12, 'sine', 0.08);
  playTone(880, 0.09, 0.14, 'sine', 0.08);
  playTone(1174.66, 0.18, 0.28, 'sine', 0.09);
}

export function playDjSpinChime() {
  playTone(440, 0, 0.08, 'triangle', 0.06);
  playTone(554.37, 0.08, 0.08, 'triangle', 0.06);
  playTone(659.25, 0.16, 0.12, 'triangle', 0.08);
  playTone(880, 0.26, 0.24, 'triangle', 0.09);
}

export function playDjWheelTick() {
  playTone(740, 0, 0.035, 'triangle', 0.035);
}

export function playDjTimeUpAlert() {
  playTone(587.33, 0, 0.12, 'triangle', 0.09);
  playTone(783.99, 0.12, 0.12, 'triangle', 0.1);
  playTone(987.77, 0.24, 0.14, 'triangle', 0.1);
  playTone(1174.66, 0.38, 0.32, 'triangle', 0.12);
  playTone(987.77, 0.58, 0.14, 'sine', 0.08);
  playTone(1174.66, 0.72, 0.38, 'triangle', 0.12);
}

export function stopKidSpeech() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis cancellation issues
  }
}

export function speakKidText(text: string, onEnd?: () => void) {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94;
    utterance.pitch = 1.08;
    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}
