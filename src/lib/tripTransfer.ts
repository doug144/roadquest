import { inferBingoImageKey } from '../components/BingoArt';
import { sanitizeDeviceProfilesList } from './deviceProfiles';
import { resolveNormalizedDates } from './tripDates';
import type { ThemeId, TripRoom } from '../types/trip';

export interface TripExportEnvelope {
  format: 'roadquest-trip-v1';
  exportedAt: string;
  trip: TripRoom;
}

const VALID_THEMES: ThemeId[] = [
  'atlas',
  'dino',
  'space',
  'forest',
  'ocean',
  'night',
  'princess',
];

export function exportTripToJsonFile(room: TripRoom): void {
  const envelope: TripExportEnvelope = {
    format: 'roadquest-trip-v1',
    exportedAt: new Date().toISOString(),
    trip: room,
  };
  const json = JSON.stringify(envelope, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeCode = (room.roomCode || 'TRIP').replace(/[^A-Z0-9_-]/gi, '');
  link.href = url;
  link.download = `RoadQuest-${safeCode}-trip.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function resetTripRoomProgress(room: TripRoom): TripRoom {
  const firstStop = [...room.stops].sort((a, b) => a.order - b.order)[0];
  const startPoint = room.routeSummary.path[0] || {
    lat: firstStop?.lat ?? 37.7749,
    lng: firstStop?.lng ?? -122.4194,
  };

  return {
    ...room,
    currentDay: 1,
    completed: false,
    completedAt: undefined,
    departureTime: new Date().toISOString(),
    previewPlaying: false,
    currentPosition: {
      lat: startPoint.lat,
      lng: startPoint.lng,
      progressRatio: 0,
      speedMph: 0,
      updatedAt: new Date().toISOString(),
    },
    stops: room.stops.map((s, idx) => ({
      ...s,
      visited: idx === 0,
    })),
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
    snacks: room.snacks.map((s) => ({
      ...s,
      status: 'locked',
      revealedAt: undefined,
    })),
    bingo: {
      ...room.bingo,
      ispyScore: 0,
      items: room.bingo.items.map((item) => ({
        ...item,
        spotted: false,
      })),
    },
    licensePlates: {
      spottedStates: [],
    },
    ...(Array.isArray(room.deviceProfiles)
      ? {
          deviceProfiles: room.deviceProfiles.map((p) => ({
            ...p,
            bingoSpottedIds: [],
            bingoScore: 0,
            spottedPlates: [],
            triviaAnswers: {},
          })),
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function parseImportedTripJson(
  rawText: string,
  options?: { resetProgress?: boolean }
): TripRoom {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid trip file structure.');
  }

  const candidate =
    'trip' in parsed && (parsed as { trip?: unknown }).trip
      ? (parsed as { trip: unknown }).trip
      : parsed;

  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Trip data is missing from the imported file.');
  }

  const raw = candidate as Partial<TripRoom>;

  if (!Array.isArray(raw.stops) || raw.stops.length < 2) {
    throw new Error('Imported trip must include at least 2 stops.');
  }

  const stops = raw.stops.map((s, idx) => {
    const rawDuration = Number(s.stopDurationMinutes);
    const defaultDuration = idx === 0 || idx === raw.stops!.length - 1 ? 0 : 15;
    return {
      id: typeof s.id === 'string' && s.id ? s.id : `stop-${idx + 1}`,
      order: typeof s.order === 'number' ? s.order : idx,
      dayNumber: typeof s.dayNumber === 'number' && s.dayNumber >= 1 ? Math.min(30, Math.round(s.dayNumber)) : 1,
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `Stop ${idx + 1}`,
      address: typeof s.address === 'string' ? s.address : '',
      lat: Number(s.lat) || 37.7749,
      lng: Number(s.lng) || -122.4194,
      placeId: typeof s.placeId === 'string' ? s.placeId : undefined,
      markerCategory: s.markerCategory || (idx === 0 ? 'start' : idx === raw.stops!.length - 1 ? 'destination' : 'scenic'),
      customLabel: typeof s.customLabel === 'string' ? s.customLabel : s.name || `Stop ${idx + 1}`,
      estimatedDurationFromPrevSeconds: Math.max(0, Number(s.estimatedDurationFromPrevSeconds) || 0),
      estimatedDistanceFromPrevMeters: Math.max(0, Number(s.estimatedDistanceFromPrevMeters) || 0),
      stopDurationMinutes: Number.isFinite(rawDuration)
        ? Math.max(0, Math.min(720, Math.round(rawDuration)))
        : defaultDuration,
      storyTitle: typeof s.storyTitle === 'string' ? s.storyTitle : '',
      storyBody: typeof s.storyBody === 'string' ? s.storyBody : '',
      funFacts: Array.isArray(s.funFacts) ? s.funFacts.map(String) : [],
      trivia: Array.isArray(s.trivia) ? s.trivia : [],
      visited: Boolean(s.visited),
    };
  });

  const sortedStops = [...stops].sort((a, b) => a.order - b.order);
  const path =
    raw.routeSummary?.path && Array.isArray(raw.routeSummary.path) && raw.routeSummary.path.length >= 2
      ? raw.routeSummary.path.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }))
      : sortedStops.map((s) => ({ lat: s.lat, lng: s.lng }));

  const family =
    Array.isArray(raw.family) && raw.family.length > 0
      ? raw.family
      : [
          {
            id: 'fam-1',
            name: 'Family DJ',
            role: 'parent' as const,
            favoriteVibe: 'Road Trip Mix',
            color: '#C2592B',
          },
        ];

  const theme: ThemeId =
    raw.theme && VALID_THEMES.includes(raw.theme) ? raw.theme : 'dino';

  const bingoItems = Array.isArray(raw.bingo?.items)
    ? raw.bingo.items.map((item, idx) => ({
        id: typeof item.id === 'string' ? item.id : `b-${idx + 1}`,
        label: typeof item.label === 'string' ? item.label : `Treasure ${idx + 1}`,
        category: item.category || 'fun',
        imageKey: item.imageKey || inferBingoImageKey({ label: item.label || '', category: item.category || 'fun' }),
        spotted: Boolean(item.spotted),
      }))
    : [];

  const importedTotalDays = Math.max(1, Math.min(30, Math.round(Number(raw.totalDays) || 1)));
  const importedDates = resolveNormalizedDates({
    tripDate: raw.tripDate,
    dayDates: raw.dayDates,
    totalDays: importedTotalDays,
  });

  const room: TripRoom = {
    roomCode:
      typeof raw.roomCode === 'string' && raw.roomCode.trim()
        ? raw.roomCode.trim().toUpperCase()
        : 'IMPORT',
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 120)
        : 'Imported Family Road Trip',
    theme,
    vehicleIcon: raw.vehicleIcon || { type: 'theme' },
    totalDays: importedTotalDays,
    currentDay: Math.max(1, Math.min(30, Math.round(Number(raw.currentDay) || 1))),
    ...(importedDates.tripDate ? { tripDate: importedDates.tripDate } : {}),
    ...(Object.keys(importedDates.dayDates).length > 0
      ? { dayDates: importedDates.dayDates }
      : {}),
    departureTime:
      typeof raw.departureTime === 'string'
        ? raw.departureTime
        : new Date().toISOString(),
    trackingMode: raw.trackingMode === 'gps' ? 'gps' : 'preview',
    previewPlaying: false,
    previewSpeedMultiplier: Number(raw.previewSpeedMultiplier) || 8,
    currentPosition: raw.currentPosition || {
      lat: sortedStops[0].lat,
      lng: sortedStops[0].lng,
      progressRatio: 0,
      speedMph: 0,
      updatedAt: new Date().toISOString(),
    },
    routeSummary: {
      totalMeters:
        Number(raw.routeSummary?.totalMeters) ||
        sortedStops.reduce((sum, s) => sum + s.estimatedDistanceFromPrevMeters, 0) ||
        50000,
      totalDurationSeconds:
        Number(raw.routeSummary?.totalDurationSeconds) ||
        sortedStops.reduce((sum, s) => sum + s.estimatedDurationFromPrevSeconds, 0) ||
        3600,
      path,
    },
    stops: sortedStops,
    family,
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
    snacks: Array.isArray(raw.snacks) ? raw.snacks : [],
    dj: raw.dj || {
      activeDjId: family[0].id,
      turnNote: 'Take turns picking favorite road trip songs!',
      lastChangedAt: new Date().toISOString(),
    },
    bingo: {
      gridSize: raw.bingo?.gridSize || 4,
      ispyScore: Number(raw.bingo?.ispyScore) || 0,
      items: bingoItems,
    },
    licensePlates: {
      spottedStates: Array.isArray(raw.licensePlates?.spottedStates)
        ? Array.from(
            new Set(
              raw.licensePlates.spottedStates
                .filter((s): s is string => typeof s === 'string')
                .map((s) => s.trim().toUpperCase())
                .filter((s) => /^[A-Z]{2}$/.test(s))
            )
          ).slice(0, 60)
        : [],
    },
    deviceProfiles: sanitizeDeviceProfilesList(raw.deviceProfiles, theme),
    completed: Boolean(raw.completed),
    ...(raw.completed && typeof raw.completedAt === 'string' && raw.completedAt.trim()
      ? { completedAt: raw.completedAt.trim().slice(0, 48) }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  return options?.resetProgress ? resetTripRoomProgress(room) : room;
}
