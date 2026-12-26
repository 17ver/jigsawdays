import { describe, expect, it } from 'vitest';
import { interpretSlipOk, pendingMinutes, slipTime } from './logic.ts';

const rules = { plans: [{ amount: 299, days: 365 }], maxAgeDays: 3, now: new Date('2026-12-15T10:00:00Z') };
const good = { transRef: '0123ABC', transDate: '20261215', transTime: '15:30:00', amount: 299 };

describe('slipTime', () => {
  it('อ่าน transDate + transTime เป็นเวลาไทย', () => {
    expect(slipTime(good)).toBe('2026-12-15T08:30:00.000Z');
  });
  it('ใช้ transTimestamp ถ้ามี', () => {
    expect(slipTime({ transTimestamp: '2026-12-14T03:15:07.000Z' })).toBe('2026-12-14T03:15:07.000Z');
  });
  it('ไม่มีวันที่ = null', () => {
    expect(slipTime({})).toBeNull();
  });
});

describe('interpretSlipOk', () => {
  it('สลิปถูกต้อง', () => {
    expect(interpretSlipOk({ success: true, data: good }, rules)).toEqual({
      kind: 'ok',
      transRef: '0123ABC',
      amount: 299,
      days: 365,
      transAt: '2026-12-15T08:30:00.000Z',
      duplicate: false,
    });
  });
  it('ยอดไม่ใช่ 299 พอดี = ไม่ผ่าน แม้ SlipOK ตอบสำเร็จ', () => {
    expect(interpretSlipOk({ success: true, data: { ...good, amount: 300 } }, rules)).toMatchObject({ reason: 'amount' });
    expect(interpretSlipOk({ success: true, data: { ...good, amount: '299.00' } }, rules)).toMatchObject({ kind: 'ok' });
  });
  it('แผนทดลองหลังบ้าน 30 บาท = 30 วัน (เมื่อเปิดไว้)', () => {
    const withTest = { ...rules, plans: [...rules.plans, { amount: 30, days: 30 }] };
    expect(interpretSlipOk({ success: true, data: { ...good, amount: 30 } }, withTest)).toMatchObject({ kind: 'ok', days: 30 });
    expect(interpretSlipOk({ success: true, data: { ...good, amount: 30 } }, rules)).toMatchObject({ reason: 'amount' });
  });
  it('สลิปเก่าเกิน 3 วัน = ไม่ผ่าน', () => {
    expect(interpretSlipOk({ success: true, data: { ...good, transDate: '20261211' } }, rules)).toMatchObject({
      reason: 'too_old',
    });
  });
  it('ไม่มีเลขอ้างอิง = ไม่ใช่สลิป', () => {
    expect(interpretSlipOk({ success: true, data: { amount: 299 } }, rules)).toMatchObject({ reason: 'not_slip' });
  });
  it('1012 สลิปซ้ำ: ส่งต่อให้ฐานข้อมูลตัดสิน (คนเดิมกดซ้ำได้)', () => {
    expect(interpretSlipOk({ success: false, code: 1012, data: good }, rules)).toMatchObject({
      kind: 'ok',
      duplicate: true,
    });
  });
  it('รหัสผิดพลาดอื่น ๆ', () => {
    expect(interpretSlipOk({ code: 1013 }, rules)).toMatchObject({ reason: 'amount' });
    expect(interpretSlipOk({ code: 1014 }, rules)).toMatchObject({ reason: 'receiver' });
    expect(interpretSlipOk({ code: 1010, message: 'รอ 5 นาที' }, rules)).toMatchObject({ reason: 'pending' });
    expect(interpretSlipOk({ code: 1007 }, rules)).toMatchObject({ reason: 'not_slip' });
    expect(interpretSlipOk({ code: 1004 }, rules)).toMatchObject({ reason: 'config' });
    expect(interpretSlipOk(null, rules)).toMatchObject({ reason: 'config' });
  });
});


describe('pendingMinutes', () => {
  it('อ่านนาทีจากข้อความ SlipOK', () => {
    expect(pendingMinutes('เนื่องจากเป็นสลิปจากธนาคารกรุงเทพ กรุณารอการตรวจสอบสลิปหลังการโอนประมาณ 8 นาที')).toBe(8);
    expect(pendingMinutes(undefined)).toBe(5);
    expect(pendingMinutes('รอ 99 นาที')).toBe(15);
  });
});
