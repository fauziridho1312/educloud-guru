import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  calculateDynamicGradeSummary,
  calculateGradeSummary,
  calculateTpAverage,
  getAssessmentScore,
  groupAssessmentsByTp,
} from './calculations';
import type {
  GradebookConfig,
  QuizPackageData,
  SchoolClass,
  Student,
  StudentAttendanceRow,
  StudentGrade,
  TeachingJournal,
} from '../types/edu';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportAttendanceExcel(params: {
  schoolName: string;
  teacherName: string;
  schoolClass?: SchoolClass;
  students: Student[];
  attendance: StudentAttendanceRow[];
}) {
  const { schoolName, teacherName, schoolClass, students, attendance } = params;
  const headerRows = [
    ['REKAPITULASI PRESENSI SISWA - KURIKULUM MERDEKA'],
    [`Satuan Pendidikan: ${schoolName || '-'}`],
    [`Guru Pengampu: ${teacherName || '-'}`],
    [`Kelas / Fase: ${schoolClass ? `${schoolClass.name} (${schoolClass.fase})` : 'Semua Kelas'}`],
    [`Dicetak pada: ${new Date().toLocaleDateString('id-ID')}`],
    [],
    ['No', 'NIS', 'Nama Lengkap Siswa', 'L/P', 'Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)', 'Persentase (%)'],
  ];

  const dataRows = students.map((student, index) => {
    const rows = attendance.filter((a) => a.studentId === student.id);
    const h = rows.filter((r) => r.status === 'H').length;
    const s = rows.filter((r) => r.status === 'S').length;
    const i = rows.filter((r) => r.status === 'I').length;
    const a = rows.filter((r) => r.status === 'A').length;
    const total = rows.length;
    const pct = total > 0 ? Math.round((h / total) * 1000) / 10 : 100;
    return [index + 1, student.nis, student.fullName, student.gender, h, s, i, a, `${pct}%`];
  });

  const ws = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows]);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 28 },
    { wch: 6 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
    { wch: 15 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Presensi');
  XLSX.writeFile(wb, `Rekap_Presensi_${(schoolClass?.name || 'Kelas').replace(/\s+/g, '_')}.xlsx`);
}

export function exportJournalsExcel(params: {
  schoolName: string;
  teacherName: string;
  classes: SchoolClass[];
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
}) {
  const { schoolName, teacherName, classes, journals, attendance } = params;
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const headerRows = [
    ['JURNAL MENGAJAR DIGITAL GURU - KURIKULUM MERDEKA'],
    [`Satuan Pendidikan: ${schoolName || '-'}`],
    [`Guru Pengampu: ${teacherName || '-'}`],
    [`Dicetak pada: ${new Date().toLocaleDateString('id-ID')}`],
    [],
    ['No', 'Tanggal', 'Kelas', 'Jam Ke', 'JP', 'Topik / Materi Pokok', 'Status Ketercapaian', 'Aktivitas KBM', 'Refleksi / Kendala', 'Hadir', 'Tidak Hadir'],
  ];

  const dataRows = journals.map((j, idx) => {
    const rows = attendance.filter((a) => a.journalId === j.id);
    const hadir = rows.filter((r) => r.status === 'H').length;
    const tidakHadir = rows.length - hadir;
    return [
      idx + 1,
      j.date,
      classMap.get(j.classId) || '-',
      j.lessonHours,
      j.jpCount,
      j.topic,
      j.masteryStatus || 'Tuntas',
      j.activities,
      j.reflection || '-',
      hadir,
      tidakHadir,
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows]);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 15 },
    { wch: 10 },
    { wch: 6 },
    { wch: 30 },
    { wch: 18 },
    { wch: 40 },
    { wch: 35 },
    { wch: 8 },
    { wch: 12 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Jurnal Mengajar');
  XLSX.writeFile(wb, `Jurnal_Mengajar_EduCloud_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function buildMonthlyJournalsHtml(params: {
  monthLabel: string;
  schoolName: string;
  teacherName: string;
  classes: SchoolClass[];
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
}): string {
  const classMap = new Map(params.classes.map((c) => [c.id, c.name]));
  const totalJp = params.journals.reduce((acc, j) => acc + (j.jpCount || 2), 0);
  const tuntasCount = params.journals.filter((j) => (j.masteryStatus || 'Tuntas') === 'Tuntas').length;

  const rowsHtml = params.journals
    .map((j, idx) => {
      const att = params.attendance.filter((a) => a.journalId === j.id);
      const h = att.filter((r) => r.status === 'H').length;
      return `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(j.date)}</td>
        <td>${escapeHtml(classMap.get(j.classId) || '-')} (Jam ${escapeHtml(j.lessonHours)})</td>
        <td>${escapeHtml(j.topic)}</td>
        <td>${escapeHtml(j.masteryStatus || 'Tuntas')}</td>
        <td>${h}/${att.length || '-'} Hadir</td>
        <td>${escapeHtml(j.reflection || j.activities)}</td>
      </tr>`;
    })
    .join('');

  return `<h1>LAPORAN JURNAL MENGAJAR BULANAN</h1>
<p><strong>Satuan Pendidikan:</strong> ${escapeHtml(params.schoolName)} · <strong>Guru Pengampu:</strong> ${escapeHtml(params.teacherName)} · <strong>Periode:</strong> ${escapeHtml(params.monthLabel)}</p>
<p><strong>Ringkasan:</strong> ${params.journals.length} Pertemuan · ${totalJp} JP · ${tuntasCount} Tuntas / ${params.journals.length - tuntasCount} Perlu Remedial</p>
<table>
  <thead><tr><th>No</th><th>Tanggal</th><th>Kelas &amp; Jam</th><th>Materi Pokok</th><th>Ketercapaian</th><th>Presensi</th><th>Aktivitas / Refleksi</th></tr></thead>
  <tbody>${rowsHtml}</tbody>
</table>`;
}

export function exportMonthlyJournalsPdf(params: {
  monthLabel: string;
  schoolName: string;
  teacherName: string;
  classes: SchoolClass[];
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
}) {
  const html = buildMonthlyJournalsHtml(params);
  exportHtmlDocumentToPdf({
    title: `Laporan Jurnal Bulanan - ${params.monthLabel}`,
    metaLine: `${params.schoolName} · ${params.teacherName}`,
    html,
  });
}

export async function exportMonthlyJournalsDocx(params: {
  monthLabel: string;
  schoolName: string;
  teacherName: string;
  classes: SchoolClass[];
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
}) {
  const html = buildMonthlyJournalsHtml(params);
  await exportHtmlDocumentToDocx({
    title: `Laporan Jurnal Bulanan - ${params.monthLabel}`,
    metaLine: `${params.schoolName} · ${params.teacherName}`,
    html,
  });
}

export function exportGradesExcel(params: {
  schoolName: string;
  teacherName: string;
  schoolClass?: SchoolClass;
  subject: string;
  students: Student[];
  grades: StudentGrade[];
  config?: GradebookConfig;
}) {
  const { schoolName, teacherName, schoolClass, subject, students, grades, config } = params;
  const gradeMap = new Map(grades.map((g) => [g.studentId, g]));
  const assessments = config?.assessments?.length ? config.assessments : null;
  const kktp = config?.kktp ?? 75;

  const assessmentHeaders = assessments
    ? assessments.map((a) => a.label)
    : ['Tugas', 'Formatif', 'Sumatif LM', 'Sumatif AS'];

  const headerRows = [
    ['DAFTAR NILAI HASIL BELAJAR SISWA - KURIKULUM MERDEKA'],
    [`Satuan Pendidikan: ${schoolName || '-'}`],
    [`Guru Pengampu: ${teacherName || '-'}`],
    [`Mata Pelajaran: ${subject || '-'} | Kelas: ${schoolClass?.name || '-'}`],
    [`KKTP: ${kktp} | Dicetak pada: ${new Date().toLocaleDateString('id-ID')}`],
    ...(config?.capaianPembelajaran
      ? [[`Capaian Pembelajaran (CP): ${config.capaianPembelajaran}`]]
      : []),
    ...(config?.tujuanPembelajaran?.length
      ? [[`Tujuan Pembelajaran (TP): ${config.tujuanPembelajaran.join(' | ')}`]]
      : []),
    [],
    ['No', 'NIS', 'Nama Siswa', ...assessmentHeaders, 'Rata-Rata', 'Predikat', 'Keterangan'],
  ];

  const dataRows = students.map((student, idx) => {
    const g = gradeMap.get(student.id) ?? {
      classId: student.classId,
      studentId: student.id,
      subject,
      tugas: 0,
      formatif: 0,
      sumatifLm: 0,
      sumatifAs: 0,
      scoresJson: {},
    };
    const summary = assessments
      ? calculateDynamicGradeSummary(g, assessments, kktp)
      : calculateGradeSummary(g, kktp);
    const scoreCols = assessments
      ? assessments.map((col, cIdx) => getAssessmentScore(g, col, cIdx))
      : [g.tugas, g.formatif, g.sumatifLm, g.sumatifAs];

    return [
      idx + 1,
      student.nis,
      student.fullName,
      ...scoreCols,
      summary.average,
      summary.predicate,
      summary.tuntas ? `Tuntas (${summary.predicateLabel})` : 'Perlu Pendampingan',
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows]);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 28 },
    ...assessmentHeaders.map(() => ({ wch: 14 })),
    { wch: 12 },
    { wch: 10 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai');
  XLSX.writeFile(wb, `Rekap_Nilai_${(schoolClass?.name || 'Kelas').replace(/\s+/g, '_')}.xlsx`);
}

export function exportGradebookFullPdf(params: {
  schoolName: string;
  teacherName: string;
  nipNuptk?: string;
  schoolClass?: SchoolClass;
  subject: string;
  students: Student[];
  grades: StudentGrade[];
  config: GradebookConfig;
}) {
  const { schoolName, teacherName, nipNuptk, schoolClass, subject, students, grades, config } = params;
  const gradeMap = new Map(grades.map((g) => [g.studentId, g]));
  const assessments = config.assessments;
  const tpGroups = groupAssessmentsByTp(assessments, config.tujuanPembelajaran);

  const tpListHtml =
    config.tujuanPembelajaran.length > 0
      ? `<h2>Tujuan Pembelajaran (TP)</h2><ul>${config.tujuanPembelajaran
          .map((tp, idx) => `<li><strong>TP ${idx + 1}:</strong> ${escapeHtml(tp)}</li>`)
          .join('')}</ul>`
      : '';

  const tpSummaryHeaders = tpGroups.map((grp) => `<th>Rerata TP ${grp.tpIndex}</th>`).join('');
  const assessmentHeaders = assessments.map((col) => `<th>${escapeHtml(col.label)}</th>`).join('');

  const rowsHtml = students
    .map((student, idx) => {
      const g = gradeMap.get(student.id) ?? {
        classId: student.classId,
        studentId: student.id,
        subject,
        tugas: 0,
        formatif: 0,
        sumatifLm: 0,
        sumatifAs: 0,
        scoresJson: {},
      };
      const summary = calculateDynamicGradeSummary(g, assessments, config.kktp);
      const assessmentCells = assessments
        .map((col, cIdx) => `<td>${getAssessmentScore(g, col, cIdx)}</td>`)
        .join('');
      const tpAvgCells = tpGroups
        .map((grp) => `<td><strong>${calculateTpAverage(g, grp.columns).toFixed(1)}</strong></td>`)
        .join('');
      return `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(student.nis)}</td>
        <td>${escapeHtml(student.fullName)}</td>
        ${assessmentCells}
        ${tpAvgCells}
        <td><strong>${summary.average.toFixed(1)}</strong></td>
        <td>${summary.predicate}</td>
        <td>${summary.tuntas ? 'Tuntas' : 'Perlu Pendampingan'}</td>
      </tr>`;
    })
    .join('');

  const html = `<h1>PREVIEW LENGKAP BUKU NILAI KURIKULUM MERDEKA</h1>
<p><strong>Satuan Pendidikan:</strong> ${escapeHtml(schoolName)} · <strong>Guru:</strong> ${escapeHtml(teacherName)}${nipNuptk ? ` (NIP/NUPTK: ${escapeHtml(nipNuptk)})` : ''}</p>
<p><strong>Kelas / Fase:</strong> ${escapeHtml(schoolClass?.name || '-')} (${escapeHtml(schoolClass?.fase || '-')}) · <strong>Mapel:</strong> ${escapeHtml(subject)} · <strong>KKTP:</strong> ${config.kktp}</p>
${config.capaianPembelajaran ? `<p><strong>Capaian Pembelajaran (CP):</strong> ${escapeHtml(config.capaianPembelajaran)}</p>` : ''}
${tpListHtml}
<h2>Rekapitulasi Hasil Asesmen Siswa</h2>
<table>
  <thead>
    <tr>
      <th>No</th><th>NIS</th><th>Nama Siswa</th>${assessmentHeaders}${tpSummaryHeaders}<th>Nilai Akhir</th><th>Predikat</th><th>Keterangan</th>
    </tr>
  </thead>
  <tbody>${rowsHtml}</tbody>
</table>`;

  exportHtmlDocumentToPdf({
    title: `Buku Nilai Lengkap - ${schoolClass?.name || 'Kelas'} (${subject})`,
    metaLine: `${schoolName} · ${teacherName}`,
    html,
  });
}

export async function exportReportNarrativesDocx(params: {
  schoolName: string;
  teacherName: string;
  className: string;
  subject: string;
  entries: Array<{
    nis: string;
    studentName: string;
    average: number;
    predicate: string;
    narrative: string;
    guidanceNote?: string;
  }>;
}) {
  const rowsHtml = params.entries
    .map(
      (e, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(e.nis)}<br/>${escapeHtml(e.studentName)}</td>
        <td>${e.average.toFixed(1)} (${escapeHtml(e.predicate)})</td>
        <td>${escapeHtml(e.narrative)}${e.guidanceNote ? ` Tindak lanjut: ${escapeHtml(e.guidanceNote)}` : ''}</td>
      </tr>`
    )
    .join('');

  const html = `<h1>DESKRIPSI CAPAIAN KOMPETENSI RAPOR KURIKULUM MERDEKA</h1>
<p><strong>Satuan Pendidikan:</strong> ${escapeHtml(params.schoolName)} · <strong>Kelas:</strong> ${escapeHtml(params.className)} · <strong>Mata Pelajaran:</strong> ${escapeHtml(params.subject)}</p>
<table>
  <thead><tr><th>No</th><th>Identitas Siswa</th><th>Nilai Akhir</th><th>Deskripsi Capaian Kompetensi</th></tr></thead>
  <tbody>${rowsHtml}</tbody>
</table>`;

  await exportHtmlDocumentToDocx({
    title: `Deskripsi Rapor ${params.className} - ${params.subject}`,
    metaLine: `${params.schoolName} · ${params.teacherName}`,
    html,
  });
}

function buildSemesterEvaluationHtml(params: {
  schoolName: string;
  teacherName: string;
  className: string;
  fase: string;
  subject: string;
  capaianPembelajaran?: string;
  entries: Array<{
    nis: string;
    studentName: string;
    average: number;
    predicate: string;
    attendanceRate: number;
    perluDitingkatkan: string;
    evaluasi: string;
    refleksi: string;
  }>;
}): string {
  const rowsHtml = params.entries
    .map(
      (e, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(e.nis)}<br/>${escapeHtml(e.studentName)}</td>
        <td>${e.average.toFixed(1)} (${escapeHtml(e.predicate)})<br/>Hadir ${e.attendanceRate}%</td>
        <td>${escapeHtml(e.perluDitingkatkan)}</td>
        <td>${escapeHtml(e.evaluasi)}</td>
        <td>${escapeHtml(e.refleksi)}</td>
      </tr>`
    )
    .join('');

  return `<h1>LAPORAN DESKRIPSI CAPAIAN PEMBELAJARAN 1 SEMESTER</h1>
<p><strong>Satuan Pendidikan:</strong> ${escapeHtml(params.schoolName)} · <strong>Guru Pengampu:</strong> ${escapeHtml(params.teacherName)}</p>
<p><strong>Kelas / Fase:</strong> ${escapeHtml(params.className)} (${escapeHtml(params.fase)}) · <strong>Mata Pelajaran:</strong> ${escapeHtml(params.subject)}</p>
${params.capaianPembelajaran ? `<p><strong>Capaian Pembelajaran (CP):</strong> ${escapeHtml(params.capaianPembelajaran)}</p>` : ''}
<table>
  <thead>
    <tr>
      <th>No</th>
      <th>Identitas Siswa</th>
      <th>Nilai &amp; Hadir</th>
      <th>Yang Perlu Ditingkatkan</th>
      <th>Evaluasi 1 Semester</th>
      <th>Refleksi &amp; Tindak Lanjut</th>
    </tr>
  </thead>
  <tbody>${rowsHtml}</tbody>
</table>`;
}

export function exportSemesterEvaluationPdf(params: {
  schoolName: string;
  teacherName: string;
  className: string;
  fase: string;
  subject: string;
  capaianPembelajaran?: string;
  entries: Array<{
    nis: string;
    studentName: string;
    average: number;
    predicate: string;
    attendanceRate: number;
    perluDitingkatkan: string;
    evaluasi: string;
    refleksi: string;
  }>;
}) {
  const html = buildSemesterEvaluationHtml(params);
  exportHtmlDocumentToPdf({
    title: `Capaian 1 Semester - ${params.className} (${params.subject})`,
    metaLine: `${params.schoolName} · ${params.teacherName}`,
    html,
  });
}

export async function exportSemesterEvaluationDocx(params: {
  schoolName: string;
  teacherName: string;
  className: string;
  fase: string;
  subject: string;
  capaianPembelajaran?: string;
  entries: Array<{
    nis: string;
    studentName: string;
    average: number;
    predicate: string;
    attendanceRate: number;
    perluDitingkatkan: string;
    evaluasi: string;
    refleksi: string;
  }>;
}) {
  const html = buildSemesterEvaluationHtml(params);
  await exportHtmlDocumentToDocx({
    title: `Capaian 1 Semester - ${params.className} (${params.subject})`,
    metaLine: `${params.schoolName} · ${params.teacherName}`,
    html,
  });
}

interface ParsedBlock {
  type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'table';
  text?: string;
  rows?: string[][];
}

function parseHtmlToBlocks(html: string): ParsedBlock[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: ParsedBlock[] = [];

  const walk = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p') {
      const text = (node.textContent || '').trim();
      if (text) blocks.push({ type: tag, text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'));
      items.forEach((li, idx) => {
        const text = (li.textContent || '').trim();
        if (text) {
          blocks.push({
            type: 'li',
            text: tag === 'ol' ? `${idx + 1}. ${text}` : `• ${text}`,
          });
        }
      });
    } else if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) => (cell.textContent || '').trim())
      );
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
    } else {
      Array.from(node.children).forEach(walk);
    }
  };

  Array.from(doc.body.children).forEach(walk);
  if (blocks.length === 0) {
    const fallback = (doc.body.textContent || '').trim();
    if (fallback) blocks.push({ type: 'p', text: fallback });
  }
  return blocks;
}

export function exportHtmlDocumentToPdf(params: {
  title: string;
  metaLine: string;
  html: string;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 16;
  const maxWidth = 210 - margin * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(params.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 6 + 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaLines = doc.splitTextToSize(params.metaLine, maxWidth);
  doc.text(metaLines, margin, y);
  y += metaLines.length * 4.5 + 3;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, 210 - margin, y);
  y += 6;

  const blocks = parseHtmlToBlocks(params.html);
  for (const block of blocks) {
    if (block.type === 'h1') {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      const lines = doc.splitTextToSize(block.text || '', maxWidth);
      doc.text(lines, margin, y);
      y += lines.length * 5.8 + 3;
    } else if (block.type === 'h2') {
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(30, 41, 59);
      const lines = doc.splitTextToSize(block.text || '', maxWidth);
      doc.text(lines, margin, y);
      y += lines.length * 5.2 + 2.5;
    } else if (block.type === 'h3') {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(block.text || '', maxWidth);
      doc.text(lines, margin, y);
      y += lines.length * 4.8 + 2;
    } else if (block.type === 'p' || block.type === 'li') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      const indent = block.type === 'li' ? 4 : 0;
      const lines = doc.splitTextToSize(block.text || '', maxWidth - indent);
      ensureSpace(lines.length * 4.6 + 2);
      doc.text(lines, margin + indent, y);
      y += lines.length * 4.6 + 2.2;
    } else if (block.type === 'table' && block.rows) {
      doc.setFontSize(8.5);
      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const row = block.rows[rIdx];
        const colWidth = maxWidth / Math.max(1, row.length);
        const cellLines = row.map((c) => doc.splitTextToSize(c || '-', colWidth - 3));
        const maxLines = Math.max(...cellLines.map((l) => l.length), 1);
        const rowHeight = maxLines * 4 + 4;
        ensureSpace(rowHeight + 2);

        doc.setFont('helvetica', rIdx === 0 ? 'bold' : 'normal');
        doc.setTextColor(15, 23, 42);
        row.forEach((_, cIdx) => {
          const x = margin + cIdx * colWidth;
          doc.setDrawColor(203, 213, 225);
          if (rIdx === 0) {
            doc.setFillColor(241, 245, 249);
            doc.rect(x, y, colWidth, rowHeight, 'FD');
          } else {
            doc.rect(x, y, colWidth, rowHeight);
          }
          doc.text(cellLines[cIdx], x + 1.5, y + 4.3);
        });
        y += rowHeight;
      }
      y += 4;
    }
  }

  const safeName = params.title.toLowerCase().replace(/[^a-z0-9]+/gi, '_').slice(0, 50);
  doc.save(`${safeName || 'dokumen_ajar'}.pdf`);
}

export async function exportHtmlDocumentToDocx(params: {
  title: string;
  metaLine: string;
  html: string;
}) {
  const blocks = parseHtmlToBlocks(params.html);
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: params.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: params.metaLine, italics: true, color: '475569', size: 20 })],
      spacing: { after: 240 },
    }),
  ];

  for (const block of blocks) {
    if (block.type === 'h1') {
      children.push(
        new Paragraph({
          text: block.text || '',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 200, after: 100 },
        })
      );
    } else if (block.type === 'h2') {
      children.push(
        new Paragraph({
          text: block.text || '',
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (block.type === 'h3') {
      children.push(
        new Paragraph({
          text: block.text || '',
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 120, after: 60 },
        })
      );
    } else if (block.type === 'p' || block.type === 'li') {
      children.push(
        new Paragraph({
          text: block.text || '',
          spacing: { after: 100 },
          indent: block.type === 'li' ? { left: 360 } : undefined,
        })
      );
    } else if (block.type === 'table' && block.rows && block.rows.length > 0) {
      const table = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: block.rows.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: cell || '-',
                            bold: rIdx === 0,
                            size: 20,
                          }),
                        ],
                        alignment: AlignmentType.LEFT,
                      }),
                    ],
                  })
              ),
            })
        ),
      });
      children.push(table);
    }
  }

  const wordDoc = new Document({
    sections: [{ properties: {}, children }],
  });
  const blob = await Packer.toBlob(wordDoc);
  const safeName = params.title.toLowerCase().replace(/[^a-z0-9]+/gi, '_').slice(0, 50);
  downloadBlob(blob, `${safeName || 'dokumen_ajar'}.docx`);
}

function buildQuizHtml(quiz: QuizPackageData): string {
  const htmlParts: string[] = [
    `<h1>${escapeHtml(quiz.title)}</h1>`,
    `<p><strong>Mata Pelajaran:</strong> ${escapeHtml(quiz.subject)} · <strong>Fase / Kelas:</strong> ${escapeHtml(quiz.faseKelas)}</p>`,
    `<h2>A. Kisi-Kisi Penulisan Soal</h2>`,
    `<table><thead><tr><th>No</th><th>Kompetensi / Tujuan</th><th>Materi</th><th>Indikator Soal</th><th>Level</th><th>Bentuk</th></tr></thead><tbody>`,
    ...quiz.kisiKisi.map(
      (k) =>
        `<tr><td>${k.no}</td><td>${escapeHtml(k.kompetensiTujuan)}</td><td>${escapeHtml(k.materi)}</td><td>${escapeHtml(k.indikatorSoal)}</td><td>${escapeHtml(k.levelKognitif)}</td><td>${escapeHtml(k.bentukSoal)}</td></tr>`
    ),
    `</tbody></table>`,
    `<h2>B. Naskah Soal</h2>`,
  ];

  quiz.questions.forEach((q) => {
    htmlParts.push(`<p><strong>${q.number}. [${escapeHtml(q.cognitiveLevel)}]</strong> ${escapeHtml(q.question)}</p>`);
    if (q.options && q.options.length > 0) {
      htmlParts.push(`<ul>${q.options.map((opt) => `<li>${escapeHtml(opt)}</li>`).join('')}</ul>`);
    }
  });

  htmlParts.push(`<h2>C. Kunci Jawaban &amp; Pembahasan</h2>`);
  quiz.questions.forEach((q) => {
    htmlParts.push(
      `<p><strong>No. ${q.number}:</strong> ${escapeHtml(q.correctAnswer)} — ${escapeHtml(q.explanation)}</p>`
    );
  });

  if (quiz.rubric && quiz.rubric.length > 0) {
    htmlParts.push(`<h2>D. Rubrik Penilaian</h2>`);
    htmlParts.push(
      `<table><thead><tr><th>Kriteria Penilaian</th><th>Skor 4 (Sangat Baik)</th><th>Skor 3 (Baik)</th><th>Skor 2 (Cukup)</th><th>Skor 1 (Perlu Bimbingan)</th></tr></thead><tbody>`
    );
    quiz.rubric.forEach((r) => {
      htmlParts.push(
        `<tr><td>${escapeHtml(r.kriteria)}</td><td>${escapeHtml(r.skor4)}</td><td>${escapeHtml(r.skor3)}</td><td>${escapeHtml(r.skor2)}</td><td>${escapeHtml(r.skor1)}</td></tr>`
      );
    });
    htmlParts.push(`</tbody></table>`);
  }

  return htmlParts.join('\n');
}

export function exportQuizToPdf(quiz: QuizPackageData) {
  exportHtmlDocumentToPdf({
    title: quiz.title,
    metaLine: `${quiz.subject} · ${quiz.faseKelas} · Kurikulum Merdeka`,
    html: buildQuizHtml(quiz),
  });
}

export async function exportQuizToDocx(quiz: QuizPackageData) {
  await exportHtmlDocumentToDocx({
    title: quiz.title,
    metaLine: `${quiz.subject} · ${quiz.faseKelas} · Kurikulum Merdeka`,
    html: buildQuizHtml(quiz),
  });
}
