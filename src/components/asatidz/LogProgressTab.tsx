import React, { useState, useMemo } from 'react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import {
  Search,
  Plus,
  CheckCircle2,
  Pencil,
  Trash2,
  BookOpen,
  Award,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Santri,
  ProgressLog,
  HafalanItem,
  SantriHafalan,
  HafalanKategori,
  JUZ_30_SURAHS,
  getTodayISO,
  formatTanggalIndo,
  generateSafeId,
} from '../../types';
import { Modal, ConfirmModal } from '../Modal';

interface LogProgressTabProps {
  userUid: string;
  santriList: Santri[];
  progressLogs: ProgressLog[];
  hafalanItems: HafalanItem[];
  santriHafalanList: SantriHafalan[];
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ProgressSection = 'harian' | 'surat' | 'lainnya';

export function LogProgressTab({
  userUid,
  santriList,
  progressLogs,
  hafalanItems,
  santriHafalanList,
  onShowToast,
}: LogProgressTabProps) {
  const [santriSearch, setSantriSearch] = useState('');
  const [selectedSantriId, setSelectedSantriId] = useState<string>(santriList[0]?.id || '');
  const [section, setSection] = useState<ProgressSection>('harian');

  // Daily progress form
  const [editingLog, setEditingLog] = useState<ProgressLog | null>(null);
  const [tanggal, setTanggal] = useState(getTodayISO());
  const [jenis, setJenis] = useState<'Iqra' | "Al-Qur'an">('Iqra');
  const [jilidAtauSurat, setJilidAtauSurat] = useState('Iqra Jilid 1');
  const [halaman, setHalaman] = useState('');
  const [statusBaca, setStatusBaca] = useState<'Lancar' | 'Belum Lancar' | 'Mengulang'>('Lancar');
  const [catatanBaca, setCatatanBaca] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [deleteLogTarget, setDeleteLogTarget] = useState<ProgressLog | null>(null);

  // Master Hafalan item modal (Doa / Hadist / Bacaan Shalat / Lainnya)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [newItemKategori, setNewItemKategori] = useState<HafalanKategori>('Doa');
  const [newItemJudul, setNewItemJudul] = useState('');
  const [newItemDeskripsi, setNewItemDeskripsi] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Teacher note editor for any hafalan item
  const [noteModalData, setNoteModalData] = useState<{
    itemId: string;
    kategori: 'Surat' | HafalanKategori;
    judul: string;
    status: 'Lancar' | 'Belum';
    catatan: string;
  } | null>(null);

  const filteredSantri = useMemo(() => {
    const q = santriSearch.trim().toLowerCase();
    if (!q) return santriList;
    return santriList.filter(
      (s) => s.nama.toLowerCase().includes(q) || s.nik.toLowerCase().includes(q)
    );
  }, [santriList, santriSearch]);

  const activeSantri = useMemo(() => {
    return (
      santriList.find((s) => s.id === selectedSantriId) ||
      filteredSantri[0] ||
      null
    );
  }, [santriList, selectedSantriId, filteredSantri]);

  const santriLogs = useMemo(() => {
    if (!activeSantri) return [];
    return progressLogs
      .filter((l) => l.santriId === activeSantri.id)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [progressLogs, activeSantri]);

  const santriHafalanMap = useMemo(() => {
    const map = new Map<string, SantriHafalan>();
    if (!activeSantri) return map;
    for (const h of santriHafalanList) {
      if (h.santriId === activeSantri.id) {
        map.set(h.itemId, h);
      }
    }
    return map;
  }, [santriHafalanList, activeSantri]);

  const lancarSuratCount = useMemo(() => {
    let count = 0;
    for (const s of JUZ_30_SURAHS) {
      if (santriHafalanMap.get(s.id)?.status === 'Lancar') count++;
    }
    return count;
  }, [santriHafalanMap]);

  const startEditLog = (log: ProgressLog) => {
    setEditingLog(log);
    setTanggal(log.tanggal);
    setJenis(log.jenis);
    setJilidAtauSurat(log.jilidAtauSurat);
    setHalaman(log.halaman);
    setStatusBaca(log.status);
    setCatatanBaca(log.catatan || '');
  };

  const resetLogForm = () => {
    setEditingLog(null);
    setTanggal(getTodayISO());
    setJenis('Iqra');
    setJilidAtauSurat('Iqra Jilid 1');
    setHalaman('');
    setStatusBaca('Lancar');
    setCatatanBaca('');
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSantri) {
      onShowToast('error', 'Pilih santri terlebih dahulu.');
      return;
    }
    if (!jilidAtauSurat.trim() || !halaman.trim()) {
      onShowToast('error', 'Jilid/Surat dan Halaman wajib diisi.');
      return;
    }
    setSavingLog(true);
    try {
      if (editingLog) {
        await updateDoc(doc(db, 'progressLogs', editingLog.id), {
          tanggal,
          jenis,
          jilidAtauSurat: jilidAtauSurat.trim(),
          halaman: halaman.trim(),
          status: statusBaca,
          catatan: catatanBaca.trim(),
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', 'Progres bacaan berhasil diperbarui.');
        resetLogForm();
      } else {
        const id = generateSafeId('prog');
        await setDoc(doc(db, 'progressLogs', id), {
          santriId: activeSantri.id,
          santriNama: activeSantri.nama,
          santriLoginEmail: activeSantri.loginEmail,
          tanggal,
          jenis,
          jilidAtauSurat: jilidAtauSurat.trim(),
          halaman: halaman.trim(),
          status: statusBaca,
          catatan: catatanBaca.trim(),
          recordedBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', `Progres ${activeSantri.nama} berhasil dicatat.`);
        setHalaman('');
        setCatatanBaca('');
      }
    } catch (err) {
      handleFirestoreError(
        err,
        editingLog ? OperationType.UPDATE : OperationType.CREATE,
        'progressLogs'
      );
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteLog = async () => {
    if (!deleteLogTarget) return;
    try {
      await deleteDoc(doc(db, 'progressLogs', deleteLogTarget.id));
      setDeleteLogTarget(null);
      onShowToast('success', 'Catatan progres dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `progressLogs/${deleteLogTarget.id}`);
    }
  };

  const toggleHafalanStatus = async (
    itemId: string,
    kategori: 'Surat' | HafalanKategori,
    judul: string,
    customCatatan?: string
  ) => {
    if (!activeSantri) return;
    const current = santriHafalanMap.get(itemId);
    const nextStatus: 'Lancar' | 'Belum' =
      customCatatan !== undefined
        ? current?.status || 'Lancar'
        : current?.status === 'Lancar'
          ? 'Belum'
          : 'Lancar';
    const docId = `${activeSantri.id}_${itemId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      await setDoc(doc(db, 'santriHafalan', docId), {
        santriId: activeSantri.id,
        santriNama: activeSantri.nama,
        santriLoginEmail: activeSantri.loginEmail,
        itemId,
        kategori,
        judul,
        status: nextStatus,
        catatan: customCatatan !== undefined ? customCatatan : current?.catatan || '',
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `santriHafalan/${docId}`);
    }
  };

  const handleSaveNoteModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalData || !activeSantri) return;
    const docId = `${activeSantri.id}_${noteModalData.itemId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    try {
      await setDoc(doc(db, 'santriHafalan', docId), {
        santriId: activeSantri.id,
        santriNama: activeSantri.nama,
        santriLoginEmail: activeSantri.loginEmail,
        itemId: noteModalData.itemId,
        kategori: noteModalData.kategori,
        judul: noteModalData.judul,
        status: noteModalData.status,
        catatan: noteModalData.catatan.trim(),
        updatedBy: userUid,
        updatedAt: serverTimestamp(),
      });
      setNoteModalData(null);
      onShowToast('success', 'Status dan catatan hafalan disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `santriHafalan/${docId}`);
    }
  };

  const handleAddMasterHafalanItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemJudul.trim()) return;
    setSavingItem(true);
    const id = generateSafeId('haf');
    try {
      await setDoc(doc(db, 'hafalanItems', id), {
        kategori: newItemKategori,
        judul: newItemJudul.trim(),
        deskripsi: newItemDeskripsi.trim(),
        createdBy: userUid,
        createdAt: serverTimestamp(),
      });
      setNewItemJudul('');
      setNewItemDeskripsi('');
      setItemModalOpen(false);
      onShowToast('success', `Target hafalan "${newItemJudul.trim()}" ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `hafalanItems/${id}`);
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteMasterItem = async (item: HafalanItem) => {
    try {
      await deleteDoc(doc(db, 'hafalanItems', item.id));
      onShowToast('success', `Item hafalan "${item.judul}" dihapus.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `hafalanItems/${item.id}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Santri Picker & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Log Progres & Hafalan Santri
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Cari nama santri untuk melihat, mencatat, atau mengedit progres bacaan serta hafalan
            </p>
          </div>
          <div className="relative md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={santriSearch}
              onChange={(e) => setSantriSearch(e.target.value)}
              placeholder="Cari nama atau NIK santri..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        {santriList.length === 0 ? (
          <p className="text-sm text-slate-500">
            Belum ada santri terdaftar. Tambahkan santri di tab Santri terlebih dahulu.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {filteredSantri.map((s) => {
              const selected = activeSantri?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedSantriId(s.id);
                    resetLogForm();
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-xl border transition-colors ${
                    selected
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {s.nama}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {activeSantri && (
        <>
          {/* Selected Santri Summary & Section Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-700">Santri Terpilih</p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {activeSantri.nama}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                NIK: {activeSantri.nik} · Hafalan Juz 30: {lancarSuratCount}/37 Surat Lancar
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setSection('harian')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  section === 'harian'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Iqra / Al-Qur'an
              </button>
              <button
                type="button"
                onClick={() => setSection('surat')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  section === 'surat'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hafalan Surat (An-Nas - An-Naba')
              </button>
              <button
                type="button"
                onClick={() => setSection('lainnya')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  section === 'lainnya'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Doa, Hadist & Shalat
              </button>
            </div>
          </div>

          {/* Section 1: Progres Harian Iqra / Al-Qur'an */}
          {section === 'harian' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form Catat / Edit Progres */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
                <h4 className="text-base font-bold text-slate-900 mb-4">
                  {editingLog ? 'Edit Catatan Progres' : 'Catat Progres Harian'}
                </h4>
                <form onSubmit={handleSaveLog} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      required
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Bacaan
                      </label>
                      <select
                        value={jenis}
                        onChange={(e) => {
                          const val = e.target.value as 'Iqra' | "Al-Qur'an";
                          setJenis(val);
                          if (!editingLog) {
                            setJilidAtauSurat(val === 'Iqra' ? 'Iqra Jilid 1' : 'Al-Baqarah');
                          }
                        }}
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                      >
                        <option value="Iqra">Iqra</option>
                        <option value="Al-Qur'an">Al-Qur'an</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Kelancaran
                      </label>
                      <select
                        value={statusBaca}
                        onChange={(e) =>
                          setStatusBaca(
                            e.target.value as 'Lancar' | 'Belum Lancar' | 'Mengulang'
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                      >
                        <option value="Lancar">Lancar</option>
                        <option value="Belum Lancar">Belum Lancar</option>
                        <option value="Mengulang">Mengulang</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        {jenis === 'Iqra' ? 'Jilid Berapa' : 'Surat Apa'}
                      </label>
                      <input
                        type="text"
                        required
                        value={jilidAtauSurat}
                        onChange={(e) => setJilidAtauSurat(e.target.value)}
                        placeholder={jenis === 'Iqra' ? 'Iqra Jilid 3' : 'Ali Imran'}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Halaman / Ayat
                      </label>
                      <input
                        type="text"
                        required
                        value={halaman}
                        onChange={(e) => setHalaman(e.target.value)}
                        placeholder="Hal. 14 - 16"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Catatan Guru (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={catatanBaca}
                      onChange={(e) => setCatatanBaca(e.target.value)}
                      placeholder="Perhatikan panjang pendek bacaan mad..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div className="flex items-center gap-2.5">
                    {editingLog && (
                      <button
                        type="button"
                        onClick={resetLogForm}
                        className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                      >
                        Batal Edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingLog}
                      className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60"
                    >
                      {savingLog
                        ? 'Menyimpan...'
                        : editingLog
                          ? 'Simpan Perubahan'
                          : 'Simpan Progres'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Riwayat Progres Santri */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-base font-bold text-slate-900">
                    Riwayat Progres ({santriLogs.length})
                  </h4>
                </div>
                {santriLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Belum ada catatan progres harian untuk {activeSantri.nama}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {santriLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50/70"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="tabular-nums font-medium text-slate-700">
                              {formatTanggalIndo(log.tanggal)}
                            </span>
                            <span>·</span>
                            <span>{log.jenis}</span>
                            <span>·</span>
                            <span
                              className={`font-semibold ${
                                log.status === 'Lancar'
                                  ? 'text-emerald-700'
                                  : log.status === 'Belum Lancar'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }`}
                            >
                              {log.status}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">
                            {log.jilidAtauSurat} — Halaman {log.halaman}
                          </p>
                          {log.catatan && (
                            <p className="text-xs text-slate-600">{log.catatan}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditLog(log)}
                            aria-label="Edit progres"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-emerald-800 hover:bg-emerald-50 rounded-lg"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteLogTarget(log)}
                            aria-label="Hapus progres"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-red-700 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section 2: Hafalan Surat Juz 30 (An-Nas s/d An-Naba') */}
          {section === 'surat' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-4 border-b border-slate-100">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    Daftar Hafalan Surat Juz 30 (An-Nas sampai An-Naba')
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ketuk status untuk menandai surat yang sudah Lancar dihafal oleh {activeSantri.nama}
                  </p>
                </div>
                <span className="text-sm font-semibold text-emerald-800 tabular-nums">
                  {lancarSuratCount} / 37 Lancar
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {JUZ_30_SURAHS.map((surah, idx) => {
                  const rec = santriHafalanMap.get(surah.id);
                  const isLancar = rec?.status === 'Lancar';
                  return (
                    <div
                      key={surah.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                        isLancar
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {idx + 1}. {surah.nama}
                        </p>
                        <p className="text-xs text-slate-500">
                          QS. {surah.nomor} · {surah.ayat} ayat
                        </p>
                        {rec?.catatan && (
                          <p className="text-xs text-emerald-800 mt-1 line-clamp-1">
                            Catatan: {rec.catatan}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setNoteModalData({
                              itemId: surah.id,
                              kategori: 'Surat',
                              judul: surah.nama,
                              status: rec?.status || 'Lancar',
                              catatan: rec?.catatan || '',
                            })
                          }
                          title="Tambah catatan"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleHafalanStatus(surah.id, 'Surat', surah.nama)
                          }
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                            isLancar
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isLancar ? 'Lancar' : 'Belum'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 3: Hafalan Doa, Hadist, Bacaan Shalat & Lainnya */}
          {section === 'lainnya' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    Daftar Target Hafalan Doa, Hadist, Bacaan Shalat & Lainnya
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Buat daftar target hafalan yang harus dikuasai santri, lalu tandai jika sudah lancar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setItemModalOpen(true)}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah List Hafalan</span>
                </button>
              </div>

              {hafalanItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                  <Award className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-800">
                    Belum ada daftar target hafalan doa, hadist, atau bacaan shalat
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Klik "Tambah List Hafalan" untuk membuat daftar hafalan santri.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(['Doa', 'Hadist', 'Bacaan Shalat', 'Lainnya'] as HafalanKategori[]).map(
                    (kat) => {
                      const items = hafalanItems.filter((h) => h.kategori === kat);
                      if (items.length === 0) return null;
                      return (
                        <div
                          key={kat}
                          className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
                        >
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              {kat === 'Doa' ? (
                                <Sparkles className="w-4 h-4 text-emerald-700" />
                              ) : (
                                <BookOpen className="w-4 h-4 text-emerald-700" />
                              )}
                              {kat}
                            </span>
                            <span className="text-xs text-slate-500">{items.length} item</span>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {items.map((item) => {
                              const rec = santriHafalanMap.get(item.id);
                              const isLancar = rec?.status === 'Lancar';
                              return (
                                <div
                                  key={item.id}
                                  className="p-3.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-900">
                                      {item.judul}
                                    </p>
                                    {item.deskripsi && (
                                      <p className="text-xs text-slate-500 mt-0.5">
                                        {item.deskripsi}
                                      </p>
                                    )}
                                    {rec?.catatan && (
                                      <p className="text-xs text-emerald-800 mt-1">
                                        Catatan: {rec.catatan}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setNoteModalData({
                                          itemId: item.id,
                                          kategori: item.kategori,
                                          judul: item.judul,
                                          status: rec?.status || 'Lancar',
                                          catatan: rec?.catatan || '',
                                        })
                                      }
                                      title="Catatan guru"
                                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMasterItem(item)}
                                      title="Hapus dari daftar"
                                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleHafalanStatus(item.id, item.kategori, item.judul)
                                      }
                                      className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                                        isLancar
                                          ? 'bg-emerald-700 text-white'
                                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                      }`}
                                    >
                                      {isLancar ? 'Lancar' : 'Belum'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modal Tambah Item Hafalan Baru */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title="Tambah Target Hafalan Baru"
        subtitle="Daftar ini akan tersedia untuk seluruh santri."
      >
        <form onSubmit={handleAddMasterHafalanItem} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Kategori</label>
            <select
              value={newItemKategori}
              onChange={(e) => setNewItemKategori(e.target.value as HafalanKategori)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white"
            >
              <option value="Doa">Doa Harian</option>
              <option value="Hadist">Hadist Pilihan</option>
              <option value="Bacaan Shalat">Bacaan Shalat</option>
              <option value="Lainnya">Hafalan Lainnya</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Judul Hafalan
            </label>
            <input
              type="text"
              required
              value={newItemJudul}
              onChange={(e) => setNewItemJudul(e.target.value)}
              placeholder="Contoh: Doa Sebelum Tidur / Hadist Niat"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Keterangan / Referensi (Opsional)
            </label>
            <textarea
              rows={2}
              value={newItemDeskripsi}
              onChange={(e) => setNewItemDeskripsi(e.target.value)}
              placeholder="Contoh: HR. Bukhari & Muslim"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setItemModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingItem}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
            >
              {savingItem ? 'Menyimpan...' : 'Simpan Target'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Catatan Guru per Item Hafalan */}
      <Modal
        open={!!noteModalData}
        onClose={() => setNoteModalData(null)}
        title={`Catatan Hafalan: ${noteModalData?.judul || ''}`}
      >
        {noteModalData && (
          <form onSubmit={handleSaveNoteModal} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={noteModalData.status}
                onChange={(e) =>
                  setNoteModalData({
                    ...noteModalData,
                    status: e.target.value as 'Lancar' | 'Belum',
                  })
                }
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value="Lancar">Lancar</option>
                <option value="Belum">Belum Lancar</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Catatan Guru
              </label>
              <textarea
                rows={3}
                value={noteModalData.catatan}
                onChange={(e) =>
                  setNoteModalData({ ...noteModalData, catatan: e.target.value })
                }
                placeholder="Tambahkan catatan evaluasi makhraj, tajwid, atau kelancaran..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setNoteModalData(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
              >
                Simpan Catatan
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={!!deleteLogTarget}
        onClose={() => setDeleteLogTarget(null)}
        onConfirm={handleDeleteLog}
        title="Hapus Catatan Progres"
        message={`Hapus catatan progres "${deleteLogTarget?.jilidAtauSurat}"?`}
        confirmLabel="Hapus"
        danger
      />
    </div>
  );
}
