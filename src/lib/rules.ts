// กฎการนับของ Jigsawdays — ฟังก์ชันล้วน แยกจาก UI/ฐานข้อมูล (ดู CLAUDE.md "กฎการนับ")
import { addDays, daysInclusive, weekDays, weekStartOf, type ISODate } from './dates';
import type { DayStatus, Habit, HabitLog, LogKind } from './types';

/** แบบเต็มหรือแบบ 2 นาที = ได้ 1 ชิ้นเท่ากัน */
export function isDoneKind(kind: LogKind | undefined): boolean {
  return kind === 'full' || kind === 'short';
}

/** ชิ้นที่ได้จาก log ของ 1 นิสัย × 1 วัน (สูงสุด 1) */
export function piecesFor(log: HabitLog | undefined): 0 | 1 {
  return log && isDoneKind(log.kind) ? 1 : 0;
}

/** ตั้งเป้ารายสัปดาห์ได้ 1–6 ครั้ง (7 = ทุกวัน ใช้นิสัยแบบปกติ) */
export const MIN_WEEKLY_TARGET = 1;
export const MAX_WEEKLY_TARGET = 6;

/** นิสัยรายสัปดาห์ = มีเป้า 1–6 ครั้ง/สัปดาห์ */
export function isWeekly(habit: Pick<Habit, 'weeklyTarget'>): boolean {
  const t = habit.weeklyTarget;
  return typeof t === 'number' && t >= MIN_WEEKLY_TARGET && t <= MAX_WEEKLY_TARGET;
}

/**
 * สถานะรายวันของนิสัย
 * - ก่อนวันเริ่ม → before-start
 * - ทำแล้ว (เต็มหรือ 2 นาที) → done
 * - กดข้ามไว้ → skipped
 * - วันนี้หรืออนาคตที่ยังไม่ทำ → not-yet (วันนี้ที่ยังไม่ทำไม่ใช่ "ข้าม")
 * - วันที่ผ่านไปแล้วและไม่ได้ทำ → skipped
 *   ยกเว้นนิสัยรายสัปดาห์ → rest (วันพัก ไม่ใช่การพลาด วัดผลกันที่เป้าของสัปดาห์)
 */
export function dayStatus(
  habit: Pick<Habit, 'startDate' | 'weeklyTarget'>,
  date: ISODate,
  today: ISODate,
  log: HabitLog | undefined,
): DayStatus {
  if (date < habit.startDate) return 'before-start';
  if (log && isDoneKind(log.kind)) return 'done';
  if (log?.kind === 'skipped') return 'skipped';
  if (date >= today) return 'not-yet';
  return isWeekly(habit) ? 'rest' : 'skipped';
}

export interface WeekProgress {
  /** จำนวนวันที่ทำแล้วในสัปดาห์ (ถึงวันนี้) */
  done: number;
  /** เป้าของสัปดาห์นี้ (ถ้าเริ่มกลางสัปดาห์ เป้าไม่เกินจำนวนวันที่เหลือ) */
  target: number;
  /** ครบเป้า = ได้ชิ้นทอง */
  met: boolean;
  /** วันที่ยังทำได้ในสัปดาห์ นับวันนี้ด้วยถ้ายังไม่ได้ทำ */
  daysLeft: number;
}

/**
 * ความคืบหน้าของนิสัยรายสัปดาห์ในสัปดาห์ที่เริ่ม weekStart
 * - นับวันที่ทำ (เต็มหรือ 2 นาที) วันละไม่เกิน 1 ครั้ง ไม่นับก่อนวันเริ่ม/อนาคต
 * - เป้า = min(เป้าที่ตั้ง, จำนวนวันในสัปดาห์ตั้งแต่วันเริ่มนิสัย)
 */
export function weekProgress(
  habit: Pick<Habit, 'id' | 'startDate' | 'weeklyTarget'>,
  logs: HabitLog[] | Map<string, HabitLog>,
  weekStart: ISODate,
  today: ISODate,
): WeekProgress {
  const index = logs instanceof Map ? logs : indexLogs(logs);
  const days = weekDays(weekStart);
  const goal = isWeekly(habit) ? habit.weeklyTarget! : 7;
  const from = habit.startDate > days[0] ? habit.startDate : days[0];
  const target = Math.min(goal, daysInclusive(from, days[6]));
  let done = 0;
  let daysLeft = 0;
  for (const d of days) {
    if (d < habit.startDate) continue;
    const isDone = d <= today && isDoneKind(getLog(index, habit.id, d)?.kind);
    if (isDone) done++;
    else if (d >= today) daysLeft++;
  }
  return { done, target, met: target > 0 && done >= target, daysLeft };
}

/**
 * ชิ้นทอง = รางวัลพิเศษเมื่อทำนิสัยรายสัปดาห์ครบเป้าของสัปดาห์นั้น (สัปดาห์ละ 1 ชิ้นต่อนิสัย)
 * นับทุกสัปดาห์ตั้งแต่เริ่มนิสัยจนถึงสัปดาห์นี้ — คำนวณจาก log ไม่ต้องเก็บแยก
 */
export function goldPieces(habits: Pick<Habit, 'id' | 'startDate' | 'weeklyTarget'>[], logs: HabitLog[], today: ISODate): number {
  const index = indexLogs(logs);
  let gold = 0;
  for (const h of habits) {
    if (!isWeekly(h)) continue;
    const weeks = new Set<string>();
    for (const l of logs) {
      if (l.habitId === h.id && isDoneKind(l.kind) && l.date >= h.startDate && l.date <= today) weeks.add(weekStartOf(l.date));
    }
    for (const w of weeks) if (weekProgress(h, index, w, today).met) gold++;
  }
  return gold;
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
  habits: Pick<Habit, 'id' | 'startDate' | 'weeklyTarget'>[],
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
    if (isWeekly(h)) {
      // นิสัยรายสัปดาห์: ตัวหาร = เป้าของสัปดาห์ ทำเกินเป้าไม่ทำให้เกิน 100%
      const p = weekProgress(h, index, weekStart, today);
      possible += p.target;
      pieces += Math.min(p.done, p.target);
      continue;
    }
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
 * (นิสัยรายสัปดาห์ไม่นับ เพราะวันที่ไม่ได้ทำคือวันพัก)
 */
export function habitsAtRiskOfMissingTwice(
  habits: Habit[],
  logs: HabitLog[],
  today: ISODate,
): Habit[] {
  const index = indexLogs(logs);
  const yesterday = addDays(today, -1);
  return habits.filter((h) => {
    if (isWeekly(h)) return false;
    const y = dayStatus(h, yesterday, today, getLog(index, h.id, yesterday));
    const t = dayStatus(h, today, today, getLog(index, h.id, today));
    return y === 'skipped' && t !== 'done';
  });
}

/**
 * จำนวนนิสัยสูงสุด แยกตามแพ็กเกจ (หมอนัทกำหนด 2026-12-17):
 * Pro = ทุกวัน 10 / รายสัปดาห์ 5, ฟรี = ทุกวัน 5 / รายสัปดาห์ 2
 * คนที่มีเกินอยู่แล้ว (ฟรี หรือ Pro หมดอายุ) ใช้ของเดิมต่อและติ๊กได้ตามปกติ แค่เพิ่มใหม่ไม่ได้ ไม่ลบ ไม่ซ่อน
 */
export interface HabitLimits {
  daily: number;
  weekly: number;
}
export const PRO_LIMITS: HabitLimits = { daily: 10, weekly: 5 };
export const FREE_LIMITS: HabitLimits = { daily: 5, weekly: 2 };
export function habitLimits(pro: boolean): HabitLimits {
  return pro ? PRO_LIMITS : FREE_LIMITS;
}

/** เพดานสูงสุดของแอป (ภาพวันนี้ใหญ่สุด 10 ชิ้น) */
export const MAX_HABITS = PRO_LIMITS.daily;
/** นิสัยรายสัปดาห์สูงสุด — นับแยกจากนิสัยทุกวัน */
export const MAX_WEEKLY_HABITS = PRO_LIMITS.weekly;

/** นิสัยที่พักไว้ (ไม่อยู่ในหน้าวันนี้ ไม่นับเพดาน) */
export function isPaused(h: Pick<Habit, 'paused'>): boolean {
  return h.paused === true;
}

/** นิสัยที่ใช้อยู่ (ไม่รวมข้อที่พักไว้) */
export function activeHabits<T extends Pick<Habit, 'paused'>>(habits: T[]): T[] {
  return habits.filter((h) => !isPaused(h));
}

/** จำนวนที่เกินเพดานของนิสัยที่ใช้อยู่ แยกกลุ่ม (0 = ไม่เกิน) */
export function habitsOverLimit(habits: Habit[], limits: HabitLimits): { daily: number; weekly: number } {
  const active = activeHabits(habits);
  const daily = active.filter((h) => !isWeekly(h)).length;
  const weekly = active.length - daily;
  return { daily: Math.max(0, daily - limits.daily), weekly: Math.max(0, weekly - limits.weekly) };
}

/**
 * เลือกข้อที่ใช้ต่อเมื่อเกินเพดาน: keep = id ที่ผู้ใช้เลือก (ถ้าไม่มี ใช้ข้อแรก ๆ ตามลำดับ)
 * คืน id ของนิสัยที่ใช้อยู่ที่ต้องพักไว้ เพื่อให้แต่ละกลุ่มไม่เกินเพดาน
 */
export function habitsToPause(habits: Habit[], limits: HabitLimits, keep?: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const active = [...activeHabits(habits)].sort((a, b) => a.order - b.order);
  for (const weekly of [false, true]) {
    const group = active.filter((h) => isWeekly(h) === weekly);
    const max = weekly ? limits.weekly : limits.daily;
    if (group.length <= max) continue;
    // ข้อที่ผู้ใช้เลือกมาก่อน แล้วตามลำดับเดิม
    const ranked = keep ? [...group.filter((h) => keep.has(h.id)), ...group.filter((h) => !keep.has(h.id))] : group;
    out.push(...ranked.slice(max).map((h) => h.id));
  }
  return out;
}

/** จำนวนสูงสุดของกลุ่มที่นิสัยนี้อยู่ */
export function maxForGroup(habit: Pick<Habit, 'weeklyTarget'>, limits: HabitLimits = PRO_LIMITS): number {
  return isWeekly(habit) ? limits.weekly : limits.daily;
}

/** ช่องท้าย ๆ (ข้อ 8 ขึ้นไป) แสดงเป็นช่องเสริมจาง ๆ ให้รู้สึกว่าไม่ต้องใส่ให้ครบ */
export const OPTIONAL_FROM = 8;

/**
 * รูปภาพจิ๊กซอว์ของวันตามจำนวนชิ้น = จำนวนชิ้นในแต่ละแถว (บนลงล่าง)
 * ภาพสมบูรณ์ในตัวทุกจำนวน ไม่มีช่องว่าง (หมอนัทขอ 2026-12-10):
 * แถวที่มีชิ้นน้อยกว่า ชิ้นจะกว้างขึ้นให้เต็มแถว
 */
const PUZZLE_LAYOUTS: Record<number, number[]> = {
  1: [1],
  2: [2],
  3: [1, 2],
  4: [2, 2],
  5: [2, 3],
  6: [3, 3],
  7: [2, 3, 2],
  8: [3, 2, 3],
  9: [3, 3, 3],
  10: [3, 4, 3],
};

export function puzzleLayout(pieceCount: number): number[] {
  const n = Math.min(Math.max(pieceCount, 1), MAX_HABITS);
  return PUZZLE_LAYOUTS[n];
}

/**
 * นิสัยรายสัปดาห์ที่ต้องทำทุกวันที่เหลือถึงจะครบเป้า และวันนี้ยังไม่ได้ทำ
 * ใช้ชวนเบา ๆ ว่า "วันนี้ทำแบบ 2 นาทีก็นับ"
 */
export function weeklyHabitsNeedingToday(habits: Habit[], logs: HabitLog[], today: ISODate): Habit[] {
  const index = indexLogs(logs);
  const ws = weekStartOf(today);
  return habits.filter((h) => {
    if (!isWeekly(h) || h.startDate > today) return false;
    if (isDoneKind(getLog(index, h.id, today)?.kind)) return false;
    const p = weekProgress(h, index, ws, today);
    return !p.met && p.target - p.done >= p.daysLeft && p.daysLeft > 0;
  });
}

/**
 * ชิ้นจิ๊กซอว์:
 * done = ต่อแล้ว, todo = ยังไม่ได้ต่อ, spare = ช่องเกิน (ไม่มีนิสัย ไม่นับ),
 * gold = ชิ้นทอง (ภาพสัปดาห์ของนิสัยรายสัปดาห์ที่ครบเป้าแล้ว),
 * rest = ช่องพัก (สำรองไว้ ไม่นับ)
 */
export type PuzzleSlot = 'done' | 'todo' | 'spare' | 'rest' | 'gold';

/**
 * ภาพจิ๊กซอว์ของวัน — เฉพาะนิสัยทุกวัน นิสัยละ 1 ชิ้นตามลำดับ (สูงสุด 10)
 * นิสัยรายสัปดาห์แยกไปต่อภาพของสัปดาห์ (weeklyStrip) จึงไม่ทำให้ภาพวันนี้ไม่ครบ
 * ตัวหารของวันนี้ = จำนวนนิสัยทุกวัน; รูปภาพตาม puzzleLayout (ไม่มีช่องเกิน)
 */
export function dailyPuzzle(
  habits: Habit[],
  logs: HabitLog[] | Map<string, HabitLog>,
  date: ISODate,
  today: ISODate,
): { layout: number[]; slots: PuzzleSlot[]; done: number; total: number } {
  const index = logs instanceof Map ? logs : indexLogs(logs);
  const inPuzzle = habits.filter((h) => !isWeekly(h)).slice(0, MAX_HABITS);
  const layout = puzzleLayout(inPuzzle.length);
  // ไม่มีนิสัยทุกวันเลย = ช่องว่าง 1 ช่อง (ไม่นับ)
  const slots: PuzzleSlot[] = inPuzzle.length
    ? inPuzzle.map((h) => (dayStatus(h, date, today, getLog(index, h.id, date)) === 'done' ? 'done' : 'todo'))
    : ['spare'];
  const done = slots.filter((s) => s === 'done').length;
  return { layout, slots, done, total: inPuzzle.length };
}

/**
 * ภาพของสัปดาห์ของนิสัยรายสัปดาห์ 1 นิสัย: แถบจิ๊กซอว์ยาวเท่าเป้า (1–6 ชิ้น)
 * ทำ 1 วัน = ต่อ 1 ชิ้น; ครบเป้า = ทุกชิ้นกลายเป็นชิ้นทอง (ทำเกินเป้าไม่เพิ่มชิ้น)
 */
export function weeklyStrip(
  habit: Pick<Habit, 'id' | 'startDate' | 'weeklyTarget'>,
  logs: HabitLog[] | Map<string, HabitLog>,
  weekStart: ISODate,
  today: ISODate,
): { slots: PuzzleSlot[]; progress: WeekProgress } {
  const progress = weekProgress(habit, logs, weekStart, today);
  const slots: PuzzleSlot[] = Array.from({ length: progress.target }, (_, i) =>
    progress.met ? 'gold' : i < progress.done ? 'done' : 'todo',
  );
  return { slots, progress };
}
