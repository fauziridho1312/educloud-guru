import React, { useState } from 'react';
import type { AttendanceTrendPoint } from '../utils/calculations';
import type { SchoolClass, TeachingJournal } from '../types/edu';

interface AttendanceChartProps {
  points: AttendanceTrendPoint[];
}

export const AttendanceTrendChart: React.FC<AttendanceChartProps> = ({ points }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Belum ada data pertemuan untuk menampilkan grafik tren kehadiran.
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padLeft = 40;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + ((100 - pt.rate) / 100) * plotH;
    return { ...pt, x, y };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${padTop + plotH} L ${coords[0].x} ${padTop + plotH} Z`
      : '';

  const activePoint = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Pertemuan aktif:{' '}
          <strong className="text-slate-900 dark:text-slate-100 font-semibold">{activePoint.label}</strong>
        </span>
        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
          {activePoint.rate}% Hadir ({activePoint.hadir}/{activePoint.total} siswa)
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
        role="img"
        aria-label="Grafik tren kehadiran siswa per pertemuan"
      >
        <defs>
          <linearGradient id="attendanceGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padTop + ((100 - tick) / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {coords.length > 1 && <path d={areaPath} fill="url(#attendanceGrad)" />}
        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#059669"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((pt, idx) => {
          const isHovered = hoverIdx === idx;
          return (
            <g
              key={pt.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6.5 : 4.5}
                className="fill-white dark:fill-slate-900"
                stroke="#059669"
                strokeWidth={2.5}
              />
              <text
                x={pt.x}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface MaterialProgressProps {
  classes: SchoolClass[];
  journals: TeachingJournal[];
}

export const MaterialProgressChart: React.FC<MaterialProgressProps> = ({ classes, journals }) => {
  if (classes.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Tambahkan kelas untuk memantau ketercapaian materi KBM.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        {classes.map((cls) => {
          const classJournals = journals.filter((j) => j.classId === cls.id);
          const totalJp = classJournals.reduce((acc, j) => acc + (j.jpCount || 2), 0);
          const pct = Math.min(100, Math.round((classJournals.length / (cls.targetMeetings || 16)) * 100));

          return (
            <div key={cls.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{cls.name}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-slate-600 dark:text-slate-400">{cls.subject}</span>
                </div>
                <div className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                  {classJournals.length}/{cls.targetMeetings} Pertemuan ({pct}%) · {totalJp} JP
                </div>
              </div>
              <div
                className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progres materi kelas ${cls.name}`}
              >
                <div
                  className="h-full bg-indigo-700 dark:bg-indigo-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {journals.length > 0 && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Materi Terlaksana Terbaru</p>
          <ul className="space-y-2">
            {journals.slice(0, 3).map((j, idx) => (
              <li
                key={j.id}
                className="flex items-center justify-between gap-3 text-xs py-1.5 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
              >
                <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                  {idx + 1}. {j.topic}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {j.date} · {j.jpCount} JP
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
