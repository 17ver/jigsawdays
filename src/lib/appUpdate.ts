// อัปเดตแอปแบบไม่ขัดจังหวะ (หมอนัทขอ 2026-12-16: เดิมหน้าจอหายเองทุกครั้งที่มีรุ่นใหม่)
// - มีรุ่นใหม่ → ขึ้นแถบเล็ก "มีแอปรุ่นใหม่" ให้กดอัปเดตเองเมื่อสะดวก
// - หรืออัปเดตเงียบ ๆ ตอนกลับมาเปิดแอปหลังพักไปนานพอ (ไม่ได้อยู่กลางการใช้งาน)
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
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
    } else if (ready && hiddenAt && Date.now() - hiddenAt > IDLE_MS) {
      appUpdate.apply();
    }
  });
}
