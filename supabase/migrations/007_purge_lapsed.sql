-- ลบข้อมูลบนคลาวด์ของคนที่ Pro หมดอายุแล้วไม่ต่อ เกิน 1 เดือน (หมอนัทสั่ง 2026-12-14)
-- กติกา: ใช้ได้ถึง member_until (วันสุดท้าย) → ลบเมื่อพ้น member_until + 30 วัน (เวลาไทย)
-- ลบเฉพาะข้อมูลในแอป (ตาราง records) ไม่ลบบัญชี/โปรไฟล์ จึงกลับมาต่ออายุได้
-- ข้อมูลในเครื่องของผู้ใช้ไม่ถูกแตะ: ต่ออายุแล้วแอปส่งข้อมูลในเครื่องขึ้นใหม่ทั้งหมด (ดูจาก cloud_purged_at)
-- วิธีใช้: Supabase → SQL Editor → วางทั้งไฟล์ → Run (ครั้งเดียว) ระบบจะรันเองทุกวันตี 3 เวลาไทย

alter table public.profiles add column if not exists cloud_purged_at timestamptz;

create or replace function public.purge_lapsed_cloud_data()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_cutoff date := (now() at time zone 'Asia/Bangkok')::date - 30;
  v_users uuid[];
begin
  select coalesce(array_agg(distinct r.user_id), '{}') into v_users
  from public.records r
  join public.profiles p on p.user_id = r.user_id
  where p.member_until is not null and p.member_until < v_cutoff;

  if cardinality(v_users) = 0 then
    return 0;
  end if;

  delete from public.records where user_id = any (v_users);
  update public.profiles set cloud_purged_at = now() where user_id = any (v_users);
  return cardinality(v_users);
end;
$$;
-- ผู้ใช้เรียกเองไม่ได้ ให้ตัวตั้งเวลา (cron) เรียกเท่านั้น
revoke all on function public.purge_lapsed_cloud_data() from public, anon, authenticated;

-- ตั้งเวลารันทุกวัน 20:00 UTC = ตี 3 เวลาไทย
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-lapsed-cloud-data';
select cron.schedule('purge-lapsed-cloud-data', '0 20 * * *', $$select public.purge_lapsed_cloud_data();$$);
