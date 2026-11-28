import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  LogIn,
  Plus,
  RefreshCw,
  Save,
  School,
  UserPlus,
  X,
} from 'lucide-react';
import { DEFAULT_AVATAR_URL } from '../utils/seedData';
import {
  downloadClassTemplateExcel,
  downloadStudentTemplateExcel,
  parseClassImportExcel,
  parseStudentImportExcel,
} from '../utils/excelTemplates';
import { EDUCLOUD_SHEET_TABS } from '../lib/googleSheetsSync';
import type { GtkProfile, WorkspaceState } from '../types/edu';

interface ProfileAndClassViewProps {
  workspace: WorkspaceState;
  isDemoMode: boolean;
  firebaseReady: boolean;
  hasSheetsToken: boolean;
  onUpdateProfile: (profile: GtkProfile) => Promise<void>;
  onUploadPhoto: (file: File) => Promise<string>;
  onAddClass: (payload: {
    name: string;
    fase: string;
    academicYear: string;
    subject: string;
    targetMeetings: number;
  }) => Promise<void>;
  onImportClasses: (
    items: Array<{
      name: string;
      fase: string;
      academicYear: string;
      subject: string;
      targetMeetings: number;
    }>
  ) => Promise<void>;
  onAddStudent: (payload: {
    classId: number;
    nis: string;
    fullName: string;
    gender: 'L' | 'P';
  }) => Promise<void>;
  onImportStudents: (
    items: Array<{
      classId: number;
      nis: string;
      fullName: string;
      gender: 'L' | 'P';
    }>
  ) => Promise<void>;
  onAuthorizeSheets: () => Promise<void>;
  onSyncAllToFirebase: () => Promise<{ syncedCount: number }>;
  onCreateSpreadsheet: () => Promise<{ spreadsheetId: string; spreadsheetUrl: string }>;
  onSyncToSpreadsheet: (
    spreadsheetId: string
  ) => Promise<{ updatedTabs: number; spreadsheetUrl: string }>;
}

const FASE_OPTIONS = [
  { id: 'Fase A', label: 'Fase A', desc: 'SD 1–2' },
  { id: 'Fase B', label: 'Fase B', desc: 'SD 3–4' },
  { id: 'Fase C', label: 'Fase C', desc: 'SD 5–6' },
  { id: 'Fase D', label: 'Fase D', desc: 'SMP 7–9' },
  { id: 'Fase E', label: 'Fase E', desc: 'SMA/SMK X' },
  { id: 'Fase F', label: 'Fase F', desc: 'SMA/SMK XI–XII' },
];

const KELAS_OPTIONS = [
  'Kelas I',
  'Kelas II',
  'Kelas III',
  'Kelas IV',
  'Kelas V',
  'Kelas VI',
  'Kelas VII',
  'Kelas VIII',
  'Kelas IX',
  'Kelas X',
  'Kelas XI',
  'Kelas XII',
];

function parseFaseKelasSelections(raw: string): { fases: string[]; kelas: string[] } {
  const text = raw || '';
  const fases = FASE_OPTIONS.filter((opt) =>
    new RegExp(`\\b${opt.id}\\b`, 'i').test(text)
  ).map((o) => o.id);

  const kelas = KELAS_OPTIONS.filter((k) => {
    const roman = k.replace('Kelas ', '');
    const numericMap: Record<string, string> = {
      I: '1',
      II: '2',
      III: '3',
      IV: '4',
      V: '5',
      VI: '6',
      VII: '7',
      VIII: '8',
      IX: '9',
      X: '10',
      XI: '11',
      XII: '12',
    };
    const num = numericMap[roman];
    const romanMatch = new RegExp(`\\bKelas\\s+${roman}(?![IVX])`, 'i').test(text);
    const numMatch = num ? new RegExp(`\\bKelas\\s+${num}(?!\\d)`, 'i').test(text) : false;
    return romanMatch || numMatch;
  });

  return { fases, kelas };
}

function formatFaseKelasSelections(fases: string[], kelas: string[]): string {
  const orderedFases = FASE_OPTIONS.map((o) => o.id).filter((id) => fases.includes(id));
  const orderedKelas = KELAS_OPTIONS.filter((k) => kelas.includes(k));
  const parts: string[] = [];
  if (orderedFases.length > 0) parts.push(orderedFases.join(', '));
  if (orderedKelas.length > 0) parts.push(orderedKelas.join(', '));
  return parts.join(' / ');
}

export const ProfileAndClassView: React.FC<ProfileAndClassViewProps> = ({
  workspace,
  isDemoMode,
  firebaseReady,
  hasSheetsToken,
  onUpdateProfile,
  onUploadPhoto,
  onAddClass,
  onImportClasses,
  onAddStudent,
  onImportStudents,
  onAuthorizeSheets,
  onSyncAllToFirebase,
  onCreateSpreadsheet,
  onSyncToSpreadsheet,
}) => {
  const [profileForm, setProfileForm] = useState<GtkProfile>(workspace.profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setProfileForm(workspace.profile);
  }, [workspace.profile]);

  const { fases: selectedFases, kelas: selectedKelas } = parseFaseKelasSelections(
    profileForm.faseKelas
  );

  const handleToggleFase = (faseId: string) => {
    const nextFases = selectedFases.includes(faseId)
      ? selectedFases.filter((f) => f !== faseId)
      : [...selectedFases, faseId];
    setProfileForm((prev) => ({
      ...prev,
      faseKelas: formatFaseKelasSelections(nextFases, selectedKelas),
    }));
  };

  const handleToggleKelas = (kelasLabel: string) => {
    const nextKelas = selectedKelas.includes(kelasLabel)
      ? selectedKelas.filter((k) => k !== kelasLabel)
      : [...selectedKelas, kelasLabel];
    setProfileForm((prev) => ({
      ...prev,
      faseKelas: formatFaseKelasSelections(selectedFases, nextKelas),
    }));
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih berkas gambar yang valid (JPG, PNG, atau WEBP).');
      return;
    }
    setUploadingPhoto(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const uploadedUrl = await onUploadPhoto(file);
      const nextProfile = { ...profileForm, avatarUrl: uploadedUrl };
      setProfileForm(nextProfile);
      await onUpdateProfile(nextProfile);
      setFeedback('Foto profil GTK berhasil diunggah dan disimpan.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah foto profil.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  // Add class form & Excel import
  const [className, setClassName] = useState('');
  const [classFase, setClassFase] = useState('Fase E');
  const [classSubject, setClassSubject] = useState(workspace.profile.subject || 'Biologi');
  const [savingClass, setSavingClass] = useState(false);
  const [importingClasses, setImportingClasses] = useState(false);
  const classImportInputRef = useRef<HTMLInputElement | null>(null);

  // Add student form & Excel import
  const [studentClassId, setStudentClassId] = useState<number>(workspace.classes[0]?.id ?? 1);
  const [studentNis, setStudentNis] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentGender, setStudentGender] = useState<'L' | 'P'>('L');
  const [savingStudent, setSavingStudent] = useState(false);
  const [importingStudents, setImportingStudents] = useState(false);
  const studentImportInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase & Google Sheets Cloud Sync state
  const [sheetIdInput, setSheetIdInput] = useState<string>(
    workspace.profile.spreadsheetId || ''
  );
  useEffect(() => {
    if (workspace.profile.spreadsheetId) {
      setSheetIdInput(workspace.profile.spreadsheetId);
    }
  }, [workspace.profile.spreadsheetId]);

  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [authorizingSheets, setAuthorizingSheets] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [confirmSheetSyncOpen, setConfirmSheetSyncOpen] = useState(false);

  const selectedStudentClass = workspace.classes.find((c) => c.id === studentClassId);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.fullName.trim()) return;
    setSavingProfile(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onUpdateProfile(profileForm);
      setFeedback('Profil GTK berhasil diperbarui dan disinkronkan.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui profil GTK.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim() || !classSubject.trim()) return;
    setSavingClass(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onAddClass({
        name: className.trim(),
        fase: classFase,
        academicYear: '2026/2027',
        subject: classSubject.trim(),
        targetMeetings: 16,
      });
      setClassName('');
      setFeedback(`Kelas ${className.trim()} berhasil ditambahkan.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan kelas.');
    } finally {
      setSavingClass(false);
    }
  };

  const handleImportClassesFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingClasses(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const items = await parseClassImportExcel(file);
      if (items.length === 0) {
        setErrorMsg(
          'Tidak ditemukan baris kelas yang valid. Pastikan kolom "Nama Kelas" dan "Mata Pelajaran" terisi.'
        );
        return;
      }
      await onImportClasses(items);
      setFeedback(`${items.length} kelas baru berhasil diimpor dari file Excel.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data kelas.');
    } finally {
      setImportingClasses(false);
      if (classImportInputRef.current) classImportInputRef.current.value = '';
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !studentNis.trim()) return;
    setSavingStudent(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onAddStudent({
        classId: studentClassId,
        nis: studentNis.trim(),
        fullName: studentName.trim(),
        gender: studentGender,
      });
      setStudentNis('');
      setStudentName('');
      setFeedback(`Siswa ${studentName.trim()} berhasil didaftarkan.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendaftarkan siswa.');
    } finally {
      setSavingStudent(false);
    }
  };

  const handleImportStudentsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingStudents(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const items = await parseStudentImportExcel(file, studentClassId, workspace.classes);
      if (items.length === 0) {
        setErrorMsg(
          'Tidak ditemukan baris siswa yang valid. Pastikan kolom "NIS" dan "Nama Lengkap" terisi.'
        );
        return;
      }
      await onImportStudents(items);
      setFeedback(`${items.length} siswa baru berhasil diimpor ke kelas dari Excel.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data siswa.');
    } finally {
      setImportingStudents(false);
      if (studentImportInputRef.current) studentImportInputRef.current.value = '';
    }
  };

  const handleFirebaseSync = async () => {
    setSyncingFirebase(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await onSyncAllToFirebase();
      setFeedback(
        `${res.syncedCount} entitas data pembelajaran berhasil disinkronkan ke Firebase Firestore.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Firebase Firestore.'
      );
    } finally {
      setSyncingFirebase(false);
    }
  };

  const handleAuthorizeSheetsClick = async () => {
    setAuthorizingSheets(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onAuthorizeSheets();
      setFeedback('Izin akses Google Sheets berhasil diberikan. Silakan buat atau sinkronkan Spreadsheet.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperoleh izin Google Sheets.'
      );
    } finally {
      setAuthorizingSheets(false);
    }
  };

  const handleCreateSpreadsheetClick = async () => {
    setCreatingSheet(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const created = await onCreateSpreadsheet();
      setSheetIdInput(created.spreadsheetId);
      setFeedback(
        `Google Spreadsheet baru berhasil dibuat dan diisi 10 lembar data (ID: ${created.spreadsheetId}).`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat Google Spreadsheet baru.'
      );
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleConfirmSheetSync = async () => {
    const cleanId = sheetIdInput.trim();
    if (!cleanId) {
      setErrorMsg('Masukkan Spreadsheet ID terlebih dahulu atau buat Spreadsheet baru.');
      setConfirmSheetSyncOpen(false);
      return;
    }
    setSyncingSheet(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await onSyncToSpreadsheet(cleanId);
      setConfirmSheetSyncOpen(false);
      setFeedback(
        `Seluruh database berhasil diperbarui ke ${res.updatedTabs} tab Google Spreadsheet.`
      );
    } catch (err: unknown) {
      setConfirmSheetSyncOpen(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Spreadsheet.'
      );
    } finally {
      setSyncingSheet(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Profil GTK, Manajemen Kelas &amp; Sinkronisasi Cloud
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Lengkapi identitas guru, impor kelas/siswa via Excel, dan hubungkan database ke Firebase serta Google Spreadsheet.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200"
        >
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profil GTK Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={profileForm.avatarUrl || DEFAULT_AVATAR_URL}
                  alt={`Foto profil ${profileForm.fullName}`}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  title="Ubah Foto Profil"
                  aria-label="Ubah Foto Profil"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {profileForm.fullName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profileForm.email} · {isDemoMode ? 'Mode Uji Coba' : 'Tersinkron Cloud'}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {uploadingPhoto ? 'Mengunggah Foto...' : 'Ubah Foto Profil'}
                  </button>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    JPG, PNG, WEBP maks. 5 MB
                  </span>
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                  aria-label="Upload file foto profil GTK"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="gtk-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap &amp; Gelar
            </label>
            <input
              id="gtk-fullname"
              type="text"
              value={profileForm.fullName}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="gtk-nip" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                NIP / NUPTK
              </label>
              <input
                id="gtk-nip"
                type="text"
                value={profileForm.nipNuptk}
                onChange={(e) => setProfileForm((p) => ({ ...p, nipNuptk: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="gtk-school" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Sekolah / Instansi
              </label>
              <input
                id="gtk-school"
                type="text"
                value={profileForm.schoolName}
                onChange={(e) => setProfileForm((p) => ({ ...p, schoolName: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gtk-mapel" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mata Pelajaran Utama
            </label>
            <input
              id="gtk-mapel"
              type="text"
              value={profileForm.subject}
              onChange={(e) => setProfileForm((p) => ({ ...p, subject: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Fase / Kelas yang Diampu
              </span>
              <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                {profileForm.faseKelas || 'Belum ada fase/kelas dipilih'}
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Pilih Fase Kurikulum Merdeka
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FASE_OPTIONS.map((fase) => {
                  const checked = selectedFases.includes(fase.id);
                  return (
                    <label
                      key={fase.id}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleFase(fase.id)}
                        className="mt-0.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
                      />
                      <span className="leading-tight">
                        <span className="font-semibold block">{fase.label}</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">{fase.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Pilih Tingkat Kelas yang Diampu
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {KELAS_OPTIONS.map((kelasLabel) => {
                  const checked = selectedKelas.includes(kelasLabel);
                  return (
                    <label
                      key={kelasLabel}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleKelas(kelasLabel)}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-500"
                      />
                      <span>{kelasLabel}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? 'Menyimpan...' : 'Simpan Profil GTK'}
          </button>
        </form>

        {/* Class & Student Management */}
        <div className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleCreateClass}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <School className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Tambah Kelas Baru
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadClassTemplateExcel()}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Template Kelas (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => classImportInputRef.current?.click()}
                  disabled={importingClasses}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {importingClasses ? 'Mengimpor...' : 'Import Kelas (.xlsx)'}
                </button>
                <input
                  ref={classImportInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportClassesFile}
                  className="sr-only"
                  aria-label="Import daftar kelas dari Excel"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="new-class-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kelas
                </label>
                <input
                  id="new-class-name"
                  type="text"
                  placeholder="cth. XI IPA 2"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label htmlFor="new-class-fase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fase
                </label>
                <select
                  id="new-class-fase"
                  value={classFase}
                  onChange={(e) => setClassFase(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="Fase A">Fase A (SD 1-2)</option>
                  <option value="Fase B">Fase B (SD 3-4)</option>
                  <option value="Fase C">Fase C (SD 5-6)</option>
                  <option value="Fase D">Fase D (SMP)</option>
                  <option value="Fase E">Fase E (SMA X)</option>
                  <option value="Fase F">Fase F (SMA XI-XII)</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-class-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mapel
                </label>
                <input
                  id="new-class-subject"
                  type="text"
                  value={classSubject}
                  onChange={(e) => setClassSubject(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingClass}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {savingClass ? 'Menambahkan...' : 'Tambah Kelas'}
            </button>
          </form>

          <form
            onSubmit={handleCreateStudent}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Tambah Siswa ke Kelas
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadStudentTemplateExcel(selectedStudentClass?.name || 'X Merdeka 1')}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  Template Siswa (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => studentImportInputRef.current?.click()}
                  disabled={importingStudents}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {importingStudents ? 'Mengimpor...' : 'Import Siswa (.xlsx)'}
                </button>
                <input
                  ref={studentImportInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportStudentsFile}
                  className="sr-only"
                  aria-label="Import daftar siswa dari Excel"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-student-class" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Kelas
                </label>
                <select
                  id="new-student-class"
                  value={studentClassId}
                  onChange={(e) => setStudentClassId(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {workspace.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.fase})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-student-nis" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  NIS / NISN
                </label>
                <input
                  id="new-student-nis"
                  type="text"
                  placeholder="cth. 2026011"
                  value={studentNis}
                  onChange={(e) => setStudentNis(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="new-student-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap Siswa
                </label>
                <input
                  id="new-student-name"
                  type="text"
                  placeholder="Nama siswa..."
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label htmlFor="new-student-gender" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  L / P
                </label>
                <select
                  id="new-student-gender"
                  value={studentGender}
                  onChange={(e) => setStudentGender(e.target.value as 'L' | 'P')}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingStudent}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {savingStudent ? 'Mendaftarkan...' : 'Daftarkan Siswa'}
            </button>
          </form>
        </div>
      </div>

      {/* Integrasi Cloud Database: Firebase Firestore & Google Spreadsheet */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Integrasi Database Cloud: Firebase Firestore &amp; Google Spreadsheet
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Cadangkan dan sinkronkan seluruh data pengisian guru (profil, kelas, siswa, jurnal, presensi, nilai, perangkat ajar, hingga bahan ajar) ke Firebase &amp; Google Sheets.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold shrink-0 w-fit ${
              firebaseReady
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {firebaseReady ? 'Firebase Firestore Terhubung' : 'Firebase Mode Siaga'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Firebase Firestore Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Sinkronisasi Firebase Firestore
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Setiap penyimpanan data oleh akun Google tersinkron otomatis ke koleksi Firestore pribadi guru maupun tautan publik siswa. Gunakan tombol di bawah untuk sinkronisasi penuh seluruh entitas.
            </p>
            <button
              type="button"
              onClick={handleFirebaseSync}
              disabled={syncingFirebase}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${syncingFirebase ? 'animate-spin' : ''}`} />
              {syncingFirebase ? 'Menyinkronkan Firestore...' : 'Sinkronkan Semua ke Firebase'}
            </button>
          </div>

          {/* Google Spreadsheet Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Sinkronisasi Google Spreadsheet (10 Tab)
                </h3>
              </div>
              {workspace.profile.spreadsheetUrl && (
                <a
                  href={workspace.profile.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  Buka Spreadsheet
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {!hasSheetsToken ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Masuk dan berikan izin Google Sheets (disimpan aman hanya selama sesi aktif) untuk membuat atau memperbarui Spreadsheet guru secara otomatis.
                </p>
                <button
                  type="button"
                  onClick={handleAuthorizeSheetsClick}
                  disabled={authorizingSheets}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  {authorizingSheets ? 'Menghubungkan Google...' : 'Masuk / Beri Izin Google Sheets'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="gsheet-id" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ID Google Spreadsheet Tujuan
                  </label>
                  <input
                    id="gsheet-id"
                    type="text"
                    value={sheetIdInput}
                    onChange={(e) => setSheetIdInput(e.target.value)}
                    placeholder="Tempel ID Spreadsheet atau klik Buat Spreadsheet Baru..."
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateSpreadsheetClick}
                    disabled={creatingSheet || syncingSheet}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingSheet ? 'Membuat Spreadsheet...' : 'Buat Spreadsheet Baru & Sinkronkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSheetSyncOpen(true)}
                    disabled={!sheetIdInput.trim() || syncingSheet || creatingSheet}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 disabled:opacity-50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingSheet ? 'animate-spin' : ''}`} />
                    Sinkronkan ke Spreadsheet
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Explicit In-App Confirmation Modal Before Updating Existing Google Spreadsheet */}
      {confirmSheetSyncOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Konfirmasi Pembaruan Google Spreadsheet
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Tindakan ini akan membersihkan dan menulis ulang isi 10 lembar kerja (tab) pada Spreadsheet ID:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSheetSyncOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-mono text-indigo-800 dark:text-indigo-300 break-all">
                {sheetIdInput.trim()}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EDUCLOUD_SHEET_TABS.map((tab) => (
                  <span
                    key={tab}
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                  >
                    {tab}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSheetSyncOpen(false)}
                className="min-h-[38px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSheetSync}
                disabled={syncingSheet}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingSheet ? 'animate-spin' : ''}`} />
                {syncingSheet ? 'Menyinkronkan...' : 'Ya, Sinkronkan Spreadsheet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
