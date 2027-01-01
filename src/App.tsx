import { lazy, Suspense, useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { TodayPage } from './pages/TodayPage';
import { ReviewPage } from './pages/ReviewPage';
import { BackupPage } from './pages/BackupPage';
import { HabitsPage } from './pages/HabitsPage';
import { DiaryPage } from './pages/DiaryPage';
import { cloudEnabled } from './config';
import { MergeDialog } from './components/MergeDialog';
import { SlipWaitDialog } from './components/SlipWaitDialog';
import { UpdateBanner } from './components/UpdateBanner';
import { KeepHabitsAsk } from './components/KeepHabitsDialog';

// หน้าแอดมิน: jigsawdays.com/#admin (ไม่มีลิงก์ในแอป)
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const isAdminHash = () => {
  // กลับมาจาก LINE หลังกดเข้าสู่ระบบแอดมิน (adminLineLogin) → เปิดหน้าแอดมินต่อ คง ?code= ไว้ให้ระบบบัญชีอ่าน
  if (sessionStorage.getItem('jigsawdays.adminReturn')) {
    sessionStorage.removeItem('jigsawdays.adminReturn');
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}#admin`);
  }
  return cloudEnabled() && window.location.hash === '#admin';
};

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [showBackup, setShowBackup] = useState(false);
  const [admin, setAdmin] = useState(isAdminHash);

  useEffect(() => {
    const on = () => setAdmin(isAdminHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  if (admin) {
    return (
      <div className="app">
        <main className="page">
          <Suspense fallback={<p>กำลังโหลด…</p>}>
            <AdminPage
              onBack={() => {
                history.replaceState(null, '', window.location.pathname);
                setAdmin(false);
              }}
            />
          </Suspense>
        </main>
      </div>
    );
  }

  if (showBackup) {
    return (
      <div className="app">
        <BackupPage onBack={() => setShowBackup(false)} />
        <UpdateBanner />
        <MergeDialog />
        <KeepHabitsAsk />
        <SlipWaitDialog />
      </div>
    );
  }

  return (
    <div className="app">
      <main className="page">
        {tab === 'today' && <TodayPage onOpenBackup={() => setShowBackup(true)} />}
        {tab === 'habits' && <HabitsPage />}
        {tab === 'diary' && <DiaryPage />}
        {tab === 'review' && <ReviewPage />}
      </main>
      <UpdateBanner />
      <MergeDialog />
      <KeepHabitsAsk />
      <SlipWaitDialog />
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
