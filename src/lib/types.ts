import type { ISODate } from './dates';

export type LogKind = 'full' | 'short' | 'skipped';
/** rest = วันพักของนิสัยรายสัปดาห์ (ไม่ได้ทำ แต่ไม่นับว่าข้าม) */
export type DayStatus = 'done' | 'skipped' | 'before-start' | 'not-yet' | 'rest';

export interface Habit {
  id: string;
  name: string;
  /** หลังจาก… */
  cue: string;
  place?: string;
  bundle?: string;
  /** แบบ 2 นาที */
  miniVersion: string;
  startDate: ISODate;
  order: number;
  /** นิสัยที่ติ๊กอัตโนมัติเมื่อบันทึกไดอารี่ของวันนั้น */
  autoFromDiary?: boolean;
  /**
   * เป้ารายสัปดาห์ 1–6 ครั้ง/สัปดาห์ (เช่น ออกกำลังกาย 3 วัน/สัปดาห์)
   * ไม่มีค่า = นิสัยทุกวัน (เดิม)
   */
  weeklyTarget?: number;
  /** id ไอคอนที่เลือกเอง (src/lib/habitIcons.ts) ไม่มีค่า = เดาจากชื่อตอนแสดงผล */
  icon?: string;
  /**
   * พักไว้ (หมอนัท 2026-12-24): ไม่อยู่ในหน้าวันนี้/ภาพจิ๊กซอว์ ไม่นับเพดาน ประวัติการติ๊กยังอยู่ กลับมาใช้ได้
   * ตั้งเมื่อรวมข้อมูลตอนเข้าสู่ระบบแล้วเกินจำนวนที่ตั้งได้ (ผู้ใช้เลือกข้อที่ใช้ต่อ) หรือผู้ใช้กดพักเอง
   */
  paused?: boolean;
}

export interface HabitLog {
  habitId: string;
  date: ISODate;
  kind: LogKind;
}

export interface Diary {
  date: ISODate;
  mood?: 1 | 2 | 3 | 4 | 5;
  oneLine: string;
  extra?: { blocker?: string; tomorrow?: string };
}

export interface WeeklyReflection {
  weekStart: ISODate;
  note?: string;
  chosenTweak?: string;
}

export interface Identity {
  text: string;
}
