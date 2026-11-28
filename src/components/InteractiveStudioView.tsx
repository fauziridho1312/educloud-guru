import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Gamepad2,
  LayoutTemplate,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';
import { RichTextEditor } from './RichTextEditor';
import { exportHtmlDocumentToDocx, exportHtmlDocumentToPdf } from '../utils/exportUtils';
import type {
  DocType,
  GameMode,
  InteractiveGameData,
  InteractiveQuiz,
  TeachingDocument,
  WorkspaceState,
} from '../types/edu';

interface InteractiveGamePlayerProps {
  quizTitle: string;
  subject: string;
  faseKelas: string;
  data: InteractiveGameData;
  standalone?: boolean;
  onExitStandalone?: () => void;
}

export const InteractiveGamePlayer: React.FC<InteractiveGamePlayerProps> = ({
  quizTitle,
  subject,
  faseKelas,
  data,
  standalone = false,
  onExitStandalone,
}) => {
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  // Simulation branching state
  const [simStepIdx, setSimStepIdx] = useState(0);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);
  const [simNextIdx, setSimNextIdx] = useState<number | null>(null);

  const questions = data.questions || [];
  const simSteps = data.simulationSteps || [];
  const isSim = data.gameMode === 'simulation' && simSteps.length > 0;

  const resetGame = () => {
    setQuestionIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setCorrectCount(0);
    setFinished(false);
    setSimStepIdx(0);
    setSimFeedback(null);
    setSimNextIdx(null);
  };

  const handleAnswerOption = (optIdx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(optIdx);
    const current = questions[questionIdx];
    if (current && optIdx === current.correctIndex) {
      const bonus = data.gameMode === 'race' ? 50 : 0;
      setScore((prev) => prev + (current.points || 100) + bonus);
      setCorrectCount((prev) => prev + 1);
    }
  };

  const handleNextQuestion = () => {
    if (questionIdx + 1 >= questions.length) {
      setFinished(true);
    } else {
      setQuestionIdx((prev) => prev + 1);
      setSelectedOpt(null);
    }
  };

  const handleSimChoice = (choiceIndex: number) => {
    if (simFeedback !== null) return;
    const step = simSteps[simStepIdx];
    const choice = step?.choices[choiceIndex];
    if (!choice) return;
    setScore((prev) => Math.max(0, prev + (choice.scoreDelta || 0)));
    setSimFeedback(choice.feedback);
    setSimNextIdx(choice.nextStepIndex ?? (simStepIdx + 1 < simSteps.length ? simStepIdx + 1 : null));
  };

  const handleSimNext = () => {
    if (simNextIdx === null || simNextIdx >= simSteps.length) {
      setFinished(true);
    } else {
      setSimStepIdx(simNextIdx);
      setSimFeedback(null);
      setSimNextIdx(null);
    }
  };

  const modeLabel =
    data.gameMode === 'race'
      ? 'Balapan Skor'
      : data.gameMode === 'simulation'
      ? 'Simulasi Keputusan'
      : 'Teka-Teki / Trivia Cepat';

  return (
    <div className={standalone ? 'min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 flex flex-col items-center justify-center' : ''}>
      <div className="w-full max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-slate-900 dark:bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] text-indigo-300 font-semibold">
              {modeLabel} · {subject} · {faseKelas}
            </p>
            <h2 className="text-base sm:text-lg font-bold truncate">{quizTitle}</h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase tracking-wider">Skor</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-400">{score}</p>
            </div>
            {standalone && onExitStandalone && (
              <button
                type="button"
                onClick={onExitStandalone}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                Portal Guru
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {finished ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">Misi Pembelajaran Selesai!</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {isSim
                    ? `Kamu menyelesaikan simulasi keputusan dengan total skor ${score} poin.`
                    : `Kamu menjawab benar ${correctCount} dari ${questions.length} tantangan dengan skor akhir ${score} poin.`}
                </p>
              </div>
              <button
                type="button"
                onClick={resetGame}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-indigo-800 hover:bg-indigo-900 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Mainkan Ulang
              </button>
            </div>
          ) : isSim ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Tahap Simulasi <strong className="font-mono text-slate-900 dark:text-slate-100">{simStepIdx + 1}</strong> / {simSteps.length}
                </span>
                <span className="text-indigo-700 dark:text-indigo-400 font-medium">{data.introStory}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
                {simSteps[simStepIdx]?.scenario}
              </div>

              <div className="space-y-2.5">
                {simSteps[simStepIdx]?.choices.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={simFeedback !== null}
                    onClick={() => handleSimChoice(idx)}
                    className="w-full min-h-[46px] px-4 py-3 text-left rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer disabled:cursor-default"
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              {simFeedback && (
                <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 space-y-3">
                  <p className="text-xs font-medium text-indigo-950 dark:text-indigo-200 leading-relaxed">{simFeedback}</p>
                  <button
                    type="button"
                    onClick={handleSimNext}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Lanjutkan Simulasi
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : questions.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  Soal {questionIdx + 1} / {questions.length}
                </span>
                <span className="truncate">{data.introStory}</span>
              </div>

              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-700 dark:bg-indigo-500 h-full transition-all"
                  style={{ width: `${((questionIdx + 1) / questions.length) * 100}%` }}
                />
              </div>

              <p className="text-base font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
                {questions[questionIdx]?.question}
              </p>

              <div className="space-y-2.5">
                {questions[questionIdx]?.options.map((opt, idx) => {
                  const isAnswered = selectedOpt !== null;
                  const isCorrect = idx === questions[questionIdx]?.correctIndex;
                  const isPicked = idx === selectedOpt;

                  let btnClass = 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40';
                  if (isAnswered) {
                    if (isCorrect) {
                      btnClass = 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                    } else if (isPicked) {
                      btnClass = 'bg-red-50 dark:bg-red-950/60 border-red-400 text-red-900 dark:text-red-200';
                    } else {
                      btnClass = 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleAnswerOption(idx)}
                      className={`w-full min-h-[46px] px-4 py-3 rounded-xl border text-left text-sm font-medium flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-default ${btnClass}`}
                    >
                      <span>{opt}</span>
                      {isAnswered && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />}
                      {isAnswered && isPicked && !isCorrect && <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-slate-100">Penjelasan:</strong> {questions[questionIdx]?.explanation}
                  </p>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {questionIdx + 1 >= questions.length ? 'Lihat Hasil Akhir' : 'Tantangan Berikutnya'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Konten permainan belum tersedia.</p>
          )}
        </div>
      </div>

      {standalone && (
        <footer className="text-center text-xs text-slate-500 dark:text-slate-400 pt-6">
          EduCloud Guru · Copyright by zieridho13
        </footer>
      )}
    </div>
  );
};

interface InteractiveStudioViewProps {
  workspace: WorkspaceState;
  onSaveInteractiveQuiz: (quiz: {
    title: string;
    subject: string;
    faseKelas: string;
    gameMode: GameMode;
    sourceSummary: string;
    data: InteractiveGameData;
  }) => Promise<InteractiveQuiz>;
  onSaveDocument: (doc: {
    docType: DocType;
    title: string;
    faseKelas: string;
    subject: string;
    topic: string;
    timeAllocation: string;
    learningModel: string;
    isAdaptive?: boolean;
    contentHtml: string;
  }) => Promise<TeachingDocument>;
  onOpenStandalonePlay: (quiz: InteractiveQuiz) => void;
}

export const InteractiveStudioView: React.FC<InteractiveStudioViewProps> = ({
  workspace,
  onSaveInteractiveQuiz,
  onSaveDocument,
  onOpenStandalonePlay,
}) => {
  const [studioTab, setStudioTab] = useState<'quiz' | 'lkpd'>('quiz');

  // --- Konverter Materi ke Kuis Gamifikasi ---
  const [gameMode, setGameMode] = useState<GameMode>('trivia');
  const [subject, setSubject] = useState(workspace.profile.subject || 'Biologi');
  const [faseKelas, setFaseKelas] = useState(workspace.profile.faseKelas || 'Fase E / Kelas X');
  const [titleHint, setTitleHint] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [generatingGame, setGeneratingGame] = useState(false);
  const [savingGame, setSavingGame] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [gameStatus, setGameStatus] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [activeGame, setActiveGame] = useState<InteractiveQuiz | null>(
    workspace.interactiveQuizzes[0] ?? null
  );

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGameError(null);
    if (file.type !== 'application/pdf') {
      setGameError('Unggahan buku paket harus berformat PDF.');
      return;
    }
    if (file.size > 9.5 * 1024 * 1024) {
      setGameError('Ukuran berkas PDF maksimal 9.5 MB.');
      return;
    }
    const base64Full = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
      reader.readAsDataURL(file);
    });
    setPdfBase64(base64Full.split(',')[1] || null);
    setPdfFileName(file.name);
  };

  const handleGenerateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setGameError(null);
    setGameStatus(null);
    if (!sourceText.trim() && !pdfBase64) {
      setGameError('Tempel ringkasan materi atau unggah file PDF buku paket terlebih dahulu.');
      return;
    }
    setGeneratingGame(true);
    try {
      const res = await fetch('/api/ai/generate-interactive-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameMode,
          faseKelas: faseKelas.trim(),
          subject: subject.trim(),
          titleHint: titleHint.trim(),
          textContent: sourceText.trim(),
          pdfBase64: pdfBase64 || undefined,
        }),
      });
      const data = (await res.json()) as InteractiveGameData & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengonversi materi menjadi kuis gamifikasi.');
      }

      setSavingGame(true);
      const saved = await onSaveInteractiveQuiz({
        title: data.title || titleHint || `Kuis ${subject}`,
        subject: data.subject || subject,
        faseKelas: data.faseKelas || faseKelas,
        gameMode,
        sourceSummary: sourceText.trim().slice(0, 300) || `PDF: ${pdfFileName || 'Materi'}`,
        data,
      });
      setActiveGame(saved);
      setGameStatus('Kuis gamifikasi berhasil dibuat dan tautan siswa siap dibagikan!');
    } catch (err: unknown) {
      setGameError(err instanceof Error ? err.message : 'Gagal membuat kuis gamifikasi.');
    } finally {
      setGeneratingGame(false);
      setSavingGame(false);
    }
  };

  const handleCopyShareLink = async (shareCode: string) => {
    const shareUrl = `${window.location.origin}/?play=${encodeURIComponent(shareCode)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(shareCode);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      setCopiedCode(shareCode);
    }
  };

  // --- Pembuat LKPD Visual ---
  const [lkpdSubject, setLkpdSubject] = useState(workspace.profile.subject || 'Biologi');
  const [lkpdFase, setLkpdFase] = useState(workspace.profile.faseKelas || 'Fase E / Kelas X');
  const [lkpdRawDraft, setLkpdRawDraft] = useState('');
  const [lkpdTitle, setLkpdTitle] = useState('LKPD Visual Eksplorasi Mandiri');
  const [lkpdHtml, setLkpdHtml] = useState('');
  const [generatingLkpd, setGeneratingLkpd] = useState(false);
  const [savingLkpd, setSavingLkpd] = useState(false);
  const [lkpdMsg, setLkpdMsg] = useState<string | null>(null);
  const [lkpdErr, setLkpdErr] = useState<string | null>(null);

  const handleGenerateVisualLkpd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLkpdErr(null);
    setLkpdMsg(null);
    if (!lkpdRawDraft.trim()) {
      setLkpdErr('Masukkan draf teks mentah atau dikte instruksi LKPD terlebih dahulu.');
      return;
    }
    setGeneratingLkpd(true);
    try {
      const res = await fetch('/api/ai/generate-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType: 'lkpd',
          faseKelas: lkpdFase.trim(),
          subject: lkpdSubject.trim(),
          topic: lkpdRawDraft.trim(),
          timeAllocation: '2 x 45 Menit',
          learningModel: 'Discovery Learning',
          teacherName: workspace.profile.fullName,
          schoolName: workspace.profile.schoolName,
          visualLkpdMode: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyusun LKPD visual.');
      setLkpdTitle(data.title || 'LKPD Visual Kurikulum Merdeka');
      setLkpdHtml(data.contentHtml);
      setLkpdMsg('Tata letak LKPD visual berhasil disusun dan siap dicetak atau disimpan.');
    } catch (err: unknown) {
      setLkpdErr(err instanceof Error ? err.message : 'Gagal menyusun LKPD.');
    } finally {
      setGeneratingLkpd(false);
    }
  };

  const handleSaveLkpd = async () => {
    if (!lkpdHtml.trim()) return;
    setSavingLkpd(true);
    try {
      await onSaveDocument({
        docType: 'lkpd',
        title: lkpdTitle,
        faseKelas: lkpdFase,
        subject: lkpdSubject,
        topic: lkpdRawDraft.slice(0, 140),
        timeAllocation: '2 x 45 Menit',
        learningModel: 'LKPD Visual',
        contentHtml: lkpdHtml,
      });
      setLkpdMsg('LKPD Visual berhasil disimpan ke Arsip Perangkat Ajar.');
    } finally {
      setSavingLkpd(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Studio Media Pembelajaran Interaktif</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Konversi materi/PDF menjadi kuis gamifikasi web tanpa instalasi atau susun tata letak LKPD visual otomatis.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setStudioTab('quiz')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              studioTab === 'quiz'
                ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Kuis Gamifikasi
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('lkpd')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              studioTab === 'lkpd'
                ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Pembuat LKPD Visual
          </button>
        </div>
      </div>

      {studioTab === 'quiz' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 space-y-5">
            <form onSubmit={handleGenerateGame} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Konverter Materi / PDF ke Game Web</h2>

              {gameError && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                  {gameError}
                </div>
              )}
              {gameStatus && (
                <div role="status" className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                  {gameStatus}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="studio-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mata Pelajaran
                  </label>
                  <input
                    id="studio-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="studio-fase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fase / Kelas
                  </label>
                  <input
                    id="studio-fase"
                    type="text"
                    value={faseKelas}
                    onChange={(e) => setFaseKelas(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Pilih Format Permainan Siswa
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'trivia', label: 'Teka-Teki' },
                    { id: 'race', label: 'Balapan Skor' },
                    { id: 'simulation', label: 'Simulasi Kasus' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setGameMode(m.id as GameMode)}
                      className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        gameMode === m.id
                          ? 'bg-indigo-800 border-indigo-800 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="studio-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Kuis (Opsional)
                </label>
                <input
                  id="studio-title"
                  type="text"
                  value={titleHint}
                  onChange={(e) => setTitleHint(e.target.value)}
                  placeholder="cth. Tantangan Ekosistem Laut"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="studio-source" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ringkasan Materi atau Dikte Suara
                  </label>
                  <VoiceDictationButton
                    currentText={sourceText}
                    onTextChange={setSourceText}
                    contextLabel="Ringkasan materi untuk kuis gamifikasi"
                    compact
                  />
                </div>
                <textarea
                  id="studio-source"
                  rows={4}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="Tempel ringkasan bab buku paket atau konsep utama yang ingin dijadikan gim..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="studio-pdf" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Atau Unggah PDF Buku Paket / Bahan Ajar
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor="studio-pdf"
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    {pdfFileName ? 'Ganti File PDF' : 'Pilih Berkas PDF'}
                  </label>
                  <input
                    id="studio-pdf"
                    type="file"
                    accept="application/pdf"
                    onChange={handlePdfUpload}
                    className="sr-only"
                  />
                  {pdfFileName && (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate max-w-[200px]">
                      {pdfFileName}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={generatingGame || savingGame}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {generatingGame ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Mengonversi Materi ke Game...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Buat Kuis Gamifikasi Web
                  </>
                )}
              </button>
            </form>

            {/* Saved Games List */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Kuis Interaktif & Tautan Siswa</h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{workspace.interactiveQuizzes.length}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {workspace.interactiveQuizzes.map((iq) => (
                  <div key={iq.id} className="p-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <button
                      type="button"
                      onClick={() => setActiveGame(iq)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{iq.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {iq.gameMode.toUpperCase()} · {iq.subject} · kode: {iq.shareCode}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(iq.shareCode)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedCode === iq.shareCode ? 'Tersalin!' : 'Salin Link'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="xl:col-span-7 space-y-4">
            {activeGame ? (
              <>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Tautan Main Siswa (Tanpa Login)</p>
                    <p className="text-xs font-mono text-indigo-800 dark:text-indigo-300 truncate">
                      {`${typeof window !== 'undefined' ? window.location.origin : ''}/?play=${activeGame.shareCode}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(activeGame.shareCode)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedCode === activeGame.shareCode ? 'Tautan Tersalin' : 'Salin Tautan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenStandalonePlay(activeGame)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Pratinjau Mode Siswa
                    </button>
                  </div>
                </div>

                <InteractiveGamePlayer
                  key={activeGame.shareCode}
                  quizTitle={activeGame.title}
                  subject={activeGame.subject}
                  faseKelas={activeGame.faseKelas}
                  data={activeGame.data}
                />
              </>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Konversikan ringkasan materi atau PDF di sebelah kiri untuk mencoba kuis gamifikasi secara langsung.
              </div>
            )}
          </div>
        </div>
      )}

      {studioTab === 'lkpd' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleGenerateVisualLkpd} className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Pembuat LKPD Visual Otomatis</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tempel draf teks mentah atau instruksi praktikum, lalu AI menyusun tata letak LKPD siap cetak secara otomatis.
            </p>

            {lkpdErr && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
                {lkpdErr}
              </div>
            )}
            {lkpdMsg && (
              <div role="status" className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                {lkpdMsg}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="lkpd-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mata Pelajaran
                </label>
                <input
                  id="lkpd-subject"
                  type="text"
                  value={lkpdSubject}
                  onChange={(e) => setLkpdSubject(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="lkpd-fase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fase / Kelas
                </label>
                <input
                  id="lkpd-fase"
                  type="text"
                  value={lkpdFase}
                  onChange={(e) => setLkpdFase(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="lkpd-raw" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Draf Teks Mentah / Poin Aktivitas Siswa
                </label>
                <VoiceDictationButton
                  currentText={lkpdRawDraft}
                  onTextChange={setLkpdRawDraft}
                  contextLabel="Draf instruksi Lembar Kerja Peserta Didik"
                  compact
                />
              </div>
              <textarea
                id="lkpd-raw"
                rows={6}
                value={lkpdRawDraft}
                onChange={(e) => setLkpdRawDraft(e.target.value)}
                placeholder="cth. Siswa mengamati 3 jenis daun di halaman sekolah, mengukur panjang daun, membandingkan tulang daun, lalu menjawab 3 pertanyaan analisis dan refleksi."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <button
              type="submit"
              disabled={generatingLkpd}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {generatingLkpd ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menata Tata Letak LKPD...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Susun LKPD Visual Otomatis
                </>
              )}
            </button>
          </form>

          <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={lkpdTitle}
                onChange={(e) => setLkpdTitle(e.target.value)}
                aria-label="Judul LKPD Visual"
                className="flex-1 min-w-[200px] min-h-[40px] px-3 py-1.5 text-base font-bold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!lkpdHtml.trim() || savingLkpd}
                  onClick={handleSaveLkpd}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingLkpd ? 'Menyimpan...' : 'Simpan'}
                </button>
                <button
                  type="button"
                  disabled={!lkpdHtml.trim()}
                  onClick={() =>
                    exportHtmlDocumentToPdf({
                      title: lkpdTitle,
                      metaLine: `${workspace.profile.schoolName} · ${lkpdFase} · ${lkpdSubject}`,
                      html: lkpdHtml,
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                  PDF
                </button>
                <button
                  type="button"
                  disabled={!lkpdHtml.trim()}
                  onClick={() =>
                    exportHtmlDocumentToDocx({
                      title: lkpdTitle,
                      metaLine: `${workspace.profile.schoolName} · ${lkpdFase} · ${lkpdSubject}`,
                      html: lkpdHtml,
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  DOCX
                </button>
              </div>
            </div>

            <RichTextEditor value={lkpdHtml} onChange={setLkpdHtml} />
          </div>
        </div>
      )}
    </div>
  );
};
