import type { TripRoom } from '../types/trip';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeTripDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return isValidIsoDate(trimmed) ? trimmed : undefined;
}

export function sanitizeDayDates(
  raw: unknown,
  totalDays: number,
  fallbackDay1?: string
): Record<string, string> {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(totalDays) || 1)));
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
      const dayNum = Number(key);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > maxDays) continue;
      const clean = sanitizeTripDate(val);
      if (clean) {
        out[String(dayNum)] = clean;
      }
    }
  }
  const cleanFallback = sanitizeTripDate(fallbackDay1);
  if (cleanFallback && !out['1']) {
    out['1'] = cleanFallback;
  }
  return out;
}

export function resolveNormalizedDates(opts: {
  tripDate?: unknown;
  dayDates?: unknown;
  totalDays?: unknown;
}): {
  tripDate?: string;
  dayDates: Record<string, string>;
} {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(opts.totalDays) || 1)));
  const rawTripDate = sanitizeTripDate(opts.tripDate);
  const dayDates = sanitizeDayDates(opts.dayDates, maxDays, rawTripDate);

  if (maxDays === 1) {
    const resolved = rawTripDate || dayDates['1'];
    return {
      tripDate: resolved,
      dayDates: resolved ? { '1': resolved } : {},
    };
  }

  // For multi-day trips, anchor tripDate to Day 1 if set, otherwise rawTripDate or earliest configured day date
  const orderedDates = Array.from({ length: maxDays }, (_, idx) => dayDates[String(idx + 1)])
    .filter((d): d is string => Boolean(d));
  const earliest = orderedDates.length > 0 ? [...orderedDates].sort()[0] : undefined;
  const tripDate = dayDates['1'] || rawTripDate || earliest;

  return {
    tripDate,
    dayDates,
  };
}

export function getDayDate(
  trip: { tripDate?: string; dayDates?: Record<string, string> },
  dayNumber: number
): string | undefined {
  const cleanDay = Math.max(1, Math.round(Number(dayNumber) || 1));
  const fromMap = sanitizeTripDate(trip.dayDates?.[String(cleanDay)]);
  if (fromMap) return fromMap;
  if (cleanDay === 1) {
    return sanitizeTripDate(trip.tripDate);
  }
  return undefined;
}

export function getPrimaryTripDate(trip: {
  tripDate?: string;
  dayDates?: Record<string, string>;
  totalDays?: number;
}): string | undefined {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));
  const direct = sanitizeTripDate(trip.tripDate);
  if (maxDays <= 1) {
    return direct || sanitizeTripDate(trip.dayDates?.['1']);
  }
  const day1 = sanitizeTripDate(trip.dayDates?.['1']);
  if (day1) return day1;
  if (direct) return direct;
  const all = getOrderedDayDates(trip);
  if (all.length === 0) return undefined;
  return all.map((entry) => entry.date).sort()[0];
}

export function getOrderedDayDates(trip: {
  tripDate?: string;
  dayDates?: Record<string, string>;
  totalDays?: number;
}): Array<{ dayNumber: number; date: string }> {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));
  const items: Array<{ dayNumber: number; date: string }> = [];
  for (let d = 1; d <= maxDays; d++) {
    const dt = getDayDate(trip, d);
    if (dt) {
      items.push({ dayNumber: d, date: dt });
    }
  }
  return items;
}

function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatTripDateShort(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  return parseLocalDate(isoDate).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTripDateCompact(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  return parseLocalDate(isoDate).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTripDateRangeLabel(trip: {
  tripDate?: string;
  dayDates?: Record<string, string>;
  totalDays?: number;
}): string | null {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));
  if (maxDays <= 1) {
    const single = getPrimaryTripDate(trip);
    return single ? formatTripDateShort(single) : null;
  }

  const ordered = getOrderedDayDates(trip);
  if (ordered.length === 0) return null;
  if (ordered.length === 1) {
    return `Day ${ordered[0].dayNumber}: ${formatTripDateShort(ordered[0].date)}`;
  }

  const years = new Set(ordered.map((d) => d.date.slice(0, 4)));
  if (ordered.length <= 3) {
    if (years.size === 1) {
      return `${ordered.map((d) => formatTripDateCompact(d.date)).join(' · ')}, ${ordered[0].date.slice(0, 4)}`;
    }
    return ordered.map((d) => formatTripDateShort(d.date)).join(' · ');
  }

  const sortedDates = ordered.map((d) => d.date).sort();
  const first = sortedDates[0];
  const last = sortedDates[sortedDates.length - 1];
  return `${formatTripDateCompact(first)} – ${formatTripDateShort(last)} (${ordered.length} dates)`;
}

export function fillConsecutiveDayDates(
  startDateIso: string,
  totalDays: number
): Record<string, string> {
  const base = isValidIsoDate(startDateIso) ? startDateIso : getTodayIsoDate();
  const [y, m, d] = base.split('-').map(Number);
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(totalDays) || 1)));
  const out: Record<string, string> = {};
  for (let i = 0; i < maxDays; i++) {
    const dt = new Date(y, m - 1, d + i);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    out[String(i + 1)] = `${yy}-${mm}-${dd}`;
  }
  return out;
}

export function getTripSortDateMs(trip: {
  tripDate?: string;
  dayDates?: Record<string, string>;
  totalDays?: number;
}): number | null {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));
  const candidates: string[] = [];
  if (maxDays > 1 && trip.dayDates) {
    for (let d = 1; d <= maxDays; d++) {
      const val = sanitizeTripDate(trip.dayDates[String(d)]);
      if (val) candidates.push(val);
    }
  }
  const direct = sanitizeTripDate(trip.tripDate);
  if (direct) candidates.push(direct);
  if (candidates.length === 0) return null;
  const earliest = candidates.sort()[0];
  const [y, m, d] = earliest.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function compareTripsByDate(
  a: Pick<TripRoom, 'tripDate' | 'dayDates' | 'totalDays' | 'updatedAt'>,
  b: Pick<TripRoom, 'tripDate' | 'dayDates' | 'totalDays' | 'updatedAt'>,
  direction: 'asc' | 'desc' = 'desc'
): number {
  const dateA = getTripSortDateMs(a);
  const dateB = getTripSortDateMs(b);

  if (dateA !== null && dateB !== null) {
    if (dateA !== dateB) {
      return direction === 'asc' ? dateA - dateB : dateB - dateA;
    }
  } else if (dateA !== null) {
    return -1; // Dated trips always appear before undated trips
  } else if (dateB !== null) {
    return 1;
  }

  return (
    new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );
}

function addDaysToIsoDate(isoDate: string, daysOffset: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + daysOffset);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getTripEndDateIso(trip: {
  tripDate?: string;
  dayDates?: Record<string, string>;
  totalDays?: number;
}): string | undefined {
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));
  if (maxDays <= 1) {
    return getPrimaryTripDate(trip);
  }

  const ordered = getOrderedDayDates(trip);
  if (ordered.length === 0) return undefined;

  const latestConfigured = ordered.map((o) => o.date).sort()[ordered.length - 1];
  const lastDayEntry = ordered[ordered.length - 1];
  if (lastDayEntry.dayNumber < maxDays) {
    const extrapolatedEnd = addDaysToIsoDate(
      lastDayEntry.date,
      maxDays - lastDayEntry.dayNumber
    );
    return extrapolatedEnd > latestConfigured ? extrapolatedEnd : latestConfigured;
  }
  return latestConfigured;
}

export function hasTripDatePassed(
  trip: {
    tripDate?: string;
    dayDates?: Record<string, string>;
    totalDays?: number;
    completed?: boolean;
  },
  todayIso: string = getTodayIsoDate()
): boolean {
  if (trip.completed) return false;
  const endIso = getTripEndDateIso(trip);
  return Boolean(endIso && endIso < todayIso);
}

export function getMatchingTripDayForDate(
  trip: {
    tripDate?: string;
    dayDates?: Record<string, string>;
    totalDays?: number;
  },
  targetIso: string = getTodayIsoDate()
): number | null {
  if (!isValidIsoDate(targetIso)) return null;
  const maxDays = Math.max(1, Math.min(30, Math.round(Number(trip.totalDays) || 1)));

  for (let d = 1; d <= maxDays; d++) {
    if (getDayDate(trip, d) === targetIso) {
      return d;
    }
  }

  if (maxDays > 1) {
    const ordered = getOrderedDayDates(trip);
    for (let i = ordered.length - 1; i >= 0; i--) {
      const anchor = ordered[i];
      if (targetIso >= anchor.date) {
        const diffDays = Math.round(
          (parseLocalDate(targetIso).getTime() - parseLocalDate(anchor.date).getTime()) /
            86400000
        );
        const inferredDay = anchor.dayNumber + diffDays;
        if (inferredDay >= 1 && inferredDay <= maxDays && !getDayDate(trip, inferredDay)) {
          return inferredDay;
        }
        break;
      }
    }
  }

  return null;
}

