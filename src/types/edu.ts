export type AttendanceCode = 'H' | 'S' | 'I' | 'A';

export type DocType = 'modul_ajar' | 'prota' | 'promes' | 'lkpd';

export type MasteryStatus = 'Tuntas' | 'Perlu Remedial';

export type GameMode = 'trivia' | 'race' | 'simulation';

export type AssessmentCategory =
  | 'Formatif'
  | 'Sumatif LM'
  | 'Sumatif AS'
  | 'AKM Literasi'
  | 'AKM Numerasi'
  | 'Survei Karakter';

export interface AssessmentColumnConfig {
  key: string;
  label: string;
  category: AssessmentCategory;
  weight: number;
  tpIndex?: number;
  tpLabel?: string;
}

export interface GradebookConfig {
  id?: number;
  classId: number;
  subject: string;
  capaianPembelajaran: string;
  tujuanPembelajaran: string[];
  kktp: number;
  assessments: AssessmentColumnConfig[];
  updatedAt?: string;
}

export type LearningMaterialMediaType = 'video' | 'pdf_doc' | 'canva' | 'website';

export interface LearningMaterial {
  id: number;
  shareCode: string;
  classId: number;
  title: string;
  subject: string;
  faseKelas: string;
  mediaType: LearningMaterialMediaType;
  resourceUrl: string;
  fileName?: string;
  description: string;
  createdAt: string;
}

export interface GtkProfile {
  id?: number;
  uid: string;
  email: string;
  fullName: string;
  nipNuptk: string;
  schoolName: string;
  faseKelas: string;
  subject: string;
  avatarUrl: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
}

export interface SchoolClass {
  id: number;
  name: string;
  fase: string;
  academicYear: string;
  subject: string;
  targetMeetings: number;
}

export interface Student {
  id: number;
  classId: number;
  nis: string;
  fullName: string;
  gender: 'L' | 'P';
}

export interface StudentAttendanceRow {
  id?: number;
  journalId: number;
  studentId: number;
  classId: number;
  date: string;
  status: AttendanceCode;
  note?: string;
}

export interface TeachingJournal {
  id: number;
  classId: number;
  scheduleId?: number | null;
  date: string;
  lessonHours: string;
  jpCount: number;
  topic: string;
  activities: string;
  reflection: string;
  masteryStatus?: MasteryStatus;
  photoUrl: string;
  createdAt?: string;
}

export interface GtkAttendanceRow {
  id: number;
  date: string;
  checkInTime: string;
  checkOutTime: string;
  status: 'Hadir' | 'Dinas Luar' | 'Izin';
  notes: string;
}

export interface TeachingDocument {
  id: number;
  docType: DocType;
  title: string;
  faseKelas: string;
  subject: string;
  topic: string;
  timeAllocation: string;
  learningModel: string;
  isAdaptive?: boolean;
  contentHtml: string;
  createdAt: string;
}

export interface QuizQuestion {
  number: number;
  question: string;
  type: 'Pilihan Ganda' | 'Isian' | 'Esai' | 'Studi Kasus';
  cognitiveLevel: string;
  indicator: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface RubricItem {
  kriteria: string;
  skor4: string;
  skor3: string;
  skor2: string;
  skor1: string;
}

export interface QuizPackageData {
  title: string;
  subject: string;
  faseKelas: string;
  kisiKisi: Array<{
    no: number;
    kompetensiTujuan: string;
    materi: string;
    indikatorSoal: string;
    levelKognitif: string;
    bentukSoal: string;
  }>;
  questions: QuizQuestion[];
  rubric?: RubricItem[];
}

export interface QuizPackage {
  id: number;
  title: string;
  subject: string;
  faseKelas: string;
  questionType: string;
  cognitiveLevel: string;
  questionCount: number;
  data: QuizPackageData;
  createdAt: string;
}

export interface StudentGrade {
  id?: number;
  classId: number;
  studentId: number;
  subject: string;
  tugas: number;
  formatif: number;
  sumatifLm: number;
  sumatifAs: number;
  scoresJson?: Record<string, number>;
}

export interface ClassSchedule {
  id: number;
  classId: number;
  dayOfWeek: string;
  lessonHours: string;
  jpCount: number;
  subject: string;
  plannedTopic: string;
}

export interface AnecdotalNote {
  id: number;
  classId: number;
  studentId: number;
  journalId?: number | null;
  date: string;
  category: string;
  sentiment: 'positif' | 'perhatian';
  note: string;
  createdAt?: string;
}

export interface StudentScorePoint {
  id: number;
  classId: number;
  studentId: number;
  materialTitle: string;
  assessmentDate: string;
  score: number;
}

export interface LearningDifficultyAlert {
  studentId: number;
  studentName: string;
  nis: string;
  classId: number;
  recentPoints: StudentScorePoint[];
  totalDrop: number;
  latestScore: number;
}

export interface InteractiveGameItem {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  points: number;
}

export interface SimulationNodeChoice {
  label: string;
  nextStepIndex: number | null;
  scoreDelta: number;
  feedback: string;
}

export interface SimulationStep {
  id: number;
  scenario: string;
  choices: SimulationNodeChoice[];
}

export interface InteractiveGameData {
  title: string;
  subject: string;
  faseKelas: string;
  gameMode: GameMode;
  introStory: string;
  questions?: InteractiveGameItem[];
  simulationSteps?: SimulationStep[];
}

export interface InteractiveQuiz {
  id: number;
  shareCode: string;
  title: string;
  subject: string;
  faseKelas: string;
  gameMode: GameMode;
  sourceSummary: string;
  data: InteractiveGameData;
  createdAt: string;
}

export interface StudentSemesterSummary {
  studentId: number;
  classId: number;
  perluDitingkatkan: string;
  evaluasi: string;
  refleksi: string;
  updatedAt?: string;
}

export interface WorkspaceState {
  profile: GtkProfile;
  classes: SchoolClass[];
  students: Student[];
  journals: TeachingJournal[];
  attendance: StudentAttendanceRow[];
  gtkAttendance: GtkAttendanceRow[];
  documents: TeachingDocument[];
  quizzes: QuizPackage[];
  grades: StudentGrade[];
  gradebookConfigs: GradebookConfig[];
  schedules: ClassSchedule[];
  anecdotalNotes: AnecdotalNote[];
  scoreHistory: StudentScorePoint[];
  interactiveQuizzes: InteractiveQuiz[];
  learningMaterials: LearningMaterial[];
}
