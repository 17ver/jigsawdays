import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addTemplateHabits, deleteHabit, mergeDuplicateHabits, HabitLimitError, JigsawDB, META, moveHabit, pressHabit, saveDiary, saveHabit, saveWeeklyTweak, seedIfNeeded, setIdentity } from '../db/db';
import { readAllData, restoreBackup, wipeLocalData } from '../db/backup';
import { BackupError, buildBackup, parseBackup } from '../lib/backup';
import { FREE_LIMITS, PRO_LIMITS } from '../lib/rules';

let db: JigsawDB;
let n = 0;
beforeEach(() => {
  db = new JigsawDB(`test-${n++}`);
});

const TODAY = '2026-12-10';

describe('ฐานข้อมูล', () => {
  it('ใส่นิสัยตั้งต้น (ทุกวัน 3 + รายสัปดาห์ 2) ครั้งเดียว', async () => {
    await seedIfNeeded(db, TODAY);
    await seedIfNeeded(db, TODAY);
    const habits = await db.habits.orderBy('order').toArray();
    expect(habits.map((h) => h.name)).toEqual(['ดื่มน้ำ 1 แก้ว', 'ยืดเส้น', 'เขียนไดอารี่', 'เดิน 30 นาที', 'อ่านหนังสือ 10 หน้า']);
    expect(habits.map((h) => h.weeklyTarget)).toEqual([undefined, undefined, undefined, 3, 2]);
    expect(habits.every((h) => h.startDate === TODAY)).toBe(true);
    expect((await db.meta.get(META.identity))?.value).toBe('ดูแลสุขภาพของตัวเองทุกวัน');
  });

  it('กดติ๊กแล้วกดซ้ำ = undo, กดอีกชนิด = เปลี่ยนชนิด (มีได้ 1 log ต่อวัน)', async () => {
    await pressHabit('a', TODAY, 'full', db);
    expect(await db.logs.toArray()).toEqual([{ habitId: 'a', date: TODAY, kind: 'full' }]);
    await pressHabit('a', TODAY, 'short', db);
    expect(await db.logs.toArray()).toEqual([{ habitId: 'a', date: TODAY, kind: 'short' }]);
    await pressHabit('a', TODAY, 'short', db);
    expect(await db.logs.count()).toBe(0);
  });

  it('บันทึกไดอารี่ → ติ๊กนิสัย "เขียนไดอารี่" อัตโนมัติ', async () => {
    await seedIfNeeded(db, TODAY);
    const diaryHabit = (await db.habits.toArray()).find((h) => h.autoFromDiary)!;
    await saveDiary({ date: TODAY, oneLine: '' }, db);
    expect(await db.logs.count()).toBe(0); // ไดอารี่ว่างไม่นับ
    await saveDiary({ date: TODAY, oneLine: 'วันนี้ดี', mood: 4 }, db);
    expect(await db.logs.get([diaryHabit.id, TODAY])).toEqual({ habitId: diaryHabit.id, date: TODAY, kind: 'full' });
  });

  it('แก้ไดอารี่ย้อนหลังได้โดยไม่สร้างชิ้นซ้ำหรือเปลี่ยนชนิดที่เคยติ๊ก', async () => {
    await seedIfNeeded(db, '2026-12-09');
    const habit = (await db.habits.toArray()).find((h) => h.autoFromDiary)!;
    await pressHabit(habit.id, '2026-12-09', 'short', db);
    await saveDiary({ date: '2026-12-09', oneLine: 'เริ่มจากหนึ่งบรรทัด' }, db);
    const edited = {
      date: '2026-12-09',
      oneLine: 'เขียนหนึ่งบรรทัดหลังแปรงฟัน',
      extra: { blocker: 'เตรียมสมุดไว้แล้ว', tomorrow: 'วางสมุดไว้ข้างแก้วน้ำ' },
    };
    await saveDiary(edited, db);
    expect(await db.diaries.toArray()).toEqual([edited]);
    expect(await db.logs.toArray()).toEqual([{ habitId: habit.id, date: '2026-12-09', kind: 'short' }]);
    expect((await db.outbox.get(['diaries', '2026-12-09']))?.op).toBe('put');
  });

  it('เขียนย้อนหลังได้ แต่ไม่ติ๊กนิสัยสำหรับวันก่อนเริ่ม', async () => {
    await seedIfNeeded(db, TODAY);
    const past = { date: '2026-12-09', oneLine: 'สังเกตว่าเริ่มง่ายขึ้นเมื่อวางหนังสือไว้ใกล้มือ' };
    await saveDiary(past, db);
    expect(await db.diaries.get(past.date)).toEqual(past);
    expect(await db.logs.count()).toBe(0);
  });
});

describe('ตัวเลือกทบทวนรายสัปดาห์', () => {
  const week = '2026-12-07';

  it('บันทึก แก้ และยกเลิกตัวเลือกโดยแยกสัปดาห์และลง outbox', async () => {
    await saveWeeklyTweak(week, 'เริ่มให้เล็กลง', db);
    await saveWeeklyTweak('2026-11-30', 'เตรียมของไว้ให้เห็น', db);
    await saveWeeklyTweak(week, 'ทำต่อจากกิจวัตรเดิม', db);
    expect(await db.weeklyReflections.get(week)).toEqual({ weekStart: week, chosenTweak: 'ทำต่อจากกิจวัตรเดิม' });
    expect((await db.outbox.get(['weeklyReflections', week]))?.op).toBe('put');
    await saveWeeklyTweak(week, undefined, db);
    expect(await db.weeklyReflections.get(week)).toBeUndefined();
    expect((await db.outbox.get(['weeklyReflections', week]))?.op).toBe('delete');
    expect((await db.weeklyReflections.get('2026-11-30'))?.chosenTweak).toBe('เตรียมของไว้ให้เห็น');
  });

  it('ไม่ลบโน้ตจากข้อมูลเดิมเมื่อเปลี่ยนหรือล้างตัวเลือก', async () => {
    await db.weeklyReflections.put({ weekStart: week, note: 'ทำแบบสั้นง่ายกว่า' });
    await saveWeeklyTweak(week, 'เริ่มให้เล็กลง', db);
    expect((await db.weeklyReflections.get(week))?.note).toBe('ทำแบบสั้นง่ายกว่า');
    await saveWeeklyTweak(week, undefined, db);
    expect(await db.weeklyReflections.get(week)).toEqual({ weekStart: week, note: 'ทำแบบสั้นง่ายกว่า' });
    expect((await db.outbox.get(['weeklyReflections', week]))?.op).toBe('put');
  });
});

describe('สำรอง/กู้คืน', () => {
  it('กู้คืนนิสัยทุกวัน 10 + รายสัปดาห์ 5 ได้ครบ ไม่ตัดทิ้ง (แม้เครื่องใหม่ยังไม่เป็น Pro)', async () => {
    for (let i = 0; i < 10; i++) await saveHabit({ id: `d${i}`, name: `d${i}`, cue: '', miniVersion: '', startDate: TODAY, order: i }, db);
    for (let i = 0; i < 5; i++) await saveHabit({ id: `w${i}`, name: `w${i}`, cue: '', miniVersion: '', startDate: TODAY, order: 10 + i, weeklyTarget: 3 }, db);
    const json = JSON.stringify(buildBackup(await readAllData(db)));
    const other = new JigsawDB(`test-restore-15-${n++}`);
    await restoreBackup(parseBackup(json), other);
    expect(await other.habits.count()).toBe(15);
  });

  it('ส่งออกแล้วกู้คืนในเครื่องใหม่ได้ข้อมูลครบ', async () => {
    await seedIfNeeded(db, TODAY);
    const [h0] = await db.habits.orderBy('order').toArray();
    await pressHabit(h0.id, TODAY, 'short', db);
    await saveDiary({ date: TODAY, oneLine: 'ทดสอบ', mood: 3, extra: { blocker: 'วางรองเท้าไว้หน้าประตู', tomorrow: 'เดิน 2 นาทีหลังมื้อเที่ยง' } }, db);
    await db.weeklyReflections.put({ weekStart: '2026-12-07', chosenTweak: 'ลดให้เล็กลง' });

    const json = JSON.stringify(buildBackup(await readAllData(db)));

    const other = new JigsawDB(`test-new-phone-${n++}`);
    await seedIfNeeded(other, '2027-01-01'); // เครื่องใหม่มีข้อมูลตัวอย่างอยู่แล้ว
    await restoreBackup(parseBackup(json), other);

    const a = await readAllData(db);
    const b = await readAllData(other);
    const sort = <T,>(xs: T[]) => [...xs].sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
    expect(sort(b.habits)).toEqual(sort(a.habits));
    expect(sort(b.logs)).toEqual(sort(a.logs));
    expect(b.diaries).toEqual(a.diaries);
    expect(b.weeklyReflections).toEqual(a.weeklyReflections);
    expect(b.identity).toBe(a.identity);
    // กู้คืนแล้วไม่ seed ทับอีก
    await seedIfNeeded(other, '2027-01-02');
    expect(await other.habits.count()).toBe(5);
  });

  it('ไฟล์ที่ไม่ใช่ไฟล์สำรองถูกปฏิเสธด้วยข้อความภาษาไทย', () => {
    expect(() => parseBackup('ไม่ใช่ json')).toThrow(BackupError);
    expect(() => parseBackup('{"app":"other","data":{}}')).toThrow(/ไม่ใช่ไฟล์สำรอง/);
    expect(() => parseBackup('{"app":"jigsawme","version":99,"data":{}}')).toThrow(/รุ่นใหม่กว่า/);
    expect(() =>
      parseBackup('{"app":"jigsawme","version":1,"data":{"logs":[{"habitId":"a","date":"2026-12-10","kind":"x"}]}}'),
    ).toThrow(BackupError);
  });

  it('ยังรับไฟล์สำรองที่สร้างตอนแอปชื่อ Jigsawme', () => {
    const f = parseBackup('{"app":"jigsawme","version":1,"data":{"habits":[]}}');
    expect(f.app).toBe('jigsawdays');
  });

  it('ไฟล์ที่ไม่มีบางตารางก็ยังกู้คืนได้ (ถือว่าว่าง)', () => {
    const f = parseBackup('{"app":"jigsawdays","version":1,"data":{"habits":[]}}');
    expect(f.data).toEqual({ identity: null, habits: [], logs: [], diaries: [], weeklyReflections: [] });
  });
});

describe('จัดการนิสัย', () => {
  const mk = (i: number) => ({ id: `x${i}`, name: `n${i}`, cue: 'c', miniVersion: 'm', startDate: TODAY, order: i });

  it('Pro: เพิ่มได้ถึง 10 นิสัย อันที่ 11 ถูกปฏิเสธ แต่แก้ของเดิมได้', async () => {
    for (let i = 0; i < 10; i++) await saveHabit(mk(i), db, PRO_LIMITS);
    await expect(saveHabit(mk(10), db, PRO_LIMITS)).rejects.toBeInstanceOf(HabitLimitError);
    await saveHabit({ ...mk(0), name: 'แก้แล้ว' }, db, PRO_LIMITS);
    expect((await db.habits.get('x0'))?.name).toBe('แก้แล้ว');
    expect(await db.habits.count()).toBe(10);
  });

  it('Pro นับแยกกลุ่ม: ทุกวันเต็ม 10 แล้วยังเพิ่มรายสัปดาห์ได้อีก 5', async () => {
    for (let i = 0; i < 10; i++) await saveHabit(mk(i), db, PRO_LIMITS);
    for (let i = 20; i < 25; i++) await saveHabit({ ...mk(i), weeklyTarget: 3 }, db, PRO_LIMITS);
    await expect(saveHabit({ ...mk(25), weeklyTarget: 2 }, db, PRO_LIMITS)).rejects.toThrow(/รายสัปดาห์ตั้งได้สูงสุด 5/);
    // เปลี่ยนนิสัยทุกวันเป็นรายสัปดาห์ ไม่ได้เพราะกลุ่มรายสัปดาห์เต็ม
    await expect(saveHabit({ ...mk(0), weeklyTarget: 3 }, db, PRO_LIMITS)).rejects.toBeInstanceOf(HabitLimitError);
    expect(await db.habits.count()).toBe(15);
  });

  it('ฟรี: ทุกวัน 5 / รายสัปดาห์ 2', async () => {
    for (let i = 0; i < 5; i++) await saveHabit(mk(i), db, FREE_LIMITS);
    await expect(saveHabit(mk(5), db, FREE_LIMITS)).rejects.toThrow(/ทุกวันตั้งได้สูงสุด 5/);
    for (let i = 20; i < 22; i++) await saveHabit({ ...mk(i), weeklyTarget: 3 }, db, FREE_LIMITS);
    await expect(saveHabit({ ...mk(22), weeklyTarget: 2 }, db, FREE_LIMITS)).rejects.toThrow(/รายสัปดาห์ตั้งได้สูงสุด 2/);
  });

  it('ฟรีที่มีเกินอยู่แล้ว (เช่น Pro หมดอายุ): ของเดิมไม่หาย แก้ได้ แต่เพิ่มใหม่ไม่ได้', async () => {
    for (let i = 0; i < 8; i++) await saveHabit(mk(i), db, PRO_LIMITS);
    await saveHabit({ ...mk(3), name: 'แก้ได้' }, db, FREE_LIMITS);
    expect((await db.habits.get('x3'))?.name).toBe('แก้ได้');
    await expect(saveHabit(mk(8), db, FREE_LIMITS)).rejects.toBeInstanceOf(HabitLimitError);
    expect(await db.habits.count()).toBe(8);
  });

  it('ลบนิสัยแล้วบันทึกการทำของนิสัยนั้นหายด้วย และส่งขึ้นซิงก์', async () => {
    await saveHabit(mk(0), db);
    await saveHabit(mk(1), db);
    await pressHabit('x0', TODAY, 'full', db);
    await pressHabit('x1', TODAY, 'full', db);
    await deleteHabit('x0', db);
    expect(await db.habits.count()).toBe(1);
    expect(await db.logs.count()).toBe(1);
    expect((await db.outbox.get(['habits', 'x0']))?.op).toBe('delete');
    expect((await db.outbox.get(['logs', `x0|${TODAY}`]))?.op).toBe('delete');
  });

  it('เลื่อนลำดับนิสัย', async () => {
    for (let i = 0; i < 3; i++) await saveHabit(mk(i), db);
    await moveHabit('x2', -1, db);
    expect((await db.habits.orderBy('order').toArray()).map((h) => h.id)).toEqual(['x0', 'x2', 'x1']);
    await moveHabit('x0', -1, db);
    expect((await db.habits.orderBy('order').toArray()).map((h) => h.id)).toEqual(['x0', 'x2', 'x1']);
  });

  it('เลื่อนลำดับภายในกลุ่มเดียวกัน (ทุกวัน/รายสัปดาห์)', async () => {
    await saveHabit(mk(0), db);
    await saveHabit({ ...mk(1), weeklyTarget: 3 }, db);
    await saveHabit(mk(2), db);
    await moveHabit('x2', -1, db); // ข้ามนิสัยรายสัปดาห์ ไปสลับกับ x0
    expect((await db.habits.orderBy('order').toArray()).map((h) => h.id)).toEqual(['x2', 'x1', 'x0']);
    await moveHabit('x1', 1, db); // ไม่มีนิสัยรายสัปดาห์อื่น → ไม่ขยับ
    expect((await db.habits.orderBy('order').toArray()).map((h) => h.id)).toEqual(['x2', 'x1', 'x0']);
  });

  it('แก้ตัวตนได้ และตัดช่องว่าง', async () => {
    await setIdentity('  นอนให้พอ  ', db);
    expect((await db.meta.get(META.identity))?.value).toBe('นอนให้พอ');
  });
});

describe('ไฟล์สำรอง: เป้ารายสัปดาห์', () => {
  it('เก็บ weeklyTarget ไว้ และไม่รับค่าที่ผิด', () => {
    const f = parseBackup(
      JSON.stringify({
        app: 'jigsawdays',
        version: 1,
        data: {
          habits: [
            { id: 'a', name: 'ออกกำลังกาย', startDate: '2026-12-01', weeklyTarget: 3 },
            { id: 'b', name: 'x', startDate: '2026-12-01', weeklyTarget: 9 },
          ],
        },
      }),
    );
    expect(f.data.habits[0].weeklyTarget).toBe(3);
    expect(f.data.habits[1].weeklyTarget).toBeUndefined();
  });
});

describe('ชุดนิสัยแนะนำ', () => {
  it('เพิ่มหลายข้อทีเดียว ข้ามชื่อซ้ำ ไม่เกินเพดานนิสัยทุกวัน และบันทึกลง outbox', async () => {
    await seedIfNeeded(db, TODAY); // ทุกวัน 3 + รายสัปดาห์ 2
    const items = Array.from({ length: 8 }, (_, i) => ({ name: `นิสัย ${i}`, cue: '', miniVersion: '' }));
    const added = await addTemplateHabits([{ name: 'ยืดเส้น', cue: '', miniVersion: '' }, ...items], TODAY, db, PRO_LIMITS);
    expect(added).toBe(7);
    const daily = (await db.habits.toArray()).filter((h) => !h.weeklyTarget);
    expect(daily).toHaveLength(10);
    expect(daily.filter((h) => h.name === 'ยืดเส้น')).toHaveLength(1);
    expect((await db.outbox.toArray()).filter((o) => o.tbl === 'habits').length).toBeGreaterThanOrEqual(5);
  });
});

describe('รวมนิสัยชื่อซ้ำ', () => {
  it('เก็บอันที่เริ่มก่อน ย้ายการติ๊กมา ไม่รวมนิสัยทุกวันกับรายสัปดาห์', async () => {
    const base = { cue: '', miniVersion: '' };
    await db.habits.bulkAdd([
      { ...base, id: 'old', name: 'ยืดเส้น', startDate: '2026-12-01', order: 0 },
      { ...base, id: 'new', name: ' ยืดเส้น ', startDate: '2026-12-10', order: 1 },
      { ...base, id: 'w', name: 'ยืดเส้น', startDate: '2026-12-10', order: 2, weeklyTarget: 2 },
    ]);
    await db.logs.bulkAdd([
      { habitId: 'old', date: '2026-12-10', kind: 'full' },
      { habitId: 'new', date: '2026-12-10', kind: 'short' },
      { habitId: 'new', date: '2026-12-11', kind: 'full' },
    ]);
    expect(await mergeDuplicateHabits(db)).toBe(1);
    expect((await db.habits.toArray()).map((h) => h.id).sort()).toEqual(['old', 'w']);
    expect(await db.logs.toArray()).toEqual([
      { habitId: 'old', date: '2026-12-10', kind: 'full' },
      { habitId: 'old', date: '2026-12-11', kind: 'full' },
    ]);
    expect(await db.outbox.get(['habits', 'new'])).toMatchObject({ op: 'delete' });
  });
});

describe('ชุดนิสัยแนะนำ แบบฟรี', () => {
  it('เพิ่มได้ถึง 5 นิสัยทุกวัน', async () => {
    await seedIfNeeded(db, TODAY); // ทุกวัน 3
    const items = Array.from({ length: 5 }, (_, i) => ({ name: `นิสัย ${i}`, cue: '', miniVersion: '' }));
    expect(await addTemplateHabits(items, TODAY, db, FREE_LIMITS)).toBe(2);
  });
});

describe('ลบข้อมูลทั้งหมดในเครื่อง', () => {
  it('ล้างนิสัย/บันทึก/ไดอารี่/ทบทวน/ตัวตน/การผูกบัญชี โดยไม่จดลง outbox (ไม่ลบบนคลาวด์)', async () => {
    await seedIfNeeded(db, TODAY);
    const h = (await db.habits.toArray())[0];
    await pressHabit(h.id, TODAY, 'full', db);
    await saveDiary({ date: TODAY, oneLine: 'วันนี้ดี' }, db);
    await saveWeeklyTweak('2026-12-07', 'ทำให้ง่ายขึ้น', db);
    await db.meta.bulkPut([
      { key: META.syncUser, value: 'u1' },
      { key: META.syncCursor, value: '2026-12-10T00:00:00Z' },
      { key: META.lastBackupAt, value: '2026-12-09T00:00:00Z' },
      { key: META.persisted, value: true },
    ]);

    await wipeLocalData(db);

    expect(await db.habits.count()).toBe(0);
    expect(await db.logs.count()).toBe(0);
    expect(await db.diaries.count()).toBe(0);
    expect(await db.weeklyReflections.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.meta.get(META.identity)).toBeUndefined();
    expect(await db.meta.get(META.syncUser)).toBeUndefined();
    expect(await db.meta.get(META.syncCursor)).toBeUndefined();
    expect(await db.meta.get(META.lastBackupAt)).toBeUndefined();
    expect((await db.meta.get(META.persisted))?.value).toBe(true);
  });

  it('ไม่ใส่นิสัยตัวอย่างกลับมาหลังลบ', async () => {
    await seedIfNeeded(db, TODAY);
    await wipeLocalData(db);
    await seedIfNeeded(db, TODAY);
    expect(await db.habits.count()).toBe(0);
  });
});

describe('พักนิสัยไว้ (หมอนัท 2026-12-24)', () => {
  it('ข้อที่พักไว้ไม่นับเพดาน กลับมาใช้ได้เมื่อยังมีที่ว่าง', async () => {
    const { JigsawDB, saveHabit, setHabitPaused, HabitLimitError } = await import('../db/db');
    const d = new JigsawDB(`pause-${Math.random()}`);
    const lim = { daily: 2, weekly: 1 };
    const mk = (id: string, order: number) => ({ id, name: id, cue: '', miniVersion: '', startDate: '2026-12-10', order });
    await saveHabit(mk('a', 0), d, lim);
    await saveHabit(mk('b', 1), d, lim);
    await expect(saveHabit(mk('c', 2), d, lim)).rejects.toBeInstanceOf(HabitLimitError);
    await setHabitPaused('b', true, d, lim);
    expect((await d.habits.get('b'))?.paused).toBe(true);
    await saveHabit(mk('c', 2), d, lim); // b พักไว้ จึงเพิ่มได้
    await expect(setHabitPaused('b', false, d, lim)).rejects.toBeInstanceOf(HabitLimitError);
    await setHabitPaused('c', true, d, lim);
    await setHabitPaused('b', false, d, lim);
    expect((await d.habits.get('b'))?.paused).toBeUndefined();
    expect(await d.outbox.get(['habits', 'b'])).toBeTruthy();
  });
});
