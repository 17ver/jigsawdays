// กันจอว่างหลังอัปเดตแอป (หมอนัทเจอ 2026-12-17: merge แล้วแอปค้างเป็นจอว่าง ต้องกด refresh เอง)
// สาเหตุ: หน้าที่เปิดค้างไว้ยังเป็นรุ่นเก่า พอจะโหลดไฟล์ย่อย (เช่น หน้า Sync/บัญชี/แอดมิน) ไฟล์รุ่นเก่าไม่มีแล้ว
// → React ไม่มีที่รับ error → ทั้งแอปหายเป็นจอว่าง
// วิธีแก้: เจอไฟล์โหลดไม่ได้ = โหลดแอปใหม่เองหนึ่งครั้ง (กันวนด้วยเวลาใน sessionStorage)
// ข้อมูลนิสัย/ไดอารี่อยู่ใน IndexedDB ไม่ถูกแตะ ไม่หายตอนโหลดใหม่

const KEY = 'jd-recover-at';
/** โหลดใหม่ไปแล้วภายในเวลานี้ = ไม่โหลดซ้ำอีก (กันวนไม่รู้จบ) */
const GUARD_MS = 30_000;

/** error แบบ "โหลดไฟล์ของแอปไม่ได้" (ไฟล์รุ่นเก่าหายไปหลัง deploy) ในแต่ละเบราว์เซอร์ */
export function isChunkLoadError(err: unknown): boolean {
  const msg = String((err as { message?: unknown })?.message ?? err ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk .* failed|ChunkLoadError|module script.*MIME type/i.test(
    msg,
  );
}

function recentlyReloaded(now = Date.now()): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY) || 0);
    return at > 0 && now - at < GUARD_MS;
  } catch {
    return false;
  }
}

/** ถ้ามี service worker รุ่นใหม่รออยู่ ให้ขึ้นใช้งานก่อน จะได้โหลดไฟล์ชุดเดียวกันทั้งหมด */
async function activateWaitingWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const waiting = reg?.waiting;
  if (!waiting) return;
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 3000);
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
}

let reloading = false;

/**
 * โหลดแอปใหม่หนึ่งครั้ง คืนค่า true ถ้ากำลังโหลดใหม่
 * false = เพิ่งโหลดใหม่ไปแล้วยังพังอยู่ (ให้แสดงหน้าข้อความแทน ไม่วน)
 */
export function reloadOnce(): boolean {
  if (reloading) return true;
  if (recentlyReloaded()) return false;
  reloading = true;
  try {
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* โหมดส่วนตัวบางเบราว์เซอร์ใช้ sessionStorage ไม่ได้ — ยังโหลดใหม่ได้ */
  }
  void activateWaitingWorker().finally(() => window.location.reload());
  return true;
}

/** ดักไฟล์ย่อยโหลดไม่ได้ทั้งแอป (นอก React) แล้วโหลดใหม่เอง */
export function installChunkErrorRecovery() {
  // Vite ส่ง event นี้เมื่อ preload ไฟล์ JS/CSS ของ import() ไม่สำเร็จ
  window.addEventListener('vite:preloadError', (e) => {
    if (reloadOnce()) e.preventDefault();
  });
  window.addEventListener('unhandledrejection', (e) => {
    if (isChunkLoadError(e.reason)) reloadOnce();
  });
}

/** บอกตัวเฝ้า boot-check.js ว่าแอปขึ้นแล้ว */
export function markBooted() {
  (window as unknown as { __jdBooted?: boolean }).__jdBooted = true;
}
