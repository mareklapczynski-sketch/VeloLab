import React, { useMemo, useState } from 'react';
import { Box, CheckCircle2, PlayCircle } from 'lucide-react';
import { TREX_BANDS, TREX_EXERCISES } from '../data/trexExercises';
import { getPlanDay, PLAN_DAYS, StrengthSessionKey } from '../data/studio260Plan';
import { AthleteProfile, CalendarWorkoutEvent, TrexBandColor, TrexSessionLog } from '../types/training';
import { StrengthPlannerView } from './StrengthPlannerView';
import { StrengthSessionGuide } from './StrengthSessionGuide';
import { TrexScene3D } from './TrexScene3D';
import { TrexVideoPlayer } from './TrexVideoPlayer';

interface TrexModuleViewProps {
  logs: TrexSessionLog[];
  onLogSession: (log: Omit<TrexSessionLog, 'id' | 'ownerId'>) => Promise<void>;
  calendarEvents?: CalendarWorkoutEvent[];
  profile: AthleteProfile;
  onAddPlannerSessions: (
    events: Array<Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>>,
    replaceEventIds: string[]
  ) => Promise<void>;
}

export const TrexModuleView: React.FC<TrexModuleViewProps> = ({
  logs,
  onLogSession,
  calendarEvents = [],
  profile,
  onAddPlannerSessions,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  // Najbliższa zaplanowana sesja siłowa z kalendarza (A lub B)
  const nextStrength = useMemo(
    () =>
      calendarEvents
        .filter((e) => e.strengthSession && e.date >= todayIso && e.status === 'planned')
        .sort((a, b) => a.date.localeCompare(b.date))[0],
    [calendarEvents, todayIso]
  );
  const [sessionTab, setSessionTab] = useState<StrengthSessionKey>(
    nextStrength?.strengthSession || 'A'
  );
  const nextStrengthWeek =
    getPlanDay(nextStrength?.planDayId)?.week ??
    PLAN_DAYS.find((d) => d.date >= todayIso)?.week;

  const [selectedExId, setSelectedExId] = useState<string>(TREX_EXERCISES[0].id);
  const [viewTab, setViewTab] = useState<'3d' | 'video'>('3d');
  const [selectedBands, setSelectedBands] = useState<TrexBandColor[]>(
    TREX_EXERCISES[0].recommendedBands
  );
  const [sets, setSets] = useState<number>(TREX_EXERCISES[0].sets);
  const [reps, setReps] = useState<number>(TREX_EXERCISES[0].reps);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const exercise = useMemo(
    () => TREX_EXERCISES.find((e) => e.id === selectedExId) || TREX_EXERCISES[0],
    [selectedExId]
  );

  const totalResistanceKg = useMemo(() => {
    return Number(
      selectedBands
        .reduce((sum, color) => {
          const spec = TREX_BANDS.find((b) => b.id === color);
          return sum + (spec?.resistanceKg ?? 0);
        }, 0)
        .toFixed(1)
    );
  }, [selectedBands]);

  const handleSelectExercise = (id: string) => {
    const found = TREX_EXERCISES.find((e) => e.id === id);
    setSelectedExId(id);
    if (found) {
      setSelectedBands(found.recommendedBands);
      setSets(found.sets);
      setReps(found.reps);
    }
    setSavedNotice(null);
  };

  const toggleBand = (color: TrexBandColor) => {
    setSelectedBands((prev) => {
      if (prev.includes(color)) {
        if (prev.length <= 1) return prev;
        return prev.filter((c) => c !== color);
      }
      return [...prev, color];
    });
  };

  const handleSaveLog = async () => {
    setSaving(true);
    try {
      await onLogSession({
        exerciseId: exercise.id,
        exerciseName: exercise.title,
        bandColors: selectedBands,
        totalResistanceKg,
        sets,
        reps,
        completedDate: new Date().toISOString().slice(0, 10),
      });
      setSavedNotice(
        `Zapisano serię: ${exercise.title} (${sets}×${reps}, opór ${totalResistanceKg} kg).`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Plan siłowy: ćwiczenia sesji A i B */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Plan siłowy — ćwiczenia</h2>
            <p className="mt-1 text-sm text-slate-600">
              {nextStrength
                ? `Najbliższa sesja: ${nextStrength.title} · ${new Date(`${nextStrength.date}T12:00:00`).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}`
                : 'Dwie sesje obwodowe z ekspanderami Trex, wykonywane naprzemiennie (A w poniedziałek, B w piątek).'}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
            {(['A', 'B'] as StrengthSessionKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSessionTab(k)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md ${
                  sessionTab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sesja {k}
              </button>
            ))}
          </div>
        </div>
        <StrengthSessionGuide key={sessionTab} sessionKey={sessionTab} week={nextStrengthWeek} />
      </section>

      <StrengthPlannerView
        profile={profile}
        calendarEvents={calendarEvents}
        onAddToCalendar={onAddPlannerSessions}
      />

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Moduł Siłowy z Taśmami TREX (Neon Trex Sport 4,6–22,8 kg)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Interaktywny model 3D wykonywania ćwiczeń i montażu kotwicy drzwiowej oraz instrukcje
            wideo dla każdego ćwiczenia uzupełniającego pod kolarstwo szosowe.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewTab('3d')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewTab === '3d' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span>Model 3D (Ruch i Montaż)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewTab('video')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewTab === 'video' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>Instrukcja Wideo</span>
          </button>
        </div>
      </div>

      {/* Band Stack Selector (Real Neon Trex Sport Kit 4.6..22.8 kg, combined up to 68.2 kg) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-900">
            Dobór i łączenie taśm Neon Trex Sport (karabińczyki stalowe)
          </div>
          <p className="text-xs text-slate-500">
            Kliknij wybrane kolory, aby spiąć kilka gum równolegle i dopasować opór w modelu 3D.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TREX_BANDS.map((band) => {
            const active = selectedBands.includes(band.id);
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => toggleBand(band.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: band.hex }}
                />
                <span className="font-mono-tabular">{band.resistanceKg} kg</span>
              </button>
            );
          })}

          <div className="pl-2 font-mono-tabular text-sm font-bold text-orange-600 whitespace-nowrap">
            Suma: {totalResistanceKg} kg
          </div>
        </div>
      </div>

      {/* Main Grid: Exercise Picker + 3D/Video Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Exercise List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {TREX_EXERCISES.map((ex, idx) => {
            const isSelected = ex.id === exercise.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleSelectExercise(ex.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  isSelected ? 'bg-orange-50/75' : 'hover:bg-slate-50'
                }`}
              >
                <div className="text-[11px] text-slate-500">
                  0{idx + 1}. {ex.attachment === 'ankle_straps' ? 'Opaska na kostkę' : 'Uchwyty piankowe'} ·{' '}
                  {ex.sets}×{ex.reps}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">{ex.title}</div>
                <div className="mt-0.5 text-xs text-slate-600 line-clamp-1">{ex.targetMuscles}</div>
              </button>
            );
          })}
        </div>

        {/* Right 3D / Video + Coaching Details */}
        <div className="lg:col-span-8 space-y-6">
          {viewTab === '3d' ? (
            <TrexScene3D exercise={exercise} selectedBands={selectedBands} />
          ) : (
            <TrexVideoPlayer exercise={exercise} selectedBands={selectedBands} />
          )}

          {/* Mounting & Execution Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Instrukcja montażu taśmy i akcesoriów
              </h2>
              <p className="text-xs font-medium text-orange-700">
                {exercise.anchorLabel} · {exercise.attachmentLabel}
              </p>
              <ol className="space-y-2 text-xs text-slate-700 leading-relaxed list-decimal list-inside">
                {exercise.mountingSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Technika wykonania i korzyść kolarska
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">{exercise.cyclingBenefit}</p>
              <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc list-inside">
                {exercise.executionCues.map((cue, i) => (
                  <li key={i}>{cue}</li>
                ))}
              </ul>
              <p className="pt-1 text-xs font-medium text-slate-800">
                Oddech: {exercise.breathingCue}
              </p>
            </div>
          </div>

          {/* Log Session Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Serie</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={sets}
                  onChange={(e) => setSets(Number(e.target.value) || 3)}
                  className="w-16 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Powtórzenia</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={reps}
                  onChange={(e) => setReps(Number(e.target.value) || 12)}
                  className="w-16 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <span className="block text-slate-500 mb-1">Tempo / Przerwa</span>
                <span className="font-mono-tabular font-semibold text-slate-800">
                  {exercise.tempo} · {exercise.restSec}s
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveLog}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Zapisywanie...' : 'Zapisz wykonanie ćwiczenia'}</span>
            </button>
          </div>

          {savedNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {savedNotice}
            </div>
          )}

          {/* Recent TREX Logs */}
          {logs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Ostatnie sesje z taśmami TREX ({logs.length})
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {logs.slice(0, 6).map((l) => (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-800 truncate">{l.exerciseName}</span>
                    <span className="font-mono-tabular text-slate-600 shrink-0">
                      {l.completedDate} · {l.sets}×{l.reps} · {l.totalResistanceKg} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
