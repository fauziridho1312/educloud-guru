import 'dotenv/config';
process.env.DISABLE_HMR = 'true';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { AuthRequest, requireAuth } from './src/middleware/auth.ts';
import {
  createAnecdotalNote,
  createClass,
  createClassesBatch,
  createJournalWithAttendance,
  createLearningMaterial,
  createSchedule,
  createStudent,
  createStudentsBatch,
  createStudentScorePoint,
  deleteLearningMaterial,
  deleteTeachingDocument,
  getInteractiveQuizByShareCode,
  getLearningMaterialByShareCode,
  getMediaAssetById,
  getOrCreateAndSeedUser,
  getWorkspaceBundle,
  isDatabaseUnavailableError,
  saveInteractiveQuiz,
  saveMediaAsset,
  saveQuizPackage,
  saveTeachingDocument,
  updateGtkProfile,
  upsertGradebookConfig,
  upsertGtkAttendance,
  upsertStudentGrades,
} from './src/db/repository.ts';
import {
  generateAdminDocument,
  generateInteractiveGameQuiz,
  generateQuizPackage,
  generateReportNarrative,
  generateStudentSemesterEvaluation,
  polishDictatedText,
  transcribeAndPolishAudio,
} from './src/lib/gemini.ts';
import { parseLessonHoursToJp } from './src/utils/calculations.ts';
import type { DocType, GameMode, LearningMaterialMediaType } from './src/types/edu.ts';

const PORT = 3000;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
]);
const VALID_DOC_TYPES = new Set<DocType>(['modul_ajar', 'prota', 'promes', 'lkpd']);
const VALID_GAME_MODES = new Set<GameMode>(['trivia', 'race', 'simulation']);
const VALID_MATERIAL_MEDIA_TYPES = new Set<LearningMaterialMediaType>(['video', 'pdf_doc', 'canva', 'website']);

function sendWorkspaceError(res: express.Response, error: unknown, fallbackMessage: string) {
  if (isDatabaseUnavailableError(error)) {
    return res.status(503).json({
      error: 'Database Cloud SQL sedang tidak terhubung untuk proyek aktif.',
      code: 'DB_UNAVAILABLE',
    });
  }
  const msg = error instanceof Error ? error.message : fallbackMessage;
  return res.status(500).json({ error: msg });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'EduCloud Guru' });
  });

  // Public media read endpoint for uploaded KBM documentation images
  app.get('/api/media/:id', async (req, res) => {
    const mediaId = Number(req.params.id);
    if (!Number.isInteger(mediaId) || mediaId <= 0) {
      return res.status(400).json({ error: 'ID media tidak valid.' });
    }
    try {
      const asset = await getMediaAssetById(mediaId);
      if (!asset) {
        return res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      }
      const buffer = Buffer.from(asset.dataBase64, 'base64');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${asset.filename.replace(/"/g, '')}"`);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal membaca media.');
    }
  });

  // Public read-only student player endpoint for shared gamified quizzes
  app.get('/api/public/quiz/:shareCode', async (req, res) => {
    try {
      const shareCode = String(req.params.shareCode || '').trim();
      if (!shareCode) {
        return res.status(400).json({ error: 'Kode kuis tidak valid.' });
      }
      const quiz = await getInteractiveQuizByShareCode(shareCode);
      if (!quiz) {
        return res.status(404).json({ error: 'Kuis interaktif tidak ditemukan.' });
      }
      res.json(quiz);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal memuat kuis.');
    }
  });

  // Public read-only student viewer endpoint for shared learning materials
  app.get('/api/public/material/:shareCode', async (req, res) => {
    try {
      const shareCode = String(req.params.shareCode || '').trim();
      if (!shareCode) {
        return res.status(400).json({ error: 'Kode bahan ajar tidak valid.' });
      }
      const material = await getLearningMaterialByShareCode(shareCode);
      if (!material) {
        return res.status(404).json({ error: 'Bahan ajar tidak ditemukan.' });
      }
      res.json(material);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal memuat bahan ajar.');
    }
  });

  // Protected Workspace Bootstrap (auto-provisions and seeds first-time user)
  app.get('/api/workspace/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'guru@educloud.id';
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const user = await getOrCreateAndSeedUser(uid, email, name);
      const bundle = await getWorkspaceBundle(user.id);
      res.json(bundle);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal memuat data guru.');
    }
  });

  // Update Profil GTK
  app.put('/api/workspace/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { fullName, nipNuptk, schoolName, faseKelas, subject, avatarUrl, spreadsheetId, spreadsheetUrl } =
        req.body ?? {};
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ error: 'Nama Lengkap wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const updated = await updateGtkProfile(user.id, {
        fullName: fullName.trim(),
        nipNuptk: String(nipNuptk ?? '').trim(),
        schoolName: String(schoolName ?? '').trim(),
        faseKelas: String(faseKelas ?? '').trim(),
        subject: String(subject ?? '').trim(),
        avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : undefined,
        spreadsheetId: typeof spreadsheetId === 'string' ? spreadsheetId.trim() : undefined,
        spreadsheetUrl: typeof spreadsheetUrl === 'string' ? spreadsheetUrl.trim() : undefined,
      });
      res.json(updated);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal memperbarui profil GTK.');
    }
  });

  // Create Class
  app.post('/api/workspace/classes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, fase, academicYear, subject, targetMeetings } = req.body ?? {};
      if (!name || !fase || !subject) {
        return res.status(400).json({ error: 'Nama kelas, fase, dan mata pelajaran wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createClass(user.id, {
        name: String(name).trim(),
        fase: String(fase).trim(),
        academicYear: String(academicYear || '2026/2027').trim(),
        subject: String(subject).trim(),
        targetMeetings: Number(targetMeetings) || 16,
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menambah kelas.');
    }
  });

  // Batch Import Classes
  app.post('/api/workspace/classes/import', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { items } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Daftar kelas impor tidak boleh kosong.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const normalized = items
        .filter((it) => it && it.name && it.subject)
        .map((it) => ({
          name: String(it.name).trim(),
          fase: String(it.fase || 'Fase E').trim(),
          academicYear: String(it.academicYear || '2026/2027').trim(),
          subject: String(it.subject).trim(),
          targetMeetings: Number(it.targetMeetings) || 16,
        }));
      const created = await createClassesBatch(user.id, normalized);
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal mengimpor kelas.');
    }
  });

  // Create Student
  app.post('/api/workspace/students', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, nis, fullName, gender } = req.body ?? {};
      if (!classId || !nis || !fullName) {
        return res.status(400).json({ error: 'Kelas, NIS, dan Nama Siswa wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createStudent(user.id, {
        classId: Number(classId),
        nis: String(nis).trim(),
        fullName: String(fullName).trim(),
        gender: gender === 'P' ? 'P' : 'L',
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menambah siswa.');
    }
  });

  // Batch Import Students
  app.post('/api/workspace/students/import', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { items } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Daftar siswa impor tidak boleh kosong.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const normalized = items
        .filter((it) => it && it.classId && it.nis && it.fullName)
        .map((it) => ({
          classId: Number(it.classId),
          nis: String(it.nis).trim(),
          fullName: String(it.fullName).trim(),
          gender: (it.gender === 'P' ? 'P' : 'L') as 'L' | 'P',
        }));
      const created = await createStudentsBatch(user.id, normalized);
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal mengimpor siswa.');
    }
  });

  // Create Schedule
  app.post('/api/workspace/schedules', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, dayOfWeek, lessonHours, subject, plannedTopic } = req.body ?? {};
      if (!classId || !dayOfWeek || !lessonHours || !subject || !plannedTopic) {
        return res.status(400).json({ error: 'Lengkapi data jadwal pelajaran kelas.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createSchedule(user.id, {
        classId: Number(classId),
        dayOfWeek: String(dayOfWeek).trim(),
        lessonHours: String(lessonHours).trim(),
        jpCount: parseLessonHoursToJp(String(lessonHours)),
        subject: String(subject).trim(),
        plannedTopic: String(plannedTopic).trim(),
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menambah jadwal.');
    }
  });

  // Create Teaching Journal + Student Attendance (with 2-click masteryStatus)
  app.post('/api/workspace/journals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        classId,
        scheduleId,
        date,
        lessonHours,
        topic,
        activities,
        reflection,
        masteryStatus,
        photoUrl,
        attendanceList,
      } = req.body ?? {};
      if (!classId || !date || !lessonHours || !topic || !activities) {
        return res
          .status(400)
          .json({ error: 'Tanggal, kelas, jam pelajaran, topik, dan aktivitas KBM wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const jpCount = parseLessonHoursToJp(String(lessonHours));
      const result = await createJournalWithAttendance(user.id, {
        classId: Number(classId),
        scheduleId: scheduleId ? Number(scheduleId) : null,
        date: String(date),
        lessonHours: String(lessonHours),
        jpCount,
        topic: String(topic).trim(),
        activities: String(activities).trim(),
        reflection: String(reflection ?? '').trim(),
        masteryStatus: masteryStatus === 'Perlu Remedial' ? 'Perlu Remedial' : 'Tuntas',
        photoUrl: String(photoUrl ?? '').trim(),
        attendanceList: Array.isArray(attendanceList) ? attendanceList : [],
      });
      res.status(201).json(result);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan jurnal.');
    }
  });

  // Create Quick Anecdotal Note (Catatan Anekdot Kilat)
  app.post('/api/workspace/anecdotal', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, studentId, journalId, date, category, sentiment, note } = req.body ?? {};
      if (!classId || !studentId || !date || !category || !note) {
        return res.status(400).json({ error: 'Lengkapi data catatan anekdot siswa.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createAnecdotalNote(user.id, {
        classId: Number(classId),
        studentId: Number(studentId),
        journalId: journalId ? Number(journalId) : null,
        date: String(date),
        category: String(category).trim(),
        sentiment: sentiment === 'perhatian' ? 'perhatian' : 'positif',
        note: String(note).trim(),
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan catatan anekdot.');
    }
  });

  // Create Score History Point (for Early Difficulty Detection)
  app.post('/api/workspace/score-history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, studentId, materialTitle, assessmentDate, score } = req.body ?? {};
      if (!classId || !studentId || !materialTitle || !assessmentDate || score === undefined) {
        return res.status(400).json({ error: 'Data riwayat nilai materi wajib lengkap.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createStudentScorePoint(user.id, {
        classId: Number(classId),
        studentId: Number(studentId),
        materialTitle: String(materialTitle).trim(),
        assessmentDate: String(assessmentDate),
        score: Math.max(0, Math.min(100, Math.round(Number(score)))),
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal mencatat skor materi.');
    }
  });

  // Upload KBM Photo or Teaching Material Document to Cloud SQL Media Store
  app.post('/api/workspace/media', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { mimeType, dataBase64, filename } = req.body ?? {};
      if (!mimeType || !ALLOWED_MIME_TYPES.has(String(mimeType))) {
        return res.status(400).json({
          error: 'Format berkas harus JPG, PNG, WEBP, PDF, DOC, DOCX, atau PPTX.',
        });
      }
      if (!dataBase64 || typeof dataBase64 !== 'string' || dataBase64.length > 12_000_000) {
        return res.status(400).json({ error: 'Ukuran berkas melebihi batas 8 MB.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const cleanFilename = String(filename || 'berkas-educloud').slice(0, 120);
      const asset = await saveMediaAsset(user.id, {
        mimeType: String(mimeType),
        dataBase64,
        filename: cleanFilename,
      });
      res.status(201).json({ url: `/api/media/${asset.id}`, id: asset.id, fileName: cleanFilename });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal mengunggah berkas.');
    }
  });

  // GTK Daily Attendance Check-in / Check-out
  app.post('/api/workspace/gtk-attendance', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { date, checkInTime, checkOutTime, status, notes } = req.body ?? {};
      if (!date) {
        return res.status(400).json({ error: 'Tanggal presensi wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const saved = await upsertGtkAttendance(user.id, {
        date: String(date),
        checkInTime: String(checkInTime ?? ''),
        checkOutTime: String(checkOutTime ?? ''),
        status: status === 'Dinas Luar' || status === 'Izin' ? status : 'Hadir',
        notes: String(notes ?? '').trim(),
      });
      res.json(saved);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal mencatat presensi GTK.');
    }
  });

  // Save Teaching Document (Modul Ajar, Prota, Promes, LKPD)
  app.post('/api/workspace/documents', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        id,
        docType,
        title,
        faseKelas,
        subject,
        topic,
        timeAllocation,
        learningModel,
        isAdaptive,
        contentHtml,
      } = req.body ?? {};
      if (!docType || !title || !contentHtml) {
        return res.status(400).json({ error: 'Judul, tipe dokumen, dan isi dokumen wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const saved = await saveTeachingDocument(user.id, {
        id: id ? Number(id) : undefined,
        docType: String(docType),
        title: String(title).trim(),
        faseKelas: String(faseKelas ?? ''),
        subject: String(subject ?? ''),
        topic: String(topic ?? ''),
        timeAllocation: String(timeAllocation ?? ''),
        learningModel: String(learningModel ?? ''),
        isAdaptive: Boolean(isAdaptive),
        contentHtml: String(contentHtml),
      });
      res.json({
        ...saved,
        isAdaptive: saved.isAdaptive === 1,
      });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan dokumen.');
    }
  });

  app.delete('/api/workspace/documents/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const docId = Number(req.params.id);
      if (!Number.isInteger(docId)) {
        return res.status(400).json({ error: 'ID dokumen tidak valid.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      await deleteTeachingDocument(user.id, docId);
      res.json({ deleted: true });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menghapus dokumen.');
    }
  });

  // Save Quiz Package
  app.post('/api/workspace/quizzes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { title, subject, faseKelas, questionType, cognitiveLevel, questionCount, data } =
        req.body ?? {};
      if (!title || !data) {
        return res.status(400).json({ error: 'Judul dan data paket soal wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const saved = await saveQuizPackage(user.id, {
        title: String(title),
        subject: String(subject ?? ''),
        faseKelas: String(faseKelas ?? ''),
        questionType: String(questionType ?? 'Pilihan Ganda'),
        cognitiveLevel: String(cognitiveLevel ?? 'C1-C6'),
        questionCount: Number(questionCount) || 5,
        contentJson: JSON.stringify(data),
      });
      res.status(201).json({ ...saved, data });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan paket soal.');
    }
  });

  // Save Gamified Interactive Quiz (Studio Media)
  app.post('/api/workspace/interactive-quizzes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { title, subject, faseKelas, gameMode, sourceSummary, data } = req.body ?? {};
      if (!title || !data || !VALID_GAME_MODES.has(gameMode as GameMode)) {
        return res.status(400).json({ error: 'Judul, mode gim, dan data kuis wajib valid.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const saved = await saveInteractiveQuiz(user.id, {
        title: String(title).trim(),
        subject: String(subject ?? '').trim(),
        faseKelas: String(faseKelas ?? '').trim(),
        gameMode: gameMode as GameMode,
        sourceSummary: String(sourceSummary ?? '').slice(0, 600),
        contentJson: JSON.stringify(data),
      });
      res.status(201).json({
        ...saved,
        data,
        createdAt: saved.createdAt ? saved.createdAt.toISOString() : new Date().toISOString(),
      });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan kuis interaktif.');
    }
  });

  // Upsert Student Grades (Buku Nilai Digital)
  app.put('/api/workspace/grades', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, subject, items } = req.body ?? {};
      if (!classId || !subject || !Array.isArray(items)) {
        return res.status(400).json({ error: 'Data kelas, mata pelajaran, dan daftar nilai wajib valid.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const updated = await upsertStudentGrades(user.id, Number(classId), String(subject), items);
      res.json(updated);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan nilai siswa.');
    }
  });

  // Upsert Gradebook Assessment & CP/TP Config
  app.put('/api/workspace/gradebook-config', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, subject, capaianPembelajaran, tujuanPembelajaran, kktp, assessments } = req.body ?? {};
      if (!classId || !subject || !Array.isArray(assessments)) {
        return res.status(400).json({ error: 'Pengaturan kelas, mapel, dan daftar asesmen wajib valid.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const saved = await upsertGradebookConfig(user.id, {
        classId: Number(classId),
        subject: String(subject).trim(),
        capaianPembelajaran: String(capaianPembelajaran ?? '').trim(),
        tujuanPembelajaran: Array.isArray(tujuanPembelajaran)
          ? tujuanPembelajaran.map((t) => String(t).trim()).filter(Boolean)
          : [],
        kktp: Number(kktp) || 75,
        assessments,
      });
      res.json(saved);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan pengaturan asesmen.');
    }
  });

  // Create Learning Material (Bahan Ajar Berbagi Siswa)
  app.post('/api/workspace/materials', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { classId, title, subject, faseKelas, mediaType, resourceUrl, fileName, description } = req.body ?? {};
      if (!classId || !title || !resourceUrl || !VALID_MATERIAL_MEDIA_TYPES.has(mediaType as LearningMaterialMediaType)) {
        return res.status(400).json({ error: 'Kelas, judul, jenis media, dan tautan/berkas bahan ajar wajib diisi.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      const created = await createLearningMaterial(user.id, {
        classId: Number(classId),
        title: String(title).trim(),
        subject: String(subject || '').trim(),
        faseKelas: String(faseKelas || '').trim(),
        mediaType: mediaType as LearningMaterialMediaType,
        resourceUrl: String(resourceUrl).trim(),
        fileName: typeof fileName === 'string' ? fileName.trim() : '',
        description: String(description ?? '').trim(),
      });
      res.status(201).json(created);
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menyimpan bahan ajar.');
    }
  });

  app.delete('/api/workspace/materials/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const materialId = Number(req.params.id);
      if (!Number.isInteger(materialId)) {
        return res.status(400).json({ error: 'ID bahan ajar tidak valid.' });
      }
      const user = await getOrCreateAndSeedUser(req.user!.uid, req.user!.email || '');
      await deleteLearningMaterial(user.id, materialId);
      res.json({ deleted: true });
    } catch (error: unknown) {
      sendWorkspaceError(res, error, 'Gagal menghapus bahan ajar.');
    }
  });

  // --- Server-Side Gemini AI Routes ---

  app.post('/api/ai/generate-doc', async (req, res) => {
    try {
      const {
        docType,
        faseKelas,
        subject,
        topic,
        timeAllocation,
        learningModel,
        teacherName,
        schoolName,
        adaptiveDifferentiation,
        visualLkpdMode,
      } = req.body ?? {};
      if (!docType || !VALID_DOC_TYPES.has(docType as DocType)) {
        return res.status(400).json({ error: 'Tipe dokumen ajar tidak valid.' });
      }
      if (!faseKelas?.trim() || !subject?.trim() || !topic?.trim()) {
        return res.status(400).json({ error: 'Jenjang/Kelas, Mata Pelajaran, dan Topik/Elemen CP wajib diisi.' });
      }

      const generated = await generateAdminDocument({
        docType: docType as DocType,
        faseKelas: String(faseKelas).trim(),
        subject: String(subject).trim(),
        topic: String(topic).trim(),
        timeAllocation: String(timeAllocation || '2 x 45 Menit').trim(),
        learningModel: String(learningModel || 'Problem Based Learning (PBL)').trim(),
        teacherName: typeof teacherName === 'string' ? teacherName.trim() : undefined,
        schoolName: typeof schoolName === 'string' ? schoolName.trim() : undefined,
        adaptiveDifferentiation: Boolean(adaptiveDifferentiation),
        visualLkpdMode: Boolean(visualLkpdMode),
      });

      res.json(generated);
    } catch (error: unknown) {
      console.error('Gemini generate-doc error:', error);
      const msg =
        error instanceof Error
          ? error.message
          : 'Gagal menghasilkan dokumen ajar dengan Gemini AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/generate-quiz', async (req, res) => {
    try {
      const { subject, faseKelas, topic, questionCount, questionType, cognitiveLevel } =
        req.body ?? {};
      if (!subject?.trim() || !topic?.trim()) {
        return res.status(400).json({ error: 'Mata Pelajaran dan Materi soal wajib diisi.' });
      }

      const generated = await generateQuizPackage({
        subject: String(subject).trim(),
        faseKelas: String(faseKelas || 'Fase E / Kelas X').trim(),
        topic: String(topic).trim(),
        questionCount: Number(questionCount) || 5,
        questionType: String(questionType || 'Pilihan Ganda').trim(),
        cognitiveLevel: String(cognitiveLevel || 'C1 - C6 (Proporsional HOTS)').trim(),
      });

      res.json(generated);
    } catch (error: unknown) {
      console.error('Gemini generate-quiz error:', error);
      const msg =
        error instanceof Error
          ? error.message
          : 'Gagal menyusun paket soal dengan Gemini AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/generate-report-narrative', async (req, res) => {
    try {
      const {
        studentName,
        subject,
        faseKelas,
        averageScore,
        predicateLabel,
        grades,
        anecdotalNotes,
        capaianPembelajaran,
        tujuanPembelajaran,
      } = req.body ?? {};
      if (!studentName || !subject) {
        return res.status(400).json({ error: 'Nama siswa dan mata pelajaran wajib diisi.' });
      }
      const generated = await generateReportNarrative({
        studentName: String(studentName),
        subject: String(subject),
        faseKelas: String(faseKelas || 'Fase E'),
        averageScore: Number(averageScore) || 0,
        predicateLabel: String(predicateLabel || 'Baik'),
        grades: grades || { tugas: 80, formatif: 80, sumatifLm: 80, sumatifAs: 80 },
        anecdotalNotes: Array.isArray(anecdotalNotes) ? anecdotalNotes : [],
        capaianPembelajaran: typeof capaianPembelajaran === 'string' ? capaianPembelajaran : undefined,
        tujuanPembelajaran: Array.isArray(tujuanPembelajaran) ? tujuanPembelajaran : undefined,
      });
      res.json(generated);
    } catch (error: unknown) {
      console.error('Gemini generate-report-narrative error:', error);
      const msg = error instanceof Error ? error.message : 'Gagal menyusun deskripsi rapor AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/generate-semester-evaluation', async (req, res) => {
    try {
      const {
        studentName,
        className,
        subject,
        faseKelas,
        averageScore,
        predicateLabel,
        attendanceSummary,
        tpAverages,
        anecdotalNotes,
        capaianPembelajaran,
      } = req.body ?? {};
      if (!studentName || !subject) {
        return res.status(400).json({ error: 'Nama siswa dan mata pelajaran wajib diisi.' });
      }
      const generated = await generateStudentSemesterEvaluation({
        studentName: String(studentName),
        className: String(className || '-'),
        subject: String(subject),
        faseKelas: String(faseKelas || 'Fase E'),
        averageScore: Number(averageScore) || 0,
        predicateLabel: String(predicateLabel || 'Baik'),
        attendanceSummary: String(attendanceSummary || '-'),
        tpAverages: Array.isArray(tpAverages) ? tpAverages : [],
        anecdotalNotes: Array.isArray(anecdotalNotes) ? anecdotalNotes : [],
        capaianPembelajaran: typeof capaianPembelajaran === 'string' ? capaianPembelajaran : undefined,
      });
      res.json(generated);
    } catch (error: unknown) {
      console.error('Gemini generate-semester-evaluation error:', error);
      const msg =
        error instanceof Error ? error.message : 'Gagal menyusun evaluasi 1 semester dengan AI.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/generate-interactive-quiz', async (req, res) => {
    try {
      const { gameMode, faseKelas, subject, titleHint, textContent, pdfBase64 } = req.body ?? {};
      if (!VALID_GAME_MODES.has(gameMode as GameMode)) {
        return res.status(400).json({ error: 'Mode gamifikasi tidak valid.' });
      }
      if (!textContent?.trim() && !pdfBase64) {
        return res.status(400).json({ error: 'Masukkan ringkasan materi atau unggah file PDF buku paket.' });
      }
      if (pdfBase64 && typeof pdfBase64 === 'string' && pdfBase64.length > 13_500_000) {
        return res.status(400).json({ error: 'Ukuran berkas PDF maksimal 10 MB.' });
      }
      const generated = await generateInteractiveGameQuiz({
        gameMode: gameMode as GameMode,
        faseKelas: String(faseKelas || 'Fase E / Kelas X').trim(),
        subject: String(subject || 'Umum').trim(),
        titleHint: typeof titleHint === 'string' ? titleHint.trim() : undefined,
        textContent: typeof textContent === 'string' ? textContent : undefined,
        pdfBase64: typeof pdfBase64 === 'string' ? pdfBase64 : undefined,
      });
      res.json(generated);
    } catch (error: unknown) {
      console.error('Gemini generate-interactive-quiz error:', error);
      const msg = error instanceof Error ? error.message : 'Gagal membuat kuis gamifikasi.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/polish-text', async (req, res) => {
    try {
      const { rawText, context } = req.body ?? {};
      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return res.status(400).json({ error: 'Teks yang ingin dirapikan wajib diisi.' });
      }
      const result = await polishDictatedText({
        rawText: rawText.trim(),
        context: typeof context === 'string' ? context : undefined,
      });
      res.json(result);
    } catch (error: unknown) {
      console.error('Gemini polish-text error:', error);
      const msg = error instanceof Error ? error.message : 'Gagal merapikan teks dikte.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { mimeType, audioBase64, context } = req.body ?? {};
      const cleanMime = String(mimeType || '').split(';')[0].trim();
      if (!ALLOWED_AUDIO_TYPES.has(cleanMime)) {
        return res.status(400).json({ error: 'Format audio tidak didukung.' });
      }
      if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length > 8_000_000) {
        return res.status(400).json({ error: 'Rekaman audio melebihi batas ukuran.' });
      }
      const result = await transcribeAndPolishAudio({
        mimeType: cleanMime,
        audioBase64,
        context: typeof context === 'string' ? context : undefined,
      });
      res.json(result);
    } catch (error: unknown) {
      console.error('Gemini transcribe error:', error);
      const msg = error instanceof Error ? error.message : 'Gagal mentranskripsi suara.';
      res.status(500).json({ error: msg });
    }
  });

  // Frontend serving (Vite dev middleware or production dist)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduCloud Guru server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduCloud Guru server:', err);
  process.exit(1);
});
