import React, { useEffect, useState } from 'react';
import { THEMES } from '../data/themes';
import type { MarkerCategory, ThemeId, VehicleIconConfig } from '../types/trip';

export const ThemeVehicleIllustration: React.FC<{
  theme: ThemeId;
  className?: string;
}> = ({ theme, className = 'w-11 h-11' }) => {
  if (theme === 'dino') {
    // Cute green T-Rex riding / driving a safari jeep icon
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#1B3325" stroke="#F6B445" strokeWidth="3" />
        {/* Friendly T-Rex */}
        <path
          d="M20 44 C20 34, 24 26, 30 22 C33 17, 41 16, 46 20 C49 23, 48 28, 43 29 L38 29 C37 33, 39 38, 39 44 Z"
          fill="#65C466"
          stroke="#12241A"
          strokeWidth="2"
        />
        <path d="M15 41 L22 39 L22 44 Z" fill="#65C466" />
        <circle cx="40" cy="22" r="2.2" fill="#12241A" />
        <path d="M41 26 L45 26" stroke="#12241A" strokeWidth="1.6" strokeLinecap="round" />
        {/* Tiny dino spikes */}
        <path d="M27 23 L24 21 L26 26 M24 29 L20 28 L23 32" fill="#F6B445" />
      </svg>
    );
  }

  if (theme === 'space') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#121B33" stroke="#38BDF8" strokeWidth="3" />
        {/* Flame */}
        <path d="M27 44 L32 54 L37 44 Z" fill="#F59E0B" />
        {/* Fins */}
        <path d="M22 36 L16 44 L24 42 Z" fill="#EF4444" />
        <path d="M42 36 L48 44 L40 42 Z" fill="#EF4444" />
        {/* Rocket Body */}
        <path
          d="M32 12 C40 20, 42 32, 39 43 L25 43 C22 32, 24 20, 32 12 Z"
          fill="#FFFBEB"
          stroke="#1E293B"
          strokeWidth="2"
        />
        <path d="M28 18 Q32 12 36 18 Z" fill="#EF4444" />
        <circle cx="32" cy="29" r="5" fill="#38BDF8" stroke="#1E293B" strokeWidth="2" />
      </svg>
    );
  }

  if (theme === 'forest') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#F9FCF8" stroke="#1F7A47" strokeWidth="3" />
        {/* Woodland Fox */}
        <path d="M19 20 L25 27 L18 30 Z" fill="#EA580C" />
        <path d="M45 20 L39 27 L46 30 Z" fill="#EA580C" />
        <circle cx="32" cy="34" r="13" fill="#EA580C" />
        <path d="M21 35 Q32 46 43 35 Q37 45 32 45 Q27 45 21 35 Z" fill="#FFF7ED" />
        <circle cx="27" cy="32" r="2" fill="#163020" />
        <circle cx="37" cy="32" r="2" fill="#163020" />
        <circle cx="32" cy="38" r="2.2" fill="#163020" />
      </svg>
    );
  }

  if (theme === 'ocean') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#10304C" stroke="#FBBF24" strokeWidth="3" />
        {/* Pirate Ship */}
        <path d="M16 39 L48 39 L43 49 L21 49 Z" fill="#92400E" stroke="#FDE68A" strokeWidth="1.5" />
        <line x1="32" y1="16" x2="32" y2="39" stroke="#FDE68A" strokeWidth="2.5" />
        <path d="M32 18 L46 28 L32 35 Z" fill="#F8FAFC" />
        <path d="M32 21 L21 29 L32 34 Z" fill="#CBD5E1" />
        <path d="M12 49 Q22 45 32 49 T52 49" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (theme === 'night') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#11121A" stroke="#E89B48" strokeWidth="3" />
        {/* Crescent moon */}
        <path d="M40 16 A9 9 0 1 0 49 27 A7 7 0 1 1 40 16 Z" fill="#E89B48" />
        {/* Cozy Wagon */}
        <path d="M15 39 L21 31 L39 31 L46 37 L49 39 L49 44 L15 44 Z" fill="#3B82F6" stroke="#EAD7B7" strokeWidth="1.5" />
        <circle cx="23" cy="45" r="4" fill="#1E293B" stroke="#EAD7B7" strokeWidth="1.5" />
        <circle cx="41" cy="45" r="4" fill="#1E293B" stroke="#EAD7B7" strokeWidth="1.5" />
      </svg>
    );
  }

  if (theme === 'princess') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#FFFBFD" stroke="#B8296B" strokeWidth="3" />
        {/* Royal Carriage & Crown */}
        <path
          d="M17 38 C17 26, 24 21, 32 21 C40 21, 47 26, 47 38 L44 43 L20 43 Z"
          fill="#8E2460"
          stroke="#D97706"
          strokeWidth="2"
        />
        <rect x="25" y="27" width="14" height="9" rx="3" fill="#FDF4F7" stroke="#D97706" strokeWidth="1.5" />
        {/* Tiny Crown on Roof */}
        <path d="M26 21 L27 15 L32 18 L37 15 L38 21 Z" fill="#F59E0B" />
        {/* Golden Carriage Wheels */}
        <circle cx="22" cy="45" r="5" fill="#FFFBFD" stroke="#D97706" strokeWidth="2.4" />
        <circle cx="42" cy="45" r="5" fill="#FFFBFD" stroke="#D97706" strokeWidth="2.4" />
        <circle cx="22" cy="45" r="1.5" fill="#B8296B" />
        <circle cx="42" cy="45" r="1.5" fill="#B8296B" />
      </svg>
    );
  }

  // Classic Atlas
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#FFFDF8" stroke="#C2592B" strokeWidth="3" />
      <circle cx="32" cy="32" r="20" fill="none" stroke="#17253B" strokeWidth="1.5" strokeDasharray="4 3" />
      <path d="M32 14 L38 32 L32 28 L26 32 Z" fill="#C2592B" />
      <path d="M32 50 L38 32 L32 36 L26 32 Z" fill="#17253B" />
      <circle cx="32" cy="32" r="3.5" fill="#F59E0B" />
    </svg>
  );
};

export function getVehicleDisplayLabel(
  theme: ThemeId,
  vehicleIcon?: VehicleIconConfig
): string {
  const type = vehicleIcon?.type || 'theme';
  switch (type) {
    case 'sports_car':
      return 'Sports Car';
    case 'pickup_truck':
      return 'Pickup Truck';
    case 'minivan':
      return 'Family Minivan';
    case 'jeep':
      return 'Adventure Jeep';
    case 'custom':
      return 'Custom Car';
    case 'theme':
    default:
      return THEMES[theme].vehicleLabel;
  }
}

export const TripVehicleIllustration: React.FC<{
  theme: ThemeId;
  vehicleIcon?: VehicleIconConfig;
  className?: string;
}> = ({ theme, vehicleIcon, className = 'w-11 h-11' }) => {
  const [customFailed, setCustomFailed] = useState(false);
  const type = vehicleIcon?.type || 'theme';
  const customUrl = vehicleIcon?.customImageUrl;

  useEffect(() => {
    setCustomFailed(false);
  }, [customUrl, type]);

  if (type === 'custom' && customUrl && !customFailed) {
    return (
      <div
        className={`${className} rounded-full overflow-hidden border-2 border-white shadow-md bg-white flex items-center justify-center`}
      >
        <img
          src={customUrl}
          alt="Custom trip vehicle"
          onError={() => setCustomFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (type === 'sports_car') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#1E293B" stroke="#FACC15" strokeWidth="3" />
        {/* Racing Stripe Road Hint */}
        <line x1="10" y1="45" x2="54" y2="45" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
        {/* Sleek Red Sports Car */}
        <path
          d="M11 39 L15 32 L24 25 L39 25 L48 31 L54 34 L53 40 L11 40 Z"
          fill="#EF4444"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Spoiler */}
        <path d="M12 31 L10 26 L16 28 Z" fill="#B91C1C" stroke="#FFFFFF" strokeWidth="1" />
        {/* Racing Stripe */}
        <rect x="19" y="34" width="28" height="2.4" rx="1.2" fill="#FACC15" />
        {/* Windshield */}
        <path d="M25 27 L37 27 L43 32 L22 32 Z" fill="#BAE6FD" stroke="#0F172A" strokeWidth="1.2" />
        {/* Wheels */}
        <circle cx="21" cy="41" r="5" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="21" cy="41" r="1.8" fill="#FACC15" />
        <circle cx="44" cy="41" r="5" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="44" cy="41" r="1.8" fill="#FACC15" />
      </svg>
    );
  }

  if (type === 'pickup_truck') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#1E3A5F" stroke="#F59E0B" strokeWidth="3" />
        <line x1="10" y1="45" x2="54" y2="45" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
        {/* Truck Bed + Cab */}
        <path
          d="M11 32 L27 32 L29 22 L43 22 L47 31 L54 33 L54 40 L11 40 Z"
          fill="#2563EB"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Bed Rim */}
        <rect x="11" y="30" width="16" height="3" rx="1" fill="#93C5FD" />
        {/* Cab Window */}
        <path d="M31 24 L41 24 L44 31 L30 31 Z" fill="#E0F2FE" stroke="#0F172A" strokeWidth="1.2" />
        {/* Chrome Bumper & Headlight */}
        <rect x="51" y="34" width="3" height="3" rx="1" fill="#FDE047" />
        {/* Wheels */}
        <circle cx="20" cy="41" r="5.3" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="20" cy="41" r="2" fill="#94A3B8" />
        <circle cx="45" cy="41" r="5.3" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="45" cy="41" r="2" fill="#94A3B8" />
      </svg>
    );
  }

  if (type === 'minivan') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#0F4C5C" stroke="#34D399" strokeWidth="3" />
        <line x1="10" y1="45" x2="54" y2="45" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
        {/* Roof Rack */}
        <line x1="18" y1="20" x2="40" y2="20" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
        {/* Minivan Body */}
        <path
          d="M12 39 L14 25 C15 22, 18 21, 22 21 L40 21 C44 21, 47 25, 50 30 L54 33 L53 40 L12 40 Z"
          fill="#10B981"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Side Windows */}
        <rect x="17" y="24" width="9" height="7" rx="1.5" fill="#ECFEFF" stroke="#0F172A" strokeWidth="1.1" />
        <rect x="28" y="24" width="8" height="7" rx="1.5" fill="#ECFEFF" stroke="#0F172A" strokeWidth="1.1" />
        <path d="M38 24 L43 24 L47 31 L38 31 Z" fill="#ECFEFF" stroke="#0F172A" strokeWidth="1.1" />
        {/* Wheels */}
        <circle cx="21" cy="41" r="4.8" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="21" cy="41" r="1.8" fill="#CBD5E1" />
        <circle cx="44" cy="41" r="4.8" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
        <circle cx="44" cy="41" r="1.8" fill="#CBD5E1" />
      </svg>
    );
  }

  if (type === 'jeep') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#283618" stroke="#FBBF24" strokeWidth="3" />
        <line x1="10" y1="46" x2="54" y2="46" stroke="#606C38" strokeWidth="2.5" strokeLinecap="round" />
        {/* Spare Tire on Back */}
        <rect x="9" y="27" width="4" height="11" rx="2" fill="#1E293B" stroke="#E2E8F0" strokeWidth="1.2" />
        {/* Boxy Off-Road Jeep Body */}
        <path
          d="M13 39 L14 23 L38 23 L42 30 L52 31 L52 39 Z"
          fill="#D97706"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Roll Bar & Windows */}
        <rect x="17" y="25" width="9" height="6.5" rx="1" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        <path d="M29 25 L37 25 L40 31.5 L29 31.5 Z" fill="#FEF3C7" stroke="#1E293B" strokeWidth="1.2" />
        {/* Wheel Arches & Big Chunky Tires */}
        <circle cx="21" cy="41" r="5.6" fill="#0F172A" stroke="#FDE68A" strokeWidth="2.2" />
        <circle cx="21" cy="41" r="2" fill="#D97706" />
        <circle cx="44" cy="41" r="5.6" fill="#0F172A" stroke="#FDE68A" strokeWidth="2.2" />
        <circle cx="44" cy="41" r="2" fill="#D97706" />
      </svg>
    );
  }

  return <ThemeVehicleIllustration theme={theme} className={className} />;
};


export const ThemeMascotCluster: React.FC<{
  theme: ThemeId;
  className?: string;
}> = ({ theme, className = 'h-8' }) => {
  if (theme === 'dino') {
    // Little Triceratops + Stegosaurus + Footprint trio
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          <path d="M6 25 C6 17 13 13 20 14 L26 10 L29 17 C31 19 31 24 27 25 Z" fill="#EA8C38" />
          <path d="M25 13 L31 11 L27 16 Z" fill="#FFFBEB" />
          <circle cx="24" cy="18" r="1.5" fill="#12241A" />
          <rect x="9" y="24" width="4" height="5" rx="1.5" fill="#C96F22" />
          <rect x="20" y="24" width="4" height="5" rx="1.5" fill="#C96F22" />
        </svg>
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          <path d="M8 25 C8 16 14 10 21 12 C26 14 28 20 27 25 Z" fill="#5BC0BE" />
          <path d="M12 13 L14 8 L17 12 M18 11 L21 7 L23 12 M24 14 L28 11 L27 16" fill="#F6B445" />
          <circle cx="23" cy="18" r="1.5" fill="#12241A" />
          <rect x="11" y="24" width="4" height="5" rx="1.5" fill="#3A9694" />
          <rect x="20" y="24" width="4" height="5" rx="1.5" fill="#3A9694" />
        </svg>
      </div>
    );
  }
  if (theme === 'space') {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          <circle cx="18" cy="18" r="7" fill="#FBBF24" />
          <ellipse cx="18" cy="18" rx="14" ry="4" fill="none" stroke="#38BDF8" strokeWidth="2.2" transform="rotate(-20 18 18)" />
        </svg>
        <svg viewBox="0 0 36 36" className="w-6 h-6">
          <path d="M18 4 L21 14 L31 17 L21 20 L18 30 L15 20 L5 17 L15 14 Z" fill="#FCD34D" />
        </svg>
      </div>
    );
  }
  if (theme === 'forest') {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Glowing Toadstool */}
          <rect x="15" y="18" width="6" height="11" rx="2" fill="#FEF3C7" />
          <path d="M7 19 C7 10 29 10 29 19 Z" fill="#D97706" />
          <circle cx="14" cy="15" r="2" fill="#FEF3C7" />
          <circle cx="22" cy="16" r="1.6" fill="#FEF3C7" />
        </svg>
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Little Pine */}
          <polygon points="18,5 8,18 28,18" fill="#1F7A47" />
          <polygon points="18,12 6,26 30,26" fill="#166534" />
          <rect x="15" y="26" width="6" height="5" fill="#78350F" />
        </svg>
      </div>
    );
  }
  if (theme === 'ocean') {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Friendly Whale */}
          <path d="M6 21 C6 13 15 10 24 14 C28 16 30 21 27 24 C21 27 10 26 6 21 Z" fill="#38BDF8" />
          <path d="M27 20 L33 15 L32 23 Z" fill="#0284C7" />
          <circle cx="13" cy="18" r="1.6" fill="#0A2239" />
        </svg>
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Treasure Chest */}
          <rect x="8" y="16" width="20" height="12" rx="2" fill="#B45309" stroke="#FBBF24" strokeWidth="2" />
          <path d="M8 16 C8 10 28 10 28 16 Z" fill="#D97706" stroke="#FBBF24" strokeWidth="2" />
          <rect x="16" y="15" width="4" height="5" rx="1" fill="#FDE047" />
        </svg>
      </div>
    );
  }
  if (theme === 'night') {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          <path d="M22 8 A8 8 0 1 0 29 20 A6 6 0 1 1 22 8 Z" fill="#E89B48" />
          <circle cx="11" cy="12" r="1.5" fill="#EAD7B7" />
          <circle cx="27" cy="26" r="1.5" fill="#EAD7B7" />
        </svg>
      </div>
    );
  }
  if (theme === 'princess') {
    return (
      <div className={`inline-flex items-center gap-1.5 ${className}`} aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Golden Crown */}
          <path
            d="M6 26 L8 13 L14 19 L18 10 L22 19 L28 13 L30 26 Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="21" r="2" fill="#B8296B" />
          <circle cx="12" cy="22" r="1.5" fill="#EC4899" />
          <circle cx="24" cy="22" r="1.5" fill="#EC4899" />
        </svg>
        <svg viewBox="0 0 36 36" className="w-7 h-7">
          {/* Castle Spire */}
          <rect x="10" y="16" width="16" height="14" rx="1.5" fill="#F8E5EE" stroke="#8E2460" strokeWidth="1.6" />
          <polygon points="9,16 18,6 27,16" fill="#B8296B" />
          <path d="M15 30 L15 23 C15 21 21 21 21 23 L21 30 Z" fill="#6D3B6E" />
          <line x1="18" y1="6" x2="18" y2="2" stroke="#D97706" strokeWidth="1.5" />
          <polygon points="18,2 24,4 18,6" fill="#F59E0B" />
        </svg>
      </div>
    );
  }
  return null;
};

export const ThemeArtworkCard: React.FC<{
  theme: ThemeId;
  className?: string;
  alt?: string;
}> = ({ theme, className = 'w-full h-40', alt }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const def = THEMES[theme];

  if (!def.artworkUrl || imgFailed) {
    return (
      <div
        className={`${className} ${def.surfaceMutedBg} flex flex-col items-center justify-center rounded-xl border ${def.borderColor} p-4 text-center`}
      >
        <ThemeVehicleIllustration theme={theme} className="w-16 h-16 mb-2" />
        <span className={`text-sm font-semibold ${def.textPrimary}`}>{def.name}</span>
      </div>
    );
  }

  return (
    <img
      src={def.artworkUrl}
      alt={alt || `${def.name} storybook illustration`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${className} object-cover rounded-xl`}
    />
  );
};

export const WaypointMarkerBadge: React.FC<{
  category: MarkerCategory;
  active?: boolean;
  passed?: boolean;
  label?: string;
}> = ({ category, active = false, passed = false, label }) => {
  const palette: Record<MarkerCategory, { bg: string; glyph: string }> = {
    start: { bg: '#17253B', glyph: '⚑' },
    dino: { bg: '#2E7D32', glyph: '🦕' },
    snack: { bg: '#D97706', glyph: '🥨' },
    scenic: { bg: '#0F766E', glyph: '⛰️' },
    fuel: { bg: '#475569', glyph: '⛽' },
    castle: { bg: '#7C3AED', glyph: '🏰' },
    rocket: { bg: '#2563EB', glyph: '🚀' },
    ocean: { bg: '#0284C7', glyph: '🐋' },
    destination: { bg: '#C2592B', glyph: '★' },
  };

  const style = palette[category] || palette.scenic;

  return (
    <div className="flex flex-col items-center select-none pointer-events-auto cursor-pointer group">
      <div
        className={`flex items-center justify-center rounded-full border-2 shadow-md transition-transform duration-150 group-hover:scale-110 ${
          active ? 'w-11 h-11 scale-110 border-amber-300' : 'w-9 h-9 border-white'
        } ${passed ? 'opacity-80' : ''}`}
        style={{ backgroundColor: style.bg }}
      >
        <span className="text-base leading-none text-white" aria-hidden="true">
          {style.glyph}
        </span>
      </div>
      {label && (
        <span className="mt-1 px-2 py-0.5 rounded bg-slate-900/90 text-white text-[11px] font-semibold whitespace-nowrap shadow-sm max-w-[140px] truncate">
          {label}
        </span>
      )}
    </div>
  );
};
