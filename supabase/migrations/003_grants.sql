-- สิทธิ์ตารางสำหรับผู้ที่ล็อกอิน (เผื่อโปรเจกต์ที่ไม่ได้เปิด "Grant API access" อัตโนมัติ)
-- การเข้าถึงจริงยังถูกจำกัดด้วย Row Level Security ใน 001/002
revoke all on public.records, public.profiles, public.member_codes from anon;
grant select, insert, update, delete on public.records to authenticated;
grant select on public.profiles to authenticated;
revoke all on public.member_codes from authenticated;
