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
} from './firestoreTrips';
import { formatFirestoreErrorForUser } from './firebase';
import { googleSignIn, initAuth, logoutGoogle } from './googleAuth';
import type {
  CloudTripRecord,
  FamilyMember,
  ThemeId,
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
    saveRememberedFamily,
    requestDeleteTrip,
    cancelConfirm,
    executeConfirm,
    clearAccountError: () => setAccountError(null),
  };
}
