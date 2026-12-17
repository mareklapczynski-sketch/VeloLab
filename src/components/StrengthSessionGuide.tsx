import React, { useState } from 'react';
import { ChevronDown, Dumbbell, Link2, Target } from 'lucide-react';
import {
  bandForWeek,
  STRENGTH_EXERCISES,
  STRENGTH_SESSION_TITLES,
  StrengthSessionKey,
} from '../data/studio260Plan';

interface StrengthSessionGuideProps {
  sessionKey: StrengthSessionKey;
  /** Tydzień planu – decyduje o zalecanych gumach (blok 3 / blok 4). */
  week?: number;
  /** Zwarty widok do okna szczegółów treningu. */
  compact?: boolean;
}

export const StrengthSessionGuide: React.FC<StrengthSessionGuideProps> = ({
  sessionKey,
  week,
  compact = false,
}) => {
  const exercises = STRENGTH_EXERCISES[sessionKey];
  const [openId, setOpenId] = useState<string | null>(compact ? null : exercises[0]?.id ?? null);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Dumbbell className="w-4 h-4 text-sky-600" />
        <h4 className="text-sm font-semibold text-slate-900">{STRENGTH_SESSION_TITLES[sessionKey]}</h4>
        <span className="text-xs text-slate-500">· {exercises.length} ćwiczenia, obwód</span>
      </div>

      <ol className="space-y-2">
        {exercises.map((ex, idx) => {
          const isOpen = openId === ex.id;
          return (
            <li key={ex.id} className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : ex.id)}
                className="w-full flex items-start justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                aria-expanded={isOpen}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    {ex.name.replace(/^\d+\.\s*/, `${idx + 1}. `)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    <span className="font-mono-tabular font-medium text-slate-800">{ex.reps}</span>
                    {' · '}
                    Guma: {bandForWeek(ex, week)}
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 mt-1 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="px-3.5 pb-3.5 space-y-3 text-xs text-slate-700 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3">
                    <div className="flex gap-2">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        <span className="font-medium text-slate-900">Zaczep: </span>
                        {ex.anchorLabel}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Dumbbell className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        <span className="font-medium text-slate-900">Uchwyt: </span>
                        {ex.attachmentLabel}
                      </span>
                    </div>
                  </div>

                  <p className="p-2.5 bg-slate-50 rounded-md leading-relaxed">{ex.mountNote}</p>

                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Ustawienie</div>
                    <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                      {ex.setupSteps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Wykonanie</div>
                    <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                      {ex.executionSteps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex gap-2 p-2.5 bg-orange-50 border border-orange-100 rounded-md leading-relaxed">
                    <Target className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <span className="font-medium text-slate-900">Dla kolarstwa: </span>
                      {ex.cyclingBenefit}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    Blok 3 (tyg. 9–12): {ex.bandBlock3} · Blok 4 (tyg. 13–16): {ex.bandBlock4}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
