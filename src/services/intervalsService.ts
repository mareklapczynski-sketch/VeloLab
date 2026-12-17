import {
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsEventItem,
  IntervalsWellnessPoint,
  TrainerWorkout,
} from '../types/training';
import { exportWorkoutToIntervalsDescription } from '../utils/exporters';

export interface IntervalsDashboardResponse {
  configured: boolean;
  error?: string;
  athlete?: {
    id?: string;
    name?: string;
    icu_resting_hr?: number;
    icu_weight?: number;
    sportSettings?: Array<{
      types?: string[];
      ftp?: number;
    }>;
  } | null;
  wellness: IntervalsWellnessPoint[];
  activities: IntervalsActivity[];
  events: IntervalsEventItem[];
}

export async function fetchIntervalsDashboard(
  oldest: string,
  newest: string
): Promise<IntervalsDashboardResponse> {
  const res = await fetch(
    `/api/intervals/dashboard?oldest=${encodeURIComponent(oldest)}&newest=${encodeURIComponent(newest)}`
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    return {
      configured: true,
      error: body.error || `HTTP ${res.status}`,
      wellness: [],
      activities: [],
      events: [],
    };
  }
  return (await res.json()) as IntervalsDashboardResponse;
}

export async function pushEventsToIntervalsIcu(
  events: CalendarWorkoutEvent[],
  workouts: TrainerWorkout[]
): Promise<{ ok: boolean; count: number; error?: string }> {
  const payload = events
    .filter((ev) => ev.type === 'cycling')
    .map((ev) => {
      const matched = workouts.find((w) => w.id === ev.workoutId);
      const description = matched
        ? exportWorkoutToIntervalsDescription(matched)
        : ev.notes || `Trening kolarski ${ev.durationMin} min`;
      return {
        start_date_local: `${ev.date}T18:00:00`,
        category: 'WORKOUT',
        type: 'VirtualRide',
        name: ev.title,
        description,
        moving_time: ev.durationMin * 60,
        icu_training_load: ev.targetTss,
      };
    });

  if (payload.length === 0) {
    return { ok: false, count: 0, error: 'Brak treningów kolarskich do wysłania.' };
  }

  const res = await fetch('/api/intervals/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: payload }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return { ok: false, count: 0, error: err.error || `HTTP ${res.status}` };
  }

  return { ok: true, count: payload.length };
}

export function parseIntervalsCsv(csvText: string): IntervalsActivity[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names: string[]) => names.map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;

  const iId = idx(['id', 'activity_id']);
  const iName = idx(['name', 'title']);
  const iDate = idx(['start_date_local', 'start_date', 'date']);
  const iType = idx(['type', 'sport']);
  const iTime = idx(['moving_time', 'elapsed_time', 'duration']);
  const iLoad = idx(['icu_training_load', 'training_load', 'tss']);
  const iNp = idx(['icu_weighted_avg_watts', 'normalized_power', 'np']);
  const iWatts = idx(['average_watts', 'avg_watts', 'power']);
  const iHr = idx(['average_heartrate', 'avg_hr']);
  const iTrainer = idx(['trainer']);

  const parsed: IntervalsActivity[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    if (cols.length < 2) continue;
    const rawDate = iDate >= 0 ? cols[iDate] : new Date().toISOString().slice(0, 10);
    parsed.push({
      id: (iId >= 0 && cols[iId]) || `csv_${r}`,
      name: (iName >= 0 && cols[iName]) || 'Trening z pliku Intervals.icu',
      start_date_local: rawDate,
      type: (iType >= 0 && cols[iType]) || 'VirtualRide',
      moving_time: iTime >= 0 ? Number(cols[iTime]) || 3600 : 3600,
      icu_training_load: iLoad >= 0 ? Number(cols[iLoad]) || undefined : undefined,
      icu_weighted_avg_watts: iNp >= 0 ? Number(cols[iNp]) || undefined : undefined,
      average_watts: iWatts >= 0 ? Number(cols[iWatts]) || undefined : undefined,
      average_heartrate: iHr >= 0 ? Number(cols[iHr]) || undefined : undefined,
      trainer: iTrainer >= 0 ? cols[iTrainer] === 'true' || cols[iTrainer] === '1' : true,
    });
  }
  return parsed;
}
