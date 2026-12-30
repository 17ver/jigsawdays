// ค่าการเชื่อมต่อ Supabase — เปิดเผยได้ (publishable key) ความปลอดภัยอยู่ที่ Row Level Security
// ว่างไว้ = ปิดระบบเข้าร่วม/ซิงก์ แอปทำงานแบบในเครื่องอย่างเดียว
import { resolveAppEnvironment } from './lib/environment';

export const IS_STAGING_BUILD = import.meta.env.MODE === 'staging';
export const APP_ENV = resolveAppEnvironment(typeof window === 'undefined' ? '' : window.location.hostname, import.meta.env.MODE);
export const IS_STAGING = APP_ENV === 'staging';
export const IS_PRODUCTION = APP_ENV === 'production';
// Build-time selection: the staging bundle must never contain the production connection credentials.
const BUILD_URL = IS_STAGING_BUILD ? 'https://fbahhwksbrweteydvpfn.supabase.co' : 'https://ofwaakudifnpnxdnbbjz.supabase.co';
const BUILD_KEY = IS_STAGING_BUILD ? 'sb_publishable_47LCL5G0I18HBQnzt3kPUg_xmyWduAu' : 'sb_publishable_UEKb-ZZmnU6vFFD7XiLSWg_ftpTsN9o';
export const SUPABASE_URL = APP_ENV === 'offline' ? '' : BUILD_URL;
export const SUPABASE_ANON_KEY = APP_ENV === 'offline' ? '' : BUILD_KEY;
/** ชื่อ provider ที่ตั้งใน Supabase (Custom OIDC) */
export const LINE_PROVIDER = 'custom:line';

export const cloudEnabled = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** LINE OA สำหรับขอรหัส Jigsawdays Pro (ส่งสลิป 299 บาท/ปี) */
export const LINE_OA_URL = 'https://line.me/R/ti/p/@sappaya';
export const LEVEL2_PRICE_THB = 299; // เดิม 250 หมอนัทเปลี่ยน 2026-12-24 (ฝั่งตรวจสลิปตั้ง secret PRO_PRICE_THB ให้ตรงกัน)

/** เปลี่ยนเป็น true หลัง deploy Edge Function verify-slip + ใส่ Secrets ของ SlipOK แล้ว (ดู supabase/README.md) */
export const SLIP_CHECK_LIVE = IS_PRODUCTION; // เปิดแล้ว 2026-12-16 (หมอนัทตั้งค่า Supabase ครบ)

/**
 * บัญชีรับโอน Jigsawdays Pro ที่โชว์ในแอป (ข้อมูลนี้เปิดเผยได้ ใครโอนก็ต้องเห็นอยู่แล้ว)
 * ใส่ค่าแล้ว = เปิดระบบ "อัปโหลดสลิป ตรวจอัตโนมัติ" (Edge Function verify-slip + SlipOK, migration 010; หมอนัทเลือก 2026-12-15)
 * null = ยังไม่เปิด ใช้วิธีเดิม: ส่งสลิปทาง LINE @sappaya แล้วรอรหัส
 */
export const PAY_ACCOUNT: { bank: string; number: string; name: string; qr?: string } | null = SLIP_CHECK_LIVE
  ? {
      bank: 'ไทยพาณิชย์ (SCB)',
      number: '068-4-02571-5',
      name: 'Nuttapon Wasigdilok',
      // ไม่ใช้ QR พร้อมเพย์เบอร์โทร: QR ฝังเบอร์เต็มไว้ (หมอนัท 2026-12-16) ใส่ qr: '<ไฟล์ใน public/>' ได้ถ้ามี QR ที่ไม่มีเบอร์
    }
  : null;
