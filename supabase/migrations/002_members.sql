-- เมมเบอร์: ซิงก์ข้อมูลได้เฉพาะคนที่กรอกรหัสเมมเบอร์ที่ยังไม่หมดอายุ
-- หมอนัทเปลี่ยนรหัสทุกเดือนได้ที่ Table Editor → member_codes (เพิ่มแถวใหม่)

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  member_until date,
  consented_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);
-- ผู้ใช้แก้ member_until เองไม่ได้: เขียนผ่านฟังก์ชันด้านล่างเท่านั้น

-- รหัสเมมเบอร์: ไม่มี policy ใด ๆ = ผู้ใช้อ่านไม่ได้ (หมอแก้ผ่านหน้า Supabase)
create table if not exists public.member_codes (
  code text primary key,
  valid_until date not null,
  note text,
  created_at timestamptz not null default now()
);
alter table public.member_codes enable row level security;

-- บันทึกการยินยอม PDPA และสร้างโปรไฟล์ตอนล็อกอินครั้งแรก
create or replace function public.record_consent(p_display_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name, consented_at)
  values (auth.uid(), left(p_display_name, 80), now())
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        consented_at = coalesce(public.profiles.consented_at, excluded.consented_at);
end;
$$;

-- กรอกรหัสเมมเบอร์ → ได้สิทธิ์ถึงวันหมดอายุของรหัส
create or replace function public.redeem_member_code(p_code text)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_until date;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select valid_until into v_until from public.member_codes
    where lower(code) = lower(trim(p_code)) and valid_until >= (now() at time zone 'Asia/Bangkok')::date;
  if v_until is null then
    return null;
  end if;
  insert into public.profiles (user_id, member_until) values (auth.uid(), v_until)
  on conflict (user_id) do update
    set member_until = greatest(coalesce(public.profiles.member_until, v_until), v_until);
  return v_until;
end;
$$;

create or replace function public.is_member(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = p_user
      and member_until >= (now() at time zone 'Asia/Bangkok')::date
  );
$$;

revoke all on function public.redeem_member_code(text) from public, anon;
revoke all on function public.record_consent(text) from public, anon;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.redeem_member_code(text) to authenticated;
grant execute on function public.record_consent(text) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- ซิงก์ (เขียน) ได้เฉพาะเมมเบอร์; อ่าน/ลบข้อมูลของตัวเองได้เสมอ (สิทธิ์ตาม PDPA)
drop policy if exists "own records" on public.records;
drop policy if exists "read own records" on public.records;
drop policy if exists "delete own records" on public.records;
drop policy if exists "members write own records" on public.records;
drop policy if exists "members update own records" on public.records;
create policy "read own records" on public.records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "delete own records" on public.records
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "members write own records" on public.records
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.is_member((select auth.uid())));
create policy "members update own records" on public.records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.is_member((select auth.uid())));
