-- ย้อน migration 017 (ปกติไม่จำเป็น: verify-slip รุ่นเก่าทำงานกับฐานที่รัน 017 แล้วได้)
-- ลำดับ: 1) deploy verify-slip รุ่นก่อนหน้า  2) รันไฟล์นี้  ข้อมูลสลิปและคิวอยู่ครบ
begin;
-- ตั้งงานตั้งเวลาแบบเดิม โดยใช้โปรเจกต์เดิมจากงานที่มีอยู่
do $do$
declare
  v_ref text;
begin
  select substring(command from 'run_slip_queue\(''([a-z0-9]{20})''\)') into v_ref
    from cron.job where jobname = 'process-slip-queue';
  if v_ref is not null then
    perform cron.schedule('process-slip-queue', '*/2 * * * *', format(
      $$select net.http_post(
      url := 'https://%s.supabase.co/functions/v1/verify-slip',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{"process": true}'::jsonb
    )
    where exists (select 1 from public.slip_queue where status = 'waiting' and retry_at <= now());$$, v_ref));
  end if;
end;
$do$;
drop function if exists public.install_slip_cron(text), public.run_slip_queue(text),
  public.check_slip_cron_secret(text), public.claim_slip_queue(int, int);
delete from vault.secrets where name = 'slip_cron_secret';
alter table public.slip_queue drop column if exists claim_id, drop column if exists claimed_until;

-- grant_pro_from_slip แบบเดิม (migration 010)
create or replace function public.grant_pro_from_slip(
  p_user uuid, p_trans_ref text, p_amount numeric, p_trans_at timestamptz, p_days int default 365)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_current date;
  v_until date;
  v_owner uuid;
begin
  if p_user is null or coalesce(trim(p_trans_ref), '') = '' then
    raise exception 'bad input';
  end if;

  select user_id, member_until into v_owner, v_until from public.slip_payments where trans_ref = p_trans_ref;
  if found then
    return case when v_owner = p_user then v_until else null end;
  end if;

  -- ล็อกแถวโปรไฟล์กันกดพร้อมกันสองสลิป
  insert into public.profiles (user_id) values (p_user) on conflict (user_id) do nothing;
  select member_until into v_current from public.profiles where user_id = p_user for update;
  v_until := greatest(coalesce(v_current, v_today), v_today) + p_days;

  begin
    insert into public.slip_payments (trans_ref, user_id, amount, trans_at, days, member_until)
      values (p_trans_ref, p_user, p_amount, p_trans_at, p_days, v_until);
  exception when unique_violation then
    return null; -- มีคนส่งสลิปเดียวกันเข้ามาพร้อมกัน
  end;

  update public.profiles set member_until = v_until where user_id = p_user;
  return v_until;
end;
$$;
revoke all on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int) from public, anon, authenticated;
grant execute on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int) to service_role;
commit;
