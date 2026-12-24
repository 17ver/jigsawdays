// อัปเดตแอปแบบไม่ขัดจังหวะ (หมอนัทขอ 2026-12-16: เดิมหน้าจอหายเองทุกครั้งที่มีรุ่นใหม่)
// - มีรุ่นใหม่ → แถบเล็ก "มีแอปรุ่นใหม่" + ปุ่ม "อัปเดต" ให้กดเอง (หมอนัทขอ 2026-12-24 แทนแบบเงียบเดิม)
// - ยังอัปเดตเองตอนกลับมาเปิดแอปหลังพักไปนานพอ (ไม่ได้อยู่กลางการใช้งาน) ถ้าไม่มีข้อความที่ยังไม่บันทึก
// - หรือกด "โหลดแอปรุ่นล่าสุด" ในหน้า Sync & Share
// ข้อมูลนิสัย/ไดอารี่/การติ๊กที่ยังไม่ซิงก์อยู่ใน IndexedDB ไม่หายตอนอัปเดต
// ข้อความที่พิมพ์ค้างไว้ (ไดอารี่ ฟอร์มนิสัย) อยู่แค่บนหน้าจอ → หน้านั้นแจ้งผ่าน useUnsavedWork
import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { reloadLatestApp } from './reloadApp';
import { activateAndReload } from './swUpdate';

/** พับแอปไปนานเท่านี้แล้วกลับมา = อัปเดตให้เลย */
const IDLE_MS = 10 * 60_000;
const CHECK_EVERY_MS = 60 * 60_000;

let ready = false;
const subs = new Set<() => void>();
let update: ((reload?: boolean) => Promise<void>) | null = null;
let applying = false;
/** หน้าที่มีข้อความพิมพ์ค้างไว้ ยังไม่ได้บันทึก (อัปเดตตอนนี้ข้อความจะหาย) */
const unsaved = new Set<symbol>();

function notify() {
  subs.forEach((f) => f());
}

export const appUpdate = {
  get: () => ready,
  hasUnsaved: () => unsaved.size > 0,
  subscribe(fn: () => void) {
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  },
  /** ให้รุ่นใหม่เข้าทำงานแล้วโหลดหน้าใหม่เสมอ ไม่ค้าง (ดู swUpdate.ts) */
  apply() {
    if (applying || !('serviceWorker' in navigator)) return;
    applying = true;
    const sw = navigator.serviceWorker;
    void activateAndReload({
      getRegistration: () => sw.getRegistration(),
      onControllerChange(fn) {
        sw.addEventListener('controllerchange', fn);
        return () => sw.removeEventListener('controllerchange', fn);
      },
      reload: () => window.location.reload(),
      hardReload: () => void reloadLatestApp(),
      online: () => navigator.onLine,
    });
  },
};

/** หน้าแจ้งว่ามีข้อความพิมพ์ค้างไว้ → ไม่อัปเดตเองตอนกลับมา และแถบอัปเดตบอกให้บันทึกก่อน */
export function useUnsavedWork(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const key = Symbol('unsaved');
    unsaved.add(key);
    notify();
    return () => {
      unsaved.delete(key);
      notify();
    };
  }, [active]);
}

export function initAppUpdate() {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    onNeedRefresh() {
      ready = true;
      notify();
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
      if (ready) {
        if (!appUpdate.hasUnsaved()) appUpdate.apply();
      } else void navigator.serviceWorker.getRegistration().then((r) => r?.update());
    }
  });
}

const ENSURE_KEY = 'jigsawdays.ensureLatestAt';

function waitFor(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

function waitInstalled(sw: ServiceWorker, ms: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      if (sw.state === 'installed' || sw.state === 'activated' || sw.state === 'redundant') resolve();
    };
    sw.addEventListener('statechange', done);
    setTimeout(resolve, ms);
    done();
  });
}

/**
 * ก่อนงานที่รุ่นเก่าอาจทำผิด (เช่น รวมข้อมูลตอนเข้าสู่ระบบครั้งแรก) ให้แน่ใจว่าเป็นรุ่นล่าสุด (หมอนัท 2026-12-24)
 * มีรุ่นใหม่ → โหลดรุ่นใหม่เงียบ ๆ (ไม่มีแถบแจ้ง) แล้วคืน true ให้หยุดงานที่กำลังทำ หลังเปิดใหม่แอปทำต่อเอง
 * ไม่มีรุ่นใหม่ / ออฟไลน์ / เช็กไม่ได้ → คืน false ทำงานต่อได้เลย (ลองโหลดใหม่ไม่เกิน 1 ครั้งต่อ 5 นาที กันวนซ้ำ)
 */
export async function ensureLatestApp(): Promise<boolean> {
  if (!update || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  if (Date.now() - Number(sessionStorage.getItem(ENSURE_KEY) ?? 0) < 5 * 60_000) return false;
  if (!ready) {
    const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    if (!reg) return false;
    await Promise.race([reg.update().catch(() => undefined), waitFor(5000)]);
    if (reg.installing) await waitInstalled(reg.installing, 8000);
    if (!reg.waiting && !ready) return false;
  }
  sessionStorage.setItem(ENSURE_KEY, String(Date.now()));
  appUpdate.apply();
  return true;
}
