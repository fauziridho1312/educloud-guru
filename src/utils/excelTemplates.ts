import * as XLSX from 'xlsx';
import type { AssessmentColumnConfig, SchoolClass, Student } from '../types/edu';
import { clampScore } from './calculations';

// ---------------------------------------------------------------------------
// 1. Template & Import Kelas Baru (.xlsx)
// ---------------------------------------------------------------------------
export function downloadClassTemplateExcel() {
  const rows = [
    ['Nama Kelas', 'Fase', 'Mata Pelajaran', 'Tahun Ajaran', 'Target Pertemuan'],
    ['XI IPA 1', 'Fase F', 'Biologi', '2026/2027', 16],
    ['XI IPA 2', 'Fase F', 'Biologi', '2026/2027', 16],
  ];
  const guide = [
    ['PETUNJUK PENGISIAN TEMPLATE IMPORT KELAS'],
    ['1. Jangan mengubah nama kolom pada baris pertama sheet "Data_Kelas".'],
    ['2. Kolom Fase gunakan salah satu: Fase A, Fase B, Fase C, Fase D, Fase E, atau Fase F.'],
    ['3. Target Pertemuan diisi angka bulat jumlah tatap muka per semester (misal 16).'],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 22 }, { wch: 15 }, { wch: 18 }];
  const wsGuide = XLSX.utils.aoa_to_sheet(guide);
  wsGuide['!cols'] = [{ wch: 70 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Kelas');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
  XLSX.writeFile(wb, 'Template_Import_Kelas_EduCloud.xlsx');
}

export async function parseClassImportExcel(file: File): Promise<
  Array<{
    name: string;
    fase: string;
    subject: string;
    academicYear: string;
    targetMeetings: number;
  }>
> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const classes: Array<{
    name: string;
    fase: string;
    subject: string;
    academicYear: string;
    targetMeetings: number;
  }> = [];

  for (const row of rawRows) {
    const norm: Record<string, string> = {};
    Object.entries(row).forEach(([k, v]) => {
      norm[k.toLowerCase().trim()] = String(v ?? '').trim();
    });
    const name = norm['nama kelas'] || norm['kelas'] || norm['name'] || '';
    const fase = norm['fase'] || 'Fase E';
    const subject = norm['mata pelajaran'] || norm['mapel'] || norm['subject'] || '';
    const academicYear = norm['tahun ajaran'] || norm['academicyear'] || '2026/2027';
    const targetMeetings = Number(norm['target pertemuan'] || norm['target'] || 16) || 16;

    if (name && subject) {
      classes.push({ name, fase, subject, academicYear, targetMeetings });
    }
  }
  return classes;
}

// ---------------------------------------------------------------------------
// 2. Template & Import Siswa ke Kelas (.xlsx)
// ---------------------------------------------------------------------------
export function downloadStudentTemplateExcel(defaultClassName = 'X Merdeka 1') {
  const rows = [
    ['NIS', 'Nama Lengkap', 'Jenis Kelamin (L/P)', 'Nama Kelas (Opsional)'],
    ['2026011', 'Nadia Putri Pratiwi', 'P', defaultClassName],
    ['2026012', 'Rizky Maulana', 'L', defaultClassName],
  ];
  const guide = [
    ['PETUNJUK PENGISIAN TEMPLATE IMPORT SISWA'],
    ['1. Kolom NIS dan Nama Lengkap wajib diisi.'],
    ['2. Jenis Kelamin diisi huruf L (Laki-laki) atau P (Perempuan).'],
    ['3. Jika Nama Kelas dikosongkan, siswa otomatis dimasukkan ke kelas yang sedang dipilih pada formulir.'],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 15 }, { wch: 30 }, { wch: 22 }, { wch: 24 }];
  const wsGuide = XLSX.utils.aoa_to_sheet(guide);
  wsGuide['!cols'] = [{ wch: 75 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Siswa');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
  XLSX.writeFile(wb, `Template_Import_Siswa_${defaultClassName.replace(/\s+/g, '_')}.xlsx`);
}

export async function parseStudentImportExcel(
  file: File,
  fallbackClassId: number,
  availableClasses: SchoolClass[]
): Promise<Array<{ classId: number; nis: string; fullName: string; gender: 'L' | 'P' }>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const classByName = new Map(
    availableClasses.map((c) => [c.name.toLowerCase().trim(), c.id])
  );

  const items: Array<{ classId: number; nis: string; fullName: string; gender: 'L' | 'P' }> = [];
  for (const row of rawRows) {
    const norm: Record<string, string> = {};
    Object.entries(row).forEach(([k, v]) => {
      norm[k.toLowerCase().trim()] = String(v ?? '').trim();
    });
    const nis = norm['nis'] || norm['nisn'] || norm['nis / nisn'] || '';
    const fullName = norm['nama lengkap'] || norm['nama siswa'] || norm['nama'] || '';
    const genderRaw = (norm['jenis kelamin (l/p)'] || norm['jenis kelamin'] || norm['l/p'] || 'L').toUpperCase();
    const gender: 'L' | 'P' = genderRaw.startsWith('P') ? 'P' : 'L';
    const classNameRaw = (norm['nama kelas (opsional)'] || norm['nama kelas'] || norm['kelas'] || '').toLowerCase();
    const matchedClassId = classNameRaw ? classByName.get(classNameRaw) ?? fallbackClassId : fallbackClassId;

    if (nis && fullName) {
      items.push({ classId: matchedClassId, nis, fullName, gender });
    }
  }
  return items;
}

// ---------------------------------------------------------------------------
// 3. Template & Import Nilai Asesmen (.xlsx)
// ---------------------------------------------------------------------------
export function downloadGradesTemplateExcel(params: {
  className: string;
  students: Student[];
  assessments: AssessmentColumnConfig[];
}) {
  const headers = ['No', 'NIS', 'Nama Siswa', ...params.assessments.map((a) => a.label)];
  const dataRows = params.students.map((st, idx) => [
    idx + 1,
    st.nis,
    st.fullName,
    ...params.assessments.map(() => 80),
  ]);

  const guide = [
    ['PETUNJUK PENGISIAN TEMPLATE IMPORT NILAI ASESMEN'],
    ['1. Jangan mengubah header kolom penilaian pada sheet "Template_Nilai".'],
    ['2. Isi nilai berupa angka 0 sampai 100 pada setiap kolom asesmen per Tujuan Pembelajaran (TP).'],
    ['3. Sistem mencocokkan siswa berdasarkan NIS terlebih dahulu, lalu Nama Siswa.'],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    ...params.assessments.map(() => ({ wch: 16 })),
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guide);
  wsGuide['!cols'] = [{ wch: 75 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Nilai');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
  XLSX.writeFile(wb, `Template_Nilai_${params.className.replace(/\s+/g, '_')}.xlsx`);
}

export async function parseGradesImportExcel(
  file: File,
  students: Student[],
  assessments: AssessmentColumnConfig[]
): Promise<Array<{ studentId: number; scores: Record<string, number> }>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const byNis = new Map(students.map((s) => [s.nis.toLowerCase().trim(), s.id]));
  const byName = new Map(students.map((s) => [s.fullName.toLowerCase().trim(), s.id]));

  const updates: Array<{ studentId: number; scores: Record<string, number> }> = [];
  for (const row of rawRows) {
    const norm: Record<string, unknown> = {};
    Object.entries(row).forEach(([k, v]) => {
      norm[k.toLowerCase().trim()] = v;
    });
    const nis = String(norm['nis'] ?? norm['nisn'] ?? '').toLowerCase().trim();
    const name = String(norm['nama siswa'] ?? norm['nama lengkap'] ?? norm['nama'] ?? '').toLowerCase().trim();
    const studentId = (nis && byNis.get(nis)) || (name && byName.get(name));
    if (!studentId) continue;

    const scores: Record<string, number> = {};
    assessments.forEach((col) => {
      const val = norm[col.label.toLowerCase().trim()] ?? norm[col.key.toLowerCase().trim()];
      if (val !== undefined && val !== '') {
        scores[col.key] = clampScore(Number(val));
      }
    });
    updates.push({ studentId, scores });
  }
  return updates;
}
