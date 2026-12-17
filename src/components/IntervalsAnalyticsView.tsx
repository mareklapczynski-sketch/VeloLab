import React, { useMemo, useRef, useState } from 'react';
import { Activity, FileSpreadsheet, KeyRound, LogOut, RefreshCw, TrendingUp } from 'lucide-react';
import {
  clearIntervalsCredentials,
  IntervalsDashboardResponse,
  parseIntervalsCsv,
  saveIntervalsCredentials,
  testIntervalsCredentials,
} from '../services/intervalsService';
import {
  AthleteProfile,
  CalendarWorkoutEvent,
  IntervalsActivity,
  IntervalsWellnessPoint,
} from '../types/training';

interface IntervalsAnalyticsViewProps {
  profile: AthleteProfile;
  calendarEvents: CalendarWorkoutEvent[];
  intervalsData: IntervalsDashboardResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onUpdateFtpWeightFromIntervals: (ftpWatts: number, weightKg: number) => Promise<void>;
}

export const IntervalsAnalyticsView: React.FC<IntervalsAnalyticsViewProps> = ({
  profile,
  calendarEvents,
  intervalsData,
  loading,
  onRefresh,
  onUpdateFtpWeightFromIntervals,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvActivities, setCsvActivities] = useState<IntervalsActivity[]>([]);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [athleteIdInput, setAthleteIdInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const handleConnectIntervals = async (e: React.FormEvent) => {
    e.preventDefault();
    const creds = { apiKey: apiKeyInput.trim(), athleteId: athleteIdInput.trim() || '0' };
    if (!creds.apiKey) {
      setConnectError('Wklej klucz API z Intervals.icu.');
      return;
    }
    setConnecting(true);
    setConnectError(null);
    const test = await testIntervalsCredentials(creds);
    if (!test.ok) {
      setConnectError(test.error || 'Nie udało się połączyć z Intervals.icu.');
      setConnecting(false);
      return;
    }
    saveIntervalsCredentials(creds);
    setApiKeyInput('');
    setConnecting(false);
    await onRefresh();
  };

  const handleDisconnectIntervals = async () => {
    clearIntervalsCredentials();
    await onRefresh();
  };

  const activities: IntervalsActivity[] = useMemo(() => {
    if (intervalsData?.activities && intervalsData.activities.length > 0) {
      return [...intervalsData.activities].sort((a, b) =>
        b.start_date_local.localeCompare(a.start_date_local)
      );
    }
    if (csvActivities.length > 0) {
      return [...csvActivities].sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
    }
    // Fallback to completed VeloLab trainer sessions when no external Intervals feed loaded yet
    return calendarEvents
      .filter((e) => e.status === 'completed' && e.type === 'cycling')
      .map((e) => ({
        id: e.id,
        name: e.title,
        start_date_local: e.date,
        type: 'VirtualRide',
        moving_time: e.durationMin * 60,
        icu_training_load: e.targetTss,
        trainer: true,
      }))
      .sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
  }, [intervalsData, csvActivities, calendarEvents]);

  const wellnessSeries: IntervalsWellnessPoint[] = useMemo(() => {
    if (intervalsData?.wellness && intervalsData.wellness.length > 0) {
      return [...intervalsData.wellness].sort((a, b) => a.id.localeCompare(b.id));
    }
    // Build a real CTL/ATL/TSB series from available activities if wellness array is empty
    if (activities.length === 0) return [];
    const sorted = [...activities].sort((a, b) =>
      a.start_date_local.localeCompare(b.start_date_local)
    );
    const tssByDate = new Map<string, number>();
    for (const act of sorted) {
      const d = act.start_date_local.slice(0, 10);
      tssByDate.set(d, (tssByDate.get(d) || 0) + (act.icu_training_load || 0));
    }
    const points: IntervalsWellnessPoint[] = [];
    let ctl = 25;
    let atl = 25;
    const today = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const dayTss = tssByDate.get(iso) || 0;
      ctl = ctl + (dayTss - ctl) / 42;
      atl = atl + (dayTss - atl) / 7;
      points.push({
        id: iso,
        ctl: Number(ctl.toFixed(1)),
        atl: Number(atl.toFixed(1)),
      });
    }
    return points;
  }, [intervalsData, activities]);

  const latestWellness = wellnessSeries[wellnessSeries.length - 1];
  const ctlVal = latestWellness?.ctl ?? 0;
  const atlVal = latestWellness?.atl ?? 0;
  const tsbVal = Number((ctlVal - atlVal).toFixed(1));

  const remoteFtp = intervalsData?.athlete?.sportSettings?.find((s) => s.ftp)?.ftp;
  const remoteWeight = intervalsData?.athlete?.icu_weight;

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseIntervalsCsv(text);
      setCsvActivities(parsed);
      setCsvNotice(`Zaimportowano ${parsed.length} aktywności z pliku ${file.name}.`);
    };
    reader.readAsText(file);
  };

  // Build SVG paths for CTL / ATL / TSB
  const pmcChart = useMemo(() => {
    if (wellnessSeries.length < 2) return null;
    const w = 720;
    const h = 210;
    const pad = 24;
    const values = wellnessSeries.flatMap((p) => [
      p.ctl ?? 0,
      p.atl ?? 0,
      (p.ctl ?? 0) - (p.atl ?? 0),
    ]);
    const minVal = Math.min(-25, ...values);
    const maxVal = Math.max(40, ...values);
    const span = Math.max(10, maxVal - minVal);

    const toX = (i: number) =>
      pad + (i / Math.max(1, wellnessSeries.length - 1)) * (w - pad * 2);
    const toY = (v: number) => pad + (1 - (v - minVal) / span) * (h - pad * 2);

    const buildPath = (getter: (p: IntervalsWellnessPoint) => number) =>
      wellnessSeries
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(getter(p)).toFixed(1)}`)
        .join(' ');

    return {
      w,
      h,
      zeroY: toY(0),
      ctlPath: buildPath((p) => p.ctl ?? 0),
      atlPath: buildPath((p) => p.atl ?? 0),
      tsbPath: buildPath((p) => (p.ctl ?? 0) - (p.atl ?? 0)),
      firstDate: wellnessSeries[0].id,
      lastDate: wellnessSeries[wellnessSeries.length - 1].id,
    };
  }, [wellnessSeries]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Analiza Postępów i Intervals.icu
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitoruj obciążenie CTL (Forma), ATL (Zmęczenie), bilans TSB oraz historię jazd na
            trenażerze z platformy Intervals.icu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Importuj activities.csv</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Pobieranie...' : 'Odśwież z Intervals.icu'}</span>
          </button>
        </div>
      </div>

      {/* Intervals.icu – połączenie kluczem API (zapisanym tylko w tej przeglądarce) */}
      {intervalsData && !intervalsData.configured && (
        <form
          onSubmit={handleConnectIntervals}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-orange-600" />
              Połącz Intervals.icu kluczem API
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              W Intervals.icu wejdź w <strong>Settings → Developer Settings</strong>, wygeneruj{' '}
              <em>API Key</em> i wklej go poniżej. ID zawodnika (np.{' '}
              <code className="font-mono text-slate-800">i12345</code>) widać w tym samym miejscu —
              możesz zostawić puste. Klucz zapisuje się tylko w tej przeglądarce. Dane z zegarka
              Garmin (sen, HRV, tętno spoczynkowe) trafią tu przez Intervals.icu, jeśli w jego
              ustawieniach połączysz Garmin Connect.
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-3">
            <input
              type="password"
              autoComplete="off"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Klucz API Intervals.icu"
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <input
              type="text"
              autoComplete="off"
              value={athleteIdInput}
              onChange={(e) => setAthleteIdInput(e.target.value)}
              placeholder="ID zawodnika (opcjonalnie)"
              className="md:w-56 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <button
              type="submit"
              disabled={connecting}
              className="px-4 py-2 text-sm font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 whitespace-nowrap"
            >
              {connecting ? 'Sprawdzanie...' : 'Połącz'}
            </button>
            <a
              href="https://intervals.icu/settings"
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap text-center"
            >
              Ustawienia Intervals.icu
            </a>
          </div>
          {connectError && <p className="text-xs text-rose-700">{connectError}</p>}
        </form>
      )}

      {intervalsData?.configured && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-700">
            Połączono z Intervals.icu
            {intervalsData.athlete?.name ? (
              <>
                {' '}jako <strong>{intervalsData.athlete.name}</strong>
              </>
            ) : null}
            .
          </p>
          <button
            type="button"
            onClick={handleDisconnectIntervals}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-600 rounded-lg hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            Rozłącz
          </button>
        </div>
      )}

      {intervalsData?.error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
          {intervalsData.error}
        </div>
      )}

      {csvNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
          {csvNotice}
        </div>
      )}

      {remoteFtp && remoteFtp !== profile.ftpWatts && (
        <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-800">
            Intervals.icu raportuje FTP <strong>{remoteFtp} W</strong>
            {remoteWeight ? ` oraz wagę ${remoteWeight} kg` : ''} (w VeloLab ustawiono{' '}
            {profile.ftpWatts} W).
          </p>
          <button
            type="button"
            onClick={() =>
              onUpdateFtpWeightFromIntervals(remoteFtp, remoteWeight || profile.weightKg)
            }
            className="px-3 py-1.5 text-xs font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700"
          >
            Zaktualizuj profil z Intervals.icu
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">CTL (Kondycja)</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-sky-600">
            {ctlVal.toFixed(1)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">ATL (Zmęczenie)</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-rose-600">
            {atlVal.toFixed(1)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">TSB (Świeżość / Forma)</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono-tabular ${
              tsbVal >= 0 ? 'text-emerald-600' : 'text-amber-600'
            }`}
          >
            {tsbVal > 0 ? `+${tsbVal}` : tsbVal}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">HR spoczynkowe / HRV</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-900">
            {latestWellness?.restingHR ?? intervalsData?.athlete?.icu_resting_hr ?? '—'} bpm ·{' '}
            {latestWellness?.hrv ?? '—'} ms
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Aktualne W/kg</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-orange-600">
            {(profile.ftpWatts / Math.max(35, profile.weightKg)).toFixed(2)}
          </div>
        </div>
      </div>

      {/* PMC Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-slate-700" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Wykres Zarządzania Formą (CTL / ATL / TSB)
            </h2>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-sky-600 inline-block" /> CTL (Forma)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-rose-500 inline-block" /> ATL (Zmęczenie)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-emerald-600 inline-block" /> TSB (Świeżość)
            </span>
          </div>
        </div>

        {!pmcChart ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Brak danych obciążenia. Połącz Intervals.icu, zaimportuj plik CSV lub oznacz pierwsze
            treningi jako ukończone w kalendarzu.
          </div>
        ) : (
          <svg viewBox={`0 0 ${pmcChart.w} ${pmcChart.h}`} className="w-full h-56 overflow-visible">
            <line
              x1={24}
              x2={pmcChart.w - 24}
              y1={pmcChart.zeroY}
              y2={pmcChart.zeroY}
              stroke="#cbd5e1"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            <path d={pmcChart.ctlPath} fill="none" stroke="#0284c7" strokeWidth="2.5" />
            <path d={pmcChart.atlPath} fill="none" stroke="#f43f5e" strokeWidth="2" />
            <path d={pmcChart.tsbPath} fill="none" stroke="#16a34a" strokeWidth="2" />
            <text x={24} y={pmcChart.h - 4} fontSize="10" fill="#64748b" fontFamily="JetBrains Mono">
              {pmcChart.firstDate}
            </text>
            <text
              x={pmcChart.w - 92}
              y={pmcChart.h - 4}
              fontSize="10"
              fill="#64748b"
              fontFamily="JetBrains Mono"
            >
              {pmcChart.lastDate}
            </text>
          </svg>
        )}
      </div>

      {/* Activities Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-orange-600" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Historia aktywności ({activities.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">Trenażer & Jazdy szosowe</span>
        </div>

        {activities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Brak zarejestrowanych aktywności. Skonfiguruj połączenie z Intervals.icu lub zaimportuj
            plik <code className="font-mono">activities.csv</code>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
                  <th className="px-5 py-3 font-medium">Data</th>
                  <th className="px-5 py-3 font-medium">Trening</th>
                  <th className="px-5 py-3 font-medium">Typ</th>
                  <th className="px-5 py-3 font-medium text-right">Czas</th>
                  <th className="px-5 py-3 font-medium text-right">Śr. / NP (W)</th>
                  <th className="px-5 py-3 font-medium text-right">TSS</th>
                  <th className="px-5 py-3 font-medium text-right">Śr. HR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activities.slice(0, 25).map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono-tabular text-slate-600">
                      {act.start_date_local.slice(0, 10)}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900 max-w-xs truncate">
                      {act.name}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {act.trainer ? 'Trenażer' : act.type}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-700">
                      {Math.round((act.moving_time || 0) / 60)} min
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-900 font-semibold">
                      {act.average_watts ? `${Math.round(act.average_watts)}` : '—'} /{' '}
                      {act.icu_weighted_avg_watts ? `${Math.round(act.icu_weighted_avg_watts)}` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-orange-700 font-semibold">
                      {act.icu_training_load ? Math.round(act.icu_training_load) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-600">
                      {act.average_heartrate ? `${Math.round(act.average_heartrate)} bpm` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
