import { addDays, type ISODate } from './dates';

/** Pro หมดอายุแล้วไม่ต่อ เก็บข้อมูลบนคลาวด์ไว้อีกกี่วัน (หมอนัทสั่ง 2026-12-14: 1 เดือน) */
export const CLOUD_GRACE_DAYS = 30;

/**
 * วันที่ระบบลบข้อมูลบนคลาวด์ ถ้ายังไม่ต่ออายุ
 * member_until = วันสุดท้ายที่ใช้ได้ → เก็บต่ออีก 30 วันเต็ม → ลบรอบตี 3 ของวันถัดไป
 * (ตรงกับ migration 007: ลบเมื่อ member_until < วันนี้ − 30)
 */
export function cloudPurgeDate(memberUntil: ISODate): ISODate {
  return addDays(memberUntil, CLOUD_GRACE_DAYS + 1);
}
