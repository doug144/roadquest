import type { DeviceProfile, ThemeId, TripRoom } from '../types/trip';

const DEVICE_ID_KEY = 'roadquest:device-profile-id';
const DEVICE_NAME_KEY = 'roadquest:device-profile-name';
const ACTIVE_PROFILE_PREFIX = 'roadquest:active-profile:';

export const VALID_THEMES: ThemeId[] = [
  'atlas',
  'dino',
  'space',
  'forest',
  'ocean',
  'night',
  'princess',
];

export function sanitizeDeviceProfileId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return cleaned || `dev-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'dev-local';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{3,48}$/.test(existing)) {
      return existing;
    }
    const created = `dev-${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return 'dev-local';
  }
}

export function getStoredDeviceName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(DEVICE_NAME_KEY) || '').trim().slice(0, 40);
  } catch {
    return '';
  }
}

export function setStoredDeviceName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = name.trim().slice(0, 40);
    if (clean) {
      window.localStorage.setItem(DEVICE_NAME_KEY, clean);
    } else {
      window.localStorage.removeItem(DEVICE_NAME_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredActiveProfileId(roomCode?: string | null): string {
  const fallback = getOrCreateLocalDeviceId();
  if (typeof window === 'undefined' || !roomCode) return fallback;
  try {
    const saved = window.localStorage.getItem(
      `${ACTIVE_PROFILE_PREFIX}${roomCode.trim().toUpperCase()}`
    );
    if (saved && /^[a-zA-Z0-9_-]{3,48}$/.test(saved)) {
      return saved;
    }
  } catch {
    // Ignore
  }
  return fallback;
}

export function setStoredActiveProfileId(
  roomCode: string | null | undefined,
  profileId: string
): void {
  if (typeof window === 'undefined' || !roomCode) return;
  try {
    window.localStorage.setItem(
      `${ACTIVE_PROFILE_PREFIX}${roomCode.trim().toUpperCase()}`,
      sanitizeDeviceProfileId(profileId)
    );
  } catch {
    // Ignore
  }
}

export function sanitizeDeviceProfile(
  raw: Partial<DeviceProfile>,
  fallbackTheme: ThemeId
): DeviceProfile {
  const id = sanitizeDeviceProfileId(raw.id);
  const name =
    String(raw.name || 'Explorer Tablet')
      .trim()
      .slice(0, 40) || 'Explorer Tablet';
  const theme: ThemeId =
    raw.theme && VALID_THEMES.includes(raw.theme) ? raw.theme : fallbackTheme;
  const bingoSpottedIds = Array.isArray(raw.bingoSpottedIds)
    ? Array.from(
        new Set(
          raw.bingoSpottedIds
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim().slice(0, 80))
            .filter(Boolean)
        )
      ).slice(0, 36)
    : [];
  const bingoScore = Math.max(0, Math.round(Number(raw.bingoScore) || 0));
  const spottedPlates = Array.isArray(raw.spottedPlates)
    ? Array.from(
        new Set(
          raw.spottedPlates
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().toUpperCase())
            .filter((s) => /^[A-Z]{2}$/.test(s))
        )
      ).slice(0, 60)
    : [];

  const triviaAnswers: Record<string, number> = {};
  if (raw.triviaAnswers && typeof raw.triviaAnswers === 'object') {
    for (const [k, v] of Object.entries(raw.triviaAnswers).slice(0, 200)) {
      const cleanKey = String(k).trim().slice(0, 140);
      const choice = Number(v);
      if (cleanKey && Number.isInteger(choice) && choice >= 0 && choice <= 12) {
        triviaAnswers[cleanKey] = choice;
      }
    }
  }

  return {
    id,
    name,
    theme,
    bingoSpottedIds,
    bingoScore,
    spottedPlates,
    triviaAnswers,
    lastActiveAt: String(raw.lastActiveAt || new Date().toISOString()).slice(0, 48),
  };
}

export function sanitizeDeviceProfilesList(
  rawList: unknown,
  fallbackTheme: ThemeId
): DeviceProfile[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: DeviceProfile[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const clean = sanitizeDeviceProfile(item as Partial<DeviceProfile>, fallbackTheme);
    if (seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
    if (out.length >= 16) break;
  }
  return out;
}

export function resolveActiveProfile(
  room: TripRoom,
  profileId: string,
  preferredName?: string
): { profile: DeviceProfile; isRegistered: boolean } {
  const existing = (room.deviceProfiles || []).find((p) => p.id === profileId);
  if (existing) {
    return { profile: existing, isRegistered: true };
  }
  return {
    profile: {
      id: sanitizeDeviceProfileId(profileId),
      name:
        (preferredName || '').trim().slice(0, 40) ||
        getStoredDeviceName() ||
        'Explorer Tablet',
      theme: room.theme,
      bingoSpottedIds: [],
      bingoScore: 0,
      spottedPlates: Array.from(
        new Set(room.licensePlates?.spottedStates || [])
      ).slice(0, 60),
      triviaAnswers: {},
      lastActiveAt: new Date().toISOString(),
    },
    isRegistered: false,
  };
}

export function upsertDeviceProfileInList(
  room: TripRoom,
  profileId: string,
  updater: (current: DeviceProfile) => DeviceProfile,
  preferredName?: string
): DeviceProfile[] {
  const list = [...(room.deviceProfiles || [])];
  const idx = list.findIndex((p) => p.id === profileId);
  const base =
    idx >= 0
      ? list[idx]
      : resolveActiveProfile(room, profileId, preferredName).profile;
  const updated = sanitizeDeviceProfile(
    {
      ...updater(base),
      id: base.id,
      lastActiveAt: new Date().toISOString(),
    },
    room.theme
  );
  if (idx >= 0) {
    list[idx] = updated;
    return list.slice(0, 16);
  }
  return [...list, updated].slice(0, 16);
}

export function getAllFoundPlatesOnTrip(room: TripRoom): string[] {
  const set = new Set<string>(room.licensePlates?.spottedStates || []);
  for (const p of room.deviceProfiles || []) {
    for (const code of p.spottedPlates || []) {
      set.add(code);
    }
  }
  return Array.from(set).slice(0, 60);
}
