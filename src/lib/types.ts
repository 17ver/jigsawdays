import type { ISODate } from './dates';

export type LogKind = 'full' | 'short' | 'skipped';
export type DayStatus = 'done' | 'skipped' | 'before-start' | 'not-yet';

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
