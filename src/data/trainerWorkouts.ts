import { TrainerWorkout, WorkoutCategory, WorkoutInterval } from '../types/training';

export function computeZoneFromFtpPct(pct: number): number {
  if (pct < 56) return 1;
  if (pct < 76) return 2;
  if (pct < 91) return 3;
  if (pct < 106) return 4;
  if (pct < 121) return 5;
  if (pct < 151) return 6;
  return 7;
}

export function recalculateWorkoutMetrics(intervals: WorkoutInterval[]): {
  durationMin: number;
  intensityFactor: number;
  tss: number;
} {
  if (intervals.length === 0) {
    return { durationMin: 0, intensityFactor: 0.5, tss: 0 };
  }
  let totalSec = 0;
  let weightedFourthPower = 0;
  for (const seg of intervals) {
    const sec = Math.max(10, seg.durationSec);
    const ratio = Math.max(0.3, seg.powerPctFtp / 100);
    totalSec += sec;
    weightedFourthPower += sec * Math.pow(ratio, 4);
  }
  const normalizedRatio = Math.pow(weightedFourthPower / totalSec, 0.25);
  const intensityFactor = Number(normalizedRatio.toFixed(2));
  const durationMin = Math.round(totalSec / 60);
  const tss = Math.max(1, Math.round(((totalSec * intensityFactor * intensityFactor) / 3600) * 100));
  return { durationMin, intensityFactor, tss };
}

export const WORKOUT_CATEGORY_LABELS: Record<WorkoutCategory, string> = {
  recovery: 'Regeneracja Z1',
  endurance: 'Wytrzymałość Z2',
  tempo: 'Tempo Z3',
  sweetspot: 'Sweet Spot',
  threshold: 'Próg FTP Z4',
  vo2max: 'VO2max Z5',
  anaerobic: 'Beztlen i Sprint Z6–Z7',
};

export const ZONE_COLORS: Record<number, { bg: string; hex: string; label: string }> = {
  1: { bg: 'bg-slate-400', hex: '#94A3B8', label: 'Z1 Regeneracja (<55%)' },
  2: { bg: 'bg-sky-500', hex: '#0EA5E9', label: 'Z2 Tlenowa (56–75%)' },
  3: { bg: 'bg-emerald-500', hex: '#10B981', label: 'Z3 Tempo (76–90%)' },
  4: { bg: 'bg-amber-500', hex: '#F59E0B', label: 'Z4 Próg FTP (91–105%)' },
  5: { bg: 'bg-orange-600', hex: '#EA580C', label: 'Z5 VO2max (106–120%)' },
  6: { bg: 'bg-rose-600', hex: '#E11D48', label: 'Z6 Beztlenowa (121–150%)' },
  7: { bg: 'bg-violet-600', hex: '#7C3AED', label: 'Z7 Neuromuskularna (>150%)' },
};

function makeSeg(
  id: string,
  label: string,
  durationSec: number,
  powerPctFtp: number,
  cadenceRpm = 90
): WorkoutInterval {
  return {
    id,
    label,
    durationSec,
    powerPctFtp,
    cadenceRpm,
    zone: computeZoneFromFtpPct(powerPctFtp),
  };
}

function buildWorkout(
  id: string,
  title: string,
  category: WorkoutCategory,
  description: string,
  intervals: WorkoutInterval[]
): TrainerWorkout {
  const metrics = recalculateWorkoutMetrics(intervals);
  return {
    id,
    ownerId: 'preset',
    title,
    category,
    durationMin: metrics.durationMin,
    tss: metrics.tss,
    intensityFactor: metrics.intensityFactor,
    description,
    intervals,
    isCustom: false,
  };
}

export const DEFAULT_TRAINER_WORKOUTS: TrainerWorkout[] = [
  buildWorkout(
    'preset-z2-base-60',
    'Baza Tlenowa ERG 60 min (Z2)',
    'endurance',
    'Stabilna jazda tlenowa na trenażerze w trybie ERG. Buduje gęstość kapilarną i ekonomikę spalania tłuszczów z trzema krótkimi pobudzeniami kadencji.',
    [
      makeSeg('1', 'Rozgrzewka progresywna', 600, 58, 92),
      makeSeg('2', 'Blok tlenowy I', 900, 68, 90),
      makeSeg('3', 'Wysoka kadencja (105 rpm)', 120, 74, 105),
      makeSeg('4', 'Blok tlenowy II', 900, 70, 88),
      makeSeg('5', 'Wysoka kadencja (105 rpm)', 120, 74, 105),
      makeSeg('6', 'Blok tlenowy III', 660, 68, 90),
      makeSeg('7', 'Schłodzenie', 300, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-sweetspot-3x12',
    'Sweet Spot 3 × 12 min (88–92% FTP)',
    'sweetspot',
    'Klasyczna jednostka podnosząca wytrzymałość siłową na progu mleczanowym przy umiarkowanym koszcie regeneracji. Świetna do planu pod Gran Fondo i poprawę FTP.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Otwarcie 95% FTP', 120, 95, 95),
      makeSeg('3', 'Przerwa', 180, 55, 85),
      makeSeg('4', 'Sweet Spot I', 720, 90, 90),
      makeSeg('5', 'Przerwa aktywna', 240, 55, 85),
      makeSeg('6', 'Sweet Spot II', 720, 91, 90),
      makeSeg('7', 'Przerwa aktywna', 240, 55, 85),
      makeSeg('8', 'Sweet Spot III', 720, 92, 88),
      makeSeg('9', 'Schłodzenie', 360, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-over-under-ftp',
    'Over-Unders FTP 3 × 9 min (95% / 105%)',
    'threshold',
    'Praca nad buforowaniem i utylizacją mleczanu w warunkach wyścigowych. Naprzemienne 2 minuty pod progiem i 1 minuta ponad progiem FTP.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Under 95%', 120, 95, 90),
      makeSeg('3', 'Over 105%', 60, 105, 96),
      makeSeg('4', 'Under 95%', 120, 95, 90),
      makeSeg('5', 'Over 105%', 60, 105, 96),
      makeSeg('6', 'Under 95%', 120, 95, 90),
      makeSeg('7', 'Over 105%', 60, 105, 96),
      makeSeg('8', 'Odpoczynek', 300, 52, 85),
      makeSeg('9', 'Under 95%', 120, 95, 90),
      makeSeg('10', 'Over 105%', 60, 105, 96),
      makeSeg('11', 'Under 95%', 120, 95, 90),
      makeSeg('12', 'Over 105%', 60, 105, 96),
      makeSeg('13', 'Under 95%', 120, 95, 90),
      makeSeg('14', 'Over 105%', 60, 105, 96),
      makeSeg('15', 'Schłodzenie', 420, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-vo2max-5x4',
    'VO2max Kolarskie 5 × 4 min (112% FTP)',
    'vo2max',
    'Budowa maksymalnego poboru tlenu (pułapu tlenowego) pod ataki w górach i przyspieszenia w peletonie. Utrzymuj wysoką kadencję 95–102 rpm.',
    [
      makeSeg('1', 'Rozgrzewka z 2 przyspieszeniami', 720, 62, 92),
      makeSeg('2', 'Interwał VO2max 1', 240, 112, 98),
      makeSeg('3', 'Regeneracja 1', 240, 52, 85),
      makeSeg('4', 'Interwał VO2max 2', 240, 112, 98),
      makeSeg('5', 'Regeneracja 2', 240, 52, 85),
      makeSeg('6', 'Interwał VO2max 3', 240, 112, 98),
      makeSeg('7', 'Regeneracja 3', 240, 52, 85),
      makeSeg('8', 'Interwał VO2max 4', 240, 112, 98),
      makeSeg('9', 'Regeneracja 4', 240, 52, 85),
      makeSeg('10', 'Interwał VO2max 5', 240, 114, 100),
      makeSeg('11', 'Schłodzenie', 480, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-torque-climbing',
    'Siła Podjazdowa: Niska Kadencja 4 × 6 min',
    'tempo',
    'Symulacja długiego podjazdu w niskiej kadencji 55–62 rpm w strefie Tempo/Sub-FTP (85% FTP). Wzmacnia rekrutację włókien mięśniowych i moment obrotowy.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 90),
      makeSeg('2', 'Podjazd siłowy I (60 rpm)', 360, 85, 60),
      makeSeg('3', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('4', 'Podjazd siłowy II (58 rpm)', 360, 86, 58),
      makeSeg('5', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('6', 'Podjazd siłowy III (58 rpm)', 360, 86, 58),
      makeSeg('7', 'Rozkręcenie nóg (95 rpm)', 240, 58, 95),
      makeSeg('8', 'Podjazd siłowy IV (60 rpm)', 360, 88, 60),
      makeSeg('9', 'Schłodzenie', 420, 50, 88),
    ]
  ),
  buildWorkout(
    'preset-30-30-crit',
    'Kryterium 30/30s (2 × 8 powtórzeń 125% FTP)',
    'anaerobic',
    'Mikrointerwały wyścigowe imitujące dynamiczne wyjścia z zakrętów na kryteriach i wyścigach ze startu wspólnego.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 60, 92),
      makeSeg('2', 'Sprint 30s #1', 30, 125, 102),
      makeSeg('3', 'Luz 30s', 30, 55, 85),
      makeSeg('4', 'Sprint 30s #2', 30, 125, 102),
      makeSeg('5', 'Luz 30s', 30, 55, 85),
      makeSeg('6', 'Sprint 30s #3', 30, 125, 102),
      makeSeg('7', 'Luz 30s', 30, 55, 85),
      makeSeg('8', 'Sprint 30s #4', 30, 125, 102),
      makeSeg('9', 'Luz 30s', 30, 55, 85),
      makeSeg('10', 'Sprint 30s #5', 30, 125, 102),
      makeSeg('11', 'Luz 30s', 30, 55, 85),
      makeSeg('12', 'Sprint 30s #6', 30, 125, 102),
      makeSeg('13', 'Przerwa między seriami', 360, 55, 88),
      makeSeg('14', 'Sprint 30s #7', 30, 128, 104),
      makeSeg('15', 'Luz 30s', 30, 55, 85),
      makeSeg('16', 'Sprint 30s #8', 30, 128, 104),
      makeSeg('17', 'Luz 30s', 30, 55, 85),
      makeSeg('18', 'Sprint 30s #9', 30, 128, 104),
      makeSeg('19', 'Luz 30s', 30, 55, 85),
      makeSeg('20', 'Sprint 30s #10', 30, 128, 104),
      makeSeg('21', 'Luz 30s', 30, 55, 85),
      makeSeg('22', 'Sprint 30s #11', 30, 128, 104),
      makeSeg('23', 'Luz 30s', 30, 55, 85),
      makeSeg('24', 'Sprint 30s #12', 30, 130, 105),
      makeSeg('25', 'Schłodzenie', 480, 50, 86),
    ]
  ),
  buildWorkout(
    'preset-tt-2x20',
    'Czasówka Próg FTP 2 × 20 min (98–100% FTP)',
    'threshold',
    'Długie bloki w pozycji aerodynamicznej na trenażerze, uczące równego rozkładania mocy i tolerancji dyskomfortu podczas jazdy indywidualnej na czas.',
    [
      makeSeg('1', 'Rozgrzewka', 600, 62, 92),
      makeSeg('2', 'Blok TT I (Pozycja Aero)', 1200, 98, 92),
      makeSeg('3', 'Aktywne odzyskanie', 300, 55, 85),
      makeSeg('4', 'Blok TT II (Pozycja Aero)', 1200, 100, 92),
      makeSeg('5', 'Schłodzenie', 420, 50, 85),
    ]
  ),
  buildWorkout(
    'preset-recovery-40',
    'Regeneracja Aktywna 40 min (Z1)',
    'recovery',
    'Lekkie kręcenie o wysokim komforcie oddechowym po ciężkich blokach treningowych lub dzień przed testem FTP.',
    [
      makeSeg('1', 'Rozruch', 600, 48, 88),
      makeSeg('2', 'Płynne kręcenie Z1', 1200, 53, 92),
      makeSeg('3', 'Wyciszenie', 600, 45, 85),
    ]
  ),
];
