import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { TREX_BANDS } from '../data/trexExercises';
import { TrexBandColor, TrexExercise } from '../types/training';

interface TrexVideoPlayerProps {
  exercise: TrexExercise;
  selectedBands: TrexBandColor[];
}

const LOOP_SECONDS = 8; // 2 reps per 8-second instructional video loop

export const TrexVideoPlayer: React.FC<TrexVideoPlayerProps> = ({ exercise, selectedBands }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [recording, setRecording] = useState(false);

  const stateRef = useRef({
    playing: true,
    slowMo: false,
    progress: 0,
  });

  useEffect(() => {
    stateRef.current.playing = playing;
    stateRef.current.slowMo = slowMo;
  }, [playing, slowMo]);

  useEffect(() => {
    setProgress(0);
    stateRef.current.progress = 0;
  }, [exercise.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const drawStickAthlete = (
      cx: number,
      cy: number,
      phase: number,
      view: 'side' | 'front',
      bandHex: string
    ) => {
      const anim = exercise.animationType;
      const anchorY =
        exercise.anchorHeight === 'top'
          ? cy - 135
          : exercise.anchorHeight === 'chest'
            ? cy - 45
            : exercise.anchorHeight === 'low'
              ? cy + 95
              : cy + 115;

      const anchorX =
        exercise.anchorHeight === 'underfoot'
          ? cx
          : view === 'side'
            ? cx - 175
            : cx - 110;

      // Door / anchor visual
      if (exercise.anchorHeight !== 'underfoot') {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(anchorX - 10, cy - 155);
        ctx.lineTo(anchorX - 10, cy + 115);
        ctx.stroke();

        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(anchorX, anchorY, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compute joint positions
      let hipX = cx + 30;
      let hipY = cy + 15;
      let shoulderX = hipX;
      let shoulderY = hipY - 75;
      let handX = shoulderX - 35;
      let handY = shoulderY + 35;
      let footX = hipX;
      let footY = cy + 112;

      if (anim === 'row') {
        handX = shoulderX - 95 + phase * 82;
        handY = shoulderY + 25;
      } else if (anim === 'face_pull') {
        handX = shoulderX - 90 + phase * 85;
        handY = shoulderY - 30 + phase * 10;
      } else if (anim === 'pallof') {
        handX = shoulderX + 20 + phase * 75;
        handY = shoulderY + 25;
      } else if (anim === 'chest_press') {
        handX = shoulderX + 25 + phase * 85;
        handY = shoulderY + 20;
      } else if (anim === 'hip_abduction') {
        footX = hipX + 10 + phase * 78;
        footY = cy + 110 - phase * 35;
      } else if (anim === 'hip_flexor') {
        footX = hipX + 25 + phase * 55;
        footY = cy + 110 - phase * 82;
      } else if (anim === 'kickback') {
        footX = hipX + 10 + phase * 82;
        footY = cy + 110 - phase * 32;
      } else if (anim === 'rdl') {
        const bend = 1 - phase;
        shoulderX = hipX + bend * 52;
        shoulderY = hipY - 75 + bend * 46;
        handX = shoulderX + 5;
        handY = shoulderY + 68;
      }

      // Elastic TREX band
      const attachX = exercise.attachment === 'ankle_straps' ? footX : handX;
      const attachY = exercise.attachment === 'ankle_straps' ? footY : handY;
      ctx.strokeStyle = bandHex;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.quadraticCurveTo(
        (anchorX + attachX) / 2,
        Math.max(anchorY, attachY) + 12 * (1 - phase),
        attachX,
        attachY
      );
      ctx.stroke();

      // Standing leg
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX - 10, cy + 112);
      ctx.stroke();

      // Working leg
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Torso
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(shoulderX, shoulderY);
      ctx.stroke();

      // Head
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(shoulderX, shoulderY - 22, 15, 0, Math.PI * 2);
      ctx.fill();

      // Arm
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo((shoulderX + handX) / 2, (shoulderY + handY) / 2 + 12);
      ctx.lineTo(handX, handY);
      ctx.stroke();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (stateRef.current.playing) {
        const rate = stateRef.current.slowMo ? 0.5 : 1;
        stateRef.current.progress =
          (stateRef.current.progress + (dt * rate) / LOOP_SECONDS) % 1;
        setProgress(stateRef.current.progress);
      }

      const p = stateRef.current.progress;
      // 2 repetitions inside the 8s clip
      const repProgress = (p * 2) % 1;
      let effort = 0;
      let phaseLabel = 'Pozycja startowa';
      if (repProgress < 0.35) {
        effort = repProgress / 0.35;
        phaseLabel = 'FAZA KONCENTRYCZNA (Wydech · Naciąg)';
      } else if (repProgress < 0.55) {
        effort = 1;
        phaseLabel = 'PAUZA IZOMETRYCZNA (Szczytowe napięcie)';
      } else if (repProgress < 0.9) {
        effort = 1 - (repProgress - 0.55) / 0.35;
        phaseLabel = 'FAZA EKSCENTRYCZNA (Wdech · Kontrola)';
      } else {
        effort = 0;
        phaseLabel = 'PRZYGOTOWANIE DO POWTÓRZENIA';
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Subtle floor line
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(40, h - 75);
      ctx.lineTo(w - 40, h - 75);
      ctx.stroke();

      const primaryBandSpec =
        TREX_BANDS.find((b) => b.id === (selectedBands[0] || 'red')) || TREX_BANDS[2];

      // Header bar inside video frame
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(28, 24, w - 56, 54);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px Outfit, sans-serif';
      ctx.fillText(`INSTRUKCJA WIDEO · ${exercise.title}`, 46, 58);

      ctx.fillStyle = '#fb923c';
      ctx.font = 'bold 14px JetBrains Mono, monospace';
      ctx.fillText(`TEMPO ${exercise.tempo} · ${exercise.sets}×${exercise.reps}`, w - 260, 56);

      // Draw animated athlete diagram
      drawStickAthlete(w * 0.35, h * 0.54, effort, 'side', primaryBandSpec.hex);

      // Right-hand coaching overlay inside video
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(w * 0.58, 104, w * 0.38, 270);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 13px Plus Jakarta Sans, sans-serif';
      ctx.fillText(phaseLabel, w * 0.6, 134);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '14px Plus Jakarta Sans, sans-serif';
      const cues = [
        `Kotwica: ${exercise.anchorLabel}`,
        `Uchwyt: ${exercise.attachmentLabel}`,
        `Oddech: ${exercise.breathingCue}`,
        `Cel kolarski: ${exercise.targetMuscles}`,
      ];
      let textY = 172;
      for (const line of cues) {
        const words = line.split(' ');
        let row = '';
        for (const word of words) {
          const test = row + word + ' ';
          if (ctx.measureText(test).width > w * 0.34) {
            ctx.fillText(row, w * 0.6, textY);
            row = word + ' ';
            textY += 20;
          } else {
            row = test;
          }
        }
        ctx.fillText(row, w * 0.6, textY);
        textY += 28;
      }

      // Resistance tension meter bar
      ctx.fillStyle = '#334155';
      ctx.fillRect(w * 0.6, 336, w * 0.32, 12);
      ctx.fillStyle = primaryBandSpec.hex;
      ctx.fillRect(w * 0.6, 336, w * 0.32 * (0.2 + 0.8 * effort), 12);

      // Bottom timecode bar
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px JetBrains Mono, monospace';
      ctx.fillText(
        `00:0${Math.floor(p * LOOP_SECONDS)} / 00:0${LOOP_SECONDS} · Opór taśmy: ${primaryBandSpec.namePl}`,
        40,
        h - 32
      );

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [exercise, selectedBands]);

  const handleDownloadWebm = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return;
    }
    setRecording(true);
    setPlaying(true);
    stateRef.current.playing = true;
    stateRef.current.progress = 0;

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${exercise.id}_instrukcja.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setRecording(false);
    };
    recorder.start();
    setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, 4200);
  };

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <canvas ref={canvasRef} width={960} height={460} className="w-full h-auto block" />

      <div className="px-4 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-white">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 rounded-lg font-medium"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Pauza' : 'Odtwórz wideo'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSlowMo((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border font-mono-tabular ${
              slowMo
                ? 'border-orange-500 bg-orange-600/20 text-orange-300'
                : 'border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            0.5× Tempo
          </button>

          <button
            type="button"
            onClick={() => {
              stateRef.current.progress = 0;
              setProgress(0);
            }}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg border border-slate-800"
            aria-label="Od początku"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-w-[140px] max-w-sm flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={progress}
            onChange={(e) => {
              const val = Number(e.target.value);
              stateRef.current.progress = val;
              setProgress(val);
            }}
            className="w-full accent-orange-500"
            aria-label="Oś czasu instrukcji wideo"
          />
        </div>

        <button
          type="button"
          onClick={handleDownloadWebm}
          disabled={recording}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-700 text-slate-200 hover:bg-slate-800 rounded-lg disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{recording ? 'Zapisywanie klipu...' : 'Pobierz klip .WEBM'}</span>
        </button>
      </div>
    </div>
  );
};
