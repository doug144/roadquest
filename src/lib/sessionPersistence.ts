import type { ThemeId, TripRoom, VehicleIconConfig } from '../types/trip';

export interface PersistedActiveSession {
  tripId?: string | null;
  roomCode?: string | null;
  kidPin?: string | null;
  mode: 'tablet' | 'parent';
  updatedAt: string;
}

export interface SavedConnectedTrip {
  tripId?: string | null;
  roomCode: string;
  kidPin?: string | null;
  title: string;
  theme: ThemeId;
  vehicleIcon?: VehicleIconConfig;
  totalDays?: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  completed?: boolean;
  completedAt?: string;
  lastMode: 'tablet' | 'parent';
  lastConnectedAt: string;
}

export interface DeviceTripOverrides {
  vehicleIcon?: VehicleIconConfig;
  vehicleIconPendingCloud?: boolean;
  vehicleIconCloudBaseline?: string;
  currentDay?: number;
  currentDayPendingCloud?: boolean;
  completed?: boolean;
  completedAt?: string;
  completedPendingCloud?: boolean;
  updatedAt: string;
}

const ACTIVE_SESSION_STORAGE_KEY = 'roadquest:active-session';
const CONNECTED_TRIPS_STORAGE_KEY = 'roadquest:connected-trips';
const OVERRIDE_PREFIX = 'roadquest:device-overrides:';

const ACTIVE_SESSION_COOKIE = 'roadquest_active_trip';
const CONNECTED_TRIPS_COOKIE = 'roadquest_saved_trips';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_CONNECTED_TRIPS = 8;

const VALID_THEMES: ThemeId[] = [
  'atlas',
  'dino',
  'space',
  'forest',
  'ocean',
  'night',
  'princess',
];

function safeNormalizeCode(code?: string | null): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

function safeNormalizePin(pin?: string | null): string | null {
  const clean = String(pin || '').trim().slice(0, 16);
  return clean.length >= 4 ? clean : null;
}

function setCookie(name: string, value: string, maxAgeSeconds = COOKIE_MAX_AGE_SECONDS): void {
  if (typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(value);
    const secure =
      typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? '; Secure'
        : '';
    document.cookie = `${name}=${encoded}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const pairs = document.cookie ? document.cookie.split('; ') : [];
    const prefix = `${name}=`;
    for (const pair of pairs) {
      if (pair.startsWith(prefix)) {
        return decodeURIComponent(pair.slice(prefix.length));
      }
    }
  } catch {
    // Ignore cookie parsing errors
  }
  return null;
}

function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  try {
    const secure =
      typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? '; Secure'
        : '';
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
  } catch {
    // Ignore
  }
}

function getStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function setStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function removeStorageKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function saveActiveTripSession(session: {
  tripId?: string | null;
  roomCode?: string | null;
  kidPin?: string | null;
  mode: 'tablet' | 'parent';
}): void {
  const roomCode = safeNormalizeCode(session.roomCode);
  const tripId = session.tripId ? String(session.tripId).trim() : null;
  const kidPin = safeNormalizePin(session.kidPin);
  if (!roomCode && !tripId) return;

  const payload: PersistedActiveSession = {
    tripId: tripId || null,
    roomCode: roomCode || null,
    kidPin,
    mode: session.mode === 'parent' ? 'parent' : 'tablet',
    updatedAt: new Date().toISOString(),
  };

  setStorageJson(ACTIVE_SESSION_STORAGE_KEY, payload);
  setCookie(ACTIVE_SESSION_COOKIE, JSON.stringify(payload));
}

export function loadActiveTripSession(): PersistedActiveSession | null {
  const fromStorage = getStorageJson<PersistedActiveSession>(ACTIVE_SESSION_STORAGE_KEY);
  let candidate = fromStorage;
  if (!candidate) {
    const rawCookie = getCookie(ACTIVE_SESSION_COOKIE);
    if (rawCookie) {
      try {
        candidate = JSON.parse(rawCookie) as PersistedActiveSession;
      } catch {
        candidate = null;
      }
    }
  }
  if (!candidate || typeof candidate !== 'object') return null;

  const roomCode = safeNormalizeCode(candidate.roomCode);
  const tripId = candidate.tripId ? String(candidate.tripId).trim() : null;
  const kidPin = safeNormalizePin(candidate.kidPin);
  if (!roomCode && !tripId) return null;

  return {
    tripId: tripId || null,
    roomCode: roomCode || null,
    kidPin,
    mode: candidate.mode === 'parent' ? 'parent' : 'tablet',
    updatedAt: String(candidate.updatedAt || new Date().toISOString()),
  };
}

export function clearActiveTripSession(): void {
  removeStorageKey(ACTIVE_SESSION_STORAGE_KEY);
  deleteCookie(ACTIVE_SESSION_COOKIE);
}

function sanitizeConnectedEntry(raw: Partial<SavedConnectedTrip>): SavedConnectedTrip | null {
  const roomCode = safeNormalizeCode(raw.roomCode);
  if (!roomCode || roomCode.length < 3) return null;
  const theme: ThemeId =
    raw.theme && VALID_THEMES.includes(raw.theme) ? raw.theme : 'dino';
  return {
    tripId: raw.tripId ? String(raw.tripId).trim() : null,
    roomCode,
    kidPin: safeNormalizePin(raw.kidPin),
    title: String(raw.title || `Trip ${roomCode}`).trim().slice(0, 120) || `Trip ${roomCode}`,
    theme,
    ...(raw.vehicleIcon
      ? {
          vehicleIcon: {
            type: raw.vehicleIcon.type || 'theme',
            ...(raw.vehicleIcon.customImageUrl
              ? { customImageUrl: raw.vehicleIcon.customImageUrl }
              : {}),
          },
        }
      : {}),
    ...(typeof raw.totalDays === 'number' && raw.totalDays >= 1
      ? { totalDays: Math.min(30, Math.round(raw.totalDays)) }
      : {}),
    ...(typeof raw.tripDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.tripDate.trim())
      ? { tripDate: raw.tripDate.trim() }
      : {}),
    ...(raw.dayDates && typeof raw.dayDates === 'object'
      ? { dayDates: raw.dayDates }
      : {}),
    completed: Boolean(raw.completed),
    ...(typeof raw.completedAt === 'string' && raw.completedAt.trim()
      ? { completedAt: raw.completedAt.trim().slice(0, 48) }
      : {}),
    lastMode: raw.lastMode === 'parent' ? 'parent' : 'tablet',
    lastConnectedAt: String(raw.lastConnectedAt || new Date().toISOString()),
  };
}

function writeConnectedTripsCookie(entries: SavedConnectedTrip[]): void {
  // Strip any potentially large base64 customImageUrl before writing cookie (4KB browser cookie cap)
  const compact = entries.slice(0, MAX_CONNECTED_TRIPS).map((e) => ({
    t: e.tripId || undefined,
    r: e.roomCode,
    p: e.kidPin || undefined,
    n: e.title.slice(0, 60),
    h: e.theme,
    c: e.completed ? 1 : undefined,
    m: e.lastMode === 'parent' ? 'p' : 't',
    d: e.lastConnectedAt,
  }));
  const serialized = JSON.stringify(compact);
  if (serialized.length <= 3400) {
    setCookie(CONNECTED_TRIPS_COOKIE, serialized);
  } else {
    setCookie(CONNECTED_TRIPS_COOKIE, JSON.stringify(compact.slice(0, 4)));
  }
}

export function listConnectedTrips(): SavedConnectedTrip[] {
  const fromStorage = getStorageJson<Partial<SavedConnectedTrip>[]>(
    CONNECTED_TRIPS_STORAGE_KEY
  );
  let entries: SavedConnectedTrip[] = [];
  if (Array.isArray(fromStorage)) {
    entries = fromStorage
      .map(sanitizeConnectedEntry)
      .filter((e): e is SavedConnectedTrip => Boolean(e));
  }

  if (entries.length === 0) {
    const rawCookie = getCookie(CONNECTED_TRIPS_COOKIE);
    if (rawCookie) {
      try {
        const parsed = JSON.parse(rawCookie) as Array<Record<string, string>>;
        if (Array.isArray(parsed)) {
          entries = parsed
            .map((c) =>
              sanitizeConnectedEntry({
                tripId: c.t || null,
                roomCode: c.r || '',
                kidPin: c.p || null,
                title: c.n || '',
                theme: (c.h as ThemeId) || 'dino',
                completed: Boolean(c.c),
                lastMode: c.m === 'p' ? 'parent' : 'tablet',
                lastConnectedAt: c.d || new Date().toISOString(),
              })
            )
            .filter((e): e is SavedConnectedTrip => Boolean(e));
          if (entries.length > 0) {
            setStorageJson(CONNECTED_TRIPS_STORAGE_KEY, entries);
          }
        }
      } catch {
        // Ignore malformed cookie
      }
    }
  }

  return entries.sort(
    (a, b) =>
      new Date(b.lastConnectedAt).getTime() - new Date(a.lastConnectedAt).getTime()
  );
}

export function saveConnectedTrip(entry: {
  tripId?: string | null;
  roomCode?: string | null;
  kidPin?: string | null;
  title?: string;
  theme?: ThemeId;
  vehicleIcon?: VehicleIconConfig;
  totalDays?: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  completed?: boolean;
  completedAt?: string;
  lastMode?: 'tablet' | 'parent';
}): SavedConnectedTrip[] {
  const roomCode = safeNormalizeCode(entry.roomCode);
  if (!roomCode || roomCode.length < 3) {
    return listConnectedTrips();
  }

  const existingList = listConnectedTrips();
  const prev = existingList.find(
    (item) =>
      item.roomCode === roomCode ||
      (entry.tripId && item.tripId && item.tripId === entry.tripId)
  );

  const resolvedCompleted =
    typeof entry.completed === 'boolean' ? entry.completed : Boolean(prev?.completed);
  const resolvedCompletedAt = resolvedCompleted
    ? entry.completedAt || prev?.completedAt
    : undefined;

  const merged = sanitizeConnectedEntry({
    tripId: entry.tripId ?? prev?.tripId ?? null,
    roomCode,
    kidPin: safeNormalizePin(entry.kidPin) ?? prev?.kidPin ?? null,
    title:
      entry.title && entry.title.trim().length > 0
        ? entry.title
        : prev?.title || `Trip ${roomCode}`,
    theme: entry.theme || prev?.theme || 'dino',
    vehicleIcon: entry.vehicleIcon || prev?.vehicleIcon,
    totalDays: entry.totalDays ?? prev?.totalDays,
    tripDate: entry.tripDate !== undefined ? entry.tripDate : prev?.tripDate,
    dayDates: entry.dayDates !== undefined ? entry.dayDates : prev?.dayDates,
    completed: resolvedCompleted,
    completedAt: resolvedCompletedAt,
    lastMode: entry.lastMode || prev?.lastMode || 'tablet',
    lastConnectedAt: new Date().toISOString(),
  });

  if (!merged) return existingList;

  const next = [
    merged,
    ...existingList.filter((item) => item.roomCode !== roomCode),
  ].slice(0, MAX_CONNECTED_TRIPS);

  setStorageJson(CONNECTED_TRIPS_STORAGE_KEY, next);
  writeConnectedTripsCookie(next);
  return next;
}

export function removeConnectedTrip(roomCodeOrTripId: string): SavedConnectedTrip[] {
  const target = roomCodeOrTripId.trim().toUpperCase();
  const existingList = listConnectedTrips();
  const next = existingList.filter(
    (item) =>
      item.roomCode.toUpperCase() !== target &&
      (item.tripId || '').toUpperCase() !== target
  );
  setStorageJson(CONNECTED_TRIPS_STORAGE_KEY, next);
  writeConnectedTripsCookie(next);

  const active = loadActiveTripSession();
  if (
    active &&
    ((active.roomCode && active.roomCode.toUpperCase() === target) ||
      (active.tripId && active.tripId.toUpperCase() === target))
  ) {
    clearActiveTripSession();
  }
  return next;
}

function getOverrideKey(tripIdOrCode: string): string {
  return `${OVERRIDE_PREFIX}${tripIdOrCode.trim().toUpperCase()}`;
}

export function loadDeviceTripOverride(
  tripId?: string | null,
  roomCode?: string | null
): DeviceTripOverrides | null {
  const keys = [tripId, roomCode]
    .map((k) => (k ? getOverrideKey(k) : null))
    .filter((k): k is string => Boolean(k));
  for (const key of keys) {
    const val = getStorageJson<DeviceTripOverrides>(key);
    if (val && typeof val === 'object') return val;
  }
  return null;
}

export function vehicleIconSignature(icon?: VehicleIconConfig): string {
  return `${icon?.type || 'theme'}|${icon?.customImageUrl || ''}`;
}

export function saveDeviceTripOverride(
  keys: { tripId?: string | null; roomCode?: string | null },
  patch: Partial<DeviceTripOverrides>
): void {
  const current = loadDeviceTripOverride(keys.tripId, keys.roomCode);
  const next: DeviceTripOverrides = {
    ...(current || {}),
    ...patch,
    ...(current?.vehicleIconPendingCloud && current.vehicleIconCloudBaseline !== undefined
      ? { vehicleIconCloudBaseline: current.vehicleIconCloudBaseline }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  if (keys.tripId) setStorageJson(getOverrideKey(keys.tripId), next);
  if (keys.roomCode) setStorageJson(getOverrideKey(keys.roomCode), next);
}

export function clearDeviceTripOverride(
  keys: { tripId?: string | null; roomCode?: string | null },
  fields?: Array<'vehicleIcon' | 'currentDay' | 'completed'>
): void {
  const current = loadDeviceTripOverride(keys.tripId, keys.roomCode);
  if (!current) return;
  if (!fields || fields.length === 0) {
    if (keys.tripId) removeStorageKey(getOverrideKey(keys.tripId));
    if (keys.roomCode) removeStorageKey(getOverrideKey(keys.roomCode));
    return;
  }
  const next: DeviceTripOverrides = { ...current };
  if (fields.includes('vehicleIcon')) {
    delete next.vehicleIcon;
    delete next.vehicleIconPendingCloud;
    delete next.vehicleIconCloudBaseline;
  }
  if (fields.includes('currentDay')) {
    delete next.currentDay;
    delete next.currentDayPendingCloud;
  }
  if (fields.includes('completed')) {
    delete next.completed;
    delete next.completedAt;
    delete next.completedPendingCloud;
  }
  if (!next.vehicleIcon && next.currentDay == null && !next.completedPendingCloud) {
    if (keys.tripId) removeStorageKey(getOverrideKey(keys.tripId));
    if (keys.roomCode) removeStorageKey(getOverrideKey(keys.roomCode));
  } else {
    next.updatedAt = new Date().toISOString();
    if (keys.tripId) setStorageJson(getOverrideKey(keys.tripId), next);
    if (keys.roomCode) setStorageJson(getOverrideKey(keys.roomCode), next);
  }
}

export function applyDeviceTripOverrides(room: TripRoom): TripRoom {
  const override = loadDeviceTripOverride(room.tripId, room.roomCode);
  if (!override) return room;

  let next = room;
  const resolvedFieldsToClear: Array<'vehicleIcon' | 'currentDay' | 'completed'> = [];

  if (override.vehicleIcon && override.vehicleIconPendingCloud) {
    const cloudSig = vehicleIconSignature(room.vehicleIcon);
    const overrideSig = vehicleIconSignature(override.vehicleIcon);
    const baselineSig = override.vehicleIconCloudBaseline;
    if (cloudSig === overrideSig) {
      resolvedFieldsToClear.push('vehicleIcon');
    } else if (
      baselineSig !== undefined ? cloudSig === baselineSig : cloudSig === 'theme|'
    ) {
      // Cloud still holds the prior value (e.g. rejected by older ruleset); preserve device choice
      next = {
        ...next,
        vehicleIcon: override.vehicleIcon,
      };
    } else {
      // Cloud explicitly updated to another icon from another device
      resolvedFieldsToClear.push('vehicleIcon');
    }
  }

  if (override.currentDay != null && override.currentDayPendingCloud) {
    const maxDays = Math.max(1, Number(next.totalDays) || 1);
    const clampedOverride = Math.max(1, Math.min(maxDays, override.currentDay));
    if (room.currentDay === clampedOverride) {
      resolvedFieldsToClear.push('currentDay');
    } else {
      next = {
        ...next,
        currentDay: clampedOverride,
      };
    }
  }

  if (typeof override.completed === 'boolean' && override.completedPendingCloud) {
    if (Boolean(room.completed) === override.completed) {
      resolvedFieldsToClear.push('completed');
    } else {
      next = {
        ...next,
        completed: override.completed,
        completedAt: override.completed ? override.completedAt : undefined,
        previewPlaying: override.completed ? false : next.previewPlaying,
      };
    }
  }

  if (resolvedFieldsToClear.length > 0) {
    clearDeviceTripOverride(
      { tripId: room.tripId, roomCode: room.roomCode },
      resolvedFieldsToClear
    );
  }

  return next;
}
