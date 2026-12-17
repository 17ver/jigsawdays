// อัปเดตแอปแบบไม่ขัดจังหวะ (หมอนัทขอ 2026-12-16: เดิมหน้าจอหายเองทุกครั้งที่มีรุ่นใหม่)
// - มีรุ่นใหม่ → ไม่ขึ้นแถบใด ๆ (หมอนัท: แถบทำให้งง) อัปเดตเงียบ ๆ ตอนกลับมาเปิดแอปหลังพักไปนานพอ
//   (ไม่ได้อยู่กลางการใช้งาน) หรือกด "โหลดแอปรุ่นล่าสุด" ในหน้า Sync & Share
// ข้อมูลนิสัย/ไดอารี่อยู่ใน IndexedDB ไม่หายตอนอัปเดต
import { registerSW } from 'virtual:pwa-register';

/** พับแอปไปนานเท่านี้แล้วกลับมา = อัปเดตให้เลย */
const IDLE_MS = 10 * 60_000;
const CHECK_EVERY_MS = 60 * 60_000;

let ready = false;
const subs = new Set<() => void>();
let update: ((reload?: boolean) => Promise<void>) | null = null;

export const appUpdate = {
  get: () => ready,
  subscribe(fn: () => void) {
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  },
  apply() {
    void update?.(true);
  },
};

export function initAppUpdate() {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    onNeedRefresh() {
      ready = true;
      subs.forEach((f) => f());
    },
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => void reg.update(), CHECK_EVERY_MS);
    },
  });
  // แอปเปิดค้างไว้หลายแท็บ/หลายหน้าต่าง แล้วอีกแท็บอัปเดตไปก่อน → แท็บนี้กลายเป็นรุ่นเก่าที่ไฟล์หายแล้ว
  // (สาเหตุหนึ่งของจอว่าง หมอนัท 2026-12-17) → โหลดใหม่ตอนผู้ใช้สลับกลับมา ไม่ตัดกลางการใช้งาน
  // ระหว่างนั้นถ้าต้องโหลดไฟล์ย่อยแล้วไม่เจอ recover.ts จะโหลดใหม่ให้เอง
  let stale = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) stale = true;
  });
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
    } else if (stale) {
      window.location.reload();
    } else if (hiddenAt && Date.now() - hiddenAt > IDLE_MS) {
      if (ready) appUpdate.apply();
      else void navigator.serviceWorker.getRegistration().then((r) => r?.update());
    }
  });
}
