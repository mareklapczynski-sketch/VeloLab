import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CalendarCheck, Sparkles } from 'lucide-react';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  FormLevel,
  TrainerWorkout,
  TrainingGoal,
  TrainingPlan,
} from '../types/training';
import {
  FORM_LABELS,
  generateTrainingPlanFromSurvey,
  GOAL_LABELS,
  PlanSurveyInput,
} from '../utils/planGenerator';

interface PlanSurveyViewProps {
  uid: string;
  profile: AthleteProfile;
  workouts: TrainerWorkout[];
  googleCalendarConnected: boolean;
  onGenerateAndSavePlan: (
    survey: PlanSurveyInput,
    plan: TrainingPlan,
    events: CalendarWorkoutEvent[],
    syncGoogleCalendar: boolean
  ) => Promise<void>;
}

const WEEKDAYS = [
  { id: 1, short: 'Pn', full: 'Poniedziałek' },
  { id: 2, short: 'Wt', full: 'Wtorek' },
  { id: 3, short: 'Śr', full: 'Środa' },
  { id: 4, short: 'Cz', full: 'Czwartek' },
  { id: 5, short: 'Pt', full: 'Piątek' },
  { id: 6, short: 'Sb', full: 'Sobota' },
  { id: 7, short: 'Nd', full: 'Niedziela' },
];

export const PlanSurveyView: React.FC<PlanSurveyViewProps> = ({
  uid,
  profile,
  workouts,
  googleCalendarConnected,
  onGenerateAndSavePlan,
}) => {
  const dirtyRef = useRef(false);

  const [formLevel, setFormLevel] = useState<FormLevel>(profile.formLevel);
  const [weightKg, setWeightKg] = useState<number>(profile.weightKg);
  const [ftpWatts, setFtpWatts] = useState<number>(profile.ftpWatts);
  const [goal, setGoal] = useState<TrainingGoal>(profile.primaryGoal);
  const [weeklyFrequency, setWeeklyFrequency] = useState<number>(profile.weeklyFrequency);
  const [preferredDays, setPreferredDays] = useState<number[]>(
    profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]
  );
  const [weeksCount, setWeeksCount] = useState<number>(8);
  const [includeTrex, setIncludeTrex] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState<boolean>(
    profile.autoSyncGoogleCalendar
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (dirtyRef.current) return;
    setFormLevel(profile.formLevel);
    setWeightKg(profile.weightKg);
    setFtpWatts(profile.ftpWatts);
    setGoal(profile.primaryGoal);
    setWeeklyFrequency(profile.weeklyFrequency);
    setPreferredDays(profile.preferredDays?.length > 0 ? profile.preferredDays : [2, 4, 6, 7]);
    setSyncGoogleCalendar(profile.autoSyncGoogleCalendar);
  }, [profile]);

  const wkg = useMemo(() => {
    return (ftpWatts / Math.max(35, weightKg)).toFixed(2);
  }, [ftpWatts, weightKg]);

  const zones = useMemo(() => {
    return [
      { z: 'Z1 Regeneracja', range: `< ${Math.round(ftpWatts * 0.55)} W` },
      { z: 'Z2 Tlenowa (Baza)', range: `${Math.round(ftpWatts * 0.56)}–${Math.round(ftpWatts * 0.75)} W` },
      { z: 'Z3 Tempo', range: `${Math.round(ftpWatts * 0.76)}–${Math.round(ftpWatts * 0.9)} W` },
      { z: 'Z4 Próg FTP', range: `${Math.round(ftpWatts * 0.91)}–${Math.round(ftpWatts * 1.05)} W` },
      { z: 'Z5 VO2max', range: `${Math.round(ftpWatts * 1.06)}–${Math.round(ftpWatts * 1.2)} W` },
      { z: 'Z6 Beztlenowa', range: `> ${Math.round(ftpWatts * 1.21)} W` },
    ];
  }, [ftpWatts]);

  const surveyInput: PlanSurveyInput = {
    formLevel,
    weightKg,
    ftpWatts,
    goal,
    weeklyFrequency,
    preferredDays,
    weeksCount,
    includeTrex,
    startDate,
  };

  const preview = useMemo(() => {
    return generateTrainingPlanFromSurvey(uid, surveyInput, workouts);
  }, [uid, formLevel, weightKg, ftpWatts, goal, weeklyFrequency, preferredDays, weeksCount, includeTrex, startDate, workouts]);

  const toggleDay = (dayId: number) => {
    dirtyRef.current = true;
    setPreferredDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== dayId);
      }
      const next = [...prev, dayId].sort((a, b) => a - b);
      if (next.length > weeklyFrequency) {
        setWeeklyFrequency(next.length);
      }
      return next;
    });
  };

  const handleFrequencyChange = (freq: number) => {
    dirtyRef.current = true;
    setWeeklyFrequency(freq);
    setPreferredDays((prev) => {
      const order = [2, 4, 6, 3, 5, 7, 1];
      let next = [...prev];
      while (next.length < freq) {
        const candidate = order.find((d) => !next.includes(d));
        if (!candidate) break;
        next.push(candidate);
      }
      if (next.length > freq) {
        next = next.slice(0, freq);
      }
      return next.sort((a, b) => a - b);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSaving(true);
    try {
      const freshPlan = generateTrainingPlanFromSurvey(uid, surveyInput, workouts);
      await onGenerateAndSavePlan(
        surveyInput,
        freshPlan.plan,
        freshPlan.events,
        syncGoogleCalendar
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać planu treningowego. Spróbuj ponownie.';
      setSubmitError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Ankieta i Generator Planu Treningowego
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Dopasuj plan pod dowolną osobę na podstawie aktualnej formy, wagi, deklarowanego FTP,
          celu oraz częstotliwości treningów na trenażerze.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {/* 1. Aktualna forma */}
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-900">
              1. Aktualna forma i staż treningowy
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(FORM_LABELS) as FormLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    dirtyRef.current = true;
                    setFormLevel(lvl);
                  }}
                  className={`text-left px-4 py-3 rounded-lg border text-sm transition-colors ${
                    formLevel === lvl
                      ? 'border-orange-600 bg-orange-50/70 text-slate-900 font-medium'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {FORM_LABELS[lvl].label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Waga i FTP */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="survey-weight" className="block text-xs font-semibold text-slate-700 mb-1.5">
                2. Waga (kg)
              </label>
              <input
                id="survey-weight"
                type="number"
                min={35}
                max={200}
                step={0.5}
                value={weightKg}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setWeightKg(Number(e.target.value) || 70);
                }}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="survey-ftp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Deklarowane FTP (W)
              </label>
              <input
                id="survey-ftp"
                type="number"
                min={60}
                max={600}
                value={ftpWatts}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setFtpWatts(Number(e.target.value) || 200);
                }}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 flex flex-col justify-center">
              <span className="text-xs text-slate-500">Wskaźnik mocy</span>
              <span className="text-lg font-bold font-mono-tabular text-orange-600">{wkg} W/kg</span>
            </div>
          </div>

          {/* 3. Cel treningowy */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="block text-sm font-semibold text-slate-900">
              3. Główny cel treningowy
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(GOAL_LABELS) as TrainingGoal[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    dirtyRef.current = true;
                    setGoal(g);
                  }}
                  className={`text-left px-4 py-3 rounded-lg border transition-colors ${
                    goal === g
                      ? 'border-orange-600 bg-orange-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">{GOAL_LABELS[g].title}</div>
                  <div className="mt-0.5 text-xs text-slate-600">{GOAL_LABELS[g].subtitle}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 4. Częstotliwość i dni */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  4. Treningów w tygodniu
                </label>
                <select
                  value={weeklyFrequency}
                  onChange={(e) => handleFrequencyChange(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono-tabular"
                >
                  {[2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} dni / tydzień
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Długość planu
                </label>
                <select
                  value={weeksCount}
                  onChange={(e) => setWeeksCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono-tabular"
                >
                  <option value={4}>4 tygodnie (Blok)</option>
                  <option value={8}>8 tygodni (Mezocykl)</option>
                  <option value={12}>12 tygodni (Pełny)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Data rozpoczęcia
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">
                Preferowane dni jazdy na trenażerze:
              </span>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const active = preferredDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleDay(day.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTrex}
                  onChange={(e) => setIncludeTrex(e.target.checked)}
                  className="w-4 h-4 accent-orange-600 rounded"
                />
                <span>
                  Dołącz trening uzupełniający z taśmami oporowymi TREX (Core, Pośladki, Plecy)
                </span>
              </label>

              <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncGoogleCalendar}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setSyncGoogleCalendar(e.target.checked);
                  }}
                  className="w-4 h-4 accent-orange-600 rounded"
                />
                <span>
                  Automatycznie zsynchronizuj wygenerowany plan z Kalendarzem Google{' '}
                  {!googleCalendarConnected && '(wymaga autoryzacji po kliknięciu)'}
                </span>
              </label>
            </div>
          </div>

          {submitError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{saving ? 'Generowanie planu...' : 'Wygeneruj plan i zapisz w kalendarzu'}</span>
            </button>
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Wyliczone strefy mocy ({ftpWatts} W)
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {zones.map((z) => (
                <div key={z.z} className="py-2 flex items-center justify-between">
                  <span className="text-slate-700 font-medium">{z.z}</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">{z.range}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Podgląd planu</h2>
              <span className="text-xs font-mono-tabular text-slate-600">
                {preview.events.length} sesji · {weeksCount} tyg.
              </span>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {preview.events.slice(0, 12).map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 font-mono-tabular">
                      {ev.date} · {ev.type === 'trex' ? 'Taśmy TREX' : 'Trenażer'}
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">{ev.title}</div>
                  </div>
                  <div className="text-right font-mono-tabular text-xs text-slate-700 shrink-0">
                    <div>{ev.durationMin} min</div>
                    <div className="text-slate-500">{ev.targetTss} TSS</div>
                  </div>
                </div>
              ))}
              {preview.events.length > 12 && (
                <p className="text-xs text-slate-500 text-center pt-1">
                  + kolejne {preview.events.length - 12} sesji w kolejnych tygodniach planu
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <CalendarCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Każdy 4. tydzień zawiera automatyczną redukcję objętości (deload) na regenerację.
              </span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
