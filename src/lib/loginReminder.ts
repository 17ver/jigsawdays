// เตือนคนที่เคยสมัคร Pro ในเครื่องนี้ว่าอย่าลืมเข้าสู่ระบบ (หมอนัทขอ 2026-12-25)
// - 'dropped': เครื่องนี้เคยผูกบัญชีไว้ (มี syncUser) แต่ตอนนี้หลุดจากระบบ → ข้อมูลในเครื่องยังอยู่ แต่ไม่ซิงก์
// - 'signedOut': เคยใช้ Pro ในเครื่องนี้ (จำไว้ใน localStorage) แล้วออกจากระบบ → เข้าสู่ระบบเพื่อดึงข้อมูลกลับมา
// ปิด (×) ได้ ซ่อนไว้ HIDE_DAYS วัน ไม่ใช่ข้อความรบกวน; ส่งแจ้งเตือนนอกแอปไม่ได้ (แอปไม่มี push)

export const EVER_PRO_KEY = 'jigsawdays.everPro';
export const HIDE_KEY = 'jigsawdays.loginRemindHideUntil';
export const HIDE_DAYS = 3;

export type LoginReminder = 'dropped' | 'signedOut' | null;

export function loginReminderKind(s: {
  cloud: boolean;
  ready: boolean;
  signedIn: boolean;
  syncUser: boolean;
  everPro: boolean;
  hideUntil: number;
  now: number;
}): LoginReminder {
  if (!s.cloud || !s.ready || s.signedIn) return null;
  if (s.now < s.hideUntil) return null;
  if (s.syncUser) return 'dropped';
  if (s.everPro) return 'signedOut';
  return null;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function rememberEverPro() {
  try {
    localStorage.setItem(EVER_PRO_KEY, '1');
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
}

export const everPro = () => read(EVER_PRO_KEY) === '1';
export const hideUntil = () => Number(read(HIDE_KEY) ?? 0) || 0;

export function hideLoginReminder(now = Date.now()) {
  try {
    localStorage.setItem(HIDE_KEY, String(now + HIDE_DAYS * 86_400_000));
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
}
