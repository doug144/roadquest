import React, { useEffect, useRef, useState } from 'react';
import { listOfflineBundles } from '../lib/offline';
import type { SavedConnectedTrip } from '../lib/sessionPersistence';
import type { RoadQuestAccountController } from '../lib/useRoadQuestAccount';
import type { OfflineTripBundle } from '../types/trip';
import { AppHub } from './AppHub';
import { LandingPage } from './LandingPage';

interface RoomGatewayProps {
  isOnline: boolean;
  apiKey: string;
  account: RoadQuestAccountController;
  surface: 'landing' | 'app';
  showCreate: boolean;
  connectedTrips: SavedConnectedTrip[];
  onNavigateGateway: (
    nextSurface: 'landing' | 'app',
    nextShowCreate: boolean,
    options?: { replace?: boolean }
  ) => void;
  onRemoveConnectedTrip: (roomCodeOrTripId: string) => void;
  onJoinRoom: (
    opts: {
      roomCode?: string;
      kidPin?: string;
      tripId?: string;
      parentToken?: string;
    },
    mode: 'tablet' | 'parent'
  ) => void;
}

export const RoomGateway: React.FC<RoomGatewayProps> = ({
  isOnline,
  apiKey,
  account,
  surface,
  showCreate,
  connectedTrips,
  onNavigateGateway,
  onRemoveConnectedTrip,
  onJoinRoom,
}) => {
  const [offlineTrips, setOfflineTrips] = useState<OfflineTripBundle[]>([]);
  const [createNonce, setCreateNonce] = useState(0);
  const prevSignedInRef = useRef(account.isSignedIn);

  useEffect(() => {
    void listOfflineBundles().then(setOfflineTrips);
  }, []);

  // Automatically enter the App Hub when signing in, and return to Landing on sign-out
  useEffect(() => {
    if (account.isSignedIn && !prevSignedInRef.current) {
      onNavigateGateway('app', false, { replace: true });
    } else if (!account.isSignedIn && prevSignedInRef.current) {
      onNavigateGateway('landing', false, { replace: true });
    }
    prevSignedInRef.current = account.isSignedIn;
  }, [account.isSignedIn, onNavigateGateway]);

  if (surface === 'app') {
    return (
      <AppHub
        isOnline={isOnline}
        apiKey={apiKey}
        account={account}
        offlineTrips={offlineTrips}
        onRefreshOfflineTrips={setOfflineTrips}
        connectedTrips={connectedTrips}
        onRemoveConnectedTrip={onRemoveConnectedTrip}
        showCreate={showCreate}
        onSetShowCreate={(nextShow) => {
          onNavigateGateway('app', nextShow);
        }}
        createNonce={createNonce}
        onShowLanding={() => {
          onNavigateGateway('landing', false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onJoinRoom={onJoinRoom}
      />
    );
  }

  return (
    <LandingPage
      isOnline={isOnline}
      account={account}
      offlineTrips={offlineTrips}
      onRefreshOfflineTrips={setOfflineTrips}
      connectedTrips={connectedTrips}
      onRemoveConnectedTrip={onRemoveConnectedTrip}
      onStartCreateTrip={() => {
        setCreateNonce((n) => n + 1);
        onNavigateGateway('app', true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onOpenAppHub={() => {
        onNavigateGateway('app', false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onJoinRoom={onJoinRoom}
    />
  );
};

