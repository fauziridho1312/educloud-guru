import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Gamepad2,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  buildAttendanceTrend,
  calculateDashboardMetrics,
  detectLearningDifficulties,
} from '../utils/calculations';
import { AttendanceTrendChart, MaterialProgressChart } from './DashboardCharts';
import type { WorkspaceState } from '../types/edu';

export type NavTab = 'dashboard' | 'journal' | 'classes' | 'ai-admin' | 'quiz-grades' | 'materials' | 'studio' | 'profile';

interface DashboardViewProps {
  workspace: WorkspaceState;
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ workspace, onNavigate }) => {
  const metrics = calculateDashboardMetrics({
    journals: workspace.journals,
    attendance: workspace.attendance,
    documentsCount: workspace.documents.length,
    quizzesCount: workspace.quizzes.length + workspace.interactiveQuizzes.length,
    classes: workspace.classes,
  });

  const trendPoints = buildAttendanceTrend(workspace.journals, workspace.attendance);
  const classMap = new Map(workspace.classes.map((c) => [c.id, c.name]));
  const learningAlerts = detectLearningDifficulties(workspace.students, workspace.scoreHistory);

  const statCards = [
    {
      label: 'Total Jam Mengajar',
      value: `${metrics.totalJpThisMonth} JP`,
      subtext: `${metrics.totalJournals} pertemuan tercatat`,
      icon: Clock,
      accentClass: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/60',
    },
    {
      label: 'Rata-rata Kehadiran',
      value: `${metrics.attendanceRate}%`,
      subtext: `${workspace.students.length} siswa aktif terdaftar`,
      icon: Users,
      accentClass: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60',
    },
    {
      label: 'Dokumen & Media AI',
      value: `${metrics.totalAiDocs}`,
      subtext: `${workspace.documents.length} perangkat · ${workspace.learningMaterials.length} bahan ajar`,
      icon: Sparkles,
      accentClass: 'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/60',
    },
    {
      label: 'Ketuntasan KBM',
      value: `${metrics.completionRate}%`,
      subtext: `Status: ${metrics.kbmStatus}`,
      icon: CheckCircle2,
      accentClass: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {workspace.profile.schoolName} · {workspace.profile.faseKelas} · {workspace.profile.subject}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            Ringkasan Pemantauan KBM
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-800 hover:bg-indigo-900 text-white text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            Isi Jurnal & Presensi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-admin')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
            Buat Modul Ajar AI
          </button>
          <button
            type="button"
            onClick={() => onNavigate('materials')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
            Bagikan Bahan Ajar
          </button>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Studio Media
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{card.subtext}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accentClass}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Early Learning Difficulty Detection Banner */}
      {learningAlerts.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                Deteksi Dini Kesulitan Belajar ({learningAlerts.length} Siswa Perlu Pendampingan)
              </h2>
              <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                {learningAlerts
                  .map(
                    (a) =>
                      `${a.studentName} (${a.recentPoints.map((p) => p.score).join(' → ')})`
                  )
                  .join(' · ')}{' '}
                mengalami penurunan nilai pada dua materi berurutan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('quiz-grades')}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tindak Lanjuti di Buku Nilai
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Tren Kehadiran Siswa</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Persentase kehadiran per pertemuan kelas
              </p>
            </div>
          </div>
          <AttendanceTrendChart points={trendPoints} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Progres Ketercapaian Materi</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Realisasi pertemuan terhadap target semester Kurikulum Merdeka
              </p>
            </div>
          </div>
          <MaterialProgressChart classes={workspace.classes} journals={workspace.journals} />
        </div>
      </div>

      {/* Recent Teaching Journals */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Jurnal Mengajar Terbaru</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Catatan KBM, status ketercapaian materi, dan dokumentasi pertemuan terakhir
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Semua
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {workspace.journals.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada jurnal mengajar tercatat.</p>
            <button
              type="button"
              onClick={() => onNavigate('journal')}
              className="px-4 py-2 rounded-lg bg-indigo-800 text-white text-xs font-semibold cursor-pointer"
            >
              Catat Jurnal Pertama
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workspace.journals.slice(0, 4).map((journal) => {
              const rows = workspace.attendance.filter((a) => a.journalId === journal.id);
              const hadirCount = rows.filter((r) => r.status === 'H').length;
              const isRemedial = journal.masteryStatus === 'Perlu Remedial';
              return (
                <div
                  key={journal.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {journal.photoUrl ? (
                    <img
                      src={journal.photoUrl}
                      alt={`Dokumentasi KBM ${journal.topic}`}
                      referrerPolicy="no-referrer"
                      className="w-full sm:w-24 h-36 sm:h-18 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-full sm:w-24 h-18 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{journal.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {classMap.get(journal.classId) || 'Kelas'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Jam ke-{journal.lessonHours} ({journal.jpCount} JP)</span>
                      <span aria-hidden="true">·</span>
                      <span className={isRemedial ? 'font-semibold text-amber-700 dark:text-amber-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>
                        {journal.masteryStatus || 'Tuntas'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{journal.topic}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{journal.activities}</p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                      {hadirCount}/{rows.length || workspace.students.length} Hadir
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
