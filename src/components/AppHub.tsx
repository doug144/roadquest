import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BookmarkCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudDownload,
  Copy,
  KeyRound,
  LogOut,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Shield,
  Tablet,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { THEME_LIST, THEMES } from '../data/themes';
import { createCloudTrip, joinRoomWithCodeAndPin } from '../lib/api';
import { formatFirestoreErrorForUser } from '../lib/firebase';
import {
  fetchTripById,
  generateUniqueRoomCode,
  normalizePin,
  normalizeRoomCode,
  SAMPLE_DINO_CODE,
  SAMPLE_DINO_KID_PIN,
} from '../lib/firestoreTrips';
import {
  deleteOfflineBundle,
  formatBytes,
  getOfflineBundle,
  listOfflineBundles,
  saveOfflineBundle,
} from '../lib/offline';
import { exportTripToPdf } from '../lib/tripPdf';
import type { SavedConnectedTrip } from '../lib/sessionPersistence';
import {
  compareTripsByDate,
  fillConsecutiveDayDates,
  formatTripDateCompact,
  formatTripDateRangeLabel,
  formatTripDateShort,
  getOrderedDayDates,
  getTodayIsoDate,
  getTripEndDateIso,
  hasTripDatePassed,
  resolveNormalizedDates,
  sanitizeDayDates,
  sanitizeTripDate,
} from '../lib/tripDates';
import { parseImportedTripJson, resetTripRoomProgress } from '../lib/tripTransfer';
import type { RoadQuestAccountController } from '../lib/useRoadQuestAccount';
import type {
  DeviceProfile,
  FamilyMember,
  OfflineTripBundle,
  ThemeId,
  TripRoom,
  VehicleIconConfig,
} from '../types/trip';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PlaceSearchInput, type SelectedPlaceResult } from './PlaceSearchInput';
import { PWAInstallButton } from './PWAInstallButton';
import { TripVehicleIllustration } from './ThemeArt';
import { VehicleIconPicker } from './VehicleIconPicker';

interface AppHubProps {
  isOnline: boolean;
  apiKey: string;
  account: RoadQuestAccountController;
  offlineTrips: OfflineTripBundle[];
  onRefreshOfflineTrips: (next: OfflineTripBundle[]) => void;
  connectedTrips: SavedConnectedTrip[];
  onRemoveConnectedTrip: (roomCodeOrTripId: string) => void;
  showCreate: boolean;
  onSetShowCreate: (nextShow: boolean) => void;
  createNonce: number;
  onShowLanding: () => void;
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

interface CopySourceOption {
  id: string;
  sourceLabel: string;
  trip: TripRoom;
}

export const AppHub: React.FC<AppHubProps> = ({
  isOnline,
  apiKey,
  account,
  offlineTrips,
  onRefreshOfflineTrips,
  connectedTrips,
  onRemoveConnectedTrip,
  showCreate,
  onSetShowCreate,
  createNonce,
  onShowLanding,
  onJoinRoom,
}) => {
  const [createStep, setCreateStep] = useState<'stops' | 'details'>('stops');

  // Step 1: Start & End stops
  const [startStop, setStartStop] = useState<SelectedPlaceResult | null>(null);
  const [endStop, setEndStop] = useState<SelectedPlaceResult | null>(null);

  // Step 2: Details, PINs & Family
  const [newTitle, setNewTitle] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newKidPin, setNewKidPin] = useState('');
  const [newParentPin, setNewParentPin] = useState('');
  const [newTheme, setNewTheme] = useState<ThemeId>('dino');
  const [newTotalDays, setNewTotalDays] = useState<number>(1);
  const [newTripDate, setNewTripDate] = useState<string>(() => getTodayIsoDate());
  const [newDayDates, setNewDayDates] = useState<Record<string, string>>(() => ({
    '1': getTodayIsoDate(),
  }));
  const [tripSortOrder, setTripSortOrder] = useState<'asc' | 'desc'>('desc');
  const [newVehicleIcon, setNewVehicleIcon] = useState<VehicleIconConfig>({
    type: 'theme',
  });
  const [parentNames, setParentNames] = useState('Mom, Dad');
  const [kidNames, setKidNames] = useState('Leo, Maya');
  const [familyTouched, setFamilyTouched] = useState(false);

  // Copy from Previous Trip
  const [copySourceId, setCopySourceId] = useState<string>('');
  const [copySnacks, setCopySnacks] = useState(true);
  const [copyBingo, setCopyBingo] = useState(true);
  const [copyMilestones, setCopyMilestones] = useState(false);
  const [copyTheme, setCopyTheme] = useState(false);
  const [copyFamily, setCopyFamily] = useState(false);
  const [selectedCopyProfileIds, setSelectedCopyProfileIds] = useState<string[]>([]);
  const [activeSectionOpen, setActiveSectionOpen] = useState(true);
  const [completedSectionOpen, setCompletedSectionOpen] = useState<boolean | null>(null);
  const [closingTripId, setClosingTripId] = useState<string | null>(null);
  const [closeTripError, setCloseTripError] = useState<string | null>(null);
  const [dismissedCloseOfferIds, setDismissedCloseOfferIds] = useState<
    Record<string, boolean>
  >({});

  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importedTrip, setImportedTrip] = useState<TripRoom | null>(null);
  const [resetImportedProgress, setResetImportedProgress] = useState(true);
  const [pdfBusyRoom, setPdfBusyRoom] = useState<string | null>(null);

  // Claim Existing Trip form
  const [claimCode, setClaimCode] = useState('');
  const [claimPin, setClaimPin] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [claimStatus, setClaimStatus] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  // Quick Join Any Trip by Code
  const [joinCode, setJoinCode] = useState('');
  const [joinPin, setJoinPin] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joiningMode, setJoiningMode] = useState<'tablet' | 'parent' | null>(null);

  useEffect(() => {
    if (createNonce > 0) {
      setCreateStep('stops');
      setCreateError(null);
    }
  }, [createNonce]);

  // Pre-fill remembered family from user profile when loaded
  useEffect(() => {
    if (
      familyTouched ||
      importedTrip ||
      account.rememberedFamily.length === 0
    ) {
      return;
    }
    const parents = account.rememberedFamily
      .filter((f) => f.role === 'parent')
      .map((f) => f.name)
      .join(', ');
    const kids = account.rememberedFamily
      .filter((f) => f.role === 'kid')
      .map((f) => f.name)
      .join(', ');
    if (parents) setParentNames(parents);
    if (kids) setKidNames(kids);
    if (account.userProfile?.preferredTheme) {
      setNewTheme(account.userProfile.preferredTheme);
    }
  }, [
    account.rememberedFamily,
    account.userProfile,
    familyTouched,
    importedTrip,
  ]);

  const copySources = useMemo<CopySourceOption[]>(() => {
    const items: CopySourceOption[] = [];
    const seenIds = new Set<string>();

    for (const rec of account.claimedTrips) {
      seenIds.add(rec.tripId);
      items.push({
        id: `cloud:${rec.tripId}`,
        sourceLabel: `Cloud · ${rec.room.title} (${rec.room.roomCode})`,
        trip: rec.room,
      });
    }

    for (const o of offlineTrips) {
      if (o.tripId && seenIds.has(o.tripId)) continue;
      const code = o.roomCode.toUpperCase();
      items.push({
        id: `offline:${code}`,
        sourceLabel: `Offline · ${o.tripSnapshot.title} (${code})`,
        trip: o.tripSnapshot,
      });
    }

    return items;
  }, [account.claimedTrips, offlineTrips]);

  const selectedCopySource = useMemo(
    () => copySources.find((c) => c.id === copySourceId)?.trip ?? null,
    [copySources, copySourceId]
  );

  const visibleConnectedTrips = useMemo(() => {
    if (!account.isSignedIn || account.claimedTrips.length === 0) {
      return connectedTrips;
    }
    const claimedIds = new Set(account.claimedTrips.map((rec) => rec.tripId));
    const claimedCodes = new Set(
      account.claimedTrips.map((rec) => rec.room.roomCode.toUpperCase())
    );
    return connectedTrips.filter((saved) => {
      if (saved.tripId && claimedIds.has(saved.tripId)) return false;
      if (claimedCodes.has(saved.roomCode.toUpperCase())) return false;
      return true;
    });
  }, [account.isSignedIn, account.claimedTrips, connectedTrips]);

  const sortedClaimedTrips = useMemo(
    () =>
      [...account.claimedTrips].sort((a, b) =>
        compareTripsByDate(a.room, b.room, tripSortOrder)
      ),
    [account.claimedTrips, tripSortOrder]
  );

  const activeClaimedTrips = useMemo(
    () => sortedClaimedTrips.filter((rec) => !rec.room.completed),
    [sortedClaimedTrips]
  );

  const completedClaimedTrips = useMemo(
    () => sortedClaimedTrips.filter((rec) => Boolean(rec.room.completed)),
    [sortedClaimedTrips]
  );

  const isCompletedSectionOpen =
    completedSectionOpen ??
    (activeClaimedTrips.length === 0 && completedClaimedTrips.length > 0);

  const sortedVisibleConnectedTrips = useMemo(() => {
    const offlineByCode = new Map(
      offlineTrips.map((b) => [b.roomCode.toUpperCase(), b.tripSnapshot])
    );
    return [...visibleConnectedTrips].sort((a, b) => {
      const snapA = offlineByCode.get(a.roomCode.toUpperCase());
      const snapB = offlineByCode.get(b.roomCode.toUpperCase());
      return compareTripsByDate(
        {
          tripDate: a.tripDate ?? snapA?.tripDate,
          dayDates: a.dayDates ?? snapA?.dayDates,
          totalDays: a.totalDays ?? snapA?.totalDays,
          updatedAt: a.lastConnectedAt,
        },
        {
          tripDate: b.tripDate ?? snapB?.tripDate,
          dayDates: b.dayDates ?? snapB?.dayDates,
          totalDays: b.totalDays ?? snapB?.totalDays,
          updatedAt: b.lastConnectedAt,
        },
        tripSortOrder
      );
    });
  }, [visibleConnectedTrips, offlineTrips, tripSortOrder]);

  const sortedOfflineTrips = useMemo(
    () =>
      [...offlineTrips].sort((a, b) =>
        compareTripsByDate(a.tripSnapshot, b.tripSnapshot, tripSortOrder)
      ),
    [offlineTrips, tripSortOrder]
  );

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCreateError(null);
    try {
      const text = await file.text();
      const parsed = parseImportedTripJson(text, { resetProgress: false });
      const parsedDays = parsed.totalDays || 1;
      const resolvedDates = resolveNormalizedDates({
        tripDate: parsed.tripDate,
        dayDates: parsed.dayDates,
        totalDays: parsedDays,
      });
      setImportedTrip(parsed);
      setNewTitle(parsed.title);
      setNewTheme(parsed.theme);
      setNewTotalDays(parsedDays);
      setNewTripDate(resolvedDates.tripDate || '');
      setNewDayDates(resolvedDates.dayDates);
      setNewVehicleIcon(parsed.vehicleIcon || { type: 'theme' });
      setParentNames(
        parsed.family
          .filter((f) => f.role === 'parent')
          .map((f) => f.name)
          .join(', ')
      );
      setKidNames(
        parsed.family
          .filter((f) => f.role === 'kid')
          .map((f) => f.name)
          .join(', ')
      );
      setCreateStep('details');
    } catch (err) {
      setImportedTrip(null);
      setCreateError(err instanceof Error ? err.message : 'Invalid trip file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleContinueFromStops = () => {
    setCreateError(null);
    if (!startStop || !endStop) {
      setCreateError('Please choose both a Start Stop and an End Stop first.');
      return;
    }
    if (!newTitle.trim()) {
      setNewTitle(`${startStop.name} to ${endStop.name}`);
    }
    setCreateStep('details');
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!importedTrip && (!startStop || !endStop)) {
      setCreateError('Please choose both a Start Stop and an End Stop.');
      setCreateStep('stops');
      return;
    }
    if (newKidPin.trim().length < 4) {
      setCreateError('Please set a Kid Trip Access PIN of at least 4 characters.');
      return;
    }
    if (newParentPin.trim().length < 4) {
      setCreateError(
        'Please set a separate Management PIN of at least 4 characters.'
      );
      return;
    }

    const palette = [
      '#C2592B',
      '#2563EB',
      '#16A34A',
      '#D97706',
      '#DB2777',
      '#7C3AED',
    ];

    let family: FamilyMember[];
    if (
      selectedCopySource &&
      copyFamily &&
      selectedCopySource.family.length > 0
    ) {
      family = selectedCopySource.family.map((m, i) => ({
        ...m,
        id: `fam-c-${i}-${Date.now()}`,
      }));
    } else {
      const pList = parentNames
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const kList = kidNames
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const rememberedByName = new Map(
        account.rememberedFamily.map((m) => [m.name.toLowerCase(), m])
      );

      family = [
        ...pList.map((name, i) => {
          const prev = rememberedByName.get(name.toLowerCase());
          return {
            id: `fam-p-${i}-${Date.now()}`,
            name,
            role: 'parent' as const,
            favoriteVibe: prev?.favoriteVibe || 'Road Trip Classics',
            color: prev?.color || palette[i % palette.length],
          };
        }),
        ...kList.map((name, i) => {
          const prev = rememberedByName.get(name.toLowerCase());
          return {
            id: `fam-k-${i}-${Date.now()}`,
            name,
            role: 'kid' as const,
            favoriteVibe: prev?.favoriteVibe || 'Adventure Sing-Alongs',
            color: prev?.color || palette[(pList.length + i) % palette.length],
          };
        }),
      ];
    }

    if (family.length === 0) {
      family.push({
        id: `fam-0-${Date.now()}`,
        name: 'Family DJ',
        role: 'parent',
        favoriteVibe: 'Road Trip Mix',
        color: '#C2592B',
      });
    }

    setCreating(true);
    try {
      const typedCode = normalizeRoomCode(newCode);
      if (newCode.trim() && typedCode.length < 3) {
        throw new Error('Trip Code must be at least 3 letters or numbers.');
      }
      const code = typedCode || (await generateUniqueRoomCode());

      const preparedImport = importedTrip
        ? resetImportedProgress
          ? resetTripRoomProgress(importedTrip)
          : importedTrip
        : undefined;

      const chosenTheme: ThemeId =
        selectedCopySource && copyTheme ? selectedCopySource.theme : newTheme;

      const normalizedCreateDates = resolveNormalizedDates({
        tripDate: newTripDate,
        dayDates: newDayDates,
        totalDays: newTotalDays,
      });

      const copiedDeviceProfiles: DeviceProfile[] | undefined =
        selectedCopySource &&
        selectedCopySource.deviceProfiles &&
        selectedCopySource.deviceProfiles.length > 0 &&
        selectedCopyProfileIds.length > 0
          ? selectedCopySource.deviceProfiles
              .filter((p) => selectedCopyProfileIds.includes(p.id))
              .map((p) => ({
                id: p.id,
                name: p.name,
                theme: p.theme,
                bingoSpottedIds: [],
                bingoScore: 0,
                spottedPlates: [],
                triviaAnswers: {},
                lastActiveAt: new Date().toISOString(),
              }))
          : undefined;

      const { record, parentToken } = await createCloudTrip({
        roomCode: code,
        kidAccessPin: newKidPin.trim(),
        parentPin: newParentPin.trim(),
        title:
          newTitle.trim() ||
          (startStop && endStop
            ? `${startStop.name} to ${endStop.name}`
            : 'Family Road Adventure'),
        theme: chosenTheme,
        vehicleIcon: newVehicleIcon,
        totalDays: newTotalDays,
        tripDate: normalizedCreateDates.tripDate,
        dayDates: normalizedCreateDates.dayDates,
        family,
        startStop: startStop ?? undefined,
        endStop: endStop ?? undefined,
        snacks:
          selectedCopySource && copySnacks
            ? selectedCopySource.snacks
            : undefined,
        bingoItems:
          selectedCopySource && copyBingo
            ? selectedCopySource.bingo.items
            : undefined,
        milestones:
          selectedCopySource && copyMilestones
            ? selectedCopySource.milestones
            : undefined,
        deviceProfiles: copiedDeviceProfiles,
        importedTrip: preparedImport,
      });

      if (account.isSignedIn) {
        void account.refreshAccount();
      }

      onJoinRoom(
        {
          roomCode: record.room.roomCode,
          kidPin: newKidPin.trim(),
          tripId: record.tripId,
          parentToken,
        },
        'parent'
      );
    } catch (err) {
      setCreateError(
        formatFirestoreErrorForUser(err, 'Unable to create trip.')
      );
    } finally {
      setCreating(false);
    }
  };

  const handleClaimTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimStatus(null);
    setClaiming(true);
    try {
      const record = await account.claimTripWithPin(claimCode, claimPin);
      setClaimStatus(
        `Claimed "${record.room.title}" (${record.room.roomCode}) onto your account!`
      );
      setClaimCode('');
      setClaimPin('');
    } catch (err) {
      setClaimError(
        formatFirestoreErrorForUser(err, 'Could not claim that trip.')
      );
    } finally {
      setClaiming(false);
    }
  };

  const handleQuickJoin = async (targetMode: 'tablet' | 'parent') => {
    setJoinError(null);
    const code = normalizeRoomCode(joinCode);
    const pin = normalizePin(joinPin);
    if (code.length < 3) {
      setJoinError('Enter a valid Trip Code.');
      return;
    }
    if (pin.length < 4) {
      setJoinError('Enter the 4+ character Kid Trip PIN.');
      return;
    }

    if (!isOnline) {
      const offlineMatch = offlineTrips.find(
        (b) => b.roomCode.toUpperCase() === code
      );
      if (!offlineMatch) {
        setJoinError('Offline: this trip is not downloaded on this device.');
        return;
      }
      onJoinRoom(
        { roomCode: code, kidPin: pin, tripId: offlineMatch.tripId },
        targetMode
      );
      return;
    }

    setJoiningMode(targetMode);
    try {
      const record = await joinRoomWithCodeAndPin(code, pin);
      onJoinRoom(
        { roomCode: record.room.roomCode, kidPin: pin, tripId: record.tripId },
        targetMode
      );
    } catch (err) {
      setJoinError(
        formatFirestoreErrorForUser(
          err,
          'Could not find a trip matching that Trip Code and Trip PIN.'
        )
      );
    } finally {
      setJoiningMode(null);
    }
  };

  const handleSelectCopySource = (sourceId: string) => {
    setCopySourceId(sourceId);
    const sourceTrip = copySources.find((c) => c.id === sourceId)?.trip;
    setSelectedCopyProfileIds(
      (sourceTrip?.deviceProfiles || []).map((p) => p.id)
    );
  };

  const startCopyNewTripFrom = (sourceId: string) => {
    const today = getTodayIsoDate();
    setImportedTrip(null);
    setStartStop(null);
    setEndStop(null);
    setNewTitle('');
    setNewTripDate(today);
    setNewDayDates({ '1': today });
    handleSelectCopySource(sourceId);
    setCopySnacks(true);
    setCopyBingo(true);
    setCreateStep('stops');
    onSetShowCreate(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderStopsInputs = () => (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-[#526075] mb-1">
          1. Start Stop
        </label>
        <PlaceSearchInput
          apiKey={apiKey}
          isOnline={isOnline}
          withApiProvider={false}
          selectedPlace={startStop}
          onClear={() => setStartStop(null)}
          onPlaceSelected={(place) => setStartStop(place)}
          placeholder="Search starting city or address..."
          manualButtonLabel="Set Start Stop"
        />
      </div>

      {startStop && endStop && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              const prevStart = startStop;
              setStartStop(endStop);
              setEndStop(prevStart);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] text-xs font-semibold text-[#526075] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Swap Start &amp; End</span>
          </button>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-[#526075] mb-1">
          2. End Stop (Destination)
        </label>
        <PlaceSearchInput
          apiKey={apiKey}
          isOnline={isOnline}
          withApiProvider={false}
          selectedPlace={endStop}
          onClear={() => setEndStop(null)}
          onPlaceSelected={(place) => setEndStop(place)}
          placeholder="Search final destination..."
          manualButtonLabel="Set End Stop"
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F3EA] text-[#17253B] flex flex-col pb-safe">
      {/* Compact Sticky App Header */}
      <header className="sticky top-0 z-30 border-b border-[#DFD5C0] bg-[#FFFDF8]/95 backdrop-blur-md px-4 sm:px-6 py-3 pt-safe">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onShowLanding}
              title="Back to RoadQuest Landing Page"
              className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 min-h-[44px]"
            >
              <img
                src="/pwa-192x192.png"
                alt="RoadQuest"
                className="w-8 h-8 object-contain shrink-0"
              />
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight">
                RoadQuest
              </span>
            </button>
            <button
              type="button"
              onClick={onShowLanding}
              className="hidden sm:inline-flex min-h-[38px] px-3 rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] text-xs font-semibold text-[#526075] items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton className="bg-[#EFE8D8] text-[#17253B] hover:bg-[#E4DAC4]" />
            {account.isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => void account.refreshAccount()}
                  disabled={account.loadingAccount}
                  title="Refresh My Trips"
                  aria-label="Refresh My Trips"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] flex items-center justify-center cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${account.loadingAccount ? 'animate-spin' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void account.signOut()}
                  title="Sign Out"
                  className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-xs font-semibold text-[#526075] hover:text-[#17253B] flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <GoogleSignInButton
                onClick={() => void account.signIn()}
                disabled={account.signingIn || !isOnline}
                label="Sign In"
                className="min-h-[44px] px-3"
              />
            )}

            <button
              type="button"
              onClick={() => {
                onSetShowCreate(!showCreate);
                setCreateStep('stops');
                setCreateError(null);
              }}
              className="min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-[#C2592B] text-white text-xs sm:text-sm font-semibold hover:opacity-95 whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              {showCreate ? (
                <>
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Close Builder</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>New Trip</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {!isOnline && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start sm:items-center gap-3 text-sm text-amber-950">
            <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Offline mode: open your downloaded trips below or switch back when
              online to create or claim cloud trips.
            </span>
          </div>
        )}

        {account.accountError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 flex items-center justify-between gap-2">
            <span>{account.accountError}</span>
            <button
              type="button"
              onClick={account.clearAccountError}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* FOCUSED CREATE TRIP WIZARD */}
        {showCreate && (
          <section className="rounded-3xl border-2 border-[#C2592B]/35 bg-[#FFFDF8] p-5 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFD5C0]">
              <div className="flex items-center gap-2.5">
                {createStep === 'details' && !importedTrip && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateStep('stops');
                      setCreateError(null);
                    }}
                    aria-label="Back to start and end stops"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white flex items-center justify-center cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <div className="text-xs font-bold text-[#C2592B]">
                    {importedTrip
                      ? 'Imported Trip Setup'
                      : createStep === 'stops'
                        ? 'Create Trip · Step 1 of 2: Route Endpoints'
                        : 'Create Trip · Step 2 of 2: Details & Car Icon'}
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold">
                    {createStep === 'stops' && !importedTrip
                      ? 'Where Are You Driving?'
                      : 'Finish Your New Trip'}
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#C2592B]" />
                  <span>Import .json</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onSetShowCreate(false)}
                  aria-label="Close trip builder"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {createStep === 'stops' && !importedTrip ? (
              <div className="max-w-2xl space-y-4">
                <p className="text-xs sm:text-sm text-[#526075] leading-relaxed">
                  Pick your <strong>Start Stop</strong> and{' '}
                  <strong>End Stop</strong> first. New trips start clean with
                  only these two stops—you can add intermediate stops, stories,
                  and snacks right after.
                </p>

                {renderStopsInputs()}

                {createError && (
                  <p className="text-xs font-semibold text-rose-600">
                    {createError}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleContinueFromStops}
                  disabled={!startStop || !endStop}
                  className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#C2592B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <span>Continue to Trip Details</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateTrip} className="space-y-4">
                {!importedTrip && startStop && endStop && (
                  <div className="rounded-xl border border-[#DFD5C0] bg-[#F7F3EA] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="min-w-0 truncate font-semibold">
                      <MapPin className="w-3.5 h-3.5 inline mr-1.5 text-[#C2592B]" />
                      {startStop.name} → {endStop.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateStep('stops')}
                      className="text-[#C2592B] font-semibold underline shrink-0 cursor-pointer"
                    >
                      Edit Stops
                    </button>
                  </div>
                )}

                {importedTrip && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-2">
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>
                        Imported: {importedTrip.title} ({importedTrip.stops.length}{' '}
                        stops)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setImportedTrip(null);
                          setCreateStep('stops');
                        }}
                        className="underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resetImportedProgress}
                        onChange={(e) =>
                          setResetImportedProgress(e.target.checked)
                        }
                        className="rounded accent-emerald-700"
                      />
                      <span>Reset progress &amp; milestones to start</span>
                    </label>
                  </div>
                )}

                {!importedTrip && copySources.length > 0 && (
                  <div className="rounded-xl border border-[#DFD5C0] bg-[#F7F3EA] p-3.5 space-y-2.5">
                    <label className="block text-xs font-semibold text-[#17253B]">
                      Copy From Previous Trip (Optional)
                    </label>
                    <select
                      value={copySourceId}
                      onChange={(e) => handleSelectCopySource(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-xs"
                    >
                      <option value="">
                        Start fresh (no copied snacks or bingo)
                      </option>
                      {copySources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.sourceLabel}
                        </option>
                      ))}
                    </select>

                    {selectedCopySource && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                          <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={copySnacks}
                              onChange={(e) => setCopySnacks(e.target.checked)}
                              className="accent-[#C2592B] w-4 h-4"
                            />
                            <span>
                              Snacks ({selectedCopySource.snacks.length})
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={copyBingo}
                              onChange={(e) => setCopyBingo(e.target.checked)}
                              className="accent-[#C2592B] w-4 h-4"
                            />
                            <span>
                              Custom Bingo ({selectedCopySource.bingo.items.length})
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={copyMilestones}
                              onChange={(e) => setCopyMilestones(e.target.checked)}
                              className="accent-[#C2592B] w-4 h-4"
                            />
                            <span>
                              Milestones ({selectedCopySource.milestones.length})
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={copyFamily}
                              onChange={(e) => setCopyFamily(e.target.checked)}
                              className="accent-[#C2592B] w-4 h-4"
                            />
                            <span>
                              Family ({selectedCopySource.family.length})
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                            <input
                              type="checkbox"
                              checked={copyTheme}
                              onChange={(e) => setCopyTheme(e.target.checked)}
                              className="accent-[#C2592B] w-4 h-4"
                            />
                            <span>
                              Theme ({THEMES[selectedCopySource.theme].name})
                            </span>
                          </label>
                        </div>

                        <div className="rounded-xl border border-[#DFD5C0] bg-white p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-[#17253B] flex items-center gap-1.5">
                              <Tablet className="w-3.5 h-3.5 text-[#C2592B]" />
                              <span>
                                Assign to Connected Kid Profiles (
                                {selectedCopyProfileIds.length}/
                                {selectedCopySource.deviceProfiles?.length || 0})
                              </span>
                            </div>
                            {(selectedCopySource.deviceProfiles?.length || 0) > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const allIds = (
                                    selectedCopySource.deviceProfiles || []
                                  ).map((p) => p.id);
                                  setSelectedCopyProfileIds(
                                    selectedCopyProfileIds.length === allIds.length
                                      ? []
                                      : allIds
                                  );
                                }}
                                className="text-[11px] font-semibold text-[#C2592B] hover:underline cursor-pointer"
                              >
                                {selectedCopyProfileIds.length ===
                                (selectedCopySource.deviceProfiles?.length || 0)
                                  ? 'Clear All'
                                  : 'Select All'}
                              </button>
                            )}
                          </div>

                          {!selectedCopySource.deviceProfiles ||
                          selectedCopySource.deviceProfiles.length === 0 ? (
                            <p className="text-[11px] text-[#526075]">
                              No connected kid profiles were saved on that trip yet.
                            </p>
                          ) : (
                            <>
                              <div className="flex flex-wrap gap-2">
                                {selectedCopySource.deviceProfiles.map((prof) => {
                                  const checked = selectedCopyProfileIds.includes(prof.id);
                                  const themeName =
                                    THEMES[prof.theme]?.name || prof.theme;
                                  return (
                                    <label
                                      key={prof.id}
                                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                                        checked
                                          ? 'border-[#C2592B] bg-[#FFF8F4] text-[#17253B] font-semibold'
                                          : 'border-[#DFD5C0] bg-[#F7F3EA] text-[#526075]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          setSelectedCopyProfileIds((prev) =>
                                            prev.includes(prof.id)
                                              ? prev.filter((id) => id !== prof.id)
                                              : [...prev, prof.id]
                                          )
                                        }
                                        className="accent-[#C2592B] w-4 h-4"
                                      />
                                      <span>{prof.name}</span>
                                      <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-white border border-[#DFD5C0] text-[#526075]">
                                        {themeName}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                              <p className="text-[11px] text-[#526075]">
                                Selected kids keep their trip profile and theme on this new trip with fresh Bingo, Plates &amp; Trivia.
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Trip Title
                    </label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Yellowstone Quest"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Trip Code (Unique or auto)
                    </label>
                    <input
                      type="text"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                      placeholder="ROAD88 (auto if blank)"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Kid Trip PIN (4+ chars)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newKidPin}
                      onChange={(e) => setNewKidPin(e.target.value)}
                      placeholder="For kids to join trip view"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Management PIN (4+ chars)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newParentPin}
                      onChange={(e) => setNewParentPin(e.target.value)}
                      placeholder="Locks management view"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm"
                    />
                  </div>
                </div>

                {!(selectedCopySource && copyFamily) && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#526075] mb-1">
                          Parent Names
                        </label>
                        <input
                          type="text"
                          value={parentNames}
                          onChange={(e) => {
                            setFamilyTouched(true);
                            setParentNames(e.target.value);
                          }}
                          placeholder="Mom, Dad"
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#526075] mb-1">
                          Kid Names
                        </label>
                        <input
                          type="text"
                          value={kidNames}
                          onChange={(e) => {
                            setFamilyTouched(true);
                            setKidNames(e.target.value);
                          }}
                          placeholder="Leo, Maya"
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                        />
                      </div>
                    </div>
                    {account.rememberedFamily.length > 0 && !familyTouched && (
                      <div className="text-[11px] text-emerald-700 font-medium">
                        Pre-filled from your remembered family profile
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {!(selectedCopySource && copyTheme) && (
                    <div>
                      <label className="block text-xs font-semibold text-[#526075] mb-1">
                        Starter Theme
                      </label>
                      <select
                        value={newTheme}
                        onChange={(e) => setNewTheme(e.target.value as ThemeId)}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                      >
                        {THEME_LIST.map((th) => (
                          <option key={th.id} value={th.id}>
                            {th.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Trip Length (Days)
                    </label>
                    <select
                      value={newTotalDays}
                      onChange={(e) => {
                        const nextDays = Number(e.target.value) || 1;
                        setNewTotalDays(nextDays);
                        const nextMap = sanitizeDayDates(newDayDates, nextDays, newTripDate);
                        setNewDayDates(nextMap);
                        if (nextDays === 1) {
                          setNewTripDate(nextMap['1'] || sanitizeTripDate(newTripDate) || '');
                        }
                      }}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                    >
                      {Array.from({ length: 14 }, (_, i) => i + 1).map(
                        (day) => (
                          <option key={day} value={day}>
                            {day === 1
                              ? '1 Day (Single-day trip)'
                              : `${day} Days (Multi-day)`}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  {newTotalDays === 1 && (
                    <div>
                      <label className="block text-xs font-semibold text-[#526075] mb-1">
                        Trip Date
                      </label>
                      <input
                        type="date"
                        value={newTripDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewTripDate(val);
                          setNewDayDates(val ? { '1': val } : {});
                        }}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white text-base sm:text-sm"
                      />
                    </div>
                  )}
                </div>

                {newTotalDays > 1 && (
                  <div className="rounded-xl border border-[#DFD5C0] bg-[#F7F3EA] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#17253B] flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-[#C2592B]" />
                          <span>Dates for Each Day</span>
                        </div>
                        <p className="text-[11px] text-[#526075]">
                          Pick any date for each day — days do not need to be consecutive.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const anchor =
                            sanitizeTripDate(newDayDates['1']) ||
                            sanitizeTripDate(newTripDate) ||
                            getTodayIsoDate();
                          const filled = fillConsecutiveDayDates(anchor, newTotalDays);
                          setNewDayDates(filled);
                          setNewTripDate(filled['1'] || anchor);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#DFD5C0] bg-white hover:bg-[#FFFDF8] text-[11px] font-semibold text-[#17253B] cursor-pointer"
                      >
                        Auto-fill consecutive
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {Array.from({ length: newTotalDays }, (_, idx) => idx + 1).map((dayNum) => {
                        const key = String(dayNum);
                        const dayVal = newDayDates[key] || '';
                        return (
                          <div
                            key={dayNum}
                            className="flex items-center gap-2 rounded-lg border border-[#DFD5C0] bg-white px-2.5 py-1.5"
                          >
                            <span className="text-xs font-bold text-[#C2592B] shrink-0 min-w-[44px]">
                              Day {dayNum}
                            </span>
                            <input
                              type="date"
                              value={dayVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewDayDates((prev) => {
                                  const next = { ...prev };
                                  if (val) {
                                    next[key] = val;
                                  } else {
                                    delete next[key];
                                  }
                                  return next;
                                });
                                if (dayNum === 1) {
                                  setNewTripDate(val);
                                }
                              }}
                              aria-label={`Day ${dayNum} date`}
                              className="flex-1 min-w-0 min-h-[34px] text-xs bg-transparent text-[#17253B] focus:outline-none"
                            />
                            {dayVal && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewDayDates((prev) => {
                                    const next = { ...prev };
                                    delete next[key];
                                    return next;
                                  });
                                  if (dayNum === 1) {
                                    setNewTripDate('');
                                  }
                                }}
                                aria-label={`Clear Day ${dayNum} date`}
                                className="p-1 text-[#526075] hover:text-rose-600 cursor-pointer shrink-0"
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

                <div>
                  <label className="block text-xs font-semibold text-[#526075] mb-1.5">
                    Default Map Car Icon
                  </label>
                  <VehicleIconPicker
                    theme={
                      selectedCopySource && copyTheme
                        ? selectedCopySource.theme
                        : newTheme
                    }
                    value={newVehicleIcon}
                    onChange={setNewVehicleIcon}
                    compact
                  />
                </div>

                {createError && (
                  <p className="text-xs font-semibold text-rose-600">
                    {createError}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={creating || !isOnline}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#C2592B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {creating
                        ? 'Creating Trip...'
                        : 'Create Trip & Open Management'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* MAIN APP WORKSPACE: MY TRIPS + CLAIM A TRIP + QUICK JOIN */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT / MAIN COLUMN: MY TRIPS */}
          <div className="lg:col-span-8 space-y-6">
            <section className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#EFE8D8] text-[#C2592B] flex items-center justify-center shrink-0">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <h1 className="font-display text-xl sm:text-2xl font-bold">
                      My Trips
                    </h1>
                    <p className="text-xs text-[#526075]">
                      {account.isSignedIn && account.user
                        ? `Signed in as ${account.user.displayName || account.user.email}`
                        : 'Sign in with Google to save trips across devices and claim shared family trips.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(account.claimedTrips.length > 1 ||
                    visibleConnectedTrips.length > 1 ||
                    offlineTrips.length > 1) && (
                    <button
                      type="button"
                      onClick={() =>
                        setTripSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                      }
                      title="Toggle trip date sort order"
                      className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white hover:bg-[#F7F3EA] text-xs font-semibold text-[#17253B] flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#C2592B]" />
                      <span>
                        {tripSortOrder === 'asc'
                          ? 'Date: Earliest First'
                          : 'Date: Latest First'}
                      </span>
                    </button>
                  )}
                  {!showCreate && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetShowCreate(true);
                        setCreateStep('stops');
                        setCreateError(null);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#C2592B] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create Trip</span>
                    </button>
                  )}
                </div>
              </div>

              {!account.isSignedIn ? (
                <div className="rounded-2xl border border-dashed border-[#DFD5C0] bg-[#F7F3EA] p-6 text-center space-y-3">
                  <p className="text-sm text-[#526075]">
                    Sign in with Google to view your saved cloud trips, remember
                    your family roster, or claim an existing trip.
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton
                      onClick={() => void account.signIn()}
                      disabled={account.signingIn || !isOnline}
                      label="Sign in with Google"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Remembered Family Strip */}
                  <div className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] px-4 py-3 flex items-start sm:items-center gap-2.5">
                    <Users className="w-4 h-4 text-[#C2592B] shrink-0 mt-0.5 sm:mt-0" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-bold text-[#17253B]">
                        Remembered Family:{' '}
                      </span>
                      {account.rememberedFamily.length > 0 ? (
                        <span className="text-[#526075]">
                          {account.rememberedFamily
                            .map(
                              (m) =>
                                `${m.name} (${m.role === 'parent' ? 'Parent' : 'Kid'})`
                            )
                            .join(' · ')}
                        </span>
                      ) : (
                        <span className="text-[#526075]">
                          Save your roster inside any trip&apos;s Management view to
                          auto-fill future trips.
                        </span>
                      )}
                    </div>
                  </div>

                  {account.loadingAccount ? (
                    <div className="text-sm text-[#526075] py-6 text-center">
                      Loading your claimed trips from the cloud...
                    </div>
                  ) : account.claimedTrips.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#DFD5C0] p-6 text-center space-y-3">
                      <div className="font-display text-lg font-bold">
                        No trips in your account yet
                      </div>
                      <p className="text-sm text-[#526075] max-w-md mx-auto">
                        Create your first trip above or claim an existing trip
                        using its Trip Code and Kid PIN.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onSetShowCreate(true);
                          setCreateStep('stops');
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#C2592B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create My First Trip</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(() => {
                        const renderClaimedTripCard = (
                          record: (typeof sortedClaimedTrips)[number]
                        ) => {
                          const trip = record.room;
                          const sortedStops = [...trip.stops].sort(
                            (a, b) => a.order - b.order
                          );
                          const startName = sortedStops[0]?.name || 'Start';
                          const endName =
                            sortedStops[sortedStops.length - 1]?.name ||
                            'Destination';
                          const th = THEMES[trip.theme];
                          const uniqueOwners = Array.from(new Set(record.ownerUids));
                          const currentUid = account.user?.uid;
                          const otherCoOwnersCount = currentUid
                            ? uniqueOwners.filter((uid) => uid !== currentUid).length
                            : Math.max(0, uniqueOwners.length - 1);
                          const dateLabel = formatTripDateRangeLabel(trip);
                          const orderedDayDates =
                            (trip.totalDays || 1) > 1 ? getOrderedDayDates(trip) : [];
                          const endDateIso = getTripEndDateIso(trip);
                          const isPastDue =
                            !trip.completed &&
                            hasTripDatePassed(trip) &&
                            !dismissedCloseOfferIds[record.tripId];

                          return (
                            <div
                              key={record.tripId}
                              className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                            >
                              <div className="space-y-1">
                                <div className="text-xs font-mono-tabular text-[#526075] flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="font-bold text-[#C2592B]">
                                    Trip {trip.roomCode}
                                  </span>
                                  {dateLabel && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#DFD5C0] text-[#17253B] font-sans font-semibold">
                                      <CalendarDays className="w-3 h-3 text-[#C2592B]" />
                                      <span>{dateLabel}</span>
                                    </span>
                                  )}
                                  {trip.kidAccessPin && (
                                    <span className="inline-flex items-center gap-1">
                                      <KeyRound className="w-3 h-3" />
                                      Kid PIN {trip.kidAccessPin}
                                    </span>
                                  )}
                                  <span>· {th.name}</span>
                                  {(trip.totalDays || 1) > 1 && (
                                    <span>· {trip.totalDays} Days</span>
                                  )}
                                  {otherCoOwnersCount > 0 && (
                                    <span>
                                      · {otherCoOwnersCount} co-owner
                                      {otherCoOwnersCount === 1 ? '' : 's'}
                                    </span>
                                  )}
                                  {trip.completed && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold">
                                      Completed
                                    </span>
                                  )}
                                </div>
                                <div className="font-display font-bold text-lg sm:text-xl leading-snug">
                                  {trip.title}
                                </div>
                                <div className="text-xs text-[#526075] truncate">
                                  {startName} → {endName} ({trip.stops.length} stops
                                  · {trip.snacks.length} snacks ·{' '}
                                  {trip.bingo.items.length} bingo
                                  {(trip.deviceProfiles?.length || 0) > 0
                                    ? ` · ${trip.deviceProfiles!.length} kid profile${trip.deviceProfiles!.length === 1 ? '' : 's'}`
                                    : ''}
                                  )
                                </div>
                                {orderedDayDates.length > 1 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {orderedDayDates.map((entry) => (
                                      <span
                                        key={entry.dayNumber}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#DFD5C0] bg-white/80 text-[11px] font-medium text-[#526075]"
                                      >
                                        <strong className="text-[#17253B]">Day {entry.dayNumber}:</strong>
                                        <span>{formatTripDateCompact(entry.date)}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {isPastDue && endDateIso && (
                                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-950">
                                  <div className="flex items-start sm:items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                                    <span>
                                      This trip&apos;s date ({formatTripDateShort(endDateIso)}) has passed. Close it to mark it completed and move it to Completed Trips?
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={!isOnline || closingTripId === record.tripId}
                                      onClick={() => {
                                        setCloseTripError(null);
                                        setClosingTripId(record.tripId);
                                        void account
                                          .closeTrip(record)
                                          .then(() => listOfflineBundles().then(onRefreshOfflineTrips))
                                          .catch((err) => {
                                            setCloseTripError(
                                              formatFirestoreErrorForUser(
                                                err,
                                                'Could not close that trip.'
                                              )
                                            );
                                          })
                                          .finally(() => setClosingTripId(null));
                                      }}
                                      className="min-h-[38px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>
                                        {closingTripId === record.tripId
                                          ? 'Closing...'
                                          : 'Close Trip'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDismissedCloseOfferIds((prev) => ({
                                          ...prev,
                                          [record.tripId]: true,
                                        }))
                                      }
                                      className="min-h-[38px] px-2.5 rounded-lg border border-amber-300 bg-white text-amber-900 text-xs font-semibold cursor-pointer hover:bg-amber-100/60"
                                    >
                                      Keep Active
                                    </button>
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJoinRoom(
                                      {
                                        tripId: record.tripId,
                                        roomCode: trip.roomCode,
                                        kidPin: trip.kidAccessPin,
                                      },
                                      'tablet'
                                    )
                                  }
                                  className="min-h-[44px] px-3.5 rounded-xl bg-[#17253B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Tablet className="w-4 h-4 shrink-0" />
                                  <span>Trip View</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJoinRoom(
                                      {
                                        tripId: record.tripId,
                                        roomCode: trip.roomCode,
                                        kidPin: trip.kidAccessPin,
                                      },
                                      'parent'
                                    )
                                  }
                                  className="min-h-[44px] px-3.5 rounded-xl bg-[#C2592B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Shield className="w-4 h-4 shrink-0" />
                                  <span>Management</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    startCopyNewTripFrom(`cloud:${record.tripId}`)
                                  }
                                  className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#FFFDF8]"
                                >
                                  <Copy className="w-3.5 h-3.5 shrink-0" />
                                  <span>Copy to New</span>
                                </button>
                                <div className="flex items-center gap-1.5 sm:ml-auto justify-end">
                                  <button
                                    type="button"
                                    disabled={
                                      pdfBusyRoom === `cloud:${record.tripId}`
                                    }
                                    onClick={() => {
                                      setPdfBusyRoom(`cloud:${record.tripId}`);
                                      void (async () => {
                                        let latestRoom = trip;
                                        if (isOnline) {
                                          try {
                                            const fresh = await fetchTripById(record.tripId);
                                            latestRoom = fresh.room;
                                            const existingOffline = await getOfflineBundle(latestRoom.roomCode);
                                            if (existingOffline) {
                                              const saved = await saveOfflineBundle(latestRoom);
                                              onRefreshOfflineTrips(
                                                offlineTrips.map((b) =>
                                                  b.roomCode === saved.roomCode ? saved : b
                                                )
                                              );
                                            }
                                          } catch {
                                            // Fall back to already-loaded record if offline or unreachable
                                          }
                                        }
                                        await exportTripToPdf(latestRoom);
                                      })().finally(() => setPdfBusyRoom(null));
                                    }}
                                    title="Export Printable Kid PDF"
                                    className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Printer className="w-4 h-4" />
                                    <span className="sm:hidden">PDF</span>
                                  </button>
                                  {otherCoOwnersCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => void account.unclaimTrip(record)}
                                      title="Remove from my list (keep for other co-parents)"
                                      className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#526075] text-xs font-semibold cursor-pointer"
                                    >
                                      Unclaim
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => account.requestDeleteTrip(record)}
                                    aria-label={`Delete ${trip.title} from cloud`}
                                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-rose-600 flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        };

                        return (
                          <>
                            {/* Active Trips Collapsible Section */}
                            <div className="rounded-2xl border border-[#DFD5C0] bg-white/70 overflow-hidden">
                              <button
                                type="button"
                                aria-expanded={activeSectionOpen}
                                onClick={() => setActiveSectionOpen((prev) => !prev)}
                                className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between gap-3 text-left bg-[#F7F3EA]/70 hover:bg-[#F7F3EA] transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2">
                                  {activeSectionOpen ? (
                                    <ChevronDown className="w-4 h-4 text-[#C2592B] shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-[#C2592B] shrink-0" />
                                  )}
                                  <span className="font-display font-bold text-sm sm:text-base text-[#17253B]">
                                    Active Trips
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFD5C0] text-xs font-mono-tabular font-bold text-[#C2592B]">
                                    {activeClaimedTrips.length}
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold text-[#526075]">
                                  {activeSectionOpen ? 'Hide' : 'Show'}
                                </span>
                              </button>

                              {activeSectionOpen && (
                                <div className="p-3 sm:p-4 space-y-3">
                                  {closeTripError && (
                                    <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
                                      <span>{closeTripError}</span>
                                      <button
                                        type="button"
                                        onClick={() => setCloseTripError(null)}
                                        className="underline cursor-pointer shrink-0"
                                      >
                                        Dismiss
                                      </button>
                                    </div>
                                  )}
                                  {activeClaimedTrips.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-[#DFD5C0] bg-[#F7F3EA]/60 p-4 text-center text-xs text-[#526075]">
                                      No active trips right now. Start a new trip above or expand Completed Trips below.
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 gap-3.5">
                                      {activeClaimedTrips.map(renderClaimedTripCard)}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Completed Trips Collapsible Section */}
                            {completedClaimedTrips.length > 0 && (
                              <div className="rounded-2xl border border-[#DFD5C0] bg-white/70 overflow-hidden">
                                <button
                                  type="button"
                                  aria-expanded={isCompletedSectionOpen}
                                  onClick={() =>
                                    setCompletedSectionOpen(!isCompletedSectionOpen)
                                  }
                                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between gap-3 text-left bg-[#F7F3EA]/70 hover:bg-[#F7F3EA] transition-colors cursor-pointer"
                                >
                                  <div className="flex items-center gap-2">
                                    {isCompletedSectionOpen ? (
                                      <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 text-emerald-700 shrink-0" />
                                    )}
                                    <span className="font-display font-bold text-sm sm:text-base text-[#17253B]">
                                      Completed Trips
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-xs font-mono-tabular font-bold text-emerald-800">
                                      {completedClaimedTrips.length}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-semibold text-[#526075]">
                                    {isCompletedSectionOpen ? 'Hide' : 'Show'}
                                  </span>
                                </button>

                                {isCompletedSectionOpen && (
                                  <div className="p-3 sm:p-4 grid grid-cols-1 gap-3.5">
                                    {completedClaimedTrips.map(renderClaimedTripCard)}
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Connected Trips on This Device */}
            {visibleConnectedTrips.length > 0 && (
              <section className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Tablet className="w-5 h-5 text-[#C2592B] shrink-0" />
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      Connected Trips on This Device ({visibleConnectedTrips.length})
                    </h2>
                    <p className="text-xs text-[#526075]">
                      Trips joined from this browser stay remembered for 1-tap launch.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {sortedVisibleConnectedTrips.map((saved) => {
                    const th = THEMES[saved.theme] || THEMES.dino;
                    const offlineMatch = offlineTrips.find(
                      (b) => b.roomCode.toUpperCase() === saved.roomCode.toUpperCase()
                    );
                    const connectedDateLabel = formatTripDateRangeLabel({
                      tripDate: saved.tripDate ?? offlineMatch?.tripSnapshot.tripDate,
                      dayDates: saved.dayDates ?? offlineMatch?.tripSnapshot.dayDates,
                      totalDays: saved.totalDays ?? offlineMatch?.tripSnapshot.totalDays,
                    });
                    const launchSaved = (targetMode: 'tablet' | 'parent') => {
                      const tripId = saved.tripId || offlineMatch?.tripId || undefined;
                      const kidPin =
                        saved.kidPin || offlineMatch?.tripSnapshot.kidAccessPin || undefined;
                      if (!tripId && !kidPin && !offlineMatch) {
                        setJoinCode(saved.roomCode);
                        setJoinPin('');
                        setJoinError(
                          `Enter the Kid Trip PIN for ${saved.roomCode} to reconnect.`
                        );
                        return;
                      }
                      onJoinRoom(
                        {
                          roomCode: saved.roomCode,
                          tripId,
                          kidPin,
                        },
                        targetMode
                      );
                    };

                    return (
                      <div
                        key={saved.roomCode}
                        className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <TripVehicleIllustration
                            theme={saved.theme}
                            vehicleIcon={
                              saved.vehicleIcon || offlineMatch?.tripSnapshot.vehicleIcon
                            }
                            className="w-10 h-10 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-mono-tabular text-[#526075] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className="font-bold text-[#C2592B]">
                                Trip {saved.roomCode}
                              </span>
                              {connectedDateLabel && (
                                <span className="inline-flex items-center gap-1 font-sans font-semibold text-[#17253B]">
                                  · <CalendarDays className="w-3 h-3 text-[#C2592B]" /> {connectedDateLabel}
                                </span>
                              )}
                              <span>· {th.name}</span>
                              {offlineMatch && (
                                <span className="text-emerald-700 font-semibold">
                                  · Offline Ready
                                </span>
                              )}
                              {(saved.completed || offlineMatch?.tripSnapshot.completed) && (
                                <span className="text-emerald-800 font-bold">
                                  · Completed
                                </span>
                              )}
                            </div>
                            <div className="font-display font-bold text-base truncate">
                              {saved.title}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => launchSaved('tablet')}
                            className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-[#17253B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
                          >
                            <Tablet className="w-3.5 h-3.5 shrink-0" />
                            <span>Trip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => launchSaved('parent')}
                            className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#FFFDF8]"
                          >
                            <Shield className="w-3.5 h-3.5 text-[#C2592B] shrink-0" />
                            <span>Management</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveConnectedTrip(saved.roomCode)}
                            aria-label={`Forget saved trip ${saved.roomCode}`}
                            title="Forget saved trip on this device"
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-[#526075] hover:text-rose-600 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Saved Offline Trips */}
            <section className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 sm:p-7 space-y-4">
              <div className="flex items-center gap-2.5">
                <CloudDownload className="w-5 h-5 text-[#C2592B] shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Saved Offline Trips ({offlineTrips.length})
                  </h2>
                  <p className="text-xs text-[#526075]">
                    Pre-downloaded trips stay available on this device even in
                    zero-reception areas.
                  </p>
                </div>
              </div>

              {offlineTrips.length === 0 ? (
                <p className="text-sm text-[#526075]">
                  No trips downloaded yet. Open any trip and tap{' '}
                  <strong>Save Offline</strong> before heading out.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {sortedOfflineTrips.map((bundle) => {
                    const th = THEMES[bundle.tripSnapshot.theme];
                    const offlineDateLabel = formatTripDateRangeLabel(bundle.tripSnapshot);
                    return (
                      <div
                        key={bundle.roomCode}
                        className="rounded-2xl border border-[#DFD5C0] bg-[#F7F3EA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-mono-tabular text-[#526075] flex flex-wrap items-center gap-x-1.5">
                            <span>
                              Trip {bundle.roomCode} ·{' '}
                              {offlineDateLabel ? `${offlineDateLabel} · ` : ''}
                              {formatBytes(bundle.bundleSizeBytes)} · {th.name}
                            </span>
                            {bundle.tripSnapshot.completed && (
                              <span className="text-emerald-800 font-bold">
                                · Completed
                              </span>
                            )}
                          </div>
                          <div className="font-display font-bold text-base truncate">
                            {bundle.tripSnapshot.title}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={pdfBusyRoom === bundle.roomCode}
                            onClick={() => {
                              setPdfBusyRoom(bundle.roomCode);
                              void (async () => {
                                let latestRoom = bundle.tripSnapshot;
                                const targetTripId =
                                  bundle.tripId || bundle.tripSnapshot.tripId;
                                if (isOnline && targetTripId) {
                                  try {
                                    const fresh = await fetchTripById(targetTripId);
                                    latestRoom = fresh.room;
                                    await saveOfflineBundle(latestRoom);
                                    onRefreshOfflineTrips(await listOfflineBundles());
                                  } catch {
                                    // Offline or unavailable: keep cached snapshot
                                  }
                                }
                                await exportTripToPdf(latestRoom);
                              })().finally(() => setPdfBusyRoom(null));
                            }}
                            title="Download Printable Kid PDF"
                            className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {pdfBusyRoom === bundle.roomCode ? '...' : 'PDF'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onJoinRoom(
                                {
                                  roomCode: bundle.roomCode,
                                  tripId:
                                    bundle.tripId || bundle.tripSnapshot.tripId,
                                  kidPin: bundle.tripSnapshot.kidAccessPin,
                                },
                                'tablet'
                              )
                            }
                            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-[#17253B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void deleteOfflineBundle(bundle.roomCode).then(
                                () =>
                                  listOfflineBundles().then(
                                    onRefreshOfflineTrips
                                  )
                              );
                            }}
                            aria-label="Delete offline copy"
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#DFD5C0] bg-white text-rose-600 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT SIDEBAR: CLAIM A TRIP + QUICK JOIN + SAMPLE TRIP */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Claim a Trip Card */}
            <section className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-[#C2592B] shrink-0" />
                <h2 className="font-display text-lg font-bold">
                  Claim a Shared Trip
                </h2>
              </div>
              <p className="text-xs text-[#526075] leading-relaxed">
                Add another family member&apos;s trip onto your account with its
                Trip Code and Kid PIN. Multiple parents can co-manage the same
                trip.
              </p>

              {account.isSignedIn ? (
                <form onSubmit={handleClaimTrip} className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Trip Code
                    </label>
                    <input
                      type="text"
                      value={claimCode}
                      onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                      placeholder="e.g. ROAD88"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#526075] mb-1">
                      Kid Trip Access PIN
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={claimPin}
                      onChange={(e) => setClaimPin(e.target.value)}
                      placeholder="4+ digit PIN"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={claiming || !isOnline}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-[#17253B] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {claiming ? 'Claiming...' : 'Claim Trip to Account'}
                  </button>
                  {claimError && (
                    <p className="text-xs font-semibold text-rose-600">
                      {claimError}
                    </p>
                  )}
                  {claimStatus && (
                    <p className="text-xs font-semibold text-emerald-700">
                      {claimStatus}
                    </p>
                  )}
                </form>
              ) : (
                <GoogleSignInButton
                  onClick={() => void account.signIn()}
                  disabled={account.signingIn || !isOnline}
                  label="Sign in to Claim a Trip"
                  className="w-full justify-center"
                />
              )}
            </section>

            {/* Quick Open Any Trip by Code */}
            <section className="rounded-3xl border border-[#DFD5C0] bg-[#FFFDF8] p-5 space-y-3.5">
              <h2 className="font-display text-lg font-bold">
                Open Trip by Code
              </h2>
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value.toUpperCase());
                    setJoinError(null);
                  }}
                  placeholder="Trip Code (e.g. DINO42)"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm uppercase"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={joinPin}
                  onChange={(e) => {
                    setJoinPin(e.target.value);
                    setJoinError(null);
                  }}
                  placeholder="Kid Trip PIN"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DFD5C0] bg-white font-mono-tabular text-base sm:text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={joiningMode !== null}
                    onClick={() => void handleQuickJoin('tablet')}
                    className="min-h-[44px] px-3 rounded-xl bg-[#17253B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Tablet className="w-4 h-4 shrink-0" />
                    <span>{joiningMode === 'tablet' ? '...' : 'Trip'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={joiningMode !== null}
                    onClick={() => void handleQuickJoin('parent')}
                    className="min-h-[44px] px-3 rounded-xl border border-[#DFD5C0] bg-white text-[#17253B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Shield className="w-4 h-4 text-[#C2592B] shrink-0" />
                    <span>{joiningMode === 'parent' ? '...' : 'Management'}</span>
                  </button>
                </div>
                {joinError && (
                  <p className="text-xs font-semibold text-rose-600">
                    {joinError}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#DFD5C0] flex items-center justify-between gap-2 text-xs">
                <span className="text-[#526075]">
                  Want to test first?{' '}
                  <strong className="font-mono-tabular text-[#17253B]">
                    {SAMPLE_DINO_CODE}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onJoinRoom(
                      {
                        roomCode: SAMPLE_DINO_CODE,
                        kidPin: SAMPLE_DINO_KID_PIN,
                      },
                      'tablet'
                    )
                  }
                  className="font-semibold text-[#C2592B] hover:underline cursor-pointer"
                >
                  Open Sample Trip →
                </button>
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
};
