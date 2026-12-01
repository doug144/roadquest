import type {
  LatLngPoint,
  Milestone,
  RouteSummary,
  TripRoom,
  WaypointStop,
} from '../types/trip';

const EARTH_RADIUS_METERS = 6371000;

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computePathTotalMeters(path: LatLngPoint[]): number {
  if (path.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += haversineMeters(path[i - 1], path[i]);
  }
  return total;
}

export function interpolatePointAlongPath(
  path: LatLngPoint[],
  ratio: number
): LatLngPoint {
  if (path.length === 0) return { lat: 37.7749, lng: -122.4194 };
  if (path.length === 1 || ratio <= 0) return path[0];
  if (ratio >= 1) return path[path.length - 1];

  const total = computePathTotalMeters(path);
  if (total === 0) return path[0];

  const target = ratio * total;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const segLen = haversineMeters(path[i - 1], path[i]);
    if (acc + segLen >= target && segLen > 0) {
      const t = (target - acc) / segLen;
      return {
        lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t,
        lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * t,
      };
    }
    acc += segLen;
  }
  return path[path.length - 1];
}

export function projectPointOntoPath(
  point: LatLngPoint,
  path: LatLngPoint[]
): { closestPoint: LatLngPoint; progressRatio: number } {
  if (path.length === 0) {
    return { closestPoint: point, progressRatio: 0 };
  }
  if (path.length === 1) {
    return { closestPoint: path[0], progressRatio: 0 };
  }

  const total = computePathTotalMeters(path);
  if (total === 0) {
    return { closestPoint: path[0], progressRatio: 0 };
  }

  let bestDist = Infinity;
  let bestPoint = path[0];
  let bestAccDist = 0;
  let acc = 0;

  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const segLen = haversineMeters(a, b);
    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = ((point.lng - a.lng) * dx + (point.lat - a.lat) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const proj = {
      lat: a.lat + dy * t,
      lng: a.lng + dx * t,
    };
    const dist = haversineMeters(point, proj);
    if (dist < bestDist) {
      bestDist = dist;
      bestPoint = proj;
      bestAccDist = acc + segLen * t;
    }
    acc += segLen;
  }

  return {
    closestPoint: bestPoint,
    progressRatio: Math.max(0, Math.min(1, bestAccDist / total)),
  };
}

export function getStopDurationMinutes(
  stop: WaypointStop,
  index: number,
  totalStops: number
): number {
  if (
    typeof stop.stopDurationMinutes === 'number' &&
    Number.isFinite(stop.stopDurationMinutes)
  ) {
    return Math.max(0, Math.min(720, Math.round(stop.stopDurationMinutes)));
  }
  return index === 0 || index === totalStops - 1 ? 0 : 15;
}

export function isOvernightStop(
  sortedStops: WaypointStop[],
  index: number,
  totalDays: number
): boolean {
  if (totalDays <= 1 || sortedStops.length < 2) return false;
  if (index <= 0 || index >= sortedStops.length - 1) return false;
  const currentDay = Math.max(1, Number(sortedStops[index]?.dayNumber) || 1);
  const nextDay = Math.max(1, Number(sortedStops[index + 1]?.dayNumber) || 1);
  return nextDay > currentDay;
}

export interface StopComputedDetail {
  stop: WaypointStop;
  cumulativeMeters: number;
  cumulativeDurationSeconds: number;
  stopDurationMinutes: number;
  isOvernight: boolean;
  stopProgressRatio: number;
  etaDate: Date;
  isPassed: boolean;
  minutesAway: number;
  milesAway: number;
}

export interface DayRouteStats {
  dayNumber: number;
  startRatio: number;
  endRatio: number;
  percentComplete: number;
  milesTraveled: number;
  milesRemaining: number;
  totalMiles: number;
  minutesRemaining: number;
  drivingMinutesRemaining?: number;
  totalStopMinutesRemaining?: number;
  finalEtaDate: Date;
  stopsCount: number;
}

export interface ComputedTripStats {
  percentComplete: number;
  milesTraveled: number;
  milesRemaining: number;
  totalMiles: number;
  minutesRemaining: number;
  drivingMinutesRemaining: number;
  totalStopMinutesRemaining: number;
  totalPlannedStopMinutes: number;
  finalEtaDate: Date;
  stopDetails: StopComputedDetail[];
  nextStop?: {
    stop: WaypointStop;
    etaDate: Date;
    minutesAway: number;
    milesAway: number;
  };
  dayStats: Record<number, DayRouteStats>;
}

/**
 * Stable deterministic signature for the ordered stop list (used to avoid
 * redundant Google Routes API calls when stops haven't changed).
 */
export function computeStopsSignature(stops: WaypointStop[]): string {
  return [...stops]
    .sort((a, b) => a.order - b.order)
    .map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`)
    .join('|')
    .slice(0, 500);
}

/**
 * Returns true if the trip already has a valid road-routed polyline & leg stats
 * matching the current stop list so we don't re-query Google Routes API.
 */
export function hasValidCachedRoadRoute(
  stops: WaypointStop[],
  routeSummary?: RouteSummary | null
): boolean {
  const sorted = [...stops].sort((a, b) => a.order - b.order);
  if (sorted.length < 2) return true;
  if (!routeSummary) return false;
  const path = routeSummary.path || [];
  if (path.length < 2) return false;

  const expectedSig = computeStopsSignature(sorted);
  if (routeSummary.stopsSignature && routeSummary.stopsSignature === expectedSig) {
    return true;
  }

  // Legacy trips created before stopsSignature: if the path has multi-segment
  // road geometry beyond raw stop-to-stop straight lines and valid leg estimates,
  // treat the stored road route as cached.
  const hasMultiPointRoadPath = path.length > sorted.length + 1;
  const allLegsPresent = sorted.every(
    (s, idx) =>
      idx === 0 ||
      ((Number(s.estimatedDistanceFromPrevMeters) || 0) > 0 &&
        (Number(s.estimatedDurationFromPrevSeconds) || 0) > 0)
  );
  return hasMultiPointRoadPath && allLegsPresent;
}

/**
 * Recomputes consistent Haversine-scaled segment distances/durations and total route metrics
 * immediately after stops are added, moved, or deleted (before Google Routes refreshes).
 */
export function recomputeEstimatedRoute(stops: WaypointStop[]): {
  stops: WaypointStop[];
  totalMeters: number;
  totalDurationSeconds: number;
  path: LatLngPoint[];
} {
  const sorted = stops.map((s, idx) => ({ ...s, order: idx }));

  let totalMeters = 0;
  let totalDurationSeconds = 0;

  const updatedStops = sorted.map((stop, idx) => {
    if (idx === 0) {
      return {
        ...stop,
        estimatedDistanceFromPrevMeters: 0,
        estimatedDurationFromPrevSeconds: 0,
      };
    }
    const prev = sorted[idx - 1];
    const direct = haversineMeters(
      { lat: prev.lat, lng: prev.lng },
      { lat: stop.lat, lng: stop.lng }
    );
    const segMeters = Math.max(500, Math.round(direct * 1.22));
    // ~24 m/s (~54 mph average road-trip driving speed)
    const segSeconds = Math.max(120, Math.round(segMeters / 24));
    totalMeters += segMeters;
    totalDurationSeconds += segSeconds;
    return {
      ...stop,
      estimatedDistanceFromPrevMeters: segMeters,
      estimatedDurationFromPrevSeconds: segSeconds,
    };
  });

  return {
    stops: updatedStops,
    totalMeters: Math.max(1000, totalMeters),
    totalDurationSeconds: Math.max(180, totalDurationSeconds),
    path: updatedStops.map((s) => ({ lat: s.lat, lng: s.lng })),
  };
}

export function computeTripStats(room: TripRoom, nowMs = Date.now()): ComputedTripStats {
  const sortedStops = [...room.stops].sort((a, b) => a.order - b.order);
  const ratio = Math.max(0, Math.min(1, Number(room.currentPosition?.progressRatio) || 0));

  if (sortedStops.length === 0) {
    return {
      percentComplete: Math.round(ratio * 100),
      milesTraveled: 0,
      milesRemaining: 0,
      totalMiles: 0,
      minutesRemaining: 0,
      drivingMinutesRemaining: 0,
      totalStopMinutesRemaining: 0,
      totalPlannedStopMinutes: 0,
      finalEtaDate: new Date(nowMs),
      stopDetails: [],
      dayStats: {},
    };
  }

  // Compute straight-line Haversine leg lengths as a sanity/fallback baseline
  const haversineLegs: number[] = sortedStops.map((stop, idx) => {
    if (idx === 0) return 0;
    const prev = sortedStops[idx - 1];
    return Math.max(
      200,
      haversineMeters({ lat: prev.lat, lng: prev.lng }, { lat: stop.lat, lng: stop.lng })
    );
  });
  const totalHaversine = haversineLegs.reduce((a, b) => a + b, 0);

  const rawLegMeters = sortedStops.map((s, idx) =>
    idx === 0 ? 0 : Math.max(0, Number(s.estimatedDistanceFromPrevMeters) || 0)
  );
  const rawLegSeconds = sortedStops.map((s, idx) =>
    idx === 0 ? 0 : Math.max(0, Number(s.estimatedDurationFromPrevSeconds) || 0)
  );
  const stopSumMeters = rawLegMeters.reduce((a, b) => a + b, 0);
  const stopSumSeconds = rawLegSeconds.reduce((a, b) => a + b, 0);

  const summaryMeters = Math.max(0, Number(room.routeSummary?.totalMeters) || 0);
  const summarySeconds = Math.max(0, Number(room.routeSummary?.totalDurationSeconds) || 0);

  // Detect whether stored leg estimates are complete and geometrically plausible
  const allLegsPresent =
    sortedStops.length <= 1 ||
    sortedStops.every(
      (_s, idx) => idx === 0 || (rawLegMeters[idx] > 0 && rawLegSeconds[idx] > 0)
    );
  const legsMatchGeometry =
    allLegsPresent &&
    sortedStops.every(
      (_s, idx) => idx === 0 || rawLegMeters[idx] >= haversineLegs[idx] * 0.78
    );
  const legsMatchSummary =
    summaryMeters <= 0 ||
    (stopSumMeters > 0 &&
      Math.abs(stopSumMeters - summaryMeters) / Math.max(summaryMeters, stopSumMeters) < 0.25);

  const useStoredLegs = allLegsPresent && legsMatchGeometry && legsMatchSummary;

  const estimatedDetourTotalMeters = Math.max(1000, Math.round(totalHaversine * 1.22));
  const totalMeters = useStoredLegs
    ? Math.max(1, summaryMeters || stopSumMeters || estimatedDetourTotalMeters)
    : Math.max(
        1,
        summaryMeters >= totalHaversine * 0.9 ? summaryMeters : estimatedDetourTotalMeters
      );

  const estimatedTotalDuration = Math.max(180, Math.round(totalMeters / 24));
  const totalDurationSeconds = useStoredLegs
    ? Math.max(60, summarySeconds || stopSumSeconds || estimatedTotalDuration)
    : Math.max(60, summarySeconds >= totalMeters / 45 ? summarySeconds : estimatedTotalDuration);

  // Normalize per-leg distances and durations so their sums strictly equal totalMeters & totalDurationSeconds
  const legMeters: number[] = sortedStops.map((_s, idx) => {
    if (idx === 0) return 0;
    if (useStoredLegs && stopSumMeters > 0) {
      return (rawLegMeters[idx] / stopSumMeters) * totalMeters;
    }
    if (totalHaversine > 0) {
      return (haversineLegs[idx] / totalHaversine) * totalMeters;
    }
    return totalMeters / Math.max(1, sortedStops.length - 1);
  });

  const legSeconds: number[] = sortedStops.map((_s, idx) => {
    if (idx === 0) return 0;
    if (useStoredLegs && stopSumSeconds > 0) {
      return (rawLegSeconds[idx] / stopSumSeconds) * totalDurationSeconds;
    }
    if (totalHaversine > 0) {
      return (haversineLegs[idx] / totalHaversine) * totalDurationSeconds;
    }
    return totalDurationSeconds / Math.max(1, sortedStops.length - 1);
  });

  const cumMetersArr: number[] = [];
  const cumSecondsArr: number[] = [];
  let accM = 0;
  let accS = 0;
  for (let i = 0; i < sortedStops.length; i++) {
    accM += legMeters[i];
    accS += legSeconds[i];
    cumMetersArr.push(accM);
    cumSecondsArr.push(accS);
  }

  // Interpolate elapsed driving seconds at current distance progress ratio
  const currentMeters = ratio * totalMeters;
  let elapsedEstimatedSeconds = 0;
  if (ratio >= 1) {
    elapsedEstimatedSeconds = totalDurationSeconds;
  } else if (ratio > 0) {
    for (let i = 1; i < sortedStops.length; i++) {
      const prevM = cumMetersArr[i - 1];
      const nextM = cumMetersArr[i];
      if (currentMeters <= nextM || i === sortedStops.length - 1) {
        const spanM = Math.max(1, nextM - prevM);
        const legFrac = Math.max(0, Math.min(1, (currentMeters - prevM) / spanM));
        elapsedEstimatedSeconds = cumSecondsArr[i - 1] + legFrac * legSeconds[i];
        break;
      }
    }
  }

  const metersTraveled = totalMeters * ratio;
  const metersRemaining = Math.max(0, totalMeters - metersTraveled);

  const totalDays = Math.max(1, Math.min(30, Math.round(Number(room.totalDays) || 1)));
  const isOvernightFlags = sortedStops.map((_stop, idx) =>
    isOvernightStop(sortedStops, idx, totalDays)
  );
  const stopDwellMinutesArr = sortedStops.map((stop, idx) =>
    isOvernightFlags[idx] ? 0 : getStopDurationMinutes(stop, idx, sortedStops.length)
  );
  const stopDwellSecondsArr = stopDwellMinutesArr.map((m) => m * 60);

  const stopProgressRatios = sortedStops.map((_stop, idx) =>
    idx === 0
      ? 0
      : idx === sortedStops.length - 1
        ? 1
        : Math.max(0, Math.min(1, cumMetersArr[idx] / Math.max(1, totalMeters)))
  );

  const isPassedFlags = sortedStops.map((_stop, idx) =>
    idx === 0
      ? true
      : ratio >= 1 || (ratio >= stopProgressRatios[idx] - 0.002 && ratio > 0.01)
  );

  let runningUnpassedDwellSeconds = 0;
  const unpassedPriorDwellSecondsArr: number[] = sortedStops.map((_stop, idx) => {
    const prior = runningUnpassedDwellSeconds;
    if (!isPassedFlags[idx]) {
      runningUnpassedDwellSeconds += stopDwellSecondsArr[idx];
    }
    return prior;
  });

  const stopDetails: StopComputedDetail[] = sortedStops.map((stop, idx) => {
    const cumMeters = cumMetersArr[idx];
    const cumSeconds = cumSecondsArr[idx];
    const stopProgressRatio = stopProgressRatios[idx];
    const isPassed = isPassedFlags[idx];
    const remainingStopSeconds = isPassed
      ? 0
      : Math.max(
          0,
          Math.round(cumSeconds - elapsedEstimatedSeconds + unpassedPriorDwellSecondsArr[idx])
        );
    const remainingStopMeters = isPassed ? 0 : Math.max(0, cumMeters - metersTraveled);

    return {
      stop,
      cumulativeMeters: cumMeters,
      cumulativeDurationSeconds: cumSeconds,
      stopDurationMinutes: stopDwellMinutesArr[idx],
      isOvernight: isOvernightFlags[idx],
      stopProgressRatio,
      etaDate: new Date(nowMs + remainingStopSeconds * 1000),
      isPassed,
      minutesAway: Math.ceil(remainingStopSeconds / 60),
      milesAway: remainingStopMeters / 1609.344,
    };
  });

  const drivingSecondsRemaining =
    ratio >= 1
      ? 0
      : Math.max(0, Math.round(totalDurationSeconds - elapsedEstimatedSeconds));
  const lastStopIdx = sortedStops.length - 1;
  const unpassedTripDwellSeconds =
    ratio >= 1 ? 0 : unpassedPriorDwellSecondsArr[lastStopIdx] ?? 0;
  const secondsRemaining = drivingSecondsRemaining + unpassedTripDwellSeconds;
  const minutesRemaining = Math.ceil(secondsRemaining / 60);
  const drivingMinutesRemaining = Math.ceil(drivingSecondsRemaining / 60);
  const totalStopMinutesRemaining = Math.round(unpassedTripDwellSeconds / 60);
  const totalPlannedStopMinutes = stopDwellMinutesArr
    .slice(0, Math.max(0, stopDwellMinutesArr.length - 1))
    .reduce((sum, m) => sum + m, 0);
  const finalEtaDate = new Date(nowMs + secondsRemaining * 1000);

  const nextStopDetail =
    stopDetails.find((d, idx) => idx > 0 && !d.isPassed) ??
    stopDetails[stopDetails.length - 1];

  // Compute per-day stats for multi-day trips
  const dayStats: Record<number, DayRouteStats> = {};

  for (let d = 1; d <= totalDays; d++) {
    const dayIndices = sortedStops
      .map((s, idx) => ({ day: Math.max(1, Number(s.dayNumber) || 1), idx }))
      .filter((x) => x.day === d)
      .map((x) => x.idx);

    if (dayIndices.length === 0) {
      dayStats[d] = {
        dayNumber: d,
        startRatio: 0,
        endRatio: 0,
        percentComplete: 0,
        milesTraveled: 0,
        milesRemaining: 0,
        totalMiles: 0,
        minutesRemaining: 0,
        drivingMinutesRemaining: 0,
        totalStopMinutesRemaining: 0,
        finalEtaDate: new Date(nowMs),
        stopsCount: 0,
      };
      continue;
    }

    const firstIdx = dayIndices[0];
    const lastIdx = dayIndices[dayIndices.length - 1];
    // Driving day starts from previous day's last stop (overnight anchor) if firstIdx > 0
    const anchorIdx = firstIdx > 0 ? firstIdx - 1 : firstIdx;

    const dayStartMeters = cumMetersArr[anchorIdx];
    const dayEndMeters = cumMetersArr[lastIdx];
    const dayStartSeconds = cumSecondsArr[anchorIdx];
    const dayEndSeconds = cumSecondsArr[lastIdx];

    const dayTotalMeters = Math.max(0, dayEndMeters - dayStartMeters);

    const startRatio = stopDetails[anchorIdx].stopProgressRatio;
    const endRatio = stopDetails[lastIdx].stopProgressRatio;

    const clampedCurMeters = Math.max(dayStartMeters, Math.min(dayEndMeters, metersTraveled));
    const dayMilesTraveled = Math.max(0, (clampedCurMeters - dayStartMeters) / 1609.344);
    const dayMilesRemaining = Math.max(0, (dayEndMeters - clampedCurMeters) / 1609.344);

    const dayProgress =
      dayTotalMeters > 0
        ? Math.max(0, Math.min(1, (clampedCurMeters - dayStartMeters) / dayTotalMeters))
        : ratio >= endRatio
          ? 1
          : 0;

    const clampedElapsedSec = Math.max(
      dayStartSeconds,
      Math.min(dayEndSeconds, elapsedEstimatedSeconds)
    );
    const dayFinished = ratio >= 1 || ratio >= endRatio;
    const dayDrivingSecRemaining = dayFinished
      ? 0
      : Math.max(0, Math.round(dayEndSeconds - clampedElapsedSec));

    let dayUnpassedDwellSeconds = 0;
    if (!dayFinished) {
      for (let k = firstIdx; k < lastIdx; k++) {
        if (!isPassedFlags[k]) {
          dayUnpassedDwellSeconds += stopDwellSecondsArr[k];
        }
      }
    }
    const daySecRemaining = dayDrivingSecRemaining + dayUnpassedDwellSeconds;

    dayStats[d] = {
      dayNumber: d,
      startRatio,
      endRatio,
      percentComplete: Math.round(dayProgress * 100),
      milesTraveled: dayMilesTraveled,
      milesRemaining: dayMilesRemaining,
      totalMiles: dayTotalMeters / 1609.344,
      minutesRemaining: Math.ceil(daySecRemaining / 60),
      drivingMinutesRemaining: Math.ceil(dayDrivingSecRemaining / 60),
      totalStopMinutesRemaining: Math.round(dayUnpassedDwellSeconds / 60),
      finalEtaDate: new Date(nowMs + daySecRemaining * 1000),
      stopsCount: dayIndices.length,
    };
  }

  return {
    percentComplete: Math.round(ratio * 100),
    milesTraveled: metersTraveled / 1609.344,
    milesRemaining: metersRemaining / 1609.344,
    totalMiles: totalMeters / 1609.344,
    minutesRemaining,
    drivingMinutesRemaining,
    totalStopMinutesRemaining,
    totalPlannedStopMinutes,
    finalEtaDate,
    stopDetails,
    nextStop: nextStopDetail
      ? {
          stop: nextStopDetail.stop,
          etaDate: nextStopDetail.etaDate,
          minutesAway: nextStopDetail.minutesAway,
          milesAway: nextStopDetail.milesAway,
        }
      : undefined,
    dayStats,
  };
}

export interface DayMapSubset {
  dayNumber: number;
  stops: StopComputedDetail[];
  path: LatLngPoint[];
  startRatio: number;
  endRatio: number;
  dayProgressRatio: number;
  anchorStopId?: string;
}

export function getDayMapSubset(
  room: TripRoom,
  stats: ComputedTripStats,
  dayNumber: number
): DayMapSubset {
  const details = stats.stopDetails;
  const dayIndices = details
    .map((d, idx) => ({ day: Math.max(1, Number(d.stop.dayNumber) || 1), idx }))
    .filter((x) => x.day === dayNumber)
    .map((x) => x.idx);

  if (dayIndices.length === 0) {
    return {
      dayNumber,
      stops: [],
      path: [],
      startRatio: 0,
      endRatio: 0,
      dayProgressRatio: 0,
    };
  }

  const firstIdx = dayIndices[0];
  const lastIdx = dayIndices[dayIndices.length - 1];
  const anchorIdx = firstIdx > 0 ? firstIdx - 1 : null;

  const stops =
    anchorIdx !== null
      ? [details[anchorIdx], ...dayIndices.map((i) => details[i])]
      : dayIndices.map((i) => details[i]);

  const startRatio = stops[0].stopProgressRatio;
  const endRatio = stops[stops.length - 1].stopProgressRatio;
  const fullPath = room.routeSummary.path || [];

  let slicedPath: LatLngPoint[] = [];
  if (fullPath.length >= 2 && endRatio > startRatio) {
    const startPtIdx = Math.max(
      0,
      Math.floor(startRatio * (fullPath.length - 1))
    );
    const endPtIdx = Math.min(
      fullPath.length - 1,
      Math.ceil(endRatio * (fullPath.length - 1))
    );
    slicedPath = fullPath.slice(startPtIdx, Math.max(startPtIdx + 2, endPtIdx + 1));
  }
  if (slicedPath.length < 2) {
    slicedPath = stops.map((d) => ({ lat: d.stop.lat, lng: d.stop.lng }));
  }

  const tripRatio = Math.max(0, Math.min(1, room.currentPosition?.progressRatio || 0));
  const span = Math.max(0.0001, endRatio - startRatio);
  const dayProgressRatio = Math.max(0, Math.min(1, (tripRatio - startRatio) / span));

  return {
    dayNumber,
    stops,
    path: slicedPath,
    startRatio,
    endRatio,
    dayProgressRatio,
    anchorStopId: anchorIdx !== null ? details[anchorIdx].stop.id : undefined,
  };
}

/**
 * Builds a Google Maps multi-stop directions URL opening directly in the user's navigation app.
 */
export function buildGoogleMapsDirectionsUrl(stops: WaypointStop[]): string {
  const sorted = [...stops].sort((a, b) => a.order - b.order);
  if (sorted.length < 2) {
    const single = sorted[0];
    if (!single) return 'https://www.google.com/maps';
    const singleParams = new URLSearchParams({
      api: '1',
      destination: `${single.lat},${single.lng}`,
      travelmode: 'driving',
    });
    if (single.placeId) {
      singleParams.set('destination_place_id', single.placeId);
    }
    return `https://www.google.com/maps/dir/?${singleParams.toString()}`;
  }

  const origin = sorted[0];
  const dest = sorted[sorted.length - 1];
  const intermediates = sorted.slice(1, -1).slice(0, 23);

  const params = new URLSearchParams({
    api: '1',
    origin: `${origin.lat},${origin.lng}`,
    destination: `${dest.lat},${dest.lng}`,
    travelmode: 'driving',
  });

  if (origin.placeId) {
    params.set('origin_place_id', origin.placeId);
  }
  if (dest.placeId) {
    params.set('destination_place_id', dest.placeId);
  }
  if (intermediates.length > 0) {
    params.set(
      'waypoints',
      intermediates.map((s) => `${s.lat},${s.lng}`).join('|')
    );
    if (intermediates.every((s) => Boolean(s.placeId))) {
      params.set(
        'waypoint_place_ids',
        intermediates.map((s) => s.placeId as string).join('|')
      );
    }
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function evaluateMilestoneUnlocks(room: TripRoom): {
  milestones: Milestone[];
  newlyUnlocked: Milestone[];
} {
  const stats = computeTripStats(room);
  const newlyUnlocked: Milestone[] = [];
  const totalDays = Math.max(1, Math.min(30, Math.round(Number(room.totalDays) || 1)));
  const activeDay = Math.max(1, Math.min(totalDays, Math.round(Number(room.currentDay) || 1)));
  const tripRatio = Math.max(0, Math.min(1, room.currentPosition?.progressRatio || 0));

  const checkTriggered = (
    m: Milestone,
    metrics: {
      percentComplete: number;
      milesTraveled: number;
      minutesRemaining: number;
      hasStarted: boolean;
    }
  ): boolean => {
    if (m.triggerType === 'distance_percent') {
      return metrics.percentComplete >= m.thresholdValue;
    }
    if (m.triggerType === 'miles_traveled') {
      return metrics.milesTraveled >= m.thresholdValue;
    }
    if (m.triggerType === 'minutes_remaining') {
      return (
        metrics.hasStarted &&
        metrics.minutesRemaining <= m.thresholdValue &&
        metrics.percentComplete > 5
      );
    }
    return false;
  };

  const updated = room.milestones.map((m) => {
    const scope = m.scope || 'trip';

    if (scope === 'daily') {
      const completedDays = Array.isArray(m.completedDays) ? [...m.completedDays] : [];
      const celebratedDays = Array.isArray(m.celebratedDays) ? [...m.celebratedDays] : [];
      const overriddenDays = Array.isArray(m.overriddenDays) ? [...m.overriddenDays] : [];

      const alreadyCompletedToday = completedDays.includes(activeDay);
      const overriddenToday = overriddenDays.includes(activeDay) || Boolean(m.manuallyOverridden);
      const dayMetric = stats.dayStats[activeDay];

      if (!alreadyCompletedToday && !overriddenToday && dayMetric && dayMetric.stopsCount > 0) {
        const triggered = checkTriggered(m, {
          percentComplete: dayMetric.percentComplete,
          milesTraveled: dayMetric.milesTraveled,
          minutesRemaining: dayMetric.minutesRemaining,
          hasStarted: tripRatio >= dayMetric.startRatio && dayMetric.percentComplete > 0,
        });
        if (triggered) {
          const nextCompleted = Array.from(new Set([...completedDays, activeDay]));
          const unlockedMilestone: Milestone = {
            ...m,
            completedDays: nextCompleted,
            celebratedDays,
            overriddenDays,
            unlocked: true,
            unlockedAt: new Date().toISOString(),
            celebratedByKid: celebratedDays.includes(activeDay),
          };
          newlyUnlocked.push(unlockedMilestone);
          return unlockedMilestone;
        }
      }

      const unlockedToday = completedDays.includes(activeDay);
      const celebratedToday = celebratedDays.includes(activeDay);
      if (
        m.unlocked !== unlockedToday ||
        m.celebratedByKid !== celebratedToday
      ) {
        return {
          ...m,
          completedDays,
          celebratedDays,
          overriddenDays,
          unlocked: unlockedToday,
          celebratedByKid: celebratedToday,
        };
      }
      return m;
    }

    if (m.unlocked || m.manuallyOverridden) {
      return m;
    }

    let triggered = false;
    if (scope === 'day') {
      const targetDay = Math.max(1, Math.min(totalDays, Number(m.dayNumber) || 1));
      const dayMetric = stats.dayStats[targetDay];
      if (dayMetric && dayMetric.stopsCount > 0) {
        triggered = checkTriggered(m, {
          percentComplete: dayMetric.percentComplete,
          milesTraveled: dayMetric.milesTraveled,
          minutesRemaining: dayMetric.minutesRemaining,
          hasStarted: tripRatio >= dayMetric.startRatio && dayMetric.percentComplete > 0,
        });
      }
    } else {
      triggered = checkTriggered(m, {
        percentComplete: stats.percentComplete,
        milesTraveled: stats.milesTraveled,
        minutesRemaining: stats.minutesRemaining,
        hasStarted: stats.percentComplete > 5,
      });
    }

    if (triggered) {
      const unlockedMilestone: Milestone = {
        ...m,
        unlocked: true,
        unlockedAt: new Date().toISOString(),
        celebratedByKid: false,
      };
      newlyUnlocked.push(unlockedMilestone);
      return unlockedMilestone;
    }
    return m;
  });

  return { milestones: updated, newlyUnlocked };
}

export function formatDurationCompact(totalMinutes: number): string {
  if (totalMinutes <= 0) return 'Arrived';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatEtaTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
