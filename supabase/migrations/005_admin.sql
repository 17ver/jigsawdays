-- หน้าแอดมินในแอป (หมอนัทขอ 2026-12-10): เข้าที่ jigsawdays.com/#admin ด้วยชื่อผู้ใช้ + รหัสผ่าน
-- รหัสผ่านเก็บเป็น hash (bcrypt) ในฐานข้อมูลเท่านั้น ไม่อยู่ในโค้ด (repo เป็นสาธารณะ)
-- ตั้งบัญชีแอดมินใน SQL Editor ดู README

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admin_accounts (
  username text primary key,
  pass_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_sessions (
  token text primary key,
  username text not null references public.admin_accounts (username) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists public.admin_attempts (
  at timestamptz not null default now(),
  ok boolean not null
);
alter table public.admin_accounts enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_attempts enable row level security;
revoke all on public.admin_accounts, public.admin_sessions, public.admin_attempts from anon, authenticated;

-- ตั้ง/เปลี่ยนรหัสผ่านแอดมิน (รันใน SQL Editor เท่านั้น)
create or replace function public.set_admin_password(p_user text, p_pass text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(p_pass) < 10 then
    raise exception 'รหัสผ่านต้องยาวอย่างน้อย 10 ตัว';
  end if;
  insert into public.admin_accounts (username, pass_hash)
  values (lower(trim(p_user)), extensions.crypt(p_pass, extensions.gen_salt('bf', 10)))
  on conflict (username) do update set pass_hash = excluded.pass_hash;
  delete from public.admin_sessions where username = lower(trim(p_user));
end;
$$;
revoke all on function public.set_admin_password(text, text) from public, anon, authenticated;

-- เข้าสู่ระบบ → token ใช้ได้ 12 ชั่วโมง; ผิดเกิน 10 ครั้งใน 15 นาที = ล็อกชั่วคราว
create or replace function public.admin_login(p_user text, p_pass text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
  v_token text;
begin
  if (select count(*) from public.admin_attempts where not ok and at > now() - interval '15 minutes') >= 10 then
    raise exception 'locked';
  end if;
  select pass_hash into v_hash from public.admin_accounts where username = lower(trim(p_user));
  if v_hash is null or extensions.crypt(p_pass, v_hash) <> v_hash then
    insert into public.admin_attempts (ok) values (false);
    return null;
  end if;
  insert into public.admin_attempts (ok) values (true);
  delete from public.admin_attempts where at < now() - interval '1 day';
  delete from public.admin_sessions where expires_at < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.admin_sessions (token, username, expires_at)
  values (v_token, lower(trim(p_user)), now() + interval '12 hours');
  return v_token;
end;
$$;

create or replace function public.admin_check(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_sessions where token = p_token and expires_at > now());
$$;
revoke all on function public.admin_check(text) from public;

create or replace function public.admin_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.admin_sessions where token = p_token;
$$;

-- แก้ตัวอักษรของรหัส (เดิมมี 0 และขาด 3, 4): ใช้ A–Z ไม่มี I L O + เลข 2–9
create or replace function public.make_pass_codes(p_count int, p_note text default null, p_days int default 365)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  for n in 1..least(greatest(p_count, 1), 500) loop
    loop
      c := '';
      for i in 1..8 loop
        c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
        if i = 4 then c := c || '-'; end if;
      end loop;
      begin
        insert into public.pass_codes (code, days, note) values (c, p_days, p_note);
        exit;
      exception when unique_violation then
      end;
    end loop;
    code := c;
    return next;
  end loop;
end;
$$;
revoke all on function public.make_pass_codes(int, text, int) from public, anon, authenticated;

drop function if exists public.admin_make_pass_codes(text, int, text);
drop function if exists public.admin_list_pass_codes(text, int);

-- สร้างรหัสจากหน้าแอดมิน (ครั้งละไม่เกิน 50): 365 วัน หรือรหัสทดลอง 30 วัน (แจกตอนบรรยาย)
create or replace function public.admin_make_pass_codes(p_token text, p_count int, p_note text, p_days int default 365)
returns table (code text) language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  if p_days not in (30, 365) then
    raise exception 'days must be 30 or 365';
  end if;
  return query select m.code from public.make_pass_codes(least(greatest(p_count, 1), 50), left(p_note, 120), p_days) m;
end;
$$;

-- ดูรหัสล่าสุด + ใครใช้ (ชื่อ LINE) + Pro ถึงวันไหน (ไม่เห็นข้อมูลนิสัย/ไดอารี่ของใคร)
create or replace function public.admin_list_pass_codes(p_token text, p_limit int default 200)
returns table (code text, note text, days int, created_at timestamptz, used_at timestamptz, used_by_name text, member_until date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query
    select c.code, c.note, c.days, c.created_at, c.used_at, p.display_name, p.member_until
    from public.pass_codes c
    left join public.profiles p on p.user_id = c.used_by
    order by c.created_at desc
    limit least(greatest(p_limit, 1), 500);
end;
$$;

revoke all on function public.admin_login(text, text), public.admin_logout(text),
  public.admin_make_pass_codes(text, int, text, int), public.admin_list_pass_codes(text, int) from public;
grant execute on function public.admin_login(text, text), public.admin_logout(text),
  public.admin_make_pass_codes(text, int, text, int), public.admin_list_pass_codes(text, int) to anon, authenticated;

-- ตัดรหัสรายเดือน (member_codes) ออก (หมอนัทสั่ง 2026-12-10): ใช้ได้เฉพาะรหัสจากทีมงาน 365 วัน ใช้ครั้งเดียว
-- คนที่กรอกรหัสรายเดือนไปแล้ว ยังใช้ได้ถึงวันหมดอายุเดิม แล้วกรอกรหัสใหม่ต่อได้ (วันที่เหลือไม่หาย)
create or replace function public.redeem_member_code(p_code text)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_norm text := upper(regexp_replace(trim(p_code), '[^A-Za-z0-9]', '', 'g'));
  v_until date;
  v_days int;
  v_code text;
  v_current date;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select code, days into v_code, v_days from public.pass_codes
    where replace(code, '-', '') = v_norm and used_by is null
    for update;
  if v_code is null then
    return null;
  end if;
  select member_until into v_current from public.profiles where user_id = auth.uid();
  v_until := greatest(coalesce(v_current, v_today), v_today) + v_days;
  update public.pass_codes set used_by = auth.uid(), used_at = now() where code = v_code;
  insert into public.profiles (user_id, member_until) values (auth.uid(), v_until)
  on conflict (user_id) do update set member_until = v_until;
  return v_until;
end;
$$;
revoke all on function public.redeem_member_code(text) from public, anon;
grant execute on function public.redeem_member_code(text) to authenticated;
