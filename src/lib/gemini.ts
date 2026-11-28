import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  DocType,
  GameMode,
  InteractiveGameData,
  QuizPackageData,
} from '../types/edu.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callGeminiWithRetry<T>(fn: (ai: GoogleGenAI) => Promise<T>): Promise<T> {
  const ai = getAiClient();
  const delays = [1200, 2500];
  let lastError: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn(ai);
    } catch (err: unknown) {
      lastError = err;
      const raw = err instanceof Error ? err.message : String(err);
      const isTransient = raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('429');
      if (isTransient && attempt < delays.length) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
        continue;
      }
      if (isTransient) {
        throw new Error('Layanan Gemini AI sedang padat sesaat. Silakan klik ulang dalam beberapa detik.');
      }
      throw err;
    }
  }
  throw lastError;
}

const DOC_TYPE_LABELS: Record<DocType, string> = {
  modul_ajar: 'Modul Ajar / RPP Plus Kurikulum Merdeka',
  prota: 'Program Tahunan (Prota) Kurikulum Merdeka',
  promes: 'Program Semester (Promes) Kurikulum Merdeka',
  lkpd: 'Lembar Kerja Peserta Didik (LKPD)',
};

export async function generateAdminDocument(params: {
  docType: DocType;
  faseKelas: string;
  subject: string;
  topic: string;
  timeAllocation: string;
  learningModel: string;
  teacherName?: string;
  schoolName?: string;
  adaptiveDifferentiation?: boolean;
  visualLkpdMode?: boolean;
}): Promise<{ title: string; contentHtml: string }> {
  const docLabel = DOC_TYPE_LABELS[params.docType] || 'Dokumen Administrasi Ajar';

  const sectionGuide: Record<DocType, string> = {
    modul_ajar:
      'Sertakan: 1) Identitas Modul (Penyusun, Instansi, Fase/Kelas, Mapel, Alokasi Waktu), 2) Capaian Pembelajaran & Tujuan Pembelajaran, 3) Dimensi Profil Pelajar Pancasila, 4) Sarana & Prasarana, 5) Pemahaman Bermakna & Pertanyaan Pemantik, 6) Langkah Kegiatan Pembelajaran rinci sesuai model pembelajaran (Pendahuluan, Inti, Penutup dengan estimasi menit), 7) Asesmen Formatif & Sumatif beserta Rubrik Penilaian dalam bentuk tabel HTML, 8) Pengayaan & Remedial.',
    prota:
      'Sertakan: 1) Identitas Program Tahunan, 2) Tabel Alokasi Waktu per Semester (Semester Ganjil & Genap) lengkap dengan kolom Nomor, Elemen/Capaian Pembelajaran, Alur Tujuan Pembelajaran (ATP), Materi Pokok, dan Alokasi Jam Pelajaran (JP), 3) Rekapitulasi Total JP Efektif dan Cadangan.',
    promes:
      'Sertakan: 1) Identitas Program Semester, 2) Tabel Distribusi Mingguan Bulan (Juli–Desember atau Januari–Juni) lengkap dengan Materi Pokok, JP, dan penandaan minggu efektif (M1–M4), Penilaian Sumatif Lingkup Materi, dan Sumatif Akhir Semester.',
    lkpd:
      'Sertakan: 1) Header LKPD (Judul, Mapel, Fase/Kelas, Alokasi Waktu, Kolom Nama Kelompok/Anggota), 2) Tujuan Pembelajaran & Petunjuk Pengerjaan, 3) Stimulus / Konteks Masalah nyata, 4) Langkah Eksplorasi / Aktivitas Terpandu, 5) Tabel Pengamatan / Soal Diskusi Terstruktur, 6) Pertanyaan Refleksi Diri Siswa.',
  };

  const adaptiveInstruction = params.adaptiveDifferentiation
    ? `\nMODE ADAPTIF BERDIFERENSIASI AKTIF (WAJIB):
Buat perangkat ajar yang langsung memetakan pembelajaran berdiferensiasi menjadi 3 tingkat kesiapan belajar siswa:
- Tingkat Dasar (Perlu Bimbingan)
- Tingkat Berkembang (Reguler)
- Tingkat Mahir (Pengayaan)
Sertakan tabel HTML khusus berjudul "Pemetaan Diferensiasi Konten, Proses, dan Produk" dengan kolom: Tingkat Kesiapan | Diferensiasi Konten (Materi/Media) | Diferensiasi Proses (Pendampingan) | Diferensiasi Produk (Tagihan Tugas).`
    : '';

  const visualLkpdInstruction = params.visualLkpdMode
    ? `\nMODE TATA LETAK LKPD VISUAL (WAJIB):
Ubah draf mentah guru di atas menjadi LKPD visual yang sangat rapi, menarik untuk siswa, siap dicetak:
- Gunakan tabel identitas siswa/kelompok yang rapi.
- Gunakan daftar langkah bernomor, tabel pengamatan dengan kolom isian kosong ("..."), tabel checklist keterampilan, dan bagian "Refleksi Pemahaman Diri" di akhir.`
    : '';

  const prompt = `Buatkan ${docLabel} sesuai Kurikulum Merdeka Indonesia yang lengkap, terstruktur rapi, profesional, dan siap dicetak.
Data input guru:
- Nama Guru: ${params.teacherName || 'Guru Pengampu'}
- Nama Sekolah: ${params.schoolName || 'Satuan Pendidikan'}
- Jenjang / Fase / Kelas: ${params.faseKelas}
- Mata Pelajaran: ${params.subject}
- Capaian Pembelajaran (CP) / Topik / Draf Guru: ${params.topic}
- Alokasi Waktu: ${params.timeAllocation}
- Model Pembelajaran: ${params.learningModel}

Panduan Struktur Konten:
${sectionGuide[params.docType]}${adaptiveInstruction}${visualLkpdInstruction}

Aturan Format Output:
- Kembalikan JSON dengan properti "title" (judul dokumen ringkas) dan "contentHtml" (HTML semantik bersih menggunakan tag <h1>, <h2>, <h3>, <p>, <ul>, <ol>, <li>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <strong> — TANPA tag <html>, <head>, <body>, <script>, atau inline style).`;

  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Anda adalah pakar perancang perangkat ajar Kurikulum Merdeka Kemendikbudristek Indonesia. Tulis dalam bahasa Indonesia baku, pedagogis, konkret, dan siap diterapkan di kelas.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            contentHtml: { type: Type.STRING },
          },
          required: ['title', 'contentHtml'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Model AI tidak mengembalikan konten dokumen.');
  }

  const parsed = JSON.parse(rawText) as { title: string; contentHtml: string };
  return {
    title: parsed.title || `${docLabel} - ${params.topic}`,
    contentHtml: parsed.contentHtml,
  };
}

export async function generateQuizPackage(params: {
  subject: string;
  faseKelas: string;
  topic: string;
  questionCount: number;
  questionType: string;
  cognitiveLevel: string;
}): Promise<QuizPackageData> {
  const safeCount = Math.max(1, Math.min(20, Math.round(params.questionCount || 5)));

  const prompt = `Buatkan paket instrumen penilaian Kurikulum Merdeka lengkap dengan Kisi-Kisi Soal, Daftar Soal, Kunci Jawaban, Pembahasan singkat, dan Rubrik Penilaian terstruktur.
Spesifikasi:
- Mata Pelajaran: ${params.subject}
- Fase / Kelas: ${params.faseKelas}
- Materi / Topik: ${params.topic}
- Jumlah Soal: ${safeCount}
- Tipe Soal: ${params.questionType}
- Rentang Level Kognitif Taksonomi Bloom: ${params.cognitiveLevel}

Aturan:
- Jika Tipe Soal adalah "Pilihan Ganda" atau "Campuran", soal Pilihan Ganda wajib memiliki 5 opsi jawaban ("A. ...", "B. ...", "C. ...", "D. ...", "E. ...").
- Jika Tipe Soal adalah "Studi Kasus", sajikan skenario kasus nyata yang kaya konteks diikuti pertanyaan analisis/evaluasi; biarkan array options kosong [] dan isi correctAnswer dengan kunci analisis lengkap.
- Untuk tipe "Isian" atau "Esai", biarkan array options kosong [] dan isi correctAnswer dengan pedoman penskoran/kunci jawaban yang jelas.
- Pastikan jumlah item di array "kisiKisi" dan "questions" tepat sebanyak ${safeCount} butir.
- Wajib sertakan array "rubric" berisi 3–4 kriteria penilaian dengan deskriptor skor 4 (Sangat Baik), skor 3 (Baik), skor 2 (Cukup), dan skor 1 (Perlu Bimbingan).`;

  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Anda adalah penyusun soal asesmen Kurikulum Merdeka Indonesia yang menguasai taksonomi Bloom (C1-C6), studi kasus kontekstual, dan rubrik penilaian autentik.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            faseKelas: { type: Type.STRING },
            kisiKisi: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  no: { type: Type.INTEGER },
                  kompetensiTujuan: { type: Type.STRING },
                  materi: { type: Type.STRING },
                  indikatorSoal: { type: Type.STRING },
                  levelKognitif: { type: Type.STRING },
                  bentukSoal: { type: Type.STRING },
                },
                required: [
                  'no',
                  'kompetensiTujuan',
                  'materi',
                  'indikatorSoal',
                  'levelKognitif',
                  'bentukSoal',
                ],
              },
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.INTEGER },
                  question: { type: Type.STRING },
                  type: { type: Type.STRING },
                  cognitiveLevel: { type: Type.STRING },
                  indicator: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: [
                  'number',
                  'question',
                  'type',
                  'cognitiveLevel',
                  'indicator',
                  'correctAnswer',
                  'explanation',
                ],
              },
            },
            rubric: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kriteria: { type: Type.STRING },
                  skor4: { type: Type.STRING },
                  skor3: { type: Type.STRING },
                  skor2: { type: Type.STRING },
                  skor1: { type: Type.STRING },
                },
                required: ['kriteria', 'skor4', 'skor3', 'skor2', 'skor1'],
              },
            },
          },
          required: ['title', 'subject', 'faseKelas', 'kisiKisi', 'questions', 'rubric'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Model AI tidak mengembalikan paket soal.');
  }

  return JSON.parse(rawText) as QuizPackageData;
}

export async function generateReportNarrative(params: {
  studentName: string;
  subject: string;
  faseKelas: string;
  averageScore: number;
  predicateLabel: string;
  grades: { tugas: number; formatif: number; sumatifLm: number; sumatifAs: number };
  anecdotalNotes: Array<{ date: string; category: string; sentiment: string; note: string }>;
  capaianPembelajaran?: string;
  tujuanPembelajaran?: string[];
}): Promise<{ narrative: string; strengthHighlight: string; guidanceNote: string }> {
  const notesText =
    params.anecdotalNotes.length > 0
      ? params.anecdotalNotes
          .map((n) => `- [${n.date}] (${n.category} / ${n.sentiment}): ${n.note}`)
          .join('\n')
      : '- Belum ada catatan anekdot khusus; siswa mengikuti pembelajaran reguler.';

  const cpSection = params.capaianPembelajaran
    ? `\nCapaian Pembelajaran (CP):\n${params.capaianPembelajaran}`
    : '';
  const tpSection =
    params.tujuanPembelajaran && params.tujuanPembelajaran.length > 0
      ? `\nTujuan Pembelajaran (TP):\n${params.tujuanPembelajaran.map((tp, i) => `${i + 1}. ${tp}`).join('\n')}`
      : '';

  const prompt = `Susunlah narasi deskripsi capaian kompetensi Rapor Kurikulum Merdeka yang personal, humanis, konstruktif, dan tidak kaku untuk satu peserta didik.

Data Siswa:
- Nama Siswa: ${params.studentName}
- Mata Pelajaran: ${params.subject}
- Fase / Kelas: ${params.faseKelas}
- Nilai: Tugas=${params.grades.tugas}, Formatif=${params.grades.formatif}, Sumatif Lingkup Materi=${params.grades.sumatifLm}, Sumatif Akhir Semester=${params.grades.sumatifAs}
- Nilai Akhir Rata-Rata: ${params.averageScore} (Predikat: ${params.predicateLabel})${cpSection}${tpSection}

Catatan Anekdot & Perilaku Selama Semester:
${notesText}

Aturan Penulisan:
1. "narrative": 1 paragraf utuh (3–4 kalimat) berbahasa Indonesia rapor yang menggabungkan capaian kompetensi akademik (merujuk CP/TP bila tersedia) dan sikap/keaktifan siswa secara alami (hindari kalimat template kaku).
2. "strengthHighlight": 1 kalimat ringkas menonjolkan kekuatan utama siswa.
3. "guidanceNote": 1 kalimat tindak lanjut/saran pendampingan konkret untuk semester berikutnya atau orang tua.`;

  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Anda adalah wali kelas dan guru profesional Kurikulum Merdeka Indonesia yang menulis narasi rapor personal, empatik, dan berbasis data asesmen formatif-sumatif serta catatan anekdot.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            narrative: { type: Type.STRING },
            strengthHighlight: { type: Type.STRING },
            guidanceNote: { type: Type.STRING },
          },
          required: ['narrative', 'strengthHighlight', 'guidanceNote'],
        },
      },
    })
  );

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Model AI tidak mengembalikan narasi rapor.');
  return JSON.parse(raw);
}

export async function generateStudentSemesterEvaluation(params: {
  studentName: string;
  className: string;
  subject: string;
  faseKelas: string;
  averageScore: number;
  predicateLabel: string;
  attendanceSummary: string;
  tpAverages: Array<{ tpLabel: string; average: number }>;
  anecdotalNotes: Array<{ date: string; category: string; sentiment: string; note: string }>;
  capaianPembelajaran?: string;
}): Promise<{ perluDitingkatkan: string; evaluasi: string; refleksi: string }> {
  const tpSummary =
    params.tpAverages.length > 0
      ? params.tpAverages
          .map((t, idx) => `- TP ${idx + 1} (${t.tpLabel}): rata-rata ${t.average.toFixed(1)}`)
          .join('\n')
      : '- Belum ada rincian per TP.';

  const notesText =
    params.anecdotalNotes.length > 0
      ? params.anecdotalNotes
          .map((n) => `- [${n.date}] (${n.category} / ${n.sentiment}): ${n.note}`)
          .join('\n')
      : '- Mengikuti pembelajaran secara reguler.';

  const prompt = `Susunlah deskripsi capaian pembelajaran 1 semester yang mendalam, objektif, dan konstruktif untuk satu siswa Kurikulum Merdeka.

Identitas & Data 1 Semester:
- Nama Siswa: ${params.studentName}
- Kelas: ${params.className} (${params.faseKelas})
- Mata Pelajaran: ${params.subject}
- Capaian Pembelajaran (CP): ${params.capaianPembelajaran || '-'}
- Nilai Akhir Semester: ${params.averageScore.toFixed(1)} (${params.predicateLabel})
- Rekap Kehadiran: ${params.attendanceSummary}

Capaian per Tujuan Pembelajaran (TP):
${tpSummary}

Catatan Anekdot & Perilaku Selama 1 Semester:
${notesText}

Kembalikan JSON dengan 3 bagian tepat berikut (masing-masing 2-3 kalimat padat dan personal):
1. "perluDitingkatkan": Aspek kompetensi/TP yang masih perlu penguatan, kebiasaan belajar, atau ketuntasan kehadiran yang harus ditingkatkan.
2. "evaluasi": Ringkasan menyeluruh capaian akademik, konsistensi partisipasi, serta kekuatan siswa selama 1 semester.
3. "refleksi": Refleksi pembelajaran & langkah tindak lanjut konkret untuk guru, siswa, dan orang tua pada semester berikutnya.`;

  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Anda adalah guru profesional Kurikulum Merdeka Indonesia yang menyusun laporan evaluasi capaian pembelajaran 1 semester secara personal, akurat berbasis data nilai/TP/kehadiran, dan konstruktif.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            perluDitingkatkan: { type: Type.STRING },
            evaluasi: { type: Type.STRING },
            refleksi: { type: Type.STRING },
          },
          required: ['perluDitingkatkan', 'evaluasi', 'refleksi'],
        },
      },
    })
  );

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Model AI tidak mengembalikan evaluasi 1 semester.');
  return JSON.parse(raw);
}

export async function generateInteractiveGameQuiz(params: {
  gameMode: GameMode;
  faseKelas: string;
  subject: string;
  titleHint?: string;
  textContent?: string;
  pdfBase64?: string;
}): Promise<InteractiveGameData> {
  const modeDescription: Record<GameMode, string> = {
    trivia:
      'Mode "trivia" (Teka-Teki / Trivia Cepat): Buat 5 pertanyaan pilihan ganda interaktif yang seru, menantang pemahaman konsep, lengkap dengan penjelasan singkat.',
    race:
      'Mode "race" (Balapan Skor Berwaktu): Buat 6 pertanyaan cepat tepat berbasis pemahaman materi dengan poin progresif agar siswa beradu kecepatan dan ketepatan.',
    simulation:
      'Mode "simulation" (Simulasi Pengambilan Keputusan): Buat 4 langkah skenario kasus kontekstual bercabang ("simulationSteps"), di mana tiap langkah menyajikan situasi nyata ("scenario") dan 3 pilihan tindakan ("choices") dengan nextStepIndex (0..3 atau null untuk selesai), scoreDelta (+25, +10, atau -10), serta umpan balik edukatif ("feedback").',
  };

  const instructionText = `Konversikan materi ajar / buku paket berikut menjadi kuis gamifikasi web interaktif yang langsung dapat dimainkan siswa di peramban.
Spesifikasi:
- Mata Pelajaran: ${params.subject}
- Fase / Kelas: ${params.faseKelas}
- Mode Permainan: ${params.gameMode}
- Judul Awal (opsional): ${params.titleHint || 'Buat judul gamifikasi menarik'}

Instruksi Mode:
${modeDescription[params.gameMode]}

Materi Sumber dari Guru:
${params.textContent?.trim() || '(Lihat berkas PDF buku paket terlampir.)'}

Aturan Penting:
- Jika mode adalah "trivia" atau "race", isi array "questions" (masing-masing 4 opsi jawaban singkat tanpa prefiks huruf A/B/C/D, "correctIndex" 0-3, "explanation", "points" 100) dan biarkan "simulationSteps" kosong [].
- Jika mode adalah "simulation", isi array "simulationSteps" (4 langkah berurutan) dan biarkan "questions" kosong [].`;

  const contents: Array<string | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.pdfBase64) {
    contents.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: params.pdfBase64,
      },
    });
  }
  contents.push(instructionText);

  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Anda adalah perancang media pembelajaran gamifikasi edukatif berbahasa Indonesia untuk siswa SMP/SMA Kurikulum Merdeka.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            faseKelas: { type: Type.STRING },
            gameMode: { type: Type.STRING },
            introStory: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  points: { type: Type.INTEGER },
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'points'],
              },
            },
            simulationSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  scenario: { type: Type.STRING },
                  choices: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        nextStepIndex: { type: Type.INTEGER, nullable: true },
                        scoreDelta: { type: Type.INTEGER },
                        feedback: { type: Type.STRING },
                      },
                      required: ['label', 'scoreDelta', 'feedback'],
                    },
                  },
                },
                required: ['id', 'scenario', 'choices'],
              },
            },
          },
          required: ['title', 'subject', 'faseKelas', 'gameMode', 'introStory'],
        },
      },
    })
  );

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Model AI gagal menghasilkan kuis gamifikasi.');
  const parsed = JSON.parse(raw) as InteractiveGameData;
  return {
    ...parsed,
    gameMode: params.gameMode,
  };
}

export async function polishDictatedText(params: {
  rawText: string;
  context?: string;
}): Promise<{ polishedText: string }> {
  const response = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Rapikan dikte suara guru berikut menjadi teks bahasa Indonesia yang formal, jelas, ringkas, dan siap masuk dokumen administrasi sekolah (${params.context || 'Catatan evaluasi kelas'}).\n\nTeks dikte mentah:\n"${params.rawText}"\n\nKembalikan hanya JSON {"polishedText": "..."}.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            polishedText: { type: Type.STRING },
          },
          required: ['polishedText'],
        },
      },
    })
  );
  const raw = (response.text ?? '').trim();
  if (!raw) return { polishedText: params.rawText };
  return JSON.parse(raw);
}

export async function transcribeAndPolishAudio(params: {
  mimeType: string;
  audioBase64: string;
  context?: string;
}): Promise<{ transcript: string; polishedText: string }> {
  const transcribeResponse = await callGeminiWithRetry((ai) =>
    ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.audioBase64,
          },
        },
        'Transkripsikan rekaman suara guru berbahasa Indonesia ini secara akurat tanpa menambahkan komentar lain.',
      ],
    })
  );

  const transcript = (transcribeResponse.text ?? '').trim();
  if (!transcript) {
    throw new Error('Suara tidak terdeteksi dengan jelas. Silakan coba ulangi.');
  }

  const { polishedText } = await polishDictatedText({
    rawText: transcript,
    context: params.context,
  });

  return { transcript, polishedText };
}
