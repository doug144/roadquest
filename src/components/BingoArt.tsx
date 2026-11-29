import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import type { BingoImageKey, BingoItem } from '../types/trip';

export const BINGO_PICTURES: Array<{ key: BingoImageKey; title: string }> = [
  { key: 'yellow_car', title: 'Yellow Car' },
  { key: 'red_barn', title: 'Red Barn' },
  { key: 'ocean_waves', title: 'Ocean Waves' },
  { key: 'school_bus', title: 'School Bus' },
  { key: 'cow', title: 'Cow or Horse' },
  { key: 'bridge', title: 'Bridge Arch' },
  { key: 'camper_van', title: 'Camper Van' },
  { key: 'tall_tree', title: 'Tall Tree' },
  { key: 'license_plate', title: 'Out-of-State Plate' },
  { key: 'bird', title: 'Soaring Bird' },
  { key: 'train', title: 'Train Crossing' },
  { key: 'motorcycle', title: 'Motorcycle' },
  { key: 'wind_turbine', title: 'Wind Turbine' },
  { key: 'tunnel', title: 'Tunnel' },
  { key: 'dog', title: 'Dog in Window' },
  { key: 'water_tower', title: 'Water Tower' },
  { key: 'ice_cream', title: 'Ice Cream Sign' },
  { key: 'fire_truck', title: 'Fire Truck' },
  { key: 'airplane', title: 'Airplane' },
  { key: 'rainbow', title: 'Rainbow' },
  { key: 'tractor', title: 'Farm Tractor' },
  { key: 'sailboat', title: 'Sailboat' },
  { key: 'gas_pump', title: 'Gas Station' },
  { key: 'deer', title: 'Deer / Wildlife' },
  { key: 'donut', title: 'Donut Shop' },
  { key: 'restaurant', title: 'Restaurant' },
];

export function inferBingoImageKey(item: Pick<BingoItem, 'imageKey' | 'label' | 'category'>): BingoImageKey {
  if (item.imageKey) return item.imageKey;
  const text = item.label.toLowerCase();
  if (text.includes('water tower') || text.includes('watertower')) return 'water_tower';
  if (text.includes('yellow') || text.includes('car') || text.includes('taxi')) return 'yellow_car';
  if (text.includes('barn') || text.includes('farm') || text.includes('silo')) return 'red_barn';
  if (text.includes('ocean') || text.includes('wave') || text.includes('beach') || text.includes('sea')) return 'ocean_waves';
  if (text.includes('bus') || text.includes('school')) return 'school_bus';
  if (text.includes('cow') || text.includes('horse') || text.includes('cattle')) return 'cow';
  if (text.includes('bridge') || text.includes('overpass')) return 'bridge';
  if (text.includes('camper') || text.includes('rv') || text.includes('van')) return 'camper_van';
  if (text.includes('tree') || text.includes('pine') || text.includes('forest')) return 'tall_tree';
  if (text.includes('plate') || text.includes('state')) return 'license_plate';
  if (text.includes('bird') || text.includes('eagle') || text.includes('hawk')) return 'bird';
  if (text.includes('train') || text.includes('rail')) return 'train';
  if (text.includes('motor') || text.includes('bike')) return 'motorcycle';
  if (text.includes('wind') || text.includes('turbine')) return 'wind_turbine';
  if (text.includes('tunnel')) return 'tunnel';
  if (text.includes('dog') || text.includes('puppy') || text.includes('pet')) return 'dog';
  if (text.includes('ice cream') || text.includes('cone')) return 'ice_cream';
  if (text.includes('fire') || text.includes('truck') || text.includes('siren')) return 'fire_truck';
  if (text.includes('plane') || text.includes('jet') || text.includes('fly')) return 'airplane';
  if (text.includes('rainbow')) return 'rainbow';
  if (text.includes('tractor')) return 'tractor';
  if (text.includes('boat') || text.includes('sail') || text.includes('ship')) return 'sailboat';
  if (text.includes('gas') || text.includes('fuel') || text.includes('station')) return 'gas_pump';
  if (text.includes('deer') || text.includes('elk') || text.includes('wildlife')) return 'deer';
  if (text.includes('donut') || text.includes('coffee')) return 'donut';
  if (
    text.includes('restaurant') ||
    text.includes('diner') ||
    text.includes('cafe') ||
    text.includes('bistro') ||
    text.includes('burger') ||
    text.includes('pizza') ||
    text.includes('grill') ||
    text.includes('eatery')
  ) {
    return 'restaurant';
  }
  if (item.category === 'vehicle') return 'yellow_car';
  if (item.category === 'animals') return 'cow';
  if (item.category === 'nature') return 'tall_tree';
  if (item.category === 'road') return 'bridge';
  return 'ice_cream';
}

/**
 * Responsive auto-scaling caption that guarantees the full Bingo label fits
 * cleanly without ellipsis truncation across narrow cards and long custom titles.
 */
export const AutoScaleBingoLabel: React.FC<{
  text: string;
  maxFontSize?: number;
  minFontSize?: number;
  maxLines?: number;
  lineHeight?: number;
  align?: 'center' | 'left';
  className?: string;
}> = ({
  text,
  maxFontSize = 14,
  minFontSize = 7.5,
  maxLines = 2,
  lineHeight = 1.15,
  align = 'center',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [fontSize, setFontSize] = useState(maxFontSize);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const span = textRef.current;
    if (!container || !span) return;

    const fit = () => {
      const availW = container.clientWidth;
      if (availW <= 4) return;

      let chosen = maxFontSize;
      span.style.overflowWrap = 'normal';
      span.style.wordBreak = 'normal';

      for (let size = maxFontSize; size >= minFontSize; size -= 0.5) {
        span.style.fontSize = `${size}px`;
        span.style.lineHeight = `${lineHeight}`;
        const maxH = Math.ceil(size * lineHeight * maxLines + 1);
        const fitsWidth = span.scrollWidth <= availW + 1;
        const fitsHeight = span.getBoundingClientRect().height <= maxH + 0.5;
        if (fitsWidth && fitsHeight) {
          chosen = size;
          break;
        }
        chosen = size;
      }

      // If an extreme unbroken single word still overflows horizontally at minFontSize,
      // allow graceful breaking anywhere so characters never get clipped.
      span.style.fontSize = `${chosen}px`;
      if (span.scrollWidth > availW + 1) {
        span.style.overflowWrap = 'anywhere';
        for (let size = chosen; size >= minFontSize; size -= 0.5) {
          span.style.fontSize = `${size}px`;
          const maxH = Math.ceil(size * lineHeight * (maxLines + 1) + 1);
          if (span.getBoundingClientRect().height <= maxH + 0.5) {
            chosen = size;
            break;
          }
          chosen = size;
        }
      }

      setFontSize(chosen);
    };

    fit();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => fit());
      observer.observe(container);
      return () => observer.disconnect();
    }
    return undefined;
  }, [text, maxFontSize, minFontSize, maxLines, lineHeight]);

  return (
    <div
      ref={containerRef}
      className={`w-full flex items-center ${
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
      }`}
    >
      <span
        ref={textRef}
        style={{ fontSize: `${fontSize}px`, lineHeight }}
        className={`inline-block w-full whitespace-normal ${className}`}
      >
        {text}
      </span>
    </div>
  );
};

export const BingoPicture: React.FC<{
  imageKey: BingoImageKey;
  className?: string;
}> = ({ imageKey, className = 'w-full h-full' }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '') || 'bi';
  const id = (suffix: string) => `${uid}-${suffix}`;

  return (
    <svg
      viewBox="0 0 120 90"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {renderPictureScene(imageKey, id)}
    </svg>
  );
};

function renderPictureScene(
  imageKey: BingoImageKey,
  id: (suffix: string) => string
) {
  switch (imageKey) {
    case 'yellow_car':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ea8d8" />
              <stop offset="55%" stopColor="#b9dcf2" />
              <stop offset="100%" stopColor="#f3e6cf" />
            </linearGradient>
            <linearGradient id={id('road')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#525a67" />
              <stop offset="100%" stopColor="#323842" />
            </linearGradient>
            <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde068" />
              <stop offset="38%" stopColor="#ebb11d" />
              <stop offset="100%" stopColor="#b9780a" />
            </linearGradient>
            <linearGradient id={id('glass')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a7cbe8" />
              <stop offset="45%" stopColor="#354d66" />
              <stop offset="100%" stopColor="#1b2838" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 54 L24 38 L52 47 L85 36 L120 49 L120 58 L0 58 Z" fill="#899ea8" opacity="0.55" />
          <path d="M0 58 Q30 48 64 53 T120 50 L120 59 L0 59 Z" fill="#6f8959" />
          <rect y="58" width="120" height="32" fill={`url(#${id('road')})`} />
          <line x1="0" y1="58.5" x2="120" y2="58.5" stroke="#9aa3ad" strokeWidth="1.2" />
          <path d="M4 75 H22 M36 75 H54 M68 75 H86 M100 75 H116" stroke="#eab308" strokeWidth="1.8" strokeDasharray="0" opacity="0.85" />
          {/* Cast ground shadow */}
          <ellipse cx="60" cy="70" rx="44" ry="5.5" fill="#171b22" opacity="0.55" />
          {/* Rear & Front dark wheel wells */}
          <path d="M23 66 A10 10 0 0 1 43 66 Z" fill="#1f242c" />
          <path d="M77 66 A10 10 0 0 1 97 66 Z" fill="#1f242c" />
          {/* Car body */}
          <path
            d="M16 61 C16 54 19 50 26 48 L39 36 C44 32 51 31 67 31 C78 31 85 37 93 46 L106 49 C110 50 112 54 111 60 L108 64 L96 64 A10 10 0 0 0 77 64 L43 64 A10 10 0 0 0 24 64 L16 63 Z"
            fill={`url(#${id('body')})`}
            stroke="#784f07"
            strokeWidth="0.7"
          />
          {/* Specular body crease & side panel shading */}
          <path d="M24 51 C44 48 76 47 104 51" stroke="#fef3a7" strokeWidth="1" fill="none" opacity="0.75" />
          <path d="M43 59 H76 L74 63 H44 Z" fill="#9a6307" opacity="0.55" />
          {/* Cabin Glass */}
          <path d="M41 47 L47 36 C50 34 55 34 61 34 L61 47 Z" fill={`url(#${id('glass')})`} />
          <path d="M64 34 H71 C77 34 83 39 89 47 H64 Z" fill={`url(#${id('glass')})`} />
          <line x1="62.5" y1="34" x2="62.5" y2="47" stroke="#2d333d" strokeWidth="1.5" />
          {/* Side mirror & handle */}
          <ellipse cx="75" cy="46.5" rx="3" ry="1.8" fill="#ebb11d" stroke="#784f07" strokeWidth="0.6" />
          <rect x="65" y="51" width="5" height="1.5" rx="0.7" fill="#784f07" />
          {/* Headlight & Taillight */}
          <path d="M104 51 L110 52.5 C111 54.5 110 56 105 56 Z" fill="#fffbeb" stroke="#ca8a04" strokeWidth="0.5" />
          <path d="M16.5 52 L21 52 L20 56.5 L16 56 Z" fill="#dc2626" />
          {/* Alloy Wheels */}
          {[33.5, 86.5].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="64.5" r="8.2" fill="#1c2026" stroke="#0f1116" strokeWidth="0.8" />
              <circle cx={cx} cy="64.5" r="5.1" fill="#cfd6df" stroke="#64748b" strokeWidth="0.6" />
              <circle cx={cx} cy="64.5" r="3.8" fill="#475569" />
              <path d={`M${cx} 60.5 L${cx} 68.5 M${cx - 4} 64.5 L${cx + 4} 64.5 M${cx - 2.8} 61.7 L${cx + 2.8} 67.3 M${cx + 2.8} 61.7 L${cx - 2.8} 67.3`} stroke="#e2e8f0" strokeWidth="0.9" />
              <circle cx={cx} cy="64.5" r="1.3" fill="#94a3b8" />
            </g>
          ))}
        </>
      );

    case 'red_barn':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#72addc" />
              <stop offset="70%" stopColor="#cde5f5" />
              <stop offset="100%" stopColor="#f3ecd8" />
            </linearGradient>
            <linearGradient id={id('pasture')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#85a858" />
              <stop offset="100%" stopColor="#507234" />
            </linearGradient>
            <linearGradient id={id('silo')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="35%" stopColor="#e2e8f0" />
              <stop offset="75%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
            <linearGradient id={id('barnFront')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#b9382f" />
              <stop offset="100%" stopColor="#8e241d" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 54 Q28 45 60 50 T120 48 L120 58 L0 58 Z" fill="#6b8e55" opacity="0.65" />
          <rect y="56" width="120" height="34" fill={`url(#${id('pasture')})`} />
          {/* Silo behind right side */}
          <rect x="78" y="25" width="18" height="44" fill={`url(#${id('silo')})`} stroke="#475569" strokeWidth="0.6" />
          <path d="M78 25 C78 16 96 16 96 25 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="0.6" />
          <line x1="78" y1="35" x2="96" y2="35" stroke="#64748b" strokeWidth="0.5" />
          <line x1="78" y1="45" x2="96" y2="45" stroke="#64748b" strokeWidth="0.5" />
          <line x1="78" y1="55" x2="96" y2="55" stroke="#64748b" strokeWidth="0.5" />
          {/* Barn cast shadow */}
          <polygon points="22,72 86,72 95,77 28,77" fill="#2c421c" opacity="0.4" />
          {/* Barn Side Wall (perspective right) */}
          <polygon points="68,38 86,43 86,72 68,72" fill="#761c17" stroke="#53120e" strokeWidth="0.5" />
          <polygon points="48,18 68,38 86,43 66,25" fill="#475569" stroke="#334155" strokeWidth="0.6" />
          {/* Barn Front Wall */}
          <polygon points="24,38 32,26 48,18 64,26 70,38 70,72 24,72" fill={`url(#${id('barnFront')})`} stroke="#631611" strokeWidth="0.6" />
          {/* Vertical wood plank texture lines */}
          {[30, 36, 42, 48, 54, 60, 65].map((x) => (
            <line key={x} x1={x} y1="38" x2={x} y2="72" stroke="#741b15" strokeWidth="0.5" opacity="0.6" />
          ))}
          {/* Gambrel roof eaves trim */}
          <polyline
            points="21,40 31,25 48,17 65,25 73,40"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Cupola */}
          <rect x="45" y="12" width="6" height="6" fill="#991b1b" stroke="#f8fafc" strokeWidth="0.6" />
          <polygon points="44,12 48,8.5 52,12" fill="#475569" />
          {/* Hayloft window */}
          <rect x="42" y="29" width="12" height="10" fill="#3a0d0a" stroke="#f8fafc" strokeWidth="1.2" />
          <path d="M42 29 L54 39 M54 29 L42 39" stroke="#f8fafc" strokeWidth="0.8" />
          {/* Main Barn Doors */}
          <rect x="35" y="48" width="26" height="24" fill="#6b1a14" stroke="#f8fafc" strokeWidth="1.4" />
          <line x1="48" y1="48" x2="48" y2="72" stroke="#f8fafc" strokeWidth="1.2" />
          <path d="M35 48 L48 72 M48 48 L35 72 M48 48 L61 72 M61 48 L48 72" stroke="#f8fafc" strokeWidth="1.1" />
          {/* Split-rail wooden fence */}
          <path d="M2 71 H23 M2 77 H23 M87 71 H118 M87 77 H118" stroke="#d6c6a8" strokeWidth="1.5" />
          {[6, 15, 94, 104, 114].map((x) => (
            <rect key={x} x={x} y="67" width="2" height="14" fill="#b7a483" />
          ))}
        </>
      );

    case 'ocean_waves':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82b6" />
              <stop offset="55%" stopColor="#89c4e7" />
              <stop offset="100%" stopColor="#f5e6cb" />
            </linearGradient>
            <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#125582" />
              <stop offset="45%" stopColor="#0f749c" />
              <stop offset="100%" stopColor="#0a4a6b" />
            </linearGradient>
            <linearGradient id={id('crest')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ee7d8" />
              <stop offset="65%" stopColor="#0e7490" />
              <stop offset="100%" stopColor="#083344" />
            </linearGradient>
          </defs>
          <rect width="120" height="44" fill={`url(#${id('sky')})`} />
          {/* Sun glow & distant headland */}
          <circle cx="93" cy="21" r="10" fill="#fef3c7" opacity="0.45" />
          <circle cx="93" cy="21" r="6" fill="#fffbeb" opacity="0.85" />
          <path d="M0 44 L22 35 L42 40 L54 44 Z" fill="#4f6d82" opacity="0.7" />
          {/* Ocean body */}
          <rect y="44" width="120" height="46" fill={`url(#${id('sea')})`} />
          {/* Sun shimmer on horizon */}
          <path d="M84 46 H102 M86 49 H100 M88 52 H98" stroke="#fef3c7" strokeWidth="1" opacity="0.7" />
          {/* Rolling curling wave */}
          <path
            d="M0 64 Q18 56 35 61 C47 50 67 45 81 55 C72 55 68 62 76 68 C89 65 104 61 120 65 L120 90 L0 90 Z"
            fill={`url(#${id('crest')})`}
          />
          {/* Translucent sunlit wave face */}
          <path
            d="M42 58 C53 50 67 49 76 54 C67 54 64 60 67 66 C56 67 46 64 42 58 Z"
            fill="#5eead4"
            opacity="0.42"
          />
          {/* Seafoam curling lip & spray */}
          <path
            d="M36 60 C46 50 64 45 78 52 C82 54 81 58 76 58 C72 58 70 55 73 53"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="82" cy="54" r="1.4" fill="#ffffff" opacity="0.9" />
          <circle cx="85" cy="57" r="1.1" fill="#ffffff" opacity="0.8" />
          <circle cx="79" cy="59" r="1.3" fill="#ffffff" opacity="0.85" />
          {/* Foreground shore foam wash */}
          <path d="M0 78 Q30 70 62 77 T120 75 L120 90 L0 90 Z" fill="#155e75" />
          <path d="M0 78 Q30 70 62 77 T120 75" fill="none" stroke="#e0f2fe" strokeWidth="2.2" opacity="0.9" />
          <path d="M0 86 Q35 81 74 86 T120 84" fill="none" stroke="#bae6fd" strokeWidth="1.4" opacity="0.6" />
        </>
      );

    case 'school_bus':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7db6e2" />
              <stop offset="100%" stopColor="#dcebf7" />
            </linearGradient>
            <linearGradient id={id('bus')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <rect width="120" height="60" fill={`url(#${id('sky')})`} />
          {/* Background neighborhood foliage */}
          <path d="M0 44 Q18 30 38 42 T82 39 T120 42 L120 60 L0 60 Z" fill="#5e8750" />
          <rect y="60" width="120" height="30" fill="#47505c" />
          <line x1="0" y1="60" x2="120" y2="60" stroke="#9ca3af" strokeWidth="1" />
          <ellipse cx="60" cy="72" rx="49" ry="5" fill="#181c22" opacity="0.5" />
          {/* Bus body */}
          <path
            d="M12 31 C12 27 15 25 20 25 H85 C89 25 92 28 94 37 L96 44 L106 46 C109 47 110 50 110 55 V66 H12 Z"
            fill={`url(#${id('bus')})`}
            stroke="#78350f"
            strokeWidth="0.7"
          />
          {/* Roof cap & amber strobe */}
          <path d="M18 25 H84" stroke="#fef3c7" strokeWidth="1.8" />
          <rect x="48" y="22.5" width="5" height="2.5" rx="1" fill="#fbbf24" stroke="#92400e" strokeWidth="0.5" />
          {/* Front Windshield & Side Windows */}
          <polygon points="88,28 94,43 86,43 86,28" fill="#334155" />
          {[17, 29, 41, 53, 65, 76].map((x) => (
            <g key={x}>
              <rect x={x} y="30" width="9.5" height="12" rx="1.2" fill="#2c3e50" stroke="#78350f" strokeWidth="0.5" />
              <line x1={x} y1="36" x2={x + 9.5} y2="36" stroke="#1e293b" strokeWidth="0.8" />
              <line x1={x + 1.5} y1="31.5" x2={x + 5} y2="34.5" stroke="#93c5fd" strokeWidth="0.8" opacity="0.55" />
            </g>
          ))}
          {/* Rub rails */}
          <rect x="12" y="45" width="83" height="2" fill="#1e293b" />
          <rect x="12" y="55" width="83" height="1.5" fill="#1e293b" />
          {/* Stop sign arm */}
          <polygon points="78,44 82,44 84,47 84,51 82,54 78,54 76,51 76,47" fill="#dc2626" stroke="#ffffff" strokeWidth="0.7" />
          {/* Grille & Headlight & Bumper */}
          <rect x="106" y="49" width="4" height="8" rx="0.8" fill="#cbd5e1" />
          <circle cx="107" cy="59" r="2.1" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.5" />
          <rect x="10" y="64" width="102" height="4" rx="1.2" fill="#1e293b" />
          {/* Wheels */}
          {[32, 85].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="67" r="8" fill="#181b20" />
              <circle cx={cx} cy="67" r="4.4" fill="#cbd5e1" />
              <circle cx={cx} cy="67" r="2" fill="#475569" />
            </g>
          ))}
        </>
      );

    case 'cow':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77b1df" />
              <stop offset="100%" stopColor="#e5f1fa" />
            </linearGradient>
            <linearGradient id={id('field')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#85ad55" />
              <stop offset="100%" stopColor="#4f7332" />
            </linearGradient>
            <linearGradient id={id('coat')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#f1ede4" />
              <stop offset="100%" stopColor="#cfc8bc" />
            </linearGradient>
          </defs>
          <rect width="120" height="52" fill={`url(#${id('sky')})`} />
          <path d="M0 50 Q40 40 78 46 T120 44 L120 54 L0 54 Z" fill="#779658" />
          <rect y="52" width="120" height="38" fill={`url(#${id('field')})`} />
          {/* Split-rail pasture fence */}
          <path d="M0 56 H120 M0 62 H120" stroke="#9b7b56" strokeWidth="1.4" opacity="0.8" />
          {[10, 38, 68, 98].map((x) => (
            <rect key={x} x={x} y="52" width="2.2" height="14" fill="#7c5f40" opacity="0.8" />
          ))}
          {/* Cow shadow */}
          <ellipse cx="62" cy="76" rx="31" ry="4.5" fill="#2b421c" opacity="0.45" />
          {/* Far legs */}
          <path d="M48 56 L47 74 L51 74 L52 57 Z" fill="#c2bbb0" />
          <path d="M77 56 L79 74 L83 74 L81 56 Z" fill="#c2bbb0" />
          {/* Tail */}
          <path d="M89 40 C95 44 94 56 92 61" fill="none" stroke="#ded7cb" strokeWidth="1.8" />
          <ellipse cx="92" cy="63" rx="2.2" ry="3.4" fill="#27272a" />
          {/* Torso */}
          <path
            d="M36 42 C41 34 55 34 69 35 C81 36 89 35 90 42 C91 51 87 60 80 61 C69 62 56 62 43 60 C35 58 32 49 36 42 Z"
            fill={`url(#${id('coat')})`}
            stroke="#57534e"
            strokeWidth="0.6"
          />
          {/* Near legs */}
          <path d="M40 53 L39 76 L43.5 76 L45.5 55 Z" fill={`url(#${id('coat')})`} stroke="#57534e" strokeWidth="0.5" />
          <path d="M71 54 L73 76 L77.5 76 L77 53 Z" fill={`url(#${id('coat')})`} stroke="#57534e" strokeWidth="0.5" />
          {/* Hooves */}
          <rect x="38.8" y="74" width="5" height="2.4" rx="0.6" fill="#292524" />
          <rect x="72.8" y="74" width="5" height="2.4" rx="0.6" fill="#292524" />
          {/* Organic Holstein black coat patches */}
          <path d="M48 35 C56 35 61 40 59 46 C56 51 48 50 45 45 C43 41 45 36 48 35 Z" fill="#1c1917" />
          <path d="M68 41 C75 39 83 43 81 50 C78 55 71 53 68 48 Z" fill="#1c1917" />
          <path d="M36 46 C40 46 42 52 38 55 C35 54 34 49 36 46 Z" fill="#1c1917" />
          {/* Udder */}
          <path d="M63 60 C63 64 71 64 71 60 Z" fill="#f3c5c0" />
          {/* Neck & Head */}
          <path d="M38 38 C32 34 25 35 20 42 C18 46 21 51 27 51 C33 50 38 46 41 42 Z" fill={`url(#${id('coat')})`} stroke="#57534e" strokeWidth="0.6" />
          {/* Black eye patch & ear */}
          <path d="M26 36 C31 35 34 39 32 43 C29 44 26 41 26 36 Z" fill="#1c1917" />
          <ellipse cx="35" cy="36" rx="4.2" ry="1.8" transform="rotate(-18 35 36)" fill="#292524" />
          {/* Horns */}
          <path d="M31 35 C30 31 32 29 35 29 C33 31 33 33 33 35 Z" fill="#e7dec8" stroke="#78716c" strokeWidth="0.4" />
          {/* Pink muzzle & nostril */}
          <ellipse cx="22.5" cy="47.5" rx="4.6" ry="3.2" transform="rotate(-15 22.5 47.5)" fill="#e8aba6" stroke="#b47b76" strokeWidth="0.5" />
          <circle cx="21" cy="47" r="0.8" fill="#6b3d3a" />
          <circle cx="24" cy="48" r="0.8" fill="#6b3d3a" />
          <circle cx="28.5" cy="39.5" r="1.2" fill="#0c0a09" />
          <circle cx="28.8" cy="39.2" r="0.4" fill="#ffffff" />
        </>
      );

    case 'bridge':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6597c6" />
              <stop offset="58%" stopColor="#f2c49b" />
              <stop offset="100%" stopColor="#f9dfbe" />
            </linearGradient>
            <linearGradient id={id('water')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#35688f" />
              <stop offset="50%" stopColor="#265070" />
              <stop offset="100%" stopColor="#16354d" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          {/* Distant coastal hills */}
          <path d="M0 58 L0 42 Q26 32 54 44 T106 39 L120 45 L120 58 Z" fill="#5e7285" />
          <rect y="58" width="120" height="32" fill={`url(#${id('water')})`} />
          {/* Tower reflections in water */}
          <rect x="28" y="61" width="5" height="25" fill="#9a3a2e" opacity="0.25" />
          <rect x="86" y="61" width="5" height="25" fill="#9a3a2e" opacity="0.25" />
          {/* Suspension Cables (behind & main) */}
          <path d="M0 44 Q15 51 30.5 18 Q60 56 88.5 18 Q104 51 120 44" fill="none" stroke="#b93e2e" strokeWidth="1.5" />
          {/* Vertical suspender ropes */}
          {[10, 16, 22, 38, 44, 50, 56, 62, 68, 74, 80, 96, 102, 108].map((x) => {
            const dist = x < 30.5 ? (30.5 - x) / 30.5 : x > 88.5 ? (x - 88.5) / 31.5 : Math.abs(x - 59.5) / 29;
            const topY = x < 30.5 || x > 88.5 ? 20 + (1 - dist) * 23 : 53 - dist * dist * 33;
            return (
              <line
                key={x}
                x1={x}
                y1={Math.max(20, Math.min(54, topY))}
                x2={x}
                y2="56"
                stroke="#d6695a"
                strokeWidth="0.6"
                opacity="0.85"
              />
            );
          })}
          {/* Left & Right Steel Towers */}
          {[28, 86].map((tx) => (
            <g key={tx}>
              <rect x={tx} y="16" width="5.2" height="47" fill="#c2412d" stroke="#7c2216" strokeWidth="0.5" />
              <rect x={tx + 1.2} y="16" width="1.2" height="47" fill="#e56b58" opacity="0.65" />
              <line x1={tx} y1="24" x2={tx + 5.2} y2="24" stroke="#7c2216" strokeWidth="1.3" />
              <line x1={tx} y1="36" x2={tx + 5.2} y2="36" stroke="#7c2216" strokeWidth="1.3" />
              <line x1={tx} y1="47" x2={tx + 5.2} y2="47" stroke="#7c2216" strokeWidth="1.3" />
              <rect x={tx - 1} y="60" width="7.2" height="5" fill="#94a3b8" />
            </g>
          ))}
          {/* Bridge Roadway Deck */}
          <rect x="0" y="54" width="120" height="4.2" fill="#9a3122" stroke="#5f180f" strokeWidth="0.5" />
          <line x1="0" y1="54.6" x2="120" y2="54.6" stroke="#fed7aa" strokeWidth="0.6" opacity="0.7" />
          {/* Water ripples */}
          <path d="M12 68 H26 M48 73 H70 M90 67 H106 M22 80 H46 M68 82 H94" stroke="#93c5fd" strokeWidth="0.9" opacity="0.45" />
        </>
      );

    case 'camper_van':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#355d87" />
              <stop offset="58%" stopColor="#e7a67c" />
              <stop offset="100%" stopColor="#f8dbb4" />
            </linearGradient>
            <linearGradient id={id('vanLow')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2f857b" />
              <stop offset="100%" stopColor="#1b544d" />
            </linearGradient>
          </defs>
          <rect width="120" height="62" fill={`url(#${id('sky')})`} />
          {/* Pine ridge silhouette */}
          <path d="M0 62 L0 44 L12 32 L21 44 L31 29 L41 44 L54 38 L66 47 L84 35 L98 46 L112 32 L120 42 L120 62 Z" fill="#2c443c" />
          <rect y="62" width="120" height="28" fill="#5b574d" />
          <ellipse cx="60" cy="72" rx="45" ry="5" fill="#1c1917" opacity="0.45" />
          {/* Pop-top canvas sleeper */}
          <polygon points="30,30 74,21 74,32 28,32" fill="#e5dec9" stroke="#8c836e" strokeWidth="0.6" />
          <polygon points="40,29 52,27 52,31 40,31" fill="#52525b" />
          <path d="M26 30 L76 20" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
          {/* Van Upper Cream Body */}
          <path d="M21 48 L24 33 C25 31 27 30 30 30 H83 C88 30 92 34 96 47 L98 51 H21 Z" fill="#f7f2e3" stroke="#64748b" strokeWidth="0.6" />
          {/* Van Lower Teal Body */}
          <path d="M19 48 H99 C101 51 101 60 99 66 H19 C17 60 17 52 19 48 Z" fill={`url(#${id('vanLow')})`} stroke="#133d38" strokeWidth="0.6" />
          {/* Beltline chrome trim */}
          <line x1="19" y1="48.5" x2="99" y2="48.5" stroke="#cbd5e1" strokeWidth="1.2" />
          {/* Warm lit camper windows */}
          <rect x="27" y="34" width="17" height="11" rx="1.5" fill="#fde68a" opacity="0.9" stroke="#334155" strokeWidth="0.7" />
          <rect x="48" y="34" width="17" height="11" rx="1.5" fill="#fcd34d" opacity="0.85" stroke="#334155" strokeWidth="0.7" />
          <polygon points="69,34 83,34 89,45 69,45" fill="#475569" stroke="#334155" strokeWidth="0.7" />
          {/* Side Awning rolled */}
          <rect x="27" y="31" width="44" height="2.6" rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.4" />
          {/* Headlight & Bumper */}
          <circle cx="96" cy="56" r="2.8" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.6" />
          <rect x="16" y="64" width="86" height="3.8" rx="1.2" fill="#cbd5e1" />
          {/* Spare tire emblem front / Wheels */}
          {[33, 82].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="67" r="7.5" fill="#18181b" />
              <circle cx={cx} cy="67" r="4.4" fill="#f1f5f9" stroke="#64748b" strokeWidth="0.6" />
              <circle cx={cx} cy="67" r="2.3" fill="#cbd5e1" />
            </g>
          ))}
        </>
      );

    case 'tall_tree':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#659ec7" />
              <stop offset="65%" stopColor="#bfdcf0" />
              <stop offset="100%" stopColor="#ecf3e8" />
            </linearGradient>
            <linearGradient id={id('bark')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#4c2c1b" />
              <stop offset="45%" stopColor="#7a492e" />
              <stop offset="100%" stopColor="#3b2013" />
            </linearGradient>
          </defs>
          <rect width="120" height="90" fill={`url(#${id('sky')})`} />
          {/* Misty forest ridge */}
          <path d="M0 78 L0 56 L15 44 L25 56 L38 40 L52 55 L74 42 L88 56 L102 41 L120 55 L120 78 Z" fill="#6b8f74" opacity="0.45" />
          <rect y="74" width="120" height="16" fill="#41633c" />
          {/* Sequoia / Ponderosa Trunk */}
          <path d="M55 24 L53 82 L67 82 L65 24 Z" fill={`url(#${id('bark')})`} />
          <path d="M58 45 V81 M61 36 V81 M63 55 V81" stroke="#351b0e" strokeWidth="0.7" opacity="0.6" />
          {/* Multi-tiered shaded conifer boughs */}
          <polygon points="60,7 48,22 72,22" fill="#234d32" />
          <polygon points="60,14 40,34 80,34" fill="#1e442c" />
          <polygon points="60,23 32,48 88,48" fill="#1b3d27" />
          <polygon points="60,35 25,63 95,63" fill="#163521" />
          {/* Sunlit foliage highlights on left crown edges */}
          <polygon points="60,7 48,22 59,20" fill="#467a4e" opacity="0.75" />
          <polygon points="60,14 40,34 57,30" fill="#467a4e" opacity="0.7" />
          <polygon points="60,23 32,48 56,42" fill="#467a4e" opacity="0.65" />
          <polygon points="60,35 25,63 55,56" fill="#3b6e44" opacity="0.6" />
          {/* Foreground ferns */}
          <path d="M12 86 Q20 74 28 84 M92 86 Q102 75 112 85" fill="none" stroke="#2d5228" strokeWidth="1.6" />
        </>
      );

    case 'license_plate':
      return (
        <>
          <defs>
            <linearGradient id={id('bg')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id={id('plate')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fdf8ef" />
              <stop offset="55%" stopColor="#f3e6cf" />
              <stop offset="100%" stopColor="#f5c998" />
            </linearGradient>
          </defs>
          <rect width="120" height="90" fill={`url(#${id('bg')})`} />
          {/* Chrome bumper backdrop */}
          <rect x="0" y="6" width="120" height="78" fill="#475569" opacity="0.25" />
          {/* Plate shadow */}
          <rect x="13" y="19" width="96" height="54" rx="5" fill="#0f172a" opacity="0.55" />
          {/* Aluminum Plate */}
          <rect x="12" y="17" width="96" height="54" rx="5" fill={`url(#${id('plate')})`} stroke="#cbd5e1" strokeWidth="1.4" />
          <rect x="15" y="20" width="90" height="48" rx="3.2" fill="none" stroke="#1e3a8a" strokeWidth="1.2" />
          {/* Top State Horizon Graphic */}
          <path d="M16 41 L32 30 L47 38 L66 28 L87 38 L104 31 L104 42 L16 42 Z" fill="#93c5fd" opacity="0.55" />
          <path d="M16 42 L34 33 L52 40 L74 31 L95 40 L104 36 L104 44 L16 44 Z" fill="#64748b" opacity="0.35" />
          {/* Mounting bolt slots */}
          {[28, 92].map((cx) => (
            <g key={cx}>
              <rect x={cx - 3.5} y="22.5" width="7" height="3.2" rx="1.6" fill="#475569" />
              <circle cx={cx} cy="24.1" r="1.3" fill="#cbd5e1" />
              <rect x={cx - 3.5} y="62.5" width="7" height="3.2" rx="1.6" fill="#475569" />
              <circle cx={cx} cy="64.1" r="1.3" fill="#cbd5e1" />
            </g>
          ))}
          {/* Corner registration sticker */}
          <rect x="82" y="22.5" width="14" height="6" rx="1" fill="#f59e0b" />
          <text x="89" y="27" textAnchor="middle" fontSize="4.2" fontWeight="bold" fill="#0f172a" fontFamily="monospace">
            2026
          </text>
          {/* Header & Embossed Plate Number */}
          <text x="60" y="28" textAnchor="middle" fontSize="5.8" fontWeight="bold" fill="#9a3412" fontFamily="sans-serif" letterSpacing="1.2">
            ADVENTURE
          </text>
          <text x="60.8" y="54.8" textAnchor="middle" fontSize="20.5" fontWeight="900" fill="#94a3b8" fontFamily="monospace" opacity="0.7">
            USA·50
          </text>
          <text x="60" y="54" textAnchor="middle" fontSize="20.5" fontWeight="900" fill="#1e3a8a" fontFamily="monospace">
            USA·50
          </text>
          <text x="60" y="65" textAnchor="middle" fontSize="4.8" fontWeight="bold" fill="#334155" fontFamily="sans-serif" letterSpacing="1">
            SCENIC ROUTE
          </text>
        </>
      );

    case 'bird':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4a89bd" />
              <stop offset="60%" stopColor="#a7d2ec" />
              <stop offset="100%" stopColor="#eef5f8" />
            </linearGradient>
            <linearGradient id={id('wing')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4c3324" />
              <stop offset="65%" stopColor="#754f38" />
              <stop offset="100%" stopColor="#2e1d13" />
            </linearGradient>
          </defs>
          <rect width="120" height="90" fill={`url(#${id('sky')})`} />
          {/* Soft cumulus cloud layer */}
          <path d="M0 72 Q22 60 44 69 T92 64 T120 71 L120 90 L0 90 Z" fill="#ffffff" opacity="0.65" />
          <path d="M0 82 L24 72 L52 80 L84 69 L120 82 L120 90 L0 90 Z" fill="#89a1b5" opacity="0.45" />
          {/* Hawk / Eagle Wings spread in glide */}
          <path
            d="M57 44 C46 31 28 21 10 18 C16 25 22 30 30 33 C21 33 17 34 15 36 C25 38 35 42 46 47 Z"
            fill={`url(#${id('wing')})`}
          />
          <path
            d="M64 43 C77 27 95 16 112 13 C107 20 100 26 91 30 C100 29 104 31 106 33 C95 36 82 40 70 46 Z"
            fill={`url(#${id('wing')})`}
          />
          {/* Wing feather highlights */}
          <path d="M22 25 L48 41 M26 30 L47 43 M98 20 L70 39 M94 26 L70 42" stroke="#b99375" strokeWidth="0.7" opacity="0.65" />
          {/* Fanned rufous tail feathers */}
          <path d="M51 54 L36 69 C45 73 56 72 64 66 L58 53 Z" fill="#9c422c" stroke="#572013" strokeWidth="0.5" />
          {/* Body & Cream Breast */}
          <ellipse cx="60" cy="48" rx="9.5" ry="13" transform="rotate(28 60 48)" fill="#5d3c28" />
          <ellipse cx="59" cy="49" rx="6.2" ry="9" transform="rotate(28 59 49)" fill="#e7d9c6" opacity="0.85" />
          {/* Head & Hooked Beak */}
          <circle cx="67" cy="36" r="5.5" fill="#4c3324" />
          <path d="M71 34.5 C75 34.5 77 36.5 76 39 C74.5 37.5 73 37.5 71 37.5 Z" fill="#eab308" />
          <circle cx="69" cy="35.3" r="1" fill="#0f172a" />
          <circle cx="69.3" cy="35" r="0.3" fill="#ffffff" />
        </>
      );

    case 'train':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ea5d1" />
              <stop offset="100%" stopColor="#dfeef8" />
            </linearGradient>
            <linearGradient id={id('loco')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="65%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#450a0a" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 55 L34 39 L64 49 L95 37 L120 48 L120 58 L0 58 Z" fill="#7d9478" opacity="0.65" />
          <rect y="58" width="120" height="32" fill="#8d8274" />
          {/* Gravel track ballast & wooden sleepers */}
          <polygon points="0,78 120,62 120,76 0,88" fill="#635a50" />
          {[12, 26, 40, 54, 68, 82, 96, 110].map((x) => (
            <line key={x} x1={x} y1={84 - x * 0.14} x2={x + 4} y2={76 - x * 0.14} stroke="#3e3328" strokeWidth="2.4" />
          ))}
          <line x1="0" y1="81" x2="120" y2="65" stroke="#cbd5e1" strokeWidth="1.5" />
          <line x1="0" y1="75" x2="120" y2="61" stroke="#94a3b8" strokeWidth="1.1" />
          {/* Trailing freight boxcar */}
          <rect x="6" y="34" width="32" height="27" fill="#334155" stroke="#1e293b" strokeWidth="0.7" />
          <line x1="16" y1="34" x2="16" y2="61" stroke="#475569" strokeWidth="1" />
          <line x1="27" y1="34" x2="27" y2="61" stroke="#475569" strokeWidth="1" />
          {/* Diesel Locomotive */}
          <path d="M40 28 H82 L88 38 H98 L100 58 H40 Z" fill={`url(#${id('loco')})`} stroke="#450a0a" strokeWidth="0.7" />
          {/* Yellow safety stripe */}
          <rect x="40" y="45" width="59" height="4" fill="#facc15" />
          <polygon points="88,45 99,45 100,56 88,56" fill="#facc15" />
          <path d="M90 46 L94 55 M95 46 L99 55" stroke="#18181b" strokeWidth="1.8" />
          {/* Cab windshields & side window */}
          <polygon points="75,30 81,30 85,37 75,37" fill="#1e293b" />
          <rect x="64" y="31" width="8" height="6" fill="#334155" />
          {/* Engine radiator grilles & handrail */}
          <rect x="44" y="31" width="16" height="5" fill="#7f1d1d" stroke="#450a0a" strokeWidth="0.5" />
          <line x1="40" y1="54" x2="96" y2="54" stroke="#e2e8f0" strokeWidth="0.8" />
          {/* Headlights & Bogies */}
          <circle cx="94" cy="39" r="2.3" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.6" />
          <circle cx="96" cy="40" r="5" fill="#fef08a" opacity="0.25" />
          {[49, 59, 77, 87].map((cx) => (
            <circle key={cx} cx={cx} cy="62" r="4.8" fill="#1f2937" stroke="#94a3b8" strokeWidth="0.8" />
          ))}
        </>
      );

    case 'motorcycle':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4e79a7" />
              <stop offset="55%" stopColor="#eb9b6e" />
              <stop offset="100%" stopColor="#fde0b6" />
            </linearGradient>
            <linearGradient id={id('tank')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          {/* Desert mesas */}
          <path d="M0 58 L0 46 L16 46 L21 37 L38 37 L44 48 L74 48 L80 40 L98 40 L104 49 L120 49 L120 58 Z" fill="#9c6b53" opacity="0.7" />
          <rect y="58" width="120" height="32" fill="#4b4b52" />
          <line x1="0" y1="58" x2="120" y2="58" stroke="#c2a383" strokeWidth="1" />
          <ellipse cx="60" cy="74" rx="38" ry="4.5" fill="#18181b" opacity="0.5" />
          {/* Wheels with brake rotors */}
          {[31, 88].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="62" r="11.5" fill="#18181b" />
              <circle cx={cx} cy="62" r="7.4" fill="none" stroke="#94a3b8" strokeWidth="1.2" />
              <circle cx={cx} cy="62" r="4.5" fill="#cbd5e1" opacity="0.4" />
              <line x1={cx - 7} y1="62" x2={cx + 7} y2="62" stroke="#cbd5e1" strokeWidth="0.6" />
              <line x1={cx} y1="55" x2={cx} y2="69" stroke="#cbd5e1" strokeWidth="0.6" />
              <circle cx={cx} cy="62" r="2" fill="#475569" />
            </g>
          ))}
          {/* Frame, V-twin engine & chrome exhaust */}
          <rect x="49" y="45" width="18" height="14" rx="2" fill="#64748b" stroke="#334155" strokeWidth="0.6" />
          <rect x="52" y="47" width="12" height="9" fill="#cbd5e1" />
          <path d="M56 57 L40 62 H24" fill="none" stroke="#e2e8f0" strokeWidth="3.2" strokeLinecap="round" />
          {/* Rear & Front forks */}
          <line x1="76" y1="28" x2="88" y2="62" stroke="#cbd5e1" strokeWidth="2.8" strokeLinecap="round" />
          {/* Saddle & sculpted fuel tank */}
          <path d="M31 45 C36 42 44 43 49 44 L51 48 L33 48 Z" fill="#1c1917" />
          <path d="M48 43 C52 35 67 34 74 41 L69 47 L49 46 Z" fill={`url(#${id('tank')})`} stroke="#7f1d1d" strokeWidth="0.6" />
          <path d="M54 38 C59 36 65 36 69 39" stroke="#fecaca" strokeWidth="1" fill="none" opacity="0.7" />
          {/* Clear touring windshield, handlebars & headlight */}
          <path d="M76 34 C79 25 83 22 86 24 L82 36 Z" fill="#bae6fd" opacity="0.55" stroke="#e2e8f0" strokeWidth="0.8" />
          <circle cx="84" cy="38" r="3.4" fill="#fef08a" stroke="#64748b" strokeWidth="0.8" />
          <path d="M26 48 Q34 43 42 49" fill="none" stroke="#b91c1c" strokeWidth="2.5" />
        </>
      );

    case 'wind_turbine':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f93ca" />
              <stop offset="62%" stopColor="#b0dbf2" />
              <stop offset="100%" stopColor="#eff6ea" />
            </linearGradient>
            <linearGradient id={id('hills')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#84a955" />
              <stop offset="100%" stopColor="#4d7033" />
            </linearGradient>
            <linearGradient id={id('mast')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          <rect width="120" height="65" fill={`url(#${id('sky')})`} />
          <path d="M0 64 Q36 52 74 60 T120 55 L120 90 L0 90 Z" fill={`url(#${id('hills')})`} />
          {/* Distant turbine for scale */}
          <g opacity="0.72">
            <path d="M93 38 L91.8 63 H94.2 Z" fill="#e2e8f0" />
            <circle cx="93" cy="38" r="1.4" fill="#f8fafc" />
            <path d="M93 38 L93 24 M93 38 L104 44 M93 38 L82 44" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
          </g>
          {/* Main foreground tapered tower */}
          <path d="M51 31 L48 76 H56 L53.5 31 Z" fill={`url(#${id('mast')})`} stroke="#94a3b8" strokeWidth="0.4" />
          {/* Tower base shadow */}
          <ellipse cx="52" cy="76.5" rx="7" ry="1.8" fill="#2d421d" opacity="0.4" />
          {/* Aerodynamic Nacelle */}
          <rect x="49" y="28.5" width="11" height="4.8" rx="2.4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.5" />
          {/* Sculpted 3 Rotor Blades */}
          <path d="M51 31 C49.5 22 50 11 52 4 C53.2 12 53.5 22 52.5 31 Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.4" />
          <path d="M51 31 C41 37 31 44 25 49 C34 45 43 39 51.5 32.5 Z" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="0.4" />
          <path d="M52.5 31 C61 36 69 44 75 50 C68 42 60 35 52.8 30.5 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.4" />
          <circle cx="51.8" cy="31" r="2.5" fill="#f8fafc" stroke="#64748b" strokeWidth="0.5" />
        </>
      );

    case 'tunnel':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ea5d1" />
              <stop offset="100%" stopColor="#d9ebf7" />
            </linearGradient>
            <linearGradient id={id('rock')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#78716c" />
              <stop offset="50%" stopColor="#57534e" />
              <stop offset="100%" stopColor="#44403c" />
            </linearGradient>
            <linearGradient id={id('bore')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090a0f" />
              <stop offset="100%" stopColor="#1e222a" />
            </linearGradient>
          </defs>
          <rect width="120" height="45" fill={`url(#${id('sky')})`} />
          {/* Mountain ridge & pine silhouette */}
          <path d="M0 78 L0 36 L18 22 L42 15 L64 13 L89 19 L109 29 L120 38 L120 78 Z" fill={`url(#${id('rock')})`} />
          <path d="M18 22 L42 15 L48 34 L25 36 Z" fill="#8c847d" opacity="0.45" />
          {/* Stone retaining walls */}
          <path d="M0 50 L24 44 L24 78 L0 78 Z" fill="#57534e" opacity="0.8" />
          <path d="M96 44 L120 50 L120 78 L96 78 Z" fill="#44403c" opacity="0.85" />
          {/* Stone masonry portal arch */}
          <path d="M29 76 V50 C29 30 91 30 91 50 V76 Z" fill="#a8a29e" stroke="#44403c" strokeWidth="0.8" />
          {/* Individual arch keystone segments */}
          <path d="M35 76 V51 C35 35 85 35 85 51 V76 Z" fill={`url(#${id('bore')})`} />
          {/* Warm amber tunnel ceiling lights */}
          <ellipse cx="60" cy="44" rx="2.5" ry="1.2" fill="#fde047" />
          <ellipse cx="60" cy="51" rx="1.8" ry="0.9" fill="#fde047" opacity="0.7" />
          <ellipse cx="60" cy="57" rx="1.2" ry="0.6" fill="#fde047" opacity="0.5" />
          {/* Approaching Asphalt Highway */}
          <polygon points="36,76 84,76 112,90 8,90" fill="#3f4651" />
          <line x1="60" y1="62" x2="60" y2="88" stroke="#facc15" strokeWidth="2" strokeDasharray="5 4" />
          {/* Conifers perched on ridge */}
          {[22, 34, 86, 98].map((x) => (
            <polygon key={x} points={`${x},12 ${x - 4},22 ${x + 4},22`} fill="#2c4a34" />
          ))}
        </>
      );

    case 'dog':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77b4e3" />
              <stop offset="100%" stopColor="#dceefa" />
            </linearGradient>
            <linearGradient id={id('fur')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f0bd65" />
              <stop offset="55%" stopColor="#d99438" />
              <stop offset="100%" stopColor="#a6671a" />
            </linearGradient>
            <linearGradient id={id('door')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b76a8" />
              <stop offset="100%" stopColor="#1e4568" />
            </linearGradient>
          </defs>
          {/* Blurred passing scenery outside */}
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 44 Q30 34 65 41 T120 38 L120 58 L0 58 Z" fill="#5e8751" />
          <line x1="6" y1="18" x2="26" y2="18" stroke="#ffffff" strokeWidth="1" opacity="0.45" />
          <line x1="88" y1="24" x2="114" y2="24" stroke="#ffffff" strokeWidth="1" opacity="0.45" />
          {/* Car Window Frame */}
          <path d="M10 90 V22 C10 14 16 10 26 10 H96 C104 10 109 14 109 22 V90 Z" fill="none" stroke="#1e293b" strokeWidth="4" />
          {/* Interior cabin dark */}
          <rect x="12" y="12" width="38" height="44" fill="#1e2530" opacity="0.65" />
          {/* Golden Retriever leaning happily out window */}
          <path d="M40 58 C38 40 46 27 59 27 C70 27 77 32 82 39 C88 40 91 44 90 48 C89 51 85 52 80 52 C77 56 71 58 64 58 Z" fill={`url(#${id('fur')})`} stroke="#854d0e" strokeWidth="0.6" />
          {/* Soft cream muzzle highlight */}
          <path d="M74 41 C80 41 86 43 87 47 C84 50 77 50 72 47 Z" fill="#f7dba3" opacity="0.85" />
          {/* Floppy golden ear catching breeze */}
          <path d="M55 31 C44 33 38 42 42 49 C47 52 55 48 58 41 Z" fill="#b46b1d" stroke="#783f0b" strokeWidth="0.5" />
          {/* Collar */}
          <path d="M45 54 Q58 58 70 55" fill="none" stroke="#dc2626" strokeWidth="3.2" />
          {/* Expressive dark eye & wet nose & happy tongue */}
          <circle cx="71" cy="36.5" r="2.1" fill="#1c1917" />
          <circle cx="71.6" cy="35.8" r="0.6" fill="#ffffff" />
          <ellipse cx="87.5" cy="43.5" rx="2.8" ry="2.1" fill="#1c1917" />
          <ellipse cx="87" cy="43" rx="0.8" ry="0.4" fill="#64748b" />
          <path d="M79 49 C80 54 84 55 85 50 Z" fill="#fb7185" stroke="#be123c" strokeWidth="0.4" />
          {/* Metal Car Door & Wing Mirror */}
          <rect x="10" y="55" width="100" height="35" fill={`url(#${id('door')})`} />
          <rect x="10" y="55" width="100" height="3.5" fill="#1e293b" />
          <path d="M90 54 L94 46 H109 C112 46 113 50 111 54 Z" fill="#1e4568" stroke="#0f172a" strokeWidth="0.7" />
          {/* Paws resting on sill */}
          <ellipse cx="55" cy="56.5" rx="4.5" ry="2.8" fill="#e2a347" stroke="#854d0e" strokeWidth="0.5" />
          <ellipse cx="67" cy="56.5" rx="4.5" ry="2.8" fill="#e2a347" stroke="#854d0e" strokeWidth="0.5" />
        </>
      );

    case 'water_tower':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5693c9" />
              <stop offset="62%" stopColor="#b9dff4" />
              <stop offset="100%" stopColor="#f4ebd8" />
            </linearGradient>
            <linearGradient id={id('tank')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#b9c6d4" />
              <stop offset="32%" stopColor="#f8fafc" />
              <stop offset="72%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#7a8b9e" />
            </linearGradient>
            <linearGradient id={id('cone')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="40%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill={`url(#${id('sky')})`} />
          {/* Distant treeline & town horizon */}
          <path d="M0 68 Q22 57 44 63 T90 60 T120 63 L120 72 L0 72 Z" fill="#5e8253" />
          <rect y="68" width="120" height="22" fill="#638748" />
          {/* Ground cast shadow */}
          <ellipse cx="60" cy="79" rx="22" ry="3.2" fill="#2c441c" opacity="0.4" />
          {/* Steel lattice support legs & cross-braces */}
          <line x1="46" y1="36" x2="39" y2="79" stroke="#475569" strokeWidth="2.1" />
          <line x1="74" y1="36" x2="81" y2="79" stroke="#475569" strokeWidth="2.1" />
          <line x1="53" y1="38" x2="50" y2="76" stroke="#64748b" strokeWidth="1.4" />
          <line x1="67" y1="38" x2="70" y2="76" stroke="#64748b" strokeWidth="1.4" />
          {/* Central riser pipe */}
          <rect x="57.5" y="38" width="5" height="41" fill="#64748b" stroke="#334155" strokeWidth="0.5" />
          <rect x="58.5" y="38" width="1.6" height="41" fill="#cbd5e1" opacity="0.7" />
          {/* Structural horizontal girders & X cross-bracing */}
          <line x1="43" y1="53" x2="77" y2="53" stroke="#475569" strokeWidth="1.1" />
          <line x1="41" y1="67" x2="79" y2="67" stroke="#475569" strokeWidth="1.1" />
          <path d="M45 39 L76 53 M75 39 L44 53 M43 53 L79 67 M77 53 L41 67" stroke="#475569" strokeWidth="0.8" />
          {/* Concrete pier footings */}
          {[37, 48, 68, 79].map((x) => (
            <rect key={x} x={x} y="77" width="4.2" height="3.2" fill="#94a3b8" stroke="#475569" strokeWidth="0.4" />
          ))}
          {/* Main Cylindrical Steel Tank with rounded bottom & conical roof */}
          <path d="M40 20 V31 C40 38 80 38 80 31 V20 Z" fill={`url(#${id('tank')})`} stroke="#475569" strokeWidth="0.7" />
          {/* Municipal blue accent band */}
          <path d="M40 24.5 H80 V28.5 H40 Z" fill="#1d4ed8" opacity="0.82" />
          {/* Rivet seam */}
          <line x1="40" y1="31" x2="80" y2="31" stroke="#64748b" strokeWidth="0.6" />
          {/* Catwalk perimeter ring & safety railing */}
          <line x1="37" y1="32.5" x2="83" y2="32.5" stroke="#334155" strokeWidth="1.3" />
          <line x1="37" y1="29.5" x2="83" y2="29.5" stroke="#475569" strokeWidth="0.6" />
          {[38, 46, 54, 66, 74, 82].map((x) => (
            <line key={x} x1={x} y1="29.5" x2={x} y2="32.5" stroke="#475569" strokeWidth="0.6" />
          ))}
          {/* Conical Roof & Finial */}
          <polygon points="39,20 60,11 81,20" fill={`url(#${id('cone')})`} stroke="#475569" strokeWidth="0.7" />
          <line x1="60" y1="6.5" x2="60" y2="11.5" stroke="#334155" strokeWidth="1.1" />
          <circle cx="60" cy="6.5" r="1.1" fill="#dc2626" />
        </>
      );

    case 'ice_cream':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#93c5fd" />
              <stop offset="100%" stopColor="#fef3c7" />
            </linearGradient>
            <linearGradient id={id('cone')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e6a95c" />
              <stop offset="50%" stopColor="#c98033" />
              <stop offset="100%" stopColor="#915319" />
            </linearGradient>
          </defs>
          <rect width="120" height="66" fill={`url(#${id('sky')})`} />
          <rect y="66" width="120" height="24" fill="#d6cfc2" />
          {/* Wooden A-Frame sidewalk signboard */}
          <polygon points="28,15 92,15 96,82 24,82" fill="#78350f" />
          <rect x="31" y="18" width="58" height="58" rx="2" fill="#1e293b" stroke="#f8fafc" strokeWidth="1" />
          {/* Realistic Waffle Cone Illustration on chalkboard */}
          <polygon points="49,47 71,47 60,72" fill={`url(#${id('cone')})`} stroke="#78350f" strokeWidth="0.6" />
          <path d="M52 51 L65 60 M54 57 L62 65 M67 51 L55 60 M65 57 L57 65" stroke="#915319" strokeWidth="0.6" opacity="0.6" />
          {/* Strawberry & Vanilla Scoops with realistic shading */}
          <circle cx="55" cy="41" r="8.5" fill="#f9a8d4" />
          <circle cx="65" cy="41" r="8.5" fill="#fef3c7" />
          <circle cx="60" cy="31" r="8.5" fill="#93c5fd" />
          <path d="M53 28 Q56 24 62 25" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.8" />
          {/* Cherry */}
          <circle cx="60" cy="21" r="2.6" fill="#dc2626" />
          <path d="M60 19 Q63 14 66 15" stroke="#15803d" strokeWidth="0.9" fill="none" />
          <text x="60" y="75" textAnchor="middle" fontSize="5.2" fontWeight="bold" fill="#fef3c7" fontFamily="serif" letterSpacing="0.8">
            CREAMERY
          </text>
        </>
      );

    case 'fire_truck':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77add9" />
              <stop offset="100%" stopColor="#e5f0f8" />
            </linearGradient>
            <linearGradient id={id('red')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="60%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          <rect width="120" height="60" fill={`url(#${id('sky')})`} />
          <rect x="8" y="24" width="38" height="36" fill="#cbd5e1" opacity="0.6" />
          <rect y="60" width="120" height="30" fill="#475569" />
          <ellipse cx="60" cy="72" rx="48" ry="5" fill="#18181b" opacity="0.5" />
          {/* Extension Ladder mounted above */}
          <rect x="14" y="24" width="66" height="4.5" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.6" />
          {[18, 24, 30, 36, 42, 48, 54, 60, 66, 72].map((x) => (
            <line key={x} x1={x} y1="24" x2={x} y2="28.5" stroke="#64748b" strokeWidth="0.9" />
          ))}
          {/* Truck Body */}
          <path d="M12 31 H74 V26 H102 C106 26 108 32 108 42 V66 H12 Z" fill={`url(#${id('red')})`} stroke="#450a0a" strokeWidth="0.7" />
          {/* Brushed Aluminum Equipment Roll-up Shutters */}
          {[18, 36, 54].map((x) => (
            <g key={x}>
              <rect x={x} y="38" width="15" height="22" rx="1" fill="#cbd5e1" stroke="#475569" strokeWidth="0.6" />
              <line x1={x} y1="43" x2={x + 15} y2="43" stroke="#94a3b8" strokeWidth="0.6" />
              <line x1={x} y1="48" x2={x + 15} y2="48" stroke="#94a3b8" strokeWidth="0.6" />
              <line x1={x} y1="53" x2={x + 15} y2="53" stroke="#94a3b8" strokeWidth="0.6" />
            </g>
          ))}
          {/* Cab windows & gold stripe */}
          <rect x="77" y="30" width="11" height="14" rx="1" fill="#1e293b" />
          <polygon points="92,30 105,30 107,44 92,44" fill="#334155" />
          <rect x="12" y="34" width="62" height="2" fill="#fde047" />
          {/* Emergency Lightbar */}
          <rect x="86" y="22.5" width="12" height="3.5" rx="1" fill="#dc2626" stroke="#1e293b" strokeWidth="0.5" />
          <rect x="92" y="22.5" width="6" height="3.5" fill="#60a5fa" />
          {/* Chrome Front Bumper */}
          <rect x="10" y="64" width="102" height="4" rx="1" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.5" />
          <circle cx="106" cy="54" r="2.2" fill="#fef08a" />
          {/* Wheels */}
          {[28, 45, 92].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="67" r="7.5" fill="#18181b" />
              <circle cx={cx} cy="67" r="4.2" fill="#e2e8f0" />
              <circle cx={cx} cy="67" r="1.8" fill="#475569" />
            </g>
          ))}
        </>
      );

    case 'airplane':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e64a8" />
              <stop offset="55%" stopColor="#5da5db" />
              <stop offset="100%" stopColor="#d4ebfa" />
            </linearGradient>
            <linearGradient id={id('fuse')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          <rect width="120" height="90" fill={`url(#${id('sky')})`} />
          {/* Contrails & Cumulus Cloud Layer */}
          <path d="M0 78 Q26 64 52 72 T96 66 T120 75 L120 90 L0 90 Z" fill="#ffffff" opacity="0.7" />
          <line x1="2" y1="68" x2="36" y2="54" stroke="#ffffff" strokeWidth="2.2" opacity="0.45" />
          {/* Far Wing */}
          <polygon points="56,37 64,23 73,23 65,37" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.4" />
          {/* Tail Fin */}
          <polygon points="24,42 15,21 26,21 37,40" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="0.5" />
          {/* Fuselage Banking */}
          <path d="M22 44 C38 38 78 31 99 31 C107 31 110 34 107 37 C94 43 56 49 24 48 Z" fill={`url(#${id('fuse')})`} stroke="#64748b" strokeWidth="0.5" />
          {/* Livery cheatline & Cockpit */}
          <path d="M25 46 L98 35" stroke="#1d4ed8" strokeWidth="1.2" />
          <path d="M97 32 L104 32.5 L103 35 L96 34.5 Z" fill="#1e293b" />
          {/* Passenger Window Row */}
          {[40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90].map((x, idx) => (
            <circle key={x} cx={x} cy={41.5 - idx * 0.65} r="0.9" fill="#334155" />
          ))}
          {/* Near Swept Wing + Turbofan Engine */}
          <polygon points="52,43 72,41 53,66 43,66" fill="#f8fafc" stroke="#64748b" strokeWidth="0.5" />
          <rect x="52" y="49" width="12" height="5.5" rx="2.5" fill="#94a3b8" stroke="#475569" strokeWidth="0.5" />
          <ellipse cx="64" cy="51.8" rx="1.8" ry="2.7" fill="#1e293b" />
        </>
      );

    case 'rainbow':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4679a8" />
              <stop offset="55%" stopColor="#8ec0e3" />
              <stop offset="100%" stopColor="#f5e6cf" />
            </linearGradient>
            <linearGradient id={id('valley')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77a34d" />
              <stop offset="100%" stopColor="#3e6128" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill={`url(#${id('sky')})`} />
          {/* Rainbow Spectral Bands (subtle luminous atmospheric arcs) */}
          <g opacity="0.82">
            <path d="M8 70 A52 52 0 0 1 112 70" fill="none" stroke="#ef4444" strokeWidth="3.5" />
            <path d="M11.5 70 A48.5 48.5 0 0 1 108.5 70" fill="none" stroke="#f97316" strokeWidth="3.5" />
            <path d="M15 70 A45 45 0 0 1 105 70" fill="none" stroke="#facc15" strokeWidth="3.5" />
            <path d="M18.5 70 A41.5 41.5 0 0 1 101.5 70" fill="none" stroke="#22c55e" strokeWidth="3.5" />
            <path d="M22 70 A38 38 0 0 1 98 70" fill="none" stroke="#3b82f6" strokeWidth="3.5" />
            <path d="M25.5 70 A34.5 34.5 0 0 1 94.5 70" fill="none" stroke="#8b5cf6" strokeWidth="3.5" />
          </g>
          {/* Misty valley hills overlapping ends of arc */}
          <path d="M0 68 Q35 55 72 64 T120 58 L120 90 L0 90 Z" fill={`url(#${id('valley')})`} />
          {/* Soft cumulus clouds */}
          <path d="M4 66 Q14 55 28 63 Q38 58 44 67 Z" fill="#ffffff" opacity="0.85" />
          <path d="M84 65 Q96 53 110 61 Q118 58 120 67 Z" fill="#ffffff" opacity="0.85" />
        </>
      );

    case 'tractor':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ea6d4" />
              <stop offset="100%" stopColor="#e5f0f7" />
            </linearGradient>
            <linearGradient id={id('soil')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7a583b" />
              <stop offset="100%" stopColor="#4f3723" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 58 Q38 45 78 52 T120 49 L120 59 L0 59 Z" fill="#779651" />
          <rect y="58" width="120" height="32" fill={`url(#${id('soil')})`} />
          <path d="M0 68 H120 M0 77 H120" stroke="#3c2817" strokeWidth="0.9" opacity="0.55" />
          <ellipse cx="60" cy="72" rx="42" ry="5" fill="#24170c" opacity="0.55" />
          {/* Engine Hood & Cab */}
          <rect x="64" y="38" width="29" height="17" rx="2" fill="#15803d" stroke="#064e3b" strokeWidth="0.7" />
          <rect x="74" y="42" width="12" height="7" fill="#064e3b" opacity="0.55" />
          <rect x="33" y="21" width="29" height="27" rx="2" fill="#15803d" stroke="#064e3b" strokeWidth="0.7" />
          <rect x="37" y="25" width="21" height="17" rx="1" fill="#334155" />
          <rect x="31" y="18.5" width="33" height="3" rx="1.2" fill="#facc15" />
          {/* Exhaust Stack */}
          <rect x="72" y="24" width="2.8" height="14" fill="#334155" />
          <path d="M72 24 L76 21" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
          {/* Large Deep-Treaded Rear Tire */}
          <circle cx="43" cy="59" r="15.5" fill="#18181b" stroke="#09090b" strokeWidth="1" />
          <circle cx="43" cy="59" r="8.5" fill="#facc15" stroke="#a16207" strokeWidth="0.8" />
          <circle cx="43" cy="59" r="3" fill="#475569" />
          {/* Front Steer Tire */}
          <circle cx="88" cy="64" r="9.5" fill="#18181b" />
          <circle cx="88" cy="64" r="5" fill="#facc15" />
          <circle cx="88" cy="64" r="2" fill="#475569" />
        </>
      );

    case 'sailboat':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4c91c7" />
              <stop offset="70%" stopColor="#a6d5ee" />
              <stop offset="100%" stopColor="#f5e9d6" />
            </linearGradient>
            <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b5d88" />
              <stop offset="100%" stopColor="#0c3452" />
            </linearGradient>
          </defs>
          <rect width="120" height="58" fill={`url(#${id('sky')})`} />
          <path d="M0 58 L24 47 L46 54 L120 58 Z" fill="#6f8799" opacity="0.65" />
          <rect y="58" width="120" height="32" fill={`url(#${id('sea')})`} />
          {/* Mast & Stays */}
          <line x1="60" y1="11" x2="60" y2="57" stroke="#94a3b8" strokeWidth="1.8" />
          <line x1="60" y1="12" x2="36" y2="57" stroke="#e2e8f0" strokeWidth="0.5" opacity="0.7" />
          <line x1="60" y1="12" x2="87" y2="57" stroke="#e2e8f0" strokeWidth="0.5" opacity="0.7" />
          {/* Billowing Mainsail & Jib */}
          <path d="M61 13 C74 26 78 39 76 52 L61 52 Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.5" />
          <path d="M58 17 C49 30 43 42 40 53 L58 53 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.5" />
          {/* Hull & Bow wave */}
          <path d="M32 56 H90 L82 66 H40 Z" fill="#f8fafc" stroke="#334155" strokeWidth="0.6" />
          <path d="M36 60 H86" stroke="#dc2626" strokeWidth="1.6" />
          <path d="M35 66 Q60 63 87 67" fill="none" stroke="#e0f2fe" strokeWidth="1.8" />
          <path d="M18 75 H38 M72 78 H98" stroke="#7dd3fc" strokeWidth="0.9" opacity="0.45" />
        </>
      );

    case 'gas_pump':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#35557a" />
              <stop offset="65%" stopColor="#85a6c7" />
              <stop offset="100%" stopColor="#dbe4ed" />
            </linearGradient>
          </defs>
          <rect width="120" height="68" fill={`url(#${id('sky')})`} />
          <rect y="68" width="120" height="22" fill="#525a65" />
          {/* Canopy Roof & Support Column */}
          <rect x="8" y="8" width="104" height="10" rx="1.5" fill="#f8fafc" stroke="#64748b" strokeWidth="0.6" />
          <rect x="8" y="14" width="104" height="3.5" fill="#dc2626" />
          <rect x="24" y="18" width="6" height="54" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.5" />
          {/* Concrete pump island */}
          <rect x="34" y="68" width="52" height="6" rx="2" fill="#94a3b8" stroke="#475569" strokeWidth="0.5" />
          {/* Realistic Modern Fuel Dispenser */}
          <rect x="44" y="25" width="32" height="44" rx="2" fill="#e2e8f0" stroke="#475569" strokeWidth="0.8" />
          <rect x="44" y="25" width="32" height="8" rx="1.5" fill="#1d4ed8" />
          <rect x="48" y="36" width="24" height="12" rx="1" fill="#0f172a" />
          <text x="60" y="44" textAnchor="middle" fontSize="6" fontWeight="bold" fill="#4ade80" fontFamily="monospace">
            $3.49
          </text>
          {/* Fuel Grade Buttons */}
          <rect x="49" y="51" width="6" height="5" fill="#facc15" />
          <rect x="57" y="51" width="6" height="5" fill="#3b82f6" />
          <rect x="65" y="51" width="6" height="5" fill="#ef4444" />
          {/* Hanging rubber fuel hose & metal nozzle */}
          <path d="M76 42 C87 42 87 63 77 65 C71 66 71 58 76 55" fill="none" stroke="#18181b" strokeWidth="2.4" />
          <rect x="74" y="38" width="4" height="7" rx="1" fill="#475569" />
        </>
      );

    case 'deer':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6c9ec4" />
              <stop offset="100%" stopColor="#e8f1e6" />
            </linearGradient>
            <linearGradient id={id('coat')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9c6a3e" />
              <stop offset="65%" stopColor="#b98352" />
              <stop offset="100%" stopColor="#dfd0bd" />
            </linearGradient>
          </defs>
          <rect width="120" height="60" fill={`url(#${id('sky')})`} />
          <path d="M0 60 L0 38 L18 27 L34 40 L52 24 L68 41 L92 26 L120 42 L120 60 Z" fill="#4d6e4c" opacity="0.55" />
          <rect y="58" width="120" height="32" fill="#6d8c4a" />
          <ellipse cx="60" cy="77" rx="22" ry="3.5" fill="#32461f" opacity="0.45" />
          {/* Slender legs */}
          <path d="M47 55 L46 76 H48.5 L50 55 Z M52 55 L53 74 H55.5 L54 55 Z" fill="#8e5e36" />
          <path d="M68 54 L67 76 H69.5 L71 54 Z M72 54 L74 74 H76.5 L75 54 Z" fill="#8e5e36" />
          {/* Body */}
          <path d="M42 48 C46 41 64 41 75 44 C78 49 76 57 68 57 C57 58 46 57 42 48 Z" fill={`url(#${id('coat')})`} stroke="#6e4726" strokeWidth="0.5" />
          {/* White tail */}
          <path d="M75 44 L80 41 L77 48 Z" fill="#f8fafc" />
          {/* Graceful Neck & Head */}
          <path d="M44 48 L39 30 L45 29 L51 45 Z" fill="#a87346" />
          <ellipse cx="38" cy="29" rx="6.5" ry="3.6" transform="rotate(-12 38 29)" fill="#a87346" />
          <ellipse cx="43" cy="25" rx="3" ry="1.3" transform="rotate(-35 43 25)" fill="#8e5e36" />
          {/* Antler rack */}
          <path d="M40 25 C39 18 35 14 31 12 M37 19 L34 15 M39 20 L42 16" fill="none" stroke="#e5d9c3" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M42 25 C44 18 48 14 51 12 M45 19 L49 16" fill="none" stroke="#d5c6ab" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="36" cy="28" r="1" fill="#0f172a" />
          <circle cx="32" cy="30" r="1.2" fill="#1c1917" />
        </>
      );

    case 'donut':
      return (
        <>
          <defs>
            <linearGradient id={id('bg')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f4e6d8" />
              <stop offset="100%" stopColor="#d9c3ad" />
            </linearGradient>
            <radialGradient id={id('dough')} cx="50%" cy="50%" r="50%">
              <stop offset="40%" stopColor="#e6a860" />
              <stop offset="85%" stopColor="#c97d32" />
              <stop offset="100%" stopColor="#8c4e17" />
            </radialGradient>
            <radialGradient id={id('glaze')} cx="40%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="65%" stopColor="#db2777" />
              <stop offset="100%" stopColor="#9d174d" />
            </radialGradient>
          </defs>
          <rect width="120" height="90" fill={`url(#${id('bg')})`} />
          {/* Ceramic pastry plate */}
          <ellipse cx="60" cy="52" rx="44" ry="30" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
          <ellipse cx="60" cy="52" rx="34" ry="22" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="0.8" />
          <ellipse cx="60" cy="53" rx="28" ry="20" fill="#94a3b8" opacity="0.35" />
          {/* Fried yeast donut body */}
          <circle cx="60" cy="48" r="24" fill={`url(#${id('dough')})`} />
          {/* Glossy strawberry icing glaze */}
          <path
            d="M39 43 C39 30 50 25 60 25 C71 25 81 31 81 44 C81 51 77 56 72 56 C67 56 66 59 60 59 C54 59 53 56 47 56 C41 56 39 50 39 43 Z"
            fill={`url(#${id('glaze')})`}
          />
          {/* Glaze specular highlights */}
          <path d="M45 37 Q51 30 62 30" stroke="#fbcfe8" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85" />
          {/* Donut hole */}
          <circle cx="60" cy="46" r="8" fill="#f8fafc" stroke="#9d581c" strokeWidth="1.2" />
          {/* Sprinkles */}
          <rect x="46" y="38" width="4.5" height="1.6" rx="0.8" transform="rotate(-25 46 38)" fill="#fef08a" />
          <rect x="65" y="33" width="4.5" height="1.6" rx="0.8" transform="rotate(20 65 33)" fill="#ffffff" />
          <rect x="72" y="45" width="4.5" height="1.6" rx="0.8" transform="rotate(65 72 45)" fill="#7dd3fc" />
          <rect x="49" y="51" width="4.5" height="1.6" rx="0.8" transform="rotate(15 49 51)" fill="#86efac" />
        </>
      );

    case 'restaurant':
      return (
        <>
          <defs>
            <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#bae6fd" />
            </linearGradient>
            <linearGradient id={id('wall')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
            <linearGradient id={id('glow')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill={`url(#${id('sky')})`} />
          <rect y="70" width="120" height="20" fill="#94a3b8" />
          <rect y="68" width="120" height="3" fill="#cbd5e1" />
          {/* Restaurant building */}
          <rect x="18" y="25" width="84" height="45" rx="2" fill={`url(#${id('wall')})`} stroke="#b45309" strokeWidth="1" />
          {/* Roof trim */}
          <rect x="15" y="22" width="90" height="5" rx="1.5" fill="#991b1b" />
          {/* Rooftop Diner/Cafe Sign */}
          <rect x="33" y="8" width="54" height="14" rx="3" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
          <rect x="35.5" y="10.2" width="49" height="9.6" rx="2" fill="#991b1b" />
          <text
            x="60"
            y="17"
            textAnchor="middle"
            fontSize="6.8"
            fontWeight="800"
            fill="#fef08a"
            letterSpacing="0.8"
          >
            DINER
          </text>
          {/* Striped awning */}
          <path d="M16 32 H104 L107 40 H13 Z" fill="#dc2626" />
          <path d="M25 32 H34 L33 40 H24 Z M43 32 H52 L52 40 H43 Z M62 32 H71 L71 40 H62 Z M81 32 H90 L91 40 H82 Z" fill="#fffbeb" />
          {/* Warm glowing windows */}
          <rect x="23" y="43" width="23" height="17" rx="2" fill={`url(#${id('glow')})`} stroke="#78350f" strokeWidth="1.2" />
          <line x1="34.5" y1="43" x2="34.5" y2="60" stroke="#78350f" strokeWidth="0.9" />
          <rect x="74" y="43" width="23" height="17" rx="2" fill={`url(#${id('glow')})`} stroke="#78350f" strokeWidth="1.2" />
          <line x1="85.5" y1="43" x2="85.5" y2="60" stroke="#78350f" strokeWidth="0.9" />
          {/* Entrance door */}
          <rect x="52" y="43" width="16" height="27" rx="1.5" fill="#7c2d12" stroke="#451a03" strokeWidth="1" />
          <rect x="54.5" y="46" width="11" height="13" rx="1" fill="#fde047" />
          <circle cx="65.5" cy="58" r="1.1" fill="#fbbf24" />
          {/* Fork & Spoon emblem on awning */}
          <circle cx="60" cy="27" r="4" fill="#ffffff" stroke="#991b1b" strokeWidth="0.8" />
          <path d="M58.7 24.8 V29.2 M61.3 24.8 V29.2" stroke="#991b1b" strokeWidth="0.9" strokeLinecap="round" />
          {/* Side patio table & umbrella */}
          <line x1="108" y1="53" x2="108" y2="70" stroke="#475569" strokeWidth="1.2" />
          <path d="M99 54 Q108 45 117 54 Z" fill="#0284c7" stroke="#0369a1" strokeWidth="0.7" />
          <rect x="103" y="61" width="10" height="2" rx="1" fill="#78350f" />
          <line x1="108" y1="63" x2="108" y2="70" stroke="#475569" strokeWidth="1.2" />
        </>
      );
  }
}

export const SnackVaultPicture: React.FC<{
  category: 'crunchy' | 'sweet' | 'fruit' | 'drink' | 'treat';
  locked?: boolean;
  className?: string;
}> = ({ category, locked = false, className = 'w-14 h-14' }) => {
  if (locked) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="#e2e8f0" />
        <path
          d="M23 30 V23 C23 17 27 14 32 14 C37 14 41 17 41 23 V30"
          fill="none"
          stroke="#475569"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <rect
          x="18"
          y="29"
          width="28"
          height="21"
          rx="5"
          fill="#94a3b8"
          stroke="#334155"
          strokeWidth="2.2"
        />
        <circle cx="32" cy="38" r="3" fill="#1e293b" />
        <rect x="30.6" y="39" width="2.8" height="5" rx="1" fill="#1e293b" />
      </svg>
    );
  }
  switch (category) {
    case 'crunchy':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#fef3c7" />
          <path d="M22 46 Q18 22 32 16 Q46 22 42 46 Z" fill="#f59e0b" stroke="#92400e" strokeWidth="2.5" />
          <circle cx="28" cy="30" r="2.2" fill="#fffbeb" />
          <circle cx="36" cy="28" r="2.2" fill="#fffbeb" />
          <circle cx="32" cy="38" r="2.2" fill="#fffbeb" />
        </svg>
      );
    case 'sweet':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#fce7f3" />
          <circle cx="32" cy="32" r="14" fill="#ec4899" stroke="#9d174d" strokeWidth="2.5" />
          <path d="M22 32 Q32 22 42 32 Q32 42 22 32 Z" fill="#fdf2f8" />
        </svg>
      );
    case 'fruit':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#dcfce7" />
          <circle cx="32" cy="36" r="14" fill="#ef4444" stroke="#991b1b" strokeWidth="2.5" />
          <path d="M32 22 Q36 14 42 16 Q38 22 32 22 Z" fill="#22c55e" stroke="#15803d" strokeWidth="2" />
        </svg>
      );
    case 'drink':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#e0f2fe" />
          <rect x="21" y="22" width="22" height="26" rx="4" fill="#38bdf8" stroke="#0369a1" strokeWidth="2.5" />
          <path d="M32 22 L32 13 L40 11" fill="none" stroke="#dc2626" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'treat':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#ede9fe" />
          <polygon points="32,14 37,26 50,27 40,35 43,48 32,41 21,48 24,35 14,27 27,26" fill="#facc15" stroke="#a16207" strokeWidth="2.2" />
        </svg>
      );
  }
};
