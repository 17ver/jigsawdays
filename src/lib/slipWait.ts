// สลิปที่ธนาคารยังให้รอ: จำไว้ในเครื่องว่ากำลังรอถึงเมื่อไร เพื่อแสดงหน้าต่างรอและบอกผลเมื่อตรวจเสร็จ
// (หมอนัทขอให้หน้ารอชัดขึ้น 2027-01-01) เก็บแค่เวลากับเลขบัญชีผู้ใช้ ไม่เก็บภาพหรือข้อมูลในสลิป
import type { SlipReason } from '../sync/controller';

const KEY = 'jigsawdays.slipWait';
const MIN = 60_000;
/** ระบบตรวจซ้ำเป็นรอบ จึงเผื่อเวลาจากที่ธนาคารบอกอีกเล็กน้อย */
export const SLIP_SLACK_MS = 2 * MIN;
/** เซิร์ฟเวอร์บอกสถานะย้อนหลังได้ 1 วัน เกินนี้เลิกรอ */
const MAX_AGE_MS = 24 * 60 * MIN;

export interface SlipWait {
  user: string;
  start: number;
  until: number;
}
export type SlipResult = { ok: true; until: string } | { ok: false; reason: SlipReason };
interface SlipWaitState {
  wait: SlipWait | null;
  result: SlipResult | null;
  /** หน้าต่างเปิดอยู่ไหม */
  open: boolean;
}

export function parseWait(raw: string | null, now: number): SlipWait | null {
  try {
    const w = JSON.parse(raw ?? 'null') as SlipWait | null;
    if (!w || typeof w.user !== 'string' || !Number.isFinite(w.start) || !Number.isFinite(w.until)) return null;
    return now - w.start > MAX_AGE_MS ? null : w;
  } catch {
    return null;
  }
}

/** นาทีที่เหลือโดยประมาณ, 0 = เลยเวลาที่คาดแล้ว */
export const minutesLeft = (w: SlipWait, now: number) => Math.max(0, Math.ceil((w.until - now) / MIN));

/** รอไปแล้วกี่ส่วน (0–1) */
export const waitProgress = (w: SlipWait, now: number) =>
  w.until <= w.start ? 1 : Math.min(1, Math.max(0, (now - w.start) / (w.until - w.start)));

function load(): SlipWait | null {
  try {
    return parseWait(localStorage.getItem(KEY), Date.now());
  } catch {
    return null;
  }
}

let state: SlipWaitState = { wait: load(), result: null, open: false };
const subs = new Set<() => void>();
function set(next: Partial<SlipWaitState>) {
  state = { ...state, ...next };
  try {
    if (state.wait) localStorage.setItem(KEY, JSON.stringify(state.wait));
    else localStorage.removeItem(KEY);
  } catch {
    /* เก็บไม่ได้ก็ยังใช้ได้ในรอบนี้ */
  }
  subs.forEach((f) => f());
}

export const slipWaitStore = {
  get: () => state,
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
  /** เพิ่งส่งสลิปแล้วธนาคารให้รอ → เปิดหน้าต่าง */
  begin(user: string, minutes: number) {
    const now = Date.now();
    set({ wait: { user, start: now, until: now + minutes * MIN + SLIP_SLACK_MS }, result: null, open: true });
  },
  /** เซิร์ฟเวอร์บอกว่ายังรออยู่ → ปรับเวลาตามรอบตรวจถัดไป */
  waiting(user: string, createdAt: string, retryAt: string) {
    const start = Date.parse(createdAt);
    const until = Date.parse(retryAt) + SLIP_SLACK_MS;
    const w = state.wait;
    if (!Number.isFinite(start) || !Number.isFinite(until)) return;
    if (w && w.user === user && Math.abs(w.until - until) < MIN) return;
    set({ wait: { user, start: w?.user === user ? w.start : start, until } });
  },
  /** ตรวจเสร็จ → เปิดหน้าต่างบอกผล (ยังจำไว้จนกว่าจะกดปิด เผื่อแอปโหลดใหม่ก่อนได้อ่าน) */
  finish(result: SlipResult) {
    set({ result, open: true });
  },
  show: () => set({ open: true }),
  close: () => set(state.result ? { open: false, wait: null, result: null } : { open: false }),
  /** เปลี่ยนบัญชีหรือไม่มีสลิปค้างแล้ว */
  clear: () => set({ wait: null, result: null, open: false }),
};
