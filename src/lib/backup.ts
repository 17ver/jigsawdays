// รูปแบบไฟล์สำรองข้อมูล (JSON) — ฟังก์ชันล้วน ทดสอบได้โดยไม่ต้องมีเบราว์เซอร์
import type { Diary, Habit, HabitLog, WeeklyReflection } from './types';

export const BACKUP_APP = 'jigsawdays';
/** ชื่อเดิมของแอป — ยังรับไฟล์สำรองที่สร้างก่อนเปลี่ยนชื่อ */
const LEGACY_BACKUP_APPS = ['jigsawme'];
export const BACKUP_VERSION = 1;

export interface BackupData {
  identity: string | null;
  habits: Habit[];
  logs: HabitLog[];
  diaries: Diary[];
  weeklyReflections: WeeklyReflection[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

export function buildBackup(data: BackupData, now: Date = new Date()): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(today: string): string {
  return `jigsawdays-backup-${today}.json`;
}

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isDate = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);

function arr(v: unknown, name: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new BackupError(`ข้อมูล ${name} ไม่ถูกต้อง`);
  return v;
}

/** อ่านและตรวจไฟล์สำรอง — โยน BackupError (ข้อความภาษาไทย) ถ้าไฟล์ใช้ไม่ได้ */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Jigsawdays (อ่าน JSON ไม่ได้)');
  }
  if (!isObj(raw) || !(raw.app === BACKUP_APP || LEGACY_BACKUP_APPS.includes(String(raw.app))) || !isObj(raw.data)) {
    throw new BackupError('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Jigsawdays');
  }
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    throw new BackupError('ไฟล์สำรองนี้มาจากแอปรุ่นใหม่กว่า กรุณาเปิดแอปเวอร์ชันล่าสุดก่อน');
  }
  const d = raw.data;

  const habits = arr(d.habits, 'นิสัย').map((h) => {
    if (!isObj(h) || !isStr(h.id) || !isStr(h.name) || !isDate(h.startDate)) {
      throw new BackupError('ข้อมูลนิสัยในไฟล์ไม่ครบ');
    }
    return {
      id: h.id,
      name: h.name,
      cue: isStr(h.cue) ? h.cue : '',
      miniVersion: isStr(h.miniVersion) ? h.miniVersion : '',
      startDate: h.startDate,
      order: typeof h.order === 'number' ? h.order : 0,
      ...(isStr(h.place) ? { place: h.place } : {}),
      ...(isStr(h.bundle) ? { bundle: h.bundle } : {}),
      ...(h.autoFromDiary === true ? { autoFromDiary: true } : {}),
      ...(h.paused === true ? { paused: true } : {}),
      ...(isStr(h.icon) && h.icon.length <= 40 ? { icon: h.icon } : {}),
      ...(typeof h.weeklyTarget === 'number' && Number.isInteger(h.weeklyTarget) && h.weeklyTarget >= 1 && h.weeklyTarget <= 6
        ? { weeklyTarget: h.weeklyTarget }
        : {}),
    } satisfies Habit;
  });

  const logs = arr(d.logs, 'บันทึกการทำ').map((l) => {
    if (
      !isObj(l) ||
      !isStr(l.habitId) ||
      !isDate(l.date) ||
      !(l.kind === 'full' || l.kind === 'short' || l.kind === 'skipped')
    ) {
      throw new BackupError('ข้อมูลบันทึกการทำในไฟล์ไม่ถูกต้อง');
    }
    return { habitId: l.habitId, date: l.date, kind: l.kind } satisfies HabitLog;
  });

  const diaries = arr(d.diaries, 'ไดอารี่').map((x) => {
    if (!isObj(x) || !isDate(x.date)) throw new BackupError('ข้อมูลไดอารี่ในไฟล์ไม่ถูกต้อง');
    const mood = typeof x.mood === 'number' && x.mood >= 1 && x.mood <= 5 ? x.mood : undefined;
    const extra = isObj(x.extra)
      ? {
          ...(isStr(x.extra.blocker) ? { blocker: x.extra.blocker } : {}),
          ...(isStr(x.extra.tomorrow) ? { tomorrow: x.extra.tomorrow } : {}),
        }
      : undefined;
    return {
      date: x.date,
      oneLine: isStr(x.oneLine) ? x.oneLine : '',
      ...(mood ? { mood: mood as Diary['mood'] } : {}),
      ...(extra ? { extra } : {}),
    } satisfies Diary;
  });

  const weeklyReflections = arr(d.weeklyReflections, 'ทบทวนรายสัปดาห์').map((w) => {
    if (!isObj(w) || !isDate(w.weekStart)) throw new BackupError('ข้อมูลทบทวนในไฟล์ไม่ถูกต้อง');
    return {
      weekStart: w.weekStart,
      ...(isStr(w.note) ? { note: w.note } : {}),
      ...(isStr(w.chosenTweak) ? { chosenTweak: w.chosenTweak } : {}),
    } satisfies WeeklyReflection;
  });

  return {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data: {
      identity: isStr(d.identity) ? d.identity : null,
      habits,
      logs,
      diaries,
      weeklyReflections,
    },
  };
}
