import { PLAN_DAYS, PLAN_WEEKS } from '../data/studio260Plan';
import { CalendarWorkoutEvent, TrainingPlan } from '../types/training';

export const STUDIO260_PLAN_ID = 's260_plan_ftp_225_260';
const IMPORT_FLAG_KEY = 'velolab.studio260Imported.v1';

export function isStudio260Imported(): boolean {
  try {
    return window.localStorage.getItem(IMPORT_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function markStudio260Imported(): void {
  try {
    window.localStorage.setItem(IMPORT_FLAG_KEY, '1');
  } catch {
    // ignore
  }
}

/** Buduje plan i wydarzenia kalendarza z planu Studio260 (przeszłe i przyszłe). */
export function buildStudio260PlanAndEvents(
  uid: string,
  ftpWatts: number,
  weightKg: number
): { plan: TrainingPlan; events: CalendarWorkoutEvent[] } {
  const plan: TrainingPlan = {
    id: STUDIO260_PLAN_ID,
    ownerId: uid,
    title: 'Plan FTP 225 → 260 W + Trex (Studio260)',
    goal: 'ftp',
    weeksCount: PLAN_WEEKS.length,
    frequencyPerWeek: 5,
    startDate: PLAN_DAYS[0].date,
    ftpAtCreation: ftpWatts,
    weightAtCreation: weightKg,
    formLevel: 'sredniozaawansowany',
    includeTrex: true,
    status: 'active',
  };

  const events: CalendarWorkoutEvent[] = PLAN_DAYS.map((d) => ({
    id: `s260_${d.id}`,
    ownerId: uid,
    planId: STUDIO260_PLAN_ID,
    planDayId: d.id,
    date: d.date,
    title: d.title,
    type: d.type === 'trex' ? 'trex' : 'cycling',
    category: d.type === 'trex' ? 'trex' : d.type === 'test' ? 'test' : 'studio260',
    durationMin: d.durationMin,
    targetTss: d.tss,
    status: 'planned',
    strengthSession: d.sessionKey,
    notes: `Tydzień ${d.week} · ${d.dayLabel}`,
  }));

  return { plan, events };
}
