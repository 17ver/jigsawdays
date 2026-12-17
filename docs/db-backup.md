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
```bash
unzip jigsawdays-db-YYYY-MM-DD.zip
gpg --decrypt jigsawdays-db-YYYY-MM-DD.tar.gz.gpg > backup.tar.gz   # ใส่ BACKUP_PASSPHRASE
tar -xzf backup.tar.gz     # ได้ roles.sql schema.sql data.sql
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql --dbname "<URI ของโปรเจกต์ Supabase ใหม่>"
```
(ขั้นตอนตามคู่มือ Supabase "Backup and Restore using the CLI") แนะนำกู้ลงโปรเจกต์ใหม่ก่อน ตรวจแล้วค่อยสลับ `src/config.ts`
ลบไฟล์ที่ถอดรหัสแล้วทิ้งทันทีหลังใช้

## ข้อควรรู้
- GitHub หยุดงานตามเวลาเองถ้า repo สาธารณะไม่มีความเคลื่อนไหวเกิน 60 วัน (จะมีอีเมลเตือน) กดเปิดใหม่ได้ในแท็บ Actions
- ถ้ารอบไหนล้มเหลว GitHub ส่งอีเมลแจ้งเจ้าของ repo
- ข้อมูลผู้ใช้ทุกคนยังอยู่ในเครื่องของเขาเองด้วย ถ้าคลาวด์หาย ผู้ใช้ Pro ล็อกอินใหม่แล้วแอปส่งข้อมูลขึ้นให้อีกรอบ
