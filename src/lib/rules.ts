// กฎการนับของ Jigsawdays — ฟังก์ชันล้วน แยกจาก UI/ฐานข้อมูล (ดู CLAUDE.md "กฎการนับ")
import { addDays, daysInclusive, weekDays, type ISODate } from './dates';
import type { DayStatus, Habit, HabitLog, LogKind } from './types';

/** แบบเต็มหรือแบบ 2 นาที = ได้ 1 ชิ้นเท่ากัน */
export function isDoneKind(kind: LogKind | undefined): boolean {
  return kind === 'full' || kind === 'short';
}

/** ชิ้นที่ได้จาก log ของ 1 นิสัย × 1 วัน (สูงสุด 1) */
export function piecesFor(log: HabitLog | undefined): 0 | 1 {
  return log && isDoneKind(log.kind) ? 1 : 0;
}

/**
 * สถานะรายวันของนิสัย
 * - ก่อนวันเริ่ม → before-start
 * - ทำแล้ว (เต็มหรือ 2 นาที) → done
 * - กดข้ามไว้ → skipped
 * - วันนี้หรืออนาคตที่ยังไม่ทำ → not-yet (วันนี้ที่ยังไม่ทำไม่ใช่ "ข้าม")
 * - วันที่ผ่านไปแล้วและไม่ได้ทำ → skipped
 */
export function dayStatus(
  habit: Pick<Habit, 'startDate'>,
  date: ISODate,
  today: ISODate,
  log: HabitLog | undefined,
): DayStatus {
  if (date < habit.startDate) return 'before-start';
  if (log && isDoneKind(log.kind)) return 'done';
  if (log?.kind === 'skipped') return 'skipped';
  if (date >= today) return 'not-yet';
  return 'skipped';
}

export type ToggleResult = { action: 'put'; kind: LogKind } | { action: 'delete' };

/**
 * กดปุ่ม (แบบเต็ม หรือแบบ 2 นาที)
 * - ยังไม่มีบันทึก/ข้ามไว้ → บันทึกชนิดที่กด
 * - กดชนิดเดิมซ้ำ → ยกเลิก (undo)
 * - กดอีกชนิดหนึ่ง → เปลี่ยนชนิด (ยังคง 1 ชิ้น)
 */
export function toggle(existing: HabitLog | undefined, pressed: 'full' | 'short'): ToggleResult {
  if (existing && existing.kind === pressed) return { action: 'delete' };
  return { action: 'put', kind: pressed };
}

/** ตัวหารของนิสัยในช่วง [from, to]: นับเฉพาะวันตั้งแต่วันเริ่มถึงวันนี้ */
export function denominatorFor(
  habit: Pick<Habit, 'startDate'>,
  from: ISODate,
  to: ISODate,
  today: ISODate,
): number {
  const start = habit.startDate > from ? habit.startDate : from;
  const end = today < to ? today : to;
  return daysInclusive(start, end);
}

export interface Score {
  pieces: number;
  possible: number;
}

function logKey(habitId: string, date: ISODate) {
  return `${habitId}|${date}`;
}

export function indexLogs(logs: HabitLog[]): Map<string, HabitLog> {
  const m = new Map<string, HabitLog>();
  for (const l of logs) m.set(logKey(l.habitId, l.date), l);
  return m;
}

export function getLog(index: Map<string, HabitLog>, habitId: string, date: ISODate) {
  return index.get(logKey(habitId, date));
}

/** คะแนนรายสัปดาห์ "ต่อจิ๊กซอว์ได้ X จาก Y ชิ้น" */
export function weeklyScore(
  habits: Pick<Habit, 'id' | 'startDate'>[],
  logs: HabitLog[],
  weekStart: ISODate,
  today: ISODate,
): Score {
  const days = weekDays(weekStart);
  const from = days[0];
  const to = days[6];
  const index = indexLogs(logs);
  let pieces = 0;
  let possible = 0;
  for (const h of habits) {
    possible += denominatorFor(h, from, to, today);
    for (const d of days) {
      if (d < h.startDate || d > today) continue; // ไม่นับก่อนเริ่ม/อนาคต
      pieces += piecesFor(getLog(index, h.id, d));
    }
  }
  return { pieces, possible };
}

/** จำนวนครั้งที่ทำทั้งหมด (ชิ้นจิ๊กซอว์ที่เก็บได้ทั้งหมด) */
export function totalPieces(logs: HabitLog[]): number {
  return logs.reduce((n, l) => n + piecesFor(l), 0);
}

/**
 * "never miss twice": นิสัยที่เมื่อวานพลาด และวันนี้ยังไม่ได้ทำ
 * ใช้ชวนให้ทำแบบ 2 นาทีวันนี้ เพื่อไม่พลาดสองวันติด
 */
export function habitsAtRiskOfMissingTwice(
  habits: Habit[],
  logs: HabitLog[],
  today: ISODate,
): Habit[] {
  const index = indexLogs(logs);
  const yesterday = addDays(today, -1);
  return habits.filter((h) => {
    const y = dayStatus(h, yesterday, today, getLog(index, h.id, yesterday));
    const t = dayStatus(h, today, today, getLog(index, h.id, today));
    return y === 'skipped' && t !== 'done';
  });
}

/** ตั้งนิสัยได้สูงสุด 9 อย่าง (จิ๊กซอว์ใหญ่สุด 3×3) */
export const MAX_HABITS = 9;

/** ขนาดจิ๊กซอว์ของวัน: 1 นิสัย = 1×1, 2–4 = 2×2, 5–9 = 3×3 */
export function gridSizeFor(habitCount: number): 1 | 2 | 3 {
  if (habitCount <= 1) return 1;
  if (habitCount <= 4) return 2;
  return 3;
}

/** ชิ้นจิ๊กซอว์ของวัน: done = ต่อแล้ว, todo = ยังไม่ได้ต่อ, spare = ช่องเกิน (ไม่มีนิสัย ไม่นับ) */
export type PuzzleSlot = 'done' | 'todo' | 'spare';

/**
 * ภาพจิ๊กซอว์ของวัน — นิสัยละ 1 ชิ้นตามลำดับ (สูงสุด 9)
 * ตัวหารของวันนี้ = จำนวนนิสัยทั้งหมด (ช่องเกินไม่นับ)
 */
export function dailyPuzzle(
  habits: Habit[],
  logs: HabitLog[] | Map<string, HabitLog>,
  date: ISODate,
  today: ISODate,
): { size: 1 | 2 | 3; slots: PuzzleSlot[]; done: number; total: number } {
  const index = logs instanceof Map ? logs : indexLogs(logs);
  const inPuzzle = habits.slice(0, MAX_HABITS);
  const size = gridSizeFor(inPuzzle.length);
  const slots: PuzzleSlot[] = [];
  for (let i = 0; i < size * size; i++) {
    const h = inPuzzle[i];
    if (!h) slots.push('spare');
    else slots.push(dayStatus(h, date, today, getLog(index, h.id, date)) === 'done' ? 'done' : 'todo');
  }
  const done = slots.filter((s) => s === 'done').length;
  return { size, slots, done, total: inPuzzle.length };
}
