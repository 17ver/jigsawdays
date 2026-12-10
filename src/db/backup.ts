import { backupFileName, buildBackup, type BackupData, type BackupFile } from '../lib/backup';
import { todayISO } from '../lib/dates';
import { db, META, type JigsawDB } from './db';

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
    [database.habits, database.logs, database.diaries, database.weeklyReflections, database.meta],
    async () => {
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
      if (d.identity !== null) await database.meta.put({ key: META.identity, value: d.identity });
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
