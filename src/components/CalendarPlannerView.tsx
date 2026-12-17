import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { GoogleCalendarEventSummary } from '../services/googleCalendar';
import { getPlanDay } from '../data/studio260Plan';
import {
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsEventItem,
  TrainerWorkout,
} from '../types/training';
import { LibraryExerciseList } from './LibraryExerciseList';
import { WorkoutChart } from './WorkoutChart';
import { StrengthSessionGuide } from './StrengthSessionGuide';
import { exportEventsToIcs, triggerFileDownload } from '../utils/exporters';

interface CalendarPlannerViewProps {
  events: CalendarWorkoutEvent[];
  workouts: TrainerWorkout[];
  googleEvents: GoogleCalendarEventSummary[];
  googleConnected: boolean;
  intervalsConfigured: boolean;
  syncingGoogle: boolean;
  syncingIntervals: boolean;
  onUpdateStatus: (eventId: string, status: 'planned' | 'completed' | 'skipped') => Promise<void>;
  onUpdateEvent: (
    eventId: string,
    fields: {
      date: string;
      title: string;
      category: string;
      durationMin: number;
      targetTss: number;
      workoutId?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onDeleteEvent: (ev: CalendarWorkoutEvent) => void;
  onCreateEvent: (ev: Omit<CalendarWorkoutEvent, 'id' | 'ownerId'>) => Promise<void>;
  onRequestGoogleSync: (eventsToSync: CalendarWorkoutEvent[]) => void;
  onRequestGoogleFetch: () => Promise<void>;
  onPushToIntervals: (eventsToSync: CalendarWorkoutEvent[]) => Promise<void>;
  ftpWatts: number;
  onPullFromIntervals: () => Promise<void>;
  pullingIntervals: boolean;
  lastIntervalsSync: string | null;
  intervalsActivities?: IntervalsActivity[];
  intervalsEvents?: IntervalsEventItem[];
}

function formatDuration(sec?: number): string {
  if (!sec) return '';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}m`;
}

const DAY_HEADERS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

function getMonthGrid(year: number, monthIndex: number): string[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const jsDay = first.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMon = jsDay === 0 ? 6 : jsDay - 1;
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - offsetFromMon));
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setUTCDate(gridStart.getUTCDate() + i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export const CalendarPlannerView: React.FC<CalendarPlannerViewProps> = ({
  events,
  workouts,
  googleEvents,
  googleConnected,
  intervalsConfigured,
  syncingGoogle,
  syncingIntervals,
  onUpdateStatus,
  onUpdateEvent,
  onDeleteEvent,
  onCreateEvent,
  onRequestGoogleSync,
  onRequestGoogleFetch,
  onPushToIntervals,
  ftpWatts,
  onPullFromIntervals,
  pullingIntervals,
  lastIntervalsSync,
  intervalsActivities = [],
  intervalsEvents = [],
}) => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedEvent, setSelectedEvent] = useState<CalendarWorkoutEvent | null>(null);
  const [editDraft, setEditDraft] = useState<{
    date: string;
    title: string;
    durationMin: number;
    targetTss: number;
    workoutId: string;
    notes: string;
  } | null>(null);
  const [addingDate, setAddingDate] = useState<string | null>(null);
  const [newEventForm, setNewEventForm] = useState({
    type: 'cycling' as 'cycling' | 'trex',
    workoutId: workouts[0]?.id ?? '',
    title: workouts[0]?.title ?? 'Trening na trenażerze',
    durationMin: workouts[0]?.durationMin ?? 60,
    targetTss: workouts[0]?.tss ?? 55,
    notes: '',
  });

  const gridDays = useMemo(() => getMonthGrid(year, month), [year, month]);
  const monthLabel = useMemo(() => {
    return new Date(Date.UTC(year, month, 1)).toLocaleDateString('pl-PL', {
      month: 'long',
      year: 'numeric',
    });
  }, [year, month]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthEvents = useMemo(
    () => events.filter((ev) => ev.date.startsWith(monthPrefix)),
    [events, monthPrefix]
  );

  const monthStats = useMemo(() => {
    const plannedTss = monthEvents.reduce((a, e) => a + e.targetTss, 0);
    const completedTss = monthEvents
      .filter((e) => e.status === 'completed')
      .reduce((a, e) => a + e.targetTss, 0);
    const totalMin = monthEvents.reduce((a, e) => a + e.durationMin, 0);
    const completedCount = monthEvents.filter((e) => e.status === 'completed').length;
    return {
      plannedTss,
      completedTss,
      totalHours: (totalMin / 60).toFixed(1),
      completedCount,
      totalCount: monthEvents.length,
    };
  }, [monthEvents]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarWorkoutEvent[]>();
    for (const ev of events) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [events]);

  const todayIso = new Date().toISOString().slice(0, 10);

  // Wykonane jazdy z Intervals.icu (co faktycznie było) oraz plan z kalendarza Intervals.icu
  const intervalsByDate = useMemo(() => {
    const map = new Map<
      string,
      Array<{ key: string; label: string; meta: string; kind: 'done' | 'planned' }>
    >();
    const push = (date: string, item: { key: string; label: string; meta: string; kind: 'done' | 'planned' }) => {
      const arr = map.get(date) || [];
      arr.push(item);
      map.set(date, arr);
    };
    const attached = new Set(
      [...eventsByDate.values()].flat().map((ev) => ev.completedActivity?.id).filter(Boolean) as string[]
    );
    for (const a of intervalsActivities) {
      if (attached.has(String(a.id))) continue;
      const date = a.start_date_local.slice(0, 10);
      const load = a.icu_training_load ? ` · ${Math.round(a.icu_training_load)} TSS` : '';
      const watts = a.icu_weighted_avg_watts ? ` · NP ${Math.round(a.icu_weighted_avg_watts)} W` : '';
      push(date, {
        key: `act_${a.id}`,
        label: a.name,
        meta: `${formatDuration(a.moving_time)}${load}${watts}`,
        kind: 'done',
      });
    }
    // Plan z Intervals.icu jest importowany do kalendarza (synchronizacja),
    // więc tu pokazujemy go tylko, jeśli jeszcze nie został pobrany.
    const importedIds = new Set([...eventsByDate.values()].flat().map((ev) => ev.intervalsEventId));
    for (const e of intervalsEvents) {
      if (e.category !== 'WORKOUT' || importedIds.has(String(e.id))) continue;
      const date = e.start_date_local.slice(0, 10);
      // jeśli ten dzień ma już trening kolarski w VeloLab, nie dublujemy wpisu
      if ((eventsByDate.get(date) || []).some((ev) => ev.type === 'cycling')) continue;
      push(date, {
        key: `ev_${e.id}`,
        label: e.name,
        meta: `${formatDuration(e.moving_time)}${e.icu_training_load ? ` · ${e.icu_training_load} TSS` : ''}`,
        kind: 'planned',
      });
    }
    return map;
  }, [intervalsActivities, intervalsEvents, eventsByDate]);

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const openEditEvent = (ev: CalendarWorkoutEvent) => {
    setSelectedEvent(ev);
    setEditDraft({
      date: ev.date,
      title: ev.title,
      durationMin: ev.durationMin,
      targetTss: ev.targetTss,
      workoutId: ev.workoutId || '',
      notes: ev.notes || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!selectedEvent || !editDraft) return;
    await onUpdateEvent(selectedEvent.id, {
      date: editDraft.date,
      title: editDraft.title,
      category: selectedEvent.category,
      durationMin: editDraft.durationMin,
      targetTss: editDraft.targetTss,
      workoutId: editDraft.workoutId || undefined,
      notes: editDraft.notes,
    });
    setSelectedEvent(null);
    setEditDraft(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingDate) return;
    const matched = workouts.find((w) => w.id === newEventForm.workoutId);
    await onCreateEvent({
      date: addingDate,
      title: newEventForm.title,
      type: newEventForm.type,
      category: newEventForm.type === 'trex' ? 'trex' : matched?.category || 'endurance',
      workoutId: newEventForm.type === 'cycling' ? newEventForm.workoutId : undefined,
      durationMin: newEventForm.durationMin,
      targetTss: newEventForm.targetTss,
      status: 'planned',
      notes: newEventForm.notes,
    });
    setAddingDate(null);
  };

  const upcomingEvents = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return events.filter((e) => e.date >= todayIso && e.status === 'planned').slice(0, 30);
  }, [events]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Kalendarz i Synchronizacja Treningów
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Modyfikuj daty, oznaczaj wykonane sesje oraz wysyłaj plan do Intervals.icu lub
            eksportuj go plikiem .ICS (Kalendarz Google, Apple, Outlook).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {intervalsConfigured && (
            <button
              type="button"
              onClick={() => onPullFromIntervals()}
              disabled={pullingIntervals}
              title={
                lastIntervalsSync
                  ? `Ostatnia synchronizacja: ${new Date(lastIntervalsSync).toLocaleString('pl-PL')}`
                  : 'Pobierz treningi z Intervals.icu'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pullingIntervals ? 'animate-spin' : ''}`} />
              <span>{pullingIntervals ? 'Pobieranie...' : 'Pobierz z Intervals.icu'}</span>
            </button>
          )}
          {intervalsConfigured && (
            <button
              type="button"
              onClick={() => onPushToIntervals(upcomingEvents.filter((e) => e.source !== 'intervals'))}
              disabled={syncingIntervals || upcomingEvents.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{syncingIntervals ? 'Wysyłanie...' : 'Wyślij do Intervals.icu'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                `velolab_kalendarz_${monthPrefix}.ics`,
                exportEventsToIcs(events),
                'text/calendar;charset=utf-8'
              )
            }
            disabled={events.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Eksport .ICS</span>
          </button>
        </div>
      </div>

      {/* Month Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Zaplanowany TSS (miesiąc)</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {monthStats.plannedTss}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Zrealizowany TSS</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-600">
            {monthStats.completedTss}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Łączny czas</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {monthStats.totalHours} h
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Wykonane sesje</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {monthStats.completedCount} / {monthStats.totalCount}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900 capitalize">{monthLabel}</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevMonth}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50"
              aria-label="Poprzedni miesiąc"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                setYear(d.getFullYear());
                setMonth(d.getMonth());
              }}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Dzisiaj
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50"
              aria-label="Następny miesiąc"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2 border-b border-slate-200 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-orange-200 border border-orange-300" />Rower (plan)</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-200 border border-sky-300" />Siłowy Trex</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-200 border border-emerald-300" />Oznaczony jako wykonany</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />Jazda z Intervals.icu</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-violet-200 border border-violet-300" />Plan z Intervals.icu</span>
          <span className="text-slate-400">Wyblakłe = minione, nieodhaczone</span>
        </div>

        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {DAY_HEADERS.map((d) => (
            <div key={d} className="py-2 text-center text-xs font-semibold text-slate-500">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {gridDays.map((dateIso) => {
            const isCurrentMonth = dateIso.startsWith(monthPrefix);
            const isToday = dateIso === new Date().toISOString().slice(0, 10);
            const dayEvents = eventsByDate.get(dateIso) || [];
            const dayNum = Number(dateIso.slice(8, 10));

            return (
              <div
                key={dateIso}
                className={`min-h-[112px] p-2 flex flex-col justify-between ${
                  isCurrentMonth ? 'bg-white' : 'bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono-tabular ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded bg-orange-600 text-white font-bold'
                        : isCurrentMonth
                          ? 'text-slate-700 font-medium'
                          : 'text-slate-400'
                    }`}
                  >
                    {dayNum}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAddingDate(dateIso)}
                    className="p-1 text-slate-400 hover:text-orange-600 rounded transition-colors"
                    title="Dodaj trening w tym dniu"
                    aria-label={`Dodaj trening ${dateIso}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="mt-1.5 space-y-1">
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      className={`w-full text-left px-2 py-1 rounded text-[11px] border transition-colors ${
                        ev.status === 'completed'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : ev.status === 'skipped'
                            ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                            : ev.type === 'trex'
                              ? 'bg-sky-50 border-sky-200 text-sky-900'
                              : 'bg-orange-50/80 border-orange-200 text-slate-900'
                      } ${ev.date < todayIso && ev.status === 'planned' ? 'opacity-60' : ''}`}
                    >
                      <div className="font-semibold truncate">{ev.title}</div>
                      <div className="font-mono-tabular text-[10px] text-slate-600 flex items-center justify-between">
                        <span>
                          {ev.durationMin}m · {ev.targetTss} TSS
                        </span>
                        {ev.strengthSession && <span>Sesja {ev.strengthSession}</span>}
                        {ev.source === 'intervals' && <span className="text-violet-700">Intervals</span>}
                      </div>
                    </button>
                  ))}
                  {(intervalsByDate.get(dateIso) || []).map((item) => (
                    <div
                      key={item.key}
                      title={`${item.kind === 'done' ? 'Wykonane (Intervals.icu)' : 'Plan w Intervals.icu'}: ${item.label} ${item.meta}`}
                      className={`px-2 py-1 rounded text-[11px] border ${
                        item.kind === 'done'
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-violet-50 border-violet-200 text-violet-900'
                      }`}
                    >
                      <div className="font-semibold truncate">
                        {item.kind === 'done' ? '✓ ' : ''}
                        {item.label}
                      </div>
                      <div className="font-mono-tabular text-[10px] opacity-80 truncate">{item.meta}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Event Modal */}
      {selectedEvent && editDraft && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedEvent.type === 'trex' ? 'Trening siłowy z ekspanderami Trex' : 'Trening na trenażerze'}
                  {' · '}
                  {new Date(`${selectedEvent.date}T12:00:00`).toLocaleDateString('pl-PL', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">{selectedEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Zamknij
              </button>
            </div>

            {(() => {
              const planDay = getPlanDay(selectedEvent.planDayId);
              if (selectedEvent.source === 'intervals') {
                const act = selectedEvent.completedActivity;
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-medium">
                        Z kalendarza Intervals.icu
                      </span>
                      <span className="font-mono-tabular text-slate-600">
                        Plan: {selectedEvent.durationMin} min
                        {selectedEvent.targetTss ? ` · ${selectedEvent.targetTss} TSS` : ''}
                      </span>
                    </div>
                    {selectedEvent.workoutSteps && selectedEvent.workoutSteps.length > 0 && (
                      <WorkoutChart intervals={selectedEvent.workoutSteps} ftpWatts={ftpWatts} height={150} />
                    )}
                    {act && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                        <div className="font-semibold">✓ Wykonano: {act.name}</div>
                        <div className="font-mono-tabular mt-0.5">
                          {act.movingMin} min
                          {act.load ? ` · ${act.load} TSS` : ''}
                          {act.np ? ` · NP ${act.np} W` : ''}
                          {act.avgHr ? ` · śr. tętno ${act.avgHr}` : ''}
                        </div>
                      </div>
                    )}
                    {selectedEvent.intervalsDescription ? (
                      <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap font-mono-tabular leading-relaxed max-h-72 overflow-y-auto">
                        {selectedEvent.intervalsDescription}
                      </pre>
                    ) : (
                      <p className="text-xs text-slate-500">Brak opisu kroków w Intervals.icu.</p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Zmiany treningu rób w Intervals.icu – przy kolejnej synchronizacji nadpiszą wersję w VeloLab.
                    </p>
                  </div>
                );
              }
              if (selectedEvent.strengthExercises && selectedEvent.strengthExercises.length > 0) {
                return (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900">Ćwiczenia</h4>
                    <LibraryExerciseList exercises={selectedEvent.strengthExercises} />
                  </div>
                );
              }
              if (!planDay && !selectedEvent.strengthSession) return null;
              return (
                <div className="space-y-4">
                  {planDay && (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs text-slate-700">
                      <p className="text-sm text-slate-900 leading-relaxed">{planDay.summary}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <div>
                          <div className="text-slate-500">{planDay.type === 'trex' ? 'Gumy' : 'Moc'}</div>
                          <div className="font-mono-tabular font-semibold text-slate-900">
                            {planDay.type === 'trex'
                              ? planDay.power(ftpWatts).replace(/^Gumy?:\s*/, '')
                              : planDay.power(ftpWatts)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">{planDay.type === 'trex' ? 'Tempo' : 'Kadencja'}</div>
                          <div className="font-semibold text-slate-900">{planDay.cadence}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Czas</div>
                          <div className="font-mono-tabular font-semibold text-slate-900">
                            {planDay.durationMin} min
                          </div>
                        </div>
                      </div>
                      <p>
                        <span className="font-medium text-slate-900">Rozgrzewka: </span>
                        {planDay.warmup}
                      </p>
                      <p>
                        <span className="font-medium text-slate-900">Schłodzenie: </span>
                        {planDay.cooldown}
                      </p>
                    </div>
                  )}
                  {selectedEvent.strengthSession && (
                    <StrengthSessionGuide
                      sessionKey={selectedEvent.strengthSession}
                      week={planDay?.week}
                      compact
                    />
                  )}
                </div>
              );
            })()}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'completed');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Oznacz jako ukończony</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'planned');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
              >
                Przywróć zaplanowany
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(selectedEvent.id, 'skipped');
                  setSelectedEvent(null);
                  setEditDraft(null);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
              >
                Pominięty
              </button>
            </div>

            <div className="space-y-3">
              {selectedEvent.type === 'cycling' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Podmień jednostkę z bazy treningów
                  </label>
                  <select
                    value={editDraft.workoutId}
                    onChange={(e) => {
                      const w = workouts.find((item) => item.id === e.target.value);
                      if (w) {
                        setEditDraft({
                          ...editDraft,
                          workoutId: w.id,
                          title: w.title,
                          durationMin: w.durationMin,
                          targetTss: w.tss,
                        });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Zachowaj obecny --</option>
                    {workouts.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title} ({w.durationMin}m · {w.tss} TSS)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                  <input
                    type="date"
                    value={editDraft.date}
                    onChange={(e) => setEditDraft({ ...editDraft, date: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Czas (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={editDraft.durationMin}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, durationMin: Number(e.target.value) || 30 })
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">TSS</label>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={editDraft.targetTss}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, targetTss: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tytuł</label>
                <input
                  type="text"
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notatki</label>
                <textarea
                  rows={2}
                  value={editDraft.notes}
                  onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const ev = selectedEvent;
                  setSelectedEvent(null);
                  setEditDraft(null);
                  onDeleteEvent(ev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Usuń z kalendarza</span>
              </button>

              <button
                type="button"
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Zapisz zmiany</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Event Modal */}
      {addingDate && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Dodaj sesję ({addingDate})
              </h3>
              <button
                type="button"
                onClick={() => setAddingDate(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Zamknij
              </button>
            </div>

            <div className="flex gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setNewEventForm({ ...newEventForm, type: 'cycling' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                  newEventForm.type === 'cycling' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Trenażer kolarski
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewEventForm({
                    ...newEventForm,
                    type: 'trex',
                    title: 'Trening uzupełniający z taśmami TREX',
                    durationMin: 25,
                    targetTss: 15,
                  })
                }
                className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                  newEventForm.type === 'trex' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Taśmy TREX
              </button>
            </div>

            {newEventForm.type === 'cycling' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Wybierz z bazy treningów
                </label>
                <select
                  value={newEventForm.workoutId}
                  onChange={(e) => {
                    const w = workouts.find((item) => item.id === e.target.value);
                    if (w) {
                      setNewEventForm({
                        ...newEventForm,
                        workoutId: w.id,
                        title: w.title,
                        durationMin: w.durationMin,
                        targetTss: w.tss,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {workouts.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.durationMin}m)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nazwa</label>
              <input
                type="text"
                required
                value={newEventForm.title}
                onChange={(e) => setNewEventForm({ ...newEventForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Czas (min)</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={newEventForm.durationMin}
                  onChange={(e) =>
                    setNewEventForm({ ...newEventForm, durationMin: Number(e.target.value) || 30 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">TSS</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={newEventForm.targetTss}
                  onChange={(e) =>
                    setNewEventForm({ ...newEventForm, targetTss: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingDate(null)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700"
              >
                Dodaj sesję
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
