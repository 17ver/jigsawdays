// ซิงก์ข้อมูลในเครื่อง (Dexie) กับคลาวด์ — แยกจาก Supabase เพื่อทดสอบได้
// หลักการ: เก็บการเปลี่ยนแปลงไว้ใน outbox → ส่งขึ้น (push) → ดึงของใหม่ลงมา (pull)
// ชนกันใช้ "อันล่าสุดชนะ" ตามเวลาที่แก้ในเครื่อง (client_ts) ซึ่งคลาวด์ตัดสินด้วย trigger
import {
  db as defaultDb,
  logKey,
  mergeDuplicateHabits,
  META,
  pauseOverLimit,
  SAMPLE_IDENTITY,
  sampleHabits,
  track,
  type JigsawDB,
  type OutboxEntry,
  type SyncTable,
} from '../db/db';
import type { Habit } from '../lib/types';
import { activeHabits, habitsOverLimit, type HabitLimits } from '../lib/rules';

export interface RemoteRow {
  tbl: SyncTable;
  key: string;
  data: unknown;
  deleted: boolean;
  client_ts: number;
  updated_at?: string;
}

export interface Remote {
  /** upsert แถวของผู้ใช้ปัจจุบัน */
  push(rows: RemoteRow[]): Promise<void>;
  /** แถวที่ updated_at > since เรียงจากเก่าไปใหม่ */
  pull(since: string | null): Promise<RemoteRow[]>;
  /** มีข้อมูลบนคลาวด์อยู่แล้วหรือไม่ */
  hasAnyData(): Promise<boolean>;
  /** ลบข้อมูลทั้งหมดของผู้ใช้บนคลาวด์ */
  deleteAll(): Promise<void>;
  /** จำนวนแถวทั้งหมดของผู้ใช้บนคลาวด์ (รวมแถวที่ทำเครื่องหมายลบแล้ว) */
  countAll(): Promise<number>;
}

const BATCH = 200;

async function readRecord(database: JigsawDB, tbl: SyncTable, key: string): Promise<unknown | undefined> {
  switch (tbl) {
    case 'habits':
      return database.habits.get(key);
    case 'logs': {
      const [habitId, date] = key.split('|');
      return database.logs.get([habitId, date]);
    }
    case 'diaries':
      return database.diaries.get(key);
    case 'weeklyReflections':
      return database.weeklyReflections.get(key);
    case 'meta':
      return key === META.identity ? (await database.meta.get(key))?.value : undefined;
  }
}

async function writeRecord(database: JigsawDB, row: RemoteRow) {
  const { tbl, key, deleted, data } = row;
  switch (tbl) {
    case 'habits':
      return deleted ? database.habits.delete(key) : database.habits.put(data as never);
    case 'logs': {
      const [habitId, date] = key.split('|');
      return deleted ? database.logs.delete([habitId, date]) : database.logs.put(data as never);
    }
    case 'diaries':
      return deleted ? database.diaries.delete(key) : database.diaries.put(data as never);
    case 'weeklyReflections':
      return deleted ? database.weeklyReflections.delete(key) : database.weeklyReflections.put(data as never);
    case 'meta':
      if (key !== META.identity) return;
      return deleted ? database.meta.delete(key) : database.meta.put({ key, value: data });
  }
}

/** ส่ง outbox ขึ้นคลาวด์ */
export async function push(remote: Remote, database: JigsawDB = defaultDb) {
  for (;;) {
    const entries = await database.outbox.orderBy('ts').limit(BATCH).toArray();
    if (entries.length === 0) return;
    const rows: RemoteRow[] = [];
    for (const e of entries) {
      const data = e.op === 'put' ? await readRecord(database, e.tbl, e.key) : undefined;
      // record ถูกลบไปแล้วหลังจด put → ส่งเป็นการลบ
      const deleted = e.op === 'delete' || data === undefined;
      rows.push({ tbl: e.tbl, key: e.key, data: deleted ? null : data, deleted, client_ts: e.ts });
    }
    await remote.push(rows);
    // ลบเฉพาะรายการที่ไม่ถูกแก้ซ้ำระหว่างส่ง
    await database.transaction('rw', database.outbox, async () => {
      for (const e of entries) {
        const cur = await database.outbox.get([e.tbl, e.key]);
        if (cur && cur.ts === e.ts) await database.outbox.delete([e.tbl, e.key]);
      }
    });
    if (entries.length < BATCH) return;
  }
}

/** ดึงของใหม่จากคลาวด์ลงเครื่อง (ไม่ทับสิ่งที่เพิ่งแก้ในเครื่องแต่ยังไม่ได้ส่ง) */
export async function pull(remote: Remote, database: JigsawDB = defaultDb) {
  const cursor = (await database.meta.get(META.syncCursor))?.value as string | undefined;
  const rows = await remote.pull(cursor ?? null);
  if (rows.length === 0) return 0;
  await database.transaction(
    'rw',
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta, database.outbox],
    async () => {
      for (const row of rows) {
        const pending: OutboxEntry | undefined = await database.outbox.get([row.tbl, row.key]);
        if (pending && pending.ts > row.client_ts) continue; // ในเครื่องใหม่กว่า รอส่งขึ้น
        if (pending) await database.outbox.delete([row.tbl, row.key]);
        await writeRecord(database, row);
      }
      const last = rows[rows.length - 1].updated_at;
      if (last) await database.meta.put({ key: META.syncCursor, value: last });
      await database.meta.put({ key: META.seeded, value: true });
    },
  );
  return rows.length;
}

/**
 * เครื่องนี้เคยดึงข้อมูลจากคลาวด์แล้ว (มี syncCursor) แต่ตอนนี้คลาวด์ว่างเปล่า
 * = ผู้ใช้กด "ลบข้อมูลของฉันทั้งหมด" จากอีกเครื่อง (การซิงก์ปกติไม่ลบแถว ใช้แค่ deleted = true;
 * กรณีระบบลบเพราะ Pro หมดอายุ ตรวจด้วย cloud_purged_at แยกต่างหากก่อนถึงตรงนี้)
 */
export async function cloudDeletedElsewhere(remote: Remote, database: JigsawDB = defaultDb) {
  if (!(await database.meta.get(META.syncCursor))?.value) return false;
  return (await remote.countAll()) === 0;
}

export async function syncOnce(remote: Remote, database: JigsawDB = defaultDb) {
  await push(remote, database);
  await pull(remote, database);
}

/** ลายเซ็นของนิสัย ไม่สนใจ id / วันเริ่ม / ลำดับ — ไว้เทียบกับนิสัยตั้งต้น */
function habitSignature(h: Habit) {
  return JSON.stringify([
    h.name.trim(),
    (h.cue ?? '').trim(),
    (h.miniVersion ?? '').trim(),
    (h.place ?? '').trim(),
    (h.bundle ?? '').trim(),
    h.weeklyTarget ?? 0,
    !!h.autoFromDiary,
    // เลือกไอคอนเอง = แก้นิสัยแล้ว (ล็อกอินต้องถามก่อนแทนที่ด้วยข้อมูลคลาวด์)
    h.icon ?? '',
  ]);
}

/** นิสัยในเครื่องยังเป็นนิสัยตั้งต้นทุกข้อ ไม่ได้เพิ่ม/แก้/ลบเอง (หรือไม่มีนิสัยเลย) */
export function habitsAreSamples(habits: Habit[]) {
  if (habits.length === 0) return true;
  const samples = sampleHabits('2000-01-01').map(habitSignature).sort();
  const mine = habits.map(habitSignature).sort();
  return mine.length === samples.length && mine.every((s, i) => s === samples[i]);
}

async function identityChanged(database: JigsawDB) {
  const v = (await database.meta.get(META.identity))?.value;
  return typeof v === 'string' && v.trim() !== '' && v.trim() !== SAMPLE_IDENTITY;
}

/**
 * ในเครื่องมีแค่ข้อมูลตัวอย่างที่ยังไม่เคยใช้: ไม่มีบันทึกการทำ/ไดอารี่/ทบทวน
 * นิสัยยังเป็นนิสัยตั้งต้น และยังไม่ได้เปลี่ยนตัวตน
 * (หมอนัท 2026-12-17: เพิ่มนิสัยเองแต่ยังไม่ติ๊ก แล้วล็อกอิน นิสัยหายโดยไม่ถาม → นับว่าใช้งานแล้ว)
 */
async function isUntouched(database: JigsawDB) {
  return (
    (await database.logs.count()) === 0 &&
    (await database.diaries.count()) === 0 &&
    (await database.weeklyReflections.count()) === 0 &&
    habitsAreSamples(await database.habits.toArray()) &&
    !(await identityChanged(database))
  );
}

async function clearLocal(database: JigsawDB) {
  await Promise.all([
    database.habits.clear(),
    database.logs.clear(),
    database.diaries.clear(),
    database.weeklyReflections.clear(),
    database.outbox.clear(),
    database.meta.delete(META.identity),
    database.meta.delete(META.syncCursor),
  ]);
}

/** สรุปข้อมูลในเครื่อง ไว้แสดงตอนถามว่าจะรวมกับคลาวด์ไหม */
export interface LocalSummary {
  habits: number;
  days: number; // จำนวนวันที่มีการติ๊ก
  diaries: number;
  /** เปลี่ยนตัวตนจากค่าตั้งต้นแล้ว */
  identity?: boolean;
}

/**
 * ตอนผูกบัญชี ถ้าในเครื่องมีข้อมูลที่ใช้งานแล้ว และบนคลาวด์ก็มีข้อมูลอยู่ → ถามผู้ใช้ก่อน (หมอนัทขอ 2026-12-16)
 * - merge: ส่งของในเครื่องขึ้นไปรวมกับคลาวด์
 * - cloud: ทิ้งของในเครื่อง ใช้ข้อมูลจากคลาวด์
 * - cancel: ยังไม่ผูก (ไม่แตะทั้งในเครื่องและคลาวด์)
 */
export type MergeChoice = 'merge' | 'cloud' | 'cancel';
export type AskMerge = (local: LocalSummary) => Promise<MergeChoice>;
/**
 * รวมแล้วนิสัยเกินเพดาน → ให้ผู้ใช้เลือกข้อที่ใช้ต่อ (หมอนัท 2026-12-24) คืน id ที่ใช้ต่อ
 * ข้อที่ไม่ได้เลือกจะพักไว้ ไม่ลบ
 */
export type AskKeep = (habits: Habit[], limits: HabitLimits) => Promise<string[]>;

async function summarizeLocal(database: JigsawDB): Promise<LocalSummary> {
  const logs = await database.logs.toArray();
  return {
    habits: await database.habits.count(),
    days: new Set(logs.filter((l) => l.kind !== 'skipped').map((l) => l.date)).size,
    diaries: await database.diaries.count(),
    ...((await identityChanged(database)) ? { identity: true } : {}),
  };
}

/**
 * เมื่อเครื่องนี้เพิ่งผูกกับบัญชี:
 * - ถ้าบนคลาวด์มีข้อมูลแล้ว และในเครื่องยังไม่เคยใช้ → ใช้ข้อมูลจากคลาวด์แทน (กันนิสัยตัวอย่างซ้ำ)
 * - ถ้าบนคลาวด์มีข้อมูล และในเครื่องก็ใช้งานแล้ว → ถาม (ask) ถ้าไม่มี ask = รวม
 * - คลาวด์ยังว่าง → ส่งข้อมูลทั้งหมดในเครื่องขึ้นไป
 * คืนค่า false ถ้าผู้ใช้กดยกเลิก (ยังไม่ได้ผูก)
 */
export async function attachAccount(
  remote: Remote,
  userId: string,
  database: JigsawDB = defaultDb,
  ask?: AskMerge,
  keep?: { limits: HabitLimits; ask?: AskKeep },
): Promise<boolean> {
  const current = (await database.meta.get(META.syncUser))?.value;
  if (current === userId) {
    await syncOnce(remote, database);
    // ครั้งเดียวสำหรับบัญชีที่รวมข้อมูลไปก่อนมีการรวมนิสัยชื่อซ้ำ
    if (!(await database.meta.get(META.dedupedHabits))) {
      if ((await mergeDuplicateHabits(database)) > 0) await push(remote, database);
      await database.meta.put({ key: META.dedupedHabits, value: true });
    }
    return true;
  }

  const remoteHasData = await remote.hasAnyData();
  const untouched = await isUntouched(database);
  let useCloud = remoteHasData && untouched;
  if (remoteHasData && !untouched && ask) {
    const choice = await ask(await summarizeLocal(database));
    if (choice === 'cancel') return false;
    useCloud = choice === 'cloud';
  }
  await database.transaction(
    'rw',
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta, database.outbox],
    async () => {
      if (useCloud) {
        await clearLocal(database);
      } else {
        await database.outbox.clear();
        await database.meta.delete(META.syncCursor);
        for (const k of await database.habits.toCollection().primaryKeys()) await track(database, 'habits', k, 'put');
        for (const l of await database.logs.toArray()) await track(database, 'logs', logKey(l.habitId, l.date), 'put');
        for (const k of await database.diaries.toCollection().primaryKeys()) await track(database, 'diaries', k, 'put');
        for (const k of await database.weeklyReflections.toCollection().primaryKeys())
          await track(database, 'weeklyReflections', k, 'put');
        if (await database.meta.get(META.identity)) await track(database, 'meta', META.identity, 'put');
      }
      await database.meta.put({ key: META.syncUser, value: userId });
    },
  );
  await syncOnce(remote, database);
  // รวมกับคลาวด์แล้ว นิสัยตัวอย่างชื่อเดียวกันจะซ้ำ → รวมให้เหลืออันเดียว
  if ((await mergeDuplicateHabits(database)) > 0) await push(remote, database);
  await database.meta.put({ key: META.dedupedHabits, value: true });
  // รวมแล้วยังเกินเพดาน (ชื่อต่างกัน) → ให้เลือกข้อที่ใช้ต่อ ข้อที่เหลือพักไว้ ไม่ลบ (หมอนัท 2026-12-24)
  if (!useCloud && keep) {
    const habits = await database.habits.orderBy('order').toArray();
    const over = habitsOverLimit(habits, keep.limits);
    if (over.daily > 0 || over.weekly > 0) {
      const chosen = keep.ask ? await keep.ask(activeHabits(habits), keep.limits) : undefined;
      if ((await pauseOverLimit(keep.limits, chosen ? new Set(chosen) : undefined, database)) > 0) {
        await push(remote, database);
      }
    }
  }
  return true;
}

/** ออกจากระบบ: ส่งของค้างขึ้นก่อน แล้วล้างข้อมูลในเครื่อง (กันคนอื่นที่ใช้เครื่องนี้เห็น) */
export async function detachAccount(remote: Remote | null, database: JigsawDB = defaultDb) {
  if (remote) {
    try {
      await push(remote, database);
    } catch {
      /* ออฟไลน์ก็ออกจากระบบได้ */
    }
  }
  await database.transaction(
    'rw',
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta, database.outbox],
    async () => {
      await clearLocal(database);
      await database.meta.delete(META.syncUser);
      await database.meta.delete(META.seeded);
    },
  );
}
