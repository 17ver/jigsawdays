import { backupFileName, buildBackup, type BackupData, type BackupFile } from '../lib/backup';
import { todayISO } from '../lib/dates';
import { db, logKey, META, track, type JigsawDB } from './db';

export async function readAllData(database: JigsawDB = db): Promise<BackupData> {
  const [identity, habits, logs, diaries, weeklyReflections] = await Promise.all([
    database.meta.get(META.identity),
    database.habits.toArray(),
    database.logs.toArray(),
    database.diaries.toArray(),
    database.weeklyReflections.toArray(),
  ]);
  return {
    identity: typeof identity?.value === 'string' ? identity.value : null,
    habits,
    logs,
    diaries,
    weeklyReflections,
  };
}

/** กู้คืน: แทนที่ข้อมูลทั้งหมดในเครื่องด้วยข้อมูลจากไฟล์ (ทำใน transaction เดียว) */
export async function restoreBackup(file: BackupFile, database: JigsawDB = db) {
  const d = file.data;
  await database.transaction(
    'rw',
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta, database.outbox],
    async () => {
      // จดสิ่งที่ถูกลบ/เพิ่ม เพื่อให้คลาวด์ตรงกับไฟล์ที่กู้คืน (ถ้าล็อกอินอยู่)
      const oldHabits = await database.habits.toCollection().primaryKeys();
      const oldLogs = (await database.logs.toArray()).map((l) => logKey(l.habitId, l.date));
      const oldDiaries = await database.diaries.toCollection().primaryKeys();
      const oldWeekly = await database.weeklyReflections.toCollection().primaryKeys();
      const keep = {
        habits: new Set(d.habits.map((h) => h.id)),
        logs: new Set(d.logs.map((l) => logKey(l.habitId, l.date))),
        diaries: new Set(d.diaries.map((x) => x.date)),
        weeklyReflections: new Set(d.weeklyReflections.map((w) => w.weekStart)),
      };
      for (const k of oldHabits) if (!keep.habits.has(k)) await track(database, 'habits', k, 'delete');
      for (const k of oldLogs) if (!keep.logs.has(k)) await track(database, 'logs', k, 'delete');
      for (const k of oldDiaries) if (!keep.diaries.has(k)) await track(database, 'diaries', k, 'delete');
      for (const k of oldWeekly) if (!keep.weeklyReflections.has(k)) await track(database, 'weeklyReflections', k, 'delete');

      await Promise.all([
        database.habits.clear(),
        database.logs.clear(),
        database.diaries.clear(),
        database.weeklyReflections.clear(),
      ]);
      await database.habits.bulkPut(d.habits);
      await database.logs.bulkPut(d.logs);
      await database.diaries.bulkPut(d.diaries);
      await database.weeklyReflections.bulkPut(d.weeklyReflections);
      for (const k of keep.habits) await track(database, 'habits', k, 'put');
      for (const k of keep.logs) await track(database, 'logs', k, 'put');
      for (const k of keep.diaries) await track(database, 'diaries', k, 'put');
      for (const k of keep.weeklyReflections) await track(database, 'weeklyReflections', k, 'put');
      if (d.identity !== null) {
        await database.meta.put({ key: META.identity, value: d.identity });
        await track(database, 'meta', META.identity, 'put');
      }
      // กันไม่ให้ seed ข้อมูลตัวอย่างทับอีก
      await database.meta.put({ key: META.seeded, value: true });
    },
  );
}

export function makeBackupFile(data: BackupData, now: Date = new Date()): File {
  const json = JSON.stringify(buildBackup(data, now), null, 2);
  return new File([json], backupFileName(todayISO(now)), { type: 'application/json' });
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * แชร์ไฟล์สำรองผ่าน Web Share API (LINE, อีเมล, iCloud/Files …)
 * ถ้าเบราว์เซอร์แชร์ไฟล์ไม่ได้ จะดาวน์โหลดไฟล์แทน
 * ต้องเรียกตรงจากการกดปุ่ม (iOS ต้องการ user gesture) จึงรับ File ที่เตรียมไว้แล้ว
 */
export async function shareOrDownload(file: File): Promise<ShareOutcome> {
  const data: ShareData = {
    files: [file],
    // ไม่ใส่ text: บน iOS ข้อความจะถูกแชร์แยกเป็นไฟล์ .txt อีกไฟล์ใน "บันทึกไปยังไฟล์"
    title: 'Jigsawdays สำรองข้อมูล',
  };
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] }) && navigator.share) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError ฯลฯ → ดาวน์โหลดแทน
    }
  }
  download(file);
  return 'downloaded';
}

export async function markBackedUp(database: JigsawDB = db, now: Date = new Date()) {
  await database.meta.put({ key: META.lastBackupAt, value: now.toISOString() });
}

/**
 * ลบข้อมูลทั้งหมดในเครื่องนี้ (ผู้ใช้กดเองเท่านั้น หมอนัท 2026-12-17) ทำใน transaction เดียว
 * - ไม่จดลง outbox: การลบนี้ไม่ถูกส่งขึ้นคลาวด์ ข้อมูลบนคลาวด์ (ถ้ามี) อยู่ครบ
 * - ล้างการผูกบัญชี (syncUser/syncCursor) ด้วย ล็อกอินครั้งหน้าจะดึงข้อมูลจากคลาวด์กลับมาเหมือนเครื่องใหม่
 * - ไม่ใส่นิสัยตัวอย่างกลับมา (seeded = true) หน้าจอจะว่าง ให้เริ่มตั้งนิสัยเอง
 */
export async function wipeLocalData(database: JigsawDB = db) {
  await database.transaction(
    'rw',
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta, database.outbox],
    async () => {
      await Promise.all([
        database.habits.clear(),
        database.logs.clear(),
        database.diaries.clear(),
        database.weeklyReflections.clear(),
        database.outbox.clear(),
      ]);
      const persisted = await database.meta.get(META.persisted);
      await database.meta.clear();
      if (persisted) await database.meta.put(persisted);
      await database.meta.put({ key: META.seeded, value: true });
    },
  );
}
