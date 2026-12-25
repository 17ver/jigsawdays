import { describe, expect, it } from 'vitest';
import { loginReminderKind } from '../lib/loginReminder';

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
});
