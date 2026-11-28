import React, { useState } from 'react';
import { BookOpenCheck, Cloud, LogIn, Moon, ShieldCheck, Sparkles, Sun, UserCheck } from 'lucide-react';
import { LOGIN_HERO_BANNER_URL } from '../utils/seedData';

interface AuthGateProps {
  onGoogleLogin: () => Promise<void>;
  onEnterDemo: () => void;
  authLoading: boolean;
  authError: string | null;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  onGoogleLogin,
  onEnterDemo,
  authLoading,
  authError,
  theme = 'light',
  onToggleTheme,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Visual & Editorial Showcase */}
      <div className="relative lg:w-1/2 min-h-[260px] lg:min-h-screen bg-slate-900 overflow-hidden flex flex-col justify-between p-8 lg:p-12">
        <img
          src={LOGIN_HERO_BANNER_URL}
          alt="Ruang kelas modern Kurikulum Merdeka Indonesia"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/70 to-slate-950/40" />

        <div className="relative z-10 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
              <BookOpenCheck className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight">EduCloud Guru</span>
          </div>
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Ubah mode gelap atau terang"
              className="lg:hidden min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
            </button>
          )}
        </div>

        <div className="relative z-10 max-w-lg space-y-4 mt-8 lg:mt-0">
          <p className="text-xs font-medium tracking-wide text-emerald-300">
            Kurikulum Merdeka · Cloud Administrasi Guru
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
            Kelola Administrasi Ajar, Jurnal Kelas, dan Penilaian dalam Satu Ruang Terpadu.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Dirancang khusus untuk guru Indonesia—mulai dari presensi siswa cepat di kelas, penyusunan Modul Ajar, Prota, Promes, LKPD dengan Gemini AI, bahan ajar siap bagi ke siswa, hingga sinkronisasi Firebase &amp; Google Spreadsheet.
          </p>
          <div className="pt-2 flex flex-wrap gap-6 text-xs text-slate-300">
            <span className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-400" />
              Sinkronisasi Firebase, Sheets &amp; Cloud SQL
            </span>
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-300" />
              AI Generator Kurikulum Merdeka
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Ekspor &amp; Impor XLSX, PDF, DOCX
            </span>
          </div>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="hidden lg:flex justify-end">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Ubah mode gelap atau terang"
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Mode Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-700" />
                  <span>Mode Gelap</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="my-auto flex items-center justify-center py-6">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Masuk GTK
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Daftar Akun Baru
                </button>
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 pt-2">
                {mode === 'login' ? 'Selamat Datang Kembali, Bapak/Ibu Guru' : 'Registrasi Profil GTK Baru'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {mode === 'login'
                  ? 'Masuk dengan akun Google Anda untuk mengakses data kelas, jurnal mengajar, Firebase, dan Google Spreadsheet.'
                  : 'Gunakan akun Google atau akun belajar.id Anda. Setelah masuk, 1 kelas contoh, 10 data siswa, dan 2 jurnal awal disiapkan otomatis.'}
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200 leading-relaxed"
              >
                {authError}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={authLoading}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-indigo-800 hover:bg-indigo-900 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authLoading
                  ? 'Menghubungkan ke Akun Google...'
                  : mode === 'login'
                    ? 'Masuk dengan Google (Cloud Sync)'
                    : 'Daftar dengan Google (belajar.id / Gmail)'}
              </button>

              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                <span className="flex-shrink mx-3 text-xs text-slate-400 dark:text-slate-500">
                  atau uji coba langsung
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
              </div>

              <button
                type="button"
                onClick={onEnterDemo}
                className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Masuk Mode Uji Coba (Data Contoh)
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <p>
                Data contoh mencakup: Kelas <strong>X Merdeka 1</strong>, <strong>10 siswa</strong>, dan{' '}
                <strong>2 jurnal mengajar</strong> siap uji.
              </p>
            </div>
          </div>
        </div>

        <footer className="text-center text-xs text-slate-500 dark:text-slate-400 pt-2">
          EduCloud Guru · Copyright by zieridho13
        </footer>
      </div>
    </div>
  );
};
