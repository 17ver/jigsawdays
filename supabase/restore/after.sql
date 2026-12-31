-- รันกับโปรเจกต์ Supabase ใหม่ "หลัง" กู้ข้อมูล (ดู docs/db-backup.md)
-- ใช้: psql -v project_ref=<ref ของโปรเจกต์ใหม่> -f supabase/restore/after.sql --dbname "<URI>"
\set ON_ERROR_STOP on
-- ไฟล์สำรองอาจเก่ากว่า migration 017–021 ซึ่งแอปและ verify-slip รุ่นปัจจุบันต้องใช้ (รันซ้ำได้)
\ir ../migrations/017_slip_queue_hardening.sql
\ir ../migrations/018_admin_mfa.sql
\ir ../migrations/020_least_privilege.sql
\ir ../migrations/021_admin_console.sql
begin;
-- ทางเข้าแอดมินแบบรหัสผ่านปิดแล้ว (019) ไฟล์สำรองเก่าอาจยังเปิดอยู่ จึงปิดซ้ำ ถ้าแอดมินเข้าไม่ได้ ดู supabase/README.md
revoke all on function public.admin_login(text, text), public.admin_logout(text) from public, anon, authenticated;
delete from public.admin_sessions;

-- 1) ตรวจว่าสิทธิ์ไม่หลุด ถ้าหลุดจะหยุดตรงนี้ ห้ามเปิดใช้ฐานนี้
do $$
declare
  r text;
  bad text := '';
  f regprocedure;
  t regclass;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach f in array array[
      'public.set_admin_password(text,text)', 'public.make_pass_codes(int,text,int)',
      'public.grant_pro_from_slip(uuid,text,numeric,timestamptz,int)', 'public.slip_attempt_ok(uuid)',
      'public.claim_slip_queue(int,int)', 'public.check_slip_cron_secret(text)',
      'public.run_slip_queue(text)', 'public.install_slip_cron(text)',
      'public.admin_check(text)', 'public.write_admin_log(text,text)', 'public.admin_token_hash(text)', 'public.admin_login(text,text)', 'public.admin_logout(text)',
      'public.purge_lapsed_cloud_data()', 'public.purge_slip_queue()']::regprocedure[] loop
      if has_function_privilege(r, f, 'execute') then bad := bad || format(E'\n  %s เรียก %s ได้', r, f); end if;
    end loop;
    foreach t in array array[
      'public.admin_users', 'public.admin_log', 'public.admin_accounts', 'public.admin_sessions', 'public.admin_attempts', 'public.pass_codes',
      'public.pass_code_uses', 'public.member_codes', 'public.slip_payments', 'public.slip_queue',
      'public.slip_attempts']::regclass[] loop
      if has_table_privilege(r, t, 'select,insert,update,delete,truncate') then bad := bad || format(E'\n  %s เข้าถึง %s ได้', r, t); end if;
    end loop;
  end loop;
  if has_table_privilege('anon', 'public.records', 'select,insert,update,delete,truncate') then bad := bad || E'\n  anon เข้าถึง records ได้'; end if;
  if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity) then
    bad := bad || E'\n  มีตารางที่ไม่ได้เปิด Row Level Security';
  end if;
  if bad <> '' then
    raise exception 'สิทธิ์หลุด อย่าเพิ่งเปิดใช้ฐานนี้ (ลืมรัน before.sql ก่อนกู้?):%', bad;
  end if;
end;
$$;

-- 2) งานตั้งเวลา: ไม่ติดมากับไฟล์สำรอง ต้องสร้างใหม่ (ตรงกับ migration 007, 012 และ 017; ของ 021 ตั้งไปแล้วด้านบน)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('purge-lapsed-cloud-data', '0 20 * * *', $$select public.purge_lapsed_cloud_data();$$);
select cron.schedule('purge-slip-queue', '30 20 * * *', $$select public.purge_slip_queue();$$);
-- สุ่มรหัสยืนยันใหม่ของโปรเจกต์นี้ และตั้งงานตรวจคิวสลิป (migration 017)
select public.install_slip_cron(:'project_ref');

-- 3) บอกแอปของผู้ใช้ Pro ให้ส่งข้อมูลในเครื่องขึ้นมาใหม่ เพื่อเติมส่วนที่เกิดหลังวันสำรอง
update public.profiles set cloud_purged_at = now()
where member_until >= (now() at time zone 'Asia/Bangkok')::date;

commit;

select jobname, schedule from cron.job order by jobname;
select (select count(*) from auth.users) as users, (select count(*) from public.profiles) as profiles,
       (select count(*) from public.records) as records, (select max(updated_at) from public.records) as latest_record;
