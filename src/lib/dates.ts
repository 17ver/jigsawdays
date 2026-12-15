// วันที่ทั้งหมดในแอปเป็นสตริง YYYY-MM-DD ตามเวลาท้องถิ่น Asia/Bangkok (ไม่ใช้ UTC)
export type ISODate = string;

export const APP_TIME_ZONE = 'Asia/Bangkok';

const ymdFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** วันนี้ (หรือวันของเวลา `now`) ตามเขตเวลา Asia/Bangkok */
export function todayISO(now: Date = new Date()): ISODate {
  // en-CA ให้รูปแบบ YYYY-MM-DD
  return ymdFormatter.format(now);
}

function parse(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number);
  // ใช้ UTC เป็นแค่ "ปฏิทินกลาง" สำหรับบวกลบวัน ไม่ได้แทนเวลาจริง
  return new Date(Date.UTC(y, m - 1, day));
}

function format(dt: Date): ISODate {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(d: ISODate, n: number): ISODate {
  const dt = parse(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return format(dt);
}

/** 0 = จันทร์ … 6 = อาทิตย์ */
export function weekdayMon0(d: ISODate): number {
  return (parse(d).getUTCDay() + 6) % 7;
}

/** วันจันทร์ของสัปดาห์ที่มีวัน d */
export function weekStartOf(d: ISODate): ISODate {
  return addDays(d, -weekdayMon0(d));
}

/** 7 วัน จ–อา ของสัปดาห์ที่เริ่ม weekStart */
export function weekDays(weekStart: ISODate): ISODate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** จำนวนวันจาก a ถึง b แบบรวมหัวท้าย (ถ้า b < a ได้ 0) */
export function daysInclusive(a: ISODate, b: ISODate): number {
  const diff = Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
  return diff < 0 ? 0 : diff + 1;
}

export const THAI_WEEKDAY_SHORT = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];

export function formatThaiDate(d: ISODate): string {
  return new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(parse(d));
}

/** วันที่แบบสั้น เช่น "ศ. 5 ธ.ค." */
/** เช่น "วันจันทร์ที่ 14 ธันวาคม 2569" (มีปี พ.ศ.) */
export function formatThaiDateYear(d: ISODate): string {
  return new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parse(d));
}

export function formatShortThaiDate(d: ISODate): string {
  return new Intl.DateTimeFormat('th-TH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(parse(d));
}
