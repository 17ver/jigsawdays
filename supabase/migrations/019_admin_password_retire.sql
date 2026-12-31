-- ปิดทางเข้าแอดมินแบบชื่อผู้ใช้ + รหัสผ่าน
-- รันหลังแอดมินเข้าด้วยบัญชี + รหัส 6 หลัก (018) บนเว็บนั้นได้จริงแล้วเท่านั้น ย้อนกลับด้วย supabase/rollback/019_down.sql
begin;
do $$
begin
  if not exists (select 1 from public.admin_users a join auth.mfa_factors f on f.user_id = a.user_id
                 where f.factor_type = 'totp' and f.status = 'verified') then
    raise exception 'ยังไม่มีแอดมินที่ตั้ง Authenticator แล้ว ปิดทางเข้าเดิมไม่ได้';
  end if;
end;
$$;
revoke all on function public.admin_login(text, text), public.admin_logout(text) from public, anon, authenticated;
delete from public.admin_sessions;
commit;
