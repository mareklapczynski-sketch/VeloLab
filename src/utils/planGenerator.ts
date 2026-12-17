import { DEFAULT_TRAINER_WORKOUTS } from '../data/trainerWorkouts';
import {
  CalendarWorkoutEvent,
  FormLevel,
  TrainerWorkout,
  TrainingGoal,
  TrainingPlan,
} from '../types/training';

export interface PlanSurveyInput {
  formLevel: FormLevel;
  weightKg: number;
  ftpWatts: number;
  goal: TrainingGoal;
  weeklyFrequency: number;
  preferredDays: number[]; // 1..7 (Mon..Sun)
  weeksCount: number;
  includeTrex: boolean;
  startDate: string; // YYYY-MM-DD
}

export const GOAL_LABELS: Record<TrainingGoal, { title: string; subtitle: string }> = {
  ftp: {
    title: 'Wzrost FTP (Moc progowa)',
    subtitle: 'Sweet Spot, Over-Unders i bloki progowe na podniesienie mocy godzinowej',
  },
  gran_fondo: {
    title: 'Gran Fondo / Dystans 150+ km',
    subtitle: 'Długa baza tlenowa Z2, kadencja oraz wytrzymałość Sweet Spot',
  },
  wyscig: {
    title: 'Wyścig ze startu wspólnego / Kryterium',
    subtitle: 'Mikrointerwały 30/30s, VO2max oraz powtarzalne przyspieszenia',
  },
  gory: {
    title: 'Górskie podjazdy i etapówki',
    subtitle: 'Praca w niskiej kadencji, długie bloki FTP oraz poprawa stosunku W/kg',
  },
  czasowka: {
    title: 'Jazda indywidualna na czas (TT)',
    subtitle: 'Równe tempo w pozycji aero 2×20 min i precyzyjna kontrola mocy',
  },
  baza: {
    title: 'Baza zimowa i redukcja masy',
    subtitle: 'Regularne jednostki tlenowe na trenażerze wsparte stabilizacją TREX',
  },
};

export const FORM_LABELS: Record<FormLevel, { label: string; tssMultiplier: number }> = {
  poczatkujacy: { label: 'Początkujący (1–3h/tyg)', tssMultiplier: 0.72 },
  sredniozaawansowany: { label: 'Średniozaawansowany (4–7h/tyg)', tssMultiplier: 0.9 },
  zaawansowany: { label: 'Zaawansowany (8–12h/tyg)', tssMultiplier: 1.05 },
  wyczynowy: { label: 'Wyczynowy (12+ h/tyg)', tssMultiplier: 1.2 },
};

function sanitizeStartDate(rawDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(startIso: string, addDays: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + addDays);
  return dt.toISOString().slice(0, 10);
}

function getIsoDayOfWeek(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  return day === 0 ? 7 : day;
}

function pickWorkoutByPreference(
  workouts: TrainerWorkout[],
  preferredCategories: string[]
): TrainerWorkout {
  const safePool = workouts.length > 0 ? workouts : DEFAULT_TRAINER_WORKOUTS;
  for (const cat of preferredCategories) {
    const match = safePool.find((w) => w.category === cat);
    if (match) return match;
  }
  return safePool[0];
}

export function generateTrainingPlanFromSurvey(
  ownerId: string,
  survey: PlanSurveyInput,
  workoutLibrary: TrainerWorkout[]
): {
  plan: TrainingPlan;
  events: CalendarWorkoutEvent[];
} {
  const safeLibrary = workoutLibrary.length > 0 ? workoutLibrary : DEFAULT_TRAINER_WORKOUTS;
  const safeStartDate = sanitizeStartDate(survey.startDate);
  const safeFrequency = Math.min(7, Math.max(1, Math.round(survey.weeklyFrequency || 4)));
  const safeWeeks = Math.min(24, Math.max(1, Math.round(survey.weeksCount || 8)));
  const safeWeight = Math.min(250, Math.max(35, Number(survey.weightKg) || 74));
  const safeFtp = Math.min(800, Math.max(60, Number(survey.ftpWatts) || 240));

  const planId = `plan_${Date.now()}`;
  const wkg = (safeFtp / safeWeight).toFixed(2);
  const goalInfo = GOAL_LABELS[survey.goal] || GOAL_LABELS.ftp;
  const planTitle = `${goalInfo.title} · ${safeWeeks} tyg. (${wkg} W/kg)`;

  const plan: TrainingPlan = {
    id: planId,
    ownerId,
    title: planTitle.slice(0, 140),
    goal: survey.goal,
    weeksCount: safeWeeks,
    frequencyPerWeek: safeFrequency,
    startDate: safeStartDate,
    ftpAtCreation: safeFtp,
    weightAtCreation: safeWeight,
    formLevel: survey.formLevel,
    includeTrex: survey.includeTrex,
    status: 'active',
  };

  // Ensure preferredDays count matches weeklyFrequency cleanly
  const validDays = (survey.preferredDays || []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  const sortedDays = [...new Set(validDays)].sort((a, b) => a - b);
  const fallbackOrder = [2, 4, 6, 3, 5, 7, 1];
  while (sortedDays.length < safeFrequency) {
    const next = fallbackOrder.find((d) => !sortedDays.includes(d));
    if (!next) break;
    sortedDays.push(next);
  }
  const activeDays = sortedDays.slice(0, safeFrequency).sort((a, b) => a - b);

  const goalTemplates: Record<TrainingGoal, string[][]> = {
    ftp: [['sweetspot', 'threshold'], ['vo2max', 'threshold'], ['endurance'], ['threshold', 'sweetspot'], ['endurance']],
    gran_fondo: [['endurance'], ['sweetspot', 'tempo'], ['endurance'], ['tempo', 'threshold'], ['endurance']],
    wyscig: [['anaerobic', 'vo2max'], ['sweetspot'], ['vo2max', 'threshold'], ['endurance'], ['anaerobic']],
    gory: [['tempo', 'sweetspot'], ['vo2max'], ['endurance'], ['threshold', 'tempo'], ['endurance']],
    czasowka: [['threshold'], ['sweetspot'], ['endurance'], ['threshold', 'vo2max'], ['endurance']],
    baza: [['endurance'], ['sweetspot', 'tempo'], ['endurance'], ['endurance'], ['recovery']],
  };

  const formScale = (FORM_LABELS[survey.formLevel] || FORM_LABELS.sredniozaawansowany).tssMultiplier;
  const events: CalendarWorkoutEvent[] = [];

  const totalDays = safeWeeks * 7;
  let sessionCounter = 0;

  for (let offset = 0; offset < totalDays; offset++) {
    const dateStr = addDaysIso(safeStartDate, offset);
    const weekIndex = Math.floor(offset / 7); // 0-based
    const isRecoveryWeek = safeWeeks >= 4 && (weekIndex + 1) % 4 === 0;
    const isTaperWeek = safeWeeks >= 4 && weekIndex === safeWeeks - 1 && survey.goal !== 'baza';
    const dayOfWeek = getIsoDayOfWeek(dateStr);

    if (!activeDays.includes(dayOfWeek)) {
      continue;
    }

    const slotInWeek = activeDays.indexOf(dayOfWeek);
    const templateRow = goalTemplates[survey.goal] || goalTemplates.ftp;
    const preferredCats = isRecoveryWeek
      ? ['recovery', 'endurance']
      : isTaperWeek
        ? slotInWeek === 0
          ? ['threshold', 'sweetspot']
          : ['endurance', 'recovery']
        : templateRow[slotInWeek % templateRow.length];

    const chosenWorkout = pickWorkoutByPreference(safeLibrary, preferredCats);
    const scaledTss = Math.max(
      15,
      Math.min(
        600,
        Math.round(
          chosenWorkout.tss *
            formScale *
            (isRecoveryWeek ? 0.65 : isTaperWeek ? 0.75 : 1 + weekIndex * 0.03)
        )
      )
    );

    sessionCounter++;
    const phaseLabel = isRecoveryWeek
      ? 'Tydzień regeneracyjny'
      : isTaperWeek
        ? 'Szczyt formy (Taper)'
        : `Tydzień ${weekIndex + 1} · Budowa`;

    events.push({
      id: `ev_${planId}_${sessionCounter}`,
      ownerId,
      planId,
      date: dateStr,
      title: chosenWorkout.title,
      type: 'cycling',
      category: chosenWorkout.category,
      workoutId: chosenWorkout.id,
      durationMin: isRecoveryWeek
        ? Math.max(35, Math.round(chosenWorkout.durationMin * 0.75))
        : chosenWorkout.durationMin,
      targetTss: scaledTss,
      status: 'planned',
      notes: `${phaseLabel} · Cel FTP: ${safeFtp} W (${wkg} W/kg)`,
    });

    // Add complementary TREX resistance band strength session if enabled
    if (survey.includeTrex && (slotInWeek === 0 || (safeFrequency >= 4 && slotInWeek === 2))) {
      sessionCounter++;
      const isCoreDay = slotInWeek === 0;
      events.push({
        id: `ev_${planId}_trex_${sessionCounter}`,
        ownerId,
        planId,
        date: dateStr,
        title: isCoreDay
          ? 'Taśmy TREX: Core & Plecy (Wiosłowanie + Pallof + Face Pull)'
          : 'Taśmy TREX: Moc Nóg & Stabilizacja Biodra (RDL + Odwodzenie)',
        type: 'trex',
        category: 'trex',
        durationMin: 25,
        targetTss: 15,
        status: 'planned',
        notes: isCoreDay
          ? 'Zestaw Neon Trex Sport: taśmy Zielona (9 kg) / Czerwona (13,6 kg), kotwica drzwiowa.'
          : 'Zestaw Neon Trex Sport: opaska na kostkę + spięte taśmy pod stopy (do 41 kg).',
      });
    }
  }

  return { plan, events };
}
