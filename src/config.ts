// ค่าการเชื่อมต่อ Supabase — เปิดเผยได้ (publishable key) ความปลอดภัยอยู่ที่ Row Level Security
// ว่างไว้ = ปิดระบบเข้าร่วม/ซิงก์ แอปทำงานแบบในเครื่องอย่างเดียว
export const SUPABASE_URL = 'https://ofwaakudifnpnxdnbbjz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_UEKb-ZZmnU6vFFD7XiLSWg_ftpTsN9o';
/** ชื่อ provider ที่ตั้งใน Supabase (Custom OIDC) */
export const LINE_PROVIDER = 'custom:line';

export const cloudEnabled = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** LINE OA สำหรับขอรหัส Jigsawdays Pro (ส่งสลิป 250 บาท/ปี) */
export const LINE_OA_URL = 'https://line.me/R/ti/p/@sappaya';
export const LEVEL2_PRICE_THB = 250;
