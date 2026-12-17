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

const INTERVALS_BASE = 'https://intervals.icu/api/v1';
const CREDENTIALS_STORAGE_KEY = 'velolab.intervalsCredentials';

export interface IntervalsCredentials {
  apiKey: string;
  athleteId: string;
}

/** Klucz API jest przechowywany wyłącznie w tej przeglądarce (localStorage). */
export function getIntervalsCredentials(): IntervalsCredentials | null {
  try {
    const raw = window.localStorage.getItem(CREDENTIALS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IntervalsCredentials>;
    if (!parsed.apiKey) return null;
    return { apiKey: parsed.apiKey, athleteId: parsed.athleteId?.trim() || '0' };
  } catch {
    return null;
  }
}

export function saveIntervalsCredentials(creds: IntervalsCredentials): void {
  try {
    window.localStorage.setItem(
      CREDENTIALS_STORAGE_KEY,
      JSON.stringify({ apiKey: creds.apiKey.trim(), athleteId: creds.athleteId.trim() || '0' })
    );
  } catch {
    // localStorage niedostępny (np. tryb prywatny) – ignorujemy
  }
}

export function clearIntervalsCredentials(): void {
  try {
    window.localStorage.removeItem(CREDENTIALS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function authHeaders(creds: IntervalsCredentials): Record<string, string> {
  return {
    Authorization: `Basic ${btoa(`API_KEY:${creds.apiKey}`)}`,
    Accept: 'application/json',
  };
}

function athleteUrl(creds: IntervalsCredentials, suffix = ''): string {
  return `${INTERVALS_BASE}/athlete/${encodeURIComponent(creds.athleteId)}${suffix}`;
}

/** Sprawdza klucz i zwraca nazwę zawodnika albo komunikat błędu. */
export async function testIntervalsCredentials(
  creds: IntervalsCredentials
): Promise<{ ok: boolean; name?: string; error?: string }> {
  try {
    const res = await fetch(athleteUrl(creds), { headers: authHeaders(creds) });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: 'Nieprawidłowy klucz API lub ID zawodnika.' };
    }
    if (!res.ok) return { ok: false, error: `Intervals.icu zwrócił błąd HTTP ${res.status}.` };
    const athlete = (await res.json()) as { name?: string };
    return { ok: true, name: athlete.name };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Brak połączenia z Intervals.icu: ${err.message}` : 'Brak połączenia z Intervals.icu.',
    };
  }
}

export async function fetchIntervalsDashboard(
  oldest: string,
  newest: string
): Promise<IntervalsDashboardResponse> {
  const creds = getIntervalsCredentials();
  if (!creds) {
    return { configured: false, athlete: null, wellness: [], activities: [], events: [] };
  }

  const today = new Date().toISOString().slice(0, 10);
  const headers = authHeaders(creds);
  try {
    const [athleteRes, wellnessRes, activitiesRes, eventsRes] = await Promise.all([
      fetch(athleteUrl(creds), { headers }),
      fetch(athleteUrl(creds, `/wellness?oldest=${oldest}&newest=${today}`), { headers }),
      fetch(athleteUrl(creds, `/activities?oldest=${oldest}&newest=${today}`), { headers }),
      fetch(athleteUrl(creds, `/events?oldest=${oldest}&newest=${newest}`), { headers }),
    ]);

    if (!athleteRes.ok) {
      return {
        configured: true,
        error:
          athleteRes.status === 401 || athleteRes.status === 403
            ? 'Intervals.icu odrzucił klucz API. Sprawdź klucz i ID zawodnika.'
            : `Błąd Intervals.icu (HTTP ${athleteRes.status}).`,
        wellness: [],
        activities: [],
        events: [],
      };
    }

    const [athlete, wellness, activities, events] = await Promise.all([
      athleteRes.json(),
      wellnessRes.ok ? wellnessRes.json() : [],
      activitiesRes.ok ? activitiesRes.json() : [],
      eventsRes.ok ? eventsRes.json() : [],
    ]);

    return {
      configured: true,
      athlete,
      wellness: Array.isArray(wellness) ? wellness : [],
      activities: Array.isArray(activities) ? activities : [],
      events: Array.isArray(events) ? events : [],
    };
  } catch (err) {
    return {
      configured: true,
      error: err instanceof Error ? err.message : 'Nie udało się połączyć z Intervals.icu.',
      wellness: [],
      activities: [],
      events: [],
    };
  }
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

  const creds = getIntervalsCredentials();
  if (!creds) {
    return { ok: false, count: 0, error: 'Najpierw połącz Intervals.icu (klucz API w zakładce Intervals.icu).' };
  }
  if (payload.length > 60) {
    return { ok: false, count: 0, error: 'Można wysłać maksymalnie 60 treningów naraz.' };
  }

  let res: Response;
  try {
    res = await fetch(athleteUrl(creds, '/events/bulk?upsert=true'), {
      method: 'POST',
      headers: { ...authHeaders(creds), 'Content-Type': 'application/json' },
      body: JSON.stringify(
        payload.map((ev) => ({
          ...ev,
          name: String(ev.name).slice(0, 140),
          description: String(ev.description || '').slice(0, 1500),
        }))
      ),
    });
  } catch (err) {
    return { ok: false, count: 0, error: err instanceof Error ? err.message : 'Brak połączenia z Intervals.icu.' };
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { ok: false, count: 0, error: `Intervals.icu: HTTP ${res.status} ${errText.slice(0, 200)}` };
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
