-- หน้าแอดมินรุ่นใช้ระยะยาว (หมอนัทขอ 2026-12-31)
--   ก) รายชื่อ/รหัส/การโอน ค้นหาและแบ่งหน้าที่ฐานข้อมูล จำนวนมากแค่ไหนก็นับครบ
--   ข) ปิดรหัสที่ยังไม่ใช้ได้ และเปิดกลับได้
--   ค) ประวัติการทำงานของแอดมิน + สถานะงานอัตโนมัติ
-- แอดมินยังเห็นแค่ชื่อ LINE วันที่ ยอดเงิน และรหัส ไม่แตะตาราง records (นิสัย/ไดอารี่)
-- รันซ้ำได้ ฟังก์ชันเดิมยังอยู่ครบ หน้าเว็บรุ่นเก่าจึงใช้ต่อได้ / ย้อนกลับ: supabase/rollback/021_down.sql
begin;

-- ---------- ประวัติการทำงานของแอดมิน ----------
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid references auth.users (id) on delete set null,
  action text not null,          -- code_new / code_close / code_open / member_note
  detail text                    -- รหัสหรือชื่อ LINE ที่เกี่ยวข้อง ไม่เก็บเนื้อหาหมายเหตุ
);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from public, anon, authenticated;

create or replace function public.write_admin_log(p_action text, p_detail text)
returns void language sql security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), p_action, left(p_detail, 200));
$$;
revoke all on function public.write_admin_log(text, text) from public, anon, authenticated;

-- ---------- ปิดรหัส ----------
alter table public.pass_codes add column if not exists closed_at timestamptz;
create index if not exists pass_codes_created on public.pass_codes (created_at desc);
create index if not exists slip_payments_created on public.slip_payments (created_at desc);
create index if not exists slip_payments_user on public.slip_payments (user_id);
create index if not exists pass_code_uses_user on public.pass_code_uses (user_id);
create index if not exists pass_codes_used_by on public.pass_codes (used_by);

-- เหมือน 016 เพิ่ม 2 เรื่อง: รหัสที่ปิดแล้วใช้ไม่ได้ และรหัสที่เคยใช้แล้วไม่กลับมาใช้ได้เมื่อบัญชีผู้ใช้ถูกลบ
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
    where lower(replace(c.code, '-', '')) = v_norm and c.shared and c.redeem_until >= v_today and c.closed_at is null;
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
    where lower(replace(c.code, '-', '')) = v_norm and not c.shared and c.used_by is null and c.used_at is null and c.closed_at is null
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
revoke all on function public.redeem_member_code(text) from public, anon;
grant execute on function public.redeem_member_code(text) to authenticated;

create or replace function public.check_pass_code(p_code text)
returns int language sql stable security definer set search_path = '' as $$
  select c.days from public.pass_codes c
  where lower(replace(c.code, '-', '')) = lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
    and lower(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) <> ''
    and c.closed_at is null
    and (
      (c.shared and c.redeem_until >= (now() at time zone 'Asia/Bangkok')::date)
      or (not c.shared and c.used_by is null and c.used_at is null)
    )
  limit 1;
$$;
revoke all on function public.check_pass_code(text) from public;
grant execute on function public.check_pass_code(text) to anon, authenticated;

-- ปิด/เปิดรหัส: ปิดได้เฉพาะรหัสที่ยังไม่ถูกใช้ หรือรหัสใช้ร่วม (คนที่กรอกไปแล้วไม่กระทบ) คืน false = ไม่มีอะไรเปลี่ยน
create or replace function public.admin_set_code_closed(p_token text, p_code text, p_closed boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  update public.pass_codes c set closed_at = case when p_closed then now() end
    where c.code = p_code and (c.closed_at is null) = p_closed and (c.shared or c.used_at is null);
  if not found then
    return false;
  end if;
  perform public.write_admin_log(case when p_closed then 'code_close' else 'code_open' end, p_code);
  return true;
end;
$$;

-- เหมือน 009 เพิ่มการจดประวัติ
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
    perform public.write_admin_log('code_new', v_code || ' · ' || p_days || ' วัน');
    code := v_code;
    return next;
    return;
  end if;
  for v_code in select m.code from public.make_pass_codes(least(greatest(p_count, 1), 50), left(p_note, 120), p_days) m loop
    perform public.write_admin_log('code_new', v_code || ' · ' || p_days || ' วัน');
    code := v_code;
    return next;
  end loop;
end;
$$;

-- เหมือน 013 เพิ่มการจดประวัติ (จดว่าแก้ของใคร ไม่จดเนื้อหา)
create or replace function public.admin_set_member_note(p_token text, p_user uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  update public.profiles set admin_note = nullif(left(trim(coalesce(p_note, '')), 200), '')
    where user_id = p_user returning coalesce(display_name, 'ไม่ทราบชื่อ') into v_name;
  if found then
    perform public.write_admin_log('member_note', v_name);
  end if;
end;
$$;

-- ---------- รายการแบบแบ่งหน้า (คืน jsonb: จำนวนทั้งหมด + แถวของหน้านี้) ----------
-- ค้นหาแบบข้อความตรงตัว (ไม่ใช่ pattern) ตัวเล็ก/ใหญ่เหมือนกัน
create or replace function public.admin_page_members(p_token text, p_filter text, p_q text, p_limit int, p_offset int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_q text := lower(trim(coalesce(p_q, '')));
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return (
    with base as (
      select p.*, case when p.member_until < v_today then 'expired'
                       when p.member_until <= v_today + 30 then 'soon' else 'active' end as grp
      from public.profiles p where p.member_until is not null
    ), hit as (
      select b.* from base b
      where b.grp = p_filter and (v_q = '' or strpos(lower(coalesce(b.display_name, '') || ' ' || coalesce(b.admin_note, '')), v_q) > 0)
    ), pg as (
      select h.* from hit h
      order by case when p_filter = 'expired' then v_today - h.member_until else h.member_until - v_today end, h.user_id
      limit least(greatest(coalesce(p_limit, 20), 1), 500) offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'counts', (select jsonb_build_object('active', count(*) filter (where grp = 'active'),
                   'soon', count(*) filter (where grp = 'soon'), 'expired', count(*) filter (where grp = 'expired')) from base),
      'total', (select count(*) from hit),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
          'user_id', pg.user_id, 'display_name', pg.display_name, 'member_until', pg.member_until,
          'days_left', pg.member_until - v_today, 'last_seen_at', pg.last_seen_at, 'admin_note', pg.admin_note,
          'slip_count', (select count(*) from public.slip_payments s where s.user_id = pg.user_id),
          'slip_total', (select coalesce(sum(s.amount), 0) from public.slip_payments s where s.user_id = pg.user_id))
        order by case when p_filter = 'expired' then v_today - pg.member_until else pg.member_until - v_today end, pg.user_id) from pg), '[]')));
end;
$$;

-- ประวัติ Pro ของคนหนึ่ง: โอน / รหัสทีมงาน / รหัสงานบรรยาย / สลิปที่ไม่ผ่านหรือรอตรวจ
create or replace function public.admin_member_history(p_token text, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return (
    select jsonb_build_object(
      'joined_at', (select p.created_at from public.profiles p where p.user_id = p_user),
      'consented_at', (select p.consented_at from public.profiles p where p.user_id = p_user),
      'events', coalesce(jsonb_agg(to_jsonb(ev) order by ev.at desc), '[]'))
    from (
      select 'slip' as kind, s.created_at as at, s.days, s.amount, s.trans_ref as ref, null::text as note
        from public.slip_payments s where s.user_id = p_user
      union all
      select 'team', c.used_at, c.days, null, c.code, c.note from public.pass_codes c where c.used_by = p_user and not c.shared
      union all
      select 'trial', u.used_at, c.days, null, c.code, c.note
        from public.pass_code_uses u join public.pass_codes c on c.code = u.code where u.user_id = p_user
      union all
      select 'slip_' || q.status, q.created_at, null, null, null, q.reason
        from public.slip_queue q where q.user_id = p_user and q.status <> 'done'
    ) ev);
end;
$$;

create or replace function public.admin_page_codes(p_token text, p_filter text, p_q text, p_limit int, p_offset int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_q text := lower(trim(coalesce(p_q, '')));
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return (
    with base as (
      select c.*, p.display_name, p.member_until,
        case when c.used_at is not null then 'used'
             when c.closed_at is not null or (c.shared and coalesce(c.redeem_until < v_today, true)) then 'closed'
             else 'open' end as grp
      from public.pass_codes c left join public.profiles p on p.user_id = c.used_by
    ), hit as (
      select b.* from base b
      where b.grp = p_filter and (v_q = ''
        or strpos(lower(coalesce(b.note, '') || ' ' || coalesce(b.display_name, '')), v_q) > 0
        or strpos(lower(replace(b.code, '-', '')), nullif(replace(v_q, '-', ''), '')) > 0)
    ), pg as (
      select h.* from hit h order by coalesce(h.used_at, h.created_at) desc, h.code
      limit least(greatest(coalesce(p_limit, 20), 1), 500) offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'counts', (select jsonb_build_object('open', count(*) filter (where grp = 'open'),
                   'used', count(*) filter (where grp = 'used'), 'closed', count(*) filter (where grp = 'closed')) from base),
      'total', (select count(*) from hit),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
          'code', pg.code, 'note', pg.note, 'days', pg.days, 'created_at', pg.created_at, 'shared', pg.shared,
          'redeem_until', pg.redeem_until, 'closed_at', pg.closed_at, 'used_at', pg.used_at,
          'used_by_name', pg.display_name, 'member_until', pg.member_until,
          'uses', (select count(*) from public.pass_code_uses u where u.code = pg.code))
        order by coalesce(pg.used_at, pg.created_at) desc, pg.code) from pg), '[]')));
end;
$$;

-- การโอนที่ผ่านแล้ว: p_month = 'YYYY-MM' ตามเวลาไทย หรือ null = ทั้งหมด
create or replace function public.admin_page_slips(p_token text, p_month text, p_q text, p_limit int, p_offset int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := lower(trim(coalesce(p_q, '')));
  v_from timestamptz := '-infinity';
  v_to timestamptz := 'infinity';
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  if p_month is not null then
    if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
      raise exception 'bad month';
    end if;
    v_from := (p_month || '-01')::timestamp at time zone 'Asia/Bangkok';
    v_to := ((p_month || '-01')::timestamp + interval '1 month') at time zone 'Asia/Bangkok';
  end if;
  return (
    with hit as (
      select s.*, p.display_name from public.slip_payments s left join public.profiles p on p.user_id = s.user_id
      where s.created_at >= v_from and s.created_at < v_to
        and (v_q = '' or strpos(lower(coalesce(p.display_name, '') || ' ' || s.trans_ref), v_q) > 0)
    ), pg as (
      select h.* from hit h order by h.created_at desc, h.trans_ref
      limit least(greatest(coalesce(p_limit, 20), 1), 500) offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from hit), 'sum', (select coalesce(sum(amount), 0) from hit),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
          'trans_ref', pg.trans_ref, 'amount', pg.amount, 'trans_at', pg.trans_at, 'created_at', pg.created_at,
          'days', pg.days, 'member_until', pg.member_until, 'display_name', pg.display_name)
        order by pg.created_at desc, pg.trans_ref) from pg), '[]')));
end;
$$;

-- สลิปที่รอตรวจหรือไม่ผ่าน (คิวเก็บ 30 วัน) ไม่คืนรูปสลิป
create or replace function public.admin_slip_issues(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') from (
      select q.id, q.status, q.reason, q.tries, q.created_at, q.retry_at, p.display_name,
        -- โอนผ่านทีหลังแล้ว = ไม่ต้องตามต่อ
        exists (select 1 from public.slip_payments s where s.user_id = q.user_id and s.created_at > q.created_at) as solved
      from public.slip_queue q left join public.profiles p on p.user_id = q.user_id
      where q.status <> 'done' order by q.created_at desc limit 100) x);
end;
$$;

-- ภาพรวม: เรื่องที่ต้องดูแล + 12 เดือนล่าสุด + งานอัตโนมัติ + ขนาดฐานข้อมูล
create or replace function public.admin_overview(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_first timestamp := date_trunc('month', now() at time zone 'Asia/Bangkok') - interval '11 months';
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return jsonb_build_object(
    'slips_stuck', (select count(*) from public.slip_queue q where q.status = 'waiting' and q.created_at < now() - interval '1 hour'),
    'slips_failed_7d', (select count(*) from public.slip_queue q where q.status = 'failed' and q.created_at > now() - interval '7 days'
      and not exists (select 1 from public.slip_payments s where s.user_id = q.user_id and s.created_at > q.created_at)),
    'pro_14d', (select count(*) from public.profiles p where p.member_until between v_today and v_today + 14),
    'db_bytes', pg_database_size(current_database()),
    'months', (
      select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'accounts', (select count(*) from public.profiles p where p.created_at >= m at time zone 'Asia/Bangkok'
                       and p.created_at < (m + interval '1 month') at time zone 'Asia/Bangkok'),
        'slips', coalesce(s.n, 0), 'thb', coalesce(s.thb, 0)) order by m)
      from generate_series(v_first, v_first + interval '11 months', interval '1 month') m
      left join lateral (select count(*) as n, sum(sp.amount) as thb from public.slip_payments sp
        where sp.created_at >= m at time zone 'Asia/Bangkok'
          and sp.created_at < (m + interval '1 month') at time zone 'Asia/Bangkok') s on true),
    'jobs', (
      select coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'active', j.active,
        'last_at', d.start_time, 'status', d.status) order by j.jobname), '[]')
      from cron.job j
      left join lateral (select r.start_time, r.status from cron.job_run_details r
        where r.jobid = j.jobid order by r.runid desc limit 1) d on true));
end;
$$;

create or replace function public.admin_page_log(p_token text, p_limit int, p_offset int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return jsonb_build_object('total', (select count(*) from public.admin_log),
    'rows', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') from (
      select l.id, l.at, l.action, l.detail, p.display_name as admin_name
      from public.admin_log l left join public.profiles p on p.user_id = l.admin_id
      order by l.id desc
      limit least(greatest(coalesce(p_limit, 20), 1), 500) offset greatest(coalesce(p_offset, 0), 0)) x));
end;
$$;

revoke all on function
  public.admin_set_code_closed(text, text, boolean), public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_set_member_note(text, uuid, text), public.admin_page_members(text, text, text, int, int),
  public.admin_member_history(text, uuid), public.admin_page_codes(text, text, text, int, int),
  public.admin_page_slips(text, text, text, int, int), public.admin_slip_issues(text),
  public.admin_overview(text), public.admin_page_log(text, int, int)
from public, anon, authenticated;
grant execute on function
  public.admin_set_code_closed(text, text, boolean), public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_set_member_note(text, uuid, text), public.admin_page_members(text, text, text, int, int),
  public.admin_member_history(text, uuid), public.admin_page_codes(text, text, text, int, int),
  public.admin_page_slips(text, text, text, int, int), public.admin_slip_issues(text),
  public.admin_overview(text), public.admin_page_log(text, int, int)
to authenticated;

-- ประวัติของงานตั้งเวลาโตวันละราว 720 แถว เก็บ 30 วันพอ
select cron.schedule('purge-cron-history', '0 21 * * *',
  $$delete from cron.job_run_details where start_time < now() - interval '30 days';$$);

commit;
