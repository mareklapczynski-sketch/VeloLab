import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  FileUp,
  HeartPulse,
  Link2,
  LogOut,
  Moon,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import {
  computeReadinessAssessment,
  convertIntervalsWellnessToGarminHealth,
  fetchGarminAuthUrl,
  fetchGarminHealthMetrics,
  fetchGarminStatus,
  isTrustedOAuthOrigin,
  logoutGarmin,
  parseGarminExportFile,
} from '../services/garminService';
import {
  AthleteProfile,
  GarminDailyHealth,
  IntervalsWellnessPoint,
} from '../types/training';

interface GarminHealthViewProps {
  profile: AthleteProfile;
  healthLogs: GarminDailyHealth[];
  intervalsWellness: IntervalsWellnessPoint[];
  onSaveHealthLogs: (logs: GarminDailyHealth[]) => Promise<void>;
  onSyncProfileMetrics: (patch: {
    weightKg?: number;
    restingHr?: number;
    vo2max?: number;
  }) => Promise<void>;
}

export const GarminHealthView: React.FC<GarminHealthViewProps> = ({
  profile,
  healthLogs,
  intervalsWellness,
  onSaveHealthLogs,
  onSyncProfileMetrics,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const [garminConfigured, setGarminConfigured] = useState(false);
  const [garminConnected, setGarminConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const refreshGarminData = async () => {
    setSyncing(true);
    setError(null);
    try {
      const resp = await fetchGarminHealthMetrics();
      setGarminConfigured(resp.configured);
      setGarminConnected(resp.connected);
      if (resp.error) {
        setError(resp.error);
      } else if (resp.metrics.length > 0) {
        await onSaveHealthLogs(resp.metrics);
        setNotice(`Zsynchronizowano ${resp.metrics.length} dni danych zdrowotnych z Garmin Connect.`);
      } else if (resp.connected) {
        setNotice('Konto Garmin Connect jest połączone. Brak nowych rekordów w oknie ostatnich 5 dni.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd odczytu Garmin Connect.');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchGarminStatus()
      .then((s) => {
        setGarminConfigured(s.configured);
        setGarminConnected(s.connected);
      })
      .catch(() => {
        setGarminConfigured(false);
        setGarminConnected(false);
      });
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(null);
        setGarminConnected(true);
        void refreshGarminData();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data.error || 'Autoryzacja Garmin Connect została przerwana.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, []);

  const handleConnectGarmin = async () => {
    setError(null);
    setNotice(null);
    setConnecting(true);
    try {
      const authUrl = await fetchGarminAuthUrl();
      const popup = window.open(authUrl, 'oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnecting(false);
        setError('Zezwól na wyskakujące okna w przeglądarce, aby połączyć konto Garmin Connect.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const status = await fetchGarminStatus();
          setGarminConfigured(status.configured);
          setGarminConnected(status.connected);
          if (status.connected) {
            void refreshGarminData();
          }
        } catch {
          // ignore manual close status error
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Nie udało się uruchomić połączenia z Garmin.');
    }
  };

  const handleDisconnectGarmin = async () => {
    await logoutGarmin();
    setGarminConnected(false);
    setNotice('Rozłączono sesję Garmin Connect.');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setNotice(null);

    try {
      const allParsed: GarminDailyHealth[] = [];
      for (const file of Array.from(files)) {
        const text = await file.text();
        const parsed = parseGarminExportFile(text, file.name);
        allParsed.push(...parsed);
      }

      if (allParsed.length === 0) {
        setError(
          'Nie znaleziono rozpoznawalnych metryk zdrowotnych (obsługiwane pliki: UDSFile_*.json, sleepData_*.json, hrv_*.json oraz eksport CSV Garmin Connect).'
        );
        return;
      }

      await onSaveHealthLogs(allParsed);
      setNotice(`Zaimportowano i zapisano ${allParsed.length} rekordów dni z eksportu Garmin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd podczas importu pliku Garmin.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const intervalsGarminCandidates = useMemo(
    () => convertIntervalsWellnessToGarminHealth(intervalsWellness),
    [intervalsWellness]
  );

  const handleImportFromIntervalsWellness = async () => {
    if (intervalsGarminCandidates.length === 0) return;
    setError(null);
    setSyncing(true);
    try {
      await onSaveHealthLogs(intervalsGarminCandidates);
      setNotice(
        `Zapisano ${intervalsGarminCandidates.length} dni danych zdrowotnych (HR spoczynkowe, HRV, sen, waga) zsynchronizowanych przez Intervals.icu.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd zapisu danych wellness.');
    } finally {
      setSyncing(false);
    }
  };

  const sortedLogs = useMemo(
    () => [...healthLogs].sort((a, b) => b.date.localeCompare(a.date)),
    [healthLogs]
  );
  const latest = sortedLogs[0] || null;
  const readiness = useMemo(
    () => computeReadinessAssessment(latest, sortedLogs),
    [latest, sortedLogs]
  );

  // Build clean dual trend SVG (HRV & Sleep over time)
  const chartSeries = useMemo(() => {
    const chrono = [...sortedLogs].slice(0, 21).reverse();
    if (chrono.length < 2) return null;
    const w = 720;
    const h = 190;
    const pad = 24;

    const sleepVals = chrono.map((d) => d.sleepHours ?? 7);
    const hrvVals = chrono.map((d) => d.hrvMs ?? 55);
    const rhrVals = chrono.map((d) => d.restingHr ?? 52);

    const toX = (idx: number) =>
      pad + (idx / Math.max(1, chrono.length - 1)) * (w - pad * 2);

    const scalePath = (vals: number[], minFloor: number, maxCeil: number) => {
      const minV = Math.min(minFloor, ...vals);
      const maxV = Math.max(maxCeil, ...vals);
      const span = Math.max(4, maxV - minV);
      return vals
        .map((v, i) => {
          const y = pad + (1 - (v - minV) / span) * (h - pad * 2);
          return `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');
    };

    return {
      w,
      h,
      firstDate: chrono[0].date,
      lastDate: chrono[chrono.length - 1].date,
      sleepPath: scalePath(sleepVals, 4, 10),
      hrvPath: scalePath(hrvVals, 30, 90),
      rhrPath: scalePath(rhrVals, 40, 75),
    };
  }, [sortedLogs]);

  const canSyncToProfile = Boolean(
    latest && (latest.weightKg || latest.restingHr || latest.vo2max)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Integracja Garmin Connect — Zdrowie i Regeneracja
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitoruj sen, HRV, tętno spoczynkowe, Body Battery, stres i kroki, aby precyzyjnie
            dobierać intensywność na trenażerze.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,.csv,application/json,text/csv"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Importuj plik Garmin (JSON/CSV)</span>
          </button>

          {intervalsGarminCandidates.length > 0 && (
            <button
              type="button"
              onClick={handleImportFromIntervalsWellness}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${syncing ? 'animate-spin' : ''}`} />
              <span>Zaciągnij wellness z Intervals.icu ({intervalsGarminCandidates.length} dni)</span>
            </button>
          )}

          {garminConnected ? (
            <>
              <button
                type="button"
                onClick={refreshGarminData}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Synchronizacja...' : 'Synchronizuj Garmin'}</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnectGarmin}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 text-slate-600 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Rozłącz</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleConnectGarmin}
              disabled={connecting || !garminConfigured}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{connecting ? 'Autoryzacja...' : 'Połącz konto Garmin Connect'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Garmin API Setup Info if env keys not configured */}
      {!garminConfigured && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Jak połączyć rzeczywiste dane zdrowotne z zegarka Garmin?
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              Garmin Connect nie zezwala zewnętrznym aplikacjom na logowanie hasłem użytkownika (wymaga
              firmowych kluczy partnerskich{' '}
              <code className="font-mono text-slate-800">GARMIN_CLIENT_ID</code> /{' '}
              <code className="font-mono text-slate-800">GARMIN_CLIENT_SECRET</code> w Sekretach).
              Jako zawodnik najwygodniej zsynchronizujesz prawdziwe dane (sen, HRV, tętno
              spoczynkowe, kroki, stres, wagę) bez podawania hasła Garmina: w{' '}
              <strong>Intervals.icu → Ustawienia → Garmin Connect</strong> zaznacz{' '}
              <em>Download wellness data</em> i kliknij{' '}
              <strong>Zaciągnij wellness z Intervals.icu</strong>, albo zaimportuj pliki{' '}
              <code className="font-mono text-slate-800">UDSFile_*.json</code> /{' '}
              <code className="font-mono text-slate-800">sleepData_*.json</code> /{' '}
              <code className="font-mono text-slate-800">.csv</code> z eksportu Garmin Connect.
            </p>
          </div>
          <a
            href="https://intervals.icu/settings"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            Połącz w Intervals.icu
          </a>
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-900">
          {error}
        </div>
      )}

      {/* Readiness Banner */}
      <div
        className={`rounded-xl border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          readiness.tone === 'high'
            ? 'bg-emerald-50/70 border-emerald-200'
            : readiness.tone === 'moderate'
              ? 'bg-amber-50/70 border-amber-200'
              : readiness.tone === 'low'
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-white border-slate-200'
        }`}
      >
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-500">
            Ocena gotowości treningowej {latest ? `(${latest.date})` : ''}
          </div>
          <div className="font-display text-lg font-bold text-slate-900">{readiness.label}</div>
          <p className="text-xs text-slate-700 max-w-3xl">{readiness.advice}</p>
        </div>

        {canSyncToProfile && latest && (
          <button
            type="button"
            onClick={() =>
              onSyncProfileMetrics({
                weightKg: latest.weightKg,
                restingHr: latest.restingHr,
                vo2max: latest.vo2max,
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-900 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5 text-orange-600" />
            <span>Zaktualizuj wagę / HR / VO2max w Profilu</span>
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sen</span>
            <Moon className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {latest?.sleepHours !== undefined ? `${latest.sleepHours.toFixed(1)} h` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            {latest?.sleepScore !== undefined
              ? `Wynik snu: ${latest.sleepScore}/100`
              : latest?.deepSleepMin !== undefined
                ? `Głęboki: ${latest.deepSleepMin} min`
                : 'Brak odczytu'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>HRV (Nocne)</span>
            <Activity className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-600">
            {latest?.hrvMs !== undefined ? `${latest.hrvMs} ms` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Zmienność rytmu serca</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>HR spoczynkowe</span>
            <HeartPulse className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {latest?.restingHr !== undefined
              ? `${latest.restingHr} bpm`
              : profile.restingHr
                ? `${profile.restingHr} bpm`
                : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Baza spoczynkowa</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Body Battery / Stres</span>
            <BatteryCharging className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-sky-600">
            {latest?.bodyBatteryHigh !== undefined ? `${latest.bodyBatteryHigh}/100` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            Stres śr.: {latest?.stressAvg !== undefined ? `${latest.stressAvg}` : '—'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Kroki / VO2max</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
            {latest?.steps !== undefined ? latest.steps.toLocaleString('pl-PL') : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            VO2max: {latest?.vo2max ?? profile.vo2max ?? '—'} · {latest?.weightKg ?? profile.weightKg} kg
          </div>
        </div>
      </div>

      {/* Trend Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Trend Zdrowia (Sen, HRV, Tętno spoczynkowe)
          </h2>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-indigo-600 inline-block" /> Sen (h)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-emerald-600 inline-block" /> HRV (ms)
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-0.5 bg-rose-500 inline-block" /> HR spocz. (bpm)
            </span>
          </div>
        </div>

        {!chartSeries ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Brak zapisanych dni zdrowotnych. Połącz Garmin Connect, zaciągnij wellness z
            Intervals.icu lub zaimportuj plik JSON/CSV wyeksportowany z Garmin Connect.
          </div>
        ) : (
          <svg viewBox={`0 0 ${chartSeries.w} ${chartSeries.h}`} className="w-full h-48 overflow-visible">
            <path d={chartSeries.sleepPath} fill="none" stroke="#4f46e5" strokeWidth="2.5" />
            <path d={chartSeries.hrvPath} fill="none" stroke="#16a34a" strokeWidth="2.2" />
            <path d={chartSeries.rhrPath} fill="none" stroke="#f43f5e" strokeWidth="2" />
            <text x={24} y={chartSeries.h - 4} fontSize="10" fill="#64748b" fontFamily="JetBrains Mono">
              {chartSeries.firstDate}
            </text>
            <text
              x={chartSeries.w - 92}
              y={chartSeries.h - 4}
              fontSize="10"
              fill="#64748b"
              fontFamily="JetBrains Mono"
            >
              {chartSeries.lastDate}
            </text>
          </svg>
        )}
      </div>

      {/* Daily Health History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Dziennik zdrowia Garmin ({sortedLogs.length} dni)
          </h2>
          <span className="text-xs text-slate-500">Dane zapisane prywatnie w profilu</span>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Brak zapisanych pomiarów dziennych.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
                  <th className="px-5 py-3 font-medium">Data</th>
                  <th className="px-5 py-3 font-medium text-right">Sen</th>
                  <th className="px-5 py-3 font-medium text-right">HR spocz.</th>
                  <th className="px-5 py-3 font-medium text-right">HRV</th>
                  <th className="px-5 py-3 font-medium text-right">Body Battery</th>
                  <th className="px-5 py-3 font-medium text-right">Stres</th>
                  <th className="px-5 py-3 font-medium text-right">Kroki</th>
                  <th className="px-5 py-3 font-medium text-right">Waga</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedLogs.slice(0, 30).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono-tabular text-slate-700 font-medium">
                      {row.date}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-900">
                      {row.sleepHours !== undefined ? `${row.sleepHours.toFixed(1)} h` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-900">
                      {row.restingHr !== undefined ? `${row.restingHr} bpm` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-emerald-700 font-semibold">
                      {row.hrvMs !== undefined ? `${row.hrvMs} ms` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-sky-700">
                      {row.bodyBatteryHigh !== undefined
                        ? `${row.bodyBatteryLow ?? '—'}–${row.bodyBatteryHigh}`
                        : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-700">
                      {row.stressAvg !== undefined ? row.stressAvg : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-700">
                      {row.steps !== undefined ? row.steps.toLocaleString('pl-PL') : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-tabular text-slate-700">
                      {row.weightKg !== undefined ? `${row.weightKg} kg` : '—'}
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
