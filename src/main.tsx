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
import { initStaleAppGuard } from './lib/staleApp';
import { AppErrorBoundary } from './components/AppErrorBoundary';

// ไฟล์แอปรุ่นเก่าหายหลังอัปเดต → โหลดรุ่นล่าสุดให้เอง ไม่ปล่อยหน้าว่าง (src/lib/staleApp.ts)
initStaleAppGuard();

// ดัก beforeinstallprompt ให้ทันก่อนเบราว์เซอร์ส่งมา (ส่งครั้งเดียวตอนโหลดหน้า)
initInstallPrompt();

async function start() {
  await seedIfNeeded();
  // ขอเก็บข้อมูลถาวร (ไม่รอผล เพื่อไม่ให้หน้าแรกช้า)
  void requestPersistentStorage();
  initAppUpdate();
  // โหลดระบบบัญชี/ซิงก์แยกไฟล์ เฉพาะเมื่อเปิดใช้คลาวด์ (แอปหลักเบาลง)
  if (cloudEnabled()) void import('./sync/controller').then((m) => m.initAccount());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>,
  );
  // โหลดไฟล์หน้า Sync & Share ไว้ล่วงหน้าตอนว่าง: ถ้าแอปอัปเดตระหว่างเปิดค้างไว้ หน้านี้ยังเปิดได้ (ไม่ต้องไปขอไฟล์รุ่นเก่าที่หายแล้ว)
  setTimeout(() => void import('./components/AccountCard').catch(() => undefined), 4000);
}

void start();
