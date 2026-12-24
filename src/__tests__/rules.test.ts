import { describe, expect, it } from 'vitest';
import { addDays, todayISO, weekStartOf, weekDays } from '../lib/dates';
import {
  dayStatus,
  denominatorFor,
  habitsAtRiskOfMissingTwice,
  piecesFor,
  toggle,
  totalPieces,
  weeklyScore,
} from '../lib/rules';
import type { Habit, HabitLog } from '../lib/types';

const habit = (id: string, startDate: string, extra: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  cue: '',
  miniVersion: '',
  startDate,
  order: 0,
  ...extra,
});

// สัปดาห์ จ 2026-12-07 – อา 2026-12-13
const MON = '2026-12-07';
const WED = '2026-12-09';
const THU = '2026-12-10';
const SUN = '2026-12-13';

describe('วันที่ (Asia/Bangkok, สัปดาห์เริ่มวันจันทร์)', () => {
  it('ใช้วันตามเวลาไทย ไม่ใช่ UTC', () => {
    // 2026-12-09 18:30 UTC = 2026-12-10 01:30 เวลาไทย
    expect(todayISO(new Date('2026-12-09T18:30:00Z'))).toBe('2026-12-10');
    expect(todayISO(new Date('2026-12-09T16:59:00Z'))).toBe('2026-12-09');
  });
  it('สัปดาห์เริ่มวันจันทร์ จบวันอาทิตย์', () => {
    expect(weekStartOf(THU)).toBe(MON);
    expect(weekStartOf(SUN)).toBe(MON);
    expect(weekStartOf(MON)).toBe(MON);
    expect(weekDays(MON)[6]).toBe(SUN);
  });
  it('บวกวันข้ามเดือน/ปีได้', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('ชิ้นจิ๊กซอว์', () => {
  it('ทำแบบเต็มกับแบบ 2 นาทีได้ 1 ชิ้นเท่ากัน', () => {
    expect(piecesFor({ habitId: 'a', date: THU, kind: 'full' })).toBe(1);
    expect(piecesFor({ habitId: 'a', date: THU, kind: 'short' })).toBe(1);
    expect(piecesFor({ habitId: 'a', date: THU, kind: 'skipped' })).toBe(0);
    expect(piecesFor(undefined)).toBe(0);
  });
});

describe('กดติ๊ก / undo', () => {
  it('กดครั้งแรกบันทึกชนิดที่กด', () => {
    expect(toggle(undefined, 'full')).toEqual({ action: 'put', kind: 'full' });
    expect(toggle(undefined, 'short')).toEqual({ action: 'put', kind: 'short' });
  });
  it('กดชนิดเดิมซ้ำ = ยกเลิก', () => {
    expect(toggle({ habitId: 'a', date: THU, kind: 'full' }, 'full')).toEqual({ action: 'delete' });
    expect(toggle({ habitId: 'a', date: THU, kind: 'short' }, 'short')).toEqual({ action: 'delete' });
  });
  it('กดอีกชนิด = เปลี่ยนชนิด ยังได้ 1 ชิ้น', () => {
    expect(toggle({ habitId: 'a', date: THU, kind: 'full' }, 'short')).toEqual({ action: 'put', kind: 'short' });
  });
  it('เคยข้ามไว้ แล้วกดทำ = บันทึกว่าทำ', () => {
    expect(toggle({ habitId: 'a', date: THU, kind: 'skipped' }, 'full')).toEqual({ action: 'put', kind: 'full' });
  });
});

describe('สถานะรายวัน', () => {
  const h = habit('a', WED);
  it('ก่อนวันเริ่ม = before-start', () => {
    expect(dayStatus(h, MON, THU, undefined)).toBe('before-start');
    // แม้จะมี log ก่อนวันเริ่ม ก็ยังเป็น before-start
    expect(dayStatus(h, MON, THU, { habitId: 'a', date: MON, kind: 'full' })).toBe('before-start');
  });
  it('วันนี้ที่ยังไม่ทำ = not-yet (ไม่ใช่ข้าม)', () => {
    expect(dayStatus(h, THU, THU, undefined)).toBe('not-yet');
  });
  it('วันอนาคต = not-yet', () => {
    expect(dayStatus(h, SUN, THU, undefined)).toBe('not-yet');
  });
  it('วันที่ผ่านมาแล้วไม่ได้ทำ = skipped', () => {
    expect(dayStatus(h, WED, THU, undefined)).toBe('skipped');
  });
  it('ทำแล้ว (เต็มหรือสั้น) = done', () => {
    expect(dayStatus(h, WED, THU, { habitId: 'a', date: WED, kind: 'short' })).toBe('done');
    expect(dayStatus(h, THU, THU, { habitId: 'a', date: THU, kind: 'full' })).toBe('done');
  });
  it('วันนี้กดข้ามเอง = skipped', () => {
    expect(dayStatus(h, THU, THU, { habitId: 'a', date: THU, kind: 'skipped' })).toBe('skipped');
  });
});

describe('ตัวหารและคะแนนรายสัปดาห์', () => {
  it('ไม่นับวันก่อนเริ่ม และไม่นับวันอนาคต', () => {
    // เริ่มพุธ วันนี้พฤหัส → นับพุธ, พฤหัส = 2 วัน
    expect(denominatorFor(habit('a', WED), MON, SUN, THU)).toBe(2);
    // เริ่มก่อนสัปดาห์นี้ → นับ จ–พฤ = 4
    expect(denominatorFor(habit('a', '2026-11-01'), MON, SUN, THU)).toBe(4);
    // เริ่มหลังวันนี้ → 0
    expect(denominatorFor(habit('a', SUN), MON, SUN, THU)).toBe(0);
  });

  it('คะแนน: แบบสั้น/เต็มนับเท่ากัน, ข้ามไม่ได้ชิ้น, วันนี้ยังไม่ทำยังอยู่ในตัวหาร', () => {
    const habits = [habit('a', MON), habit('b', WED)];
    const logs: HabitLog[] = [
      { habitId: 'a', date: MON, kind: 'full' },
      { habitId: 'a', date: '2026-12-08', kind: 'short' },
      { habitId: 'a', date: WED, kind: 'skipped' },
      { habitId: 'b', date: WED, kind: 'short' },
      { habitId: 'b', date: '2026-12-06', kind: 'full' }, // สัปดาห์ก่อน ไม่นับ
      { habitId: 'a', date: SUN, kind: 'full' }, // อนาคต ไม่นับ
    ];
    // a: จ–พฤ = 4 วัน, b: พ–พฤ = 2 วัน
    expect(weeklyScore(habits, logs, MON, THU)).toEqual({ pieces: 3, possible: 6 });
  });

  it('ข้ามสัปดาห์: สัปดาห์ที่แล้วนับครบ 7 วัน (ตั้งแต่วันเริ่ม)', () => {
    const habits = [habit('a', '2026-12-03')]; // เริ่มพฤหัสสัปดาห์ก่อน
    const logs: HabitLog[] = [
      { habitId: 'a', date: '2026-12-03', kind: 'full' },
      { habitId: 'a', date: '2026-12-06', kind: 'short' },
      { habitId: 'a', date: MON, kind: 'full' },
    ];
    const lastWeek = weekStartOf('2026-12-03');
    expect(lastWeek).toBe('2026-11-30');
    // พฤ–อา = 4 วัน
    expect(weeklyScore(habits, logs, lastWeek, THU)).toEqual({ pieces: 2, possible: 4 });
    // สัปดาห์นี้ จ–พฤ = 4 วัน
    expect(weeklyScore(habits, logs, MON, THU)).toEqual({ pieces: 1, possible: 4 });
  });

  it('สัปดาห์อนาคตทั้งหมด = 0 จาก 0', () => {
    expect(weeklyScore([habit('a', MON)], [], '2026-12-14', THU)).toEqual({ pieces: 0, possible: 0 });
  });

  it('รวมชิ้นทั้งหมด', () => {
    expect(
      totalPieces([
        { habitId: 'a', date: MON, kind: 'full' },
        { habitId: 'b', date: MON, kind: 'short' },
        { habitId: 'c', date: MON, kind: 'skipped' },
      ]),
    ).toBe(2);
  });
});

describe('never miss twice', () => {
  it('เตือนนิสัยที่เมื่อวานพลาดและวันนี้ยังไม่ทำ', () => {
    const habits = [habit('a', MON), habit('b', MON), habit('c', THU)];
    const logs: HabitLog[] = [
      { habitId: 'b', date: WED, kind: 'full' },
      { habitId: 'a', date: THU, kind: 'short' },
    ];
    // a: เมื่อวานพลาด แต่วันนี้ทำแล้ว → ไม่เตือน; b: เมื่อวานทำ → ไม่เตือน; c: เพิ่งเริ่มวันนี้ → ไม่เตือน
    expect(habitsAtRiskOfMissingTwice(habits, logs, THU).map((h) => h.id)).toEqual([]);
    expect(habitsAtRiskOfMissingTwice(habits, [], THU).map((h) => h.id)).toEqual(['a', 'b']);
  });
});

import { dailyPuzzle, MAX_HABITS, puzzleLayout } from '../lib/rules';

describe('จิ๊กซอว์ 1–10 ชิ้น', () => {
  const T = '2026-12-10';
  const hs = (n: number) => Array.from({ length: n }, (_, i) => habit(`h${i}`, '2026-12-01', { order: i }));

  it('ภาพสมบูรณ์ทุกจำนวน 1–10 ชิ้น: ผลรวมชิ้นทุกแถว = จำนวนนิสัย', () => {
    for (let n = 1; n <= 10; n++) expect(puzzleLayout(n).reduce((a, b) => a + b, 0)).toBe(n);
    expect(puzzleLayout(2)).toEqual([2]);
    expect(puzzleLayout(6)).toEqual([3, 3]);
    expect(puzzleLayout(0)).toEqual([1]);
    expect(puzzleLayout(10)).toEqual([3, 4, 3]);
    expect(MAX_HABITS).toBe(10);
  });

  it('ไม่มีช่องว่าง: ชิ้นเท่าจำนวนนิสัย', () => {
    const p = dailyPuzzle(hs(5), [{ habitId: 'h0', date: T, kind: 'short' }], T, T);
    expect(p.layout).toEqual([2, 3]);
    expect(p.slots).toEqual(['done', 'todo', 'todo', 'todo', 'todo']);
    expect(p.done).toBe(1);
    expect(p.total).toBe(5);
  });

  it('ทำครบทุกนิสัย = ภาพครบ', () => {
    const logs = hs(3).map((h) => ({ habitId: h.id, date: T, kind: 'full' as const }));
    const p = dailyPuzzle(hs(3), logs, T, T);
    expect(p.done).toBe(p.total);
    expect(p.slots).toEqual(['done', 'done', 'done']);
  });

  it('ยังไม่มีนิสัยทุกวัน = ช่องว่าง 1 ช่อง ไม่นับ', () => {
    expect(dailyPuzzle([], [], T, T)).toMatchObject({ slots: ['spare'], total: 0 });
  });

  it('ใช้ได้แค่ 10 นิสัยแรก', () => {
    expect(dailyPuzzle(hs(12), [], T, T).total).toBe(10);
  });
});

import { goldPieces, isWeekly, weekProgress, weeklyHabitsNeedingToday, weeklyStrip } from '../lib/rules';

describe('นิสัยรายสัปดาห์ (เช่น ออกกำลังกาย 3 วัน/สัปดาห์)', () => {
  // สัปดาห์ จ 07 – อา 13 ธ.ค. 2026
  const ex = habit('ex', '2026-11-30', { weeklyTarget: 3 });
  const water = habit('water', '2026-11-30');
  const done = (habitId: string, date: string, kind: 'full' | 'short' = 'full'): HabitLog => ({ habitId, date, kind });

  it('เป้า 1–6 = รายสัปดาห์, ไม่มีเป้า/7 = ทุกวัน', () => {
    expect(isWeekly(ex)).toBe(true);
    expect(isWeekly(water)).toBe(false);
    expect(isWeekly({ weeklyTarget: 7 })).toBe(false);
    expect(isWeekly({ weeklyTarget: 0 })).toBe(false);
  });

  it('วันที่ไม่ได้ทำ = วันพัก ไม่ใช่ข้าม', () => {
    expect(dayStatus(ex, MON, THU, undefined)).toBe('rest');
    expect(dayStatus(water, MON, THU, undefined)).toBe('skipped');
    expect(dayStatus(ex, THU, THU, undefined)).toBe('not-yet');
    expect(dayStatus(ex, WED, THU, done('ex', WED))).toBe('done');
  });

  it('ภาพวันนี้มีแค่นิสัยทุกวัน นิสัยรายสัปดาห์แยกไปภาพของสัปดาห์', () => {
    const p = dailyPuzzle([water, ex], [done('water', THU), done('ex', THU)], THU, THU);
    expect(p.layout).toEqual([1]);
    expect(p.slots).toEqual(['done']);
    expect(p.done).toBe(1);
    expect(p.total).toBe(1);
    expect(dailyPuzzle([ex], [], THU, THU).total).toBe(0);
  });

  it('ภาพของสัปดาห์: ชิ้นเท่าเป้า ทำ 1 วันต่อ 1 ชิ้น', () => {
    expect(weeklyStrip(ex, [done('ex', MON)], MON, THU).slots).toEqual(['done', 'todo', 'todo']);
    expect(weeklyStrip(ex, [], MON, THU).slots).toEqual(['todo', 'todo', 'todo']);
  });

  it('ครบเป้าของสัปดาห์ = ทุกชิ้นเป็นชิ้นทอง ทำเกินไม่เพิ่มชิ้น', () => {
    const logs = [MON, '2026-12-08', WED, THU].map((d) => done('ex', d));
    const s = weeklyStrip(ex, logs, MON, THU);
    expect(s.slots).toEqual(['gold', 'gold', 'gold']);
    expect(s.progress.met).toBe(true);
  });

  it('ความคืบหน้ารายสัปดาห์ นับวันละ 1 ครั้ง ไม่นับอนาคต', () => {
    const logs = [done('ex', MON), done('ex', WED, 'short'), { habitId: 'ex', date: '2026-12-08', kind: 'skipped' as const }];
    expect(weekProgress(ex, logs, MON, THU)).toEqual({ done: 2, target: 3, met: false, daysLeft: 4 });
    expect(weekProgress(ex, [...logs, done('ex', THU)], MON, THU)).toMatchObject({ done: 3, met: true, daysLeft: 3 });
  });

  it('เริ่มกลางสัปดาห์: เป้าไม่เกินจำนวนวันที่เหลือ', () => {
    const late = habit('late', '2026-12-12', { weeklyTarget: 3 }); // เริ่มวันเสาร์ เหลือ 2 วัน
    expect(weekProgress(late, [], MON, '2026-12-12').target).toBe(2);
  });

  it('คะแนนรายสัปดาห์: ตัวหารเป็นเป้า ทำเกินไม่เกิน 100%', () => {
    const logs = [MON, '2026-12-08', WED, THU].map((d) => done('ex', d));
    expect(weeklyScore([ex], logs, MON, THU)).toEqual({ pieces: 3, possible: 3 });
    expect(weeklyScore([ex], [done('ex', MON)], MON, THU)).toEqual({ pieces: 1, possible: 3 });
  });

  it('นับชิ้นทองสะสม สัปดาห์ละ 1 ชิ้นต่อนิสัย', () => {
    const logs = [
      // สัปดาห์ 30 พ.ย. ครบ 3
      ...['2026-11-30', '2026-12-02', '2026-12-04'].map((d) => done('ex', d)),
      // สัปดาห์นี้ ทำ 4 วัน ก็ยังได้ 1 ชิ้น
      ...[MON, '2026-12-08', WED, THU].map((d) => done('ex', d)),
      done('water', THU),
    ];
    expect(goldPieces([ex, water], logs, THU)).toBe(2);
    expect(goldPieces([ex], logs.slice(0, 2), THU)).toBe(0);
  });

  it('ไม่เตือน never miss twice แต่ชวนเมื่อต้องทำทุกวันที่เหลือ', () => {
    expect(habitsAtRiskOfMissingTwice([ex], [], THU)).toEqual([]);
    // พฤหัส–อาทิตย์ เหลือ 4 วัน ต้องทำ 3 → ยังไม่ต้องชวน
    expect(weeklyHabitsNeedingToday([ex], [], THU)).toEqual([]);
    // ศุกร์ เหลือ 3 วัน ยังไม่ได้ทำเลย → ชวน
    expect(weeklyHabitsNeedingToday([ex], [], '2026-12-11').map((h) => h.id)).toEqual(['ex']);
    expect(weeklyHabitsNeedingToday([ex], [done('ex', '2026-12-11')], '2026-12-11')).toEqual([]);
  });
});

import { FREE_LIMITS, habitLimits, maxForGroup, PRO_LIMITS } from '../lib/rules';

describe('จำนวนนิสัย ฟรี vs Pro (หมอนัท 2026-12-17)', () => {
  it('Pro 10/5, ฟรี 5/2', () => {
    expect(habitLimits(true)).toEqual({ daily: 10, weekly: 5 });
    expect(habitLimits(false)).toEqual({ daily: 5, weekly: 2 });
    expect(maxForGroup({}, FREE_LIMITS)).toBe(5);
    expect(maxForGroup({ weeklyTarget: 3 }, FREE_LIMITS)).toBe(2);
    expect(maxForGroup({ weeklyTarget: 3 }, PRO_LIMITS)).toBe(5);
  });
});

describe('habitsToPause', () => {
  it('พักเฉพาะส่วนที่เกิน แยกกลุ่ม ข้อที่เลือกมาก่อน', async () => {
    const { habitsToPause, habitsOverLimit } = await import('../lib/rules');
    const mk = (id: string, order: number, weeklyTarget?: number) => ({
      id, name: id, cue: '', miniVersion: '', startDate: '2026-12-10', order, ...(weeklyTarget ? { weeklyTarget } : {}),
    });
    const hs = [mk('d1', 0), mk('d2', 1), mk('d3', 2), mk('w1', 3, 2), mk('w2', 4, 2), { ...mk('d4', 5), paused: true }];
    const lim = { daily: 2, weekly: 1 };
    expect(habitsOverLimit(hs, lim)).toEqual({ daily: 1, weekly: 1 });
    expect(habitsToPause(hs, lim)).toEqual(['d3', 'w2']);
    expect(habitsToPause(hs, lim, new Set(['d3', 'w2']))).toEqual(['d2', 'w1']);
    expect(habitsToPause(hs, { daily: 10, weekly: 5 })).toEqual([]);
  });
});
