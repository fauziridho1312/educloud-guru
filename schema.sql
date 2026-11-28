-- ============================================================================
-- EduCloud Guru - PostgreSQL & Supabase Schema with Row Level Security (RLS)
-- ============================================================================

-- 1. Tabel Profil GTK (Guru dan Tenaga Kependidikan)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  nip_nuptk TEXT DEFAULT '',
  school_name TEXT DEFAULT '',
  fase_kelas TEXT DEFAULT 'Fase E / Kelas X',
  subject TEXT DEFAULT 'Biologi',
  avatar_url TEXT DEFAULT '',
  spreadsheet_id TEXT DEFAULT '',
  spreadsheet_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabel Kelas
CREATE TABLE IF NOT EXISTS public.classes (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  fase TEXT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  subject TEXT NOT NULL,
  target_meetings INTEGER NOT NULL DEFAULT 16,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabel Siswa
CREATE TABLE IF NOT EXISTS public.students (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  nis TEXT NOT NULL,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'L' CHECK (gender IN ('L', 'P')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Tabel Jurnal Mengajar Digital
CREATE TABLE IF NOT EXISTS public.teaching_journals (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  schedule_id BIGINT,
  date DATE NOT NULL,
  lesson_hours TEXT NOT NULL,
  jp_count INTEGER NOT NULL DEFAULT 2,
  topic TEXT NOT NULL,
  activities TEXT NOT NULL,
  reflection TEXT DEFAULT '',
  mastery_status TEXT NOT NULL DEFAULT 'Tuntas' CHECK (mastery_status IN ('Tuntas', 'Perlu Remedial')),
  photo_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Tabel Presensi Siswa Terintegrasi
CREATE TABLE IF NOT EXISTS public.student_attendance (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  journal_id BIGINT NOT NULL REFERENCES public.teaching_journals(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('H', 'S', 'I', 'A')),
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Tabel Presensi Harian GTK
CREATE TABLE IF NOT EXISTS public.gtk_attendance (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  check_in_time TEXT DEFAULT '',
  check_out_time TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Hadir' CHECK (status IN ('Hadir', 'Dinas Luar', 'Izin')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, date)
);

-- 7. Tabel Dokumen Administrasi Ajar AI (Modul Ajar, Prota, Promes, LKPD)
CREATE TABLE IF NOT EXISTS public.teaching_documents (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('modul_ajar', 'prota', 'promes', 'lkpd')),
  title TEXT NOT NULL,
  fase_kelas TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  time_allocation TEXT NOT NULL,
  learning_model TEXT NOT NULL,
  is_adaptive INTEGER NOT NULL DEFAULT 0,
  content_html TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Tabel Paket Soal AI
CREATE TABLE IF NOT EXISTS public.quiz_packages (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  fase_kelas TEXT NOT NULL,
  question_type TEXT NOT NULL,
  cognitive_level TEXT NOT NULL,
  question_count INTEGER NOT NULL,
  content_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Tabel Buku Nilai Digital
CREATE TABLE IF NOT EXISTS public.student_grades (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  tugas INTEGER NOT NULL DEFAULT 0 CHECK (tugas BETWEEN 0 AND 100),
  formatif INTEGER NOT NULL DEFAULT 0 CHECK (formatif BETWEEN 0 AND 100),
  sumatif_lm INTEGER NOT NULL DEFAULT 0 CHECK (sumatif_lm BETWEEN 0 AND 100),
  sumatif_as INTEGER NOT NULL DEFAULT 0 CHECK (sumatif_as BETWEEN 0 AND 100),
  scores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, subject)
);

-- 10. Tabel Jadwal Pelajaran Kelas
CREATE TABLE IF NOT EXISTS public.class_schedules (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL,
  lesson_hours TEXT NOT NULL,
  jp_count INTEGER NOT NULL DEFAULT 2,
  subject TEXT NOT NULL,
  planned_topic TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Tabel Catatan Anekdot Kilat Siswa
CREATE TABLE IF NOT EXISTS public.anecdotal_notes (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  journal_id BIGINT,
  date DATE NOT NULL,
  category TEXT NOT NULL,
  sentiment TEXT NOT NULL DEFAULT 'positif' CHECK (sentiment IN ('positif', 'perhatian')),
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Tabel Riwayat Nilai Per Materi (Deteksi Dini Kesulitan Belajar)
CREATE TABLE IF NOT EXISTS public.student_score_history (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  material_title TEXT NOT NULL,
  assessment_date DATE NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. Tabel Kuis Gamifikasi Interaktif Studio Media
CREATE TABLE IF NOT EXISTS public.interactive_quizzes (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  share_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  fase_kelas TEXT NOT NULL,
  game_mode TEXT NOT NULL CHECK (game_mode IN ('trivia', 'race', 'simulation')),
  source_summary TEXT DEFAULT '',
  content_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. Tabel Pengaturan Asesmen, CP & TP per Kelas
CREATE TABLE IF NOT EXISTS public.gradebook_configs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  capaian_pembelajaran TEXT DEFAULT '',
  tujuan_pembelajaran_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  kktp INTEGER NOT NULL DEFAULT 75,
  assessments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (class_id)
);

-- 15. Tabel Bahan Ajar & Sumber Belajar Berbagi Siswa
CREATE TABLE IF NOT EXISTS public.learning_materials (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  share_code TEXT NOT NULL UNIQUE,
  class_id BIGINT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  fase_kelas TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('video', 'pdf_doc', 'canva', 'website')),
  resource_url TEXT NOT NULL,
  file_name TEXT DEFAULT '',
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- Enable Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teaching_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gtk_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teaching_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anecdotal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_score_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interactive_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gradebook_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_materials ENABLE ROW LEVEL SECURITY;

-- Policies: Guru hanya bisa mengakses data miliknya sendiri (auth.uid() = user_id)
CREATE POLICY "profiles_owner_all" ON public.profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "classes_owner_all" ON public.classes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "students_owner_all" ON public.students
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "journals_owner_all" ON public.teaching_journals
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "attendance_owner_all" ON public.student_attendance
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "gtk_attendance_owner_all" ON public.gtk_attendance
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "documents_owner_all" ON public.teaching_documents
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "quiz_packages_owner_all" ON public.quiz_packages
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "student_grades_owner_all" ON public.student_grades
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "class_schedules_owner_all" ON public.class_schedules
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anecdotal_notes_owner_all" ON public.anecdotal_notes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "student_score_history_owner_all" ON public.student_score_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "interactive_quizzes_owner_all" ON public.interactive_quizzes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "interactive_quizzes_public_play" ON public.interactive_quizzes
  FOR SELECT TO public USING (true);

CREATE POLICY "gradebook_configs_owner_all" ON public.gradebook_configs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "learning_materials_owner_all" ON public.learning_materials
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "learning_materials_public_read" ON public.learning_materials
  FOR SELECT TO public USING (true);

-- Supabase Storage Bucket Policy (kbm-documentation)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('kbm-documentation', 'kbm-documentation', true);
-- CREATE POLICY "kbm_photos_owner_upload" ON storage.objects
--   FOR INSERT TO authenticated WITH CHECK (bucket_id = 'kbm-documentation' AND (storage.foldername(name))[1] = auth.uid()::text);
-- CREATE POLICY "kbm_photos_public_read" ON storage.objects
--   FOR SELECT TO public USING (bucket_id = 'kbm-documentation');
