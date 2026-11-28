import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Plus,
  UserCheck,
} from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';
import { filterMonthlyJournals, summarizeAnecdotalByStudent } from '../utils/calculations';
import {
  exportAttendanceExcel,
  exportJournalsExcel,
  exportMonthlyJournalsDocx,
  exportMonthlyJournalsPdf,
} from '../utils/exportUtils';
import type {
  AttendanceCode,
  ClassSchedule,
  MasteryStatus,
  WorkspaceState,
} from '../types/edu';

interface JournalAttendanceViewProps {
  workspace: WorkspaceState;
  onSaveJournal: (payload: {
    classId: number;
    scheduleId?: number | null;
    date: string;
    lessonHours: string;
    topic: string;
    activities: string;
    reflection: string;
    masteryStatus: MasteryStatus;
    photoUrl: string;
    attendanceList: Array<{ studentId: number; status: AttendanceCode; note?: string }>;
  }) => Promise<void>;
  onUploadPhoto: (file: File) => Promise<string>;
  onSaveGtkAttendance: (payload: {
    date: string;
    checkInTime: string;
    checkOutTime: string;
    status: 'Hadir' | 'Dinas Luar' | 'Izin';
    notes: string;
  }) => Promise<void>;
  onSaveAnecdotalNote: (payload: {
    classId: number;
    studentId: number;
    date: string;
    category: string;
    sentiment: 'positif' | 'perhatian';
    note: string;
  }) => Promise<void>;
}

const ATTENDANCE_OPTIONS: Array<{
  code: AttendanceCode;
  label: string;
  activeClass: string;
}> = [
  { code: 'H', label: 'Hadir', activeClass: 'bg-emerald-700 text-white border-emerald-700' },
  { code: 'S', label: 'Sakit', activeClass: 'bg-amber-600 text-white border-amber-600' },
  { code: 'I', label: 'Izin', activeClass: 'bg-indigo-700 text-white border-indigo-700' },
  { code: 'A', label: 'Alpa', activeClass: 'bg-red-700 text-white border-red-700' },
];

const ANECDOTAL_PRESETS: Array<{ category: string; sentiment: 'positif' | 'perhatian'; defaultText: string }> = [
  {
    category: 'Aktif Bertanya',
    sentiment: 'positif',
    defaultText: 'Aktif bertanya dan mengemukakan gagasan selama diskusi kelas.',
  },
  {
    category: 'Kerja Sama Baik',
    sentiment: 'positif',
    defaultText: 'Menunjukkan kolaborasi yang baik serta membantu rekan kelompok.',
  },
  {
    category: 'Perlu Pendampingan',
    sentiment: 'perhatian',
    defaultText: 'Memerlukan pendampingan tambahan dalam memahami konsep inti materi.',
  },
  {
    category: 'Kedisiplinan',
    sentiment: 'perhatian',
    defaultText: 'Perlu penguatan fokus dan ketepatan waktu menyelesaikan lembar tugas.',
  },
];

export const JournalAttendanceView: React.FC<JournalAttendanceViewProps> = ({
  workspace,
  onSaveJournal,
  onUploadPhoto,
  onSaveGtkAttendance,
  onSaveAnecdotalNote,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'input' | 'gtk' | 'history'>('input');

  const defaultClassId = workspace.classes[0]?.id ?? 1;
  const [classId, setClassId] = useState<number>(defaultClassId);
  const [selectedScheduleId, setSelectedScheduleId] = useState<number | null>(null);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [lessonHours, setLessonHours] = useState<string>('1-2');
  const [topic, setTopic] = useState<string>('');
  const [activities, setActivities] = useState<string>('');
  const [reflection, setReflection] = useState<string>('');
  const [masteryStatus, setMasteryStatus] = useState<MasteryStatus>('Tuntas');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const classStudents = useMemo(
    () => workspace.students.filter((s) => s.classId === classId),
    [workspace.students, classId]
  );

  const classSchedules = useMemo(
    () => workspace.schedules.filter((s) => s.classId === classId),
    [workspace.schedules, classId]
  );

  const anecdotalSummary = useMemo(
    () => summarizeAnecdotalByStudent(workspace.anecdotalNotes),
    [workspace.anecdotalNotes]
  );

  const [attendanceMap, setAttendanceMap] = useState<Record<number, AttendanceCode>>({});
  const [savingJournal, setSavingJournal] = useState(false);
  const [savingQuickScheduleId, setSavingQuickScheduleId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Quick Inline Anecdotal Note State
  const [openAnecdotalStudentId, setOpenAnecdotalStudentId] = useState<number | null>(null);
  const [anecdotalCategory, setAnecdotalCategory] = useState<string>('Aktif Bertanya');
  const [anecdotalSentiment, setAnecdotalSentiment] = useState<'positif' | 'perhatian'>('positif');
  const [anecdotalText, setAnecdotalText] = useState<string>('');
  const [savingAnecdotal, setSavingAnecdotal] = useState(false);

  // Monthly Export Filter State
  const defaultMonth = workspace.journals[0]?.date?.slice(0, 7) || new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);

  // GTK Attendance State
  const todayStr = new Date().toISOString().slice(0, 10);
  const existingTodayGtk = workspace.gtkAttendance.find((g) => g.date === todayStr);
  const [gtkStatus, setGtkStatus] = useState<'Hadir' | 'Dinas Luar' | 'Izin'>(
    existingTodayGtk?.status || 'Hadir'
  );
  const [gtkNotes, setGtkNotes] = useState<string>(existingTodayGtk?.notes || '');
  const [savingGtk, setSavingGtk] = useState(false);

  const getStudentStatus = (studentId: number): AttendanceCode =>
    attendanceMap[studentId] ?? 'H';

  const handleMarkAllPresent = () => {
    const next: Record<number, AttendanceCode> = {};
    classStudents.forEach((s) => {
      next[s.id] = 'H';
    });
    setAttendanceMap(next);
  };

  // 2-Click Scheduled Journal Auto-Log
  const handleQuickLogFromSchedule = async (sch: ClassSchedule, status: MasteryStatus) => {
    setFormError(null);
    setSuccessMsg(null);
    setSavingQuickScheduleId(sch.id);
    try {
      await onSaveJournal({
        classId: sch.classId,
        scheduleId: sch.id,
        date,
        lessonHours: sch.lessonHours,
        topic: sch.plannedTopic,
        activities: `Pelaksanaan KBM terstruktur ${sch.subject} (${sch.dayOfWeek}, Jam ke-${sch.lessonHours}) sesuai jadwal pembelajaran.`,
        reflection:
          status === 'Tuntas'
            ? 'Materi tersampaikan tuntas sesuai alur tujuan pembelajaran.'
            : 'Sebagian peserta didik memerlukan penguatan atau sesi remedial pada pertemuan berikutnya.',
        masteryStatus: status,
        photoUrl: '',
        attendanceList: classStudents.map((s) => ({
          studentId: s.id,
          status: getStudentStatus(s.id),
        })),
      });
      setSuccessMsg(
        `Jurnal otomatis "${sch.plannedTopic}" tercatat dengan status ${status}.`
      );
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal mencatat jurnal jadwal.');
    } finally {
      setSavingQuickScheduleId(null);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploadingPhoto(true);
    try {
      const url = await onUploadPhoto(file);
      setPhotoUrl(url);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmitJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (!topic.trim() || !activities.trim() || !date || !lessonHours.trim()) {
      setFormError('Mohon lengkapi Tanggal, Jam Pelajaran, Topik/Materi, dan Aktivitas KBM.');
      return;
    }

    setSavingJournal(true);
    try {
      await onSaveJournal({
        classId,
        scheduleId: selectedScheduleId,
        date,
        lessonHours: lessonHours.trim(),
        topic: topic.trim(),
        activities: activities.trim(),
        reflection: reflection.trim(),
        masteryStatus,
        photoUrl,
        attendanceList: classStudents.map((s) => ({
          studentId: s.id,
          status: getStudentStatus(s.id),
        })),
      });
      setSelectedScheduleId(null);
      setTopic('');
      setActivities('');
      setReflection('');
      setPhotoUrl('');
      setAttendanceMap({});
      setSuccessMsg('Jurnal Mengajar dan presensi siswa berhasil disimpan.');
      setActiveSubTab('history');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
    } finally {
      setSavingJournal(false);
    }
  };

  const handleSaveQuickAnecdotal = async (studentId: number) => {
    if (!anecdotalText.trim()) {
      setFormError('Isi catatan anekdot siswa terlebih dahulu.');
      return;
    }
    setSavingAnecdotal(true);
    setFormError(null);
    try {
      await onSaveAnecdotalNote({
        classId,
        studentId,
        date,
        category: anecdotalCategory,
        sentiment: anecdotalSentiment,
        note: anecdotalText.trim(),
      });
      setOpenAnecdotalStudentId(null);
      setAnecdotalText('');
      setSuccessMsg('Catatan anekdot kilat siswa tersimpan untuk bahan evaluasi rapor.');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan catatan anekdot.');
    } finally {
      setSavingAnecdotal(false);
    }
  };

  const handleGtkClockAction = async (type: 'checkin' | 'checkout') => {
    setSavingGtk(true);
    const nowTime = new Date().toTimeString().slice(0, 5);
    try {
      await onSaveGtkAttendance({
        date: todayStr,
        checkInTime: type === 'checkin' ? nowTime : existingTodayGtk?.checkInTime || nowTime,
        checkOutTime: type === 'checkout' ? nowTime : existingTodayGtk?.checkOutTime || '',
        status: gtkStatus,
        notes: gtkNotes,
      });
      setSuccessMsg(
        type === 'checkin'
          ? `Presensi masuk GTK tercatat pada pukul ${nowTime}.`
          : `Presensi pulang GTK tercatat pada pukul ${nowTime}.`
      );
    } finally {
      setSavingGtk(false);
    }
  };

  const selectedClassObj = workspace.classes.find((c) => c.id === classId);
  const classMap = new Map(workspace.classes.map((c) => [c.id, c.name]));
  const monthlyJournals = useMemo(
    () => filterMonthlyJournals(workspace.journals, selectedMonth),
    [workspace.journals, selectedMonth]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Jurnal Mengajar, Jadwal & Presensi</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Catat ketercapaian jadwal dalam 2 klik, presensi satu layar dengan catatan anekdot kilat, serta ekspor bulanan.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('input')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'input'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Input Jurnal & Presensi
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('gtk')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'gtk'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Presensi Harian GTK
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('history')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'history'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Riwayat & Ekspor ({workspace.journals.length})
          </button>
        </div>
      </div>

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200"
        >
          {successMsg}
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200"
        >
          {formError}
        </div>
      )}

      {activeSubTab === 'input' && (
        <div className="space-y-6">
          {/* Quick 2-Click Scheduled Journal Strip */}
          {classSchedules.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Jurnal Cepat Terhubung Jadwal ({selectedClassObj?.name})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Selesai mengajar? Klik langsung status ketercapaian materi (Tuntas / Perlu Remedial) untuk mencatat jurnal otomatis.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {classSchedules.map((sch) => (
                  <div
                    key={sch.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-[11px] font-mono font-semibold text-indigo-800 dark:text-indigo-300">
                        {sch.dayOfWeek} · Jam {sch.lessonHours} ({sch.jpCount} JP)
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                        {sch.plannedTopic}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingQuickScheduleId === sch.id}
                        onClick={() => handleQuickLogFromSchedule(sch, 'Tuntas')}
                        className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Catat Tuntas
                      </button>
                      <button
                        type="button"
                        disabled={savingQuickScheduleId === sch.id}
                        onClick={() => handleQuickLogFromSchedule(sch, 'Perlu Remedial')}
                        className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Perlu Remedial
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitJournal} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Form Jurnal KBM */}
            <div className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">1. Detail Pertemuan KBM</h2>
                <div className="flex items-center gap-1.5">
                  {(['Tuntas', 'Perlu Remedial'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setMasteryStatus(status)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                        masteryStatus === status
                          ? status === 'Tuntas'
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="journal-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal
                  </label>
                  <input
                    id="journal-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="journal-class" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kelas
                  </label>
                  <select
                    id="journal-class"
                    value={classId}
                    onChange={(e) => setClassId(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                  >
                    {workspace.classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.fase})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="journal-hours" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jam Pelajaran
                  </label>
                  <input
                    id="journal-hours"
                    type="text"
                    placeholder="cth. 1-2"
                    value={lessonHours}
                    onChange={(e) => setLessonHours(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="journal-topic" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Topik / Materi Pembelajaran
                </label>
                <input
                  id="journal-topic"
                  type="text"
                  placeholder="cth. Sistem Pencernaan & Enzimatis"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="journal-activities" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Aktivitas KBM di Kelas
                  </label>
                  <VoiceDictationButton
                    currentText={activities}
                    onTextChange={setActivities}
                    contextLabel="Aktivitas KBM di kelas"
                    compact
                  />
                </div>
                <textarea
                  id="journal-activities"
                  rows={3}
                  placeholder="Jelaskan metode pembelajaran, diskusi kelompok, atau praktik siswa..."
                  value={activities}
                  onChange={(e) => setActivities(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="journal-reflection" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Refleksi & Kendala Kelas (Dikte Suara Tersedia)
                  </label>
                  <VoiceDictationButton
                    currentText={reflection}
                    onTextChange={setReflection}
                    contextLabel="Refleksi dan kendala pembelajaran di kelas"
                  />
                </div>
                <textarea
                  id="journal-reflection"
                  rows={2}
                  placeholder="Diktekan atau ketik catatan ketercapaian belajar siswa..."
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                />
              </div>

              <div>
                <label htmlFor="journal-photo" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Foto Dokumentasi KBM (Cloud Storage)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="journal-photo"
                    className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    {uploadingPhoto ? 'Mengunggah...' : 'Unggah Foto Kelas'}
                  </label>
                  <input
                    id="journal-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt="Pratinjau foto dokumentasi KBM"
                      className="h-14 w-20 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Integrated Student Attendance + Quick Anecdotal Note */}
            <div className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      2. Presensi &amp; Catatan Anekdot Kilat ({selectedClassObj?.name || 'Kelas'})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {classStudents.length} siswa · Ketuk H/S/I/A atau rekam catatan keaktifan
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleMarkAllPresent}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    Tandai Semua Hadir
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto pr-1">
                  {classStudents.map((student, index) => {
                    const current = getStudentStatus(student.id);
                    const noteStats = anecdotalSummary[student.id];
                    const isExpanded = openAnecdotalStudentId === student.id;

                    return (
                      <div key={student.id} className="py-2.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              <span className="font-mono text-xs text-slate-400 mr-2">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              {student.fullName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono flex items-center gap-2">
                              <span>NIS {student.nis}</span>
                              {noteStats && (
                                <span className="font-sans text-[11px] text-indigo-700 dark:text-indigo-400">
                                  · {noteStats.positif + noteStats.perhatian} anekdot
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {ATTENDANCE_OPTIONS.map((opt) => {
                              const active = current === opt.code;
                              return (
                                <button
                                  key={opt.code}
                                  type="button"
                                  onClick={() =>
                                    setAttendanceMap((prev) => ({
                                      ...prev,
                                      [student.id]: opt.code,
                                    }))
                                  }
                                  aria-label={`${student.fullName} status ${opt.label}`}
                                  aria-pressed={active}
                                  className={`min-h-[42px] min-w-[42px] px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                    active
                                      ? opt.activeClass
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {opt.code}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                if (isExpanded) {
                                  setOpenAnecdotalStudentId(null);
                                } else {
                                  setOpenAnecdotalStudentId(student.id);
                                  setAnecdotalCategory('Aktif Bertanya');
                                  setAnecdotalSentiment('positif');
                                  setAnecdotalText('');
                                }
                              }}
                              aria-label={`Catatan anekdot untuk ${student.fullName}`}
                              className={`min-h-[42px] px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                isExpanded
                                  ? 'bg-indigo-800 border-indigo-800 text-white'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                              }`}
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                              Anekdot
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {ANECDOTAL_PRESETS.map((preset) => (
                                <button
                                  key={preset.category}
                                  type="button"
                                  onClick={() => {
                                    setAnecdotalCategory(preset.category);
                                    setAnecdotalSentiment(preset.sentiment);
                                    if (!anecdotalText.trim()) {
                                      setAnecdotalText(preset.defaultText);
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                    anecdotalCategory === preset.category
                                      ? preset.sentiment === 'positif'
                                        ? 'bg-emerald-700 border-emerald-700 text-white'
                                        : 'bg-amber-600 border-amber-600 text-white'
                                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {preset.category}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-start gap-2">
                              <textarea
                                rows={2}
                                value={anecdotalText}
                                onChange={(e) => setAnecdotalText(e.target.value)}
                                placeholder={`Tulis atau diktekan perilaku ${student.fullName}...`}
                                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                              />
                              <VoiceDictationButton
                                currentText={anecdotalText}
                                onTextChange={setAnecdotalText}
                                contextLabel={`Catatan anekdot perilaku siswa ${student.fullName}`}
                                compact
                              />
                            </div>

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setOpenAnecdotalStudentId(null)}
                                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={savingAnecdotal}
                                onClick={() => handleSaveQuickAnecdotal(student.id)}
                                className="px-3.5 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold cursor-pointer"
                              >
                                {savingAnecdotal ? 'Menyimpan...' : 'Simpan Catatan'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingJournal}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {savingJournal ? 'Menyimpan Jurnal & Presensi...' : 'Simpan Jurnal & Presensi Kelas'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeSubTab === 'gtk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Presensi Mandiri GTK</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{todayStr}</p>
              </div>
              <UserCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            </div>

            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Jam Masuk</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {existingTodayGtk?.checkInTime || '--:--'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Jam Pulang</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {existingTodayGtk?.checkOutTime || '--:--'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="gtk-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Status Kehadiran Guru
              </label>
              <select
                id="gtk-status"
                value={gtkStatus}
                onChange={(e) => setGtkStatus(e.target.value as 'Hadir' | 'Dinas Luar' | 'Izin')}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Hadir">Hadir di Sekolah</option>
                <option value="Dinas Luar">Dinas Luar / MGMP</option>
                <option value="Izin">Izin Resmi</option>
              </select>
            </div>

            <div>
              <label htmlFor="gtk-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Agenda / Catatan Tugas Hari Ini
              </label>
              <textarea
                id="gtk-notes"
                rows={2}
                value={gtkNotes}
                onChange={(e) => setGtkNotes(e.target.value)}
                placeholder="cth. Mengajar X Merdeka 1 & Rapat Kurikulum"
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={savingGtk}
                onClick={() => handleGtkClockAction('checkin')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                Check-In
              </button>
              <button
                type="button"
                disabled={savingGtk}
                onClick={() => handleGtkClockAction('checkout')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                Check-Out
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Log Presensi Harian GTK</h2>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Tanggal</th>
                    <th className="px-4 py-3 font-semibold">Masuk</th>
                    <th className="px-4 py-3 font-semibold">Pulang</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {workspace.gtkAttendance.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-900 dark:text-slate-100">{row.date}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                        {row.checkInTime || '-'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.checkOutTime || '-'}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.status}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{row.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <label htmlFor="journal-month-filter" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Periode Bulanan:
              </label>
              <input
                id="journal-month-filter"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="min-h-[38px] px-2.5 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                (<strong className="font-mono">{monthlyJournals.length}</strong> jurnal bulan ini)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportMonthlyJournalsPdf({
                    monthLabel: selectedMonth,
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    classes: workspace.classes,
                    journals: monthlyJournals.length > 0 ? monthlyJournals : workspace.journals,
                    attendance: workspace.attendance,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                Laporan Bulanan PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  exportMonthlyJournalsDocx({
                    monthLabel: selectedMonth,
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    classes: workspace.classes,
                    journals: monthlyJournals.length > 0 ? monthlyJournals : workspace.journals,
                    attendance: workspace.attendance,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                Laporan Bulanan DOCX
              </button>
              <button
                type="button"
                onClick={() =>
                  exportJournalsExcel({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    classes: workspace.classes,
                    journals: workspace.journals,
                    attendance: workspace.attendance,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Jurnal (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  exportAttendanceExcel({
                    schoolName: workspace.profile.schoolName,
                    teacherName: workspace.profile.fullName,
                    schoolClass: selectedClassObj,
                    students: classStudents,
                    attendance: workspace.attendance.filter((a) => a.classId === classId),
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Presensi (.xlsx)
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {workspace.journals.map((j) => {
              const rows = workspace.attendance.filter((a) => a.journalId === j.id);
              const hadir = rows.filter((r) => r.status === 'H').length;
              const sakit = rows.filter((r) => r.status === 'S').length;
              const izin = rows.filter((r) => r.status === 'I').length;
              const alpa = rows.filter((r) => r.status === 'A').length;
              const isRemedial = j.masteryStatus === 'Perlu Remedial';

              return (
                <div
                  key={j.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row gap-5"
                >
                  {j.photoUrl && (
                    <img
                      src={j.photoUrl}
                      alt={`Dokumentasi KBM ${j.topic}`}
                      referrerPolicy="no-referrer"
                      className="w-full md:w-48 h-40 md:h-32 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  )}
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                          {j.date}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{classMap.get(j.classId) || 'Kelas'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Jam ke-{j.lessonHours} ({j.jpCount} JP)</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold inline-flex items-center gap-1 ${
                            isRemedial ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {j.masteryStatus || 'Tuntas'}
                        </span>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                        H:{hadir} · S:{sakit} · I:{izin} · A:{alpa}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{j.topic}</h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{j.activities}</p>
                    {j.reflection && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
                        <strong className="text-slate-800 dark:text-slate-100">Refleksi:</strong> {j.reflection}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
