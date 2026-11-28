import React, { useState } from 'react';
import {
  Download,
  FileText,
  Layers,
  Loader2,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RichTextEditor } from './RichTextEditor';
import { VoiceDictationButton } from './VoiceDictationButton';
import {
  exportHtmlDocumentToDocx,
  exportHtmlDocumentToPdf,
} from '../utils/exportUtils';
import type { DocType, TeachingDocument, WorkspaceState } from '../types/edu';

interface AiAdminGeneratorViewProps {
  workspace: WorkspaceState;
  onSaveDocument: (doc: {
    id?: number;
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
  onDeleteDocument: (id: number) => Promise<void>;
}

const DOC_TABS: Array<{ id: DocType; label: string; shortDesc: string }> = [
  { id: 'modul_ajar', label: 'Modul Ajar / RPP', shortDesc: 'Perangkat ajar adaptif & diferensiasi konten' },
  { id: 'prota', label: 'Prota', shortDesc: 'Program Tahunan distribusi JP' },
  { id: 'promes', label: 'Promes', shortDesc: 'Program Semester & minggu efektif' },
  { id: 'lkpd', label: 'LKPD', shortDesc: 'Lembar Kerja Peserta Didik interaktif' },
];

const LEARNING_MODELS = [
  'Pembelajaran Berdiferensiasi',
  'Problem Based Learning (PBL)',
  'Project Based Learning (PjBL)',
  'Discovery Learning',
  'Gamifikasi Edukatif',
  'Inquiry Learning',
];

export const AiAdminGeneratorView: React.FC<AiAdminGeneratorViewProps> = ({
  workspace,
  onSaveDocument,
  onDeleteDocument,
}) => {
  const [docType, setDocType] = useState<DocType>('modul_ajar');
  const [faseKelas, setFaseKelas] = useState<string>(workspace.profile.faseKelas || 'Fase E / Kelas X');
  const [subject, setSubject] = useState<string>(workspace.profile.subject || 'Biologi');
  const [topic, setTopic] = useState<string>('');
  const [timeAllocation, setTimeAllocation] = useState<string>('2 x 45 Menit (1 Pertemuan)');
  const [learningModel, setLearningModel] = useState<string>(LEARNING_MODELS[0]);
  const [adaptiveMode, setAdaptiveMode] = useState<boolean>(true);

  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [docTitle, setDocTitle] = useState<string>('');
  const [contentHtml, setContentHtml] = useState<string>(
    workspace.documents[0]?.contentHtml || ''
  );

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!faseKelas.trim() || !subject.trim() || !topic.trim()) {
      setErrorMsg('Jenjang/Kelas, Mata Pelajaran, dan Capaian Pembelajaran (CP) / Topik wajib diisi.');
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch('/api/ai/generate-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType,
          faseKelas: faseKelas.trim(),
          subject: subject.trim(),
          topic: topic.trim(),
          timeAllocation: timeAllocation.trim(),
          learningModel,
          teacherName: workspace.profile.fullName,
          schoolName: workspace.profile.schoolName,
          adaptiveDifferentiation: docType === 'modul_ajar' && adaptiveMode,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Gagal menghasilkan dokumen ajar AI.');
      }
      setEditingId(undefined);
      setDocTitle(data.title);
      setContentHtml(data.contentHtml);
      setStatusMsg('Dokumen berhasil disusun oleh Gemini AI. Silakan sunting sebelum menyimpan atau mengunduh.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi layanan AI.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!contentHtml.trim()) {
      setErrorMsg('Belum ada konten dokumen untuk disimpan.');
      return;
    }
    setSaving(true);
    try {
      const saved = await onSaveDocument({
        id: editingId,
        docType,
        title: docTitle.trim() || `${docType.toUpperCase()} - ${topic || subject}`,
        faseKelas,
        subject,
        topic: topic || docTitle || subject,
        timeAllocation,
        learningModel,
        isAdaptive: docType === 'modul_ajar' && adaptiveMode,
        contentHtml,
      });
      setEditingId(saved.id);
      setDocTitle(saved.title);
      setStatusMsg('Dokumen administrasi ajar berhasil tersimpan ke arsip cloud.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSaved = (doc: TeachingDocument) => {
    setEditingId(doc.id);
    setDocType(doc.docType);
    setFaseKelas(doc.faseKelas);
    setSubject(doc.subject);
    setTopic(doc.topic);
    setTimeAllocation(doc.timeAllocation);
    setLearningModel(doc.learningModel);
    setAdaptiveMode(Boolean(doc.isAdaptive));
    setDocTitle(doc.title);
    setContentHtml(doc.contentHtml);
    setStatusMsg(`Membuka dokumen "${doc.title}" untuk disunting.`);
    setErrorMsg(null);
  };

  const handleExportDocx = async () => {
    if (!contentHtml.trim()) return;
    setExportingDocx(true);
    try {
      await exportHtmlDocumentToDocx({
        title: docTitle || `${subject} - ${topic || 'Dokumen Ajar'}`,
        metaLine: `${workspace.profile.schoolName} · ${workspace.profile.fullName} · ${faseKelas} · ${subject}`,
        html: contentHtml,
      });
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">AI Generator Administrasi Ajar</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Ubah input singkat CP, kelas, dan alokasi waktu menjadi perangkat ajar adaptif siap cetak.
          </p>
        </div>

        {/* 4 Document Type Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl w-fit overflow-x-auto">
          {DOC_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDocType(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                docType === tab.id
                  ? 'bg-white dark:bg-slate-900 text-indigo-800 dark:text-indigo-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Parameter Panel & Saved Library */}
        <div className="xl:col-span-4 space-y-5">
          <form onSubmit={handleGenerate} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Parameter {DOC_TABS.find((t) => t.id === docType)?.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {DOC_TABS.find((t) => t.id === docType)?.shortDesc}
              </p>
            </div>

            <div>
              <label htmlFor="ai-fase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jenjang / Fase / Kelas
              </label>
              <input
                id="ai-fase"
                type="text"
                value={faseKelas}
                onChange={(e) => setFaseKelas(e.target.value)}
                placeholder="cth. Fase E / Kelas X SMA"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                required
              />
            </div>

            <div>
              <label htmlFor="ai-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mata Pelajaran
              </label>
              <input
                id="ai-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="cth. Biologi / Matematika / IPAS"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="ai-topic" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Capaian Pembelajaran (CP) / Topik
                </label>
                <VoiceDictationButton
                  currentText={topic}
                  onTextChange={setTopic}
                  contextLabel="Capaian Pembelajaran atau Topik Modul Ajar"
                  compact
                />
              </div>
              <textarea
                id="ai-topic"
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="cth. Peserta didik mampu menganalisis aliran energi dan konservasi ekosistem lokal"
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
                required
              />
            </div>

            <div>
              <label htmlFor="ai-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Alokasi Waktu
              </label>
              <input
                id="ai-time"
                type="text"
                value={timeAllocation}
                onChange={(e) => setTimeAllocation(e.target.value)}
                placeholder="cth. 2 x 45 Menit atau 36 JP / Semester"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
              />
            </div>

            <div>
              <label htmlFor="ai-model" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Model Pembelajaran
              </label>
              <select
                id="ai-model"
                value={learningModel}
                onChange={(e) => setLearningModel(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-700"
              >
                {LEARNING_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {docType === 'modul_ajar' && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adaptiveMode}
                  onChange={(e) => setAdaptiveMode(e.target.checked)}
                  className="mt-0.5 rounded border-indigo-300 text-indigo-800"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong className="text-indigo-900 dark:text-indigo-200 inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    RPP Adaptif &amp; Diferensiasi 3 Tingkat
                  </strong>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Otomatis menyusun pemetaan konten, proses, dan produk untuk level Dasar, Berkembang, dan Mahir.
                  </span>
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyusun Dokumen AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate dengan Gemini AI
                </>
              )}
            </button>
          </form>

          {/* Saved Documents List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Arsip Dokumen Tersimpan</h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{workspace.documents.length}</span>
            </div>
            {workspace.documents.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">Belum ada dokumen tersimpan.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {workspace.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSaved(doc)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{doc.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {DOC_TABS.find((t) => t.id === doc.docType)?.label} · {doc.faseKelas}
                        {doc.isAdaptive ? ' · Adaptif' : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc.id)}
                      aria-label={`Hapus dokumen ${doc.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Rich Text Editor & Export Toolbar */}
        <div className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="space-y-3">
            <div>
              <label htmlFor="doc-title-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Judul Dokumen Administrasi Ajar
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Judul Dokumen Administrasi Ajar..."
                className="w-full min-h-[42px] px-3.5 py-2 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:border-indigo-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !contentHtml.trim()}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan ke Cloud'}
              </button>

              <button
                type="button"
                disabled={!contentHtml.trim()}
                onClick={() =>
                  exportHtmlDocumentToPdf({
                    title: docTitle || `${subject} - ${topic || 'Perangkat Ajar'}`,
                    metaLine: `${workspace.profile.schoolName} · ${workspace.profile.fullName} · ${faseKelas}`,
                    html: contentHtml,
                  })
                }
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-4 h-4 text-red-700 dark:text-red-400" />
                Unduh PDF
              </button>

              <button
                type="button"
                disabled={!contentHtml.trim() || exportingDocx}
                onClick={handleExportDocx}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                {exportingDocx ? 'Menyiapkan...' : 'Unduh DOCX'}
              </button>
            </div>
          </div>

          <RichTextEditor value={contentHtml} onChange={setContentHtml} />
        </div>
      </div>
    </div>
  );
};
