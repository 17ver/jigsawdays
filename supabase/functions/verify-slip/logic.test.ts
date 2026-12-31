import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { interpretSlipOk, matchReceiver, pendingMinutes, RECEIVER, slipTime } from './logic.ts';

const to = (value: string, receivingBank = '014') => ({ receivingBank, receiver: { account: { type: 'BANKAC', value } } });
const rules = { plans: [{ amount: 299, days: 365 }], receiver: RECEIVER, maxAgeDays: 3, now: new Date('2026-12-15T10:00:00Z') };
const good = { transRef: '0123ABC', transDate: '20261215', transTime: '15:30:00', amount: 299, ...to('xxx-x-x2571-x') };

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


describe('บัญชีผู้รับ', () => {
  const m = (v: string, bank?: string) => matchReceiver(to(v, bank), RECEIVER);
  it('เลขที่เห็นตรงตำแหน่งกับบัญชีเรา', () => {
    for (const v of ['xxx-x-x2571-x', 'XXX-X-02571-5', '068-4-02571-5', 'xxxxxx5715', '******5715', 'x5715']) {
      expect(m(v), v).toBe('match');
    }
  });
  it('บัญชีอื่นหรือธนาคารอื่น = ไม่ตรง', () => {
    expect(m('xxx-x-x3109-x')).toBe('mismatch');
    expect(m('xxx-x-2571x-x')).toBe('mismatch'); // เลขเดียวกันแต่ผิดตำแหน่ง
    expect(m('x9999')).toBe('mismatch');
    expect(m('xxx-x-x2571-x', '004')).toBe('mismatch');
  });
  it('เลขไม่พอให้เทียบ = unknown', () => {
    for (const v of ['', 'xxx-x-xxxxx-x', 'xxx-x-xxx71-5', 'ACME']) expect(m(v), v).toBe('unknown');
    expect(matchReceiver({}, RECEIVER)).toBe('unknown');
  });
  it('ตรวจทั้งตอนตอบสำเร็จและตอบสลิปซ้ำ', () => {
    const other = { ...good, ...to('xxx-x-x3109-x') };
    const blank = { ...good, receiver: undefined };
    for (const head of [{ success: true }, { success: false, code: 1012 }]) {
      expect(interpretSlipOk({ ...head, data: other }, rules)).toMatchObject({ reason: 'receiver' });
      expect(interpretSlipOk({ ...head, data: blank }, rules)).toMatchObject({ reason: 'config' });
    }
  });
  it('ตรงกับบัญชีที่แสดงในแอป', () => {
    const shown = /number: '([\d-]+)'/.exec(readFileSync('src/config.ts', 'utf8'))?.[1];
    expect(shown?.replace(/-/g, '')).toBe(RECEIVER.account);
  });
});

describe('วันเวลาโอน', () => {
  it('ไม่มีวันที่ หรืออยู่ในอนาคต = ไม่ผ่านอัตโนมัติ', () => {
    expect(interpretSlipOk({ success: true, data: { ...good, transDate: undefined } }, rules)).toMatchObject({ reason: 'config' });
    expect(interpretSlipOk({ success: true, data: { ...good, transDate: '20261216' } }, rules)).toMatchObject({ reason: 'config' });
  });
  it('นาฬิกาต่างกันไม่กี่นาทียังผ่าน', () => {
    expect(interpretSlipOk({ success: true, data: { ...good, transTime: '17:05:00' } }, rules)).toMatchObject({ kind: 'ok' });
  });
});

describe('pendingMinutes', () => {
  it('อ่านนาทีจากข้อความ SlipOK', () => {
    expect(pendingMinutes('เนื่องจากเป็นสลิปจากธนาคารกรุงเทพ กรุณารอการตรวจสอบสลิปหลังการโอนประมาณ 8 นาที')).toBe(8);
    expect(pendingMinutes(undefined)).toBe(5);
    expect(pendingMinutes('รอ 99 นาที')).toBe(15);
  });
});
