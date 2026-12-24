import { daysInclusive, type ISODate } from './dates';
import type { HabitLog } from './types';

export interface JourneyStart {
  /** วันแรกที่ติ๊กทำจริง (รวมติ๊กย้อนหลัง และนิสัยที่ลบไปแล้ว) */
  start: ISODate;
  /** ผ่านมากี่วันแล้ว (วันนี้ = 0) */
  daysAgo: number;
  /** ชิ้นที่ต่อได้ทั้งหมด (1 นิสัย × 1 วัน = 1 ชิ้น ไม่นับที่ข้าม) */
  pieces: number;
}

/** วันที่เริ่มต้นจริงจัง = วันแรกที่มีการติ๊กทำ (ไม่ใช่วันติดตั้งแอป หรือวันตั้งนิสัย); ยังไม่เคยติ๊ก = null */
export function journeyStart(logs: readonly Pick<HabitLog, 'date' | 'kind'>[], today: ISODate): JourneyStart | null {
  let start: ISODate | undefined;
  let pieces = 0;
  for (const log of logs) {
    if (log.kind === 'skipped' || log.date > today) continue;
    pieces++;
    if (!start || log.date < start) start = log.date;
  }
  if (!start) return null;
  return { start, daysAgo: Math.max(0, daysInclusive(start, today) - 1), pieces };
}
