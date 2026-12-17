/**
 * Lokalny magazyn danych VeloLab (localStorage przeglądarki).
 * Zastępuje Firestore – aplikacja działa bez logowania i bez serwera.
 * API (nazwy i parametry funkcji) pozostało takie samo jak w wersji z Firestore.
 */
import { DEFAULT_TRAINER_WORKOUTS } from '../data/trainerWorkouts';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from '../types/training';

export const LOCAL_USER_ID = 'local';

const PREFIX = 'velolab.';

type Collection = 'profile' | 'healthLogs' | 'workouts' | 'plans' | 'calendarEvents' | 'trexLogs';

function readJson<T>(key: Collection, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: Collection, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (err) {
    throw new Error(
      `Nie udało się zapisać danych w przeglądarce (${err instanceof Error ? err.message : 'brak miejsca'}).`
    );
  }
}

function readList<T extends { id: string }>(key: Collection): T[] {
  const list = readJson<T[]>(key, []);
  return Array.isArray(list) ? list : [];
}

function upsert<T extends { id: string }>(key: Collection, item: T): void {
  const list = readList<T>(key);
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx >= 0) list[idx] = item;
  else list.push(item);
  writeJson(key, list);
}

function patch<T extends { id: string }>(key: Collection, id: string, fields: Partial<T>): void {
  const list = readList<T>(key);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], ...fields };
  writeJson(key, list);
}

function remove(key: Collection, id: string): void {
  writeJson(
    key,
    readList<{ id: string }>(key).filter((x) => x.id !== id)
  );
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clampNum(val: unknown, min: number, max: number, decimals = 0): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const c = Math.min(max, Math.max(min, val));
  return decimals > 0 ? Number(c.toFixed(decimals)) : Math.round(c);
}

// ---------- Profil ----------

export async function fetchAthleteProfile(_uid: string): Promise<AthleteProfile | null> {
  return readJson<AthleteProfile | null>('profile', null);
}

export async function saveAthleteProfile(
  uid: string,
  profile: Omit<AthleteProfile, 'uid'>,
  _isNew: boolean
): Promise<void> {
  const cleanDays = (profile.preferredDays || [])
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
    .slice(0, 7);

  const saved: AthleteProfile = {
    ...profile,
    uid,
    weightKg: Math.min(250, Math.max(30, Number(profile.weightKg) || 74)),
    ftpWatts: Math.min(800, Math.max(50, Number(profile.ftpWatts) || 250)),
    weeklyFrequency: Math.min(7, Math.max(1, Math.round(profile.weeklyFrequency || 4))),
    preferredDays: cleanDays.length > 0 ? cleanDays : [2, 4, 6, 7],
    autoSyncGoogleCalendar: false,
    heightCm: clampNum(profile.heightCm, 100, 250),
    birthYear: clampNum(profile.birthYear, 1930, 2015),
    maxHr: clampNum(profile.maxHr, 100, 240),
    restingHr: clampNum(profile.restingHr, 25, 130),
    vo2max: clampNum(profile.vo2max, 15, 100, 1),
  };
  writeJson('profile', saved);
}

// ---------- Dane zdrowotne (Garmin / Intervals wellness) ----------

export async function fetchHealthLogs(_uid: string): Promise<GarminDailyHealth[]> {
  return readList<GarminDailyHealth>('healthLogs').sort((a, b) => b.date.localeCompare(a.date));
}

export async function saveHealthLogs(
  uid: string,
  logs: GarminDailyHealth[]
): Promise<GarminDailyHealth[]> {
  if (logs.length === 0) return [];
  const byId = new Map(readList<GarminDailyHealth>('healthLogs').map((l) => [l.id, l]));
  const saved: GarminDailyHealth[] = [];

  for (const raw of logs.slice(0, 90)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
    const lid = sanitizeId(raw.date);
    const entry: GarminDailyHealth = {
      id: lid,
      ownerId: uid,
      date: raw.date,
      source: raw.source,
      sleepHours: clampNum(raw.sleepHours, 0, 24, 2),
      deepSleepMin: clampNum(raw.deepSleepMin, 0, 1440),
      remSleepMin: clampNum(raw.remSleepMin, 0, 1440),
      lightSleepMin: clampNum(raw.lightSleepMin, 0, 1440),
      sleepScore: clampNum(raw.sleepScore, 0, 100),
      restingHr: clampNum(raw.restingHr, 25, 150),
      hrvMs: clampNum(raw.hrvMs, 1, 300),
      bodyBatteryHigh: clampNum(raw.bodyBatteryHigh, 0, 100),
      bodyBatteryLow: clampNum(raw.bodyBatteryLow, 0, 100),
      bodyBatteryCharged: clampNum(raw.bodyBatteryCharged, 0, 100),
      stressAvg: clampNum(raw.stressAvg, 0, 100),
      steps: clampNum(raw.steps, 0, 150000),
      activeMinutes: clampNum(raw.activeMinutes, 0, 1440),
      weightKg: clampNum(raw.weightKg, 30, 250, 1),
      vo2max: clampNum(raw.vo2max, 15, 100, 1),
    };
    const prev = byId.get(lid);
    const merged = { ...(prev || {}), ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined)) } as GarminDailyHealth;
    byId.set(lid, merged);
    saved.push(merged);
  }

  const all = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 365);
  writeJson('healthLogs', all);
  return saved;
}

// ---------- Treningi na trenażer ----------

export async function fetchUserWorkouts(_uid: string): Promise<TrainerWorkout[]> {
  return readList<TrainerWorkout>('workouts');
}

export async function seedDefaultWorkoutsForUser(uid: string): Promise<TrainerWorkout[]> {
  const seeded = DEFAULT_TRAINER_WORKOUTS.map((w) => ({
    ...w,
    id: sanitizeId(w.id),
    ownerId: uid,
    isCustom: false,
  }));
  const existing = readList<TrainerWorkout>('workouts');
  const ids = new Set(seeded.map((w) => w.id));
  writeJson('workouts', [...seeded, ...existing.filter((w) => !ids.has(w.id))]);
  return seeded;
}

export async function saveUserWorkout(
  uid: string,
  workout: TrainerWorkout,
  _isNew: boolean
): Promise<void> {
  upsert<TrainerWorkout>('workouts', {
    ...workout,
    id: sanitizeId(workout.id),
    ownerId: uid,
    title: workout.title.trim().slice(0, 140),
    durationMin: Math.min(480, Math.max(5, Math.round(workout.durationMin))),
    tss: Math.min(600, Math.max(1, Math.round(workout.tss))),
    intensityFactor: Math.min(2.0, Math.max(0.3, Number(workout.intensityFactor.toFixed(2)))),
    description: (workout.description || '').slice(0, 800),
    intervals: workout.intervals.slice(0, 40),
  });
}

export async function deleteUserWorkout(_uid: string, workoutId: string): Promise<void> {
  remove('workouts', sanitizeId(workoutId));
}

// ---------- Plany ----------

export async function fetchUserPlans(_uid: string): Promise<TrainingPlan[]> {
  return readList<TrainingPlan>('plans').sort((a, b) => b.id.localeCompare(a.id));
}

// ---------- Kalendarz treningów ----------

export async function fetchCalendarEvents(_uid: string): Promise<CalendarWorkoutEvent[]> {
  return readList<CalendarWorkoutEvent>('calendarEvents').sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

function normalizeEvent(uid: string, ev: CalendarWorkoutEvent): CalendarWorkoutEvent {
  return {
    ...ev,
    id: sanitizeId(ev.id),
    ownerId: uid,
    planId: ev.planId ? sanitizeId(ev.planId) : undefined,
    workoutId: ev.workoutId ? sanitizeId(ev.workoutId) : undefined,
    title: ev.title.slice(0, 140),
    category: ev.category.slice(0, 40),
    durationMin: Math.min(480, Math.max(5, Math.round(ev.durationMin))),
    targetTss: Math.min(600, Math.max(0, Math.round(ev.targetTss))),
    notes: ev.notes ? ev.notes.slice(0, 600) : undefined,
  };
}

export async function saveGeneratedPlanAndEvents(
  uid: string,
  plan: TrainingPlan,
  events: CalendarWorkoutEvent[]
): Promise<void> {
  const pid = sanitizeId(plan.id);
  upsert<TrainingPlan>('plans', {
    ...plan,
    id: pid,
    ownerId: uid,
    title: plan.title.slice(0, 140),
    status: 'active',
  });
  const list = readList<CalendarWorkoutEvent>('calendarEvents');
  const byId = new Map(list.map((e) => [e.id, e]));
  for (const ev of events.slice(0, 120)) {
    const n = normalizeEvent(uid, { ...ev, planId: pid });
    byId.set(n.id, n);
  }
  writeJson('calendarEvents', [...byId.values()]);
}

/** Zbiorczy zapis: dodaje/aktualizuje wydarzenia i usuwa wskazane – jednym zapisem. */
export async function applyCalendarChanges(
  uid: string,
  upserts: CalendarWorkoutEvent[],
  deleteIds: string[]
): Promise<CalendarWorkoutEvent[]> {
  const del = new Set(deleteIds.map(sanitizeId));
  const byId = new Map(
    readList<CalendarWorkoutEvent>('calendarEvents')
      .filter((e) => !del.has(e.id))
      .map((e) => [e.id, e])
  );
  for (const ev of upserts) {
    const n = normalizeEvent(uid, ev);
    byId.set(n.id, n);
  }
  const all = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  writeJson('calendarEvents', all);
  return all;
}

export async function createCalendarEvent(uid: string, ev: CalendarWorkoutEvent): Promise<void> {
  upsert<CalendarWorkoutEvent>('calendarEvents', normalizeEvent(uid, ev));
}

export async function updateCalendarEventStatus(
  _uid: string,
  eventId: string,
  status: 'planned' | 'completed' | 'skipped',
  notes?: string
): Promise<void> {
  const fields: Partial<CalendarWorkoutEvent> = { status };
  if (typeof notes === 'string') fields.notes = notes.slice(0, 600);
  patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), fields);
}

export async function updateCalendarEventDetails(
  _uid: string,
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
): Promise<void> {
  const p: Partial<CalendarWorkoutEvent> = {
    date: fields.date,
    title: fields.title.slice(0, 140),
    category: fields.category.slice(0, 40),
    durationMin: Math.min(480, Math.max(5, Math.round(fields.durationMin))),
    targetTss: Math.min(600, Math.max(0, Math.round(fields.targetTss))),
  };
  if (fields.workoutId) p.workoutId = sanitizeId(fields.workoutId);
  if (typeof fields.notes === 'string') p.notes = fields.notes.slice(0, 600);
  patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), p);
}

export async function updateCalendarEventSyncIds(
  _uid: string,
  eventId: string,
  syncIds: { googleCalendarEventId?: string; intervalsEventId?: string }
): Promise<void> {
  const p: Partial<CalendarWorkoutEvent> = {};
  if (syncIds.googleCalendarEventId) p.googleCalendarEventId = syncIds.googleCalendarEventId.slice(0, 200);
  if (syncIds.intervalsEventId) p.intervalsEventId = syncIds.intervalsEventId.slice(0, 128);
  patch<CalendarWorkoutEvent>('calendarEvents', sanitizeId(eventId), p);
}

export async function deleteCalendarEvent(_uid: string, eventId: string): Promise<void> {
  remove('calendarEvents', sanitizeId(eventId));
}

// ---------- Sesje TREX ----------

export async function fetchTrexLogs(_uid: string): Promise<TrexSessionLog[]> {
  return readList<TrexSessionLog>('trexLogs').sort((a, b) =>
    b.completedDate.localeCompare(a.completedDate)
  );
}

export async function createTrexLog(uid: string, log: TrexSessionLog): Promise<void> {
  upsert<TrexSessionLog>('trexLogs', {
    ...log,
    id: sanitizeId(log.id),
    ownerId: uid,
    exerciseId: log.exerciseId.slice(0, 80),
    exerciseName: log.exerciseName.slice(0, 140),
    bandColors: log.bandColors.slice(0, 5),
    totalResistanceKg: Math.min(70, Math.max(4, Number(log.totalResistanceKg))),
    sets: Math.min(12, Math.max(1, Math.round(log.sets))),
    reps: Math.min(100, Math.max(1, Math.round(log.reps))),
  });
}
