import React from 'react';
import type { PlateMotif, UsLicensePlate } from '../data/usLicensePlates';

const MotifIcon: React.FC<{ motif: PlateMotif; color: string; x: number; y: number }> = ({
  motif,
  color,
  x,
  y,
}) => {
  switch (motif) {
    case 'star':
      return (
        <polygon
          transform={`translate(${x}, ${y})`}
          points="0,-10 2.9,-3.2 10,-2.5 4.6,2.2 6.2,9.2 0,5.4 -6.2,9.2 -4.6,2.2 -10,-2.5 -2.9,-3.2"
          fill={color}
        />
      );
    case 'sun':
      return (
        <g transform={`translate(${x}, ${y})`} stroke={color} strokeWidth="2" fill={color}>
          <circle cx="0" cy="0" r="5" />
          <line x1="0" y1="-10" x2="0" y2="-7" />
          <line x1="0" y1="7" x2="0" y2="10" />
          <line x1="-10" y1="0" x2="-7" y2="0" />
          <line x1="7" y1="0" x2="10" y2="0" />
          <line x1="-7" y1="-7" x2="-5" y2="-5" />
          <line x1="5" y1="5" x2="7" y2="7" />
          <line x1="-7" y1="7" x2="-5" y2="5" />
          <line x1="5" y1="-5" x2="7" y2="-7" />
        </g>
      );
    case 'mountain':
      return (
        <g transform={`translate(${x}, ${y})`}>
          <polygon points="-12,8 -3,-7 5,8" fill={color} opacity="0.85" />
          <polygon points="-2,8 6,-9 14,8" fill={color} />
          <polygon points="3,-3 6,-9 9,-3 7,-1 5,-3" fill="#FFFFFF" opacity="0.9" />
        </g>
      );
    case 'palm':
      return (
        <g transform={`translate(${x}, ${y})`}>
          <path d="M-1,10 Q0,1 -2,-4" stroke={color} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M-2,-4 Q-10,-6 -11,-1 M-2,-4 Q-8,-10 -2,-11 M-2,-4 Q6,-10 9,-5 M-2,-4 Q8,-3 10,2" stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'cactus':
      return (
        <g transform={`translate(${x}, ${y})`} stroke={color} strokeWidth="3" fill="none" strokeLinecap="round">
          <line x1="0" y1="9" x2="0" y2="-8" />
          <path d="M0,1 L-6,1 L-6,-4" />
          <path d="M0,-2 L6,-2 L6,-6" />
        </g>
      );
    case 'pine':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <polygon points="0,-10 -7,-1 7,-1" />
          <polygon points="0,-5 -9,5 9,5" />
          <rect x="-2" y="5" width="4" height="5" />
        </g>
      );
    case 'peach':
      return (
        <g transform={`translate(${x}, ${y})`}>
          <circle cx="-2" cy="1" r="6.5" fill={color} />
          <circle cx="2.5" cy="1" r="6.5" fill={color} />
          <path d="M0,-5 Q5,-10 9,-7 Q5,-3 0,-5 Z" fill="#16A34A" />
        </g>
      );
    case 'rainbow':
      return (
        <g transform={`translate(${x}, ${y})`} fill="none" strokeWidth="2.2">
          <path d="M-10,6 A10,10 0 0,1 10,6" stroke="#EF4444" />
          <path d="M-7,6 A7,7 0 0,1 7,6" stroke="#F59E0B" />
          <path d="M-4,6 A4,4 0 0,1 4,6" stroke="#10B981" />
        </g>
      );
    case 'lighthouse':
      return (
        <g transform={`translate(${x}, ${y})`}>
          <polygon points="-4,9 -2,-5 2,-5 4,9" fill={color} />
          <rect x="-3" y="-8" width="6" height="3" fill="#FACC15" />
          <polygon points="0,-11 -4,-8 4,-8" fill={color} />
        </g>
      );
    case 'anchor':
      return (
        <g transform={`translate(${x}, ${y})`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round">
          <circle cx="0" cy="-7" r="2.2" />
          <line x1="0" y1="-5" x2="0" y2="8" />
          <line x1="-5" y1="-1" x2="5" y2="-1" />
          <path d="M-7,3 A7,7 0 0,0 7,3" />
        </g>
      );
    case 'sailboat':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <polygon points="0,-10 0,3 9,3" />
          <polygon points="-1,-7 -1,3 -8,3" opacity="0.75" />
          <polygon points="-10,5 10,5 7,9 -7,9" />
        </g>
      );
    case 'skyline':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <rect x="-10" y="-1" width="4" height="10" />
          <rect x="-5" y="-6" width="4" height="15" />
          <polygon points="-3,-10 -1,-6 -5,-6" />
          <rect x="0" y="-3" width="5" height="12" />
          <rect x="6" y="1" width="4" height="8" />
        </g>
      );
    case 'liberty':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <path d="M-5,8 L-3,-4 Q0,-9 3,-4 L5,8 Z" />
          <rect x="-7" y="7" width="14" height="2.5" rx="1" />
          <circle cx="0" cy="9" r="1.8" fill="#FACC15" />
        </g>
      );
    case 'maple':
      return (
        <polygon
          transform={`translate(${x}, ${y})`}
          points="0,-10 2,-4 8,-5 5,0 9,3 3,4 3,9 -3,9 -3,4 -9,3 -5,0 -8,-5 -2,-4"
          fill={color}
        />
      );
    case 'bear':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <ellipse cx="0" cy="2" rx="8" ry="5.5" />
          <circle cx="7" cy="-2" r="3.5" />
          <circle cx="6" cy="-5.5" r="1.6" />
          <rect x="-6" y="5" width="3" height="4.5" rx="1" />
          <rect x="2" y="5" width="3" height="4.5" rx="1" />
        </g>
      );
    case 'buffalo':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <ellipse cx="-1" cy="1" rx="8.5" ry="5.5" />
          <circle cx="6" cy="-1" r="4.5" />
          <rect x="-6" y="5" width="2.5" height="4.5" />
          <rect x="3" y="5" width="2.5" height="4.5" />
        </g>
      );
    case 'horseshoe':
      return (
        <path
          transform={`translate(${x}, ${y})`}
          d="M-6,-6 L-6,2 A6,6 0 0,0 6,2 L6,-6"
          stroke={color}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'cardinal':
      return (
        <g transform={`translate(${x}, ${y})`} fill={color}>
          <ellipse cx="-1" cy="2" rx="7" ry="4.5" />
          <polygon points="2,-2 6,-9 8,-1" />
          <polygon points="7,-2 11,-1 7,1" fill="#F59E0B" />
        </g>
      );
    case 'wheat':
      return (
        <g transform={`translate(${x}, ${y})`} stroke={color} strokeWidth="2" fill="none" strokeLinecap="round">
          <line x1="0" y1="9" x2="0" y2="-8" />
          <path d="M0,3 L-5,-1 M0,-1 L-5,-5 M0,3 L5,-1 M0,-1 L5,-5" />
        </g>
      );
    default:
      return <circle cx={x} cy={y} r="6" fill={color} />;
  }
};

export const LicensePlatePicture: React.FC<{
  plate: UsLicensePlate;
  className?: string;
}> = ({ plate, className = 'w-full h-auto' }) => {
  const gradId = `lp-grad-${plate.code}`;
  const isDarkPlate =
    plate.textColor === '#FFFFFF' || plate.textColor === '#FDE68A' || plate.textColor === '#F8FAFC';

  return (
    <svg
      viewBox="0 0 240 120"
      className={className}
      role="img"
      aria-label={`${plate.name} license plate illustration`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={plate.bgTop} />
          <stop offset="100%" stopColor={plate.bgBottom} />
        </linearGradient>
      </defs>

      {/* Outer Stamped Metal Rim */}
      <rect
        x="2"
        y="2"
        width="236"
        height="116"
        rx="12"
        fill={`url(#${gradId})`}
        stroke="#94A3B8"
        strokeWidth="3"
      />
      <rect
        x="6"
        y="6"
        width="228"
        height="108"
        rx="9"
        fill="none"
        stroke={isDarkPlate ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.16)'}
        strokeWidth="1.5"
      />

      {/* Landscape Horizon Accents by Plate Style */}
      {plate.plateStyle === 'mountain' && (
        <path
          d="M6 88 L46 66 L78 82 L126 58 L168 84 L204 68 L234 86 L234 114 L6 114 Z"
          fill={plate.accentColor}
          opacity="0.16"
        />
      )}
      {plate.plateStyle === 'ocean' && (
        <path
          d="M6 90 Q40 80 75 90 T145 90 T234 90 L234 114 L6 114 Z"
          fill={plate.accentColor}
          opacity="0.18"
        />
      )}
      {plate.plateStyle === 'desert' && (
        <path
          d="M6 94 L60 80 L95 80 L112 92 L165 76 L205 76 L234 92 L234 114 L6 114 Z"
          fill={plate.accentColor}
          opacity="0.18"
        />
      )}
      {plate.plateStyle === 'forest' && (
        <path
          d="M6 92 Q60 76 120 88 T234 84 L234 114 L6 114 Z"
          fill={plate.accentColor}
          opacity="0.16"
        />
      )}

      {/* Top State Name Header Band */}
      <path
        d="M8 14 Q8 8 14 8 L226 8 Q232 8 232 14 L232 30 L8 30 Z"
        fill={plate.bandColor}
      />
      <text
        x="120"
        y="23"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={plate.name.length > 13 ? '10.5' : '12.5'}
        fontWeight="800"
        letterSpacing="1.2"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {plate.name.toUpperCase()}
      </text>

      {/* Four Corner Mounting Bolt Holes */}
      <circle cx="22" cy="18" r="3" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
      <circle cx="218" cy="18" r="3" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
      <circle cx="22" cy="102" r="3" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
      <circle cx="218" cy="102" r="3" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />

      {/* Left State Motif Graphic */}
      <MotifIcon motif={plate.motif} color={plate.accentColor} x={34} y={62} />

      {/* Embossed Plate Tag Number */}
      <text
        x="130"
        y="72"
        textAnchor="middle"
        fill={plate.textColor}
        fontSize="26"
        fontWeight="900"
        letterSpacing="2"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {plate.sampleTag}
      </text>

      {/* Bottom State Nickname */}
      <text
        x="120"
        y="104"
        textAnchor="middle"
        fill={isDarkPlate ? '#E2E8F0' : '#334155'}
        fontSize="9.5"
        fontWeight="700"
        letterSpacing="0.5"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {plate.nickname}
      </text>
    </svg>
  );
};
