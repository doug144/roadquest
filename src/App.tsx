import { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { Compass, RefreshCw } from 'lucide-react';
import type { DrawerTab } from './components/ActivitiesDrawer';
import { ConfirmModal } from './components/ConfirmModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentControlPanel } from './components/ParentControlPanel';
import { RoomGateway } from './components/RoomGateway';
import { TabletDashboard } from './components/TabletDashboard';
import { useTripRoom, type TripSessionTarget } from './lib/api';
import { THEMES } from './data/themes';
import { SAMPLE_DINO_CODE, SAMPLE_DINO_KID_PIN } from './lib/firestoreTrips';
import {
  GOOGLE_MAPS_LANGUAGE,
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_REGION,
} from './lib/googleMaps';
import { useOnlineStatus } from './lib/offline';
import {
  clearActiveTripSession,
  listConnectedTrips,
  loadActiveTripSession,
  removeConnectedTrip,
  saveActiveTripSession,
  saveConnectedTrip,
  type SavedConnectedTrip,
} from './lib/sessionPersistence';
import { useRoadQuestAccount } from './lib/useRoadQuestAccount';
import type { LatLngPoint } from './types/trip';

type ViewMode = 'gateway' | 'tablet' | 'parent';

interface AppHistoryState {
  rqNav: true;
  mode: ViewMode;
  target: TripSessionTarget | null;
  gatewaySurface: 'landing' | 'app';
  gatewayShowCreate: boolean;
  tabletTab: DrawerTab | null;
  tabletStopId: string | null;
  tabletQrOpen: boolean;
}

function readInitialState(): {
  mode: ViewMode;
  target: TripSessionTarget | null;
  fromSavedSession: boolean;
} {
  if (typeof window === 'undefined') {
    return { mode: 'gateway', target: null, fromSavedSession: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTrip = params.get('trip')?.trim() || null;
  const rawRoom = params.get('room')?.trim().toUpperCase() || null;
  const rawPin = params.get('pin')?.trim() || null;
  const rawMode = params.get('mode');

  if (rawTrip || rawRoom) {
    const effectivePin =
      rawPin || (rawRoom === SAMPLE_DINO_CODE ? SAMPLE_DINO_KID_PIN : null);
    const mode: ViewMode = rawMode === 'parent' ? 'parent' : 'tablet';
    return {
      mode,
      target: {
        tripId: rawTrip,
        roomCode: rawRoom,
        kidPin: effectivePin,
      },
      fromSavedSession: false,
    };
  }

  const savedSession = loadActiveTripSession();
  if (savedSession && (savedSession.roomCode || savedSession.tripId)) {
    return {
      mode: savedSession.mode,
      target: {
        tripId: savedSession.tripId || null,
        roomCode: savedSession.roomCode || null,
        kidPin: savedSession.kidPin || null,
      },
      fromSavedSession: true,
    };
  }

  return { mode: 'gateway', target: null, fromSavedSession: false };
}

function buildAppUrl(nextMode: ViewMode, nextTarget: TripSessionTarget | null): string {
  if (typeof window === 'undefined') return '/';
  const url = new URL(window.location.href);
  url.searchParams.delete('mode');
  url.searchParams.delete('room');
  url.searchParams.delete('pin');
  url.searchParams.delete('trip');

  if (nextMode !== 'gateway' && nextTarget) {
    url.searchParams.set('mode', nextMode);
    if (nextTarget.roomCode) {
      url.searchParams.set('room', nextTarget.roomCode.toUpperCase());
    }
    if (nextTarget.kidPin) {
      url.searchParams.set('pin', nextTarget.kidPin);
    } else if (nextTarget.tripId) {
      url.searchParams.set('trip', nextTarget.tripId);
    }
  }
  return url.toString();
}

function getStoredParentToken(keyId: string | null): string | null {
  if (!keyId || typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(`roadquest:parent-token:${keyId}`);
  } catch {
    return null;
  }
}

function saveStoredParentToken(keyId: string, token: string | null) {
  if (typeof window === 'undefined') return;
  const key = `roadquest:parent-token:${keyId}`;
  try {
    if (token) {
      sessionStorage.setItem(key, token);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function RoadQuestShell() {
  const [initialBoot] = useState(() => readInitialState());
  const [mode, setMode] = useState<ViewMode>(initialBoot.mode);
  const [target, setTarget] = useState<TripSessionTarget | null>(initialBoot.target);
  const [gatewaySurface, setGatewaySurface] = useState<'landing' | 'app'>('landing');
  const [gatewayShowCreate, setGatewayShowCreate] = useState(false);
  const [tabletTab, setTabletTab] = useState<DrawerTab | null>(null);
  const [tabletStopId, setTabletStopId] = useState<string | null>(null);
  const [tabletQrOpen, setTabletQrOpen] = useState(false);
  const [connectedTrips, setConnectedTrips] = useState<SavedConnectedTrip[]>(() =>
    listConnectedTrips()
  );

  const [parentToken, setParentToken] = useState<string | null>(() =>
    getStoredParentToken(initialBoot.target?.tripId || initialBoot.target?.roomCode || null)
  );
  const [apiKey, setApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || ''
  );
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(false);
  const [warmTabletKey, setWarmTabletKey] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const account = useRoadQuestAccount();

  const navStateRef = useRef<AppHistoryState>({
    rqNav: true,
    mode: initialBoot.mode,
    target: initialBoot.target,
    gatewaySurface: 'landing',
    gatewayShowCreate: false,
    tabletTab: null,
    tabletStopId: null,
    tabletQrOpen: false,
  });

  navStateRef.current = {
    rqNav: true,
    mode,
    target,
    gatewaySurface,
    gatewayShowCreate,
    tabletTab,
    tabletStopId,
    tabletQrOpen,
  };

  const applyNavStateToReact = useCallback((st: AppHistoryState) => {
    setMode(st.mode);
    setTarget(st.target);
    setGatewaySurface(st.gatewaySurface);
    setGatewayShowCreate(st.gatewayShowCreate);
    setTabletTab(st.tabletTab);
    setTabletStopId(st.tabletStopId);
    setTabletQrOpen(st.tabletQrOpen);
    navStateRef.current = st;

    const key = st.target?.tripId || st.target?.roomCode || null;
    setParentToken(getStoredParentToken(key));
  }, []);

  const navigateHistory = useCallback(
    (
      patch: Partial<Omit<AppHistoryState, 'rqNav'>>,
      options?: { replace?: boolean }
    ) => {
      const next: AppHistoryState = {
        ...navStateRef.current,
        ...patch,
        rqNav: true,
      };
      applyNavStateToReact(next);
      if (typeof window === 'undefined') return;
      const url = buildAppUrl(next.mode, next.target);
      if (options?.replace) {
        window.history.replaceState(next, '', url);
      } else {
        window.history.pushState(next, '', url);
      }
    },
    [applyNavStateToReact]
  );

  // Seed initial browser history & listen for mobile Back / browser popstate
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const existing = window.history.state as Partial<AppHistoryState> | null;
    const cur = navStateRef.current;

    if (!existing || !existing.rqNav) {
      if (cur.mode !== 'gateway' && cur.target) {
        const rootGateway: AppHistoryState = {
          rqNav: true,
          mode: 'gateway',
          target: null,
          gatewaySurface: 'landing',
          gatewayShowCreate: false,
          tabletTab: null,
          tabletStopId: null,
          tabletQrOpen: false,
        };
        window.history.replaceState(rootGateway, '', buildAppUrl('gateway', null));
        window.history.pushState(cur, '', buildAppUrl(cur.mode, cur.target));
      } else {
        window.history.replaceState(cur, '', buildAppUrl(cur.mode, cur.target));
      }
    } else {
      window.history.replaceState(cur, '', buildAppUrl(cur.mode, cur.target));
    }

    const onPopState = (event: PopStateEvent) => {
      const popped = event.state as Partial<AppHistoryState> | null;
      if (!popped || !popped.rqNav) {
        clearActiveTripSession();
        applyNavStateToReact({
          rqNav: true,
          mode: 'gateway',
          target: null,
          gatewaySurface: 'landing',
          gatewayShowCreate: false,
          tabletTab: null,
          tabletStopId: null,
          tabletQrOpen: false,
        });
        return;
      }

      const normalized: AppHistoryState = {
        rqNav: true,
        mode:
          popped.mode === 'tablet' || popped.mode === 'parent'
            ? popped.mode
            : 'gateway',
        target: popped.target ?? null,
        gatewaySurface: popped.gatewaySurface === 'app' ? 'app' : 'landing',
        gatewayShowCreate: Boolean(popped.gatewayShowCreate),
        tabletTab: popped.tabletTab ?? null,
        tabletStopId: popped.tabletStopId ?? null,
        tabletQrOpen: Boolean(popped.tabletQrOpen),
      };

      if (normalized.mode === 'gateway' || !normalized.target) {
        clearActiveTripSession();
      } else {
        saveActiveTripSession({
          tripId: normalized.target.tripId,
          roomCode: normalized.target.roomCode,
          kidPin: normalized.target.kidPin,
          mode: normalized.mode,
        });
      }

      applyNavStateToReact(normalized);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyNavStateToReact]);

  const {
    tripId,
    room,
    loading,
    error,
    offlineBundle,
    pendingCount,
    celebrations,
    dismissCelebration,
    downloadForOffline,
    updateRoomAsParent,
    resetMilestonesAsParent,
    sendTabletAction,
  } = useTripRoom(target, parentToken);

  const tokenStorageKey =
    tripId || room?.tripId || target?.tripId || target?.roomCode || null;
  const activeTripKey = room ? tripId || room.tripId || room.roomCode : null;
  const isTabletWarm = Boolean(activeTripKey && warmTabletKey === activeTripKey);

  // Persist & enrich connected trip + active session whenever a room loads or updates
  useEffect(() => {
    if (!room || mode === 'gateway') return;
    const resolvedId = tripId || room.tripId || target?.tripId || null;
    const resolvedPin = room.kidAccessPin || target?.kidPin || null;
    const activeMode: 'tablet' | 'parent' = mode === 'parent' ? 'parent' : 'tablet';

    saveActiveTripSession({
      tripId: resolvedId,
      roomCode: room.roomCode,
      kidPin: resolvedPin,
      mode: activeMode,
    });

    const nextList = saveConnectedTrip({
      tripId: resolvedId,
      roomCode: room.roomCode,
      kidPin: resolvedPin,
      title: room.title,
      theme: room.theme,
      vehicleIcon: room.vehicleIcon,
      totalDays: room.totalDays,
      tripDate: room.tripDate || '',
      dayDates: room.dayDates || {},
      completed: Boolean(room.completed),
      completedAt: room.completedAt,
      lastMode: activeMode,
    });
    setConnectedTrips(nextList);
  }, [
    room?.roomCode,
    room?.title,
    room?.theme,
    room?.kidAccessPin,
    room?.vehicleIcon,
    room?.totalDays,
    room?.tripDate,
    room?.dayDates,
    room?.completed,
    room?.completedAt,
    room?.tripId,
    tripId,
    target?.tripId,
    target?.kidPin,
    mode,
  ]);

  useEffect(() => {
    if (mode === 'tablet' && activeTripKey && warmTabletKey !== activeTripKey) {
      setWarmTabletKey(activeTripKey);
    } else if (!activeTripKey && warmTabletKey !== null) {
      setWarmTabletKey(null);
    }
  }, [mode, activeTripKey, warmTabletKey]);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    const onFirestoreQuota = () => setFirestoreQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    window.addEventListener('firestore-quota-exceeded', onFirestoreQuota);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
      window.removeEventListener('firestore-quota-exceeded', onFirestoreQuota);
    };
  }, []);

  useEffect(() => {
    if (apiKey || !isOnline) return;
    let cancelled = false;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.apiKey) {
          setApiKey(String(data.apiKey));
        }
      })
      .catch(() => {
        // Offline vector fallback handles missing key gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [apiKey, isOnline]);

  const handleJoinRoom = useCallback(
    (
      opts: {
        roomCode?: string;
        kidPin?: string;
        tripId?: string;
        parentToken?: string;
      },
      targetMode: 'tablet' | 'parent'
    ) => {
      const normalizedCode = opts.roomCode?.trim().toUpperCase() || null;
      const normalizedPin = opts.kidPin?.trim() || null;
      const nextTarget: TripSessionTarget = {
        tripId: opts.tripId || null,
        roomCode: normalizedCode,
        kidPin: normalizedPin,
      };
      const key = opts.tripId || normalizedCode;
      if (opts.parentToken && key) {
        saveStoredParentToken(key, opts.parentToken);
        setParentToken(opts.parentToken);
      } else {
        setParentToken(getStoredParentToken(key));
      }

      saveActiveTripSession({
        tripId: nextTarget.tripId,
        roomCode: nextTarget.roomCode,
        kidPin: nextTarget.kidPin,
        mode: targetMode,
      });
      if (normalizedCode) {
        setConnectedTrips(
          saveConnectedTrip({
            tripId: nextTarget.tripId,
            roomCode: normalizedCode,
            kidPin: normalizedPin,
            lastMode: targetMode,
          })
        );
      }

      navigateHistory({
        mode: targetMode,
        target: nextTarget,
        tabletTab: null,
        tabletStopId: null,
        tabletQrOpen: false,
      });
    },
    [navigateHistory]
  );

  const handleExitRoom = useCallback(() => {
    clearActiveTripSession();
    setParentToken(null);
    setWarmTabletKey(null);
    navigateHistory({
      mode: 'gateway',
      target: null,
      gatewaySurface: account.isSignedIn ? 'app' : 'landing',
      gatewayShowCreate: false,
      tabletTab: null,
      tabletStopId: null,
      tabletQrOpen: false,
    });
    if (account.isSignedIn) {
      void account.refreshAccount();
    }
  }, [navigateHistory, account.isSignedIn, account.refreshAccount]);

  const handleSwitchMode = useCallback(
    (nextMode: 'tablet' | 'parent') => {
      if (!target) return;
      saveActiveTripSession({
        tripId: target.tripId,
        roomCode: target.roomCode,
        kidPin: target.kidPin,
        mode: nextMode,
      });
      navigateHistory({
        mode: nextMode,
        tabletTab: null,
        tabletStopId: null,
        tabletQrOpen: false,
      });
    },
    [target, navigateHistory]
  );

  const handleNavigateGateway = useCallback(
    (
      nextSurface: 'landing' | 'app',
      nextShowCreate: boolean,
      options?: { replace?: boolean }
    ) => {
      const cur = navStateRef.current;
      if (
        cur.mode === 'gateway' &&
        cur.gatewaySurface === nextSurface &&
        cur.gatewayShowCreate === nextShowCreate
      ) {
        return;
      }
      navigateHistory(
        {
          mode: 'gateway',
          target: null,
          gatewaySurface: nextSurface,
          gatewayShowCreate: nextShowCreate,
        },
        options
      );
    },
    [navigateHistory]
  );

  const handleTabletOverlayChange = useCallback(
    (next: {
      tabletTab: DrawerTab | null;
      tabletStopId: string | null;
      tabletQrOpen: boolean;
    }) => {
      const cur = navStateRef.current;
      if (cur.mode !== 'tablet') return;

      const hadOverlay = Boolean(
        cur.tabletTab || cur.tabletStopId || cur.tabletQrOpen
      );
      const willHaveOverlay = Boolean(
        next.tabletTab || next.tabletStopId || next.tabletQrOpen
      );

      if (
        cur.tabletTab === next.tabletTab &&
        cur.tabletStopId === next.tabletStopId &&
        cur.tabletQrOpen === next.tabletQrOpen
      ) {
        return;
      }

      if (hadOverlay && !willHaveOverlay && typeof window !== 'undefined') {
        const histState = window.history.state as Partial<AppHistoryState> | null;
        if (
          histState?.rqNav &&
          histState.mode === 'tablet' &&
          (histState.tabletTab || histState.tabletStopId || histState.tabletQrOpen)
        ) {
          window.history.back();
          return;
        }
      }

      navigateHistory(
        {
          tabletTab: next.tabletTab,
          tabletStopId: next.tabletStopId,
          tabletQrOpen: next.tabletQrOpen,
        },
        { replace: hadOverlay }
      );
    },
    [navigateHistory]
  );

  const handleRemoveConnectedTrip = useCallback((roomCodeOrTripId: string) => {
    setConnectedTrips(removeConnectedTrip(roomCodeOrTripId));
  }, []);

  const handleAuthenticated = useCallback(
    (token: string) => {
      if (!tokenStorageKey) return;
      saveStoredParentToken(tokenStorageKey, token);
      setParentToken(token);
    },
    [tokenStorageKey]
  );

  const handleLockPanel = useCallback(() => {
    if (!tokenStorageKey) return;
    saveStoredParentToken(tokenStorageKey, null);
    setParentToken(null);
  }, [tokenStorageKey]);

  const handleRouteComputed = useCallback(
    (summary: {
      totalMeters: number;
      totalDurationSeconds: number;
      path: LatLngPoint[];
      legs: Array<{ distanceMeters: number; durationSeconds: number }>;
    }) => {
      const step = Math.max(1, Math.floor(summary.path.length / 320));
      const sampledPath = summary.path.filter(
        (_pt, idx) => idx % step === 0 || idx === summary.path.length - 1
      );
      void sendTabletAction({
        action: 'update_route_cache',
        totalMeters: summary.totalMeters,
        totalDurationSeconds: summary.totalDurationSeconds,
        path: sampledPath,
        legs: summary.legs,
      }).catch(() => {});
    },
    [sendTabletAction]
  );

  const matchedPreloadThemeId = (() => {
    if (room?.theme) return room.theme;
    const targetId = target?.tripId;
    const targetCode = target?.roomCode?.toUpperCase();
    const claimedMatch = account.claimedTrips.find(
      (c) =>
        (targetId && c.tripId === targetId) ||
        (targetCode && c.room.roomCode.toUpperCase() === targetCode)
    );
    if (claimedMatch?.room.theme) return claimedMatch.room.theme;
    const connectedMatch = connectedTrips.find(
      (c) =>
        (targetId && c.tripId === targetId) ||
        (targetCode && c.roomCode.toUpperCase() === targetCode)
    );
    return connectedMatch?.theme || 'atlas';
  })();
  const preloadTheme = THEMES[matchedPreloadThemeId] || THEMES.atlas;

  const mainShellContent = (
    <>
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm flex items-center justify-center gap-3 sticky top-0 z-50 shadow-sm">
          <span>
            Unable to load Google Maps data right now. Please check your network connection or API key billing &amp; quota settings.
          </span>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            className="underline font-semibold text-amber-950 hover:text-amber-800 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {firestoreQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm flex items-center justify-center gap-3 sticky top-0 z-50 shadow-sm">
          <span>
            Daily free-tier database write quota has been reached and resets tomorrow. Changes stay active locally on this device.{' '}
            <a
              href="https://firebase.google.com/pricing#cloud-firestore"
              target="_blank"
              rel="noreferrer"
              className="underline font-semibold"
            >
              Quota details
            </a>
          </span>
          <button
            type="button"
            onClick={() => setFirestoreQuotaExceeded(false)}
            className="underline font-semibold text-amber-950 hover:text-amber-800 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {mode === 'gateway' || !target ? (
        <RoomGateway
          isOnline={isOnline}
          apiKey={apiKey}
          account={account}
          surface={gatewaySurface}
          showCreate={gatewayShowCreate}
          connectedTrips={connectedTrips}
          onNavigateGateway={handleNavigateGateway}
          onRemoveConnectedTrip={handleRemoveConnectedTrip}
          onJoinRoom={handleJoinRoom}
        />
      ) : loading && !room ? (
        <div
          style={{ colorScheme: preloadTheme.isDark ? 'dark' : 'light' }}
          className={`min-h-screen ${preloadTheme.canvasBg} ${preloadTheme.textPrimary} flex flex-col items-center justify-center p-6 gap-4`}
        >
          <Compass className={`w-10 h-10 ${preloadTheme.accentText} animate-spin`} />
          <div className="text-center">
            <h1 className="font-display text-xl font-bold">
              Loading Trip {target.roomCode || ''}...
            </h1>
            <p className={`text-sm ${preloadTheme.textSecondary} mt-1`}>
              Preparing your route, stops, and themed adventure
            </p>
          </div>
        </div>
      ) : error && !room ? (
        <div
          style={{ colorScheme: preloadTheme.isDark ? 'dark' : 'light' }}
          className={`min-h-screen ${preloadTheme.canvasBg} ${preloadTheme.textPrimary} flex items-center justify-center p-6`}
        >
          <div
            className={`w-full max-w-md rounded-3xl border ${preloadTheme.borderColor} ${preloadTheme.surfaceBg} p-6 sm:p-8 shadow-sm text-center space-y-4`}
          >
            <h1 className="font-display text-2xl font-bold">
              Could Not Open Trip {target.roomCode || ''}
            </h1>
            <p className={`text-sm ${preloadTheme.textSecondary}`}>{error}</p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={`min-h-[44px] px-4 rounded-xl ${preloadTheme.accentBg} ${preloadTheme.isDark ? 'text-slate-950' : 'text-white'} text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={handleExitRoom}
                className={`min-h-[44px] px-4 rounded-xl border ${preloadTheme.borderColor} ${preloadTheme.surfaceMutedBg} ${preloadTheme.textPrimary} text-sm font-semibold cursor-pointer`}
              >
                Back to Trip Launcher
              </button>
            </div>
          </div>
        </div>
      ) : room ? (
        <>
          {(mode === 'tablet' || isTabletWarm) && (
            <div className={mode === 'tablet' ? 'block' : 'hidden'}>
              <TabletDashboard
                room={room}
                apiKey={apiKey}
                isOnline={isOnline}
                isActive={mode === 'tablet'}
                offlineBundle={offlineBundle}
                pendingCount={pendingCount}
                celebrations={celebrations}
                activeTab={tabletTab}
                selectedStopId={tabletStopId}
                showQrModal={tabletQrOpen}
                onOverlayChange={handleTabletOverlayChange}
                onDismissCelebration={dismissCelebration}
                onDownloadOffline={downloadForOffline}
                onTabletAction={sendTabletAction}
                onRouteComputed={handleRouteComputed}
                onSwitchToParent={() => handleSwitchMode('parent')}
                onExitRoom={handleExitRoom}
              />
            </div>
          )}
          {mode === 'parent' && (
            <ParentControlPanel
              room={room}
              tripId={tripId || room.tripId || ''}
              apiKey={apiKey}
              isOnline={isOnline}
              offlineBundle={offlineBundle}
              pendingCount={pendingCount}
              parentToken={parentToken}
              account={account}
              onAuthenticated={handleAuthenticated}
              onLockPanel={handleLockPanel}
              onUpdateRoom={updateRoomAsParent}
              onResetMilestones={resetMilestonesAsParent}
              onDownloadOffline={downloadForOffline}
              onSwitchToTablet={() => handleSwitchMode('tablet')}
              onExitRoom={handleExitRoom}
            />
          )}
        </>
      ) : null}

      <ConfirmModal
        request={account.pendingConfirm}
        busy={account.confirmBusy}
        onCancel={account.cancelConfirm}
        onExecute={() => void account.executeConfirm()}
      />
    </>
  );

  return apiKey && isOnline ? (
    <APIProvider
      apiKey={apiKey}
      libraries={GOOGLE_MAPS_LIBRARIES}
      language={GOOGLE_MAPS_LANGUAGE}
      region={GOOGLE_MAPS_REGION}
    >
      {mainShellContent}
    </APIProvider>
  ) : (
    mainShellContent
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RoadQuestShell />
    </ErrorBoundary>
  );
}
