# Supabase (ซิงก์ข้อมูลของเมมเบอร์)

1. สร้างโปรเจกต์ที่ supabase.com (Region: Singapore)
2. SQL Editor → รันไฟล์ใน `migrations/` ตามลำดับ (001, 002, 003, 004)
3. Authentication → Providers → New provider → **Auto-discovery (OIDC)**
   - Identifier: `custom:line` · Issuer: `https://access.line.me` · ใส่ Channel ID / Channel secret จาก LINE Login channel
   - เปิด "email optional" (LINE ไม่ส่งอีเมลถ้าไม่ได้ขอสิทธิ์)
   - คัดลอก Callback URL ไปใส่ใน LINE Developers → LINE Login → Callback URL
4. Authentication → URL Configuration: Site URL `https://jigsawdays.com` และเพิ่ม Redirect URL `https://jigsawdays.com/**`
5. ใส่ Project URL และ publishable (anon) key ใน `src/config.ts` (ค่าพวกนี้เปิดเผยได้ ความปลอดภัยอยู่ที่ RLS)

## รหัสเมมเบอร์รายเดือน
Table Editor → `member_codes` → Insert row: `code` = รหัสใหม่, `valid_until` = วันสุดท้ายที่ใช้ได้ (เช่น 2027-01-31)
แล้วโพสต์รหัสในโพสต์เฉพาะเมมเบอร์ YouTube สิทธิ์ของคนที่กรอกจะอยู่ถึง `valid_until`

## รหัส Jigsawdays Pro (ใช้ครั้งเดียว 1 ปี) — หมอนัทกำหนด 2026-12-10
คนโอน 200 บาท/ปี (ส่งสลิป) หรือเมมเบอร์ YouTube Nosickhandup (ส่งชื่อผู้ใช้) ทัก LINE @sappaya → ทีมงานส่งรหัสให้ 1 รหัส/คน
- สร้างรหัสทีละชุด: SQL Editor → `select * from public.make_pass_codes(20, 'โอน 200');` (หรือ `'YT'`) ได้รหัสแบบ `ABCD-EF23`
- ดูรหัสที่ยังไม่ถูกใช้: `select code, note from public.pass_codes where used_by is null order by created_at;`
- รหัสใช้ได้ครั้งเดียว กรอกแล้วได้ 365 วันนับจากวันกรอก (ถ้ายังไม่หมดอายุ จะต่อจากวันหมดอายุเดิม)
- รหัสรายเดือนแบบเดิม (`member_codes`) ยังใช้ได้

## หน้าแอดมินในแอป (migration 005)
สร้าง/ดูรหัสได้จากแอปเลย ไม่ต้องเข้า SQL Editor: Sync & Share → ปุ่ม "🔑 หน้าแอดมิน: สร้างรหัส Pro" (เห็นเฉพาะแอดมิน)
1. รัน `005_admin.sql` ใน SQL Editor
2. ตั้งตัวเองเป็นแอดมินครั้งเดียว (ต้องล็อกอิน LINE ในแอปมาก่อน):
   `insert into public.admins (user_id) select user_id from public.profiles where display_name = 'ชื่อ LINE ของหมอ';`
   (เช็กก่อนด้วย `select user_id, display_name from public.profiles;`)
3. เปิดแอปใหม่ ปุ่มแอดมินจะขึ้นในการ์ด Jigsawdays Pro
หน้าแอดมินเห็นแค่รหัส หมายเหตุ ชื่อ LINE ของคนที่ใช้ และวันหมดอายุ ไม่เห็นนิสัย/ไดอารี่ของใคร
