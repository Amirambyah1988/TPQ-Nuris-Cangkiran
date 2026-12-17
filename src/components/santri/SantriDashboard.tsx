import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
  limit,
  doc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import {
  CreditCard,
  ClipboardCheck,
  BookOpenCheck,
  Wallet,
  Camera,
  LogOut,
  CheckCircle2,
  Copy,
  Upload,
  User,
  Award,
  Landmark,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  TpqProfile,
  UserAccount,
  Santri,
  SantriStatus,
  AbsensiSantri,
  ProgressLog,
  SantriHafalan,
  BankAccount,
  SyahriahPayment,
  TransferProof,
  KeuanganEntry,
  DokumentasiItem,
  DEFAULT_LOGO_URL,
  MONTH_NAMES_ID,
  formatRupiah,
  formatMonthKey,
  formatTanggalIndo,
  getTodayISO,
  getCurrentMonthKey,
  generateSafeId,
} from '../../types';
import { compressImageFile } from '../../utils/imageUtils';
import { Modal, ConfirmModal } from '../Modal';

type SantriNavTab = 'beranda' | 'absensi' | 'progress' | 'syahriah' | 'dokumentasi';

interface SantriDashboardProps {
  userAccount: UserAccount;
  tpqProfile: TpqProfile;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function SantriDashboard({
  userAccount,
  tpqProfile,
  onShowToast,
}: SantriDashboardProps) {
  const [activeTab, setActiveTab] = useState<SantriNavTab>('beranda');
  const [logoutOpen, setLogoutOpen] = useState(false);

  const [santriProfile, setSantriProfile] = useState<Santri | null>(null);
  const [santriStatusList, setSantriStatusList] = useState<SantriStatus[]>([]);
  const [absensiList, setAbsensiList] = useState<AbsensiSantri[]>([]);
  const [progressLogs, setProgressLogs] = useState<ProgressLog[]>([]);
  const [hafalanList, setHafalanList] = useState<SantriHafalan[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [payments, setPayments] = useState<SyahriahPayment[]>([]);
  const [myProofs, setMyProofs] = useState<TransferProof[]>([]);
  const [keuanganList, setKeuanganList] = useState<KeuanganEntry[]>([]);
  const [dokumentasiList, setDokumentasiList] = useState<DokumentasiItem[]>([]);

  // Upload transfer proof form
  const [proofYear, setProofYear] = useState(new Date().getFullYear());
  const [proofMonths, setProofMonths] = useState<string[]>([getCurrentMonthKey()]);
  const [proofNominal, setProofNominal] = useState(
    String(tpqProfile.nominalSyahriahDefault ?? 50000)
  );
  const [proofBank, setProofBank] = useState('');
  const [proofDate, setProofDate] = useState(getTodayISO());
  const [proofFoto, setProofFoto] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<DokumentasiItem | null>(null);

  const loginEmail = userAccount.email;

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'santri'), where('loginEmail', '==', loginEmail)),
        (snap) => {
          if (!snap.empty) {
            const d = snap.docs[0];
            setSantriProfile({ id: d.id, ...(d.data() as Omit<Santri, 'id'>) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'santri')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'santriStatus'), where('nama', '>=', ''), limit(500)),
        (snap) => {
          setSantriStatusList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SantriStatus, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'santriStatus')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'absensiSantri'), where('santriLoginEmail', '==', loginEmail)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AbsensiSantri, 'id'>),
          }));
          list.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
          setAbsensiList(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'absensiSantri')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'progressLogs'), where('santriLoginEmail', '==', loginEmail)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProgressLog, 'id'>),
          }));
          list.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
          setProgressLogs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'progressLogs')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'santriHafalan'), where('santriLoginEmail', '==', loginEmail)),
        (snap) => {
          setHafalanList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SantriHafalan, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'santriHafalan')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bankAccounts'), where('aktif', '==', true), limit(50)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BankAccount, 'id'>) }))
            .filter((b) => b.aktif);
          setBankAccounts(list);
          if (list.length > 0 && !proofBank) {
            setProofBank(`${list[0].namaBank} (${list[0].nomorRekening})`);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bankAccounts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'syahriahPayments'), where('santriLoginEmail', '==', loginEmail)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SyahriahPayment, 'id'>),
          }));
          list.sort((a, b) => b.tanggalBayar.localeCompare(a.tanggalBayar));
          setPayments(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'syahriahPayments')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transferProofs'), where('santriLoginEmail', '==', loginEmail)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TransferProof, 'id'>),
          }));
          list.sort((a, b) => b.tanggalTransfer.localeCompare(a.tanggalTransfer));
          setMyProofs(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transferProofs')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'keuangan'), where('tanggal', '>=', '0000-01-01'), limit(500)),
        (snap) => {
          setKeuanganList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KeuanganEntry, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'keuangan')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'dokumentasi'), where('tanggal', '>=', '0000-01-01'), limit(200)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DokumentasiItem, 'id'>),
          }));
          list.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
          setDokumentasiList(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'dokumentasi')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [loginEmail]);

  const currentMonth = getCurrentMonthKey();

  // Only show Lancar items in Santri Progress view
  const lancarBacaanLogs = useMemo(
    () => progressLogs.filter((l) => l.status === 'Lancar'),
    [progressLogs]
  );

  const lancarSuratHafalan = useMemo(
    () => hafalanList.filter((h) => h.status === 'Lancar' && h.kategori === 'Surat'),
    [hafalanList]
  );

  const lancarLainHafalan = useMemo(
    () => hafalanList.filter((h) => h.status === 'Lancar' && h.kategori !== 'Surat'),
    [hafalanList]
  );

  const attendanceSummary = useMemo(() => {
    const hadir = absensiList.filter((a) => a.status === 'Hadir').length;
    const izin = absensiList.filter((a) => a.status === 'Izin').length;
    const sakit = absensiList.filter((a) => a.status === 'Sakit').length;
    const alpha = absensiList.filter((a) => a.status === 'Alpha').length;
    return { hadir, izin, sakit, alpha };
  }, [absensiList]);

  const myPaidMonthsSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of payments) {
      if (p.status === 'Lunas') {
        for (const m of p.bulanList) set.add(m);
      }
    }
    return set;
  }, [payments]);

  const keuanganWithBalance = useMemo(() => {
    const sorted = [...keuanganList].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    let saldo = 0;
    return sorted.map((item, idx) => {
      saldo += (item.masuk || 0) - (item.keluar || 0);
      return { ...item, no: idx + 1, saldo };
    });
  }, [keuanganList]);

  const paidThisMonthSantri = useMemo(
    () => santriStatusList.filter((s) => (s.paidMonths || []).includes(currentMonth)),
    [santriStatusList, currentMonth]
  );

  const unpaidThisMonthSantri = useMemo(
    () => santriStatusList.filter((s) => !(s.paidMonths || []).includes(currentMonth)),
    [santriStatusList, currentMonth]
  );

  const handleCopyRek = async (rek: string) => {
    try {
      await navigator.clipboard.writeText(rek);
      onShowToast('success', `Nomor rekening ${rek} disalin.`);
    } catch {
      onShowToast('info', `No. Rekening: ${rek}`);
    }
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.72);
      setProofFoto(compressed);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Gagal memproses bukti transfer.');
    }
  };

  const toggleProofMonth = (key: string) => {
    setProofMonths((prev) => {
      const next = prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key];
      const baseNominal = tpqProfile.nominalSyahriahDefault ?? 50000;
      setProofNominal(String(Math.max(1, next.length) * baseNominal));
      return next;
    });
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (proofMonths.length === 0) {
      onShowToast('error', 'Pilih minimal 1 bulan yang dibayar.');
      return;
    }
    if (!proofFoto) {
      onShowToast('error', 'Unggah foto bukti transfer terlebih dahulu.');
      return;
    }
    const santriId = santriProfile?.id || userAccount.santriId || userAccount.uid;
    const santriNama = santriProfile?.nama || userAccount.name;
    const targetBank =
      proofBank ||
      (bankAccounts[0]
        ? `${bankAccounts[0].namaBank} (${bankAccounts[0].nomorRekening})`
        : 'Transfer Bank TPQ');

    setSubmittingProof(true);
    const id = generateSafeId('proof');
    try {
      await setDoc(doc(db, 'transferProofs', id), {
        santriId,
        santriNama,
        santriLoginEmail: loginEmail,
        bulanList: [...proofMonths].sort(),
        nominal: Number(proofNominal) || 0,
        bankTujuan: targetBank,
        tanggalTransfer: proofDate,
        buktiUrl: proofFoto,
        catatan: proofNote.trim(),
        status: 'Menunggu',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProofFoto('');
      setProofNote('');
      onShowToast(
        'success',
        'Bukti transfer berhasil dikirim dan notifikasi telah diteruskan ke Asatidz.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `transferProofs/${id}`);
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setLogoutOpen(false);
    onShowToast('info', 'Anda telah keluar dari Portal Santri.');
  };

  const navItems: {
    id: SantriNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'beranda', label: 'Beranda', icon: CreditCard },
    { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
    { id: 'progress', label: 'Progres', icon: BookOpenCheck },
    { id: 'syahriah', label: 'Syahriah', icon: Wallet },
    { id: 'dokumentasi', label: 'Galeri', icon: Camera },
  ];

  const displayName = santriProfile?.nama || userAccount.name;
  const displayNik = santriProfile?.nik || userAccount.nik || '-';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-24">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={tpqProfile.logoUrl || DEFAULT_LOGO_URL}
              alt={tpqProfile.namaTpq}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_LOGO_URL;
              }}
            />
            <span className="font-display font-bold text-base text-slate-900 truncate">
              {tpqProfile.namaTpq}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-xl inline-flex items-center gap-1.5 shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
        {/* TAB 1: Beranda & Kartu Digital Santri */}
        {activeTab === 'beranda' && (
          <div className="space-y-6">
            {/* Kartu Digital Santri Profesional */}
            <div className="bg-emerald-950 text-white rounded-3xl p-6 sm:p-8 shadow-md relative overflow-hidden">
              <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-emerald-800/30 pointer-events-none" />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-white/15">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-white p-1 shrink-0">
                    <img
                      src={tpqProfile.logoUrl || DEFAULT_LOGO_URL}
                      alt={tpqProfile.namaTpq}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-emerald-300 tracking-wide">
                      Kartu Digital Santri Resmi
                    </p>
                    <h2 className="text-lg font-bold text-white">{tpqProfile.namaTpq}</h2>
                  </div>
                </div>
                <span className="text-xs font-mono text-emerald-200">
                  Tahun Berdiri {tpqProfile.tahunBerdiri}
                </span>
              </div>

              <div className="relative z-10 pt-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                {santriProfile?.fotoUrl ? (
                  <img
                    src={santriProfile.fotoUrl}
                    alt={displayName}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-emerald-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-emerald-900 border border-emerald-700 flex items-center justify-center shrink-0">
                    <User className="w-10 h-10 text-emerald-300" />
                  </div>
                )}

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  <div>
                    <p className="text-xs text-emerald-300">Nama Lengkap Santri</p>
                    <p className="text-xl font-bold text-white mt-0.5">{displayName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-emerald-300">Nomor Induk (NIK)</p>
                    <p className="text-base font-mono font-semibold text-white mt-0.5 tabular-nums">
                      {displayNik}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-emerald-300">Terdaftar Sejak</p>
                    <p className="text-sm text-emerald-50 mt-0.5 tabular-nums">
                      {santriProfile?.terdaftarTanggal
                        ? formatTanggalIndo(santriProfile.terdaftarTanggal)
                        : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-emerald-300">Status Syahriah Bulan Ini</p>
                    <p className="text-sm font-semibold text-emerald-200 mt-0.5">
                      {myPaidMonthsSet.has(currentMonth)
                        ? `Lunas (${formatMonthKey(currentMonth)})`
                        : `Belum Lunas (${formatMonthKey(currentMonth)})`}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Ringkasan Cepat */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => setActiveTab('absensi')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Total Kehadiran</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {attendanceSummary.hadir}
                </p>
                <p className="text-xs text-slate-500 mt-1">Pertemuan hadir</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('progress')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Surat Juz 30 Lancar</p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {lancarSuratHafalan.length}
                  <span className="text-sm font-normal text-slate-400"> / 37</span>
                </p>
                <p className="text-xs text-slate-500 mt-1">Surat telah dihafal</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('progress')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Doa & Hadist Lancar</p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {lancarLainHafalan.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">Item hafalan lancar</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('syahriah')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">Syahriah Terbayar</p>
                <p className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
                  {myPaidMonthsSet.size}
                </p>
                <p className="text-xs text-slate-500 mt-1">Bulan tercatat lunas</p>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Absensi Santri */}
        {activeTab === 'absensi' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Hadir</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {attendanceSummary.hadir}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Izin</p>
                <p className="text-2xl font-bold text-sky-700 mt-1 tabular-nums">
                  {attendanceSummary.izin}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Sakit</p>
                <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                  {attendanceSummary.sakit}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Alpha</p>
                <p className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
                  {attendanceSummary.alpha}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">Riwayat Kehadiran</h3>
              </div>
              {absensiList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada catatan absensi untuk {displayName}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {absensiList.map((a) => (
                    <div
                      key={a.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">
                          {formatTanggalIndo(a.tanggal)}
                        </p>
                        {a.catatan && (
                          <p className="text-xs text-slate-500 mt-0.5">{a.catatan}</p>
                        )}
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          a.status === 'Hadir'
                            ? 'text-emerald-700'
                            : a.status === 'Izin'
                              ? 'text-sky-700'
                              : a.status === 'Sakit'
                                ? 'text-amber-700'
                                : 'text-red-700'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Progress Harian & Hafalan (HANYA YANG SUDAH LANCAR/HAFAL) */}
        {activeTab === 'progress' && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-base font-bold text-slate-900">
                Capaian Belajar & Hafalan yang Sudah Lancar
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Menampilkan bacaan Iqra/Al-Qur'an, surat Juz 30, doa, hadist, dan bacaan shalat yang telah dinyatakan lancar oleh Asatidz.
              </p>
            </div>

            {/* Bacaan Iqra / Al-Qur'an Lancar */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  Bacaan Iqra / Al-Qur'an (Lancar)
                </h4>
                <span className="text-xs font-mono text-emerald-700 tabular-nums">
                  {lancarBacaanLogs.length} capaian
                </span>
              </div>
              {lancarBacaanLogs.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Belum ada catatan bacaan yang berstatus Lancar.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {lancarBacaanLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-5 py-3.5 flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {log.jenis} · {log.jilidAtauSurat} (Hal. {log.halaman})
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {formatTanggalIndo(log.tanggal)}
                          {log.catatan ? ` · ${log.catatan}` : ''}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Lancar
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hafalan Surat Juz 30 Lancar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-900">
                  Hafalan Surat Juz 30 (Lancar)
                </h4>
                <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                  {lancarSuratHafalan.length} / 37 Surat
                </span>
              </div>
              {lancarSuratHafalan.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Belum ada surat Juz 30 yang ditandai lancar.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {lancarSuratHafalan.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-start justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{item.judul}</p>
                        {item.catatan && (
                          <p className="text-xs text-slate-600 mt-0.5">{item.catatan}</p>
                        )}
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Hafalan Doa, Hadist, Bacaan Shalat Lancar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-700" />
                  <span>Hafalan Doa, Hadist & Bacaan Shalat (Lancar)</span>
                </h4>
                <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                  {lancarLainHafalan.length} Hafalan
                </span>
              </div>
              {lancarLainHafalan.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Belum ada hafalan doa, hadist, atau bacaan shalat yang ditandai lancar.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {lancarLainHafalan.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-medium text-emerald-700">{item.kategori}</p>
                        <p className="text-sm font-semibold text-slate-900">{item.judul}</p>
                        {item.catatan && (
                          <p className="text-xs text-slate-600 mt-0.5">{item.catatan}</p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Lancar
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: Syahriah, Kartu Digital Bayar, Upload Bukti, Status Tertib, & Laporan Keuangan */}
        {activeTab === 'syahriah' && (
          <div className="space-y-6">
            {/* Kartu Digital Pembayaran Syahriah */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Kartu Syahriah Digital — {displayName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Status pembayaran bulanan tahun {proofYear}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setProofYear((y) => y - 1)}
                    className="min-h-[36px] px-3 text-xs font-semibold bg-slate-100 rounded-lg"
                  >
                    -
                  </button>
                  <span className="text-sm font-mono font-bold px-2">{proofYear}</span>
                  <button
                    type="button"
                    onClick={() => setProofYear((y) => y + 1)}
                    className="min-h-[36px] px-3 text-xs font-semibold bg-slate-100 rounded-lg"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {MONTH_NAMES_ID.map((mName, idx) => {
                  const key = `${proofYear}-${String(idx + 1).padStart(2, '0')}`;
                  const paid = myPaidMonthsSet.has(key);
                  return (
                    <div
                      key={key}
                      className={`p-3 rounded-xl border text-center ${
                        paid
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <p className="text-xs font-semibold">{mName}</p>
                      <p className="text-[11px] font-bold mt-1">
                        {paid ? 'Lunas ✓' : 'Belum'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rekening Transfer & Upload Bukti */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h4 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-emerald-700" />
                    <span>Rekening Transfer Syahriah</span>
                  </h4>
                  {bankAccounts.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Belum ada rekening bank yang ditambahkan oleh pengurus TPQ.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {bankAccounts.map((bank) => (
                        <div
                          key={bank.id}
                          className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-xs font-semibold text-slate-500">
                              {bank.namaBank}
                            </p>
                            <p className="text-base font-mono font-bold text-slate-900 tabular-nums">
                              {bank.nomorRekening}
                            </p>
                            <p className="text-xs text-slate-600">a.n. {bank.atasNama}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyRek(bank.nomorRekening)}
                            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl inline-flex items-center gap-1.5 shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status Kiriman Bukti Transfer */}
                {myProofs.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <h4 className="text-sm font-bold text-slate-900 mb-3">
                      Riwayat Unggah Bukti Transfer
                    </h4>
                    <div className="space-y-2.5">
                      {myProofs.map((pr) => (
                        <div
                          key={pr.id}
                          className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {pr.bulanList.map(formatMonthKey).join(', ')}
                            </p>
                            <p className="text-slate-500 font-mono tabular-nums">
                              {formatRupiah(pr.nominal)} · {formatTanggalIndo(pr.tanggalTransfer)}
                            </p>
                          </div>
                          <span
                            className={`font-bold shrink-0 ${
                              pr.status === 'Disetujui'
                                ? 'text-emerald-700'
                                : pr.status === 'Menunggu'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {pr.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
                <h4 className="text-base font-bold text-slate-900 mb-4">
                  Unggah Bukti Transfer Syahriah
                </h4>
                <form onSubmit={handleSubmitProof} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Pilih Bulan yang Dibayar ({proofYear})
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {MONTH_NAMES_ID.map((mName, idx) => {
                        const key = `${proofYear}-${String(idx + 1).padStart(2, '0')}`;
                        const active = proofMonths.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleProofMonth(key)}
                            className={`min-h-[38px] px-2 py-1 text-xs font-medium rounded-lg border transition-colors ${
                              active
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {mName.slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Rekening Tujuan
                      </label>
                      {bankAccounts.length > 0 ? (
                        <select
                          value={proofBank}
                          onChange={(e) => setProofBank(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                        >
                          {bankAccounts.map((b) => {
                            const val = `${b.namaBank} (${b.nomorRekening})`;
                            return (
                              <option key={b.id} value={val}>
                                {val}
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          value={proofBank}
                          onChange={(e) => setProofBank(e.target.value)}
                          placeholder="Nama Bank & Rekening Tujuan"
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Nominal Transfer (Rp)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        required
                        value={proofNominal}
                        onChange={(e) => setProofNominal(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Tanggal Transfer
                      </label>
                      <input
                        type="date"
                        required
                        value={proofDate}
                        onChange={(e) => setProofDate(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Catatan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={proofNote}
                        onChange={(e) => setProofNote(e.target.value)}
                        placeholder="Transfer a.n. Ibu..."
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Foto Bukti Transfer
                    </label>
                    {proofFoto ? (
                      <div className="space-y-2">
                        <img
                          src={proofFoto}
                          alt="Preview Bukti Transfer"
                          className="max-h-48 rounded-xl border border-slate-200 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setProofFoto('')}
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Ganti Bukti Foto
                        </button>
                      </div>
                    ) : (
                      <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-emerald-600 transition-colors">
                        <Upload className="w-5 h-5 text-emerald-700" />
                        <span className="text-sm font-medium text-slate-700">
                          Pilih Foto / Struk Transfer
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleProofFileChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submittingProof}
                    className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
                  >
                    {submittingProof ? 'Mengirim Bukti...' : 'Kirim Bukti Pembayaran'}
                  </button>
                </form>
              </div>
            </div>

            {/* Daftar Santri Sudah Bayar & Belum Bayar Bulan Ini */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h4 className="text-base font-bold text-slate-900">
                Status Ketertiban Syahriah — {formatMonthKey(currentMonth)}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 mb-4">
                Transparansi pembayaran bulan berjalan agar wali santri lebih tertib menunaikan syahriah.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <h5 className="text-sm font-bold text-emerald-800 mb-2.5">
                    Sudah Bayar ({paidThisMonthSantri.length})
                  </h5>
                  {paidThisMonthSantri.length === 0 ? (
                    <p className="text-xs text-slate-500">Belum ada yang tercatat lunas bulan ini.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {paidThisMonthSantri.map((s, idx) => (
                        <div
                          key={s.id}
                          className="px-3.5 py-2.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-slate-900 font-medium">
                            {idx + 1}. {s.nama}
                          </span>
                          <span className="text-xs font-bold text-emerald-700">Lunas</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h5 className="text-sm font-bold text-amber-800 mb-2.5">
                    Belum Bayar ({unpaidThisMonthSantri.length})
                  </h5>
                  {unpaidThisMonthSantri.length === 0 ? (
                    <p className="text-xs text-emerald-700 font-medium">
                      Alhamdulillah, seluruh santri sudah melunasi syahriah bulan ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {unpaidThisMonthSantri.map((s, idx) => (
                        <div
                          key={s.id}
                          className="px-3.5 py-2.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-slate-900 font-medium">
                            {idx + 1}. {s.nama}
                          </span>
                          <span className="text-xs font-semibold text-amber-700">Belum</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Laporan Keuangan Transparan TPQ */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h4 className="text-base font-bold text-slate-900">
                  Laporan Keuangan TPQ (Transparan)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catatan keluar masuk kas lembaga secara terbuka untuk seluruh wali santri
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-4">No.</th>
                      <th className="py-3.5 px-4">Tanggal</th>
                      <th className="py-3.5 px-4">Uraian</th>
                      <th className="py-3.5 px-4 text-right">Masuk</th>
                      <th className="py-3.5 px-4 text-right">Keluar</th>
                      <th className="py-3.5 px-4 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {keuanganWithBalance.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          Belum ada data laporan keuangan.
                        </td>
                      </tr>
                    ) : (
                      keuanganWithBalance.map((k) => (
                        <tr key={k.id}>
                          <td className="py-3 px-4 text-slate-500 tabular-nums">{k.no}</td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap tabular-nums">
                            {formatTanggalIndo(k.tanggal)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{k.uraian}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                            {k.masuk > 0 ? formatRupiah(k.masuk) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-red-700 tabular-nums whitespace-nowrap">
                            {k.keluar > 0 ? formatRupiah(k.keluar) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRupiah(k.saldo)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: Dokumentasi Foto Kegiatan TPQ */}
        {activeTab === 'dokumentasi' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-base font-bold text-slate-900">
                Dokumentasi Kegiatan {tpqProfile.namaTpq}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Momen belajar mengaji, lomba, dan kegiatan santri terbaru.
              </p>
            </div>

            {dokumentasiList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Belum ada foto dokumentasi kegiatan yang diunggah.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {dokumentasiList.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPreviewDoc(item)}
                    className="text-left bg-white rounded-2xl border border-slate-200 overflow-hidden hover:border-emerald-300 transition-colors flex flex-col"
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      <img
                        src={item.fotoUrl}
                        alt={item.judul}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatTanggalIndo(item.tanggal)}
                      </p>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">{item.judul}</h4>
                      {item.deskripsi && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {item.deskripsi}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Tab Navigation */}
      <nav
        aria-label="Navigasi Portal Santri"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="max-w-3xl mx-auto px-2 py-1.5 grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Preview Foto Dokumentasi */}
      <Modal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.judul || ''}
        subtitle={previewDoc ? formatTanggalIndo(previewDoc.tanggal) : ''}
        maxWidthClass="max-w-2xl"
      >
        {previewDoc && (
          <div className="space-y-3">
            <img
              src={previewDoc.fotoUrl}
              alt={previewDoc.judul}
              className="w-full max-h-[60vh] object-contain rounded-xl bg-slate-100"
            />
            {previewDoc.deskripsi && (
              <p className="text-sm text-slate-700 leading-relaxed">{previewDoc.deskripsi}</p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
        title="Keluar dari Portal Santri"
        message="Apakah Anda yakin ingin keluar ke halaman login?"
        confirmLabel="Ya, Keluar"
        danger
      />
    </div>
  );
}
