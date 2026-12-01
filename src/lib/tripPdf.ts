import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { jsPDF } from 'jspdf';
import { BingoPicture, inferBingoImageKey } from '../components/BingoArt';
import {
  TripVehicleIllustration,
  getVehicleDisplayLabel,
} from '../components/ThemeArt';
import { THEMES } from '../data/themes';
import { US_LICENSE_PLATES } from '../data/usLicensePlates';
import type {
  LatLngPoint,
  ThemeId,
  TripRoom,
  VehicleIconConfig,
} from '../types/trip';
import { getAllFoundPlatesOnTrip } from './deviceProfiles';
import {
  computeTripStats,
  formatDurationCompact,
  formatEtaTime,
} from './routeMath';
import {
  formatTripDateCompact,
  formatTripDateRangeLabel,
  getDayDate,
} from './tripDates';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [194, 89, 43];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampTextToLines(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines = doc.splitTextToSize(text, Math.max(4, maxWidth)) as string[];
  if (lines.length <= maxLines) return lines;
  const trimmed = lines.slice(0, maxLines);
  let last = trimmed[maxLines - 1] || '';
  while (last.length > 3 && doc.getTextWidth(`${last}...`) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  trimmed[maxLines - 1] = `${last}...`;
  return trimmed;
}

function fitTextLayout(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  maxLines: number,
  startFontSize: number,
  minFontSize: number,
  fontStyle: 'normal' | 'bold' | 'italic' = 'normal'
): { fontSize: number; lines: string[] } {
  doc.setFont('helvetica', fontStyle);
  let size = startFontSize;
  let lines: string[] = [];
  while (size >= minFontSize) {
    doc.setFontSize(size);
    lines = doc.splitTextToSize(text, Math.max(4, maxWidth)) as string[];
    if (lines.length <= maxLines) {
      return { fontSize: size, lines };
    }
    size -= 0.4;
  }
  doc.setFontSize(minFontSize);
  return {
    fontSize: minFontSize,
    lines: clampTextToLines(doc, text, maxWidth, maxLines),
  };
}

function drawFittedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  opts: {
    maxWidth: number;
    maxLines: number;
    startFontSize: number;
    minFontSize: number;
    fontStyle?: 'normal' | 'bold' | 'italic';
    color?: [number, number, number];
    align?: 'left' | 'center' | 'right';
    lineHeightRatio?: number;
  }
): number {
  const fontStyle = opts.fontStyle || 'normal';
  const { fontSize, lines } = fitTextLayout(
    doc,
    text,
    opts.maxWidth,
    opts.maxLines,
    opts.startFontSize,
    opts.minFontSize,
    fontStyle
  );
  doc.setFont('helvetica', fontStyle);
  doc.setFontSize(fontSize);
  if (opts.color) {
    doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
  }
  const lineH = fontSize * 0.352778 * (opts.lineHeightRatio ?? 1.2);
  lines.forEach((line, idx) => {
    doc.text(line, x, y + idx * lineH, { align: opts.align || 'left' });
  });
  return lines.length * lineH;
}

async function svgMarkupToPngDataUrl(
  rawMarkup: string,
  widthPx: number,
  heightPx: number
): Promise<string> {
  const svgMarkup = rawMarkup.includes('xmlns=')
    ? rawMarkup
    : rawMarkup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');

  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not render SVG for PDF'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, widthPx, heightPx);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function svgElementToPngDataUrl(
  element: React.ReactElement,
  widthPx: number,
  heightPx: number
): Promise<string> {
  return svgMarkupToPngDataUrl(renderToStaticMarkup(element), widthPx, heightPx);
}

function getMilestoneCutoutSvgMarkup(
  kind: 'star' | 'snack' | 'finish',
  accentHex: string
): string {
  if (kind === 'star') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <polygon points="34,58 22,94 36,84 46,94 46,62" fill="#DC2626" stroke="#991B1B" stroke-width="2.5" stroke-linejoin="round" />
      <polygon points="66,58 78,94 64,84 54,94 54,62" fill="#EF4444" stroke="#991B1B" stroke-width="2.5" stroke-linejoin="round" />
      <circle cx="50" cy="44" r="32" fill="#FEF08A" stroke="#D97706" stroke-width="4.5" />
      <circle cx="50" cy="44" r="25" fill="#FDE047" stroke="#F59E0B" stroke-width="2" />
      <polygon points="50,22 56.5,35.5 71.5,37.5 60.5,48 63.2,63 50,55.8 36.8,63 39.5,48 28.5,37.5 43.5,35.5" fill="#D97706" stroke="#92400E" stroke-width="2.2" stroke-linejoin="round" />
      <circle cx="23" cy="24" r="3" fill="#F59E0B" />
      <circle cx="77" cy="24" r="3" fill="#F59E0B" />
    </svg>`;
  }

  if (kind === 'snack') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <circle cx="50" cy="50" r="40" fill="#FFF7ED" stroke="${accentHex}" stroke-width="4" />
      <circle cx="24" cy="28" r="3.2" fill="#F59E0B" />
      <circle cx="76" cy="28" r="3.2" fill="#EC4899" />
      <circle cx="78" cy="66" r="2.8" fill="#10B981" />
      <path d="M35 36 C25 36, 20 45, 22 58 C24 70, 32 75, 38 73 C42 71, 45 73, 49 72 C54 70, 56 58, 55 48 C53 38, 44 36, 35 36 Z" fill="#EF4444" stroke="#7F1D1D" stroke-width="2.4" />
      <path d="M38 36 Q39 24 44 21" fill="none" stroke="#78350F" stroke-width="3.2" stroke-linecap="round" />
      <ellipse cx="45" cy="27" rx="7" ry="3.8" transform="rotate(-24 45 27)" fill="#22C55E" stroke="#14532D" stroke-width="1.5" />
      <polygon points="52,55 79,55 74,76 57,76" fill="#F59E0B" stroke="#92400E" stroke-width="2.4" stroke-linejoin="round" />
      <path d="M50 55 C50 41, 81 41, 81 55 Z" fill="#F472B6" stroke="#9D174D" stroke-width="2.4" />
      <circle cx="65.5" cy="39" r="5" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.8" />
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
    <circle cx="50" cy="50" r="40" fill="#ECFDF5" stroke="#059669" stroke-width="4" />
    <line x1="28" y1="26" x2="40" y2="78" stroke="#1E293B" stroke-width="4" stroke-linecap="round" />
    <g transform="rotate(-15 36 36)">
      <rect x="28" y="23" width="32" height="22" rx="2" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.2" />
      <rect x="28" y="23" width="8" height="7" fill="#1E293B" />
      <rect x="44" y="23" width="8" height="7" fill="#1E293B" />
      <rect x="36" y="30" width="8" height="7" fill="#1E293B" />
      <rect x="52" y="30" width="8" height="7" fill="#1E293B" />
      <rect x="28" y="37" width="8" height="8" fill="#1E293B" />
      <rect x="44" y="37" width="8" height="8" fill="#1E293B" />
    </g>
    <polygon points="67,43 71.5,52 81,53.5 74,60.5 75.8,70 67,65.2 58.2,70 60,60.5 53,53.5 62.5,52" fill="#FACC15" stroke="#B45309" stroke-width="2.4" stroke-linejoin="round" />
  </svg>`;
}

async function rasterizeVehicleIconForPdf(
  theme: ThemeId,
  vehicleIcon?: VehicleIconConfig
): Promise<string> {
  if (vehicleIcon?.type === 'custom' && vehicleIcon.customImageUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        if (!vehicleIcon.customImageUrl!.startsWith('data:')) {
          image.crossOrigin = 'anonymous';
        }
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not load custom vehicle image'));
        image.src = vehicleIcon.customImageUrl!;
      });
      const size = 220;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 6, 6, size - 12, size - 12);
        ctx.restore();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
        ctx.stroke();
        return canvas.toDataURL('image/png');
      }
    } catch {
      // Fall back to SVG illustration
    }
  }
  return svgElementToPngDataUrl(
    React.createElement(TripVehicleIllustration, {
      theme,
      vehicleIcon,
      className: 'w-40 h-40',
    }),
    220,
    220
  );
}

// =========================================================================
// WEB MERCATOR PROJECTION + GOOGLE STATIC MAPS BACKGROUND LOADER
// =========================================================================
const MERCATOR_BASE_PX = 256;

function lngToWorldX(lng: number): number {
  return ((lng + 180) / 360) * MERCATOR_BASE_PX;
}

function latToWorldY(lat: number): number {
  const sinLat = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
  return (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * MERCATOR_BASE_PX;
}

function worldXToLng(wx: number): number {
  return (wx / MERCATOR_BASE_PX) * 360 - 180;
}

function worldYToLat(wy: number): number {
  const latRad =
    2 * Math.atan(Math.exp((0.5 - wy / MERCATOR_BASE_PX) * 2 * Math.PI)) -
    Math.PI / 2;
  return (latRad * 180) / Math.PI;
}

interface StaticMapViewport {
  centerLat: number;
  centerLng: number;
  zoom: number;
  widthPx: number;
  heightPx: number;
  centerWorldX: number;
  centerWorldY: number;
}

function computeStaticMapViewport(
  points: LatLngPoint[],
  widthPx = 640,
  heightPx = 280
): StaticMapViewport {
  if (points.length === 0) {
    const centerLat = 37.5;
    const centerLng = -96.0;
    return {
      centerLat,
      centerLng,
      zoom: 4,
      widthPx,
      heightPx,
      centerWorldX: lngToWorldX(centerLng),
      centerWorldY: latToWorldY(centerLat),
    };
  }

  let minWX = Infinity;
  let maxWX = -Infinity;
  let minWY = Infinity;
  let maxWY = -Infinity;

  for (const pt of points) {
    const wx = lngToWorldX(pt.lng);
    const wy = latToWorldY(pt.lat);
    if (wx < minWX) minWX = wx;
    if (wx > maxWX) maxWX = wx;
    if (wy < minWY) minWY = wy;
    if (wy > maxWY) maxWY = wy;
  }

  const spanWX = Math.max(0.002, maxWX - minWX);
  const spanWY = Math.max(0.002, maxWY - minWY);
  const centerWorldX = (minWX + maxWX) / 2;
  const centerWorldY = (minWY + maxWY) / 2;

  let chosenZoom = 3;
  for (let z = 15; z >= 2; z--) {
    const scale = Math.pow(2, z);
    const pxW = spanWX * scale;
    const pxH = spanWY * scale;
    if (pxW <= widthPx * 0.72 && pxH <= heightPx * 0.64) {
      chosenZoom = z;
      break;
    }
  }

  return {
    centerLat: worldYToLat(centerWorldY),
    centerLng: worldXToLng(centerWorldX),
    zoom: chosenZoom,
    widthPx,
    heightPx,
    centerWorldX,
    centerWorldY,
  };
}

async function fetchStaticMapBackgroundDataUrl(
  viewport: StaticMapViewport
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6500);
  try {
    const params = new URLSearchParams({
      center: `${viewport.centerLat.toFixed(6)},${viewport.centerLng.toFixed(6)}`,
      zoom: String(viewport.zoom),
      width: String(viewport.widthPx),
      height: String(viewport.heightPx),
      scale: '2',
      maptype: 'roadmap',
    });
    const res = await fetch(`/api/static-map?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('image/')) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error('Invalid image data'));
      reader.onerror = () => reject(new Error('Failed to read static map image'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function drawCheckmarkVector(
  doc: jsPDF,
  cx: number,
  cy: number,
  size: number,
  color: [number, number, number] = [255, 255, 255]
) {
  doc.setDrawColor(color[0], color[1], color[2]);
  doc.setLineWidth(0.55);
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.line(cx - size * 0.35, cy + size * 0.02, cx - size * 0.08, cy + size * 0.3);
  doc.line(cx - size * 0.08, cy + size * 0.3, cx + size * 0.38, cy - size * 0.28);
}

export async function exportTripToPdf(room: TripRoom): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter', // 279.4 x 215.9 mm
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const theme = THEMES[room.theme];
  const stats = computeTripStats(room);
  const [accentR, accentG, accentB] = hexToRgb(theme.accentHex);
  const [doneR, doneG, doneB] = hexToRgb(theme.routeCompletedHex);

  const rawPts: LatLngPoint[] = [
    ...room.routeSummary.path,
    ...room.stops.map((s) => ({ lat: s.lat, lng: s.lng })),
  ];
  const viewport = computeStaticMapViewport(rawPts, 640, 280);

  // Pre-render vehicle cutouts, milestone vector badges, and map background in parallel
  const [
    mainVehiclePng,
    starBadgePng,
    snackBadgePng,
    finishBadgePng,
    mapBgDataUrl,
  ] = await Promise.all([
    rasterizeVehicleIconForPdf(room.theme, room.vehicleIcon),
    svgMarkupToPngDataUrl(
      getMilestoneCutoutSvgMarkup('star', theme.accentHex),
      180,
      180
    ),
    svgMarkupToPngDataUrl(
      getMilestoneCutoutSvgMarkup('snack', theme.accentHex),
      180,
      180
    ),
    svgMarkupToPngDataUrl(
      getMilestoneCutoutSvgMarkup('finish', theme.accentHex),
      180,
      180
    ),
    fetchStaticMapBackgroundDataUrl(viewport),
  ]);

  const chosenVehicleLabel = getVehicleDisplayLabel(room.theme, room.vehicleIcon);

  // =========================================================================
  // PAGE 1: PRINTABLE ROUTE MAP (WITH REAL MAP BACKGROUND) + MOVEABLE CUTOUTS
  // =========================================================================
  doc.setFillColor(250, 248, 242);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Header Banner
  doc.setFillColor(accentR, accentG, accentB);
  doc.roundedRect(margin, margin, pageW - margin * 2, 17, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  drawFittedText(
    doc,
    `RoadQuest Printable Adventure Map: ${room.title}`,
    margin + 5,
    margin + 7.5,
    {
      maxWidth: pageW - margin * 2 - 10,
      maxLines: 1,
      startFontSize: 15,
      minFontSize: 10.5,
      fontStyle: 'bold',
      color: [255, 255, 255],
    }
  );
  const travelers = room.family.map((f) => f.name).join(', ');
  const dateLabel = formatTripDateRangeLabel(room);
  const dateSegment = dateLabel ? `  |  ${dateLabel}` : '';
  const completedSuffix = room.completed ? '  |  TRIP COMPLETED' : '';
  const totalPlannedMinutes =
    Math.round(room.routeSummary.totalDurationSeconds / 60) + stats.totalPlannedStopMinutes;
  const stopSuffix =
    stats.totalPlannedStopMinutes > 0
      ? ` (incl. ${formatDurationCompact(stats.totalPlannedStopMinutes)} stops)`
      : '';
  drawFittedText(
    doc,
    `Trip ${room.roomCode}${dateSegment}  |  ${Math.round(stats.totalMiles)} miles total  |  Est. ${formatDurationCompact(
      totalPlannedMinutes
    )}${stopSuffix}  |  Crew: ${travelers}${completedSuffix}`,
    margin + 5,
    margin + 13.4,
    {
      maxWidth: pageW - margin * 2 - 10,
      maxLines: 1,
      startFontSize: 9.2,
      minFontSize: 7.2,
      fontStyle: 'normal',
      color: [255, 255, 255],
    }
  );

  // Route Map Canvas Frame
  const mapX = margin;
  const mapY = margin + 20.5;
  const mapW = pageW - margin * 2; // 255.4 mm
  const mapH = 112; // 255.4 / 112 = 2.2804 ≈ 640 / 280

  doc.setFillColor(237, 243, 247);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.5);
  doc.roundedRect(mapX, mapY, mapW, mapH, 3, 3, 'FD');

  if (mapBgDataUrl) {
    doc.addImage(mapBgDataUrl, 'PNG', mapX + 0.4, mapY + 0.4, mapW - 0.8, mapH - 0.8);
    // Very subtle warm veil so our thick road path and stop labels stay crisp
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);
    doc.roundedRect(mapX, mapY, mapW, mapH, 3, 3, 'D');
  } else {
    // Rich vector cartographic background when offline or static maps unavailable
    doc.setFillColor(223, 240, 224);
    doc.ellipse(mapX + mapW * 0.25, mapY + mapH * 0.35, 34, 18, 'F');
    doc.ellipse(mapX + mapW * 0.72, mapY + mapH * 0.68, 42, 20, 'F');
    doc.setFillColor(210, 232, 248);
    doc.ellipse(mapX + mapW * 0.84, mapY + mapH * 0.25, 26, 15, 'F');

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    for (let gx = mapX + 18; gx < mapX + mapW; gx += 18) {
      doc.line(gx, mapY + 2, gx, mapY + mapH - 2);
    }
    for (let gy = mapY + 18; gy < mapY + mapH; gy += 18) {
      doc.line(mapX + 2, gy, mapX + mapW - 2, gy);
    }
  }

  // Compass Rose badge in top-right of map
  const compX = mapX + mapW - 11;
  const compY = mapY + 11;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.45);
  doc.circle(compX, compY, 7.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(30, 41, 59);
  doc.text('N', compX, compY - 3.6, { align: 'center' });
  doc.text('S', compX, compY + 5.5, { align: 'center' });
  doc.text('W', compX - 4.7, compY + 0.9, { align: 'center' });
  doc.text('E', compX + 4.7, compY + 0.9, { align: 'center' });
  doc.setFillColor(accentR, accentG, accentB);
  doc.triangle(compX, compY - 2.6, compX - 1.2, compY + 0.2, compX + 1.2, compY + 0.2, 'F');

  // Exact Web Mercator projection aligned to static map viewport
  const zoomScale = Math.pow(2, viewport.zoom);
  const projectPdf = (pt: LatLngPoint) => {
    const px =
      viewport.widthPx / 2 +
      (lngToWorldX(pt.lng) - viewport.centerWorldX) * zoomScale;
    const py =
      viewport.heightPx / 2 +
      (latToWorldY(pt.lat) - viewport.centerWorldY) * zoomScale;
    const nx = Math.max(0.02, Math.min(0.98, px / viewport.widthPx));
    const ny = Math.max(0.04, Math.min(0.94, py / viewport.heightPx));
    return {
      x: mapX + nx * mapW,
      y: mapY + ny * mapH,
    };
  };

  const pathSource =
    room.routeSummary.path.length >= 2
      ? room.routeSummary.path
      : [...room.stops].sort((a, b) => a.order - b.order);
  const pdfPath = pathSource.map(projectPdf);

  // Draw Thick Winding Printable Road
  if (pdfPath.length >= 2) {
    doc.setLineCap('round');
    doc.setLineJoin('round');

    // Outer white halo for map contrast
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(6.2);
    for (let i = 1; i < pdfPath.length; i++) {
      doc.line(pdfPath[i - 1].x, pdfPath[i - 1].y, pdfPath[i].x, pdfPath[i].y);
    }

    // Road accent casing
    doc.setDrawColor(accentR, accentG, accentB);
    doc.setLineWidth(4.8);
    for (let i = 1; i < pdfPath.length; i++) {
      doc.line(pdfPath[i - 1].x, pdfPath[i - 1].y, pdfPath[i].x, pdfPath[i].y);
    }

    // Inner paved highway surface
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(3.2);
    for (let i = 1; i < pdfPath.length; i++) {
      doc.line(pdfPath[i - 1].x, pdfPath[i - 1].y, pdfPath[i].x, pdfPath[i].y);
    }

    // Dashed yellow center line
    doc.setDrawColor(253, 224, 71);
    doc.setLineWidth(0.65);
    doc.setLineDashPattern([2.2, 1.8], 0);
    for (let i = 1; i < pdfPath.length; i++) {
      doc.line(pdfPath[i - 1].x, pdfPath[i - 1].y, pdfPath[i].x, pdfPath[i].y);
    }
    doc.setLineDashPattern([], 0);
  }

  // Draw Numbered Stop Pins & Labels (with simple anti-overlap nudging)
  const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  stats.stopDetails.forEach(({ stop, etaDate }, idx) => {
    const pos = projectPdf({ lat: stop.lat, lng: stop.lng });
    const isFirst = idx === 0;
    const isLast = idx === stats.stopDetails.length - 1;

    doc.setFillColor(
      isFirst ? doneR : accentR,
      isFirst ? doneG : accentG,
      isFirst ? doneB : accentB
    );
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.75);
    doc.circle(pos.x, pos.y, 3.8, 'FD');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(String(idx + 1), pos.x, pos.y + 1, { align: 'center' });

    const labelText = `${isFirst ? 'START: ' : isLast ? 'GOAL: ' : ''}${stop.name.slice(
      0,
      22
    )} (${formatEtaTime(etaDate)})`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    const boxW = Math.min(54, doc.getTextWidth(labelText) + 4.5);
    const boxH = 5.4;
    const boxX = Math.max(mapX + 3, Math.min(mapX + mapW - boxW - 3, pos.x - boxW / 2));

    let boxY = idx % 2 === 0 ? pos.y - 10.5 : pos.y + 5.5;
    boxY = Math.max(mapY + 3, Math.min(mapY + mapH - 10.5, boxY));

    for (const prev of placedBoxes) {
      const overlapX = boxX < prev.x + prev.w + 1 && boxX + boxW + 1 > prev.x;
      const overlapY = boxY < prev.y + prev.h + 1 && boxY + boxH + 1 > prev.y;
      if (overlapX && overlapY) {
        const altY = boxY < pos.y ? pos.y + 5.5 : pos.y - 10.5;
        boxY = Math.max(mapY + 3, Math.min(mapY + mapH - 10.5, altY));
      }
    }
    placedBoxes.push({ x: boxX, y: boxY, w: boxW, h: boxH });

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.roundedRect(boxX, boxY, boxW, boxH, 1.4, 1.4, 'FD');
    drawFittedText(doc, labelText, boxX + boxW / 2, boxY + 3.7, {
      maxWidth: boxW - 2,
      maxLines: 1,
      startFontSize: 7.2,
      minFontSize: 5.5,
      fontStyle: 'bold',
      color: [15, 23, 42],
      align: 'center',
    });
  });

  // Caption safely between map frame and cutouts (keeps Google Static Map bottom corners unobstructed)
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Tip for kids: Cut out your vehicles and milestone badges below, fold the bottom flap, and drive along the road!',
    margin,
    mapY + mapH + 4.3
  );

  // CUT-OUT ZONE AT BOTTOM OF PAGE 1 (Vehicles + Milestone Badges)
  const cutY = mapY + mapH + 6.5;
  const cutH = pageH - cutY - margin; // ~52.9 mm

  doc.setFillColor(255, 253, 246);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.5);
  doc.setLineDashPattern([2.5, 2], 0);
  doc.roundedRect(margin, cutY, pageW - margin * 2, cutH, 3, 3, 'FD');
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'CUT-OUT PLAY KIT (Cut along dotted lines with safety scissors)',
    margin + 4,
    cutY + 6
  );

  const cardY = cutY + 9;
  const cardH = cutH - 12.5;
  const carCardW = 58;

  const drawCarCutoutCard = (
    cardX: number,
    borderColor: [number, number, number],
    heading: string,
    subLabel: string
  ) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.6);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.roundedRect(cardX, cardY, carCardW, cardH, 3, 3, 'FD');
    doc.setLineDashPattern([], 0);

    if (mainVehiclePng) {
      doc.addImage(mainVehiclePng, 'PNG', cardX + 3.5, cardY + 3.5, 20, 20);
    }

    const textLeft = cardX + 25.5;
    const textMaxW = carCardW - 28; // 30 mm cleanly inside right border

    const usedH = drawFittedText(doc, heading, textLeft, cardY + 8, {
      maxWidth: textMaxW,
      maxLines: 2,
      startFontSize: 8.5,
      minFontSize: 6.2,
      fontStyle: 'bold',
      color: [15, 23, 42],
      lineHeightRatio: 1.15,
    });

    drawFittedText(doc, subLabel, textLeft, cardY + 8 + usedH + 1.2, {
      maxWidth: textMaxW,
      maxLines: 2,
      startFontSize: 7.5,
      minFontSize: 5.8,
      fontStyle: 'normal',
      color: [71, 85, 105],
      lineHeightRatio: 1.15,
    });

    // Fold Line + Flap Caption
    const foldY = cardY + cardH - 7.5;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.line(cardX + 3, foldY, cardX + carCardW - 3, foldY);
    drawFittedText(
      doc,
      'Fold bottom flap to stand!',
      cardX + carCardW / 2,
      cardY + cardH - 2.6,
      {
        maxWidth: carCardW - 5,
        maxLines: 1,
        startFontSize: 6.8,
        minFontSize: 5.5,
        fontStyle: 'normal',
        color: [71, 85, 105],
        align: 'center',
      }
    );
  };

  // Both cutouts match the trip's chosen vehicle icon!
  const card1X = margin + 4;
  drawCarCutoutCard(
    card1X,
    [accentR, accentG, accentB],
    'MY ROAD TRIP CAR',
    chosenVehicleLabel
  );

  const card2X = card1X + carCardW + 5;
  drawCarCutoutCard(
    card2X,
    [59, 130, 246],
    'CO-PILOT VEHICLE',
    `${chosenVehicleLabel} (Co-Pilot)`
  );

  // Crisp Cutout Milestone Badges (with vector SVG->PNG art, never broken '&' glyph)
  const tokensX = card2X + carCardW + 5;
  const availTokensW = pageW - margin - 4 - tokensX;
  const tokenGap = 4;
  const tokenW = (availTokensW - tokenGap * 2) / 3;
  const milestoneCutouts = [
    { label: 'HALFWAY HERO', png: starBadgePng, border: [217, 119, 6] as [number, number, number] },
    { label: 'SNACK BREAK', png: snackBadgePng, border: [accentR, accentG, accentB] as [number, number, number] },
    { label: 'ALMOST THERE!', png: finishBadgePng, border: [5, 150, 105] as [number, number, number] },
  ];

  milestoneCutouts.forEach((item, idx) => {
    const tx = tokensX + idx * (tokenW + tokenGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(item.border[0], item.border[1], item.border[2]);
    doc.setLineWidth(0.55);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.roundedRect(tx, cardY, tokenW, cardH, 3, 3, 'FD');
    doc.setLineDashPattern([], 0);

    const imgSize = Math.min(20, cardH - 16);
    if (item.png) {
      doc.addImage(
        item.png,
        'PNG',
        tx + (tokenW - imgSize) / 2,
        cardY + 3,
        imgSize,
        imgSize
      );
    }

    drawFittedText(
      doc,
      item.label,
      tx + tokenW / 2,
      cardY + cardH - 9,
      {
        maxWidth: tokenW - 4,
        maxLines: 2,
        startFontSize: 7.4,
        minFontSize: 5.8,
        fontStyle: 'bold',
        color: [15, 23, 42],
        align: 'center',
        lineHeightRatio: 1.15,
      }
    );
  });

  // =========================================================================
  // PAGE 2+: ALL WAYPOINT STORIES, FUN FACTS, ALL TRIVIA & TRIP TRACKERS
  // =========================================================================
  const drawStoryHeaderPage = (isContinuation: boolean) => {
    doc.addPage();
    doc.setFillColor(250, 248, 242);
    doc.rect(0, 0, pageW, pageH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      isContinuation
        ? 'Where We Are Going: Waypoint Stories & Trivia (Continued)'
        : 'Where We Are Going: Stories, Trivia & Milestones',
      margin,
      margin + 5.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      isContinuation
        ? 'Full stories, fun facts, and trivia questions for the rest of your route!'
        : 'Full destination stories, fun facts, and all trivia questions for every stop along the drive.',
      margin,
      margin + 10.5
    );
  };

  drawStoryHeaderPage(false);

  // Right Column on Page 2: Milestones + Mystery Snacks + Car DJ Roster (full items, cleanly sized)
  const colLeftW = 166;
  const rightX = margin + colLeftW + 7;
  const rightW = pageW - rightX - margin;
  let rightY = margin + 15;

  // Milestones Card
  {
    const msItems = room.milestones;
    const lineHeights = msItems.map((ms) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      const wrapped = doc.splitTextToSize(
        `${ms.title} (${ms.rewardBadge})`,
        rightW - 14
      ) as string[];
      return Math.max(5.5, wrapped.length * 3.6 + 2);
    });
    const boxH = Math.max(24, 12 + lineHeights.reduce((a, b) => a + b, 0));

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(rightX, rightY, rightW, boxH, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Road Trip Milestones', rightX + 4, rightY + 6.5);

    let lineY = rightY + 12.5;
    msItems.forEach((ms, i) => {
      doc.setDrawColor(100, 116, 139);
      doc.rect(rightX + 4, lineY - 3, 3.2, 3.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(
        `${ms.title} (${ms.rewardBadge})`,
        rightW - 14
      ) as string[];
      doc.text(wrapped, rightX + 9.2, lineY);
      lineY += lineHeights[i];
    });
    rightY += boxH + 4.5;
  }

  // Mystery Snacks Card
  {
    const snackHeights = room.snacks.map((snk) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const wrapped = doc.splitTextToSize(snk.clue, rightW - 14) as string[];
      return 4.5 + wrapped.length * 3.5 + 2.5;
    });
    const boxH = Math.max(
      22,
      12 + (room.snacks.length > 0 ? snackHeights.reduce((a, b) => a + b, 0) : 7)
    );

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(rightX, rightY, rightW, boxH, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Mystery Snack Clues', rightX + 4, rightY + 6.5);

    let snkY = rightY + 12.5;
    if (room.snacks.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('No mystery snacks added yet.', rightX + 4, snkY);
    } else {
      room.snacks.forEach((snk, i) => {
        doc.setDrawColor(100, 116, 139);
        doc.rect(rightX + 4, snkY - 3, 3.2, 3.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(accentR, accentG, accentB);
        doc.text(`Box ${i + 1} Clue:`, rightX + 9.2, snkY);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(51, 65, 85);
        const wrapped = doc.splitTextToSize(snk.clue, rightW - 14) as string[];
        doc.text(wrapped, rightX + 9.2, snkY + 3.8);
        snkY += snackHeights[i];
      });
    }
    rightY += boxH + 4.5;
  }

  // Family Car DJ Card
  {
    const famCount = room.family.length;
    const djBoxH = Math.max(24, Math.min(pageH - rightY - margin, 18 + famCount * 6.2));
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(rightX, rightY, rightW, djBoxH, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Car DJ Turn Tracker', rightX + 4, rightY + 6.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      clampTextToLines(doc, room.dj.turnNote || 'Take turns picking songs!', rightW - 8, 1),
      rightX + 4,
      rightY + 11.2
    );

    let djY = rightY + 17;
    for (const fam of room.family) {
      if (djY > rightY + djBoxH - 3) break;
      doc.setDrawColor(100, 116, 139);
      doc.rect(rightX + 4, djY - 3, 3.2, 3.2);
      drawFittedText(
        doc,
        `${fam.name} (${fam.role === 'parent' ? 'Parent' : 'Kid'}) — ${fam.favoriteVibe}`,
        rightX + 9.2,
        djY,
        {
          maxWidth: rightW - 13,
          maxLines: 1,
          startFontSize: 8.2,
          minFontSize: 6.5,
          fontStyle: 'bold',
          color: [15, 23, 42],
        }
      );
      djY += 6;
    }
  }

  // Dynamic Multi-Page Stop Stories, Fun Facts & ALL Trivia Questions
  let activeLeftCol = true;
  let curX = margin;
  let curColW = colLeftW;
  let curY = margin + 15;
  const triviaAnswers: string[] = [];

  for (const { stop, stopDurationMinutes, isOvernight, etaDate } of stats.stopDetails) {
    const innerW = curColW - 7;
    const storyText =
      stop.storyBody?.trim() ||
      stop.address?.trim() ||
      'Look out the window for cool landmarks along the way!';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    const stopDay = stop.dayNumber || 1;
    const stopDayDate = getDayDate(room, stopDay);
    const dayTag =
      (room.totalDays || 1) > 1
        ? ` (Day ${stopDay}${stopDayDate ? ` · ${formatTripDateCompact(stopDayDate)}` : ''})`
        : '';
    const dwellTag = isOvernight
      ? '  ·  Overnight'
      : stopDurationMinutes > 0
        ? `  ·  ${stopDurationMinutes}m stop`
        : '';
    const headerLabel = `Stop ${stop.order + 1}: ${stop.name}${dayTag}${dwellTag}  ·  ETA ${formatEtaTime(etaDate)}`;
    const headerLines = doc.splitTextToSize(headerLabel, innerW) as string[];

    const hasCustomStoryTitle =
      Boolean(stop.storyTitle?.trim()) &&
      stop.storyTitle.trim() !== `Exploring ${stop.name}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const titleLines = hasCustomStoryTitle
      ? (doc.splitTextToSize(stop.storyTitle!.trim(), innerW) as string[])
      : [];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const storyLines = doc.splitTextToSize(storyText, innerW) as string[];

    const cleanFacts = (stop.funFacts || []).map((f) => f.trim()).filter(Boolean);
    const factLineBlocks = cleanFacts.map((fact, fi) => {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.8);
      return doc.splitTextToSize(`Fun Fact ${fi + 1}: ${fact}`, innerW) as string[];
    });

    const triviaBlocks = (stop.trivia || []).map((q, qi) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      const qLines = doc.splitTextToSize(
        `Trivia ${stop.trivia.length > 1 ? `Q${qi + 1}` : ''}: ${q.question}`,
        innerW
      ) as string[];
      const optsText = q.options
        .map((opt, oi) => `[ ] ${String.fromCharCode(65 + oi)}) ${opt}`)
        .join('   ');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const optLines = doc.splitTextToSize(optsText, innerW) as string[];
      const ansLetter = String.fromCharCode(65 + (q.correctIndex || 0));
      const ansText = q.options[q.correctIndex] || '';
      triviaAnswers.push(
        `Stop ${stop.order + 1}${stop.trivia.length > 1 ? ` Q${qi + 1}` : ''}: ${ansLetter}) ${ansText}`
      );
      return { qLines, optLines };
    });

    // Measure exact card height needed
    let cardH = 6; // top + bottom padding
    cardH += headerLines.length * 4.2 + 1;
    if (titleLines.length > 0) cardH += titleLines.length * 3.8 + 0.8;
    cardH += storyLines.length * 3.6 + 1.5;
    for (const fl of factLineBlocks) {
      cardH += fl.length * 3.4 + 0.8;
    }
    if (factLineBlocks.length > 0 && triviaBlocks.length > 0) cardH += 1.2;
    for (const tb of triviaBlocks) {
      cardH += tb.qLines.length * 3.5 + tb.optLines.length * 3.5 + 1.8;
    }

    // Check if card fits on current page; if not, switch to continuation page (full width!)
    if (curY + cardH > pageH - margin) {
      drawStoryHeaderPage(true);
      activeLeftCol = false;
      curX = margin;
      curColW = pageW - margin * 2;
      curY = margin + 15;
    }

    // Recompute wrapped width if we just moved to full-width continuation page
    const drawInnerW = curColW - 7;
    const drawHeaderLines = activeLeftCol
      ? headerLines
      : (doc.splitTextToSize(headerLabel, drawInnerW) as string[]);
    const drawTitleLines = activeLeftCol
      ? titleLines
      : hasCustomStoryTitle
        ? (doc.splitTextToSize(stop.storyTitle!.trim(), drawInnerW) as string[])
        : [];
    const drawStoryLines = activeLeftCol
      ? storyLines
      : (doc.splitTextToSize(storyText, drawInnerW) as string[]);
    const drawFactBlocks = activeLeftCol
      ? factLineBlocks
      : cleanFacts.map((fact, fi) => {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.8);
          return doc.splitTextToSize(`Fun Fact ${fi + 1}: ${fact}`, drawInnerW) as string[];
        });
    const drawTriviaBlocks = activeLeftCol
      ? triviaBlocks
      : (stop.trivia || []).map((q, qi) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          const qLines = doc.splitTextToSize(
            `Trivia ${stop.trivia.length > 1 ? `Q${qi + 1}` : ''}: ${q.question}`,
            drawInnerW
          ) as string[];
          const optsText = q.options
            .map((opt, oi) => `[ ] ${String.fromCharCode(65 + oi)}) ${opt}`)
            .join('   ');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          const optLines = doc.splitTextToSize(optsText, drawInnerW) as string[];
          return { qLines, optLines };
        });

    let actualCardH = 6.5;
    actualCardH += drawHeaderLines.length * 4.2 + 1;
    if (drawTitleLines.length > 0) actualCardH += drawTitleLines.length * 3.8 + 0.8;
    actualCardH += drawStoryLines.length * 3.6 + 1.5;
    for (const fl of drawFactBlocks) {
      actualCardH += fl.length * 3.4 + 0.8;
    }
    if (drawFactBlocks.length > 0 && drawTriviaBlocks.length > 0) actualCardH += 1.2;
    for (const tb of drawTriviaBlocks) {
      actualCardH += tb.qLines.length * 3.5 + tb.optLines.length * 3.5 + 1.8;
    }

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(curX, curY, curColW, actualCardH, 2.5, 2.5, 'FD');

    let yCursor = curY + 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(accentR, accentG, accentB);
    doc.text(drawHeaderLines, curX + 3.5, yCursor);
    yCursor += drawHeaderLines.length * 4.2 + 0.8;

    if (drawTitleLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(drawTitleLines, curX + 3.5, yCursor);
      yCursor += drawTitleLines.length * 3.8 + 0.8;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text(drawStoryLines, curX + 3.5, yCursor);
    yCursor += drawStoryLines.length * 3.6 + 1.4;

    if (drawFactBlocks.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      for (const fl of drawFactBlocks) {
        doc.text(fl, curX + 3.5, yCursor);
        yCursor += fl.length * 3.4 + 0.8;
      }
      if (drawTriviaBlocks.length > 0) yCursor += 1.2;
    }

    for (const tb of drawTriviaBlocks) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(tb.qLines, curX + 3.5, yCursor);
      yCursor += tb.qLines.length * 3.5 + 0.4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      doc.text(tb.optLines, curX + 3.5, yCursor);
      yCursor += tb.optLines.length * 3.5 + 1.4;
    }

    curY += actualCardH + 3.5;
  }

  // Trivia Answer Key Box
  if (triviaAnswers.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    const keyText = `Trivia Answer Key — ${triviaAnswers.join('   |   ')}`;
    const keyLines = doc.splitTextToSize(keyText, curColW - 7) as string[];
    const keyH = keyLines.length * 3.5 + 5;
    if (curY + keyH > pageH - margin) {
      drawStoryHeaderPage(true);
      curX = margin;
      curColW = pageW - margin * 2;
      curY = margin + 15;
    }
    const finalKeyLines = doc.splitTextToSize(keyText, curColW - 7) as string[];
    const finalKeyH = finalKeyLines.length * 3.5 + 5;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(curX, curY, curColW, finalKeyH, 2, 2, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(finalKeyLines, curX + 3.5, curY + 4.2);
  }

  // =========================================================================
  // DEDICATED PAGE: US LICENSE PLATE HUNT (ALL 51 STATES + D.C. ON 1 PAGE!)
  // =========================================================================
  doc.addPage();
  doc.setFillColor(250, 248, 242);
  doc.rect(0, 0, pageW, pageH, 'F');

  const plateMargin = 10;
  const spottedSet = new Set(
    getAllFoundPlatesOnTrip(room).map((s) => s.toUpperCase())
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `US License Plate Hunt (All ${US_LICENSE_PLATES.length} States & D.C.)`,
    plateMargin,
    plateMargin + 5.2
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Spot license plates from out the car window and check off each box! Already spotted on tablet: ${spottedSet.size} / ${US_LICENSE_PLATES.length}`,
    plateMargin,
    plateMargin + 10.2
  );

  const pCols = 9;
  const pRows = Math.ceil(US_LICENSE_PLATES.length / pCols); // 6 rows for 51 plates
  const pGridTop = plateMargin + 13.5;
  const pGridW = pageW - plateMargin * 2;
  const pGridH = pageH - pGridTop - plateMargin - 3.5;
  const pGapX = 2.4;
  const pGapY = 2.4;
  const pCellW = (pGridW - pGapX * (pCols - 1)) / pCols; // ~26.7 mm
  const pCellH = (pGridH - pGapY * (pRows - 1)) / pRows; // ~27.3 mm

  US_LICENSE_PLATES.forEach((plate, idx) => {
    const c = idx % pCols;
    const r = Math.floor(idx / pCols);
    const x = plateMargin + c * (pCellW + pGapX);
    const y = pGridTop + r * (pCellH + pGapY);
    const isSpotted = spottedSet.has(plate.code);

    // Card frame
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(isSpotted ? 16 : 148, isSpotted ? 185 : 163, isSpotted ? 129 : 184);
    doc.setLineWidth(isSpotted ? 0.6 : 0.35);
    doc.roundedRect(x, y, pCellW, pCellH, 2, 2, 'FD');

    // Mini Colored License Plate Badge
    const miniW = pCellW - 4;
    const miniH = 12.2;
    const miniX = x + 2;
    const miniY = y + 2;
    const [bgR, bgG, bgB] = hexToRgb(plate.bgTop);
    const [bandR, bandG, bandB] = hexToRgb(plate.bandColor);
    const [txtR, txtG, txtB] = hexToRgb(plate.textColor);
    const [pAccR, pAccG, pAccB] = hexToRgb(plate.accentColor);

    doc.setFillColor(bgR, bgG, bgB);
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.35);
    doc.roundedRect(miniX, miniY, miniW, miniH, 1.4, 1.4, 'FD');

    // Top State Color Band
    doc.setFillColor(bandR, bandG, bandB);
    doc.roundedRect(miniX + 0.5, miniY + 0.5, miniW - 1, 3.2, 0.8, 0.8, 'F');

    // State Abbreviation Inside Plate
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(txtR, txtG, txtB);
    doc.text(plate.code, miniX + miniW / 2, miniY + 8.6, { align: 'center' });

    // Bottom accent stripe
    doc.setFillColor(pAccR, pAccG, pAccB);
    doc.rect(miniX + 2.5, miniY + miniH - 1.6, miniW - 5, 0.7, 'F');

    // Full State Name (auto-fitted cleanly inside card)
    drawFittedText(doc, plate.name, x + pCellW / 2, y + miniH + 5.2, {
      maxWidth: pCellW - 2.6,
      maxLines: 2,
      startFontSize: 6.8,
      minFontSize: 5.4,
      fontStyle: 'bold',
      color: [15, 23, 42],
      align: 'center',
      lineHeightRatio: 1.12,
    });

    // Bottom Checkbox + Region
    const chkSize = 2.8;
    const chkX = x + 2.2;
    const chkY = y + pCellH - 4.5;
    if (isSpotted) {
      doc.setFillColor(16, 185, 129);
      doc.setDrawColor(5, 150, 105);
      doc.roundedRect(chkX, chkY, chkSize, chkSize, 0.6, 0.6, 'FD');
      drawCheckmarkVector(doc, chkX + chkSize / 2, chkY + chkSize / 2, chkSize, [255, 255, 255]);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.35);
      doc.roundedRect(chkX, chkY, chkSize, chkSize, 0.5, 0.5, 'FD');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    doc.text(plate.region, x + pCellW - 2, chkY + 2.2, { align: 'right' });
  });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Regions: West · Midwest · South · Northeast — How many states can your family spot before arriving?',
    plateMargin,
    pageH - plateMargin + 1
  );

  // =========================================================================
  // FINAL PAGE: PICTURE ROAD TRIP BINGO BOARD (FOR PRE-READERS & KIDS)
  // =========================================================================
  doc.addPage();
  doc.setFillColor(250, 248, 242);
  doc.rect(0, 0, pageW, pageH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('Picture Road Trip Bingo (Spot 4 in a Row or Any 4!)', margin, margin + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Look out the car window! Color or circle the badge in each picture box when you spot it.',
    margin,
    margin + 11.5
  );

  const bingoItems = room.bingo.items.slice(0, 16);
  const cols = 4;
  const rows = Math.max(1, Math.ceil(bingoItems.length / cols));
  const gridTop = margin + 15;
  const gridW = pageW - margin * 2;
  const gridH = pageH - gridTop - margin;
  const gap = 3.5;
  const cellW = (gridW - gap * (cols - 1)) / cols;
  const cellH = (gridH - gap * (rows - 1)) / rows;

  const bingoPngs = await Promise.all(
    bingoItems.map((item) =>
      svgElementToPngDataUrl(
        React.createElement(BingoPicture, {
          imageKey: inferBingoImageKey(item),
          className: 'w-full h-full',
        }),
        360,
        270
      )
    )
  );

  bingoItems.forEach((item, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = margin + c * (cellW + gap);
    const y = gridTop + r * (cellH + gap);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.45);
    doc.roundedRect(x, y, cellW, cellH, 3, 3, 'FD');

    const imgW = cellW - 6;
    const imgH = Math.min(cellH - 12.2, imgW * 0.68);
    const imgX = x + 3;
    const imgY = y + 2.2;
    const png = bingoPngs[idx];
    if (png) {
      doc.addImage(png, 'PNG', imgX, imgY, imgW, imgH);
    }

    // Little "circle when spotted" corner badge
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(148, 163, 184);
    doc.circle(x + cellW - 5, y + 5, 2.8, 'FD');

    const capTop = imgY + imgH + 1.2;
    const capBottom = y + cellH - 1.4;
    const capAvailH = Math.max(4.5, capBottom - capTop);
    const { fontSize, lines } = fitTextLayout(
      doc,
      item.label,
      cellW - 4,
      2,
      8.8,
      4.5,
      'bold'
    );
    const lineH = fontSize * 0.352778 * 1.15;
    const totalTextH = lines.length * lineH;
    const startBaselineY =
      capTop + (capAvailH - totalTextH) / 2 + fontSize * 0.352778 * 0.85;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontSize);
    doc.setTextColor(15, 23, 42);
    lines.forEach((line, lineIdx) => {
      doc.text(line, x + cellW / 2, startBaselineY + lineIdx * lineH, {
        align: 'center',
      });
    });
  });

  const safeCode = (room.roomCode || 'TRIP').replace(/[^A-Z0-9_-]/gi, '');
  doc.save(`RoadQuest-${safeCode}-Activity-Pack.pdf`);
}
