import React from 'react';
import {
  Activity,
  ArrowRight,
  Box,
  Calendar,
  CheckCircle2,
  Dumbbell,
  Flame,
  HeartPulse,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from '../types/training';
import { GOAL_LABELS } from '../utils/planGenerator';
import { WorkoutChart } from './WorkoutChart';

export type AppTabId =
  | 'kokpit'
  | 'treningi'
  | 'ankieta'
  | 'kalendarz'
  | 'dane'
  | 'trex'
  | 'profil';

interface DashboardOverviewProps {
  profile: AthleteProfile;
  activePlan: TrainingPlan | null;
  calendarEvents: CalendarWorkoutEvent[];
  workouts: TrainerWorkout[];
  trexLogs: TrexSessionLog[];
  latestHealth: GarminDailyHealth | null;
  googleConnected: boolean;
  onNavigate: (tab: AppTabId, subTab?: 'garmin' | 'intervals') => void;
  onCompleteEvent: (eventId: string) => Promise<void>;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  profile,
  activePlan,
  calendarEvents,
  workouts,
  trexLogs,
  latestHealth,
  googleConnected,
  onNavigate,
  onCompleteEvent,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const wkg = (profile.ftpWatts / Math.max(35, profile.weightKg)).toFixed(2);

  const nextWorkoutEvent =
    calendarEvents.find((e) => e.date >= todayIso && e.status === 'planned') || null;
  // Wykres tylko z kroków tej konkretnej jednostki – nigdy z przypadkowego treningu z bazy.
  const chartIntervals =
    nextWorkoutEvent?.workoutSteps && nextWorkoutEvent.workoutSteps.length > 0
      ? nextWorkoutEvent.workoutSteps
      : nextWorkoutEvent?.workoutId
        ? workouts.find((w) => w.id === nextWorkoutEvent.workoutId)?.intervals
        : undefined;

  const weekAhead = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  })();

  const weekEvents = calendarEvents.filter((e) => e.date >= todayIso && e.date <= weekAhead);
  const weekPlannedTss = weekEvents.reduce((acc, e) => acc + e.targetTss, 0);
  const completedCount = calendarEvents.filter((e) => e.status === 'completed').length;

  return (
    <div className="space-y-8">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('profil')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Profil & FTP</span>
            <span className="text-orange-600 font-medium">Edytuj →</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono-tabular text-slate-900">
              {profile.ftpWatts} W
            </span>
            <span className="text-xs font-mono-tabular text-orange-600 font-semibold">
              {wkg} W/kg
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            {profile.weightKg} kg · {profile.heightCm || 178} cm
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Aktywny cel treningowy</div>
          <div className="mt-1 text-sm font-bold text-slate-900 truncate">
            {GOAL_LABELS[profile.primaryGoal].title}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {profile.weeklyFrequency} sesji / tydzień ·{' '}
            {activePlan ? `${activePlan.weeksCount} tyg.` : 'Brak aktywnego planu'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('dane', 'garmin')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Garmin Zdrowie</span>
            <span className="text-orange-600 font-medium">Szczegóły →</span>
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {latestHealth?.hrvMs
              ? `${latestHealth.hrvMs} ms`
              : latestHealth?.sleepHours
                ? `${latestHealth.sleepHours.toFixed(1)} h`
                : `${weekPlannedTss} TSS`}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            {latestHealth
              ? `Sen ${latestHealth.sleepHours?.toFixed(1) ?? '—'} h · HR ${latestHealth.restingHr ?? profile.restingHr ?? '—'} bpm`
              : `${weekEvents.length} treningów w 7 dni`}
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Wykonane treningi</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-600">
            {completedCount} + {trexLogs.length} TREX
          </div>
        </div>
      </div>

      {/* Main Hero Focus: Next Trainer Workout + TREX Kit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          {nextWorkoutEvent ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-orange-600 font-medium">
                    Najbliższa jednostka · {nextWorkoutEvent.date}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                    {nextWorkoutEvent.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {nextWorkoutEvent.durationMin} min · {nextWorkoutEvent.targetTss} TSS ·{' '}
                    {nextWorkoutEvent.notes || 'Tryb ERG na trenażerze'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onCompleteEvent(nextWorkoutEvent.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Oznacz ukończony</span>
                </button>
              </div>

              {chartIntervals && chartIntervals.length > 0 && nextWorkoutEvent.type === 'cycling' && (
                <WorkoutChart
                  intervals={chartIntervals}
                  ftpWatts={profile.ftpWatts}
                  height={165}
                />
              )}
            </>
          ) : (
            <div className="py-6 space-y-4">
              <p className="text-xs font-medium text-orange-600">Plan treningowy</p>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Ułóż swój nowy plan kolarski z ankiety
              </h2>
              <p className="text-sm text-slate-600 max-w-lg">
                Nie masz jeszcze zaplanowanych sesji na najbliższe dni. Wypełnij krótką ankietę
                (forma, waga, FTP, cel, częstotliwość), aby wygenerować pełny harmonogram na
                trenażer i taśmy TREX.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ankieta')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Otwórz ankietę planu</span>
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs font-medium">
            <button
              type="button"
              onClick={() => onNavigate('treningi')}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-orange-600 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Baza treningów ({workouts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kalendarz')}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-orange-600 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Kalendarz treningów</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dane', 'garmin')}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-orange-600 cursor-pointer"
            >
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Zdrowie Garmin Connect</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profil')}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-orange-600 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Edytor profilu</span>
            </button>
          </div>
        </div>

        {/* TREX Kit Spotlight Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="h-48 overflow-hidden bg-slate-100">
            <img
              src={`${import.meta.env.BASE_URL}src/assets/images/trex_kit_showcase_1797504622188.jpg`}
              alt="Zestaw 5 ekspanderów oporowych Neon Trex Sport 4,6–22,8 kg z uchwytami, opaskami na kostki i kotwicą drzwiową"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Neon Trex Sport · 5 gum 4,6–22,8 kg (do 68,2 kg)
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Moduł Siłowy Taśm TREX 3D
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Zobacz interaktywny model 3D montażu kotwicy drzwiowej i uchwytów, przetestuj
                dobór obciążenia oraz odtwórz instrukcje wideo 8 ćwiczeń pod kolarstwo szosowe.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trex')}
              className="inline-flex items-center justify-between w-full px-4 py-2.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Box className="w-4 h-4 text-orange-400" />
                <span>Otwórz Studio 3D TREX i Wideo</span>
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('ankieta')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors space-y-1.5 cursor-pointer"
        >
          <Sparkles className="w-5 h-5 text-orange-600" />
          <div className="text-sm font-semibold text-slate-900">Nowy plan z ankiety</div>
          <p className="text-xs text-slate-600">
            Wygeneruj plan dla dowolnej osoby na bazie FTP, wagi, formy i częstotliwości.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profil')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors space-y-1.5 cursor-pointer"
        >
          <UserCheck className="w-5 h-5 text-orange-600" />
          <div className="text-sm font-semibold text-slate-900">Profil zawodnika</div>
          <p className="text-xs text-slate-600">
            Edytuj wzrost, wagę, płeć, FTP, HR max/spocz. oraz wylicz strefy mocy i tętna.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dane', 'garmin')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors space-y-1.5 cursor-pointer"
        >
          <HeartPulse className="w-5 h-5 text-orange-600" />
          <div className="text-sm font-semibold text-slate-900">Garmin Connect Zdrowie</div>
          <p className="text-xs text-slate-600">
            Śledź sen, HRV, Body Battery, tętno spoczynkowe i gotowość do interwałów.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dane', 'intervals')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-orange-300 transition-colors space-y-1.5 cursor-pointer"
        >
          <Activity className="w-5 h-5 text-orange-600" />
          <div className="text-sm font-semibold text-slate-900">Analityka Intervals.icu</div>
          <p className="text-xs text-slate-600">
            Sprawdź wykres CTL/ATL/TSB i zsynchronizuj treningi ERG z Intervals.icu.
          </p>
        </button>
      </div>
    </div>
  );
};
