import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_TRAINER_WORKOUTS } from '../data/trainerWorkouts';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  GarminDailyHealth,
  TrainerWorkout,
  TrainingPlan,
  TrexSessionLog,
} from '../types/training';
import { db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function fetchAthleteProfile(uid: string): Promise<AthleteProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      email: d.email,
      displayName: d.displayName,
      gender: d.gender || 'mezczyzna',
      heightCm: typeof d.heightCm === 'number' ? d.heightCm : 178,
      weightKg: Number(d.weightKg) || 74,
      birthYear: typeof d.birthYear === 'number' ? d.birthYear : undefined,
      ftpWatts: Number(d.ftpWatts) || 260,
      maxHr: typeof d.maxHr === 'number' ? d.maxHr : undefined,
      restingHr: typeof d.restingHr === 'number' ? d.restingHr : undefined,
      vo2max: typeof d.vo2max === 'number' ? d.vo2max : undefined,
      formLevel: d.formLevel || 'sredniozaawansowany',
      primaryGoal: d.primaryGoal || 'ftp',
      weeklyFrequency: Number(d.weeklyFrequency) || 4,
      preferredDays:
        Array.isArray(d.preferredDays) && d.preferredDays.length > 0
          ? d.preferredDays
          : [2, 4, 6, 7],
      autoSyncGoogleCalendar: Boolean(d.autoSyncGoogleCalendar),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAthleteProfile(
  uid: string,
  profile: Omit<AthleteProfile, 'uid'>,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanDays = (profile.preferredDays || [])
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      .slice(0, 7);
    const preferredDays = cleanDays.length > 0 ? cleanDays : [2, 4, 6, 7];

    const payload: Record<string, unknown> = {
      uid,
      weightKg: Math.min(250, Math.max(30, Number(profile.weightKg) || 74)),
      ftpWatts: Math.min(800, Math.max(50, Number(profile.ftpWatts) || 250)),
      formLevel: profile.formLevel,
      primaryGoal: profile.primaryGoal,
      weeklyFrequency: Math.min(7, Math.max(1, Math.round(profile.weeklyFrequency || 4))),
      preferredDays,
      autoSyncGoogleCalendar: Boolean(profile.autoSyncGoogleCalendar),
      updatedAt: serverTimestamp(),
    };
    if (profile.email) payload.email = String(profile.email).slice(0, 200);
    if (profile.displayName && profile.displayName.trim()) {
      payload.displayName = profile.displayName.trim().slice(0, 120);
    }
    if (profile.gender && ['mezczyzna', 'kobieta', 'inne'].includes(profile.gender)) {
      payload.gender = profile.gender;
    }
    if (typeof profile.heightCm === 'number' && Number.isFinite(profile.heightCm)) {
      payload.heightCm = Math.min(250, Math.max(100, Math.round(profile.heightCm)));
    }
    if (typeof profile.birthYear === 'number' && Number.isFinite(profile.birthYear)) {
      payload.birthYear = Math.min(2015, Math.max(1930, Math.round(profile.birthYear)));
    }
    if (typeof profile.maxHr === 'number' && Number.isFinite(profile.maxHr)) {
      payload.maxHr = Math.min(240, Math.max(100, Math.round(profile.maxHr)));
    }
    if (typeof profile.restingHr === 'number' && Number.isFinite(profile.restingHr)) {
      payload.restingHr = Math.min(130, Math.max(25, Math.round(profile.restingHr)));
    }
    if (typeof profile.vo2max === 'number' && Number.isFinite(profile.vo2max)) {
      payload.vo2max = Math.min(100, Math.max(15, Number(profile.vo2max.toFixed(1))));
    }

    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'users', uid), payload);
    } else {
      try {
        await updateDoc(doc(db, 'users', uid), payload);
      } catch (updateErr) {
        const code = (updateErr as { code?: string })?.code;
        if (code === 'not-found') {
          payload.createdAt = serverTimestamp();
          await setDoc(doc(db, 'users', uid), payload);
        } else {
          throw updateErr;
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchHealthLogs(uid: string): Promise<GarminDailyHealth[]> {
  const path = `users/${uid}/healthLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'healthLogs'),
      where('ownerId', '==', uid),
      limit(90)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: d.ownerId,
          date: d.date,
          sleepHours: typeof d.sleepHours === 'number' ? d.sleepHours : undefined,
          deepSleepMin: typeof d.deepSleepMin === 'number' ? d.deepSleepMin : undefined,
          remSleepMin: typeof d.remSleepMin === 'number' ? d.remSleepMin : undefined,
          lightSleepMin: typeof d.lightSleepMin === 'number' ? d.lightSleepMin : undefined,
          sleepScore: typeof d.sleepScore === 'number' ? d.sleepScore : undefined,
          restingHr: typeof d.restingHr === 'number' ? d.restingHr : undefined,
          hrvMs: typeof d.hrvMs === 'number' ? d.hrvMs : undefined,
          bodyBatteryHigh: typeof d.bodyBatteryHigh === 'number' ? d.bodyBatteryHigh : undefined,
          bodyBatteryLow: typeof d.bodyBatteryLow === 'number' ? d.bodyBatteryLow : undefined,
          bodyBatteryCharged:
            typeof d.bodyBatteryCharged === 'number' ? d.bodyBatteryCharged : undefined,
          stressAvg: typeof d.stressAvg === 'number' ? d.stressAvg : undefined,
          steps: typeof d.steps === 'number' ? d.steps : undefined,
          activeMinutes: typeof d.activeMinutes === 'number' ? d.activeMinutes : undefined,
          weightKg: typeof d.weightKg === 'number' ? d.weightKg : undefined,
          vo2max: typeof d.vo2max === 'number' ? d.vo2max : undefined,
          source: d.source || 'garmin_api',
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveHealthLogs(
  uid: string,
  logs: GarminDailyHealth[]
): Promise<GarminDailyHealth[]> {
  const path = `users/${uid}/healthLogs`;
  if (logs.length === 0) return [];
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'healthLogs'), where('ownerId', '==', uid), limit(120))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    const saved: GarminDailyHealth[] = [];

    for (const raw of logs.slice(0, 90)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
      const lid = sanitizeId(raw.date);
      const ref = doc(db, 'users', uid, 'healthLogs', lid);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        date: raw.date,
        source: raw.source,
        updatedAt: serverTimestamp(),
      };

      const clamp = (val: unknown, min: number, max: number, decimals = 0): number | undefined => {
        if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
        const clamped = Math.min(max, Math.max(min, val));
        return decimals > 0 ? Number(clamped.toFixed(decimals)) : Math.round(clamped);
      };

      const sleepHours = clamp(raw.sleepHours, 0, 24, 2);
      const deepSleepMin = clamp(raw.deepSleepMin, 0, 1440);
      const remSleepMin = clamp(raw.remSleepMin, 0, 1440);
      const lightSleepMin = clamp(raw.lightSleepMin, 0, 1440);
      const sleepScore = clamp(raw.sleepScore, 0, 100);
      const restingHr = clamp(raw.restingHr, 25, 150);
      const hrvMs = clamp(raw.hrvMs, 1, 300);
      const bodyBatteryHigh = clamp(raw.bodyBatteryHigh, 0, 100);
      const bodyBatteryLow = clamp(raw.bodyBatteryLow, 0, 100);
      const bodyBatteryCharged = clamp(raw.bodyBatteryCharged, 0, 100);
      const stressAvg = clamp(raw.stressAvg, 0, 100);
      const steps = clamp(raw.steps, 0, 150000);
      const activeMinutes = clamp(raw.activeMinutes, 0, 1440);
      const weightKg = clamp(raw.weightKg, 30, 250, 1);
      const vo2max = clamp(raw.vo2max, 15, 100, 1);

      if (sleepHours !== undefined) payload.sleepHours = sleepHours;
      if (deepSleepMin !== undefined) payload.deepSleepMin = deepSleepMin;
      if (remSleepMin !== undefined) payload.remSleepMin = remSleepMin;
      if (lightSleepMin !== undefined) payload.lightSleepMin = lightSleepMin;
      if (sleepScore !== undefined) payload.sleepScore = sleepScore;
      if (restingHr !== undefined) payload.restingHr = restingHr;
      if (hrvMs !== undefined) payload.hrvMs = hrvMs;
      if (bodyBatteryHigh !== undefined) payload.bodyBatteryHigh = bodyBatteryHigh;
      if (bodyBatteryLow !== undefined) payload.bodyBatteryLow = bodyBatteryLow;
      if (bodyBatteryCharged !== undefined) payload.bodyBatteryCharged = bodyBatteryCharged;
      if (stressAvg !== undefined) payload.stressAvg = stressAvg;
      if (steps !== undefined) payload.steps = steps;
      if (activeMinutes !== undefined) payload.activeMinutes = activeMinutes;
      if (weightKg !== undefined) payload.weightKg = weightKg;
      if (vo2max !== undefined) payload.vo2max = vo2max;

      if (existingIds.has(lid)) {
        batch.update(ref, payload);
      } else {
        payload.createdAt = serverTimestamp();
        batch.set(ref, payload);
      }

      saved.push({
        id: lid,
        ownerId: uid,
        date: raw.date,
        source: raw.source,
        sleepHours,
        deepSleepMin,
        remSleepMin,
        lightSleepMin,
        sleepScore,
        restingHr,
        hrvMs,
        bodyBatteryHigh,
        bodyBatteryLow,
        bodyBatteryCharged,
        stressAvg,
        steps,
        activeMinutes,
        weightKg,
        vo2max,
      });
    }

    if (saved.length > 0) {
      await batch.commit();
    }
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserWorkouts(uid: string): Promise<TrainerWorkout[]> {
  const path = `users/${uid}/workouts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'workouts'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        title: d.title,
        category: d.category,
        durationMin: Number(d.durationMin),
        tss: Number(d.tss),
        intensityFactor: Number(d.intensityFactor),
        description: d.description || '',
        intervals: Array.isArray(d.intervals) ? d.intervals : [],
        isCustom: Boolean(d.isCustom),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedDefaultWorkoutsForUser(uid: string): Promise<TrainerWorkout[]> {
  const path = `users/${uid}/workouts`;
  try {
    const batch = writeBatch(db);
    const seeded: TrainerWorkout[] = [];
    for (const w of DEFAULT_TRAINER_WORKOUTS) {
      const wid = sanitizeId(w.id);
      const ref = doc(db, 'users', uid, 'workouts', wid);
      batch.set(ref, {
        ownerId: uid,
        title: w.title.slice(0, 140),
        category: w.category,
        durationMin: w.durationMin,
        tss: w.tss,
        intensityFactor: w.intensityFactor,
        description: (w.description || '').slice(0, 800),
        intervals: w.intervals.slice(0, 40),
        isCustom: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      seeded.push({ ...w, id: wid, ownerId: uid });
    }
    await batch.commit();
    return seeded;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveUserWorkout(
  uid: string,
  workout: TrainerWorkout,
  isNew: boolean
): Promise<void> {
  const wid = sanitizeId(workout.id);
  const path = `users/${uid}/workouts/${wid}`;
  try {
    const payload = {
      ownerId: uid,
      title: workout.title.trim().slice(0, 140),
      category: workout.category,
      durationMin: Math.min(480, Math.max(5, Math.round(workout.durationMin))),
      tss: Math.min(600, Math.max(1, Math.round(workout.tss))),
      intensityFactor: Math.min(2.0, Math.max(0.3, Number(workout.intensityFactor.toFixed(2)))),
      description: (workout.description || '').slice(0, 800),
      intervals: workout.intervals.slice(0, 40),
      isCustom: workout.isCustom,
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'workouts', wid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _omit, ...updatePayload } = payload;
      await updateDoc(doc(db, 'users', uid, 'workouts', wid), updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteUserWorkout(uid: string, workoutId: string): Promise<void> {
  const wid = sanitizeId(workoutId);
  const path = `users/${uid}/workouts/${wid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', wid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserPlans(uid: string): Promise<TrainingPlan[]> {
  const path = `users/${uid}/plans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'plans'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: d.ownerId,
          title: d.title,
          goal: d.goal,
          weeksCount: Number(d.weeksCount),
          frequencyPerWeek: Number(d.frequencyPerWeek),
          startDate: d.startDate,
          ftpAtCreation: Number(d.ftpAtCreation),
          weightAtCreation: Number(d.weightAtCreation),
          formLevel: d.formLevel,
          includeTrex: Boolean(d.includeTrex),
          status: d.status,
        };
      })
      .sort((a, b) => b.id.localeCompare(a.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchCalendarEvents(uid: string): Promise<CalendarWorkoutEvent[]> {
  const path = `users/${uid}/calendarEvents`;
  try {
    const q = query(
      collection(db, 'users', uid, 'calendarEvents'),
      where('ownerId', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: d.ownerId,
          planId: d.planId,
          date: d.date,
          title: d.title,
          type: d.type,
          category: d.category,
          workoutId: d.workoutId,
          durationMin: Number(d.durationMin),
          targetTss: Number(d.targetTss),
          status: d.status,
          googleCalendarEventId: d.googleCalendarEventId,
          intervalsEventId: d.intervalsEventId,
          notes: d.notes,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGeneratedPlanAndEvents(
  uid: string,
  plan: TrainingPlan,
  events: CalendarWorkoutEvent[]
): Promise<void> {
  const pid = sanitizeId(plan.id);
  const path = `users/${uid}/plans/${pid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'plans', pid), {
      ownerId: uid,
      title: plan.title.slice(0, 140),
      goal: plan.goal,
      weeksCount: plan.weeksCount,
      frequencyPerWeek: plan.frequencyPerWeek,
      startDate: plan.startDate,
      ftpAtCreation: plan.ftpAtCreation,
      weightAtCreation: plan.weightAtCreation,
      formLevel: plan.formLevel,
      includeTrex: plan.includeTrex,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const ev of events.slice(0, 120)) {
      const eid = sanitizeId(ev.id);
      const evPayload: Record<string, unknown> = {
        ownerId: uid,
        planId: pid,
        date: ev.date,
        title: ev.title.slice(0, 140),
        type: ev.type,
        category: ev.category.slice(0, 40),
        durationMin: Math.min(480, Math.max(5, Math.round(ev.durationMin))),
        targetTss: Math.min(600, Math.max(0, Math.round(ev.targetTss))),
        status: ev.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (ev.workoutId) evPayload.workoutId = sanitizeId(ev.workoutId);
      if (ev.notes) evPayload.notes = ev.notes.slice(0, 600);
      batch.set(doc(db, 'users', uid, 'calendarEvents', eid), evPayload);
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createCalendarEvent(uid: string, ev: CalendarWorkoutEvent): Promise<void> {
  const eid = sanitizeId(ev.id);
  const path = `users/${uid}/calendarEvents/${eid}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      date: ev.date,
      title: ev.title.slice(0, 140),
      type: ev.type,
      category: ev.category.slice(0, 40),
      durationMin: Math.min(480, Math.max(5, Math.round(ev.durationMin))),
      targetTss: Math.min(600, Math.max(0, Math.round(ev.targetTss))),
      status: ev.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (ev.planId) payload.planId = sanitizeId(ev.planId);
    if (ev.workoutId) payload.workoutId = sanitizeId(ev.workoutId);
    if (ev.notes) payload.notes = ev.notes.slice(0, 600);
    await setDoc(doc(db, 'users', uid, 'calendarEvents', eid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCalendarEventStatus(
  uid: string,
  eventId: string,
  status: 'planned' | 'completed' | 'skipped',
  notes?: string
): Promise<void> {
  const eid = sanitizeId(eventId);
  const path = `users/${uid}/calendarEvents/${eid}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof notes === 'string') payload.notes = notes.slice(0, 600);
    await updateDoc(doc(db, 'users', uid, 'calendarEvents', eid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateCalendarEventDetails(
  uid: string,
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
  const eid = sanitizeId(eventId);
  const path = `users/${uid}/calendarEvents/${eid}`;
  try {
    const payload: Record<string, unknown> = {
      date: fields.date,
      title: fields.title.slice(0, 140),
      category: fields.category.slice(0, 40),
      durationMin: Math.min(480, Math.max(5, Math.round(fields.durationMin))),
      targetTss: Math.min(600, Math.max(0, Math.round(fields.targetTss))),
      updatedAt: serverTimestamp(),
    };
    if (fields.workoutId) payload.workoutId = sanitizeId(fields.workoutId);
    if (typeof fields.notes === 'string') payload.notes = fields.notes.slice(0, 600);
    await updateDoc(doc(db, 'users', uid, 'calendarEvents', eid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateCalendarEventSyncIds(
  uid: string,
  eventId: string,
  syncIds: { googleCalendarEventId?: string; intervalsEventId?: string }
): Promise<void> {
  const eid = sanitizeId(eventId);
  const path = `users/${uid}/calendarEvents/${eid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (syncIds.googleCalendarEventId) {
      payload.googleCalendarEventId = syncIds.googleCalendarEventId.slice(0, 200);
    }
    if (syncIds.intervalsEventId) {
      payload.intervalsEventId = syncIds.intervalsEventId.slice(0, 128);
    }
    await updateDoc(doc(db, 'users', uid, 'calendarEvents', eid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEvent(uid: string, eventId: string): Promise<void> {
  const eid = sanitizeId(eventId);
  const path = `users/${uid}/calendarEvents/${eid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'calendarEvents', eid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchTrexLogs(uid: string): Promise<TrexSessionLog[]> {
  const path = `users/${uid}/trexLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'trexLogs'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: d.ownerId,
          exerciseId: d.exerciseId,
          exerciseName: d.exerciseName,
          bandColors: Array.isArray(d.bandColors) ? d.bandColors : [],
          totalResistanceKg: Number(d.totalResistanceKg),
          sets: Number(d.sets),
          reps: Number(d.reps),
          completedDate: d.completedDate,
        };
      })
      .sort((a, b) => b.completedDate.localeCompare(a.completedDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTrexLog(uid: string, log: TrexSessionLog): Promise<void> {
  const lid = sanitizeId(log.id);
  const path = `users/${uid}/trexLogs/${lid}`;
  try {
    await setDoc(doc(db, 'users', uid, 'trexLogs', lid), {
      ownerId: uid,
      exerciseId: log.exerciseId.slice(0, 80),
      exerciseName: log.exerciseName.slice(0, 140),
      bandColors: log.bandColors.slice(0, 5),
      totalResistanceKg: Math.min(70, Math.max(4, Number(log.totalResistanceKg))),
      sets: Math.min(12, Math.max(1, Math.round(log.sets))),
      reps: Math.min(100, Math.max(1, Math.round(log.reps))),
      completedDate: log.completedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
