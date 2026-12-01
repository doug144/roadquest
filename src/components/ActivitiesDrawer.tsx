import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CloudDownload,
  Disc3,
  FileDown,
  Gift,
  Grid,
  Lock,
  MapPin,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Tablet,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { THEME_LIST, THEMES } from '../data/themes';
import { US_LICENSE_PLATES, type UsRegion } from '../data/usLicensePlates';
import {
  playCelebrationFanfare,
  playSnackSparkle,
  playTapChime,
  speakKidText,
  stopKidSpeech,
} from '../lib/audio';
import { getDjTimerState } from '../lib/djTimer';
import { formatBytes } from '../lib/offline';
import { exportTripToPdf } from '../lib/tripPdf';
import { exportTripToJsonFile } from '../lib/tripTransfer';
import { computeTripStats, formatDurationCompact, formatEtaTime } from '../lib/routeMath';
import { DjSpinWheel } from './DjSpinWheel';
import type {
  DeviceProfile,
  OfflineTripBundle,
  ThemeId,
  TripRoom,
  WaypointStop,
} from '../types/trip';
import {
  AutoScaleBingoLabel,
  BingoPicture,
  SnackVaultPicture,
  inferBingoImageKey,
} from './BingoArt';
import { LicensePlatePicture } from './LicensePlateArt';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ThemeArtworkCard,
  ThemeMascotCluster,
  WaypointMarkerBadge,
} from './ThemeArt';
import { VehicleIconPicker } from './VehicleIconPicker';

export type DrawerTab =
  | 'stops'
  | 'milestones'
  | 'snacks'
  | 'dj'
  | 'bingo'
  | 'plates'
  | 'themes';

interface ActivitiesDrawerProps {
  room: TripRoom;
  activeProfile: DeviceProfile;
  onOpenProfileModal: () => void;
  activeTab: DrawerTab | null;
  onChangeTab: (tab: DrawerTab | null) => void;
  onSelectStop: (stop: WaypointStop) => void;
  onTabletAction: (payload: Record<string, unknown>) => Promise<void>;
  offlineBundle: OfflineTripBundle | null;
  isOnline: boolean;
  pendingCount: number;
  onDownloadOffline: () => Promise<OfflineTripBundle | null>;
}

export const ActivitiesDrawer: React.FC<ActivitiesDrawerProps> = ({
  room,
  activeProfile,
  onOpenProfileModal,
  activeTab,
  onChangeTab,
  onSelectStop,
  onTabletAction,
  offlineBundle,
  isOnline,
  pendingCount,
  onDownloadOffline,
}) => {
  const [readAloudBingo, setReadAloudBingo] = useState(true);
  const [readAloudPlates, setReadAloudPlates] = useState(true);
  const [plateSearch, setPlateSearch] = useState('');
  const [plateFilter, setPlateFilter] = useState<
    'all' | 'found' | 'remaining' | UsRegion
  >('all');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeTab) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTab]);

  if (!activeTab) return null;

  const t = THEMES[room.theme];
  const stats = computeTripStats(room);
  const activeDj =
    room.family.find((f) => f.id === room.dj.activeDjId) || room.family[0];
  const djTimer = getDjTimerState(room.dj, nowMs);
  const spottedCount = room.bingo.items.filter((b) => b.spotted).length;
  const spottedPlatesSet = new Set(room.licensePlates?.spottedStates || []);
  const spottedPlatesCount = spottedPlatesSet.size;
  const plateProgressPct = Math.round(
    (spottedPlatesCount / US_LICENSE_PLATES.length) * 100
  );
  const plateQuery = plateSearch.trim().toLowerCase();
  const filteredPlates = US_LICENSE_PLATES.filter((plate) => {
    const isSpotted = spottedPlatesSet.has(plate.code);
    if (plateFilter === 'found' && !isSpotted) return false;
    if (plateFilter === 'remaining' && isSpotted) return false;
    if (
      (plateFilter === 'West' ||
        plateFilter === 'Midwest' ||
        plateFilter === 'South' ||
        plateFilter === 'Northeast') &&
      plate.region !== plateFilter
    ) {
      return false;
    }
    if (!plateQuery) return true;
    return (
      plate.name.toLowerCase().includes(plateQuery) ||
      plate.code.toLowerCase().includes(plateQuery) ||
      plate.nickname.toLowerCase().includes(plateQuery)
    );
  });

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'stops', label: 'Stops', icon: MapPin },
    { id: 'milestones', label: 'Milestones', icon: Trophy },
    { id: 'snacks', label: 'Snacks', icon: Gift },
    { id: 'dj', label: 'Car DJ', icon: Disc3 },
    { id: 'bingo', label: 'Bingo', icon: Grid },
    { id: 'plates', label: 'Plates', icon: Car },
    { id: 'themes', label: 'Theme & Car', icon: Palette },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4">
      <div
        className={`w-full max-w-4xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} shadow-2xl overflow-hidden pb-safe`}
      >
        <div className="sm:hidden pt-2 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-current/20" aria-hidden="true" />
        </div>
        {/* Drawer Header */}
        <div className={`px-3 sm:px-5 py-2.5 sm:py-3.5 border-b ${t.borderColor} flex items-center justify-between gap-2 sm:gap-3`}>
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playTapChime();
                    onChangeTab(tab.id);
                  }}
                  className={`min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? `${t.accentBg} text-white`
                      : `${t.surfaceMutedBg} ${t.textSecondary} hover:opacity-90`
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.id === 'dj' && djTimer.isTimeUp && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center gap-0.5">
                      <BellRing className="w-3 h-3" />
                      <span>!</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onChangeTab(null)}
            aria-label="Close drawer"
            className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center shrink-0 cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* STOPS TAB */}
          {activeTab === 'stops' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    Where We&apos;re Going
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Tap any destination to read its story and play trivia
                  </p>
                </div>
                <ThemeMascotCluster theme={room.theme} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {stats.stopDetails.map(({ stop, stopDurationMinutes, isOvernight, etaDate, isPassed, minutesAway, milesAway }) => (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => {
                      playTapChime();
                      onSelectStop(stop);
                    }}
                    className={`text-left rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 flex items-start gap-3.5 hover:opacity-95 transition-transform active:scale-[0.99] cursor-pointer`}
                  >
                    <WaypointMarkerBadge
                      category={stop.markerCategory}
                      passed={isPassed}
                    />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs ${t.textSecondary} flex items-center gap-2 flex-wrap`}>
                        <span>Stop {stop.order + 1}</span>
                        {isOvernight ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold">Overnight</span>
                          </>
                        ) : (
                          stopDurationMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{stopDurationMinutes}m stop</span>
                            </>
                          )
                        )}
                        {(room.totalDays || 1) > 1 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`font-semibold ${t.accentText}`}>
                              Day {stop.dayNumber || 1}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {isPassed ? 'Passed' : `ETA ${formatEtaTime(etaDate)}`}
                        </span>
                      </div>
                      <div className="font-display text-base font-bold truncate mt-0.5">
                        {stop.name}
                      </div>
                      <p className={`text-xs ${t.textSecondary} mt-1 line-clamp-2`}>
                        {stop.storyTitle || stop.address}
                      </p>
                      {!isPassed && minutesAway > 0 && (
                        <div className={`mt-2 text-xs font-mono-tabular font-semibold ${t.accentText}`}>
                          {formatDurationCompact(minutesAway)} · {milesAway.toFixed(1)} mi away
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MILESTONES TAB */}
          {activeTab === 'milestones' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    Adventure Milestones
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Earn badges automatically as we travel farther and get closer
                  </p>
                </div>
                <div className="font-mono-tabular text-sm font-bold">
                  {room.milestones.filter((m) => m.unlocked).length} / {room.milestones.length} Unlocked
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {room.milestones.map((ms) => {
                  const totalDays = Math.max(1, Number(room.totalDays) || 1);
                  const currentDay = Math.max(1, Math.min(totalDays, Number(room.currentDay) || 1));
                  const scope = ms.scope || 'trip';
                  const scopedStat =
                    scope === 'day'
                      ? stats.dayStats[ms.dayNumber || 1]
                      : scope === 'daily'
                        ? stats.dayStats[currentDay]
                        : null;
                  const metricPct = scopedStat ? scopedStat.percentComplete : stats.percentComplete;
                  const metricMiles = scopedStat ? scopedStat.milesTraveled : stats.milesTraveled;
                  const metricMinLeft = scopedStat ? scopedStat.minutesRemaining : stats.minutesRemaining;
                  const scopeBadge =
                    scope === 'daily'
                      ? `Daily (Day ${currentDay} · ${ms.completedDays?.length || 0}/${totalDays} days)`
                      : scope === 'day'
                        ? `Day ${ms.dayNumber || 1}`
                        : totalDays > 1
                          ? 'Entire Trip'
                          : '';

                  let progressLabel = '';
                  let progressPct = 0;
                  if (ms.triggerType === 'distance_percent') {
                    progressPct = Math.min(100, Math.round((metricPct / Math.max(1, ms.thresholdValue)) * 100));
                    progressLabel = `${metricPct}% / ${ms.thresholdValue}%${scope === 'trip' ? ' of trip' : ' of day'}`;
                  } else if (ms.triggerType === 'miles_traveled') {
                    progressPct = Math.min(100, Math.round((metricMiles / Math.max(1, ms.thresholdValue)) * 100));
                    progressLabel = `${metricMiles.toFixed(1)} / ${ms.thresholdValue} miles`;
                  } else {
                    progressLabel = `Unlocks at ${ms.thresholdValue} min left (${metricMinLeft}m left now)`;
                    progressPct = ms.unlocked ? 100 : Math.max(10, Math.min(95, Math.round((ms.thresholdValue / Math.max(ms.thresholdValue, metricMinLeft)) * 100)));
                  }

                  return (
                    <div
                      key={ms.id}
                      className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold ${ms.unlocked ? t.accentText : t.textSecondary}`}>
                            {ms.unlocked ? `Unlocked · ${ms.rewardBadge}` : `Goal · ${ms.rewardBadge}`}
                            {scopeBadge ? ` · ${scopeBadge}` : ''}
                          </div>
                          <h4 className="font-display text-base font-bold mt-0.5">
                            {ms.title}
                          </h4>
                          <p className={`text-xs ${t.textSecondary} mt-1`}>
                            {ms.description}
                          </p>
                        </div>
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            ms.unlocked ? `${t.accentBg} text-white` : 'bg-black/15 opacity-55'
                          }`}
                        >
                          {ms.unlocked ? <Trophy className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs font-mono-tabular mb-1.5">
                          <span className={t.textSecondary}>{progressLabel}</span>
                          {ms.unlocked && (
                            <span className="text-emerald-500 font-semibold">Achieved</span>
                          )}
                        </div>
                        <div className="h-2 rounded-full bg-black/20 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              ms.unlocked ? 'bg-emerald-500' : t.accentBg
                            }`}
                            style={{ width: `${ms.unlocked ? 100 : progressPct}%` }}
                          />
                        </div>
                      </div>

                      {ms.unlocked && !ms.celebratedByKid && (
                        <button
                          type="button"
                          onClick={() => {
                            playCelebrationFanfare();
                            void onTabletAction({
                              action: 'celebrate_milestone',
                              milestoneId: ms.id,
                            });
                          }}
                          className={`min-h-[44px] w-full rounded-xl ${t.accentBg} text-white text-sm font-semibold cursor-pointer`}
                        >
                          Claim Milestone Badge
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MYSTERY SNACKS TAB */}
          {activeTab === 'snacks' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    Mystery Snack Vault
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Read the clues! Parents unlock surprise snacks from the front seat.
                  </p>
                </div>
                <ThemeMascotCluster theme={room.theme} />
              </div>

              {room.snacks.length === 0 ? (
                <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-6 text-center space-y-2`}>
                  <SnackVaultPicture category="treat" locked={true} className="w-16 h-16 mx-auto" />
                  <h4 className="font-display text-base font-bold">
                    Snack Vault Is Empty
                  </h4>
                  <p className={`text-xs ${t.textSecondary} max-w-md mx-auto`}>
                    Parents can add surprise snacks or copy snacks from a past trip inside the Management View!
                  </p>
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {room.snacks.map((snack, idx) => {
                  const isLocked = snack.status === 'locked';
                  const isRevealed = snack.status === 'revealed';
                  const isClaimed = snack.status === 'claimed';

                  return (
                    <div
                      key={snack.id}
                      className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="flex items-start gap-3">
                        <SnackVaultPicture
                          category={snack.category}
                          locked={isLocked}
                          className="w-14 h-14 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold ${isLocked ? t.textSecondary : t.accentText}`}>
                            {isLocked
                              ? `Mystery Box ${idx + 1} · Locked`
                              : isRevealed
                                ? 'Surprise Unlocked!'
                                : 'Snack Claimed'}
                          </div>
                          <h4 className="font-display text-lg font-bold mt-0.5">
                            {isLocked ? 'Secret Road Trip Snack' : snack.title}
                          </h4>
                          <p className={`text-xs ${t.textSecondary} mt-1 leading-relaxed`}>
                            Clue: &ldquo;{snack.clue}&rdquo;
                          </p>
                        </div>
                      </div>

                      {isLocked ? (
                        <div className={`flex items-center gap-2 text-xs ${t.textSecondary} pt-2`}>
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>Waiting for parent reveal</span>
                        </div>
                      ) : isRevealed ? (
                        <button
                          type="button"
                          onClick={() => {
                            playSnackSparkle();
                            void onTabletAction({
                              action: 'claim_snack',
                              snackId: snack.id,
                            });
                          }}
                          className={`min-h-[44px] w-full rounded-xl ${t.accentBg} text-white text-sm font-semibold cursor-pointer`}
                        >
                          Yay! Got My Snack
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500 pt-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Enjoyed!</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}

          {/* CAR DJ TAB */}
          {activeTab === 'dj' && (
            <div className="space-y-5">
              {activeDj && (
                <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-5 space-y-4`}>
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-display text-2xl font-bold shrink-0 shadow-lg"
                      style={{ backgroundColor: activeDj.color }}
                    >
                      {activeDj.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 text-center sm:text-left">
                      <div className={`text-xs font-semibold ${t.accentText}`}>
                        Current Car DJ · {activeDj.role === 'parent' ? 'Parent' : 'Kid'}
                      </div>
                      <h3 className="font-display text-2xl font-bold mt-0.5">
                        {activeDj.name} is picking the music!
                      </h3>
                      <p className={`text-sm ${t.textSecondary} mt-1`}>
                        Playlist Vibe: {activeDj.favoriteVibe}
                      </p>
                      {room.dj.turnNote && (
                        <p className="text-xs mt-1.5 opacity-80">
                          {room.dj.turnNote}
                        </p>
                      )}
                    </div>

                    {/* Live DJ Countdown Badge */}
                    <div
                      className={`rounded-2xl px-4 py-3 text-center shrink-0 border ${
                        djTimer.isTimeUp
                          ? 'bg-rose-500/15 border-rose-500 text-rose-500 animate-pulse'
                          : `${t.surfaceBg} ${t.borderColor}`
                      }`}
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wide flex items-center justify-center gap-1.5">
                        {djTimer.isTimeUp ? (
                          <>
                            <BellRing className="w-3.5 h-3.5" />
                            <span>Time&apos;s Up!</span>
                          </>
                        ) : (
                          <>
                            <Clock className={`w-3.5 h-3.5 ${t.accentText}`} />
                            <span className={t.textSecondary}>Turn Timer</span>
                          </>
                        )}
                      </div>
                      <div className="font-mono-tabular text-2xl font-extrabold mt-0.5">
                        {djTimer.formatted}
                      </div>
                    </div>
                  </div>

                  {/* Countdown Progress Bar */}
                  <div className="h-2 rounded-full bg-black/15 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        djTimer.isTimeUp ? 'bg-rose-500' : t.accentBg
                      }`}
                      style={{
                        width: `${djTimer.isTimeUp ? 100 : djTimer.progressPct}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Kid Interactive Animated DJ Spin Wheel */}
              <DjSpinWheel
                family={room.family}
                activeDjId={room.dj.activeDjId}
                theme={room.theme}
                isTimeUp={djTimer.isTimeUp}
                onSpinComplete={(picked) => {
                  void onTabletAction({
                    action: 'spin_dj',
                    nextDjId: picked.id,
                  });
                }}
              />

              <div>
                <h4 className="font-display text-base font-bold mb-3">
                  Family DJ Lineup
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {room.family.map((member) => {
                    const isCurrent = member.id === activeDj?.id;
                    return (
                      <div
                        key={member.id}
                        className={`rounded-2xl border p-3.5 ${
                          isCurrent
                            ? `border-2 ${t.accentRing} ${t.surfaceMutedBg}`
                            : `${t.borderColor} ${t.surfaceMutedBg} opacity-80`
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                            style={{ backgroundColor: member.color }}
                          >
                            {member.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">
                              {member.name}
                            </div>
                            <div className={`text-xs ${t.textSecondary}`}>
                              {member.role === 'parent' ? 'Parent' : 'Kid'}
                            </div>
                          </div>
                        </div>
                        <div className={`text-xs ${t.textSecondary} mt-2 truncate`}>
                          {member.favoriteVibe}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* BINGO & I-SPY TAB (Visual-First for Pre-Readers & Kids) */}
          {activeTab === 'bingo' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    Picture Road Trip Bingo
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Tap any picture you spot outside the window! Spot 4 or more for Bingo.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-mono-tabular text-sm font-bold mr-1">
                    {spottedCount} / {room.bingo.items.length} Spotted · Score: {room.bingo.ispyScore}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !readAloudBingo;
                      setReadAloudBingo(next);
                      if (!next) {
                        stopKidSpeech();
                      } else {
                        speakKidText('Voice read aloud is on!');
                      }
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      readAloudBingo ? `${t.accentBg} text-white` : t.surfaceMutedBg
                    }`}
                  >
                    {readAloudBingo ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{readAloudBingo ? 'Voice On' : 'Voice Off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapChime();
                      void onTabletAction({ action: 'reset_bingo' });
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapChime();
                      void onTabletAction({ action: 'new_bingo_card' });
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl ${t.accentBg} text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>New Card</span>
                  </button>
                </div>
              </div>

              {spottedCount >= 4 && (
                <div className={`rounded-2xl ${t.accentBg} text-white px-4 py-3 flex items-center justify-between`}>
                  <span className="font-display font-bold text-base">
                    BINGO! You spotted {spottedCount} road trip treasures!
                  </span>
                  <ThemeMascotCluster theme={room.theme} />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {room.bingo.items.map((item) => {
                  const pictureKey = inferBingoImageKey(item);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        playTapChime();
                        if (readAloudBingo) {
                          speakKidText(
                            !item.spotted ? `Spotted ${item.label}!` : item.label
                          );
                        }
                        void onTabletAction({
                          action: 'toggle_bingo',
                          itemId: item.id,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          playTapChime();
                          void onTabletAction({
                            action: 'toggle_bingo',
                            itemId: item.id,
                          });
                        }
                      }}
                      aria-pressed={item.spotted}
                      className={`group relative rounded-2xl border p-2.5 text-left transition-transform duration-150 active:scale-[0.98] flex flex-col gap-2 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 ${t.accentRing} ${
                        item.spotted
                          ? `${t.accentBg} text-white border-transparent shadow-lg`
                          : `${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary}`
                      }`}
                    >
                      {/* Big Illustrated Picture Frame */}
                      <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-white shadow-inner">
                        <BingoPicture imageKey={pictureKey} className="w-full h-full object-cover" />

                        {/* Listen-only Speaker Button for Pre-Readers */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakKidText(item.label);
                          }}
                          aria-label={`Hear ${item.label} aloud`}
                          title={`Hear "${item.label}"`}
                          className="absolute bottom-1.5 left-1.5 min-w-[36px] min-h-[36px] w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>

                        {/* Spotted Check Stamp & Found Pill */}
                        {item.spotted && (
                          <>
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-emerald-600/95 text-white text-[10px] font-bold uppercase tracking-wide shadow">
                              Found
                            </span>
                            <div className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-emerald-500 text-white border-2 border-white flex items-center justify-center shadow-md">
                              <Check className="w-5 h-5 stroke-[3]" />
                            </div>
                          </>
                        )}
                      </div>

                      {/* Responsive Auto-Scaled Caption (never truncated) */}
                      <div className="min-h-[34px] px-0.5 pb-0.5 flex items-center justify-center">
                        <AutoScaleBingoLabel
                          text={item.label}
                          maxFontSize={13.5}
                          minFontSize={7.5}
                          maxLines={2}
                          lineHeight={1.12}
                          className="font-display font-bold"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* US LICENSE PLATE HUNT TAB */}
          {activeTab === 'plates' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold">
                    US License Plate Hunt
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Tap any state license plate when you spot it out the window! Collect all {US_LICENSE_PLATES.length}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-mono-tabular text-sm font-bold mr-1">
                    {spottedPlatesCount} / {US_LICENSE_PLATES.length} Spotted
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !readAloudPlates;
                      setReadAloudPlates(next);
                      if (!next) {
                        stopKidSpeech();
                      } else {
                        speakKidText('License plate voice is on!');
                      }
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      readAloudPlates ? `${t.accentBg} text-white` : t.surfaceMutedBg
                    }`}
                  >
                    {readAloudPlates ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{readAloudPlates ? 'Voice On' : 'Voice Off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapChime();
                      void onTabletAction({ action: 'reset_license_plates' });
                    }}
                    disabled={spottedPlatesCount === 0}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset All</span>
                  </button>
                </div>
              </div>

              {/* Overall Progress Bar */}
              <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-3.5 space-y-2`}>
                <div className="flex items-center justify-between text-xs font-mono-tabular">
                  <span className="font-semibold">
                    {spottedPlatesCount === US_LICENSE_PLATES.length
                      ? 'ALL 51 PLATES SPOTTED! Road Trip Legend!'
                      : `${US_LICENSE_PLATES.length - spottedPlatesCount} states left to spot`}
                  </span>
                  <span className={`font-bold ${t.accentText}`}>{plateProgressPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-black/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      spottedPlatesCount === US_LICENSE_PLATES.length ? 'bg-emerald-500' : t.accentBg
                    }`}
                    style={{ width: `${Math.max(spottedPlatesCount > 0 ? 3 : 0, plateProgressPct)}%` }}
                  />
                </div>
              </div>

              {/* Search & Region Filters */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${t.textSecondary} pointer-events-none`} />
                  <input
                    type="text"
                    value={plateSearch}
                    onChange={(e) => setPlateSearch(e.target.value)}
                    placeholder="Search state name, code (CA), or motto..."
                    className={`w-full min-h-[44px] pl-10 pr-9 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-sm focus:outline-none focus:ring-2 ${t.accentRing}`}
                  />
                  {plateSearch && (
                    <button
                      type="button"
                      onClick={() => setPlateSearch('')}
                      aria-label="Clear search"
                      className={`absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center ${t.textSecondary} cursor-pointer`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      { id: 'all', label: `All (${US_LICENSE_PLATES.length})` },
                      { id: 'found', label: `Found (${spottedPlatesCount})` },
                      { id: 'remaining', label: `Not Found (${US_LICENSE_PLATES.length - spottedPlatesCount})` },
                      { id: 'West', label: 'West' },
                      { id: 'Midwest', label: 'Midwest' },
                      { id: 'South', label: 'South' },
                      { id: 'Northeast', label: 'Northeast' },
                    ] as const
                  ).map((chip) => {
                    const selected = plateFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          playTapChime();
                          setPlateFilter(chip.id);
                        }}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          selected
                            ? `${t.accentBg} text-white`
                            : `${t.surfaceMutedBg} ${t.textSecondary} hover:opacity-90`
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* License Plates Grid */}
              {filteredPlates.length === 0 ? (
                <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-8 text-center space-y-2`}>
                  <Car className={`w-10 h-10 mx-auto ${t.textSecondary} opacity-60`} />
                  <h4 className="font-display text-base font-bold">
                    No License Plates Match
                  </h4>
                  <p className={`text-xs ${t.textSecondary}`}>
                    Try clearing your search or switching back to All states.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPlateSearch('');
                      setPlateFilter('all');
                    }}
                    className={`min-h-[44px] px-4 rounded-xl ${t.accentBg} text-white text-xs font-semibold cursor-pointer mt-2`}
                  >
                    Show All {US_LICENSE_PLATES.length} Plates
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredPlates.map((plate) => {
                    const isSpotted = spottedPlatesSet.has(plate.code);
                    return (
                      <div
                        key={plate.code}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          playTapChime();
                          if (readAloudPlates) {
                            speakKidText(
                              !isSpotted
                                ? `Spotted ${plate.name}!`
                                : `${plate.name}`
                            );
                          }
                          void onTabletAction({
                            action: 'toggle_license_plate',
                            stateCode: plate.code,
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            playTapChime();
                            void onTabletAction({
                              action: 'toggle_license_plate',
                              stateCode: plate.code,
                            });
                          }
                        }}
                        aria-pressed={isSpotted}
                        className={`group relative rounded-2xl border p-2.5 text-left transition-transform duration-150 active:scale-[0.98] flex flex-col gap-2 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 ${t.accentRing} ${
                          isSpotted
                            ? `${t.accentBg} text-white border-transparent shadow-lg`
                            : `${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary}`
                        }`}
                      >
                        <div className="relative w-full">
                          <LicensePlatePicture
                            plate={plate}
                            className="w-full h-auto rounded-xl shadow-sm"
                          />

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakKidText(`${plate.name}, ${plate.nickname}`);
                            }}
                            aria-label={`Hear ${plate.name} license plate aloud`}
                            title={`Hear "${plate.name}"`}
                            className="absolute bottom-1.5 left-1.5 min-w-[34px] min-h-[34px] w-8 h-8 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>

                          {isSpotted && (
                            <div className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white border-2 border-white flex items-center justify-center shadow-md">
                              <Check className="w-4 h-4 stroke-[3]" />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1.5 px-1 pb-0.5">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold leading-tight truncate">
                              {plate.name}
                            </div>
                            <div
                              className={`text-[11px] truncate ${
                                isSpotted ? 'text-white/85' : t.textSecondary
                              }`}
                            >
                              {plate.code} · {plate.region}
                            </div>
                          </div>
                          {isSpotted && (
                            <span className="text-[10px] font-bold uppercase tracking-wide shrink-0 opacity-95">
                              Found
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* THEMES, MAP CAR ICON & OFFLINE TAB */}
          {activeTab === 'themes' && (
            <div className="space-y-6">
              {/* Active Device Profile Banner */}
              <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl ${t.accentBg} text-white flex items-center justify-center shrink-0`}>
                    <Tablet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold ${t.accentText}`}>
                      Active Device Profile
                    </div>
                    <div className="font-display text-base font-bold truncate">
                      {activeProfile.name}
                    </div>
                    <div className={`text-xs ${t.textSecondary}`}>
                      Theme, Bingo, License Plates &amp; Trivia progress save separately for this profile
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenProfileModal}
                  className={`min-h-[40px] px-3.5 rounded-xl ${t.surfaceBg} border ${t.borderColor} text-xs font-semibold cursor-pointer shrink-0`}
                >
                  Rename / Switch Profile
                </button>
              </div>

              {/* Map Car Icon Picker */}
              <div>
                <div className="mb-3">
                  <h3 className="font-display text-xl font-bold">
                    Choose Your Map Car Icon
                  </h3>
                  <p className={`text-sm ${t.textSecondary}`}>
                    Pick a sports car, pickup truck, minivan, jeep, or upload your own picture for the map
                  </p>
                </div>
                <VehicleIconPicker
                  theme={room.theme}
                  value={room.vehicleIcon}
                  themedStyle
                  onChange={(vehicleIcon) => {
                    playTapChime();
                    void onTabletAction({
                      action: 'set_vehicle_icon',
                      vehicleIcon,
                    });
                  }}
                />
              </div>

              {/* Offline Pre-Download Card */}
              <div className={`rounded-2xl border ${t.borderColor} ${t.surfaceMutedBg} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-display text-lg font-bold">
                    {isOnline ? (
                      <CloudDownload className={`w-5 h-5 ${t.accentText}`} />
                    ) : (
                      <WifiOff className={`w-5 h-5 ${t.accentText}`} />
                    )}
                    <span>Offline Road Trip Pack</span>
                  </div>
                  <p className={`text-xs sm:text-sm ${t.textSecondary}`}>
                    {offlineBundle
                      ? `Saved locally (${formatBytes(offlineBundle.bundleSizeBytes)}) on ${new Date(
                          offlineBundle.downloadedAt
                        ).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Ready for no-reception areas!`
                      : 'Download route geometry, stops, stories, trivia, and games before driving into dead zones.'}
                  </p>
                  {pendingCount > 0 && (
                    <p className={`text-xs font-semibold ${t.accentText}`}>
                      {pendingCount} offline updates queued — will sync automatically when signal returns.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={() => {
                      playTapChime();
                      setPdfBusy(true);
                      void exportTripToPdf(room).finally(() => setPdfBusy(false));
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-xl ${t.surfaceBg} ${t.textPrimary} border ${t.borderColor} text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60`}
                  >
                    <Printer className="w-4 h-4" />
                    <span>{pdfBusy ? 'Creating PDF...' : 'Printable PDF Kit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapChime();
                      exportTripToJsonFile(room);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl ${t.surfaceBg} ${t.textPrimary} border ${t.borderColor} text-sm font-semibold flex items-center gap-2 cursor-pointer`}
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Export .json</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapChime();
                      void onDownloadOffline();
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-xl ${t.accentBg} text-white text-sm font-semibold flex items-center gap-2 cursor-pointer`}
                  >
                    <CloudDownload className="w-4 h-4" />
                    <span>{offlineBundle ? 'Refresh Offline Copy' : 'Download Trip Offline'}</span>
                  </button>
                  <PWAInstallButton className={`${t.surfaceBg} ${t.textPrimary} border ${t.borderColor}`} />
                </div>
              </div>

              {/* Adventure Themes */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-display text-xl font-bold">
                      Theme for {activeProfile.name}
                    </h3>
                    <p className={`text-sm ${t.textSecondary}`}>
                      Pick this device&apos;s own theme—classic atlas, dinosaurs, space, forest, ocean, night drive, or royal princess
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {THEME_LIST.map((themeOption) => {
                    const selected = room.theme === themeOption.id;
                    return (
                      <button
                        key={themeOption.id}
                        type="button"
                        onClick={() => {
                          playTapChime();
                          void onTabletAction({
                            action: 'set_theme',
                            theme: themeOption.id as ThemeId,
                          });
                        }}
                        className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                          selected
                            ? `border-2 ring-4 ${t.accentRing} ${t.surfaceMutedBg}`
                            : `${t.borderColor} ${t.surfaceMutedBg} opacity-90 hover:opacity-100`
                        }`}
                      >
                        <ThemeArtworkCard
                          theme={themeOption.id}
                          className="w-full h-28 mb-3"
                          alt={themeOption.name}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-display font-bold text-base">
                              {themeOption.name}
                            </div>
                            <div className={`text-xs ${t.textSecondary}`}>
                              {themeOption.subtitle}
                            </div>
                          </div>
                          {selected && (
                            <span className={`px-2 py-1 rounded-lg text-xs font-bold text-white ${t.accentBg}`}>
                              Active
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
