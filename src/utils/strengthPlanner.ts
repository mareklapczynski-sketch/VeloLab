import {
  LibraryExercise,
  MuscleGroup,
  STRENGTH_LIBRARY,
} from '../data/strengthLibrary';
import { FormLevel, TrainingGoal } from '../types/training';

export type StrengthPhase = 'przygotowawczy' | 'budowanie' | 'sezon';

export interface StrengthPlannerInput {
  goal: TrainingGoal;
  phase: StrengthPhase;
  sessionsPerWeek: 1 | 2 | 3;
  minutes: 20 | 30 | 45;
  equipment: 'trex' | 'bodyweight';
  level: FormLevel;
}

export interface PlannedExercise {
  exerciseId: string;
  prescription: string;
}

export interface PlannedStrengthSession {
  key: string; // 'A' | 'B' | 'C'
  title: string;
  focus: string;
  durationMin: number;
  exercises: PlannedExercise[];
}

export const PHASE_LABELS: Record<StrengthPhase, string> = {
  przygotowawczy: 'Okres przygotowawczy (jesień–zima): budowa siły',
  budowanie: 'Budowanie formy (przedsezon): siła + moc',
  sezon: 'Sezon: podtrzymanie, krótko i lekko',
};

export const GOAL_FOCUS: Record<TrainingGoal, { label: string; groups: MuscleGroup[] }> = {
  ftp: {
    label: 'Siła nóg i tylnej taśmy pod dłuższe wysiłki progowe',
    groups: ['nogi', 'tyl', 'core', 'plecy', 'biodra', 'nogi', 'lydki', 'push'],
  },
  gran_fondo: {
    label: 'Wytrzymałość tułowia i postawa na wiele godzin w siodle',
    groups: ['core', 'plecy', 'tyl', 'nogi', 'biodra', 'plecy', 'push', 'lydki'],
  },
  wyscig: {
    label: 'Moc i dynamika pod ataki i sprinty',
    groups: ['moc', 'nogi', 'tyl', 'core', 'biodra', 'plecy', 'push', 'lydki'],
  },
  gory: {
    label: 'Siła jednonóż i pośladki pod długie podjazdy',
    groups: ['nogi', 'tyl', 'nogi', 'core', 'plecy', 'biodra', 'lydki', 'push'],
  },
  czasowka: {
    label: 'Core i plecy pod stabilną pozycję aero',
    groups: ['core', 'plecy', 'tyl', 'nogi', 'biodra', 'core', 'push', 'lydki'],
  },
  baza: {
    label: 'Ogólna siła całego ciała i zapobieganie kontuzjom',
    groups: ['nogi', 'tyl', 'core', 'plecy', 'biodra', 'push', 'lydki', 'core'],
  },
};

/** Ćwiczenia preferowane dla celu – trafiają na początek puli swojej grupy. */
const GOAL_PREFER: Record<TrainingGoal, string[]> = {
  ftp: ['split-squat-band', 'band-sldl', 'band-step-up', 'pallof', 'band-row', 'band-abduction', 'single-leg-bridge', 'band-calf-raise', 'worlds-greatest', 'hamstring-stretch'],
  gory: ['band-step-up', 'single-leg-bridge', 'split-squat-band', 'band-hip-extension', 'curtsey-squat', 'side-plank', 'face-pull', 'band-calf-raise', 'calf-stretch', 'piriformis-stretch'],
  czasowka: ['plank-leg-lift', 'side-plank', 'swimmer', 'face-pull', 'reverse-fly', 'band-pull-through', 'dead-bug', 'scapula-push-up', 'worlds-greatest', 'lat-stretch'],
  gran_fondo: ['dead-bug', 'swimmer', 'y-raise', 'face-pull', 'glute-bridge-march', 'monster-walk', 'scapula-push-up', 'side-plank', 'calf-raise', 'lat-stretch', 'piriformis-stretch'],
  wyscig: ['jump-squat', 'split-jump', 'split-squat-band', 'band-pull-through', 'pallof', 'push-up', 'skier', 'band-calf-raise', 'worlds-greatest'],
  baza: ['band-squat', 'band-sldl', 'pallof', 'band-row', 'incline-push-up', 'monster-walk', 'calf-raise', 'dead-bug', 'hamstring-stretch'],
};

const POWER_GOALS: TrainingGoal[] = ['wyscig', 'ftp', 'gory'];

const LEVEL_CAP: Record<FormLevel, number> = {
  poczatkujacy: 1,
  sredniozaawansowany: 2,
  zaawansowany: 3,
  wyczynowy: 3,
};

const MAIN_COUNT: Record<StrengthPlannerInput['minutes'], number> = { 20: 4, 30: 6, 45: 8 };
const MOBILITY_COUNT: Record<StrengthPlannerInput['minutes'], number> = { 20: 1, 30: 2, 45: 2 };

/** Ćwiczenie siłowe może zastąpić moc, gdy faza lub poziom na nią nie pozwala. */
function prescription(ex: LibraryExercise, phase: StrengthPhase, deload = false): string {
  const side = ex.perSide ? ' / stronę' : '';
  let sets: number;
  let body: string;

  switch (ex.mode) {
    case 'power':
      sets = phase === 'sezon' ? 2 : 3;
      body = `5 powt. eksplozywnie, przerwa 90 s`;
      break;
    case 'mobility':
      sets = 2;
      body = `40 s${side}`;
      return `${sets} × ${body}`;
    case 'stability':
      sets = phase === 'sezon' ? 2 : 3;
      body =
        ex.unit === 'time'
          ? `${phase === 'budowanie' ? 40 : 30} s${side}`
          : `${phase === 'przygotowawczy' ? 10 : 12} powt.${side}`;
      break;
    default:
      if (phase === 'przygotowawczy') {
        sets = 3;
        body = `10–12 powt.${side}, tempo 3 s w dół`;
      } else if (phase === 'budowanie') {
        sets = 3;
        body = `8–10 powt.${side}, ostatnie 2 ciężkie`;
      } else {
        sets = 2;
        body = `6–8 powt.${side}, dynamicznie w górę`;
      }
  }
  if (deload) sets = Math.max(1, sets - 1);
  return `${sets} × ${body}`;
}

export function deloadPrescription(p: string): string {
  const m = p.match(/^(\d+) × (.*)$/);
  if (!m) return p;
  return `${Math.max(1, Number(m[1]) - 1)} × ${m[2]}`;
}

function pool(group: MuscleGroup, input: StrengthPlannerInput): LibraryExercise[] {
  const cap = LEVEL_CAP[input.level];
  const prefer = GOAL_PREFER[input.goal];
  const rank = (id: string) => {
    const i = prefer.indexOf(id);
    return i < 0 ? 100 : i;
  };
  return STRENGTH_LIBRARY.filter(
    (e) =>
      e.group === group &&
      e.level <= cap &&
      (input.equipment === 'trex' || e.equipment === 'masa ciała')
  ).sort((a, b) => rank(a.id) - rank(b.id));
}

export function generateStrengthPlan(input: StrengthPlannerInput): PlannedStrengthSession[] {
  const focus = GOAL_FOCUS[input.goal];
  let groups = focus.groups.slice(0, MAIN_COUNT[input.minutes]);
  // W okresie przygotowawczym i u początkujących moc zastępujemy siłą nóg.
  const powerAllowed = input.phase !== 'przygotowawczy' && LEVEL_CAP[input.level] >= 2;
  if (!powerAllowed) groups = groups.map((g) => (g === 'moc' ? 'nogi' : g));
  // W fazie budowania dorzucamy moc kosztem drugiego ćwiczenia z tej samej grupy.
  if (
    powerAllowed &&
    POWER_GOALS.includes(input.goal) &&
    input.phase === 'budowanie' &&
    !groups.includes('moc') &&
    groups.length >= 6
  ) {
    const dupIdx = groups.findIndex((g, i) => groups.indexOf(g) !== i);
    if (dupIdx >= 0) groups[dupIdx] = 'moc';
  }

  const keys = ['A', 'B', 'C'].slice(0, input.sessionsPerWeek);
  return keys.map((key, s) => {
    const used = new Set<string>();
    const occurrence = new Map<MuscleGroup, number>();
    const pick = (group: MuscleGroup): LibraryExercise | undefined => {
      const list = pool(group, input).length > 0 ? pool(group, input) : pool('core', input);
      const k = occurrence.get(group) ?? 0;
      occurrence.set(group, k + 1);
      for (let i = 0; i < list.length; i++) {
        const cand = list[(s * 2 + k + i) % list.length];
        if (!used.has(cand.id)) {
          used.add(cand.id);
          return cand;
        }
      }
      return undefined;
    };

    const main = groups.map(pick).filter((e): e is LibraryExercise => Boolean(e));
    const mobility = Array.from({ length: MOBILITY_COUNT[input.minutes] }, () => pick('mobilnosc')).filter(
      (e): e is LibraryExercise => Boolean(e)
    );

    // Moc zawsze na początku sesji (świeże nogi), mobilność na końcu.
    main.sort((a, b) => Number(b.mode === 'power') - Number(a.mode === 'power'));

    return {
      key,
      title: `Siła ${key}`,
      focus: focus.label,
      durationMin: input.minutes,
      exercises: [...main, ...mobility].map((e) => ({
        exerciseId: e.id,
        prescription: prescription(e, input.phase),
      })),
    };
  });
}
