// กดอัปเดตแล้วต้องโหลดใหม่เสมอ ไม่ค้าง (หมอนัทเจอบน iPhone 2026-12-24: กด "อัปเดต" แล้วค้างที่ "กำลังอัปเดต…")
// เดิมแอปส่งสัญญาณให้รุ่นใหม่เข้าทำงาน แล้วรอสัญญาณตอบกลับก่อนโหลดหน้าใหม่ ถ้าสัญญาณไม่มา (เกิดได้บน iOS) หน้าจอค้างตลอด
// ตอนนี้: ส่งสัญญาณเอง → รอสั้น ๆ → โหลดหน้าใหม่เสมอ; ถ้ารุ่นใหม่ยังไม่เข้าทำงานและออนไลน์อยู่ → ล้างไฟล์แอปเก่าแล้วโหลดจากเว็บ
// (ไม่แตะ IndexedDB ข้อมูลนิสัย/ไดอารี่/การติ๊กที่ยังไม่ซิงก์อยู่ครบ) และมีตัวจับเวลากันค้างทุกกรณี

export interface SwState {
  state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', fn: () => void): void;
  removeEventListener(type: 'statechange', fn: () => void): void;
}

export interface SwRegistration {
  waiting: SwState | null;
  installing: SwState | null;
  update(): Promise<unknown>;
}

export interface UpdateDeps {
  getRegistration(): Promise<SwRegistration | undefined>;
  /** เรียก fn เมื่อหน้านี้เปลี่ยนไปใช้รุ่นใหม่ (controllerchange) คืนฟังก์ชันเลิกฟัง */
  onControllerChange(fn: () => void): () => void;
  reload(): void;
  /** ล้างไฟล์แอปเก่า (cache + service worker) แล้วโหลดจากเว็บ */
  hardReload(): void;
  online(): boolean;
}

/** รอรุ่นใหม่เข้าทำงานได้ไม่เกินเท่านี้ ก่อนโหลดหน้าใหม่ */
export const ACTIVATE_WAIT_MS = 3000;
/** หาไฟล์รุ่นใหม่ (กรณีไม่มีรุ่นที่รออยู่) ได้ไม่เกินเท่านี้ */
export const FIND_WAIT_MS = 5000;
/** ไม่ว่าอะไรเกิดขึ้น เกินเวลานี้ต้องโหลดหน้าใหม่ */
export const WATCHDOG_MS = 10000;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function untilState(sw: SwState, states: string[], ms: number) {
  return new Promise<void>((resolve) => {
    const check = () => {
      if (states.includes(sw.state)) finish();
    };
    const timer = setTimeout(() => finish(), ms);
    function finish() {
      clearTimeout(timer);
      sw.removeEventListener('statechange', check);
      resolve();
    }
    sw.addEventListener('statechange', check);
    check();
  });
}

/**
 * ให้รุ่นใหม่เข้าทำงานแล้วโหลดหน้าใหม่ คืน promise ที่จบเมื่อสั่งโหลดแล้ว (สั่งครั้งเดียวเท่านั้น)
 */
export function activateAndReload(deps: UpdateDeps): Promise<'reload' | 'hard'> {
  let done = false;
  let resolveOut: (how: 'reload' | 'hard') => void = () => {};
  const out = new Promise<'reload' | 'hard'>((r) => (resolveOut = r));
  let stopListening = () => {};
  let switched = false;

  const finish = (how: 'reload' | 'hard') => {
    if (done) return;
    done = true;
    clearTimeout(watchdog);
    stopListening();
    if (how === 'hard') deps.hardReload();
    else deps.reload();
    resolveOut(how);
  };
  // กันค้างทุกกรณี (เช่น เบราว์เซอร์ไม่ตอบเลย)
  const watchdog = setTimeout(() => finish(deps.online() && !switched ? 'hard' : 'reload'), WATCHDOG_MS);

  stopListening = deps.onControllerChange(() => {
    switched = true;
    finish('reload');
  });

  void (async () => {
    try {
      const reg = await deps.getRegistration();
      if (!reg) return finish('reload');
      let sw = reg.waiting ?? reg.installing;
      if (!sw) {
        await Promise.race([reg.update().catch(() => undefined), wait(FIND_WAIT_MS)]);
        sw = reg.waiting ?? reg.installing;
      }
      if (!sw) {
        // ไม่มีรุ่นใหม่ให้เปลี่ยน → โหลดหน้าใหม่ธรรมดา (ได้รุ่นที่ใช้อยู่ ไม่ค้าง)
        return finish('reload');
      }
      if (sw.state === 'installing') await untilState(sw, ['installed', 'activated', 'redundant'], FIND_WAIT_MS);
      sw.postMessage({ type: 'SKIP_WAITING' });
      await untilState(sw, ['activated', 'redundant'], ACTIVATE_WAIT_MS);
      if (done) return;
      if (sw.state === 'activated') return finish('reload');
      // รุ่นใหม่ไม่ยอมเข้าทำงาน → ออนไลน์: ล้างไฟล์เก่าแล้วโหลดจากเว็บ / ออฟไลน์: โหลดใหม่ธรรมดา (ยังเปิดแอปได้)
      finish(deps.online() ? 'hard' : 'reload');
    } catch {
      finish(deps.online() ? 'hard' : 'reload');
    }
  })();

  return out;
}
