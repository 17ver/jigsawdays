// เตือนคนที่เคยสมัคร Pro ในเครื่องนี้ว่าอย่าลืมเข้าสู่ระบบ (หมอนัทขอ 2026-12-25)
// - 'dropped': เครื่องนี้เคยผูกบัญชีไว้ (มี syncUser) แต่ตอนนี้หลุดจากระบบ → ข้อมูลในเครื่องยังอยู่ แต่ไม่ซิงก์
// - 'signedOut': เคยใช้ Pro ในเครื่องนี้ (จำไว้ใน localStorage) แล้วออกจากระบบ → เข้าสู่ระบบเพื่อดึงข้อมูลกลับมา
// - 'lapsed': Pro หมดอายุแล้ว (หมอนัท 2026-12-25) → บอกให้ต่ออายุแล้วเข้าสู่ระบบ เพราะเข้าสู่ระบบอย่างเดียวไม่ซิงก์
//   'lapsedOld': หมดอายุเกิน CLOUD_KEEP_DAYS วัน ข้อมูลบนคลาวด์ถูกลบแล้ว → ไม่พูดว่า "ดึงกลับมา"
// ปิด (×) ได้ ซ่อนไว้ HIDE_DAYS วัน ไม่ใช่ข้อความรบกวน; ส่งแจ้งเตือนนอกแอปไม่ได้ (แอปไม่มี push)
// EVER_PRO_KEY เก็บวันหมดอายุ Pro ล่าสุดที่อ่านได้ (YYYY-MM-DD) จำไว้ทั้งตอนยังใช้ได้และหมดอายุแล้ว
// ค่า '1' = รุ่นแรก (#128) จำไว้ตอนยังใช้ Pro อยู่ ไม่รู้วันหมดอายุ
import { addDays } from './dates';

export const EVER_PRO_KEY = 'jigsawdays.everPro';
export const HIDE_KEY = 'jigsawdays.loginRemindHideUntil';
export const HIDE_DAYS = 30;
/** Pro หมดอายุแล้ว = แค่บอกไว้เบา ๆ ใช้แอปต่อได้ตามปกติ ไม่บังคับเข้าสู่ระบบ (หมอนัท 2026-12-25) (หมอนัทให้น้อยลง: ซ่อน 30 วันเท่ากันทั้งสองแบบ) */
export const HIDE_DAYS_LAPSED = 30;
/** ไม่ให้รำคาญ (หมอนัท 2026-12-25): กดปิดครบ MAX_DISMISS ครั้งแล้วไม่ขึ้นอีก (ยังมีลิงก์ "เข้าสู่ระบบ" เล็ก ๆ) และขึ้นไม่เกินวันละครั้ง */
export const MAX_DISMISS = 2;
export const DISMISS_COUNT_KEY = 'jigsawdays.loginRemindDismissed';
export const SHOWN_ON_KEY = 'jigsawdays.loginRemindShownOn';
/** เก็บข้อมูลบนคลาวด์ไว้หลังหมดอายุกี่วัน (ตรงกับ migration 007) */
export const CLOUD_KEEP_DAYS = 30;

export type LoginReminder = 'dropped' | 'signedOut' | 'lapsed' | 'lapsedOld' | null;

export function loginReminderKind(s: {
  cloud: boolean;
  ready: boolean;
  signedIn: boolean;
  syncUser: boolean;
  everPro: boolean;
  /** วันหมดอายุ Pro ล่าสุดที่จำไว้ (ถ้ารู้) */
  proUntil?: string | null;
  /** วันนี้ตามเวลาไทย YYYY-MM-DD */
  today?: string;
  hideUntil: number;
  now: number;
  /** กดปิดไปแล้วกี่ครั้ง */
  dismissed?: number;
  /** ขึ้นไปแล้ววันนี้ตอนเปิดแอปรอบก่อน (รอบนี้ไม่ต้องขึ้นอีก) */
  shownEarlierToday?: boolean;
}): LoginReminder {
  if (!s.cloud || !s.ready || s.signedIn) return null;
  if (s.now < s.hideUntil) return null;
  if ((s.dismissed ?? 0) >= MAX_DISMISS || s.shownEarlierToday) return null;
  if (!s.syncUser && !s.everPro) return null;
  if (s.proUntil && s.today && s.proUntil < s.today) {
    return addDays(s.proUntil, CLOUD_KEEP_DAYS) < s.today ? 'lapsedOld' : 'lapsed';
  }
  return s.syncUser ? 'dropped' : 'signedOut';
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** จำว่าเครื่องนี้เคยมี Pro พร้อมวันหมดอายุล่าสุด (เรียกทุกครั้งที่อ่านโปรไฟล์ได้และมีวันหมดอายุ) */
export function rememberEverPro(until: string) {
  try {
    localStorage.setItem(EVER_PRO_KEY, until);
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
}

export const everPro = () => !!read(EVER_PRO_KEY);
/** วันหมดอายุ Pro ล่าสุดที่จำไว้ หรือ null ถ้าไม่รู้ */
export function rememberedProUntil(): string | null {
  const v = read(EVER_PRO_KEY);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
export const hideUntil = () => Number(read(HIDE_KEY) ?? 0) || 0;

export function hideLoginReminder(kind: LoginReminder = null, now = Date.now()) {
  const days = kind === 'lapsed' || kind === 'lapsedOld' ? HIDE_DAYS_LAPSED : HIDE_DAYS;
  try {
    localStorage.setItem(DISMISS_COUNT_KEY, String(dismissCount() + 1));
    localStorage.setItem(HIDE_KEY, String(now + days * 86_400_000));
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
}

export const dismissCount = () => Number(read(DISMISS_COUNT_KEY) ?? 0) || 0;

// ขึ้นไม่เกินวันละครั้ง: วันไหนขึ้นแล้ว เปิดแอปรอบหลังในวันเดียวกันจะไม่ขึ้นอีก (รอบที่ขึ้นอยู่ก็ยังเห็นต่อ)
let shownThisLoad = false;
export function shownEarlierToday(today: string): boolean {
  return !shownThisLoad && read(SHOWN_ON_KEY) === today;
}
export function markLoginReminderShown(today: string) {
  shownThisLoad = true;
  try {
    localStorage.setItem(SHOWN_ON_KEY, today);
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
}
