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

/**
 * กรอกรหัสแล้ว Pro จะเป็นอย่างไร (ตรงกับ redeem_member_code, migration 016) — หมอนัทขอให้สื่อสารก่อนใช้รหัส 2026-12-17
 *   รหัสทีมงาน 365 วัน (ใช้ครั้งเดียว): บวกต่อจากวันที่เหลือ
 *   รหัสทดลองงานบรรยาย (< 365 วัน): ไม่บวกต่อ ได้ค่าที่มากกว่าระหว่างวันที่เหลือกับจำนวนวันของรหัส
 * daysLeft = วันที่ Pro ยังเหลือ (0 = ไม่มี/หมดแล้ว)
 */
export type CodeEffect =
  | { kind: 'new'; to: number }
  | { kind: 'add'; from: number; to: number }
  | { kind: 'raise'; from: number; to: number }
  | { kind: 'same'; from: number };

export const TEAM_CODE_DAYS = 365;

export function codeEffect(daysLeft: number, codeDays: number): CodeEffect {
  const left = Math.max(0, daysLeft);
  if (codeDays >= TEAM_CODE_DAYS) {
    return left > 0 ? { kind: 'add', from: left, to: left + codeDays } : { kind: 'new', to: codeDays };
  }
  if (left <= 0) return { kind: 'new', to: codeDays };
  if (left >= codeDays) return { kind: 'same', from: left };
  return { kind: 'raise', from: left, to: codeDays };
}

/** ข้อความภาษาไทยอธิบายผลของรหัส สำหรับคนที่มี Pro อยู่ (kind 'new' คืน null ให้หน้าจอแสดงแบบปกติ) */
export function codeEffectText(e: CodeEffect): string | null {
  switch (e.kind) {
    case 'new':
      return null;
    case 'add':
      return `คุณเป็น Pro อยู่แล้ว เหลือ ${e.from} วัน รหัสนี้จะบวกเพิ่ม ${e.to - e.from} วัน รวมเป็น ${e.to} วัน`;
    case 'raise':
      return `คุณเป็น Pro อยู่แล้ว เหลือ ${e.from} วัน รหัสทดลองไม่บวกต่อ จะขยับเป็น ${e.to} วัน (ไม่ใช่ ${e.from + e.to} วัน)`;
    case 'same':
      return `คุณเป็น Pro อยู่แล้ว เหลือ ${e.from} วัน ซึ่งมากกว่ารหัสทดลองนี้ รหัสนี้จะไม่เพิ่มวัน`;
  }
}
