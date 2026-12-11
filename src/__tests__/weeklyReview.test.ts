import { describe, expect, it } from 'vitest';
import { weeklyReview } from '../lib/weeklyReview';
import type { Habit, HabitLog } from '../lib/types';

const monday = '2026-12-07';
const daily: Habit = { id: 'day', name: 'เดิน', cue: '', miniVersion: '', order: 0, startDate: monday };
const weekly: Habit = { ...daily, id: 'week', weeklyTarget: 2, startDate: '2026-12-09' };
const log = (habitId: string, date: string, kind: HabitLog['kind']): HabitLog => ({ habitId, date, kind });

describe('ทบทวนรายสัปดาห์', () => {
  it('นับทำเต็มและทำสั้นเท่ากัน แยกวันนี้จากวันพลาด และไม่นับอนาคต', () => {
    const result = weeklyReview([daily], [
      log('day', '2026-12-07', 'full'),
      log('day', '2026-12-08', 'short'),
      log('day', '2026-12-12', 'full'),
    ], monday, '2026-12-11');
    expect(result.days).toHaveLength(7);
    expect(result.rows[0].cells.map(({ status }) => status)).toEqual([
      'done', 'done', 'skipped', 'skipped', 'not-yet', 'future', 'future',
    ]);
    expect(result.rows[0].cells.slice(0, 2).map(({ kind }) => kind)).toEqual(['full', 'short']);
    expect(result.score).toEqual({ pieces: 2, possible: 5 });
  });

  it('แสดงวันก่อนเริ่มและวันพักของรายสัปดาห์ พร้อมจำกัดคะแนนไม่ให้เกินเป้า', () => {
    const result = weeklyReview([weekly], [
      log('week', '2026-12-08', 'full'),
      log('week', '2026-12-10', 'short'),
      log('week', '2026-12-11', 'full'),
      log('week', '2026-12-13', 'full'),
    ], monday, '2026-12-14');
    expect(result.rows[0].cells.map(({ status }) => status)).toEqual([
      'before-start', 'before-start', 'rest', 'done', 'done', 'rest', 'done',
    ]);
    expect(result.rows[0].weekly).toMatchObject({ done: 3, target: 2, met: true });
    expect(result.score).toEqual({ pieces: 2, possible: 2 });
  });

  it('รวมเป้ารายวันกับรายสัปดาห์ และไม่นับนิสัยที่เริ่มหลังช่วงที่ดู', () => {
    const later = { ...daily, id: 'later', startDate: '2026-12-14' };
    const result = weeklyReview([daily, weekly, later], [
      log('day', monday, 'full'),
      log('week', '2026-12-11', 'short'),
    ], monday, '2026-12-15');
    expect(result.rows.map(({ habit }) => habit.id)).toEqual(['day', 'week']);
    expect(result.score).toEqual({ pieces: 2, possible: 9 });
  });

  it('สัปดาห์ที่ยังไม่มีนิสัยไม่แสดงคะแนน 0 จากเป้าที่ไม่มีอยู่', () => {
    const result = weeklyReview([daily], [], '2026-11-30', '2026-12-11');
    expect(result.rows).toEqual([]);
    expect(result.score).toEqual({ pieces: 0, possible: 0 });
  });
});
