# Supabase (ซิงก์ข้อมูลของเมมเบอร์)

1. สร้างโปรเจกต์ที่ supabase.com (Region: Singapore)
2. SQL Editor → รันไฟล์ใน `migrations/` ตามลำดับ (001 ถึง 009)
3. Authentication → Providers → New provider → **Auto-discovery (OIDC)**
   - Identifier: `custom:line` · Issuer: `https://access.line.me` · ใส่ Channel ID / Channel secret จาก LINE Login channel
   - เปิด "email optional" (LINE ไม่ส่งอีเมลถ้าไม่ได้ขอสิทธิ์)
   - คัดลอก Callback URL ไปใส่ใน LINE Developers → LINE Login → Callback URL
4. Authentication → URL Configuration: Site URL `https://jigsawdays.com` และเพิ่ม Redirect URL `https://jigsawdays.com/**`
5. ใส่ Project URL และ publishable (anon) key ใน `src/config.ts` (ค่าพวกนี้เปิดเผยได้ ความปลอดภัยอยู่ที่ RLS)

## รหัสเมมเบอร์รายเดือน (ยกเลิกแล้ว)
ตั้งแต่ migration 005 กรอกรหัสรายเดือน (`member_codes`) ไม่ได้แล้ว (หมอนัทสั่ง 2026-12-10) คนที่กรอกไปแล้วใช้ได้ถึงวันหมดอายุเดิม

## รหัส Jigsawdays Pro (ใช้ครั้งเดียว 1 ปี) — หมอนัทกำหนด 2026-12-10
คนโอน 250 บาท/ปี ส่งสลิปทาง LINE @sappaya → ทีมงานส่งรหัสให้ 1 รหัส/คน (ทางเมมเบอร์ YouTube ตัดออกแล้ว หมอนัทสั่ง 2026-12-15; รหัส YT ที่แจกไปแล้วยังใช้ได้ตามเดิม)
- สร้างรหัสทีละชุด: SQL Editor → `select * from public.make_pass_codes(20, 'โอน 250');` ได้รหัสแบบ `ABCD-EF23`
- ดูรหัสที่ยังไม่ถูกใช้: `select code, note from public.pass_codes where used_by is null order by created_at;`
- รหัสใช้ได้ครั้งเดียว กรอกแล้วได้ 365 วันนับจากวันกรอก (ถ้ายังไม่หมดอายุ จะต่อจากวันหมดอายุเดิม)

## หน้าแอดมิน (migration 005) — https://jigsawdays.com/#admin
สร้าง/ดูรหัสได้จากหน้าเว็บ เข้าด้วยชื่อผู้ใช้ + รหัสผ่าน (ไม่มีลิงก์ในแอป พิมพ์ที่อยู่เอง)
1. รัน `005_admin.sql` ใน SQL Editor
2. ตั้งบัญชีแอดมิน (รันใน SQL Editor เท่านั้น อย่าเก็บรหัสผ่านใน repo เพราะ repo เป็นสาธารณะ):
   `select public.set_admin_password('sappaya', 'รหัสผ่านอย่างน้อย 10 ตัว');`
   รันซ้ำด้วยรหัสใหม่ = เปลี่ยนรหัสผ่าน (ทุกเครื่องที่เข้าไว้จะถูกออก)
3. รหัสมี 2 แบบ: โอน 250 บาท (1 ปี), ทดลอง (แอดมินใส่จำนวนวันเอง 1–364 ค่าเริ่ม 60 วัน, migration 009 หมอนัทสั่ง 2026-12-15; ตั้งแต่ migration 006: สร้าง 1 รหัสต่องานบรรยาย ทุกคนในห้องกรอกรหัสเดียวกันได้ คนละ 1 บัญชี เปิดให้กรอกได้ 1–60 วัน ค่าเริ่ม 7 วัน; ได้ Pro ถึงวันนี้+จำนวนวันของรหัส ไม่บวกซ้อน) — กรอกรหัส 1 ปีทับรหัสทดลองได้ วันที่เหลือต่อให้
4. เข้าแล้วอยู่ได้ 12 ชั่วโมง; ใส่ผิดรวมกัน 10 ครั้งใน 15 นาที ระบบล็อก 15 นาที
หน้าแอดมินเห็นแค่รหัส หมายเหตุ ชื่อ LINE ของคนที่ใช้ และวันหมดอายุ ไม่เห็นนิสัย/ไดอารี่ของใคร

## ลบข้อมูลบนคลาวด์เมื่อ Pro หมดอายุเกิน 1 เดือน (migration 007) — หมอนัทสั่ง 2026-12-14
- รัน `007_purge_lapsed.sql` ใน SQL Editor ครั้งเดียว: เปิด pg_cron และตั้งงาน `purge-lapsed-cloud-data` ทุกวันตี 3 เวลาไทย
- ลบเฉพาะแถวใน `records` ของคนที่ `member_until` + 30 วัน ผ่านไปแล้ว ไม่ลบบัญชี/โปรไฟล์ และจด `profiles.cloud_purged_at`
- ต่ออายุภายหลัง: แอปเห็น `cloud_purged_at` ใหม่ → ส่งข้อมูลในเครื่องขึ้นคลาวด์ใหม่ทั้งหมด
- ตรวจงาน: `select * from cron.job;` และประวัติ `select * from cron.job_run_details order by start_time desc limit 5;`
