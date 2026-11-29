import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Disc3, Sparkles } from 'lucide-react';
import { playDjSpinChime, playDjWheelTick } from '../lib/audio';
import type { FamilyMember, ThemeId } from '../types/trip';
import { THEMES } from '../data/themes';

interface DjSpinWheelProps {
  family: FamilyMember[];
  activeDjId: string;
  theme: ThemeId;
  isTimeUp: boolean;
  onSpinComplete: (picked: FamilyMember) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeWedge(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const DjSpinWheel: React.FC<DjSpinWheelProps> = ({
  family,
  activeDjId,
  theme,
  isTimeUp,
  onSpinComplete,
}) => {
  const t = THEMES[theme];
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [justWonName, setJustWonName] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  if (family.length === 0) return null;

  const sliceDeg = 360 / family.length;

  const handleSpin = () => {
    if (!isTimeUp || spinning || family.length === 0) return;

    const candidates =
      family.length > 1
        ? family.filter((m) => m.id !== activeDjId)
        : family;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const targetIdx = Math.max(
      0,
      family.findIndex((m) => m.id === picked.id)
    );

    const wobble =
      family.length > 1 ? (Math.random() - 0.5) * sliceDeg * 0.45 : 0;
    const targetMod = (360 - ((targetIdx * sliceDeg + wobble) % 360) + 360) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const nextRotation = rotation + 360 * 5 + deltaMod;

    setSpinning(true);
    setJustWonName(null);
    setRotation(nextRotation);

    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];

    const tickDelays = [70, 150, 240, 350, 480, 640, 840, 1080, 1380, 1740, 2120];
    for (const ms of tickDelays) {
      timersRef.current.push(
        window.setTimeout(() => {
          playDjWheelTick();
        }, ms)
      );
    }

    timersRef.current.push(
      window.setTimeout(() => {
        playDjSpinChime();
        setSpinning(false);
        setJustWonName(picked.name);
        onSpinComplete(picked);
      }, 2500)
    );
  };

  return (
    <div
      className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 sm:p-5 flex flex-col md:flex-row items-center gap-6`}
    >
      {/* Animated Wheel */}
      <div className="relative w-56 h-56 shrink-0 select-none flex items-center justify-center">
        {/* Top Pointer Needle */}
        <div
          aria-hidden="true"
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
        >
          <div className="w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md" />
        </div>

        {/* Outer Ring Glow when Time's Up */}
        <div
          className={`w-52 h-52 rounded-full p-1.5 shadow-xl ${
            isTimeUp && !spinning
              ? 'bg-gradient-to-tr from-amber-400 via-rose-500 to-amber-300 animate-pulse'
              : 'bg-white/15'
          }`}
        >
          <div
            className="w-full h-full rounded-full overflow-hidden shadow-inner"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning
                ? 'transform 2.45s cubic-bezier(0.12, 0.86, 0.18, 1)'
                : 'none',
            }}
          >
            <svg viewBox="0 0 200 200" className="w-full h-full">
              {family.length === 1 ? (
                <g>
                  <circle cx="100" cy="100" r="98" fill={family[0].color} />
                  <text
                    x="100"
                    y="64"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="16"
                    fontWeight="800"
                  >
                    {family[0].name.slice(0, 10)}
                  </text>
                </g>
              ) : (
                family.map((member, idx) => {
                  const startDeg = idx * sliceDeg - sliceDeg / 2;
                  const endDeg = idx * sliceDeg + sliceDeg / 2;
                  const midDeg = idx * sliceDeg;
                  const labelPt = polarToCartesian(100, 100, 62, midDeg);
                  return (
                    <g key={member.id}>
                      <path
                        d={describeWedge(100, 100, 99, startDeg, endDeg)}
                        fill={member.color}
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                      />
                      <text
                        x={labelPt.x}
                        y={labelPt.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#FFFFFF"
                        fontSize={family.length > 6 ? '10.5' : '12.5'}
                        fontWeight="800"
                        transform={`rotate(${midDeg}, ${labelPt.x}, ${labelPt.y})`}
                      >
                        {member.name.slice(0, 9)}
                      </text>
                    </g>
                  );
                })
              )}
              {/* Center Vinyl Hub */}
              <circle
                cx="100"
                cy="100"
                r="24"
                fill="#0F172A"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <circle cx="100" cy="100" r="7" fill="#FBBF24" />
            </svg>
          </div>
        </div>
      </div>

      {/* Spin Action & Status */}
      <div className="flex-1 text-center md:text-left space-y-3">
        {isTimeUp ? (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold shadow-sm">
            <BellRing className="w-4 h-4 animate-bounce" />
            <span>Time&apos;s Up! Spin for the Next Car DJ!</span>
          </div>
        ) : (
          <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${t.accentText}`}>
            <Disc3 className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} />
            <span>{spinning ? 'Spinning the DJ Wheel...' : 'Kid Car DJ Wheel'}</span>
          </div>
        )}

        <h4 className="font-display text-xl font-bold leading-tight">
          {spinning
            ? 'Who picks the next road trip song?'
            : justWonName
              ? `${justWonName} won the DJ spin!`
              : 'Ready to spin for the next DJ?'}
        </h4>

        <p className={`text-xs sm:text-sm ${t.textSecondary}`}>
          {isTimeUp
            ? 'Tap Spin below to pick the next family DJ and reset the countdown timer.'
            : 'Wait for the countdown timer to finish before spinning for the next DJ.'}
        </p>

        <button
          type="button"
          onClick={handleSpin}
          disabled={spinning || !isTimeUp}
          className={`min-h-[50px] px-6 py-3 rounded-2xl text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${
            isTimeUp && !spinning
              ? 'bg-rose-600 hover:bg-rose-500 ring-4 ring-rose-400/40 animate-pulse'
              : `${t.accentBg}`
          }`}
        >
          <Sparkles className={`w-5 h-5 ${spinning ? 'animate-spin' : ''}`} />
          <span>
            {spinning
              ? 'Spinning...'
              : isTimeUp
                ? 'Spin for Next DJ!'
                : 'Waiting for Timer...'}
          </span>
        </button>
      </div>
    </div>
  );
};