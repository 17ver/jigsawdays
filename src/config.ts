// ค่าการเชื่อมต่อ Supabase — เปิดเผยได้ (publishable key) ความปลอดภัยอยู่ที่ Row Level Security
// ว่างไว้ = ปิดระบบเข้าร่วม/ซิงก์ แอปทำงานแบบในเครื่องอย่างเดียว
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
/** ชื่อ provider ที่ตั้งใน Supabase (Custom OIDC) */
export const LINE_PROVIDER = 'custom:line';

export const cloudEnabled = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
