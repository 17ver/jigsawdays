-- รหัสทดลอง 30 วันแบบ "1 รหัสใช้ได้ทั้งห้อง" (หมอนัทสั่ง 2026-12-11)
-- แจกตอนบรรยาย: สร้าง 1 รหัสต่องาน ทุกคนในห้องกรอกรหัสเดียวกันได้ (1 บัญชีใช้รหัสนั้นได้ครั้งเดียว)
-- เปิดให้กรอกได้ช่วงหนึ่ง (ค่าเริ่ม 7 วัน) หลังจากนั้นรหัสใช้ไม่ได้ กันรหัสหลุดไปใช้ต่อเรื่อย ๆ
-- รหัสโอน/YouTube 365 วัน ยังเป็นแบบ 1 คน 1 รหัสเหมือนเดิม

alter table public.pass_codes add column if not exists shared boolean not null default false;
alter table public.pass_codes add column if not exists redeem_until date;

create table if not exists public.pass_code_uses (
  code text not null references public.pass_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (code, user_id)
);
alter table public.pass_code_uses enable row level security;
revoke all on public.pass_code_uses from anon, authenticated;

-- สร้างรหัสจากหน้าแอดมิน
--   365 วัน: ใช้ครั้งเดียว (p_count รหัส)
--   30 วัน (ทดลอง): ได้ 1 รหัสใช้ร่วมกันทั้งห้อง กรอกได้ภายใน p_open_days วัน (1–60)
drop function if exists public.admin_make_pass_codes(text, int, text, int);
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
  if p_days not in (30, 365) then
    raise exception 'days must be 30 or 365';
  end if;
  if p_days = 30 then
    select m.code into v_code from public.make_pass_codes(1, left(p_note, 120), 30) m;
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

-- รายการรหัส: รหัสใช้ร่วมบอกจำนวนคนที่ใช้ และวันสุดท้ายที่กรอกได้
drop function if exists public.admin_list_pass_codes(text, int);
create or replace function public.admin_list_pass_codes(p_token text, p_limit int default 200)
returns table (code text, note text, days int, created_at timestamptz, used_at timestamptz,
  used_by_name text, member_until date, shared boolean, redeem_until date, uses int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query
    select c.code, c.note, c.days, c.created_at, c.used_at, p.display_name, p.member_until,
      c.shared, c.redeem_until,
      (select count(*)::int from public.pass_code_uses u where u.code = c.code)
    from public.pass_codes c
    left join public.profiles p on p.user_id = c.used_by
    order by c.created_at desc
    limit least(greatest(p_limit, 1), 500);
end;
$$;

revoke all on function public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_list_pass_codes(text, int) from public;
grant execute on function public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_list_pass_codes(text, int) to anon, authenticated;

-- กรอกรหัส
--   ใช้ครั้งเดียว (365 วัน): ต่อจากวันหมดอายุเดิมถ้ายังไม่หมด
--   ใช้ร่วม (ทดลอง 30 วัน): ได้ถึง วันนี้ + 30 (ไม่ลดวันของคนที่มี Pro นานกว่าอยู่แล้ว) บัญชีละครั้ง
create or replace function public.redeem_member_code(p_code text)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_norm text := upper(regexp_replace(trim(p_code), '[^A-Za-z0-9]', '', 'g'));
  v_until date;
  v_days int;
  v_code text;
  v_shared boolean;
  v_current date;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  select member_until into v_current from public.profiles where user_id = auth.uid();

  -- 1) รหัสใช้ร่วม (ทดลอง)
  select c.code, c.days into v_code, v_days from public.pass_codes c
    where replace(c.code, '-', '') = v_norm and c.shared and c.redeem_until >= v_today;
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
    where replace(c.code, '-', '') = v_norm and not c.shared and c.used_by is null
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
