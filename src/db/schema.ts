import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default('Guru Indonesia'),
  nipNuptk: text('nip_nuptk').notNull().default(''),
  schoolName: text('school_name').notNull().default('SMA Negeri 1 Nusantara'),
  faseKelas: text('fase_kelas').notNull().default('Fase E / Kelas X'),
  subject: text('subject').notNull().default('Biologi'),
  avatarUrl: text('avatar_url').notNull().default(''),
  spreadsheetId: text('spreadsheet_id').notNull().default(''),
  spreadsheetUrl: text('spreadsheet_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  fase: text('fase').notNull(),
  academicYear: text('academic_year').notNull().default('2026/2027'),
  subject: text('subject').notNull(),
  targetMeetings: integer('target_meetings').notNull().default(16),
  createdAt: timestamp('created_at').defaultNow(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  nis: text('nis').notNull(),
  fullName: text('full_name').notNull(),
  gender: text('gender').notNull().default('L'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const teachingJournals = pgTable('teaching_journals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  scheduleId: integer('schedule_id'),
  date: text('date').notNull(),
  lessonHours: text('lesson_hours').notNull(),
  jpCount: integer('jp_count').notNull().default(2),
  topic: text('topic').notNull(),
  activities: text('activities').notNull(),
  reflection: text('reflection').notNull().default(''),
  masteryStatus: text('mastery_status').notNull().default('Tuntas'),
  photoUrl: text('photo_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const studentAttendance = pgTable('student_attendance', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  journalId: integer('journal_id')
    .references(() => teachingJournals.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  status: text('status').notNull(), // 'H' | 'S' | 'I' | 'A'
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const gtkAttendance = pgTable('gtk_attendance', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  checkInTime: text('check_in_time').notNull().default(''),
  checkOutTime: text('check_out_time').notNull().default(''),
  status: text('status').notNull().default('Hadir'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const teachingDocuments = pgTable('teaching_documents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').notNull(), // 'modul_ajar' | 'prota' | 'promes' | 'lkpd'
  title: text('title').notNull(),
  faseKelas: text('fase_kelas').notNull(),
  subject: text('subject').notNull(),
  topic: text('topic').notNull(),
  timeAllocation: text('time_allocation').notNull(),
  learningModel: text('learning_model').notNull(),
  isAdaptive: integer('is_adaptive').notNull().default(0),
  contentHtml: text('content_html').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const quizPackages = pgTable('quiz_packages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  faseKelas: text('fase_kelas').notNull(),
  questionType: text('question_type').notNull(),
  cognitiveLevel: text('cognitive_level').notNull(),
  questionCount: integer('question_count').notNull(),
  contentJson: text('content_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const studentGrades = pgTable('student_grades', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  subject: text('subject').notNull(),
  tugas: integer('tugas').notNull().default(0),
  formatif: integer('formatif').notNull().default(0),
  sumatifLm: integer('sumatif_lm').notNull().default(0),
  sumatifAs: integer('sumatif_as').notNull().default(0),
  scoresJson: text('scores_json').notNull().default('{}'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const classSchedules = pgTable('class_schedules', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  dayOfWeek: text('day_of_week').notNull(),
  lessonHours: text('lesson_hours').notNull(),
  jpCount: integer('jp_count').notNull().default(2),
  subject: text('subject').notNull(),
  plannedTopic: text('planned_topic').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const anecdotalNotes = pgTable('anecdotal_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  journalId: integer('journal_id'),
  date: text('date').notNull(),
  category: text('category').notNull(),
  sentiment: text('sentiment').notNull().default('positif'),
  note: text('note').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const studentScoreHistory = pgTable('student_score_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  materialTitle: text('material_title').notNull(),
  assessmentDate: text('assessment_date').notNull(),
  score: integer('score').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const interactiveQuizzes = pgTable('interactive_quizzes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  shareCode: text('share_code').notNull().unique(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  faseKelas: text('fase_kelas').notNull(),
  gameMode: text('game_mode').notNull(), // 'trivia' | 'race' | 'simulation'
  sourceSummary: text('source_summary').notNull().default(''),
  contentJson: text('content_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const mediaAssets = pgTable('media_assets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  filename: text('filename').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const gradebookConfigs = pgTable('gradebook_configs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  subject: text('subject').notNull(),
  capaianPembelajaran: text('capaian_pembelajaran').notNull().default(''),
  tujuanPembelajaranJson: text('tujuan_pembelajaran_json').notNull().default('[]'),
  kktp: integer('kktp').notNull().default(75),
  assessmentsJson: text('assessments_json').notNull().default('[]'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const learningMaterials = pgTable('learning_materials', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  shareCode: text('share_code').notNull().unique(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  faseKelas: text('fase_kelas').notNull(),
  mediaType: text('media_type').notNull(), // 'video' | 'pdf_doc' | 'canva' | 'website'
  resourceUrl: text('resource_url').notNull(),
  fileName: text('file_name').notNull().default(''),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  classes: many(classes),
  journals: many(teachingJournals),
  documents: many(teachingDocuments),
  quizzes: many(quizPackages),
  schedules: many(classSchedules),
  anecdotalNotes: many(anecdotalNotes),
  scoreHistory: many(studentScoreHistory),
  interactiveQuizzes: many(interactiveQuizzes),
  gradebookConfigs: many(gradebookConfigs),
  learningMaterials: many(learningMaterials),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  owner: one(users, { fields: [classes.userId], references: [users.id] }),
  students: many(students),
  journals: many(teachingJournals),
  schedules: many(classSchedules),
  gradebookConfigs: many(gradebookConfigs),
  learningMaterials: many(learningMaterials),
}));
