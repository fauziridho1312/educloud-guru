import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Globe,
  Layers,
  Moon,
  Palette,
  Plus,
  Share2,
  Sun,
  Trash2,
  Video,
} from 'lucide-react';
import type {
  LearningMaterial,
  LearningMaterialMediaType,
  WorkspaceState,
} from '../types/edu';

function buildEmbedUrl(mediaType: LearningMaterialMediaType, rawUrl: string): {
  embedUrl: string | null;
  kind: 'iframe' | 'pdf' | 'external_doc';
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { embedUrl: null, kind: 'external_doc' };

  if (mediaType === 'video') {
    const ytMatch = trimmed.match(
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{6,})/
    );
    if (ytMatch) {
      return { embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`, kind: 'iframe' };
    }
    const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return { embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`, kind: 'iframe' };
    }
    const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (driveMatch) {
      return { embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`, kind: 'iframe' };
    }
    return { embedUrl: trimmed, kind: 'iframe' };
  }

  if (mediaType === 'canva') {
    if (trimmed.includes('canva.com/design/') && !trimmed.includes('embed')) {
      const base = trimmed.split('?')[0].replace(/\/(edit|view).*$/, '');
      return { embedUrl: `${base}/view?embed`, kind: 'iframe' };
    }
    return { embedUrl: trimmed, kind: 'iframe' };
  }

  if (mediaType === 'pdf_doc') {
    const isPdfLike =
      trimmed.toLowerCase().includes('.pdf') ||
      trimmed.startsWith('/api/media/') ||
      trimmed.startsWith('data:application/pdf');
    const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (driveMatch) {
      return { embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`, kind: 'iframe' };
    }
    if (isPdfLike) {
      return { embedUrl: trimmed, kind: 'pdf' };
    }
    return { embedUrl: trimmed, kind: 'external_doc' };
  }

  return { embedUrl: trimmed, kind: 'iframe' };
}

const MEDIA_META: Record<
  LearningMaterialMediaType,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
  }
> = {
  video: {
    label: 'Video Pembelajaran (YouTube / Vimeo / Drive)',
    shortLabel: 'Video',
    icon: Video,
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
  },
  pdf_doc: {
    label: 'Berkas PDF / Dokumen (DOCX / PPTX)',
    shortLabel: 'PDF / Dokumen',
    icon: FileText,
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
  },
  canva: {
    label: 'Desain Interaktif Canva',
    shortLabel: 'Canva',
    icon: Palette,
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-200 dark:border-cyan-800',
  },
  website: {
    label: 'Website / Aplikasi Belajar Terintegrasi',
    shortLabel: 'Website / App',
    icon: Globe,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
  },
};

interface StudentMaterialViewerProps {
  material: LearningMaterial;
  standalone?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onExitStandalone?: () => void;
}

export const StudentMaterialViewer: React.FC<StudentMaterialViewerProps> = ({
  material,
  standalone = false,
  theme,
  onToggleTheme,
  onExitStandalone,
}) => {
  const meta = MEDIA_META[material.mediaType] || MEDIA_META.website;
  const Icon = meta.icon;
  const embedInfo = buildEmbedUrl(material.mediaType, material.resourceUrl);

  return (
    <div
      className={
        standalone
          ? 'min-h-screen bg-slate-50 dark:bg-slate-950 py-6 px-4 flex flex-col justify-between'
          : ''
      }
    >
      <div className="w-full max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-slate-900 dark:bg-slate-950 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-indigo-300 truncate">
                Bahan Ajar Siswa · {material.subject} · {material.faseKelas}
              </p>
              <h2 className="text-base sm:text-lg font-bold truncate">{material.title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {standalone && onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Ubah mode tampilan"
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            {standalone && onExitStandalone && (
              <button
                type="button"
                onClick={onExitStandalone}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold cursor-pointer"
              >
                Portal Guru
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${meta.badgeClass}`}
            >
              <Icon className="w-3.5 h-3.5" />
              {meta.shortLabel}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {material.resourceUrl && (
                <a
                  href={material.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka di Tab Baru
                </a>
              )}
              {material.mediaType === 'pdf_doc' && material.resourceUrl && (
                <a
                  href={material.resourceUrl}
                  download={material.fileName || 'bahan-ajar'}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Berkas
                </a>
              )}
            </div>
          </div>

          {material.description && (
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
              {material.description}
            </p>
          )}

          {embedInfo.embedUrl && embedInfo.kind === 'iframe' && (
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
              <iframe
                src={embedInfo.embedUrl}
                title={material.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          )}

          {embedInfo.embedUrl && embedInfo.kind === 'pdf' && (
            <div className="h-[460px] w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <iframe
                src={embedInfo.embedUrl}
                title={material.title}
                className="w-full h-full"
              />
            </div>
          )}

          {embedInfo.kind === 'external_doc' && (
            <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-center space-y-2">
              <FileText className="w-8 h-8 text-indigo-700 dark:text-indigo-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {material.fileName || material.title}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Berkas dokumen ini dapat diunduh atau dibuka langsung oleh siswa melalui tombol di atas.
              </p>
            </div>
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

interface LearningMaterialsViewProps {
  workspace: WorkspaceState;
  onCreateMaterial: (payload: {
    classId: number;
    title: string;
    subject: string;
    faseKelas: string;
    mediaType: LearningMaterialMediaType;
    resourceUrl: string;
    fileName?: string;
    description: string;
  }) => Promise<LearningMaterial>;
  onDeleteMaterial: (id: number) => Promise<void>;
  onUploadFile: (file: File) => Promise<{ url: string; fileName: string }>;
  onOpenStandaloneMaterial: (material: LearningMaterial) => void;
}

export const LearningMaterialsView: React.FC<LearningMaterialsViewProps> = ({
  workspace,
  onCreateMaterial,
  onDeleteMaterial,
  onUploadFile,
  onOpenStandaloneMaterial,
}) => {
  const [classId, setClassId] = useState<number>(workspace.classes[0]?.id ?? 1);
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<LearningMaterialMediaType>('video');
  const [resourceUrl, setResourceUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [description, setDescription] = useState('');
  const [filterClassId, setFilterClassId] = useState<number | 'all'>('all');

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [activeMaterial, setActiveMaterial] = useState<LearningMaterial | null>(
    workspace.learningMaterials[0] ?? null
  );

  const selectedClass = workspace.classes.find((c) => c.id === classId);
  const classMap = new Map(workspace.classes.map((c) => [c.id, c.name]));

  const filteredMaterials = useMemo(() => {
    if (filterClassId === 'all') return workspace.learningMaterials;
    return workspace.learningMaterials.filter((m) => m.classId === filterClassId);
  }, [workspace.learningMaterials, filterClassId]);

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const uploaded = await onUploadFile(file);
      setResourceUrl(uploaded.url);
      setFileName(uploaded.fileName);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      setStatusMsg(`Berkas "${uploaded.fileName}" siap dibagikan ke siswa.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah berkas bahan ajar.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!title.trim() || !resourceUrl.trim()) {
      setErrorMsg('Judul bahan ajar dan tautan/berkas materi wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const created = await onCreateMaterial({
        classId,
        title: title.trim(),
        subject: selectedClass?.subject || workspace.profile.subject || 'Umum',
        faseKelas: selectedClass?.fase || workspace.profile.faseKelas || 'Fase E',
        mediaType,
        resourceUrl: resourceUrl.trim(),
        fileName: fileName || undefined,
        description: description.trim(),
      });
      setActiveMaterial(created);
      setTitle('');
      setResourceUrl('');
      setFileName('');
      setDescription('');
      setStatusMsg('Bahan ajar berhasil disimpan ke cloud dan tautan berbagi siswa siap disalin.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan bahan ajar.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (shareCode: string) => {
    const url = `${window.location.origin}/?material=${encodeURIComponent(shareCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(shareCode);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      setCopiedCode(shareCode);
    }
  };

  const buildWhatsAppShareUrl = (mat: LearningMaterial) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/?material=${encodeURIComponent(mat.shareCode)}`;
    const text = `Halo siswa ${classMap.get(mat.classId) || ''}, silakan pelajari bahan ajar "${mat.title}" (${mat.subject}) melalui tautan berikut:\n${url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Bahan Ajar &amp; Portal Belajar Siswa
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Bagikan video pembelajaran, file PDF/DOC, presentasi Canva, atau tautan web interaktif dalam satu link siap akses siswa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
          <select
            aria-label="Filter bahan ajar menurut kelas"
            value={filterClassId}
            onChange={(e) =>
              setFilterClassId(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="all">Semua Kelas ({workspace.learningMaterials.length})</option>
            {workspace.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.subject})
              </option>
            ))}
          </select>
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
        {/* Form Tambah Bahan Ajar */}
        <div className="xl:col-span-5 space-y-5">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Tambah Bahan Ajar Baru
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mat-class" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kelas Tujuan
                </label>
                <select
                  id="mat-class"
                  value={classId}
                  onChange={(e) => setClassId(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {workspace.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.subject}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mat-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Bahan Ajar
                </label>
                <input
                  id="mat-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth. Video & Slide Ekosistem"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Media Pembelajaran
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(MEDIA_META) as LearningMaterialMediaType[]).map((typeKey) => {
                  const item = MEDIA_META[typeKey];
                  const Icon = item.icon;
                  const active = mediaType === typeKey;
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => setMediaType(typeKey)}
                      className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-indigo-800 border-indigo-800 text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {mediaType === 'pdf_doc' && (
              <div>
                <label htmlFor="mat-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Unggah Berkas PDF / DOC / DOCX / PPTX (Maks 8 MB)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor="mat-file"
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                    {uploading ? 'Mengunggah...' : fileName ? 'Ganti Berkas' : 'Pilih File PDF / DOC'}
                  </label>
                  <input
                    id="mat-file"
                    type="file"
                    accept=".pdf,.doc,.docx,.pptx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    onChange={handleDocUpload}
                    className="sr-only"
                  />
                  {fileName && (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate max-w-[180px]">
                      {fileName}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="mat-url" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {mediaType === 'video'
                  ? 'Tautan Video (YouTube, Vimeo, atau Google Drive)'
                  : mediaType === 'canva'
                  ? 'Tautan Desain / Presentasi Canva'
                  : mediaType === 'pdf_doc'
                  ? 'Atau Tempel Tautan Dokumen (Google Drive / PDF URL)'
                  : 'Tautan Website / Aplikasi Belajar (PhET, Wordwall, Padlet, Quizizz, dll.)'}
              </label>
              <input
                id="mat-url"
                type="text"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder={
                  mediaType === 'video'
                    ? 'https://www.youtube.com/watch?v=...'
                    : mediaType === 'canva'
                    ? 'https://www.canva.com/design/.../view'
                    : mediaType === 'pdf_doc'
                    ? 'https://... atau hasil unggahan di atas'
                    : 'https://phet.colorado.edu/...'
                }
                className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label htmlFor="mat-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Instruksi Belajar untuk Siswa
              </label>
              <textarea
                id="mat-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="cth. Tonton video pengantar, catat 3 poin penting, lalu kerjakan latihan singkat."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={saving || uploading}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan & Buat Tautan Siswa'}
            </button>
          </form>

          {/* Daftar Bahan Ajar Tersimpan */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Pustaka Bahan Ajar ({filteredMaterials.length})
              </h3>
            </div>
            {filteredMaterials.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
                Belum ada bahan ajar pada filter ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {filteredMaterials.map((mat) => {
                  const meta = MEDIA_META[mat.mediaType] || MEDIA_META.website;
                  const Icon = meta.icon;
                  const isActive = activeMaterial?.id === mat.id;
                  return (
                    <div
                      key={mat.id}
                      className={`p-3.5 flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveMaterial(mat)}
                        className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {mat.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {meta.shortLabel} · {classMap.get(mat.classId) || 'Kelas'} · {mat.subject}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(mat.shareCode)}
                          title="Salin tautan siswa"
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === mat.shareCode ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedCode === mat.shareCode ? 'Tersalin' : 'Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteMaterial(mat.id);
                            if (activeMaterial?.id === mat.id) {
                              setActiveMaterial(null);
                            }
                          }}
                          aria-label={`Hapus bahan ajar ${mat.title}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Live Student Share & Embed Preview */}
        <div className="xl:col-span-7 space-y-4">
          {activeMaterial ? (
            <>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Tautan Akses Siswa (Tanpa Login)
                  </p>
                  <p className="text-xs font-mono text-indigo-800 dark:text-indigo-300 truncate">
                    {`${typeof window !== 'undefined' ? window.location.origin : ''}/?material=${activeMaterial.shareCode}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(activeMaterial.shareCode)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode === activeMaterial.shareCode ? 'Tautan Tersalin!' : 'Salin Link'}
                  </button>
                  <a
                    href={buildWhatsAppShareUrl(activeMaterial)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Bagikan WA
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenStandaloneMaterial(activeMaterial)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mode Siswa
                  </button>
                </div>
              </div>

              <StudentMaterialViewer material={activeMaterial} />
            </>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Tambahkan atau pilih bahan ajar di sebelah kiri untuk mempratinjau tampilan yang diterima siswa.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
