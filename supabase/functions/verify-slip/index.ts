// Edge Function: ตรวจสลิปโอน 299 บาทกับ SlipOK แล้วเปิด Jigsawdays Pro 365 วันให้ทันที (หมอนัทเลือก 2026-12-15)
// คีย์ลับอยู่ใน Supabase → Edge Functions → Secrets เท่านั้น ห้ามใส่ในโค้ด (repo เป็นสาธารณะ)
//   SLIPOK_API_KEY, SLIPOK_BRANCH_ID (จำเป็น)
//   PRO_PRICE_THB (ไม่ใส่ = 299; เดิม 250 หมอนัทเปลี่ยน 2026-12-24), SLIP_MAX_AGE_DAYS (ไม่ใส่ = 3), PRO_DAYS (ไม่ใส่ = 365)
//   TEST_PRICE_THB + TEST_DAYS: แผนทดลองหลังบ้าน (หมอนัทขอ 2026-12-16 เช่น 30 บาท = 30 วัน) ไม่มีในหน้าแอป
//     ลบ secret TEST_PRICE_THB ทิ้ง = ปิดแผนนี้
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
// สลิปที่ธนาคารยังให้รอ (SlipOK 1010) → เก็บเข้าคิว slip_queue (migration 012) แล้วตอบ reason 'queued'
//   cron ส่ง {"process": true} พร้อมรหัสยืนยันมาทุก 2 นาที → ตรวจคิวที่ถึงเวลาเอง ลูกค้าไม่ต้องส่งซ้ำ (หมอนัทขอ 2026-12-16)
//   รหัสยืนยันอยู่ใน Supabase Vault ฐานข้อมูลสร้างและตรวจเอง (migration 017) ไม่ต้องคัดลอกมาใส่ที่นี่
// ตัวจัดการคำขออยู่ใน handler.ts (มีเทสต์) ไฟล์นี้แค่ต่อกับ Deno/Supabase
import { createClient } from 'npm:@supabase/supabase-js@2';
import { makeHandler, type AdminClient } from './handler.ts';
import { mockAllowed, mockSlipOk } from './mock.ts';

const env = (name: string) => Deno.env.get(name);
const url = env('SUPABASE_URL')!;
const admin = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

// สลิปจำลอง: ใช้ได้เฉพาะโปรเจกต์ทดสอบ (ตรวจจากที่อยู่โปรเจกต์) บนเว็บจริงเปิดไม่ได้แม้ตั้งค่าผิด
const mock = mockAllowed(url, env('SLIP_MOCK'));

Deno.serve(
  makeHandler({
    admin: admin as unknown as AdminClient,
    env: mock ? (n) => (n === 'SLIPOK_API_KEY' || n === 'SLIPOK_BRANCH_ID' ? 'mock' : env(n)) : env,
    fetch: mock ? mockSlipOk : fetch,
  }),
);
