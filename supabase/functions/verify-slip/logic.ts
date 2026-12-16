// ตีความคำตอบจาก SlipOK (แยกจากตัว Edge Function เพื่อเทสต์ได้ ไม่ใช้ API ของ Deno)
// เอกสาร SlipOK: POST https://api.slipok.com/api/line/apikey/<BRANCH_ID>
//   header x-authorization, form: files, log=true, amount
//   สำเร็จ { success: true, data: { transRef, transDate 'yyyyMMdd', transTime 'HH:mm:ss', transTimestamp?, amount } }
//   ผิดพลาด { code, message, data? } เช่น 1012 สลิปซ้ำ, 1013 ยอดไม่ตรง, 1014 บัญชีผู้รับไม่ตรง

export type SlipReason =
  | 'not_slip' // ไม่ใช่สลิปโอนเงิน / อ่าน QR ไม่ได้
  | 'amount' // ยอดไม่ตรง
  | 'receiver' // ไม่ได้โอนเข้าบัญชีที่ตั้งไว้
  | 'too_old' // สลิปเก่าเกินกำหนด
  | 'pending' // ธนาคารยังไม่อัปเดต ลองใหม่อีกไม่กี่นาที
  | 'unavailable' // ระบบธนาคาร/SlipOK ขัดข้องชั่วคราว
  | 'config'; // ตั้งค่าฝั่งเราผิด (คีย์/สาขา/แพ็กเกจ/โควตา) ผู้ใช้แก้เองไม่ได้

export type SlipResult =
  | { kind: 'ok'; transRef: string; amount: number; days: number; transAt: string | null; duplicate: boolean }
  | { kind: 'error'; reason: SlipReason; detail?: string };

interface SlipData {
  transRef?: string;
  transDate?: string;
  transTime?: string;
  transTimestamp?: string;
  amount?: number | string;
}

/** สลิปบางธนาคาร (เช่น กรุงเทพ) ตรวจได้หลังโอนไปสักพัก: อ่านจำนวนนาทีจากข้อความ SlipOK (1010) */
export function pendingMinutes(detail?: string): number {
  const m = detail?.match(/(\d+)\s*นาที/);
  const n = m ? Number(m[1]) : 5;
  return Math.min(Math.max(n, 1), 15);
}

/** เวลาโอนเป็น ISO (UTC) จาก transTimestamp หรือ transDate+transTime เวลาไทย */
export function slipTime(d: SlipData): string | null {
  if (d.transTimestamp && !Number.isNaN(Date.parse(d.transTimestamp))) {
    return new Date(d.transTimestamp).toISOString();
  }
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(d.transDate ?? '');
  if (!m) return null;
  const t = /^\d{2}:\d{2}(:\d{2})?$/.test(d.transTime ?? '') ? d.transTime! : '00:00:00';
  const iso = `${m[1]}-${m[2]}-${m[3]}T${t.length === 5 ? `${t}:00` : t}+07:00`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** ยอดที่รับ → จำนวนวัน Pro เช่น 250 → 365 (และแผนทดลองหลังบ้าน 30 → 30 ถ้าตั้ง secret ไว้) */
export interface Plan {
  amount: number;
  days: number;
}

export interface Rules {
  plans: Plan[];
  maxAgeDays: number;
  now: Date;
}

function checkData(data: SlipData | undefined, rules: Rules, duplicate: boolean): SlipResult {
  const transRef = String(data?.transRef ?? '').trim();
  if (!transRef) return { kind: 'error', reason: 'not_slip' };
  const amount = Number(data?.amount);
  const plan = Number.isFinite(amount) ? rules.plans.find((p) => Math.abs(amount - p.amount) < 0.001) : undefined;
  if (!plan) return { kind: 'error', reason: 'amount' };
  const transAt = slipTime(data ?? {});
  if (transAt) {
    const age = rules.now.getTime() - Date.parse(transAt);
    if (age > rules.maxAgeDays * 86_400_000) return { kind: 'error', reason: 'too_old' };
  }
  return { kind: 'ok', transRef, amount, days: plan.days, transAt, duplicate };
}

export function interpretSlipOk(body: unknown, rules: Rules): SlipResult {
  const b = (body ?? {}) as { success?: boolean; code?: number | string; message?: string; data?: SlipData };
  if (b.success === true) return checkData(b.data, rules, false);
  const code = Number(b.code);
  switch (code) {
    case 1012:
      // สลิปนี้เคยส่งเข้า SlipOK แล้ว: ให้ฐานข้อมูลเราตัดสินว่าเป็นของคนเดิม (กดซ้ำ/เน็ตหลุด) หรือคนอื่น
      return b.data ? checkData(b.data, rules, true) : { kind: 'error', reason: 'not_slip', detail: b.message };
    case 1013:
      return { kind: 'error', reason: 'amount' };
    case 1014:
      return { kind: 'error', reason: 'receiver' };
    case 1010:
      return { kind: 'error', reason: 'pending', detail: b.message };
    case 1009:
      return { kind: 'error', reason: 'unavailable' };
    case 1000:
    case 1005:
    case 1006:
    case 1007:
    case 1008:
    case 1011:
      return { kind: 'error', reason: 'not_slip' };
    default:
      return { kind: 'error', reason: 'config', detail: `${b.code ?? '?'} ${b.message ?? ''}`.trim() };
  }
}
