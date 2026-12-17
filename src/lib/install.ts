// ติดตั้งแอปไว้บนหน้าจอ (หมอนัทขอ 2026-12-17: วิธีสำหรับ iPhone / Android / คอม ในหน้า Sync & Share)
// Chrome/Edge (Android, คอม) ส่ง beforeinstallprompt มาแค่ครั้งเดียวตอนโหลดหน้า จึงต้องดักไว้ตั้งแต่เปิดแอป
// แล้วหน้า Sync ค่อยใช้แสดงปุ่ม "ติดตั้งเลย" — ส่วน iPhone/iPad ไม่มีปุ่มแบบนี้ ต้องทำเองผ่านเมนูแชร์

export type Platform = 'ios' | 'android' | 'desktop';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: InstallPromptEvent | null = null;
let installedNow = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((fn) => fn());

export function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // ไม่ให้เบราว์เซอร์เด้งแถบเอง เก็บไว้ให้ผู้ใช้กดในหน้า Sync
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installedNow = true;
    emit();
  });
}

export const installPrompt = {
  canPrompt: () => deferred !== null,
  subscribe(fn: () => void) {
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  },
  /** เปิดหน้าต่างติดตั้งของเบราว์เซอร์ ต้องเรียกจากการกดปุ่มโดยตรง */
  async prompt(): Promise<boolean> {
    const e = deferred;
    if (!e) return false;
    deferred = null;
    emit();
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted';
  },
};

/** เปิดจากไอคอนบนหน้าจอ (ติดตั้งแล้ว) อยู่หรือไม่ */
export function isStandalone(): boolean {
  if (installedNow) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** เดาเครื่องเพื่อเลือกแท็บเริ่มต้น (ผู้ใช้สลับเองได้) */
export function detectPlatform(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): Platform {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  // iPadOS แสดงตัวเป็น Mac แต่มีจอสัมผัส
  if (/Macintosh/i.test(ua) && touchPoints > 1) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/** เปิดในเบราว์เซอร์ในแอป (LINE/Facebook/IG) ซึ่งติดตั้งไม่ได้ ต้องเปิดใน Safari/Chrome ก่อน */
export function isInAppBrowser(ua = navigator.userAgent): boolean {
  return /\bLine\/|FBAN|FBAV|Instagram|FB_IAB/i.test(ua);
}
