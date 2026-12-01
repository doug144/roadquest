import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, LocateFixed, Maximize2, Minus, Plus, WifiOff } from 'lucide-react';
import { THEMES } from '../data/themes';
import {
  computeStopsSignature,
  computeTripStats,
  formatDurationCompact,
  formatEtaTime,
  getDayMapSubset,
  hasValidCachedRoadRoute,
} from '../lib/routeMath';
import type { LatLngPoint, TripRoom, WaypointStop } from '../types/trip';
import {
  ThemeMascotCluster,
  TripVehicleIllustration,
  WaypointMarkerBadge,
  getVehicleDisplayLabel,
} from './ThemeArt';

interface LiveMapCanvasProps {
  room: TripRoom;
  apiKey: string;
  isOnline: boolean;
  selectedStopId: string | null;
  viewDayNumber?: number | null;
  onSelectStop: (stop: WaypointStop) => void;
  onRouteComputed?: (summary: {
    totalMeters: number;
    totalDurationSeconds: number;
    path: LatLngPoint[];
    legs: Array<{ distanceMeters: number; durationSeconds: number }>;
  }) => void;
}

interface PolylineLike {
  setMap: (map: unknown | null) => void;
}

interface GoogleMapsGlobal {
  maps?: {
    Polyline?: new (opts: Record<string, unknown>) => PolylineLike;
    LatLngBounds?: new () => {
      extend: (pt: LatLngPoint) => void;
    };
  };
}

const RouteLayer: React.FC<{
  room: TripRoom;
  viewDayNumber?: number | null;
  fitNonce: number;
  userAdjustedCameraRef: React.MutableRefObject<boolean>;
  onRouteComputed?: LiveMapCanvasProps['onRouteComputed'];
}> = ({ room, viewDayNumber, fitNonce, userAdjustedCameraRef, onRouteComputed }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastComputedSigRef = useRef<string>('');
  const lastFittedKeyRef = useRef<string>('');
  const lastFitNonceRef = useRef<number>(fitNonce);
  const themeDef = THEMES[room.theme];

  const stats = useMemo(() => computeTripStats(room), [room]);
  const isDayFiltered =
    viewDayNumber != null && (room.totalDays || 1) > 1;
  const daySubset = useMemo(
    () =>
      isDayFiltered && viewDayNumber != null
        ? getDayMapSubset(room, stats, viewDayNumber)
        : null,
    [isDayFiltered, viewDayNumber, room, stats]
  );

  const stopsSig = useMemo(
    () => computeStopsSignature(room.stops),
    [room.stops]
  );
  const hasCachedRoute = useMemo(
    () => hasValidCachedRoadRoute(room.stops, room.routeSummary),
    [room.stops, room.routeSummary]
  );

  // Render stored route path (never resets user's zoom/pan on position ticks)
  useEffect(() => {
    if (!map) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const googleMaps = (globalThis as unknown as { google?: GoogleMapsGlobal }).google?.maps;
    const PolylineCtor = googleMaps?.Polyline;
    const path = daySubset ? daySubset.path : room.routeSummary.path;
    const localProgress = daySubset
      ? daySubset.dayProgressRatio
      : room.currentPosition.progressRatio;

    if (path.length >= 2 && PolylineCtor) {
      const splitIdx = Math.max(
        1,
        Math.min(path.length - 1, Math.floor(localProgress * (path.length - 1)))
      );
      const baseLine = new PolylineCtor({
        path,
        geodesic: true,
        strokeColor: themeDef.routeStrokeHex,
        strokeOpacity: 0.55,
        strokeWeight: 6,
        map,
      });

      const completedPoints: LatLngPoint[] =
        localProgress > 0
          ? daySubset
            ? daySubset.dayProgressRatio >= 1
              ? path
              : daySubset.dayProgressRatio <= 0
                ? []
                : [
                    ...path.slice(0, splitIdx + 1),
                    { lat: room.currentPosition.lat, lng: room.currentPosition.lng },
                  ]
            : [
                ...path.slice(0, splitIdx + 1),
                { lat: room.currentPosition.lat, lng: room.currentPosition.lng },
              ]
          : [];

      const completedLine =
        completedPoints.length >= 2
          ? new PolylineCtor({
              path: completedPoints,
              geodesic: true,
              strokeColor: themeDef.routeCompletedHex,
              strokeOpacity: 0.95,
              strokeWeight: 7,
              map,
            })
          : null;

      polylinesRef.current = completedLine ? [baseLine, completedLine] : [baseLine];
    }

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    map,
    daySubset,
    room.routeSummary.path,
    room.currentPosition.progressRatio,
    room.currentPosition.lat,
    room.currentPosition.lng,
    themeDef,
  ]);

  // Fit bounds ONLY on initial load, stop changes, day filter changes, or manual Fit Route tap
  const hasRoutePath = room.routeSummary.path.length >= 2 ? 1 : 0;
  const fitKey = `${room.roomCode}:${stopsSig}:${viewDayNumber ?? 'all'}:${hasRoutePath}`;

  useEffect(() => {
    if (!map) return;
    const manualFit = fitNonce !== lastFitNonceRef.current;
    if (!manualFit && lastFittedKeyRef.current === fitKey) {
      return;
    }
    lastFitNonceRef.current = fitNonce;
    lastFittedKeyRef.current = fitKey;

    const googleMaps = (globalThis as unknown as { google?: GoogleMapsGlobal }).google?.maps;
    const BoundsCtor = googleMaps?.LatLngBounds;
    if (!BoundsCtor) return;

    const fitPoints = daySubset
      ? [
          ...daySubset.stops.map((d) => ({ lat: d.stop.lat, lng: d.stop.lng })),
          ...daySubset.path,
        ]
      : [
          ...room.stops.map((s) => ({ lat: s.lat, lng: s.lng })),
          ...room.routeSummary.path,
        ];
    if (fitPoints.length >= 2) {
      const bounds = new BoundsCtor();
      fitPoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 64);
    } else if (fitPoints.length === 1) {
      map.panTo(fitPoints[0]);
    }
  }, [map, fitKey, fitNonce, daySubset, room.stops, room.routeSummary.path]);

  // Compute fresh full-trip route via Routes API only when stops change or route isn't cached yet
  useEffect(() => {
    if (!routesLib || !map || room.stops.length < 2) return;
    if (hasCachedRoute) {
      lastComputedSigRef.current = stopsSig;
      return;
    }
    if (lastComputedSigRef.current === stopsSig) return;
    lastComputedSigRef.current = stopsSig;

    const sorted = [...room.stops].sort((a, b) => a.order - b.order);
    const origin = { lat: sorted[0].lat, lng: sorted[0].lng };
    const destination = {
      lat: sorted[sorted.length - 1].lat,
      lng: sorted[sorted.length - 1].lng,
    };
    const intermediates =
      sorted.length > 2
        ? sorted.slice(1, -1).map((s) => ({ lat: s.lat, lng: s.lng }))
        : undefined;

    const request: Record<string, unknown> = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };
    if (intermediates && intermediates.length > 0) {
      request.intermediates = intermediates;
    }

    const RouteCls = (
      routesLib as unknown as {
        Route?: {
          computeRoutes?: (req: Record<string, unknown>) => Promise<{ routes?: any[] }>;
        };
      }
    ).Route;
    if (!RouteCls?.computeRoutes) return;

    RouteCls.computeRoutes(request)
      .then((response) => {
        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) return;

        if (
          !isDayFiltered &&
          !userAdjustedCameraRef.current &&
          primaryRoute.viewport &&
          map
        ) {
          map.fitBounds(primaryRoute.viewport, 64);
        }

        let extractedPath: LatLngPoint[] = [];
        if (Array.isArray(primaryRoute.path) && primaryRoute.path.length > 0) {
          extractedPath = primaryRoute.path.map((pt: any) => ({
            lat: typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat),
            lng: typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng),
          }));
        } else if (typeof primaryRoute.createPolylines === 'function') {
          const tempPolys = primaryRoute.createPolylines();
          for (const poly of tempPolys) {
            const mvcPath = poly.getPath?.();
            if (mvcPath) {
              for (let i = 0; i < mvcPath.getLength(); i++) {
                const pt = mvcPath.getAt(i);
                extractedPath.push({ lat: pt.lat(), lng: pt.lng() });
              }
            }
            poly.setMap(null);
          }
        }

        extractedPath = extractedPath.filter(
          (pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng)
        );

        const legs: Array<{ distanceMeters: number; durationSeconds: number }> =
          Array.isArray(primaryRoute.legs)
            ? primaryRoute.legs.map((leg: any) => ({
                distanceMeters: Number(leg.distanceMeters || 0),
                durationSeconds: Math.round(Number(leg.durationMillis || 0) / 1000),
              }))
            : [];

        const totalMeters = Number(primaryRoute.distanceMeters || room.routeSummary.totalMeters);
        const totalDurationSeconds = Math.round(
          Number(primaryRoute.durationMillis || room.routeSummary.totalDurationSeconds * 1000) /
            1000
        );

        if (
          extractedPath.length >= 2 &&
          Number.isFinite(totalMeters) &&
          totalMeters > 0 &&
          Number.isFinite(totalDurationSeconds) &&
          onRouteComputed
        ) {
          onRouteComputed({
            totalMeters,
            totalDurationSeconds,
            path: extractedPath,
            legs,
          });
        }
      })
      .catch((err: unknown) => {
        const msg = String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.warn('Route computation fallback to saved polyline:', err);
      });
  }, [
    routesLib,
    map,
    stopsSig,
    hasCachedRoute,
    isDayFiltered,
    userAdjustedCameraRef,
    room.stops,
    room.routeSummary.totalMeters,
    room.routeSummary.totalDurationSeconds,
    onRouteComputed,
  ]);

  return null;
};

const CameraFollowControl: React.FC<{
  room: TripRoom;
  followVehicle: boolean;
  userAdjustedCameraRef: React.MutableRefObject<boolean>;
  onStopFollowing: () => void;
}> = ({ room, followVehicle, userAdjustedCameraRef, onStopFollowing }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    const zoomListener = map.addListener?.('zoom_changed', () => {
      userAdjustedCameraRef.current = true;
    });
    const dragListener = map.addListener?.('dragstart', () => {
      userAdjustedCameraRef.current = true;
      onStopFollowing();
    });
    return () => {
      zoomListener?.remove?.();
      dragListener?.remove?.();
    };
  }, [map, userAdjustedCameraRef, onStopFollowing]);

  useEffect(() => {
    if (!map || !followVehicle) return;
    map.panTo({ lat: room.currentPosition.lat, lng: room.currentPosition.lng });
  }, [map, followVehicle, room.currentPosition.lat, room.currentPosition.lng]);

  return null;
};

const MapZoomButtons: React.FC<{
  theme: TripRoom['theme'];
  followVehicle: boolean;
  onToggleFollow: () => void;
  onFitRoute: () => void;
  userAdjustedCameraRef: React.MutableRefObject<boolean>;
}> = ({ theme, followVehicle, onToggleFollow, onFitRoute, userAdjustedCameraRef }) => {
  const map = useMap();
  const themeDef = THEMES[theme];

  const handleZoom = (delta: number) => {
    if (!map) return;
    userAdjustedCameraRef.current = true;
    const currentZoom = map.getZoom?.() ?? 9;
    const nextZoom = Math.max(2, Math.min(20, currentZoom + delta));
    map.setZoom?.(nextZoom);
  };

  return (
    <div className="absolute bottom-4 right-3 sm:bottom-6 sm:right-4 z-10 flex flex-col items-end gap-2">
      <div
        className={`flex flex-col rounded-2xl border ${themeDef.borderColor} ${themeDef.surfaceBg} ${themeDef.textPrimary} shadow-lg overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => handleZoom(1)}
          aria-label="Zoom in map"
          title="Zoom in"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer border-b border-current/10"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => handleZoom(-1)}
          aria-label="Zoom out map"
          title="Zoom out"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer border-b border-current/10"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onFitRoute}
          aria-label="Fit entire route"
          title="Fit route to screen"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleFollow}
        className={`min-h-[44px] px-3.5 py-2 rounded-xl border shadow-lg flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
          followVehicle
            ? `${themeDef.accentBg} text-white border-transparent`
            : `${themeDef.surfaceBg} ${themeDef.textPrimary} ${themeDef.borderColor}`
        }`}
      >
        <LocateFixed className="w-4 h-4" />
        <span>{followVehicle ? 'Following Car' : 'Center on Car'}</span>
      </button>
    </div>
  );
};

const OfflineVectorRouteMap: React.FC<{
  room: TripRoom;
  selectedStopId: string | null;
  viewDayNumber?: number | null;
  onSelectStop: (stop: WaypointStop) => void;
  reason: 'offline' | 'no-key' | 'fallback';
}> = ({ room, selectedStopId, viewDayNumber, onSelectStop, reason }) => {
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const themeDef = THEMES[room.theme];
  const stats = useMemo(() => computeTripStats(room), [room]);
  const isDayFiltered =
    viewDayNumber != null && (room.totalDays || 1) > 1;
  const daySubset = useMemo(
    () =>
      isDayFiltered && viewDayNumber != null
        ? getDayMapSubset(room, stats, viewDayNumber)
        : null,
    [isDayFiltered, viewDayNumber, room, stats]
  );

  const visibleStops = daySubset ? daySubset.stops : stats.stopDetails;
  const activePathSource = daySubset
    ? daySubset.path
    : room.routeSummary.path.length >= 2
      ? room.routeSummary.path
      : [...room.stops].sort((a, b) => a.order - b.order);
  const localRatio = daySubset
    ? daySubset.dayProgressRatio
    : room.currentPosition.progressRatio;

  const allPoints = useMemo(() => {
    const pts = [
      ...activePathSource,
      ...visibleStops.map((d) => ({ lat: d.stop.lat, lng: d.stop.lng })),
      ...(daySubset
        ? []
        : [{ lat: room.currentPosition.lat, lng: room.currentPosition.lng }]),
    ];
    return pts.length > 0 ? pts : [{ lat: 37.7749, lng: -122.4194 }];
  }, [activePathSource, visibleStops, daySubset, room.currentPosition]);

  const bounds = useMemo(() => {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of allPoints) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }
    const latSpan = Math.max(0.05, maxLat - minLat);
    const lngSpan = Math.max(0.05, maxLng - minLng);
    return {
      minLat: minLat - latSpan * 0.16,
      maxLat: maxLat + latSpan * 0.16,
      minLng: minLng - lngSpan * 0.16,
      maxLng: maxLng + lngSpan * 0.16,
    };
  }, [allPoints]);

  const project = (pt: LatLngPoint) => {
    const x =
      ((pt.lng - bounds.minLng) / Math.max(0.0001, bounds.maxLng - bounds.minLng)) *
      1000;
    const y =
      ((bounds.maxLat - pt.lat) / Math.max(0.0001, bounds.maxLat - bounds.minLat)) *
      600;
    return { x, y };
  };

  const pathPoints = useMemo(
    () => activePathSource.map(project),
    [activePathSource, bounds]
  );

  const polylineStr = pathPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const splitIdx = Math.max(
    1,
    Math.min(pathPoints.length, Math.ceil(localRatio * pathPoints.length))
  );
  const vehicleProj = project(room.currentPosition);
  const completedStr = [
    ...pathPoints.slice(0, splitIdx).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    ...(daySubset && daySubset.dayProgressRatio >= 1
      ? []
      : [`${vehicleProj.x.toFixed(1)},${vehicleProj.y.toFixed(1)}`]),
  ].join(' ');

  const vbWidth = 1000 / zoomScale;
  const vbHeight = 600 / zoomScale;
  const maxPanX = (1000 - vbWidth) / 2 + 120;
  const maxPanY = (600 - vbHeight) / 2 + 80;
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, panOffset.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, panOffset.y));
  const vbX = (1000 - vbWidth) / 2 - clampedPanX;
  const vbY = (600 - vbHeight) / 2 - clampedPanY;

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${themeDef.canvasBg}`}
      onWheel={(e) => {
        const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
        setZoomScale((z) => Math.max(1, Math.min(6, Number((z * factor).toFixed(2)))));
      }}
    >
      <svg
        viewBox={`${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbWidth.toFixed(1)} ${vbHeight.toFixed(1)}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full select-none touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          dragStateRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: clampedPanX,
            origPanY: clampedPanY,
          };
        }}
        onPointerMove={(e) => {
          const ds = dragStateRef.current;
          if (!ds?.active) return;
          const svgRect = e.currentTarget.getBoundingClientRect();
          const scaleX = vbWidth / Math.max(1, svgRect.width);
          const scaleY = vbHeight / Math.max(1, svgRect.height);
          setPanOffset({
            x: ds.origPanX + (e.clientX - ds.startX) * scaleX,
            y: ds.origPanY + (e.clientY - ds.startY) * scaleY,
          });
        }}
        onPointerUp={() => {
          dragStateRef.current = null;
        }}
        onPointerCancel={() => {
          dragStateRef.current = null;
        }}
      >
        <defs>
          <pattern id="offlineGrid" width="80" height="80" patternUnits="userSpaceOnUse">
            <path
              d="M 80 0 L 0 0 0 80"
              fill="none"
              stroke={themeDef.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'}
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="1000" height="600" fill="url(#offlineGrid)" />

        {pathPoints.length >= 2 && (
          <polyline
            points={polylineStr}
            fill="none"
            stroke={themeDef.isDark ? 'rgba(0,0,0,0.4)' : 'rgba(15,23,42,0.14)'}
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pathPoints.length >= 2 && (
          <polyline
            points={polylineStr}
            fill="none"
            stroke={themeDef.routeStrokeHex}
            strokeWidth="8"
            strokeDasharray="14 10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pathPoints.length >= 2 && localRatio > 0 && (
          <polyline
            points={completedStr}
            fill="none"
            stroke={themeDef.routeCompletedHex}
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {visibleStops.map(({ stop, etaDate, isPassed }) => {
          const pos = project({ lat: stop.lat, lng: stop.lng });
          const isSelected = selectedStopId === stop.id;
          return (
            <g
              key={stop.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={() => onSelectStop(stop)}
              className="cursor-pointer"
            >
              <circle
                r={isSelected ? 22 : 17}
                fill={isPassed ? themeDef.routeCompletedHex : themeDef.accentHex}
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <text
                y="5"
                textAnchor="middle"
                fontSize="14"
                fill="#FFFFFF"
                fontWeight="700"
              >
                {stop.order + 1}
              </text>
              <g transform="translate(0, 32)">
                <rect
                  x="-76"
                  y="-12"
                  width="152"
                  height="24"
                  rx="6"
                  fill={themeDef.isDark ? 'rgba(15,23,42,0.9)' : 'rgba(255,255,255,0.94)'}
                  stroke={themeDef.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)'}
                />
                <text
                  y="4"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={themeDef.isDark ? '#F8FAFC' : '#0F172A'}
                >
                  {(stop.customLabel || stop.name).slice(0, 18)} · {formatEtaTime(etaDate)}
                </text>
              </g>
            </g>
          );
        })}

        {/* Animated Vehicle Marker */}
        <g transform={`translate(${vehicleProj.x}, ${vehicleProj.y})`}>
          <circle r="28" fill={themeDef.accentHex} opacity="0.22" />
          <foreignObject x="-24" y="-24" width="48" height="48">
            <div className="w-12 h-12 flex items-center justify-center">
              <TripVehicleIllustration
                theme={room.theme}
                vehicleIcon={room.vehicleIcon}
                className="w-11 h-11"
              />
            </div>
          </foreignObject>
        </g>
      </svg>

      {/* Offline Status & Theme Art Corner */}
      <div
        className={`hidden sm:flex absolute bottom-4 left-4 z-10 items-center gap-2.5 rounded-xl border ${themeDef.borderColor} ${themeDef.surfaceBg} ${themeDef.textPrimary} px-3.5 py-2 shadow-lg`}
      >
        {reason === 'offline' ? (
          <WifiOff className={`w-4 h-4 ${themeDef.accentText}`} />
        ) : (
          <Compass className={`w-4 h-4 ${themeDef.accentText}`} />
        )}
        <div className="text-xs">
          <div className="font-semibold">
            {room.completed
              ? 'Trip Completed · Location Tracking Off'
              : reason === 'offline'
                ? 'Offline Vector Route Map'
                : 'Adventure Route Vector Map'}
          </div>
          <div className={themeDef.textSecondary}>
            Tap any stop pin to read stories &amp; trivia
          </div>
        </div>
        <ThemeMascotCluster theme={room.theme} className="ml-1" />
      </div>

      {/* Offline Map Zoom & Reset Controls */}
      <div
        className={`absolute bottom-4 right-3 sm:bottom-6 sm:right-4 z-10 flex flex-col rounded-2xl border ${themeDef.borderColor} ${themeDef.surfaceBg} ${themeDef.textPrimary} shadow-lg overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => setZoomScale((z) => Math.min(6, Number((z * 1.4).toFixed(2))))}
          aria-label="Zoom in map"
          title="Zoom in"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer border-b border-current/10"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoomScale((z) => Math.max(1, Number((z / 1.4).toFixed(2))))}
          aria-label="Zoom out map"
          title="Zoom out"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer border-b border-current/10"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoomScale(1);
            setPanOffset({ x: 0, y: 0 });
          }}
          aria-label="Fit entire route"
          title="Reset map zoom"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:opacity-80 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const InnerGoogleMap: React.FC<LiveMapCanvasProps> = ({
  room,
  isOnline,
  selectedStopId,
  viewDayNumber,
  onSelectStop,
  onRouteComputed,
}) => {
  const status = useApiLoadingStatus();
  const [followVehicle, setFollowVehicle] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const [quotaFailed, setQuotaFailed] = useState(false);
  const userAdjustedCameraRef = useRef(false);
  const stopFollowing = useCallback(() => setFollowVehicle(false), []);
  const themeDef = THEMES[room.theme];
  const stats = useMemo(() => computeTripStats(room), [room]);
  const isDayFiltered =
    viewDayNumber != null && (room.totalDays || 1) > 1;
  const daySubset = useMemo(
    () =>
      isDayFiltered && viewDayNumber != null
        ? getDayMapSubset(room, stats, viewDayNumber)
        : null,
    [isDayFiltered, viewDayNumber, room, stats]
  );

  const visibleStops = daySubset ? daySubset.stops : stats.stopDetails;
  const activeDayStat =
    isDayFiltered && viewDayNumber != null ? stats.dayStats[viewDayNumber] : null;
  const badgeMinutesLeft = activeDayStat
    ? activeDayStat.minutesRemaining
    : stats.minutesRemaining;
  const vehicleLabel = getVehicleDisplayLabel(room.theme, room.vehicleIcon);

  useEffect(() => {
    const onQuota = () => setQuotaFailed(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  if (
    !isOnline ||
    quotaFailed ||
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <OfflineVectorRouteMap
        room={room}
        selectedStopId={selectedStopId}
        viewDayNumber={viewDayNumber}
        onSelectStop={onSelectStop}
        reason={!isOnline ? 'offline' : 'fallback'}
      />
    );
  }

  return (
    <div className="relative w-full h-full">
      <GoogleMap
        defaultCenter={room.currentPosition}
        defaultZoom={9}
        mapId="DEMO_MAP_ID"
        colorScheme={themeDef.mapColorScheme}
        gestureHandling="greedy"
        scrollwheel={true}
        disableDefaultUI
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteLayer
          room={room}
          viewDayNumber={viewDayNumber}
          fitNonce={fitNonce}
          userAdjustedCameraRef={userAdjustedCameraRef}
          onRouteComputed={onRouteComputed}
        />
        <CameraFollowControl
          room={room}
          followVehicle={followVehicle}
          userAdjustedCameraRef={userAdjustedCameraRef}
          onStopFollowing={stopFollowing}
        />
        <MapZoomButtons
          theme={room.theme}
          followVehicle={followVehicle}
          userAdjustedCameraRef={userAdjustedCameraRef}
          onToggleFollow={() => setFollowVehicle((v) => !v)}
          onFitRoute={() => {
            setFollowVehicle(false);
            userAdjustedCameraRef.current = false;
            setFitNonce((n) => n + 1);
          }}
        />

        {visibleStops.map(({ stop, stopDurationMinutes, isOvernight, isPassed, etaDate }) => (
          <AdvancedMarker
            key={stop.id}
            position={{ lat: stop.lat, lng: stop.lng }}
            onClick={() => onSelectStop(stop)}
            title={`${stop.name} · ETA ${formatEtaTime(etaDate)}${
              isOvernight
                ? ' (Overnight)'
                : stopDurationMinutes > 0
                  ? ` (${stopDurationMinutes}m stop)`
                  : ''
            }`}
          >
            <WaypointMarkerBadge
              category={stop.markerCategory}
              active={selectedStopId === stop.id}
              passed={isPassed}
              label={`${stop.customLabel || stop.name} · ${formatEtaTime(etaDate)}`}
            />
          </AdvancedMarker>
        ))}

        {/* Live Vehicle Marker */}
        <AdvancedMarker
          position={{
            lat: room.currentPosition.lat,
            lng: room.currentPosition.lng,
          }}
          zIndex={50}
          title={vehicleLabel}
        >
          <div className="relative flex flex-col items-center">
            <div
              className="rounded-full p-0.5 shadow-xl"
              style={{ backgroundColor: themeDef.accentHex }}
            >
              <TripVehicleIllustration
                theme={room.theme}
                vehicleIcon={room.vehicleIcon}
                className="w-12 h-12"
              />
            </div>
            <span className="mt-1 px-2 py-0.5 rounded bg-slate-950/90 text-white text-[11px] font-semibold whitespace-nowrap">
              {room.completed
                ? `${vehicleLabel} · Arrived`
                : `${vehicleLabel} · ${formatDurationCompact(badgeMinutesLeft)} left`}
            </span>
          </div>
        </AdvancedMarker>
      </GoogleMap>
    </div>
  );
};

export const LiveMapCanvas: React.FC<LiveMapCanvasProps> = (props) => {
  if (!props.isOnline || !props.apiKey) {
    return (
      <OfflineVectorRouteMap
        room={props.room}
        selectedStopId={props.selectedStopId}
        viewDayNumber={props.viewDayNumber}
        onSelectStop={props.onSelectStop}
        reason={!props.isOnline ? 'offline' : 'no-key'}
      />
    );
  }

  return <InnerGoogleMap {...props} />;
};
