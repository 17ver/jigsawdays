// ค่าการเชื่อมต่อ Supabase — เปิดเผยได้ (publishable key) ความปลอดภัยอยู่ที่ Row Level Security
// ว่างไว้ = ปิดระบบเข้าร่วม/ซิงก์ แอปทำงานแบบในเครื่องอย่างเดียว
export const SUPABASE_URL = 'https://ofwaakudifnpnxdnbbjz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_UEKb-ZZmnU6vFFD7XiLSWg_ftpTsN9o';
/** ชื่อ provider ที่ตั้งใน Supabase (Custom OIDC) */
export const LINE_PROVIDER = 'custom:line';

export const cloudEnabled = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** ลิงก์สมัครเมมเบอร์ช่อง YouTube Nosickhandup ของสัปปายะ (หน้า /join ของช่อง) — ว่าง = ซ่อนปุ่มสมัคร */
export const YOUTUBE_JOIN_URL = 'https://www.youtube.com/@Nosickhandup/join';
