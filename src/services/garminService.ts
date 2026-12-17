import { GarminDailyHealth, IntervalsWellnessPoint } from '../types/training';

export interface GarminStatusResponse {
  configured: boolean;
  connected: boolean;
}

export interface GarminHealthResponse {
  configured: boolean;
  connected: boolean;
  metrics: GarminDailyHealth[];
  error?: string;
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export async function fetchGarminStatus(): Promise<GarminStatusResponse> {
  const res = await fetch('/api/garmin/status', { credentials: 'include' });
  if (!res.ok) return { configured: false, connected: false };
  return (await res.json()) as GarminStatusResponse;
}

export async function fetchGarminAuthUrl(): Promise<string> {
  const res = await fetch('/api/auth/garmin/url', { credentials: 'include' });
  const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !body.url) {
    throw new Error(body.error || 'Nie udało się pobrać adresu autoryzacji Garmin Connect.');
  }
  return body.url;
}

export async function fetchGarminHealthMetrics(): Promise<GarminHealthResponse> {
  const res = await fetch('/api/garmin/health', { credentials: 'include' });
  const body = (await res.json().catch(() => ({}))) as GarminHealthResponse;
  if (!res.ok && !body.configured) {
    return { configured: false, connected: false, metrics: [] };
  }
  return {
    configured: Boolean(body.configured),
    connected: Boolean(body.connected),
    metrics: Array.isArray(body.metrics) ? body.metrics : [],
    error: body.error,
  };
}

export async function logoutGarmin(): Promise<void> {
  await fetch('/api/auth/garmin/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export function convertIntervalsWellnessToGarminHealth(
  wellness: IntervalsWellnessPoint[]
): GarminDailyHealth[] {
  return wellness
    .filter(
      (w) =>
        /^\d{4}-\d{2}-\d{2}$/.test(w.id) &&
        (typeof w.restingHR === 'number' ||
          typeof w.hrv === 'number' ||
          typeof w.sleepSecs === 'number' ||
          typeof w.sleepScore === 'number' ||
          typeof w.steps === 'number' ||
          typeof w.stress === 'number' ||
          typeof w.vo2max === 'number' ||
          typeof w.weight === 'number')
    )
    .map((w) => ({
      id: w.id,
      date: w.id,
      restingHr: typeof w.restingHR === 'number' ? Math.round(w.restingHR) : undefined,
      hrvMs: typeof w.hrv === 'number' ? Math.round(w.hrv) : undefined,
      sleepHours:
        typeof w.sleepSecs === 'number'
          ? Number((w.sleepSecs / 3600).toFixed(2))
          : undefined,
      sleepScore:
        typeof w.sleepScore === 'number' ? Math.round(w.sleepScore) : undefined,
      stressAvg:
        typeof w.stress === 'number' ? Math.round(w.stress) : undefined,
      steps: typeof w.steps === 'number' ? Math.round(w.steps) : undefined,
      vo2max: typeof w.vo2max === 'number' ? Number(w.vo2max.toFixed(1)) : undefined,
      weightKg:
        typeof w.weight === 'number' ? Number(w.weight.toFixed(1)) : undefined,
      source: 'intervals_garmin' as const,
    }));
}

function normalizeDateCandidate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = trimmed.match(/^(\d{2})[./](\d{2})[./](\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return null;
}

function numField(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(',', '.').replace(/[^\d.-]/g, '');
    const n = Number(cleaned);
    if (cleaned && Number.isFinite(n)) return n;
  }
  return undefined;
}

export function parseGarminExportFile(
  rawText: string,
  filename: string
): GarminDailyHealth[] {
  const lowerName = filename.toLowerCase();
  const byDate = new Map<string, GarminDailyHealth>();

  const upsert = (date: string, patch: Partial<GarminDailyHealth>) => {
    const prev = byDate.get(date) || { id: date, date, source: 'garmin_file' as const };
    const next: GarminDailyHealth = { ...prev, ...patch, id: date, date, source: 'garmin_file' };
    byDate.set(date, next);
  };

  if (lowerName.endsWith('.json') || rawText.trim().startsWith('[') || rawText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null
          ? [parsed]
          : [];

      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const date =
          normalizeDateCandidate(rec['calendarDate']) ||
          normalizeDateCandidate(rec['date']) ||
          normalizeDateCandidate(rec['summaryDate']);
        if (!date) continue;

        const patch: Partial<GarminDailyHealth> = {};

        // UDSFile fields
        const rhr =
          numField(rec['restingHeartRate']) ??
          numField(rec['restingHeartRateInBeatsPerMinute']) ??
          numField(rec['currentDayRestingHeartRate']);
        if (rhr && rhr >= 25 && rhr <= 150) patch.restingHr = Math.round(rhr);

        const steps = numField(rec['totalSteps']) ?? numField(rec['steps']);
        if (steps !== undefined && steps >= 0) patch.steps = Math.round(steps);

        const stress =
          numField(rec['averageStressLevel']) ??
          numField((rec['allDayStress'] as Record<string, unknown> | undefined)?.['averageStressLevel']);
        if (stress !== undefined && stress >= 0 && stress <= 100) patch.stressAvg = Math.round(stress);

        const bbObj = rec['bodyBattery'] as Record<string, unknown> | undefined;
        const bbHigh =
          numField(rec['bodyBatteryHighestValue']) ??
          numField(bbObj?.['highestValue']);
        const bbLow =
          numField(rec['bodyBatteryLowestValue']) ??
          numField(bbObj?.['lowestValue']);
        const bbCharged =
          numField(rec['bodyBatteryChargedValue']) ??
          numField(bbObj?.['chargedValue']);
        if (bbHigh !== undefined) patch.bodyBatteryHigh = Math.round(bbHigh);
        if (bbLow !== undefined) patch.bodyBatteryLow = Math.round(bbLow);
        if (bbCharged !== undefined) patch.bodyBatteryCharged = Math.round(bbCharged);

        // Sleep fields
        const deepSec = numField(rec['deepSleepSeconds']) ?? numField(rec['deepSleepDurationInSeconds']);
        const remSec = numField(rec['remSleepSeconds']) ?? numField(rec['remSleepDurationInSeconds']);
        const lightSec = numField(rec['lightSleepSeconds']) ?? numField(rec['lightSleepDurationInSeconds']);
        const totalSleepSec =
          numField(rec['durationInSeconds']) ??
          (deepSec !== undefined || remSec !== undefined || lightSec !== undefined
            ? (deepSec || 0) + (remSec || 0) + (lightSec || 0)
            : undefined);

        if (totalSleepSec && totalSleepSec > 0) {
          patch.sleepHours = Number((totalSleepSec / 3600).toFixed(2));
        }
        if (deepSec !== undefined) patch.deepSleepMin = Math.round(deepSec / 60);
        if (remSec !== undefined) patch.remSleepMin = Math.round(remSec / 60);
        if (lightSec !== undefined) patch.lightSleepMin = Math.round(lightSec / 60);

        const sleepScore =
          numField((rec['sleepScores'] as Record<string, unknown> | undefined)?.['overallScore']) ??
          numField((rec['overallSleepScore'] as Record<string, unknown> | undefined)?.['value']) ??
          numField(rec['sleepScore']);
        if (sleepScore !== undefined) patch.sleepScore = Math.round(sleepScore);

        const hrv =
          numField(rec['lastNightAvg']) ??
          numField(rec['hrvMs']) ??
          numField(rec['weeklyAvg']);
        if (hrv && hrv >= 1 && hrv <= 300) patch.hrvMs = Math.round(hrv);

        const weightGrams = numField(rec['weightInGrams']) ?? numField(rec['weight']);
        if (weightGrams) {
          const kg = weightGrams > 350 ? weightGrams / 1000 : weightGrams;
          if (kg >= 30 && kg <= 250) patch.weightKg = Number(kg.toFixed(1));
        }

        const vo2 = numField(rec['vo2Max']) ?? numField(rec['vo2max']);
        if (vo2 && vo2 >= 15 && vo2 <= 100) patch.vo2max = Number(vo2.toFixed(1));

        upsert(date, patch);
      }

      return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
    } catch {
      return [];
    }
  }

  // CSV fallback (Garmin Connect Web CSV export or general daily health CSV)
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const splitRow = (row: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const cDate = findCol(['date', 'data', 'kalendarz']);
  const cSleep = findCol(['sleep', 'sen', 'duration']);
  const cSleepScore = findCol(['score', 'wynik snu']);
  const cRhr = findCol(['resting', 'spoczynk', 'rhr']);
  const cHrv = findCol(['hrv', 'zmienność']);
  const cStress = findCol(['stress', 'stres']);
  const cSteps = findCol(['steps', 'kroki']);
  const cBb = findCol(['body battery', 'bateria']);
  const cWeight = findCol(['weight', 'waga', 'masa']);
  const cVo2 = findCol(['vo2']);

  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const date = cDate >= 0 ? normalizeDateCandidate(cols[cDate]) : null;
    if (!date) continue;

    const patch: Partial<GarminDailyHealth> = {};
    if (cSleep >= 0) {
      const rawSleep = cols[cSleep];
      if (/^\d{1,2}:\d{2}/.test(rawSleep)) {
        const [hh, mm] = rawSleep.split(':').map(Number);
        patch.sleepHours = Number((hh + mm / 60).toFixed(2));
      } else {
        const n = numField(rawSleep);
        if (n !== undefined) {
          patch.sleepHours = n > 24 ? Number((n / 60).toFixed(2)) : Number(n.toFixed(2));
        }
      }
    }
    if (cSleepScore >= 0) patch.sleepScore = numField(cols[cSleepScore]);
    if (cRhr >= 0) patch.restingHr = numField(cols[cRhr]);
    if (cHrv >= 0) patch.hrvMs = numField(cols[cHrv]);
    if (cStress >= 0) patch.stressAvg = numField(cols[cStress]);
    if (cSteps >= 0) patch.steps = numField(cols[cSteps]);
    if (cBb >= 0) patch.bodyBatteryHigh = numField(cols[cBb]);
    if (cWeight >= 0) patch.weightKg = numField(cols[cWeight]);
    if (cVo2 >= 0) patch.vo2max = numField(cols[cVo2]);

    upsert(date, patch);
  }

  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export interface ReadinessAssessment {
  label: string;
  tone: 'high' | 'moderate' | 'low' | 'neutral';
  advice: string;
}

export function computeReadinessAssessment(
  latest: GarminDailyHealth | null,
  history: GarminDailyHealth[]
): ReadinessAssessment {
  if (!latest) {
    return {
      label: 'Brak odczytów zdrowia',
      tone: 'neutral',
      advice:
        'Połącz Garmin Connect lub zaimportuj dane zdrowotne, aby dopasowywać intensywność na trenażerze do regeneracji.',
    };
  }

  const hrvLogs = history.filter((h) => typeof h.hrvMs === 'number');
  const avgHrv =
    hrvLogs.length > 0
      ? hrvLogs.reduce((acc, h) => acc + (h.hrvMs || 0), 0) / hrvLogs.length
      : null;

  let score = 0;
  let factors = 0;

  if (typeof latest.sleepHours === 'number') {
    factors++;
    if (latest.sleepHours >= 7.2) score += 2;
    else if (latest.sleepHours >= 6.2) score += 1;
    else score -= 1;
  }

  if (typeof latest.hrvMs === 'number' && avgHrv) {
    factors++;
    const ratio = latest.hrvMs / avgHrv;
    if (ratio >= 0.96) score += 2;
    else if (ratio >= 0.86) score += 1;
    else score -= 1;
  }

  if (typeof latest.bodyBatteryHigh === 'number') {
    factors++;
    if (latest.bodyBatteryHigh >= 75) score += 2;
    else if (latest.bodyBatteryHigh >= 55) score += 1;
    else score -= 1;
  }

  if (typeof latest.stressAvg === 'number') {
    factors++;
    if (latest.stressAvg <= 30) score += 1;
    else if (latest.stressAvg >= 50) score -= 1;
  }

  if (factors === 0) {
    return {
      label: 'Dane częściowe',
      tone: 'neutral',
      advice: 'Uzupełnij dane snu i HRV z Garmin Connect, aby wyliczyć rekomendację treningową.',
    };
  }

  const norm = score / factors;
  if (norm >= 1.2) {
    return {
      label: 'Wysoka gotowość do obciążeń',
      tone: 'high',
      advice:
        'Organizm jest zregenerowany. Dobry dzień na mocne jednostki Sweet Spot, Próg FTP lub interwały VO2max na trenażerze.',
    };
  }
  if (norm >= 0.4) {
    return {
      label: 'Gotowość umiarkowana',
      tone: 'moderate',
      advice:
        'Zrealizuj zaplanowaną jazdę w strefie Z2/Tempo lub sesję stabilizacyjną na taśmach TREX, pilnując nawodnienia.',
    };
  }
  return {
    label: 'Zalecana regeneracja',
    tone: 'low',
    advice:
      'Obniżona regeneracja (sen/HRV/stres). Zamień dzisiejszy akcent ERG na spokojne kręcenie Z1/Z2 lub lekką mobilizację TREX.',
  };
}
