import { describe, expect, it } from 'vitest';
import { ago, bangkokDay, monthsSince, slipReason, toCsv } from '../lib/adminFormat';

describe('หน้าแอดมิน: รูปแบบข้อมูล', () => {
  it('CSV: ใส่ BOM, ครอบเครื่องหมายคำพูด, กันช่องที่เป็นสูตร', () => {
    expect(toCsv([['ชื่อ', 'บาท'], ['=1+1', 299], ['ก,"ข"', -5], [' @x', null]])).toBe(
      '\uFEFFชื่อ,บาท\r\n\'=1+1,299\r\n"ก,""ข""",-5\r\n\' @x,\r\n',
    );
  });
  it('เดือน: ข้ามปีได้ และตัดเดือนตามเวลาไทย', () => {
    expect(monthsSince('2026-11', new Date('2027-01-31T17:00:00Z'))).toEqual(['2027-02', '2027-01', '2026-12', '2026-11']);
    expect(monthsSince('2026-12', new Date('2026-12-31T16:59:59Z'))).toEqual(['2026-12']);
    expect(bangkokDay('2026-12-31T17:00:00Z')).toBe('2027-01-01');
  });
  it('ใช้ล่าสุด: นับวันตามเวลาไทย', () => {
    const now = new Date('2026-12-31T18:00:00Z');
    expect(ago('2026-12-31T16:00:00Z', now)).toBe('ใช้ล่าสุดเมื่อวาน');
    expect(ago('2026-12-31T17:30:00Z', now)).toBe('ใช้ล่าสุดวันนี้');
    expect(ago(null, now)).toBe('ยังไม่เคยซิงก์');
  });
  it('เหตุผลสลิป: รหัสที่ไม่รู้จักยังแสดงได้', () => {
    expect(slipReason('amount')).toBe('ยอดโอนไม่ตรง');
    expect(slipReason('xyz')).toContain('xyz');
  });
});
