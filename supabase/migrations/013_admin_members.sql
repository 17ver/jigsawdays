-- หน้าแอดมิน "รายชื่อ Pro" (หมอนัทขอ 2026-12-17)
-- เพิ่ม 2 ช่องใน profiles:
--   last_seen_at  = เวลาที่ผู้ใช้ซิงก์ข้อมูลขึ้นคลาวด์ครั้งล่าสุด (ไว้ดูว่ายังใช้อยู่ไหม) เก็บแค่เวลา ไม่มีเนื้อหา
--   admin_note    = หมายเหตุที่แอดมินจดเอง ผู้ใช้มองไม่เห็น (profiles ให้ผู้ใช้อ่านแค่ของตัวเองผ่าน RLS
--                   แต่แอปไม่ได้ select ช่องนี้; เพื่อให้แน่ใจ ถอนสิทธิ์อ่านคอลัมน์นี้จากผู้ใช้)
-- แอดมินเห็นแค่ชื่อ LINE / วันที่ / ที่มาของ Pro ไม่เห็นนิสัยหรือไดอารี่ของใคร

alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists admin_note text;
-- ช่องนี้มาจาก migration 007 (ลบข้อมูลคลาวด์หลัง Pro หมดอายุ 30 วัน); ใส่ไว้ด้วยเผื่อยังไม่ได้รัน 007
-- เพื่อให้คำสั่ง grant ด้านล่างไม่พัง (ใส่ซ้ำไม่มีผล)
alter table public.profiles add column if not exists cloud_purged_at timestamptz;

-- ผู้ใช้อ่าน profiles ของตัวเองได้ แต่ไม่ให้เห็นหมายเหตุแอดมิน
revoke select on public.profiles from anon, authenticated;
grant select (user_id, display_name, member_until, consented_at, created_at, cloud_purged_at, last_seen_at)
  on public.profiles to authenticated;

-- ซิงก์ขึ้นคลาวด์ → จดเวลาใช้ล่าสุด (เขียนไม่เกินทุก 10 นาที ไม่ให้หนักฐานข้อมูล)
create or replace function public.touch_last_seen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set last_seen_at = now()
    where user_id = new.user_id
      and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');
  return new;
end;
$$;
revoke all on function public.touch_last_seen() from public, anon, authenticated;

drop trigger if exists records_touch_last_seen on public.records;
create trigger records_touch_last_seen
  after insert or update on public.records
  for each row execute function public.touch_last_seen();

-- ค่าเริ่มต้นจากข้อมูลที่มีอยู่แล้ว
update public.profiles p set last_seen_at = r.last_at
  from (select user_id, max(updated_at) as last_at from public.records group by user_id) r
  where r.user_id = p.user_id and p.last_seen_at is null;

-- รายชื่อ Pro: คนละแถว (เฉพาะคนที่เคยมีวัน Pro)
-- source_latest = ได้วัน Pro ครั้งล่าสุดจากทางไหน: slip / team (รหัสทีมงาน) / trial (รหัสงานบรรยาย)
create or replace function public.admin_list_members(p_token text)
returns table (user_id uuid, display_name text, member_until date, created_at timestamptz,
  last_seen_at timestamptz, admin_note text,
  slip_count int, slip_total numeric, team_codes int, trial_codes int,
  source_latest text, source_latest_at timestamptz, source_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query
    with ev as (
      select s.user_id as uid, 'slip'::text as src, s.created_at as at, null::text as note
        from public.slip_payments s where s.user_id is not null
      union all
      select c.used_by, 'team', c.used_at, c.note
        from public.pass_codes c where not c.shared and c.used_by is not null
      union all
      select u.user_id, 'trial', u.used_at, c.note
        from public.pass_code_uses u join public.pass_codes c on c.code = u.code
    ),
    latest as (
      select distinct on (ev.uid) ev.uid, ev.src, ev.at, ev.note from ev order by ev.uid, ev.at desc
    )
    select p.user_id, p.display_name, p.member_until, p.created_at, p.last_seen_at, p.admin_note,
      (select count(*)::int from ev where ev.uid = p.user_id and ev.src = 'slip'),
      coalesce((select sum(s.amount) from public.slip_payments s where s.user_id = p.user_id), 0),
      (select count(*)::int from ev where ev.uid = p.user_id and ev.src = 'team'),
      (select count(*)::int from ev where ev.uid = p.user_id and ev.src = 'trial'),
      l.src, l.at, l.note
    from public.profiles p
    left join latest l on l.uid = p.user_id
    where p.member_until is not null
    order by p.member_until desc;
end;
$$;

-- แก้หมายเหตุแอดมินของผู้ใช้คนหนึ่ง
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

-- ใครกรอกรหัสงานบรรยาย (รหัสใช้ร่วม) นี้บ้าง
create or replace function public.admin_list_code_uses(p_token text, p_code text)
returns table (display_name text, used_at timestamptz, member_until date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query
    select p.display_name, u.used_at, p.member_until
    from public.pass_code_uses u
    left join public.profiles p on p.user_id = u.user_id
    where u.code = p_code
    order by u.used_at desc;
end;
$$;

revoke all on function public.admin_list_members(text),
  public.admin_set_member_note(text, uuid, text),
  public.admin_list_code_uses(text, text) from public;
grant execute on function public.admin_list_members(text),
  public.admin_set_member_note(text, uuid, text),
  public.admin_list_code_uses(text, text) to anon, authenticated;
