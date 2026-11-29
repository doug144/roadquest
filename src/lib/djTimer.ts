import type { DjState } from '../types/trip';

export interface DjTimerSnapshot {
  durationSec: number;
  endsMs: number;
  remainingSec: number;
  isTimeUp: boolean;
  progressPct: number;
  formatted: string;
}

export function getDjTimerState(dj: DjState, nowMs: number): DjTimerSnapshot {
  const durationSec = Math.max(15, Math.min(3600, Number(dj.turnDurationSeconds) || 600));
  const parsedEnds = Date.parse(dj.turnEndsAt || '');
  const parsedChanged = Date.parse(dj.lastChangedAt || '');
  const endsMs = Number.isFinite(parsedEnds)
    ? parsedEnds
    : Number.isFinite(parsedChanged)
      ? parsedChanged + durationSec * 1000
      : nowMs + durationSec * 1000;

  const remainingSec = Math.max(0, Math.ceil((endsMs - nowMs) / 1000));
  const isTimeUp = remainingSec === 0;
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((remainingSec / durationSec) * 100))
  );
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return {
    durationSec,
    endsMs,
    remainingSec,
    isTimeUp,
    progressPct,
    formatted,
  };
}
