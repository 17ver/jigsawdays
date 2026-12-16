-- ตรวจรหัส Pro ก่อนเข้าสู่ระบบ (หมอนัทขอ 2026-12-16): หน้า Sync & Share มีปุ่ม "กรอกรหัส"
-- กรอกแล้วบอกว่าใช้ได้กี่วัน แล้วพาไปเข้าสู่ระบบด้วย LINE (หลังเข้าสู่ระบบ แอปเรียก redeem_member_code ใช้รหัสจริง)
-- ฟังก์ชันนี้แค่ดู ไม่ใช้รหัส ไม่บอกข้อมูลอื่น: คืนจำนวนวัน หรือ null ถ้ารหัสไม่ถูก/ถูกใช้แล้ว/พ้นช่วงกรอก
-- รหัสสุ่ม 8 ตัวจาก 31 ตัวอักษร (~8.5 แสนล้านแบบ) เดาสุ่มไม่ได้ในทางปฏิบัติ

create or replace function public.check_pass_code(p_code text)
returns int language sql stable security definer set search_path = '' as $$
  select c.days from public.pass_codes c
  where replace(c.code, '-', '') = upper(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9]', '', 'g'))
    and (
      (c.shared and c.redeem_until >= (now() at time zone 'Asia/Bangkok')::date)
      or (not c.shared and c.used_by is null)
    )
  limit 1;
$$;

revoke all on function public.check_pass_code(text) from public;
grant execute on function public.check_pass_code(text) to anon, authenticated;
