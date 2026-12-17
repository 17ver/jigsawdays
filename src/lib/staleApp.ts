// กันหน้าจอว่างหลังอัปเดตแอป (หมอนัทเจอ 2026-12-17: หลัง merge บางครั้งแอปค้างเป็นหน้าว่าง ต้องรีเฟรชเอง)
// สาเหตุ: หน้าที่เปิดค้างไว้ยังเป็นโค้ดรุ่นเก่า แต่ service worker รุ่นใหม่เข้ามาคุมแล้วและลบไฟล์ JS รุ่นเก่าออกจากแคช
// พอแอปโหลดไฟล์ที่แยกไว้ (เช่น การ์ด Pro ในหน้า Sync & Share) ไฟล์รุ่นเก่าไม่มีบนเว็บแล้ว → React พังทั้งหน้า = หน้าว่าง
// แก้: จับข้อผิดพลาดแบบนี้แล้วโหลดหน้าใหม่ให้เอง 1 ครั้ง (ได้แอปรุ่นล่าสุด) ข้อมูลใน IndexedDB ไม่ถูกแตะเลย

const KEY = 'jigsawdays-stale-reload-at';
/** โหลดใหม่เองแล้วยังพังภายในช่วงนี้ = ไม่โหลดซ้ำอีก (กันวนลูป) ให้ผู้ใช้กดปุ่มเอง */
const LOOP_GUARD_MS = 60_000;

const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk .* failed/i;

/** ข้อผิดพลาดนี้เกิดจากโหลดไฟล์ JS/CSS ของแอปรุ่นเก่าที่ไม่มีแล้วหรือไม่ */
export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: unknown; message?: unknown };
  const text = `${typeof e.name === 'string' ? e.name : ''} ${typeof e.message === 'string' ? e.message : String(err)}`;
  return CHUNK_ERROR.test(text);
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** ควรโหลดใหม่เองไหม (ยังไม่ได้โหลดเองในช่วง LOOP_GUARD_MS) — ถ้าควร จะจดเวลาไว้ด้วย */
export function claimAutoReload(store: Store | undefined, now = Date.now()): boolean {
  try {
    const last = Number(store?.getItem(KEY) ?? 0);
    if (last && now - last < LOOP_GUARD_MS) return false;
    store?.setItem(KEY, String(now));
  } catch {
    // sessionStorage ใช้ไม่ได้ (โหมดส่วนตัวบางเบราว์เซอร์) → ยังโหลดใหม่ได้ แต่ไม่มีตัวกันลูป จึงไม่โหลดเอง
    return false;
  }
  return true;
}

let reloading = false;

/** ถ้ามี service worker รุ่นใหม่รออยู่ ให้มันเริ่มทำงานก่อน แล้วโหลดหน้าใหม่ (ได้แอปรุ่นล่าสุด) */
export async function reloadToLatest(): Promise<void> {
  if (reloading) return;
  reloading = true;
  try {
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    const reg = await sw?.getRegistration();
    if (sw && reg?.waiting) {
      const changed = new Promise<void>((res) => {
        sw.addEventListener('controllerchange', () => res(), { once: true });
        setTimeout(res, 3000);
      });
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      await changed;
    }
  } catch {
    // ไม่เป็นไร โหลดใหม่ต่อได้เลย
  }
  window.location.reload();
}

/** เจอไฟล์รุ่นเก่าหาย → โหลดใหม่เอง 1 ครั้ง; คืน false ถ้าเพิ่งโหลดเองไปแล้ว (ให้แสดงปุ่มแทน) */
export function recoverFromStaleApp(): boolean {
  if (reloading) return true;
  // ออฟไลน์อยู่: โหลดใหม่ไปก็เปิดไม่ได้ → ให้ผู้ใช้กดเองเมื่อพร้อม
  if (!navigator.onLine) return false;
  let store: Storage | undefined;
  try {
    store = window.sessionStorage;
  } catch {
    store = undefined;
  }
  if (!claimAutoReload(store)) return false;
  void reloadToLatest();
  return true;
}

/** ดัก import ที่ล้มเหลวนอก React ด้วย (Vite ส่ง event นี้ทุกครั้งที่โหลดไฟล์แยกไม่สำเร็จ) */
export function initStaleAppGuard() {
  window.addEventListener('vite:preloadError', (event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (isChunkLoadError(payload ?? new Error('Unable to preload CSS'))) recoverFromStaleApp();
  });
}
