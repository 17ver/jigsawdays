-- Jigsawdays Pro (เดิมเรียกเลเวล 2, หมอนัทกำหนด 2026-12-10): ใช้ได้ 1 ปีนับจากวันกรอกรหัส
-- ได้รหัสทาง LINE @sappaya: โอน 222 บาท/ปี + ส่งสลิป หรือเป็นเมมเบอร์ YouTube Nosickhandup (ฟรี)
-- รหัสแบบนี้ใช้ได้ครั้งเดียว (1 คน 1 รหัส) กันส่งต่อกัน

create table if not exists public.pass_codes (
  code text primary key,
  days int not null default 365 check (days between 1 and 3660),
  note text,                       -- เช่น 'โอน 222' หรือ 'YT: ชื่อผู้ใช้'
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.pass_codes enable row level security;
-- ไม่มี policy = ผู้ใช้อ่าน/เขียนตรง ๆ ไม่ได้ (ใช้ผ่านฟังก์ชันเท่านั้น)
revoke all on public.pass_codes from anon, authenticated;

-- สร้างรหัสทีละชุด (หมอรันใน SQL Editor): select * from public.make_pass_codes(20, 'โอน 222');
create or replace function public.make_pass_codes(p_count int, p_note text default null, p_days int default 365)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- ไม่มี 0/O 1/I/L ให้อ่านง่าย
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
        -- ซ้ำ (แทบไม่เกิด) สุ่มใหม่
      end;
    end loop;
    code := c;
    return next;
  end loop;
end;
$$;
revoke all on function public.make_pass_codes(int, text, int) from public, anon, authenticated;

-- กรอกรหัส: รองรับทั้งรหัสรายเดือนแบบเดิม (member_codes) และรหัสใช้ครั้งเดียว (pass_codes)
-- รหัสใช้ครั้งเดียว: ต่อจากวันหมดอายุเดิมถ้ายังไม่หมด ไม่งั้นนับจากวันนี้ + days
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

  -- 1) รหัสรายเดือนแบบเดิม
  select valid_until into v_until from public.member_codes
    where lower(code) = lower(trim(p_code)) and valid_until >= v_today;
  if v_until is not null then
    insert into public.profiles (user_id, member_until) values (auth.uid(), v_until)
    on conflict (user_id) do update
      set member_until = greatest(coalesce(public.profiles.member_until, v_until), v_until);
    return v_until;
  end if;

  -- 2) รหัสใช้ครั้งเดียว (ไม่สนขีด/ช่องว่าง/ตัวเล็กใหญ่)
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
