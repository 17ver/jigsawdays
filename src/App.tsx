import { useState } from 'react';
import { BottomNav, type Tab } from './components/BottomNav';
import { TodayPage } from './pages/TodayPage';
import { Placeholder } from './pages/Placeholder';
import { BackupPage } from './pages/BackupPage';

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [showBackup, setShowBackup] = useState(false);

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
        {tab === 'habits' && <Placeholder title="นิสัย" text="ฟอร์มสร้าง/แก้นิสัย (ฉันจะ / หลังจาก / แบบ 2 นาที) จะมาในเฟส 2" />}
        {tab === 'diary' && <Placeholder title="ไดอารี่" text="บันทึกอารมณ์และ “วันนี้ในหนึ่งบรรทัด” จะมาในเฟส 2" />}
        {tab === 'review' && <Placeholder title="ทบทวน" text="ตารางนิสัย × จ–อา และคะแนนรายสัปดาห์จะมาในเฟส 2" />}
      </main>
      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
