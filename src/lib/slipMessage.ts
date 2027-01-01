// ข้อความบอกลูกค้าเมื่อสลิปไม่ผ่าน (ใช้ทั้งในฟอร์มส่งสลิปและหน้าต่างบอกผล)
import { LEVEL2_PRICE_THB } from '../config';
import type { SlipReason } from '../sync/controller';

/** ระบบตรวจสลิปขัดข้อง (ไม่ใช่ปัญหาที่สลิป) → ให้ส่งสลิปถึงทีมงานโดยตรง (หมอนัท 2026-12-16) */
const SLIP_DOWN: SlipReason[] = ["unavailable", "config", "network"];
/** เหตุผลที่บอกลูกค้าได้ตรง ๆ (ที่เหลือถือว่าระบบขัดข้อง) */
const SLIP_KNOWN: SlipReason[] = ["not_slip", "amount", "receiver", "too_old", "pending", "used", "too_big", "signin", "too_many"];

/** ระบบขัดข้อง (รวมเหตุผลที่ไม่รู้จัก) ไม่ใช่ปัญหาที่สลิป */
export const isSlipDown = (r: SlipReason) => SLIP_DOWN.includes(r) || !SLIP_KNOWN.includes(r);

export function slipMessage(reason: SlipReason, detail?: string): string {
  switch (reason) {
    case "not_slip":
      return "อ่านสลิปไม่ได้ ลองใช้ภาพสลิปตัวเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากหน้าจอ)";
    case "amount":
      return `ยอดในสลิปไม่ใช่ ${LEVEL2_PRICE_THB} บาทพอดี ถ้าโอนผิดยอด ทักทีมงานที่ LINE @sappaya`;
    case "receiver":
      return "สลิปนี้ไม่ได้โอนเข้าบัญชีของ Jigsawdays ตรวจเลขบัญชีอีกครั้ง";
    case "too_old":
      return "สลิปนี้โอนมานานเกิน 3 วัน ส่งสลิปให้ทีมงานตรวจที่ LINE @sappaya";
    case "pending":
      return detail || "ธนาคารยังไม่อัปเดตรายการ ลองส่งใหม่อีก 5–10 นาที";
    case "used":
      return "สลิปนี้ถูกใช้สมัคร Pro ไปแล้ว ถ้าคิดว่าผิดพลาด ทักทีมงานที่ LINE @sappaya";
    case "too_big":
      return "ไฟล์ภาพใหญ่เกินไป ลองใช้ภาพสลิปจากแอปธนาคาร";
    case "signin":
      return "กรุณาเข้าสู่ระบบด้วย LINE อีกครั้ง";
    case "too_many":
      return "ส่งสลิปถี่เกินไป รอสักครู่แล้วลองใหม่ หรือส่งสลิปให้ทีมงานที่ LINE @sappaya";
    default:
      return "ตรวจสลิปไม่สำเร็จตอนนี้ ลองใหม่อีกครั้ง หรือส่งสลิปทาง LINE @sappaya";
  }
}
