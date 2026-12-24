import { describe, expect, it } from 'vitest';
import { journeyStart } from '../lib/journey';

describe('journeyStart (เริ่มต้นจริงจังเมื่อไหร่)', () => {
  it('ยังไม่เคยติ๊ก หรือมีแต่ข้าม = null', () => {
    expect(journeyStart([], '2026-12-24')).toBeNull();
    expect(journeyStart([{ date: '2026-12-20', kind: 'skipped' }], '2026-12-24')).toBeNull();
  });

  it('ใช้วันแรกที่ติ๊กทำ ไม่สนลำดับ และนับชิ้นทั้งหมด (แบบสั้นนับเท่ากัน)', () => {
    const r = journeyStart([
      { date: '2026-12-22', kind: 'full' },
      { date: '2026-12-10', kind: 'short' },
      { date: '2026-12-05', kind: 'skipped' },
      { date: '2026-12-22', kind: 'full' },
    ], '2026-12-24');
    expect(r).toEqual({ start: '2026-12-10', daysAgo: 14, pieces: 3 });
  });

  it('เริ่มวันนี้ = ผ่านมา 0 วัน; ข้ามเดือนข้ามปีถูก', () => {
    expect(journeyStart([{ date: '2026-12-24', kind: 'full' }], '2026-12-24')?.daysAgo).toBe(0);
    expect(journeyStart([{ date: '2026-12-31', kind: 'full' }], '2027-01-02')?.daysAgo).toBe(2);
  });

  it('ไม่นับวันอนาคต (เช่น นาฬิกาเครื่องเพี้ยน)', () => {
    expect(journeyStart([{ date: '2026-12-30', kind: 'full' }], '2026-12-24')).toBeNull();
  });
});
