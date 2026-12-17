import { WorkoutInterval } from '../types/training';

/**
 * Zamienia trening z Intervals.icu na kroki wykresu (moc w % FTP).
 * Najpierw korzysta ze strukturalnego `workout_doc`, a gdy go brak –
 * z tekstu opisu w składni Intervals.icu, np.:
 *   - 15m ramp 50-75%
 *   3x
 *   - 20m 90% 90rpm
 *   - 5m 55%
 */

function zoneFor(pct: number): number {
  if (pct < 55) return 1;
  if (pct < 76) return 2;
  if (pct < 88) return 3;
  if (pct < 106) return 4;
  if (pct < 121) return 5;
  if (pct < 150) return 6;
  return 7;
}

function step(label: string, durationSec: number, pct: number, cadence?: number, idx = 0): WorkoutInterval {
  const p = Math.round(Math.max(0, Math.min(250, pct)));
  return {
    id: `icu_step_${idx}`,
    label,
    durationSec: Math.max(1, Math.round(durationSec)),
    powerPctFtp: p,
    cadenceRpm: cadence,
    zone: zoneFor(p),
  };
}

/** Rampa dzielona na kilka schodków, żeby wykres pokazał narastanie. */
function rampSteps(label: string, sec: number, from: number, to: number, cadence?: number): WorkoutInterval[] {
  const n = Math.max(2, Math.min(6, Math.round(sec / 120)));
  return Array.from({ length: n }, (_, i) =>
    step(label, sec / n, from + ((to - from) * (i + 0.5)) / n, cadence)
  );
}

// ---------- workout_doc ----------

interface DocValue {
  value?: number;
  start?: number;
  end?: number;
  units?: string;
}
interface DocStep {
  duration?: number;
  power?: DocValue;
  cadence?: DocValue;
  text?: string;
  ramp?: boolean;
  warmup?: boolean;
  cooldown?: boolean;
  reps?: number;
  steps?: DocStep[];
}

function docPct(v: DocValue | undefined, ftp: number): { from: number; to: number } | null {
  if (!v) return null;
  const conv = (x: number) => (v.units && /^w/i.test(v.units) ? (x / ftp) * 100 : x);
  if (typeof v.start === 'number' && typeof v.end === 'number') return { from: conv(v.start), to: conv(v.end) };
  if (typeof v.value === 'number') return { from: conv(v.value), to: conv(v.value) };
  return null;
}

function fromDoc(steps: DocStep[], ftp: number, out: WorkoutInterval[]): void {
  for (const s of steps) {
    if (s.steps && s.steps.length) {
      for (let r = 0; r < Math.max(1, s.reps || 1); r++) fromDoc(s.steps, ftp, out);
      continue;
    }
    if (!s.duration) continue;
    const p = docPct(s.power, ftp) || { from: 50, to: 50 };
    const cad = s.cadence?.value;
    const label = s.text || (s.warmup ? 'Rozgrzewka' : s.cooldown ? 'Schłodzenie' : 'Interwał');
    if (Math.abs(p.from - p.to) > 1) out.push(...rampSteps(label, s.duration, p.from, p.to, cad));
    else out.push(step(label, s.duration, p.from, cad));
  }
}

// ---------- tekst opisu ----------

function parseDuration(tok: string): number | null {
  const m = tok.match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)m(?!in))?(?:(\d+)s)?$/i);
  if (!m || (!m[1] && !m[2] && !m[3])) {
    const mm = tok.match(/^(\d+)(?:min|')$/i);
    return mm ? Number(mm[1]) * 60 : null;
  }
  return (Number(m[1] || 0) * 3600) + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function parseLine(line: string, ftp: number, out: WorkoutInterval[], header: string): void {
  const body = line.replace(/^\s*-\s*/, '');
  const toks = body.split(/\s+/);
  let sec: number | null = null;
  let from: number | null = null;
  let to: number | null = null;
  let cad: number | undefined;
  const words: string[] = [];
  for (const t of toks) {
    const d: number | null = sec === null ? parseDuration(t) : null;
    if (d !== null) {
      sec = d;
      continue;
    }
    const pct = t.match(/^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?%$/);
    if (pct && from === null) {
      from = Number(pct[1]);
      to = pct[2] ? Number(pct[2]) : from;
      continue;
    }
    const watts = t.match(/^(\d+)(?:-(\d+))?w$/i);
    if (watts && from === null) {
      from = (Number(watts[1]) / ftp) * 100;
      to = watts[2] ? (Number(watts[2]) / ftp) * 100 : from;
      continue;
    }
    const rpm = t.match(/^(\d+)(?:-\d+)?rpm$/i);
    if (rpm) {
      cad = Number(rpm[1]);
      continue;
    }
    if (!/^ramp$/i.test(t)) words.push(t);
  }
  if (sec === null) return;
  const label = words.join(' ').trim() || header || 'Interwał';
  const f = from ?? 50;
  const tt = to ?? f;
  if (Math.abs(f - tt) > 1) out.push(...rampSteps(label, sec, f, tt, cad));
  else out.push(step(label, sec, f, cad));
}

function fromText(desc: string, ftp: number): WorkoutInterval[] {
  const out: WorkoutInterval[] = [];
  const lines = desc.split(/\r?\n/);
  let header = '';
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const rep = line.match(/(?:^|\s)(\d+)\s*x\s*$/i);
    if (rep && !line.startsWith('-')) {
      const reps = Number(rep[1]);
      const block: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().startsWith('-')) block.push(lines[i++].trim());
      const label = line.replace(/(\d+)\s*x\s*$/i, '').trim() || header;
      for (let r = 0; r < reps; r++) for (const b of block) parseLine(b, ftp, out, label);
      continue;
    }
    if (line.startsWith('-')) parseLine(line, ftp, out, header);
    else if (line) header = line;
    i++;
  }
  return out;
}

export function parseIntervalsWorkout(
  workoutDoc: unknown,
  description: string | undefined,
  ftp: number
): WorkoutInterval[] {
  const out: WorkoutInterval[] = [];
  const doc = workoutDoc as { steps?: DocStep[] } | null | undefined;
  if (doc && Array.isArray(doc.steps) && doc.steps.length > 0) fromDoc(doc.steps, ftp, out);
  if (out.length === 0 && description) out.push(...fromText(description, ftp));
  return out.slice(0, 200).map((s, idx) => ({ ...s, id: `icu_step_${idx}` }));
}
