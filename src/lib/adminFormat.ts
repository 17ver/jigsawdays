// ข้อความและรูปแบบที่หน้าแอดมินใช้ร่วมกัน (แยกจาก UI เพื่อทดสอบได้)
import type { SlipReason } from '../sync/controller';

const TZ = 'Asia/Bangkok';

/** วันที่แบบไทย; ค่าว่าง = "-" */
export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: TZ }).format(new Date(iso));
}

export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(
    new Date(iso),
  );
}

export const bangkokDay = (d: Date | string) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });

/** "วันนี้" / "เมื่อวาน" / "5 วันก่อน" */
export function ago(iso: string | null, now: Date = new Date()) {
  if (!iso) return 'ยังไม่เคยซิงก์';
  const n = Math.round((Date.parse(bangkokDay(now)) - Date.parse(bangkokDay(iso))) / 86_400_000);
  if (n <= 0) return 'ใช้ล่าสุดวันนี้';
  return n === 1 ? 'ใช้ล่าสุดเมื่อวาน' : `ใช้ล่าสุด ${n} วันก่อน`;
}

/** 'YYYY-MM' → "ธ.ค. 2569" */
export function fmtMonth(month: string) {
  return new Intl.DateTimeFormat('th-TH', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

/** เดือนทั้งหมดตั้งแต่ first ถึงเดือนนี้ (เวลาไทย) ใหม่สุดก่อน */
export function monthsSince(first: string, now: Date = new Date()) {
  const last = bangkokDay(now).slice(0, 7);
  const out: string[] = [];
  let [y, m] = first.split('-').map(Number) as [number, number];
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > last) return out.reverse();
    out.push(key);
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
}

export const baht = (n: number) => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });

const REASONS: Partial<Record<SlipReason, string>> = {
  not_slip: 'ภาพไม่ใช่สลิป หรืออ่านไม่ออก',
  amount: 'ยอดโอนไม่ตรง',
  receiver: 'บัญชีผู้รับไม่ตรง',
  too_old: 'สลิปเก่าเกินกำหนด',
  used: 'สลิปนี้ใช้ไปแล้ว',
  pending: 'ธนาคารยังส่งข้อมูลมาไม่ครบ',
  unavailable: 'ระบบตรวจสลิปไม่ว่าง',
  config: 'ตรวจอัตโนมัติไม่ได้ ต้องให้ทีมงานดูสลิป',
};
export const slipReason = (r: string | null) =>
  r ? (REASONS[r as SlipReason] ?? `ไม่ทราบสาเหตุ (${r})`) : 'ไม่ทราบสาเหตุ';

/** ตาราง CSV เปิดใน Excel ได้ (มี BOM) ช่องที่ขึ้นต้นเหมือนสูตรใส่ ' นำหน้า เพราะชื่อ LINE ใครตั้งอะไรก็ได้ */
export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^\s*[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
