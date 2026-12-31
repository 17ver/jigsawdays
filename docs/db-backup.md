# สำรองฐานข้อมูล Supabase อัตโนมัติ (รายสัปดาห์)

ไฟล์ workflow: `.github/workflows/db-backup.yml`

## ทำงานอย่างไร
- ทุกคืนวันเสาร์ 03:30 เวลาไทย GitHub Actions ดึงข้อมูลทั้งฐาน (roles, schema, data) ด้วย `supabase db dump`
- บีบอัดแล้ว **เข้ารหัสด้วย gpg (AES-256)** ด้วยรหัสผ่านที่หมอนัทตั้งเอง ก่อนเก็บ ไฟล์ที่ไม่เข้ารหัสถูกลบทิ้งทันทีในเครื่องรัน
- เก็บเป็น artifact ของ workflow ชื่อ `jigsawdays-db-YYYY-MM-DD` อยู่ได้ 28 วัน = มีชุดล่าสุดราว 4 ชุดเสมอ ชุดเก่ากว่านั้น GitHub ลบให้เอง (ไม่ทับไฟล์เดิม เพื่อให้ถ้าชุดใหม่เสีย ยังมีชุดก่อนหน้า)
- repo เป็นสาธารณะ คนที่ล็อกอิน GitHub อาจโหลดไฟล์ artifact ได้ แต่ได้แค่ไฟล์ที่เข้ารหัส เปิดไม่ได้ถ้าไม่มีรหัสผ่าน จึงต้องตั้งรหัสผ่านยาวและเดายาก
- ไม่ส่งขึ้น Google Drive หรือที่อื่น (ไดอารี่อาจเป็นข้อมูลสุขภาพ ตาม PDPA)
- ไม่รวมรูปใน Supabase Storage (สลิปถูกลบหลังตรวจอยู่แล้ว)

## ตั้งค่าครั้งเดียว (หมอนัททำเอง)
1. Supabase → Project → ปุ่ม **Connect** → แท็บ **Session pooler** → คัดลอก URI
   (`postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-....pooler.supabase.com:5432/postgres`) แล้วใส่รหัสผ่านฐานข้อมูลแทน `[YOUR-PASSWORD]`
   ใช้ Session pooler เพราะเครื่องของ GitHub ต่อแบบ Direct (IPv6) ไม่ได้
2. GitHub → repo `17ver/jigsawdays` → Settings → Secrets and variables → Actions → **New repository secret**
   - `SUPABASE_DB_URL` = URI จากข้อ 1
   - `BACKUP_PASSPHRASE` = รหัสผ่านยาว ๆ อย่างน้อย 16 ตัว (เช่น 5–6 คำสุ่มต่อกัน) **จดเก็บไว้ในที่ปลอดภัย** ถ้าลืม จะเปิดไฟล์สำรองไม่ได้เลย
3. ทดสอบ: แท็บ Actions → "Weekly database backup" → **Run workflow** แล้วดูว่าขึ้นเขียวและมีไฟล์ใน Artifacts

## หาไฟล์สำรอง
แท็บ Actions → "Weekly database backup" → คลิกรอบที่ต้องการ → ท้ายหน้า **Artifacts** → ดาวน์โหลด (ได้ .zip ที่มีไฟล์ `.tar.gz.gpg` ข้างใน)

## กู้คืน (ใช้เมื่อฐานข้อมูลเสียจริง)
ถ้าข้อมูลหายแค่ผู้ใช้บางคน อย่าใช้หัวข้อนี้ ให้ใช้ `docs/restore-one-user.md`

กู้ลง **โปรเจกต์ Supabase ใหม่** เสมอ ตรวจให้ผ่านก่อน แล้วค่อยสลับแอปไปใช้ ห้ามกู้ทับฐานเดิม
ทำตามลำดับ อย่าข้ามข้อ 2 (ถ้าข้าม สิทธิ์ในฐานใหม่จะไม่ตรงกับฐานเดิม และข้อ 4 จะหยุดเตือน)

1. **เปิดไฟล์สำรอง**
   ```bash
   unzip jigsawdays-db-YYYY-MM-DD.zip
   gpg --decrypt jigsawdays-db-YYYY-MM-DD.tar.gz.gpg > backup.tar.gz   # ใส่ BACKUP_PASSPHRASE
   tar -xzf backup.tar.gz     # ได้ roles.sql schema.sql data.sql
   ```
2. **ปิดสิทธิ์อัตโนมัติของโปรเจกต์ใหม่ ก่อนกู้** (อย่าเพิ่งตั้ง LINE หรือรัน migration ในโปรเจกต์ใหม่ เพราะข้อมูลจะชนกัน)
   ```bash
   psql -f supabase/restore/before.sql --dbname "<URI ของโปรเจกต์ใหม่>"
   ```
3. **กู้ข้อมูล** (ล้มเหลว = ไม่มีอะไรถูกเขียน แก้แล้วรันใหม่ได้)
   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "<URI ของโปรเจกต์ใหม่>"
   ```
4. **ตรวจสิทธิ์ + ตั้งงานตั้งเวลา + ให้แอปส่งข้อมูลที่ขาดขึ้นมา** ถ้าขึ้น "สิทธิ์หลุด" ให้หยุด ลบโปรเจกต์นี้แล้วเริ่มข้อ 2 ใหม่
   ```bash
   psql -v project_ref=<ref ของโปรเจกต์ใหม่> -f supabase/restore/after.sql --dbname "<URI ของโปรเจกต์ใหม่>"
   ```
   ต้องเห็นงานตั้งเวลา 3 ตัว และจำนวนผู้ใช้/บันทึกใกล้เคียงที่ควรเป็น
5. **ตั้งค่าที่ไม่ได้อยู่ในไฟล์สำรอง** ในหน้า Supabase ของโปรเจกต์ใหม่ (รายละเอียดใน `supabase/README.md`)
   - Authentication → URL Configuration: Site URL `https://jigsawdays.com`, Redirect URL `https://jigsawdays.com/**`
   - Authentication → Providers: ตรวจ `custom:line` ชื่อต้องเหมือนเดิม ไม่งั้นผู้ใช้เดิมจะกลายเป็นบัญชีใหม่ และใส่ Channel secret ของ LINE ใหม่
   - LINE Developers → LINE Login → Callback URL: เพิ่มของโปรเจกต์ใหม่ `https://<ref>.supabase.co/auth/v1/callback`
   - Authentication → Providers: ปิด **Email** (แอปใช้ LINE อย่างเดียว)
   - หน้าแอดมิน: ถ้าเข้าไม่ได้หลังกู้คืน ให้ตั้ง Authenticator ใหม่ตามหัวข้อมือถือหายใน `supabase/README.md`
   - Edge Functions: deploy `verify-slip` (ปิด Verify JWT) และใส่ Secrets ของ SlipOK ใหม่ทั้งชุด
6. **สลับแอป** ผ่าน PR: `SUPABASE_URL` กับ `SUPABASE_ANON_KEY` ใน `src/config.ts` **และ** ที่อยู่ Supabase ทั้ง 2 จุด (https, wss) ในบรรทัด `connect-src` ของ `vite.config.ts` ถ้าลืมไฟล์หลัง แอปจะต่อคลาวด์ไม่ได้
7. **ทดสอบ** ล็อกอิน LINE, ซิงก์ Pro และหน้าแอดมิน แล้วแก้ secret `SUPABASE_DB_URL` ใน GitHub ให้ชี้โปรเจกต์ใหม่ กด Run workflow ดูว่าสำรองได้
8. **ลบไฟล์ที่ถอดรหัสแล้วทิ้งทันที** (`backup.tar.gz` และไฟล์ .sql ทั้ง 3)

ผู้ใช้ทุกคนต้องล็อกอิน LINE ใหม่หนึ่งครั้ง ข้อมูลในเครื่องไม่หาย ถ้าแอปถามเรื่องรวมข้อมูล ให้บอกผู้ใช้เลือก **รวม**
(ทดลองข้อ 1–4 ด้วยข้อมูลสมมติแล้วเมื่อ 2026-12-31: ข้อมูลครบและสิทธิ์ตรงกับต้นฉบับ ข้อ 5–7 ยังไม่เคยลองจริง)

## ย้อนกลับเมื่อขึ้นรุ่นใหม่แล้วมีปัญหา (ฐานข้อมูลไม่เสีย)
เลือกข้อที่ตรงกับสิ่งที่เปลี่ยน ทำทีละข้อแล้วตรวจเว็บก่อนทำข้อถัดไป
- **หน้าเว็บ**: Cloudflare → Workers & Pages → `jigsawdays` → Deployments → รุ่นก่อนหน้าที่ใช้ได้ → **Rollback to this deployment** แล้วเปิด PR ย้อนโค้ด (Revert) ใน GitHub ไม่งั้น merge ครั้งต่อไปจะพารุ่นที่มีปัญหากลับมา
- **ฐานข้อมูล**: กด Run workflow สำรองก่อน แล้วรันไฟล์ของ migration นั้นใน `supabase/rollback/` จากเลขมากไปน้อย (มีตั้งแต่ 017) อ่านหมายเหตุบนหัวไฟล์ก่อนรัน
- **ฟังก์ชันตรวจสลิป**: deploy `supabase/functions/verify-slip` จาก commit ก่อนหน้า ถ้าย้อน migration 017 ด้วย ให้ย้อนฟังก์ชันก่อน
- ห้ามปิด Row Level Security และห้ามกู้ไฟล์สำรองทับฐานจริงเพื่อแก้ปัญหาหน้าเว็บ

## ข้อควรรู้
- GitHub หยุดงานตามเวลาเองถ้า repo สาธารณะไม่มีความเคลื่อนไหวเกิน 60 วัน (จะมีอีเมลเตือน) กดเปิดใหม่ได้ในแท็บ Actions
- ถ้ารอบไหนล้มเหลว GitHub ส่งอีเมลแจ้งเจ้าของ repo
- สำรองสัปดาห์ละครั้ง ข้อมูลบนคลาวด์หลังวันสำรอง (ไม่เกินราว 7 วัน) จะไม่อยู่ในไฟล์ แต่ยังอยู่ในเครื่องของผู้ใช้ ข้อ 4 ทำให้แอปส่งกลับขึ้นมาตอนผู้ใช้ Pro เปิดแอปครั้งถัดไป คนที่เครื่องหายในช่วงนั้นจะเสียข้อมูลส่วนนี้
