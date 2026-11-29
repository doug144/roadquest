import React, { useEffect, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search } from 'lucide-react';
import { THEMES } from '../data/themes';
import {
  GOOGLE_MAPS_LANGUAGE,
  GOOGLE_MAPS_LIBRARIES,
  GOOGLE_MAPS_REGION,
} from '../lib/googleMaps';
import type { ThemeId } from '../types/trip';

export interface SelectedPlaceResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
}

interface PlaceFieldsResult {
  displayName?: string;
  formattedAddress?: string;
  id?: string;
  location?: {
    lat: number | (() => number);
    lng: number | (() => number);
  };
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface AutocompleteSuggestionItem {
  placePrediction?: {
    text: { text: string };
    toPlace: () => PlaceFieldsResult;
  };
}

interface PlacesLibraryLike {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (opts: {
      input: string;
      sessionToken: unknown;
    }) => Promise<{ suggestions?: AutocompleteSuggestionItem[] }>;
  };
}

const MIN_AUTOCOMPLETE_CHARS = 3;
const AUTOCOMPLETE_DEBOUNCE_MS = 480;

const AutocompleteInner: React.FC<{
  onPlaceSelected: (place: SelectedPlaceResult) => void;
  placeholder?: string;
  theme?: ThemeId;
}> = ({ onPlaceSelected, placeholder = 'Search city, park, or landmark...', theme }) => {
  const t = theme ? THEMES[theme] : null;
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const sessionTokenRef = useRef<unknown>(null);
  const queryCacheRef = useRef<Record<string, AutocompleteSuggestionItem[]>>({});

  const fetchSuggestions = React.useCallback(
    (rawQuery: string, forceImmediate = false) => {
      const clean = rawQuery.trim();
      const minChars = forceImmediate ? 2 : MIN_AUTOCOMPLETE_CHARS;
      if (!placesLib || clean.length < minChars) {
        setSuggestions([]);
        return;
      }

      const cacheKey = clean.toLowerCase();
      if (queryCacheRef.current[cacheKey]) {
        setSuggestions(queryCacheRef.current[cacheKey]);
        return;
      }

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      setLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: clean,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          const list = res.suggestions || [];
          queryCacheRef.current[cacheKey] = list;
          setSuggestions(list);
        })
        .catch((err: unknown) => {
          const msg = String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSuggestions([]);
        })
        .finally(() => setLoading(false));
    },
    [placesLib]
  );

  useEffect(() => {
    const clean = query.trim();
    if (!placesLib || clean.length < MIN_AUTOCOMPLETE_CHARS) {
      setSuggestions([]);
      return;
    }

    const cacheKey = clean.toLowerCase();
    if (queryCacheRef.current[cacheKey]) {
      setSuggestions(queryCacheRef.current[cacheKey]);
      return;
    }

    const timer = setTimeout(() => {
      fetchSuggestions(clean);
    }, AUTOCOMPLETE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [placesLib, query, fetchSuggestions]);

  const handleSelect = async (suggestion: AutocompleteSuggestionItem) => {
    if (!suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
      });

      const loc = place.location;
      if (loc) {
        const rawLat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const rawLng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
          const displayName =
            typeof place.displayName === 'string' && place.displayName.trim()
              ? place.displayName.trim()
              : String(suggestion.placePrediction.text.text || 'Selected Stop').trim();
          const address =
            typeof place.formattedAddress === 'string' ? place.formattedAddress.trim() : '';
          onPlaceSelected({
            name: displayName.slice(0, 120),
            address: address.slice(0, 240),
            lat: rawLat,
            lng: rawLng,
            ...(typeof place.id === 'string' && place.id.trim()
              ? { placeId: place.id.trim().slice(0, 200) }
              : {}),
          });
        }
      }
    } catch (err) {
      const msg = String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('429')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    } finally {
      setQuery('');
      setSuggestions([]);
      sessionTokenRef.current = null;
    }
  };

  const trimmedLen = query.trim().length;

  const inputCls = t
    ? `w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-sm focus:outline-none focus:ring-2 ${t.accentRing}`
    : 'w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500';
  const secondaryTextCls = t ? t.textSecondary : 'text-slate-500';

  return (
    <div className="relative">
      <div className="relative flex items-center gap-1.5">
        <div className="relative flex-1 flex items-center">
          <Search
            className={`w-4 h-4 ${t ? t.textSecondary : 'text-slate-400'} absolute left-3.5 pointer-events-none`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && trimmedLen >= 2) {
                e.preventDefault();
                fetchSuggestions(query, true);
              }
            }}
            placeholder={placeholder}
            className={inputCls}
          />
        </div>
        {trimmedLen >= 2 && (
          <button
            type="button"
            onClick={() => fetchSuggestions(query, true)}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 ${
              t
                ? `${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} hover:opacity-90`
                : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
            }`}
          >
            Search
          </button>
        )}
      </div>

      {trimmedLen > 0 && trimmedLen < MIN_AUTOCOMPLETE_CHARS && !loading && (
        <div className={`mt-1 text-[11px] ${secondaryTextCls} px-2`}>
          Type {MIN_AUTOCOMPLETE_CHARS}+ characters (or press Enter) to search Places.
        </div>
      )}

      {loading && (
        <div className={`mt-1 text-xs ${secondaryTextCls} px-2`}>
          Searching Google Places...
        </div>
      )}

      {suggestions.length > 0 && (
        <ul
          className={`mt-1.5 rounded-xl border shadow-xl divide-y max-h-60 overflow-y-auto z-30 ${
            t
              ? `${t.borderColor} ${t.surfaceBg} divide-white/10`
              : 'border-slate-200 bg-white divide-slate-100'
          }`}
        >
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handleSelect(s)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-sm flex items-center gap-2.5 cursor-pointer ${
                  t
                    ? `${t.textPrimary} hover:opacity-85`
                    : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                <MapPin className={`w-4 h-4 ${t ? t.accentText : 'text-amber-600'} shrink-0`} />
                <span className="truncate">{s.placePrediction?.text.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const PlaceSearchInput: React.FC<{
  apiKey: string;
  isOnline: boolean;
  onPlaceSelected: (place: SelectedPlaceResult) => void;
  placeholder?: string;
  withApiProvider?: boolean;
  selectedPlace?: SelectedPlaceResult | null;
  onClear?: () => void;
  manualButtonLabel?: string;
  theme?: ThemeId;
}> = ({
  apiKey,
  isOnline,
  onPlaceSelected,
  placeholder,
  withApiProvider = false,
  selectedPlace,
  onClear,
  manualButtonLabel = 'Add Manual Waypoint',
  theme,
}) => {
  const [manualName, setManualName] = useState('');
  const [manualLat, setManualLat] = useState('37.0');
  const [manualLng, setManualLng] = useState('-122.0');
  const [forceManual, setForceManual] = useState(false);
  const t = theme ? THEMES[theme] : null;
  const accentBtnText = t?.isDark ? 'text-slate-950' : 'text-white';

  if (selectedPlace) {
    return (
      <div
        className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
          t?.isDark
            ? 'border-emerald-500/35 bg-emerald-950/50'
            : 'border-emerald-300 bg-emerald-50'
        }`}
      >
        <div className="min-w-0">
          <div
            className={`text-sm font-semibold truncate ${
              t?.isDark ? 'text-emerald-200' : 'text-emerald-950'
            }`}
          >
            {selectedPlace.name}
          </div>
          {selectedPlace.address && (
            <div
              className={`text-xs truncate ${
                t?.isDark ? 'text-emerald-300/80' : 'text-emerald-800'
              }`}
            >
              {selectedPlace.address}
            </div>
          )}
        </div>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold shrink-0 cursor-pointer ${
              t?.isDark
                ? 'bg-emerald-900/60 border-emerald-500/35 text-emerald-100 hover:bg-emerald-900'
                : 'bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-100'
            }`}
          >
            Change
          </button>
        )}
      </div>
    );
  }

  if (!apiKey || !isOnline || forceManual) {
    const manualInputCls = t
      ? `w-full min-h-[44px] px-3 rounded-lg border ${t.borderColor} ${t.surfaceBg} text-sm ${t.textPrimary} focus:outline-none focus:ring-2 ${t.accentRing}`
      : 'w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900';
    return (
      <div
        className={`space-y-2 rounded-xl border p-3 ${
          t ? `${t.borderColor} ${t.surfaceMutedBg}` : 'border-slate-200 bg-slate-50'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-medium ${t ? t.textSecondary : 'text-slate-600'}`}>
            {!apiKey || !isOnline ? 'Offline / Manual Stop Entry' : 'Manual Stop Entry'}
          </span>
          {apiKey && isOnline && (
            <button
              type="button"
              onClick={() => setForceManual(false)}
              className={`text-xs font-semibold underline cursor-pointer ${
                t ? t.accentText : 'text-amber-700'
              }`}
            >
              Back to Search
            </button>
          )}
        </div>
        <input
          type="text"
          value={manualName}
          onChange={(e) => setManualName(e.target.value)}
          placeholder={placeholder || 'Stop name (e.g. Dinosaur Park)'}
          className={manualInputCls}
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            step="0.0001"
            value={manualLat}
            onChange={(e) => setManualLat(e.target.value)}
            placeholder="Latitude"
            className={`${manualInputCls} font-mono-tabular`}
          />
          <input
            type="number"
            step="0.0001"
            value={manualLng}
            onChange={(e) => setManualLng(e.target.value)}
            placeholder="Longitude"
            className={`${manualInputCls} font-mono-tabular`}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            const cleanName = manualName.trim();
            if (!cleanName) return;
            const parsedLat = Number(manualLat);
            const parsedLng = Number(manualLng);
            const lat = Number.isFinite(parsedLat) ? Math.max(-85, Math.min(85, parsedLat)) : 37.0;
            const lng = Number.isFinite(parsedLng) ? Math.max(-180, Math.min(180, parsedLng)) : -122.0;
            onPlaceSelected({
              name: cleanName.slice(0, 120),
              address: 'Custom Waypoint',
              lat,
              lng,
            });
            setManualName('');
            setForceManual(false);
          }}
          className={`w-full min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer ${
            t ? `${t.accentBg} ${accentBtnText} hover:opacity-95` : 'bg-slate-900 text-white'
          }`}
        >
          {manualButtonLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {!withApiProvider ? (
        <AutocompleteInner
          onPlaceSelected={onPlaceSelected}
          placeholder={placeholder}
          theme={theme}
        />
      ) : (
        <APIProvider
          apiKey={apiKey}
          libraries={GOOGLE_MAPS_LIBRARIES}
          language={GOOGLE_MAPS_LANGUAGE}
          region={GOOGLE_MAPS_REGION}
        >
          <AutocompleteInner
            onPlaceSelected={onPlaceSelected}
            placeholder={placeholder}
            theme={theme}
          />
        </APIProvider>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setForceManual(true)}
          className={`text-[11px] font-medium underline cursor-pointer ${
            t ? `${t.textSecondary} hover:opacity-80` : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Enter coordinates manually
        </button>
      </div>
    </div>
  );
};
