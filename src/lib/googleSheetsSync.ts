import { calculateDynamicGradeSummary, calculateGradeSummary, getAssessmentScore } from '../utils/calculations';
import type { WorkspaceState } from '../types/edu';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const EDUCLOUD_SHEET_TABS = [
  'Profil_GTK',
  'Kelas',
  'Siswa',
  'Jurnal_KBM',
  'Presensi_Siswa',
  'Presensi_GTK',
  'Perangkat_Ajar',
  'Buku_Nilai',
  'Catatan_Anekdot',
  'Bahan_Ajar',
] as const;

function buildWorkspaceSheetPayloads(workspace: WorkspaceState): Array<{ tab: string; values: (string | number)[][] }> {
  const classMap = new Map(workspace.classes.map((c) => [c.id, c.name]));
  const studentMap = new Map(workspace.students.map((s) => [s.id, s]));

  const profilRows: (string | number)[][] = [
    ['UID', 'Nama Lengkap', 'Email', 'NIP / NUPTK', 'Nama Sekolah', 'Fase / Kelas', 'Mata Pelajaran', 'Diperbarui'],
    [
      workspace.profile.uid,
      workspace.profile.fullName,
      workspace.profile.email,
      workspace.profile.nipNuptk,
      workspace.profile.schoolName,
      workspace.profile.faseKelas,
      workspace.profile.subject,
      new Date().toISOString(),
    ],
  ];

  const kelasRows: (string | number)[][] = [
    ['ID', 'Nama Kelas', 'Fase', 'Mata Pelajaran', 'Tahun Ajaran', 'Target Pertemuan'],
    ...workspace.classes.map((c) => [c.id, c.name, c.fase, c.subject, c.academicYear, c.targetMeetings]),
  ];

  const siswaRows: (string | number)[][] = [
    ['ID', 'Kelas', 'NIS', 'Nama Lengkap', 'L/P'],
    ...workspace.students.map((s) => [s.id, classMap.get(s.classId) || s.classId, s.nis, s.fullName, s.gender]),
  ];

  const jurnalRows: (string | number)[][] = [
    ['ID', 'Tanggal', 'Kelas', 'Jam Ke', 'JP', 'Topik / Materi', 'Ketercapaian', 'Aktivitas KBM', 'Refleksi'],
    ...workspace.journals.map((j) => [
      j.id,
      j.date,
      classMap.get(j.classId) || j.classId,
      j.lessonHours,
      j.jpCount,
      j.topic,
      j.masteryStatus || 'Tuntas',
      j.activities,
      j.reflection || '-',
    ]),
  ];

  const presensiRows: (string | number)[][] = [
    ['Tanggal', 'Kelas', 'NIS', 'Nama Siswa', 'Status', 'Catatan'],
    ...workspace.attendance.map((a) => {
      const st = studentMap.get(a.studentId);
      return [
        a.date,
        classMap.get(a.classId) || a.classId,
        st?.nis || '-',
        st?.fullName || a.studentId,
        a.status,
        a.note || '',
      ];
    }),
  ];

  const gtkRows: (string | number)[][] = [
    ['Tanggal', 'Jam Masuk', 'Jam Pulang', 'Status', 'Catatan'],
    ...workspace.gtkAttendance.map((g) => [g.date, g.checkInTime, g.checkOutTime, g.status, g.notes]),
  ];

  const docRows: (string | number)[][] = [
    ['ID', 'Jenis', 'Judul Dokumen', 'Fase / Kelas', 'Mapel', 'Topik', 'Model Pembelajaran', 'Adaptif', 'Tanggal'],
    ...workspace.documents.map((d) => [
      d.id,
      d.docType,
      d.title,
      d.faseKelas,
      d.subject,
      d.topic,
      d.learningModel,
      d.isAdaptive ? 'Ya' : 'Tidak',
      d.createdAt,
    ]),
  ];

  const nilaiRows: (string | number)[][] = [
    ['Kelas', 'NIS', 'Nama Siswa', 'Mapel', 'Rincian Skor Asesmen', 'Rata-Rata', 'Predikat', 'Ketuntasan'],
    ...workspace.grades.map((gr) => {
      const st = studentMap.get(gr.studentId);
      const cfg = workspace.gradebookConfigs.find((c) => c.classId === gr.classId);
      const summary = cfg?.assessments?.length
        ? calculateDynamicGradeSummary(gr, cfg.assessments, cfg.kktp)
        : calculateGradeSummary(gr);
      const detail = cfg?.assessments?.length
        ? cfg.assessments.map((col, idx) => `${col.label}: ${getAssessmentScore(gr, col, idx)}`).join(' | ')
        : `Tugas: ${gr.tugas} | Formatif: ${gr.formatif} | SLM: ${gr.sumatifLm} | SAS: ${gr.sumatifAs}`;

      return [
        classMap.get(gr.classId) || gr.classId,
        st?.nis || '-',
        st?.fullName || gr.studentId,
        gr.subject,
        detail,
        summary.average,
        summary.predicate,
        summary.tuntas ? 'Tuntas' : 'Perlu Pendampingan',
      ];
    }),
  ];

  const anecdotalRows: (string | number)[][] = [
    ['Tanggal', 'Kelas', 'Nama Siswa', 'Kategori', 'Sentimen', 'Catatan Anekdot'],
    ...workspace.anecdotalNotes.map((n) => [
      n.date,
      classMap.get(n.classId) || n.classId,
      studentMap.get(n.studentId)?.fullName || n.studentId,
      n.category,
      n.sentiment,
      n.note,
    ]),
  ];

  const materialRows: (string | number)[][] = [
    ['Kode Berbagi', 'Kelas', 'Judul Bahan Ajar', 'Media', 'Mapel', 'Tautan / Berkas', 'Deskripsi'],
    ...workspace.learningMaterials.map((m) => [
      m.shareCode,
      classMap.get(m.classId) || m.classId,
      m.title,
      m.mediaType,
      m.subject,
      m.resourceUrl,
      m.description,
    ]),
  ];

  return [
    { tab: 'Profil_GTK', values: profilRows },
    { tab: 'Kelas', values: kelasRows },
    { tab: 'Siswa', values: siswaRows },
    { tab: 'Jurnal_KBM', values: jurnalRows },
    { tab: 'Presensi_Siswa', values: presensiRows },
    { tab: 'Presensi_GTK', values: gtkRows },
    { tab: 'Perangkat_Ajar', values: docRows },
    { tab: 'Buku_Nilai', values: nilaiRows },
    { tab: 'Catatan_Anekdot', values: anecdotalRows },
    { tab: 'Bahan_Ajar', values: materialRows },
  ];
}

async function fetchSheetsJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Gagal mengakses Google Sheets (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function createEduCloudSpreadsheet(
  accessToken: string,
  workspace: WorkspaceState
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const title = `EduCloud Guru — ${workspace.profile.schoolName || 'Database Pembelajaran'} (${workspace.profile.fullName})`;

  const created = await fetchSheetsJson<{ spreadsheetId: string; spreadsheetUrl: string }>(
    SHEETS_API_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title, locale: 'id_ID' },
        sheets: EDUCLOUD_SHEET_TABS.map((t) => ({ properties: { title: t } })),
      }),
    }
  );

  await syncWorkspaceToGoogleSheet(accessToken, created.spreadsheetId, workspace);
  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
  };
}

export async function syncWorkspaceToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  workspace: WorkspaceState
): Promise<{ updatedTabs: number; spreadsheetUrl: string }> {
  // Always inspect spreadsheet metadata first instead of assuming tab names exist
  const meta = await fetchSheetsJson<{
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetUrl,sheets.properties.title`, accessToken);

  const existingTitles = new Set(
    (meta.sheets || []).map((s) => s.properties?.title || '').filter(Boolean)
  );

  const missingTabs = EDUCLOUD_SHEET_TABS.filter((tab) => !existingTitles.has(tab));
  if (missingTabs.length > 0) {
    await fetchSheetsJson(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((tab) => ({ addSheet: { properties: { title: tab } } })),
        }),
      }
    );
  }

  const payloads = buildWorkspaceSheetPayloads(workspace);
  await fetchSheetsJson(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: payloads.map((p) => `'${p.tab}'!A1:Z2000`),
      }),
    }
  );

  await fetchSheetsJson(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: payloads.map((p) => ({
          range: `'${p.tab}'!A1`,
          majorDimension: 'ROWS',
          values: p.values,
        })),
      }),
    }
  );

  return {
    updatedTabs: payloads.length,
    spreadsheetUrl: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}
