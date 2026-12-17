import { describe, expect, it } from 'vitest';
import { cloudPurgeDate, codeEffect, codeEffectText } from '../lib/pro';

describe('cloudPurgeDate', () => {
  it('ลบวันที่ 31 หลังวันสุดท้ายที่ใช้ได้ (เก็บไว้ 30 วันเต็ม)', () => {
    expect(cloudPurgeDate('2027-01-07')).toBe('2027-02-07');
  });
  it('ข้ามปีได้', () => {
    expect(cloudPurgeDate('2026-12-31')).toBe('2027-01-31');
  });
});

describe('codeEffect (ผลของรหัสกับคนที่มี Pro อยู่)', () => {
  it('ไม่มี Pro: ได้ตามจำนวนวันของรหัส', () => {
    expect(codeEffect(0, 32)).toEqual({ kind: 'new', to: 32 });
    expect(codeEffect(0, 365)).toEqual({ kind: 'new', to: 365 });
  });
  it('รหัสทีมงาน 365 วัน: บวกต่อ', () => {
    expect(codeEffect(400, 365)).toEqual({ kind: 'add', from: 400, to: 765 });
  });
  it('รหัสทดลอง: วันเหลือน้อยกว่า → ขยับเป็นจำนวนวันของรหัส ไม่บวกต่อ', () => {
    expect(codeEffect(10, 32)).toEqual({ kind: 'raise', from: 10, to: 32 });
  });
  it('รหัสทดลอง: วันเหลือมากกว่าหรือเท่ากัน → ไม่เพิ่มวัน', () => {
    expect(codeEffect(400, 32)).toEqual({ kind: 'same', from: 400 });
    expect(codeEffect(32, 32)).toEqual({ kind: 'same', from: 32 });
  });
  it('มีข้อความภาษาไทยสำหรับคนที่มี Pro อยู่', () => {
    expect(codeEffectText(codeEffect(0, 32))).toBeNull();
    expect(codeEffectText(codeEffect(400, 32))).toContain('จะไม่เพิ่มวัน');
    expect(codeEffectText(codeEffect(10, 32))).toContain('จะขยับเป็น 32 วัน');
    expect(codeEffectText(codeEffect(400, 365))).toContain('รวมเป็น 765 วัน');
  });
});
