import React, { useState } from 'react';
import { ChevronDown, Target } from 'lucide-react';
import { getLibraryExercise, libraryGifUrls, MUSCLE_GROUP_LABELS } from '../data/strengthLibrary';

interface LibraryExerciseListProps {
  exercises: Array<{ exerciseId: string; prescription: string }>;
}

export const LibraryExerciseList: React.FC<LibraryExerciseListProps> = ({ exercises }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  return (
    <ol className="space-y-2">
      {exercises.map((item, idx) => {
        const ex = getLibraryExercise(item.exerciseId);
        if (!ex) return null;
        const { gifUrl, thumbUrl } = libraryGifUrls(ex);
        const isOpen = openIdx === idx;
        return (
          <li key={`${item.exerciseId}-${idx}`} className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50"
              aria-expanded={isOpen}
            >
              <img
                src={thumbUrl}
                alt=""
                loading="lazy"
                className="w-11 h-11 rounded-md bg-white border border-slate-100 object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.visibility = 'hidden';
                }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  {idx + 1}. {ex.name}
                </div>
                <div className="text-xs text-slate-600">
                  <span className="font-mono-tabular font-medium text-slate-800">{item.prescription}</span>
                  {' · '}
                  {MUSCLE_GROUP_LABELS[ex.group]}
                  {ex.equipment === 'guma' ? ' · guma' : ''}
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isOpen && (
              <div className="px-3 pb-3 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3 text-xs text-slate-700">
                <img
                  src={gifUrl}
                  alt={`Animacja: ${ex.name}`}
                  loading="lazy"
                  className="w-full max-w-[200px] aspect-square object-contain bg-white rounded-lg border border-slate-100"
                />
                <div className="space-y-2">
                  <p>
                    <span className="font-medium text-slate-900">Technika: </span>
                    {ex.cue}
                  </p>
                  <p className="flex gap-2 p-2 bg-orange-50 border border-orange-100 rounded-md">
                    <Target className="w-3.5 h-3.5 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <span className="font-medium text-slate-900">Dla kolarstwa: </span>
                      {ex.why}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">Animacja: ExerciseGymGifsDB</p>
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
};
