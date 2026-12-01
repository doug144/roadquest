import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy, FileJson, Moon, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { THEMES } from '../data/themes';
import {
  buildManualGeminiPromptForStop,
  formatWaypointGuideAsJson,
  parseWaypointGuideJson,
} from '../lib/geminiWaypoint';
import { formatTripDateCompact, getDayDate } from '../lib/tripDates';
import type { MarkerCategory, ThemeId, TriviaQuestion, WaypointStop } from '../types/trip';

const MARKER_CATEGORIES: Array<{ id: MarkerCategory; label: string }> = [
  { id: 'start', label: 'Start Flag' },
  { id: 'dino', label: 'Dinosaur' },
  { id: 'snack', label: 'Snack Stop' },
  { id: 'scenic', label: 'Scenic View' },
  { id: 'fuel', label: 'Fuel / Rest' },
  { id: 'castle', label: 'Castle / Park' },
  { id: 'rocket', label: 'Rocket / Space' },
  { id: 'ocean', label: 'Ocean / Cove' },
  { id: 'destination', label: 'Final Goal' },
];

interface StopStoryTriviaEditorProps {
  stop: WaypointStop;
  isEndpoint?: boolean;
  isOvernight?: boolean;
  nextStopDayNumber?: number;
  totalDays: number;
  tripDate?: string;
  dayDates?: Record<string, string>;
  theme?: ThemeId;
  isOnline: boolean;
  generating: boolean;
  onGenerateWithGemini: () => void;
  onSave: (patch: Partial<WaypointStop>) => Promise<void> | void;
}

export const StopStoryTriviaEditor: React.FC<StopStoryTriviaEditorProps> = ({
  stop,
  isEndpoint = false,
  isOvernight = false,
  nextStopDayNumber,
  totalDays,
  tripDate,
  dayDates,
  theme = 'dino',
  isOnline,
  generating,
  onGenerateWithGemini,
  onSave,
}) => {
  const defaultStopDuration =
    typeof stop.stopDurationMinutes === 'number' &&
    Number.isFinite(stop.stopDurationMinutes)
      ? Math.max(0, Math.min(720, Math.round(stop.stopDurationMinutes)))
      : isEndpoint
        ? 0
        : 15;

  const [customLabel, setCustomLabel] = useState(stop.customLabel || '');
  const [markerCategory, setMarkerCategory] = useState<MarkerCategory>(stop.markerCategory);
  const [dayNumber, setDayNumber] = useState<number>(Math.max(1, stop.dayNumber || 1));
  const [stopDurationMinutes, setStopDurationMinutes] = useState<number>(defaultStopDuration);
  const [storyTitle, setStoryTitle] = useState(stop.storyTitle || '');
  const [storyBody, setStoryBody] = useState(stop.storyBody || '');
  const [funFacts, setFunFacts] = useState<string[]>(stop.funFacts || []);
  const [trivia, setTrivia] = useState<TriviaQuestion[]>(stop.trivia || []);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  // Manual Gemini-format JSON import drawer state
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonNotice, setJsonNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const t = THEMES[theme] || THEMES.dino;
  const accentBtnText = t.isDark ? 'text-slate-950' : 'text-white';
  const fieldCls = `border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} focus:outline-none focus:ring-2 ${t.accentRing}`;
  const secondaryBtnCls = `border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} hover:opacity-90`;
  const deleteBtnCls = t.isDark
    ? 'border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
    : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50';

  const normalizedDraftDuration = Math.max(
    0,
    Math.min(720, Math.round(Number(stopDurationMinutes) || 0))
  );
  const effectiveIsOvernight =
    totalDays > 1 && !isEndpoint
      ? nextStopDayNumber !== undefined
        ? nextStopDayNumber > dayNumber
        : isOvernight
      : false;
  const effectiveSaveDuration = effectiveIsOvernight ? 0 : normalizedDraftDuration;

  const hasUnsavedChanges =
    customLabel !== (stop.customLabel || '') ||
    markerCategory !== stop.markerCategory ||
    dayNumber !== Math.max(1, stop.dayNumber || 1) ||
    (!effectiveIsOvernight && normalizedDraftDuration !== defaultStopDuration) ||
    storyTitle !== (stop.storyTitle || '') ||
    storyBody !== (stop.storyBody || '') ||
    JSON.stringify(funFacts) !== JSON.stringify(stop.funFacts || []) ||
    JSON.stringify(trivia) !== JSON.stringify(stop.trivia || []);

  // Sync draft when external updates (like Gemini generation or stop switch) occur
  useEffect(() => {
    setCustomLabel(stop.customLabel || '');
    setMarkerCategory(stop.markerCategory);
    setDayNumber(Math.max(1, stop.dayNumber || 1));
    setStopDurationMinutes(defaultStopDuration);
    setStoryTitle(stop.storyTitle || '');
    setStoryBody(stop.storyBody || '');
    setFunFacts(stop.funFacts || []);
    setTrivia(stop.trivia || []);
  }, [
    stop.id,
    stop.customLabel,
    stop.markerCategory,
    stop.dayNumber,
    defaultStopDuration,
    stop.storyTitle,
    stop.storyBody,
    stop.funFacts,
    stop.trivia,
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanedFacts = funFacts.map((f) => f.trim()).filter(Boolean);
      const cleanedTrivia = trivia
        .map((q) => ({
          ...q,
          question: q.question.trim(),
          options: q.options.map((o) => o.trim()).filter(Boolean),
          explanation: q.explanation.trim(),
        }))
        .filter((q) => q.question.length > 0 && q.options.length >= 2)
        .map((q) => ({
          ...q,
          correctIndex: Math.max(0, Math.min(q.options.length - 1, q.correctIndex)),
        }));

      await onSave({
        customLabel: customLabel.trim() || stop.name,
        markerCategory,
        dayNumber: Math.max(1, Math.min(totalDays, dayNumber)),
        stopDurationMinutes: effectiveSaveDuration,
        storyTitle: storyTitle.trim() || `Exploring ${stop.name}`,
        storyBody: storyBody.trim(),
        funFacts: cleanedFacts,
        trivia: cleanedTrivia,
      });
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const addFunFact = () => {
    setFunFacts((prev) => [...prev, '']);
  };

  const addCustomTriviaQuestion = () => {
    setTrivia((prev) => [
      ...prev,
      {
        id: `trv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        question: '',
        options: ['', '', ''],
        correctIndex: 0,
        explanation: '',
      },
    ]);
  };

  const copyTextToClipboard = async (text: string, label: string) => {
    setJsonError(null);
    try {
      await navigator.clipboard.writeText(text);
      setJsonNotice(`${label} copied to clipboard.`);
      window.setTimeout(() => setJsonNotice(null), 2600);
    } catch {
      setJsonInput(text);
      setJsonNotice(`${label} placed in the box below (clipboard access unavailable).`);
    }
  };

  const applyImportedJson = async (alsoSave: boolean) => {
    setJsonError(null);
    setJsonNotice(null);
    try {
      const parsed = parseWaypointGuideJson(jsonInput, stop.name);
      const nextTitle = parsed.storyTitle ?? storyTitle;
      const nextBody = parsed.storyBody ?? storyBody;
      const nextFacts = parsed.funFacts !== undefined ? parsed.funFacts : funFacts;
      const nextTrivia = parsed.trivia !== undefined ? parsed.trivia : trivia;

      setStoryTitle(nextTitle);
      setStoryBody(nextBody);
      setFunFacts(nextFacts);
      setTrivia(nextTrivia);

      if (alsoSave) {
        setSaving(true);
        try {
          await onSave({
            customLabel: customLabel.trim() || stop.name,
            markerCategory,
            dayNumber: Math.max(1, Math.min(totalDays, dayNumber)),
            stopDurationMinutes: effectiveSaveDuration,
            storyTitle: nextTitle.trim() || `Exploring ${stop.name}`,
            storyBody: nextBody.trim(),
            funFacts: nextFacts.map((f) => f.trim()).filter(Boolean),
            trivia: nextTrivia,
          });
          setShowJsonImport(false);
          setJsonInput('');
          setSavedFlash(true);
          window.setTimeout(() => setSavedFlash(false), 2000);
        } finally {
          setSaving(false);
        }
      } else {
        setJsonNotice(
          `Loaded ${nextFacts.length} fun fact${nextFacts.length === 1 ? '' : 's'} & ${nextTrivia.length} trivia question${nextTrivia.length === 1 ? '' : 's'} into the fields below. Tap Save Story & Trivia when ready.`
        );
      }
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Could not parse JSON.');
    }
  };

  const handleJsonFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setJsonInput(reader.result);
        setJsonNotice(`Loaded "${file.name}". Review or click Import & Save.`);
      }
    };
    reader.onerror = () => {
      setJsonError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className={`rounded-xl ${t.surfaceMutedBg} border ${t.borderColor} p-4 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs font-semibold ${t.textPrimary} flex items-center gap-1.5`}>
          <BookOpen className={`w-4 h-4 ${t.accentText}`} />
          <span>
            Stop Details, Story ({funFacts.filter((f) => f.trim()).length} facts) &amp; Trivia ({trivia.length})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowJsonImport((v) => !v);
              setJsonError(null);
              setJsonNotice(null);
            }}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showJsonImport
                ? `${t.accentBg} ${accentBtnText} border-transparent`
                : secondaryBtnCls
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            disabled={!isOnline || generating}
            onClick={onGenerateWithGemini}
            className={`min-h-[44px] px-3.5 rounded-xl ${t.accentBg} ${accentBtnText} hover:opacity-95 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>
              {generating
                ? 'Generating...'
                : trivia.length > 0
                  ? 'Regenerate with Gemini'
                  : 'Generate with Gemini'}
            </span>
          </button>
        </div>
      </div>

      {showJsonImport && (
        <div className={`rounded-xl border ${t.borderColor} ${t.surfaceBg} p-3.5 space-y-3`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className={`text-xs font-bold ${t.textPrimary} flex items-center gap-1.5`}>
                <FileJson className={`w-4 h-4 ${t.accentText}`} />
                <span>Manual Gemini-Format JSON Import</span>
              </h4>
              <p className={`text-[11px] ${t.textSecondary} mt-0.5`}>
                Paste JSON with <code className="font-mono">storyTitle</code>,{' '}
                <code className="font-mono">storyBody</code>,{' '}
                <code className="font-mono">funFacts</code>, and{' '}
                <code className="font-mono">trivia</code> (markdown <code className="font-mono">```json</code> fences are OK).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJsonImport(false)}
              aria-label="Close JSON import"
              className={`min-h-[36px] min-w-[36px] rounded-lg ${t.textSecondary} hover:opacity-80 flex items-center justify-center cursor-pointer`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleJsonFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`min-h-[38px] px-3 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .json File</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void copyTextToClipboard(
                  buildManualGeminiPromptForStop({
                    name: stop.name,
                    address: stop.address,
                    lat: stop.lat,
                    lng: stop.lng,
                    theme,
                    customLabel: customLabel || stop.customLabel,
                  }),
                  'Gemini prompt'
                )
              }
              className={`min-h-[38px] px-3 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Prompt for Gemini</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void copyTextToClipboard(
                  formatWaypointGuideAsJson({
                    storyTitle: storyTitle || `Exploring ${stop.name}`,
                    storyBody,
                    funFacts,
                    trivia,
                  }),
                  'Current stop JSON'
                )
              }
              className={`min-h-[38px] px-3 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} hover:opacity-90 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Current JSON</span>
            </button>
          </div>

          <textarea
            rows={7}
            value={jsonInput}
            onChange={(e) => {
              setJsonInput(e.target.value);
              setJsonError(null);
            }}
            placeholder={JSON.stringify(
              {
                storyTitle: `Adventure at ${stop.name}`,
                storyBody: 'A fun 3-5 sentence story for kids ages 4-12...',
                funFacts: ['Fun fact #1', 'Fun fact #2'],
                trivia: [
                  {
                    question: 'Sample multiple-choice question?',
                    options: ['Choice A', 'Choice B', 'Choice C', 'Choice D'],
                    correctIndex: 0,
                    explanation: 'Short explanation of the correct answer.',
                  },
                ],
              },
              null,
              2
            )}
            className={`w-full p-2.5 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} font-mono text-base sm:text-xs leading-relaxed focus:outline-none focus:ring-2 ${t.accentRing}`}
          />

          {jsonError && (
            <p className={`text-xs font-semibold ${t.isDark ? 'text-rose-400' : 'text-rose-600'}`}>
              {jsonError}
            </p>
          )}
          {jsonNotice && (
            <p className={`text-xs font-semibold ${t.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
              {jsonNotice}
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
            <button
              type="button"
              disabled={!jsonInput.trim() || saving}
              onClick={() => void applyImportedJson(false)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${secondaryBtnCls}`}
            >
              Apply to Editor Fields
            </button>
            <button
              type="button"
              disabled={!jsonInput.trim() || saving}
              onClick={() => void applyImportedJson(true)}
              className={`min-h-[42px] px-4 rounded-xl ${t.accentBg} ${accentBtnText} hover:opacity-95 text-xs font-bold cursor-pointer disabled:opacity-50`}
            >
              {saving ? 'Saving...' : 'Import & Save Now'}
            </button>
          </div>
        </div>
      )}

      {/* Label, Category, Stop Time & Optional Multi-Day Selector */}
      <div className={`grid grid-cols-1 ${totalDays > 1 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-2.5`}>
        <div>
          <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
            Marker Label
          </label>
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="Marker Label"
            className={`w-full min-h-[44px] px-3 rounded-lg text-base sm:text-xs ${fieldCls}`}
          />
        </div>

        <div>
          <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
            Pin Category
          </label>
          <select
            value={markerCategory}
            onChange={(e) => setMarkerCategory(e.target.value as MarkerCategory)}
            className={`w-full min-h-[44px] px-3 rounded-lg text-base sm:text-xs ${fieldCls}`}
          >
            {MARKER_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
            {effectiveIsOvernight ? 'Stop Status' : 'Stop Time (min)'}
          </label>
          {effectiveIsOvernight ? (
            <div
              className={`min-h-[44px] px-3 py-2 rounded-lg border ${t.borderColor} ${t.surfaceBg} flex items-center gap-2 text-xs font-semibold ${t.accentText}`}
            >
              <Moon className="w-4 h-4 shrink-0" />
              <span>Overnight (Day {dayNumber} end)</span>
            </div>
          ) : (
            <>
              <input
                type="number"
                min={0}
                max={720}
                step={5}
                value={stopDurationMinutes}
                onChange={(e) =>
                  setStopDurationMinutes(
                    Math.max(0, Math.min(720, Math.round(Number(e.target.value) || 0)))
                  )
                }
                className={`w-full min-h-[44px] px-3 rounded-lg font-mono-tabular text-base sm:text-xs ${fieldCls}`}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {[0, 15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setStopDurationMinutes(mins)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold border cursor-pointer ${
                      normalizedDraftDuration === mins
                        ? `${t.accentBg} ${accentBtnText} border-transparent`
                        : `${t.borderColor} ${t.surfaceBg} ${t.textSecondary} hover:opacity-90`
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {totalDays > 1 && (
          <div>
            <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
              Trip Day
            </label>
            <select
              value={Math.min(totalDays, dayNumber)}
              onChange={(e) => setDayNumber(Number(e.target.value) || 1)}
              className={`w-full min-h-[44px] px-3 rounded-lg text-base sm:text-xs ${fieldCls}`}
            >
              {Array.from({ length: totalDays }, (_, idx) => idx + 1).map((d) => {
                const dt = getDayDate({ tripDate, dayDates }, d);
                return (
                  <option key={d} value={d}>
                    Day {d}{dt ? ` · ${formatTripDateCompact(dt)}` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Full Story Title & Body */}
      <div className="space-y-2">
        <div>
          <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
            Story Title
          </label>
          <input
            type="text"
            value={storyTitle}
            onChange={(e) => setStoryTitle(e.target.value)}
            placeholder="e.g. Redwoods taller than skyscrapers"
            className={`w-full min-h-[44px] px-3 rounded-lg text-base sm:text-xs font-semibold ${fieldCls}`}
          />
        </div>
        <div>
          <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
            Full Kid Story (shown in tablet destination sheet)
          </label>
          <textarea
            rows={4}
            value={storyBody}
            onChange={(e) => setStoryBody(e.target.value)}
            placeholder="Write your own story for the kids, or generate one with Gemini..."
            className={`w-full p-2.5 rounded-lg text-base sm:text-xs leading-relaxed ${fieldCls}`}
          />
        </div>
      </div>

      {/* Fun Facts List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className={`text-[11px] font-semibold ${t.textSecondary}`}>
            Fun Facts ({funFacts.length})
          </label>
          <button
            type="button"
            onClick={addFunFact}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${secondaryBtnCls}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Fun Fact</span>
          </button>
        </div>

        {funFacts.length === 0 ? (
          <p className={`text-[11px] ${t.textSecondary} italic`}>
            No fun facts yet. Add one manually or generate with Gemini.
          </p>
        ) : (
          <div className="space-y-2">
            {funFacts.map((fact, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={fact}
                  onChange={(e) =>
                    setFunFacts((prev) =>
                      prev.map((f, i) => (i === idx ? e.target.value : f))
                    )
                  }
                  placeholder={`Fun fact #${idx + 1}`}
                  className={`flex-1 min-h-[44px] px-3 rounded-lg text-base sm:text-xs ${fieldCls}`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setFunFacts((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove fun fact"
                  className={`min-h-[44px] min-w-[44px] rounded-lg border flex items-center justify-center cursor-pointer ${deleteBtnCls}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trivia Questions Viewer / Editor / Creator */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className={`text-[11px] font-semibold ${t.textSecondary}`}>
            Trivia Questions ({trivia.length})
          </label>
          <button
            type="button"
            onClick={addCustomTriviaQuestion}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${secondaryBtnCls}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Trivia Question</span>
          </button>
        </div>

        {trivia.length === 0 ? (
          <p className={`text-[11px] ${t.textSecondary} italic`}>
            No trivia questions yet. Click &ldquo;Create Trivia Question&rdquo; to write your own, or use Gemini.
          </p>
        ) : (
          <div className="space-y-3">
            {trivia.map((q, qIdx) => (
              <div
                key={q.id}
                className={`rounded-xl border ${t.borderColor} ${t.surfaceBg} p-3 space-y-2`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold ${t.textSecondary}`}>
                    Question {qIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTrivia((prev) => prev.filter((item) => item.id !== q.id))
                    }
                    className={`text-[11px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer ${
                      t.isDark ? 'text-rose-400' : 'text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={q.question}
                  onChange={(e) =>
                    setTrivia((prev) =>
                      prev.map((item) =>
                        item.id === q.id ? { ...item, question: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Enter trivia question..."
                  className={`w-full min-h-[38px] px-2.5 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-xs font-semibold focus:outline-none focus:ring-2 ${t.accentRing}`}
                />

                <div className="space-y-1.5">
                  <div className={`text-[11px] ${t.textSecondary}`}>
                    Choices (select the correct answer circle):
                  </div>
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${q.id}`}
                        checked={q.correctIndex === oIdx}
                        onChange={() =>
                          setTrivia((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, correctIndex: oIdx }
                                : item
                            )
                          )
                        }
                        title="Mark as correct answer"
                        className="accent-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setTrivia((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? {
                                    ...item,
                                    options: item.options.map((o, i) =>
                                      i === oIdx ? e.target.value : o
                                    ),
                                  }
                                : item
                            )
                          )
                        }
                        placeholder={`Choice ${String.fromCharCode(65 + oIdx)}`}
                        className={`flex-1 min-h-[36px] px-2.5 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-xs focus:outline-none focus:ring-2 ${t.accentRing}`}
                      />
                      {q.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTrivia((prev) =>
                              prev.map((item) =>
                                item.id === q.id
                                  ? {
                                      ...item,
                                      options: item.options.filter((_, i) => i !== oIdx),
                                      correctIndex:
                                        item.correctIndex >= oIdx
                                          ? Math.max(0, item.correctIndex - 1)
                                          : item.correctIndex,
                                    }
                                  : item
                              )
                            )
                          }
                          aria-label="Remove choice"
                          className={`min-h-[36px] min-w-[32px] ${t.textSecondary} hover:text-rose-500 cursor-pointer`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {q.options.length < 4 && (
                    <button
                      type="button"
                      onClick={() =>
                        setTrivia((prev) =>
                          prev.map((item) =>
                            item.id === q.id
                              ? { ...item, options: [...item.options, ''] }
                              : item
                          )
                        )
                      }
                      className={`text-[11px] font-semibold ${t.accentText} hover:underline cursor-pointer`}
                    >
                      + Add another choice
                    </button>
                  )}
                </div>

                <div>
                  <label className={`block text-[11px] font-semibold ${t.textSecondary} mb-1`}>
                    Fun Explanation (shown after kids answer)
                  </label>
                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) =>
                      setTrivia((prev) =>
                        prev.map((item) =>
                          item.id === q.id
                            ? { ...item, explanation: e.target.value }
                            : item
                        )
                      )
                    }
                    placeholder="Why is this the right answer?"
                    className={`w-full min-h-[36px] px-2.5 rounded-lg border ${t.borderColor} ${t.surfaceMutedBg} ${t.textPrimary} text-xs focus:outline-none focus:ring-2 ${t.accentRing}`}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {hasUnsavedChanges ? (
          <span className={`text-[11px] font-semibold ${t.accentText}`}>
            Unsaved changes — tap Save so they appear on the tablet &amp; PDF.
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className={`w-full sm:w-auto min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
            hasUnsavedChanges
              ? `${t.accentBg} ${accentBtnText} hover:opacity-95 shadow-sm`
              : secondaryBtnCls
          }`}
        >
          <Check className="w-4 h-4" />
          <span>
            {saving
              ? 'Saving...'
              : savedFlash
                ? 'Saved Story & Trivia!'
                : hasUnsavedChanges
                  ? 'Save Story & Trivia*'
                  : 'Save Story & Trivia'}
          </span>
        </button>
      </div>
    </div>
  );
};
