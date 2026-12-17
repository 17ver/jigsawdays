import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/anuphan/thai-500.css';
import '@fontsource/anuphan/thai-600.css';
import '@fontsource/anuphan/thai-700.css';
import '@fontsource/anuphan/latin-500.css';
import '@fontsource/anuphan/latin-600.css';
import '@fontsource/anuphan/latin-700.css';
import '@fontsource/maitree/thai-400.css';
import '@fontsource/maitree/thai-600.css';
import '@fontsource/maitree/latin-400.css';
import '@fontsource/maitree/latin-600.css';
import './styles.css';
import './press.css';
import { App } from './App';
import { requestPersistentStorage, seedIfNeeded } from './db/db';
import { cloudEnabled } from './config';
import { initAppUpdate } from './lib/appUpdate';
import { initInstallPrompt } from './lib/install';
import { installChunkErrorRecovery, markBooted } from './lib/recover';
import { ErrorBoundary } from './components/ErrorBoundary';

// หลังอัปเดตแอป ไฟล์รุ่นเก่าอาจหาย → โหลดใหม่เองแทนจอว่าง (ต้องติดตั้งก่อนอย่างอื่น)
installChunkErrorRecovery();

// ดัก beforeinstallprompt ให้ทันก่อนเบราว์เซอร์ส่งมา (ส่งครั้งเดียวตอนโหลดหน้า)
initInstallPrompt();

async function start() {
  // ใส่นิสัยตั้งต้นไม่สำเร็จ ก็ยังต้องเปิดแอปได้ (ไม่ค้างเป็นจอว่าง)
  await seedIfNeeded().catch((e) => console.error(e));
  // ขอเก็บข้อมูลถาวร (ไม่รอผล เพื่อไม่ให้หน้าแรกช้า)
  void requestPersistentStorage();
  initAppUpdate();
  // โหลดระบบบัญชี/ซิงก์แยกไฟล์ เฉพาะเมื่อเปิดใช้คลาวด์ (แอปหลักเบาลง)
  if (cloudEnabled())
    void import('./sync/controller')
      .then((m) => m.initAccount())
      .catch((e) => console.error(e)); // ไฟล์หาย → installChunkErrorRecovery จัดการผ่าน vite:preloadError
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
  markBooted();
}

void start();
