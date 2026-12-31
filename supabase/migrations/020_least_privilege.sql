-- สิทธิ์เท่าที่จำเป็น: แอปใช้งานได้เหมือนเดิมทุกอย่าง
-- รันซ้ำได้ / ย้อนกลับด้วย supabase/rollback/020_down.sql / เทสต์ supabase/tests/access.sql
begin;

-- ตาราง: ผู้ที่ล็อกอินอ่าน/เขียน/ลบได้แค่ records ของตัวเอง และอ่านโปรไฟล์ของตัวเอง (RLS ยังเปิดเหมือนเดิม)
revoke truncate, references, trigger on public.records from authenticated;
revoke insert, update, delete, truncate, references, trigger on public.profiles from authenticated;

-- ถามสถานะ Pro ได้เฉพาะของตัวเอง (นโยบายของ records ส่ง auth.uid() มาอยู่แล้ว)
create or replace function public.is_member(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = p_user
      and user_id = (select auth.uid())
      and member_until >= (now() at time zone 'Asia/Bangkok')::date
  );
$$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;

-- ฟังก์ชันแอดมิน: ต้องล็อกอินก่อนถึงเรียกได้ (admin_check ข้างในตรวจว่าเป็นแอดมินอีกชั้น)
revoke all on function
  public.admin_list_code_uses(text, text), public.admin_list_members(text), public.admin_list_pass_codes(text, int),
  public.admin_list_slip_payments(text, int), public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_set_member_note(text, uuid, text), public.admin_stats(text)
from public, anon;

-- ฟังก์ชันของ trigger ไม่ต้องมีใครเรียกตรง
revoke all on function public.records_lww() from public, anon, authenticated;
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

-- ของใหม่ที่จะสร้างต่อไป: ปิดไว้ก่อน เปิดทีละรายการเมื่อจำเป็น
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

commit;
