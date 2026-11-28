import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  anecdotalNotes,
  classSchedules,
  classes,
  gradebookConfigs,
  gtkAttendance,
  interactiveQuizzes,
  learningMaterials,
  mediaAssets,
  quizPackages,
  studentAttendance,
  studentGrades,
  studentScoreHistory,
  students,
  teachingDocuments,
  teachingJournals,
  users,
} from './schema.ts';
import {
  DEFAULT_AVATAR_URL,
  DEFAULT_KBM_PHOTO_URL,
  SEED_STUDENTS_TEMPLATE,
  createInitialDemoWorkspace,
} from '../utils/seedData.ts';

export class DatabaseUnavailableError extends Error {
  readonly code = 'DB_UNAVAILABLE';
  constructor(message = 'Database Cloud SQL belum terhubung.') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export function isDatabaseUnavailableError(error: unknown): boolean {
  if (error instanceof DatabaseUnavailableError) return true;
  const checkSingle = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const rec = err as { code?: unknown; message?: unknown };
    const code = typeof rec.code === 'string' ? rec.code : '';
    const msg = typeof rec.message === 'string' ? rec.message : '';
    if (
      code === 'ENOENT' ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      code === '57P03' ||
      code === 'DB_UNAVAILABLE'
    ) {
      return true;
    }
    if (
      msg.includes('connect ENOENT') ||
      msg.includes('connect ECONNREFUSED') ||
      msg.includes('Connection terminated unexpectedly') ||
      msg.includes('.s.PGSQL.') ||
      msg.includes('timeout exceeded when trying to connect')
    ) {
      return true;
    }
    return false;
  };
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (checkSingle(current)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export async function getOrCreateAndSeedUser(uid: string, email: string, displayName?: string) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    let userRow = existing[0];

    if (!userRow) {
      const inserted = await db
        .insert(users)
        .values({
          uid,
          email: email || 'guru@educloud.id',
          fullName: displayName || 'Guru Indonesia',
          nipNuptk: '',
          schoolName: 'SMA Negeri 1 Nusantara',
          faseKelas: 'Fase E / Kelas X',
          subject: 'Biologi',
          avatarUrl: DEFAULT_AVATAR_URL,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: email || 'guru@educloud.id', updatedAt: new Date() },
        })
        .returning();
      userRow = inserted[0];
    }

    // Seed initial class, 10 students, journals, schedules, anecdotal notes, score history & sample interactive quiz
    const userClasses = await db.select().from(classes).where(eq(classes.userId, userRow.id));
    if (userClasses.length === 0) {
      const demo = createInitialDemoWorkspace();
      const [createdClass] = await db
        .insert(classes)
        .values({
          userId: userRow.id,
          name: 'X Merdeka 1',
          fase: 'Fase E',
          academicYear: '2026/2027',
          subject: userRow.subject || 'Biologi',
          targetMeetings: 16,
        })
        .returning();

      const insertedStudents = await db
        .insert(students)
        .values(
          SEED_STUDENTS_TEMPLATE.map((s) => ({
            userId: userRow.id,
            classId: createdClass.id,
            nis: s.nis,
            fullName: s.fullName,
            gender: s.gender,
          }))
        )
        .returning();

      const insertedSchedules = await db
        .insert(classSchedules)
        .values(
          demo.schedules.map((sch) => ({
            userId: userRow.id,
            classId: createdClass.id,
            dayOfWeek: sch.dayOfWeek,
            lessonHours: sch.lessonHours,
            jpCount: sch.jpCount,
            subject: userRow.subject || sch.subject,
            plannedTopic: sch.plannedTopic,
          }))
        )
        .returning();

      const insertedJournals: Array<typeof teachingJournals.$inferSelect> = [];
      for (let jIdx = 0; jIdx < demo.journals.length; jIdx++) {
        const j = demo.journals[jIdx];
        const [createdJournal] = await db
          .insert(teachingJournals)
          .values({
            userId: userRow.id,
            classId: createdClass.id,
            scheduleId: insertedSchedules[jIdx]?.id ?? null,
            date: j.date,
            lessonHours: j.lessonHours,
            jpCount: j.jpCount,
            topic: j.topic,
            activities: j.activities,
            reflection: j.reflection,
            masteryStatus: j.masteryStatus || 'Tuntas',
            photoUrl: DEFAULT_KBM_PHOTO_URL,
          })
          .returning();

        insertedJournals.push(createdJournal);

        await db.insert(studentAttendance).values(
          insertedStudents.map((st, sIdx) => ({
            userId: userRow.id,
            journalId: createdJournal.id,
            studentId: st.id,
            classId: createdClass.id,
            date: j.date,
            status: jIdx === 0 && sIdx === 4 ? 'I' : jIdx === 1 && sIdx === 7 ? 'S' : 'H',
            note: '',
          }))
        );
      }

      await db.insert(studentGrades).values(
        insertedStudents.map((st, idx) => {
          const sample = demo.grades[idx] ?? { tugas: 82, formatif: 80, sumatifLm: 84, sumatifAs: 85 };
          return {
            userId: userRow.id,
            classId: createdClass.id,
            studentId: st.id,
            subject: userRow.subject || 'Biologi',
            tugas: sample.tugas,
            formatif: sample.formatif,
            sumatifLm: sample.sumatifLm,
            sumatifAs: sample.sumatifAs,
          };
        })
      );

      // Seed anecdotal notes mapped to inserted students
      const studentIdxMap = new Map<number, number>();
      insertedStudents.forEach((st, idx) => studentIdxMap.set(idx + 1, st.id));

      await db.insert(anecdotalNotes).values(
        demo.anecdotalNotes.map((n) => ({
          userId: userRow.id,
          classId: createdClass.id,
          studentId: studentIdxMap.get(n.studentId) ?? insertedStudents[0].id,
          journalId: insertedJournals[0]?.id ?? null,
          date: n.date,
          category: n.category,
          sentiment: n.sentiment,
          note: n.note,
        }))
      );

      // Seed score history mapped to inserted students (Dimas idx 4 & Irfan idx 8 drop twice)
      await db.insert(studentScoreHistory).values(
        demo.scoreHistory.map((h) => ({
          userId: userRow.id,
          classId: createdClass.id,
          studentId: studentIdxMap.get(h.studentId) ?? insertedStudents[0].id,
          materialTitle: h.materialTitle,
          assessmentDate: h.assessmentDate,
          score: h.score,
        }))
      );

      await db.insert(gtkAttendance).values(
        demo.gtkAttendance.map((g) => ({
          userId: userRow.id,
          date: g.date,
          checkInTime: g.checkInTime,
          checkOutTime: g.checkOutTime,
          status: g.status,
          notes: g.notes,
        }))
      );

      for (const doc of demo.documents) {
        await db.insert(teachingDocuments).values({
          userId: userRow.id,
          docType: doc.docType,
          title: doc.title,
          faseKelas: doc.faseKelas,
          subject: doc.subject,
          topic: doc.topic,
          timeAllocation: doc.timeAllocation,
          learningModel: doc.learningModel,
          isAdaptive: doc.isAdaptive ? 1 : 0,
          contentHtml: doc.contentHtml,
        });
      }

      for (const q of demo.quizzes) {
        await db.insert(quizPackages).values({
          userId: userRow.id,
          title: q.title,
          subject: q.subject,
          faseKelas: q.faseKelas,
          questionType: q.questionType,
          cognitiveLevel: q.cognitiveLevel,
          questionCount: q.questionCount,
          contentJson: JSON.stringify(q.data),
        });
      }

      for (const iq of demo.interactiveQuizzes) {
        const uniqueCode = `${iq.shareCode}-${userRow.id}`;
        await db.insert(interactiveQuizzes).values({
          userId: userRow.id,
          shareCode: uniqueCode,
          title: iq.title,
          subject: iq.subject,
          faseKelas: iq.faseKelas,
          gameMode: iq.gameMode,
          sourceSummary: iq.sourceSummary,
          contentJson: JSON.stringify(iq.data),
        });
      }

      for (const cfg of demo.gradebookConfigs) {
        await db.insert(gradebookConfigs).values({
          userId: userRow.id,
          classId: createdClass.id,
          subject: userRow.subject || cfg.subject,
          capaianPembelajaran: cfg.capaianPembelajaran,
          tujuanPembelajaranJson: JSON.stringify(cfg.tujuanPembelajaran),
          kktp: cfg.kktp,
          assessmentsJson: JSON.stringify(cfg.assessments),
        });
      }

      for (const mat of demo.learningMaterials) {
        await db.insert(learningMaterials).values({
          userId: userRow.id,
          shareCode: `${mat.shareCode}-${userRow.id}`,
          classId: createdClass.id,
          title: mat.title,
          subject: userRow.subject || mat.subject,
          faseKelas: mat.faseKelas,
          mediaType: mat.mediaType,
          resourceUrl: mat.resourceUrl,
          fileName: mat.fileName || '',
          description: mat.description,
        });
      }
    }

    return userRow;
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      console.warn('Cloud SQL unavailable in getOrCreateAndSeedUser (returning 503 fallback).');
      throw new DatabaseUnavailableError();
    }
    console.error('Database error in getOrCreateAndSeedUser:', error);
    throw new Error('Gagal menyiapkan data akun guru.', { cause: error });
  }
}

export async function getWorkspaceBundle(userId: number) {
  try {
    const [
      profileRows,
      classRows,
      studentRows,
      journalRows,
      attendanceRows,
      gtkRows,
      docRows,
      quizRows,
      gradeRows,
      gradebookConfigRows,
      scheduleRows,
      anecdotalRows,
      scoreHistoryRows,
      interactiveQuizRows,
      learningMaterialRows,
    ] = await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(classes).where(eq(classes.userId, userId)).orderBy(classes.id),
      db.select().from(students).where(eq(students.userId, userId)).orderBy(students.id),
      db
        .select()
        .from(teachingJournals)
        .where(eq(teachingJournals.userId, userId))
        .orderBy(desc(teachingJournals.date), desc(teachingJournals.id)),
      db.select().from(studentAttendance).where(eq(studentAttendance.userId, userId)),
      db.select().from(gtkAttendance).where(eq(gtkAttendance.userId, userId)).orderBy(desc(gtkAttendance.date)),
      db.select().from(teachingDocuments).where(eq(teachingDocuments.userId, userId)).orderBy(desc(teachingDocuments.id)),
      db.select().from(quizPackages).where(eq(quizPackages.userId, userId)).orderBy(desc(quizPackages.id)),
      db.select().from(studentGrades).where(eq(studentGrades.userId, userId)),
      db.select().from(gradebookConfigs).where(eq(gradebookConfigs.userId, userId)).orderBy(gradebookConfigs.id),
      db.select().from(classSchedules).where(eq(classSchedules.userId, userId)).orderBy(classSchedules.id),
      db
        .select()
        .from(anecdotalNotes)
        .where(eq(anecdotalNotes.userId, userId))
        .orderBy(desc(anecdotalNotes.date), desc(anecdotalNotes.id)),
      db
        .select()
        .from(studentScoreHistory)
        .where(eq(studentScoreHistory.userId, userId))
        .orderBy(studentScoreHistory.assessmentDate, studentScoreHistory.id),
      db
        .select()
        .from(interactiveQuizzes)
        .where(eq(interactiveQuizzes.userId, userId))
        .orderBy(desc(interactiveQuizzes.id)),
      db
        .select()
        .from(learningMaterials)
        .where(eq(learningMaterials.userId, userId))
        .orderBy(desc(learningMaterials.id)),
    ]);

    return {
      profile: profileRows[0],
      classes: classRows,
      students: studentRows,
      journals: journalRows.map((j) => ({
        ...j,
        createdAt: j.createdAt ? j.createdAt.toISOString() : undefined,
      })),
      attendance: attendanceRows,
      gtkAttendance: gtkRows,
      documents: docRows.map((d) => ({
        id: d.id,
        docType: d.docType,
        title: d.title,
        faseKelas: d.faseKelas,
        subject: d.subject,
        topic: d.topic,
        timeAllocation: d.timeAllocation,
        learningModel: d.learningModel,
        isAdaptive: d.isAdaptive === 1,
        contentHtml: d.contentHtml,
        createdAt: d.createdAt ? d.createdAt.toISOString() : new Date().toISOString(),
      })),
      quizzes: quizRows.map((q) => ({
        id: q.id,
        title: q.title,
        subject: q.subject,
        faseKelas: q.faseKelas,
        questionType: q.questionType,
        cognitiveLevel: q.cognitiveLevel,
        questionCount: q.questionCount,
        data: JSON.parse(q.contentJson),
        createdAt: q.createdAt ? q.createdAt.toISOString() : new Date().toISOString(),
      })),
      grades: gradeRows.map((g) => ({
        id: g.id,
        classId: g.classId,
        studentId: g.studentId,
        subject: g.subject,
        tugas: g.tugas,
        formatif: g.formatif,
        sumatifLm: g.sumatifLm,
        sumatifAs: g.sumatifAs,
        scoresJson: (() => {
          try {
            return JSON.parse(g.scoresJson || '{}');
          } catch {
            return {};
          }
        })(),
      })),
      gradebookConfigs: gradebookConfigRows.map((cfg) => ({
        id: cfg.id,
        classId: cfg.classId,
        subject: cfg.subject,
        capaianPembelajaran: cfg.capaianPembelajaran,
        tujuanPembelajaran: (() => {
          try {
            return JSON.parse(cfg.tujuanPembelajaranJson || '[]');
          } catch {
            return [];
          }
        })(),
        kktp: cfg.kktp,
        assessments: (() => {
          try {
            return JSON.parse(cfg.assessmentsJson || '[]');
          } catch {
            return [];
          }
        })(),
        updatedAt: cfg.updatedAt ? cfg.updatedAt.toISOString() : undefined,
      })),
      schedules: scheduleRows,
      anecdotalNotes: anecdotalRows.map((n) => ({
        ...n,
        createdAt: n.createdAt ? n.createdAt.toISOString() : undefined,
      })),
      scoreHistory: scoreHistoryRows,
      interactiveQuizzes: interactiveQuizRows.map((iq) => ({
        id: iq.id,
        shareCode: iq.shareCode,
        title: iq.title,
        subject: iq.subject,
        faseKelas: iq.faseKelas,
        gameMode: iq.gameMode,
        sourceSummary: iq.sourceSummary,
        data: JSON.parse(iq.contentJson),
        createdAt: iq.createdAt ? iq.createdAt.toISOString() : new Date().toISOString(),
      })),
      learningMaterials: learningMaterialRows.map((m) => ({
        id: m.id,
        shareCode: m.shareCode,
        classId: m.classId,
        title: m.title,
        subject: m.subject,
        faseKelas: m.faseKelas,
        mediaType: m.mediaType,
        resourceUrl: m.resourceUrl,
        fileName: m.fileName,
        description: m.description,
        createdAt: m.createdAt ? m.createdAt.toISOString() : new Date().toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database error in getWorkspaceBundle:', error);
    throw new Error('Gagal memuat data workspace guru.', { cause: error });
  }
}

export async function updateGtkProfile(
  userId: number,
  data: {
    fullName: string;
    nipNuptk: string;
    schoolName: string;
    faseKelas: string;
    subject: string;
    avatarUrl?: string;
    spreadsheetId?: string;
    spreadsheetUrl?: string;
  }
) {
  try {
    const [updated] = await db
      .update(users)
      .set({
        fullName: data.fullName,
        nipNuptk: data.nipNuptk,
        schoolName: data.schoolName,
        faseKelas: data.faseKelas,
        subject: data.subject,
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(data.spreadsheetId !== undefined ? { spreadsheetId: data.spreadsheetId } : {}),
        ...(data.spreadsheetUrl !== undefined ? { spreadsheetUrl: data.spreadsheetUrl } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return updated;
  } catch (error) {
    console.error('Database error in updateGtkProfile:', error);
    throw new Error('Gagal memperbarui profil GTK.', { cause: error });
  }
}

export async function createClass(
  userId: number,
  data: { name: string; fase: string; academicYear: string; subject: string; targetMeetings: number }
) {
  try {
    const [created] = await db
      .insert(classes)
      .values({ userId, ...data })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createClass:', error);
    throw new Error('Gagal menambahkan kelas baru.', { cause: error });
  }
}

export async function createClassesBatch(
  userId: number,
  items: Array<{ name: string; fase: string; academicYear: string; subject: string; targetMeetings: number }>
) {
  try {
    if (items.length === 0) return [];
    const inserted = await db
      .insert(classes)
      .values(items.map((item) => ({ userId, ...item })))
      .returning();
    return inserted;
  } catch (error) {
    console.error('Database error in createClassesBatch:', error);
    throw new Error('Gagal mengimpor data kelas.', { cause: error });
  }
}

export async function createStudent(
  userId: number,
  data: { classId: number; nis: string; fullName: string; gender: 'L' | 'P' }
) {
  try {
    const ownedClass = await db
      .select()
      .from(classes)
      .where(and(eq(classes.id, data.classId), eq(classes.userId, userId)))
      .limit(1);
    if (!ownedClass[0]) {
      throw new Error('Kelas tidak ditemukan.');
    }

    const [created] = await db
      .insert(students)
      .values({ userId, ...data })
      .returning();

    await db.insert(studentGrades).values({
      userId,
      classId: data.classId,
      studentId: created.id,
      subject: ownedClass[0].subject,
      tugas: 0,
      formatif: 0,
      sumatifLm: 0,
      sumatifAs: 0,
      scoresJson: '{}',
    });

    return created;
  } catch (error) {
    console.error('Database error in createStudent:', error);
    throw new Error('Gagal menambahkan data siswa.', { cause: error });
  }
}

export async function createStudentsBatch(
  userId: number,
  items: Array<{ classId: number; nis: string; fullName: string; gender: 'L' | 'P' }>
) {
  try {
    if (items.length === 0) return [];
    const userClasses = await db.select().from(classes).where(eq(classes.userId, userId));
    const classMap = new Map(userClasses.map((c) => [c.id, c]));

    const validItems = items.filter((item) => classMap.has(item.classId));
    if (validItems.length === 0) {
      throw new Error('Kelas tujuan siswa tidak ditemukan.');
    }

    const inserted = await db
      .insert(students)
      .values(validItems.map((item) => ({ userId, ...item })))
      .returning();

    await db.insert(studentGrades).values(
      inserted.map((st) => ({
        userId,
        classId: st.classId,
        studentId: st.id,
        subject: classMap.get(st.classId)?.subject || 'Umum',
        tugas: 0,
        formatif: 0,
        sumatifLm: 0,
        sumatifAs: 0,
        scoresJson: '{}',
      }))
    );

    return inserted;
  } catch (error) {
    console.error('Database error in createStudentsBatch:', error);
    throw new Error('Gagal mengimpor data siswa.', { cause: error });
  }
}

export async function createJournalWithAttendance(
  userId: number,
  data: {
    classId: number;
    scheduleId?: number | null;
    date: string;
    lessonHours: string;
    jpCount: number;
    topic: string;
    activities: string;
    reflection: string;
    masteryStatus?: 'Tuntas' | 'Perlu Remedial';
    photoUrl: string;
    attendanceList: Array<{ studentId: number; status: 'H' | 'S' | 'I' | 'A'; note?: string }>;
  }
) {
  try {
    const ownedClass = await db
      .select()
      .from(classes)
      .where(and(eq(classes.id, data.classId), eq(classes.userId, userId)))
      .limit(1);
    if (!ownedClass[0]) {
      throw new Error('Kelas tidak ditemukan.');
    }

    const [journal] = await db
      .insert(teachingJournals)
      .values({
        userId,
        classId: data.classId,
        scheduleId: data.scheduleId ?? null,
        date: data.date,
        lessonHours: data.lessonHours,
        jpCount: data.jpCount,
        topic: data.topic,
        activities: data.activities,
        reflection: data.reflection,
        masteryStatus: data.masteryStatus === 'Perlu Remedial' ? 'Perlu Remedial' : 'Tuntas',
        photoUrl: data.photoUrl,
      })
      .returning();

    let savedAttendance: Array<typeof studentAttendance.$inferSelect> = [];
    if (data.attendanceList.length > 0) {
      savedAttendance = await db
        .insert(studentAttendance)
        .values(
          data.attendanceList.map((item) => ({
            userId,
            journalId: journal.id,
            studentId: item.studentId,
            classId: data.classId,
            date: data.date,
            status: item.status,
            note: item.note ?? '',
          }))
        )
        .returning();
    }

    return { journal, attendance: savedAttendance };
  } catch (error) {
    console.error('Database error in createJournalWithAttendance:', error);
    throw new Error('Gagal menyimpan jurnal mengajar dan presensi.', { cause: error });
  }
}

export async function createSchedule(
  userId: number,
  data: {
    classId: number;
    dayOfWeek: string;
    lessonHours: string;
    jpCount: number;
    subject: string;
    plannedTopic: string;
  }
) {
  try {
    const ownedClass = await db
      .select()
      .from(classes)
      .where(and(eq(classes.id, data.classId), eq(classes.userId, userId)))
      .limit(1);
    if (!ownedClass[0]) {
      throw new Error('Kelas tidak ditemukan.');
    }
    const [created] = await db
      .insert(classSchedules)
      .values({ userId, ...data })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createSchedule:', error);
    throw new Error('Gagal menyimpan jadwal pelajaran.', { cause: error });
  }
}

export async function createAnecdotalNote(
  userId: number,
  data: {
    classId: number;
    studentId: number;
    journalId?: number | null;
    date: string;
    category: string;
    sentiment: 'positif' | 'perhatian';
    note: string;
  }
) {
  try {
    const ownedStudent = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.studentId), eq(students.userId, userId)))
      .limit(1);
    if (!ownedStudent[0]) {
      throw new Error('Siswa tidak ditemukan.');
    }
    const [created] = await db
      .insert(anecdotalNotes)
      .values({
        userId,
        classId: data.classId,
        studentId: data.studentId,
        journalId: data.journalId ?? null,
        date: data.date,
        category: data.category,
        sentiment: data.sentiment === 'perhatian' ? 'perhatian' : 'positif',
        note: data.note,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createAnecdotalNote:', error);
    throw new Error('Gagal menyimpan catatan anekdot siswa.', { cause: error });
  }
}

export async function createStudentScorePoint(
  userId: number,
  data: {
    classId: number;
    studentId: number;
    materialTitle: string;
    assessmentDate: string;
    score: number;
  }
) {
  try {
    const ownedStudent = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.studentId), eq(students.userId, userId)))
      .limit(1);
    if (!ownedStudent[0]) {
      throw new Error('Siswa tidak ditemukan.');
    }
    const [created] = await db
      .insert(studentScoreHistory)
      .values({
        userId,
        classId: data.classId,
        studentId: data.studentId,
        materialTitle: data.materialTitle,
        assessmentDate: data.assessmentDate,
        score: data.score,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in createStudentScorePoint:', error);
    throw new Error('Gagal menyimpan riwayat skor materi.', { cause: error });
  }
}

export async function upsertGtkAttendance(
  userId: number,
  data: {
    date: string;
    checkInTime: string;
    checkOutTime: string;
    status: 'Hadir' | 'Dinas Luar' | 'Izin';
    notes: string;
  }
) {
  try {
    const existing = await db
      .select()
      .from(gtkAttendance)
      .where(and(eq(gtkAttendance.userId, userId), eq(gtkAttendance.date, data.date)))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(gtkAttendance)
        .set({
          checkInTime: data.checkInTime || existing[0].checkInTime,
          checkOutTime: data.checkOutTime || existing[0].checkOutTime,
          status: data.status,
          notes: data.notes,
        })
        .where(eq(gtkAttendance.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(gtkAttendance)
      .values({ userId, ...data })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in upsertGtkAttendance:', error);
    throw new Error('Gagal menyimpan presensi GTK.', { cause: error });
  }
}

export async function saveTeachingDocument(
  userId: number,
  data: {
    id?: number;
    docType: string;
    title: string;
    faseKelas: string;
    subject: string;
    topic: string;
    timeAllocation: string;
    learningModel: string;
    isAdaptive?: boolean;
    contentHtml: string;
  }
) {
  try {
    if (data.id) {
      const [updated] = await db
        .update(teachingDocuments)
        .set({
          docType: data.docType,
          title: data.title,
          faseKelas: data.faseKelas,
          subject: data.subject,
          topic: data.topic,
          timeAllocation: data.timeAllocation,
          learningModel: data.learningModel,
          isAdaptive: data.isAdaptive ? 1 : 0,
          contentHtml: data.contentHtml,
          updatedAt: new Date(),
        })
        .where(and(eq(teachingDocuments.id, data.id), eq(teachingDocuments.userId, userId)))
        .returning();
      if (updated) return updated;
    }

    const [created] = await db
      .insert(teachingDocuments)
      .values({
        userId,
        docType: data.docType,
        title: data.title,
        faseKelas: data.faseKelas,
        subject: data.subject,
        topic: data.topic,
        timeAllocation: data.timeAllocation,
        learningModel: data.learningModel,
        isAdaptive: data.isAdaptive ? 1 : 0,
        contentHtml: data.contentHtml,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in saveTeachingDocument:', error);
    throw new Error('Gagal menyimpan dokumen ajar.', { cause: error });
  }
}

export async function deleteTeachingDocument(userId: number, id: number) {
  try {
    await db
      .delete(teachingDocuments)
      .where(and(eq(teachingDocuments.id, id), eq(teachingDocuments.userId, userId)));
  } catch (error) {
    console.error('Database error in deleteTeachingDocument:', error);
    throw new Error('Gagal menghapus dokumen ajar.', { cause: error });
  }
}

export async function saveQuizPackage(
  userId: number,
  data: {
    title: string;
    subject: string;
    faseKelas: string;
    questionType: string;
    cognitiveLevel: string;
    questionCount: number;
    contentJson: string;
  }
) {
  try {
    const [created] = await db
      .insert(quizPackages)
      .values({ userId, ...data })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in saveQuizPackage:', error);
    throw new Error('Gagal menyimpan paket soal.', { cause: error });
  }
}

export async function saveInteractiveQuiz(
  userId: number,
  data: {
    title: string;
    subject: string;
    faseKelas: string;
    gameMode: 'trivia' | 'race' | 'simulation';
    sourceSummary: string;
    contentJson: string;
  }
) {
  try {
    const slug = data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const shareCode = `${slug || 'kuis'}-${Math.random().toString(36).slice(2, 7)}`;

    const [created] = await db
      .insert(interactiveQuizzes)
      .values({
        userId,
        shareCode,
        title: data.title,
        subject: data.subject,
        faseKelas: data.faseKelas,
        gameMode: data.gameMode,
        sourceSummary: data.sourceSummary,
        contentJson: data.contentJson,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in saveInteractiveQuiz:', error);
    throw new Error('Gagal menyimpan kuis gamifikasi.', { cause: error });
  }
}

export async function getInteractiveQuizByShareCode(shareCode: string) {
  try {
    const rows = await db
      .select({
        id: interactiveQuizzes.id,
        shareCode: interactiveQuizzes.shareCode,
        title: interactiveQuizzes.title,
        subject: interactiveQuizzes.subject,
        faseKelas: interactiveQuizzes.faseKelas,
        gameMode: interactiveQuizzes.gameMode,
        contentJson: interactiveQuizzes.contentJson,
        createdAt: interactiveQuizzes.createdAt,
      })
      .from(interactiveQuizzes)
      .where(eq(interactiveQuizzes.shareCode, shareCode))
      .limit(1);

    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      shareCode: row.shareCode,
      title: row.title,
      subject: row.subject,
      faseKelas: row.faseKelas,
      gameMode: row.gameMode,
      data: JSON.parse(row.contentJson),
      createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    console.error('Database error in getInteractiveQuizByShareCode:', error);
    throw new Error('Gagal memuat kuis interaktif.', { cause: error });
  }
}

export async function upsertStudentGrades(
  userId: number,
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
) {
  try {
    const results = [];
    for (const item of items) {
      const existing = await db
        .select()
        .from(studentGrades)
        .where(
          and(
            eq(studentGrades.userId, userId),
            eq(studentGrades.classId, classId),
            eq(studentGrades.studentId, item.studentId)
          )
        )
        .limit(1);

      const serializedScores = JSON.stringify(item.scoresJson ?? {});

      if (existing[0]) {
        const [updated] = await db
          .update(studentGrades)
          .set({
            subject,
            tugas: item.tugas,
            formatif: item.formatif,
            sumatifLm: item.sumatifLm,
            sumatifAs: item.sumatifAs,
            scoresJson: serializedScores,
            updatedAt: new Date(),
          })
          .where(eq(studentGrades.id, existing[0].id))
          .returning();
        results.push({ ...updated, scoresJson: item.scoresJson ?? {} });
      } else {
        const [inserted] = await db
          .insert(studentGrades)
          .values({
            userId,
            classId,
            studentId: item.studentId,
            subject,
            tugas: item.tugas,
            formatif: item.formatif,
            sumatifLm: item.sumatifLm,
            sumatifAs: item.sumatifAs,
            scoresJson: serializedScores,
          })
          .returning();
        results.push({ ...inserted, scoresJson: item.scoresJson ?? {} });
      }
    }
    return results;
  } catch (error) {
    console.error('Database error in upsertStudentGrades:', error);
    throw new Error('Gagal menyimpan pembaruan nilai siswa.', { cause: error });
  }
}

export async function upsertGradebookConfig(
  userId: number,
  data: {
    classId: number;
    subject: string;
    capaianPembelajaran: string;
    tujuanPembelajaran: string[];
    kktp: number;
    assessments: Array<{ key: string; label: string; category: string; weight: number }>;
  }
) {
  try {
    const existing = await db
      .select()
      .from(gradebookConfigs)
      .where(and(eq(gradebookConfigs.userId, userId), eq(gradebookConfigs.classId, data.classId)))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(gradebookConfigs)
        .set({
          subject: data.subject,
          capaianPembelajaran: data.capaianPembelajaran,
          tujuanPembelajaranJson: JSON.stringify(data.tujuanPembelajaran),
          kktp: data.kktp,
          assessmentsJson: JSON.stringify(data.assessments),
          updatedAt: new Date(),
        })
        .where(eq(gradebookConfigs.id, existing[0].id))
        .returning();
      return {
        ...updated,
        tujuanPembelajaran: data.tujuanPembelajaran,
        assessments: data.assessments,
        updatedAt: updated.updatedAt ? updated.updatedAt.toISOString() : undefined,
      };
    }

    const [created] = await db
      .insert(gradebookConfigs)
      .values({
        userId,
        classId: data.classId,
        subject: data.subject,
        capaianPembelajaran: data.capaianPembelajaran,
        tujuanPembelajaranJson: JSON.stringify(data.tujuanPembelajaran),
        kktp: data.kktp,
        assessmentsJson: JSON.stringify(data.assessments),
      })
      .returning();

    return {
      ...created,
      tujuanPembelajaran: data.tujuanPembelajaran,
      assessments: data.assessments,
      updatedAt: created.updatedAt ? created.updatedAt.toISOString() : undefined,
    };
  } catch (error) {
    console.error('Database error in upsertGradebookConfig:', error);
    throw new Error('Gagal menyimpan pengaturan asesmen & CP/TP.', { cause: error });
  }
}

export async function createLearningMaterial(
  userId: number,
  data: {
    classId: number;
    title: string;
    subject: string;
    faseKelas: string;
    mediaType: 'video' | 'pdf_doc' | 'canva' | 'website';
    resourceUrl: string;
    fileName?: string;
    description: string;
  }
) {
  try {
    const slug = data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const shareCode = `ajar-${slug || 'materi'}-${Math.random().toString(36).slice(2, 7)}`;

    const [created] = await db
      .insert(learningMaterials)
      .values({
        userId,
        shareCode,
        classId: data.classId,
        title: data.title,
        subject: data.subject,
        faseKelas: data.faseKelas,
        mediaType: data.mediaType,
        resourceUrl: data.resourceUrl,
        fileName: data.fileName || '',
        description: data.description,
      })
      .returning();

    return {
      ...created,
      createdAt: created.createdAt ? created.createdAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    console.error('Database error in createLearningMaterial:', error);
    throw new Error('Gagal menyimpan bahan ajar.', { cause: error });
  }
}

export async function deleteLearningMaterial(userId: number, id: number) {
  try {
    await db
      .delete(learningMaterials)
      .where(and(eq(learningMaterials.id, id), eq(learningMaterials.userId, userId)));
  } catch (error) {
    console.error('Database error in deleteLearningMaterial:', error);
    throw new Error('Gagal menghapus bahan ajar.', { cause: error });
  }
}

export async function getLearningMaterialByShareCode(shareCode: string) {
  try {
    const rows = await db
      .select()
      .from(learningMaterials)
      .where(eq(learningMaterials.shareCode, shareCode))
      .limit(1);
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id,
      shareCode: row.shareCode,
      classId: row.classId,
      title: row.title,
      subject: row.subject,
      faseKelas: row.faseKelas,
      mediaType: row.mediaType,
      resourceUrl: row.resourceUrl,
      fileName: row.fileName,
      description: row.description,
      createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    console.error('Database error in getLearningMaterialByShareCode:', error);
    throw new Error('Gagal memuat bahan ajar siswa.', { cause: error });
  }
}

export async function saveMediaAsset(
  userId: number,
  data: { mimeType: string; dataBase64: string; filename: string }
) {
  try {
    const [created] = await db
      .insert(mediaAssets)
      .values({ userId, ...data })
      .returning();
    return created;
  } catch (error) {
    console.error('Database error in saveMediaAsset:', error);
    throw new Error('Gagal mengunggah media dokumentasi.', { cause: error });
  }
}

export async function getMediaAssetById(id: number) {
  try {
    const rows = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database error in getMediaAssetById:', error);
    throw new Error('Gagal membaca media dokumentasi.', { cause: error });
  }
}
