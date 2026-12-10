import Dexie, { type Table } from 'dexie';
import { todayISO, type ISODate } from '../lib/dates';
import { toggle } from '../lib/rules';
import type { Diary, Habit, HabitLog, WeeklyReflection } from '../lib/types';

export interface Meta {
  key: string;
  value: unknown;
}

export class JigsawDB extends Dexie {
  habits!: Table<Habit, string>;
  logs!: Table<HabitLog, [string, string]>;
  diaries!: Table<Diary, string>;
  weeklyReflections!: Table<WeeklyReflection, string>;
  meta!: Table<Meta, string>;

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
  }
}

export const db = new JigsawDB();

export const META = {
  identity: 'identity',
  seeded: 'seeded',
  lastBackupAt: 'lastBackupAt',
  persisted: 'persisted',
} as const;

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

export function sampleHabits(start: ISODate): Habit[] {
  return [
    { id: newId(), name: 'ดื่มน้ำ 1 แก้ว', cue: 'หลังจากตื่นนอน', miniVersion: 'จิบน้ำ 1 อึก', startDate: start, order: 0 },
    { id: newId(), name: 'ยืดเส้น', cue: 'หลังจากแปรงฟันตอนเช้า', miniVersion: 'ยืดแขนขึ้นฟ้า 1 ครั้ง', startDate: start, order: 1 },
    { id: newId(), name: 'เดิน 10 นาที', cue: 'หลังจากกินข้าวเที่ยง', miniVersion: 'เดินรอบห้อง 1 รอบ', startDate: start, order: 2 },
    {
      id: newId(),
      name: 'เขียนไดอารี่',
      cue: 'หลังจากเข้านอน',
      miniVersion: 'เขียน 1 บรรทัด',
      startDate: start,
      order: 3,
      autoFromDiary: true,
    },
  ];
}

/** ใส่ข้อมูลตัวอย่างครั้งแรกที่เปิดแอป (ครั้งเดียว) */
export async function seedIfNeeded(database: JigsawDB = db, today: ISODate = todayISO()) {
  await database.transaction('rw', database.habits, database.meta, async () => {
    const seeded = await database.meta.get(META.seeded);
    if (seeded) return;
    if ((await database.habits.count()) === 0) {
      await database.habits.bulkAdd(sampleHabits(today));
    }
    if (!(await database.meta.get(META.identity))) {
      await database.meta.put({ key: META.identity, value: SAMPLE_IDENTITY });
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
  await database.transaction('rw', database.logs, async () => {
    const existing = await database.logs.get([habitId, date]);
    const r = toggle(existing, pressed);
    if (r.action === 'delete') await database.logs.delete([habitId, date]);
    else await database.logs.put({ habitId, date, kind: r.kind });
  });
}

/** บันทึกไดอารี่ และติ๊กนิสัย "เขียนไดอารี่" ของวันนั้นให้อัตโนมัติ */
export async function saveDiary(diary: Diary, database: JigsawDB = db) {
  await database.transaction('rw', database.diaries, database.habits, database.logs, async () => {
    await database.diaries.put(diary);
    if (!diary.oneLine.trim()) return;
    const habits = await database.habits.toArray();
    for (const h of habits) {
      if (!h.autoFromDiary || diary.date < h.startDate) continue;
      const existing = await database.logs.get([h.id, diary.date]);
      if (existing?.kind === 'full' || existing?.kind === 'short') continue;
      await database.logs.put({ habitId: h.id, date: diary.date, kind: 'full' });
    }
  });
}
