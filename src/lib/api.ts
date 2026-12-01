import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createCleanTripRoom,
  createSeedTripRoom,
  generateRandomBingoItems,
} from '../data/defaultTrips';
import {
  getOrCreateLocalDeviceId,
  resolveActiveProfile,
  upsertDeviceProfileInList,
  VALID_THEMES,
} from './deviceProfiles';
import {
  auth,
  formatFirestoreErrorForUser,
  isFirestoreQuotaError,
  isFirestoreQuotaExceeded,
  markFirestoreQuotaExceeded,
} from './firebase';
import {
  buildUpdatedTripAndCelebrations,
  computeTripCapabilityId,
  createTripInFirestore,
  fetchTripByCodeAndPin,
  fetchTripById,
  generateUniqueRoomCode,
  normalizePin,
  normalizeRoomCode,
  SAMPLE_DINO_CODE,
  SAMPLE_DINO_KID_PIN,
  subscribeToTrip,
  updateTripRoomFields,
  verifyParentPin,
} from './firestoreTrips';
import {
  clearPendingMutations,
  getOfflineBundle,
  getPendingMutations,
  queueOfflineMutation,
  saveOfflineBundle,
  useOnlineStatus,
} from './offline';
import { evaluateMilestoneUnlocks, interpolatePointAlongPath } from './routeMath';
import {
  applyDeviceTripOverrides,
  clearDeviceTripOverride,
  saveDeviceTripOverride,
  vehicleIconSignature,
} from './sessionPersistence';
import type {
  BingoItem,
  CelebrationEvent,
  CloudTripRecord,
  FamilyMember,
  Milestone,
  MysterySnack,
  OfflineTripBundle,
  ThemeId,
  TripRoom,
  VehicleIconConfig,
} from '../types/trip';

export async function joinRoomWithCodeAndPin(
  roomCode: string,
  kidAccessPin: string
): Promise<CloudTripRecord> {
  return fetchTripByCodeAndPin(roomCode, kidAccessPin);
}

export async function createCloudTrip(payload: {
  roomCode: string;
  kidAccessPin: string;
  parentPin: string;
  title: string;
  theme: ThemeId;
  family?: FamilyMember[];
  startStop?: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    placeId?: string;
  };
  endStop?: {
    name: string;
    address: string;
    lat: number;
    lng: number;
    placeId?: string;
  };
  snacks?: MysterySnack[];
  bingoItems?: BingoItem[];
  milestones?: Milestone[];
  vehicleIcon?: VehicleIconConfig;
  totalDays?: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  deviceProfiles?: import('../types/trip').DeviceProfile[];
  importedTrip?: TripRoom;
}): Promise<{ record: CloudTripRecord; parentToken: string }> {
  const normalizedInput = normalizeRoomCode(payload.roomCode);
  const code =
    payload.roomCode.trim() && normalizedInput.length < 3
      ? normalizedInput
      : normalizedInput || (await generateUniqueRoomCode());

  let baseRoom: TripRoom;
  if (payload.importedTrip) {
    baseRoom = {
      ...payload.importedTrip,
      roomCode: code,
      title: payload.title.trim() || payload.importedTrip.title || 'Imported Family Road Trip',
      theme: payload.theme,
      vehicleIcon: payload.vehicleIcon || payload.importedTrip.vehicleIcon || { type: 'theme' },
      totalDays: payload.totalDays || payload.importedTrip.totalDays || 1,
      tripDate: payload.tripDate ?? payload.importedTrip.tripDate,
      dayDates: payload.dayDates ?? payload.importedTrip.dayDates,
      previewPlaying: false,
      family:
        payload.family && payload.family.length > 0
          ? payload.family
          : payload.importedTrip.family,
      ...(payload.deviceProfiles !== undefined
        ? { deviceProfiles: payload.deviceProfiles }
        : {}),
      updatedAt: new Date().toISOString(),
    };
  } else if (payload.startStop && payload.endStop) {
    baseRoom = createCleanTripRoom({
      roomCode: code,
      title:
        payload.title.trim() ||
        `${payload.startStop.name} to ${payload.endStop.name}`,
      theme: payload.theme,
      startStop: payload.startStop,
      endStop: payload.endStop,
      family: payload.family,
      snacks: payload.snacks,
      bingoItems: payload.bingoItems,
      milestones: payload.milestones,
      vehicleIcon: payload.vehicleIcon,
      totalDays: payload.totalDays,
      tripDate: payload.tripDate,
      dayDates: payload.dayDates,
      deviceProfiles: payload.deviceProfiles,
    });
  } else {
    throw new Error('Please choose both a Start Stop and an End Stop.');
  }

  const record = await createTripInFirestore({
    room: baseRoom,
    kidAccessPin: payload.kidAccessPin,
    parentPin: payload.parentPin,
    ownerUser: auth.currentUser,
  });

  if (baseRoom.vehicleIcon && baseRoom.vehicleIcon.type !== 'theme') {
    saveDeviceTripOverride(
      { tripId: record.tripId, roomCode: record.room.roomCode },
      { vehicleIcon: baseRoom.vehicleIcon, vehicleIconPendingCloud: true }
    );
  }

  const parentToken = `parent:${record.tripId}:${Date.now()}`;
  return { record, parentToken };
}

export async function authenticateParentControlPin(
  tripId: string,
  pin: string
): Promise<{ parentToken: string; record: CloudTripRecord }> {
  const record = await fetchTripById(tripId);
  const valid = await verifyParentPin(pin, record.parentPinHash);
  if (!valid) {
    throw new Error('Incorrect Management PIN.');
  }
  return {
    parentToken: `parent:${record.tripId}:${Date.now()}`,
    record,
  };
}

export interface TripSessionTarget {
  tripId?: string | null;
  roomCode?: string | null;
  kidPin?: string | null;
}

export function useTripRoom(
  target: TripSessionTarget | null,
  parentToken: string | null
) {
  const isOnline = useOnlineStatus();
  const [resolvedTripId, setResolvedTripId] = useState<string | null>(
    target?.tripId ?? null
  );
  const [room, setRoom] = useState<TripRoom | null>(null);
  const [loading, setLoading] = useState(Boolean(target?.tripId || target?.roomCode));
  const [error, setError] = useState<string | null>(null);
  const [offlineBundle, setOfflineBundle] = useState<OfflineTripBundle | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [celebrations, setCelebrations] = useState<CelebrationEvent[]>([]);
  const roomRef = useRef<TripRoom | null>(null);
  const lastPreviewSyncRef = useRef<number>(0);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const pushCelebrations = useCallback((items: CelebrationEvent[]) => {
    if (!items || items.length === 0) return;
    setCelebrations((prev) => {
      const existingIds = new Set(prev.map((c) => c.id));
      const fresh = items.filter((c) => !existingIds.has(c.id));
      return [...prev, ...fresh];
    });
  }, []);

  const dismissCelebration = useCallback((id: string) => {
    setCelebrations((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // Resolve target (either tripId directly, or roomCode + kidPin) & subscribe via Firestore onSnapshot
  useEffect(() => {
    if (!target || (!target.tripId && !target.roomCode)) {
      setRoom(null);
      setResolvedTripId(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    const rawCode = target.roomCode ? normalizeRoomCode(target.roomCode) : '';
    const rawPin = target.kidPin
      ? normalizePin(target.kidPin)
      : rawCode === SAMPLE_DINO_CODE
        ? SAMPLE_DINO_KID_PIN
        : '';

    setLoading(true);
    setError(null);

    (async () => {
      const cached = rawCode ? await getOfflineBundle(rawCode) : null;
      const pending = rawCode ? await getPendingMutations(rawCode) : [];
      if (!cancelled) {
        setOfflineBundle(cached);
        setPendingCount(pending.length);
      }

      let activeTripId = target.tripId || cached?.tripId || null;
      if (!activeTripId && rawCode && rawPin.length >= 4) {
        activeTripId = await computeTripCapabilityId(rawCode, rawPin);
      }

      if (!navigator.onLine) {
        if (cached && !cancelled) {
          const hydrated = applyDeviceTripOverrides(cached.tripSnapshot);
          setResolvedTripId(cached.tripId || activeTripId);
          roomRef.current = hydrated;
          setRoom(hydrated);
          setLoading(false);
        } else if (!cancelled) {
          setError('You are offline and this trip has not been downloaded yet.');
          setLoading(false);
        }
        return;
      }

      if (!activeTripId) {
        if (!cancelled) {
          setError('Please enter both the Trip Code and the Kid Trip Access PIN.');
          setLoading(false);
        }
        return;
      }

      try {
        let record: CloudTripRecord;
        if (rawCode && rawPin.length >= 4 && !target.tripId) {
          record = await fetchTripByCodeAndPin(rawCode, rawPin);
        } else {
          record = await fetchTripById(activeTripId);
        }
        if (cancelled) return;

        const initialHydrated = applyDeviceTripOverrides(record.room);
        setResolvedTripId(record.tripId);
        roomRef.current = initialHydrated;
        setRoom(initialHydrated);
        setLoading(false);

        if (cached) {
          const updatedBundle = await saveOfflineBundle(initialHydrated);
          if (!cancelled) setOfflineBundle(updatedBundle);
        }

        unsubscribe = subscribeToTrip(
          record.tripId,
          (liveRecord) => {
            if (cancelled) return;
            const liveHydrated = applyDeviceTripOverrides(liveRecord.room);
            roomRef.current = liveHydrated;
            setRoom(liveHydrated);
            void getOfflineBundle(liveHydrated.roomCode).then((existing) => {
              if (existing) {
                void saveOfflineBundle(liveHydrated).then((saved) => {
                  if (!cancelled) setOfflineBundle(saved);
                });
              }
            });
          },
          (subErr) => {
            if (!cancelled && !cached) {
              setError(formatFirestoreErrorForUser(subErr, 'Could not sync live trip updates.'));
            }
          }
        );
      } catch (err) {
        if (cached && !cancelled) {
          const hydrated = applyDeviceTripOverrides(cached.tripSnapshot);
          setResolvedTripId(cached.tripId || activeTripId);
          roomRef.current = hydrated;
          setRoom(hydrated);
          setLoading(false);
          return;
        }
        // Offline / unseeded fallback for sample DINO42 if Firestore fails unexpectedly
        if (
          rawCode === SAMPLE_DINO_CODE &&
          rawPin === SAMPLE_DINO_KID_PIN &&
          !cancelled
        ) {
          const fallback = createSeedTripRoom(
            SAMPLE_DINO_CODE,
            'Pacific Coast Dino & Redwood Quest'
          );
          fallback.tripId = activeTripId;
          fallback.kidAccessPin = SAMPLE_DINO_KID_PIN;
          const hydratedFallback = applyDeviceTripOverrides(fallback);
          setResolvedTripId(activeTripId);
          roomRef.current = hydratedFallback;
          setRoom(hydratedFallback);
          setLoading(false);
          return;
        }
        if (!cancelled) {
          setError(formatFirestoreErrorForUser(err, 'Could not load trip.'));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [target?.tripId, target?.roomCode, target?.kidPin]);

  // Flush queued offline mutations back into Firestore when online
  useEffect(() => {
    if (!isOnline || !room?.roomCode || !resolvedTripId || isFirestoreQuotaExceeded()) return;
    const code = room.roomCode.toUpperCase();
    let cancelled = false;

    (async () => {
      const queue = await getPendingMutations(code);
      if (queue.length === 0) return;

      try {
        let workingRoom = { ...room };
        const allCelebrations: CelebrationEvent[] = [];

        for (const item of queue) {
          const { nextRoom, celebrations: cels } = buildUpdatedTripAndCelebrations(
            workingRoom,
            item.body as Partial<TripRoom>
          );
          workingRoom = nextRoom;
          allCelebrations.push(...cels);
        }

        await updateTripRoomFields(
          resolvedTripId,
          workingRoom,
          workingRoom.kidAccessPin || target?.kidPin || SAMPLE_DINO_KID_PIN
        );
        await clearPendingMutations(code);
        if (!cancelled) {
          const hydratedWorking = applyDeviceTripOverrides(workingRoom);
          setPendingCount(0);
          roomRef.current = hydratedWorking;
          setRoom(hydratedWorking);
          pushCelebrations(allCelebrations);
          if (offlineBundle) {
            const updatedBundle = await saveOfflineBundle(hydratedWorking);
            setOfflineBundle(updatedBundle);
          }
        }
      } catch (flushErr) {
        if (isFirestoreQuotaError(flushErr)) {
          markFirestoreQuotaExceeded();
          return;
        }
        const msg = flushErr instanceof Error ? flushErr.message : String(flushErr ?? '');
        const isPermanentFailure =
          navigator.onLine &&
          (msg.includes('Missing or insufficient permissions') ||
            msg.includes('invalid-argument') ||
            msg.includes('Unsupported field value'));
        if (isPermanentFailure) {
          await clearPendingMutations(code);
          if (!cancelled) {
            setPendingCount(0);
          }
        }
        // Otherwise keep queued mutations until next online sync
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOnline, resolvedTripId, room?.roomCode]);

  const downloadForOffline = useCallback(async () => {
    if (!room) return null;
    const enriched: TripRoom = {
      ...room,
      tripId: resolvedTripId || room.tripId,
    };
    const bundle = await saveOfflineBundle(enriched);
    setOfflineBundle(bundle);
    return bundle;
  }, [room, resolvedTripId]);

  const applyAndPersistPatch = useCallback(
    async (
      patch: Partial<TripRoom>,
      requiresParentToken: boolean,
      options?: { newParentPin?: string; skipFirestoreWrite?: boolean }
    ) => {
      const current = roomRef.current;
      if (!current) return;
      const code = current.roomCode.toUpperCase();
      const activeTripId = resolvedTripId || current.tripId;
      const kidPin =
        current.kidAccessPin ||
        target?.kidPin ||
        (code === SAMPLE_DINO_CODE ? SAMPLE_DINO_KID_PIN : '');

      const { nextRoom, celebrations: cels } = buildUpdatedTripAndCelebrations(
        current,
        patch
      );
      roomRef.current = nextRoom;
      setRoom(nextRoom);
      pushCelebrations(cels);

      if (patch.vehicleIcon) {
        saveDeviceTripOverride(
          { tripId: activeTripId, roomCode: code },
          {
            vehicleIcon: nextRoom.vehicleIcon,
            vehicleIconPendingCloud: true,
            vehicleIconCloudBaseline: vehicleIconSignature(current.vehicleIcon),
          }
        );
      }
      if (patch.currentDay != null) {
        saveDeviceTripOverride(
          { tripId: activeTripId, roomCode: code },
          {
            currentDay: nextRoom.currentDay,
            currentDayPendingCloud: true,
          }
        );
      }
      if (typeof patch.completed === 'boolean') {
        saveDeviceTripOverride(
          { tripId: activeTripId, roomCode: code },
          {
            completed: Boolean(nextRoom.completed),
            completedAt: nextRoom.completedAt,
            completedPendingCloud: true,
          }
        );
      }

      if (offlineBundle) {
        const updatedBundle = await saveOfflineBundle(nextRoom);
        setOfflineBundle(updatedBundle);
      }

      if (options?.skipFirestoreWrite) return;

      if (isFirestoreQuotaExceeded()) {
        return;
      }

      if (!navigator.onLine || !activeTripId) {
        const q = await queueOfflineMutation(code, {
          tripId: activeTripId,
          endpoint: 'firestore:trips',
          method: 'PUT',
          body: patch as Record<string, unknown>,
          requiresParentToken,
        });
        setPendingCount(q.length);
        return;
      }

      try {
        const writeResult = await updateTripRoomFields(activeTripId, nextRoom, kidPin, {
          ...options,
          patch,
        });
        const fieldsToClear: Array<'vehicleIcon' | 'currentDay' | 'completed'> = [];
        if (
          patch.vehicleIcon &&
          !writeResult.omittedFields.includes('vehicleIcon')
        ) {
          fieldsToClear.push('vehicleIcon');
        }
        if (
          patch.currentDay != null &&
          !writeResult.omittedFields.includes('currentDay')
        ) {
          fieldsToClear.push('currentDay');
        }
        if (
          typeof patch.completed === 'boolean' &&
          !writeResult.omittedFields.includes('completed')
        ) {
          fieldsToClear.push('completed');
        }
        if (fieldsToClear.length > 0) {
          clearDeviceTripOverride(
            { tripId: activeTripId, roomCode: code },
            fieldsToClear
          );
        }
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
          // Preserve local optimistic state & offline cache without crashing
          return;
        }
        if (!navigator.onLine) {
          const q = await queueOfflineMutation(code, {
            tripId: activeTripId,
            endpoint: 'firestore:trips',
            method: 'PUT',
            body: patch as Record<string, unknown>,
            requiresParentToken,
          });
          setPendingCount(q.length);
        } else {
          // Only revert fields that were NOT preserved locally via device override
          const withOverrides = applyDeviceTripOverrides(current);
          roomRef.current = withOverrides;
          setRoom(withOverrides);
          if (offlineBundle) {
            const restoredBundle = await saveOfflineBundle(withOverrides);
            setOfflineBundle(restoredBundle);
          }
          throw err;
        }
      }
    },
    [resolvedTripId, target?.kidPin, offlineBundle, pushCelebrations]
  );

  // Smooth preview simulation ticker when parent panel is unlocked & previewPlaying is active
  useEffect(() => {
    if (
      !parentToken ||
      room?.completed ||
      !room?.previewPlaying ||
      room.trackingMode !== 'preview'
    ) {
      return;
    }

    const timer = setInterval(() => {
      const current = roomRef.current;
      if (
        !current ||
        current.completed ||
        !current.previewPlaying ||
        current.trackingMode !== 'preview'
      ) {
        return;
      }
      const totalDuration = Math.max(
        600,
        current.routeSummary.totalDurationSeconds || 3600
      );
      const stepRatio = (current.previewSpeedMultiplier || 8) / totalDuration;
      const nextRatio = Math.min(1, current.currentPosition.progressRatio + stepRatio);
      const point = interpolatePointAlongPath(current.routeSummary.path, nextRatio);
      const nowMs = Date.now();
      const shouldSyncCloud =
        !isFirestoreQuotaExceeded() &&
        (nextRatio >= 1 || nowMs - lastPreviewSyncRef.current >= 12000);
      if (shouldSyncCloud) {
        lastPreviewSyncRef.current = nowMs;
      }
      void applyAndPersistPatch(
        {
          previewPlaying: nextRatio < 1,
          currentPosition: {
            lat: point.lat,
            lng: point.lng,
            progressRatio: nextRatio,
            speedMph: 62,
            updatedAt: new Date().toISOString(),
          },
        },
        true,
        { skipFirestoreWrite: !shouldSyncCloud }
      ).catch(() => {});
    }, 1000);

    return () => clearInterval(timer);
  }, [parentToken, room?.completed, room?.previewPlaying, room?.trackingMode, applyAndPersistPatch]);

  const updateRoomAsParent = useCallback(
    async (patch: Partial<TripRoom>, options?: { newParentPin?: string }) => {
      const current = roomRef.current;
      let effectivePatch = patch;
      if (
        current &&
        current.trackingMode === 'preview' &&
        patch.trackingMode === 'gps'
      ) {
        const sortedStops = [...current.stops].sort((a, b) => a.order - b.order);
        const startPoint = current.routeSummary.path[0] || {
          lat: sortedStops[0]?.lat ?? 37.7749,
          lng: sortedStops[0]?.lng ?? -122.4194,
        };
        effectivePatch = {
          ...patch,
          previewPlaying: false,
          completed: false,
          completedAt: undefined,
          ...(patch.milestones
            ? {}
            : {
                milestones: current.milestones.map((m) => ({
                  ...m,
                  completedDays: [],
                  celebratedDays: [],
                  overriddenDays: [],
                  unlocked: false,
                  unlockedAt: undefined,
                  celebratedByKid: false,
                  manuallyOverridden: false,
                })),
              }),
          ...(patch.currentPosition
            ? {}
            : {
                currentPosition: {
                  lat: startPoint.lat,
                  lng: startPoint.lng,
                  progressRatio: 0,
                  speedMph: 0,
                  updatedAt: new Date().toISOString(),
                },
              }),
          ...(patch.stops
            ? {}
            : {
                stops: current.stops.map((s, idx) => ({
                  ...s,
                  visited: idx === 0,
                })),
              }),
        };
      }
      await applyAndPersistPatch(effectivePatch, true, options);
    },
    [applyAndPersistPatch]
  );

  const resetMilestonesAsParent = useCallback(
    async (payload: {
      mode: 'single' | 'all';
      milestoneId?: string;
      targetUnlocked?: boolean;
      resetProgress?: boolean;
    }) => {
      const current = roomRef.current;
      if (!current) return;

      const patch: Partial<TripRoom> = {};
      const activeDay = Math.max(1, Number(current.currentDay) || 1);
      if (payload.mode === 'single' && payload.milestoneId) {
        const shouldUnlock = Boolean(payload.targetUnlocked);
        patch.milestones = current.milestones.map((m) => {
          if (m.id !== payload.milestoneId) return m;
          if (m.scope === 'daily') {
            const completedDays = Array.isArray(m.completedDays) ? [...m.completedDays] : [];
            const celebratedDays = Array.isArray(m.celebratedDays) ? [...m.celebratedDays] : [];
            const overriddenDays = Array.isArray(m.overriddenDays) ? [...m.overriddenDays] : [];
            const nextCompleted = shouldUnlock
              ? Array.from(new Set([...completedDays, activeDay]))
              : completedDays.filter((d) => d !== activeDay);
            const nextCelebrated = shouldUnlock
              ? celebratedDays
              : celebratedDays.filter((d) => d !== activeDay);
            const nextOverridden = shouldUnlock
              ? overriddenDays.filter((d) => d !== activeDay)
              : Array.from(new Set([...overriddenDays, activeDay]));
            return {
              ...m,
              completedDays: nextCompleted,
              celebratedDays: nextCelebrated,
              overriddenDays: nextOverridden,
              unlocked: shouldUnlock,
              unlockedAt: shouldUnlock ? new Date().toISOString() : undefined,
              celebratedByKid: false,
              manuallyOverridden: !shouldUnlock,
            };
          }
          return {
            ...m,
            unlocked: shouldUnlock,
            unlockedAt: shouldUnlock ? new Date().toISOString() : undefined,
            celebratedByKid: false,
            manuallyOverridden: !shouldUnlock,
          };
        });
      } else if (payload.mode === 'all') {
        patch.milestones = current.milestones.map((m) => ({
          ...m,
          completedDays: [],
          celebratedDays: [],
          overriddenDays: [],
          unlocked: false,
          unlockedAt: undefined,
          celebratedByKid: false,
          manuallyOverridden: payload.resetProgress ? false : true,
        }));
        if (payload.resetProgress) {
          const startPoint = current.routeSummary.path[0] || {
            lat: current.stops[0]?.lat ?? 37.7749,
            lng: current.stops[0]?.lng ?? -122.4194,
          };
          patch.currentDay = 1;
          patch.completed = false;
          patch.completedAt = undefined;
          patch.previewPlaying = false;
          patch.currentPosition = {
            lat: startPoint.lat,
            lng: startPoint.lng,
            progressRatio: 0,
            speedMph: 0,
            updatedAt: new Date().toISOString(),
          };
          patch.stops = current.stops.map((s, idx) => ({
            ...s,
            visited: idx === 0,
          }));
        }
      }

      await applyAndPersistPatch(patch, true);
    },
    [applyAndPersistPatch]
  );

  const sendTabletAction = useCallback(
    async (actionPayload: Record<string, unknown>) => {
      const current = roomRef.current;
      if (!current) return;

      const profileId =
        typeof actionPayload.profileId === 'string' && actionPayload.profileId.trim()
          ? actionPayload.profileId.trim()
          : getOrCreateLocalDeviceId();
      const profileName =
        typeof actionPayload.profileName === 'string' && actionPayload.profileName.trim()
          ? actionPayload.profileName.trim()
          : undefined;

      let patch: Partial<TripRoom> = {};
      if (actionPayload.action === 'upsert_device_profile') {
        const requestedTheme =
          typeof actionPayload.theme === 'string' &&
          VALID_THEMES.includes(actionPayload.theme as ThemeId)
            ? (actionPayload.theme as ThemeId)
            : undefined;
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              theme: requestedTheme || prof.theme,
            }),
            profileName
          ),
        };
      } else if (
        actionPayload.action === 'toggle_bingo' &&
        typeof actionPayload.itemId === 'string'
      ) {
        const activeProf = resolveActiveProfile(
          current,
          profileId,
          profileName
        ).profile;
        const prevSpotted = activeProf.bingoSpottedIds;
        const alreadySpotted = prevSpotted.includes(actionPayload.itemId);
        const nextSpotted = alreadySpotted
          ? prevSpotted.filter((id) => id !== actionPayload.itemId)
          : [...prevSpotted, actionPayload.itemId];
        const nextScore = !alreadySpotted
          ? activeProf.bingoScore + 1
          : activeProf.bingoScore;

        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              bingoSpottedIds: nextSpotted,
              bingoScore: nextScore,
            }),
            profileName
          ),
        };
        if (nextSpotted.length >= 4 && prevSpotted.length < 4) {
          pushCelebrations([
            {
              id: `cel-${Date.now()}-bingo`,
              type: 'bingo_won',
              title: 'Road Trip Bingo!',
              subtitle: `${activeProf.name} spotted four road treasures—keep exploring!`,
              accentLabel: 'Bingo Milestone',
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      } else if (actionPayload.action === 'reset_bingo') {
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              bingoSpottedIds: [],
            }),
            profileName
          ),
        };
      } else if (actionPayload.action === 'new_bingo_card') {
        const nextItems = generateRandomBingoItems(
          current.bingo.items.map((i) => i.label)
        ).map((item) => ({ ...item, spotted: false }));
        const validIds = new Set(nextItems.map((i) => i.id));
        const updatedProfiles = upsertDeviceProfileInList(
          current,
          profileId,
          (prof) => ({
            ...prof,
            name: profileName || prof.name,
            bingoSpottedIds: [],
          }),
          profileName
        ).map((prof) => ({
          ...prof,
          bingoSpottedIds: prof.bingoSpottedIds.filter((id) => validIds.has(id)),
        }));
        patch = {
          bingo: {
            ...current.bingo,
            gridSize: 4,
            items: nextItems,
          },
          deviceProfiles: updatedProfiles,
        };
      } else if (
        actionPayload.action === 'celebrate_milestone' &&
        typeof actionPayload.milestoneId === 'string'
      ) {
        const activeDay = Math.max(1, Number(current.currentDay) || 1);
        patch = {
          milestones: current.milestones.map((m) => {
            if (m.id !== actionPayload.milestoneId) return m;
            if (m.scope === 'daily') {
              const celebratedDays = Array.from(
                new Set([...(m.celebratedDays || []), activeDay])
              );
              return { ...m, celebratedDays, celebratedByKid: true };
            }
            return { ...m, celebratedByKid: true };
          }),
        };
      } else if (
        actionPayload.action === 'claim_snack' &&
        typeof actionPayload.snackId === 'string'
      ) {
        patch = {
          snacks: current.snacks.map((s) =>
            s.id === actionPayload.snackId && s.status === 'revealed'
              ? { ...s, status: 'claimed' }
              : s
          ),
        };
      } else if (
        actionPayload.action === 'set_theme' &&
        typeof actionPayload.theme === 'string'
      ) {
        const nextTheme = actionPayload.theme as ThemeId;
        if (!VALID_THEMES.includes(nextTheme)) return;
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              theme: nextTheme,
            }),
            profileName
          ),
        };
      } else if (
        actionPayload.action === 'set_vehicle_icon' &&
        actionPayload.vehicleIcon &&
        typeof actionPayload.vehicleIcon === 'object'
      ) {
        const vi = actionPayload.vehicleIcon as VehicleIconConfig;
        patch = {
          vehicleIcon: {
            type: vi.type || 'theme',
            ...(vi.customImageUrl
              ? { customImageUrl: String(vi.customImageUrl).slice(0, 58000) }
              : {}),
          },
        };
      } else if (
        actionPayload.action === 'set_current_day' &&
        typeof actionPayload.dayNumber === 'number'
      ) {
        const maxDays = Math.max(1, Number(current.totalDays) || 1);
        const clampedDay = Math.max(1, Math.min(maxDays, Math.round(actionPayload.dayNumber)));
        patch = { currentDay: clampedDay };
      } else if (
        actionPayload.action === 'update_gps' &&
        typeof actionPayload.lat === 'number' &&
        typeof actionPayload.lng === 'number'
      ) {
        if (current.completed) return;
        const nextPos = {
          lat: actionPayload.lat,
          lng: actionPayload.lng,
          progressRatio:
            typeof actionPayload.progressRatio === 'number'
              ? Math.max(0, Math.min(1, actionPayload.progressRatio))
              : current.currentPosition.progressRatio,
          speedMph:
            typeof actionPayload.speedMph === 'number'
              ? Math.max(0, actionPayload.speedMph)
              : current.currentPosition.speedMph,
          updatedAt: new Date().toISOString(),
        };
        const evalRes = evaluateMilestoneUnlocks({
          ...current,
          currentPosition: nextPos,
        });
        patch = {
          currentPosition: nextPos,
          milestones: evalRes.milestones,
        };
      } else if (
        actionPayload.action === 'update_route_cache' &&
        typeof actionPayload.totalMeters === 'number' &&
        typeof actionPayload.totalDurationSeconds === 'number' &&
        Array.isArray(actionPayload.path) &&
        actionPayload.path.length >= 2
      ) {
        const legs = Array.isArray(actionPayload.legs)
          ? (actionPayload.legs as Array<{
              distanceMeters?: number;
              durationSeconds?: number;
            }>)
          : [];
        const sortedStops = [...current.stops].sort((a, b) => a.order - b.order);
        const updatedStops = sortedStops.map((stop, idx) => {
          if (idx === 0) return stop;
          const leg = legs[idx - 1];
          if (!leg) return stop;
          return {
            ...stop,
            estimatedDistanceFromPrevMeters:
              Number(leg.distanceMeters) || stop.estimatedDistanceFromPrevMeters,
            estimatedDurationFromPrevSeconds:
              Number(leg.durationSeconds) || stop.estimatedDurationFromPrevSeconds,
          };
        });
        const stopsSig =
          typeof actionPayload.stopsSignature === 'string' &&
          actionPayload.stopsSignature.trim().length > 0
            ? actionPayload.stopsSignature.trim().slice(0, 512)
            : sortedStops
                .map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`)
                .join('|')
                .slice(0, 500);
        patch = {
          stops: updatedStops,
          routeSummary: {
            totalMeters: actionPayload.totalMeters,
            totalDurationSeconds: actionPayload.totalDurationSeconds,
            path: actionPayload.path as TripRoom['routeSummary']['path'],
            stopsSignature: stopsSig,
          },
        };
      } else if (
        actionPayload.action === 'spin_dj' &&
        typeof actionPayload.nextDjId === 'string'
      ) {
        const durationSec = Math.max(
          15,
          Math.min(3600, Number(current.dj.turnDurationSeconds) || 600)
        );
        const nowMs = Date.now();
        patch = {
          dj: {
            ...current.dj,
            activeDjId: actionPayload.nextDjId,
            lastChangedAt: new Date(nowMs).toISOString(),
            turnDurationSeconds: durationSec,
            turnEndsAt: new Date(nowMs + durationSec * 1000).toISOString(),
          },
        };
      } else if (
        actionPayload.action === 'toggle_license_plate' &&
        typeof actionPayload.stateCode === 'string'
      ) {
        const code = actionPayload.stateCode.trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(code)) return;
        const activeProf = resolveActiveProfile(
          current,
          profileId,
          profileName
        ).profile;
        const prevList = activeProf.spottedPlates;
        const exists = prevList.includes(code);
        const nextList = exists
          ? prevList.filter((c) => c !== code)
          : [...prevList, code];
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              spottedPlates: nextList,
            }),
            profileName
          ),
        };
        if (!exists && [5, 10, 25, 51].includes(nextList.length)) {
          pushCelebrations([
            {
              id: `cel-${Date.now()}-plates-${nextList.length}`,
              type: 'plate_milestone',
              title:
                nextList.length === 51
                  ? 'All 51 Plates Collected!'
                  : `${nextList.length} State Plates Spotted!`,
              subtitle:
                nextList.length === 51
                  ? `${activeProf.name} spotted every state plus Washington, D.C.!`
                  : `${activeProf.name}: keep scanning the highway for more states!`,
              accentLabel: 'License Plate Hunt',
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      } else if (actionPayload.action === 'reset_license_plates') {
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              spottedPlates: [],
            }),
            profileName
          ),
        };
      } else if (
        actionPayload.action === 'answer_trivia' &&
        typeof actionPayload.stopId === 'string' &&
        typeof actionPayload.questionId === 'string' &&
        typeof actionPayload.choiceIndex === 'number'
      ) {
        const key = `${actionPayload.stopId}:${actionPayload.questionId}`.slice(0, 140);
        const choice = Math.round(actionPayload.choiceIndex);
        if (choice < 0 || choice > 12) return;
        patch = {
          deviceProfiles: upsertDeviceProfileInList(
            current,
            profileId,
            (prof) => ({
              ...prof,
              name: profileName || prof.name,
              triviaAnswers: {
                ...prof.triviaAnswers,
                [key]: choice,
              },
            }),
            profileName
          ),
        };
      } else {
        return;
      }

      await applyAndPersistPatch(patch, false, {
        skipFirestoreWrite: actionPayload.skipFirestoreWrite === true,
      });
    },
    [applyAndPersistPatch, pushCelebrations]
  );

  return {
    tripId: resolvedTripId,
    room,
    loading,
    error,
    isOnline,
    offlineBundle,
    pendingCount,
    celebrations,
    dismissCelebration,
    downloadForOffline,
    updateRoomAsParent,
    resetMilestonesAsParent,
    sendTabletAction,
  };
}
