import React, { useEffect } from 'react';
import { Disc3, Flag, Gift, Trophy, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { THEMES } from '../data/themes';
import {
  playCelebrationFanfare,
  playDjSpinChime,
  playSnackSparkle,
} from '../lib/audio';
import type { CelebrationEvent, ThemeId, VehicleIconConfig } from '../types/trip';
import { TripVehicleIllustration } from './ThemeArt';

export const CelebrationBanner: React.FC<{
  celebrations: CelebrationEvent[];
  theme: ThemeId;
  vehicleIcon?: VehicleIconConfig;
  onDismiss: (id: string) => void;
}> = ({ celebrations, theme, vehicleIcon, onDismiss }) => {
  const current = celebrations[0];
  const t = THEMES[theme];

  useEffect(() => {
    if (!current) return;
    if (current.type === 'snack_revealed') {
      playSnackSparkle();
    } else if (current.type === 'dj_changed') {
      playDjSpinChime();
    } else {
      playCelebrationFanfare();
    }
    const timer = setTimeout(() => {
      onDismiss(current.id);
    }, 8000);
    return () => clearTimeout(timer);
  }, [current, onDismiss]);

  const iconMap = {
    snack_revealed: Gift,
    dj_changed: Disc3,
    milestone_unlocked: Trophy,
    bingo_won: Sparkles,
    plate_milestone: Sparkles,
    trip_completed: Flag,
  };

  const Icon = current ? iconMap[current.type] : Trophy;

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: -24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.96 }}
          transition={{ duration: 0.25 }}
          className="fixed top-24 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,460px)]"
        >
          <div
            className={`rounded-2xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} shadow-2xl p-4 flex items-center gap-4`}
          >
            <div className="relative shrink-0">
              <TripVehicleIllustration
                theme={theme}
                vehicleIcon={vehicleIcon}
                className="w-12 h-12"
              />
              <div
                className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full ${t.accentBg} text-white flex items-center justify-center shadow`}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              {current.accentLabel && (
                <div className={`text-xs font-semibold ${t.accentText}`}>
                  {current.accentLabel}
                </div>
              )}
              <h4 className="font-display text-lg font-bold leading-snug truncate">
                {current.title}
              </h4>
              <p className={`text-sm ${t.textSecondary} line-clamp-2`}>
                {current.subtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(current.id)}
              aria-label="Close celebration"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${t.surfaceMutedBg} hover:opacity-80 cursor-pointer shrink-0`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
