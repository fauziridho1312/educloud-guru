import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttendanceTrend,
  calculateAttendanceStats,
  calculateDashboardMetrics,
  calculateGradeSummary,
  clampScore,
  detectLearningDifficulties,
  filterMonthlyJournals,
  parseLessonHoursToJp,
  summarizeAnecdotalByStudent,
} from './calculations';

test('clampScore clamps scores between 0 and 100', () => {
  assert.equal(clampScore(120), 100);
  assert.equal(clampScore(-10), 0);
  assert.equal(clampScore(84.6), 85);
  assert.equal(clampScore(Number.NaN), 0);
});

test('calculateGradeSummary computes average, predicate, and KKTP status', () => {
  const high = calculateGradeSummary({ tugas: 92, formatif: 90, sumatifLm: 88, sumatifAs: 94 });
  assert.equal(high.average, 91);
  assert.equal(high.predicate, 'A');
  assert.equal(high.predicateLabel, 'Sangat Baik');
  assert.equal(high.tuntas, true);

  const mid = calculateGradeSummary({ tugas: 80, formatif: 82, sumatifLm: 78, sumatifAs: 80 });
  assert.equal(mid.average, 80);
  assert.equal(mid.predicate, 'B');
  assert.equal(mid.tuntas, true);

  const low = calculateGradeSummary({ tugas: 65, formatif: 60, sumatifLm: 70, sumatifAs: 65 });
  assert.equal(low.average, 65);
  assert.equal(low.predicate, 'D');
  assert.equal(low.tuntas, false);
});

test('calculateAttendanceStats computes counts and percentage accurately', () => {
  const stats = calculateAttendanceStats([
    { journalId: 1, studentId: 1, classId: 1, date: '2026-11-18', status: 'H' },
    { journalId: 1, studentId: 2, classId: 1, date: '2026-11-18', status: 'H' },
    { journalId: 1, studentId: 3, classId: 1, date: '2026-11-18', status: 'S' },
    { journalId: 1, studentId: 4, classId: 1, date: '2026-11-18', status: 'H' },
  ]);
  assert.equal(stats.totalRecords, 4);
  assert.equal(stats.hadir, 3);
  assert.equal(stats.sakit, 1);
  assert.equal(stats.attendanceRate, 75);
});

test('calculateDashboardMetrics aggregates JP, AI docs, and completion rate', () => {
  const metrics = calculateDashboardMetrics({
    journals: [
      {
        id: 1,
        classId: 1,
        date: '2026-11-18',
        lessonHours: '1-2',
        jpCount: 2,
        topic: 'Ekosistem',
        activities: 'Diskusi',
        reflection: 'Lancar',
        photoUrl: '',
      },
      {
        id: 2,
        classId: 1,
        date: '2026-11-20',
        lessonHours: '3-5',
        jpCount: 3,
        topic: 'Rantai Makanan',
        activities: 'Praktikum',
        reflection: 'Aktif',
        photoUrl: '',
      },
    ],
    attendance: [
      { journalId: 1, studentId: 1, classId: 1, date: '2026-11-18', status: 'H' },
      { journalId: 2, studentId: 1, classId: 1, date: '2026-11-20', status: 'H' },
    ],
    documentsCount: 2,
    quizzesCount: 1,
    classes: [{ id: 1, name: 'X Merdeka 1', fase: 'Fase E', academicYear: '2026/2027', subject: 'Biologi', targetMeetings: 10 }],
    referenceYearMonth: '2026-11',
  });

  assert.equal(metrics.totalJpThisMonth, 5);
  assert.equal(metrics.totalAiDocs, 3);
  assert.equal(metrics.attendanceRate, 100);
  assert.equal(metrics.completionRate, 20);
});

test('buildAttendanceTrend returns chronological meeting points', () => {
  const trend = buildAttendanceTrend(
    [
      { id: 2, classId: 1, date: '2026-11-20', lessonHours: '1-2', jpCount: 2, topic: 'B', activities: '', reflection: '', photoUrl: '' },
      { id: 1, classId: 1, date: '2026-11-18', lessonHours: '1-2', jpCount: 2, topic: 'A', activities: '', reflection: '', photoUrl: '' },
    ],
    [
      { journalId: 1, studentId: 1, classId: 1, date: '2026-11-18', status: 'H' },
      { journalId: 1, studentId: 2, classId: 1, date: '2026-11-18', status: 'A' },
      { journalId: 2, studentId: 1, classId: 1, date: '2026-11-20', status: 'H' },
    ]
  );
  assert.equal(trend.length, 2);
  assert.equal(trend[0].date, '2026-11-18');
  assert.equal(trend[0].rate, 50);
  assert.equal(trend[1].date, '2026-11-20');
  assert.equal(trend[1].rate, 100);
});

test('parseLessonHoursToJp parses lesson hour ranges properly', () => {
  assert.equal(parseLessonHoursToJp('1-2'), 2);
  assert.equal(parseLessonHoursToJp('3-5'), 3);
  assert.equal(parseLessonHoursToJp('4'), 1);
  assert.equal(parseLessonHoursToJp('invalid'), 2);
});

test('detectLearningDifficulties flags only consecutive 2-material score drops', () => {
  const students = [
    { id: 1, classId: 1, nis: '001', fullName: 'Dimas', gender: 'L' as const },
    { id: 2, classId: 1, nis: '002', fullName: 'Alya', gender: 'P' as const },
    { id: 3, classId: 1, nis: '003', fullName: 'Bagas', gender: 'L' as const },
  ];
  const history = [
    // Dimas: 85 -> 76 -> 68 (two consecutive drops -> FLAGGED)
    { id: 1, classId: 1, studentId: 1, materialTitle: 'M1', assessmentDate: '2026-10-01', score: 85 },
    { id: 2, classId: 1, studentId: 1, materialTitle: 'M2', assessmentDate: '2026-10-15', score: 76 },
    { id: 3, classId: 1, studentId: 1, materialTitle: 'M3', assessmentDate: '2026-11-01', score: 68 },
    // Alya: 85 -> 80 -> 88 (recovered -> NOT FLAGGED)
    { id: 4, classId: 1, studentId: 2, materialTitle: 'M1', assessmentDate: '2026-10-01', score: 85 },
    { id: 5, classId: 1, studentId: 2, materialTitle: 'M2', assessmentDate: '2026-10-15', score: 80 },
    { id: 6, classId: 1, studentId: 2, materialTitle: 'M3', assessmentDate: '2026-11-01', score: 88 },
    // Bagas: only 2 points
    { id: 7, classId: 1, studentId: 3, materialTitle: 'M1', assessmentDate: '2026-10-01', score: 80 },
    { id: 8, classId: 1, studentId: 3, materialTitle: 'M2', assessmentDate: '2026-10-15', score: 70 },
  ];

  const alerts = detectLearningDifficulties(students, history);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].studentId, 1);
  assert.equal(alerts[0].totalDrop, 17);
  assert.equal(alerts[0].latestScore, 68);
});

test('summarizeAnecdotalByStudent and filterMonthlyJournals return expected aggregates', () => {
  const summary = summarizeAnecdotalByStudent([
    { id: 1, classId: 1, studentId: 5, date: '2026-11-18', category: 'Aktif', sentiment: 'positif', note: 'Aktif bertanya' },
    { id: 2, classId: 1, studentId: 5, date: '2026-11-20', category: 'Pendampingan', sentiment: 'perhatian', note: 'Perlu bimbingan' },
  ]);
  assert.equal(summary[5].positif, 1);
  assert.equal(summary[5].perhatian, 1);
  assert.equal(summary[5].latestNote?.id, 2);

  const monthly = filterMonthlyJournals(
    [
      { id: 1, classId: 1, date: '2026-10-28', lessonHours: '1-2', jpCount: 2, topic: 'Okt', activities: '', reflection: '', photoUrl: '' },
      { id: 2, classId: 1, date: '2026-11-18', lessonHours: '1-2', jpCount: 2, topic: 'Nov', activities: '', reflection: '', photoUrl: '' },
    ],
    '2026-11'
  );
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].topic, 'Nov');
});

test('buildAssessmentsFromCounts and calculateDynamicGradeSummary compute National Assessment averages', async () => {
  const { buildAssessmentsFromCounts, calculateDynamicGradeSummary } = await import('./calculations');

  const assessments = buildAssessmentsFromCounts({
    Formatif: 2,
    'Sumatif LM': 1,
    'Sumatif AS': 1,
    'AKM Literasi': 1,
    'AKM Numerasi': 0,
    'Survei Karakter': 0,
  });

  assert.equal(assessments.length, 5);
  assert.equal(assessments[0].key, 'formatif_1');
  assert.equal(assessments[1].key, 'formatif_2');
  assert.equal(assessments[4].label, 'AKM Literasi');

  const summary = calculateDynamicGradeSummary(
    {
      classId: 1,
      studentId: 1,
      subject: 'Biologi',
      tugas: 80,
      formatif: 80,
      sumatifLm: 80,
      sumatifAs: 80,
      scoresJson: {
        formatif_1: 80,
        formatif_2: 90,
        sumatif_lm_1: 85,
        sumatif_as_1: 95,
        akm_literasi_1: 100,
      },
    },
    assessments,
    75
  );

  assert.equal(summary.average, 90);
  assert.equal(summary.predicate, 'A');
  assert.equal(summary.tuntas, true);
});

test('buildAssessmentsPerTp, groupAssessmentsByTp, and calculateTpAverage organize assessments by Tujuan Pembelajaran', async () => {
  const { buildAssessmentsPerTp, calculateTpAverage, groupAssessmentsByTp } = await import('./calculations');

  const tpList = ['TP 1: Ekosistem', 'TP 2: Perubahan Iklim'];
  const assessments = buildAssessmentsPerTp(tpList, [
    { Formatif: 1, 'Sumatif LM': 1, 'Sumatif AS': 0, 'AKM Literasi': 0, 'AKM Numerasi': 0, 'Survei Karakter': 0 },
    { Formatif: 1, 'Sumatif LM': 0, 'Sumatif AS': 1, 'AKM Literasi': 1, 'AKM Numerasi': 0, 'Survei Karakter': 0 },
  ]);

  assert.equal(assessments.length, 5);
  assert.equal(assessments[0].tpIndex, 1);
  assert.equal(assessments[0].label, 'TP 1 · Formatif 1');
  assert.equal(assessments[4].tpIndex, 2);
  assert.equal(assessments[4].label, 'TP 2 · AKM Literasi');

  const groups = groupAssessmentsByTp(assessments, tpList);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].columns.length, 2);
  assert.equal(groups[1].columns.length, 3);

  const tp1Avg = calculateTpAverage(
    {
      classId: 1,
      studentId: 1,
      subject: 'Biologi',
      tugas: 0,
      formatif: 0,
      sumatifLm: 0,
      sumatifAs: 0,
      scoresJson: {
        tp1_formatif_1: 80,
        tp1_sumatif_lm_1: 90,
      },
    },
    groups[0].columns
  );
  assert.equal(tp1Avg, 85);
});

test('filterAttendanceRecords and buildDefaultSemesterEvaluation compute filtered attendance and 1-semester summaries', async () => {
  const { buildDefaultSemesterEvaluation, buildAssessmentsPerTp, filterAttendanceRecords } = await import('./calculations');

  const students = [
    { id: 1, classId: 1, nis: '2026001', fullName: 'Aditya Pratama', gender: 'L' as const },
    { id: 2, classId: 1, nis: '2026002', fullName: 'Irfan Hakim', gender: 'L' as const },
  ];
  const attendance = [
    { journalId: 1, studentId: 1, classId: 1, date: '2026-10-10', status: 'H' as const },
    { journalId: 2, studentId: 1, classId: 1, date: '2026-11-18', status: 'S' as const },
    { journalId: 1, studentId: 2, classId: 1, date: '2026-10-10', status: 'A' as const },
    { journalId: 2, studentId: 2, classId: 1, date: '2026-11-18', status: 'H' as const },
  ];

  const onlyNov = filterAttendanceRecords(attendance, students, { month: '2026-11' });
  assert.equal(onlyNov.length, 2);

  const onlyAlpaIrfan = filterAttendanceRecords(attendance, students, {
    status: 'A',
    searchQuery: 'Irfan',
  });
  assert.equal(onlyAlpaIrfan.length, 1);
  assert.equal(onlyAlpaIrfan[0].studentId, 2);

  const assessments = buildAssessmentsPerTp(['TP 1: Keanekaragaman', 'TP 2: Ekosistem'], [
    { Formatif: 1, 'Sumatif LM': 0, 'Sumatif AS': 0, 'AKM Literasi': 0, 'AKM Numerasi': 0, 'Survei Karakter': 0 },
    { Formatif: 1, 'Sumatif LM': 0, 'Sumatif AS': 0, 'AKM Literasi': 0, 'AKM Numerasi': 0, 'Survei Karakter': 0 },
  ]);

  const evalSummary = buildDefaultSemesterEvaluation({
    student: students[1],
    grade: {
      classId: 1,
      studentId: 2,
      subject: 'Biologi',
      tugas: 0,
      formatif: 0,
      sumatifLm: 0,
      sumatifAs: 0,
      scoresJson: { tp1_formatif_1: 82, tp2_formatif_1: 64 },
    },
    assessments,
    tpList: ['TP 1: Keanekaragaman', 'TP 2: Ekosistem'],
    kktp: 75,
    attendanceRows: attendance.filter((a) => a.studentId === 2),
    anecdotalNotes: [],
  });

  assert.ok(evalSummary.perluDitingkatkan.includes('TP 2'));
  assert.ok(evalSummary.evaluasi.includes('Irfan Hakim'));
  assert.ok(evalSummary.refleksi.length > 20);
});



