import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  buildDefaultSemesterEvaluation,
  calculateAttendanceStats,
  calculateDynamicGradeSummary,
  calculateTpAverage,
  DEFAULT_ASSESSMENTS,
  detectLearningDifficulties,
  filterAttendanceRecords,
  getAssessmentScore,
  groupAssessmentsByTp,
} from '../utils/calculations';
import {
  exportAttendanceExcel,
  exportGradebookFullPdf,
  exportGradesExcel,
  exportSemesterEvaluationDocx,
  exportSemesterEvaluationPdf,
} from '../utils/exportUtils';
import type { NavTab } from './DashboardView';
import type {
  AttendanceCode,
  GradebookConfig,
  LearningMaterial,
  LearningMaterialMediaType,
  StudentGrade,
  StudentSemesterSummary,
  WorkspaceState,
} from '../types/edu';

type ClassSubTab = 'grades' | 'attendance' | 'materials' | 'semester';

interface ClassOverviewViewProps {
  workspace: WorkspaceState;
  onNavigate: (tab: NavTab) => void;
  onOpenStandaloneMaterial: (material: LearningMaterial) => void;
}

const SEMESTER_EVAL_STORAGE_KEY = 'educloud_semester_eval_v1';

const MEDIA_LABELS: Record<LearningMaterialMediaType, string> = {
  video: 'Video Pembelajaran',
  pdf_doc: 'File PDF / Dokumen',
  canva: 'Desain Canva',
  website: 'Link Website / Aplikasi',
};

const ATTENDANCE_LABELS: Record<AttendanceCode, string> = {
  H: 'Hadir',
  S: 'Sakit',
  I: 'Izin',
  A: 'Alpa',
};

function loadSavedSemesterSummaries(): Record<string, StudentSemesterSummary> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEMESTER_EVAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StudentSemesterSummary>) : {};
  } catch {
    return {};
  }
}

export const ClassOverviewView: React.FC<ClassOverviewViewProps> = ({
  workspace,
  onNavigate,
  onOpenStandaloneMaterial,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<number>(
    workspace.classes[0]?.id ?? 1
  );
  const [subTab, setSubTab] = useState<ClassSubTab>('grades');

  useEffect(() => {
    if (
      workspace.classes.length > 0 &&
      !workspace.classes.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId(workspace.classes[0].id);
    }
  }, [workspace.classes, selectedClassId]);

  const selectedClass =
    workspace.classes.find((c) => c.id === selectedClassId) ?? workspace.classes[0];
  const classSubject = selectedClass?.subject || workspace.profile.subject || 'Umum';

  const classStudents = useMemo(
    () => workspace.students.filter((s) => s.classId === selectedClassId),
    [workspace.students, selectedClassId]
  );

  const classJournals = useMemo(
    () => workspace.journals.filter((j) => j.classId === selectedClassId),
    [workspace.journals, selectedClassId]
  );
  const journalMap = useMemo(
    () => new Map(classJournals.map((j) => [j.id, j])),
    [classJournals]
  );

  const classAttendance = useMemo(
    () => workspace.attendance.filter((a) => a.classId === selectedClassId),
    [workspace.attendance, selectedClassId]
  );

  const classMaterials = useMemo(
    () => workspace.learningMaterials.filter((m) => m.classId === selectedClassId),
    [workspace.learningMaterials, selectedClassId]
  );

  const currentConfig: GradebookConfig = useMemo(() => {
    const existing = workspace.gradebookConfigs.find((c) => c.classId === selectedClassId);
    if (existing && existing.assessments.length > 0) return existing;
    return {
      classId: selectedClassId,
      subject: classSubject,
      capaianPembelajaran: '',
      tujuanPembelajaran: ['Tujuan Pembelajaran 1'],
      kktp: 75,
      assessments: DEFAULT_ASSESSMENTS.map((col) => ({
        ...col,
        tpIndex: 1,
        tpLabel: 'Tujuan Pembelajaran 1',
      })),
    };
  }, [workspace.gradebookConfigs, selectedClassId, classSubject]);

  const activeAssessments = currentConfig.assessments;
  const tpGroups = useMemo(
    () => groupAssessmentsByTp(activeAssessments, currentConfig.tujuanPembelajaran),
    [activeAssessments, currentConfig.tujuanPembelajaran]
  );

  const classGradeMap = useMemo(() => {
    const map = new Map<number, StudentGrade>();
    workspace.grades
      .filter((g) => g.classId === selectedClassId)
      .forEach((g) => map.set(g.studentId, g));
    return map;
  }, [workspace.grades, selectedClassId]);

  const getStudentGrade = (studentId: number): StudentGrade =>
    classGradeMap.get(studentId) ?? {
      classId: selectedClassId,
      studentId,
      subject: classSubject,
      tugas: 0,
      formatif: 0,
      sumatifLm: 0,
      sumatifAs: 0,
      scoresJson: {},
    };

  const difficultyAlerts = useMemo(
    () => detectLearningDifficulties(classStudents, workspace.scoreHistory),
    [classStudents, workspace.scoreHistory]
  );
  const alertMap = useMemo(
    () => new Map(difficultyAlerts.map((a) => [a.studentId, a])),
    [difficultyAlerts]
  );

  // Class-level KPI stats
  const classSummaryKpis = useMemo(() => {
    const summaries = classStudents.map((st) =>
      calculateDynamicGradeSummary(getStudentGrade(st.id), activeAssessments, currentConfig.kktp)
    );
    const avgScore =
      summaries.length > 0
        ? Math.round((summaries.reduce((acc, s) => acc + s.average, 0) / summaries.length) * 10) /
          10
        : 0;
    const tuntasCount = summaries.filter((s) => s.tuntas).length;
    const attStats = calculateAttendanceStats(classAttendance);
    return {
      avgScore,
      tuntasCount,
      attendanceRate: attStats.attendanceRate,
    };
  }, [classStudents, classGradeMap, activeAssessments, currentConfig.kktp, classAttendance]);

  // --- Sub-tab 1: Grades filters ---
  const [gradeSearch, setGradeSearch] = useState('');
  const [gradeStatusFilter, setGradeStatusFilter] = useState<'ALL' | 'TUNTAS' | 'BELUM'>('ALL');
  const [selectedTpFilter, setSelectedTpFilter] = useState<string>('ALL');

  const visibleTpGroups = useMemo(() => {
    if (selectedTpFilter === 'ALL') return tpGroups;
    const targetIdx = Number(selectedTpFilter);
    return tpGroups.filter((g) => g.tpIndex === targetIdx);
  }, [tpGroups, selectedTpFilter]);

  const filteredGradeRows = useMemo(() => {
    const q = gradeSearch.trim().toLowerCase();
    return classStudents
      .map((student) => {
        const grade = getStudentGrade(student.id);
        const summary = calculateDynamicGradeSummary(
          grade,
          activeAssessments,
          currentConfig.kktp
        );
        return { student, grade, summary };
      })
      .filter(({ student, summary }) => {
        if (q) {
          const match =
            student.fullName.toLowerCase().includes(q) ||
            student.nis.toLowerCase().includes(q);
          if (!match) return false;
        }
        if (gradeStatusFilter === 'TUNTAS' && !summary.tuntas) return false;
        if (gradeStatusFilter === 'BELUM' && summary.tuntas) return false;
        return true;
      });
  }, [classStudents, classGradeMap, activeAssessments, currentConfig.kktp, gradeSearch, gradeStatusFilter]);

  // --- Sub-tab 2: Attendance filters ---
  const [attSearch, setAttSearch] = useState('');
  const [attStatusFilter, setAttStatusFilter] = useState<AttendanceCode | 'ALL'>('ALL');
  const [attMonthFilter, setAttMonthFilter] = useState<string>('');
  const [attDateFrom, setAttDateFrom] = useState<string>('');
  const [attDateTo, setAttDateTo] = useState<string>('');

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    classAttendance.forEach((a) => {
      if (a.date && a.date.length >= 7) months.add(a.date.slice(0, 7));
    });
    return Array.from(months).sort().reverse();
  }, [classAttendance]);

  const filteredAttendanceRows = useMemo(
    () =>
      filterAttendanceRecords(classAttendance, classStudents, {
        classId: selectedClassId,
        dateFrom: attDateFrom || undefined,
        dateTo: attDateTo || undefined,
        month: attMonthFilter || undefined,
        status: attStatusFilter,
        searchQuery: attSearch,
      }).sort((a, b) => b.date.localeCompare(a.date)),
    [
      classAttendance,
      classStudents,
      selectedClassId,
      attDateFrom,
      attDateTo,
      attMonthFilter,
      attStatusFilter,
      attSearch,
    ]
  );

  const filteredAttendanceStats = useMemo(
    () => calculateAttendanceStats(filteredAttendanceRows),
    [filteredAttendanceRows]
  );

  const perStudentAttendanceRecap = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return classStudents
      .filter((st) => {
        if (!q) return true;
        return st.fullName.toLowerCase().includes(q) || st.nis.toLowerCase().includes(q);
      })
      .map((student) => {
        const studentRows = filteredAttendanceRows.filter((r) => r.studentId === student.id);
        const stats = calculateAttendanceStats(studentRows);
        return { student, stats };
      });
  }, [classStudents, filteredAttendanceRows, attSearch]);

  const resetAttendanceFilters = () => {
    setAttSearch('');
    setAttStatusFilter('ALL');
    setAttMonthFilter('');
    setAttDateFrom('');
    setAttDateTo('');
  };

  // --- Sub-tab 3: Materials filters ---
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialTypeFilter, setMaterialTypeFilter] = useState<'ALL' | LearningMaterialMediaType>('ALL');
  const [copiedMatId, setCopiedMatId] = useState<number | null>(null);

  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    return classMaterials.filter((m) => {
      if (materialTypeFilter !== 'ALL' && m.mediaType !== materialTypeFilter) return false;
      if (q) {
        return (
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [classMaterials, materialTypeFilter, materialSearch]);

  const handleCopyMaterialLink = async (mat: LearningMaterial) => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?material=${encodeURIComponent(mat.shareCode)}`
        : `?material=${mat.shareCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedMatId(mat.id);
      setTimeout(() => setCopiedMatId(null), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  };

  // --- Sub-tab 4: 1-Semester Achievement Description ---
  const [savedSemesterMap, setSavedSemesterMap] = useState<Record<string, StudentSemesterSummary>>(
    () => loadSavedSemesterSummaries()
  );
  const [semesterSearch, setSemesterSearch] = useState('');
  const [generatingAiForId, setGeneratingAiForId] = useState<number | null>(null);
  const [semesterAiError, setSemesterAiError] = useState<string | null>(null);

  const persistSemesterMap = (next: Record<string, StudentSemesterSummary>) => {
    setSavedSemesterMap(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SEMESTER_EVAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const getStudentSemesterSummary = (studentId: number): StudentSemesterSummary => {
    const key = `${selectedClassId}_${studentId}`;
    if (savedSemesterMap[key]) return savedSemesterMap[key];

    const student = classStudents.find((s) => s.id === studentId);
    if (!student) {
      return {
        studentId,
        classId: selectedClassId,
        perluDitingkatkan: '',
        evaluasi: '',
        refleksi: '',
      };
    }

    const grade = getStudentGrade(studentId);
    const stAttendance = classAttendance.filter((a) => a.studentId === studentId);
    const computed = buildDefaultSemesterEvaluation({
      student,
      grade,
      assessments: activeAssessments,
      tpList: currentConfig.tujuanPembelajaran,
      kktp: currentConfig.kktp,
      attendanceRows: stAttendance,
      anecdotalNotes: workspace.anecdotalNotes,
      difficultyAlert: alertMap.get(studentId),
    });

    return {
      studentId,
      classId: selectedClassId,
      ...computed,
    };
  };

  const updateStudentSemesterField = (
    studentId: number,
    field: 'perluDitingkatkan' | 'evaluasi' | 'refleksi',
    value: string
  ) => {
    const key = `${selectedClassId}_${studentId}`;
    const base = getStudentSemesterSummary(studentId);
    const next = {
      ...savedSemesterMap,
      [key]: {
        ...base,
        [field]: value,
        updatedAt: new Date().toISOString(),
      },
    };
    persistSemesterMap(next);
  };

  const resetStudentSemesterToAuto = (studentId: number) => {
    const key = `${selectedClassId}_${studentId}`;
    const next = { ...savedSemesterMap };
    delete next[key];
    persistSemesterMap(next);
  };

  const handleGenerateAiSemesterEvaluation = async (studentId: number) => {
    const student = classStudents.find((s) => s.id === studentId);
    if (!student) return;
    setGeneratingAiForId(studentId);
    setSemesterAiError(null);
    try {
      const grade = getStudentGrade(studentId);
      const summary = calculateDynamicGradeSummary(grade, activeAssessments, currentConfig.kktp);
      const stAttendance = classAttendance.filter((a) => a.studentId === studentId);
      const attStats = calculateAttendanceStats(stAttendance);
      const tpAverages = tpGroups.map((grp) => ({
        tpLabel: grp.tpTitle,
        average: calculateTpAverage(grade, grp.columns),
      }));
      const notes = workspace.anecdotalNotes
        .filter((n) => n.studentId === studentId)
        .map((n) => ({
          date: n.date,
          category: n.category,
          sentiment: n.sentiment,
          note: n.note,
        }));

      const res = await fetch('/api/ai/generate-semester-evaluation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.fullName,
          className: selectedClass?.name || '-',
          subject: classSubject,
          faseKelas: selectedClass?.fase || workspace.profile.faseKelas,
          averageScore: summary.average,
          predicateLabel: `${summary.predicate} (${summary.predicateLabel})`,
          attendanceSummary: `${attStats.hadir} Hadir, ${attStats.sakit} Sakit, ${attStats.izin} Izin, ${attStats.alpa} Alpa (${attStats.attendanceRate}%)`,
          tpAverages,
          anecdotalNotes: notes,
          capaianPembelajaran: currentConfig.capaianPembelajaran,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyusun evaluasi 1 semester dengan AI.');
      }

      const key = `${selectedClassId}_${studentId}`;
      persistSemesterMap({
        ...savedSemesterMap,
        [key]: {
          studentId,
          classId: selectedClassId,
          perluDitingkatkan: data.perluDitingkatkan || '',
          evaluasi: data.evaluasi || '',
          refleksi: data.refleksi || '',
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (err: unknown) {
      setSemesterAiError(
        err instanceof Error ? err.message : 'Gagal menghubungi layanan Gemini AI.'
      );
    } finally {
      setGeneratingAiForId(null);
    }
  };

  const filteredSemesterStudents = useMemo(() => {
    const q = semesterSearch.trim().toLowerCase();
    return classStudents.filter((st) => {
      if (!q) return true;
      return st.fullName.toLowerCase().includes(q) || st.nis.toLowerCase().includes(q);
    });
  }, [classStudents, semesterSearch]);

  const buildSemesterExportEntries = () =>
    classStudents.map((st) => {
      const g = getStudentGrade(st.id);
      const summary = calculateDynamicGradeSummary(g, activeAssessments, currentConfig.kktp);
      const att = calculateAttendanceStats(
        classAttendance.filter((a) => a.studentId === st.id)
      );
      const evalObj = getStudentSemesterSummary(st.id);
      return {
        nis: st.nis,
        studentName: st.fullName,
        average: summary.average,
        predicate: summary.predicate,
        attendanceRate: att.attendanceRate,
        perluDitingkatkan: evalObj.perluDitingkatkan,
        evaluasi: evalObj.evaluasi,
        refleksi: evalObj.refleksi,
      };
    });

  return (
    <div className="space-y-6">
      {/* Header & Class Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Menu Kelas &amp; Evaluasi Pembelajaran
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Pantau rekap nilai keseluruhan, filter kehadiran siswa, bahan ajar kelas, dan deskripsi capaian 1 semester.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="class-overview-select" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Pilih Kelas:
          </label>
          <select
            id="class-overview-select"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(Number(e.target.value))}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            {workspace.classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} · {cls.subject} ({cls.fase})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Class Overview KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Siswa di Kelas
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {classStudents.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {selectedClass?.name || '-'} · {selectedClass?.academicYear || '2026/2027'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Rata-Rata Nilai Kelas
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-800 dark:text-indigo-300 mt-1">
            {classSummaryKpis.avgScore.toFixed(1)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {classSummaryKpis.tuntasCount}/{classStudents.length} tuntas KKTP {currentConfig.kktp}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Kehadiran Rata-Rata
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {classSummaryKpis.attendanceRate}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {classJournals.length} pertemuan tercatat
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Bahan Ajar Diberikan
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {classMaterials.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Materi siap diakses siswa
          </p>
        </div>
      </div>

      {/* Segmented Sub-Tab Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit max-w-full">
        <button
          type="button"
          onClick={() => setSubTab('grades')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'grades'
              ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Rekap Nilai Lengkap
        </button>
        <button
          type="button"
          onClick={() => setSubTab('attendance')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'attendance'
              ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Kehadiran &amp; Rekapitulasi
        </button>
        <button
          type="button"
          onClick={() => setSubTab('materials')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'materials'
              ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Bahan Ajar Kelas ({classMaterials.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('semester')}
          className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'semester'
              ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          Capaian 1 Semester
        </button>
      </div>

      {/* TAB 1: REKAP NILAI LENGKAP & KESELURUHAN */}
      {subTab === 'grades' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gradeSearch}
                  onChange={(e) => setGradeSearch(e.target.value)}
                  placeholder="Cari nama atau NIS siswa..."
                  aria-label="Cari siswa pada rekap nilai"
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={gradeStatusFilter}
                onChange={(e) => setGradeStatusFilter(e.target.value as 'ALL' | 'TUNTAS' | 'BELUM')}
                aria-label="Filter status ketuntasan KKTP"
                className="min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">Semua Status KKTP</option>
                <option value="TUNTAS">Tuntas (≥ {currentConfig.kktp})</option>
                <option value="BELUM">Perlu Pendampingan (&lt; {currentConfig.kktp})</option>
              </select>

              <select
                value={selectedTpFilter}
                onChange={(e) => setSelectedTpFilter(e.target.value)}
                aria-label="Filter kelompok Tujuan Pembelajaran"
                className="min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">Semua Tujuan Pembelajaran</option>
                {tpGroups.map((grp) => (
                  <option key={grp.tpIndex} value={String(grp.tpIndex)}>
                    TP {grp.tpIndex}: {grp.tpTitle.slice(0, 40)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  exportGradebookFullPdf({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    nipNuptk: workspace.profile.nipNuptk,
                    schoolClass: selectedClass,
                    subject: classSubject,
                    students: classStudents,
                    grades: classStudents.map((s) => getStudentGrade(s.id)),
                    config: currentConfig,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Unduh PDF Lengkap
              </button>
              <button
                type="button"
                onClick={() =>
                  exportGradesExcel({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    schoolClass: selectedClass,
                    subject: classSubject,
                    students: classStudents,
                    grades: classStudents.map((s) => getStudentGrade(s.id)),
                    config: currentConfig,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Nilai (.xlsx)
              </button>
            </div>
          </div>

          {currentConfig.capaianPembelajaran && (
            <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 text-xs text-slate-700 dark:text-slate-300">
              <strong className="text-indigo-900 dark:text-indigo-300">Capaian Pembelajaran (CP):</strong>{' '}
              {currentConfig.capaianPembelajaran}
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredGradeRows.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Tidak ada siswa yang sesuai dengan filter nilai.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Coba ubah kata kunci pencarian atau tambah siswa pada menu Profil GTK &amp; Kelas.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                    <tr>
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold border-r border-slate-200 dark:border-slate-700">
                        No
                      </th>
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold border-r border-slate-200 dark:border-slate-700">
                        NIS
                      </th>
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold min-w-[180px] border-r border-slate-200 dark:border-slate-700">
                        Nama Siswa
                      </th>
                      {visibleTpGroups.map((grp) => (
                        <th
                          key={grp.tpIndex}
                          colSpan={grp.columns.length + 1}
                          title={grp.tpTitle}
                          className="px-3 py-2 font-bold text-center border-r border-b border-slate-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200"
                        >
                          <div className="truncate max-w-[240px] mx-auto">
                            TP {grp.tpIndex}: {grp.tpTitle}
                          </div>
                        </th>
                      ))}
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold text-right border-r border-slate-200 dark:border-slate-700">
                        Nilai Akhir
                      </th>
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold text-center border-r border-slate-200 dark:border-slate-700">
                        Predikat
                      </th>
                      <th rowSpan={2} className="px-3.5 py-2.5 font-semibold text-center">
                        Status KKTP
                      </th>
                    </tr>
                    <tr>
                      {visibleTpGroups.map((grp) => (
                        <React.Fragment key={grp.tpIndex}>
                          {grp.columns.map(({ col }) => (
                            <th
                              key={col.key}
                              className="px-2.5 py-2 font-semibold text-center whitespace-nowrap border-r border-slate-100 dark:border-slate-800"
                            >
                              {col.label.replace(/^TP\s+\d+\s+·\s+/, '')}
                            </th>
                          ))}
                          <th className="px-2.5 py-2 font-bold text-center whitespace-nowrap border-r border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 text-indigo-800 dark:text-indigo-300">
                            Rerata TP {grp.tpIndex}
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredGradeRows.map(({ student, grade, summary }, idx) => (
                      <tr key={student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400 border-r border-slate-100 dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800">
                          {student.nis}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                          <div>{student.fullName}</div>
                          {alertMap.has(student.id) && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              Tren turun berturut-turut
                            </span>
                          )}
                        </td>
                        {visibleTpGroups.map((grp) => {
                          const tpAvg = calculateTpAverage(grade, grp.columns);
                          return (
                            <React.Fragment key={grp.tpIndex}>
                              {grp.columns.map(({ col, globalIdx }) => {
                                const val = getAssessmentScore(grade, col, globalIdx);
                                return (
                                  <td
                                    key={col.key}
                                    className={`px-2.5 py-2.5 text-center font-mono tabular-nums border-r border-slate-100 dark:border-slate-800 ${
                                      val < currentConfig.kktp
                                        ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                        : 'text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    {val}
                                  </td>
                                );
                              })}
                              <td className="px-2.5 py-2.5 text-center font-mono tabular-nums font-bold text-indigo-800 dark:text-indigo-300 bg-slate-50/70 dark:bg-slate-800/40 border-r border-slate-200 dark:border-slate-700">
                                {tpAvg.toFixed(1)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                          {summary.average.toFixed(1)}
                        </td>
                        <td className="px-3.5 py-2.5 text-center font-mono font-bold text-indigo-800 dark:text-indigo-300 border-r border-slate-100 dark:border-slate-800">
                          {summary.predicate}
                        </td>
                        <td className="px-3.5 py-2.5 text-center font-semibold">
                          <span
                            className={
                              summary.tuntas
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {summary.tuntas ? 'Tuntas' : 'Perlu Pendampingan'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KEHADIRAN SISWA & REKAPITULASI (DENGAN FITUR FILTER) */}
      {subTab === 'attendance' && (
        <div className="space-y-5">
          {/* Filter Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Filter className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Filter Rekapitulasi Kehadiran Siswa
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetAttendanceFilters}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filter
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceExcel({
                      schoolName: workspace.profile.schoolName,
                      teacherName: workspace.profile.fullName,
                      schoolClass: selectedClass,
                      students: classStudents,
                      attendance: filteredAttendanceRows,
                    })
                  }
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Rekap Presensi (.xlsx)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="att-search" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Cari Nama / NIS Siswa
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="att-search"
                    type="text"
                    value={attSearch}
                    onChange={(e) => setAttSearch(e.target.value)}
                    placeholder="Nama atau NIS..."
                    className="w-full min-h-[38px] pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="att-status-filter" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Status Kehadiran
                </label>
                <select
                  id="att-status-filter"
                  value={attStatusFilter}
                  onChange={(e) => setAttStatusFilter(e.target.value as AttendanceCode | 'ALL')}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Semua Status (H/S/I/A)</option>
                  <option value="H">Hadir (H)</option>
                  <option value="S">Sakit (S)</option>
                  <option value="I">Izin (I)</option>
                  <option value="A">Alpa (A)</option>
                </select>
              </div>

              <div>
                <label htmlFor="att-month-filter" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Filter Bulan
                </label>
                <select
                  id="att-month-filter"
                  value={attMonthFilter}
                  onChange={(e) => setAttMonthFilter(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Semua Bulan</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="att-date-from" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Dari Tanggal
                </label>
                <input
                  id="att-date-from"
                  type="date"
                  value={attDateFrom}
                  onChange={(e) => setAttDateFrom(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="att-date-to" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Sampai Tanggal
                </label>
                <input
                  id="att-date-to"
                  type="date"
                  value={attDateTo}
                  onChange={(e) => setAttDateTo(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Filtered Attendance Totals */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Catatan terfilter: <strong className="font-mono text-slate-900 dark:text-slate-100">{filteredAttendanceStats.totalRecords}</strong>
              </span>
              <span>
                Hadir: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{filteredAttendanceStats.hadir}</strong>
              </span>
              <span>
                Sakit: <strong className="font-mono text-amber-700 dark:text-amber-400">{filteredAttendanceStats.sakit}</strong>
              </span>
              <span>
                Izin: <strong className="font-mono text-indigo-700 dark:text-indigo-400">{filteredAttendanceStats.izin}</strong>
              </span>
              <span>
                Alpa: <strong className="font-mono text-red-700 dark:text-red-400">{filteredAttendanceStats.alpa}</strong>
              </span>
              <span>
                Persentase Hadir: <strong className="font-mono text-slate-900 dark:text-slate-100">{filteredAttendanceStats.attendanceRate}%</strong>
              </span>
            </div>
          </div>

          {/* Per-Student Attendance Recap Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Rekapitulasi Kehadiran per Siswa
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {perStudentAttendanceRecap.length} siswa ditampilkan
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">No</th>
                    <th className="px-4 py-2.5 font-semibold">NIS</th>
                    <th className="px-4 py-2.5 font-semibold min-w-[180px]">Nama Siswa</th>
                    <th className="px-3 py-2.5 font-semibold text-center">Total Catatan</th>
                    <th className="px-3 py-2.5 font-semibold text-center text-emerald-700 dark:text-emerald-400">Hadir (H)</th>
                    <th className="px-3 py-2.5 font-semibold text-center text-amber-700 dark:text-amber-400">Sakit (S)</th>
                    <th className="px-3 py-2.5 font-semibold text-center text-indigo-700 dark:text-indigo-400">Izin (I)</th>
                    <th className="px-3 py-2.5 font-semibold text-center text-red-700 dark:text-red-400">Alpa (A)</th>
                    <th className="px-3 py-2.5 font-semibold text-right">% Hadir</th>
                    <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {perStudentAttendanceRecap.map(({ student, stats }, idx) => (
                    <tr key={student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {student.nis}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {student.fullName}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {stats.totalRecords}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {stats.hadir}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {stats.sakit}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                        {stats.izin}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">
                        {stats.alpa}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {stats.totalRecords > 0 ? `${stats.attendanceRate}%` : '-'}
                      </td>
                      <td className="px-4 py-2.5 font-medium">
                        {stats.totalRecords === 0 ? (
                          <span className="text-slate-400">Tidak ada data</span>
                        ) : stats.alpa > 0 || stats.attendanceRate < 85 ? (
                          <span className="text-amber-700 dark:text-amber-400">Perlu Pembinaan</span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">Baik</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed Daily Attendance Log (Filtered) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Rincian Log Kehadiran Siswa
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {filteredAttendanceRows.length} entri
              </span>
            </div>
            {filteredAttendanceRows.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Tidak ada log kehadiran yang cocok dengan kriteria filter saat ini.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                      <th className="px-4 py-2.5 font-semibold">Materi / Topik KBM</th>
                      <th className="px-4 py-2.5 font-semibold">Nama Siswa</th>
                      <th className="px-4 py-2.5 font-semibold text-center">Status</th>
                      <th className="px-4 py-2.5 font-semibold">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAttendanceRows.map((row, idx) => {
                      const student = classStudents.find((s) => s.id === row.studentId);
                      const journal = journalMap.get(row.journalId);
                      return (
                        <tr key={`${row.journalId}-${row.studentId}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 max-w-[260px] truncate">
                            {journal?.topic || 'Pertemuan KBM'}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                            {student?.fullName || `Siswa #${row.studentId}`}
                          </td>
                          <td className="px-4 py-2.5 text-center font-semibold">
                            <span
                              className={
                                row.status === 'H'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : row.status === 'A'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {ATTENDANCE_LABELS[row.status]} ({row.status})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                            {row.note || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BAHAN AJAR YANG SUDAH DIBERIKAN KE KELAS */}
      {subTab === 'materials' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  placeholder="Cari judul bahan ajar..."
                  aria-label="Cari bahan ajar kelas"
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={materialTypeFilter}
                onChange={(e) =>
                  setMaterialTypeFilter(e.target.value as 'ALL' | LearningMaterialMediaType)
                }
                aria-label="Filter jenis media bahan ajar"
                className="min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium"
              >
                <option value="ALL">Semua Media</option>
                <option value="video">Video Pembelajaran</option>
                <option value="pdf_doc">File PDF / Dokumen</option>
                <option value="canva">Canva</option>
                <option value="website">Link Website / Aplikasi</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('materials')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Kelola &amp; Tambah Bahan Ajar
            </button>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-12 px-4 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Belum ada bahan ajar yang diberikan ke kelas {selectedClass?.name || '-'}.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tambahkan video, PDF, Canva, atau tautan web pembelajaran melalui menu Bahan Ajar.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('materials')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold cursor-pointer"
              >
                Buka Menu Bahan Ajar
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMaterials.map((mat) => (
                <article
                  key={mat.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                        {MEDIA_LABELS[mat.mediaType]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{mat.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{mat.createdAt.slice(0, 10)}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {mat.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {mat.description || 'Bahan ajar digital untuk pendalaman materi siswa.'}
                    </p>
                    {mat.fileName && (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        Berkas: {mat.fileName}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onOpenStandaloneMaterial(mat)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Buka Pratinjau Siswa
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyMaterialLink(mat)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedMatId === mat.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Tautan Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin Tautan Siswa
                        </>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DESKRIPSI CAPAIAN PEMBELAJARAN SISWA DALAM 1 SEMESTER */}
      {subTab === 'semester' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={semesterSearch}
                  onChange={(e) => setSemesterSearch(e.target.value)}
                  placeholder="Cari nama / NIS siswa..."
                  aria-label="Cari siswa pada evaluasi 1 semester"
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Menampilkan evaluasi 1 semester otomatis &amp; dapat disunting per siswa
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  exportSemesterEvaluationPdf({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    className: selectedClass?.name || '-',
                    fase: selectedClass?.fase || '-',
                    subject: classSubject,
                    capaianPembelajaran: currentConfig.capaianPembelajaran,
                    entries: buildSemesterExportEntries(),
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Unduh PDF 1 Semester
              </button>
              <button
                type="button"
                onClick={() =>
                  exportSemesterEvaluationDocx({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    className: selectedClass?.name || '-',
                    fase: selectedClass?.fase || '-',
                    subject: classSubject,
                    capaianPembelajaran: currentConfig.capaianPembelajaran,
                    entries: buildSemesterExportEntries(),
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Laporan (.docx)
              </button>
            </div>
          </div>

          {semesterAiError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {semesterAiError}
            </div>
          )}

          {filteredSemesterStudents.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada siswa yang sesuai dengan pencarian.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSemesterStudents.map((student) => {
                const grade = getStudentGrade(student.id);
                const summary = calculateDynamicGradeSummary(
                  grade,
                  activeAssessments,
                  currentConfig.kktp
                );
                const stAttendance = classAttendance.filter((a) => a.studentId === student.id);
                const attStats = calculateAttendanceStats(stAttendance);
                const sem = getStudentSemesterSummary(student.id);
                const isGenerating = generatingAiForId === student.id;

                return (
                  <section
                    key={student.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">NIS {student.nis}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-indigo-800 dark:text-indigo-300">
                            Nilai Akhir {summary.average.toFixed(1)} ({summary.predicate})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            Kehadiran {attStats.attendanceRate}% ({attStats.hadir}H/{attStats.sakit}S/{attStats.izin}I/{attStats.alpa}A)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              summary.tuntas
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : 'font-semibold text-amber-700 dark:text-amber-400'
                            }
                          >
                            {summary.tuntas ? 'Tuntas KKTP' : 'Perlu Pendampingan'}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                          {student.fullName}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => resetStudentSemesterToAuto(student.id)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset Otomatis
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleGenerateAiSemesterEvaluation(student.id)}
                          disabled={isGenerating}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {isGenerating ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Menyusun AI...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              Susun dengan AI
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor={`sem-improve-${student.id}`}
                          className="block text-xs font-bold text-amber-800 dark:text-amber-300 mb-1.5"
                        >
                          1. Yang Perlu Ditingkatkan
                        </label>
                        <textarea
                          id={`sem-improve-${student.id}`}
                          rows={4}
                          value={sem.perluDitingkatkan}
                          onChange={(e) =>
                            updateStudentSemesterField(
                              student.id,
                              'perluDitingkatkan',
                              e.target.value
                            )
                          }
                          className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`sem-eval-${student.id}`}
                          className="block text-xs font-bold text-indigo-800 dark:text-indigo-300 mb-1.5"
                        >
                          2. Evaluasi Capaian 1 Semester
                        </label>
                        <textarea
                          id={`sem-eval-${student.id}`}
                          rows={4}
                          value={sem.evaluasi}
                          onChange={(e) =>
                            updateStudentSemesterField(student.id, 'evaluasi', e.target.value)
                          }
                          className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`sem-reflect-${student.id}`}
                          className="block text-xs font-bold text-emerald-800 dark:text-emerald-300 mb-1.5"
                        >
                          3. Refleksi &amp; Tindak Lanjut
                        </label>
                        <textarea
                          id={`sem-reflect-${student.id}`}
                          rows={4}
                          value={sem.refleksi}
                          onChange={(e) =>
                            updateStudentSemesterField(student.id, 'refleksi', e.target.value)
                          }
                          className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
