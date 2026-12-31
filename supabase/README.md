# Supabase (ซิงก์ข้อมูลของเมมเบอร์)

1. สร้างโปรเจกต์ที่ supabase.com (Region: Singapore)
2. SQL Editor → รันไฟล์ใน `migrations/` ตามลำดับ (001 ถึง 021; 019 รันหลังตั้งแอดมินแล้วเท่านั้น)
3. Authentication → Providers → New provider → **Auto-discovery (OIDC)**
   - Identifier: `custom:line` · Issuer: `https://access.line.me` · ใส่ Channel ID / Channel secret จาก LINE Login channel
   - เปิด "email optional" (LINE ไม่ส่งอีเมลถ้าไม่ได้ขอสิทธิ์)
   - คัดลอก Callback URL ไปใส่ใน LINE Developers → LINE Login → Callback URL
4. Authentication → URL Configuration: Site URL `https://jigsawdays.com` และเพิ่ม Redirect URL `https://jigsawdays.com/**`
5. ใส่ Project URL และ publishable (anon) key ใน `src/config.ts` (ค่าพวกนี้เปิดเผยได้ ความปลอดภัยอยู่ที่ RLS)

## รหัสเมมเบอร์รายเดือน (ยกเลิกแล้ว)
ตั้งแต่ migration 005 กรอกรหัสรายเดือน (`member_codes`) ไม่ได้แล้ว (หมอนัทสั่ง 2026-12-10) คนที่กรอกไปแล้วใช้ได้ถึงวันหมดอายุเดิม

## รหัส Jigsawdays Pro (ใช้ครั้งเดียว 1 ปี) — หมอนัทกำหนด 2026-12-10
คนโอน 299 บาท/ปี (เดิม 250 หมอนัทเปลี่ยน 2026-12-24) ส่งสลิปทาง LINE @sappaya → ทีมงานส่งรหัสให้ 1 รหัส/คน (ทางเมมเบอร์ YouTube ตัดออกแล้ว หมอนัทสั่ง 2026-12-15; รหัส YT ที่แจกไปแล้วยังใช้ได้ตามเดิม)
- สร้างรหัสทีละชุด: SQL Editor → `select * from public.make_pass_codes(20, 'โอน 299');` ได้รหัสแบบ `ABCD-EF23`
- ดูรหัสที่ยังไม่ถูกใช้: `select code, note from public.pass_codes where used_by is null order by created_at;`
- รหัสใช้ได้ครั้งเดียว กรอกแล้วได้ 365 วันนับจากวันกรอก (ถ้ายังไม่หมดอายุ จะต่อจากวันหมดอายุเดิม)

## หน้าแอดมิน (migration 005) — https://jigsawdays.com/#admin
สร้าง/ดูรหัสได้จากหน้าเว็บ (ไม่มีลิงก์ในแอป พิมพ์ที่อยู่เอง) เข้าด้วยบัญชี LINE + รหัส 6 หลัก ดูหัวข้อย่อยด้านล่าง
- รหัสมี 2 แบบ: โอน 299 บาท (1 ปี), ทดลอง (แอดมินใส่จำนวนวันเอง 1–364 ค่าเริ่ม 60 วัน, migration 009 หมอนัทสั่ง 2026-12-15; ตั้งแต่ migration 006: สร้าง 1 รหัสต่องานบรรยาย ทุกคนในห้องกรอกรหัสเดียวกันได้ คนละ 1 บัญชี เปิดให้กรอกได้ 1–60 วัน ค่าเริ่ม 7 วัน; ได้ Pro ถึงวันนี้+จำนวนวันของรหัส ไม่บวกซ้อน) — กรอกรหัส 1 ปีทับรหัสทดลองได้ วันที่เหลือต่อให้

### เข้าด้วยบัญชี LINE + รหัส 6 หลัก (migration 018, 019)
เว็บจริงใช้ระบบนี้แล้วตั้งแต่ 2026-12-31 และปิดทางเข้าแบบรหัสผ่านแล้ว ใส่รหัสครั้งหนึ่งอยู่ได้ 12 ชั่วโมง กดออกจากระบบแอดมิน = ทุกเครื่องต้องใส่รหัสใหม่

**เพิ่มแอดมิน หรือตั้ง Authenticator ใหม่ (มือถือหาย)** ใน SQL Editor ใช้ `user_id` เท่านั้น (ดูที่ Authentication → Users) อย่าเลือกจากชื่อ LINE เพราะใครก็ตั้งชื่อซ้ำได้
1. แอดมินใหม่: `insert into public.admin_users (user_id) values ('<user_id>');`
   มือถือหาย: `delete from auth.mfa_factors where user_id = '<user_id>';`
2. ให้แอดมินล็อกอิน LINE ที่ `#admin` ค้างไว้ก่อน (จะขึ้นว่าเชื่อมต่อไม่สำเร็จ เป็นปกติ)
3. บัญชี LINE ไม่มีอีเมล Supabase จึงสร้าง QR ไม่ได้ ใส่อีเมลสมมติชั่วคราว:
   `update auth.users set email = 'admin@jigsawdays.invalid' where id = '<user_id>' and email is null;`
4. แอดมินกด "ลองใหม่" → สแกน QR → ใส่รหัส 6 หลัก
5. ลบอีเมลสมมติทันที: `update auth.users set email = null where id = '<user_id>' and email = 'admin@jigsawdays.invalid';`

- ถอดแอดมิน: `delete from public.admin_users where user_id = '<user_id>';` มีผลทันที
- ฐานใหม่หรือกู้จากไฟล์สำรองก่อน 2026-12-31: ตั้งแอดมินตามด้านบนแล้วรัน `019_admin_password_retire.sql`
- ย้อนกลับ: ย้อนโค้ดหน้าแอดมิน แล้วรัน `021_down.sql`, `020_down.sql`, `019_down.sql`, `018_down.sql` ใน `supabase/rollback/` ตามลำดับ; เทสต์: `supabase/tests/admin.sql`

### หน้าแอดมิน 5 แท็บ (migration 021) — หมอนัทขอ 2026-12-31
- ภาพรวม (เรื่องที่ต้องดูแล, ตัวเลขรวม, 12 เดือนล่าสุด, สถานะระบบ) · สมาชิก (ค้นหา, หมายเหตุ, ประวัติการได้ Pro) · รหัส (สร้าง, ปิด/เปิด) · การเงิน (สลิปที่ต้องตาม, การโอนรายเดือน, ดาวน์โหลด CSV) · ประวัติ (แอดมินทำอะไรเมื่อไร)
- ค้นหาและแบ่งหน้าที่ฐานข้อมูล ทีละ 20 รายการ จำนวนรวมนับครบเสมอ
- ปิดได้เฉพาะรหัสที่ยังกรอกได้ คนที่กรอกไปแล้วไม่กระทบ
- `admin_log` เก็บรหัสหรือชื่อ LINE ที่เกี่ยวข้อง ไม่เก็บเนื้อหาหมายเหตุ
- **รัน 021 ก่อนปล่อยหน้าเว็บรุ่นนี้** หน้าเว็บรุ่นเก่าใช้กับ 021 ได้ แต่หน้าเว็บรุ่นใหม่ใช้กับฐานเก่าไม่ได้; ย้อนกลับ: ย้อนหน้าเว็บก่อนแล้วรัน `021_down.sql`; เทสต์: `supabase/tests/console.sql`

### สิทธิ์เท่าที่จำเป็น (migration 020)
`supabase/tests/access.sql` มีรายการฟังก์ชันและตารางทั้งหมดที่คนนอก/ผู้ที่ล็อกอินเข้าถึงได้ เพิ่มของใหม่ต้อง `grant` เองและแก้รายการนี้ ไม่อย่างนั้นเทสต์ไม่ผ่าน

หน้าแอดมินเห็นแค่รหัส หมายเหตุ ชื่อ LINE ของคนที่ใช้ และวันหมดอายุ ไม่เห็นนิสัย/ไดอารี่ของใคร

## ลบข้อมูลบนคลาวด์เมื่อ Pro หมดอายุเกิน 1 เดือน (migration 007) — หมอนัทสั่ง 2026-12-14
- รัน `007_purge_lapsed.sql` ใน SQL Editor ครั้งเดียว: เปิด pg_cron และตั้งงาน `purge-lapsed-cloud-data` ทุกวันตี 3 เวลาไทย
- ลบเฉพาะแถวใน `records` ของคนที่ `member_until` + 30 วัน ผ่านไปแล้ว ไม่ลบบัญชี/โปรไฟล์ และจด `profiles.cloud_purged_at`
- ต่ออายุภายหลัง: แอปเห็น `cloud_purged_at` ใหม่ → ส่งข้อมูลในเครื่องขึ้นคลาวด์ใหม่ทั้งหมด
- ตรวจงาน: `select * from cron.job;` และประวัติ `select * from cron.job_run_details order by start_time desc limit 5;`

## สมัคร/ต่อ Pro อัตโนมัติด้วยสลิป (migration 010 + Edge Function `verify-slip`) — หมอนัทเลือก 2026-12-15
ผู้ใช้โอน 299 บาท → เข้าสู่ระบบ LINE → อัปโหลดสลิปในแอป → ตรวจกับ SlipOK → ได้ Pro 365 วันทันที (ต่อจากวันที่เหลือ) ไม่ต้องรอรหัส
รหัสจากหน้าแอดมิน (โอน/ทดลอง) ยังใช้ได้เหมือนเดิม
1. SlipOK: สมัคร แล้วสร้างสาขา (branch) แยกไว้สำหรับ Jigsawdays เท่านั้น ตั้งบัญชีรับเงินในสาขานั้น (SlipOK เช็กบัญชีผู้รับ + สลิปซ้ำให้)
2. รัน `010_slip_payments.sql` ใน SQL Editor
3. Edge Functions → Deploy a new function → ชื่อ `verify-slip` → วางไฟล์ `index.ts`, `handler.ts`, `logic.ts`, `mock.ts` จาก `supabase/functions/verify-slip/` ให้ครบ (หรือใช้ CLI: `supabase functions deploy verify-slip`)
4. Edge Functions → Secrets ใส่ (ห้ามใส่ในโค้ด repo เป็นสาธารณะ):
   - `SLIPOK_API_KEY`, `SLIPOK_BRANCH_ID` (จำเป็น)
   - `PRO_PRICE_THB` (ไม่ใส่ = 299; ตั้งเป็น 299 ให้ตรงกับ `LEVEL2_PRICE_THB` ใน `src/config.ts`), `SLIP_MAX_AGE_DAYS` (ไม่ใส่ = 3), `PRO_DAYS` (ไม่ใส่ = 365)
   - แผนทดลองหลังบ้าน (หมอนัทขอ 2026-12-16): `TEST_PRICE_THB` = 30 + `TEST_DAYS` = 30 → โอน 30 บาทได้ 30 วัน ไม่มีในหน้าแอป; ลบ `TEST_PRICE_THB` ทิ้ง = ปิด
5. บัญชีรับโอน (SCB) ใส่ไว้ใน `src/config.ts` แล้ว (ไม่มี QR: หมอนัทไม่ให้โชว์เบอร์ 2026-12-16) → เปลี่ยน `SLIP_CHECK_LIVE` เป็น `true` แอปจึงจะเปลี่ยนจาก "ขอรหัสทาง LINE" เป็น "อัปโหลดสลิป" (บัญชีใน SlipOK ต้องเป็นบัญชีเดียวกับที่พร้อมเพย์ผูกไว้)
6. **คิวตรวจสลิป (migration 012)**: รัน `012_slip_queue.sql` (เปิด pg_net + cron ทุก 2 นาที) แล้ว deploy `verify-slip` ใหม่ สลิปธนาคารที่ต้องรอ (SlipOK 1010) จะเข้าคิว แล้วระบบตรวจซ้ำเองสูงสุด 8 ครั้ง ผ่านแล้วเปิด/ต่อ Pro และลบรูปทันที
7. **รายชื่อ Pro ในหน้าแอดมิน (migration 013)**: รัน `013_admin_members.sql` เพิ่ม `profiles.last_seen_at` (จดเวลาซิงก์ล่าสุดด้วย trigger บน `records` ไม่เกินทุก 10 นาที) + `admin_note` (ผู้ใช้อ่านไม่ได้) และฟังก์ชัน `admin_list_members`, `admin_set_member_note`, `admin_list_code_uses` แอดมินเห็นแค่ชื่อ LINE/วันที่/ที่มาของ Pro
8. **จำกัดการส่งสลิป (migration 015, ตรวจความปลอดภัย 2026-12-17)**: รัน `015_slip_rate_limit.sql` แล้ว deploy `verify-slip` ใหม่ → บัญชีละไม่เกิน 5 ครั้ง/10 นาที และ 20 ครั้ง/วัน กันคนกดส่งรัว ๆ จนโควตา SlipOK หมด (ต้องรัน 015 ก่อน deploy ไม่งั้นส่งสลิปไม่ได้)
9. **คิวตรวจสลิปรุ่นใหม่ (migration 017)** ทำตามลำดับ ระบบไม่หยุดระหว่างทาง:
   1. รัน `017_slip_queue_hardening.sql`
   2. รัน `select public.install_slip_cron('<project ref>');` สร้างรหัสของงานตั้งเวลาเก็บใน Vault เอง ไม่ต้องคัดลอก (รันซ้ำ = เปลี่ยนรหัสใหม่)
   3. deploy `verify-slip` รุ่นใหม่
   - ย้อนกลับ: deploy รุ่นก่อนหน้า (ทำงานกับฐานที่รัน 017 แล้วได้) ถ้าต้องการย้อนฐานด้วยค่อยรัน `rollback/017_down.sql`
   - ทดสอบฐาน: `psql -v ON_ERROR_STOP=1 -f supabase/tests/payment.sql` (ฐานทดสอบเท่านั้น)
   - ทดสอบด้วยสลิปจำลอง: ตั้ง secret `SLIP_MOCK=on` ในโปรเจกต์ staging (ใช้กับเว็บจริงไม่ได้) แล้วส่งไฟล์ที่ข้างในเป็น JSON คำตอบของ SlipOK ไม่ต้องใส่คีย์ SlipOK
   - เปลี่ยนบัญชีรับเงิน: แก้ `RECEIVER` ใน `logic.ts`, `PAY_ACCOUNT` ใน `src/config.ts` และบัญชีใน SlipOK ให้ตรงกัน แล้ว deploy ใหม่
กติกา: ยอดต้อง 299 บาทพอดี, โอนมาไม่เกิน 3 วัน, เข้าบัญชีที่ตั้งใน SlipOK, สลิปเดียวใช้ได้ครั้งเดียว (`slip_payments.trans_ref`)
เก็บแค่เลขอ้างอิง ยอด เวลาโอน และบัญชีผู้ใช้ ไม่เก็บชื่อ/เลขบัญชีผู้โอน
ดูรายการ: `select s.*, p.display_name from public.slip_payments s left join public.profiles p using (user_id) order by s.created_at desc;`

## กรอกรหัสก่อนเข้าสู่ระบบ (migration 011) — หมอนัทขอ 2026-12-16
- รัน `011_check_code.sql` ใน SQL Editor ครั้งเดียว: เพิ่มฟังก์ชัน `check_pass_code` ให้หน้า Sync & Share ตรวจรหัสและบอกจำนวนวันได้ก่อนล็อกอิน LINE (แค่ดู ไม่ใช้รหัส)
- ยังไม่รัน = แอปยังใช้ได้ แค่ไม่บอกจำนวนวันก่อนล็อกอิน (ตรวจและบอกวันหลังล็อกอินแทน)

## สำรองฐานข้อมูลอัตโนมัติ
GitHub Actions สำรองแบบเข้ารหัสทุกสัปดาห์ เก็บ 4 ชุดล่าสุด ดูวิธีตั้งค่าและกู้คืนใน `docs/db-backup.md`

## รหัส Pro ตัวเล็ก (migration 016) — หมอนัทขอ 2026-12-17
รัน `016_lowercase_codes.sql` → รหัสที่สร้างใหม่ในหน้าแอดมินเป็นตัวเล็ก a–z + เลข 2–9 (ไม่มี i l o 0 1 ที่ดูสับสน) เช่น `abcd-2345`; กรอกรหัสได้ทั้งตัวเล็ก/ตัวใหญ่ มีช่องว่างหรือขีดก็ได้ รหัสตัวใหญ่ที่แจกไปแล้วยังใช้ได้ (ยังไม่รัน 016 = รหัสใหม่ยังเป็นตัวใหญ่ แต่กรอกตัวเล็กก็ใช้ได้อยู่แล้ว)
