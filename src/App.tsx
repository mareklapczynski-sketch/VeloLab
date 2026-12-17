import { useCallback, useEffect, useState } from 'react';
import { Activity, HeartPulse, UserCheck } from 'lucide-react';
import { CalendarPlannerView } from './components/CalendarPlannerView';
import { ConfirmationModal } from './components/ConfirmationModal';
import { AppTabId, DashboardOverview } from './components/DashboardOverview';
import { GarminHealthView } from './components/GarminHealthView';
import { IntervalsAnalyticsView } from './components/IntervalsAnalyticsView';
import { PlanSurveyView } from './components/PlanSurveyView';
import { ProfileView } from './components/ProfileView';
import { TrexModuleView } from './components/TrexModuleView';
import { WorkoutLibraryView } from './components/WorkoutLibraryView';
import {
  applyCalendarChanges,
  createCalendarEvent,
  createTrexLog,
  deleteCalendarEvent,
  deleteUserWorkout,
  fetchAthleteProfile,
  fetchCalendarEvents,
  fetchHealthLogs,
  fetchTrexLogs,
  fetchUserPlans,
  fetchUserWorkouts,
  LOCAL_USER_ID,
  saveAthleteProfile,
  saveGeneratedPlanAndEvents,
  saveHealthLogs,
  saveUserWorkout,
  seedDefaultWorkoutsForUser,
  updateCalendarEventDetails,
  updateCalendarEventStatus,
} from './services/firestoreStore';
import {
  buildStudio260PlanAndEvents,
  isStudio260Imported,
  markStudio260Imported,
} from './services/studio260Import';
import {
  fetchIntervalsCalendar,
  getIntervalsCredentials,
  mapIntervalsWorkouts,
  fetchIntervalsDashboard,
  IntervalsDashboardResponse,
  pushEventsToIntervalsIcu,
} from './services/intervalsService';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from './types/training';
import { PlanSurveyInput } from './utils/planGenerator';

interface PendingConfirmAction {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  destructive?: boolean;
  run: () => Promise<void>;
}

export default function App() {
  // Aplikacja działa bez logowania – wszystkie dane są zapisywane w tej przeglądarce.
  const user = { uid: LOCAL_USER_ID };

  const [activeTab, setActiveTab] = useState<AppTabId>('kokpit');
  const [dataSubTab, setDataSubTab] = useState<'garmin' | 'intervals'>('garmin');
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [workouts, setWorkouts] = useState<TrainerWorkout[]>([]);
  const [plans, setPlans] = useState<TrainingPlan[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarWorkoutEvent[]>([]);
  const [trexLogs, setTrexLogs] = useState<TrexSessionLog[]>([]);
  const [healthLogs, setHealthLogs] = useState<GarminDailyHealth[]>([]);

  const [intervalsData, setIntervalsData] = useState<IntervalsDashboardResponse | null>(null);
  const [loadingIntervals, setLoadingIntervals] = useState(false);
  const [syncingIntervals, setSyncingIntervals] = useState(false);

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const navigateToTab = useCallback((tab: AppTabId, subTab?: 'garmin' | 'intervals') => {
    setActiveTab(tab);
    if (subTab) setDataSubTab(subTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const loadIntervals = useCallback(async () => {
    setLoadingIntervals(true);
    try {
      const oldestDate = new Date();
      oldestDate.setDate(oldestDate.getDate() - 42);
      const newestDate = new Date();
      newestDate.setDate(newestDate.getDate() + 14);
      const data = await fetchIntervalsDashboard(
        oldestDate.toISOString().slice(0, 10),
        newestDate.toISOString().slice(0, 10)
      );
      setIntervalsData(data);
    } finally {
      setLoadingIntervals(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (signedInUser: { uid: string }) => {
      setLoadingWorkspace(true);
      try {
        let userProfile = await fetchAthleteProfile(signedInUser.uid);
        if (!userProfile) {
          const defaultProfile: Omit<AthleteProfile, 'uid'> = {
            displayName: 'Kolarz',
            gender: 'mezczyzna',
            heightCm: 178,
            weightKg: 84,
            birthYear: 1979,
            ftpWatts: 225,
            maxHr: 186,
            restingHr: 52,
            vo2max: 54,
            formLevel: 'sredniozaawansowany',
            primaryGoal: 'ftp',
            weeklyFrequency: 4,
            preferredDays: [2, 4, 6, 7],
            autoSyncGoogleCalendar: false,
          };
          await saveAthleteProfile(signedInUser.uid, defaultProfile, true);
          userProfile = { uid: signedInUser.uid, ...defaultProfile };
        }
        setProfile(userProfile);

        let userWorkouts = await fetchUserWorkouts(signedInUser.uid);
        if (userWorkouts.length === 0) {
          userWorkouts = await seedDefaultWorkoutsForUser(signedInUser.uid);
        }
        setWorkouts(userWorkouts);

        if (!isStudio260Imported()) {
          const { plan, events } = buildStudio260PlanAndEvents(
            signedInUser.uid,
            userProfile.ftpWatts,
            userProfile.weightKg
          );
          await saveGeneratedPlanAndEvents(signedInUser.uid, plan, events);
          markStudio260Imported();
        }

        const [userPlans, userEvents, userTrexLogs, userHealthLogs] = await Promise.all([
          fetchUserPlans(signedInUser.uid),
          fetchCalendarEvents(signedInUser.uid),
          fetchTrexLogs(signedInUser.uid),
          fetchHealthLogs(signedInUser.uid),
        ]);
        setPlans(userPlans);
        setCalendarEvents(userEvents);
        setTrexLogs(userTrexLogs);
        setHealthLogs(userHealthLogs);
      } catch (err) {
        console.error('Workspace load error:', err);
        showToast('err', 'Część danych profilu nie została wczytana. Odśwież stronę lub spróbuj ponownie.');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [showToast]
  );


  const handleSaveWorkout = async (workout: TrainerWorkout, isNew: boolean) => {
    const withOwner = { ...workout, ownerId: user.uid };
    await saveUserWorkout(user.uid, withOwner, isNew);
    setWorkouts((prev) => {
      if (isNew) return [withOwner, ...prev];
      return prev.map((w) => (w.id === withOwner.id ? withOwner : w));
    });
    showToast('ok', `Zapisano trening „${withOwner.title}”.`);
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    const target = workouts.find((w) => w.id === workoutId);
    setPendingConfirm({
      title: 'Usunąć własny trening?',
      description: `Czy na pewno chcesz usunąć trening „${target?.title || ''}” z Twojej bazy?`,
      confirmLabel: 'Usuń trening',
      destructive: true,
      run: async () => {
        await deleteUserWorkout(user.uid, workoutId);
        setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
        showToast('ok', 'Usunięto trening z bazy.');
      },
    });
  };

  const handleScheduleWorkout = async (workout: TrainerWorkout, date: string) => {
    const newEv: CalendarWorkoutEvent = {
      id: `ev_${Date.now()}`,
      ownerId: user.uid,
      date,
      title: workout.title,
      type: 'cycling',
      category: workout.category,
      workoutId: workout.id,
      durationMin: workout.durationMin,
      targetTss: workout.tss,
      status: 'planned',
      notes: `Trenażer ERG · IF ${workout.intensityFactor}`,
    };
    await createCalendarEvent(user.uid, newEv);
    setCalendarEvents((prev) => [...prev, newEv].sort((a, b) => a.date.localeCompare(b.date)));
    showToast('ok', `Zaplanowano „${workout.title}” na ${date}.`);
  };

  const activeProfile: AthleteProfile = profile || {
    uid: user.uid,
    displayName: 'Kolarz',
    gender: 'mezczyzna',
    heightCm: 178,
    weightKg: 84,
    birthYear: 1979,
    ftpWatts: 225,
    maxHr: 186,
    restingHr: 52,
    vo2max: 54,
    formLevel: 'sredniozaawansowany',
    primaryGoal: 'ftp',
    weeklyFrequency: 4,
    preferredDays: [2, 4, 6, 7],
    autoSyncGoogleCalendar: false,
  };

  const handleSaveProfileEditor = async (nextProfile: Omit<AthleteProfile, 'uid'>) => {
    await saveAthleteProfile(user.uid, nextProfile, !profile);
    setProfile({ uid: user.uid, ...nextProfile });
    showToast('ok', 'Zapisano zaktualizowane dane profilu zawodnika.');
  };

  const handleGenerateAndSavePlan = async (
    survey: PlanSurveyInput,
    plan: TrainingPlan,
    events: CalendarWorkoutEvent[],
    _syncGoogleCalendar: boolean
  ) => {
    try {
      const updatedProfile: Omit<AthleteProfile, 'uid'> = {
        email: activeProfile.email,
        displayName: activeProfile.displayName,
        gender: activeProfile.gender,
        heightCm: activeProfile.heightCm,
        birthYear: activeProfile.birthYear,
        maxHr: activeProfile.maxHr,
        restingHr: activeProfile.restingHr,
        vo2max: activeProfile.vo2max,
        weightKg: survey.weightKg,
        ftpWatts: survey.ftpWatts,
        formLevel: survey.formLevel,
        primaryGoal: survey.goal,
        weeklyFrequency: survey.weeklyFrequency,
        preferredDays: survey.preferredDays,
        autoSyncGoogleCalendar: false,
      };
      await saveAthleteProfile(user.uid, updatedProfile, !profile);
      setProfile({ uid: user.uid, ...updatedProfile });

      await saveGeneratedPlanAndEvents(user.uid, plan, events);
      setPlans((prev) => [plan, ...prev]);
      setCalendarEvents((prev) => [...prev, ...events].sort((a, b) => a.date.localeCompare(b.date)));
      navigateToTab('kalendarz');
      showToast('ok', `Wygenerowano plan (${events.length} sesji) i zapisano w kalendarzu.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd zapisu planu w bazie.';
      showToast('err', msg);
      throw err;
    }
  };

  const handleDeleteCalendarEvent = (ev: CalendarWorkoutEvent) => {
    setPendingConfirm({
      title: 'Usunąć trening z kalendarza?',
      description: `Czy na pewno usunąć zaplanowaną sesję „${ev.title}” (${ev.date})?`,
      confirmLabel: 'Usuń z kalendarza',
      destructive: true,
      run: async () => {
        await deleteCalendarEvent(user.uid, ev.id);
        setCalendarEvents((prev) => prev.filter((item) => item.id !== ev.id));
        showToast('ok', 'Usunięto sesję z kalendarza.');
      },
    });
  };

  const [lastIntervalsSync, setLastIntervalsSync] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('velolab.intervalsLastSync');
    } catch {
      return null;
    }
  });
  const [pullingIntervals, setPullingIntervals] = useState(false);

  /**
   * Pobiera treningi z kalendarza Intervals.icu (60 dni wstecz, 120 dni naprzód).
   * Intervals.icu jest źródłem prawdy: w dni, w które ma trening rowerowy, zastępuje
   * treningi rowerowe z planu Studio260; usunięte w Intervals znikają też tutaj.
   */
  const handleSyncFromIntervals = useCallback(
    async (silent = false) => {
      if (!getIntervalsCredentials()) {
        if (!silent) showToast('err', 'Najpierw połącz Intervals.icu kluczem API (zakładka Garmin i Dane → Intervals.icu).');
        return;
      }
      setPullingIntervals(true);
      try {
        const from = new Date();
        from.setDate(from.getDate() - 60);
        const to = new Date();
        to.setDate(to.getDate() + 120);
        const oldest = from.toISOString().slice(0, 10);
        const newest = to.toISOString().slice(0, 10);
        const res = await fetchIntervalsCalendar(oldest, newest);
        if (!res.ok) {
          if (!silent) showToast('err', res.error);
          return;
        }
        const storedProfile = await fetchAthleteProfile(user.uid);
        const pulled = mapIntervalsWorkouts(
          user.uid,
          res.events,
          res.activities,
          storedProfile?.ftpWatts || 225
        );
        const current = await fetchCalendarEvents(user.uid);
        const pulledIds = new Set(pulled.map((e) => e.id));
        const rideDates = new Set(pulled.filter((e) => e.type === 'cycling').map((e) => e.date));
        const strengthDates = new Set(pulled.filter((e) => e.type === 'trex').map((e) => e.date));

        const deleteIds = current
          .filter((e) => {
            if (e.date < oldest || e.date > newest) return false;
            // trening z Intervals, którego już tam nie ma
            if (e.source === 'intervals') return !pulledIds.has(e.id);
            // trening z planu Studio260 w dniu, w którym Intervals ma swój trening tego rodzaju
            if (e.planDayId) {
              return e.type === 'cycling' ? rideDates.has(e.date) : strengthDates.has(e.date);
            }
            return false;
          })
          .map((e) => e.id);

        // zachowaj ręcznie ustawiony status „pominięty”
        const prevById = new Map(current.map((e) => [e.id, e]));
        const upserts = pulled.map((e) =>
          e.status === 'planned' && prevById.get(e.id)?.status === 'skipped'
            ? { ...e, status: 'skipped' as const }
            : e
        );

        const all = await applyCalendarChanges(user.uid, upserts, deleteIds);
        setCalendarEvents(all);
        const stamp = new Date().toISOString();
        setLastIntervalsSync(stamp);
        try {
          window.localStorage.setItem('velolab.intervalsLastSync', stamp);
        } catch {
          // ignore
        }
        if (!silent) {
          const done = pulled.filter((e) => e.status === 'completed').length;
          showToast(
            'ok',
            `Pobrano ${pulled.length} treningów z Intervals.icu (${done} wykonanych)${
              deleteIds.length ? `, zastąpiono/usunięto ${deleteIds.length} lokalnych` : ''
            }.`
          );
        }
      } finally {
        setPullingIntervals(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    void (async () => {
      await loadWorkspaceData({ uid: LOCAL_USER_ID });
      void loadIntervals();
      // automatyczna synchronizacja treningów z Intervals.icu przy starcie
      await handleSyncFromIntervals(true);
    })();
  }, [loadWorkspaceData, loadIntervals, handleSyncFromIntervals]);

  const handlePushToIntervals = async (eventsToSync: CalendarWorkoutEvent[]) => {
    setSyncingIntervals(true);
    try {
      const res = await pushEventsToIntervalsIcu(eventsToSync, workouts);
      if (res.ok) {
        showToast('ok', `Wysłano ${res.count} treningów kolarskich do kalendarza Intervals.icu.`);
        await loadIntervals();
      } else {
        showToast('err', res.error || 'Nie udało się wysłać treningów do Intervals.icu.');
      }
    } finally {
      setSyncingIntervals(false);
    }
  };

  const handleSaveHealthLogs = async (logs: GarminDailyHealth[]) => {
    const saved = await saveHealthLogs(user.uid, logs);
    setHealthLogs((prev) => {
      const map = new Map<string, GarminDailyHealth>();
      for (const item of prev) map.set(item.date, item);
      for (const item of saved) map.set(item.date, item);
      return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
    });
  };

  const handleSyncProfileHealthPatch = async (patch: {
    weightKg?: number;
    restingHr?: number;
    vo2max?: number;
  }) => {
    const nextProfile: Omit<AthleteProfile, 'uid'> = {
      ...activeProfile,
      weightKg: patch.weightKg ?? activeProfile.weightKg,
      restingHr: patch.restingHr ?? activeProfile.restingHr,
      vo2max: patch.vo2max ?? activeProfile.vo2max,
    };
    await saveAthleteProfile(user.uid, nextProfile, !profile);
    setProfile({ uid: user.uid, ...nextProfile });
    showToast('ok', 'Zaktualizowano wagę / tętno spoczynkowe / VO2max w profilu.');
  };

  const navTabs: Array<{ id: AppTabId; label: string }> = [
    { id: 'kokpit', label: 'Kokpit' },
    { id: 'treningi', label: 'Treningi' },
    { id: 'kalendarz', label: 'Kalendarz' },
    { id: 'dane', label: 'Garmin i Dane' },
    { id: 'trex', label: 'Taśmy TREX' },
  ];

  const sortedHealth = [...healthLogs].sort((a, b) => b.date.localeCompare(a.date));
  const latestHealth = sortedHealth[0] || null;
  const intervalsFtp = intervalsData?.athlete?.sportSettings?.find((s) => s.ftp)?.ftp;
  const intervalsWeight = intervalsData?.athlete?.icu_weight;
  const intervalsRestingHr = intervalsData?.athlete?.icu_resting_hr;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => navigateToTab('kokpit')}
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              aria-hidden="true"
              width={32}
              height={32}
              className="w-8 h-8 shrink-0"
            />
            <span>VeloLab</span>
          </button>

          <nav className="flex items-center gap-4 sm:gap-6 overflow-x-auto min-w-0">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToTab(tab.id)}
                  className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-orange-600 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigateToTab('ankieta')}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'ankieta'
                  ? 'bg-slate-900 ring-2 ring-orange-500'
                  : 'bg-orange-600 hover:bg-orange-700'
              }`}
            >
              Nowy plan
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="max-w-7xl mx-auto w-full px-6 pt-4">
          <div
            className={`px-4 py-2.5 rounded-lg border text-xs font-medium ${
              toast.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {loadingWorkspace && !profile ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
              />
            ))}
          </div>
        ) : activeTab === 'kokpit' ? (
          <DashboardOverview
            profile={activeProfile}
            activePlan={plans[0] || null}
            calendarEvents={calendarEvents}
            workouts={workouts}
            trexLogs={trexLogs}
            latestHealth={latestHealth}
            googleConnected={false}
            onNavigate={navigateToTab}
            onCompleteEvent={async (eventId) => {
              await updateCalendarEventStatus(user.uid, eventId, 'completed');
              setCalendarEvents((prev) =>
                prev.map((e) => (e.id === eventId ? { ...e, status: 'completed' } : e))
              );
              showToast('ok', 'Oznaczono trening jako ukończony.');
            }}
          />
        ) : activeTab === 'treningi' ? (
          <WorkoutLibraryView
            workouts={workouts}
            ftpWatts={activeProfile.ftpWatts}
            onSaveWorkout={handleSaveWorkout}
            onDeleteWorkout={handleDeleteWorkout}
            onScheduleWorkout={handleScheduleWorkout}
          />
        ) : activeTab === 'ankieta' ? (
          <PlanSurveyView
            uid={user.uid}
            profile={activeProfile}
            workouts={workouts}
            googleCalendarConnected={false}
            onGenerateAndSavePlan={handleGenerateAndSavePlan}
          />
        ) : activeTab === 'kalendarz' ? (
          <CalendarPlannerView
            events={calendarEvents}
            workouts={workouts}
            googleEvents={[]}
            googleConnected={false}
            intervalsConfigured={Boolean(intervalsData?.configured)}
            syncingGoogle={false}
            syncingIntervals={syncingIntervals}
            onUpdateStatus={async (eventId, status) => {
              await updateCalendarEventStatus(user.uid, eventId, status);
              setCalendarEvents((prev) =>
                prev.map((e) => (e.id === eventId ? { ...e, status } : e))
              );
            }}
            onUpdateEvent={async (eventId, fields) => {
              await updateCalendarEventDetails(user.uid, eventId, fields);
              setCalendarEvents((prev) =>
                prev
                  .map((e) => (e.id === eventId ? { ...e, ...fields } : e))
                  .sort((a, b) => a.date.localeCompare(b.date))
              );
              showToast('ok', 'Zaktualizowano trening w kalendarzu.');
            }}
            onDeleteEvent={handleDeleteCalendarEvent}
            onCreateEvent={async (evInput) => {
              const created: CalendarWorkoutEvent = {
                ...evInput,
                id: `ev_${Date.now()}`,
                ownerId: user.uid,
              };
              await createCalendarEvent(user.uid, created);
              setCalendarEvents((prev) =>
                [...prev, created].sort((a, b) => a.date.localeCompare(b.date))
              );
              showToast('ok', `Dodano „${created.title}” na ${created.date}.`);
            }}
            onRequestGoogleSync={() => undefined}
            onRequestGoogleFetch={async () => undefined}
            onPushToIntervals={handlePushToIntervals}
            onPullFromIntervals={() => handleSyncFromIntervals(false)}
            pullingIntervals={pullingIntervals}
            lastIntervalsSync={lastIntervalsSync}
            ftpWatts={activeProfile.ftpWatts}
            intervalsActivities={intervalsData?.activities || []}
            intervalsEvents={intervalsData?.events || []}
          />
        ) : activeTab === 'dane' ? (
          <div className="space-y-6">
            {/* Sub-tab switcher inside Garmin i Dane */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setDataSubTab('garmin')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    dataSubTab === 'garmin'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <HeartPulse className="w-3.5 h-3.5 text-orange-600" />
                  <span>Garmin Connect (Zdrowie i Sen)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDataSubTab('intervals')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    dataSubTab === 'intervals'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-sky-600" />
                  <span>Intervals.icu (CTL / ATL / Jazdy)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigateToTab('profil')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-orange-600 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Edytuj profil fizjologiczny →</span>
              </button>
            </div>

            {dataSubTab === 'garmin' ? (
              <GarminHealthView
                profile={activeProfile}
                healthLogs={sortedHealth}
                intervalsWellness={intervalsData?.wellness || []}
                onSaveHealthLogs={handleSaveHealthLogs}
                onSyncProfileMetrics={handleSyncProfileHealthPatch}
              />
            ) : (
              <IntervalsAnalyticsView
                profile={activeProfile}
                calendarEvents={calendarEvents}
                intervalsData={intervalsData}
                loading={loadingIntervals}
                onRefresh={async () => {
                  await loadIntervals();
                  await handleSyncFromIntervals(true);
                }}
                onUpdateFtpWeightFromIntervals={async (ftpWatts, weightKg) => {
                  const nextProfile: Omit<AthleteProfile, 'uid'> = {
                    ...activeProfile,
                    ftpWatts,
                    weightKg,
                  };
                  await saveAthleteProfile(user.uid, nextProfile, !profile);
                  setProfile({ uid: user.uid, ...nextProfile });
                  showToast('ok', `Zaktualizowano profil: ${ftpWatts} W · ${weightKg} kg.`);
                }}
              />
            )}
          </div>
        ) : activeTab === 'profil' ? (
          <ProfileView
            profile={activeProfile}
            latestHealth={latestHealth}
            intervalsFtp={intervalsFtp}
            intervalsWeight={intervalsWeight}
            intervalsRestingHr={intervalsRestingHr}
            onSaveProfile={handleSaveProfileEditor}
            onNavigateToHealth={() => navigateToTab('dane', 'garmin')}
          />
        ) : (
          <TrexModuleView
            logs={trexLogs}
            calendarEvents={calendarEvents}
            profile={activeProfile}
            onAddPlannerSessions={async (newEvents, replaceIds) => {
              for (const id of replaceIds) {
                await deleteCalendarEvent(user.uid, id);
              }
              const stamp = Date.now();
              const created: CalendarWorkoutEvent[] = newEvents.map((ev, i) => ({
                ...ev,
                id: `str_${stamp}_${i}`,
                ownerId: user.uid,
              }));
              for (const ev of created) {
                await createCalendarEvent(user.uid, ev);
              }
              setCalendarEvents((prev) =>
                [...prev.filter((e) => !replaceIds.includes(e.id)), ...created].sort((a, b) =>
                  a.date.localeCompare(b.date)
                )
              );
              showToast('ok', `Dodano ${created.length} sesji siłowych do kalendarza.`);
            }}
            onLogSession={async (logInput) => {
              const created: TrexSessionLog = {
                ...logInput,
                id: `trex_${Date.now()}`,
                ownerId: user.uid,
              };
              await createTrexLog(user.uid, created);
              setTrexLogs((prev) => [created, ...prev]);
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <button
            type="button"
            onClick={() => navigateToTab('profil')}
            className="inline-flex items-center gap-2 text-slate-600 hover:text-orange-600 font-medium cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>
              {activeProfile.displayName || 'Kolarz'} · {activeProfile.heightCm || 178} cm ·{' '}
              {activeProfile.weightKg} kg · {activeProfile.ftpWatts} W (
              {(activeProfile.ftpWatts / Math.max(35, activeProfile.weightKg)).toFixed(2)} W/kg) —
              Edytuj profil
            </span>
          </button>

        </div>
      </footer>

      <ConfirmationModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        details={pendingConfirm?.details}
        confirmLabel={pendingConfirm?.confirmLabel || 'Potwierdź'}
        destructive={pendingConfirm?.destructive}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.run();
            setPendingConfirm(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}
