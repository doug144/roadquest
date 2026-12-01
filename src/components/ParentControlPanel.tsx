import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookmarkCheck,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CloudDownload,
  Compass,
  Copy,
  Disc3,
  ExternalLink,
  FileDown,
  Flag,
  Gift,
  KeyRound,
  Lock,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  Tablet,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { THEME_LIST, THEMES } from '../data/themes';
import { US_LICENSE_PLATES } from '../data/usLicensePlates';
import { authenticateParentControlPin } from '../lib/api';
import { getAllFoundPlatesOnTrip } from '../lib/deviceProfiles';
import { getDjTimerState } from '../lib/djTimer';
import { formatFirestoreErrorForUser } from '../lib/firebase';
import {
  checkGeminiStatus,
  GeminiWaypointError,
  generateWaypointStoryAndTrivia,
} from '../lib/geminiWaypoint';
import { formatBytes } from '../lib/offline';
import { exportTripToPdf } from '../lib/tripPdf';
import {
  exportTripToJsonFile,
  parseImportedTripJson,
} from '../lib/tripTransfer';
import type { RoadQuestAccountController } from '../lib/useRoadQuestAccount';
import {
  buildGoogleMapsDirectionsUrl,
  computeStopsSignature,
  computeTripStats,
  formatDurationCompact,
  formatEtaTime,
  getStopDurationMinutes,
  haversineMeters,
  hasValidCachedRoadRoute,
  interpolatePointAlongPath,
  projectPointOntoPath,
  recomputeEstimatedRoute,
} from '../lib/routeMath';
import {
  fillConsecutiveDayDates,
  formatTripDateCompact,
  formatTripDateRangeLabel,
  getDayDate,
  getMatchingTripDayForDate,
  getTodayIsoDate,
  resolveNormalizedDates,
  sanitizeDayDates,
  sanitizeTripDate,
} from '../lib/tripDates';
import type {
  BingoImageKey,
  FamilyMember,
  FamilyRole,
  LatLngPoint,
  MarkerCategory,
  Milestone,
  MilestoneScope,
  MilestoneTriggerType,
  MysterySnack,
  OfflineTripBundle,
  RouteSummary,
  ThemeId,
  TripRoom,
  WaypointStop,
} from '../types/trip';
import {
  AutoScaleBingoLabel,
  BINGO_PICTURES,
  BingoPicture,
  inferBingoImageKey,
} from './BingoArt';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';
import { PlaceSearchInput, type SelectedPlaceResult } from './PlaceSearchInput';
import { StopStoryTriviaEditor } from './StopStoryTriviaEditor';
import {
  ThemeArtworkCard,
  ThemeMascotCluster,
  TripVehicleIllustration,
  WaypointMarkerBadge,
} from './ThemeArt';
import { VehicleIconPicker } from './VehicleIconPicker';

const ParentRouteRefresher: React.FC<{
  stops: WaypointStop[];
  routeSummary: RouteSummary;
  refreshNonce: number;
  onUpdateRoom: (patch: Partial<TripRoom>) => Promise<void>;
}> = ({ stops, routeSummary, refreshNonce, onUpdateRoom }) => {
  const routesLib = useMapsLibrary('routes');
  const lastSigRef = useRef<string>('');
  const lastNonceRef = useRef<number>(refreshNonce);
  const latestStopsRef = useRef<WaypointStop[]>(stops);

  useEffect(() => {
    latestStopsRef.current = stops;
  }, [stops]);

  const sorted = useMemo(
    () => [...stops].sort((a, b) => a.order - b.order),
    [stops]
  );

  const stopsSig = useMemo(() => computeStopsSignature(sorted), [sorted]);
  const hasCached = useMemo(
    () => hasValidCachedRoadRoute(sorted, routeSummary),
    [sorted, routeSummary]
  );

  useEffect(() => {
    if (!routesLib || sorted.length < 2) return;
    const manualRequested = refreshNonce !== lastNonceRef.current;
    if (!manualRequested && (hasCached || lastSigRef.current === stopsSig)) {
      lastSigRef.current = stopsSig;
      return;
    }
    lastNonceRef.current = refreshNonce;
    lastSigRef.current = stopsSig;

    const origin = { lat: sorted[0].lat, lng: sorted[0].lng };
    const destination = {
      lat: sorted[sorted.length - 1].lat,
      lng: sorted[sorted.length - 1].lng,
    };
    const intermediates =
      sorted.length > 2
        ? sorted.slice(1, -1).map((s) => ({ lat: s.lat, lng: s.lng }))
        : undefined;

    const request: Record<string, unknown> = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'legs'],
    };
    if (intermediates && intermediates.length > 0) {
      request.intermediates = intermediates;
    }

    const RouteCls = (
      routesLib as unknown as {
        Route?: {
          computeRoutes?: (req: Record<string, unknown>) => Promise<{ routes?: any[] }>;
        };
      }
    ).Route;
    if (!RouteCls?.computeRoutes) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      RouteCls.computeRoutes!(request)
        .then((response) => {
          if (cancelled) return;
          const primaryRoute = response?.routes?.[0];
          if (!primaryRoute) return;

          let extractedPath: LatLngPoint[] = [];
          if (Array.isArray(primaryRoute.path) && primaryRoute.path.length > 0) {
            extractedPath = primaryRoute.path.map((pt: any) => ({
              lat: typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat),
              lng: typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng),
            }));
          } else if (typeof primaryRoute.createPolylines === 'function') {
            const tempPolys = primaryRoute.createPolylines();
            for (const poly of tempPolys) {
              const mvcPath = poly.getPath?.();
              if (mvcPath) {
                for (let i = 0; i < mvcPath.getLength(); i++) {
                  const pt = mvcPath.getAt(i);
                  extractedPath.push({ lat: pt.lat(), lng: pt.lng() });
                }
              }
              poly.setMap(null);
            }
          }

          extractedPath = extractedPath.filter(
            (pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng)
          );

          const legs: Array<{ distanceMeters: number; durationSeconds: number }> =
            Array.isArray(primaryRoute.legs)
              ? primaryRoute.legs.map((leg: any) => ({
                  distanceMeters: Number(leg.distanceMeters || 0),
                  durationSeconds: Math.round(Number(leg.durationMillis || 0) / 1000),
                }))
              : [];

          const step = Math.max(1, Math.floor(extractedPath.length / 320));
          const sampledPath = extractedPath.filter(
            (_pt, idx) => idx % step === 0 || idx === extractedPath.length - 1
          );

          const totalMeters = Number(primaryRoute.distanceMeters || 0);
          const totalDurationSeconds = Math.round(
            Number(primaryRoute.durationMillis || 0) / 1000
          );

          const currentSorted = [...latestStopsRef.current].sort((a, b) => a.order - b.order);
          if (computeStopsSignature(currentSorted) !== stopsSig) {
            return;
          }
          const nextStops =
            legs.length === currentSorted.length - 1
              ? currentSorted.map((s, idx) =>
                  idx === 0
                    ? {
                        ...s,
                        estimatedDistanceFromPrevMeters: 0,
                        estimatedDurationFromPrevSeconds: 0,
                      }
                    : {
                        ...s,
                        estimatedDistanceFromPrevMeters: legs[idx - 1].distanceMeters,
                        estimatedDurationFromPrevSeconds: legs[idx - 1].durationSeconds,
                      }
                )
              : currentSorted;

          const patch: Partial<TripRoom> = {
            stops: nextStops,
          };
          if (
            sampledPath.length >= 2 &&
            Number.isFinite(totalMeters) &&
            totalMeters > 0 &&
            Number.isFinite(totalDurationSeconds)
          ) {
            patch.routeSummary = {
              totalMeters,
              totalDurationSeconds: Math.max(60, totalDurationSeconds),
              path: sampledPath,
              stopsSignature: stopsSig,
            };
          }
          void onUpdateRoom(patch).catch(() => {});
        })
        .catch(() => {
          // Keep Haversine estimates on quota/offline errors
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [routesLib, stopsSig, hasCached, refreshNonce, sorted, onUpdateRoom]);

  return null;
};

type ParentTab = 'route' | 'family' | 'rewards' | 'trip';

const MARKER_CATEGORIES: Array<{ id: MarkerCategory; label: string }> = [
  { id: 'start', label: 'Start Flag' },
  { id: 'dino', label: 'Dinosaur' },
  { id: 'snack', label: 'Snack Stop' },
  { id: 'scenic', label: 'Scenic View' },
  { id: 'fuel', label: 'Fuel / Rest' },
  { id: 'castle', label: 'Castle / Park' },
  { id: 'rocket', label: 'Rocket / Space' },
  { id: 'ocean', label: 'Ocean / Cove' },
  { id: 'destination', label: 'Final Goal' },
];

const FAMILY_COLORS = [
  '#C2592B',
  '#2563EB',
  '#16A34A',
  '#D97706',
  '#DB2777',
  '#7C3AED',
  '#0891B2',
];

function normalizeStopDurationsAfterReorder(
  prevStops: WaypointStop[],
  nextStops: WaypointStop[]
): WaypointStop[] {
  const prevIndexById = new Map<string, number>();
  prevStops.forEach((s, idx) => prevIndexById.set(s.id, idx));

  return nextStops.map((stop, nextIdx) => {
    const prevIdx = prevIndexById.get(stop.id);
    const resolvedPrevIdx = prevIdx !== undefined ? prevIdx : nextIdx;
    const prevDur = getStopDurationMinutes(stop, resolvedPrevIdx, prevStops.length);
    const wasEndpoint =
      prevIdx !== undefined && (prevIdx === 0 || prevIdx === prevStops.length - 1);
    const isEndpointNow = nextIdx === 0 || nextIdx === nextStops.length - 1;

    let stopDurationMinutes = prevDur;
    if (!wasEndpoint && isEndpointNow && prevDur === 15) {
      stopDurationMinutes = 0;
    } else if (wasEndpoint && !isEndpointNow && prevDur === 0) {
      stopDurationMinutes = 15;
    }

    return {
      ...stop,
      order: nextIdx,
      stopDurationMinutes,
    };
  });
}

interface ParentControlPanelProps {
  room: TripRoom;
  tripId: string;
  apiKey: string;
  isOnline: boolean;
  offlineBundle: OfflineTripBundle | null;
  pendingCount: number;
  parentToken: string | null;
  account: RoadQuestAccountController;
  onAuthenticated: (token: string) => void;
  onLockPanel: () => void;
  onUpdateRoom: (
    patch: Partial<TripRoom>,
    options?: { newParentPin?: string }
  ) => Promise<void>;
  onResetMilestones: (payload: {
    mode: 'single' | 'all';
    milestoneId?: string;
    targetUnlocked?: boolean;
    resetProgress?: boolean;
  }) => Promise<void>;
  onDownloadOffline: () => Promise<OfflineTripBundle | null>;
  onSwitchToTablet: () => void;
  onExitRoom: () => void;
}

export const ParentControlPanel: React.FC<ParentControlPanelProps> = ({
  room,
  tripId,
  apiKey,
  isOnline,
  offlineBundle,
  pendingCount,
  parentToken,
  account,
  onAuthenticated,
  onLockPanel,
  onUpdateRoom,
  onResetMilestones,
  onDownloadOffline,
  onSwitchToTablet,
  onExitRoom,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<ParentTab>('route');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'success' | 'error'>('success');
  const noticeTimerRef = useRef<number | null>(null);

  // Stop editing / adding state
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [newStopCategory, setNewStopCategory] = useState<MarkerCategory>('scenic');
  const [newStopDay, setNewStopDay] = useState<number>(Math.max(1, room.currentDay || 1));
  const [newStopLabel, setNewStopLabel] = useState('');
  const [newStopStory, setNewStopStory] = useState('');
  const [newStopDurationMinutes, setNewStopDurationMinutes] = useState<number>(15);
  const newStopDurationTouchedRef = useRef<boolean>(false);
  const [useGeminiOnAdd, setUseGeminiOnAdd] = useState(true);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [generatingStopId, setGeneratingStopId] = useState<string | null>(null);
  const [lastAddedStopId, setLastAddedStopId] = useState<string | null>(null);
  const [geminiStopError, setGeminiStopError] = useState<string | null>(null);
  const [geminiStopNeedsSetup, setGeminiStopNeedsSetup] = useState(false);
  const [routeRefreshNonce, setRouteRefreshNonce] = useState(0);
  const [titleDraft, setTitleDraft] = useState(room.title);
  const latestStopsRef = useRef<WaypointStop[]>(room.stops);
  const routePathRef = useRef<LatLngPoint[]>(room.routeSummary.path);
  const lastParentGpsRef = useRef<{ timeMs: number; lat: number; lng: number }>({
    timeMs: 0,
    lat: 0,
    lng: 0,
  });

  const totalDays = Math.max(1, Math.min(30, Number(room.totalDays) || 1));
  const currentDay = Math.max(1, Math.min(totalDays, Number(room.currentDay) || 1));

  useEffect(() => {
    setTitleDraft(room.title);
  }, [room.title]);

  useEffect(() => {
    latestStopsRef.current = room.stops;
  }, [room.stops]);

  useEffect(() => {
    routePathRef.current = room.routeSummary.path;
  }, [room.routeSummary.path]);

  useEffect(() => {
    if (newStopDay > totalDays) {
      setNewStopDay(totalDays);
    }
  }, [totalDays, newStopDay]);

  useEffect(() => {
    if (!parentToken || !isOnline) return;
    let active = true;
    void checkGeminiStatus().then(({ configured }) => {
      if (!active) return;
      setGeminiConfigured(configured);
      if (!configured) {
        setUseGeminiOnAdd(false);
      }
    });
    return () => {
      active = false;
    };
  }, [parentToken, isOnline]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!parentToken || activeTab !== 'family') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [parentToken, activeTab]);
  const djTimer = useMemo(() => getDjTimerState(room.dj, nowMs), [room.dj, nowMs]);

  // Family editing state
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<FamilyRole>('kid');
  const [newMemberVibe, setNewMemberVibe] = useState('');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);

  // Milestone form state
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msTrigger, setMsTrigger] = useState<MilestoneTriggerType>('distance_percent');
  const [msThreshold, setMsThreshold] = useState('40');
  const [msBadge, setMsBadge] = useState('Trail Star');
  const [msScope, setMsScope] = useState<MilestoneScope>('trip');
  const [msDayNumber, setMsDayNumber] = useState<number>(1);

  // Snack form state
  const [snackTitle, setSnackTitle] = useState('');
  const [snackClue, setSnackClue] = useState('');

  // Bingo quick add
  const [bingoItemLabel, setBingoItemLabel] = useState('');
  const [bingoImageKey, setBingoImageKey] = useState<BingoImageKey>('fire_truck');
  const [pdfExporting, setPdfExporting] = useState(false);
  const [importResetProgress, setImportResetProgress] = useState(true);
  const [importError, setImportError] = useState<string | null>(null);
  const [copySourceTripId, setCopySourceTripId] = useState('');
  const [copyPlatesSourceTripId, setCopyPlatesSourceTripId] = useState('');
  const [assignProfilesTripId, setAssignProfilesTripId] = useState('');
  const [assignProfileIds, setAssignProfileIds] = useState<string[]>([]);
  const [claimingTrip, setClaimingTrip] = useState(false);
  const [claimPromptError, setClaimPromptError] = useState<string | null>(null);
  const [dismissedClaimForKey, setDismissedClaimForKey] = useState<string | null>(null);
  const [newParentPinInput, setNewParentPinInput] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareAudience, setShareAudience] = useState<'parent' | 'tablet'>('parent');
  const [shareCopied, setShareCopied] = useState(false);
  const [shareQrDataUrl, setShareQrDataUrl] = useState('');
  const shareUrlInputRef = useRef<HTMLInputElement | null>(null);

  // GPS tracking on parent smartphone
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsActive, setGpsActive] = useState(false);

  const stats = useMemo(() => computeTripStats(room), [room]);

  const buildTripShareUrl = (targetMode: 'parent' | 'tablet') => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams({
      mode: targetMode,
      room: room.roomCode,
    });
    if (room.kidAccessPin) {
      params.set('pin', room.kidAccessPin);
    } else if (tripId || room.tripId) {
      params.set('trip', tripId || room.tripId || '');
    }
    return `${window.location.origin}/?${params.toString()}`;
  };

  const parentShareUrl = useMemo(
    () => buildTripShareUrl('parent'),
    [room.roomCode, room.kidAccessPin, tripId, room.tripId]
  );
  const kidShareUrl = useMemo(
    () => buildTripShareUrl('tablet'),
    [room.roomCode, room.kidAccessPin, tripId, room.tripId]
  );
  const activeShareUrl = shareAudience === 'tablet' ? kidShareUrl : parentShareUrl;

  useEffect(() => {
    if (!showShareModal || !activeShareUrl) return;
    let active = true;
    QRCode.toDataURL(activeShareUrl, { width: 200, margin: 1 })
      .then((url) => {
        if (active) setShareQrDataUrl(url);
      })
      .catch(() => {
        if (active) setShareQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showShareModal, activeShareUrl]);

  const showNotice = (msg: string, tone: 'success' | 'error' = 'success') => {
    setStatusTone(tone);
    setStatusMessage(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      noticeTimerRef.current = null;
    }, tone === 'error' ? 5000 : 3200);
  };

  const runUpdateRoom = async (
    patch: Partial<TripRoom>,
    successNotice?: string,
    options?: { newParentPin?: string }
  ): Promise<boolean> => {
    try {
      await onUpdateRoom(patch, options);
      if (successNotice) showNotice(successNotice);
      return true;
    } catch (err) {
      showNotice(
        formatFirestoreErrorForUser(err, 'Could not save changes to cloud storage.'),
        'error'
      );
      return false;
    }
  };

  const runResetMilestones = async (
    payload: {
      mode: 'single' | 'all';
      milestoneId?: string;
      targetUnlocked?: boolean;
      resetProgress?: boolean;
    },
    successNotice?: string
  ): Promise<boolean> => {
    try {
      await onResetMilestones(payload);
      if (successNotice) showNotice(successNotice);
      return true;
    } catch (err) {
      showNotice(
        formatFirestoreErrorForUser(err, 'Could not update milestones.'),
        'error'
      );
      return false;
    }
  };

  // Stream real GPS from parent smartphone when unlocked and trackingMode === 'gps' (never when trip is completed)
  useEffect(() => {
    if (
      !parentToken ||
      room.completed ||
      room.trackingMode !== 'gps' ||
      !navigator.geolocation
    ) {
      setGpsActive(false);
      return;
    }

    setGpsActive(true);
    setGpsError(null);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const prev = lastParentGpsRef.current;
        const movedMeters =
          prev.timeMs === 0
            ? Infinity
            : haversineMeters({ lat: prev.lat, lng: prev.lng }, coords);
        if (now - prev.timeMs < 15000 || movedMeters < 60) {
          return;
        }
        prev.timeMs = now;
        prev.lat = coords.lat;
        prev.lng = coords.lng;

        const proj = projectPointOntoPath(coords, routePathRef.current);
        const speedMph = pos.coords.speed
          ? Math.round(pos.coords.speed * 2.23694)
          : 55;
        void onUpdateRoom({
          currentPosition: {
            lat: coords.lat,
            lng: coords.lng,
            progressRatio: proj.progressRatio,
            speedMph,
            updatedAt: new Date().toISOString(),
          },
        }).catch(() => {});
      },
      (err) => {
        setGpsError(err.message || 'Location permission needed for live GPS.');
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [parentToken, room.completed, room.trackingMode, onUpdateRoom]);

  const tripClaimKey = tripId || room.tripId || room.roomCode;
  const isClaimedByCurrentUser = Boolean(
    account.user &&
      (room.ownerUids?.includes(account.user.uid) ||
        account.claimedTrips.some(
          (c) =>
            (tripId && c.tripId === tripId) ||
            (room.tripId && c.tripId === room.tripId) ||
            c.room.roomCode === room.roomCode
        ))
  );
  const showClaimSuggestion =
    account.isSignedIn &&
    !isClaimedByCurrentUser &&
    dismissedClaimForKey !== tripClaimKey;

  const handleClaimThisTrip = async () => {
    const activeId = tripId || room.tripId;
    if (!activeId || !account.user) return;
    setClaimingTrip(true);
    setClaimPromptError(null);
    try {
      await account.claimCurrentTrip(activeId);
      showNotice('Trip claimed onto your Google account!');
    } catch (err) {
      setClaimPromptError(
        formatFirestoreErrorForUser(err, 'Could not claim trip.')
      );
    } finally {
      setClaimingTrip(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { parentToken: token } = await authenticateParentControlPin(
        tripId || room.tripId || '',
        pinInput.trim()
      );
      onAuthenticated(token);
      setPinInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Incorrect PIN.');
    } finally {
      setAuthLoading(false);
    }
  };

  const t = THEMES[room.theme] || THEMES.dino;
  const accentBtnText = t.isDark ? 'text-slate-950' : 'text-white';
  const accentBtnCls = `${t.accentBg} ${accentBtnText} hover:opacity-95`;
  const cardCls = `rounded-2xl border ${t.borderColor} ${t.surfaceBg}`;
  const mutedBoxCls = `rounded-xl border ${t.borderColor} ${t.surfaceMutedBg}`;
  const inputOnCardCls = `border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} focus:outline-none focus:ring-2 ${t.accentRing}`;
  const inputOnMutedCls = `border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} focus:outline-none focus:ring-2 ${t.accentRing}`;
  const secondaryBtnCls = `border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} hover:opacity-90`;
  const secondaryOnMutedBtnCls = `border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} hover:opacity-90`;
  const deleteBtnCls = t.isDark
    ? 'border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
    : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50';
  const infoAmberBoxCls = t.isDark
    ? 'border-amber-500/35 bg-amber-500/15 text-amber-100'
    : 'border-amber-300 bg-amber-50 text-amber-950';
  const completedBoxCls = t.isDark
    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
    : 'border-emerald-200 bg-emerald-50 text-emerald-950';
  const dividerCls = t.isDark ? 'divide-white/10' : 'divide-black/10';

  // PIN GATE SCREEN
  if (!parentToken) {
    return (
      <div
        style={{ colorScheme: t.isDark ? 'dark' : 'light' }}
        className={`min-h-screen ${t.canvasBg} ${t.textPrimary} flex items-center justify-center p-4`}
      >
        <div
          className={`w-full max-w-md rounded-3xl border ${t.borderColor} ${t.surfaceBg} overflow-hidden shadow-2xl`}
        >
          {/* Trip Theme Hero Header */}
          <div className={`relative border-b ${t.borderColor} ${t.surfaceMutedBg}`}>
            {t.artworkUrl ? (
              <div className="relative h-28 sm:h-32 w-full overflow-hidden">
                <ThemeArtworkCard
                  theme={room.theme}
                  className="w-full h-full rounded-none"
                  alt={`${t.name} theme artwork`}
                />
                <div
                  className={`absolute inset-0 bg-gradient-to-t ${
                    t.isDark
                      ? 'from-black/80 via-black/35 to-black/15'
                      : 'from-black/65 via-black/25 to-transparent'
                  }`}
                />
                <div className="absolute top-3 left-4 right-4 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${accentBtnCls}`}
                  >
                    <Lock className="w-3 h-3" />
                    <span>Management Login</span>
                  </span>
                  <ThemeMascotCluster theme={room.theme} className="h-7 drop-shadow" />
                </div>
              </div>
            ) : (
              <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${accentBtnCls}`}
                >
                  <Lock className="w-3 h-3" />
                  <span>Management Login</span>
                </span>
                <span className={`text-xs font-mono-tabular font-semibold ${t.textSecondary}`}>
                  {t.name}
                </span>
              </div>
            )}

            <div className={`px-6 sm:px-8 py-4 ${t.surfaceBg} flex items-center gap-3.5`}>
              <TripVehicleIllustration
                theme={room.theme}
                vehicleIcon={room.vehicleIcon}
                className="w-12 h-12 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className={`text-xs font-mono-tabular ${t.textSecondary} truncate`}>
                  Trip {room.roomCode} · {t.name}
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold truncate">
                  {room.title || 'Management View'}
                </h1>
                <div className={`text-xs font-semibold ${t.accentText} flex items-center gap-1 mt-0.5`}>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Management View</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <p className={`text-sm ${t.textSecondary} leading-relaxed`}>
              Enter your Management PIN or password to edit stops, family names, milestones, mystery snacks, and live GPS tracking.
            </p>

          {room.completed && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${completedBoxCls}`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  t.isDark ? 'text-emerald-400' : 'text-emerald-600'
                }`}
              />
              <span>
                <strong>Trip Completed.</strong> Location tracking is turned off, and all stories, trivia, and memories remain unlocked to browse.
              </span>
            </div>
          )}

          {room.roomCode === 'DINO42' && (
            <div className={`rounded-xl border px-3.5 py-2.5 text-xs ${infoAmberBoxCls}`}>
              Sample Trip PIN: <strong className="font-mono-tabular">1234</strong>
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div>
              <label className={`block text-xs font-semibold ${t.textSecondary} mb-1.5`}>
                Management PIN / Password
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN (e.g. 1234)"
                autoFocus
                className={`w-full min-h-[48px] px-4 rounded-xl text-base font-mono-tabular ${inputOnCardCls}`}
              />
            </div>

            {authError && (
              <p className={`text-sm font-medium ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className={`w-full min-h-[48px] rounded-xl ${accentBtnCls} font-bold text-sm transition-opacity cursor-pointer disabled:opacity-60`}
            >
              {authLoading ? 'Verifying...' : 'Unlock Management View'}
            </button>
          </form>

          {showClaimSuggestion && (
            <div className={`rounded-2xl border p-4 space-y-2.5 ${mutedBoxCls}`}>
              <div className="flex items-start gap-2.5">
                <BookmarkCheck className={`w-4 h-4 ${t.accentText} shrink-0 mt-0.5`} />
                <div className="min-w-0">
                  <div className={`text-xs font-bold ${t.textPrimary}`}>
                    Add to My Trips?
                  </div>
                  <p className={`text-xs ${t.textSecondary} leading-relaxed mt-0.5`}>
                    You&apos;re signed in as{' '}
                    <span className={`font-semibold ${t.textPrimary}`}>
                      {account.user?.email || account.user?.displayName}
                    </span>
                    , and you aren&apos;t an owner of this trip yet. Claim it to save it in My Trips.
                  </p>
                </div>
              </div>
              {claimPromptError && (
                <p className={`text-xs font-medium ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                  {claimPromptError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={claimingTrip || !isOnline}
                  onClick={() => void handleClaimThisTrip()}
                  className={`flex-1 min-h-[40px] px-3 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{claimingTrip ? 'Claiming...' : 'Claim Trip'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedClaimForKey(tripClaimKey)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold ${secondaryOnMutedBtnCls} cursor-pointer`}
                >
                  Not now
                </button>
              </div>
            </div>
          )}

          <div className={`pt-3 border-t ${t.borderColor} flex items-center justify-between gap-3`}>
            <button
              type="button"
              onClick={onSwitchToTablet}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold ${t.textPrimary} hover:opacity-80 flex items-center gap-1.5 cursor-pointer`}
            >
              <Tablet className={`w-4 h-4 ${t.accentText}`} />
              <span>Open Trip View</span>
            </button>
            <button
              type="button"
              onClick={onExitRoom}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold ${t.textSecondary} hover:opacity-80 cursor-pointer`}
            >
              Switch Trip
            </button>
          </div>
          </div>
        </div>
      </div>
    );
  }

  // HANDLERS
  const handleGenerateStopWithGemini = async (targetStop: WaypointStop) => {
    if (!isOnline) {
      setGeminiStopError('Reconnect to the internet to generate stories and trivia with Gemini.');
      setGeminiStopNeedsSetup(false);
      return;
    }
    setGeneratingStopId(targetStop.id);
    setGeminiStopError(null);
    setGeminiStopNeedsSetup(false);
    try {
      const generated = await generateWaypointStoryAndTrivia({
        name: targetStop.name,
        address: targetStop.address,
        lat: targetStop.lat,
        lng: targetStop.lng,
        theme: room.theme,
        customLabel: targetStop.customLabel,
      });
      setGeminiConfigured(true);
      const updatedStops = latestStopsRef.current.map((s) =>
        s.id === targetStop.id
          ? {
              ...s,
              storyTitle: generated.storyTitle,
              storyBody: generated.storyBody,
              funFacts:
                generated.funFacts.length > 0 ? generated.funFacts : s.funFacts,
              trivia: generated.trivia,
            }
          : s
      );
      latestStopsRef.current = updatedStops;
      await onUpdateRoom({ stops: updatedStops });
      showNotice(`Generated Gemini story & ${generated.trivia.length} trivia questions for ${targetStop.name}!`);
    } catch (err) {
      const code = err instanceof GeminiWaypointError ? err.code : undefined;
      const isSetupIssue =
        code === 'MISSING_KEY' || code === 'INVALID_KEY' || code === 'PERMISSION_DENIED';
      if (code === 'MISSING_KEY') {
        setGeminiConfigured(false);
      }
      setGeminiStopNeedsSetup(isSetupIssue);
      setGeminiStopError(
        err instanceof Error
          ? err.message
          : 'Could not generate Gemini story & trivia for this stop.'
      );
    } finally {
      setGeneratingStopId((cur) => (cur === targetStop.id ? null : cur));
    }
  };

  const handleAddStop = async (place: SelectedPlaceResult) => {
    if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) {
      setGeminiStopNeedsSetup(false);
      setGeminiStopError('Invalid location coordinates. Please select another place.');
      return;
    }
    const sorted = [...latestStopsRef.current].sort((a, b) => a.order - b.order);
    if (sorted.length >= 30) {
      setGeminiStopNeedsSetup(false);
      setGeminiStopError('Trips support up to 30 stops. Remove a stop before adding another.');
      return;
    }
    const assignedDay = Math.max(1, Math.min(totalDays, newStopDay));
    const cleanNewStopDuration = Math.max(
      0,
      Math.min(720, Math.round(Number(newStopDurationMinutes) || 0))
    );
    const newStop: WaypointStop = {
      id: `stop-${Date.now()}`,
      order: sorted.length,
      dayNumber: assignedDay,
      name: place.name,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      placeId: place.placeId,
      markerCategory: newStopCategory,
      customLabel: newStopLabel.trim() || place.name,
      estimatedDurationFromPrevSeconds: 1800,
      estimatedDistanceFromPrevMeters: 32000,
      stopDurationMinutes: cleanNewStopDuration,
      storyTitle: `Exploring ${place.name}`,
      storyBody:
        newStopStory.trim() ||
        `We are heading to ${place.name}! Keep your eyes peeled for cool sights along the way.`,
      funFacts: [`Located at ${place.address || 'our next adventure point'}.`],
      trivia: [],
      visited: false,
    };

    let insertIdx = sorted.length;
    if (sorted.length >= 2 && newStopCategory !== 'destination') {
      if (totalDays > 1) {
        let lastDayIdx = 0;
        for (let i = 0; i < sorted.length - 1; i++) {
          if ((sorted[i].dayNumber || 1) <= assignedDay) {
            lastDayIdx = i;
          }
        }
        insertIdx = Math.max(1, Math.min(sorted.length - 1, lastDayIdx + 1));
      } else {
        insertIdx = sorted.length - 1;
      }
    }
    const baseStops =
      insertIdx === sorted.length && sorted.length >= 2
        ? sorted.map((s, idx) =>
            idx === sorted.length - 1 &&
            getStopDurationMinutes(s, idx, sorted.length) === 0
              ? { ...s, stopDurationMinutes: 15 }
              : s
          )
        : sorted;
    const inserted = [
      ...baseStops.slice(0, insertIdx),
      newStop,
      ...baseStops.slice(insertIdx),
    ].map((s, idx) => ({ ...s, order: idx }));
    const recomputed = recomputeEstimatedRoute(inserted);
    latestStopsRef.current = recomputed.stops;
    try {
      await onUpdateRoom({
        stops: recomputed.stops,
        routeSummary: {
          totalMeters: recomputed.totalMeters,
          totalDurationSeconds: recomputed.totalDurationSeconds,
          path: recomputed.path,
        },
      });
    } catch (err) {
      latestStopsRef.current = room.stops;
      setGeminiStopNeedsSetup(false);
      setGeminiStopError(
        formatFirestoreErrorForUser(err, 'Could not save the new stop to cloud storage.')
      );
      return;
    }
    setNewStopLabel('');
    setNewStopStory('');
    newStopDurationTouchedRef.current = false;
    setNewStopDurationMinutes(
      newStopCategory === 'start' || newStopCategory === 'destination' ? 0 : 15
    );
    setLastAddedStopId(newStop.id);
    setGeminiStopError(null);
    showNotice(
      insertIdx < sorted.length
        ? `Added ${place.name} between start and final destination`
        : `Added ${place.name} to route`
    );

    if (useGeminiOnAdd && isOnline) {
      const savedAdded =
        recomputed.stops.find((s) => s.id === newStop.id) || newStop;
      void handleGenerateStopWithGemini(savedAdded);
    }
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const sorted = [...latestStopsRef.current].sort((a, b) => a.order - b.order);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const copy = [...sorted];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    const normalized = normalizeStopDurationsAfterReorder(sorted, copy);
    const recomputed = recomputeEstimatedRoute(normalized);
    latestStopsRef.current = recomputed.stops;
    try {
      await onUpdateRoom({
        stops: recomputed.stops,
        routeSummary: {
          totalMeters: recomputed.totalMeters,
          totalDurationSeconds: recomputed.totalDurationSeconds,
          path: recomputed.path,
        },
      });
      showNotice(`Moved ${copy[target].name} to stop #${target + 1}`);
    } catch (err) {
      latestStopsRef.current = room.stops;
      showNotice(
        formatFirestoreErrorForUser(err, 'Could not reorder stops.'),
        'error'
      );
    }
  };

  const handleDeleteStop = async (stopId: string) => {
    const current = [...latestStopsRef.current].sort((a, b) => a.order - b.order);
    if (current.length <= 2) {
      showNotice('Keep at least a start and destination stop');
      return;
    }
    const remaining = normalizeStopDurationsAfterReorder(
      current,
      current.filter((s) => s.id !== stopId)
    );
    const recomputed = recomputeEstimatedRoute(remaining);
    latestStopsRef.current = recomputed.stops;
    try {
      await onUpdateRoom({
        stops: recomputed.stops,
        routeSummary: {
          totalMeters: recomputed.totalMeters,
          totalDurationSeconds: recomputed.totalDurationSeconds,
          path: recomputed.path,
        },
      });
    } catch (err) {
      latestStopsRef.current = room.stops;
      showNotice(
        formatFirestoreErrorForUser(err, 'Could not remove stop.'),
        'error'
      );
    }
  };

  const handleAddFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    if (room.family.length >= 16) {
      showNotice('Trips support up to 16 family members.', 'error');
      return;
    }
    const member: FamilyMember = {
      id: `fam-${Date.now()}`,
      name: newMemberName.trim().slice(0, 32),
      role: newMemberRole,
      favoriteVibe:
        newMemberVibe.trim() ||
        (newMemberRole === 'kid' ? 'Sing-Along Hits' : 'Road Trip Classics'),
      color: FAMILY_COLORS[room.family.length % FAMILY_COLORS.length],
    };
    const ok = await runUpdateRoom(
      { family: [...room.family, member] },
      `Added ${member.name} to the family`
    );
    if (ok) {
      setNewMemberName('');
      setNewMemberVibe('');
    }
  };

  const handleUpdateFamilyMember = async (
    id: string,
    patch: Partial<FamilyMember>
  ) => {
    const nextFamily = room.family.map((f) =>
      f.id === id ? { ...f, ...patch } : f
    );
    await runUpdateRoom({ family: nextFamily });
  };

  const handleRemoveFamilyMember = async (id: string) => {
    if (room.family.length <= 1) {
      showNotice('Keep at least one family member');
      return;
    }
    const nextFamily = room.family.filter((f) => f.id !== id);
    const nextDjId =
      room.dj.activeDjId === id ? nextFamily[0].id : room.dj.activeDjId;
    await runUpdateRoom({
      family: nextFamily,
      dj: { ...room.dj, activeDjId: nextDjId },
    });
  };

  const handleSpinDj = async () => {
    if (room.family.length === 0) return;
    const candidates =
      room.family.length > 1
        ? room.family.filter((f) => f.id !== room.dj.activeDjId)
        : room.family;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const durationSec = Math.max(
      15,
      Math.min(3600, Number(room.dj.turnDurationSeconds) || 600)
    );
    const now = Date.now();
    await runUpdateRoom(
      {
        dj: {
          ...room.dj,
          activeDjId: picked.id,
          lastChangedAt: new Date(now).toISOString(),
          turnDurationSeconds: durationSec,
          turnEndsAt: new Date(now + durationSec * 1000).toISOString(),
        },
      },
      `${picked.name} is now Car DJ!`
    );
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    if (room.milestones.length >= 30) {
      showNotice('Trips support up to 30 milestones.', 'error');
      return;
    }
    const ms: Milestone = {
      id: `ms-${Date.now()}`,
      title: msTitle.trim(),
      description: msDesc.trim() || 'Road trip goal unlocked!',
      triggerType: msTrigger,
      thresholdValue: Math.max(1, Number(msThreshold) || 25),
      rewardBadge: msBadge.trim() || 'Explorer Badge',
      scope: msScope,
      ...(msScope === 'day'
        ? { dayNumber: Math.max(1, Math.min(totalDays, msDayNumber)) }
        : {}),
      ...(msScope === 'daily'
        ? { completedDays: [], celebratedDays: [], overriddenDays: [] }
        : {}),
      unlocked: false,
      celebratedByKid: false,
    };
    const ok = await runUpdateRoom(
      { milestones: [...room.milestones, ms] },
      'Milestone added'
    );
    if (ok) {
      setMsTitle('');
      setMsDesc('');
    }
  };

  const handleAddSnack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snackTitle.trim()) return;
    if (room.snacks.length >= 30) {
      showNotice('Trips support up to 30 mystery snacks.', 'error');
      return;
    }
    const snack: MysterySnack = {
      id: `snk-${Date.now()}`,
      title: snackTitle.trim(),
      clue: snackClue.trim() || 'A delicious surprise treat!',
      category: 'treat',
      status: 'locked',
    };
    const ok = await runUpdateRoom(
      { snacks: [...room.snacks, snack] },
      'Mystery snack added to vault'
    );
    if (ok) {
      setSnackTitle('');
      setSnackClue('');
    }
  };

  const handleProgressScrub = async (percent: number) => {
    const ratio = Math.max(0, Math.min(1, percent / 100));
    const pt = interpolatePointAlongPath(room.routeSummary.path, ratio);
    await runUpdateRoom({
      trackingMode: 'preview',
      currentPosition: {
        lat: pt.lat,
        lng: pt.lng,
        progressRatio: ratio,
        speedMph: 60,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  const supportsNativeShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    Boolean(activeShareUrl) &&
    (typeof navigator.canShare !== 'function' ||
      (() => {
        try {
          return navigator.canShare({ url: activeShareUrl });
        } catch {
          return true;
        }
      })());

  const openShareModal = (audience: 'parent' | 'tablet' = 'parent') => {
    setShareAudience(audience);
    setShareCopied(false);
    setShowShareModal(true);
  };

  const handleCopyShareUrl = async (audienceOverride?: 'parent' | 'tablet') => {
    const targetAudience = audienceOverride ?? shareAudience;
    const urlToCopy = targetAudience === 'tablet' ? kidShareUrl : parentShareUrl;
    if (!urlToCopy) return;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setShareCopied(true);
      showNotice(
        targetAudience === 'tablet'
          ? 'Trip view link copied to clipboard!'
          : 'Management link copied to clipboard!'
      );
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch {
      shareUrlInputRef.current?.focus();
      shareUrlInputRef.current?.select();
      showNotice('Select and copy the link shown in the box.');
    }
  };

  const triggerNativeShare = async (
    audience: 'parent' | 'tablet',
    fallbackMode: 'copy' | 'modal'
  ) => {
    const targetUrl = audience === 'tablet' ? kidShareUrl : parentShareUrl;
    if (
      !targetUrl ||
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function'
    ) {
      if (fallbackMode === 'modal') {
        openShareModal(audience);
      } else {
        await handleCopyShareUrl(audience);
      }
      return;
    }
    try {
      await navigator.share({
        title:
          audience === 'tablet'
            ? `${room.title} — RoadQuest Trip View`
            : `${room.title} — RoadQuest Management View`,
        text:
          audience === 'tablet'
            ? `Open "${room.title}" (Trip ${room.roomCode}) in RoadQuest Trip View:`
            : `Open "${room.title}" (Trip ${room.roomCode}) in RoadQuest Management View:`,
        url: targetUrl,
      });
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        return;
      }
      if (fallbackMode === 'modal') {
        openShareModal(audience);
      } else {
        await handleCopyShareUrl(audience);
      }
    }
  };

  const handleNativeShareLink = async () => {
    await triggerNativeShare(shareAudience, 'copy');
  };

  return (
    <div
      style={{ colorScheme: t.isDark ? 'dark' : 'light' }}
      className={`min-h-screen ${t.canvasBg} ${t.textPrimary} pb-28 overflow-x-clip`}
    >
      {/* Compact Sticky Parent Top Bar */}
      <header
        className={`sticky top-0 z-20 ${t.surfaceBg} backdrop-blur-md border-b ${t.borderColor} px-3 sm:px-4 py-2.5 pt-safe`}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onExitRoom}
              title="Back to My Trips"
              aria-label="Back to My Trips"
              className={`min-h-[44px] min-w-[44px] rounded-xl ${secondaryBtnCls} flex items-center justify-center shrink-0 cursor-pointer`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className={`text-[11px] sm:text-xs font-mono-tabular ${t.textSecondary} flex items-center gap-2 truncate`}>
                <span>
                  Management · {room.roomCode}
                  {(() => {
                    const label = formatTripDateRangeLabel(room);
                    return label ? ` · ${label}` : '';
                  })()} · {t.name}
                </span>
                {room.completed && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-sans font-bold ${
                      t.isDark
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Completed
                  </span>
                )}
                {!isOnline && (
                  <span className={`inline-flex items-center gap-1 font-semibold ${t.accentText}`}>
                    <WifiOff className="w-3 h-3" />
                    Offline ({pendingCount})
                  </span>
                )}
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold truncate">
                {room.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {account.isSignedIn ? (
              isClaimedByCurrentUser ? (
                <span
                  title="Saved to your Google account"
                  className={`min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${completedBoxCls}`}
                >
                  <BookmarkCheck className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Claimed</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={claimingTrip || !isOnline}
                  onClick={() => void handleClaimThisTrip()}
                  title="Claim this trip onto your Google account"
                  className={`min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60`}
                >
                  <BookmarkCheck className={`w-4 h-4 ${t.accentText} shrink-0`} />
                  <span className="hidden sm:inline">
                    {claimingTrip ? 'Claiming...' : 'Claim Trip'}
                  </span>
                </button>
              )
            ) : null}
            <button
              type="button"
              onClick={() => openShareModal('parent')}
              title="Share trip or management link"
              aria-label="Share trip or management link"
              className={`min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap`}
            >
              <Share2 className={`w-4 h-4 ${t.accentText} shrink-0`} />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToTablet}
              className={`min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap`}
            >
              <Tablet className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">Trip</span>
              <span className="hidden md:inline">View</span>
            </button>
            <button
              type="button"
              onClick={onLockPanel}
              title="Lock Management View"
              aria-label="Lock Management View"
              className={`min-h-[44px] min-w-[44px] rounded-xl ${secondaryBtnCls} flex items-center justify-center cursor-pointer`}
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {statusMessage && (
        <div className="max-w-4xl mx-auto px-4 pt-3">
          <div
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm text-white ${
              statusTone === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
            }`}
          >
            {statusMessage}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-4xl mx-auto p-4 space-y-6">
        {showClaimSuggestion && (
          <section
            className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs ${cardCls}`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl ${t.surfaceMutedBg} ${t.accentText} flex items-center justify-center shrink-0`}
              >
                <BookmarkCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h2 className="font-display text-sm sm:text-base font-bold">
                  Claim This Trip to Your Account?
                </h2>
                <p className={`text-xs ${t.textSecondary} leading-relaxed`}>
                  You&apos;re signed in as{' '}
                  <span className={`font-semibold ${t.textPrimary}`}>
                    {account.user?.email || account.user?.displayName}
                  </span>
                  , and this trip isn&apos;t in your My Trips list yet. Claim it so you can reopen it anytime and co-manage it across your devices.
                </p>
                {claimPromptError && (
                  <p className={`text-xs font-semibold pt-1 ${t.isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                    {claimPromptError}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 sm:self-center">
              <button
                type="button"
                disabled={claimingTrip || !isOnline}
                onClick={() => void handleClaimThisTrip()}
                className={`flex-1 sm:flex-initial min-h-[42px] px-4 rounded-xl ${accentBtnCls} text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60`}
              >
                <BookmarkCheck className="w-4 h-4 shrink-0" />
                <span>{claimingTrip ? 'Claiming...' : 'Claim This Trip'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedClaimForKey(tripClaimKey)}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold ${secondaryBtnCls} cursor-pointer whitespace-nowrap`}
              >
                Not now
              </button>
            </div>
          </section>
        )}

        {/* TAB 1: ROUTE & LIVE GPS / PREVIEW */}
        {activeTab === 'route' && (() => {
          const sortedAllStops = [...room.stops].sort((a, b) => a.order - b.order);

          const routeContent = (
            <div className="space-y-6">
              {apiKey && isOnline && (
                <ParentRouteRefresher
                  stops={room.stops}
                  routeSummary={room.routeSummary}
                  refreshNonce={routeRefreshNonce}
                  onUpdateRoom={onUpdateRoom}
                />
              )}

              {/* Live Progress & Mode Card */}
              <section className={`${cardCls} p-5 space-y-4`}>
                {room.completed ? (
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${completedBoxCls}`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Flag className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg font-bold">
                            Trip Completed — Location Tracking Off
                          </h2>
                          {room.completedAt && (
                            <span className="text-xs font-mono-tabular opacity-85">
                              Arrived {new Date(room.completedAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs opacity-90 leading-relaxed">
                          {Math.round(stats.totalMiles)} miles across {room.stops.length} stops. Device GPS tracking and live simulation are disabled while kids and parents can still open this trip anytime for stories, trivia, games, and PDF keepsakes.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void runUpdateRoom(
                          {
                            completed: false,
                            completedAt: '',
                          },
                          'Trip reopened — location tracking can resume.'
                        );
                      }}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 ${secondaryOnMutedBtnCls}`}
                    >
                      Reopen Trip
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold">
                        Live Tracking &amp; Preview Mode
                      </h2>
                      <p className={`text-xs ${t.textSecondary}`}>
                        {stats.percentComplete}% complete · {formatDurationCompact(stats.minutesRemaining)} left · ETA {formatEtaTime(stats.finalEtaDate)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className={`flex items-center gap-1 p-1 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg}`}>
                        <button
                          type="button"
                          onClick={() => {
                            if (room.trackingMode === 'preview') {
                              const startPt = room.routeSummary.path[0] || {
                                lat: sortedAllStops[0]?.lat ?? 37.7749,
                                lng: sortedAllStops[0]?.lng ?? -122.4194,
                              };
                              void runUpdateRoom(
                                {
                                  trackingMode: 'gps',
                                  previewPlaying: false,
                                  completed: false,
                                  completedAt: undefined,
                                  milestones: room.milestones.map((m) => ({
                                    ...m,
                                    completedDays: [],
                                    celebratedDays: [],
                                    overriddenDays: [],
                                    unlocked: false,
                                    unlockedAt: undefined,
                                    celebratedByKid: false,
                                    manuallyOverridden: false,
                                  })),
                                  currentPosition: {
                                    lat: startPt.lat,
                                    lng: startPt.lng,
                                    progressRatio: 0,
                                    speedMph: 0,
                                    updatedAt: new Date().toISOString(),
                                  },
                                  stops: room.stops.map((s, idx) => ({
                                    ...s,
                                    visited: idx === 0,
                                  })),
                                },
                                'Switched to Live GPS — preview milestones reset!'
                              );
                            } else {
                              void runUpdateRoom({ trackingMode: 'gps', previewPlaying: false });
                            }
                          }}
                          className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            room.trackingMode === 'gps'
                              ? `${accentBtnCls} shadow-sm`
                              : t.textSecondary
                          }`}
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Live GPS</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void runUpdateRoom({ trackingMode: 'preview' })}
                          className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            room.trackingMode === 'preview'
                              ? `${accentBtnCls} shadow-sm`
                              : t.textSecondary
                          }`}
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Preview Mode</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const dest = sortedAllStops[sortedAllStops.length - 1];
                          const nowIso = new Date().toISOString();
                          void runUpdateRoom(
                            {
                              completed: true,
                              completedAt: nowIso,
                              previewPlaying: false,
                              stops: room.stops.map((s) => ({ ...s, visited: true })),
                              currentPosition: {
                                lat: dest?.lat ?? room.currentPosition.lat,
                                lng: dest?.lng ?? room.currentPosition.lng,
                                progressRatio: 1,
                                speedMph: 0,
                                updatedAt: nowIso,
                              },
                            },
                            'Trip marked as completed! Location tracking stopped.'
                          );
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Mark Trip Completed</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* External Navigation App Launcher + Multi-Day Quick Controls */}
                <div className={`flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t ${t.borderColor}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    {totalDays <= 1 ? (
                      <a
                        href={buildGoogleMapsDirectionsUrl(sortedAllStops)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Navigate Route in Maps</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-85" />
                      </a>
                    ) : (
                      (() => {
                        const todayMatchingDay = getMatchingTripDayForDate(room);
                        const highlightedNavDay = todayMatchingDay ?? currentDay;
                        return Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
                          const dayStops = sortedAllStops.filter(
                            (s) => (s.dayNumber || 1) === dayNum
                          );
                          if (dayStops.length === 0) return null;
                          const dayDate = getDayDate(room, dayNum);
                          const isHighlighted = dayNum === highlightedNavDay;
                          const isToday = dayNum === todayMatchingDay;
                          return (
                            <a
                              key={dayNum}
                              href={buildGoogleMapsDirectionsUrl(dayStops)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={
                                isHighlighted
                                  ? 'min-h-[42px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs'
                                  : `min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 ${
                                      t.isDark
                                        ? 'border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100'
                                        : 'border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900'
                                    }`
                              }
                            >
                              <Navigation className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Navigate Day {dayNum}
                                {dayDate ? ` · ${formatTripDateCompact(dayDate)}` : ''}
                                {isToday ? ' (Today)' : ''}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
                            </a>
                          );
                        });
                      })()
                    )}

                    {apiKey && isOnline && (
                      <button
                        type="button"
                        onClick={() => {
                          setRouteRefreshNonce((n) => n + 1);
                          showNotice('Refreshing road route & ETAs...');
                        }}
                        title="Re-fetch driving distance & live traffic ETAs"
                        className={`min-h-[42px] px-3 py-2 rounded-xl ${secondaryBtnCls} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh ETAs</span>
                      </button>
                    )}
                  </div>

                  {/* Multi-Day Trip Length, Date & Active Day Control */}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`inline-flex items-center gap-1.5 text-xs font-semibold ${t.textSecondary}`}>
                      <CalendarDays className={`w-3.5 h-3.5 ${t.accentText}`} />
                      <span>Trip Days:</span>
                      <select
                        value={totalDays}
                        onChange={(e) => {
                          const nextDays = Math.max(1, Math.min(14, Number(e.target.value) || 1));
                          const clampedDay = Math.min(currentDay, nextDays);
                          const clampedStops = room.stops.map((s) => ({
                            ...s,
                            dayNumber: Math.min(nextDays, Math.max(1, s.dayNumber || 1)),
                          }));
                          const nextDates = resolveNormalizedDates({
                            tripDate: room.tripDate,
                            dayDates: sanitizeDayDates(room.dayDates, nextDays, room.tripDate),
                            totalDays: nextDays,
                          });
                          void runUpdateRoom(
                            {
                              totalDays: nextDays,
                              currentDay: clampedDay,
                              stops: clampedStops,
                              tripDate: nextDates.tripDate || '',
                              dayDates: nextDates.dayDates,
                            },
                            nextDays === 1
                              ? 'Switched to single-day trip'
                              : `Trip set to ${nextDays} days`
                          );
                        }}
                        className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold ${inputOnCardCls}`}
                      >
                        <option value={1}>1 Day (Default)</option>
                        {[2, 3, 4, 5, 6, 7, 10, 14].map((n) => (
                          <option key={n} value={n}>
                            {n} Days
                          </option>
                        ))}
                      </select>
                    </label>

                    {totalDays === 1 && (
                      <label className={`inline-flex items-center gap-1.5 text-xs font-semibold ${t.textSecondary}`}>
                        <span>Date:</span>
                        <input
                          type="date"
                          value={sanitizeTripDate(room.tripDate) || ''}
                          onChange={(e) => {
                            const val = sanitizeTripDate(e.target.value);
                            void runUpdateRoom(
                              {
                                tripDate: val || '',
                                dayDates: val ? { '1': val } : {},
                              },
                              val ? 'Updated trip date' : 'Cleared trip date'
                            );
                          }}
                          className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold ${inputOnCardCls}`}
                        />
                      </label>
                    )}

                    {totalDays > 1 && (() => {
                      const todayMatchingDay = getMatchingTripDayForDate(room);
                      return (
                        <>
                          <label className={`inline-flex items-center gap-1.5 text-xs font-semibold ${t.textSecondary}`}>
                            <span>Active Day:</span>
                            <select
                              value={currentDay}
                              onChange={(e) => {
                                const nextActive = Number(e.target.value) || 1;
                                void runUpdateRoom(
                                  { currentDay: nextActive },
                                  `Switched active day to Day ${nextActive}`
                                );
                              }}
                              className={`min-h-[38px] px-2.5 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.accentText} text-xs font-bold focus:outline-none focus:ring-2 ${t.accentRing}`}
                            >
                              {Array.from({ length: totalDays }, (_, idx) => idx + 1).map(
                                (d) => {
                                  const dt = getDayDate(room, d);
                                  return (
                                    <option key={d} value={d}>
                                      Day {d}{dt ? ` · ${formatTripDateCompact(dt)}` : ''}
                                    </option>
                                  );
                                }
                              )}
                            </select>
                          </label>
                          {todayMatchingDay !== null && todayMatchingDay !== currentDay && (
                            <button
                              type="button"
                              onClick={() =>
                                void runUpdateRoom(
                                  { currentDay: todayMatchingDay },
                                  `Switched active day to Day ${todayMatchingDay}`
                                )
                              }
                              className={`min-h-[38px] px-2.5 rounded-lg ${accentBtnCls} text-xs font-bold cursor-pointer`}
                            >
                              Set Today (Day {todayMatchingDay})
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {!room.completed && (
                  room.trackingMode === 'gps' ? (
                    <div className={`${mutedBoxCls} p-3.5 text-sm space-y-1`}>
                      <div className={`font-semibold ${t.textPrimary} flex items-center gap-2`}>
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>
                          {gpsActive
                            ? 'Broadcasting live phone GPS to Trip view'
                            : 'Connecting smartphone GPS...'}
                        </span>
                      </div>
                      <div className={`text-xs font-mono-tabular ${t.textSecondary}`}>
                        {room.currentPosition.lat.toFixed(4)}, {room.currentPosition.lng.toFixed(4)} · {room.currentPosition.speedMph} mph
                      </div>
                      {gpsError && (
                        <div className={`text-xs font-medium ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                          {gpsError}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className={`space-y-3 ${mutedBoxCls} p-4`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void runUpdateRoom({
                              trackingMode: 'preview',
                              previewPlaying: !room.previewPlaying,
                            })
                          }
                          className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center gap-2 cursor-pointer`}
                        >
                          {room.previewPlaying ? (
                            <>
                              <Pause className="w-4 h-4" />
                              <span>Pause Preview</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4" />
                              <span>Play Route Preview</span>
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-1">
                          {[1, 5, 15, 30].map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() =>
                                void runUpdateRoom({ previewSpeedMultiplier: spd })
                              }
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer ${
                                room.previewSpeedMultiplier === spd
                                  ? accentBtnCls
                                  : secondaryOnMutedBtnCls
                              }`}
                            >
                              {spd}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className={`flex justify-between text-xs font-mono-tabular ${t.textSecondary} mb-1`}>
                          <span>Scrub Trip Progress</span>
                          <span>{stats.percentComplete}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={stats.percentComplete}
                          onChange={(e) => void handleProgressScrub(Number(e.target.value))}
                          style={{ accentColor: t.accentHex }}
                          className="w-full h-2 cursor-pointer"
                        />
                      </div>
                    </div>
                  )
                )}
              </section>

              {/* Add Stop Card */}
              <section className={`${cardCls} p-5 space-y-4`}>
                <h2 className="font-display text-lg font-bold">
                  Add Stop Along Route
                </h2>
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${totalDays > 1 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
                  <div>
                    <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                      Custom Marker Theme
                    </label>
                    <select
                      value={newStopCategory}
                      onChange={(e) => {
                        const nextCat = e.target.value as MarkerCategory;
                        setNewStopCategory(nextCat);
                        if (!newStopDurationTouchedRef.current) {
                          setNewStopDurationMinutes(
                            nextCat === 'start' || nextCat === 'destination' ? 0 : 15
                          );
                        }
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                    >
                      {MARKER_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {totalDays > 1 && (
                    <div>
                      <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                        Trip Day
                      </label>
                      <select
                        value={Math.min(totalDays, newStopDay)}
                        onChange={(e) => setNewStopDay(Number(e.target.value) || 1)}
                        className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                      >
                        {Array.from({ length: totalDays }, (_, idx) => idx + 1).map((d) => {
                          const dt = getDayDate(room, d);
                          return (
                            <option key={d} value={d}>
                              Day {d}{dt ? ` · ${formatTripDateCompact(dt)}` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                      Stop Time (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      step={5}
                      value={newStopDurationMinutes}
                      onChange={(e) => {
                        newStopDurationTouchedRef.current = true;
                        setNewStopDurationMinutes(
                          Math.max(0, Math.min(720, Math.round(Number(e.target.value) || 0)))
                        );
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl font-mono-tabular text-sm ${inputOnCardCls}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                      Waypoint Nickname (optional)
                    </label>
                    <input
                      type="text"
                      value={newStopLabel}
                      onChange={(e) => setNewStopLabel(e.target.value)}
                      placeholder="e.g. Dinosaur Ice Cream Stop"
                      className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                    Kid Story Preview (optional)
                  </label>
                  <input
                    type="text"
                    value={newStopStory}
                    onChange={(e) => setNewStopStory(e.target.value)}
                    placeholder="What fun thing will the kids see here?"
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  />
                </div>

                <div className="space-y-2">
                  <label className={`flex items-start gap-2.5 ${mutedBoxCls} px-3.5 py-2.5 cursor-pointer`}>
                    <input
                      type="checkbox"
                      checked={useGeminiOnAdd}
                      onChange={(e) => setUseGeminiOnAdd(e.target.checked)}
                      style={{ accentColor: t.accentHex }}
                      className="mt-0.5 w-4 h-4 rounded"
                    />
                    <span className={`text-xs ${t.textSecondary} leading-relaxed`}>
                      <strong className={`inline-flex items-center gap-1 ${t.textPrimary}`}>
                        <Sparkles className={`w-3.5 h-3.5 ${t.accentText}`} />
                        <span>Use Gemini to generate recommended story &amp; trivia</span>
                      </strong>{' '}
                      when this waypoint is added (fun facts + 3 kid-friendly multiple-choice questions).
                    </span>
                  </label>

                  {geminiConfigured === false && (
                    <div className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${infoAmberBoxCls}`}>
                      <strong>Setup needed for Gemini generation:</strong> No{' '}
                      <code className="font-mono-tabular font-semibold">GEMINI_API_KEY</code> is saved
                      yet. Your app connects automatically using the server secret—open{' '}
                      <strong>Settings &gt; Secrets</strong> to add{' '}
                      <code className="font-mono-tabular font-semibold">GEMINI_API_KEY</code> whenever
                      you want to enable automatic stories and trivia.
                    </div>
                  )}
                </div>

                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                    Search &amp; Add Stop
                  </label>
                  <PlaceSearchInput
                    apiKey={apiKey}
                    isOnline={isOnline}
                    withApiProvider={!(apiKey && isOnline)}
                    theme={room.theme}
                    onPlaceSelected={(place) => void handleAddStop(place)}
                  />
                  <p className={`text-[11px] ${t.textSecondary} mt-1.5`}>
                    New stops are placed in between your start and final destination automatically. Choose <strong>Final Goal</strong> above if you want to set a new final destination at the end.
                  </p>
                </div>

                {(() => {
                  const recentStop = lastAddedStopId
                    ? room.stops.find((s) => s.id === lastAddedStopId)
                    : undefined;
                  if (!recentStop) return null;
                  const isGen = generatingStopId === recentStop.id;
                  return (
                    <div className={`${mutedBoxCls} p-3 flex flex-wrap items-center justify-between gap-2.5`}>
                      <div className={`text-xs ${t.textSecondary}`}>
                        {isGen ? (
                          <span className={`inline-flex items-center gap-1.5 font-semibold ${t.accentText}`}>
                            <Sparkles className={`w-4 h-4 animate-spin ${t.accentText}`} />
                            <span>Gemini is writing story &amp; trivia for {recentStop.name}...</span>
                          </span>
                        ) : recentStop.trivia.length > 0 ? (
                          <span className={`font-semibold ${t.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                            Ready for {recentStop.name}: &ldquo;{recentStop.storyTitle}&rdquo; ({recentStop.trivia.length} trivia questions)
                          </span>
                        ) : (
                          <span>
                            Added <strong className={t.textPrimary}>{recentStop.name}</strong>. Generate a recommended story &amp; trivia or expand below to write your own!
                          </span>
                        )}
                      </div>
                      {!isGen && (
                        <button
                          type="button"
                          disabled={!isOnline || generatingStopId !== null}
                          onClick={() => void handleGenerateStopWithGemini(recentStop)}
                          className={`min-h-[38px] px-3 rounded-lg ${accentBtnCls} text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {recentStop.trivia.length > 0
                              ? 'Regenerate with Gemini'
                              : 'Generate Story & Trivia'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}

                {geminiStopError && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                      geminiStopNeedsSetup
                        ? infoAmberBoxCls
                        : t.isDark
                          ? 'border-rose-500/35 bg-rose-500/15 text-rose-200'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    <p className="font-semibold">{geminiStopError}</p>
                    {geminiStopNeedsSetup && (
                      <p className="mt-1 text-[11px]">
                        To enable Gemini automatically, open <strong>Settings &gt; Secrets</strong> and
                        verify that <code className="font-mono-tabular font-semibold">GEMINI_API_KEY</code>{' '}
                        is saved, then tap Generate Story &amp; Trivia again.
                      </p>
                    )}
                  </div>
                )}
              </section>

              {/* Stops Reorder, Navigation Link & Full Story/Trivia Editor */}
              <section className={`${cardCls} p-5 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">
                    Trip Stops ({room.stops.length})
                  </h2>
                  <div className={`text-xs font-mono-tabular ${t.textSecondary}`}>
                    Total {stats.totalMiles.toFixed(1)} mi ·{' '}
                    {stats.totalStopMinutesRemaining > 0
                      ? `Drive ${formatDurationCompact(stats.drivingMinutesRemaining)} + ${formatDurationCompact(stats.totalStopMinutesRemaining)} stops · `
                      : ''}
                    Final ETA {formatEtaTime(stats.finalEtaDate)}
                  </div>
                </div>
                <div className={`divide-y ${dividerCls}`}>
                  {stats.stopDetails.map(({ stop, stopDurationMinutes, isOvernight, etaDate, minutesAway, milesAway, isPassed }, idx) => {
                    const isEditing = editingStopId === stop.id;
                    const nextStopDayNumber =
                      idx < stats.stopDetails.length - 1
                        ? Math.max(1, Number(stats.stopDetails[idx + 1].stop.dayNumber) || 1)
                        : undefined;
                    return (
                      <div key={stop.id} className="py-3.5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <WaypointMarkerBadge category={stop.markerCategory} />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-sm flex items-center gap-2 flex-wrap">
                                <span className="truncate">
                                  {idx + 1}. {stop.name}
                                </span>
                                {idx === 0 && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md ${t.surfaceMutedBg} border ${t.borderColor} ${t.textSecondary} text-[10px] font-bold shrink-0`}
                                  >
                                    Start
                                  </span>
                                )}
                                {idx > 0 && idx === stats.stopDetails.length - 1 && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md ${t.surfaceMutedBg} border ${t.borderColor} ${t.accentText} text-[10px] font-bold shrink-0`}
                                  >
                                    Final Destination
                                  </span>
                                )}
                                {isOvernight && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md ${t.surfaceMutedBg} border ${t.borderColor} ${t.accentText} text-[10px] font-bold inline-flex items-center gap-1 shrink-0`}
                                  >
                                    <Moon className="w-3 h-3" />
                                    <span>Overnight</span>
                                  </span>
                                )}
                                {totalDays > 1 && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md ${t.surfaceMutedBg} border ${t.borderColor} ${t.accentText} text-[10px] font-bold shrink-0`}
                                  >
                                    Day {stop.dayNumber || 1}
                                    {(() => {
                                      const dt = getDayDate(room, stop.dayNumber || 1);
                                      return dt ? ` · ${formatTripDateCompact(dt)}` : '';
                                    })()}
                                  </span>
                                )}
                              </div>
                              <div className={`text-xs ${t.textSecondary} font-mono-tabular break-words`}>
                                {stop.customLabel}
                                {isOvernight
                                  ? ' · Overnight'
                                  : stopDurationMinutes > 0
                                    ? ` · ${stopDurationMinutes}m stop`
                                    : ''}{' '}
                                ·{' '}
                                {idx === 0
                                  ? 'Start'
                                  : isPassed
                                    ? 'Passed'
                                    : `ETA ${formatEtaTime(etaDate)} (${formatDurationCompact(minutesAway)} · ${milesAway.toFixed(1)} mi)`}
                              </div>
                              <div className={`text-[11px] ${t.textSecondary} truncate mt-0.5`}>
                                {stop.storyTitle || 'No story title'} · {stop.trivia.length} trivia Qs · {stop.funFacts.length} facts
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 justify-end sm:justify-start">
                            <button
                              type="button"
                              onClick={() => void handleMoveStop(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move stop up"
                              className={`min-h-[44px] min-w-[44px] rounded-xl ${secondaryBtnCls} flex items-center justify-center disabled:opacity-30 cursor-pointer`}
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMoveStop(idx, 1)}
                              disabled={idx === stats.stopDetails.length - 1}
                              aria-label="Move stop down"
                              className={`min-h-[44px] min-w-[44px] rounded-xl ${secondaryBtnCls} flex items-center justify-center disabled:opacity-30 cursor-pointer`}
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingStopId(isEditing ? null : stop.id)
                              }
                              className={`flex-1 sm:flex-initial min-h-[44px] px-3 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                                isEditing ? accentBtnCls : secondaryBtnCls
                              }`}
                            >
                              {isEditing ? 'Close' : 'Story & Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteStop(stop.id)}
                              aria-label="Remove stop"
                              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <StopStoryTriviaEditor
                            stop={stop}
                            isEndpoint={idx === 0 || idx === stats.stopDetails.length - 1}
                            isOvernight={isOvernight}
                            nextStopDayNumber={nextStopDayNumber}
                            totalDays={totalDays}
                            tripDate={room.tripDate}
                            dayDates={room.dayDates}
                            theme={room.theme}
                            isOnline={isOnline}
                            generating={generatingStopId === stop.id}
                            onGenerateWithGemini={() =>
                              void handleGenerateStopWithGemini(stop)
                            }
                            onSave={async (patch) => {
                              const nextStops = latestStopsRef.current.map((s) =>
                                s.id === stop.id ? { ...s, ...patch } : s
                              );
                              latestStopsRef.current = nextStops;
                              try {
                                await onUpdateRoom({ stops: nextStops });
                                showNotice(`Saved "${stop.name}" story & trivia`);
                              } catch (err) {
                                latestStopsRef.current = room.stops;
                                showNotice(
                                  formatFirestoreErrorForUser(err, `Could not save "${stop.name}".`),
                                  'error'
                                );
                              }
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          );

          return routeContent;
        })()}

        {/* TAB 2: FAMILY ROSTER & CAR DJ */}
        {activeTab === 'family' && (
          <div className="space-y-6">
            {/* Car DJ Control */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    <span>Car DJ Selection</span>
                    <span
                      className={`px-2 py-0.5 rounded-lg font-mono-tabular text-xs font-bold ${
                        djTimer.isTimeUp
                          ? t.isDark
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-rose-100 text-rose-700'
                          : `${t.surfaceMutedBg} ${t.accentText} border ${t.borderColor}`
                      }`}
                    >
                      {djTimer.isTimeUp ? "Time's Up!" : `${djTimer.formatted} left`}
                    </span>
                  </h2>
                  <p className={`text-xs ${t.textSecondary}`}>
                    Choose who picks the music right now—kids can also spin the DJ wheel in Trip view
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSpinDj()}
                  className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-xs font-bold flex items-center gap-2 cursor-pointer`}
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Spin Next DJ</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {room.family.map((member) => {
                  const isActive = room.dj.activeDjId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        const durationSec = Math.max(
                          15,
                          Math.min(3600, Number(room.dj.turnDurationSeconds) || 600)
                        );
                        const now = Date.now();
                        void runUpdateRoom({
                          dj: {
                            ...room.dj,
                            activeDjId: member.id,
                            lastChangedAt: new Date(now).toISOString(),
                            turnDurationSeconds: durationSec,
                            turnEndsAt: new Date(now + durationSec * 1000).toISOString(),
                          },
                        });
                      }}
                      className={`min-h-[68px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isActive
                          ? `border-2 ring-2 ${t.accentRing} ${t.surfaceMutedBg}`
                          : `${t.borderColor} ${t.surfaceMutedBg} opacity-85 hover:opacity-100`
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: member.color }}
                        >
                          {member.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">
                            {member.name}
                          </div>
                          <div className={`text-[11px] ${t.textSecondary}`}>
                            {member.role === 'parent' ? 'Parent' : 'Kid'}
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <div className={`mt-1.5 text-[11px] font-bold ${t.accentText}`}>
                          Active DJ
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1 flex items-center gap-1.5`}>
                    <Clock className={`w-3.5 h-3.5 ${t.accentText}`} />
                    <span>DJ Turn Timer Length</span>
                  </label>
                  <select
                    value={Math.max(15, Math.min(3600, Number(room.dj.turnDurationSeconds) || 600))}
                    onChange={(e) => {
                      const durationSec = Number(e.target.value) || 600;
                      const now = Date.now();
                      void runUpdateRoom(
                        {
                          dj: {
                            ...room.dj,
                            turnDurationSeconds: durationSec,
                            lastChangedAt: new Date(now).toISOString(),
                            turnEndsAt: new Date(now + durationSec * 1000).toISOString(),
                          },
                        },
                        `DJ turn timer set to ${durationSec < 60 ? `${durationSec}s` : `${Math.round(durationSec / 60)} min`}`
                      );
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  >
                    <option value={30}>30 seconds (Quick)</option>
                    <option value={120}>2 minutes</option>
                    <option value={300}>5 minutes</option>
                    <option value={600}>10 minutes (Default)</option>
                    <option value={900}>15 minutes</option>
                    <option value={1200}>20 minutes</option>
                  </select>
                </div>

                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                    DJ Turn Rule / Note
                  </label>
                  <input
                    type="text"
                    value={room.dj.turnNote}
                    onChange={(e) =>
                      void runUpdateRoom({
                        dj: { ...room.dj, turnNote: e.target.value },
                      })
                    }
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  />
                </div>
              </div>
            </section>

            {/* Family Roster Editor (Parents & Kids Names) */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className={`w-5 h-5 ${t.accentText}`} />
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      Edit Family Roster
                    </h2>
                    <p className={`text-xs ${t.textSecondary}`}>
                      Enter names for parents and kids, edit music vibes, or save to remember for future trips
                    </p>
                  </div>
                </div>
                {account.isSignedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      void account
                        .saveRememberedFamily(room.family, room.theme)
                        .then((saved) => {
                          if (saved) showNotice('Family roster remembered on your account!');
                        });
                    }}
                    className={`min-h-[40px] px-3 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                  >
                    <Cloud className={`w-3.5 h-3.5 ${t.accentText}`} />
                    <span>Remember Family</span>
                  </button>
                ) : (
                  <GoogleSignInButton
                    onClick={() => void account.signIn()}
                    disabled={account.signingIn || !isOnline}
                    label="Sign in to Remember Family"
                  />
                )}
              </div>

              <div className={`divide-y ${dividerCls}`}>
                {room.family.map((member) => {
                  const isEditing = editingMemberId === member.id;
                  return (
                    <div key={member.id} className="py-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-9 h-9 rounded-full text-white font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: member.color }}
                          >
                            {member.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm truncate">
                              {member.name}
                            </div>
                            <div className={`text-xs ${t.textSecondary} truncate`}>
                              {member.role === 'parent' ? 'Parent' : 'Kid'} · {member.favoriteVibe}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingMemberId(isEditing ? null : member.id)
                            }
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                              isEditing ? accentBtnCls : secondaryBtnCls
                            }`}
                          >
                            {isEditing ? 'Done' : 'Edit Name'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveFamilyMember(member.id)}
                            aria-label={`Remove ${member.name}`}
                            className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className={`${mutedBoxCls} p-3 grid grid-cols-1 sm:grid-cols-3 gap-2`}>
                          <input
                            type="text"
                            value={member.name}
                            onChange={(e) =>
                              void handleUpdateFamilyMember(member.id, {
                                name: e.target.value,
                              })
                            }
                            placeholder="Name"
                            className={`min-h-[40px] px-3 rounded-lg text-sm ${inputOnMutedCls}`}
                          />
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleUpdateFamilyMember(member.id, {
                                role: e.target.value as FamilyRole,
                              })
                            }
                            className={`min-h-[40px] px-3 rounded-lg text-sm ${inputOnMutedCls}`}
                          >
                            <option value="parent">Parent</option>
                            <option value="kid">Kid</option>
                          </select>
                          <input
                            type="text"
                            value={member.favoriteVibe}
                            onChange={(e) =>
                              void handleUpdateFamilyMember(member.id, {
                                favoriteVibe: e.target.value,
                              })
                            }
                            placeholder="Music Vibe"
                            className={`min-h-[40px] px-3 rounded-lg text-sm ${inputOnMutedCls}`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleAddFamilyMember}
                className={`pt-3 border-t ${t.borderColor} grid grid-cols-1 sm:grid-cols-4 gap-2`}
              >
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Name (Parent or Kid)"
                  className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                />
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as FamilyRole)}
                  className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                >
                  <option value="kid">Kid</option>
                  <option value="parent">Parent</option>
                </select>
                <input
                  type="text"
                  value={newMemberVibe}
                  onChange={(e) => setNewMemberVibe(e.target.value)}
                  placeholder="Favorite music vibe"
                  className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                />
                <button
                  type="submit"
                  className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Person</span>
                </button>
              </form>
            </section>

            {/* Connected Device Profiles & Per-Profile Reset Controls */}
            {(() => {
              const profiles = room.deviceProfiles || [];
              const resetAllProfilesGames = () => {
                void runUpdateRoom(
                  {
                    bingo: {
                      ...room.bingo,
                      ispyScore: 0,
                      items: room.bingo.items.map((item) => ({ ...item, spotted: false })),
                    },
                    licensePlates: { spottedStates: [] },
                    deviceProfiles: profiles.map((p) => ({
                      ...p,
                      bingoSpottedIds: [],
                      bingoScore: 0,
                      spottedPlates: [],
                    })),
                  },
                  'Reset games (Bingo & License Plates) for all profiles'
                );
              };
              const resetAllProfilesTrivia = () => {
                void runUpdateRoom(
                  {
                    deviceProfiles: profiles.map((p) => ({
                      ...p,
                      triviaAnswers: {},
                    })),
                  },
                  'Reset trivia answers for all profiles'
                );
              };
              const resetAllProfilesEverything = () => {
                void runUpdateRoom(
                  {
                    bingo: {
                      ...room.bingo,
                      ispyScore: 0,
                      items: room.bingo.items.map((item) => ({ ...item, spotted: false })),
                    },
                    licensePlates: { spottedStates: [] },
                    deviceProfiles: profiles.map((p) => ({
                      ...p,
                      bingoSpottedIds: [],
                      bingoScore: 0,
                      spottedPlates: [],
                      triviaAnswers: {},
                    })),
                  },
                  'Reset games and trivia for all profiles'
                );
              };

              return (
                <section className={`${cardCls} p-5 space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Tablet className={`w-5 h-5 ${t.accentText}`} />
                      <div>
                        <h2 className="font-display text-lg font-bold">
                          Connected Device Profiles ({profiles.length})
                        </h2>
                        <p className={`text-xs ${t.textSecondary}`}>
                          Each named device or kid profile keeps its own theme, Bingo, License Plates, and Trivia progress
                        </p>
                      </div>
                    </div>

                    {profiles.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={resetAllProfilesGames}
                          className={`min-h-[40px] px-3 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset All Games</span>
                        </button>
                        <button
                          type="button"
                          onClick={resetAllProfilesTrivia}
                          className={`min-h-[40px] px-3 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset All Trivia</span>
                        </button>
                        <button
                          type="button"
                          onClick={resetAllProfilesEverything}
                          className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset All Profiles</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {profiles.length === 0 ? (
                    <div className={`rounded-2xl border border-dashed ${t.borderColor} ${mutedBoxCls} p-4 text-xs ${t.textSecondary}`}>
                      No device profiles connected yet. When someone opens Trip View and names their device, their profile appears here.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {profiles.map((prof) => {
                        const triviaCount = Object.keys(prof.triviaAnswers || {}).length;
                        const themeName = THEMES[prof.theme]?.name || prof.theme;
                        return (
                          <div
                            key={prof.id}
                            className={`${mutedBoxCls} p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display font-bold text-sm truncate">
                                  {prof.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border ${t.borderColor} ${t.surfaceBg} ${t.accentText} text-[11px] font-semibold`}
                                >
                                  Theme: {themeName}
                                </span>
                              </div>
                              <div className={`text-xs ${t.textSecondary} flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular`}>
                                <span>
                                  Bingo: {prof.bingoSpottedIds.length}/{room.bingo.items.length} (Score {prof.bingoScore})
                                </span>
                                <span>Plates: {prof.spottedPlates.length}/{US_LICENSE_PLATES.length}</span>
                                <span>Trivia: {triviaCount} answered</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextProfiles = profiles.map((p) =>
                                    p.id === prof.id
                                      ? { ...p, bingoSpottedIds: [], bingoScore: 0, spottedPlates: [] }
                                      : p
                                  );
                                  void runUpdateRoom(
                                    { deviceProfiles: nextProfiles },
                                    `Reset games for "${prof.name}"`
                                  );
                                }}
                                className={`min-h-[38px] px-2.5 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                              >
                                Reset Games
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextProfiles = profiles.map((p) =>
                                    p.id === prof.id ? { ...p, triviaAnswers: {} } : p
                                  );
                                  void runUpdateRoom(
                                    { deviceProfiles: nextProfiles },
                                    `Reset trivia for "${prof.name}"`
                                  );
                                }}
                                className={`min-h-[38px] px-2.5 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                              >
                                Reset Trivia
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextProfiles = profiles.map((p) =>
                                    p.id === prof.id
                                      ? {
                                          ...p,
                                          bingoSpottedIds: [],
                                          bingoScore: 0,
                                          spottedPlates: [],
                                          triviaAnswers: {},
                                        }
                                      : p
                                  );
                                  void runUpdateRoom(
                                    { deviceProfiles: nextProfiles },
                                    `Reset games & trivia for "${prof.name}"`
                                  );
                                }}
                                className={`min-h-[38px] px-2.5 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                              >
                                Reset Both
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void runUpdateRoom(
                                    { deviceProfiles: profiles.filter((p) => p.id !== prof.id) },
                                    `Removed profile "${prof.name}"`
                                  );
                                }}
                                aria-label={`Remove profile ${prof.name}`}
                                title="Remove profile"
                                className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(() => {
                    const otherTripsWithProfiles = account.claimedTrips.filter(
                      (rec) =>
                        rec.tripId !== tripId &&
                        rec.room.roomCode.toUpperCase() !== room.roomCode.toUpperCase() &&
                        (rec.room.deviceProfiles?.length || 0) > 0
                    );
                    if (!account.isSignedIn || otherTripsWithProfiles.length === 0) {
                      return null;
                    }
                    const selectedTripRec = otherTripsWithProfiles.find(
                      (rec) => rec.tripId === assignProfilesTripId
                    );
                    const sourceProfiles = selectedTripRec?.room.deviceProfiles || [];
                    const existingIds = new Set(profiles.map((p) => p.id));

                    return (
                      <div className={`${mutedBoxCls} p-3.5 space-y-2.5`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold flex items-center gap-1.5">
                            <Copy className={`w-3.5 h-3.5 ${t.accentText}`} />
                            <span>Assign Profiles from Another Trip</span>
                          </div>
                          {selectedTripRec && sourceProfiles.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const availableIds = sourceProfiles
                                  .filter((p) => !existingIds.has(p.id))
                                  .map((p) => p.id);
                                setAssignProfileIds(
                                  assignProfileIds.length === availableIds.length
                                    ? []
                                    : availableIds
                                );
                              }}
                              className={`text-[11px] font-semibold ${t.accentText} hover:underline cursor-pointer`}
                            >
                              {assignProfileIds.length > 0 &&
                              assignProfileIds.length ===
                                sourceProfiles.filter((p) => !existingIds.has(p.id)).length
                                ? 'Clear All'
                                : 'Select All'}
                            </button>
                          )}
                        </div>

                        <select
                          value={assignProfilesTripId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setAssignProfilesTripId(nextId);
                            const matched = otherTripsWithProfiles.find(
                              (rec) => rec.tripId === nextId
                            );
                            setAssignProfileIds(
                              (matched?.room.deviceProfiles || [])
                                .filter((p) => !existingIds.has(p.id))
                                .map((p) => p.id)
                            );
                          }}
                          className={`w-full min-h-[40px] px-3 rounded-xl text-xs ${inputOnCardCls}`}
                        >
                          <option value="">Choose a previous trip to copy connected profiles...</option>
                          {otherTripsWithProfiles.map((rec) => (
                            <option key={rec.tripId} value={rec.tripId}>
                              {rec.room.title} ({rec.room.roomCode}) · {rec.room.deviceProfiles?.length || 0} profiles
                            </option>
                          ))}
                        </select>

                        {selectedTripRec && sourceProfiles.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-2">
                              {sourceProfiles.map((prof) => {
                                const alreadyConnected = existingIds.has(prof.id);
                                const checked =
                                  alreadyConnected || assignProfileIds.includes(prof.id);
                                return (
                                  <label
                                    key={prof.id}
                                    className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs flex items-center gap-2 ${
                                      alreadyConnected
                                        ? `${t.borderColor} ${t.surfaceBg} ${t.textSecondary} opacity-65 cursor-default`
                                        : checked
                                          ? `${t.borderColor} ${t.surfaceBg} font-semibold cursor-pointer`
                                          : `${t.borderColor} ${t.surfaceBg} ${t.textSecondary} cursor-pointer`
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={alreadyConnected}
                                      checked={checked}
                                      onChange={() => {
                                        if (alreadyConnected) return;
                                        setAssignProfileIds((prev) =>
                                          prev.includes(prof.id)
                                            ? prev.filter((id) => id !== prof.id)
                                            : [...prev, prof.id]
                                        );
                                      }}
                                      style={{ accentColor: t.accentHex }}
                                      className="w-3.5 h-3.5"
                                    />
                                    <span>{prof.name}</span>
                                    <span className="text-[10px] opacity-80">
                                      {alreadyConnected
                                        ? '(Connected)'
                                        : `(${THEMES[prof.theme]?.name || prof.theme})`}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              disabled={assignProfileIds.length === 0}
                              onClick={() => {
                                const toAdd = sourceProfiles
                                  .filter(
                                    (p) =>
                                      assignProfileIds.includes(p.id) &&
                                      !existingIds.has(p.id)
                                  )
                                  .map((p) => ({
                                    id: p.id,
                                    name: p.name,
                                    theme: p.theme,
                                    bingoSpottedIds: [],
                                    bingoScore: 0,
                                    spottedPlates: [],
                                    triviaAnswers: {},
                                    lastActiveAt: new Date().toISOString(),
                                  }));
                                if (toAdd.length === 0) return;
                                const merged = [...profiles, ...toAdd].slice(0, 16);
                                void runUpdateRoom(
                                  { deviceProfiles: merged },
                                  `Connected ${toAdd.length} kid profile${toAdd.length === 1 ? '' : 's'} to this trip`
                                );
                                setAssignProfilesTripId('');
                                setAssignProfileIds([]);
                              }}
                              className={`min-h-[40px] px-3.5 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45`}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>
                                Connect Selected Profiles ({assignProfileIds.length})
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </section>
              );
            })()}
          </div>
        )}

        {/* TAB 3: SNACKS & MILESTONES (WITH RESET CONTROLS) */}
        {activeTab === 'rewards' && (
          <div className="space-y-6">
            {/* Mystery Snacks Control */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div className="flex items-center gap-2">
                <Gift className={`w-5 h-5 ${t.accentText}`} />
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Mystery Snack Vault
                  </h2>
                  <p className={`text-xs ${t.textSecondary}`}>
                    Tap &ldquo;Reveal Snack Now&rdquo; to surprise the kids in Trip view
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {room.snacks.map((snack) => (
                  <div
                    key={snack.id}
                    className={`${mutedBoxCls} p-3.5 flex flex-wrap items-center justify-between gap-3`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm">{snack.title}</div>
                      <div className={`text-xs ${t.textSecondary}`}>
                        Clue: {snack.clue} · Status: {snack.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {snack.status === 'locked' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const nextSnacks = room.snacks.map((s) =>
                              s.id === snack.id
                                ? {
                                    ...s,
                                    status: 'revealed' as const,
                                    revealedAt: new Date().toISOString(),
                                  }
                                : s
                            );
                            void runUpdateRoom(
                              { snacks: nextSnacks },
                              `Revealed ${snack.title} in Trip view!`
                            );
                          }}
                          className={`min-h-[44px] px-3.5 rounded-xl ${accentBtnCls} text-xs font-bold cursor-pointer`}
                        >
                          Reveal Snack Now
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const nextSnacks = room.snacks.map((s) =>
                              s.id === snack.id
                                ? { ...s, status: 'locked' as const, revealedAt: undefined }
                                : s
                            );
                            void runUpdateRoom({ snacks: nextSnacks });
                          }}
                          className={`min-h-[44px] px-3 rounded-xl ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                        >
                          Re-Lock
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void runUpdateRoom({
                            snacks: room.snacks.filter((s) => s.id !== snack.id),
                          })
                        }
                        aria-label="Delete snack"
                        className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddSnack}
                className={`pt-3 border-t ${t.borderColor} grid grid-cols-1 sm:grid-cols-3 gap-2`}
              >
                <input
                  type="text"
                  value={snackTitle}
                  onChange={(e) => setSnackTitle(e.target.value)}
                  placeholder="Snack name (e.g. Pretzel Bites)"
                  className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                />
                <input
                  type="text"
                  value={snackClue}
                  onChange={(e) => setSnackClue(e.target.value)}
                  placeholder="Fun clue for kids..."
                  className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                />
                <button
                  type="submit"
                  className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Snack</span>
                </button>
              </form>
            </section>

            {/* Milestones + Individual & Bulk Reset Controls */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Trophy className={`w-5 h-5 ${t.accentText}`} />
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      Milestones &amp; Reset Controls
                    </h2>
                    <p className={`text-xs ${t.textSecondary}`}>
                      Reset any hit or unhit milestone before or during the trip
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void runResetMilestones(
                        { mode: 'all', resetProgress: false },
                        'All milestones reset'
                      );
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All Milestones</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void runResetMilestones(
                        { mode: 'all', resetProgress: true },
                        'Trip progress & all milestones reset to Start'
                      );
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-rose-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Trip &amp; Milestones</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {room.milestones.map((ms) => {
                  const scope = ms.scope || 'trip';
                  const scopeText =
                    scope === 'daily'
                      ? `Repeats Daily (${ms.completedDays?.length || 0}/${totalDays} days done)`
                      : scope === 'day'
                        ? `Day ${ms.dayNumber || 1} Only`
                        : totalDays > 1
                          ? 'Entire Trip'
                          : '';
                  return (
                  <div
                    key={ms.id}
                    className={`${mutedBoxCls} p-3.5 flex flex-wrap items-center justify-between gap-3`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm flex items-center gap-2 flex-wrap">
                        <span>{ms.title}</span>
                        <span className={`text-xs font-mono-tabular ${t.textSecondary}`}>
                          ({ms.unlocked ? 'Hit' : 'Not Hit'})
                        </span>
                        {scopeText && (
                          <span
                            className={`px-2 py-0.5 rounded-md border ${t.borderColor} ${t.surfaceBg} ${t.accentText} text-[10px] font-bold`}
                          >
                            {scopeText}
                          </span>
                        )}
                      </div>
                      <div className={`text-xs ${t.textSecondary}`}>
                        {ms.triggerType === 'distance_percent'
                          ? `At ${ms.thresholdValue}% distance`
                          : ms.triggerType === 'miles_traveled'
                            ? `At ${ms.thresholdValue} miles traveled`
                            : `At ${ms.thresholdValue} min remaining`}
                        {' · '}Reward: {ms.rewardBadge}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {ms.unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            void runResetMilestones(
                              {
                                mode: 'single',
                                milestoneId: ms.id,
                                targetUnlocked: false,
                              },
                              `Reset "${ms.title}" to Not Hit`
                            );
                          }}
                          className={`min-h-[44px] px-3 rounded-xl ${secondaryOnMutedBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset to Unhit</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void runResetMilestones(
                                {
                                  mode: 'single',
                                  milestoneId: ms.id,
                                  targetUnlocked: true,
                                },
                                `Unlocked "${ms.title}"`
                              );
                            }}
                            className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Unlock Now
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void runResetMilestones(
                                {
                                  mode: 'single',
                                  milestoneId: ms.id,
                                  targetUnlocked: false,
                                },
                                `Cleared & reset "${ms.title}"`
                              );
                            }}
                            className={`min-h-[44px] px-3 rounded-xl ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                          >
                            Reset
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void runUpdateRoom({
                            milestones: room.milestones.filter((m) => m.id !== ms.id),
                          })
                        }
                        aria-label="Delete milestone"
                        className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleAddMilestone}
                className={`pt-3 border-t ${t.borderColor} space-y-2.5`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="Milestone title (e.g. Halfway Heroes!)"
                    className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  />
                  <input
                    type="text"
                    value={msBadge}
                    onChange={(e) => setMsBadge(e.target.value)}
                    placeholder="Reward badge name"
                    className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={msScope}
                    onChange={(e) => setMsScope(e.target.value as MilestoneScope)}
                    className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  >
                    <option value="trip">Scope: Entire Trip</option>
                    <option value="daily">Scope: Repeats Daily (Every Day)</option>
                    <option value="day">Scope: Specific Day</option>
                  </select>
                  {msScope === 'day' && (
                    <select
                      value={Math.min(totalDays, msDayNumber)}
                      onChange={(e) => setMsDayNumber(Number(e.target.value) || 1)}
                      className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                    >
                      {Array.from({ length: totalDays }, (_, idx) => idx + 1).map((d) => {
                        const dt = getDayDate(room, d);
                        return (
                          <option key={d} value={d}>
                            Day {d}{dt ? ` · ${formatTripDateCompact(dt)}` : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={msTrigger}
                    onChange={(e) =>
                      setMsTrigger(e.target.value as MilestoneTriggerType)
                    }
                    className={`min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  >
                    <option value="distance_percent">Distance % Complete</option>
                    <option value="miles_traveled">Miles Traveled</option>
                    <option value="minutes_remaining">Minutes Remaining</option>
                  </select>
                  <input
                    type="number"
                    value={msThreshold}
                    onChange={(e) => setMsThreshold(e.target.value)}
                    placeholder="Threshold"
                    className={`min-h-[44px] px-3 rounded-xl text-sm font-mono-tabular ${inputOnCardCls}`}
                  />
                  <button
                    type="submit"
                    className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Milestone</span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* TAB 4: TRIP SETTINGS, THEMES, BINGO & OFFLINE */}
        {activeTab === 'trip' && (
          <div className="space-y-6">
            <section className={`${cardCls} p-5 space-y-4`}>
              <h2 className="font-display text-lg font-bold">Trip Details &amp; Access PINs</h2>

              <div className={`${mutedBoxCls} p-3.5 flex flex-wrap items-center justify-between gap-3`}>
                <div className="space-y-0.5">
                  <div className={`text-xs font-semibold ${t.textSecondary} flex items-center gap-1.5`}>
                    <KeyRound className={`w-3.5 h-3.5 ${t.accentText}`} />
                    <span>Share With Kids (No Google Login Required)</span>
                  </div>
                  <div className={`text-sm font-mono-tabular font-bold ${t.textPrimary}`}>
                    Trip Code: {room.roomCode} · Kid Trip PIN: {room.kidAccessPin || '0000'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`text-xs ${t.textSecondary} mr-1`}>
                    {room.ownerUids?.length || 0} claimed Google account
                    {(room.ownerUids?.length || 0) === 1 ? '' : 's'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void triggerNativeShare('parent', 'modal')}
                    className={`min-h-[38px] px-3 rounded-xl ${accentBtnCls} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Share Management</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void triggerNativeShare('tablet', 'modal')}
                    className={`min-h-[38px] px-3 rounded-xl ${secondaryOnMutedBtnCls} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
                  >
                    <Tablet className={`w-3.5 h-3.5 ${t.accentText} shrink-0`} />
                    <span>Share Trip View</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                    Trip Title
                  </label>
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onBlur={() => {
                      const trimmed = titleDraft.trim();
                      if (trimmed && trimmed !== room.title) {
                        void runUpdateRoom({ title: trimmed });
                      } else if (!trimmed) {
                        setTitleDraft(room.title);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        (e.currentTarget as HTMLInputElement).blur();
                      }
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                    Trip Length (Days)
                  </label>
                  <select
                    value={totalDays}
                    onChange={(e) => {
                      const nextDays = Math.max(1, Math.min(14, Number(e.target.value) || 1));
                      const clampedDay = Math.min(currentDay, nextDays);
                      const clampedStops = room.stops.map((s) => ({
                        ...s,
                        dayNumber: Math.min(nextDays, Math.max(1, s.dayNumber || 1)),
                      }));
                      const nextDates = resolveNormalizedDates({
                        tripDate: room.tripDate,
                        dayDates: sanitizeDayDates(room.dayDates, nextDays, room.tripDate),
                        totalDays: nextDays,
                      });
                      void runUpdateRoom(
                        {
                          totalDays: nextDays,
                          currentDay: clampedDay,
                          stops: clampedStops,
                          tripDate: nextDates.tripDate || '',
                          dayDates: nextDates.dayDates,
                        },
                        nextDays === 1 ? 'Single-day trip enabled' : `Set trip to ${nextDays} days`
                      );
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm ${inputOnCardCls}`}
                  >
                    <option value={1}>1 Day (Single-Day Trip)</option>
                    {[2, 3, 4, 5, 6, 7, 10, 14].map((n) => (
                      <option key={n} value={n}>
                        {n} Days (Multi-Day Trip)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Trip Date / Per-Day Non-Consecutive Dates */}
              {totalDays === 1 ? (
                <div className={`${mutedBoxCls} p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}>
                  <div>
                    <div className={`text-xs font-semibold ${t.textPrimary} flex items-center gap-1.5`}>
                      <CalendarDays className={`w-3.5 h-3.5 ${t.accentText}`} />
                      <span>Trip Date</span>
                    </div>
                    <p className={`text-[11px] ${t.textSecondary}`}>
                      Used to sort trips chronologically in My Trips.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={sanitizeTripDate(room.tripDate) || ''}
                      onChange={(e) => {
                        const val = sanitizeTripDate(e.target.value);
                        void runUpdateRoom(
                          {
                            tripDate: val || '',
                            dayDates: val ? { '1': val } : {},
                          },
                          val ? 'Updated trip date' : 'Cleared trip date'
                        );
                      }}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold ${inputOnMutedCls}`}
                    />
                    {sanitizeTripDate(room.tripDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          void runUpdateRoom(
                            { tripDate: '', dayDates: {} },
                            'Cleared trip date'
                          );
                        }}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold ${secondaryOnMutedBtnCls} cursor-pointer`}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`${mutedBoxCls} p-3.5 space-y-2.5`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className={`text-xs font-semibold ${t.textPrimary} flex items-center gap-1.5`}>
                        <CalendarDays className={`w-3.5 h-3.5 ${t.accentText}`} />
                        <span>Dates for Each Day ({totalDays} Days)</span>
                      </div>
                      <p className={`text-[11px] ${t.textSecondary}`}>
                        Each day can have any date — they do not need to be consecutive.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const anchor =
                          getDayDate(room, 1) ||
                          sanitizeTripDate(room.tripDate) ||
                          getTodayIsoDate();
                        const filled = fillConsecutiveDayDates(anchor, totalDays);
                        void runUpdateRoom(
                          {
                            tripDate: filled['1'] || anchor,
                            dayDates: filled,
                          },
                          'Auto-filled consecutive day dates'
                        );
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${secondaryOnMutedBtnCls} cursor-pointer`}
                    >
                      Auto-fill consecutive
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {Array.from({ length: totalDays }, (_, idx) => idx + 1).map((dayNum) => {
                      const key = String(dayNum);
                      const val = getDayDate(room, dayNum) || '';
                      return (
                        <div
                          key={dayNum}
                          className={`flex items-center gap-2 rounded-xl border ${t.borderColor} ${t.surfaceBg} px-2.5 py-1.5`}
                        >
                          <span className={`text-xs font-bold ${t.accentText} shrink-0 min-w-[44px]`}>
                            Day {dayNum}
                          </span>
                          <input
                            type="date"
                            value={val}
                            onChange={(e) => {
                              const nextVal = sanitizeTripDate(e.target.value);
                              const nextMap = sanitizeDayDates(
                                room.dayDates,
                                totalDays,
                                room.tripDate
                              );
                              if (nextVal) {
                                nextMap[key] = nextVal;
                              } else {
                                delete nextMap[key];
                              }
                              const resolved = resolveNormalizedDates({
                                tripDate: dayNum === 1 ? nextVal : room.tripDate,
                                dayDates: nextMap,
                                totalDays,
                              });
                              void runUpdateRoom(
                                {
                                  tripDate: resolved.tripDate || '',
                                  dayDates: resolved.dayDates,
                                },
                                nextVal
                                  ? `Set Day ${dayNum} date`
                                  : `Cleared Day ${dayNum} date`
                              );
                            }}
                            aria-label={`Day ${dayNum} date`}
                            className={`flex-1 min-w-0 min-h-[34px] text-xs bg-transparent ${t.textPrimary} focus:outline-none`}
                          />
                          {val && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextMap = sanitizeDayDates(
                                  room.dayDates,
                                  totalDays,
                                  room.tripDate
                                );
                                delete nextMap[key];
                                const resolved = resolveNormalizedDates({
                                  tripDate: dayNum === 1 ? '' : room.tripDate,
                                  dayDates: nextMap,
                                  totalDays,
                                });
                                void runUpdateRoom(
                                  {
                                    tripDate: resolved.tripDate || '',
                                    dayDates: resolved.dayDates,
                                  },
                                  `Cleared Day ${dayNum} date`
                                );
                              }}
                              aria-label={`Clear Day ${dayNum} date`}
                              className={`p-1 ${t.textSecondary} hover:text-rose-500 cursor-pointer shrink-0`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isClaimedByCurrentUser && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newParentPinInput.trim().length < 4) {
                      showNotice('Management PIN must be at least 4 characters');
                      return;
                    }
                    void runUpdateRoom(
                      {},
                      'Updated Management PIN!',
                      { newParentPin: newParentPinInput.trim() }
                    ).then((ok) => {
                      if (ok) setNewParentPinInput('');
                    });
                  }}
                  className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end"
                >
                  <div className="flex-1">
                    <label className={`block text-xs font-semibold ${t.textSecondary} mb-1`}>
                      Change Management PIN (Separate from Kid Trip PIN)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newParentPinInput}
                      onChange={(e) => setNewParentPinInput(e.target.value)}
                      placeholder="New 4+ digit Management PIN"
                      className={`w-full min-h-[42px] px-3 rounded-xl font-mono-tabular text-sm ${inputOnCardCls}`}
                    />
                  </div>
                  <button
                    type="submit"
                    className={`min-h-[42px] px-4 rounded-xl ${accentBtnCls} text-xs font-semibold cursor-pointer whitespace-nowrap`}
                  >
                    Update Management PIN
                  </button>
                </form>
              )}

              <div>
                <label className={`block text-xs font-semibold ${t.textSecondary} mb-2`}>
                  Default Map Car Icon (kids can also customize in Trip view)
                </label>
                <VehicleIconPicker
                  theme={room.theme}
                  value={room.vehicleIcon}
                  themedStyle
                  onChange={(vehicleIcon) => {
                    void runUpdateRoom({ vehicleIcon }, 'Updated default map car icon');
                  }}
                />
              </div>

              <div>
                <label className={`block text-xs font-semibold ${t.textSecondary} mb-2`}>
                  Trip Visual Theme (Trip &amp; Management Views)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {THEME_LIST.map((themeOpt) => {
                    const selected = room.theme === themeOpt.id;
                    return (
                      <button
                        key={themeOpt.id}
                        type="button"
                        onClick={() =>
                          void runUpdateRoom({ theme: themeOpt.id as ThemeId })
                        }
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-all ${
                          selected
                            ? `border-2 ring-2 ${t.accentRing} ${t.surfaceMutedBg} ${t.accentText}`
                            : `${t.borderColor} ${t.surfaceMutedBg} ${t.textSecondary} opacity-85 hover:opacity-100`
                        }`}
                      >
                        {themeOpt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Export PDF, Export JSON & Import JSON */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div>
                <h2 className="font-display text-lg font-bold">
                  Printable PDF Kit, Export &amp; Import
                </h2>
                <p className={`text-xs ${t.textSecondary} leading-relaxed mt-0.5`}>
                  Download a kid-friendly printable PDF with the route map, cut-out moveable cars, stories, and picture bingo for car rides without a tablet—or back up &amp; share this trip as JSON.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={pdfExporting}
                  onClick={() => {
                    setPdfExporting(true);
                    void exportTripToPdf(room)
                      .then(() => showNotice('Downloaded Printable PDF Activity Pack!'))
                      .catch(() => showNotice('Could not generate PDF'))
                      .finally(() => setPdfExporting(false));
                  }}
                  className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60`}
                >
                  <Printer className="w-4 h-4" />
                  <span>
                    {pdfExporting
                      ? 'Building Printable PDF...'
                      : 'Export Printable PDF (Map + Car Cutout)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    exportTripToJsonFile(room);
                    showNotice('Exported trip JSON file');
                  }}
                  className={`min-h-[44px] px-4 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-2 cursor-pointer`}
                >
                  <FileDown className="w-4 h-4" />
                  <span>Export Trip (.json)</span>
                </button>

                <label
                  className={`min-h-[44px] px-4 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-2 cursor-pointer`}
                >
                  <Upload className="w-4 h-4" />
                  <span>Import Trip (.json)</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setImportError(null);
                      try {
                        const text = await file.text();
                        const imported = parseImportedTripJson(text, {
                          resetProgress: importResetProgress,
                        });
                        await onUpdateRoom({
                          title: imported.title,
                          theme: imported.theme,
                          vehicleIcon: imported.vehicleIcon,
                          totalDays: imported.totalDays,
                          currentDay: imported.currentDay,
                          trackingMode: imported.trackingMode,
                          currentPosition: imported.currentPosition,
                          routeSummary: imported.routeSummary,
                          stops: imported.stops,
                          family: imported.family,
                          milestones: imported.milestones,
                          snacks: imported.snacks,
                          dj: imported.dj,
                          bingo: imported.bingo,
                        });
                        showNotice(`Imported "${imported.title}" into trip ${room.roomCode}!`);
                      } catch (err) {
                        setImportError(
                          formatFirestoreErrorForUser(err, 'Failed to import trip JSON.')
                        );
                      } finally {
                        e.target.value = '';
                      }
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <label className={`flex items-center gap-2 text-xs ${t.textSecondary} cursor-pointer`}>
                <input
                  type="checkbox"
                  checked={importResetProgress}
                  onChange={(e) => setImportResetProgress(e.target.checked)}
                  style={{ accentColor: t.accentHex }}
                  className="rounded"
                />
                <span>When importing a file, reset milestones, snacks, and trip progress to Start</span>
              </label>

              {importError && (
                <p className={`text-xs font-semibold ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                  {importError}
                </p>
              )}
            </section>

            {/* Cloud Account Claiming, Family Memory & Copy From Past Trips */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Cloud className={`w-5 h-5 ${t.accentText}`} />
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      Cloud Account Claim &amp; Copy From Past Trips
                    </h2>
                    <p className={`text-xs ${t.textSecondary}`}>
                      Trips save automatically to the cloud. Claim this trip to your Google account so you can reopen it anytime, remember your family, or copy snacks &amp; bingo.
                    </p>
                  </div>
                </div>
                {!account.isSignedIn && (
                  <GoogleSignInButton
                    onClick={() => void account.signIn()}
                    disabled={account.signingIn || !isOnline}
                    label="Sign in with Google"
                  />
                )}
              </div>

              {account.isSignedIn && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {isClaimedByCurrentUser ? (
                      <div className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold flex items-center gap-2 ${completedBoxCls}`}>
                        <BookmarkCheck className="w-4 h-4" />
                        <span>Claimed on {account.user?.email}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={claimingTrip || !isOnline}
                        onClick={() => void handleClaimThisTrip()}
                        className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60`}
                      >
                        <BookmarkCheck className="w-4 h-4" />
                        <span>
                          {claimingTrip
                            ? 'Claiming Trip...'
                            : 'Claim This Trip to My Account'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void account
                          .saveRememberedFamily(room.family, room.theme)
                          .then((saved) => {
                            if (saved) showNotice('Saved remembered family to your profile!');
                          });
                      }}
                      className={`min-h-[44px] px-4 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-2 cursor-pointer`}
                    >
                      <Users className="w-4 h-4" />
                      <span>Save Family Profile</span>
                    </button>
                  </div>
                  {claimPromptError && !showClaimSuggestion && (
                    <p className={`text-xs font-semibold ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                      {claimPromptError}
                    </p>
                  )}

                  {account.claimedTrips.length > 0 && (
                    <div className={`${mutedBoxCls} p-3.5 space-y-2.5`}>
                      <div className={`text-xs font-semibold ${t.textPrimary} flex items-center gap-1.5`}>
                        <Copy className={`w-3.5 h-3.5 ${t.accentText}`} />
                        <span>Copy Data From Another Claimed Cloud Trip</span>
                      </div>
                      <select
                        value={copySourceTripId}
                        onChange={(e) => setCopySourceTripId(e.target.value)}
                        className={`w-full min-h-[42px] px-3 rounded-xl text-xs ${inputOnMutedCls}`}
                      >
                        <option value="">Select a saved cloud trip...</option>
                        {account.claimedTrips.map((rec) => {
                          const plateCount = getAllFoundPlatesOnTrip(rec.room).length;
                          return (
                            <option key={rec.tripId} value={rec.tripId}>
                              {rec.room.title} (Trip {rec.room.roomCode} ·{' '}
                              {rec.room.snacks.length} snacks ·{' '}
                              {rec.room.bingo.items.length} bingo · {plateCount} plates)
                            </option>
                          );
                        })}
                      </select>

                      {(() => {
                        const selected = account.claimedTrips.find(
                          (rec) => rec.tripId === copySourceTripId
                        );
                        if (!selected) return null;
                        const src = selected.room;
                        const srcPlates = getAllFoundPlatesOnTrip(src);
                        return (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                const copiedSnacks = src.snacks.map((s, idx) => ({
                                  ...s,
                                  id: `snk-cp-${idx}-${Date.now()}`,
                                  status: 'locked' as const,
                                  revealedAt: undefined,
                                }));
                                void runUpdateRoom(
                                  { snacks: copiedSnacks },
                                  `Copied ${copiedSnacks.length} mystery snacks from "${src.title}"`
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                            >
                              Copy Snacks ({src.snacks.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copiedBingo = src.bingo.items.map((b, idx) => ({
                                  ...b,
                                  id: `b-cp-${idx}-${Date.now()}`,
                                  spotted: false,
                                }));
                                void runUpdateRoom(
                                  {
                                    bingo: {
                                      ...room.bingo,
                                      items: copiedBingo,
                                    },
                                  },
                                  `Copied ${copiedBingo.length} Picture Bingo items from "${src.title}"`
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                            >
                              Copy Picture Bingo ({src.bingo.items.length})
                            </button>
                            <button
                              type="button"
                              disabled={srcPlates.length === 0}
                              onClick={() => {
                                const mergedBase = Array.from(
                                  new Set([
                                    ...(room.licensePlates?.spottedStates || []),
                                    ...srcPlates,
                                  ])
                                ).slice(0, 60);
                                const updatedProfiles = (room.deviceProfiles || []).map((p) => ({
                                  ...p,
                                  spottedPlates: Array.from(
                                    new Set([...(p.spottedPlates || []), ...srcPlates])
                                  ).slice(0, 60),
                                }));
                                void runUpdateRoom(
                                  {
                                    licensePlates: { spottedStates: mergedBase },
                                    deviceProfiles: updatedProfiles,
                                  },
                                  `Copied ${srcPlates.length} found license plates from "${src.title}"`
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer disabled:opacity-50`}
                            >
                              Copy License Plates ({srcPlates.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copiedMilestones = src.milestones.map((m, idx) => ({
                                  ...m,
                                  id: `ms-cp-${idx}-${Date.now()}`,
                                  completedDays: [],
                                  celebratedDays: [],
                                  overriddenDays: [],
                                  unlocked: false,
                                  unlockedAt: undefined,
                                  celebratedByKid: false,
                                  manuallyOverridden: false,
                                }));
                                void runUpdateRoom(
                                  { milestones: copiedMilestones },
                                  `Copied ${copiedMilestones.length} milestones from "${src.title}"`
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                            >
                              Copy Milestones ({src.milestones.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copiedFamily = src.family.map((f, idx) => ({
                                  ...f,
                                  id: `fam-cp-${idx}-${Date.now()}`,
                                }));
                                if (copiedFamily.length === 0) return;
                                void runUpdateRoom(
                                  {
                                    family: copiedFamily,
                                    dj: {
                                      ...room.dj,
                                      activeDjId: copiedFamily[0].id,
                                    },
                                  },
                                  `Copied family members from "${src.title}"`
                                );
                              }}
                              className={`min-h-[38px] px-3 rounded-lg ${secondaryOnMutedBtnCls} text-xs font-semibold cursor-pointer`}
                            >
                              Copy Family ({src.family.length})
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Offline Pre-Download */}
            <section className={`${cardCls} p-5 space-y-3`}>
              <h2 className="font-display text-lg font-bold">
                Offline Mode &amp; App Install
              </h2>
              <p className={`text-xs ${t.textSecondary} leading-relaxed`}>
                Save the complete route, stops, stories, trivia, and games locally before entering areas without cellular reception.
              </p>
              {offlineBundle && (
                <div className={`text-xs font-mono-tabular font-semibold ${t.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  Cached locally ({formatBytes(offlineBundle.bundleSizeBytes)}) · Updated{' '}
                  {new Date(offlineBundle.downloadedAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void onDownloadOffline();
                    showNotice('Trip saved for offline use');
                  }}
                  className={`min-h-[44px] px-4 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center gap-2 cursor-pointer`}
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>{offlineBundle ? 'Update Offline Copy' : 'Download Trip Offline'}</span>
                </button>
                <PWAInstallButton className={secondaryBtnCls} />
              </div>
            </section>

            {/* Add & Manage Picture Bingo Items */}
            <section className={`${cardCls} p-5 space-y-4`}>
              <div>
                <h2 className="font-display text-lg font-bold">
                  Picture Road Trip Bingo ({room.bingo.items.length})
                </h2>
                <p className={`text-xs ${t.textSecondary}`}>
                  Every item displays a clear picture in Trip view so younger kids who can&apos;t read yet can play right away.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!bingoItemLabel.trim()) return;
                  if (room.bingo.items.length >= 36) {
                    showNotice('Bingo board supports up to 36 items.', 'error');
                    return;
                  }
                  const nextItems = [
                    ...room.bingo.items,
                    {
                      id: `b-${Date.now()}`,
                      label: bingoItemLabel.trim(),
                      category: 'fun' as const,
                      imageKey: bingoImageKey,
                      spotted: false,
                    },
                  ];
                  void runUpdateRoom(
                    {
                      bingo: { ...room.bingo, items: nextItems },
                    },
                    'Added picture Bingo item'
                  ).then((ok) => {
                    if (ok) setBingoItemLabel('');
                  });
                }}
                className="space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={bingoItemLabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBingoItemLabel(val);
                      if (val.trim().length > 2) {
                        setBingoImageKey(
                          inferBingoImageKey({ label: val, category: 'fun' })
                        );
                      }
                    }}
                    placeholder="Add custom item (e.g. Fire Truck, Rainbow, Tractor)..."
                    className={`flex-1 min-h-[46px] px-3.5 rounded-xl text-base sm:text-sm ${inputOnCardCls}`}
                  />
                  <button
                    type="submit"
                    className={`min-h-[46px] px-4 rounded-xl ${accentBtnCls} text-sm font-semibold cursor-pointer whitespace-nowrap`}
                  >
                    Add Picture
                  </button>
                </div>

                <div>
                  <div className={`text-xs font-semibold ${t.textSecondary} mb-1.5`}>
                    Choose Picture for Item
                  </div>
                  <div className={`grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5 max-h-48 overflow-y-auto p-1.5 ${mutedBoxCls}`}>
                    {BINGO_PICTURES.map((pic) => {
                      const selected = bingoImageKey === pic.key;
                      return (
                        <button
                          key={pic.key}
                          type="button"
                          onClick={() => setBingoImageKey(pic.key)}
                          title={pic.title}
                          className={`p-1 rounded-lg border flex flex-col items-center gap-1 cursor-pointer transition-all min-h-[64px] ${
                            selected
                              ? `border-2 ring-2 ${t.accentRing} ${t.surfaceBg} shadow-xs`
                              : `border-transparent hover:opacity-85`
                          }`}
                        >
                          <BingoPicture imageKey={pic.key} className="w-full h-9 rounded-sm overflow-hidden" />
                          <div className="min-h-[22px] w-full flex items-center justify-center">
                            <AutoScaleBingoLabel
                              text={pic.title}
                              maxFontSize={10.5}
                              minFontSize={7}
                              maxLines={2}
                              lineHeight={1.1}
                              className={`font-medium ${t.textPrimary}`}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </form>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                {room.bingo.items.map((item) => (
                  <div
                    key={item.id}
                    className={`${mutedBoxCls} p-2 flex items-center gap-2`}
                  >
                    <BingoPicture
                      imageKey={inferBingoImageKey(item)}
                      className="w-12 h-9 shrink-0 rounded-md overflow-hidden"
                    />
                    <div className="flex-1 min-w-0">
                      <AutoScaleBingoLabel
                        text={item.label}
                        maxFontSize={12}
                        minFontSize={7.5}
                        maxLines={2}
                        lineHeight={1.15}
                        align="left"
                        className={`font-semibold ${t.textPrimary}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (room.bingo.items.length <= 4) {
                          showNotice('Keep at least 4 Bingo pictures');
                          return;
                        }
                        void runUpdateRoom({
                          bingo: {
                            ...room.bingo,
                            items: room.bingo.items.filter((b) => b.id !== item.id),
                          },
                        });
                      }}
                      aria-label={`Remove ${item.label}`}
                      className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                        t.isDark ? 'text-rose-400 hover:bg-rose-500/15' : 'text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* US License Plate Hunt Progress, Copy & Reset */}
            {(() => {
              const allFoundPlates = getAllFoundPlatesOnTrip(room);
              const profiles = room.deviceProfiles || [];
              const otherClaimedTrips = account.claimedTrips.filter(
                (rec) => rec.tripId !== (tripId || room.tripId) && rec.room.roomCode !== room.roomCode
              );
              const selectedCopyPlateTrip = otherClaimedTrips.find(
                (rec) => rec.tripId === copyPlatesSourceTripId
              );
              const selectedCopyPlates = selectedCopyPlateTrip
                ? getAllFoundPlatesOnTrip(selectedCopyPlateTrip.room)
                : [];

              return (
                <section className={`rounded-3xl ${t.surfaceBg} border ${t.borderColor} p-5 shadow-xs space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold flex items-center gap-2">
                        <Car className={`w-5 h-5 ${t.accentText}`} />
                        <span>
                          US License Plate Hunt ({allFoundPlates.length} / {US_LICENSE_PLATES.length})
                        </span>
                      </h2>
                      <p className={`text-xs ${t.textSecondary} mt-0.5`}>
                        Kids can tap any of the 51 state plates (50 states + D.C.) on their device profile, or you can copy plates found on another trip.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={allFoundPlates.length === 0}
                      onClick={() => {
                        void runUpdateRoom(
                          {
                            licensePlates: { spottedStates: [] },
                            deviceProfiles: profiles.map((p) => ({
                              ...p,
                              spottedPlates: [],
                            })),
                          },
                          'Reset US License Plate Hunt across all profiles'
                        );
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl ${secondaryBtnCls} text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset License Plates</span>
                    </button>
                  </div>

                  {account.isSignedIn && otherClaimedTrips.length > 0 && (
                    <div className={`${mutedBoxCls} p-3.5 space-y-2`}>
                      <div className={`text-xs font-semibold ${t.textPrimary} flex items-center gap-1.5`}>
                        <Copy className={`w-3.5 h-3.5 ${t.accentText}`} />
                        <span>Copy Found License Plates From Another Trip</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={copyPlatesSourceTripId}
                          onChange={(e) => setCopyPlatesSourceTripId(e.target.value)}
                          className={`flex-1 min-h-[42px] px-3 rounded-xl text-xs ${inputOnMutedCls}`}
                        >
                          <option value="">Choose a past/claimed trip...</option>
                          {otherClaimedTrips.map((rec) => {
                            const count = getAllFoundPlatesOnTrip(rec.room).length;
                            return (
                              <option key={rec.tripId} value={rec.tripId}>
                                {rec.room.title} (Trip {rec.room.roomCode} · {count} plates found)
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedCopyPlateTrip || selectedCopyPlates.length === 0}
                          onClick={() => {
                            if (!selectedCopyPlateTrip) return;
                            const mergedBase = Array.from(
                              new Set([
                                ...(room.licensePlates?.spottedStates || []),
                                ...selectedCopyPlates,
                              ])
                            ).slice(0, 60);
                            const updatedProfiles = profiles.map((p) => ({
                              ...p,
                              spottedPlates: Array.from(
                                new Set([...(p.spottedPlates || []), ...selectedCopyPlates])
                              ).slice(0, 60),
                            }));
                            void runUpdateRoom(
                              {
                                licensePlates: { spottedStates: mergedBase },
                                deviceProfiles: updatedProfiles,
                              },
                              `Copied ${selectedCopyPlates.length} found license plates from "${selectedCopyPlateTrip.room.title}"`
                            );
                          }}
                          className={`min-h-[42px] px-4 rounded-xl ${accentBtnCls} text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>
                            Copy Plates{selectedCopyPlateTrip ? ` (${selectedCopyPlates.length})` : ''}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {profiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {profiles.map((p) => (
                        <span
                          key={p.id}
                          className={`px-2.5 py-1 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} text-xs font-semibold`}
                        >
                          {p.name}: <span className="font-mono-tabular">{p.spottedPlates.length}</span> plates
                        </span>
                      ))}
                    </div>
                  )}

                  {allFoundPlates.length === 0 ? (
                    <div className={`rounded-2xl border border-dashed ${t.borderColor} ${t.surfaceMutedBg} p-4 text-xs ${t.textSecondary}`}>
                      No state plates spotted yet — kids can tap plates in the Plates tab!
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {allFoundPlates.map((code) => {
                        const plateInfo = US_LICENSE_PLATES.find((p) => p.code === code);
                        return (
                          <span
                            key={code}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                              t.isDark
                                ? 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                                : 'bg-sky-50 border-sky-200 text-sky-900'
                            }`}
                          >
                            <span className="font-mono-tabular font-bold">{code}</span>
                            {plateInfo && (
                              <span className={t.isDark ? 'text-sky-300' : 'text-sky-700'}>
                                · {plateInfo.name}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })()}
          </div>
        )}
      </main>

      {/* Share Trip Link Modal (Parent & Kid Links) */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setShowShareModal(false)}
        >
          <div
            className={`w-full max-w-md rounded-3xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} p-6 shadow-2xl space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl ${t.surfaceMutedBg} ${t.accentText} flex items-center justify-center shrink-0`}
                >
                  <Share2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold truncate">
                    Share Trip
                  </h3>
                  <p className={`text-xs ${t.textSecondary} truncate`}>
                    Trip {room.roomCode} · {room.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                aria-label="Close share dialog"
                className={`min-h-[40px] min-w-[40px] rounded-xl ${secondaryBtnCls} flex items-center justify-center shrink-0 cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Parent vs Kids Link Selector */}
            <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg}`}>
              <button
                type="button"
                onClick={() => {
                  setShareAudience('parent');
                  setShareCopied(false);
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  shareAudience === 'parent'
                    ? accentBtnCls
                    : `${t.textSecondary} hover:opacity-90`
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Management View</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareAudience('tablet');
                  setShareCopied(false);
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  shareAudience === 'tablet'
                    ? accentBtnCls
                    : `${t.textSecondary} hover:opacity-90`
                }`}
              >
                <Tablet className="w-3.5 h-3.5 shrink-0" />
                <span>Trip View</span>
              </button>
            </div>

            <p className={`text-xs ${t.textSecondary} leading-relaxed`}>
              {shareAudience === 'tablet'
                ? `Opens the live Trip View directly for this trip—no Management PIN or Google login needed (Trip ${room.roomCode}, Kid PIN ${room.kidAccessPin || '0000'}).`
                : 'Opens the PIN-protected Management View so another parent can co-manage the trip or claim it to their own My Trips list. Share your Management PIN separately.'}
            </p>

            {supportsNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShareLink()}
                className={`w-full min-h-[46px] px-4 rounded-xl ${accentBtnCls} text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs`}
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>
                  {shareAudience === 'tablet'
                    ? 'Share Trip View Link via Device Menu'
                    : 'Share Management Link via Device Menu'}
                </span>
              </button>
            )}

            <div className="space-y-2">
              <label className={`block text-xs font-semibold ${t.textSecondary}`}>
                {shareAudience === 'tablet'
                  ? 'Trip View Link'
                  : 'Management View Link'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={shareUrlInputRef}
                  type="text"
                  readOnly
                  value={activeShareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className={`flex-1 min-w-0 min-h-[44px] px-3 rounded-xl font-mono-tabular text-xs ${inputOnCardCls}`}
                />
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className={`min-h-[44px] px-3.5 rounded-xl ${
                    supportsNativeShare ? secondaryBtnCls : accentBtnCls
                  } text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
                >
                  {shareCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {shareQrDataUrl && (
              <div className={`${mutedBoxCls} p-4 flex flex-col items-center text-center gap-2.5`}>
                <div className="inline-block p-2.5 bg-white rounded-2xl shadow-xs">
                  <img
                    src={shareQrDataUrl}
                    alt={
                      shareAudience === 'tablet'
                        ? 'QR code to open Trip View'
                        : 'QR code to open Management View'
                    }
                    className="w-36 h-36"
                  />
                </div>
                <div className={`text-[11px] ${t.textSecondary}`}>
                  {shareAudience === 'tablet'
                    ? 'Or scan this QR code on a kid’s tablet or phone to jump straight into Trip View.'
                    : 'Or have a co-manager scan this QR code with their phone camera.'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile-First Thumb-Zone Bottom Tab Bar */}
      <nav
        aria-label="Management view sections"
        className={`fixed bottom-0 left-0 right-0 z-30 ${t.surfaceBg} backdrop-blur-md border-t ${t.borderColor} px-2 pt-1.5 pb-safe`}
      >
        <div className="max-w-4xl mx-auto grid grid-cols-4 gap-1">
          {(
            [
              { id: 'route', label: 'Route & GPS', icon: Compass },
              { id: 'family', label: 'Family & DJ', icon: Disc3 },
              { id: 'rewards', label: 'Snacks & Goals', icon: Trophy },
              { id: 'trip', label: 'Trip & Offline', icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? `${t.surfaceMutedBg} ${t.accentText} ring-1 ${t.accentRing}`
                    : `${t.textSecondary} hover:opacity-85`
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
