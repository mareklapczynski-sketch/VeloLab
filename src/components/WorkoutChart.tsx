import React, { useState } from 'react';
import { ZONE_COLORS } from '../data/trainerWorkouts';
import { WorkoutInterval } from '../types/training';

interface WorkoutChartProps {
  intervals: WorkoutInterval[];
  ftpWatts: number;
  height?: number;
}

export const WorkoutChart: React.FC<WorkoutChartProps> = ({
  intervals,
  ftpWatts,
  height = 176,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (intervals.length === 0) {
    return (
      <div
        className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500"
        style={{ height }}
      >
        Brak bloków interwałowych
      </div>
    );
  }

  const totalSec = intervals.reduce((acc, s) => acc + Math.max(10, s.durationSec), 0);
  const maxPct = Math.max(125, ...intervals.map((s) => s.powerPctFtp));

  let cursorX = 0;
  const viewW = 800;
  const viewH = 200;
  const padBottom = 24;
  const chartH = viewH - padBottom - 12;

  const hovered = hoveredIdx !== null ? intervals[hoveredIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="w-full overflow-visible"
        style={{ height }}
        preserveAspectRatio="none"
      >
        {/* 100% FTP threshold reference line */}
        {(() => {
          const ftpY = 12 + chartH - (100 / maxPct) * chartH;
          return (
            <g>
              <line
                x1={0}
                x2={viewW}
                y1={ftpY}
                y2={ftpY}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={4}
                y={ftpY - 4}
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                100% FTP ({ftpWatts} W)
              </text>
            </g>
          );
        })()}

        {intervals.map((seg, i) => {
          const segSec = Math.max(10, seg.durationSec);
          const barW = Math.max(2, (segSec / totalSec) * viewW);
          const barH = Math.max(10, (seg.powerPctFtp / maxPct) * chartH);
          const x = cursorX;
          const y = 12 + chartH - barH;
          cursorX += barW;

          const color = ZONE_COLORS[seg.zone]?.hex || '#0EA5E9';
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={seg.id + '_' + i}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x + 0.5}
                y={y}
                width={Math.max(1, barW - 1)}
                height={barH}
                rx={2}
                fill={color}
                opacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
              />
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={0}
          x2={viewW}
          y1={12 + chartH}
          y2={12 + chartH}
          stroke="#cbd5e1"
          strokeWidth="1"
        />
        <text x={0} y={viewH - 4} fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
          0 min
        </text>
        <text
          x={viewW - 45}
          y={viewH - 4}
          fill="#64748b"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.round(totalSec / 60)} min
        </text>
      </svg>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs">
          <span className="font-medium truncate">{hovered.label}</span>
          <div className="flex items-center gap-3 font-mono-tabular">
            <span>
              {Math.floor(hovered.durationSec / 60)}m
              {hovered.durationSec % 60 > 0 ? ` ${hovered.durationSec % 60}s` : ''}
            </span>
            <span>·</span>
            <span>
              {hovered.powerPctFtp}% FTP ({Math.round((ftpWatts * hovered.powerPctFtp) / 100)} W)
            </span>
            {hovered.cadenceRpm && (
              <>
                <span>·</span>
                <span>{hovered.cadenceRpm} rpm</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
