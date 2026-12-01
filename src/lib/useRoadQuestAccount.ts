import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { ConfirmRequest } from '../components/ConfirmModal';
import {
  claimTripByCodeAndPin,
  claimTripById,
  deleteTripFromFirestore,
  listClaimedTripsForUser,
  loadUserProfile,
  saveUserProfile,
  unclaimTripById,
  updateTripRoomFields,
} from './firestoreTrips';
import { formatFirestoreErrorForUser } from './firebase';
import { googleSignIn, initAuth, logoutGoogle } from './googleAuth';
import { getOfflineBundle, saveOfflineBundle } from './offline';
import { saveConnectedTrip } from './sessionPersistence';
import type {
  CloudTripRecord,
  FamilyMember,
  ThemeId,
  TripRoom,
  UserProfileData,
} from '../types/trip';

export interface RoadQuestAccountController {
  user: User | null;
  isSignedIn: boolean;
  signingIn: boolean;
  loadingAccount: boolean;
  accountError: string | null;
  claimedTrips: CloudTripRecord[];
  userProfile: UserProfileData | null;
  rememberedFamily: FamilyMember[];
  pendingConfirm: ConfirmRequest | null;
  confirmBusy: boolean;
  signIn: () => Promise<User | null>;
  signOut: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  claimTripWithPin: (roomCode: string, kidAccessPin: string) => Promise<CloudTripRecord>;
  claimCurrentTrip: (tripId: string) => Promise<CloudTripRecord>;
  unclaimTrip: (record: CloudTripRecord) => Promise<void>;
  closeTrip: (record: CloudTripRecord) => Promise<void>;
  saveRememberedFamily: (
    family: FamilyMember[],
    preferredTheme?: ThemeId
  ) => Promise<UserProfileData | null>;
  requestDeleteTrip: (record: CloudTripRecord, onSuccess?: () => void) => void;
  cancelConfirm: () => void;
  executeConfirm: () => Promise<void>;
  clearAccountError: () => void;
}

export function useRoadQuestAccount(): RoadQuestAccountController {
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [claimedTrips, setClaimedTrips] = useState<CloudTripRecord[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAccountData = useCallback(async (uid: string) => {
    setLoadingAccount(true);
    setAccountError(null);
    try {
      const [tripsRes, profileRes] = await Promise.allSettled([
        listClaimedTripsForUser(uid),
        loadUserProfile(uid),
      ]);

      if (tripsRes.status === 'fulfilled') {
        setClaimedTrips(tripsRes.value);
      } else {
        setAccountError(
          formatFirestoreErrorForUser(
            tripsRes.reason,
            'Unable to load your saved cloud trips.'
          )
        );
      }

      if (profileRes.status === 'fulfilled') {
        setUserProfile(profileRes.value);
      }
    } finally {
      setLoadingAccount(false);
    }
  }, []);

  useEffect(() => {
    const unsub = initAuth((authUser) => {
      setUser(authUser);
      if (!authUser) {
        setClaimedTrips([]);
        setUserProfile(null);
      } else {
        void loadAccountData(authUser.uid);
      }
    });
    return unsub;
  }, [loadAccountData]);

  const signIn = useCallback(async () => {
    setSigningIn(true);
    setAccountError(null);
    try {
      const signedInUser = await googleSignIn();
      setUser(signedInUser);
      await loadAccountData(signedInUser.uid);
      return signedInUser;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAccountError(msg);
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [loadAccountData]);

  const signOut = useCallback(async () => {
    await logoutGoogle();
    setUser(null);
    setClaimedTrips([]);
    setUserProfile(null);
    setAccountError(null);
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!user) return;
    await loadAccountData(user.uid);
  }, [user, loadAccountData]);

  const claimTripWithPin = useCallback(
    async (roomCode: string, kidAccessPin: string) => {
      if (!user) {
        throw new Error('Please sign in with Google first to claim a trip.');
      }
      const record = await claimTripByCodeAndPin(roomCode, kidAccessPin, user.uid);
      setClaimedTrips((prev) => {
        const filtered = prev.filter((p) => p.tripId !== record.tripId);
        return [record, ...filtered];
      });
      return record;
    },
    [user]
  );

  const claimCurrentTrip = useCallback(
    async (tripId: string) => {
      if (!user) {
        throw new Error('Please sign in with Google first to claim a trip.');
      }
      const record = await claimTripById(tripId, user.uid);
      setClaimedTrips((prev) => {
        const filtered = prev.filter((p) => p.tripId !== record.tripId);
        return [record, ...filtered];
      });
      return record;
    },
    [user]
  );

  const unclaimTrip = useCallback(
    async (record: CloudTripRecord) => {
      if (!user) return;
      await unclaimTripById(record.tripId, user.uid);
      setClaimedTrips((prev) => prev.filter((p) => p.tripId !== record.tripId));
    },
    [user]
  );

  const closeTrip = useCallback(async (record: CloudTripRecord) => {
    const nowIso = new Date().toISOString();
    const sortedStops = [...record.room.stops].sort((a, b) => a.order - b.order);
    const dest = sortedStops[sortedStops.length - 1];
    const nextStops = record.room.stops.map((s) => ({ ...s, visited: true }));
    const nextPosition = {
      lat: dest?.lat ?? record.room.currentPosition.lat,
      lng: dest?.lng ?? record.room.currentPosition.lng,
      progressRatio: 1,
      speedMph: 0,
      updatedAt: nowIso,
    };
    const nextRoom: TripRoom = {
      ...record.room,
      completed: true,
      completedAt: nowIso,
      previewPlaying: false,
      stops: nextStops,
      currentPosition: nextPosition,
      updatedAt: nowIso,
    };

    await updateTripRoomFields(record.tripId, nextRoom, record.room.kidAccessPin || '', {
      patch: {
        completed: true,
        completedAt: nowIso,
        previewPlaying: false,
        stops: nextStops,
        currentPosition: nextPosition,
      },
    });

    setClaimedTrips((prev) =>
      prev.map((item) =>
        item.tripId === record.tripId ? { ...item, room: nextRoom } : item
      )
    );

    saveConnectedTrip({
      tripId: record.tripId,
      roomCode: nextRoom.roomCode,
      kidPin: nextRoom.kidAccessPin || null,
      title: nextRoom.title,
      theme: nextRoom.theme,
      vehicleIcon: nextRoom.vehicleIcon,
      totalDays: nextRoom.totalDays,
      tripDate: nextRoom.tripDate || '',
      dayDates: nextRoom.dayDates || {},
      completed: true,
      completedAt: nowIso,
    });

    try {
      const existingOffline = await getOfflineBundle(nextRoom.roomCode);
      if (existingOffline) {
        await saveOfflineBundle(nextRoom);
      }
    } catch {
      // Ignore offline storage errors
    }
  }, []);

  const saveRememberedFamily = useCallback(
    async (family: FamilyMember[], preferredTheme?: ThemeId) => {
      if (!user) {
        setAccountError('Please sign in with Google first to remember your family.');
        return null;
      }
      const profile = await saveUserProfile(user, family, preferredTheme || 'dino');
      setUserProfile(profile);
      return profile;
    },
    [user]
  );

  const requestDeleteTrip = useCallback(
    (record: CloudTripRecord, onSuccess?: () => void) => {
      if (!user) {
        setAccountError('Please sign in with Google first.');
        return;
      }
      setPendingConfirm({
        title: 'Delete Trip from Cloud Storage?',
        description: `Permanently delete "${record.room.title}"? Any co-parents and kid tablets will no longer be able to load this trip from the cloud.`,
        detailLine: `Trip ${record.room.roomCode} · ${record.room.stops.length} stops · ${record.ownerUids.length} claimed account(s)`,
        confirmLabel: 'Delete Trip',
        destructive: true,
        onConfirm: async () => {
          await deleteTripFromFirestore(record.tripId, record.room.roomCode);
          setClaimedTrips((prev) => prev.filter((p) => p.tripId !== record.tripId));
          onSuccess?.();
        },
      });
    },
    [user]
  );

  const cancelConfirm = useCallback(() => {
    if (!confirmBusy) setPendingConfirm(null);
  }, [confirmBusy]);

  const executeConfirm = useCallback(async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      setAccountError(formatFirestoreErrorForUser(err, 'Action failed.'));
    } finally {
      setConfirmBusy(false);
    }
  }, [pendingConfirm]);

  const rememberedFamily = useMemo(() => {
    if (userProfile?.rememberedFamily && userProfile.rememberedFamily.length > 0) {
      return userProfile.rememberedFamily;
    }
    if (claimedTrips.length > 0 && claimedTrips[0].room.family.length > 0) {
      return claimedTrips[0].room.family;
    }
    return [];
  }, [userProfile, claimedTrips]);

  return {
    user,
    isSignedIn: Boolean(user),
    signingIn,
    loadingAccount,
    accountError,
    claimedTrips,
    userProfile,
    rememberedFamily,
    pendingConfirm,
    confirmBusy,
    signIn,
    signOut,
    refreshAccount,
    claimTripWithPin,
    claimCurrentTrip,
    unclaimTrip,
    closeTrip,
    saveRememberedFamily,
    requestDeleteTrip,
    cancelConfirm,
    executeConfirm,
    clearAccountError: () => setAccountError(null),
  };
}
