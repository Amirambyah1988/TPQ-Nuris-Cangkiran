import React, { useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  GoogleAuthProvider,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import {
  BookOpen,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  KeyRound,
  MapPin,
  Building2,
  Calendar,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  TpqProfile,
  DEFAULT_LOGO_URL,
  DEFAULT_BANNER_URL,
  buildSantriEmail,
} from '../types';

interface AuthScreenProps {
  tpqProfile: TpqProfile;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type RoleTab = 'asatidz' | 'santri';
type AsatidzMode = 'login' | 'register' | 'forgot';

export function AuthScreen({ tpqProfile, onShowToast }: AuthScreenProps) {
  const [roleTab, setRoleTab] = useState<RoleTab>('asatidz');
  const [mode, setMode] = useState<AsatidzMode>('login');

  // Asatidz form states
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Santri form states
  const [nikOrUsername, setNikOrUsername] = useState('');
  const [santriPassword, setSantriPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showProviderHelp, setShowProviderHelp] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const logoSrc = tpqProfile.logoUrl || DEFAULT_LOGO_URL;

  const mapFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found'
    ) {
      setShowProviderHelp(true);
      return 'Metode login Email/Password belum diaktifkan di Firebase Console.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return 'Email/NIK atau kata sandi tidak sesuai. Periksa kembali data masuk Anda.';
    }
    if (code === 'auth/user-not-found') {
      return 'Akun tidak ditemukan. Pastikan Anda sudah terdaftar.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Email tersebut sudah terdaftar. Silakan masuk menggunakan akun Anda.';
    }
    if (code === 'auth/weak-password') {
      return 'Kata sandi minimal 6 karakter.';
    }
    if (code === 'auth/invalid-email') {
      return 'Format email atau NIK tidak valid.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Jendela masuk Google ditutup sebelum selesai.';
    }
    return err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses autentikasi.';
  };

  const handleAsatidzLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setShowProviderHelp(false);
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const userRef = doc(db, 'users', cred.user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        try {
          await setDoc(userRef, {
            uid: cred.user.uid,
            email: cred.user.email || email.trim(),
            name: cred.user.displayName || email.split('@')[0],
            role: 'asatidz',
            createdAt: serverTimestamp(),
          });
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.WRITE, `users/${cred.user.uid}`);
        }
      }
      onShowToast('success', 'Berhasil masuk ke Dashboard Asatidz.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAsatidzRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setShowProviderHelp(false);
    if (!nama.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (email.trim().toLowerCase().endsWith('@tpq.com')) {
      setErrorMsg('Domain @tpq.com dikhususkan untuk akun Santri yang dibuatkan Asatidz.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: nama.trim() });
      try {
        await setDoc(doc(db, 'users', cred.user.uid), {
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          name: nama.trim(),
          role: 'asatidz',
          createdAt: serverTimestamp(),
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `users/${cred.user.uid}`);
      }
      onShowToast('success', 'Akun Asatidz berhasil dibuat. Selamat datang!');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResetSent(false);
    if (!email.trim()) {
      setErrorMsg('Masukkan alamat email akun Anda.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
      onShowToast('success', 'Tautan reset kata sandi telah dikirim ke email Anda.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setShowProviderHelp(false);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      const userRef = doc(db, 'users', cred.user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        try {
          await setDoc(userRef, {
            uid: cred.user.uid,
            email: cred.user.email || '',
            name: cred.user.displayName || 'Asatidz TPQ',
            role: 'asatidz',
            createdAt: serverTimestamp(),
          });
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.WRITE, `users/${cred.user.uid}`);
        }
      }
      onShowToast('success', 'Berhasil masuk dengan akun Google.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSantriLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setShowProviderHelp(false);
    if (!nikOrUsername.trim() || !santriPassword) {
      setErrorMsg('NIK / Username dan kata sandi wajib diisi.');
      return;
    }
    const loginEmail = buildSantriEmail(nikOrUsername);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, santriPassword);
      onShowToast('success', 'Berhasil masuk ke Portal Santri.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Institutional Showcase Column (Full Desktop Presence + Mobile Header) */}
      <div className="lg:col-span-6 relative bg-emerald-950 text-white overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <img
          src={DEFAULT_BANNER_URL}
          alt="Suasana ruang belajar Taman Pendidikan Al-Qur'an"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/80 to-emerald-950/60" />

        {/* Institutional Identity Header */}
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white p-1.5 shadow-md shrink-0 overflow-hidden flex items-center justify-center">
            <img
              src={logoSrc}
              alt={`Logo ${tpqProfile.namaTpq}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-xl"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_LOGO_URL;
              }}
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-300 tracking-wide">
              Taman Pendidikan Al-Qur'an
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight truncate">
              {tpqProfile.namaTpq}
            </h1>
          </div>
        </div>

        {/* Center / Bottom Institution Info */}
        <div className="relative z-10 mt-8 lg:mt-0 space-y-6">
          <div className="max-w-lg">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
              Portal Administrasi Terpadu & Pemantauan Belajar Santri
            </h2>
            <p className="mt-3 text-sm sm:text-base text-emerald-100/90 leading-relaxed">
              Kelola data asatidz, absensi harian, progres Iqra dan hafalan Juz 30, hingga pembayaran syahriah secara transparan dan terhubung real-time.
            </p>
          </div>

          <div className="pt-5 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-emerald-100">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>{tpqProfile.alamat}</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Berdiri sejak {tpqProfile.tahunBerdiri || '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="truncate">{tpqProfile.badanHukum || '-'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-6 flex items-center justify-center p-5 sm:p-10 lg:p-14">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setRoleTab('asatidz');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                roleTab === 'asatidz'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Asatidz / Pengurus
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab('santri');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                roleTab === 'santri'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Santri / Wali
            </button>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div className="space-y-1">
                <p className="font-medium">{errorMsg}</p>
                {showProviderHelp && (
                  <p className="text-xs text-red-700 leading-relaxed">
                    Buka Firebase Console proyek <strong>adm-tpq</strong> → Authentication → Sign-in method → klik <strong>Email/Password</strong> → aktifkan lalu simpan. Anda juga dapat langsung menggunakan tombol <strong>Masuk dengan Google</strong> di bawah.
                  </p>
                )}
              </div>
            </div>
          )}

          {roleTab === 'asatidz' ? (
            <>
              {mode === 'login' && (
                <div>
                  <div className="mb-6">
                    <h3 className="text-xl font-bold text-slate-900">Masuk Dashboard Asatidz</h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Gunakan akun email yang terdaftar untuk mengelola TPQ.
                    </p>
                  </div>

                  <form onSubmit={handleAsatidzLogin} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Alamat Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ustadz@contoh.com"
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-sm font-medium text-slate-700">
                          Kata Sandi
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setErrorMsg(null);
                            setResetSent(false);
                          }}
                          className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline py-1"
                        >
                          Lupa password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label="Lihat kata sandi"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <span>{loading ? 'Memproses...' : 'Masuk Sebagai Asatidz'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px bg-slate-200 flex-1" />
                    <span className="text-xs text-slate-400">atau</span>
                    <div className="h-px bg-slate-200 flex-1" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full min-h-[46px] px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2.5"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    <span>Masuk dengan Google</span>
                  </button>

                  <p className="mt-6 text-center text-sm text-slate-600">
                    Belum punya akun Asatidz?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg(null);
                      }}
                      className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                    >
                      Buat Akun Baru
                    </button>
                  </p>
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <div className="mb-6">
                    <h3 className="text-xl font-bold text-slate-900">Daftar Akun Asatidz</h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Buat akun pengajar/pengurus untuk mulai mengelola TPQ.
                    </p>
                  </div>

                  <form onSubmit={handleAsatidzRegister} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Nama Lengkap
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={nama}
                          onChange={(e) => setNama(e.target.value)}
                          placeholder="Ustadz Ahmad"
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Alamat Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ustadz@contoh.com"
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Konfirmasi Kata Sandi
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
                    >
                      {loading ? 'Mendaftarkan...' : 'Daftar Akun'}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-sm text-slate-600">
                    Sudah memiliki akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg(null);
                      }}
                      className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                    >
                      Kembali ke Login
                    </button>
                  </p>
                </div>
              )}

              {mode === 'forgot' && (
                <div>
                  <div className="mb-6">
                    <h3 className="text-xl font-bold text-slate-900">Lupa Kata Sandi</h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Masukkan email akun Anda untuk menerima tautan pengaturan ulang kata sandi.
                    </p>
                  </div>

                  {resetSent && (
                    <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                      <span>
                        Email reset kata sandi telah dikirim ke <strong>{email}</strong>. Silakan periksa kotak masuk atau folder spam Anda.
                      </span>
                    </div>
                  )}

                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Alamat Email Terdaftar
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ustadz@contoh.com"
                          className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
                    >
                      {loading ? 'Mengirim...' : 'Kirim Tautan Reset Password'}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-sm text-slate-600">
                    Ingat kata sandi Anda?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg(null);
                      }}
                      className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                    >
                      Kembali ke Login
                    </button>
                  </p>
                </div>
              )}
            </>
          ) : (
            <div>
              <div className="mb-6">
                <h3 className="text-xl font-bold text-slate-900">Portal Santri & Wali</h3>
                <p className="text-sm text-slate-500 mt-1">
                  Masuk menggunakan NIK santri dan kata sandi yang dibuatkan oleh Asatidz.
                </p>
              </div>

              <form onSubmit={handleSantriLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    NIK Santri / Username
                  </label>
                  <div className="relative">
                    <BookOpen className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={nikOrUsername}
                      onChange={(e) => setNikOrUsername(e.target.value)}
                      placeholder="Contoh: 3374012005160001"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                    />
                  </div>
                  {nikOrUsername.trim() && (
                    <p className="mt-1.5 text-xs text-slate-500 font-mono">
                      Login akun: {buildSantriEmail(nikOrUsername)}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={santriPassword}
                      onChange={(e) => setSantriPassword(e.target.value)}
                      placeholder="Masukkan kata sandi dari Asatidz"
                      className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Lihat kata sandi"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>{loading ? 'Memverifikasi...' : 'Masuk Portal Santri'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
                Belum memiliki kata sandi santri? Silakan hubungi Ustadz/Ustadzah pengajar untuk dibuatkan akun berdasarkan NIK santri.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
