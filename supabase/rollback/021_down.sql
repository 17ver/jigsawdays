-- ย้อน migration 021: คืนฟังก์ชันชุดเดิม (009, 013, 016) และลบฟังก์ชันหน้าแอดมินรุ่นใหม่
-- ย้อนโค้ดหน้าเว็บก่อน แล้วค่อยรันไฟล์นี้ ประวัติแอดมิน (admin_log) จะถูกลบไปด้วย
begin;
-- รหัสที่แอดมินปิดไว้ต้องไม่กลับมาใช้ได้: รหัสใช้ร่วมให้หมดเขต รหัสใช้ครั้งเดียวให้ลบ
update public.pass_codes set redeem_until = (now() at time zone 'Asia/Bangkok')::date - 1 where closed_at is not null and shared;
delete from public.pass_codes where closed_at is not null and not shared and used_at is null;
create or replace function public.redeem_member_code(p_code text)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_norm text := lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_until date;
  v_days int;
  v_code text;
  v_current date;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if v_norm = '' then
    return null;
  end if;

  select member_until into v_current from public.profiles where user_id = auth.uid();

  -- 1) รหัสใช้ร่วม (ทดลอง)
  select c.code, c.days into v_code, v_days from public.pass_codes c
    where lower(replace(c.code, '-', '')) = v_norm and c.shared and c.redeem_until >= v_today;
  if v_code is not null then
    if exists (select 1 from public.pass_code_uses u where u.code = v_code and u.user_id = auth.uid()) then
      return v_current; -- เคยกรอกรหัสนี้แล้ว: ไม่ได้วันเพิ่ม แจ้งวันหมดอายุเดิม
    end if;
    v_until := greatest(coalesce(v_current, v_today), v_today + v_days);
    insert into public.pass_code_uses (code, user_id) values (v_code, auth.uid());
    insert into public.profiles (user_id, member_until) values (auth.uid(), v_until)
    on conflict (user_id) do update set member_until = v_until;
    return v_until;
  end if;

  -- 2) รหัสใช้ครั้งเดียว
  select c.code, c.days into v_code, v_days from public.pass_codes c
    where lower(replace(c.code, '-', '')) = v_norm and not c.shared and c.used_by is null
    for update;
  if v_code is null then
    return null;
  end if;
  v_until := greatest(coalesce(v_current, v_today), v_today) + v_days;
  update public.pass_codes set used_by = auth.uid(), used_at = now() where code = v_code;
  insert into public.profiles (user_id, member_until) values (auth.uid(), v_until)
  on conflict (user_id) do update set member_until = v_until;
  return v_until;
end;
$$;
create or replace function public.check_pass_code(p_code text)
returns int language sql stable security definer set search_path = '' as $$
  select c.days from public.pass_codes c
  where lower(replace(c.code, '-', '')) = lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
    and lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) <> ''
    and (
      (c.shared and c.redeem_until >= (now() at time zone 'Asia/Bangkok')::date)
      or (not c.shared and c.used_by is null)
    )
  limit 1;
$$;
create or replace function public.admin_make_pass_codes(
  p_token text, p_count int, p_note text, p_days int default 365, p_open_days int default 7)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_code text;
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'days must be 1-365';
  end if;
  if p_days < 365 then
    select m.code into v_code from public.make_pass_codes(1, left(p_note, 120), p_days) m;
    update public.pass_codes c
      set shared = true, redeem_until = v_today + least(greatest(coalesce(p_open_days, 7), 1), 60)
      where c.code = v_code;
    code := v_code;
    return next;
    return;
  end if;
  return query select m.code from public.make_pass_codes(least(greatest(p_count, 1), 50), left(p_note, 120), p_days) m;
end;
$$;
create or replace function public.admin_set_member_note(p_token text, p_user uuid, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  update public.profiles set admin_note = nullif(left(trim(coalesce(p_note, '')), 200), '')
    where user_id = p_user;
end;
$$;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-cron-history';
drop function if exists public.admin_set_code_closed(text, text, boolean), public.admin_page_members(text, text, text, int, int),
  public.admin_member_history(text, uuid), public.admin_page_codes(text, text, text, int, int),
  public.admin_page_slips(text, text, text, int, int), public.admin_slip_issues(text),
  public.admin_overview(text), public.admin_page_log(text, int, int), public.write_admin_log(text, text);
alter table public.pass_codes drop column if exists closed_at;
drop table if exists public.admin_log;
drop index if exists public.pass_codes_created, public.slip_payments_created, public.slip_payments_user,
  public.pass_code_uses_user, public.pass_codes_used_by;
commit;
