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
  | { kind: 'ok'; transRef: string; amount: number; days: number; transAt: string; duplicate: boolean }
  | { kind: 'error'; reason: SlipReason; detail?: string };

interface SlipData {
  transRef?: string;
  transDate?: string;
  transTime?: string;
  transTimestamp?: string;
  amount?: number | string;
  receivingBank?: string;
  receiver?: { account?: { type?: string; value?: string }; proxy?: { type?: string; value?: string } };
}

/** บัญชีรับเงิน (ตรงกับ PAY_ACCOUNT ใน src/config.ts ซึ่งแสดงในแอปอยู่แล้ว มีเทสต์คุมให้ตรงกัน) */
export const RECEIVER = { account: '0684025715', bank: '014' };
/** ต้องเห็นเลขบัญชีอย่างน้อยเท่านี้หลักจึงจะเทียบได้ (ธนาคารปิดบางหลักไว้ เช่น xxx-x-x2571-x) */
const MIN_VISIBLE = 4;
/** นาฬิกาธนาคารกับเราต่างกันได้ไม่เกินนี้ */
const CLOCK_SKEW_MS = 15 * 60_000;

/**
 * เทียบบัญชีผู้รับในสลิปกับบัญชีของเรา
 * 'unknown' = สลิปไม่มีเลขให้เทียบพอ → ไม่เปิด Pro เอง ให้ทีมงานตรวจ
 */
export function matchReceiver(d: SlipData, want: { account: string; bank: string }): 'match' | 'mismatch' | 'unknown' {
  const bank = String(d.receivingBank ?? '').trim();
  if (bank && bank.padStart(3, '0') !== want.bank) return 'mismatch';
  const masked = String(d.receiver?.account?.value ?? '').replace(/[\s-]/g, '').toLowerCase();
  if (!/^[0-9x*]+$/.test(masked)) return 'unknown';
  if (masked.length === want.account.length) {
    let seen = 0;
    for (let i = 0; i < masked.length; i++) {
      if (!/\d/.test(masked[i])) continue;
      if (masked[i] !== want.account[i]) return 'mismatch';
      seen++;
    }
    return seen >= MIN_VISIBLE ? 'match' : 'unknown';
  }
  // ความยาวไม่เท่าเลขเต็ม: ไม่รู้ตำแหน่งแน่ชัด จึงดูได้แค่ว่าเลขที่เห็นติดกันอยู่ในบัญชีเราไหม
  const runs = masked.match(/\d+/g) ?? [];
  if (runs.some((r) => !want.account.includes(r))) return 'mismatch';
  return runs.some((r) => r.length >= MIN_VISIBLE) ? 'match' : 'unknown';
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

/** ยอดที่รับ → จำนวนวัน Pro เช่น 299 → 365 (และแผนทดลองหลังบ้าน 30 → 30 ถ้าตั้ง secret ไว้) */
export interface Plan {
  amount: number;
  days: number;
}

export interface Rules {
  plans: Plan[];
  receiver: { account: string; bank: string };
  maxAgeDays: number;
  now: Date;
}

function checkData(data: SlipData | undefined, rules: Rules, duplicate: boolean): SlipResult {
  const transRef = String(data?.transRef ?? '').trim();
  if (!transRef) return { kind: 'error', reason: 'not_slip' };
  const amount = Number(data?.amount);
  const plan = Number.isFinite(amount) ? rules.plans.find((p) => Math.abs(amount - p.amount) < 0.001) : undefined;
  if (!plan) return { kind: 'error', reason: 'amount' };
  // ตรวจบัญชีผู้รับเองทุกครั้ง ไม่ว่าผู้ให้บริการตอบสถานะใด
  const to = matchReceiver(data ?? {}, rules.receiver);
  if (to === 'mismatch') return { kind: 'error', reason: 'receiver' };
  if (to === 'unknown') return { kind: 'error', reason: 'config', detail: 'receiver not comparable' };
  const transAt = slipTime(data ?? {});
  if (!transAt) return { kind: 'error', reason: 'config', detail: 'no transfer time' };
  const age = rules.now.getTime() - Date.parse(transAt);
  if (age > rules.maxAgeDays * 86_400_000) return { kind: 'error', reason: 'too_old' };
  if (age < -CLOCK_SKEW_MS) return { kind: 'error', reason: 'config', detail: 'transfer time in future' };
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
