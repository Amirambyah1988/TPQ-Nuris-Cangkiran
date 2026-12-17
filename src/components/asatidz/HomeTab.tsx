import React, { useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import {
  Users,
  GraduationCap,
  CheckSquare,
  Wallet,
  Bell,
  Building2,
  Camera,
  Plus,
  Trash2,
  Upload,
  ArrowRight,
  Image as ImageIcon,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  TpqProfile,
  Asatidz,
  Santri,
  AbsensiSantri,
  SyahriahPayment,
  TransferProof,
  DokumentasiItem,
  KeuanganEntry,
  DEFAULT_LOGO_URL,
  DEFAULT_DOC_PHOTO_URL,
  formatRupiah,
  getTodayISO,
  getCurrentMonthKey,
  formatTanggalIndo,
  generateSafeId,
  MONTH_NAMES_ID,
} from '../../types';
import { compressImageFile } from '../../utils/imageUtils';
import { Modal, ConfirmModal } from '../Modal';

interface HomeTabProps {
  tpqProfile: TpqProfile;
  userUid: string;
  asatidzList: Asatidz[];
  santriList: Santri[];
  absensiSantri: AbsensiSantri[];
  payments: SyahriahPayment[];
  transferProofs: TransferProof[];
  keuanganList: KeuanganEntry[];
  dokumentasiList: DokumentasiItem[];
  onNavigateTab: (tab: 'syahriah' | 'absen_santri' | 'santri' | 'asatidz') => void;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function HomeTab({
  tpqProfile,
  userUid,
  asatidzList,
  santriList,
  absensiSantri,
  payments,
  transferProofs,
  keuanganList,
  dokumentasiList,
  onNavigateTab,
  onShowToast,
}: HomeTabProps) {
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [deleteDocTarget, setDeleteDocTarget] = useState<DokumentasiItem | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DokumentasiItem | null>(null);

  // Profile form state
  const [namaTpq, setNamaTpq] = useState(tpqProfile.namaTpq);
  const [alamat, setAlamat] = useState(tpqProfile.alamat);
  const [tahunBerdiri, setTahunBerdiri] = useState(tpqProfile.tahunBerdiri);
  const [badanHukum, setBadanHukum] = useState(tpqProfile.badanHukum);
  const [nominalDefault, setNominalDefault] = useState(
    String(tpqProfile.nominalSyahriahDefault ?? 50000)
  );
  const [logoUrl, setLogoUrl] = useState(tpqProfile.logoUrl || DEFAULT_LOGO_URL);
  const [savingProfile, setSavingProfile] = useState(false);

  // Dokumentasi form state
  const [docJudul, setDocJudul] = useState('');
  const [docDeskripsi, setDocDeskripsi] = useState('');
  const [docTanggal, setDocTanggal] = useState(getTodayISO());
  const [docFotoUrl, setDocFotoUrl] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  const today = getTodayISO();
  const currentMonth = getCurrentMonthKey();

  const hadirHariIni = absensiSantri.filter(
    (a) => a.tanggal === today && a.status === 'Hadir'
  ).length;

  const pendingProofs = transferProofs.filter((p) => p.status === 'Menunggu');

  const syahriahBulanIni = payments
    .filter((p) => p.status === 'Lunas' && p.bulanList.includes(currentMonth))
    .reduce((acc, p) => acc + (p.nominalPerBulan || 0), 0);

  const totalSaldoKas = keuanganList.reduce(
    (acc, item) => acc + (item.masuk || 0) - (item.keluar || 0),
    0
  );

  // Build 7-day attendance chart data
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const iso = d.toISOString().slice(0, 10);
    const dayLabel = d.toLocaleDateString('id-ID', { weekday: 'short' });
    const hadir = absensiSantri.filter((a) => a.tanggal === iso && a.status === 'Hadir').length;
    const izinSakit = absensiSantri.filter(
      (a) => a.tanggal === iso && (a.status === 'Izin' || a.status === 'Sakit')
    ).length;
    return { iso, dayLabel, hadir, izinSakit };
  });

  const maxAttendance = Math.max(1, santriList.length, ...last7Days.map((d) => d.hadir + d.izinSakit));

  // Build 6-month Syahriah income chart data
  const last6Months = Array.from({ length: 6 }, (_, idx) => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = MONTH_NAMES_ID[d.getMonth()].slice(0, 3);
    const total = payments
      .filter((p) => p.status === 'Lunas' && p.bulanList.includes(key))
      .reduce((sum, p) => sum + (p.nominalPerBulan || 0), 0);
    return { key, label, total };
  });

  const maxIncome = Math.max(50000, ...last6Months.map((m) => m.total));

  const openProfileSettings = () => {
    setNamaTpq(tpqProfile.namaTpq);
    setAlamat(tpqProfile.alamat);
    setTahunBerdiri(tpqProfile.tahunBerdiri);
    setBadanHukum(tpqProfile.badanHukum);
    setNominalDefault(String(tpqProfile.nominalSyahriahDefault ?? 50000));
    setLogoUrl(tpqProfile.logoUrl || DEFAULT_LOGO_URL);
    setProfileModalOpen(true);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.78);
      setLogoUrl(compressed);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Gagal memproses logo.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await setDoc(doc(db, 'tpqProfile', 'main'), {
        namaTpq: namaTpq.trim(),
        alamat: alamat.trim(),
        tahunBerdiri: tahunBerdiri.trim(),
        badanHukum: badanHukum.trim(),
        logoUrl: logoUrl || DEFAULT_LOGO_URL,
        nominalSyahriahDefault: Number(nominalDefault) || 50000,
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
      setProfileModalOpen(false);
      onShowToast('success', 'Profil TPQ berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tpqProfile/main');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDocPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800, 0.72);
      setDocFotoUrl(compressed);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docJudul.trim() || !docFotoUrl) {
      onShowToast('error', 'Judul dan foto dokumentasi wajib diisi.');
      return;
    }
    setSavingDoc(true);
    const id = generateSafeId('doc');
    try {
      await setDoc(doc(db, 'dokumentasi', id), {
        judul: docJudul.trim().slice(0, 160),
        deskripsi: docDeskripsi.trim().slice(0, 400),
        tanggal: docTanggal || getTodayISO(),
        fotoUrl: docFotoUrl,
        createdBy: userUid,
        createdAt: serverTimestamp(),
      });
      setDocJudul('');
      setDocDeskripsi('');
      setDocFotoUrl('');
      setDocTanggal(getTodayISO());
      setDocModalOpen(false);
      onShowToast('success', 'Foto dokumentasi berhasil ditambahkan.');
    } catch (err) {
      onShowToast('error', 'Gagal menyimpan dokumentasi. Periksa koneksi atau izin akun.');
      handleFirestoreError(err, OperationType.CREATE, `dokumentasi/${id}`);
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!deleteDocTarget) return;
    try {
      await deleteDoc(doc(db, 'dokumentasi', deleteDocTarget.id));
      setDeleteDocTarget(null);
      onShowToast('success', 'Dokumentasi dihapus.');
    } catch (err) {
      onShowToast('error', 'Gagal menghapus dokumentasi.');
      handleFirestoreError(err, OperationType.DELETE, `dokumentasi/${deleteDocTarget.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional Welcome & Action Row */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={tpqProfile.logoUrl || DEFAULT_LOGO_URL}
            alt={tpqProfile.namaTpq}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_LOGO_URL;
            }}
          />
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              {tpqProfile.namaTpq}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 line-clamp-1">
              {tpqProfile.alamat} · Berdiri {tpqProfile.tahunBerdiri} · {tpqProfile.badanHukum}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openProfileSettings}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Building2 className="w-4 h-4 text-emerald-700" />
            <span>Setting Profil TPQ</span>
          </button>
          <button
            type="button"
            onClick={() => setDocModalOpen(true)}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>Upload Dokumentasi</span>
          </button>
        </div>
      </div>

      {/* Pending Transfer Notification Banner */}
      {pendingProofs.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-amber-950">
                {pendingProofs.length} Bukti Transfer Syahriah Menunggu Verifikasi
              </h3>
              <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                Dari{' '}
                {pendingProofs
                  .slice(0, 3)
                  .map((p) => p.santriNama)
                  .join(', ')}
                {pendingProofs.length > 3 ? ` dan ${pendingProofs.length - 3} lainnya` : ''}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('syahriah')}
            className="min-h-[44px] px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <span>Verifikasi Sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('santri')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs sm:text-sm font-medium">Total Santri</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">
            {santriList.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Terdaftar aktif</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('asatidz')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs sm:text-sm font-medium">Total Asatidz</span>
            <GraduationCap className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">
            {asatidzList.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Tenaga pengajar</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('absen_santri')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs sm:text-sm font-medium">Hadir Hari Ini</span>
            <CheckSquare className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">
            {hadirHariIni}
            <span className="text-base font-normal text-slate-400"> / {santriList.length}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">{formatTanggalIndo(today)}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('syahriah')}
          className="text-left bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs sm:text-sm font-medium">Saldo Kas TPQ</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-800 mt-2 tabular-nums truncate">
            {formatRupiah(totalSaldoKas)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Syahriah bln ini: {formatRupiah(syahriahBulanIni)}
          </p>
        </button>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Kehadiran Santri 7 Hari Terakhir */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Grafik Kehadiran Santri (7 Hari)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan hadir dan izin/sakit harian
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Hadir
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                Izin/Sakit
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-4 border-b border-slate-100 pb-2">
            {last7Days.map((day) => {
              const hadirPct = Math.round((day.hadir / maxAttendance) * 100);
              const izinPct = Math.round((day.izinSakit / maxAttendance) * 100);
              return (
                <div key={day.iso} className="flex-1 flex flex-col items-center h-full justify-end">
                  <span className="text-[11px] font-mono text-slate-600 mb-1 tabular-nums">
                    {day.hadir}
                  </span>
                  <div className="w-full max-w-[36px] flex flex-col justify-end h-36 bg-slate-100 rounded-t-lg overflow-hidden">
                    {day.izinSakit > 0 && (
                      <div
                        style={{ height: `${izinPct}%` }}
                        className="w-full bg-amber-400 transition-all"
                        title={`Izin/Sakit: ${day.izinSakit}`}
                      />
                    )}
                    <div
                      style={{ height: `${hadirPct}%` }}
                      className="w-full bg-emerald-600 transition-all"
                      title={`Hadir: ${day.hadir}`}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-2 font-medium">{day.dayLabel}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart 2: Pemasukan Syahriah 6 Bulan Terakhir */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pemasukan Syahriah (6 Bulan)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekap pembayaran syahriah santri berstatus lunas
              </p>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-4 border-b border-slate-100 pb-2">
            {last6Months.map((m) => {
              const pct = Math.max(4, Math.round((m.total / maxIncome) * 100));
              return (
                <div key={m.key} className="flex-1 flex flex-col items-center h-full justify-end">
                  <span className="text-[10px] font-mono text-slate-600 mb-1 tabular-nums truncate max-w-full">
                    {m.total > 0 ? `${Math.round(m.total / 1000)}rb` : '0'}
                  </span>
                  <div className="w-full max-w-[40px] h-36 flex items-end bg-slate-100 rounded-t-lg overflow-hidden">
                    <div
                      style={{ height: `${m.total > 0 ? pct : 0}%` }}
                      className="w-full bg-emerald-700 hover:bg-emerald-600 transition-all rounded-t-md"
                      title={`${m.label}: ${formatRupiah(m.total)}`}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-2 font-medium">{m.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dokumentasi Foto Kegiatan TPQ */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Galeri Dokumentasi Kegiatan TPQ
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Foto kegiatan yang diunggah tampil langsung pada dashboard santri dan wali santri.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDocModalOpen(true)}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Foto</span>
          </button>
        </div>

        {dokumentasiList.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center">
            <img
              src={DEFAULT_DOC_PHOTO_URL}
              alt="Ilustrasi kegiatan belajar TPQ"
              referrerPolicy="no-referrer"
              className="w-48 h-32 object-cover rounded-xl mx-auto mb-3 opacity-80"
            />
            <p className="text-sm font-medium text-slate-700">
              Belum ada foto dokumentasi kegiatan
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Unggah foto kegiatan belajar, lomba, atau wisuda santri agar dapat dilihat orang tua.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dokumentasiList.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewDoc(item)}
                  className="aspect-[4/3] w-full bg-slate-100 overflow-hidden text-left"
                >
                  <img
                    src={item.fotoUrl}
                    alt={item.judul}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                  />
                </button>
                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatTanggalIndo(item.tanggal)}
                    </p>
                    <h4 className="text-sm font-semibold text-slate-900 mt-1">{item.judul}</h4>
                    {item.deskripsi && (
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.deskripsi}</p>
                    )}
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setDeleteDocTarget(item)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Setting Profil TPQ */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Pengaturan Profil TPQ"
        subtitle="Logo, nama, dan identitas ini tampil pada halaman login serta kartu digital santri."
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-4">
            <img
              src={logoUrl || DEFAULT_LOGO_URL}
              alt="Logo TPQ"
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-2xl object-contain border border-slate-200 bg-white p-1.5 shrink-0"
            />
            <div className="space-y-1.5">
              <label className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer inline-flex items-center gap-2 transition-colors">
                <Upload className="w-4 h-4" />
                <span>Unggah Logo Baru</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              <p className="text-xs text-slate-500">Format JPG/PNG, otomatis dikompresi.</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nama TPQ</label>
            <input
              type="text"
              required
              value={namaTpq}
              onChange={(e) => setNamaTpq(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Alamat TPQ</label>
            <textarea
              rows={2}
              required
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tahun Berdiri
              </label>
              <input
                type="text"
                required
                value={tahunBerdiri}
                onChange={(e) => setTahunBerdiri(e.target.value)}
                placeholder="2015"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nominal Syahriah Default (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={nominalDefault}
                onChange={(e) => setNominalDefault(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Badan Hukum / Nomor SK
            </label>
            <input
              type="text"
              required
              value={badanHukum}
              onChange={(e) => setBadanHukum(e.target.value)}
              placeholder="Yayasan / SK Kemenag..."
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60"
            >
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil TPQ'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah Dokumentasi */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Unggah Dokumentasi Kegiatan"
        subtitle="Foto akan tampil pada dashboard santri dan wali santri."
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Foto Kegiatan
            </label>
            {docFotoUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200">
                <img
                  src={docFotoUrl}
                  alt="Preview"
                  className="w-full max-h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setDocFotoUrl('')}
                  className="mt-2 text-xs font-medium text-red-700 hover:underline px-3 py-1.5"
                >
                  Ganti Foto
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-emerald-600 transition-colors">
                <ImageIcon className="w-8 h-8 text-slate-400 mb-2" />
                <span className="text-sm font-medium text-slate-700">Pilih Foto Kegiatan</span>
                <span className="text-xs text-slate-500 mt-0.5">JPG / PNG</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDocPhotoUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Judul Kegiatan
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={docJudul}
              onChange={(e) => setDocJudul(e.target.value)}
              placeholder="Contoh: Khataman Al-Qur'an & Munaqosyah"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={docTanggal}
              onChange={(e) => setDocTanggal(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Keterangan Singkat (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={docDeskripsi}
              onChange={(e) => setDocDeskripsi(e.target.value)}
              placeholder="Deskripsi singkat kegiatan..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingDoc}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60"
            >
              {savingDoc ? 'Mengunggah...' : 'Simpan Dokumentasi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Preview Foto */}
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
        open={!!deleteDocTarget}
        onClose={() => setDeleteDocTarget(null)}
        onConfirm={handleDeleteDoc}
        title="Hapus Foto Dokumentasi"
        message={`Hapus dokumentasi "${deleteDocTarget?.judul}"?`}
        confirmLabel="Hapus"
        danger
      />
    </div>
  );
}
