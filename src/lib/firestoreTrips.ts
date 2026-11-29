import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { createSeedTripRoom } from '../data/defaultTrips';
import { sanitizeDeviceProfilesList } from './deviceProfiles';
import { compareTripsByDate, resolveNormalizedDates } from './tripDates';
import { evaluateMilestoneUnlocks } from './routeMath';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  CelebrationEvent,
  CloudTripRecord,
  FamilyMember,
  ThemeId,
  TripRoom,
  UserProfileData,
  VehicleIconConfig,
  VehicleIconType,
} from '../types/trip';

export const SAMPLE_DINO_CODE = 'DINO42';
export const SAMPLE_DINO_KID_PIN = '0000';
export const SAMPLE_DINO_PARENT_PIN = '1234';

const VALID_THEMES: ThemeId[] = ['atlas', 'dino', 'space', 'forest', 'ocean', 'night', 'princess'];
const VALID_VEHICLE_ICONS: VehicleIconType[] = [
  'theme',
  'sports_car',
  'pickup_truck',
  'minivan',
  'jeep',
  'custom',
];

function sanitizeVehicleIcon(raw: unknown): VehicleIconConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<VehicleIconConfig>;
  const type: VehicleIconType =
    obj.type && VALID_VEHICLE_ICONS.includes(obj.type) ? obj.type : 'theme';
  const customImageUrl =
    typeof obj.customImageUrl === 'string' && obj.customImageUrl.trim().length > 0
      ? obj.customImageUrl.trim().slice(0, 58000)
      : undefined;
  return customImageUrl ? { type, customImageUrl } : { type };
}

export function normalizeRoomCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

export function normalizePin(pin: string): string {
  return pin.trim().slice(0, 16);
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeTripCapabilityId(
  roomCode: string,
  kidAccessPin: string
): Promise<string> {
  const code = normalizeRoomCode(roomCode);
  const pin = normalizePin(kidAccessPin);
  return sha256Hex(`roadquest-v1:${code}:${pin}`);
}

export async function hashParentPin(pin: string): Promise<string> {
  const clean = normalizePin(pin);
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${salt}:${clean}`);
  return `${salt}:${hash}`;
}

export async function verifyParentPin(
  pin: string,
  storedHash: string
): Promise<boolean> {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const computed = await sha256Hex(`${salt}:${normalizePin(pin)}`);
  if (computed.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function finiteNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeRoomFields(room: TripRoom, tripId: string, kidAccessPin: string) {
  const cleanTheme: ThemeId = VALID_THEMES.includes(room.theme) ? room.theme : 'dino';
  const cleanPath = (room.routeSummary?.path || [])
    .filter(
      (pt) =>
        pt &&
        typeof pt.lat === 'number' &&
        Number.isFinite(pt.lat) &&
        typeof pt.lng === 'number' &&
        Number.isFinite(pt.lng)
    )
    .slice(0, 600)
    .map((pt) => ({ lat: pt.lat, lng: pt.lng }));

  const totalDays = Math.max(1, Math.min(30, Math.round(finiteNum(room.totalDays, 1))));
  const currentDay = Math.max(
    1,
    Math.min(totalDays, Math.round(finiteNum(room.currentDay, 1)))
  );
  const normalizedDates = resolveNormalizedDates({
    tripDate: room.tripDate,
    dayDates: room.dayDates,
    totalDays,
  });

  const rawStops = (room.stops || []).slice(0, 30);
  const cleanStops = stripUndefined(
    rawStops.map((stop, idx) => ({
      ...stop,
      id: String(stop.id || `stop-${idx}`).slice(0, 80),
      order: Math.max(0, Math.round(finiteNum(stop.order, idx))),
      dayNumber: Math.max(1, Math.min(totalDays, Math.round(finiteNum(stop.dayNumber, 1)))),
      name: String(stop.name || `Stop ${idx + 1}`).trim().slice(0, 120) || `Stop ${idx + 1}`,
      address: String(stop.address || '').trim().slice(0, 240),
      lat: Math.max(-85, Math.min(85, finiteNum(stop.lat, 37.7749))),
      lng: Math.max(-180, Math.min(180, finiteNum(stop.lng, -122.4194))),
      ...(typeof stop.placeId === 'string' && stop.placeId.trim()
        ? { placeId: stop.placeId.trim().slice(0, 200) }
        : { placeId: undefined }),
      customLabel: String(stop.customLabel || stop.name || `Stop ${idx + 1}`)
        .trim()
        .slice(0, 120),
      estimatedDurationFromPrevSeconds: Math.max(
        0,
        Math.round(finiteNum(stop.estimatedDurationFromPrevSeconds, 0))
      ),
      estimatedDistanceFromPrevMeters: Math.max(
        0,
        Math.round(finiteNum(stop.estimatedDistanceFromPrevMeters, 0))
      ),
      stopDurationMinutes: Math.max(
        0,
        Math.min(
          720,
          Math.round(
            finiteNum(
              stop.stopDurationMinutes,
              idx === 0 || idx === rawStops.length - 1 ? 0 : 15
            )
          )
        )
      ),
      storyTitle: String(stop.storyTitle || '').slice(0, 160),
      storyBody: String(stop.storyBody || '').slice(0, 2000),
      funFacts: Array.isArray(stop.funFacts)
        ? stop.funFacts.map((f) => String(f)).slice(0, 10)
        : [],
      trivia: Array.isArray(stop.trivia) ? stop.trivia.slice(0, 10) : [],
      visited: Boolean(stop.visited),
    }))
  );
  const cleanFamily = stripUndefined((room.family || []).slice(0, 16));
  const cleanMilestones = stripUndefined((room.milestones || []).slice(0, 30));
  const cleanSnacks = stripUndefined((room.snacks || []).slice(0, 30));
  const cleanBingoItems = stripUndefined((room.bingo?.items || []).slice(0, 36));
  const cleanDeviceProfiles = stripUndefined(
    sanitizeDeviceProfilesList(room.deviceProfiles, cleanTheme)
  );

  return {
    tripId,
    roomCode: normalizeRoomCode(room.roomCode),
    kidAccessPin: normalizePin(kidAccessPin),
    title: (room.title || 'Family Road Trip').trim().slice(0, 120) || 'Family Road Trip',
    theme: cleanTheme,
    vehicleIcon: sanitizeVehicleIcon(room.vehicleIcon),
    totalDays,
    currentDay,
    tripDate: normalizedDates.tripDate || '',
    dayDates: normalizedDates.dayDates,
    departureTime: String(room.departureTime || new Date().toISOString()).slice(0, 48),
    trackingMode: room.trackingMode === 'gps' ? ('gps' as const) : ('preview' as const),
    previewPlaying: Boolean(room.previewPlaying),
    previewSpeedMultiplier: Math.max(
      1,
      Math.min(40, finiteNum(room.previewSpeedMultiplier, 8))
    ),
    currentPosition: {
      lat: finiteNum(room.currentPosition?.lat, cleanStops[0]?.lat ?? 37.7749),
      lng: finiteNum(room.currentPosition?.lng, cleanStops[0]?.lng ?? -122.4194),
      progressRatio: Math.max(
        0,
        Math.min(1, finiteNum(room.currentPosition?.progressRatio, 0))
      ),
      speedMph: Math.max(0, Math.min(200, finiteNum(room.currentPosition?.speedMph, 0))),
      updatedAt: String(
        room.currentPosition?.updatedAt || new Date().toISOString()
      ).slice(0, 48),
    },
    routeSummary: {
      totalMeters: Math.max(100, finiteNum(room.routeSummary?.totalMeters, 1000)),
      totalDurationSeconds: Math.max(
        60,
        finiteNum(room.routeSummary?.totalDurationSeconds, 600)
      ),
      path: cleanPath,
      ...(typeof room.routeSummary?.stopsSignature === 'string' &&
      room.routeSummary.stopsSignature.trim().length > 0
        ? { stopsSignature: room.routeSummary.stopsSignature.trim().slice(0, 512) }
        : {}),
    },
    stops: cleanStops,
    family: cleanFamily,
    milestones: cleanMilestones,
    snacks: cleanSnacks,
    dj: (() => {
      const turnDurationSeconds = Math.max(
        15,
        Math.min(3600, Math.round(finiteNum(room.dj?.turnDurationSeconds, 600)))
      );
      const lastChangedAt = String(
        room.dj?.lastChangedAt || new Date().toISOString()
      ).slice(0, 48);
      const parsedLast = Date.parse(lastChangedAt);
      const fallbackEnds = new Date(
        (Number.isFinite(parsedLast) ? parsedLast : Date.now()) +
          turnDurationSeconds * 1000
      ).toISOString();
      const turnEndsAt =
        typeof room.dj?.turnEndsAt === 'string' && room.dj.turnEndsAt.trim().length > 0
          ? room.dj.turnEndsAt.slice(0, 48)
          : fallbackEnds;
      return {
        activeDjId: String(room.dj?.activeDjId || cleanFamily[0]?.id || 'fam-1').slice(
          0,
          64
        ),
        turnNote: String(room.dj?.turnNote || '').slice(0, 200),
        lastChangedAt,
        turnDurationSeconds,
        turnEndsAt,
      };
    })(),
    bingo: {
      gridSize: Math.max(2, Math.min(6, Math.round(finiteNum(room.bingo?.gridSize, 4)))),
      ispyScore: Math.max(0, Math.round(finiteNum(room.bingo?.ispyScore, 0))),
      items: cleanBingoItems,
    },
    licensePlates: {
      spottedStates: Array.from(
        new Set(
          (room.licensePlates?.spottedStates || [])
            .map((s) => String(s).trim().toUpperCase())
            .filter((s) => /^[A-Z]{2}$/.test(s))
        )
      ).slice(0, 60),
    },
    deviceProfiles: cleanDeviceProfiles,
    completed: Boolean(room.completed),
    completedAt:
      room.completed && typeof room.completedAt === 'string'
        ? room.completedAt.trim().slice(0, 48)
        : '',
  };
}

export function fromFirestoreTripDoc(
  tripId: string,
  data: Record<string, unknown>
): CloudTripRecord {
  const updatedAtTs = data.updatedAt as Timestamp | undefined;
  const updatedIso =
    updatedAtTs && typeof updatedAtTs.toDate === 'function'
      ? updatedAtTs.toDate().toISOString()
      : new Date().toISOString();

  const ownerUids = Array.isArray(data.ownerUids)
    ? data.ownerUids.filter((u): u is string => typeof u === 'string')
    : [];

  const totalDays = Math.max(1, Math.min(30, Math.round(Number(data.totalDays) || 1)));
  const currentDay = Math.max(1, Math.min(totalDays, Math.round(Number(data.currentDay) || 1)));
  const normalizedDates = resolveNormalizedDates({
    tripDate: data.tripDate,
    dayDates: data.dayDates,
    totalDays,
  });

  const room: TripRoom = {
    tripId,
    roomCode: String(data.roomCode || ''),
    kidAccessPin: String(data.kidAccessPin || ''),
    ownerUids,
    title: String(data.title || 'Family Road Trip'),
    theme: (data.theme as ThemeId) || 'dino',
    vehicleIcon: sanitizeVehicleIcon(data.vehicleIcon),
    totalDays,
    currentDay,
    ...(normalizedDates.tripDate ? { tripDate: normalizedDates.tripDate } : {}),
    ...(Object.keys(normalizedDates.dayDates).length > 0
      ? { dayDates: normalizedDates.dayDates }
      : {}),
    departureTime: String(data.departureTime || updatedIso),
    trackingMode: data.trackingMode === 'gps' ? 'gps' : 'preview',
    previewPlaying: Boolean(data.previewPlaying),
    previewSpeedMultiplier: Number(data.previewSpeedMultiplier) || 8,
    currentPosition: data.currentPosition as TripRoom['currentPosition'],
    routeSummary: (() => {
      const rawRoute = (data.routeSummary || {}) as Partial<TripRoom['routeSummary']>;
      return {
        totalMeters: Number(rawRoute.totalMeters) || 1000,
        totalDurationSeconds: Number(rawRoute.totalDurationSeconds) || 600,
        path: Array.isArray(rawRoute.path) ? rawRoute.path : [],
        ...(typeof rawRoute.stopsSignature === 'string' &&
        rawRoute.stopsSignature.trim().length > 0
          ? { stopsSignature: rawRoute.stopsSignature.trim() }
          : {}),
      };
    })(),
    stops: (data.stops as TripRoom['stops']) || [],
    family: (data.family as TripRoom['family']) || [],
    milestones: (data.milestones as TripRoom['milestones']) || [],
    snacks: (data.snacks as TripRoom['snacks']) || [],
    dj: (() => {
      const rawDj = (data.dj || {}) as Partial<TripRoom['dj']>;
      const turnDurationSeconds = Math.max(
        15,
        Math.min(3600, Math.round(Number(rawDj.turnDurationSeconds) || 600))
      );
      const lastChangedAt = String(rawDj.lastChangedAt || updatedIso);
      const parsedLast = Date.parse(lastChangedAt);
      const fallbackEnds = new Date(
        (Number.isFinite(parsedLast) ? parsedLast : Date.now()) +
          turnDurationSeconds * 1000
      ).toISOString();
      return {
        activeDjId: String(rawDj.activeDjId || 'fam-1'),
        turnNote: String(rawDj.turnNote || ''),
        lastChangedAt,
        turnDurationSeconds,
        turnEndsAt:
          typeof rawDj.turnEndsAt === 'string' && rawDj.turnEndsAt.trim().length > 0
            ? rawDj.turnEndsAt
            : fallbackEnds,
      };
    })(),
    bingo: data.bingo as TripRoom['bingo'],
    licensePlates: (() => {
      const raw = data.licensePlates as { spottedStates?: unknown } | undefined;
      const list = Array.isArray(raw?.spottedStates)
        ? raw.spottedStates
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().toUpperCase())
            .filter((s) => /^[A-Z]{2}$/.test(s))
        : [];
      return { spottedStates: Array.from(new Set(list)).slice(0, 60) };
    })(),
    deviceProfiles: sanitizeDeviceProfilesList(
      data.deviceProfiles,
      (data.theme as ThemeId) || 'dino'
    ),
    completed: Boolean(data.completed),
    ...(Boolean(data.completed) &&
    typeof data.completedAt === 'string' &&
    data.completedAt.trim().length > 0
      ? { completedAt: data.completedAt.trim() }
      : {}),
    updatedAt: updatedIso,
  };

  return {
    tripId,
    room,
    ownerUids,
    parentPinHash: String(data.parentPinHash || ''),
    createdByUid: String(data.createdByUid || 'guest'),
  };
}

export async function fetchTripById(tripId: string): Promise<CloudTripRecord> {
  const path = `trips/${tripId}`;
  try {
    const snap = await getDoc(doc(db, 'trips', tripId));
    if (!snap.exists()) {
      throw new Error('Trip not found. Double-check the Trip Code and Kid Trip PIN.');
    }
    return fromFirestoreTripDoc(tripId, snap.data() as Record<string, unknown>);
  } catch (err) {
    if (err instanceof Error && err.message.includes('not found')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchTripByCodeAndPin(
  roomCode: string,
  kidAccessPin: string
): Promise<CloudTripRecord> {
  const code = normalizeRoomCode(roomCode);
  const pin = normalizePin(kidAccessPin);
  if (code.length < 3 || pin.length < 4) {
    throw new Error('Enter both a valid Trip Code and a 4+ digit Kid Trip PIN.');
  }
  const tripId = await computeTripCapabilityId(code, pin);
  try {
    return await fetchTripById(tripId);
  } catch (err) {
    if (
      code === SAMPLE_DINO_CODE &&
      pin === SAMPLE_DINO_KID_PIN &&
      err instanceof Error &&
      err.message.includes('not found')
    ) {
      return ensureSampleDinoTrip();
    }
    throw err;
  }
}

export async function isRoomCodeAvailable(roomCode: string): Promise<boolean> {
  const code = normalizeRoomCode(roomCode);
  if (code.length < 3) return false;
  if (code === SAMPLE_DINO_CODE) return false;
  try {
    const snap = await getDocFromServer(doc(db, 'roomCodes', code));
    return !snap.exists();
  } catch (err) {
    const firebaseCode = (err as { code?: string } | null)?.code;
    if (firebaseCode === 'permission-denied') {
      return false;
    }
    throw err;
  }
}

export async function generateUniqueRoomCode(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = `TRIP${Math.floor(100 + Math.random() * 900)}`;
    try {
      const free = await isRoomCodeAvailable(candidate);
      if (free) return candidate;
    } catch {
      return candidate;
    }
  }
  return `TRIP${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export async function ensureSampleDinoTrip(): Promise<CloudTripRecord> {
  const tripId = await computeTripCapabilityId(SAMPLE_DINO_CODE, SAMPLE_DINO_KID_PIN);
  const ref = doc(db, 'trips', tripId);
  const roomCodeRef = doc(db, 'roomCodes', SAMPLE_DINO_CODE);
  const path = `trips/${tripId}`;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return fromFirestoreTripDoc(tripId, existing.data() as Record<string, unknown>);
    }
    const seed = createSeedTripRoom(SAMPLE_DINO_CODE, 'Pacific Coast Dino & Redwood Quest');
    const parentPinHash = await hashParentPin(SAMPLE_DINO_PARENT_PIN);
    const currentUid = auth.currentUser?.uid;
    const ownerUids = currentUid && auth.currentUser?.emailVerified ? [currentUid] : [];
    const createdByUid = ownerUids.length > 0 ? ownerUids[0] : 'guest';

    const payload = {
      ...sanitizeRoomFields(seed, tripId, SAMPLE_DINO_KID_PIN),
      parentPinHash,
      ownerUids,
      createdByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(roomCodeRef, {
      roomCode: SAMPLE_DINO_CODE,
      tripId,
      createdAt: serverTimestamp(),
    });
    batch.set(ref, payload);
    await batch.commit();
    const createdSnap = await getDoc(ref);
    if (createdSnap.exists()) {
      return fromFirestoreTripDoc(tripId, createdSnap.data() as Record<string, unknown>);
    }
    return {
      tripId,
      room: { ...seed, tripId, kidAccessPin: SAMPLE_DINO_KID_PIN, ownerUids },
      ownerUids,
      parentPinHash,
      createdByUid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToTrip(
  tripId: string,
  onRecord: (record: CloudTripRecord) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `trips/${tripId}`;
  return onSnapshot(
    doc(db, 'trips', tripId),
    (snap) => {
      if (!snap.exists()) {
        onError?.(new Error('Trip no longer exists in cloud storage.'));
        return;
      }
      onRecord(fromFirestoreTripDoc(tripId, snap.data() as Record<string, unknown>));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createTripInFirestore(opts: {
  room: TripRoom;
  kidAccessPin: string;
  parentPin: string;
  ownerUser?: User | null;
}): Promise<CloudTripRecord> {
  const code = normalizeRoomCode(opts.room.roomCode);
  const kidPin = normalizePin(opts.kidAccessPin);
  const parentPin = normalizePin(opts.parentPin);

  if (code.length < 3) {
    throw new Error('Trip Code must be at least 3 letters or numbers.');
  }
  if (code === SAMPLE_DINO_CODE) {
    throw new Error(
      `Trip Code "${SAMPLE_DINO_CODE}" is reserved for the built-in sample trip. Please pick a different Trip Code.`
    );
  }
  if (kidPin.length < 4) {
    throw new Error('Kid Trip Access PIN must be at least 4 characters.');
  }
  if (parentPin.length < 4) {
    throw new Error('Parent Control PIN must be at least 4 characters.');
  }

  const tripId = await computeTripCapabilityId(code, kidPin);
  const path = `trips/${tripId}`;
  const tripRef = doc(db, 'trips', tripId);
  const roomCodeRef = doc(db, 'roomCodes', code);

  try {
    const codeFree = await isRoomCodeAvailable(code);
    if (!codeFree) {
      throw new Error(
        `Trip Code "${code}" is already used by an existing trip. Please pick a different Trip Code.`
      );
    }

    const existing = await getDoc(tripRef);
    if (existing.exists()) {
      throw new Error(
        `Trip Code "${code}" is already used by an existing trip. Please pick a different Trip Code.`
      );
    }

    const parentPinHash = await hashParentPin(parentPin);
    const verifiedUid =
      opts.ownerUser && opts.ownerUser.emailVerified ? opts.ownerUser.uid : null;
    const ownerUids = verifiedUid ? [verifiedUid] : [];
    const createdByUid = verifiedUid || 'guest';

    const payload = {
      ...sanitizeRoomFields(opts.room, tripId, kidPin),
      parentPinHash,
      ownerUids,
      createdByUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const commitCreate = async (docPayload: Record<string, unknown>) => {
      const batch = writeBatch(db);
      batch.set(roomCodeRef, {
        roomCode: code,
        tripId,
        createdAt: serverTimestamp(),
      });
      batch.set(tripRef, docPayload);
      await batch.commit();
    };

    try {
      await commitCreate(payload);
    } catch (createErr) {
      const createErrCode = (createErr as { code?: string } | null)?.code;
      if (createErrCode === 'permission-denied') {
        const stillFree = await isRoomCodeAvailable(code).catch(() => false);
        if (!stillFree) {
          throw new Error(
            `Trip Code "${code}" is already used by an existing trip. Please pick a different Trip Code.`
          );
        }
        const legacyPayload: Record<string, unknown> = { ...payload };
        delete legacyPayload.vehicleIcon;
        delete legacyPayload.currentDay;
        delete legacyPayload.completed;
        delete legacyPayload.completedAt;
        if (
          legacyPayload.routeSummary &&
          typeof legacyPayload.routeSummary === 'object'
        ) {
          const rs = { ...(legacyPayload.routeSummary as Record<string, unknown>) };
          delete rs.stopsSignature;
          legacyPayload.routeSummary = rs;
        }
        await commitCreate(legacyPayload);
      } else {
        throw createErr;
      }
    }

    return {
      tripId,
      room: {
        ...opts.room,
        tripId,
        roomCode: code,
        kidAccessPin: kidPin,
        ownerUids,
      },
      ownerUids,
      parentPinHash,
      createdByUid,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already used') || err.message.includes('reserved'))
    ) {
      throw err;
    }
    const firebaseCode = (err as { code?: string } | null)?.code;
    if (firebaseCode === 'permission-denied' || firebaseCode === 'already-exists') {
      try {
        const stillFree = await isRoomCodeAvailable(code);
        if (!stillFree) {
          throw new Error(
            `Trip Code "${code}" is already used by an existing trip. Please pick a different Trip Code.`
          );
        }
      } catch (recheckErr) {
        if (
          recheckErr instanceof Error &&
          recheckErr.message.includes('already used')
        ) {
          throw recheckErr;
        }
      }
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function buildUpdatedTripAndCelebrations(
  existing: TripRoom,
  patch: Partial<TripRoom>
): { nextRoom: TripRoom; celebrations: CelebrationEvent[] } {
  const celebrations: CelebrationEvent[] = [];
  const merged: TripRoom = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  if (Array.isArray(patch.snacks)) {
    for (const s of patch.snacks) {
      const prev = existing.snacks.find((p) => p.id === s.id);
      if (s.status === 'revealed' && (!prev || prev.status === 'locked')) {
        celebrations.push({
          id: `cel-${Date.now()}-${s.id}`,
          type: 'snack_revealed',
          title: `Surprise Snack: ${s.title}!`,
          subtitle: s.clue,
          accentLabel: 'Snack Vault Opened',
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  if (patch.dj && patch.dj.activeDjId !== existing.dj.activeDjId) {
    const djPerson = merged.family.find((f) => f.id === patch.dj?.activeDjId);
    if (djPerson) {
      celebrations.push({
        id: `cel-${Date.now()}-dj`,
        type: 'dj_changed',
        title: `${djPerson.name} is the Car DJ!`,
        subtitle: `Now spinning: ${djPerson.favoriteVibe}`,
        accentLabel: 'New Car DJ',
        createdAt: new Date().toISOString(),
      });
    }
  }

  const { milestones, newlyUnlocked } = evaluateMilestoneUnlocks(merged);
  merged.milestones = milestones;
  for (const m of newlyUnlocked) {
    celebrations.push({
      id: `cel-${Date.now()}-${m.id}`,
      type: 'milestone_unlocked',
      title: m.title,
      subtitle: `${m.rewardBadge} · ${m.description}`,
      accentLabel: 'Milestone Unlocked',
      createdAt: new Date().toISOString(),
    });
  }

  if (!existing.completed && patch.completed === true) {
    const sorted = [...merged.stops].sort((a, b) => a.order - b.order);
    const destName = sorted[sorted.length - 1]?.name || 'Destination';
    celebrations.push({
      id: `cel-${Date.now()}-trip-completed`,
      type: 'trip_completed',
      title: 'Trip Completed!',
      subtitle: `We arrived at ${destName}! Location tracking is now off.`,
      accentLabel: 'Destination Reached',
      createdAt: new Date().toISOString(),
    });
  }

  return { nextRoom: merged, celebrations };
}

export async function updateTripRoomFields(
  tripId: string,
  nextRoom: TripRoom,
  kidAccessPin: string,
  options?: { newParentPin?: string; patch?: Partial<TripRoom> }
): Promise<{ omittedFields: string[] }> {
  const path = `trips/${tripId}`;
  const sanitized = sanitizeRoomFields(nextRoom, tripId, kidAccessPin);
  const fullFields: Record<string, unknown> = {
    title: sanitized.title,
    theme: sanitized.theme,
    vehicleIcon: sanitized.vehicleIcon,
    totalDays: sanitized.totalDays,
    currentDay: sanitized.currentDay,
    tripDate: sanitized.tripDate,
    dayDates: sanitized.dayDates,
    departureTime: sanitized.departureTime,
    trackingMode: sanitized.trackingMode,
    previewPlaying: sanitized.previewPlaying,
    previewSpeedMultiplier: sanitized.previewSpeedMultiplier,
    currentPosition: sanitized.currentPosition,
    routeSummary: sanitized.routeSummary,
    stops: sanitized.stops,
    family: sanitized.family,
    milestones: sanitized.milestones,
    snacks: sanitized.snacks,
    dj: sanitized.dj,
    bingo: sanitized.bingo,
    licensePlates: sanitized.licensePlates,
    deviceProfiles: sanitized.deviceProfiles,
    completed: sanitized.completed,
    completedAt: sanitized.completedAt,
  };

  let updatePayload: Record<string, unknown>;
  if (options?.patch) {
    updatePayload = { updatedAt: serverTimestamp() };
    for (const key of Object.keys(options.patch)) {
      if (key in fullFields) {
        updatePayload[key] = fullFields[key];
      }
    }
    if ('completed' in options.patch) {
      updatePayload.completedAt = sanitized.completedAt;
    }
    // buildUpdatedTripAndCelebrations may also unlock milestones alongside any patch
    updatePayload.milestones = sanitized.milestones;
  } else {
    updatePayload = {
      ...fullFields,
      updatedAt: serverTimestamp(),
    };
  }

  if (options?.newParentPin && normalizePin(options.newParentPin).length >= 4) {
    updatePayload.parentPinHash = await hashParentPin(options.newParentPin);
  }

  try {
    await updateDoc(doc(db, 'trips', tripId), updatePayload);
    return { omittedFields: [] };
  } catch (err) {
    const firebaseCode = (err as { code?: string } | null)?.code;
    if (firebaseCode === 'permission-denied') {
      const omittedFields: string[] = [];
      const fallbackPayload: Record<string, unknown> = { ...updatePayload };

      if ('vehicleIcon' in fallbackPayload) {
        delete fallbackPayload.vehicleIcon;
        omittedFields.push('vehicleIcon');
      }
      if ('currentDay' in fallbackPayload) {
        delete fallbackPayload.currentDay;
        omittedFields.push('currentDay');
      }
      if ('completed' in fallbackPayload) {
        delete fallbackPayload.completed;
        omittedFields.push('completed');
      }
      if ('completedAt' in fallbackPayload) {
        delete fallbackPayload.completedAt;
        omittedFields.push('completedAt');
      }
      if (
        fallbackPayload.routeSummary &&
        typeof fallbackPayload.routeSummary === 'object' &&
        'stopsSignature' in (fallbackPayload.routeSummary as Record<string, unknown>)
      ) {
        const rs = { ...(fallbackPayload.routeSummary as Record<string, unknown>) };
        delete rs.stopsSignature;
        fallbackPayload.routeSummary = rs;
        omittedFields.push('routeSummary.stopsSignature');
      }

      if (omittedFields.length > 0) {
        const remainingKeys = Object.keys(fallbackPayload).filter(
          (k) => k !== 'updatedAt'
        );
        if (remainingKeys.length > 0) {
          try {
            await updateDoc(doc(db, 'trips', tripId), fallbackPayload);
            return { omittedFields };
          } catch (retryErr) {
            handleFirestoreError(retryErr, OperationType.UPDATE, path);
          }
        }
        return { omittedFields };
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function claimTripById(
  tripId: string,
  uid: string
): Promise<CloudTripRecord> {
  const path = `trips/${tripId}`;
  const ref = doc(db, 'trips', tripId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Trip not found. Check the Trip Code and Kid Trip Access PIN.');
      }
      const record = fromFirestoreTripDoc(tripId, snap.data() as Record<string, unknown>);
      if (!record.ownerUids.includes(uid)) {
        if (record.ownerUids.length >= 10) {
          throw new Error('This trip already has the maximum number of co-owners (10).');
        }
        const nextOwners = [...record.ownerUids, uid];
        tx.update(ref, {
          ownerUids: nextOwners,
          updatedAt: serverTimestamp(),
        });
        return {
          ...record,
          ownerUids: nextOwners,
          room: { ...record.room, ownerUids: nextOwners },
        };
      }
      return record;
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('not found') || err.message.includes('maximum number'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function claimTripByCodeAndPin(
  roomCode: string,
  kidAccessPin: string,
  uid: string
): Promise<CloudTripRecord> {
  const code = normalizeRoomCode(roomCode);
  const pin = normalizePin(kidAccessPin);
  if (code.length < 3 || pin.length < 4) {
    throw new Error('Enter both the Trip Code and the 4+ digit Kid Trip Access PIN.');
  }
  const tripId = await computeTripCapabilityId(code, pin);
  return claimTripById(tripId, uid);
}

export async function unclaimTripById(tripId: string, uid: string): Promise<void> {
  const path = `trips/${tripId}`;
  const ref = doc(db, 'trips', tripId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const record = fromFirestoreTripDoc(tripId, snap.data() as Record<string, unknown>);
      const nextOwners = record.ownerUids.filter((id) => id !== uid);
      if (nextOwners.length !== record.ownerUids.length) {
        tx.update(ref, {
          ownerUids: nextOwners,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTripFromFirestore(
  tripId: string,
  roomCode?: string
): Promise<void> {
  const path = `trips/${tripId}`;
  try {
    const cleanCode = roomCode ? normalizeRoomCode(roomCode) : '';
    if (cleanCode.length >= 3) {
      const roomCodeRef = doc(db, 'roomCodes', cleanCode);
      const lockSnap = await getDocFromServer(roomCodeRef);
      if (lockSnap.exists()) {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'trips', tripId));
        batch.delete(roomCodeRef);
        await batch.commit();
        return;
      }
    }
    await deleteDoc(doc(db, 'trips', tripId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listClaimedTripsForUser(
  uid: string
): Promise<CloudTripRecord[]> {
  const path = 'trips';
  try {
    const q = query(collection(db, 'trips'), where('ownerUids', 'array-contains', uid));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) =>
      fromFirestoreTripDoc(d.id, d.data() as Record<string, unknown>)
    );
    return items.sort((a, b) => compareTripsByDate(a.room, b.room, 'desc'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfileData | null> {
  const path = `userProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const ts = data.updatedAt as Timestamp | undefined;
    return {
      uid,
      displayName: String(data.displayName || ''),
      email: String(data.email || ''),
      preferredTheme: VALID_THEMES.includes(data.preferredTheme as ThemeId)
        ? (data.preferredTheme as ThemeId)
        : 'dino',
      rememberedFamily: Array.isArray(data.rememberedFamily)
        ? (data.rememberedFamily as FamilyMember[])
        : [],
      updatedAt:
        ts && typeof ts.toDate === 'function'
          ? ts.toDate().toISOString()
          : new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  user: User,
  family: FamilyMember[],
  preferredTheme: ThemeId = 'dino'
): Promise<UserProfileData> {
  const path = `userProfiles/${user.uid}`;
  const cleanFamily = stripUndefined(family.slice(0, 16));
  const cleanTheme: ThemeId = VALID_THEMES.includes(preferredTheme)
    ? preferredTheme
    : 'dino';
  const payload = {
    uid: user.uid,
    displayName: (user.displayName || 'Parent').slice(0, 120),
    email: (user.email || '').slice(0, 160),
    preferredTheme: cleanTheme,
    rememberedFamily: cleanFamily,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'userProfiles', user.uid), payload);
    return {
      uid: user.uid,
      displayName: payload.displayName,
      email: payload.email,
      preferredTheme: cleanTheme,
      rememberedFamily: cleanFamily,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
