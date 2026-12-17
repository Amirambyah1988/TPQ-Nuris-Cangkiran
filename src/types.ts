export const DEFAULT_LOGO_URL = '/src/assets/images/tpq_default_logo_1794812415577.jpg';
export const DEFAULT_BANNER_URL = '/src/assets/images/tpq_learning_banner_1794812417273.jpg';
export const DEFAULT_DOC_PHOTO_URL = '/src/assets/images/tpq_activity_recitation_1794812417369.jpg';

export interface TpqProfile {
  namaTpq: string;
  alamat: string;
  tahunBerdiri: string;
  badanHukum: string;
  logoUrl?: string;
  nominalSyahriahDefault?: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

export const DEFAULT_TPQ_PROFILE: TpqProfile = {
  namaTpq: 'TPQ Nurul Islam',
  alamat: 'Jl. Pendidikan Islam No. 12, Cangkiran',
  tahunBerdiri: '2015',
  badanHukum: 'SK Kemenag RI No. 412/TPQ/2015',
  logoUrl: DEFAULT_LOGO_URL,
  nominalSyahriahDefault: 50000,
};

export interface UserAccount {
  uid: string;
  email: string;
  name: string;
  role: 'asatidz' | 'santri';
  santriId?: string;
  nik?: string;
  createdAt?: unknown;
}

export interface Asatidz {
  id: string;
  nama: string;
  nik: string;
  tempatLahir: string;
  tanggalLahir: string;
  pendidikan: string;
  mengajar: 'Iqra' | "Al-Qur'an";
  alamat: string;
  tanggalMulaiTugas: string;
  fotoUrl?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Santri {
  id: string;
  nama: string;
  nik: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  terdaftarTanggal: string;
  fotoUrl?: string;
  loginEmail: string;
  authUid?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SantriStatus {
  id: string;
  santriId: string;
  nama: string;
  paidMonths: string[];
  updatedAt?: unknown;
}

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha';

export interface AbsensiSantri {
  id: string;
  tanggal: string;
  santriId: string;
  santriNama: string;
  santriLoginEmail: string;
  status: AttendanceStatus;
  catatan?: string;
  recordedBy?: string;
  updatedAt?: unknown;
}

export interface AbsensiAsatidz {
  id: string;
  tanggal: string;
  asatidzId: string;
  asatidzNama: string;
  status: AttendanceStatus;
  catatan?: string;
  recordedBy?: string;
  updatedAt?: unknown;
}

export interface ProgressLog {
  id: string;
  santriId: string;
  santriNama: string;
  santriLoginEmail: string;
  tanggal: string;
  jenis: 'Iqra' | "Al-Qur'an";
  jilidAtauSurat: string;
  halaman: string;
  status: 'Lancar' | 'Belum Lancar' | 'Mengulang';
  catatan?: string;
  recordedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HafalanKategori = 'Doa' | 'Hadist' | 'Bacaan Shalat' | 'Lainnya';

export interface HafalanItem {
  id: string;
  kategori: HafalanKategori;
  judul: string;
  deskripsi?: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface SantriHafalan {
  id: string;
  santriId: string;
  santriNama: string;
  santriLoginEmail: string;
  itemId: string;
  kategori: 'Surat' | HafalanKategori;
  judul: string;
  status: 'Lancar' | 'Belum';
  catatan?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface BankAccount {
  id: string;
  namaBank: string;
  nomorRekening: string;
  atasNama: string;
  aktif: boolean;
  createdBy?: string;
  createdAt?: unknown;
}

export interface SyahriahPayment {
  id: string;
  santriId: string;
  santriNama: string;
  santriLoginEmail: string;
  bulanList: string[];
  nominalPerBulan: number;
  totalNominal: number;
  tanggalBayar: string;
  metode: 'Tunai' | 'Transfer';
  status: 'Lunas' | 'Dibatalkan';
  catatan?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransferProof {
  id: string;
  santriId: string;
  santriNama: string;
  santriLoginEmail: string;
  bulanList: string[];
  nominal: number;
  bankTujuan: string;
  tanggalTransfer: string;
  buktiUrl: string;
  catatan?: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KeuanganEntry {
  id: string;
  tanggal: string;
  uraian: string;
  masuk: number;
  keluar: number;
  sumberRef?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DokumentasiItem {
  id: string;
  judul: string;
  deskripsi?: string;
  tanggal: string;
  fotoUrl: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface SurahDef {
  id: string;
  nomor: number;
  nama: string;
  ayat: number;
}

// 37 Surat Juz 30 lengkap dari An-Nas sampai An-Naba'
export const JUZ_30_SURAHS: SurahDef[] = [
  { id: 'surah_114_an_nas', nomor: 114, nama: 'An-Nas', ayat: 6 },
  { id: 'surah_113_al_falaq', nomor: 113, nama: 'Al-Falaq', ayat: 5 },
  { id: 'surah_112_al_ikhlas', nomor: 112, nama: 'Al-Ikhlas', ayat: 4 },
  { id: 'surah_111_al_lahab', nomor: 111, nama: 'Al-Lahab', ayat: 5 },
  { id: 'surah_110_an_nasr', nomor: 110, nama: 'An-Nasr', ayat: 3 },
  { id: 'surah_109_al_kafirun', nomor: 109, nama: 'Al-Kafirun', ayat: 6 },
  { id: 'surah_108_al_kautsar', nomor: 108, nama: 'Al-Kautsar', ayat: 3 },
  { id: 'surah_107_al_maun', nomor: 107, nama: "Al-Ma'un", ayat: 7 },
  { id: 'surah_106_quraisy', nomor: 106, nama: 'Quraisy', ayat: 4 },
  { id: 'surah_105_al_fil', nomor: 105, nama: 'Al-Fil', ayat: 5 },
  { id: 'surah_104_al_humazah', nomor: 104, nama: 'Al-Humazah', ayat: 9 },
  { id: 'surah_103_al_asr', nomor: 103, nama: "Al-'Asr", ayat: 3 },
  { id: 'surah_102_at_takatsur', nomor: 102, nama: 'At-Takatsur', ayat: 8 },
  { id: 'surah_101_al_qariah', nomor: 101, nama: "Al-Qari'ah", ayat: 11 },
  { id: 'surah_100_al_adiyat', nomor: 100, nama: "Al-'Adiyat", ayat: 11 },
  { id: 'surah_099_az_zalzalah', nomor: 99, nama: 'Az-Zalzalah', ayat: 8 },
  { id: 'surah_098_al_bayyinah', nomor: 98, nama: 'Al-Bayyinah', ayat: 8 },
  { id: 'surah_097_al_qadr', nomor: 97, nama: 'Al-Qadr', ayat: 5 },
  { id: 'surah_096_al_alaq', nomor: 96, nama: "Al-'Alaq", ayat: 19 },
  { id: 'surah_095_at_tin', nomor: 95, nama: 'At-Tin', ayat: 8 },
  { id: 'surah_094_al_insyirah', nomor: 94, nama: 'Al-Insyirah', ayat: 8 },
  { id: 'surah_093_ad_duha', nomor: 93, nama: 'Ad-Duha', ayat: 11 },
  { id: 'surah_092_al_lail', nomor: 92, nama: 'Al-Lail', ayat: 21 },
  { id: 'surah_091_asy_syams', nomor: 91, nama: 'Asy-Syams', ayat: 15 },
  { id: 'surah_090_al_balad', nomor: 90, nama: 'Al-Balad', ayat: 20 },
  { id: 'surah_089_al_fajr', nomor: 89, nama: 'Al-Fajr', ayat: 30 },
  { id: 'surah_088_al_ghasyiyah', nomor: 88, nama: 'Al-Ghasyiyah', ayat: 26 },
  { id: 'surah_087_al_ala', nomor: 87, nama: "Al-A'la", ayat: 19 },
  { id: 'surah_086_at_tariq', nomor: 86, nama: 'At-Tariq', ayat: 17 },
  { id: 'surah_085_al_buruj', nomor: 85, nama: 'Al-Buruj', ayat: 22 },
  { id: 'surah_084_al_insyiqaq', nomor: 84, nama: 'Al-Insyiqaq', ayat: 25 },
  { id: 'surah_083_al_mutaffifin', nomor: 83, nama: 'Al-Mutaffifin', ayat: 36 },
  { id: 'surah_082_al_infitar', nomor: 82, nama: 'Al-Infitar', ayat: 19 },
  { id: 'surah_081_at_takwir', nomor: 81, nama: 'At-Takwir', ayat: 29 },
  { id: 'surah_080_abasa', nomor: 80, nama: "'Abasa", ayat: 42 },
  { id: 'surah_079_an_naziat', nomor: 79, nama: "An-Nazi'at", ayat: 46 },
  { id: 'surah_078_an_naba', nomor: 78, nama: "An-Naba'", ayat: 40 },
];

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  const idx = Number(month) - 1;
  if (!year || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES_ID[idx]} ${year}`;
}

export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return dateStr;
  return `${Number(d)} ${MONTH_NAMES_ID[idx]} ${y}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function sanitizeNik(nik: string): string {
  return nik.trim().replace(/\s+/g, '');
}

export function buildSantriEmail(nik: string): string {
  const clean = sanitizeNik(nik).toLowerCase();
  if (clean.includes('@')) return clean;
  return `${clean}@tpq.com`;
}
