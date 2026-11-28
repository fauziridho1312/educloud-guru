import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Plus,
  PlusCircle,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';
import {
  buildAssessmentsPerTp,
  calculateDynamicGradeSummary,
  calculateTpAverage,
  clampScore,
  detectLearningDifficulties,
  getAssessmentScore,
  groupAssessmentsByTp,
  summarizeAnecdotalByStudent,
} from '../utils/calculations';
import {
  downloadGradesTemplateExcel,
  parseGradesImportExcel,
} from '../utils/excelTemplates';
import {
  exportGradebookFullPdf,
  exportGradesExcel,
  exportQuizToDocx,
  exportQuizToPdf,
  exportReportNarrativesDocx,
} from '../utils/exportUtils';
import type {
  AssessmentCategory,
  AssessmentColumnConfig,
  GradebookConfig,
  QuizPackage,
  QuizPackageData,
  Student,
  StudentGrade,
  WorkspaceState,
} from '../types/edu';

const ASSESSMENT_CATEGORIES: Array<{
  category: AssessmentCategory;
  hint: string;
}> = [
  { category: 'Formatif', hint: 'Observasi & latihan proses' },
  { category: 'Sumatif LM', hint: 'Sumatif Lingkup Materi' },
  { category: 'Sumatif AS', hint: 'Sumatif Akhir Semester' },
  { category: 'AKM Literasi', hint: 'Asesmen Nasional — Literasi' },
  { category: 'AKM Numerasi', hint: 'Asesmen Nasional — Numerasi' },
  { category: 'Survei Karakter', hint: 'Profil Pelajar Pancasila' },
];

function createEmptyCounts(): Record<AssessmentCategory, number> {
  return {
    Formatif: 1,
    'Sumatif LM': 1,
    'Sumatif AS': 0,
    'AKM Literasi': 0,
    'AKM Numerasi': 0,
    'Survei Karakter': 0,
  };
}

function createZeroCounts(): Record<AssessmentCategory, number> {
  return {
    Formatif: 0,
    'Sumatif LM': 0,
    'Sumatif AS': 0,
    'AKM Literasi': 0,
    'AKM Numerasi': 0,
    'Survei Karakter': 0,
  };
}

function extractCountsPerTp(
  tpList: string[],
  assessments: AssessmentColumnConfig[]
): Array<Record<AssessmentCategory, number>> {
  const safeLen = Math.max(1, tpList.length);
  const perTp = Array.from({ length: safeLen }, () => createZeroCounts());

  if (!assessments || assessments.length === 0) {
    perTp[0] = createEmptyCounts();
    return perTp;
  }

  assessments.forEach((col) => {
    const idx =
      col.tpIndex && col.tpIndex >= 1 && col.tpIndex <= safeLen ? col.tpIndex - 1 : 0;
    if (col.category in perTp[idx]) {
      perTp[idx][col.category] += 1;
    }
  });

  return perTp.map((counts) => {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return total > 0 ? counts : createEmptyCounts();
  });
}

interface QuizAndGradesViewProps {
  workspace: WorkspaceState;
  onSaveGrades: (
    classId: number,
    subject: string,
    items: Array<{
      studentId: number;
      tugas: number;
      formatif: number;
      sumatifLm: number;
      sumatifAs: number;
      scoresJson?: Record<string, number>;
    }>
  ) => Promise<void>;
  onSaveGradebookConfig: (
    cfg: Omit<GradebookConfig, 'id' | 'updatedAt'>
  ) => Promise<GradebookConfig>;
  onSaveQuiz: (quiz: {
    title: string;
    subject: string;
    faseKelas: string;
    questionType: string;
    cognitiveLevel: string;
    questionCount: number;
    data: QuizPackageData;
  }) => Promise<QuizPackage>;
  onAddScorePoint: (payload: {
    classId: number;
    studentId: number;
    materialTitle: string;
    assessmentDate: string;
    score: number;
  }) => Promise<void>;
}

export const QuizAndGradesView: React.FC<QuizAndGradesViewProps> = ({
  workspace,
  onSaveGrades,
  onSaveGradebookConfig,
  onSaveQuiz,
  onAddScorePoint,
}) => {
  const [subTab, setSubTab] = useState<'grades' | 'quiz'>('grades');

  // --- Buku Nilai State ---
  const [selectedClassId, setSelectedClassId] = useState<number>(workspace.classes[0]?.id ?? 1);
  const selectedClass = workspace.classes.find((c) => c.id === selectedClassId);
  const classSubject = selectedClass?.subject || workspace.profile.subject || 'Umum';
  const classStudents = useMemo(
    () => workspace.students.filter((s) => s.classId === selectedClassId),
    [workspace.students, selectedClassId]
  );

  // Assessment Config + CP / TP per Class (TP inputted FIRST, then assessments per TP)
  const savedConfig = useMemo(
    () => workspace.gradebookConfigs.find((c) => c.classId === selectedClassId),
    [workspace.gradebookConfigs, selectedClassId]
  );

  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [showFullPreview, setShowFullPreview] = useState(false);

  const initialTpItems =
    savedConfig?.tujuanPembelajaran && savedConfig.tujuanPembelajaran.length > 0
      ? savedConfig.tujuanPembelajaran
      : ['Tujuan Pembelajaran 1'];

  const [tpItems, setTpItems] = useState<string[]>(initialTpItems);
  const [countsPerTp, setCountsPerTp] = useState<Array<Record<AssessmentCategory, number>>>(() =>
    extractCountsPerTp(initialTpItems, savedConfig?.assessments ?? [])
  );
  const [kktpInput, setKktpInput] = useState<number>(savedConfig?.kktp ?? 75);
  const [cpInput, setCpInput] = useState<string>(savedConfig?.capaianPembelajaran ?? '');
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    const cfg = workspace.gradebookConfigs.find((c) => c.classId === selectedClassId);
    const nextTps =
      cfg?.tujuanPembelajaran && cfg.tujuanPembelajaran.length > 0
        ? cfg.tujuanPembelajaran
        : ['Tujuan Pembelajaran 1'];
    setTpItems(nextTps);
    setCountsPerTp(extractCountsPerTp(nextTps, cfg?.assessments ?? []));
    setKktpInput(cfg?.kktp ?? 75);
    setCpInput(cfg?.capaianPembelajaran ?? '');
  }, [selectedClassId, workspace.gradebookConfigs]);

  const normalizedTpList = useMemo(
    () => tpItems.map((tp, idx) => tp.trim() || `Tujuan Pembelajaran ${idx + 1}`),
    [tpItems]
  );

  const activeAssessments = useMemo(
    () => buildAssessmentsPerTp(normalizedTpList, countsPerTp),
    [normalizedTpList, countsPerTp]
  );

  const tpGroups = useMemo(
    () => groupAssessmentsByTp(activeAssessments, normalizedTpList),
    [activeAssessments, normalizedTpList]
  );

  const currentConfig: GradebookConfig = useMemo(
    () => ({
      id: savedConfig?.id,
      classId: selectedClassId,
      subject: classSubject,
      capaianPembelajaran: cpInput.trim(),
      tujuanPembelajaran: normalizedTpList,
      kktp: clampScore(kktpInput) || 75,
      assessments: activeAssessments,
    }),
    [savedConfig?.id, selectedClassId, classSubject, cpInput, normalizedTpList, kktpInput, activeAssessments]
  );

  const [draftGrades, setDraftGrades] = useState<Record<number, StudentGrade>>({});
  const [savingGrades, setSavingGrades] = useState(false);
  const [importingGrades, setImportingGrades] = useState(false);
  const [gradeStatus, setGradeStatus] = useState<string | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const gradeImportInputRef = useRef<HTMLInputElement | null>(null);

  // Early Detection & Score Point Entry State
  const classAlerts = useMemo(
    () => detectLearningDifficulties(classStudents, workspace.scoreHistory),
    [classStudents, workspace.scoreHistory]
  );
  const flaggedStudentIds = useMemo(
    () => new Set(classAlerts.map((a) => a.studentId)),
    [classAlerts]
  );
  const anecdotalByStudent = useMemo(
    () => summarizeAnecdotalByStudent(workspace.anecdotalNotes),
    [workspace.anecdotalNotes]
  );

  const [showScoreModal, setShowScoreModal] = useState(false);
  const [scoreStudentId, setScoreStudentId] = useState<number>(classStudents[0]?.id ?? 1);
  const [scoreMaterial, setScoreMaterial] = useState<string>('');
  const [scoreDate, setScoreDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [scoreValue, setScoreValue] = useState<number>(75);
  const [savingScorePoint, setSavingScorePoint] = useState(false);

  // Report Narrative AI Drawer State
  const [reportStudent, setReportStudent] = useState<Student | null>(null);
  const [generatedNarratives, setGeneratedNarratives] = useState<
    Record<number, { narrative: string; strengthHighlight: string; guidanceNote: string }>
  >({});
  const [generatingNarrative, setGeneratingNarrative] = useState(false);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);

  const getStudentGrade = (studentId: number): StudentGrade => {
    if (draftGrades[studentId]) return draftGrades[studentId];
    const found = workspace.grades.find(
      (g) => g.studentId === studentId && g.classId === selectedClassId
    );
    return (
      found ?? {
        classId: selectedClassId,
        studentId,
        subject: classSubject,
        tugas: 0,
        formatif: 0,
        sumatifLm: 0,
        sumatifAs: 0,
        scoresJson: {},
      }
    );
  };

  const buildLegacyAggregates = (
    current: StudentGrade,
    scoresJson: Record<string, number>
  ): Pick<StudentGrade, 'tugas' | 'formatif' | 'sumatifLm' | 'sumatifAs'> => {
    const avgFor = (cats: AssessmentCategory[], fallback: number) => {
      const vals = activeAssessments
        .map((col, idx) =>
          cats.includes(col.category)
            ? typeof scoresJson[col.key] === 'number'
              ? clampScore(scoresJson[col.key])
              : getAssessmentScore({ ...current, scoresJson }, col, idx)
            : null
        )
        .filter((v): v is number => v !== null);
      if (vals.length === 0) return fallback;
      return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    };

    return {
      formatif: avgFor(['Formatif'], current.formatif),
      sumatifLm: avgFor(['Sumatif LM'], current.sumatifLm),
      sumatifAs: avgFor(['Sumatif AS'], current.sumatifAs),
      tugas: avgFor(['AKM Literasi', 'AKM Numerasi', 'Survei Karakter'], current.tugas),
    };
  };

  const handleDynamicScoreChange = (
    studentId: number,
    col: AssessmentColumnConfig,
    rawValue: string
  ) => {
    const numeric = rawValue === '' ? 0 : clampScore(Number(rawValue));
    const current = getStudentGrade(studentId);
    const baseScores: Record<string, number> = { ...(current.scoresJson || {}) };
    activeAssessments.forEach((c, idx) => {
      if (typeof baseScores[c.key] !== 'number') {
        baseScores[c.key] = getAssessmentScore(current, c, idx);
      }
    });
    baseScores[col.key] = numeric;
    const legacy = buildLegacyAggregates(current, baseScores);

    setDraftGrades((prev) => ({
      ...prev,
      [studentId]: {
        ...current,
        ...legacy,
        scoresJson: baseScores,
      },
    }));
  };

  const handleAddTpItem = () => {
    const nextIdx = tpItems.length + 1;
    setTpItems((prev) => [...prev, `Tujuan Pembelajaran ${nextIdx}`]);
    setCountsPerTp((prev) => [...prev, createEmptyCounts()]);
  };

  const handleUpdateTpText = (idx: number, value: string) => {
    setTpItems((prev) => prev.map((item, i) => (i === idx ? value : item)));
  };

  const handleRemoveTpItem = (idx: number) => {
    if (tpItems.length <= 1) return;
    setTpItems((prev) => prev.filter((_, i) => i !== idx));
    setCountsPerTp((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleTpCategoryCountChange = (
    tpIdx: number,
    category: AssessmentCategory,
    rawVal: string
  ) => {
    const num = Math.max(0, Math.min(10, Number(rawVal) || 0));
    setCountsPerTp((prev) => {
      const next = [...prev];
      const base = next[tpIdx] ? { ...next[tpIdx] } : createZeroCounts();
      base[category] = num;
      next[tpIdx] = base;
      return next;
    });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setGradeStatus(null);
    setGradeError(null);
    try {
      await onSaveGradebookConfig({
        classId: selectedClassId,
        subject: classSubject,
        capaianPembelajaran: currentConfig.capaianPembelajaran,
        tujuanPembelajaran: currentConfig.tujuanPembelajaran,
        kktp: currentConfig.kktp,
        assessments: activeAssessments,
      });
      setGradeStatus(
        `${normalizedTpList.length} Tujuan Pembelajaran dan ${activeAssessments.length} asesmen per TP (KKTP ${currentConfig.kktp}) berhasil disimpan ke cloud.`
      );
      setShowConfigPanel(false);
    } catch (err: unknown) {
      setGradeError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan TP & asesmen.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleImportGradesExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingGrades(true);
    setGradeError(null);
    setGradeStatus(null);
    try {
      const parsed = await parseGradesImportExcel(file, classStudents, activeAssessments);
      if (parsed.length === 0) {
        setGradeError(
          'Tidak ada data siswa yang cocok pada file Excel. Pastikan NIS/Nama Siswa sesuai dan gunakan template terbaru.'
        );
        return;
      }

      setDraftGrades((prev) => {
        const next = { ...prev };
        parsed.forEach(({ studentId, scores }) => {
          const existing = next[studentId] || getStudentGrade(studentId);
          const mergedScores: Record<string, number> = { ...(existing.scoresJson || {}) };
          activeAssessments.forEach((col, idx) => {
            if (typeof mergedScores[col.key] !== 'number') {
              mergedScores[col.key] = getAssessmentScore(existing, col, idx);
            }
          });
          Object.entries(scores).forEach(([k, v]) => {
            mergedScores[k] = v;
          });
          const legacy = buildLegacyAggregates(existing, mergedScores);
          next[studentId] = {
            ...existing,
            ...legacy,
            scoresJson: mergedScores,
          };
        });
        return next;
      });

      setGradeStatus(
        `${parsed.length} data nilai siswa berhasil diimpor dari Excel. Klik "Simpan Nilai" untuk menyinkronkan ke cloud.`
      );
    } catch (err: unknown) {
      setGradeError(err instanceof Error ? err.message : 'Gagal membaca file Excel nilai.');
    } finally {
      setImportingGrades(false);
      if (gradeImportInputRef.current) {
        gradeImportInputRef.current.value = '';
      }
    }
  };

  const handleCommitGrades = async () => {
    setSavingGrades(true);
    setGradeStatus(null);
    setGradeError(null);
    try {
      const items = classStudents.map((s) => {
        const g = getStudentGrade(s.id);
        const fullScores: Record<string, number> = { ...(g.scoresJson || {}) };
        activeAssessments.forEach((col, idx) => {
          if (typeof fullScores[col.key] !== 'number') {
            fullScores[col.key] = getAssessmentScore(g, col, idx);
          }
        });
        const legacy = buildLegacyAggregates(g, fullScores);
        return {
          studentId: s.id,
          tugas: legacy.tugas,
          formatif: legacy.formatif,
          sumatifLm: legacy.sumatifLm,
          sumatifAs: legacy.sumatifAs,
          scoresJson: fullScores,
        };
      });
      await onSaveGrades(selectedClassId, classSubject, items);
      setGradeStatus('Buku Nilai Digital per Tujuan Pembelajaran berhasil disimpan ke cloud.');
    } catch (err: unknown) {
      setGradeError(err instanceof Error ? err.message : 'Gagal menyimpan nilai ke cloud.');
    } finally {
      setSavingGrades(false);
    }
  };

  const handleRecordScorePoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreMaterial.trim()) return;
    setSavingScorePoint(true);
    try {
      await onAddScorePoint({
        classId: selectedClassId,
        studentId: scoreStudentId,
        materialTitle: scoreMaterial.trim(),
        assessmentDate: scoreDate,
        score: clampScore(scoreValue),
      });
      setShowScoreModal(false);
      setScoreMaterial('');
      setGradeStatus('Skor progres materi siswa dicatat untuk pemantauan tren belajar.');
    } finally {
      setSavingScorePoint(false);
    }
  };

  const handleOpenReportNarrative = async (student: Student) => {
    setReportStudent(student);
    setNarrativeError(null);
    if (generatedNarratives[student.id]) return;

    setGeneratingNarrative(true);
    try {
      const g = getStudentGrade(student.id);
      const summary = calculateDynamicGradeSummary(g, activeAssessments, currentConfig.kktp);
      const studentNotes = workspace.anecdotalNotes.filter((n) => n.studentId === student.id);

      const res = await fetch('/api/ai/generate-report-narrative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.fullName,
          subject: classSubject,
          faseKelas: selectedClass?.fase || workspace.profile.faseKelas,
          averageScore: summary.average,
          predicateLabel: summary.predicateLabel,
          grades: {
            tugas: g.tugas,
            formatif: g.formatif,
            sumatifLm: g.sumatifLm,
            sumatifAs: g.sumatifAs,
          },
          anecdotalNotes: studentNotes,
          capaianPembelajaran: currentConfig.capaianPembelajaran || undefined,
          tujuanPembelajaran:
            currentConfig.tujuanPembelajaran.length > 0
              ? currentConfig.tujuanPembelajaran
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyusun deskripsi rapor.');
      setGeneratedNarratives((prev) => ({ ...prev, [student.id]: data }));
    } catch (err: unknown) {
      setNarrativeError(err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.');
    } finally {
      setGeneratingNarrative(false);
    }
  };

  const handleExportNarrativesDocx = async () => {
    const entries = classStudents.map((st) => {
      const g = getStudentGrade(st.id);
      const summary = calculateDynamicGradeSummary(g, activeAssessments, currentConfig.kktp);
      const existing = generatedNarratives[st.id];
      const noteInfo = anecdotalByStudent[st.id]?.latestNote;
      const tpNote =
        currentConfig.tujuanPembelajaran.length > 0
          ? ` Fokus TP: ${currentConfig.tujuanPembelajaran[0]}.`
          : '';
      return {
        nis: st.nis,
        studentName: st.fullName,
        average: summary.average,
        predicate: summary.predicate,
        narrative:
          existing?.narrative ||
          `Menunjukkan capaian kompetensi ${summary.predicateLabel.toLowerCase()} pada mata pelajaran ${classSubject} dengan nilai akhir ${summary.average.toFixed(1)}.${tpNote}${noteInfo ? ` Catatan observasi kelas: ${noteInfo.note}` : ''}`,
        guidanceNote: existing?.guidanceNote,
      };
    });

    await exportReportNarrativesDocx({
      schoolName: workspace.profile.schoolName,
      teacherName: workspace.profile.fullName,
      className: selectedClass?.name || 'Kelas',
      subject: classSubject,
      entries,
    });
  };

  const mergedGradesList = classStudents.map((s) => getStudentGrade(s.id));

  // Complete class summary stats for Preview Lengkap Buku Nilai
  const fullPreviewStats = useMemo(() => {
    if (classStudents.length === 0) {
      return {
        classAvg: 0,
        highest: { name: '-', score: 0 },
        lowest: { name: '-', score: 0 },
        tuntasCount: 0,
        tpClassAverages: tpGroups.map((grp) => ({ tpIndex: grp.tpIndex, tpTitle: grp.tpTitle, avg: 0 })),
      };
    }

    let sumAvg = 0;
    let tuntasCount = 0;
    let highest = { name: classStudents[0].fullName, score: -1 };
    let lowest = { name: classStudents[0].fullName, score: 101 };
    const tpTotals = tpGroups.map(() => 0);

    classStudents.forEach((student) => {
      const g = getStudentGrade(student.id);
      const summary = calculateDynamicGradeSummary(g, activeAssessments, currentConfig.kktp);
      sumAvg += summary.average;
      if (summary.tuntas) tuntasCount += 1;
      if (summary.average > highest.score) {
        highest = { name: student.fullName, score: summary.average };
      }
      if (summary.average < lowest.score) {
        lowest = { name: student.fullName, score: summary.average };
      }
      tpGroups.forEach((grp, gIdx) => {
        tpTotals[gIdx] += calculateTpAverage(g, grp.columns);
      });
    });

    return {
      classAvg: Math.round((sumAvg / classStudents.length) * 10) / 10,
      highest,
      lowest,
      tuntasCount,
      tpClassAverages: tpGroups.map((grp, gIdx) => ({
        tpIndex: grp.tpIndex,
        tpTitle: grp.tpTitle,
        avg: Math.round((tpTotals[gIdx] / classStudents.length) * 10) / 10,
      })),
    };
  }, [classStudents, activeAssessments, tpGroups, currentConfig.kktp, draftGrades, workspace.grades]);

  // --- AI Pembuat Soal State ---
  const [quizSubject, setQuizSubject] = useState<string>(workspace.profile.subject || 'Biologi');
  const [quizFase, setQuizFase] = useState<string>(workspace.profile.faseKelas || 'Fase E / Kelas X');
  const [quizTopic, setQuizTopic] = useState<string>('');
  const [quizCount, setQuizCount] = useState<number>(5);
  const [quizType, setQuizType] = useState<string>('Pilihan Ganda');
  const [quizCognitive, setQuizCognitive] = useState<string>('C1 - C6 (Proporsional HOTS)');
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<QuizPackageData | null>(
    workspace.quizzes[0]?.data ?? null
  );
  const [quizPreviewTab, setQuizPreviewTab] = useState<'soal' | 'kisi' | 'kunci' | 'rubrik'>('soal');

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuizError(null);
    setQuizStatus(null);
    if (!quizTopic.trim() || !quizSubject.trim()) {
      setQuizError('Mata Pelajaran dan Materi soal wajib diisi.');
      return;
    }

    setGeneratingQuiz(true);
    try {
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: quizSubject.trim(),
          faseKelas: quizFase.trim(),
          topic: quizTopic.trim(),
          questionCount: quizCount,
          questionType: quizType,
          cognitiveLevel: quizCognitive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyusun soal AI.');
      }
      setActiveQuiz(data);
      setQuizStatus('Paket soal, kisi-kisi, kunci jawaban, dan rubrik penilaian berhasil dibuat.');
    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : 'Terjadi gangguan saat memanggil AI.');
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleSaveQuiz = async () => {
    if (!activeQuiz) return;
    setSavingQuiz(true);
    setQuizStatus(null);
    try {
      await onSaveQuiz({
        title: activeQuiz.title,
        subject: activeQuiz.subject,
        faseKelas: activeQuiz.faseKelas,
        questionType: quizType,
        cognitiveLevel: quizCognitive,
        questionCount: activeQuiz.questions.length,
        data: activeQuiz,
      });
      setQuizStatus('Paket soal & rubrik berhasil disimpan ke bank soal cloud.');
    } finally {
      setSavingQuiz(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Buku Nilai, Rapor &amp; Bank Soal AI
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Input tujuan pembelajaran, sesuaikan jenis &amp; jumlah asesmen per tujuan pembelajaran, pratinjau lengkap buku nilai, serta susun narasi rapor otomatis.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('grades')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'grades'
                ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Buku Nilai &amp; Rapor
          </button>
          <button
            type="button"
            onClick={() => setSubTab('quiz')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'quiz'
                ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Bank Soal &amp; Rubrik AI
          </button>
        </div>
      </div>

      {subTab === 'grades' && (
        <div className="space-y-4">
          {gradeError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {gradeError}
            </div>
          )}
          {gradeStatus && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200"
            >
              {gradeStatus}
            </div>
          )}

          {/* Early Learning Difficulty Alert Card */}
          {classAlerts.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <h2 className="text-sm font-bold">
                  Deteksi Dini Kesulitan Belajar ({classAlerts.length} Siswa Terindikasi)
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {classAlerts.map((alert) => (
                  <div
                    key={alert.studentId}
                    className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-lg p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {alert.studentName}
                      </p>
                      <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300 mt-0.5">
                        Tren nilai turun 2 materi: {alert.recentPoints.map((p) => p.score).join(' → ')} (-{alert.totalDrop} poin)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const st = classStudents.find((s) => s.id === alert.studentId);
                        if (st) handleOpenReportNarrative(st);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Evaluasi AI
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step-by-Step: 1. Input CP & Tujuan Pembelajaran -> 2. Jenis & Jumlah Asesmen per TP */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowConfigPanel((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    Tahap 1 &amp; 2: Input Tujuan Pembelajaran (TP) &amp; Atur Asesmen per TP
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {normalizedTpList.length} Tujuan Pembelajaran · {activeAssessments.length} asesmen aktif · KKTP {currentConfig.kktp}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1 shrink-0">
                {showConfigPanel ? 'Tutup Pengaturan' : 'Input TP & Atur Asesmen'}
                {showConfigPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {showConfigPanel && (
              <form
                onSubmit={handleSaveConfig}
                className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-6 bg-slate-50/50 dark:bg-slate-900/60"
              >
                {/* LANGKAH 1: Input CP & Daftar Tujuan Pembelajaran (TP) Terlebih Dahulu */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Langkah 1: Input Capaian Pembelajaran (CP) &amp; Tujuan Pembelajaran (TP)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tentukan daftar Tujuan Pembelajaran terlebih dahulu sebelum memilih jenis dan jumlah asesmen pada Langkah 2.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="cfg-kktp" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        KKTP:
                      </label>
                      <input
                        id="cfg-kktp"
                        type="number"
                        min={1}
                        max={100}
                        value={kktpInput}
                        onChange={(e) => setKktpInput(Number(e.target.value) || 75)}
                        className="w-20 min-h-[36px] px-2.5 py-1 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cfg-cp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Capaian Pembelajaran (CP)
                    </label>
                    <textarea
                      id="cfg-cp"
                      rows={2}
                      value={cpInput}
                      onChange={(e) => setCpInput(e.target.value)}
                      placeholder="Tuliskan rumusan Capaian Pembelajaran fase/kelas ini..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Daftar Tujuan Pembelajaran (TP) yang Akan Diujikan ({tpItems.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddTpItem}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Tujuan Pembelajaran
                      </button>
                    </div>

                    <div className="space-y-2">
                      {tpItems.map((tpText, tpIdx) => (
                        <div key={tpIdx} className="flex items-center gap-2">
                          <span className="min-w-[54px] px-2.5 py-2 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 text-xs font-bold text-center shrink-0">
                            TP {tpIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={tpText}
                            onChange={(e) => handleUpdateTpText(tpIdx, e.target.value)}
                            aria-label={`Tujuan Pembelajaran ${tpIdx + 1}`}
                            placeholder={`Rumusan Tujuan Pembelajaran ${tpIdx + 1}...`}
                            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          />
                          {tpItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTpItem(tpIdx)}
                              aria-label={`Hapus TP ${tpIdx + 1}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* LANGKAH 2: Tentukan Jenis & Jumlah Asesmen per Tujuan Pembelajaran */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Langkah 2: Tentukan Jenis &amp; Jumlah Asesmen per Tujuan Pembelajaran
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sesuaikan instrumen asesmen (Formatif, Sumatif, maupun Asesmen Nasional AKM/Survei Karakter) yang diujikan pada masing-masing TP.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {normalizedTpList.map((tpLabel, tpIdx) => {
                      const counts = countsPerTp[tpIdx] || createEmptyCounts();
                      const tpTotal = Object.values(counts).reduce((a, b) => a + b, 0);
                      return (
                        <div
                          key={tpIdx}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 pb-2.5">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              <span className="text-indigo-700 dark:text-indigo-300 mr-1.5">TP {tpIdx + 1}:</span>
                              {tpLabel}
                            </p>
                            <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 text-[11px] font-semibold">
                              {tpTotal} Asesmen
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {ASSESSMENT_CATEGORIES.map(({ category, hint }) => (
                              <div
                                key={category}
                                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {category}
                                  </p>
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                    {hint}
                                  </p>
                                </div>
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  aria-label={`Jumlah ${category} untuk TP ${tpIdx + 1}`}
                                  value={counts[category] ?? 0}
                                  onChange={(e) =>
                                    handleTpCategoryCountChange(tpIdx, category, e.target.value)
                                  }
                                  className="w-14 min-h-[34px] px-2 py-1 text-center font-mono text-xs border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shrink-0"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Total kolom buku nilai: <strong>{activeAssessments.length}</strong> asesmen tersebar pada{' '}
                    <strong>{tpGroups.length}</strong> Tujuan Pembelajaran.
                  </p>
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingConfig ? 'Menyimpan...' : 'Simpan TP & Susunan Asesmen'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Action Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="grade-class-select" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kelas:
              </label>
              <select
                id="grade-class-select"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(Number(e.target.value))}
                className="min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {workspace.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.subject}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                KKTP: {currentConfig.kktp}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFullPreview(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-4 h-4" />
                Preview Lengkap Buku Nilai
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadGradesTemplateExcel({
                    className: selectedClass?.name || 'Kelas',
                    students: classStudents,
                    assessments: activeAssessments,
                  })
                }
                className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Unduh Template (.xlsx)
              </button>

              <button
                type="button"
                onClick={() => gradeImportInputRef.current?.click()}
                disabled={importingGrades}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                {importingGrades ? 'Mengimpor...' : 'Import Nilai (.xlsx)'}
              </button>
              <input
                ref={gradeImportInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportGradesExcel}
                className="sr-only"
                aria-label="Import nilai asesmen dari file Excel"
              />

              <button
                type="button"
                onClick={() => {
                  setScoreStudentId(classStudents[0]?.id ?? 1);
                  setShowScoreModal(true);
                }}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Catat Skor Materi
              </button>

              <button
                type="button"
                onClick={handleCommitGrades}
                disabled={savingGrades}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                {savingGrades ? 'Menyimpan...' : 'Simpan Nilai'}
              </button>

              <button
                type="button"
                onClick={handleExportNarrativesDocx}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Ekspor Rapor (.docx)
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
                    grades: mergedGradesList,
                    config: currentConfig,
                  })
                }
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Export Nilai (.xlsx)
              </button>
            </div>
          </div>

          {/* CP/TP Summary Strip */}
          {(currentConfig.capaianPembelajaran || currentConfig.tujuanPembelajaran.length > 0) && (
            <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 rounded-xl p-3.5 text-xs space-y-1.5">
              {currentConfig.capaianPembelajaran && (
                <p className="text-slate-700 dark:text-slate-300">
                  <strong className="text-indigo-900 dark:text-indigo-300">Capaian Pembelajaran (CP):</strong>{' '}
                  {currentConfig.capaianPembelajaran}
                </p>
              )}
              {tpGroups.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700 dark:text-slate-300">
                  {tpGroups.map((grp) => (
                    <span key={grp.tpIndex}>
                      <strong className="text-indigo-900 dark:text-indigo-300">TP {grp.tpIndex}:</strong>{' '}
                      {grp.tpTitle}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({grp.columns.length} asesmen)
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Dynamic Gradebook Table Grouped Per Tujuan Pembelajaran */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
                  <tr>
                    <th rowSpan={2} className="px-4 py-3 font-semibold w-12 border-r border-slate-200 dark:border-slate-700">
                      No
                    </th>
                    <th rowSpan={2} className="px-4 py-3 font-semibold min-w-[185px] border-r border-slate-200 dark:border-slate-700">
                      Nama Siswa &amp; Tren
                    </th>
                    {tpGroups.map((grp) => (
                      <th
                        key={grp.tpIndex}
                        colSpan={grp.columns.length + 1}
                        title={grp.tpTitle}
                        className="px-3 py-2 font-bold text-center border-r border-b border-slate-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200"
                      >
                        <div className="truncate max-w-[260px] mx-auto">
                          TP {grp.tpIndex}: {grp.tpTitle}
                        </div>
                      </th>
                    ))}
                    <th rowSpan={2} className="px-4 py-3 font-semibold text-right whitespace-nowrap border-r border-slate-200 dark:border-slate-700">
                      Nilai Akhir
                    </th>
                    <th rowSpan={2} className="px-4 py-3 font-semibold text-center border-r border-slate-200 dark:border-slate-700">
                      Predikat
                    </th>
                    <th rowSpan={2} className="px-4 py-3 font-semibold">
                      Rapor AI
                    </th>
                  </tr>
                  <tr>
                    {tpGroups.map((grp) => (
                      <React.Fragment key={grp.tpIndex}>
                        {grp.columns.map(({ col }) => {
                          const shortLabel = col.label.replace(/^TP\s+\d+\s+·\s+/, '');
                          return (
                            <th
                              key={col.key}
                              className="px-2.5 py-2 font-semibold text-center whitespace-nowrap border-r border-slate-100 dark:border-slate-800"
                            >
                              <div>{shortLabel}</div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                {col.category}
                              </div>
                            </th>
                          );
                        })}
                        <th className="px-2.5 py-2 font-bold text-center whitespace-nowrap border-r border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 text-indigo-800 dark:text-indigo-300">
                          Rerata TP {grp.tpIndex}
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {classStudents.map((student, idx) => {
                    const g = getStudentGrade(student.id);
                    const summary = calculateDynamicGradeSummary(
                      g,
                      activeAssessments,
                      currentConfig.kktp
                    );
                    const isFlagged = flaggedStudentIds.has(student.id);
                    const noteStats = anecdotalByStudent[student.id];

                    return (
                      <tr key={student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 border-r border-slate-100 dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2.5 border-r border-slate-100 dark:border-slate-800">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span>{student.fullName}</span>
                            {isFlagged && (
                              <span
                                title="Nilai turun di dua materi berurutan"
                                className="text-[11px] font-semibold text-amber-700 dark:text-amber-400"
                              >
                                · Perlu Pendampingan
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            NIS {student.nis}
                            {noteStats && (
                              <span className="font-sans ml-1.5 text-indigo-700 dark:text-indigo-400">
                                · {noteStats.positif + noteStats.perhatian} anekdot
                              </span>
                            )}
                          </div>
                        </td>

                        {tpGroups.map((grp) => {
                          const tpAvg = calculateTpAverage(g, grp.columns);
                          return (
                            <React.Fragment key={grp.tpIndex}>
                              {grp.columns.map(({ col, globalIdx }) => {
                                const scoreVal = getAssessmentScore(g, col, globalIdx);
                                return (
                                  <td
                                    key={col.key}
                                    className="px-2 py-2 text-center border-r border-slate-100 dark:border-slate-800"
                                  >
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      aria-label={`${col.label} untuk ${student.fullName}`}
                                      value={scoreVal}
                                      onChange={(e) =>
                                        handleDynamicScoreChange(student.id, col, e.target.value)
                                      }
                                      className="w-16 min-h-[36px] px-2 py-1 text-center font-mono tabular-nums text-sm border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700 dark:focus:border-indigo-400"
                                    />
                                  </td>
                                );
                              })}
                              <td className="px-2.5 py-2.5 text-center font-mono tabular-nums text-xs font-bold text-indigo-800 dark:text-indigo-300 bg-slate-50/70 dark:bg-slate-800/50 border-r border-slate-200 dark:border-slate-700">
                                {tpAvg.toFixed(1)}
                              </td>
                            </React.Fragment>
                          );
                        })}

                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                          {summary.average.toFixed(1)}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-indigo-800 dark:text-indigo-300 border-r border-slate-100 dark:border-slate-800">
                          {summary.predicate}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleOpenReportNarrative(student)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Deskripsi Rapor
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Preview Lengkap Buku Nilai Modal */}
          {showFullPreview && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-5">
              <div className="w-full max-w-6xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950">
                  <div>
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                      Preview Lengkap Hasil Asesmen &amp; Buku Nilai Siswa
                    </p>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                      {selectedClass?.name || 'Kelas'} · {classSubject} ({selectedClass?.fase || workspace.profile.faseKelas})
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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
                          grades: mergedGradesList,
                          config: currentConfig,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                          grades: mergedGradesList,
                          config: currentConfig,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Export Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFullPreview(false)}
                      aria-label="Tutup preview lengkap buku nilai"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-5 overflow-y-auto">
                  {/* Identitas & Ringkasan */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Rata-Rata Kelas
                      </p>
                      <p className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                        {fullPreviewStats.classAvg.toFixed(1)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {classStudents.length} peserta didik · KKTP {currentConfig.kktp}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Ketuntasan Asesmen
                      </p>
                      <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {fullPreviewStats.tuntasCount}/{classStudents.length} Tuntas
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {classStudents.length > 0
                          ? Math.round((fullPreviewStats.tuntasCount / classStudents.length) * 100)
                          : 0}
                        % memenuhi KKTP
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Capaian Tertinggi
                      </p>
                      <p className="text-xl font-bold font-mono text-indigo-800 dark:text-indigo-300 mt-0.5">
                        {fullPreviewStats.highest.score.toFixed(1)}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                        {fullPreviewStats.highest.name}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Perlu Pendampingan
                      </p>
                      <p className="text-xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                        {fullPreviewStats.lowest.score.toFixed(1)}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                        {fullPreviewStats.lowest.name}
                      </p>
                    </div>
                  </div>

                  {/* Ringkasan Capaian Per TP */}
                  <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 space-y-2">
                    <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                      Rekap Rata-Rata Kelas per Tujuan Pembelajaran (TP)
                    </p>
                    {currentConfig.capaianPembelajaran && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <strong>CP:</strong> {currentConfig.capaianPembelajaran}
                      </p>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                      {fullPreviewStats.tpClassAverages.map((item) => (
                        <div
                          key={item.tpIndex}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-indigo-800 dark:text-indigo-300">
                              TP {item.tpIndex}
                            </span>
                            <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                              Rerata: {item.avg.toFixed(1)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                            {item.tpTitle}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tabel Lengkap Hasil Asesmen yang Diikuti Siswa */}
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th rowSpan={2} className="px-3 py-2 font-semibold border-r border-slate-200 dark:border-slate-700">No</th>
                          <th rowSpan={2} className="px-3 py-2 font-semibold border-r border-slate-200 dark:border-slate-700">NIS</th>
                          <th rowSpan={2} className="px-3 py-2 font-semibold min-w-[160px] border-r border-slate-200 dark:border-slate-700">Nama Siswa</th>
                          {tpGroups.map((grp) => (
                            <th
                              key={grp.tpIndex}
                              colSpan={grp.columns.length + 1}
                              className="px-2 py-2 font-bold text-center border-r border-b border-slate-200 dark:border-slate-700 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200"
                            >
                              TP {grp.tpIndex}
                            </th>
                          ))}
                          <th rowSpan={2} className="px-3 py-2 font-semibold text-center border-r border-slate-200 dark:border-slate-700">Diikuti</th>
                          <th rowSpan={2} className="px-3 py-2 font-semibold text-right border-r border-slate-200 dark:border-slate-700">Nilai Akhir</th>
                          <th rowSpan={2} className="px-3 py-2 font-semibold text-center border-r border-slate-200 dark:border-slate-700">Predikat</th>
                          <th rowSpan={2} className="px-3 py-2 font-semibold text-center">Status KKTP</th>
                        </tr>
                        <tr>
                          {tpGroups.map((grp) => (
                            <React.Fragment key={grp.tpIndex}>
                              {grp.columns.map(({ col }) => (
                                <th
                                  key={col.key}
                                  className="px-2 py-1.5 font-semibold text-center whitespace-nowrap border-r border-slate-200 dark:border-slate-700"
                                >
                                  {col.label.replace(/^TP\s+\d+\s+·\s+/, '')}
                                </th>
                              ))}
                              <th className="px-2 py-1.5 font-bold text-center whitespace-nowrap border-r border-slate-200 dark:border-slate-700 text-indigo-800 dark:text-indigo-300">
                                Rerata
                              </th>
                            </React.Fragment>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {classStudents.map((student, idx) => {
                          const g = getStudentGrade(student.id);
                          const summary = calculateDynamicGradeSummary(
                            g,
                            activeAssessments,
                            currentConfig.kktp
                          );
                          const attendedCount = activeAssessments.filter(
                            (col, cIdx) => getAssessmentScore(g, col, cIdx) > 0
                          ).length;

                          return (
                            <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="px-3 py-2 font-mono text-slate-500 dark:text-slate-400 border-r border-slate-100 dark:border-slate-800">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800">
                                {student.nis}
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                                {student.fullName}
                              </td>
                              {tpGroups.map((grp) => {
                                const tpAvg = calculateTpAverage(g, grp.columns);
                                return (
                                  <React.Fragment key={grp.tpIndex}>
                                    {grp.columns.map(({ col, globalIdx }) => (
                                      <td
                                        key={col.key}
                                        className="px-2 py-2 text-center font-mono text-slate-800 dark:text-slate-200 border-r border-slate-100 dark:border-slate-800"
                                      >
                                        {getAssessmentScore(g, col, globalIdx)}
                                      </td>
                                    ))}
                                    <td className="px-2 py-2 text-center font-mono font-bold text-indigo-800 dark:text-indigo-300 bg-slate-50 dark:bg-slate-800/40 border-r border-slate-200 dark:border-slate-700">
                                      {tpAvg.toFixed(1)}
                                    </td>
                                  </React.Fragment>
                                );
                              })}
                              <td className="px-3 py-2 text-center font-mono text-slate-700 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800">
                                {attendedCount}/{activeAssessments.length}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                                {summary.average.toFixed(1)}
                              </td>
                              <td className="px-3 py-2 text-center font-mono font-bold text-indigo-800 dark:text-indigo-300 border-r border-slate-100 dark:border-slate-800">
                                {summary.predicate}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                    summary.tuntas
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {summary.tuntas ? 'Tuntas' : 'Perlu Pendampingan'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Record Score Point Modal */}
          {showScoreModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleRecordScorePoint}
                className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Catat Skor Tugas / Kuis Materi
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowScoreModal(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div>
                  <label htmlFor="sp-student" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Siswa
                  </label>
                  <select
                    id="sp-student"
                    value={scoreStudentId}
                    onChange={(e) => setScoreStudentId(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {classStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sp-material" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Materi / Kuis
                  </label>
                  <input
                    id="sp-material"
                    type="text"
                    value={scoreMaterial}
                    onChange={(e) => setScoreMaterial(e.target.value)}
                    placeholder="cth. Materi 4: Bioteknologi Modern"
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sp-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tanggal Penilaian
                    </label>
                    <input
                      id="sp-date"
                      type="date"
                      value={scoreDate}
                      onChange={(e) => setScoreDate(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="sp-score" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nilai (0–100)
                    </label>
                    <input
                      id="sp-score"
                      type="number"
                      min={0}
                      max={100}
                      value={scoreValue}
                      onChange={(e) => setScoreValue(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowScoreModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingScorePoint}
                    className="px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingScorePoint ? 'Menyimpan...' : 'Simpan Skor Materi'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* AI Report Narrative Modal / Drawer */}
          {reportStudent && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
              <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                      Generator Deskripsi Rapor Otomatis
                    </p>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {reportStudent.fullName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menggabungkan rekap asesmen per TP, CP/TP, dan{' '}
                      {workspace.anecdotalNotes.filter((n) => n.studentId === reportStudent.id).length} catatan anekdot semester.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportStudent(null)}
                    aria-label="Tutup panel deskripsi rapor"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {narrativeError && (
                  <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                    {narrativeError}
                  </div>
                )}

                {generatingNarrative ? (
                  <div className="py-10 text-center space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-700 dark:text-indigo-400 mx-auto" />
                    <p>Menyusun deskripsi capaian rapor personal dengan Gemini AI...</p>
                  </div>
                ) : generatedNarratives[reportStudent.id] ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Narasi Capaian Kompetensi Rapor (Dapat Disunting)
                      </label>
                      <textarea
                        rows={4}
                        value={generatedNarratives[reportStudent.id].narrative}
                        onChange={(e) =>
                          setGeneratedNarratives((prev) => ({
                            ...prev,
                            [reportStudent.id]: {
                              ...prev[reportStudent.id],
                              narrative: e.target.value,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-xl leading-relaxed bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                        <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          Kekuatan Menonjol
                        </p>
                        <p className="text-xs text-emerald-900 dark:text-emerald-300 mt-1">
                          {generatedNarratives[reportStudent.id].strengthHighlight}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                        <p className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                          Saran Pendampingan
                        </p>
                        <p className="text-xs text-indigo-900 dark:text-indigo-300 mt-1">
                          {generatedNarratives[reportStudent.id].guidanceNote}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleExportNarrativesDocx}
                        className="min-h-[38px] px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh Rekap Rapor (.docx)
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'quiz' && (
        <div className="space-y-4">
          {quizError && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200">
              {quizError}
            </div>
          )}
          {quizStatus && (
            <div role="status" className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {quizStatus}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Form Parameter Soal */}
            <form
              onSubmit={handleGenerateQuiz}
              className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
            >
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Parameter Bank Soal &amp; Rubrik
              </h2>

              <div>
                <label htmlFor="quiz-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mata Pelajaran
                </label>
                <input
                  id="quiz-subject"
                  type="text"
                  value={quizSubject}
                  onChange={(e) => setQuizSubject(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <label htmlFor="quiz-fase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fase / Kelas
                </label>
                <input
                  id="quiz-fase"
                  type="text"
                  value={quizFase}
                  onChange={(e) => setQuizFase(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="quiz-topic" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Materi / Draf Soal (Suara Didukung)
                  </label>
                  <VoiceDictationButton
                    currentText={quizTopic}
                    onTextChange={setQuizTopic}
                    contextLabel="Topik atau draf soal asesmen"
                    compact
                  />
                </div>
                <textarea
                  id="quiz-topic"
                  rows={3}
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                  placeholder="cth. Metabolisme Sel (Katabolisme dan Anabolisme)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quiz-count" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah Soal
                  </label>
                  <input
                    id="quiz-count"
                    type="number"
                    min={1}
                    max={20}
                    value={quizCount}
                    onChange={(e) => setQuizCount(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="quiz-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tipe Soal
                  </label>
                  <select
                    id="quiz-type"
                    value={quizType}
                    onChange={(e) => setQuizType(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Pilihan Ganda">Pilihan Ganda</option>
                    <option value="Studi Kasus">Studi Kasus</option>
                    <option value="Isian">Isian Singkat</option>
                    <option value="Esai">Esai / Uraian</option>
                    <option value="Campuran">Campuran</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="quiz-level" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Level Kognitif (Taksonomi Bloom)
                </label>
                <select
                  id="quiz-level"
                  value={quizCognitive}
                  onChange={(e) => setQuizCognitive(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="C1 - C3 (Pemahaman & Aplikasi)">C1 - C3 (LOTS / Dasar)</option>
                  <option value="C4 - C6 (Analisis, Evaluasi, Kreasi HOTS)">C4 - C6 (HOTS)</option>
                  <option value="C1 - C6 (Proporsional HOTS)">C1 - C6 (Proporsional)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={generatingQuiz}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {generatingQuiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyusun Soal &amp; Rubrik...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Buat Soal &amp; Rubrik AI
                  </>
                )}
              </button>
            </form>

            {/* Quiz Result Viewer */}
            <div className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              {!activeQuiz ? (
                <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                  Isi materi dan spesifikasi di sebelah kiri untuk membuat paket soal, kisi-kisi, dan rubrik penilaian siap cetak.
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {activeQuiz.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {activeQuiz.subject} · {activeQuiz.faseKelas} · {activeQuiz.questions.length} Butir Soal
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveQuiz}
                        disabled={savingQuiz}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Save className="w-4 h-4" />
                        {savingQuiz ? 'Menyimpan...' : 'Simpan Soal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => exportQuizToPdf(activeQuiz)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-4 h-4 text-red-700 dark:text-red-400" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => exportQuizToDocx(activeQuiz)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                        DOCX
                      </button>
                    </div>
                  </div>

                  {/* Preview Mode Tabs */}
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit overflow-x-auto">
                    {[
                      { id: 'soal', label: 'Naskah Soal' },
                      { id: 'kisi', label: 'Tabel Kisi-Kisi' },
                      { id: 'kunci', label: 'Kunci & Pembahasan' },
                      { id: 'rubrik', label: 'Rubrik Penilaian' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setQuizPreviewTab(t.id as 'soal' | 'kisi' | 'kunci' | 'rubrik')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          quizPreviewTab === t.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {quizPreviewTab === 'soal' && (
                    <div className="space-y-4">
                      {activeQuiz.questions.map((q) => (
                        <div
                          key={q.number}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-semibold text-indigo-800 dark:text-indigo-300">
                              Soal No. {q.number} · {q.cognitiveLevel}
                            </span>
                            <span>{q.type}</span>
                          </div>
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                            {q.question}
                          </p>
                          {q.options && q.options.length > 0 && (
                            <ul className="space-y-1 pl-1 pt-1 text-sm text-slate-700 dark:text-slate-300">
                              {q.options.map((opt, idx) => (
                                <li key={idx}>{opt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {quizPreviewTab === 'kisi' && (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="px-3 py-2.5 font-semibold">No</th>
                            <th className="px-3 py-2.5 font-semibold">Tujuan / Kompetensi</th>
                            <th className="px-3 py-2.5 font-semibold">Materi</th>
                            <th className="px-3 py-2.5 font-semibold">Indikator Soal</th>
                            <th className="px-3 py-2.5 font-semibold">Level</th>
                            <th className="px-3 py-2.5 font-semibold">Bentuk</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                          {activeQuiz.kisiKisi.map((row) => (
                            <tr key={row.no}>
                              <td className="px-3 py-2.5 font-mono">{row.no}</td>
                              <td className="px-3 py-2.5">{row.kompetensiTujuan}</td>
                              <td className="px-3 py-2.5">{row.materi}</td>
                              <td className="px-3 py-2.5">{row.indikatorSoal}</td>
                              <td className="px-3 py-2.5 font-mono font-semibold">{row.levelKognitif}</td>
                              <td className="px-3 py-2.5">{row.bentukSoal}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {quizPreviewTab === 'kunci' && (
                    <div className="space-y-3">
                      {activeQuiz.questions.map((q) => (
                        <div
                          key={q.number}
                          className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-1"
                        >
                          <p className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                            No. {q.number} · Kunci: {q.correctAnswer}
                          </p>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {q.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {quizPreviewTab === 'rubrik' && (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                      {activeQuiz.rubric && activeQuiz.rubric.length > 0 ? (
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                            <tr>
                              <th className="px-3 py-2.5 font-semibold">Kriteria Penilaian</th>
                              <th className="px-3 py-2.5 font-semibold">Skor 4 (Sangat Baik)</th>
                              <th className="px-3 py-2.5 font-semibold">Skor 3 (Baik)</th>
                              <th className="px-3 py-2.5 font-semibold">Skor 2 (Cukup)</th>
                              <th className="px-3 py-2.5 font-semibold">Skor 1 (Perlu Bimbingan)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {activeQuiz.rubric.map((r, i) => (
                              <tr key={i}>
                                <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                                  {r.kriteria}
                                </td>
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{r.skor4}</td>
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{r.skor3}</td>
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{r.skor2}</td>
                                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{r.skor1}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
                          Buat paket soal baru untuk menampilkan rubrik penilaian otomatis.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
