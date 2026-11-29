import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { THEMES } from '../data/themes';
import type { ThemeId, VehicleIconConfig, VehicleIconType } from '../types/trip';
import { TripVehicleIllustration } from './ThemeArt';

interface VehicleIconPickerProps {
  theme: ThemeId;
  value?: VehicleIconConfig;
  onChange: (next: VehicleIconConfig) => void;
  themedStyle?: boolean;
  compact?: boolean;
}

const PRESET_OPTIONS: Array<{ type: Exclude<VehicleIconType, 'custom'>; label: string }> = [
  { type: 'theme', label: 'Theme Default' },
  { type: 'sports_car', label: 'Sports Car' },
  { type: 'pickup_truck', label: 'Pickup Truck' },
  { type: 'minivan', label: 'Minivan' },
  { type: 'jeep', label: 'Jeep' },
];

async function compressVehicleImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not load that image file.'));
      image.src = objectUrl;
    });

    const size = Math.min(img.width || 128, img.height || 128);
    const sx = Math.max(0, ((img.width || size) - size) / 2);
    const sy = Math.max(0, ((img.height || size) - size) / 2);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');

    const targetSizes = [128, 96, 72];
    const qualities = [0.85, 0.72, 0.55, 0.4];

    for (const dim of targetSizes) {
      canvas.width = dim;
      canvas.height = dim;
      ctx.clearRect(0, 0, dim, dim);
      ctx.drawImage(img, sx, sy, size, size, 0, 0, dim, dim);

      for (const q of qualities) {
        const webp = canvas.toDataURL('image/webp', q);
        if (webp.length <= 45000 && webp.startsWith('data:image/webp')) {
          return webp;
        }
        const jpeg = canvas.toDataURL('image/jpeg', q);
        if (jpeg.length <= 45000) {
          return jpeg;
        }
      }
    }

    const fallback = canvas.toDataURL('image/jpeg', 0.3);
    if (fallback.length > 52000) {
      throw new Error('Image is still too large after compression. Try a simpler image.');
    }
    return fallback;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const VehicleIconPicker: React.FC<VehicleIconPickerProps> = ({
  theme,
  value,
  onChange,
  themedStyle = false,
  compact = false,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const t = THEMES[theme];
  const currentType: VehicleIconType = value?.type || 'theme';
  const hasCustom = Boolean(value?.customImageUrl);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await compressVehicleImageFile(file);
      onChange({ type: 'custom', customImageUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const baseCardCls = themedStyle
    ? `${t.surfaceMutedBg} ${t.textPrimary}`
    : 'bg-slate-50 text-slate-900';

  const unselectedBorderCls = themedStyle
    ? `${t.borderColor} opacity-90 hover:opacity-100`
    : 'border-slate-200 hover:border-slate-300';

  const selectedBorderCls = themedStyle
    ? `border-2 ring-2 ${t.accentRing}`
    : 'border-2 border-amber-500 bg-amber-50/70';

  return (
    <div className="space-y-2">
      <div
        className={`grid ${
          compact ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
        } gap-2.5`}
      >
        {PRESET_OPTIONS.map((opt) => {
          const isSelected = currentType === opt.type;
          const previewLabel =
            opt.type === 'theme' ? t.vehicleLabel : opt.label;
          return (
            <button
              key={opt.type}
              type="button"
              onClick={() =>
                onChange({
                  type: opt.type,
                  ...(value?.customImageUrl ? { customImageUrl: value.customImageUrl } : {}),
                })
              }
              className={`rounded-2xl border p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer min-h-[86px] ${baseCardCls} ${
                isSelected ? selectedBorderCls : unselectedBorderCls
              }`}
            >
              <TripVehicleIllustration
                theme={theme}
                vehicleIcon={{ type: opt.type }}
                className="w-10 h-10 shrink-0"
              />
              <span className="text-xs font-semibold leading-tight">
                {opt.type === 'theme' ? 'Theme Default' : opt.label}
              </span>
              {opt.type === 'theme' && !compact && (
                <span
                  className={`text-[10px] leading-tight truncate max-w-full ${
                    themedStyle ? t.textSecondary : 'text-slate-500'
                  }`}
                >
                  {previewLabel}
                </span>
              )}
            </button>
          );
        })}

        {/* Upload Your Own Custom Icon */}
        <label
          className={`rounded-2xl border p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer min-h-[86px] ${baseCardCls} ${
            currentType === 'custom' && hasCustom ? selectedBorderCls : unselectedBorderCls
          }`}
        >
          {hasCustom ? (
            <TripVehicleIllustration
              theme={theme}
              vehicleIcon={{ type: 'custom', customImageUrl: value?.customImageUrl }}
              className="w-10 h-10 shrink-0"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border border-dashed ${
                themedStyle
                  ? `${t.borderColor} ${t.surfaceBg}`
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <Upload className="w-4 h-4" />
            </div>
          )}
          <span className="text-xs font-semibold leading-tight">
            {uploading
              ? 'Uploading...'
              : hasCustom
                ? 'Custom Icon'
                : 'Upload Photo'}
          </span>
          {hasCustom && !compact && (
            <span
              className={`text-[10px] underline ${
                themedStyle ? t.textSecondary : 'text-slate-500'
              }`}
            >
              Change Image
            </span>
          )}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>
      </div>

      {hasCustom && currentType !== 'custom' && (
        <button
          type="button"
          onClick={() =>
            onChange({
              type: 'custom',
              customImageUrl: value?.customImageUrl,
            })
          }
          className={`text-xs font-semibold underline cursor-pointer ${
            themedStyle ? t.accentText : 'text-amber-700'
          }`}
        >
          Use saved custom photo instead
        </button>
      )}

      {uploadError && (
        <p className="text-xs font-semibold text-rose-500">{uploadError}</p>
      )}
    </div>
  );
};
