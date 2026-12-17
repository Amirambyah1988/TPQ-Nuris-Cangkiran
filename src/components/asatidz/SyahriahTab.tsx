import React, { useState, useMemo } from 'react';
import { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import {
  Wallet,
  Plus,
  FileSpreadsheet,
  Bell,
  CheckCircle2,
  XCircle,
  Landmark,
  Trash2,
  Pencil,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  TpqProfile,
  Santri,
  SantriStatus,
  BankAccount,
  SyahriahPayment,
  TransferProof,
  KeuanganEntry,
  MONTH_NAMES_ID,
  formatRupiah,
  formatMonthKey,
  formatTanggalIndo,
  getTodayISO,
  getCurrentMonthKey,
  generateSafeId,
} from '../../types';
import { exportToExcel } from '../../utils/excelUtils';
import { Modal, ConfirmModal } from '../Modal';

interface SyahriahTabProps {
  userUid: string;
  tpqProfile: TpqProfile;
  santriList: Santri[];
  santriStatusList: SantriStatus[];
  bankAccounts: BankAccount[];
  payments: SyahriahPayment[];
  transferProofs: TransferProof[];
  keuanganList: KeuanganEntry[];
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type SyahriahSubTab = 'pembayaran' | 'verifikasi' | 'rekap' | 'keuangan' | 'rekening';

export function SyahriahTab({
  userUid,
  tpqProfile,
  santriList,
  santriStatusList,
  bankAccounts,
  payments,
  transferProofs,
  keuanganList,
  onShowToast,
}: SyahriahTabProps) {
  const [subTab, setSubTab] = useState<SyahriahSubTab>('pembayaran');

  // Payment form states
  const [selectedSantriId, setSelectedSantriId] = useState(santriList[0]?.id || '');
  const [payYear, setPayYear] = useState(new Date().getFullYear());
  const [selectedMonths, setSelectedMonths] = useState<string[]>([getCurrentMonthKey()]);
  const [nominalPerBulan, setNominalPerBulan] = useState(
    String(tpqProfile.nominalSyahriahDefault ?? 50000)
  );
  const [tanggalBayar, setTanggalBayar] = useState(getTodayISO());
  const [metode, setMetode] = useState<'Tunai' | 'Transfer'>('Tunai');
  const [catatanBayar, setCatatanBayar] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Cancel payment confirm
  const [cancelTarget, setCancelTarget] = useState<SyahriahPayment | null>(null);

  // Transfer proof preview
  const [proofPreview, setProofPreview] = useState<TransferProof | null>(null);

  // Bank form
  const [namaBank, setNamaBank] = useState('');
  const [nomorRekening, setNomorRekening] = useState('');
  const [atasNama, setAtasNama] = useState('');
  const [savingBank, setSavingBank] = useState(false);
  const [deleteBankTarget, setDeleteBankTarget] = useState<BankAccount | null>(null);

  // Rekap year
  const [rekapYear, setRekapYear] = useState(new Date().getFullYear());

  // Keuangan modal
  const [keuModalOpen, setKeuModalOpen] = useState(false);
  const [editingKeu, setEditingKeu] = useState<KeuanganEntry | null>(null);
  const [keuTanggal, setKeuTanggal] = useState(getTodayISO());
  const [keuUraian, setKeuUraian] = useState('');
  const [keuMasuk, setKeuMasuk] = useState('0');
  const [keuKeluar, setKeuKeluar] = useState('0');
  const [savingKeu, setSavingKeu] = useState(false);
  const [deleteKeuTarget, setDeleteKeuTarget] = useState<KeuanganEntry | null>(null);

  const currentMonth = getCurrentMonthKey();
  const pendingProofs = transferProofs.filter((p) => p.status === 'Menunggu');

  // Recompute paidMonths set per santri from active (Lunas) payments
  const activePaidMonthsBySantri = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of payments) {
      if (p.status !== 'Lunas') continue;
      if (!map.has(p.santriId)) map.set(p.santriId, new Set());
      const set = map.get(p.santriId)!;
      for (const m of p.bulanList) set.add(m);
    }
    return map;
  }, [payments]);

  const paidThisMonthCount = useMemo(() => {
    return santriList.filter((s) =>
      activePaidMonthsBySantri.get(s.id)?.has(currentMonth)
    ).length;
  }, [santriList, activePaidMonthsBySantri, currentMonth]);

  const totalPemasukanSyahriah = useMemo(() => {
    return payments
      .filter((p) => p.status === 'Lunas')
      .reduce((sum, p) => sum + (p.totalNominal || 0), 0);
  }, [payments]);

  // Sorted keuangan with running balance
  const keuanganWithBalance = useMemo(() => {
    const sorted = [...keuanganList].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    let saldo = 0;
    return sorted.map((item, idx) => {
      saldo += (item.masuk || 0) - (item.keluar || 0);
      return {
        ...item,
        no: idx + 1,
        saldo,
      };
    });
  }, [keuanganList]);

  const totalSaldoKas =
    keuanganWithBalance.length > 0
      ? keuanganWithBalance[keuanganWithBalance.length - 1].saldo
      : 0;

  const toggleMonth = (monthKey: string) => {
    setSelectedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((m) => m !== monthKey) : [...prev, monthKey]
    );
  };

  const syncSantriStatusMonths = async (
    santriId: string,
    santriNama: string,
    extraMonths: string[],
    removeMonths: string[] = []
  ) => {
    const existingStatus = santriStatusList.find((st) => st.santriId === santriId);
    const currentMonths = new Set(
      existingStatus?.paidMonths ||
        Array.from(activePaidMonthsBySantri.get(santriId) || [])
    );
    for (const m of extraMonths) currentMonths.add(m);
    for (const r of removeMonths) currentMonths.delete(r);

    await setDoc(doc(db, 'santriStatus', santriId), {
      santriId,
      nama: santriNama,
      paidMonths: Array.from(currentMonths).sort(),
      updatedAt: serverTimestamp(),
    });
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const santri = santriList.find((s) => s.id === selectedSantriId) || santriList[0];
    if (!santri) {
      onShowToast('error', 'Pilih santri terlebih dahulu.');
      return;
    }
    if (selectedMonths.length === 0) {
      onShowToast('error', 'Pilih minimal 1 bulan pembayaran.');
      return;
    }
    const perBulan = Number(nominalPerBulan) || 0;
    const total = perBulan * selectedMonths.length;
    const sortedMonths = [...selectedMonths].sort();

    setSavingPayment(true);
    const paymentId = generateSafeId('pay');
    const keuId = generateSafeId('keu');
    try {
      await setDoc(doc(db, 'syahriahPayments', paymentId), {
        santriId: santri.id,
        santriNama: santri.nama,
        santriLoginEmail: santri.loginEmail,
        bulanList: sortedMonths,
        nominalPerBulan: perBulan,
        totalNominal: total,
        tanggalBayar,
        metode,
        status: 'Lunas',
        catatan: catatanBayar.trim(),
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await syncSantriStatusMonths(santri.id, santri.nama, sortedMonths);

      // Catat otomatis ke Laporan Keuangan Kas Masuk
      const bulanLabel = sortedMonths.map(formatMonthKey).join(', ');
      await setDoc(doc(db, 'keuangan', keuId), {
        tanggal: tanggalBayar,
        uraian: `Syahriah ${santri.nama} (${bulanLabel})`,
        masuk: total,
        keluar: 0,
        sumberRef: paymentId,
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setCatatanBayar('');
      onShowToast(
        'success',
        `Pembayaran ${santri.nama} (${sortedMonths.length} bulan) berhasil dicatat.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `syahriahPayments/${paymentId}`);
    } finally {
      setSavingPayment(false);
    }
  };

  const handleCancelPayment = async () => {
    if (!cancelTarget) return;
    try {
      await updateDoc(doc(db, 'syahriahPayments', cancelTarget.id), {
        status: 'Dibatalkan',
        updatedAt: serverTimestamp(),
      });

      // Recalculate active months excluding cancelled payment
      const remainingMonths = new Set<string>();
      for (const p of payments) {
        if (p.id !== cancelTarget.id && p.santriId === cancelTarget.santriId && p.status === 'Lunas') {
          for (const m of p.bulanList) remainingMonths.add(m);
        }
      }

      await setDoc(doc(db, 'santriStatus', cancelTarget.santriId), {
        santriId: cancelTarget.santriId,
        nama: cancelTarget.santriNama,
        paidMonths: Array.from(remainingMonths).sort(),
        updatedAt: serverTimestamp(),
      });

      // Remove linked keuangan entry if exists
      const linkedKeu = keuanganList.find((k) => k.sumberRef === cancelTarget.id);
      if (linkedKeu) {
        await deleteDoc(doc(db, 'keuangan', linkedKeu.id));
      }

      setCancelTarget(null);
      onShowToast('success', 'Pembayaran berhasil dibatalkan dan kas diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `syahriahPayments/${cancelTarget.id}`);
    }
  };

  const handleApproveProof = async (proof: TransferProof) => {
    const paymentId = generateSafeId('pay');
    const keuId = generateSafeId('keu');
    const perBulan =
      proof.bulanList.length > 0
        ? Math.round(proof.nominal / proof.bulanList.length)
        : proof.nominal;
    try {
      await updateDoc(doc(db, 'transferProofs', proof.id), {
        status: 'Disetujui',
        reviewedBy: userUid,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'syahriahPayments', paymentId), {
        santriId: proof.santriId,
        santriNama: proof.santriNama,
        santriLoginEmail: proof.santriLoginEmail,
        bulanList: proof.bulanList,
        nominalPerBulan: perBulan,
        totalNominal: proof.nominal,
        tanggalBayar: proof.tanggalTransfer,
        metode: 'Transfer',
        status: 'Lunas',
        catatan: `Transfer ${proof.bankTujuan}`,
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await syncSantriStatusMonths(proof.santriId, proof.santriNama, proof.bulanList);

      await setDoc(doc(db, 'keuangan', keuId), {
        tanggal: proof.tanggalTransfer,
        uraian: `Syahriah Transfer ${proof.santriNama} (${proof.bulanList.map(formatMonthKey).join(', ')})`,
        masuk: proof.nominal,
        keluar: 0,
        sumberRef: paymentId,
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setProofPreview(null);
      onShowToast('success', `Bukti transfer ${proof.santriNama} disetujui & dicatat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transferProofs/${proof.id}`);
    }
  };

  const handleRejectProof = async (proof: TransferProof) => {
    try {
      await updateDoc(doc(db, 'transferProofs', proof.id), {
        status: 'Ditolak',
        reviewedBy: userUid,
        updatedAt: serverTimestamp(),
      });
      setProofPreview(null);
      onShowToast('info', `Bukti transfer ${proof.santriNama} ditolak.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transferProofs/${proof.id}`);
    }
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBank.trim() || !nomorRekening.trim() || !atasNama.trim()) return;
    setSavingBank(true);
    const id = generateSafeId('bank');
    try {
      await setDoc(doc(db, 'bankAccounts', id), {
        namaBank: namaBank.trim(),
        nomorRekening: nomorRekening.trim(),
        atasNama: atasNama.trim(),
        aktif: true,
        createdBy: userUid,
        createdAt: serverTimestamp(),
      });
      setNamaBank('');
      setNomorRekening('');
      setAtasNama('');
      onShowToast('success', 'Rekening bank berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `bankAccounts/${id}`);
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBank = async () => {
    if (!deleteBankTarget) return;
    try {
      await deleteDoc(doc(db, 'bankAccounts', deleteBankTarget.id));
      setDeleteBankTarget(null);
      onShowToast('success', 'Rekening bank dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bankAccounts/${deleteBankTarget.id}`);
    }
  };

  const openAddKeuangan = () => {
    setEditingKeu(null);
    setKeuTanggal(getTodayISO());
    setKeuUraian('');
    setKeuMasuk('0');
    setKeuKeluar('0');
    setKeuModalOpen(true);
  };

  const openEditKeuangan = (entry: KeuanganEntry) => {
    setEditingKeu(entry);
    setKeuTanggal(entry.tanggal);
    setKeuUraian(entry.uraian);
    setKeuMasuk(String(entry.masuk || 0));
    setKeuKeluar(String(entry.keluar || 0));
    setKeuModalOpen(true);
  };

  const handleSaveKeuangan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keuUraian.trim()) return;
    setSavingKeu(true);
    try {
      if (editingKeu) {
        await updateDoc(doc(db, 'keuangan', editingKeu.id), {
          tanggal: keuTanggal,
          uraian: keuUraian.trim(),
          masuk: Math.max(0, Number(keuMasuk) || 0),
          keluar: Math.max(0, Number(keuKeluar) || 0),
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', 'Data laporan keuangan diperbarui.');
      } else {
        const id = generateSafeId('keu');
        await setDoc(doc(db, 'keuangan', id), {
          tanggal: keuTanggal,
          uraian: keuUraian.trim(),
          masuk: Math.max(0, Number(keuMasuk) || 0),
          keluar: Math.max(0, Number(keuKeluar) || 0),
          createdBy: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onShowToast('success', 'Transaksi keuangan ditambahkan.');
      }
      setKeuModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'keuangan');
    } finally {
      setSavingKeu(false);
    }
  };

  const handleDeleteKeuangan = async () => {
    if (!deleteKeuTarget) return;
    try {
      await deleteDoc(doc(db, 'keuangan', deleteKeuTarget.id));
      setDeleteKeuTarget(null);
      onShowToast('success', 'Entri laporan keuangan dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `keuangan/${deleteKeuTarget.id}`);
    }
  };

  const handleExportSyahriah = () => {
    const rows = santriList.map((s, idx) => {
      const paidSet = activePaidMonthsBySantri.get(s.id) || new Set<string>();
      const row: Record<string, unknown> = {
        No: idx + 1,
        Nama_Santri: s.nama,
        NIK: s.nik,
      };
      MONTH_NAMES_ID.forEach((mName, mIdx) => {
        const key = `${rekapYear}-${String(mIdx + 1).padStart(2, '0')}`;
        row[mName] = paidSet.has(key) ? 'Lunas' : 'Belum';
      });
      return row;
    });
    exportToExcel(rows, `Syahriah ${rekapYear}`, `rekap_syahriah_${rekapYear}.xlsx`);
    onShowToast('success', `Rekap syahriah tahun ${rekapYear} berhasil diekspor ke Excel.`);
  };

  const handleExportKeuangan = () => {
    const rows = keuanganWithBalance.map((k) => ({
      No: k.no,
      Tanggal: k.tanggal,
      Uraian: k.uraian,
      Masuk: k.masuk,
      Keluar: k.keluar,
      Saldo: k.saldo,
    }));
    exportToExcel(rows, 'Laporan Keuangan', `laporan_keuangan_tpq_${getTodayISO()}.xlsx`);
    onShowToast('success', 'Laporan keuangan berhasil diekspor ke Excel.');
  };

  return (
    <div className="space-y-5">
      {/* Statistik Syahriah */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Sudah Bayar Bulan Ini</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {paidThisMonthCount}
            <span className="text-sm font-normal text-slate-400"> / {santriList.length}</span>
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Belum Bayar Bulan Ini</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {Math.max(0, santriList.length - paidThisMonthCount)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Total Syahriah Masuk</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1 tabular-nums truncate">
            {formatRupiah(totalPemasukanSyahriah)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Saldo Kas TPQ</p>
          <p className="text-lg sm:text-xl font-bold text-emerald-800 mt-1 tabular-nums truncate">
            {formatRupiah(totalSaldoKas)}
          </p>
        </div>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'pembayaran', label: 'Pembayaran Bulanan' },
            {
              id: 'verifikasi',
              label: `Bukti Transfer${pendingProofs.length > 0 ? ` (${pendingProofs.length})` : ''}`,
            },
            { id: 'rekap', label: 'Rekap & Export' },
            { id: 'keuangan', label: 'Laporan Keuangan' },
            { id: 'rekening', label: 'Rekening Bank' },
          ] as { id: SyahriahSubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Pembayaran Bulanan & Riwayat */}
      {subTab === 'pembayaran' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-700" />
              <span>Input Pembayaran Syahriah</span>
            </h3>

            <form onSubmit={handleCreatePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Pilih Santri
                </label>
                <select
                  value={selectedSantriId}
                  onChange={(e) => setSelectedSantriId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                >
                  {santriList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.nik})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Nominal / Bulan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={nominalPerBulan}
                    onChange={(e) => setNominalPerBulan(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Metode Bayar
                  </label>
                  <select
                    value={metode}
                    onChange={(e) => setMetode(e.target.value as 'Tunai' | 'Transfer')}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Tunai">Tunai</option>
                    <option value="Transfer">Transfer Bank</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Pilih Bulan (Bisa lebih dari 1)
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPayYear((y) => y - 1)}
                      className="px-2 py-0.5 text-xs bg-slate-100 rounded-md"
                    >
                      -
                    </button>
                    <span className="text-xs font-mono font-semibold px-1">{payYear}</span>
                    <button
                      type="button"
                      onClick={() => setPayYear((y) => y + 1)}
                      className="px-2 py-0.5 text-xs bg-slate-100 rounded-md"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES_ID.map((mName, idx) => {
                    const key = `${payYear}-${String(idx + 1).padStart(2, '0')}`;
                    const checked = selectedMonths.includes(key);
                    const alreadyPaid = activePaidMonthsBySantri
                      .get(selectedSantriId)
                      ?.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleMonth(key)}
                        className={`min-h-[38px] px-2 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          checked
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : alreadyPaid
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {mName.slice(0, 3)} {alreadyPaid && !checked ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Tanggal Bayar
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalBayar}
                    onChange={(e) => setTanggalBayar(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Total Tagihan
                  </label>
                  <div className="min-h-[44px] px-3.5 py-2 text-sm font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center tabular-nums">
                    {formatRupiah((Number(nominalPerBulan) || 0) * selectedMonths.length)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={catatanBayar}
                  onChange={(e) => setCatatanBayar(e.target.value)}
                  placeholder="Keterangan tambahan..."
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={savingPayment || santriList.length === 0}
                className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
              >
                {savingPayment ? 'Memproses...' : 'Simpan Pembayaran'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Pembayaran Syahriah
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Gunakan tombol Batalkan jika ada transaksi yang tidak jadi dibayar
              </p>
            </div>
            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada riwayat pembayaran syahriah.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">{p.santriNama}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            p.status === 'Lunas' ? 'text-emerald-700' : 'text-red-600 line-through'
                          }`}
                        >
                          {p.status}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500">{p.metode}</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Bulan: {p.bulanList.map(formatMonthKey).join(', ')}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {formatTanggalIndo(p.tanggalBayar)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                        {formatRupiah(p.totalNominal)}
                      </span>
                      {p.status === 'Lunas' && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(p)}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Verifikasi Bukti Transfer Wali Santri */}
      {subTab === 'verifikasi' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Notifikasi & Bukti Transfer Wali Santri
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Setujui bukti transfer untuk otomatis mencatat pembayaran dan kas masuk TPQ
              </p>
            </div>
            <Bell className="w-5 h-5 text-emerald-700" />
          </div>

          {transferProofs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada bukti transfer yang diunggah wali santri.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transferProofs.map((proof) => (
                <div
                  key={proof.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <button
                      type="button"
                      onClick={() => setProofPreview(proof)}
                      className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                    >
                      <img
                        src={proof.buktiUrl}
                        alt={`Bukti ${proof.santriNama}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900">{proof.santriNama}</span>
                        <span
                          className={`text-xs font-semibold ${
                            proof.status === 'Menunggu'
                              ? 'text-amber-700'
                              : proof.status === 'Disetujui'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                          }`}
                        >
                          · {proof.status}
                        </span>
                      </div>
                      <p className="text-sm font-mono font-bold text-emerald-800 tabular-nums">
                        {formatRupiah(proof.nominal)}
                      </p>
                      <p className="text-xs text-slate-600">
                        {proof.bankTujuan} · Bulan: {proof.bulanList.map(formatMonthKey).join(', ')} ·{' '}
                        {formatTanggalIndo(proof.tanggalTransfer)}
                      </p>
                      {proof.catatan && (
                        <p className="text-xs text-slate-500">Catatan: {proof.catatan}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setProofPreview(proof)}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat Bukti</span>
                    </button>
                    {proof.status === 'Menunggu' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRejectProof(proof)}
                          className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-xl inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveProof(proof)}
                          className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Setujui & Catat</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Rekap Pembayaran Matriks & Export Excel */}
      {subTab === 'rekap' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-sm font-semibold text-slate-800">Tahun Rekap:</label>
              <input
                type="number"
                min={2015}
                max={2100}
                value={rekapYear}
                onChange={(e) => setRekapYear(Number(e.target.value))}
                className="w-24 min-h-[42px] px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={handleExportSyahriah}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Rekap Excel</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600">
                    <th className="py-3 px-3 sticky left-0 bg-slate-50">Santri</th>
                    {MONTH_NAMES_ID.map((m) => (
                      <th key={m} className="py-3 px-2.5 text-center">
                        {m.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {santriList.map((s) => {
                    const paidSet = activePaidMonthsBySantri.get(s.id) || new Set<string>();
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap sticky left-0 bg-white">
                          {s.nama}
                        </td>
                        {MONTH_NAMES_ID.map((_, mIdx) => {
                          const key = `${rekapYear}-${String(mIdx + 1).padStart(2, '0')}`;
                          const paid = paidSet.has(key);
                          return (
                            <td key={key} className="py-3 px-2.5 text-center">
                              {paid ? (
                                <span className="text-emerald-700 font-semibold">Lunas</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Laporan Keuangan Transparan */}
      {subTab === 'keuangan' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Laporan Keuangan TPQ (Transparan)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tabel keuangan ini tampil juga pada dashboard santri agar pengelolaan dana transparan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportKeuangan}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={openAddKeuangan}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kas Masuk / Keluar</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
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
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {keuanganWithBalance.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Belum ada catatan transaksi keuangan.
                      </td>
                    </tr>
                  ) : (
                    keuanganWithBalance.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-500 tabular-nums">{item.no}</td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap tabular-nums">
                          {formatTanggalIndo(item.tanggal)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 min-w-[200px]">
                          {item.uraian}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                          {item.masuk > 0 ? formatRupiah(item.masuk) : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-red-700 tabular-nums whitespace-nowrap">
                          {item.keluar > 0 ? formatRupiah(item.keluar) : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(item.saldo)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditKeuangan(item)}
                              title="Edit"
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center text-emerald-800 hover:bg-emerald-50 rounded-lg"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteKeuTarget(item)}
                              title="Hapus"
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-700 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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

      {/* Sub-tab 5: Pengaturan Rekening Bank Transfer */}
      {subTab === 'rekening' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-700" />
              <span>Tambah Rekening Bank TPQ</span>
            </h3>
            <form onSubmit={handleAddBank} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nama Bank
                </label>
                <input
                  type="text"
                  required
                  value={namaBank}
                  onChange={(e) => setNamaBank(e.target.value)}
                  placeholder="Contoh: Bank Syariah Indonesia (BSI)"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nomor Rekening
                </label>
                <input
                  type="text"
                  required
                  value={nomorRekening}
                  onChange={(e) => setNomorRekening(e.target.value)}
                  placeholder="7123456789"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Atas Nama
                </label>
                <input
                  type="text"
                  required
                  value={atasNama}
                  onChange={(e) => setAtasNama(e.target.value)}
                  placeholder="TPQ Nurul Islam"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <button
                type="submit"
                disabled={savingBank}
                className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl disabled:opacity-60"
              >
                {savingBank ? 'Menyimpan...' : 'Tambah Rekening'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Daftar Rekening Penerima Syahriah
            </h3>
            {bankAccounts.length === 0 ? (
              <p className="text-sm text-slate-500">
                Belum ada rekening bank terdaftar. Rekening yang ditambahkan di sini akan tampil di portal santri untuk transfer syahriah.
              </p>
            ) : (
              <div className="space-y-3">
                {bankAccounts.map((bank) => (
                  <div
                    key={bank.id}
                    className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{bank.namaBank}</p>
                      <p className="text-base font-mono font-semibold text-emerald-800 mt-0.5 tabular-nums">
                        {bank.nomorRekening}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">a.n. {bank.atasNama}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteBankTarget(bank)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-red-700 hover:bg-red-50 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Preview Bukti Transfer */}
      <Modal
        open={!!proofPreview}
        onClose={() => setProofPreview(null)}
        title={`Bukti Transfer: ${proofPreview?.santriNama || ''}`}
        subtitle={proofPreview ? `${proofPreview.bankTujuan} · ${formatRupiah(proofPreview.nominal)}` : ''}
      >
        {proofPreview && (
          <div className="space-y-4">
            <img
              src={proofPreview.buktiUrl}
              alt="Bukti Transfer"
              className="w-full max-h-[55vh] object-contain rounded-xl bg-slate-100 border border-slate-200"
            />
            <div className="text-sm text-slate-700 space-y-1">
              <p>
                <strong>Bulan dibayar:</strong> {proofPreview.bulanList.map(formatMonthKey).join(', ')}
              </p>
              <p>
                <strong>Tanggal transfer:</strong> {formatTanggalIndo(proofPreview.tanggalTransfer)}
              </p>
              {proofPreview.catatan && (
                <p>
                  <strong>Catatan wali:</strong> {proofPreview.catatan}
                </p>
              )}
            </div>
            {proofPreview.status === 'Menunggu' && (
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleRejectProof(proofPreview)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-xl"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveProof(proofPreview)}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
                >
                  Setujui & Catat Lunas
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Tambah / Edit Laporan Keuangan */}
      <Modal
        open={keuModalOpen}
        onClose={() => setKeuModalOpen(false)}
        title={editingKeu ? 'Edit Entri Laporan Keuangan' : 'Tambah Transaksi Kas TPQ'}
      >
        <form onSubmit={handleSaveKeuangan} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={keuTanggal}
              onChange={(e) => setKeuTanggal(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Uraian</label>
            <input
              type="text"
              required
              value={keuUraian}
              onChange={(e) => setKeuUraian(e.target.value)}
              placeholder="Contoh: Pembelian buku Iqra / Infaq Donatur"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Masuk (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={keuMasuk}
                onChange={(e) => setKeuMasuk(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Keluar (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={keuKeluar}
                onChange={(e) => setKeuKeluar(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setKeuModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingKeu}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl"
            >
              {savingKeu ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelPayment}
        title="Batalkan Pembayaran Syahriah"
        message={`Batalkan pembayaran syahriah ${cancelTarget?.santriNama} senilai ${formatRupiah(cancelTarget?.totalNominal || 0)}? Status lunas pada bulan terkait dan entri kas akan disesuaikan.`}
        confirmLabel="Ya, Batalkan"
        danger
      />

      <ConfirmModal
        open={!!deleteBankTarget}
        onClose={() => setDeleteBankTarget(null)}
        onConfirm={handleDeleteBank}
        title="Hapus Rekening Bank"
        message={`Hapus rekening ${deleteBankTarget?.namaBank} (${deleteBankTarget?.nomorRekening})?`}
        confirmLabel="Hapus"
        danger
      />

      <ConfirmModal
        open={!!deleteKeuTarget}
        onClose={() => setDeleteKeuTarget(null)}
        onConfirm={handleDeleteKeuangan}
        title="Hapus Transaksi Kas"
        message={`Hapus entri "${deleteKeuTarget?.uraian}" dari laporan keuangan?`}
        confirmLabel="Hapus"
        danger
      />
    </div>
  );
}
