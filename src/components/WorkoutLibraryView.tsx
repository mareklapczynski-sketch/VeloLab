import React, { useMemo, useState } from 'react';
import { CalendarPlus, Copy, Download, Plus, Save, Search, Trash2 } from 'lucide-react';
import {
  computeZoneFromFtpPct,
  recalculateWorkoutMetrics,
  WORKOUT_CATEGORY_LABELS,
} from '../data/trainerWorkouts';
import { TrainerWorkout, WorkoutCategory, WorkoutInterval } from '../types/training';
import { exportWorkoutToZwo, triggerFileDownload } from '../utils/exporters';
import { WorkoutChart } from './WorkoutChart';

interface WorkoutLibraryViewProps {
  workouts: TrainerWorkout[];
  ftpWatts: number;
  onSaveWorkout: (workout: TrainerWorkout, isNew: boolean) => Promise<void>;
  onDeleteWorkout: (workoutId: string) => Promise<void>;
  onScheduleWorkout: (workout: TrainerWorkout, date: string) => Promise<void>;
}

const CATEGORIES: Array<{ id: 'all' | WorkoutCategory; label: string }> = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'endurance', label: 'Z2 Baza' },
  { id: 'tempo', label: 'Tempo Z3' },
  { id: 'sweetspot', label: 'Sweet Spot' },
  { id: 'threshold', label: 'Próg FTP' },
  { id: 'vo2max', label: 'VO2max' },
  { id: 'anaerobic', label: 'Beztlen / 30-30' },
  { id: 'recovery', label: 'Regeneracja' },
];

export const WorkoutLibraryView: React.FC<WorkoutLibraryViewProps> = ({
  workouts,
  ftpWatts,
  onSaveWorkout,
  onDeleteWorkout,
  onScheduleWorkout,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | WorkoutCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(workouts[0]?.id ?? '');
  const [editing, setEditing] = useState<TrainerWorkout | null>(null);
  const [isNewMode, setIsNewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workouts.filter((w) => {
      if (filterCat !== 'all' && w.category !== filterCat) return false;
      if (q && !w.title.toLowerCase().includes(q) && !w.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [workouts, filterCat, search]);

  const activeWorkout = useMemo(() => {
    if (editing) return editing;
    return workouts.find((w) => w.id === selectedId) || filtered[0] || workouts[0] || null;
  }, [editing, workouts, selectedId, filtered]);

  const startEdit = (w: TrainerWorkout) => {
    setEditing({
      ...w,
      intervals: w.intervals.map((seg) => ({ ...seg })),
    });
    setIsNewMode(false);
    setStatusMessage(null);
  };

  const startCreateNew = () => {
    const baseIntervals: WorkoutInterval[] = [
      { id: 'n1', label: 'Rozgrzewka', durationSec: 600, powerPctFtp: 58, cadenceRpm: 90, zone: 2 },
      { id: 'n2', label: 'Blok główny 1', durationSec: 480, powerPctFtp: 92, cadenceRpm: 90, zone: 4 },
      { id: 'n3', label: 'Przerwa', durationSec: 240, powerPctFtp: 55, cadenceRpm: 85, zone: 1 },
      { id: 'n4', label: 'Blok główny 2', durationSec: 480, powerPctFtp: 94, cadenceRpm: 90, zone: 4 },
      { id: 'n5', label: 'Schłodzenie', durationSec: 300, powerPctFtp: 50, cadenceRpm: 85, zone: 1 },
    ];
    const metrics = recalculateWorkoutMetrics(baseIntervals);
    setEditing({
      id: `custom_${Date.now()}`,
      ownerId: '',
      title: 'Nowa jednostka na trenażer',
      category: 'sweetspot',
      description: 'Własny trening na trenażer smart z kontrolą mocy ERG.',
      intervals: baseIntervals,
      isCustom: true,
      ...metrics,
    });
    setIsNewMode(true);
    setStatusMessage(null);
  };

  const duplicateWorkout = (w: TrainerWorkout) => {
    setEditing({
      ...w,
      id: `custom_${Date.now()}`,
      title: `${w.title} (Kopia)`,
      isCustom: true,
      intervals: w.intervals.map((seg, i) => ({ ...seg, id: `${seg.id}_c${i}` })),
    });
    setIsNewMode(true);
    setStatusMessage(null);
  };

  const updateEditingInterval = (idx: number, patch: Partial<WorkoutInterval>) => {
    if (!editing) return;
    const nextIntervals = editing.intervals.map((seg, i) => {
      if (i !== idx) return seg;
      const updated = { ...seg, ...patch };
      updated.zone = computeZoneFromFtpPct(updated.powerPctFtp);
      return updated;
    });
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({
      ...editing,
      intervals: nextIntervals,
      ...metrics,
    });
  };

  const addIntervalRow = () => {
    if (!editing || editing.intervals.length >= 40) return;
    const nextIntervals = [
      ...editing.intervals,
      {
        id: `seg_${Date.now()}`,
        label: `Interwał #${editing.intervals.length + 1}`,
        durationSec: 300,
        powerPctFtp: 88,
        cadenceRpm: 90,
        zone: computeZoneFromFtpPct(88),
      },
    ];
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({ ...editing, intervals: nextIntervals, ...metrics });
  };

  const removeIntervalRow = (idx: number) => {
    if (!editing || editing.intervals.length <= 1) return;
    const nextIntervals = editing.intervals.filter((_, i) => i !== idx);
    const metrics = recalculateWorkoutMetrics(nextIntervals);
    setEditing({ ...editing, intervals: nextIntervals, ...metrics });
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await onSaveWorkout(editing, isNewMode);
      setSelectedId(editing.id);
      setEditing(null);
      setIsNewMode(false);
      setStatusMessage('Zapisano zmiany w bazie treningów.');
    } finally {
      setSaving(false);
    }
  };

  const handleSchedule = async () => {
    if (!activeWorkout) return;
    await onScheduleWorkout(activeWorkout, scheduleDate);
    setStatusMessage(`Dodano „${activeWorkout.title}” do kalendarza na dzień ${scheduleDate}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Baza Treningów na Trenażer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gotowe jednostki kolarskie skalowane do Twojego FTP ({ftpWatts} W) oraz edytor
            interwałów i eksport do formatu ZWO.
          </p>
        </div>

        <button
          type="button"
          onClick={startCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nowy trening</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCat(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterCat === cat.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj treningu..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
          />
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Brak treningów pasujących do wybranych kryteriów.
            </div>
          ) : (
            filtered.map((w) => {
              const isSelected = activeWorkout?.id === w.id && !editing;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setIsNewMode(false);
                    setSelectedId(w.id);
                    setStatusMessage(null);
                  }}
                  className={`w-full text-left px-5 py-4 transition-colors ${
                    isSelected ? 'bg-orange-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {WORKOUT_CATEGORY_LABELS[w.category]} · {w.isCustom ? 'Własny' : 'Baza podstawowa'}
                      </p>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                        {w.title}
                      </h3>
                    </div>
                    <div className="text-right font-mono-tabular text-xs text-slate-700 shrink-0">
                      <div className="font-semibold">{w.durationMin} min</div>
                      <div className="text-slate-500">{w.tss} TSS</div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Inspector & Editor */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {!activeWorkout ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Wybierz jednostkę z listy lub utwórz nowy trening.
            </div>
          ) : editing ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {isNewMode ? 'Tworzenie treningu na trenażer' : 'Modyfikacja interwałów'}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      setIsNewMode(false);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Zapisywanie...' : 'Zapisz trening'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nazwa jednostki
                  </label>
                  <input
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kategoria fizjologiczna
                  </label>
                  <select
                    value={editing.category}
                    onChange={(e) =>
                      setEditing({ ...editing, category: e.target.value as WorkoutCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {Object.entries(WORKOUT_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Opis / wskazówki ERG
                </label>
                <textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <WorkoutChart intervals={editing.intervals} ftpWatts={ftpWatts} height={140} />

              <div className="flex items-center justify-between text-xs text-slate-600 font-mono-tabular">
                <span>
                  Czas: <strong>{editing.durationMin} min</strong> · Szac. TSS:{' '}
                  <strong>{editing.tss}</strong> · IF: <strong>{editing.intensityFactor}</strong>
                </span>
                <button
                  type="button"
                  onClick={addIntervalRow}
                  className="inline-flex items-center gap-1 px-3 py-1.5 font-sans font-medium text-orange-700 bg-orange-50 rounded-lg hover:bg-orange-100"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Dodaj blok</span>
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {editing.intervals.map((seg, idx) => (
                  <div
                    key={seg.id + '_' + idx}
                    className="grid grid-cols-12 gap-2 items-center p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <input
                      type="text"
                      value={seg.label}
                      onChange={(e) => updateEditingInterval(idx, { label: e.target.value })}
                      className="col-span-4 px-2 py-1.5 bg-white border border-slate-200 rounded"
                      aria-label="Nazwa bloku"
                    />
                    <div className="col-span-3 flex items-center gap-1">
                      <input
                        type="number"
                        min={10}
                        max={7200}
                        step={10}
                        value={seg.durationSec}
                        onChange={(e) =>
                          updateEditingInterval(idx, { durationSec: Number(e.target.value) || 60 })
                        }
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded font-mono-tabular"
                        aria-label="Czas w sekundach"
                      />
                      <span className="text-slate-500">s</span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={35}
                        max={220}
                        value={seg.powerPctFtp}
                        onChange={(e) =>
                          updateEditingInterval(idx, { powerPctFtp: Number(e.target.value) || 60 })
                        }
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded font-mono-tabular"
                        aria-label="Moc procent FTP"
                      />
                      <span className="text-slate-500">%</span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={45}
                        max={130}
                        value={seg.cadenceRpm ?? 90}
                        onChange={(e) =>
                          updateEditingInterval(idx, { cadenceRpm: Number(e.target.value) || 90 })
                        }
                        className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded font-mono-tabular"
                        aria-label="Kadencja rpm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeIntervalRow(idx)}
                      disabled={editing.intervals.length <= 1}
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                      aria-label="Usuń blok"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {WORKOUT_CATEGORY_LABELS[activeWorkout.category]} · {activeWorkout.durationMin} min ·{' '}
                    {activeWorkout.tss} TSS · IF {activeWorkout.intensityFactor}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                    {activeWorkout.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(activeWorkout)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    Edytuj interwały
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateWorkout(activeWorkout)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Klonuj</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${activeWorkout.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.zwo`,
                        exportWorkoutToZwo(activeWorkout),
                        'application/xml'
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Pobierz .ZWO</span>
                  </button>
                  {activeWorkout.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteWorkout(activeWorkout.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      aria-label="Usuń własny trening"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">{activeWorkout.description}</p>

              <WorkoutChart intervals={activeWorkout.intervals} ftpWatts={ftpWatts} height={180} />

              {/* Schedule Action Bar */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label htmlFor="schedule-date" className="text-xs font-medium text-slate-600">
                    Zaplanuj w kalendarzu:
                  </label>
                  <input
                    id="schedule-date"
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-tabular"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSchedule}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="w-4 h-4" />
                  <span>Dodaj do kalendarza</span>
                </button>
              </div>

              {/* Interval table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-2 font-medium">Blok</th>
                      <th className="py-2 font-medium text-right">Czas</th>
                      <th className="py-2 font-medium text-right">% FTP</th>
                      <th className="py-2 font-medium text-right">Moc docelowa</th>
                      <th className="py-2 font-medium text-right">Kadencja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-tabular">
                    {activeWorkout.intervals.map((seg, i) => (
                      <tr key={seg.id + '_' + i} className="hover:bg-slate-50">
                        <td className="py-2 font-sans text-slate-800 font-medium">{seg.label}</td>
                        <td className="py-2 text-right text-slate-600">
                          {Math.floor(seg.durationSec / 60)}m
                          {seg.durationSec % 60 > 0 ? ` ${seg.durationSec % 60}s` : ''}
                        </td>
                        <td className="py-2 text-right text-slate-800">{seg.powerPctFtp}%</td>
                        <td className="py-2 text-right text-orange-700 font-semibold">
                          {Math.round((ftpWatts * seg.powerPctFtp) / 100)} W
                        </td>
                        <td className="py-2 text-right text-slate-600">{seg.cadenceRpm ?? 90} rpm</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
