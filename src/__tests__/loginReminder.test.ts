import { describe, expect, it } from 'vitest';
import { HIDE_DAYS_LAPSED, HIDE_KEY, hideLoginReminder, loginReminderKind } from '../lib/loginReminder';

const base = { cloud: true, ready: true, signedIn: false, syncUser: false, everPro: false, hideUntil: 0, now: 1_000 };

describe('เตือนให้เข้าสู่ระบบ เฉพาะเครื่องที่เคยใช้ Pro', () => {
  it('เคยผูกบัญชีในเครื่องนี้แต่หลุดจากระบบ → dropped', () => {
    expect(loginReminderKind({ ...base, syncUser: true })).toBe('dropped');
  });
  it('เคยใช้ Pro แล้วออกจากระบบ (ข้อมูลในเครื่องถูกล้าง) → signedOut', () => {
    expect(loginReminderKind({ ...base, everPro: true })).toBe('signedOut');
  });
  it('ไม่เคยใช้ Pro ในเครื่องนี้ → ไม่เตือน', () => {
    expect(loginReminderKind(base)).toBeNull();
  });
  it('เข้าสู่ระบบอยู่ / ยังโหลดสถานะไม่เสร็จ / ปิดระบบคลาวด์ → ไม่เตือน', () => {
    expect(loginReminderKind({ ...base, syncUser: true, signedIn: true })).toBeNull();
    expect(loginReminderKind({ ...base, syncUser: true, ready: false })).toBeNull();
    expect(loginReminderKind({ ...base, syncUser: true, cloud: false })).toBeNull();
  });
  it('กดปิดไว้ → ซ่อนจนครบเวลา แล้วขึ้นใหม่', () => {
    expect(loginReminderKind({ ...base, everPro: true, hideUntil: 5_000 })).toBeNull();
    expect(loginReminderKind({ ...base, everPro: true, hideUntil: 5_000, now: 6_000 })).toBe('signedOut');
  });
  it('Pro หมดอายุแล้ว → lapsed; หมดเกิน 30 วัน (คลาวด์ถูกลบแล้ว) → lapsedOld', () => {
    const t = '2026-12-25';
    expect(loginReminderKind({ ...base, everPro: true, proUntil: '2026-12-20', today: t })).toBe('lapsed');
    expect(loginReminderKind({ ...base, syncUser: true, proUntil: '2026-11-25', today: t })).toBe('lapsed');
    expect(loginReminderKind({ ...base, everPro: true, proUntil: '2026-11-24', today: t })).toBe('lapsedOld');
    // ยังไม่หมดอายุ หรือไม่รู้วันหมดอายุ (ค่าเก่า '1') → ข้อความเดิม
    expect(loginReminderKind({ ...base, everPro: true, proUntil: '2026-12-25', today: t })).toBe('signedOut');
    expect(loginReminderKind({ ...base, everPro: true, proUntil: null, today: t })).toBe('signedOut');
  });
  it('กดปิด → ซ่อน 30 วัน', () => {
    const store = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;
    hideLoginReminder('lapsed', 0);
    expect(Number(store.get(HIDE_KEY))).toBe(HIDE_DAYS_LAPSED * 86_400_000);
  });
  it('กดปิดครบ 2 ครั้งแล้วไม่ขึ้นอีก และขึ้นไม่เกินวันละครั้ง', () => {
    expect(loginReminderKind({ ...base, everPro: true, dismissed: 1 })).toBe('signedOut');
    expect(loginReminderKind({ ...base, everPro: true, dismissed: 2 })).toBeNull();
    expect(loginReminderKind({ ...base, everPro: true, shownEarlierToday: true })).toBeNull();
  });
});
