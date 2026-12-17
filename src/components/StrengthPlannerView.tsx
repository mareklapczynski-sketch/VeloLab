import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Sparkles } from 'lucide-react';
import { STUDIO260_PLAN_ID } from '../services/studio260Import';
import { AthleteProfile, CalendarWorkoutEvent, FormLevel, TrainingGoal } from '../types/training';
import {
  deloadPrescription,
  generateStrengthPlan,
  GOAL_FOCUS,
  PHASE_LABELS,
  StrengthPhase,
  StrengthPlannerInput,
} from '../utils/strengthPlanner';
import { LibraryExerciseList } from './LibraryExerciseList';

const SETTINGS_KEY = 'velolab.strengthPlanner.v1';

const GOAL_LABELS: Record<TrainingGoal, string> = {
  ftp: 'Wzrost FTP',
  gran_fondo: 'Gran Fondo / długi dystans',
  wyscig: 'Wyścigi i kryteria',
  gory: 'Góry i podjazdy',
  czasowka: 'Jazda na czas',
  baza: 'Baza / zdrowie',
};

const LEVEL_LABELS: Record<FormLevel, string> = {
  poczatkujacy: 'Początkujący',
  sredniozaawansowany: 'Średniozaawansowany',
  zaawansowany: 'Zaawansowany',
  wyczynowy: 'Wyczynowy',
};

const WEEKDAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

function phaseForToday(): StrengthPhase {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 4) return 'budowanie';
  if (m >= 5 && m <= 9) return 'sezon';
  return 'przygotowawczy';
}

function nextMondayIso(): string {
  const d = new Date();
  const day = d.getDay(); // 0 nd
  const add = ((8 - day) % 7) || 7;
  d.setDate(d.getDate() + add);
  return d.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Domyślne dni (0 = poniedziałek): 1 sesja – pn; 2 – pn, pt; 3 – pn, śr, pt. */
const DEFAULT_DAYS: Record<number, number[]> = { 1: [0], 2: [0, 4], 3: [0, 2, 4] };

interface StrengthPlannerViewProps {
  profile: AthleteProfile;
  calendarEvents: CalendarWorkoutEvent[];
  onAddToCalendar: (
    events: Array<Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>>,
    replaceEventIds: string[]
  ) => Promise<void>;
}

export const StrengthPlannerView: React.FC<StrengthPlannerViewProps> = ({
  profile,
  calendarEvents,
  onAddToCalendar,
}) => {
  const [input, setInput] = useState<StrengthPlannerInput>(() => {
    const base: StrengthPlannerInput = {
      goal: profile.primaryGoal,
      phase: phaseForToday(),
      sessionsPerWeek: 2,
      minutes: 30,
      equipment: 'trex',
      level: profile.formLevel,
    };
    try {
      const saved = window.localStorage.getItem(SETTINGS_KEY);
      return saved ? { ...base, ...(JSON.parse(saved) as Partial<StrengthPlannerInput>) } : base;
    } catch {
      return base;
    }
  });
  const [startDate, setStartDate] = useState(nextMondayIso());
  const [weeks, setWeeks] = useState(4);
  const [days, setDays] = useState<number[]>(DEFAULT_DAYS[input.sessionsPerWeek]);
  const [replaceStudio, setReplaceStudio] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(input));
    } catch {
      // ignore
    }
  }, [input]);

  useEffect(() => {
    setDays(DEFAULT_DAYS[input.sessionsPerWeek]);
  }, [input.sessionsPerWeek]);

  const sessions = useMemo(() => generateStrengthPlan(input), [input]);
  const [activeKey, setActiveKey] = useState('A');
  const active = sessions.find((s) => s.key === activeKey) || sessions[0];

  // Daty wszystkich sesji, które planer wstawi
  const scheduled = useMemo(() => {
    const out: Array<{ date: string; sessionIdx: number; week: number }> = [];
    const startWeekday = (new Date(`${startDate}T12:00:00`).getDay() + 6) % 7; // 0 = pn
    for (let w = 0; w < weeks; w++) {
      sessions.forEach((_, i) => {
        const dayOffset = ((days[i] ?? i * 2) - startWeekday + 7) % 7;
        out.push({ date: addDays(startDate, w * 7 + dayOffset), sessionIdx: i, week: w + 1 });
      });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [weeks, sessions, days, startDate]);

  const endDate = scheduled.length ? scheduled[scheduled.length - 1].date : startDate;
  const studioTrexInRange = calendarEvents.filter(
    (e) => e.planId === STUDIO260_PLAN_ID && e.type === 'trex' && e.date >= startDate && e.date <= endDate
  );
  const hardBikeClashes = scheduled.filter((s) =>
    calendarEvents.some(
      (e) =>
        e.date === s.date &&
        e.type === 'cycling' &&
        /vo2|próg|threshold|test|sweet/i.test(e.title)
    )
  ).length;

  const set = <K extends keyof StrengthPlannerInput>(k: K, v: StrengthPlannerInput[K]) => {
    setNotice(null);
    setInput((prev) => ({ ...prev, [k]: v }));
  };

  const handleAdd = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const events = scheduled.map(({ date, sessionIdx, week }) => {
        const sess = sessions[sessionIdx];
        const deload = week % 4 === 0;
        return {
          date,
          title: `${sess.title}${deload ? ' (odciążenie)' : ''} – planer siłowy`,
          type: 'trex' as const,
          category: 'strength-planner',
          durationMin: deload ? Math.round(sess.durationMin * 0.75) : sess.durationMin,
          targetTss: Math.round(sess.durationMin * 0.45),
          status: 'planned' as const,
          notes: `Tydzień ${week}/${weeks} · ${GOAL_LABELS[input.goal]} · ${PHASE_LABELS[input.phase]}${
            deload ? ' · tydzień odciążenia: o 1 serię mniej' : ''
          }`,
          strengthExercises: sess.exercises.map((e) => ({
            exerciseId: e.exerciseId,
            prescription: deload ? deloadPrescription(e.prescription) : e.prescription,
          })),
        };
      });
      await onAddToCalendar(events, replaceStudio ? studioTrexInRange.map((e) => e.id) : []);
      setNotice(
        `Dodano ${events.length} sesji (${startDate} – ${endDate})${
          replaceStudio && studioTrexInRange.length ? `, zastąpiono ${studioTrexInRange.length} sesji Trex ze Studio260` : ''
        }.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Nie udało się dodać sesji do kalendarza.');
    } finally {
      setBusy(false);
    }
  };

  const selectCls =
    'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-orange-500';

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-orange-600" />
          Planer treningu siłowego
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Układa sesje z {`>`}40 ćwiczeń z gumą i z masą ciała pod Twój cel kolarski i fazę sezonu. Co 4. tydzień
          robi odciążenie.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-7 gap-3">
        <label className="col-span-2 lg:col-span-1 text-xs font-medium text-slate-600 space-y-1">
          <span>Cel</span>
          <select className={selectCls} value={input.goal} onChange={(e) => set('goal', e.target.value as TrainingGoal)}>
            {Object.entries(GOAL_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 text-xs font-medium text-slate-600 space-y-1">
          <span>Faza sezonu</span>
          <select className={selectCls} value={input.phase} onChange={(e) => set('phase', e.target.value as StrengthPhase)}>
            {Object.entries(PHASE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Sesji / tydzień</span>
          <select
            className={selectCls}
            value={input.sessionsPerWeek}
            onChange={(e) => set('sessionsPerWeek', Number(e.target.value) as 1 | 2 | 3)}
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Czas sesji</span>
          <select
            className={selectCls}
            value={input.minutes}
            onChange={(e) => set('minutes', Number(e.target.value) as 20 | 30 | 45)}
          >
            {[20, 30, 45].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Sprzęt</span>
          <select
            className={selectCls}
            value={input.equipment}
            onChange={(e) => set('equipment', e.target.value as 'trex' | 'bodyweight')}
          >
            <option value="trex">Gumy Trex + masa ciała</option>
            <option value="bodyweight">Tylko masa ciała</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 space-y-1">
          <span>Poziom</span>
          <select className={selectCls} value={input.level} onChange={(e) => set('level', e.target.value as FormLevel)}>
            {Object.entries(LEVEL_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-xs text-slate-600">
        <span className="font-medium text-slate-900">Akcent: </span>
        {GOAL_FOCUS[input.goal].label}.
      </p>

      <div className="space-y-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1">
          {sessions.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setActiveKey(s.key)}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md ${
                active.key === s.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {s.title} · {s.exercises.length} ćw.
            </button>
          ))}
        </div>
        <LibraryExerciseList key={`${active.key}-${JSON.stringify(input)}`} exercises={active.exercises} />
      </div>

      <div className="border-t border-slate-100 pt-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Dodaj do kalendarza</h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-600 space-y-1">
            <span>Start</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="block px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
            />
          </label>
          <label className="text-xs font-medium text-slate-600 space-y-1">
            <span>Tygodni</span>
            <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="block px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {[4, 6, 8, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {sessions.map((s, i) => (
            <label key={s.key} className="text-xs font-medium text-slate-600 space-y-1">
              <span>Dzień – {s.title}</span>
              <select
                value={days[i] ?? 0}
                onChange={(e) => {
                  const next = [...days];
                  next[i] = Number(e.target.value);
                  setDays(next);
                }}
                className="block px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {WEEKDAYS.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="button"
            onClick={handleAdd}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
          >
            <CalendarPlus className="w-4 h-4" />
            {busy ? 'Dodawanie...' : `Dodaj ${scheduled.length} sesji`}
          </button>
        </div>

        {studioTrexInRange.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={replaceStudio}
              onChange={(e) => setReplaceStudio(e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
            Zastąp {studioTrexInRange.length} sesji Trex z planu Studio260 w tym okresie (sesje rowerowe zostają)
          </label>
        )}
        {hardBikeClashes > 0 && (
          <p className="text-xs text-amber-700">
            Uwaga: {hardBikeClashes} sesji wypada w dni mocnych treningów na rowerze (VO2max, próg, test). Siłę
            najlepiej robić w dni lżejsze albo kilka godzin po jeździe.
          </p>
        )}
        {notice && <p className="text-xs font-medium text-emerald-700">{notice}</p>}
      </div>
    </section>
  );
};
