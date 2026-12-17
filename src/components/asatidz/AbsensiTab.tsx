import React, { useState, useMemo, useEffect } from 'react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import {
  CheckSquare,
  FileSpreadsheet,
  Save,
  Calendar,
  Search,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Santri,
  Asatidz,
  AbsensiSantri,
  AbsensiAsatidz,
  AttendanceStatus,
  getTodayISO,
  getCurrentMonthKey,
  formatTanggalIndo,
  MONTH_NAMES_ID,
} from '../../types';
import { exportToExcel } from '../../utils/excelUtils';

interface AbsensiTabProps {
  mode: 'santri' | 'asatidz';
  userUid: string;
  santriList: Santri[];
  asatidzList: Asatidz[];
  absensiSantri: AbsensiSantri[];
  absensiAsatidz: AbsensiAsatidz[];
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type SubView = 'form' | 'rekap';
type RekapPeriod = 'harian' | 'mingguan' | 'bulanan' | 'tahunan';

const STATUS_OPTIONS: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpha'];

function getWeekBounds(dateIso: string): { start: string; end: string } {
  const base = new Date(`${dateIso}T00:00:00`);
  const day = base.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(base);
  mon.setDate(base.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return {
    start: mon.toISOString().slice(0, 10),
    end: sun.toISOString().slice(0, 10),
  };
}

export function AbsensiTab({
  mode,
  userUid,
  santriList,
  asatidzList,
  absensiSantri,
  absensiAsatidz,
  onShowToast,
}: AbsensiTabProps) {
  const [subView, setSubView] = useState<SubView>('form');
  const [tanggal, setTanggal] = useState(getTodayISO());
  const [search, setSearch] = useState('');
  const [draftStatus, setDraftStatus] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Rekap states
  const [rekapPeriod, setRekapPeriod] = useState<RekapPeriod>('harian');
  const [rekapDate, setRekapDate] = useState(getTodayISO());
  const [rekapMonth, setRekapMonth] = useState(getCurrentMonthKey());
  const [rekapYear, setRekapYear] = useState(String(new Date().getFullYear()));

  const members = useMemo(() => {
    if (mode === 'santri') {
      return santriList.map((s) => ({
        id: s.id,
        nama: s.nama,
        sub: `NIK: ${s.nik}`,
        loginEmail: s.loginEmail,
      }));
    }
    return asatidzList.map((a) => ({
      id: a.id,
      nama: a.nama,
      sub: `Pengajar ${a.mengajar}`,
      loginEmail: '',
    }));
  }, [mode, santriList, asatidzList]);

  const records = useMemo(() => {
    if (mode === 'santri') {
      return absensiSantri.map((r) => ({
        id: r.id,
        tanggal: r.tanggal,
        memberId: r.santriId,
        memberNama: r.santriNama,
        status: r.status,
        catatan: r.catatan || '',
      }));
    }
    return absensiAsatidz.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      memberId: r.asatidzId,
      memberNama: r.asatidzNama,
      status: r.status,
      catatan: r.catatan || '',
    }));
  }, [mode, absensiSantri, absensiAsatidz]);

  // Sync draft form with existing Firestore records for selected tanggal
  useEffect(() => {
    const nextStatus: Record<string, AttendanceStatus> = {};
    const nextNotes: Record<string, string> = {};
    for (const m of members) {
      const existing = records.find(
        (r) => r.tanggal === tanggal && r.memberId === m.id
      );
      nextStatus[m.id] = existing?.status || 'Hadir';
      nextNotes[m.id] = existing?.catatan || '';
    }
    setDraftStatus(nextStatus);
    setDraftNotes(nextNotes);
  }, [tanggal, members, records]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => m.nama.toLowerCase().includes(q));
  }, [members, search]);

  const markAllHadir = () => {
    const updated: Record<string, AttendanceStatus> = { ...draftStatus };
    for (const m of members) {
      updated[m.id] = 'Hadir';
    }
    setDraftStatus(updated);
  };

  const handleSaveAbsensi = async () => {
    if (members.length === 0) {
      onShowToast('info', `Belum ada data ${mode === 'santri' ? 'santri' : 'asatidz'}.`);
      return;
    }
    setSaving(true);
    const colName = mode === 'santri' ? 'absensiSantri' : 'absensiAsatidz';
    try {
      for (const m of members) {
        const docId = `${tanggal}_${m.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        const status = draftStatus[m.id] || 'Hadir';
        const catatan = (draftNotes[m.id] || '').trim();
        if (mode === 'santri') {
          await setDoc(doc(db, colName, docId), {
            tanggal,
            santriId: m.id,
            santriNama: m.nama,
            santriLoginEmail: m.loginEmail,
            status,
            catatan,
            recordedBy: userUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, colName, docId), {
            tanggal,
            asatidzId: m.id,
            asatidzNama: m.nama,
            status,
            catatan,
            recordedBy: userUid,
            updatedAt: serverTimestamp(),
          });
        }
      }
      onShowToast(
        'success',
        `Absensi ${mode === 'santri' ? 'santri' : 'asatidz'} tanggal ${formatTanggalIndo(tanggal)} tersimpan.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, colName);
    } finally {
      setSaving(false);
    }
  };

  // Rekap calculations
  const rekapRangeLabel = useMemo(() => {
    if (rekapPeriod === 'harian') return formatTanggalIndo(rekapDate);
    if (rekapPeriod === 'mingguan') {
      const { start, end } = getWeekBounds(rekapDate);
      return `${formatTanggalIndo(start)} - ${formatTanggalIndo(end)}`;
    }
    if (rekapPeriod === 'bulanan') {
      const [y, m] = rekapMonth.split('-');
      return `${MONTH_NAMES_ID[Number(m) - 1] || m} ${y}`;
    }
    return `Tahun ${rekapYear}`;
  }, [rekapPeriod, rekapDate, rekapMonth, rekapYear]);

  const rekapRows = useMemo(() => {
    const { start, end } = getWeekBounds(rekapDate);
    const filteredRecords = records.filter((r) => {
      if (rekapPeriod === 'harian') return r.tanggal === rekapDate;
      if (rekapPeriod === 'mingguan') return r.tanggal >= start && r.tanggal <= end;
      if (rekapPeriod === 'bulanan') return r.tanggal.startsWith(rekapMonth);
      return r.tanggal.startsWith(rekapYear);
    });

    return members.map((m) => {
      const mine = filteredRecords.filter((r) => r.memberId === m.id);
      const hadir = mine.filter((r) => r.status === 'Hadir').length;
      const izin = mine.filter((r) => r.status === 'Izin').length;
      const sakit = mine.filter((r) => r.status === 'Sakit').length;
      const alpha = mine.filter((r) => r.status === 'Alpha').length;
      const total = hadir + izin + sakit + alpha;
      const persentase = total > 0 ? Math.round((hadir / total) * 100) : 0;
      const lastNote = mine[mine.length - 1]?.catatan || '-';
      return {
        id: m.id,
        nama: m.nama,
        hadir,
        izin,
        sakit,
        alpha,
        total,
        persentase,
        catatan: lastNote,
      };
    });
  }, [records, members, rekapPeriod, rekapDate, rekapMonth, rekapYear]);

  const handleExportRekap = () => {
    if (rekapRows.length === 0) {
      onShowToast('info', 'Belum ada data untuk diekspor.');
      return;
    }
    const rows = rekapRows.map((r, i) => ({
      No: i + 1,
      Nama: r.nama,
      Periode: rekapRangeLabel,
      Hadir: r.hadir,
      Izin: r.izin,
      Sakit: r.sakit,
      Alpha: r.alpha,
      Total_Pertemuan: r.total,
      Persentase_Hadir: `${r.persentase}%`,
    }));
    exportToExcel(
      rows,
      `Rekap ${mode === 'santri' ? 'Santri' : 'Asatidz'}`,
      `rekap_absensi_${mode}_${rekapPeriod}_${getTodayISO()}.xlsx`
    );
    onShowToast('success', `Rekap absensi (${rekapPeriod}) berhasil diekspor ke Excel.`);
  };

  const titleLabel = mode === 'santri' ? 'Absensi Santri' : 'Absensi Asatidz';

  return (
    <div className="space-y-5">
      {/* Header & Sub-view switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{titleLabel}</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Catat kehadiran harian serta pantau rekap harian, mingguan, bulanan, dan tahunan
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubView('form')}
            className={`min-h-[40px] px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subView === 'form'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Input Absensi
          </button>
          <button
            type="button"
            onClick={() => setSubView('rekap')}
            className={`min-h-[40px] px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              subView === 'rekap'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rekap & Export
          </button>
        </div>
      </div>

      {subView === 'form' ? (
        <div className="space-y-4">
          {/* Date & Search Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-700" />
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
                />
              </div>
              <button
                type="button"
                onClick={markAllHadir}
                className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors whitespace-nowrap"
              >
                Tandai Semua Hadir
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveAbsensi}
                disabled={saving}
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
              </button>
            </div>
          </div>

          {/* Attendance List */}
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {filteredMembers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada data {mode === 'santri' ? 'santri' : 'asatidz'} untuk diabsen.
              </div>
            ) : (
              filteredMembers.map((m, idx) => {
                const current = draftStatus[m.id] || 'Hadir';
                return (
                  <div
                    key={m.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-xs font-mono text-slate-400 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{m.nama}</p>
                        <p className="text-xs text-slate-500">{m.sub}</p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {STATUS_OPTIONS.map((st) => {
                          const active = current === st;
                          const activeStyle =
                            st === 'Hadir'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : st === 'Izin'
                                ? 'bg-sky-700 text-white border-sky-700'
                                : st === 'Sakit'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-red-600 text-white border-red-600';
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                setDraftStatus((prev) => ({ ...prev, [m.id]: st }))
                              }
                              className={`min-h-[42px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
                                active
                                  ? activeStyle
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={draftNotes[m.id] || ''}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="Catatan (opsional)"
                        className="min-h-[42px] sm:w-44 px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Rekap Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(['harian', 'mingguan', 'bulanan', 'tahunan'] as RekapPeriod[]).map(
                  (p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setRekapPeriod(p)}
                      className={`min-h-[38px] px-3 py-1 text-xs font-semibold rounded-lg capitalize transition-colors ${
                        rekapPeriod === p
                          ? 'bg-white text-emerald-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p}
                    </button>
                  )
                )}
              </div>

              {(rekapPeriod === 'harian' || rekapPeriod === 'mingguan') && (
                <input
                  type="date"
                  value={rekapDate}
                  onChange={(e) => setRekapDate(e.target.value)}
                  className="min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              )}

              {rekapPeriod === 'bulanan' && (
                <input
                  type="month"
                  value={rekapMonth}
                  onChange={(e) => setRekapMonth(e.target.value)}
                  className="min-h-[42px] px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              )}

              {rekapPeriod === 'tahunan' && (
                <input
                  type="number"
                  min={2010}
                  max={2100}
                  value={rekapYear}
                  onChange={(e) => setRekapYear(e.target.value)}
                  className="w-28 min-h-[42px] px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-xl"
                />
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-xs font-medium text-slate-600">
                Periode: <strong>{rekapRangeLabel}</strong>
              </span>
              <button
                type="button"
                onClick={handleExportRekap}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-2 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          {/* Rekap Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4">No</th>
                    <th className="py-3.5 px-4">Nama</th>
                    <th className="py-3.5 px-4 text-right">Hadir</th>
                    <th className="py-3.5 px-4 text-right">Izin</th>
                    <th className="py-3.5 px-4 text-right">Sakit</th>
                    <th className="py-3.5 px-4 text-right">Alpha</th>
                    <th className="py-3.5 px-4 text-right">Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rekapRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Belum ada data untuk direkap.
                      </td>
                    </tr>
                  ) : (
                    rekapRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.nama}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">
                          {row.hadir}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-sky-700 tabular-nums">
                          {row.izin}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-amber-700 tabular-nums">
                          {row.sakit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-red-700 tabular-nums">
                          {row.alpha}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {row.persentase}%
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
    </div>
  );
}
