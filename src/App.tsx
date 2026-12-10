import { lazy, Suspense, useEffect, useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { TodayPage } from './pages/TodayPage';
import { Placeholder } from './pages/Placeholder';
import { BackupPage } from './pages/BackupPage';
import { HabitsPage } from './pages/HabitsPage';
import { cloudEnabled } from './config';

// หน้าแอดมิน: jigsawdays.com/#admin (ไม่มีลิงก์ในแอป)
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const isAdminHash = () => cloudEnabled() && window.location.hash === '#admin';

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
      </div>
    );
  }

  return (
    <div className="app">
      <main className="page">
        {tab === 'today' && <TodayPage onOpenBackup={() => setShowBackup(true)} />}
        {tab === 'habits' && <HabitsPage />}
        {tab === 'diary' && <Placeholder title="ไดอารี่" text="บันทึกอารมณ์และ “วันนี้ในหนึ่งบรรทัด” จะมาในเฟส 2" />}
        {tab === 'review' && <Placeholder title="ทบทวน" text="ตารางนิสัย × จ–อา และคะแนนรายสัปดาห์จะมาในเฟส 2" />}
      </main>
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
