import React, { useState, useMemo } from 'react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import {
  Plus,
  Search,
  FileSpreadsheet,
  Upload,
  Download,
  Eye,
  Pencil,
  Trash2,
  User,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import {
  db,
  provisionSantriAuthAccount,
  handleFirestoreError,
  OperationType,
} from '../../firebase';
import {
  Santri,
  buildSantriEmail,
  formatTanggalIndo,
  generateSafeId,
  getTodayISO,
  sanitizeNik,
} from '../../types';
import { compressImageFile } from '../../utils/imageUtils';
import {
  exportToExcel,
  downloadSantriImportTemplate,
  parseSantriExcelFile,
} from '../../utils/excelUtils';
import { Modal, ConfirmModal } from '../Modal';

interface SantriTabProps {
  userUid: string;
  santriList: Santri[];
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const emptyForm = {
  nama: '',
  nik: '',
  tempatLahir: '',
  tanggalLahir: '',
  alamat: '',
  terdaftarTanggal: getTodayISO(),
  fotoUrl: '',
  loginPassword: '',
};

export function SantriTab({ userUid, santriList, onShowToast }: SantriTabProps) {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Santri | null>(null);
  const [detailTarget, setDetailTarget] = useState<Santri | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Santri | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return santriList;
    return santriList.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nik.toLowerCase().includes(q) ||
        s.alamat.toLowerCase().includes(q)
    );
  }, [santriList, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, terdaftarTanggal: getTodayISO() });
    setFormOpen(true);
  };

  const openEdit = (item: Santri) => {
    setEditing(item);
    setForm({
      nama: item.nama,
      nik: item.nik,
      tempatLahir: item.tempatLahir,
      tanggalLahir: item.tanggalLahir,
      alamat: item.alamat,
      terdaftarTanggal: item.terdaftarTanggal,
      fotoUrl: item.fotoUrl || '',
      loginPassword: '',
    });
    setFormOpen(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.72);
      setForm((prev) => ({ ...prev, fotoUrl: compressed }));
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNik = sanitizeNik(form.nik);
    if (!form.nama.trim() || !cleanNik) {
      onShowToast('error', 'Nama dan NIK wajib diisi.');
      return;
    }
    if (!editing && form.loginPassword && form.loginPassword.length < 6) {
      onShowToast('error', 'Password akun santri minimal 6 karakter.');
      return;
    }

    const loginEmail = buildSantriEmail(cleanNik);
    setSaving(true);
    try {
      let authUid = editing?.authUid || '';

      if (form.loginPassword.trim().length >= 6) {
        try {
          authUid = await provisionSantriAuthAccount(loginEmail, form.loginPassword.trim());
        } catch (authErr) {
          const code = (authErr as { code?: string })?.code || '';
          if (code === 'auth/email-already-in-use') {
            onShowToast(
              'info',
              `Akun ${loginEmail} sudah ada di Firebase Auth; data profil santri tetap diperbarui.`
            );
          } else if (
            code === 'auth/operation-not-allowed' ||
            code === 'auth/configuration-not-found'
          ) {
            onShowToast(
              'error',
              'Aktifkan Email/Password di Firebase Console terlebih dahulu agar akun santri dapat dibuat.'
            );
            setSaving(false);
            return;
          } else {
            onShowToast(
              'error',
              authErr instanceof Error ? authErr.message : 'Gagal membuat akun login santri.'
            );
            setSaving(false);
            return;
          }
        }
      }

      const santriId = editing ? editing.id : generateSafeId('santri');

      if (editing) {
        await updateDoc(doc(db, 'santri', santriId), {
          nama: form.nama.trim(),
          nik: cleanNik,
          tempatLahir: form.tempatLahir.trim(),
          tanggalLahir: form.tanggalLahir,
          alamat: form.alamat.trim(),
          terdaftarTanggal: form.terdaftarTanggal,
          fotoUrl: form.fotoUrl,
          loginEmail,
          authUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'santri', santriId), {
          nama: form.nama.trim(),
          nik: cleanNik,
          tempatLahir: form.tempatLahir.trim(),
          tanggalLahir: form.tanggalLahir,
          alamat: form.alamat.trim(),
          terdaftarTanggal: form.terdaftarTanggal,
          fotoUrl: form.fotoUrl,
          loginEmail,
          authUid,
          createdBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Sync non-PII status entry for transparent Syahriah payment list
      if (editing) {
        await setDoc(
          doc(db, 'santriStatus', santriId),
          {
            santriId,
            nama: form.nama.trim(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        await setDoc(doc(db, 'santriStatus', santriId), {
          santriId,
          nama: form.nama.trim(),
          paidMonths: [],
          updatedAt: serverTimestamp(),
        });
      }

      if (authUid) {
        await setDoc(doc(db, 'users', authUid), {
          uid: authUid,
          email: loginEmail,
          name: form.nama.trim(),
          role: 'santri',
          santriId,
          nik: cleanNik,
          createdAt: serverTimestamp(),
        });
      }

      setFormOpen(false);
      onShowToast(
        'success',
        editing
          ? 'Data santri berhasil diperbarui.'
          : `Santri "${form.nama.trim()}" berhasil ditambahkan.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `santri/${editing.id}` : 'santri'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'santri', deleteTarget.id));
      await deleteDoc(doc(db, 'santriStatus', deleteTarget.id));
      onShowToast('success', `Data santri "${deleteTarget.nama}" dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `santri/${deleteTarget.id}`);
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      onShowToast('info', 'Tidak ada data santri untuk diekspor.');
      return;
    }
    const rows = filtered.map((s, idx) => ({
      No: idx + 1,
      Nama: s.nama,
      NIK: s.nik,
      Username_Login: s.loginEmail,
      Tempat_Lahir: s.tempatLahir,
      Tanggal_Lahir: s.tanggalLahir,
      Alamat: s.alamat,
      Terdaftar_Tanggal: s.terdaftarTanggal,
    }));
    exportToExcel(rows, 'Data Santri', `data_santri_${getTodayISO()}.xlsx`);
    onShowToast('success', 'Data santri berhasil diekspor ke Excel.');
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const rows = await parseSantriExcelFile(file);
      if (rows.length === 0) {
        onShowToast('error', 'File Excel kosong atau kolom Nama/NIK tidak ditemukan.');
        setImporting(false);
        return;
      }

      let importedCount = 0;
      for (const row of rows) {
        const cleanNik = sanitizeNik(row.nik);
        const loginEmail = buildSantriEmail(cleanNik);
        const santriId = generateSafeId('santri');
        let authUid = '';

        if (row.password && row.password.length >= 6) {
          try {
            authUid = await provisionSantriAuthAccount(loginEmail, row.password);
          } catch {
            // Skip duplicate or disabled auth silently during bulk import
          }
        }

        await setDoc(doc(db, 'santri', santriId), {
          nama: row.nama,
          nik: cleanNik,
          tempatLahir: row.tempatLahir,
          tanggalLahir: row.tanggalLahir,
          alamat: row.alamat,
          terdaftarTanggal: row.terdaftarTanggal,
          fotoUrl: '',
          loginEmail,
          authUid,
          createdBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'santriStatus', santriId), {
          santriId,
          nama: row.nama,
          paidMonths: [],
          updatedAt: serverTimestamp(),
        });

        if (authUid) {
          await setDoc(doc(db, 'users', authUid), {
            uid: authUid,
            email: loginEmail,
            name: row.nama,
            role: 'santri',
            santriId,
            nik: cleanNik,
            createdAt: serverTimestamp(),
          });
        }
        importedCount++;
      }

      setImportOpen(false);
      onShowToast('success', `${importedCount} data santri berhasil diimpor dari Excel.`);
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Gagal mengimpor file Excel.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manajemen Data Santri</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Total {santriList.length} santri · Akun login otomatis menggunakan NIK@tpq.com
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, alamat..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="min-h-[44px] px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-emerald-700" />
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="min-h-[44px] px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Santri</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Belum ada data santri</p>
            <p className="text-xs text-slate-500 mt-1">
              Tambahkan santri secara manual atau impor massal menggunakan Excel.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4">No</th>
                  <th className="py-3.5 px-4">Nama Santri</th>
                  <th className="py-3.5 px-4">NIK / Username</th>
                  <th className="py-3.5 px-4 hidden md:table-cell">Terdaftar</th>
                  <th className="py-3.5 px-4 hidden lg:table-cell">Akun Portal</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[180px]">
                        {item.fotoUrl ? (
                          <img
                            src={item.fotoUrl}
                            alt={item.nama}
                            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <User className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{item.nama}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[200px]">
                            {item.alamat}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      <div>{item.nik}</div>
                      <div className="text-slate-400">{item.loginEmail}</div>
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell text-slate-600 tabular-nums">
                      {formatTanggalIndo(item.terdaftarTanggal)}
                    </td>
                    <td className="py-3 px-4 hidden lg:table-cell text-xs">
                      {item.authUid ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aktif
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">Belum dibuatkan</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(item)}
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1"
                        >
                          <Eye className="w-4 h-4" />
                          <span className="hidden sm:inline">Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 rounded-lg inline-flex items-center gap-1"
                        >
                          <Pencil className="w-4 h-4" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="hidden sm:inline">Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Data Santri' : 'Tambah Santri & Akun Portal'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            {form.fotoUrl ? (
              <img
                src={form.fotoUrl}
                alt="Foto Santri"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                <User className="w-7 h-7" />
              </div>
            )}
            <label className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer inline-flex items-center gap-2">
              <Upload className="w-4 h-4" />
              <span>{form.fotoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Santri</label>
              <input
                type="text"
                required
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">NIK</label>
              <input
                type="text"
                required
                value={form.nik}
                onChange={(e) => setForm({ ...form, nik: e.target.value })}
                placeholder="337401..."
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tempat Lahir</label>
              <input
                type="text"
                required
                value={form.tempatLahir}
                onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tanggal Lahir
              </label>
              <input
                type="date"
                required
                value={form.tanggalLahir}
                onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Terdaftar Tanggal
            </label>
            <input
              type="date"
              required
              value={form.terdaftarTanggal}
              onChange={(e) => setForm({ ...form, terdaftarTanggal: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Alamat</label>
            <textarea
              rows={2}
              required
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>

          {/* Akun Login Santri */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyRound className="w-4 h-4 text-emerald-700" />
              <span>Akun Login Dashboard Santri</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Username / Login Email
                </label>
                <input
                  type="text"
                  readOnly
                  value={form.nik ? buildSantriEmail(form.nik) : 'Isi NIK terlebih dahulu'}
                  className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono bg-slate-50 text-slate-600 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {editing?.authUid ? 'Buat Password Baru (Opsional)' : 'Password Santri (Min. 6 Karakter)'}
                </label>
                <input
                  type="text"
                  minLength={editing ? undefined : 6}
                  required={!editing}
                  value={form.loginPassword}
                  onChange={(e) => setForm({ ...form, loginPassword: e.target.value })}
                  placeholder={editing?.authUid ? 'Kosongkan jika tetap' : 'Contoh: santri123'}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Santri'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Excel Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Data Santri dari Excel"
        subtitle="Unggah file .xlsx dengan kolom Nama, NIK, Tempat_Lahir, Tanggal_Lahir, Alamat, Terdaftar_Tanggal, dan Password_Login."
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={downloadSantriImportTemplate}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Template Excel (.xlsx)</span>
          </button>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-8 cursor-pointer hover:border-emerald-600 transition-colors">
            <FileSpreadsheet className="w-9 h-9 text-emerald-700 mb-2" />
            <span className="text-sm font-semibold text-slate-800">
              {importing ? 'Sedang mengimpor data...' : 'Pilih File Excel (.xlsx / .xls)'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Data dan akun login akan otomatis diproses
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={importing}
              onChange={handleExcelImport}
              className="hidden"
            />
          </label>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Detail Data Santri"
      >
        {detailTarget && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              {detailTarget.fotoUrl ? (
                <img
                  src={detailTarget.fotoUrl}
                  alt={detailTarget.nama}
                  className="w-20 h-20 rounded-2xl object-cover border border-slate-200"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <User className="w-9 h-9" />
                </div>
              )}
              <div>
                <h4 className="text-lg font-bold text-slate-900">{detailTarget.nama}</h4>
                <p className="text-sm font-mono text-slate-600">NIK: {detailTarget.nik}</p>
                <p className="text-xs font-mono text-emerald-800 mt-1">
                  Login: {detailTarget.loginEmail}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Tempat, Tanggal Lahir</span>
                <span className="font-medium text-slate-900 text-right">
                  {detailTarget.tempatLahir}, {formatTanggalIndo(detailTarget.tanggalLahir)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Terdaftar Tanggal</span>
                <span className="font-medium text-slate-900 text-right tabular-nums">
                  {formatTanggalIndo(detailTarget.terdaftarTanggal)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Alamat</span>
                <span className="font-medium text-slate-900 text-right max-w-xs">
                  {detailTarget.alamat}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Hapus Data Santri"
        message={`Apakah Anda yakin ingin menghapus data santri "${deleteTarget?.nama}"?`}
        confirmLabel="Hapus Data"
        danger
      />
    </div>
  );
}
