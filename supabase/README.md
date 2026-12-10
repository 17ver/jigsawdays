# Supabase (ซิงก์ข้อมูลของเมมเบอร์)

1. สร้างโปรเจกต์ที่ supabase.com (Region: Singapore)
2. SQL Editor → รันไฟล์ใน `migrations/` ตามลำดับ (001, 002, 003)
3. Authentication → Providers → New provider → **Auto-discovery (OIDC)**
   - Identifier: `custom:line` · Issuer: `https://access.line.me` · ใส่ Channel ID / Channel secret จาก LINE Login channel
   - เปิด "email optional" (LINE ไม่ส่งอีเมลถ้าไม่ได้ขอสิทธิ์)
   - คัดลอก Callback URL ไปใส่ใน LINE Developers → LINE Login → Callback URL
4. Authentication → URL Configuration: Site URL `https://jigsawdays.com` และเพิ่ม Redirect URL `https://jigsawdays.com/**`
5. ใส่ Project URL และ publishable (anon) key ใน `src/config.ts` (ค่าพวกนี้เปิดเผยได้ ความปลอดภัยอยู่ที่ RLS)

## รหัสเมมเบอร์รายเดือน
Table Editor → `member_codes` → Insert row: `code` = รหัสใหม่, `valid_until` = วันสุดท้ายที่ใช้ได้ (เช่น 2027-01-31)
แล้วโพสต์รหัสในโพสต์เฉพาะเมมเบอร์ YouTube สิทธิ์ของคนที่กรอกจะอยู่ถึง `valid_until`
