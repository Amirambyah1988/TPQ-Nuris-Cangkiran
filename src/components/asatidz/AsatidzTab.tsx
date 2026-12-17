import React, { useState, useMemo } from 'react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import {
  Plus,
  Search,
  FileSpreadsheet,
  Eye,
  Pencil,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Asatidz,
  formatTanggalIndo,
  generateSafeId,
  getTodayISO,
} from '../../types';
import { compressImageFile } from '../../utils/imageUtils';
import { exportToExcel } from '../../utils/excelUtils';
import { Modal, ConfirmModal } from '../Modal';

interface AsatidzTabProps {
  userUid: string;
  asatidzList: Asatidz[];
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const emptyForm = {
  nama: '',
  nik: '',
  tempatLahir: '',
  tanggalLahir: '',
  pendidikan: '',
  mengajar: 'Iqra' as 'Iqra' | "Al-Qur'an",
  alamat: '',
  tanggalMulaiTugas: getTodayISO(),
  fotoUrl: '',
};

export function AsatidzTab({ userUid, asatidzList, onShowToast }: AsatidzTabProps) {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Asatidz | null>(null);
  const [detailTarget, setDetailTarget] = useState<Asatidz | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asatidz | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return asatidzList;
    return asatidzList.filter(
      (a) =>
        a.nama.toLowerCase().includes(q) ||
        a.nik.toLowerCase().includes(q) ||
        a.mengajar.toLowerCase().includes(q) ||
        a.alamat.toLowerCase().includes(q)
    );
  }, [asatidzList, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, tanggalMulaiTugas: getTodayISO() });
    setFormOpen(true);
  };

  const openEdit = (item: Asatidz) => {
    setEditing(item);
    setForm({
      nama: item.nama,
      nik: item.nik,
      tempatLahir: item.tempatLahir,
      tanggalLahir: item.tanggalLahir,
      pendidikan: item.pendidikan,
      mengajar: item.mengajar,
      alamat: item.alamat,
      tanggalMulaiTugas: item.tanggalMulaiTugas,
      fotoUrl: item.fotoUrl || '',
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
      onShowToast('error', err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim() || !form.nik.trim()) {
      onShowToast('error', 'Nama dan NIK wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const ref = doc(db, 'asatidz', editing.id);
        await updateDoc(ref, {
          nama: form.nama.trim(),
          nik: form.nik.trim(),
          tempatLahir: form.tempatLahir.trim(),
          tanggalLahir: form.tanggalLahir,
          pendidikan: form.pendidikan.trim(),
          mengajar: form.mengajar,
          alamat: form.alamat.trim(),
          tanggalMulaiTugas: form.tanggalMulaiTugas,
          fotoUrl: form.fotoUrl,
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', 'Data asatidz berhasil diperbarui.');
      } else {
        const id = generateSafeId('asatidz');
        await setDoc(doc(db, 'asatidz', id), {
          nama: form.nama.trim(),
          nik: form.nik.trim(),
          tempatLahir: form.tempatLahir.trim(),
          tanggalLahir: form.tanggalLahir,
          pendidikan: form.pendidikan.trim(),
          mengajar: form.mengajar,
          alamat: form.alamat.trim(),
          tanggalMulaiTugas: form.tanggalMulaiTugas,
          fotoUrl: form.fotoUrl,
          createdBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', 'Data asatidz berhasil disimpan.');
      }
      setFormOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editing ? OperationType.UPDATE : OperationType.CREATE,
        editing ? `asatidz/${editing.id}` : 'asatidz'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'asatidz', deleteTarget.id));
      onShowToast('success', `Data asatidz "${deleteTarget.nama}" dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `asatidz/${deleteTarget.id}`);
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      onShowToast('info', 'Tidak ada data untuk diekspor.');
      return;
    }
    const rows = filtered.map((a, idx) => ({
      No: idx + 1,
      Nama: a.nama,
      NIK: a.nik,
      Tempat_Lahir: a.tempatLahir,
      Tanggal_Lahir: a.tanggalLahir,
      Pendidikan: a.pendidikan,
      Mengajar: a.mengajar,
      Alamat: a.alamat,
      Tanggal_Mulai_Tugas: a.tanggalMulaiTugas,
    }));
    exportToExcel(rows, 'Data Asatidz', `data_asatidz_${getTodayISO()}.xlsx`);
    onShowToast('success', 'Data asatidz berhasil diekspor ke Excel.');
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manajemen Data Asatidz</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Total {asatidzList.length} pengajar terdaftar
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, bidang..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Asatidz</span>
            </button>
          </div>
        </div>
      </div>

      {/* Table / Responsive List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Belum ada data asatidz</p>
            <p className="text-xs text-slate-500 mt-1">
              Klik "Tambah Asatidz" untuk mendaftarkan pengajar baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4">No</th>
                  <th className="py-3.5 px-4">Asatidz</th>
                  <th className="py-3.5 px-4">NIK</th>
                  <th className="py-3.5 px-4">Mengajar</th>
                  <th className="py-3.5 px-4 hidden md:table-cell">Pendidikan</th>
                  <th className="py-3.5 px-4 hidden lg:table-cell">Mulai Tugas</th>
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
                      {item.nik}
                    </td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{item.mengajar}</td>
                    <td className="py-3 px-4 hidden md:table-cell text-slate-600">
                      {item.pendidikan || '-'}
                    </td>
                    <td className="py-3 px-4 hidden lg:table-cell text-slate-600 tabular-nums">
                      {formatTanggalIndo(item.tanggalMulaiTugas)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(item)}
                          title="Detail"
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1"
                        >
                          <Eye className="w-4 h-4" />
                          <span className="hidden sm:inline">Detail</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title="Edit"
                          className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 rounded-lg inline-flex items-center gap-1"
                        >
                          <Pencil className="w-4 h-4" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          title="Hapus"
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
        title={editing ? 'Edit Data Asatidz' : 'Tambah Data Asatidz'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4">
            {form.fotoUrl ? (
              <img
                src={form.fotoUrl}
                alt="Foto Asatidz"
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Lengkap</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Pendidikan</label>
              <input
                type="text"
                required
                value={form.pendidikan}
                onChange={(e) => setForm({ ...form, pendidikan: e.target.value })}
                placeholder="S1 PAI / Pondok Pesantren"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mengajar</label>
              <select
                value={form.mengajar}
                onChange={(e) =>
                  setForm({ ...form, mengajar: e.target.value as 'Iqra' | "Al-Qur'an" })
                }
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-emerald-700"
              >
                <option value="Iqra">Iqra</option>
                <option value="Al-Qur'an">Al-Qur'an</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Tanggal Mulai Tugas
            </label>
            <input
              type="date"
              required
              value={form.tanggalMulaiTugas}
              onChange={(e) => setForm({ ...form, tanggalMulaiTugas: e.target.value })}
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
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Asatidz'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Detail Data Asatidz"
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
                <p className="text-xs font-semibold text-emerald-800 mt-1">
                  Pengajar {detailTarget.mengajar}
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
                <span className="text-slate-500">Pendidikan</span>
                <span className="font-medium text-slate-900 text-right">
                  {detailTarget.pendidikan}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Tanggal Mulai Tugas</span>
                <span className="font-medium text-slate-900 text-right tabular-nums">
                  {formatTanggalIndo(detailTarget.tanggalMulaiTugas)}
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
        title="Hapus Data Asatidz"
        message={`Apakah Anda yakin ingin menghapus data "${deleteTarget?.nama}"?`}
        confirmLabel="Hapus Data"
        danger
      />
    </div>
  );
}
