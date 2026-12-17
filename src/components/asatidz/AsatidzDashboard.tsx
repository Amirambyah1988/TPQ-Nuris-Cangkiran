import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, where, limit } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import {
  Home,
  GraduationCap,
  Users,
  ClipboardCheck,
  UserCheck,
  BookOpenCheck,
  Wallet,
  LogOut,
  Bell,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  TpqProfile,
  UserAccount,
  Asatidz,
  Santri,
  SantriStatus,
  AbsensiSantri,
  AbsensiAsatidz,
  ProgressLog,
  HafalanItem,
  SantriHafalan,
  BankAccount,
  SyahriahPayment,
  TransferProof,
  KeuanganEntry,
  DokumentasiItem,
  DEFAULT_LOGO_URL,
} from '../../types';
import { HomeTab } from './HomeTab';
import { AsatidzTab } from './AsatidzTab';
import { SantriTab } from './SantriTab';
import { AbsensiTab } from './AbsensiTab';
import { LogProgressTab } from './LogProgressTab';
import { SyahriahTab } from './SyahriahTab';
import { ConfirmModal } from '../Modal';

export type AsatidzNavTab =
  | 'home'
  | 'asatidz'
  | 'santri'
  | 'absen_santri'
  | 'absen_asatidz'
  | 'log_progress'
  | 'syahriah';

interface AsatidzDashboardProps {
  userAccount: UserAccount;
  tpqProfile: TpqProfile;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function AsatidzDashboard({
  userAccount,
  tpqProfile,
  onShowToast,
}: AsatidzDashboardProps) {
  const [activeTab, setActiveTab] = useState<AsatidzNavTab>('home');
  const [logoutOpen, setLogoutOpen] = useState(false);

  // Live Firestore states
  const [asatidzList, setAsatidzList] = useState<Asatidz[]>([]);
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [santriStatusList, setSantriStatusList] = useState<SantriStatus[]>([]);
  const [absensiSantri, setAbsensiSantri] = useState<AbsensiSantri[]>([]);
  const [absensiAsatidz, setAbsensiAsatidz] = useState<AbsensiAsatidz[]>([]);
  const [progressLogs, setProgressLogs] = useState<ProgressLog[]>([]);
  const [hafalanItems, setHafalanItems] = useState<HafalanItem[]>([]);
  const [santriHafalanList, setSantriHafalanList] = useState<SantriHafalan[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [payments, setPayments] = useState<SyahriahPayment[]>([]);
  const [transferProofs, setTransferProofs] = useState<TransferProof[]>([]);
  const [keuanganList, setKeuanganList] = useState<KeuanganEntry[]>([]);
  const [dokumentasiList, setDokumentasiList] = useState<DokumentasiItem[]>([]);

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'asatidz'), orderBy('nama')),
        (snap) => {
          setAsatidzList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Asatidz, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'asatidz')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'santri'), orderBy('nama')),
        (snap) => {
          setSantriList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Santri, 'id'>) }))
          );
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
        collection(db, 'absensiSantri'),
        (snap) => {
          setAbsensiSantri(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbsensiSantri, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'absensiSantri')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'absensiAsatidz'),
        (snap) => {
          setAbsensiAsatidz(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbsensiAsatidz, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'absensiAsatidz')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'progressLogs'),
        (snap) => {
          setProgressLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProgressLog, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'progressLogs')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'hafalanItems'), where('judul', '>=', ''), limit(500)),
        (snap) => {
          setHafalanItems(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HafalanItem, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'hafalanItems')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'santriHafalan'),
        (snap) => {
          setSantriHafalanList(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SantriHafalan, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'santriHafalan')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bankAccounts'), limit(100)),
        (snap) => {
          setBankAccounts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BankAccount, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bankAccounts')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'syahriahPayments'),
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
        collection(db, 'transferProofs'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TransferProof, 'id'>),
          }));
          list.sort((a, b) => b.tanggalTransfer.localeCompare(a.tanggalTransfer));
          setTransferProofs(list);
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
  }, []);

  const pendingCount = transferProofs.filter((p) => p.status === 'Menunggu').length;

  const handleLogout = async () => {
    await signOut(auth);
    setLogoutOpen(false);
    onShowToast('info', 'Anda telah keluar dari Dashboard Asatidz.');
  };

  const navItems: {
    id: AsatidzNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'asatidz', label: 'Asatidz', icon: GraduationCap },
    { id: 'santri', label: 'Santri', icon: Users },
    { id: 'absen_santri', label: 'Absen Santri', icon: ClipboardCheck },
    { id: 'absen_asatidz', label: 'Absen Asatidz', icon: UserCheck },
    { id: 'log_progress', label: 'Log Progress', icon: BookOpenCheck },
    { id: 'syahriah', label: 'Syahriah', icon: Wallet, badge: pendingCount },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-24">
      {/* Compact Sticky Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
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

          <div className="flex items-center gap-3 shrink-0">
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('syahriah')}
                aria-label="Notifikasi bukti transfer"
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Bell className="w-4 h-4" />
                <span className="tabular-nums">{pendingCount}</span>
              </button>
            )}
            <span className="hidden sm:inline text-xs font-medium text-slate-600 truncate max-w-[160px]">
              {userAccount.name}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {activeTab === 'home' && (
          <HomeTab
            tpqProfile={tpqProfile}
            userUid={userAccount.uid}
            asatidzList={asatidzList}
            santriList={santriList}
            absensiSantri={absensiSantri}
            payments={payments}
            transferProofs={transferProofs}
            keuanganList={keuanganList}
            dokumentasiList={dokumentasiList}
            onNavigateTab={(t) => setActiveTab(t)}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'asatidz' && (
          <AsatidzTab
            userUid={userAccount.uid}
            asatidzList={asatidzList}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'santri' && (
          <SantriTab
            userUid={userAccount.uid}
            santriList={santriList}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'absen_santri' && (
          <AbsensiTab
            mode="santri"
            userUid={userAccount.uid}
            santriList={santriList}
            asatidzList={asatidzList}
            absensiSantri={absensiSantri}
            absensiAsatidz={absensiAsatidz}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'absen_asatidz' && (
          <AbsensiTab
            mode="asatidz"
            userUid={userAccount.uid}
            santriList={santriList}
            asatidzList={asatidzList}
            absensiSantri={absensiSantri}
            absensiAsatidz={absensiAsatidz}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'log_progress' && (
          <LogProgressTab
            userUid={userAccount.uid}
            santriList={santriList}
            progressLogs={progressLogs}
            hafalanItems={hafalanItems}
            santriHafalanList={santriHafalanList}
            onShowToast={onShowToast}
          />
        )}
        {activeTab === 'syahriah' && (
          <SyahriahTab
            userUid={userAccount.uid}
            tpqProfile={tpqProfile}
            santriList={santriList}
            santriStatusList={santriStatusList}
            bankAccounts={bankAccounts}
            payments={payments}
            transferProofs={transferProofs}
            keuanganList={keuanganList}
            onShowToast={onShowToast}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Dock (Exact 8 Buttons) */}
      <nav
        aria-label="Navigasi Dashboard Asatidz"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="max-w-6xl mx-auto px-2 py-1.5 flex items-center lg:grid lg:grid-cols-8 gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] min-w-[74px] lg:min-w-0 px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[16px] h-4 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* 8th Button: Tombol Logout */}
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="min-h-[48px] min-w-[74px] lg:min-w-0 px-2 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-red-700 hover:bg-red-50 transition-colors shrink-0"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
              Logout
            </span>
          </button>
        </div>
      </nav>

      <ConfirmModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
        title="Keluar dari Dashboard"
        message="Apakah Anda yakin ingin keluar dari Dashboard Asatidz?"
        confirmLabel="Ya, Keluar"
        danger
      />
    </div>
  );
}
