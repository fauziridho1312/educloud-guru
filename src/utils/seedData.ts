import type { WorkspaceState } from '../types/edu';

export const SEED_STUDENTS_TEMPLATE: Array<{ nis: string; fullName: string; gender: 'L' | 'P' }> = [
  { nis: '2026001', fullName: 'Aditya Pratama', gender: 'L' },
  { nis: '2026002', fullName: 'Alya Azzahra', gender: 'P' },
  { nis: '2026003', fullName: 'Bagas Saputra', gender: 'L' },
  { nis: '2026004', fullName: 'Citra Lestari', gender: 'P' },
  { nis: '2026005', fullName: 'Dimas Kurniawan', gender: 'L' },
  { nis: '2026006', fullName: 'Farah Nabila', gender: 'P' },
  { nis: '2026007', fullName: 'Gilang Ramadhan', gender: 'L' },
  { nis: '2026008', fullName: 'Hana Puspita', gender: 'P' },
  { nis: '2026009', fullName: 'Irfan Hakim', gender: 'L' },
  { nis: '2026010', fullName: 'Kezia Maharani', gender: 'P' },
];

export const DEFAULT_KBM_PHOTO_URL = '/src/assets/images/kbm_sample_classroom_1795398180317.jpg';
export const DEFAULT_AVATAR_URL = '/src/assets/images/gtk_avatar_default_1795398179133.jpg';
export const LOGIN_HERO_BANNER_URL = '/src/assets/images/educloud_hero_banner_1795398179447.jpg';

export function createInitialDemoWorkspace(): WorkspaceState {
  const students = SEED_STUDENTS_TEMPLATE.map((s, idx) => ({
    id: idx + 1,
    classId: 1,
    nis: s.nis,
    fullName: s.fullName,
    gender: s.gender,
  }));

  const journals = [
    {
      id: 1,
      classId: 1,
      scheduleId: 1,
      date: '2026-11-18',
      lessonHours: '1-2',
      jpCount: 2,
      topic: 'Keanekaragaman Hayati & Klasifikasi Makhluk Hidup',
      activities:
        'Pembelajaran berbasis proyek (PjBL): siswa mengamati spesimen flora sekitar sekolah secara berkelompok, menyusun kunci determinasi sederhana, dan mempresentasikan hasil klasifikasi.',
      reflection:
        '9 dari 10 siswa aktif berdiskusi dan mampu membedakan tingkat keanekaragaman gen, jenis, dan ekosistem. Satu siswa izin kegiatan OSIS dan sudah diberikan materi ringkas.',
      masteryStatus: 'Tuntas' as const,
      photoUrl: DEFAULT_KBM_PHOTO_URL,
      createdAt: '2026-11-18T09:15:00Z',
    },
    {
      id: 2,
      classId: 1,
      scheduleId: 2,
      date: '2026-11-20',
      lessonHours: '3-4',
      jpCount: 2,
      topic: 'Perubahan Lingkungan & Dampak Pemanasan Global',
      activities:
        'Studi kasus Problem Based Learning (PBL): analisis data emisi karbon daerah dan perancangan poster solusi pengurangan sampah plastik di lingkungan sekolah.',
      reflection:
        'Antusiasme kelas sangat tinggi saat sesi debat solusi lingkungan. Perlu penguatan tambahan pada pemahaman efek rumah kaca bagi kelompok 3 pada pertemuan berikutnya.',
      masteryStatus: 'Perlu Remedial' as const,
      photoUrl: DEFAULT_KBM_PHOTO_URL,
      createdAt: '2026-11-20T11:30:00Z',
    },
  ];

  const attendance = [
    ...students.map((s, idx) => ({
      id: idx + 1,
      journalId: 1,
      studentId: s.id,
      classId: 1,
      date: '2026-11-18',
      status: (idx === 4 ? 'I' : 'H') as 'H' | 'S' | 'I' | 'A',
      note: idx === 4 ? 'Rapat pengurus OSIS' : '',
    })),
    ...students.map((s, idx) => ({
      id: idx + 11,
      journalId: 2,
      studentId: s.id,
      classId: 1,
      date: '2026-11-20',
      status: (idx === 7 ? 'S' : 'H') as 'H' | 'S' | 'I' | 'A',
      note: idx === 7 ? 'Surat keterangan sakit orang tua' : '',
    })),
  ];

  const grades = [
    { id: 1, classId: 1, studentId: 1, subject: 'Biologi', tugas: 88, formatif: 85, sumatifLm: 86, sumatifAs: 89, scoresJson: { tp1_formatif_1: 85, tp1_sumatif_lm_1: 86, tp2_formatif_1: 87, tp2_sumatif_lm_1: 88, tp3_akm_literasi_1: 88, tp3_sumatif_as_1: 89 } },
    { id: 2, classId: 1, studentId: 2, subject: 'Biologi', tugas: 94, formatif: 92, sumatifLm: 91, sumatifAs: 95, scoresJson: { tp1_formatif_1: 92, tp1_sumatif_lm_1: 91, tp2_formatif_1: 93, tp2_sumatif_lm_1: 94, tp3_akm_literasi_1: 94, tp3_sumatif_as_1: 95 } },
    { id: 3, classId: 1, studentId: 3, subject: 'Biologi', tugas: 80, formatif: 78, sumatifLm: 82, sumatifAs: 79, scoresJson: { tp1_formatif_1: 78, tp1_sumatif_lm_1: 82, tp2_formatif_1: 80, tp2_sumatif_lm_1: 81, tp3_akm_literasi_1: 80, tp3_sumatif_as_1: 79 } },
    { id: 4, classId: 1, studentId: 4, subject: 'Biologi', tugas: 90, formatif: 88, sumatifLm: 92, sumatifAs: 90, scoresJson: { tp1_formatif_1: 88, tp1_sumatif_lm_1: 92, tp2_formatif_1: 89, tp2_sumatif_lm_1: 90, tp3_akm_literasi_1: 90, tp3_sumatif_as_1: 90 } },
    { id: 5, classId: 1, studentId: 5, subject: 'Biologi', tugas: 78, formatif: 72, sumatifLm: 65, sumatifAs: 70, scoresJson: { tp1_formatif_1: 78, tp1_sumatif_lm_1: 74, tp2_formatif_1: 70, tp2_sumatif_lm_1: 65, tp3_akm_literasi_1: 72, tp3_sumatif_as_1: 70 } },
    { id: 6, classId: 1, studentId: 6, subject: 'Biologi', tugas: 91, formatif: 90, sumatifLm: 89, sumatifAs: 93, scoresJson: { tp1_formatif_1: 90, tp1_sumatif_lm_1: 89, tp2_formatif_1: 92, tp2_sumatif_lm_1: 90, tp3_akm_literasi_1: 91, tp3_sumatif_as_1: 93 } },
    { id: 7, classId: 1, studentId: 7, subject: 'Biologi', tugas: 82, formatif: 84, sumatifLm: 80, sumatifAs: 83, scoresJson: { tp1_formatif_1: 84, tp1_sumatif_lm_1: 80, tp2_formatif_1: 83, tp2_sumatif_lm_1: 82, tp3_akm_literasi_1: 82, tp3_sumatif_as_1: 83 } },
    { id: 8, classId: 1, studentId: 8, subject: 'Biologi', tugas: 86, formatif: 88, sumatifLm: 85, sumatifAs: 87, scoresJson: { tp1_formatif_1: 88, tp1_sumatif_lm_1: 85, tp2_formatif_1: 86, tp2_sumatif_lm_1: 87, tp3_akm_literasi_1: 86, tp3_sumatif_as_1: 87 } },
    { id: 9, classId: 1, studentId: 9, subject: 'Biologi', tugas: 74, formatif: 68, sumatifLm: 62, sumatifAs: 66, scoresJson: { tp1_formatif_1: 75, tp1_sumatif_lm_1: 68, tp2_formatif_1: 65, tp2_sumatif_lm_1: 62, tp3_akm_literasi_1: 70, tp3_sumatif_as_1: 66 } },
    { id: 10, classId: 1, studentId: 10, subject: 'Biologi', tugas: 95, formatif: 94, sumatifLm: 93, sumatifAs: 96, scoresJson: { tp1_formatif_1: 94, tp1_sumatif_lm_1: 93, tp2_formatif_1: 95, tp2_sumatif_lm_1: 94, tp3_akm_literasi_1: 95, tp3_sumatif_as_1: 96 } },
  ];

  const tpList = [
    '10.1 Mengidentifikasi tingkat keanekaragaman hayati (gen, jenis, ekosistem) melalui observasi spesimen lokal.',
    '10.2 Menganalisis interaksi komponen biotik-abiotik serta dampak perubahan iklim terhadap keseimbangan ekosistem.',
    '10.3 Merancang solusi inovatif pelestarian lingkungan berbasis data literasi sains.',
  ];

  const gradebookConfigs = [
    {
      id: 1,
      classId: 1,
      subject: 'Biologi',
      capaianPembelajaran:
        'Peserta didik memiliki kemampuan menciptakan solusi atas permasalahan berdasarkan isu lokal, nasional atau global terkait pemahaman keanekaragaman makhluk hidup dan peranannya, virus dan peranannya, inovasi teknologi biologi, komponen ekosistem dan interaksi antar komponen serta perubahan lingkungan.',
      tujuanPembelajaran: tpList,
      kktp: 75,
      assessments: [
        { key: 'tp1_formatif_1', label: 'TP 1 · Formatif 1', category: 'Formatif' as const, weight: 1, tpIndex: 1, tpLabel: tpList[0] },
        { key: 'tp1_sumatif_lm_1', label: 'TP 1 · Sumatif LM 1', category: 'Sumatif LM' as const, weight: 1, tpIndex: 1, tpLabel: tpList[0] },
        { key: 'tp2_formatif_1', label: 'TP 2 · Formatif 1', category: 'Formatif' as const, weight: 1, tpIndex: 2, tpLabel: tpList[1] },
        { key: 'tp2_sumatif_lm_1', label: 'TP 2 · Sumatif LM 1', category: 'Sumatif LM' as const, weight: 1, tpIndex: 2, tpLabel: tpList[1] },
        { key: 'tp3_akm_literasi_1', label: 'TP 3 · AKM Literasi', category: 'AKM Literasi' as const, weight: 1, tpIndex: 3, tpLabel: tpList[2] },
        { key: 'tp3_sumatif_as_1', label: 'TP 3 · Sumatif AS', category: 'Sumatif AS' as const, weight: 1, tpIndex: 3, tpLabel: tpList[2] },
      ],
      updatedAt: '2026-11-20T08:00:00Z',
    },
  ];

  const learningMaterials = [
    {
      id: 1,
      shareCode: 'bio-ekosistem-video-x1',
      classId: 1,
      title: 'Video Eksplorasi Keanekaragaman Hayati Nusantara',
      subject: 'Biologi',
      faseKelas: 'Fase E / Kelas X',
      mediaType: 'video' as const,
      resourceUrl: 'https://www.youtube.com/watch?v=GK_vRtHJZu4',
      fileName: '',
      description: 'Simak video pengantar mengenai keanekaragaman gen, spesies, dan ekosistem sebelum praktikum identifikasi flora sekolah.',
      createdAt: '2026-11-18T07:30:00Z',
    },
    {
      id: 2,
      shareCode: 'bio-phet-ekosistem-x1',
      classId: 1,
      title: 'Simulasi Interaktif Jaring Makanan & Populasi (PhET)',
      subject: 'Biologi',
      faseKelas: 'Fase E / Kelas X',
      mediaType: 'website' as const,
      resourceUrl: 'https://phet.colorado.edu/sims/html/natural-selection/latest/natural-selection_all.html',
      fileName: '',
      description: 'Eksplorasi simulasi interaktif adaptasi populasi dan faktor lingkungan secara mandiri di perangkat masing-masing.',
      createdAt: '2026-11-20T09:00:00Z',
    },
  ];

  const schedules = [
    {
      id: 1,
      classId: 1,
      dayOfWeek: 'Senin',
      lessonHours: '1-2',
      jpCount: 2,
      subject: 'Biologi',
      plannedTopic: 'Keanekaragaman Hayati & Klasifikasi Makhluk Hidup',
    },
    {
      id: 2,
      classId: 1,
      dayOfWeek: 'Rabu',
      lessonHours: '3-4',
      jpCount: 2,
      subject: 'Biologi',
      plannedTopic: 'Perubahan Lingkungan & Dampak Pemanasan Global',
    },
    {
      id: 3,
      classId: 1,
      dayOfWeek: 'Jumat',
      lessonHours: '5-6',
      jpCount: 2,
      subject: 'Biologi',
      plannedTopic: 'Inovasi Bioteknologi Ramah Lingkungan',
    },
  ];

  const anecdotalNotes = [
    {
      id: 1,
      classId: 1,
      studentId: 2,
      journalId: 1,
      date: '2026-11-18',
      category: 'Aktif Bertanya',
      sentiment: 'positif' as const,
      note: 'Memimpin diskusi kunci determinasi flora dan membantu teman kelompok memahami ciri dikotil.',
    },
    {
      id: 2,
      classId: 1,
      studentId: 5,
      journalId: 2,
      date: '2026-11-20',
      category: 'Perlu Pendampingan',
      sentiment: 'perhatian' as const,
      note: 'Tampak kesulitan menganalisis grafik emisi karbon; perlu pendampingan langkah pemecahan masalah.',
    },
    {
      id: 3,
      classId: 1,
      studentId: 9,
      journalId: 2,
      date: '2026-11-20',
      category: 'Perlu Pendampingan',
      sentiment: 'perhatian' as const,
      note: 'Kurang fokus saat kerja kelompok dan belum menyelesaikan lembar pengamatan tepat waktu.',
    },
    {
      id: 4,
      classId: 1,
      studentId: 10,
      journalId: 1,
      date: '2026-11-18',
      category: 'Kerja Sama Baik',
      sentiment: 'positif' as const,
      note: 'Menyusun dokumentasi visual spesimen sangat rapi dan mempresentasikan simpulan dengan percaya diri.',
    },
  ];

  // Chronological score history per material; Dimas (id: 5) and Irfan (id: 9) drop across 2 consecutive materials
  const scoreHistory = [
    { id: 1, classId: 1, studentId: 1, materialTitle: 'Materi 1: Sel & Organel', assessmentDate: '2026-10-15', score: 84 },
    { id: 2, classId: 1, studentId: 1, materialTitle: 'Materi 2: Keanekaragaman Hayati', assessmentDate: '2026-11-02', score: 86 },
    { id: 3, classId: 1, studentId: 1, materialTitle: 'Materi 3: Perubahan Lingkungan', assessmentDate: '2026-11-20', score: 89 },

    { id: 4, classId: 1, studentId: 2, materialTitle: 'Materi 1: Sel & Organel', assessmentDate: '2026-10-15', score: 91 },
    { id: 5, classId: 1, studentId: 2, materialTitle: 'Materi 2: Keanekaragaman Hayati', assessmentDate: '2026-11-02', score: 93 },
    { id: 6, classId: 1, studentId: 2, materialTitle: 'Materi 3: Perubahan Lingkungan', assessmentDate: '2026-11-20', score: 95 },

    { id: 7, classId: 1, studentId: 5, materialTitle: 'Materi 1: Sel & Organel', assessmentDate: '2026-10-15', score: 82 },
    { id: 8, classId: 1, studentId: 5, materialTitle: 'Materi 2: Keanekaragaman Hayati', assessmentDate: '2026-11-02', score: 74 },
    { id: 9, classId: 1, studentId: 5, materialTitle: 'Materi 3: Perubahan Lingkungan', assessmentDate: '2026-11-20', score: 65 },

    { id: 10, classId: 1, studentId: 9, materialTitle: 'Materi 1: Sel & Organel', assessmentDate: '2026-10-15', score: 80 },
    { id: 11, classId: 1, studentId: 9, materialTitle: 'Materi 2: Keanekaragaman Hayati', assessmentDate: '2026-11-02', score: 71 },
    { id: 12, classId: 1, studentId: 9, materialTitle: 'Materi 3: Perubahan Lingkungan', assessmentDate: '2026-11-20', score: 62 },
  ];

  const interactiveQuizzes = [
    {
      id: 1,
      shareCode: 'bio-ekosistem-x1',
      title: 'Misi Penyelamatan Ekosistem Tropis',
      subject: 'Biologi',
      faseKelas: 'Fase E / Kelas X',
      gameMode: 'trivia' as const,
      sourceSummary: 'Keanekaragaman hayati tingkat gen, jenis, ekosistem serta strategi konservasi in-situ dan ex-situ.',
      data: {
        title: 'Misi Penyelamatan Ekosistem Tropis',
        subject: 'Biologi',
        faseKelas: 'Fase E / Kelas X',
        gameMode: 'trivia' as const,
        introStory: 'Selesaikan tantangan cepat keanekaragaman hayati untuk menjaga keseimbangan ekosistem Nusantara!',
        questions: [
          {
            id: 1,
            question: 'Variasi warna dan rasa pada varietas mangga (Arumanis, Manalagi, Gedong Gincu) termasuk keanekaragaman tingkat...',
            options: ['Gen', 'Jenis', 'Ekosistem', 'Komunitas'],
            correctIndex: 0,
            explanation: 'Ketiganya masih berada dalam satu spesies Mangifera indica sehingga perbedaannya disebabkan variasi gen.',
            points: 100,
          },
          {
            id: 2,
            question: 'Pelestarian komodo langsung di Taman Nasional Komodo merupakan contoh konservasi...',
            options: ['Ex-situ', 'In-situ', 'Kultur jaringan', 'Domestikasi'],
            correctIndex: 1,
            explanation: 'Konservasi in-situ dilakukan di dalam habitat asli spesies tersebut.',
            points: 100,
          },
          {
            id: 3,
            question: 'Peran utama produsen dalam piramida energi ekosistem adalah...',
            options: [
              'Menguraikan sisa organisme mati',
              'Mengubah energi cahaya menjadi energi kimia melalui fotosintesis',
              'Mengendalikan populasi konsumen puncak',
              'Menyerap panas bumi secara langsung',
            ],
            correctIndex: 1,
            explanation: 'Produsen autotrof menambat energi matahari menjadi biomassa bagi seluruh tingkat trofik di atasnya.',
            points: 100,
          },
        ],
      },
      createdAt: '2026-11-20T10:00:00Z',
    },
  ];

  return {
    profile: {
      uid: 'demo-gtk-user',
      email: 'ratna.sari@guru.belajar.id',
      fullName: 'Ratna Sari, S.Pd., M.Pd.',
      nipNuptk: '198904122015032004',
      schoolName: 'SMA Negeri 1 Nusantara',
      faseKelas: 'Fase E / Kelas X',
      subject: 'Biologi',
      avatarUrl: DEFAULT_AVATAR_URL,
    },
    classes: [
      {
        id: 1,
        name: 'X Merdeka 1',
        fase: 'Fase E',
        academicYear: '2026/2027',
        subject: 'Biologi',
        targetMeetings: 16,
      },
    ],
    students,
    journals,
    attendance,
    gtkAttendance: [
      {
        id: 1,
        date: '2026-11-20',
        checkInTime: '06:52',
        checkOutTime: '15:15',
        status: 'Hadir',
        notes: 'Mengajar X Merdeka 1 & piket kurikulum',
      },
      {
        id: 2,
        date: '2026-11-21',
        checkInTime: '06:58',
        checkOutTime: '14:40',
        status: 'Hadir',
        notes: 'Penyusunan asesmen sumatif Fase E',
      },
    ],
    documents: [
      {
        id: 1,
        docType: 'modul_ajar',
        title: 'Modul Ajar Keanekaragaman Hayati — Fase E',
        faseKelas: 'Fase E / Kelas X',
        subject: 'Biologi',
        topic: 'Keanekaragaman Hayati & Konservasi Ekosistem Lokal',
        timeAllocation: '2 x 45 Menit (1 Pertemuan)',
        learningModel: 'Project Based Learning (PjBL)',
        isAdaptive: true,
        contentHtml: `<h1>MODUL AJAR ADAPTIF KURIKULUM MERDEKA</h1>
<h2>1. Informasi Umum</h2>
<p><strong>Penyusun:</strong> Ratna Sari, S.Pd., M.Pd. · <strong>Instansi:</strong> SMA Negeri 1 Nusantara · <strong>Fase / Kelas:</strong> Fase E / Kelas X · <strong>Alokasi Waktu:</strong> 2 x 45 Menit</p>
<h2>2. Capaian &amp; Tujuan Pembelajaran</h2>
<ul>
  <li>Peserta didik mampu mengidentifikasi tingkat keanekaragaman hayati (gen, jenis, ekosistem) melalui observasi langsung di lingkungan sekolah.</li>
  <li>Peserta didik merancang poster atau laporan klasifikasi flora lokal berbasis data lapangan.</li>
</ul>
<h2>3. Diferensiasi Konten &amp; Proses</h2>
<table>
  <thead><tr><th>Kesiapan Belajar</th><th>Diferensiasi Konten</th><th>Diferensiasi Proses &amp; Produk</th></tr></thead>
  <tbody>
    <tr><td>Dasar (Perlu Bimbingan)</td><td>Kartu bergambar flora lokal dengan ciri morfologi utama</td><td>Mengelompokkan 4 spesimen dibimbing guru melalui daftar periksa visual</td></tr>
    <tr><td>Berkembang (Reguler)</td><td>Lembar kunci determinasi dikotom semi-terstruktur</td><td>Observasi kelompok menyusun tabel perbandingan gen, jenis, ekosistem</td></tr>
    <tr><td>Mahir (Pengayaan)</td><td>Artikel riset keanekaragaman hayati endemik Indonesia</td><td>Merancang infografis strategi konservasi in-situ berbasis data</td></tr>
  </tbody>
</table>`,
        createdAt: '2026-11-18T08:00:00Z',
      },
    ],
    quizzes: [
      {
        id: 1,
        title: 'Asesmen Formatif Keanekaragaman Hayati (HOTS)',
        subject: 'Biologi',
        faseKelas: 'Fase E / Kelas X',
        questionType: 'Pilihan Ganda',
        cognitiveLevel: 'C4 - Analisis',
        questionCount: 2,
        data: {
          title: 'Asesmen Formatif Keanekaragaman Hayati',
          subject: 'Biologi',
          faseKelas: 'Fase E / Kelas X',
          kisiKisi: [
            {
              no: 1,
              kompetensiTujuan: 'Menganalisis tingkat keanekaragaman hayati',
              materi: 'Keanekaragaman Gen, Jenis, dan Ekosistem',
              indikatorSoal: 'Disajikan data ciri tanaman sejenis, peserta didik menganalisis tingkat keanekaragaman hayati yang tepat.',
              levelKognitif: 'C4',
              bentukSoal: 'Pilihan Ganda',
            },
            {
              no: 2,
              kompetensiTujuan: 'Mengevaluasi upaya pelestarian keanekaragaman hayati',
              materi: 'Konservasi In-Situ dan Ex-Situ',
              indikatorSoal: 'Peserta didik menentukan strategi pelestarian spesies endemik berdasarkan kondisi habitat.',
              levelKognitif: 'C5',
              bentukSoal: 'Pilihan Ganda',
            },
          ],
          questions: [
            {
              number: 1,
              question:
                'Dalam sebuah kebun percobaan terdapat tiga varietas mangga (Mangga Arumanis, Mangga Gedong Gincu, dan Mangga Manalagi) yang memiliki rasa dan aroma berbeda meskipun tergolong spesies Mangifera indica. Fenomena tersebut menunjukkan adanya keanekaragaman tingkat...',
              type: 'Pilihan Ganda',
              cognitiveLevel: 'C4',
              indicator: 'Menganalisis contoh keanekaragaman hayati tingkat gen',
              options: [
                'A. Ekosistem karena tumbuh di lahan perkebunan berbeda',
                'B. Jenis karena memiliki bentuk buah dan rasa yang bervariasi',
                'C. Gen karena variasi sifat muncul dalam satu spesies yang sama',
                'D. Populasi karena jumlah individu di kebun cukup banyak',
                'E. Komunitas karena berinteraksi dengan serangga penyerbuk',
              ],
              correctAnswer: 'C. Gen karena variasi sifat muncul dalam satu spesies yang sama',
              explanation:
                'Variasi antarvarietas dalam satu spesies (Mangifera indica) disebabkan oleh perbedaan susunan gen sehingga termasuk keanekaragaman tingkat gen.',
            },
            {
              number: 2,
              question:
                'Populasi badak jawa di Taman Nasional Ujung Kulon dilindungi langsung di dalam habitat alaminya agar rantai makanan dan perilaku alaminya tetap terjaga. Strategi konservasi tersebut dikategorikan sebagai...',
              type: 'Pilihan Ganda',
              cognitiveLevel: 'C5',
              indicator: 'Menentukan jenis konservasi in-situ beserta alasannya',
              options: [
                'A. Konservasi ex-situ di kebun binatang',
                'B. Konservasi in-situ di habitat asli',
                'C. Kultur jaringan laboratorium',
                'D. Domestikasi satwa langka',
                'E. Bank plasma nutfah buatan',
              ],
              correctAnswer: 'B. Konservasi in-situ di habitat asli',
              explanation:
                'Taman Nasional Ujung Kulon merupakan habitat asli badak jawa sehingga pelestarian di lokasi tersebut termasuk konservasi in-situ.',
            },
          ],
          rubric: [
            {
              kriteria: 'Ketepatan Konsep & Identifikasi Masalah',
              skor4: 'Menjawab tepat dan menyertakan argumen ilmiah lengkap berbasis konsep ekosistem/genetika',
              skor3: 'Menjawab tepat dengan penjelasan konsep dasar yang benar namun masih ringkas',
              skor2: 'Jawaban sebagian tepat tetapi masih terdapat miskonsepsi istilah ilmiah',
              skor1: 'Jawaban belum tepat dan belum menunjukkan pemahaman konsep dasar',
            },
            {
              kriteria: 'Penalaran Kritis & Solusi Kontekstual',
              skor4: 'Memberikan analisis sebab-akibat logis beserta solusi pelestarian yang aplikatif',
              skor3: 'Memberikan analisis sebab-akibat logis namun solusi masih bersifat umum',
              skor2: 'Penalaran kurang runtut dan solusi belum mengarah pada akar permasalahan',
              skor1: 'Belum mampu mengaitkan konsep dengan situasi nyata di lingkungan sekitar',
            },
          ],
        },
        createdAt: '2026-11-19T14:20:00Z',
      },
    ],
    grades,
    gradebookConfigs,
    schedules,
    anecdotalNotes,
    scoreHistory,
    interactiveQuizzes,
    learningMaterials,
  };
}
