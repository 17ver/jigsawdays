import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateAndReload, WATCHDOG_MS, ACTIVATE_WAIT_MS, FIND_WAIT_MS, type SwRegistration, type SwState, type UpdateDeps } from '../lib/swUpdate';

class FakeSw implements SwState {
  state: string;
  messages: unknown[] = [];
  private fns = new Set<() => void>();
  /** จำลองว่าได้รับสัญญาณแล้วเข้าทำงาน (หรือไม่ตอบเลยแบบที่เจอบน iOS) */
  constructor(state: string, private respond: boolean) {
    this.state = state;
  }
  postMessage(m: unknown) {
    this.messages.push(m);
    if (this.respond) setTimeout(() => this.setState('activated'), 50);
  }
  setState(s: string) {
    this.state = s;
    this.fns.forEach((f) => f());
  }
  addEventListener(_t: 'statechange', fn: () => void) {
    this.fns.add(fn);
  }
  removeEventListener(_t: 'statechange', fn: () => void) {
    this.fns.delete(fn);
  }
}

function setup(reg: SwRegistration | undefined | 'hang', opts: { online?: boolean } = {}) {
  const calls: string[] = [];
  let ctrlFn: (() => void) | null = null;
  const deps: UpdateDeps = {
    getRegistration: () => (reg === 'hang' ? new Promise(() => {}) : Promise.resolve(reg)),
    onControllerChange(fn) {
      ctrlFn = fn;
      return () => (ctrlFn = null);
    },
    reload: () => calls.push('reload'),
    hardReload: () => calls.push('hard'),
    online: () => opts.online ?? true,
  };
  return { deps, calls, fireControllerChange: () => ctrlFn?.() };
}

describe('กดอัปเดตแล้วต้องโหลดใหม่เสมอ ไม่ค้าง', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('มีรุ่นใหม่รออยู่ และเข้าทำงาน → ส่งสัญญาณแล้วโหลดหน้าใหม่ครั้งเดียว', async () => {
    const sw = new FakeSw('installed', true);
    const { deps, calls } = setup({ waiting: sw, installing: null, update: async () => {} });
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBe('reload');
    expect(sw.messages).toEqual([{ type: 'SKIP_WAITING' }]);
    await vi.advanceTimersByTimeAsync(WATCHDOG_MS);
    expect(calls).toEqual(['reload']);
  });

  it('หน้าเปลี่ยนไปใช้รุ่นใหม่ก่อน (controllerchange) → โหลดหน้าใหม่ทันที', async () => {
    const sw = new FakeSw('installed', false);
    const { deps, calls, fireControllerChange } = setup({ waiting: sw, installing: null, update: async () => {} });
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(10);
    fireControllerChange();
    expect(await p).toBe('reload');
    await vi.advanceTimersByTimeAsync(WATCHDOG_MS);
    expect(calls).toEqual(['reload']);
  });

  it('รุ่นใหม่ไม่ตอบสัญญาณ (แบบที่ค้างบน iPhone) + ออนไลน์ → ล้างไฟล์เก่าแล้วโหลดจากเว็บ ไม่ค้าง', async () => {
    const sw = new FakeSw('installed', false);
    const { deps, calls } = setup({ waiting: sw, installing: null, update: async () => {} });
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(ACTIVATE_WAIT_MS + 10);
    expect(await p).toBe('hard');
    expect(calls).toEqual(['hard']);
  });

  it('รุ่นใหม่ไม่ตอบ + ออฟไลน์ → โหลดหน้าใหม่ธรรมดา (ไม่ล้างไฟล์ จะได้ยังเปิดแอปได้)', async () => {
    const sw = new FakeSw('installed', false);
    const { deps, calls } = setup({ waiting: sw, installing: null, update: async () => {} }, { online: false });
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(ACTIVATE_WAIT_MS + 10);
    expect(await p).toBe('reload');
    expect(calls).toEqual(['reload']);
  });

  it('ไม่มีรุ่นที่รออยู่แล้ว (เช่น เข้าทำงานไปก่อน) และหาไม่เจอ → โหลดหน้าใหม่ธรรมดา', async () => {
    const { deps, calls } = setup({ waiting: null, installing: null, update: async () => {} });
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(FIND_WAIT_MS + 10);
    expect(await p).toBe('reload');
    expect(calls).toEqual(['reload']);
  });

  it('ไม่มีรุ่นที่รอ แต่เช็กแล้วเจอรุ่นใหม่ → ส่งสัญญาณให้รุ่นนั้น', async () => {
    const sw = new FakeSw('installed', true);
    const reg: SwRegistration = { waiting: null, installing: null, update: async () => void (reg.waiting = sw) };
    const { deps, calls } = setup(reg);
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(FIND_WAIT_MS + 200);
    expect(await p).toBe('reload');
    expect(sw.messages).toHaveLength(1);
    expect(calls).toEqual(['reload']);
  });

  it('เบราว์เซอร์ไม่ตอบเลย → ตัวจับเวลากันค้างโหลดหน้าใหม่ให้', async () => {
    const { deps, calls } = setup('hang');
    const p = activateAndReload(deps);
    await vi.advanceTimersByTimeAsync(WATCHDOG_MS + 10);
    expect(await p).toBe('hard');
    expect(calls).toEqual(['hard']);
  });

  it('ไม่มี service worker เลย → โหลดหน้าใหม่ธรรมดา', async () => {
    const { deps, calls } = setup(undefined);
    expect(await activateAndReload(deps)).toBe('reload');
    expect(calls).toEqual(['reload']);
  });
});
