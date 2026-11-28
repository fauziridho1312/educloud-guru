import React, { Component, useCallback, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  BookOpen,
  BookOpenCheck,
  ClipboardList,
  FileSpreadsheet,
  Gamepad2,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  UserCog,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  auth,
  clearSheetsAccessToken,
  getSheetsAccessToken,
  googleAuthProvider,
  setSheetsAccessToken,
  testFirestoreConnection,
} from './lib/firebase';
import {
  syncFullWorkspaceToFirestore,
  syncProfileToFirestore,
  syncPublicSharedToFirestore,
  syncRecordToFirestore,
} from './lib/firestoreSync';
import {
  createEduCloudSpreadsheet,
  syncWorkspaceToGoogleSheet,
} from './lib/googleSheetsSync';
import { AuthGate } from './components/AuthGate';
import { DashboardView, NavTab } from './components/DashboardView';
import { JournalAttendanceView } from './components/JournalAttendanceView';
import { AiAdminGeneratorView } from './components/AiAdminGeneratorView';
import { QuizAndGradesView } from './components/QuizAndGradesView';
import { LearningMaterialsView, StudentMaterialViewer } from './components/LearningMaterialsView';
import { InteractiveGamePlayer, InteractiveStudioView } from './components/InteractiveStudioView';
import { ProfileAndClassView } from './components/ProfileAndClassView';
import { ClassOverviewView } from './components/ClassOverviewView';
import { createInitialDemoWorkspace, DEFAULT_AVATAR_URL } from './utils/seedData';
import { parseLessonHoursToJp } from './utils/calculations';
import {
  cacheWorkspaceSnapshot,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  loadWorkspaceSnapshot,
  OfflineMutation,
} from './utils/offlineQueue';
import type {
  AnecdotalNote,
  AttendanceCode,
  DocType,
  GameMode,
  GradebookConfig,
  GtkProfile,
  InteractiveGameData,
  InteractiveQuiz,
  LearningMaterial,
  LearningMaterialMediaType,
  MasteryStatus,
  QuizPackage,
  QuizPackageData,
  TeachingDocument,
  WorkspaceState,
} from './types/edu';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard KBM', shortLabel: 'Beranda', icon: LayoutDashboard },
  { id: 'journal', label: 'Jurnal & Presensi', shortLabel: 'Jurnal', icon: ClipboardList },
  { id: 'classes', label: 'Menu Kelas', shortLabel: 'Kelas', icon: Users },
  { id: 'ai-admin', label: 'AI Administrasi', shortLabel: 'AI Ajar', icon: Sparkles },
  { id: 'quiz-grades', label: 'Soal & Buku Nilai', shortLabel: 'Nilai', icon: FileSpreadsheet },
  { id: 'materials', label: 'Bahan Ajar', shortLabel: 'Ajar', icon: BookOpen },
  { id: 'studio', label: 'Studio Media', shortLabel: 'Studio', icon: Gamepad2 },
  { id: 'profile', label: 'Profil GTK & Kelas', shortLabel: 'Profil', icon: UserCog },
];

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 rounded-2xl p-6 space-y-4 text-center">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Terjadi Gangguan Tampilan
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-xl bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Tampilan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('educloud_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('educloud_theme', theme);
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [cloudDbUnavailable, setCloudDbUnavailable] = useState(false);
  const [hasSheetsToken, setHasSheetsToken] = useState<boolean>(() =>
    Boolean(getSheetsAccessToken())
  );

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('autostart') === '1';
    }
    return false;
  });

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => {
    const demo = createInitialDemoWorkspace();
    if (typeof window !== 'undefined' && !navigator.onLine) {
      const cached = loadWorkspaceSnapshot<WorkspaceState>();
      if (cached) return cached;
    }
    return demo;
  });

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  // Offline-first network & queue state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getOfflineQueue().length);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Public Standalone Student Player (?play=shareCode)
  const [standaloneQuiz, setStandaloneQuiz] = useState<InteractiveQuiz | null>(() => {
    if (typeof window !== 'undefined') {
      const playCode = new URLSearchParams(window.location.search).get('play');
      if (playCode) {
        const demoMatch = createInitialDemoWorkspace().interactiveQuizzes.find(
          (q) => q.shareCode === playCode
        );
        if (demoMatch) return demoMatch;
      }
    }
    return null;
  });
  const [loadingStandalone, setLoadingStandalone] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const playCode = new URLSearchParams(window.location.search).get('play');
      if (playCode) {
        const demoMatch = createInitialDemoWorkspace().interactiveQuizzes.find(
          (q) => q.shareCode === playCode
        );
        return !demoMatch;
      }
    }
    return false;
  });

  // Public Standalone Student Material Viewer (?material=shareCode)
  const [standaloneMaterial, setStandaloneMaterial] = useState<LearningMaterial | null>(() => {
    if (typeof window !== 'undefined') {
      const matCode = new URLSearchParams(window.location.search).get('material');
      if (matCode) {
        const demoMatch = createInitialDemoWorkspace().learningMaterials.find(
          (m) => m.shareCode === matCode
        );
        if (demoMatch) return demoMatch;
      }
    }
    return null;
  });
  const [loadingMaterialStandalone, setLoadingMaterialStandalone] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const matCode = new URLSearchParams(window.location.search).get('material');
      if (matCode) {
        const demoMatch = createInitialDemoWorkspace().learningMaterials.find(
          (m) => m.shareCode === matCode
        );
        return !demoMatch;
      }
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const playCode = new URLSearchParams(window.location.search).get('play');
    if (!playCode || standaloneQuiz) return;

    fetch(`/api/public/quiz/${encodeURIComponent(playCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setStandaloneQuiz(data as InteractiveQuiz);
      })
      .finally(() => setLoadingStandalone(false));
  }, [standaloneQuiz]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const matCode = new URLSearchParams(window.location.search).get('material');
    if (!matCode || standaloneMaterial) return;

    fetch(`/api/public/material/${encodeURIComponent(matCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setStandaloneMaterial(data as LearningMaterial);
      })
      .finally(() => setLoadingMaterialStandalone(false));
  }, [standaloneMaterial]);

  useEffect(() => {
    void testFirestoreConnection().then((ok) => setFirebaseReady(ok));
  }, []);

  // Persist workspace snapshot locally for offline-first resilience
  useEffect(() => {
    cacheWorkspaceSnapshot(workspace);
  }, [workspace]);

  const safeFirestoreSync = useCallback(
    (job: (uid: string) => Promise<void>) => {
      if (!firebaseUser || isDemoMode || !isOnline) return;
      void job(firebaseUser.uid).catch((err) => {
        console.warn('Firestore auto-sync skipped:', err);
      });
    },
    [firebaseUser, isDemoMode, isOnline]
  );

  const authedFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!firebaseUser) {
        throw new Error('Sesi belum aktif.');
      }
      const freshToken = (await firebaseUser.getIdToken()) || idToken;
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
          Authorization: `Bearer ${freshToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 503 || data?.code === 'DB_UNAVAILABLE') {
          setCloudDbUnavailable(true);
        }
        throw new Error(data.error || 'Permintaan ke server gagal.');
      }
      setCloudDbUnavailable(false);
      return data;
    },
    [firebaseUser, idToken]
  );

  const runOfflineSync = useCallback(async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) {
      setPendingSyncCount(0);
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    setSyncingOffline(true);
    try {
      const result = await flushOfflineQueue(async (mutation: OfflineMutation) => {
        if (isDemoMode || !firebaseUser) {
          return;
        }
        if (mutation.type === 'SAVE_JOURNAL') {
          await authedFetch('/api/workspace/journals', {
            method: 'POST',
            body: JSON.stringify(mutation.payload),
          });
        } else if (mutation.type === 'SAVE_GRADES') {
          await authedFetch('/api/workspace/grades', {
            method: 'PUT',
            body: JSON.stringify(mutation.payload),
          });
        } else if (mutation.type === 'SAVE_ANECDOTAL') {
          await authedFetch('/api/workspace/anecdotal', {
            method: 'POST',
            body: JSON.stringify(mutation.payload),
          });
        } else if (mutation.type === 'SAVE_SCORE_POINT') {
          await authedFetch('/api/workspace/score-history', {
            method: 'POST',
            body: JSON.stringify(mutation.payload),
          });
        }
      });
      setPendingSyncCount(result.remainingCount);
      if (result.syncedCount > 0) {
        setSyncNotice(`${result.syncedCount} perubahan luring berhasil disinkronkan.`);
        setTimeout(() => setSyncNotice(null), 4000);
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [authedFetch, firebaseUser, isDemoMode]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void runOfflineSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [runOfflineSync]);

  const fetchCloudWorkspace = useCallback(async (token: string, user?: User | null) => {
    setLoadingWorkspace(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/workspace/bootstrap', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 503 || data?.code === 'DB_UNAVAILABLE') {
          setCloudDbUnavailable(true);
        }
        throw new Error(data.error || 'Gagal memuat data cloud.');
      }
      setCloudDbUnavailable(false);
      setWorkspace(data as WorkspaceState);
    } catch {
      setCloudDbUnavailable(true);
      const cached = loadWorkspaceSnapshot<WorkspaceState>();
      if (cached) {
        setWorkspace(cached);
      } else {
        const fallback = createInitialDemoWorkspace();
        setWorkspace({
          ...fallback,
          profile: {
            ...fallback.profile,
            uid: user?.uid || fallback.profile.uid,
            email: user?.email || fallback.profile.email,
            fullName: user?.displayName || fallback.profile.fullName,
            avatarUrl: user?.photoURL || fallback.profile.avatarUrl,
          },
        });
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setIdToken(token);
          setIsDemoMode(false);
          await fetchCloudWorkspace(token, user);
        } catch (err: unknown) {
          setAuthError(err instanceof Error ? err.message : 'Gagal memverifikasi sesi Google.');
        }
      } else {
        setIdToken(null);
        setCloudDbUnavailable(false);
        clearSheetsAccessToken();
        setHasSheetsToken(false);
      }
      setAuthInitialized(true);
    });
    return () => unsubscribe();
  }, [fetchCloudWorkspace]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setSheetsAccessToken(credential.accessToken);
        setHasSheetsToken(true);
      }
      const token = await result.user.getIdToken();
      setIdToken(token);
      setIsDemoMode(false);
      await fetchCloudWorkspace(token, result.user);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau terblokir browser.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAuthorizeSheets = async () => {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      setSheetsAccessToken(credential.accessToken);
      setHasSheetsToken(true);
    } else {
      throw new Error('Token akses Google Sheets belum diterima. Pastikan izin Spreadsheet dicentang.');
    }
    if (isDemoMode) {
      const token = await result.user.getIdToken();
      setIdToken(token);
      setIsDemoMode(false);
      await fetchCloudWorkspace(token, result.user);
    }
  };

  const handleEnterDemo = () => {
    setAuthError(null);
    setWorkspace(createInitialDemoWorkspace());
    setIsDemoMode(true);
  };

  const handleLogout = async () => {
    clearSheetsAccessToken();
    setHasSheetsToken(false);
    if (firebaseUser) {
      await signOut(auth);
    }
    setIdToken(null);
    setIsDemoMode(false);
    setActiveTab('dashboard');
  };

  const handleUploadPhoto = async (file: File): Promise<string> => {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Ukuran foto maksimal 5 MB.');
    }
    const base64Full = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.readAsDataURL(file);
    });

    if (isDemoMode || !firebaseUser || !isOnline || cloudDbUnavailable) {
      return base64Full;
    }

    const base64Data = base64Full.split(',')[1] || '';
    const res = await authedFetch('/api/workspace/media', {
      method: 'POST',
      body: JSON.stringify({
        mimeType: file.type,
        dataBase64: base64Data,
        filename: file.name,
      }),
    });
    return res.url;
  };

  const handleUploadMaterialFile = async (
    file: File
  ): Promise<{ url: string; fileName: string }> => {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('Ukuran berkas bahan ajar maksimal 8 MB.');
    }
    const base64Full = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca berkas dokumen.'));
      reader.readAsDataURL(file);
    });

    if (isDemoMode || !firebaseUser || !isOnline || cloudDbUnavailable) {
      return { url: base64Full, fileName: file.name };
    }

    const base64Data = base64Full.split(',')[1] || '';
    const res = await authedFetch('/api/workspace/media', {
      method: 'POST',
      body: JSON.stringify({
        mimeType: file.type || 'application/pdf',
        dataBase64: base64Data,
        filename: file.name,
      }),
    });
    return { url: res.url, fileName: res.fileName || file.name };
  };

  const handleSaveJournal = async (payload: {
    classId: number;
    scheduleId?: number | null;
    date: string;
    lessonHours: string;
    topic: string;
    activities: string;
    reflection: string;
    masteryStatus: MasteryStatus;
    photoUrl: string;
    attendanceList: Array<{ studentId: number; status: AttendanceCode; note?: string }>;
  }) => {
    const newId = Math.max(0, ...workspace.journals.map((j) => j.id)) + 1;
    const jpCount = parseLessonHoursToJp(payload.lessonHours);
    const optimisticJournal = {
      id: newId,
      classId: payload.classId,
      scheduleId: payload.scheduleId ?? null,
      date: payload.date,
      lessonHours: payload.lessonHours,
      jpCount,
      topic: payload.topic,
      activities: payload.activities,
      reflection: payload.reflection,
      masteryStatus: payload.masteryStatus,
      photoUrl: payload.photoUrl,
      createdAt: new Date().toISOString(),
    };
    const optimisticAttendance = payload.attendanceList.map((item, idx) => ({
      id: Date.now() + idx,
      journalId: newId,
      studentId: item.studentId,
      classId: payload.classId,
      date: payload.date,
      status: item.status,
      note: item.note ?? '',
    }));

    if (!isOnline) {
      setWorkspace((prev) => ({
        ...prev,
        journals: [optimisticJournal, ...prev.journals],
        attendance: [...prev.attendance, ...optimisticAttendance],
      }));
      const q = enqueueOfflineMutation({
        type: 'SAVE_JOURNAL',
        payload,
        label: `Jurnal: ${payload.topic}`,
      });
      setPendingSyncCount(q.length);
      return;
    }

    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => ({
        ...prev,
        journals: [optimisticJournal, ...prev.journals],
        attendance: [...prev.attendance, ...optimisticAttendance],
      }));
      if (cloudDbUnavailable) {
        safeFirestoreSync(async (uid) => {
          await syncRecordToFirestore(uid, 'journal', optimisticJournal.id, optimisticJournal.topic, {
            ...optimisticJournal,
          });
        });
      }
      return;
    }

    const saved = await authedFetch('/api/workspace/journals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => ({
      ...prev,
      journals: [saved.journal, ...prev.journals],
      attendance: [...prev.attendance, ...saved.attendance],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'journal', saved.journal.id, saved.journal.topic, {
        ...saved.journal,
      });
    });
  };

  const handleSaveAnecdotalNote = async (payload: {
    classId: number;
    studentId: number;
    date: string;
    category: string;
    sentiment: 'positif' | 'perhatian';
    note: string;
  }) => {
    const optimisticNote: AnecdotalNote = {
      id: Date.now(),
      ...payload,
      createdAt: new Date().toISOString(),
    };

    if (!isOnline) {
      setWorkspace((prev) => ({
        ...prev,
        anecdotalNotes: [optimisticNote, ...prev.anecdotalNotes],
      }));
      const q = enqueueOfflineMutation({
        type: 'SAVE_ANECDOTAL',
        payload,
        label: `Catatan Anekdot (${payload.category})`,
      });
      setPendingSyncCount(q.length);
      return;
    }

    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => ({
        ...prev,
        anecdotalNotes: [optimisticNote, ...prev.anecdotalNotes],
      }));
      return;
    }

    const saved = await authedFetch('/api/workspace/anecdotal', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => ({
      ...prev,
      anecdotalNotes: [saved, ...prev.anecdotalNotes],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'anecdotalNote', saved.id, saved.category, { ...saved });
    });
  };

  const handleAddScorePoint = async (payload: {
    classId: number;
    studentId: number;
    materialTitle: string;
    assessmentDate: string;
    score: number;
  }) => {
    const optimisticPoint = {
      id: Date.now(),
      ...payload,
    };

    if (!isOnline) {
      setWorkspace((prev) => ({
        ...prev,
        scoreHistory: [...prev.scoreHistory, optimisticPoint],
      }));
      const q = enqueueOfflineMutation({
        type: 'SAVE_SCORE_POINT',
        payload,
        label: `Skor ${payload.materialTitle}`,
      });
      setPendingSyncCount(q.length);
      return;
    }

    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => ({
        ...prev,
        scoreHistory: [...prev.scoreHistory, optimisticPoint],
      }));
      return;
    }

    const saved = await authedFetch('/api/workspace/score-history', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => ({
      ...prev,
      scoreHistory: [...prev.scoreHistory, saved],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'scoreHistory', saved.id, saved.materialTitle, { ...saved });
    });
  };

  const handleSaveGtkAttendance = async (payload: {
    date: string;
    checkInTime: string;
    checkOutTime: string;
    status: 'Hadir' | 'Dinas Luar' | 'Izin';
    notes: string;
  }) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => {
        const existingIdx = prev.gtkAttendance.findIndex((g) => g.date === payload.date);
        if (existingIdx >= 0) {
          const updated = [...prev.gtkAttendance];
          updated[existingIdx] = { ...updated[existingIdx], ...payload };
          return { ...prev, gtkAttendance: updated };
        }
        return {
          ...prev,
          gtkAttendance: [{ id: Date.now(), ...payload }, ...prev.gtkAttendance],
        };
      });
      return;
    }

    const saved = await authedFetch('/api/workspace/gtk-attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => {
      const filtered = prev.gtkAttendance.filter((g) => g.date !== saved.date);
      return { ...prev, gtkAttendance: [saved, ...filtered] };
    });
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'gtkAttendance', saved.id, saved.date, { ...saved });
    });
  };

  const handleSaveDocument = async (doc: {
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
  }): Promise<TeachingDocument> => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const savedDoc: TeachingDocument = {
        id: doc.id ?? Date.now(),
        docType: doc.docType,
        title: doc.title,
        faseKelas: doc.faseKelas,
        subject: doc.subject,
        topic: doc.topic,
        timeAllocation: doc.timeAllocation,
        learningModel: doc.learningModel,
        isAdaptive: doc.isAdaptive,
        contentHtml: doc.contentHtml,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => {
        const exists = prev.documents.some((d) => d.id === savedDoc.id);
        return {
          ...prev,
          documents: exists
            ? prev.documents.map((d) => (d.id === savedDoc.id ? savedDoc : d))
            : [savedDoc, ...prev.documents],
        };
      });
      return savedDoc;
    }

    const saved = await authedFetch('/api/workspace/documents', {
      method: 'POST',
      body: JSON.stringify(doc),
    });
    setWorkspace((prev) => {
      const exists = prev.documents.some((d) => d.id === saved.id);
      return {
        ...prev,
        documents: exists
          ? prev.documents.map((d) => (d.id === saved.id ? saved : d))
          : [saved, ...prev.documents],
      };
    });
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'document', saved.id, saved.title, { ...saved });
    });
    return saved;
  };

  const handleDeleteDocument = async (id: number) => {
    if (!isDemoMode && firebaseUser && !cloudDbUnavailable) {
      await authedFetch(`/api/workspace/documents/${id}`, { method: 'DELETE' });
    }
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));
  };

  const handleSaveGrades = async (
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
  ) => {
    const optimisticList = items.map((item, idx) => ({
      id: idx + 1,
      classId,
      studentId: item.studentId,
      subject,
      tugas: item.tugas,
      formatif: item.formatif,
      sumatifLm: item.sumatifLm,
      sumatifAs: item.sumatifAs,
      scoresJson: item.scoresJson,
    }));

    if (!isOnline) {
      setWorkspace((prev) => ({
        ...prev,
        grades: [...prev.grades.filter((g) => g.classId !== classId), ...optimisticList],
      }));
      const q = enqueueOfflineMutation({
        type: 'SAVE_GRADES',
        payload: { classId, subject, items },
        label: `Nilai Kelas ${subject}`,
      });
      setPendingSyncCount(q.length);
      return;
    }

    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => ({
        ...prev,
        grades: [...prev.grades.filter((g) => g.classId !== classId), ...optimisticList],
      }));
      return;
    }

    const savedList = await authedFetch('/api/workspace/grades', {
      method: 'PUT',
      body: JSON.stringify({ classId, subject, items }),
    });
    setWorkspace((prev) => ({
      ...prev,
      grades: [...prev.grades.filter((g) => g.classId !== classId), ...savedList],
    }));
    safeFirestoreSync(async (uid) => {
      await Promise.all(
        (savedList as Array<Record<string, unknown> & { id?: number; studentId: number; subject: string }>).map(
          (gr, idx) =>
            syncRecordToFirestore(
              uid,
              'grade',
              gr.id ?? `${classId}_${gr.studentId}_${idx}`,
              gr.subject,
              { ...gr }
            )
        )
      );
    });
  };

  const handleSaveGradebookConfig = async (
    cfg: Omit<GradebookConfig, 'id' | 'updatedAt'>
  ): Promise<GradebookConfig> => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const savedCfg: GradebookConfig = {
        ...cfg,
        id: Date.now(),
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => {
        const filtered = prev.gradebookConfigs.filter((c) => c.classId !== cfg.classId);
        return { ...prev, gradebookConfigs: [...filtered, savedCfg] };
      });
      return savedCfg;
    }

    const saved = (await authedFetch('/api/workspace/gradebook-config', {
      method: 'PUT',
      body: JSON.stringify(cfg),
    })) as GradebookConfig;
    setWorkspace((prev) => {
      const filtered = prev.gradebookConfigs.filter((c) => c.classId !== saved.classId);
      return { ...prev, gradebookConfigs: [...filtered, saved] };
    });
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'gradebookConfig', saved.classId, saved.subject, {
        ...saved,
      });
    });
    return saved;
  };

  const handleSaveQuiz = async (quiz: {
    title: string;
    subject: string;
    faseKelas: string;
    questionType: string;
    cognitiveLevel: string;
    questionCount: number;
    data: QuizPackageData;
  }): Promise<QuizPackage> => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const newQuiz: QuizPackage = {
        id: Date.now(),
        ...quiz,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        quizzes: [newQuiz, ...prev.quizzes],
      }));
      return newQuiz;
    }

    const saved = await authedFetch('/api/workspace/quizzes', {
      method: 'POST',
      body: JSON.stringify(quiz),
    });
    setWorkspace((prev) => ({
      ...prev,
      quizzes: [saved, ...prev.quizzes],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'quiz', saved.id, saved.title, { ...saved });
    });
    return saved;
  };

  const handleSaveInteractiveQuiz = async (quiz: {
    title: string;
    subject: string;
    faseKelas: string;
    gameMode: GameMode;
    sourceSummary: string;
    data: InteractiveGameData;
  }): Promise<InteractiveQuiz> => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const slug = quiz.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 20);
      const newIq: InteractiveQuiz = {
        id: Date.now(),
        shareCode: `${slug || 'kuis'}-${Math.random().toString(36).slice(2, 6)}`,
        ...quiz,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        interactiveQuizzes: [newIq, ...prev.interactiveQuizzes],
      }));
      return newIq;
    }

    const saved = await authedFetch('/api/workspace/interactive-quizzes', {
      method: 'POST',
      body: JSON.stringify(quiz),
    });
    setWorkspace((prev) => ({
      ...prev,
      interactiveQuizzes: [saved, ...prev.interactiveQuizzes],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'interactiveQuiz', saved.id, saved.title, { ...saved });
      await syncPublicSharedToFirestore(uid, saved.shareCode, 'quiz', saved.title, { ...saved });
    });
    return saved;
  };

  const handleCreateMaterial = async (payload: {
    classId: number;
    title: string;
    subject: string;
    faseKelas: string;
    mediaType: LearningMaterialMediaType;
    resourceUrl: string;
    fileName?: string;
    description: string;
  }): Promise<LearningMaterial> => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const slug = payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 20);
      const created: LearningMaterial = {
        id: Date.now(),
        shareCode: `${slug || 'materi'}-${Math.random().toString(36).slice(2, 6)}`,
        ...payload,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        learningMaterials: [created, ...prev.learningMaterials],
      }));
      return created;
    }

    const created = (await authedFetch('/api/workspace/materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as LearningMaterial;
    setWorkspace((prev) => ({
      ...prev,
      learningMaterials: [created, ...prev.learningMaterials],
    }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'learningMaterial', created.id, created.title, {
        ...created,
      });
      await syncPublicSharedToFirestore(uid, created.shareCode, 'material', created.title, {
        ...created,
      });
    });
    return created;
  };

  const handleDeleteMaterial = async (id: number) => {
    if (!isDemoMode && firebaseUser && !cloudDbUnavailable) {
      await authedFetch(`/api/workspace/materials/${id}`, { method: 'DELETE' });
    }
    setWorkspace((prev) => ({
      ...prev,
      learningMaterials: prev.learningMaterials.filter((m) => m.id !== id),
    }));
  };

  const handleUpdateProfile = async (profile: GtkProfile) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      setWorkspace((prev) => ({ ...prev, profile }));
      return;
    }
    const updated = await authedFetch('/api/workspace/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
    setWorkspace((prev) => ({ ...prev, profile: updated }));
    safeFirestoreSync(async (uid) => {
      await syncProfileToFirestore(uid, updated);
    });
  };

  const handleAddClass = async (payload: {
    name: string;
    fase: string;
    academicYear: string;
    subject: string;
    targetMeetings: number;
  }) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const newClass = { id: Date.now(), ...payload };
      setWorkspace((prev) => ({ ...prev, classes: [...prev.classes, newClass] }));
      return;
    }
    const created = await authedFetch('/api/workspace/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => ({ ...prev, classes: [...prev.classes, created] }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'class', created.id, created.name, { ...created });
    });
  };

  const handleImportClasses = async (
    items: Array<{
      name: string;
      fase: string;
      academicYear: string;
      subject: string;
      targetMeetings: number;
    }>
  ) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const base = Date.now();
      const created = items.map((it, idx) => ({ id: base + idx, ...it }));
      setWorkspace((prev) => ({ ...prev, classes: [...prev.classes, ...created] }));
      return;
    }
    const created = (await authedFetch('/api/workspace/classes/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    })) as WorkspaceState['classes'];
    setWorkspace((prev) => ({
      ...prev,
      classes: [...prev.classes, ...created],
    }));
    safeFirestoreSync(async (uid) => {
      await Promise.all(
        created.map((cls) => syncRecordToFirestore(uid, 'class', cls.id, cls.name, { ...cls }))
      );
    });
  };

  const handleAddStudent = async (payload: {
    classId: number;
    nis: string;
    fullName: string;
    gender: 'L' | 'P';
  }) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const newStudent = { id: Date.now(), ...payload };
      setWorkspace((prev) => ({ ...prev, students: [...prev.students, newStudent] }));
      return;
    }
    const created = await authedFetch('/api/workspace/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setWorkspace((prev) => ({ ...prev, students: [...prev.students, created] }));
    safeFirestoreSync(async (uid) => {
      await syncRecordToFirestore(uid, 'student', created.id, created.fullName, { ...created });
    });
  };

  const handleImportStudents = async (
    items: Array<{
      classId: number;
      nis: string;
      fullName: string;
      gender: 'L' | 'P';
    }>
  ) => {
    if (isDemoMode || !firebaseUser || cloudDbUnavailable) {
      const base = Date.now();
      const created = items.map((it, idx) => ({ id: base + idx, ...it }));
      setWorkspace((prev) => ({ ...prev, students: [...prev.students, ...created] }));
      return;
    }
    const created = (await authedFetch('/api/workspace/students/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    })) as WorkspaceState['students'];
    setWorkspace((prev) => ({
      ...prev,
      students: [...prev.students, ...created],
    }));
    safeFirestoreSync(async (uid) => {
      await Promise.all(
        created.map((st) => syncRecordToFirestore(uid, 'student', st.id, st.fullName, { ...st }))
      );
    });
  };

  const handleSyncAllToFirebase = async () => {
    if (!firebaseUser || isDemoMode) {
      throw new Error(
        'Silakan masuk dengan akun Google terlebih dahulu untuk menyinkronkan database ke Firebase Firestore.'
      );
    }
    return syncFullWorkspaceToFirestore(firebaseUser.uid, workspace);
  };

  const handleCreateSpreadsheet = async () => {
    const token = getSheetsAccessToken();
    if (!token) {
      throw new Error('Silakan klik "Masuk / Beri Izin Google Sheets" terlebih dahulu.');
    }
    const created = await createEduCloudSpreadsheet(token, workspace);
    await handleUpdateProfile({
      ...workspace.profile,
      spreadsheetId: created.spreadsheetId,
      spreadsheetUrl: created.spreadsheetUrl,
    });
    return created;
  };

  const handleSyncToSpreadsheet = async (spreadsheetId: string) => {
    const token = getSheetsAccessToken();
    if (!token) {
      throw new Error('Sesi token Google Sheets berakhir. Silakan beri izin ulang.');
    }
    const res = await syncWorkspaceToGoogleSheet(token, spreadsheetId, workspace);
    if (
      workspace.profile.spreadsheetId !== spreadsheetId ||
      workspace.profile.spreadsheetUrl !== res.spreadsheetUrl
    ) {
      await handleUpdateProfile({
        ...workspace.profile,
        spreadsheetId,
        spreadsheetUrl: res.spreadsheetUrl,
      });
    }
    return res;
  };

  // --- Standalone Public Student Player & Material Gates ---
  if (loadingStandalone || loadingMaterialStandalone) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {loadingMaterialStandalone ? 'Memuat bahan ajar siswa...' : 'Memuat kuis interaktif...'}
        </p>
      </div>
    );
  }

  if (standaloneQuiz) {
    return (
      <InteractiveGamePlayer
        quizTitle={standaloneQuiz.title}
        subject={standaloneQuiz.subject}
        faseKelas={standaloneQuiz.faseKelas}
        data={standaloneQuiz.data}
        standalone
        onExitStandalone={() => {
          setStandaloneQuiz(null);
          if (typeof window !== 'undefined' && window.location.search.includes('play=')) {
            window.history.replaceState({}, '', '/');
          }
        }}
      />
    );
  }

  if (standaloneMaterial) {
    return (
      <StudentMaterialViewer
        material={standaloneMaterial}
        standalone
        theme={theme}
        onToggleTheme={toggleTheme}
        onExitStandalone={() => {
          setStandaloneMaterial(null);
          if (typeof window !== 'undefined' && window.location.search.includes('material=')) {
            window.history.replaceState({}, '', '/');
          }
        }}
      />
    );
  }

  // --- Rendering Gate ---
  if (!authInitialized && !isDemoMode) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-indigo-800 text-white flex items-center justify-center mx-auto">
            <BookOpenCheck className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Menyiapkan ruang kerja EduCloud Guru...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser && !isDemoMode) {
    return (
      <AuthGate
        onGoogleLogin={handleGoogleLogin}
        onEnterDemo={handleEnterDemo}
        authLoading={authLoading}
        authError={authError}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const currentNavItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 dark:bg-slate-950 text-slate-100 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5 text-white" />
          </div>
          <span className="text-base font-bold tracking-tight whitespace-nowrap">
            EduCloud Guru
          </span>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Teacher Profile Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={workspace.profile.avatarUrl || DEFAULT_AVATAR_URL}
              alt={workspace.profile.fullName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-slate-700 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {workspace.profile.fullName}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {isDemoMode ? 'Mode Uji Coba' : workspace.profile.email}
              </p>
            </div>
          </div>

          {isDemoMode ? (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk Google (Cloud)
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          )}

          <p className="text-[11px] text-slate-400 text-center pt-1 border-t border-slate-800/80">
            Copyright by zieridho13
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar (Strict 1-row) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              EduCloud Guru
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
              {currentNavItem.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline">Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-700" />
                  <span className="hidden sm:inline">Gelap</span>
                </>
              )}
            </button>

            {isDemoMode ? (
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
              >
                Kembali ke Login
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('journal')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                Catat KBM
              </button>
            )}
          </div>
        </header>

        {/* Contextual Offline / Cloud SQL Fallback Banner */}
        {(!isOnline || pendingSyncCount > 0 || syncNotice || (cloudDbUnavailable && !isDemoMode && Boolean(firebaseUser))) && (
          <div
            role="status"
            className={`px-4 sm:px-6 lg:px-8 py-2.5 border-b text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
              !isOnline || cloudDbUnavailable
                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : syncNotice
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                {!isOnline
                  ? `Mode Luring Aktif: Input absen, jurnal, dan nilai tetap tersimpan lokal${pendingSyncCount > 0 ? ` (${pendingSyncCount} antrean sinkronisasi)` : ''}.`
                  : cloudDbUnavailable
                  ? 'Mode Penyimpanan Lokal Aktif: Koneksi Cloud SQL belum tersambung pada proyek ini; seluruh perubahan tetap tersimpan di perangkat.'
                  : syncNotice
                  ? syncNotice
                  : `${pendingSyncCount} perubahan luring siap disinkronkan ke cloud.`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isOnline && cloudDbUnavailable && idToken && (
                <button
                  type="button"
                  disabled={loadingWorkspace}
                  onClick={() => void fetchCloudWorkspace(idToken, firebaseUser)}
                  className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`} />
                  Coba Hubungkan Ulang
                </button>
              )}
              {isOnline && pendingSyncCount > 0 && !cloudDbUnavailable && (
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={() => void runOfflineSync()}
                  className="px-3 py-1 rounded-lg bg-indigo-800 hover:bg-indigo-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
                  {syncingOffline ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loadingWorkspace ? (
            <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
              Menyinkronkan data pembelajaran dari Cloud SQL...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView workspace={workspace} onNavigate={setActiveTab} />
              )}
              {activeTab === 'journal' && (
                <JournalAttendanceView
                  workspace={workspace}
                  onSaveJournal={handleSaveJournal}
                  onUploadPhoto={handleUploadPhoto}
                  onSaveGtkAttendance={handleSaveGtkAttendance}
                  onSaveAnecdotalNote={handleSaveAnecdotalNote}
                />
              )}
              {activeTab === 'classes' && (
                <ClassOverviewView
                  workspace={workspace}
                  onNavigate={setActiveTab}
                  onOpenStandaloneMaterial={(mat) => setStandaloneMaterial(mat)}
                />
              )}
              {activeTab === 'ai-admin' && (
                <AiAdminGeneratorView
                  workspace={workspace}
                  onSaveDocument={handleSaveDocument}
                  onDeleteDocument={handleDeleteDocument}
                />
              )}
              {activeTab === 'quiz-grades' && (
                <QuizAndGradesView
                  workspace={workspace}
                  onSaveGrades={handleSaveGrades}
                  onSaveGradebookConfig={handleSaveGradebookConfig}
                  onSaveQuiz={handleSaveQuiz}
                  onAddScorePoint={handleAddScorePoint}
                />
              )}
              {activeTab === 'materials' && (
                <LearningMaterialsView
                  workspace={workspace}
                  onCreateMaterial={handleCreateMaterial}
                  onDeleteMaterial={handleDeleteMaterial}
                  onUploadFile={handleUploadMaterialFile}
                  onOpenStandaloneMaterial={(mat) => setStandaloneMaterial(mat)}
                />
              )}
              {activeTab === 'studio' && (
                <InteractiveStudioView
                  workspace={workspace}
                  onSaveInteractiveQuiz={handleSaveInteractiveQuiz}
                  onSaveDocument={handleSaveDocument}
                  onOpenStandalonePlay={(iq) => setStandaloneQuiz(iq)}
                />
              )}
              {activeTab === 'profile' && (
                <ProfileAndClassView
                  workspace={workspace}
                  isDemoMode={isDemoMode}
                  firebaseReady={firebaseReady}
                  hasSheetsToken={hasSheetsToken}
                  onUpdateProfile={handleUpdateProfile}
                  onUploadPhoto={handleUploadPhoto}
                  onAddClass={handleAddClass}
                  onImportClasses={handleImportClasses}
                  onAddStudent={handleAddStudent}
                  onImportStudents={handleImportStudents}
                  onAuthorizeSheets={handleAuthorizeSheets}
                  onSyncAllToFirebase={handleSyncAllToFirebase}
                  onCreateSpreadsheet={handleCreateSpreadsheet}
                  onSyncToSpreadsheet={handleSyncToSpreadsheet}
                />
              )}
            </>
          )}
        </main>

        <footer className="px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          EduCloud Guru · Platform Manajemen Administrasi &amp; Pembelajaran Guru Kurikulum Merdeka · Copyright by zieridho13
        </footer>
      </div>

      {/* Mobile Bottom Thumb Navigation */}
      <nav
        aria-label="Navigasi seluler"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-8 items-center px-0.5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[46px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 px-0.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}
