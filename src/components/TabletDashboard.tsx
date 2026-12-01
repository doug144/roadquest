import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BellRing,
  Car,
  CheckCircle2,
  CloudDownload,
  Disc3,
  Flag,
  Gift,
  Grid,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Palette,
  Pencil,
  QrCode,
  Shield,
  Tablet,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { THEMES } from '../data/themes';
import { isAudioMuted, playDjTimeUpAlert, playTapChime, setAudioMuted } from '../lib/audio';
import {
  getStoredActiveProfileId,
  getStoredDeviceName,
  resolveActiveProfile,
  sanitizeDeviceProfileId,
  setStoredActiveProfileId,
  setStoredDeviceName,
} from '../lib/deviceProfiles';
import { getDjTimerState } from '../lib/djTimer';
import {
  formatTripDateCompact,
  formatTripDateShort,
  getDayDate,
  getPrimaryTripDate,
} from '../lib/tripDates';
import {
  computeTripStats,
  formatDurationCompact,
  formatEtaTime,
  haversineMeters,
  projectPointOntoPath,
} from '../lib/routeMath';
import type {
  CelebrationEvent,
  LatLngPoint,
  OfflineTripBundle,
  TripRoom,
  WaypointStop,
} from '../types/trip';
import { ActivitiesDrawer, type DrawerTab } from './ActivitiesDrawer';
import { CelebrationBanner } from './CelebrationBanner';
import { DestinationSheet } from './DestinationSheet';
import { LiveMapCanvas } from './LiveMapCanvas';
import { ThemeMascotCluster, TripVehicleIllustration } from './ThemeArt';

interface TabletDashboardProps {
  room: TripRoom;
  apiKey: string;
  isOnline: boolean;
  isActive?: boolean;
  offlineBundle: OfflineTripBundle | null;
  pendingCount: number;
  celebrations: CelebrationEvent[];
  activeTab: DrawerTab | null;
  selectedStopId: string | null;
  showQrModal: boolean;
  onOverlayChange: (next: {
    tabletTab: DrawerTab | null;
    tabletStopId: string | null;
    tabletQrOpen: boolean;
  }) => void;
  onDismissCelebration: (id: string) => void;
  onDownloadOffline: () => Promise<OfflineTripBundle | null>;
  onTabletAction: (payload: Record<string, unknown>) => Promise<void>;
  onRouteComputed?: (summary: {
    totalMeters: number;
    totalDurationSeconds: number;
    path: LatLngPoint[];
    legs: Array<{ distanceMeters: number; durationSeconds: number }>;
  }) => void;
  onSwitchToParent: () => void;
  onExitRoom: () => void;
}

export const TabletDashboard: React.FC<TabletDashboardProps> = ({
  room,
  apiKey,
  isOnline,
  isActive = true,
  offlineBundle,
  pendingCount,
  celebrations,
  activeTab,
  selectedStopId,
  showQrModal,
  onOverlayChange,
  onDismissCelebration,
  onDownloadOffline,
  onTabletAction,
  onRouteComputed,
  onSwitchToParent,
  onExitRoom,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted());
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    getStoredActiveProfileId(room.roomCode)
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState('');
  const [newProfileNameDraft, setNewProfileNameDraft] = useState('');
  const autoPromptedRoomRef = React.useRef<string | null>(null);

  useEffect(() => {
    setActiveProfileId(getStoredActiveProfileId(room.roomCode));
  }, [room.roomCode]);

  const { profile: activeProfile, isRegistered: isProfileRegistered } = useMemo(
    () => resolveActiveProfile(room, activeProfileId),
    [room, activeProfileId]
  );

  const profileRoom = useMemo<TripRoom>(() => {
    const spottedSet = new Set(activeProfile.bingoSpottedIds);
    return {
      ...room,
      theme: activeProfile.theme,
      bingo: {
        ...room.bingo,
        ispyScore: activeProfile.bingoScore,
        items: room.bingo.items.map((item) => ({
          ...item,
          spotted: spottedSet.has(item.id),
        })),
      },
      licensePlates: {
        spottedStates: activeProfile.spottedPlates,
      },
    };
  }, [room, activeProfile]);

  const dispatchProfileAction = React.useCallback(
    (payload: Record<string, unknown>) =>
      onTabletAction({
        profileId: activeProfile.id,
        profileName: activeProfile.name,
        ...payload,
      }),
    [onTabletAction, activeProfile.id, activeProfile.name]
  );

  useEffect(() => {
    if (!isActive || isProfileRegistered) return;
    const roomKey = room.roomCode.toUpperCase();
    if (autoPromptedRoomRef.current === roomKey) return;
    autoPromptedRoomRef.current = roomKey;

    const rememberedName = getStoredDeviceName();
    if (rememberedName) {
      void onTabletAction({
        action: 'upsert_device_profile',
        profileId: activeProfile.id,
        profileName: rememberedName,
        theme: room.theme,
      });
      return;
    }

    try {
      if (sessionStorage.getItem(`roadquest:profile-prompted:${roomKey}`)) {
        return;
      }
      sessionStorage.setItem(`roadquest:profile-prompted:${roomKey}`, '1');
    } catch {
      // Ignore
    }
    setProfileNameDraft('');
    setShowProfileModal(true);
  }, [isActive, isProfileRegistered, room.roomCode, room.theme, activeProfile.id, onTabletAction]);

  const selectedStop = useMemo<WaypointStop | null>(
    () =>
      selectedStopId
        ? room.stops.find((s) => s.id === selectedStopId) ?? null
        : null,
    [room.stops, selectedStopId]
  );

  const setActiveTab = (nextTab: DrawerTab | null) => {
    onOverlayChange({
      tabletTab: nextTab,
      tabletStopId: nextTab ? null : selectedStopId,
      tabletQrOpen: false,
    });
  };

  const setSelectedStop = (stop: WaypointStop | null) => {
    onOverlayChange({
      tabletTab: stop ? null : activeTab,
      tabletStopId: stop ? stop.id : null,
      tabletQrOpen: false,
    });
  };

  const setShowQrModal = (open: boolean) => {
    onOverlayChange({
      tabletTab: open ? null : activeTab,
      tabletStopId: open ? null : selectedStopId,
      tabletQrOpen: open,
    });
  };
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mapDayScope, setMapDayScope] = useState<'all' | number>('all');
  const prevDjRemainingRef = React.useRef<number | null>(null);
  const alertedDjTurnRef = React.useRef<string | null>(null);

  const t = THEMES[profileRoom.theme];
  const stats = useMemo(() => computeTripStats(profileRoom), [profileRoom]);
  const totalDays = Math.max(1, Math.min(30, Number(room.totalDays) || 1));
  const currentTripDay = Math.max(1, Math.min(totalDays, Number(room.currentDay) || 1));

  // Reset day scope to 'all' if trip becomes single-day or scope exceeds totalDays
  useEffect(() => {
    if (totalDays <= 1 && mapDayScope !== 'all') {
      setMapDayScope('all');
    } else if (typeof mapDayScope === 'number' && mapDayScope > totalDays) {
      setMapDayScope(totalDays);
    }
  }, [totalDays, mapDayScope]);

  const activeDayStat =
    typeof mapDayScope === 'number' && totalDays > 1
      ? stats.dayStats[mapDayScope]
      : null;

  const hudPercent = activeDayStat ? activeDayStat.percentComplete : stats.percentComplete;
  const hudMinutesLeft = activeDayStat ? activeDayStat.minutesRemaining : stats.minutesRemaining;
  const hudMilesLeft = activeDayStat ? activeDayStat.milesRemaining : stats.milesRemaining;
  const hudEtaDate = activeDayStat ? activeDayStat.finalEtaDate : stats.finalEtaDate;
  const hudNextStop = useMemo(() => {
    if (typeof mapDayScope !== 'number' || totalDays <= 1) return stats.nextStop;
    const dayStops = stats.stopDetails.filter(
      (d) => (d.stop.dayNumber || 1) === mapDayScope
    );
    const nextInDay = dayStops.find((d) => !d.isPassed) ?? dayStops[dayStops.length - 1];
    return nextInDay
      ? {
          stop: nextInDay.stop,
          etaDate: nextInDay.etaDate,
          minutesAway: nextInDay.minutesAway,
          milesAway: nextInDay.milesAway,
        }
      : undefined;
  }, [mapDayScope, totalDays, stats]);

  const activeDj =
    room.family.find((f) => f.id === room.dj.activeDjId) || room.family[0];
  const djTimer = useMemo(() => getDjTimerState(room.dj, nowMs), [room.dj, nowMs]);
  const revealedSnacksCount = room.snacks.filter((s) => s.status === 'revealed').length;
  const uncelebratedMilestonesCount = room.milestones.filter(
    (m) => m.unlocked && !m.celebratedByKid
  ).length;
  const spottedPlatesCount = activeProfile.spottedPlates.length;

  // Keep tablet screen awake while Tablet Mode is visible using Screen Wake Lock API
  useEffect(() => {
    if (!isActive || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let wakeSentinel: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const acquireWakeLock = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      try {
        const navWake = (
          navigator as unknown as {
            wakeLock?: {
              request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
            };
          }
        ).wakeLock;
        if (!navWake) return;
        const sentinel = await navWake.request('screen');
        if (disposed) {
          void sentinel.release().catch(() => {});
          return;
        }
        wakeSentinel = sentinel;
      } catch {
        // Wake lock may fail before a user gesture or in restricted iframes
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };

    const handleGestureRetry = () => {
      if (!wakeSentinel) {
        void acquireWakeLock();
      }
    };

    void acquireWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pointerdown', handleGestureRetry, { passive: true });

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pointerdown', handleGestureRetry);
      if (wakeSentinel) {
        void wakeSentinel.release().catch(() => {});
        wakeSentinel = null;
      }
    };
  }, [isActive]);

  // Live 1-second DJ countdown ticker (only runs while visible)
  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  // Reset transition tracker when active DJ turn changes
  const djTurnKey = `${room.dj.activeDjId}:${room.dj.turnEndsAt || room.dj.lastChangedAt}`;
  useEffect(() => {
    prevDjRemainingRef.current = null;
  }, [djTurnKey]);

  // Play DJ Time's Up sound once when countdown finishes while Tablet Mode is active
  useEffect(() => {
    if (!isActive) return;
    const prev = prevDjRemainingRef.current;
    prevDjRemainingRef.current = djTimer.remainingSec;
    if (
      prev !== null &&
      prev > 0 &&
      djTimer.remainingSec === 0 &&
      alertedDjTurnRef.current !== djTurnKey
    ) {
      alertedDjTurnRef.current = djTurnKey;
      playDjTimeUpAlert();
    }
  }, [isActive, djTimer.remainingSec, djTurnKey]);

  // Listen for fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const routePathRef = React.useRef(room.routeSummary.path);
  useEffect(() => {
    routePathRef.current = room.routeSummary.path;
  }, [room.routeSummary.path]);

  const lastTabletGpsRef = React.useRef<{
    localMs: number;
    cloudMs: number;
    lat: number;
    lng: number;
  }>({ localMs: 0, cloudMs: 0, lat: 0, lng: 0 });

  // Optional standalone tablet GPS listener when trip is active (never runs once completed)
  useEffect(() => {
    if (!isActive || room.completed || room.trackingMode !== 'gps' || !navigator.geolocation) {
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const prev = lastTabletGpsRef.current;
        const movedFromCloud =
          prev.cloudMs === 0
            ? Infinity
            : haversineMeters({ lat: prev.lat, lng: prev.lng }, coords);
        if (now - prev.localMs < 2000 && movedFromCloud < 20) return;
        prev.localMs = now;

        const shouldSyncCloud =
          now - prev.cloudMs >= 15000 && movedFromCloud >= 60;
        if (shouldSyncCloud || prev.cloudMs === 0) {
          prev.cloudMs = now;
          prev.lat = coords.lat;
          prev.lng = coords.lng;
        }

        const proj = projectPointOntoPath(coords, routePathRef.current);
        const speedMph = pos.coords.speed ? Math.round(pos.coords.speed * 2.23694) : 55;
        void onTabletAction({
          action: 'update_gps',
          lat: coords.lat,
          lng: coords.lng,
          progressRatio: proj.progressRatio,
          speedMph,
          skipFirestoreWrite: !shouldSyncCloud,
        });
      },
      () => {
        // Ignore silent geolocation denial on tablet
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [isActive, room.completed, room.trackingMode, onTabletAction]);

  // Generate QR code for smartphone parent pairing
  useEffect(() => {
    if (!showQrModal) return;
    const params = new URLSearchParams({
      mode: 'parent',
      room: room.roomCode,
    });
    if (room.kidAccessPin) {
      params.set('pin', room.kidAccessPin);
    } else if (room.tripId) {
      params.set('trip', room.tripId);
    }
    const parentUrl = `${window.location.origin}/?${params.toString()}`;
    QRCode.toDataURL(parentUrl, { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [showQrModal, room.roomCode, room.kidAccessPin, room.tripId]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside some preview iframes
    }
  };

  const selectedStopDetail = selectedStop
    ? stats.stopDetails.find((d) => d.stop.id === selectedStop.id)
    : undefined;

  return (
    <div className={`relative w-full h-dvh overflow-hidden flex flex-col ${t.canvasBg} ${t.textPrimary}`}>
      {/* TOP PROGRESS TRACKER HUD */}
      <header
        className={`relative z-20 border-b ${t.borderColor} ${t.surfaceBg} px-3 sm:px-6 py-2 pt-safe shadow-sm`}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-4">
          {/* Top Row on Mobile / Left Slot on Desktop */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onExitRoom}
                title="Back to Trip Launcher"
                className="shrink-0 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <TripVehicleIllustration
                  theme={profileRoom.theme}
                  vehicleIcon={profileRoom.vehicleIcon}
                  className="w-9 h-9 sm:w-10 sm:h-10"
                />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-sm sm:text-lg font-bold truncate">
                    {room.title}
                  </h1>
                  {room.completed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-[10px] sm:text-xs font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Completed</span>
                    </span>
                  )}
                  <ThemeMascotCluster theme={profileRoom.theme} className="hidden lg:inline-flex" />
                </div>
                <div className={`text-[11px] sm:text-xs ${t.textSecondary} flex items-center gap-1.5 sm:gap-2 truncate`}>
                  <span className="font-mono-tabular font-semibold shrink-0">Trip {room.roomCode}</span>
                  {(() => {
                    const activeDate =
                      totalDays > 1
                        ? getDayDate(room, currentTripDay) || getPrimaryTripDate(room)
                        : getPrimaryTripDate(room);
                    if (!activeDate) return null;
                    return (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold shrink-0">
                          {formatTripDateShort(activeDate)}
                        </span>
                      </>
                    );
                  })()}
                  {totalDays > 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold shrink-0">
                        Day {currentTripDay}/{totalDays}
                      </span>
                    </>
                  )}
                  {activeDj && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate inline-flex items-center gap-1">
                        <span>DJ: {activeDj.name}</span>
                        <span
                          className={`font-mono-tabular font-bold ${
                            djTimer.isTimeUp ? 'text-rose-500' : t.accentText
                          }`}
                        >
                          ({djTimer.isTimeUp ? "Time's Up" : djTimer.formatted})
                        </span>
                      </span>
                    </>
                  )}
                  {!isOnline && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1 font-semibold shrink-0 ${t.accentText}`}>
                        <WifiOff className="w-3 h-3" />
                        <span>Offline</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Mobile Utilities (<md) */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onSwitchToParent}
                className={`min-h-[44px] px-3 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Management</span>
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMobileMenu((v) => !v)}
                  aria-label="Trip options"
                  aria-expanded={showMobileMenu}
                  className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer`}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {showMobileMenu && (
                  <div
                    className={`absolute right-0 top-12 z-40 w-52 rounded-2xl border ${t.borderColor} ${t.surfaceBg} p-1.5 shadow-xl space-y-1`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        setProfileNameDraft(activeProfile.name);
                        setShowProfileModal(true);
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      <Tablet className={`w-4 h-4 ${t.accentText}`} />
                      <span className="truncate">Device: {activeProfile.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        playTapChime();
                        void onDownloadOffline();
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      <CloudDownload className={`w-4 h-4 ${offlineBundle ? 'text-emerald-500' : ''}`} />
                      <span>{offlineBundle ? 'Update Offline Pack' : 'Save Offline'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        setShowQrModal(true);
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Pair Management Device</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !muted;
                        setMuted(next);
                        setAudioMuted(next);
                        setShowMobileMenu(false);
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>{muted ? 'Unmute Chimes' : 'Mute Chimes'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        void toggleFullscreen();
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                      <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMobileMenu(false);
                        onExitRoom();
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl hover:opacity-90 ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-2.5 cursor-pointer`}
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Switch Trip</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center Progress Bar & "How Much Longer?" (or Arrival Banner when Completed) */}
          <div className="flex-1 md:min-w-[240px] md:max-w-md">
            {room.completed ? (
              <>
                <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono-tabular mb-1 gap-2">
                  <span className="font-bold text-emerald-500 inline-flex items-center gap-1 shrink-0">
                    <Flag className="w-3 h-3" />
                    <span>Trip Completed</span>
                  </span>
                  <span className={`${t.accentText} font-bold truncate`}>
                    Arrived · Tracking Off
                  </span>
                  <span className={`${t.textSecondary} shrink-0`}>
                    {Math.round(stats.totalMiles)} mi total
                  </span>
                </div>
                <div className={`relative h-2 sm:h-3 rounded-full ${t.surfaceMutedBg} overflow-hidden border ${t.borderColor}`}>
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-emerald-500"
                    style={{ width: '100%' }}
                  />
                </div>
                <div className={`hidden sm:flex mt-1 text-[11px] ${t.textSecondary} items-center justify-between truncate`}>
                  <span className="truncate">
                    Arrived at{' '}
                    <strong className={t.textPrimary}>
                      {[...room.stops].sort((a, b) => a.order - b.order).slice(-1)[0]?.name || 'Destination'}
                    </strong>
                  </span>
                  {room.completedAt && (
                    <span className="font-mono-tabular shrink-0 ml-2">
                      {new Date(room.completedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono-tabular mb-1 gap-2">
                  <span className="font-bold shrink-0">
                    {typeof mapDayScope === 'number' && totalDays > 1
                      ? `Day ${mapDayScope}: ${hudPercent}%`
                      : `${hudPercent}% Done`}
                  </span>
                  <span className={t.accentText + ' font-bold truncate'}>
                    {formatDurationCompact(hudMinutesLeft)} left · {hudMilesLeft.toFixed(1)} mi
                  </span>
                  <span className={`${t.textSecondary} shrink-0`}>
                    ETA {formatEtaTime(hudEtaDate)}
                  </span>
                </div>
                <div className={`relative h-2 sm:h-3 rounded-full ${t.surfaceMutedBg} overflow-hidden border ${t.borderColor}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${t.accentBg}`}
                    style={{ width: `${Math.max(4, hudPercent)}%` }}
                  />
                </div>
                {hudNextStop && (
                  <div className={`hidden sm:flex mt-1 text-[11px] ${t.textSecondary} items-center justify-between truncate`}>
                    <span className="truncate">
                      Next: <strong className={t.textPrimary}>{hudNextStop.stop.name}</strong>
                    </span>
                    <span className="font-mono-tabular shrink-0 ml-2">
                      {formatDurationCompact(hudNextStop.minutesAway)} ({formatEtaTime(hudNextStop.etaDate)})
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Desktop / Tablet Quick Utilities (md+) */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileNameDraft(activeProfile.name);
                setShowProfileModal(true);
              }}
              title="Name or switch device profile"
              className={`min-h-[44px] px-3 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer max-w-[160px]`}
            >
              <Tablet className={`w-4 h-4 shrink-0 ${t.accentText}`} />
              <span className="truncate">{activeProfile.name}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapChime();
                void onDownloadOffline();
              }}
              title={offlineBundle ? 'Offline pack saved' : 'Save trip for offline use'}
              className={`min-h-[44px] px-3 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
            >
              <CloudDownload className={`w-4 h-4 ${offlineBundle ? 'text-emerald-500' : ''}`} />
              <span className="hidden lg:inline">
                {offlineBundle ? 'Saved Offline' : 'Save Offline'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              title="Pair management device"
              className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer`}
            >
              <QrCode className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setAudioMuted(next);
              }}
              title={muted ? 'Unmute chimes' : 'Mute chimes'}
              className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer`}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
              className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onSwitchToParent}
              className={`min-h-[44px] px-3 rounded-xl ${t.surfaceMutedBg} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
            >
              <Shield className="w-4 h-4" />
              <span>Management</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN FULL-BLEED MAP CANVAS */}
      <main className="relative flex-1 w-full min-h-0">
        {totalDays > 1 && (
          <div className="absolute top-3 left-3 right-3 z-10 flex justify-center pointer-events-none">
            <div
              className={`pointer-events-auto inline-flex items-center gap-1 p-1 rounded-2xl border ${t.borderColor} ${t.surfaceBg} shadow-lg overflow-x-auto max-w-full`}
            >
              <button
                type="button"
                onClick={() => {
                  playTapChime();
                  setMapDayScope('all');
                }}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  mapDayScope === 'all'
                    ? `${t.accentBg} text-white`
                    : `${t.textSecondary} hover:opacity-90`
                }`}
              >
                Entire Trip
              </button>
              {Array.from({ length: totalDays }, (_, idx) => idx + 1).map((dayNum) => {
                const isSelected = mapDayScope === dayNum;
                const isCurrent = currentTripDay === dayNum;
                const dayDate = getDayDate(room, dayNum);
                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => {
                      playTapChime();
                      setMapDayScope(dayNum);
                    }}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      isSelected
                        ? `${t.accentBg} text-white`
                        : `${t.textSecondary} hover:opacity-90`
                    }`}
                  >
                    Day {dayNum}
                    {dayDate ? ` · ${formatTripDateCompact(dayDate)}` : ''}
                    {isCurrent ? ' (Today)' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {room.completed && (
          <div
            className={`absolute ${
              totalDays > 1 ? 'top-16' : 'top-3'
            } left-3 right-3 z-10 flex justify-center pointer-events-none`}
          >
            <div
              className={`pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border ${t.borderColor} ${t.surfaceBg} shadow-lg text-xs font-semibold`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                Trip Completed · Location tracking off · Stories, trivia &amp; games still open!
              </span>
            </div>
          </div>
        )}

        <LiveMapCanvas
          room={profileRoom}
          apiKey={apiKey}
          isOnline={isOnline}
          selectedStopId={selectedStop?.id ?? null}
          viewDayNumber={mapDayScope === 'all' ? null : mapDayScope}
          onSelectStop={(stop) => {
            playTapChime();
            setSelectedStop(stop);
          }}
          onRouteComputed={onRouteComputed}
        />
      </main>

      {/* BOTTOM TABLET INTERACTIVE DOCK */}
      <nav
        aria-label="Trip activities"
        className={`relative z-20 border-t ${t.borderColor} ${t.surfaceBg} px-2 sm:px-6 pt-1.5 pb-safe`}
      >
        <div className="max-w-6xl mx-auto flex sm:grid sm:grid-cols-7 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'stops' ? null : 'stops');
            }}
            className={`min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'stops' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Stops</span>
            <span className="hidden sm:inline">Stops ({room.stops.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'milestones' ? null : 'milestones');
            }}
            className={`relative min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'milestones' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Goals</span>
            <span className="hidden sm:inline">Milestones</span>
            {uncelebratedMilestonesCount > 0 && (
              <span className="absolute top-1 right-1 sm:static w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-500 text-white text-[10px] sm:text-[11px] font-bold flex items-center justify-center">
                {uncelebratedMilestonesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'snacks' ? null : 'snacks');
            }}
            className={`relative min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'snacks' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <Gift className="w-4 h-4 shrink-0" />
            <span>Snacks</span>
            {revealedSnacksCount > 0 && (
              <span className="absolute top-1 right-1 sm:static w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-amber-500 text-white text-[10px] sm:text-[11px] font-bold flex items-center justify-center">
                {revealedSnacksCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'dj' ? null : 'dj');
            }}
            className={`relative min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'dj'
                ? `${t.accentBg} text-white`
                : djTimer.isTimeUp
                  ? `${t.surfaceMutedBg} ring-2 ring-rose-500`
                  : t.surfaceMutedBg
            }`}
          >
            <span className="relative inline-flex items-center shrink-0">
              <Disc3 className={`w-4 h-4 shrink-0 ${djTimer.isTimeUp ? 'animate-spin' : ''}`} />
              {djTimer.isTimeUp && (
                <span
                  aria-label="DJ turn time is up"
                  className="ml-1 px-1 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold inline-flex items-center gap-0.5"
                >
                  <BellRing className="w-2.5 h-2.5" />
                </span>
              )}
            </span>
            <span>Car DJ</span>
            {!djTimer.isTimeUp && (
              <span className="hidden lg:inline font-mono-tabular text-[11px] opacity-80">
                {djTimer.formatted}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'bingo' ? null : 'bingo');
            }}
            className={`min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'bingo' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <Grid className="w-4 h-4 shrink-0" />
            <span>Bingo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'plates' ? null : 'plates');
            }}
            className={`min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'plates' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <Car className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Plates</span>
            <span className="hidden sm:inline">Plates ({spottedPlatesCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapChime();
              setActiveTab(activeTab === 'themes' ? null : 'themes');
            }}
            className={`min-h-[48px] min-w-[60px] flex-1 sm:min-w-0 px-2 sm:px-3 rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs md:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'themes' ? `${t.accentBg} text-white` : t.surfaceMutedBg
            }`}
          >
            <Palette className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">Theme</span>
            <span className="hidden sm:inline">Theme &amp; Car</span>
          </button>
        </div>
      </nav>

      {/* CELEBRATIONS */}
      <CelebrationBanner
        celebrations={celebrations}
        theme={profileRoom.theme}
        vehicleIcon={profileRoom.vehicleIcon}
        onDismiss={onDismissCelebration}
      />

      {/* ACTIVITIES DRAWER */}
      <ActivitiesDrawer
        room={profileRoom}
        activeProfile={activeProfile}
        onOpenProfileModal={() => {
          setProfileNameDraft(activeProfile.name);
          setShowProfileModal(true);
        }}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onSelectStop={(stop) => {
          onOverlayChange({
            tabletTab: null,
            tabletStopId: stop.id,
            tabletQrOpen: false,
          });
        }}
        onTabletAction={dispatchProfileAction}
        offlineBundle={offlineBundle}
        isOnline={isOnline}
        pendingCount={pendingCount}
        onDownloadOffline={onDownloadOffline}
      />

      {/* DESTINATION STORY & TRIVIA MODAL */}
      <DestinationSheet
        stop={selectedStop}
        theme={profileRoom.theme}
        stopDurationMinutes={selectedStopDetail?.stopDurationMinutes}
        isOvernight={selectedStopDetail?.isOvernight}
        etaDate={selectedStopDetail?.etaDate}
        minutesAway={selectedStopDetail?.minutesAway}
        milesAway={selectedStopDetail?.milesAway}
        triviaAnswers={activeProfile.triviaAnswers}
        onAnswerTrivia={(stopId, questionId, choiceIndex) => {
          void dispatchProfileAction({
            action: 'answer_trivia',
            stopId,
            questionId,
            choiceIndex,
          });
        }}
        onClose={() => setSelectedStop(null)}
      />

      {/* DEVICE PROFILE NAMING & SWITCHING MODAL */}
      {showProfileModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowProfileModal(false)}
        >
          <div
            className={`w-full max-w-md rounded-3xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-10 h-10 rounded-xl ${t.accentBg} text-white flex items-center justify-center shrink-0`}>
                  <Tablet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold">
                    Name This Device Profile
                  </h3>
                  <p className={`text-xs ${t.textSecondary}`}>
                    Your theme, Bingo, License Plates &amp; Trivia answers save per profile
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                aria-label="Close device profile dialog"
                className={`min-h-[40px] min-w-[40px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center shrink-0 cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = profileNameDraft.trim().slice(0, 40) || 'Explorer Tablet';
                setStoredDeviceName(clean);
                setStoredActiveProfileId(room.roomCode, activeProfile.id);
                void onTabletAction({
                  action: 'upsert_device_profile',
                  profileId: activeProfile.id,
                  profileName: clean,
                  theme: activeProfile.theme,
                });
                setShowProfileModal(false);
              }}
              className="space-y-2.5"
            >
              <label className={`block text-xs font-semibold ${t.textSecondary}`}>
                Current Profile Name
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={profileNameDraft}
                  onChange={(e) => setProfileNameDraft(e.target.value)}
                  placeholder="e.g. Maya's iPad, Backseat Tablet"
                  className={`flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-sm focus:outline-none focus:ring-2 ${t.accentRing}`}
                />
                <button
                  type="submit"
                  className={`min-h-[44px] px-4 rounded-xl ${t.accentBg} text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {["Kids' iPad", 'Backseat Tablet', 'Passenger Phone', 'Co-Pilot'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setProfileNameDraft(preset)}
                    className={`px-2.5 py-1 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} text-[11px] font-semibold cursor-pointer hover:opacity-90`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </form>

            {(room.deviceProfiles?.length || 0) > 0 && (
              <div className={`pt-3 border-t ${t.borderColor} space-y-2`}>
                <div className={`text-xs font-semibold ${t.textSecondary}`}>
                  Switch Profile on This Device
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {(room.deviceProfiles || []).map((prof) => {
                    const isCurrent = prof.id === activeProfile.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => {
                          setActiveProfileId(prof.id);
                          setStoredActiveProfileId(room.roomCode, prof.id);
                          setStoredDeviceName(prof.name);
                          setProfileNameDraft(prof.name);
                          setShowProfileModal(false);
                        }}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isCurrent
                            ? `border-2 ${t.accentRing} ${t.surfaceMutedBg}`
                            : `${t.borderColor} ${t.surfaceMutedBg} opacity-85 hover:opacity-100`
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">
                            {prof.name}
                          </div>
                          <div className={`text-[11px] ${t.textSecondary} truncate`}>
                            {THEMES[prof.theme]?.name || prof.theme} · {prof.bingoSpottedIds.length} Bingo · {prof.spottedPlates.length} Plates · {Object.keys(prof.triviaAnswers).length} Trivia
                          </div>
                        </div>
                        {isCurrent && (
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold text-white ${t.accentBg} shrink-0`}>
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newProfileNameDraft.trim().slice(0, 40);
                if (!clean) return;
                const newId = sanitizeDeviceProfileId(
                  `prof-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
                );
                setActiveProfileId(newId);
                setStoredActiveProfileId(room.roomCode, newId);
                setStoredDeviceName(clean);
                void onTabletAction({
                  action: 'upsert_device_profile',
                  profileId: newId,
                  profileName: clean,
                  theme: room.theme,
                });
                setNewProfileNameDraft('');
                setShowProfileModal(false);
              }}
              className={`pt-3 border-t ${t.borderColor} space-y-2`}
            >
              <label className={`block text-xs font-semibold ${t.textSecondary}`}>
                Or Add Another Kid / Profile on This Device
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={newProfileNameDraft}
                  onChange={(e) => setNewProfileNameDraft(e.target.value)}
                  placeholder="New profile name (e.g. Leo)"
                  className={`flex-1 min-w-0 min-h-[42px] px-3 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-sm focus:outline-none focus:ring-2 ${t.accentRing}`}
                />
                <button
                  type="submit"
                  className={`min-h-[42px] px-3.5 rounded-xl ${t.surfaceMutedBg} border ${t.borderColor} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR PAIRING MODAL */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className={`w-full max-w-sm rounded-3xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} p-6 shadow-2xl text-center space-y-4`}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold">Pair Management Device</h3>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-sm ${t.textSecondary}`}>
              Scan with a phone to open the PIN-protected management view for trip{' '}
              <strong className="font-mono-tabular">{room.roomCode}</strong>
              {room.kidAccessPin ? (
                <>
                  {' '}(Trip PIN:{' '}
                  <strong className="font-mono-tabular">{room.kidAccessPin}</strong>)
                </>
              ) : null}
              .
            </p>
            {qrDataUrl && (
              <div className="inline-block p-3 bg-white rounded-2xl shadow">
                <img src={qrDataUrl} alt="Management view QR code" className="w-48 h-48" />
              </div>
            )}
            <div className={`text-xs ${t.textSecondary} break-all`}>
              {`${window.location.origin}/?mode=parent&room=${room.roomCode}${
                room.kidAccessPin
                  ? `&pin=${encodeURIComponent(room.kidAccessPin)}`
                  : room.tripId
                    ? `&trip=${encodeURIComponent(room.tripId)}`
                    : ''
              }`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
