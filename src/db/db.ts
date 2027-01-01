import Dexie, { type Table } from 'dexie';
import { todayISO, type ISODate } from '../lib/dates';
import { habitsToPause, isPaused, isWeekly, maxForGroup, PRO_LIMITS, toggle, type HabitLimits } from '../lib/rules';
import type { Diary, Habit, HabitLog, WeeklyReflection } from '../lib/types';

export interface Meta {
  key: string;
  value: unknown;
}

/** ตารางที่ซิงก์ขึ้นคลาวด์ ('meta' ซิงก์เฉพาะ key 'identity') */
export type SyncTable = 'habits' | 'logs' | 'diaries' | 'weeklyReflections' | 'meta';

/** การเปลี่ยนแปลงในเครื่องที่ยังไม่ได้ส่งขึ้นคลาวด์ (เก็บอันล่าสุดต่อ 1 record) */
export interface OutboxEntry {
  tbl: SyncTable;
  key: string;
  op: 'put' | 'delete';
  ts: number;
}

export class JigsawDB extends Dexie {
  habits!: Table<Habit, string>;
  logs!: Table<HabitLog, [string, string]>;
  diaries!: Table<Diary, string>;
  weeklyReflections!: Table<WeeklyReflection, string>;
  meta!: Table<Meta, string>;
  outbox!: Table<OutboxEntry, [string, string]>;

  // ชื่อฐานข้อมูลคงเป็น 'jigsawme' (ชื่อเดิมของแอป) เพื่อไม่ให้ข้อมูลที่มีอยู่หาย
  constructor(name = 'jigsawme') {
    super(name);
    this.version(1).stores({
      habits: 'id, order',
      logs: '[habitId+date], date, habitId',
      diaries: 'date',
      weeklyReflections: 'weekStart',
      meta: 'key',
    });
    this.version(2).stores({
      outbox: '[tbl+key], ts',
    });
  }
}

export const db = new JigsawDB();

export const META = {
  identity: 'identity',
  seeded: 'seeded',
  lastBackupAt: 'lastBackupAt',
  persisted: 'persisted',
  /** user id ของบัญชีที่ซิงก์อยู่ */
  syncUser: 'syncUser',
  /** updated_at ล่าสุดที่ดึงจากคลาวด์แล้ว */
  syncCursor: 'syncCursor',
  /** cloud_purged_at ล่าสุดที่เครื่องนี้ส่งข้อมูลขึ้นใหม่แล้ว (คลาวด์ถูกลบหลัง Pro หมดอายุเกิน 1 เดือน) */
  cloudPurgeSeen: 'cloudPurgeSeen',
  /** เครื่องหมาย "เจ้าของกดลบข้อมูลทั้งหมด" ของบัญชี ที่เครื่องนี้รู้แล้วตอนผูกบัญชี */
  cloudDeleteSeen: 'cloudDeleteSeen',
  /** รวมนิสัยชื่อซ้ำ (จากการรวมข้อมูลตอนล็อกอิน) ไปแล้วครั้งหนึ่ง */
  dedupedHabits: 'dedupedHabits',
} as const;

export function logKey(habitId: string, date: ISODate) {
  return `${habitId}|${date}`;
}

/** จดว่า record นี้เปลี่ยน เพื่อส่งขึ้นคลาวด์ (ต้องเรียกใน transaction ที่มี outbox) */
export async function track(database: JigsawDB, tbl: SyncTable, key: string, op: 'put' | 'delete') {
  await database.outbox.put({ tbl, key, op, ts: Date.now() });
  changeListeners.forEach((fn) => fn());
}

const changeListeners = new Set<() => void>();
/** ให้ระบบซิงก์รู้เมื่อมีการเปลี่ยนแปลงในเครื่อง */
export function onLocalChange(fn: () => void) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function newId(): string {
  // crypto.randomUUID ใช้ได้เฉพาะ secure context (HTTPS/localhost) จึงมีทางสำรอง
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      /* ignore */
    }
  }
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const SAMPLE_IDENTITY = 'ดูแลสุขภาพของตัวเองทุกวัน';

/** นิสัยตั้งต้นของทุกคน (หมอนัทกำหนด 2026-12-16): ทุกวัน 3 + รายสัปดาห์ 2 */
export function sampleHabits(start: ISODate): Habit[] {
  return [
    { id: newId(), name: 'ดื่มน้ำ 1 แก้ว', cue: 'หลังตื่นนอน', miniVersion: 'จิบน้ำ 1 อึก', startDate: start, order: 0 },
    { id: newId(), name: 'ยืดเส้น', cue: 'หลังเลิกงาน', miniVersion: 'ยืดแขนขึ้นฟ้า 1 ครั้ง', startDate: start, order: 1 },
    {
      id: newId(),
      name: 'เขียนไดอารี่',
      cue: 'ก่อนเข้านอน',
      miniVersion: 'เขียน 1 บรรทัด',
      startDate: start,
      order: 2,
      autoFromDiary: true,
    },
    { id: newId(), name: 'เดิน 30 นาที', cue: '', miniVersion: '', startDate: start, order: 3, weeklyTarget: 3 },
    { id: newId(), name: 'อ่านหนังสือ 10 หน้า', cue: '', miniVersion: '', startDate: start, order: 4, weeklyTarget: 2 },
  ];
}

/** ใส่ข้อมูลตัวอย่างครั้งแรกที่เปิดแอป (ครั้งเดียว) */
export async function seedIfNeeded(database: JigsawDB = db, today: ISODate = todayISO()) {
  await database.transaction('rw', database.habits, database.meta, database.outbox, async () => {
    const seeded = await database.meta.get(META.seeded);
    if (seeded) return;
    if ((await database.habits.count()) === 0) {
      const habits = sampleHabits(today);
      await database.habits.bulkAdd(habits);
      for (const h of habits) await track(database, 'habits', h.id, 'put');
    }
    if (!(await database.meta.get(META.identity))) {
      await database.meta.put({ key: META.identity, value: SAMPLE_IDENTITY });
      await track(database, 'meta', META.identity, 'put');
    }
    await database.meta.put({ key: META.seeded, value: true });
  });
}

/** ขอให้เบราว์เซอร์เก็บข้อมูลถาวร (ลดโอกาสถูกล้างเมื่อพื้นที่ใกล้เต็ม) */
export async function requestPersistentStorage(database: JigsawDB = db): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
  try {
    const already = await navigator.storage.persisted?.();
    const granted = already ? true : await navigator.storage.persist();
    await database.meta.put({ key: META.persisted, value: granted });
    return granted;
  } catch {
    return null;
  }
}

/** กดติ๊ก (แบบเต็ม/แบบ 2 นาที) — กดซ้ำชนิดเดิมเพื่อยกเลิก */
export async function pressHabit(
  habitId: string,
  date: ISODate,
  pressed: 'full' | 'short',
  database: JigsawDB = db,
) {
  return database.transaction('rw', database.logs, database.outbox, async () => {
    const existing = await database.logs.get([habitId, date]);
    const r = toggle(existing, pressed);
    if (r.action === 'delete') await database.logs.delete([habitId, date]);
    else await database.logs.put({ habitId, date, kind: r.kind });
    await track(database, 'logs', logKey(habitId, date), r.action === 'delete' ? 'delete' : 'put');
    // Report a newly committed piece without changing toggle/score rules.
    return r.action === 'put' && existing?.kind !== 'full' && existing?.kind !== 'short';
  });
}

/** บันทึกไดอารี่ และติ๊กนิสัย "เขียนไดอารี่" ของวันนั้นให้อัตโนมัติ */
export async function saveDiary(diary: Diary, database: JigsawDB = db) {
  await database.transaction('rw', database.diaries, database.habits, database.logs, database.outbox, async () => {
    await database.diaries.put(diary);
    await track(database, 'diaries', diary.date, 'put');
    if (!diary.oneLine.trim()) return;
    const habits = await database.habits.toArray();
    for (const h of habits) {
      if (!h.autoFromDiary || isPaused(h) || diary.date < h.startDate) continue;
      const existing = await database.logs.get([h.id, diary.date]);
      if (existing?.kind === 'full' || existing?.kind === 'short') continue;
      await database.logs.put({ habitId: h.id, date: diary.date, kind: 'full' });
      await track(database, 'logs', logKey(h.id, diary.date), 'put');
    }
  });
}

/** ตั้ง/แก้ข้อความตัวตน "ฉันกำลังเป็นคนที่…" */
export async function setIdentity(text: string, database: JigsawDB = db) {
  await database.transaction('rw', database.meta, database.outbox, async () => {
    await database.meta.put({ key: META.identity, value: text.trim() });
    await track(database, 'meta', META.identity, 'put');
  });
}

export class HabitLimitError extends Error {}

/** เปลี่ยนตัวเลือกสัปดาห์นี้โดยคงโน้ตเดิม และบันทึกการเปลี่ยนแปลงสำหรับซิงก์ */
export async function saveWeeklyTweak(weekStart: ISODate, chosenTweak?: string, database: JigsawDB = db) {
  await database.transaction('rw', database.weeklyReflections, database.outbox, async () => {
    const previous = await database.weeklyReflections.get(weekStart);
    if (chosenTweak) {
      await database.weeklyReflections.put({ ...previous, weekStart, chosenTweak });
    } else if (previous?.note) {
      const { note } = previous;
      await database.weeklyReflections.put({ weekStart, note });
    } else {
      if (previous) {
        await database.weeklyReflections.delete(weekStart);
        await track(database, 'weeklyReflections', weekStart, 'delete');
      }
      return;
    }
    await track(database, 'weeklyReflections', weekStart, 'put');
  });
}

/**
 * เพิ่มหรือแก้นิสัย — จำกัดแยกกลุ่มตามแพ็กเกจ (limits: ฟรี 5/2, Pro 10/5)
 * ตรวจเฉพาะตอนเพิ่มเข้ากลุ่ม แก้นิสัยเดิมได้เสมอแม้มีเกินอยู่แล้ว
 */
export async function saveHabit(habit: Habit, database: JigsawDB = db, limits: HabitLimits = PRO_LIMITS) {
  await database.transaction('rw', database.habits, database.outbox, async () => {
    const existing = await database.habits.get(habit.id);
    // ข้อที่พักไว้ไม่นับเพดาน (หมอนัท 2026-12-24) ตรวจเมื่อเข้ากลุ่มที่ใช้อยู่ใหม่ (เพิ่ม ย้ายกลุ่ม หรือกลับมาใช้)
    const joinsGroup =
      !isPaused(habit) && (!existing || isPaused(existing) || isWeekly(existing) !== isWeekly(habit));
    if (joinsGroup) {
      const all = await database.habits.toArray();
      const same = all.filter((h) => h.id !== habit.id && !isPaused(h) && isWeekly(h) === isWeekly(habit)).length;
      const max = maxForGroup(habit, limits);
      if (same >= max) {
        throw new HabitLimitError(`${isWeekly(habit) ? 'นิสัยรายสัปดาห์' : 'นิสัยทุกวัน'}ตั้งได้สูงสุด ${max} อย่าง`);
      }
    }
    await database.habits.put(habit);
    await track(database, 'habits', habit.id, 'put');
  });
}

/**
 * เพิ่มนิสัยทุกวันหลายข้อจากชุดนิสัยแนะนำ ใน transaction เดียว
 * เพิ่มเท่าที่ยังมีที่ว่าง (ตาม limits.daily) และข้ามชื่อที่มีอยู่แล้ว คืนจำนวนที่เพิ่มได้
 */
export async function addTemplateHabits(
  items: { name: string; cue: string; miniVersion: string }[],
  startDate: string,
  database: JigsawDB = db,
  limits: HabitLimits = PRO_LIMITS,
): Promise<number> {
  return database.transaction('rw', database.habits, database.outbox, async () => {
    const all = await database.habits.toArray();
    const daily = all.filter((h) => !isWeekly(h) && !isPaused(h));
    const names = new Set(all.map((h) => h.name.trim()));
    let room = maxForGroup({}, limits) - daily.length;
    let order = all.length ? Math.max(...all.map((h) => h.order)) + 1 : 0;
    let added = 0;
    for (const t of items) {
      if (room <= 0) break;
      if (names.has(t.name.trim())) continue;
      const habit: Habit = { id: newId(), name: t.name, cue: t.cue, miniVersion: t.miniVersion, startDate, order: order++ };
      await database.habits.put(habit);
      await track(database, 'habits', habit.id, 'put');
      names.add(habit.name);
      room--;
      added++;
    }
    return added;
  });
}

/**
 * พักนิสัยไว้ / กลับมาใช้ (หมอนัท 2026-12-24) ประวัติการติ๊กไม่หาย
 * กลับมาใช้ได้เมื่อกลุ่มนั้นยังไม่เต็ม (ตรวจใน saveHabit)
 */
export async function setHabitPaused(
  habitId: string,
  paused: boolean,
  database: JigsawDB = db,
  limits: HabitLimits = PRO_LIMITS,
) {
  const h = await database.habits.get(habitId);
  if (!h || isPaused(h) === paused) return;
  const next: Habit = { ...h };
  if (paused) next.paused = true;
  else delete next.paused;
  await saveHabit(next, database, limits);
}

/**
 * พักนิสัยส่วนที่เกินเพดาน ให้แต่ละกลุ่มไม่เกิน limits (ไม่ลบอะไร)
 * keep = id ที่อยากใช้ต่อ (ไม่ใส่ = ข้อแรก ๆ ตามลำดับ) คืนจำนวนที่พักไว้
 */
export async function pauseOverLimit(
  limits: HabitLimits,
  keep?: ReadonlySet<string>,
  database: JigsawDB = db,
): Promise<number> {
  return database.transaction('rw', database.habits, database.outbox, async () => {
    const ids = habitsToPause(await database.habits.toArray(), limits, keep);
    for (const id of ids) {
      await database.habits.update(id, { paused: true });
      await track(database, 'habits', id, 'put');
    }
    return ids.length;
  });
}

/** ลบนิสัยพร้อมบันทึกการทำทั้งหมดของนิสัยนั้น */
export async function deleteHabit(habitId: string, database: JigsawDB = db) {
  await database.transaction('rw', database.habits, database.logs, database.outbox, async () => {
    const logs = await database.logs.where('habitId').equals(habitId).toArray();
    for (const l of logs) {
      await database.logs.delete([l.habitId, l.date]);
      await track(database, 'logs', logKey(l.habitId, l.date), 'delete');
    }
    await database.habits.delete(habitId);
    await track(database, 'habits', habitId, 'delete');
  });
}

/**
 * รวมนิสัยที่ชื่อซ้ำกัน (ชนิดเดียวกัน: ทุกวัน/รายสัปดาห์) ให้เหลืออันเดียว
 * เกิดได้ตอนล็อกอินแล้วเลือก "รวมเข้าด้วยกัน" เพราะนิสัยตัวอย่างในเครื่องกับบนคลาวด์ชื่อเดียวกันแต่ id ต่างกัน
 * เก็บอันที่เริ่มก่อน ย้ายบันทึกการติ๊กของอันที่ซ้ำมารวม (วันละ 1 ชิ้นเหมือนเดิม) แล้วลบอันที่ซ้ำ คืนจำนวนที่ลบ
 */
export async function mergeDuplicateHabits(database: JigsawDB = db): Promise<number> {
  let removed = 0;
  await database.transaction('rw', database.habits, database.logs, database.outbox, async () => {
    const list = await database.habits.orderBy('order').toArray();
    const keep = new Map<string, Habit>();
    for (const h of list) {
      const k = `${isWeekly(h) ? 'w' : 'd'}|${h.name.trim().replace(/\s+/g, ' ')}`;
      const first = keep.get(k);
      if (!first) {
        keep.set(k, h);
        continue;
      }
      const [winner, loser] = h.startDate < first.startDate ? [h, first] : [first, h];
      keep.set(k, winner);
      for (const l of await database.logs.where('habitId').equals(loser.id).toArray()) {
        if (!(await database.logs.get([winner.id, l.date]))) {
          await database.logs.put({ ...l, habitId: winner.id });
          await track(database, 'logs', logKey(winner.id, l.date), 'put');
        }
        await database.logs.delete([l.habitId, l.date]);
        await track(database, 'logs', logKey(l.habitId, l.date), 'delete');
      }
      if (loser.autoFromDiary && !winner.autoFromDiary) {
        await database.habits.update(winner.id, { autoFromDiary: true });
        await track(database, 'habits', winner.id, 'put');
      }
      // ข้อหนึ่งยังใช้อยู่ = ข้อที่เหลือก็ใช้อยู่
      if (isPaused(winner) && !isPaused(loser)) {
        await database.habits.update(winner.id, { paused: undefined });
        await track(database, 'habits', winner.id, 'put');
      }
      await database.habits.delete(loser.id);
      await track(database, 'habits', loser.id, 'delete');
      removed++;
    }
  });
  return removed;
}

/** เลื่อนลำดับนิสัยขึ้น (-1) หรือลง (+1) ภายในกลุ่มเดียวกัน */
export async function moveHabit(habitId: string, dir: -1 | 1, database: JigsawDB = db) {
  await database.transaction('rw', database.habits, database.outbox, async () => {
    const list = await database.habits.orderBy('order').toArray();
    const i = list.findIndex((h) => h.id === habitId);
    if (i < 0) return;
    // เลื่อนภายในกลุ่มเดียวกัน (ทุกวัน / รายสัปดาห์) เพราะหน้า นิสัย แสดงแยกกลุ่ม
    let j = i + dir;
    // ข้ามข้อที่พักไว้ด้วย (ไม่อยู่ในรายการเดียวกัน)
    while (
      j >= 0 &&
      j < list.length &&
      (isWeekly(list[j]) !== isWeekly(list[i]) || isPaused(list[j]) !== isPaused(list[i]))
    )
      j += dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) {
      if (list[k].order !== k) {
        list[k] = { ...list[k], order: k };
        await database.habits.put(list[k]);
        await track(database, 'habits', list[k].id, 'put');
      }
    }
  });
}
