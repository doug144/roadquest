import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Clock, HelpCircle, MapPin, Sparkles, Square, Volume2, X } from 'lucide-react';
import { THEMES } from '../data/themes';
import { playCelebrationFanfare, playTapChime, speakKidText, stopKidSpeech } from '../lib/audio';
import { formatDurationCompact, formatEtaTime } from '../lib/routeMath';
import type { ThemeId, WaypointStop } from '../types/trip';
import { ThemeArtworkCard, ThemeMascotCluster, WaypointMarkerBadge } from './ThemeArt';

export const DestinationSheet: React.FC<{
  stop: WaypointStop | null;
  theme: ThemeId;
  stopDurationMinutes?: number;
  isOvernight?: boolean;
  etaDate?: Date;
  minutesAway?: number;
  milesAway?: number;
  triviaAnswers?: Record<string, number>;
  onAnswerTrivia?: (stopId: string, questionId: string, choiceIndex: number) => void;
  onClose: () => void;
}> = ({
  stop,
  theme,
  stopDurationMinutes,
  isOvernight = false,
  etaDate,
  minutesAway = 0,
  milesAway = 0,
  triviaAnswers,
  onAnswerTrivia,
  onClose,
}) => {
  const [localAnswers, setLocalAnswers] = useState<Record<string, number>>({});
  const [readingStory, setReadingStory] = useState(false);
  const t = THEMES[theme];

  useEffect(() => {
    setLocalAnswers({});
    return () => {
      stopKidSpeech();
      setReadingStory(false);
    };
  }, [stop?.id]);

  if (!stop) return null;

  const handleToggleReadStory = () => {
    if (readingStory) {
      stopKidSpeech();
      setReadingStory(false);
      return;
    }
    const factsText =
      stop.funFacts.length > 0 ? ` Fun facts: ${stop.funFacts.join(' ')}` : '';
    const fullText = `${stop.name}. ${stop.storyTitle || ''}. ${stop.storyBody || ''}${factsText}`;
    setReadingStory(true);
    speakKidText(fullText, () => setReadingStory(false));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6">
      <div
        className={`w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl border ${t.borderColor} ${t.surfaceBg} ${t.textPrimary} shadow-2xl pb-safe`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-current/10 backdrop-blur-md bg-inherit">
          <div className="flex items-center gap-3 min-w-0">
            <WaypointMarkerBadge category={stop.markerCategory} active />
            <div className="min-w-0">
              <div className={`text-xs font-medium ${t.textSecondary} flex items-center gap-2 flex-wrap`}>
                <span>{stop.customLabel || 'Waypoint'}</span>
                {isOvernight ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold">Overnight</span>
                  </>
                ) : (
                  (stopDurationMinutes ?? stop.stopDurationMinutes ?? 0) > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {stopDurationMinutes ?? stop.stopDurationMinutes}m stop
                      </span>
                    </>
                  )
                )}
                {etaDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">ETA {formatEtaTime(etaDate)}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg sm:text-xl md:text-2xl font-bold truncate">
                {stop.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopKidSpeech();
              onClose();
            }}
            aria-label="Close destination details"
            className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center cursor-pointer shrink-0`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Storybook Theme Illustration */}
          <div className="relative">
            <ThemeArtworkCard
              theme={theme}
              className="w-full h-44 md:h-52"
              alt={`Artwork for ${stop.name}`}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className={`text-sm ${t.textSecondary} flex items-center gap-2`}>
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{stop.address || 'Along our road trip route'}</span>
              </div>
              <div className={`text-sm font-mono-tabular font-semibold ${t.accentText} flex items-center gap-2`}>
                <Clock className="w-4 h-4" />
                <span>
                  {minutesAway > 0
                    ? `${formatDurationCompact(minutesAway)} · ${milesAway.toFixed(1)} mi`
                    : 'Arrived / Passed'}
                </span>
              </div>
            </div>
          </div>

          {/* Where We're Going Story */}
          <section className={`rounded-2xl p-5 ${t.surfaceMutedBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h3 className="font-display text-lg font-bold flex items-center gap-2">
                <BookOpen className={`w-5 h-5 ${t.accentText}`} />
                <span>{stop.storyTitle || `About ${stop.name}`}</span>
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleReadStory}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    readingStory ? 'bg-rose-600 text-white' : `${t.accentBg} text-white`
                  }`}
                >
                  {readingStory ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Reading</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Read Aloud</span>
                    </>
                  )}
                </button>
                <ThemeMascotCluster theme={theme} />
              </div>
            </div>
            <p className={`text-base leading-relaxed ${t.textPrimary}`}>
              {stop.storyBody ||
                'An exciting stop along our adventure route! Look out the window as we get closer.'}
            </p>

            {stop.funFacts.length > 0 && (
              <div className="mt-4 pt-4 border-t border-current/10 space-y-2">
                <div className={`text-xs font-semibold ${t.accentText} flex items-center gap-1.5`}>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Explorer Fun Facts</span>
                </div>
                <ul className="space-y-1.5 text-sm leading-relaxed">
                  {stop.funFacts.map((fact, idx) => (
                    <li key={idx} className={t.textSecondary}>
                      {idx + 1}. {fact}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Interactive Destination Trivia Quiz */}
          {stop.trivia.length > 0 && (
            <section className="space-y-4">
              <h3 className="font-display text-lg font-bold flex items-center gap-2">
                <HelpCircle className={`w-5 h-5 ${t.accentText}`} />
                <span>Destination Trivia Challenge</span>
              </h3>

              {stop.trivia.map((q) => {
                const answerKey = `${stop.id}:${q.id}`;
                const picked =
                  triviaAnswers?.[answerKey] ??
                  triviaAnswers?.[q.id] ??
                  localAnswers[answerKey];
                const answered = picked !== undefined;
                const isCorrect = picked === q.correctIndex;

                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border ${t.borderColor} p-4 space-y-3`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-base">{q.question}</p>
                      <button
                        type="button"
                        onClick={() => {
                          const spoken = `${q.question} Choices: ${q.options.join(', or ')}`;
                          speakKidText(spoken);
                        }}
                        aria-label="Read trivia question aloud"
                        className={`min-h-[44px] min-w-[44px] rounded-xl ${t.surfaceMutedBg} flex items-center justify-center shrink-0 cursor-pointer`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt, idx) => {
                        const selectedThis = picked === idx;
                        const rightOption = idx === q.correctIndex;
                        let btnStyle = `${t.surfaceMutedBg} hover:opacity-90`;
                        if (answered) {
                          if (rightOption) {
                            btnStyle = 'bg-emerald-600 text-white';
                          } else if (selectedThis) {
                            btnStyle = 'bg-rose-600 text-white';
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (answered) return;
                              setLocalAnswers((prev) => ({ ...prev, [answerKey]: idx }));
                              onAnswerTrivia?.(stop.id, q.id, idx);
                              if (idx === q.correctIndex) {
                                playCelebrationFanfare();
                              } else {
                                playTapChime();
                              }
                            }}
                            className={`min-h-[44px] w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${btnStyle}`}
                          >
                            <span>{opt}</span>
                            {answered && rightOption && (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className={`text-sm ${isCorrect ? 'text-emerald-500 font-semibold' : t.textSecondary}`}>
                        {isCorrect ? 'Nice job! ' : 'Good guess! '}
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
