import { describe, expect, it } from 'vitest';
import { cloudPurgeDate } from '../lib/pro';

describe('cloudPurgeDate', () => {
  it('ลบวันที่ 31 หลังวันสุดท้ายที่ใช้ได้ (เก็บไว้ 30 วันเต็ม)', () => {
    expect(cloudPurgeDate('2027-01-07')).toBe('2027-02-07');
  });
  it('ข้ามปีได้', () => {
    expect(cloudPurgeDate('2026-12-31')).toBe('2027-01-31');
  });
});
