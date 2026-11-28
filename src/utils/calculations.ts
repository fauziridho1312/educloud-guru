import type {
  AnecdotalNote,
  AssessmentCategory,
  AssessmentColumnConfig,
  AttendanceCode,
  LearningDifficultyAlert,
  SchoolClass,
  Student,
  StudentAttendanceRow,
  StudentGrade,
  StudentScorePoint,
  TeachingJournal,
} from '../types/edu';

export interface GradeSummary {
  average: number;
  predicate: 'A' | 'B' | 'C' | 'D';
  predicateLabel: string;
  tuntas: boolean;
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export const DEFAULT_ASSESSMENTS: AssessmentColumnConfig[] = [
  { key: 'formatif_1', label: 'Formatif 1', category: 'Formatif', weight: 1 },
  { key: 'sumatif_lm_1', label: 'Sumatif LM 1', category: 'Sumatif LM', weight: 1 },
  { key: 'sumatif_as_1', label: 'Sumatif Akhir (SAS)', category: 'Sumatif AS', weight: 1 },
  { key: 'akm_literasi_1', label: 'AKM Literasi', category: 'AKM Literasi', weight: 1 },
];

export function buildAssessmentsFromCounts(counts: Record<AssessmentCategory, number>): AssessmentColumnConfig[] {
  const result: AssessmentColumnConfig[] = [];
  const specs: Array<{ category: AssessmentCategory; prefix: string; labelPrefix: string }> = [
    { category: 'Formatif', prefix: 'formatif', labelPrefix: 'Formatif' },
    { category: 'Sumatif LM', prefix: 'sumatif_lm', labelPrefix: 'Sumatif LM' },
    { category: 'Sumatif AS', prefix: 'sumatif_as', labelPrefix: 'Sumatif AS' },
    { category: 'AKM Literasi', prefix: 'akm_literasi', labelPrefix: 'AKM Literasi' },
    { category: 'AKM Numerasi', prefix: 'akm_numerasi', labelPrefix: 'AKM Numerasi' },
    { category: 'Survei Karakter', prefix: 'survei_karakter', labelPrefix: 'Survei Karakter' },
  ];

  for (const spec of specs) {
    const count = Math.max(0, Math.min(10, Math.floor(counts[spec.category] || 0)));
    for (let i = 1; i <= count; i++) {
      result.push({
        key: `${spec.prefix}_${i}`,
        label: count === 1 && (spec.category === 'Sumatif AS' || spec.category.startsWith('AKM') || spec.category === 'Survei Karakter')
          ? spec.labelPrefix
          : `${spec.labelPrefix} ${i}`,
        category: spec.category,
        weight: 1,
      });
    }
  }

  return result.length > 0 ? result : DEFAULT_ASSESSMENTS;
}

const TP_ASSESSMENT_SPECS: Array<{
  category: AssessmentCategory;
  prefix: string;
  labelPrefix: string;
}> = [
  { category: 'Formatif', prefix: 'formatif', labelPrefix: 'Formatif' },
  { category: 'Sumatif LM', prefix: 'sumatif_lm', labelPrefix: 'Sumatif LM' },
  { category: 'Sumatif AS', prefix: 'sumatif_as', labelPrefix: 'Sumatif AS' },
  { category: 'AKM Literasi', prefix: 'akm_literasi', labelPrefix: 'AKM Literasi' },
  { category: 'AKM Numerasi', prefix: 'akm_numerasi', labelPrefix: 'AKM Numerasi' },
  { category: 'Survei Karakter', prefix: 'survei_karakter', labelPrefix: 'Survei Karakter' },
];

export function buildAssessmentsPerTp(
  tpList: string[],
  countsPerTp: Array<Record<AssessmentCategory, number>>
): AssessmentColumnConfig[] {
  const safeTps = tpList.length > 0 ? tpList : ['Tujuan Pembelajaran 1'];
  const result: AssessmentColumnConfig[] = [];

  safeTps.forEach((tpText, tpIdx) => {
    const tpNum = tpIdx + 1;
    const counts = countsPerTp[tpIdx] || ({} as Record<AssessmentCategory, number>);

    for (const spec of TP_ASSESSMENT_SPECS) {
      const count = Math.max(0, Math.min(10, Math.floor(counts[spec.category] || 0)));
      for (let i = 1; i <= count; i++) {
        const baseLabel =
          count === 1 &&
          (spec.category === 'Sumatif AS' ||
            spec.category.startsWith('AKM') ||
            spec.category === 'Survei Karakter')
            ? spec.labelPrefix
            : `${spec.labelPrefix} ${i}`;
        result.push({
          key: `tp${tpNum}_${spec.prefix}_${i}`,
          label: `TP ${tpNum} · ${baseLabel}`,
          category: spec.category,
          weight: 1,
          tpIndex: tpNum,
          tpLabel: tpText.trim() || `TP ${tpNum}`,
        });
      }
    }
  });

  if (result.length === 0) {
    return [
      {
        key: 'tp1_formatif_1',
        label: 'TP 1 · Formatif 1',
        category: 'Formatif',
        weight: 1,
        tpIndex: 1,
        tpLabel: safeTps[0] || 'TP 1',
      },
      {
        key: 'tp1_sumatif_lm_1',
        label: 'TP 1 · Sumatif LM 1',
        category: 'Sumatif LM',
        weight: 1,
        tpIndex: 1,
        tpLabel: safeTps[0] || 'TP 1',
      },
    ];
  }

  return result;
}

export interface TpAssessmentGroup {
  tpIndex: number;
  tpTitle: string;
  columns: Array<{ col: AssessmentColumnConfig; globalIdx: number }>;
}

export function groupAssessmentsByTp(
  assessments: AssessmentColumnConfig[],
  tpList: string[]
): TpAssessmentGroup[] {
  const groupMap = new Map<number, TpAssessmentGroup>();
  assessments.forEach((col, globalIdx) => {
    const tpIdx = col.tpIndex && col.tpIndex > 0 ? col.tpIndex : 1;
    if (!groupMap.has(tpIdx)) {
      const titleFromList = tpList[tpIdx - 1];
      groupMap.set(tpIdx, {
        tpIndex: tpIdx,
        tpTitle: titleFromList || col.tpLabel || `Tujuan Pembelajaran ${tpIdx}`,
        columns: [],
      });
    }
    groupMap.get(tpIdx)!.columns.push({ col, globalIdx });
  });

  return Array.from(groupMap.values()).sort((a, b) => a.tpIndex - b.tpIndex);
}

export function getAssessmentScore(grade: StudentGrade, col: AssessmentColumnConfig, index: number): number {
  if (grade.scoresJson && typeof grade.scoresJson[col.key] === 'number') {
    return clampScore(grade.scoresJson[col.key]);
  }
  if (col.category === 'Formatif') return index === 0 ? clampScore(grade.formatif) : clampScore(grade.tugas);
  if (col.category === 'Sumatif LM') return clampScore(grade.sumatifLm);
  if (col.category === 'Sumatif AS') return clampScore(grade.sumatifAs);
  return clampScore(grade.tugas);
}

export function calculateTpAverage(
  grade: StudentGrade,
  columns: Array<{ col: AssessmentColumnConfig; globalIdx: number }>
): number {
  if (columns.length === 0) return 0;
  let total = 0;
  columns.forEach(({ col, globalIdx }) => {
    total += getAssessmentScore(grade, col, globalIdx);
  });
  return Math.round((total / columns.length) * 10) / 10;
}

export function calculateDynamicGradeSummary(
  grade: StudentGrade,
  assessments: AssessmentColumnConfig[],
  kktp = 75
): GradeSummary {
  if (!assessments || assessments.length === 0) {
    return calculateGradeSummary(grade, kktp);
  }
  let totalWeighted = 0;
  let totalWeight = 0;
  assessments.forEach((col, idx) => {
    const score = getAssessmentScore(grade, col, idx);
    const weight = col.weight > 0 ? col.weight : 1;
    totalWeighted += score * weight;
    totalWeight += weight;
  });
  const average = totalWeight > 0 ? Math.round((totalWeighted / totalWeight) * 10) / 10 : 0;

  let predicate: 'A' | 'B' | 'C' | 'D' = 'D';
  let predicateLabel = 'Perlu Bimbingan';
  if (average >= 90) {
    predicate = 'A';
    predicateLabel = 'Sangat Baik';
  } else if (average >= 80) {
    predicate = 'B';
    predicateLabel = 'Baik';
  } else if (average >= 70) {
    predicate = 'C';
    predicateLabel = 'Cukup';
  }

  return {
    average,
    predicate,
    predicateLabel,
    tuntas: average >= kktp,
  };
}

export function calculateGradeSummary(
  grade: Pick<StudentGrade, 'tugas' | 'formatif' | 'sumatifLm' | 'sumatifAs'>,
  kktp = 75
): GradeSummary {
  const tugas = clampScore(grade.tugas);
  const formatif = clampScore(grade.formatif);
  const sumatifLm = clampScore(grade.sumatifLm);
  const sumatifAs = clampScore(grade.sumatifAs);

  const raw = (tugas + formatif + sumatifLm + sumatifAs) / 4;
  const average = Math.round(raw * 10) / 10;

  let predicate: 'A' | 'B' | 'C' | 'D' = 'D';
  let predicateLabel = 'Perlu Bimbingan';

  if (average >= 90) {
    predicate = 'A';
    predicateLabel = 'Sangat Baik';
  } else if (average >= 80) {
    predicate = 'B';
    predicateLabel = 'Baik';
  } else if (average >= 70) {
    predicate = 'C';
    predicateLabel = 'Cukup';
  }

  return {
    average,
    predicate,
    predicateLabel,
    tuntas: average >= kktp,
  };
}

export interface AttendanceStats {
  totalRecords: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  attendanceRate: number;
}

export function calculateAttendanceStats(records: StudentAttendanceRow[]): AttendanceStats {
  const counts: Record<AttendanceCode, number> = { H: 0, S: 0, I: 0, A: 0 };
  for (const row of records) {
    if (row.status in counts) {
      counts[row.status]++;
    }
  }
  const totalRecords = records.length;
  const attendanceRate =
    totalRecords > 0 ? Math.round((counts.H / totalRecords) * 1000) / 10 : 100;

  return {
    totalRecords,
    hadir: counts.H,
    sakit: counts.S,
    izin: counts.I,
    alpa: counts.A,
    attendanceRate,
  };
}

export function calculateDashboardMetrics(params: {
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
  documentsCount: number;
  quizzesCount: number;
  classes: SchoolClass[];
  referenceYearMonth?: string;
}) {
  const { journals, attendance, documentsCount, quizzesCount, classes, referenceYearMonth } = params;

  const targetMonth =
    referenceYearMonth ??
    (journals[0]?.date ? journals[0].date.slice(0, 7) : new Date().toISOString().slice(0, 7));

  const monthlyJournals = journals.filter((j) => j.date.startsWith(targetMonth));
  const totalJpThisMonth = (monthlyJournals.length > 0 ? monthlyJournals : journals).reduce(
    (sum, j) => sum + (Number(j.jpCount) || 2),
    0
  );

  const attendanceStats = calculateAttendanceStats(attendance);

  const totalTargetMeetings = classes.reduce((sum, c) => sum + (c.targetMeetings || 16), 0) || 16;
  const completionRate = Math.min(
    100,
    Math.round((journals.length / totalTargetMeetings) * 100)
  );

  return {
    totalJpThisMonth,
    totalJournals: journals.length,
    attendanceRate: attendanceStats.attendanceRate,
    totalAiDocs: documentsCount + quizzesCount,
    completionRate,
    kbmStatus: completionRate >= 75 ? 'On Track' : completionRate >= 40 ? 'Berjalan' : 'Tahap Awal',
  };
}

export interface AttendanceTrendPoint {
  label: string;
  date: string;
  rate: number;
  hadir: number;
  total: number;
}

export function buildAttendanceTrend(
  journals: TeachingJournal[],
  attendance: StudentAttendanceRow[]
): AttendanceTrendPoint[] {
  const sorted = [...journals].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((journal, idx) => {
    const rows = attendance.filter((a) => a.journalId === journal.id);
    const hadir = rows.filter((r) => r.status === 'H').length;
    const total = rows.length;
    const rate = total > 0 ? Math.round((hadir / total) * 100) : 100;
    const shortDate = journal.date.slice(5);
    return {
      label: `P${idx + 1} (${shortDate})`,
      date: journal.date,
      rate,
      hadir,
      total,
    };
  });
}

export function parseLessonHoursToJp(lessonHours: string): number {
  const clean = lessonHours.trim();
  const rangeMatch = clean.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (end >= start && end - start <= 10) {
      return end - start + 1;
    }
  }
  const singleMatch = clean.match(/^(\d+)$/);
  if (singleMatch) {
    return 1;
  }
  return 2;
}

/**
 * Deteksi Dini Kesulitan Belajar:
 * Mendeteksi siswa yang mengalami penurunan nilai pada dua materi/penilaian berturut-turut
 * (nilai[n-2] > nilai[n-1] > nilai[n]).
 */
export function detectLearningDifficulties(
  students: Student[],
  scoreHistory: StudentScorePoint[]
): LearningDifficultyAlert[] {
  const alerts: LearningDifficultyAlert[] = [];

  for (const student of students) {
    const points = scoreHistory
      .filter((p) => p.studentId === student.id)
      .sort((a, b) => {
        const dateCmp = a.assessmentDate.localeCompare(b.assessmentDate);
        return dateCmp !== 0 ? dateCmp : a.id - b.id;
      });

    if (points.length < 3) continue;

    const lastThree = points.slice(-3);
    const [p1, p2, p3] = lastThree;
    if (p2.score < p1.score && p3.score < p2.score) {
      alerts.push({
        studentId: student.id,
        studentName: student.fullName,
        nis: student.nis,
        classId: student.classId,
        recentPoints: lastThree,
        totalDrop: p1.score - p3.score,
        latestScore: p3.score,
      });
    }
  }

  return alerts.sort((a, b) => b.totalDrop - a.totalDrop);
}

export function summarizeAnecdotalByStudent(notes: AnecdotalNote[]) {
  const summary: Record<number, { positif: number; perhatian: number; latestNote?: AnecdotalNote }> = {};
  const sorted = [...notes].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  for (const note of sorted) {
    if (!summary[note.studentId]) {
      summary[note.studentId] = { positif: 0, perhatian: 0, latestNote: note };
    }
    if (note.sentiment === 'perhatian') {
      summary[note.studentId].perhatian += 1;
    } else {
      summary[note.studentId].positif += 1;
    }
  }

  return summary;
}

export function filterMonthlyJournals(journals: TeachingJournal[], yearMonth: string): TeachingJournal[] {
  if (!yearMonth) return journals;
  return [...journals]
    .filter((j) => j.date.startsWith(yearMonth))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export interface AttendanceFilterParams {
  classId?: number;
  dateFrom?: string;
  dateTo?: string;
  month?: string;
  status?: AttendanceCode | 'ALL';
  searchQuery?: string;
}

export function filterAttendanceRecords(
  records: StudentAttendanceRow[],
  students: Student[],
  filters: AttendanceFilterParams
): StudentAttendanceRow[] {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const query = (filters.searchQuery || '').trim().toLowerCase();

  return records.filter((row) => {
    if (filters.classId && row.classId !== filters.classId) return false;
    if (filters.month && !row.date.startsWith(filters.month)) return false;
    if (filters.dateFrom && row.date < filters.dateFrom) return false;
    if (filters.dateTo && row.date > filters.dateTo) return false;
    if (filters.status && filters.status !== 'ALL' && row.status !== filters.status) return false;

    if (query) {
      const st = studentMap.get(row.studentId);
      const matchName = st?.fullName.toLowerCase().includes(query);
      const matchNis = st?.nis.toLowerCase().includes(query);
      if (!matchName && !matchNis) return false;
    }

    return true;
  });
}

export function buildDefaultSemesterEvaluation(params: {
  student: Student;
  grade: StudentGrade;
  assessments: AssessmentColumnConfig[];
  tpList: string[];
  kktp: number;
  attendanceRows: StudentAttendanceRow[];
  anecdotalNotes: AnecdotalNote[];
  difficultyAlert?: LearningDifficultyAlert;
}): { perluDitingkatkan: string; evaluasi: string; refleksi: string } {
  const {
    student,
    grade,
    assessments,
    tpList,
    kktp,
    attendanceRows,
    anecdotalNotes,
    difficultyAlert,
  } = params;

  const summary = calculateDynamicGradeSummary(grade, assessments, kktp);
  const tpGroups = groupAssessmentsByTp(assessments, tpList);
  const tpAverages = tpGroups.map((grp) => ({
    tpIndex: grp.tpIndex,
    tpTitle: grp.tpTitle,
    avg: calculateTpAverage(grade, grp.columns),
  }));

  const sortedByLowest = [...tpAverages].sort((a, b) => a.avg - b.avg);
  const sortedByHighest = [...tpAverages].sort((a, b) => b.avg - a.avg);
  const lowestTp = sortedByLowest[0];
  const highestTp = sortedByHighest[0];

  const attStats = calculateAttendanceStats(attendanceRows);
  const studentNotes = anecdotalNotes.filter((n) => n.studentId === student.id);
  const attentionNotes = studentNotes.filter((n) => n.sentiment === 'perhatian');
  const positiveNotes = studentNotes.filter((n) => n.sentiment === 'positif');

  // 1. Yang perlu ditingkatkan
  const improveParts: string[] = [];
  if (lowestTp && lowestTp.avg < kktp) {
    improveParts.push(
      `Penguasaan pada TP ${lowestTp.tpIndex} (${lowestTp.tpTitle}) masih berada di bawah KKTP (${lowestTp.avg.toFixed(1)} dari batas ${kktp}) sehingga perlu latihan penguatan konsep terarah.`
    );
  } else if (lowestTp) {
    improveParts.push(
      `Ketelitian dan pendalaman analisis pada TP ${lowestTp.tpIndex} (${lowestTp.tpTitle}, rerata ${lowestTp.avg.toFixed(1)}) masih dapat ditingkatkan agar lebih konsisten.`
    );
  }
  if (difficultyAlert) {
    improveParts.push(
      `Terdapat tren penurunan skor berturut-turut (${difficultyAlert.recentPoints.map((p) => p.score).join(' → ')}) yang memerlukan pendampingan belajar berkala.`
    );
  }
  if (attStats.alpa > 0 || attStats.attendanceRate < 85) {
    improveParts.push(
      `Kedisiplinan kehadiran perlu dijaga (tingkat hadir ${attStats.attendanceRate}%, alpa ${attStats.alpa} kali).`
    );
  }
  if (attentionNotes.length > 0) {
    improveParts.push(`Perhatian khusus: ${attentionNotes[0].note}`);
  }
  const perluDitingkatkan = improveParts.join(' ');

  // 2. Evaluasi 1 Semester
  const evalParts: string[] = [
    `Selama 1 semester, ${student.fullName} mencapai nilai akhir ${summary.average.toFixed(1)} (Predikat ${summary.predicate} — ${summary.predicateLabel}, status ${summary.tuntas ? 'Tuntas KKTP' : 'Belum Tuntas KKTP'}).`,
  ];
  if (highestTp) {
    evalParts.push(
      `Capaian terbaik terlihat pada TP ${highestTp.tpIndex} (${highestTp.tpTitle}) dengan rerata ${highestTp.avg.toFixed(1)}.`
    );
  }
  evalParts.push(
    `Kehadiran tercatat ${attStats.hadir} hadir, ${attStats.sakit} sakit, ${attStats.izin} izin, dan ${attStats.alpa} alpa (${attStats.attendanceRate}%).`
  );
  if (positiveNotes.length > 0) {
    evalParts.push(`Catatan sikap positif: ${positiveNotes[0].note}`);
  }
  const evaluasi = evalParts.join(' ');

  // 3. Refleksi
  const refleksi = summary.tuntas
    ? `Pembelajaran selama satu semester berjalan baik; siswa disarankan melanjutkan pengayaan berbasis proyek dan latihan HOTS pada materi lanjutan sambil mempertahankan ritme belajar yang konsisten.`
    : `Diperlukan pembelajaran berdiferensiasi melalui bimbingan kelompok kecil, remedial terstruktur pada TP dengan skor rendah, serta komunikasi berkala dengan orang tua untuk memantau progres belajar di rumah.`;

  return { perluDitingkatkan, evaluasi, refleksi };
}

