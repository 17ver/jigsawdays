-- หน้าแอดมินในแอป (หมอนัทขอ 2026-12-10): สร้าง/ดูรหัส Jigsawdays Pro โดยไม่ต้องเข้า SQL Editor
-- แอดมิน = แถวในตาราง admins (เพิ่มครั้งเดียวใน SQL Editor ดู README)

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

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

-- สร้างรหัสจากแอป (เฉพาะแอดมิน, ครั้งละไม่เกิน 20)
create or replace function public.admin_make_pass_codes(p_count int, p_note text)
returns table (code text) language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  return query select m.code from public.make_pass_codes(least(greatest(p_count, 1), 20), left(p_note, 120), 365) m;
end;
$$;
revoke all on function public.admin_make_pass_codes(int, text) from public, anon;
grant execute on function public.admin_make_pass_codes(int, text) to authenticated;

-- ดูรหัสล่าสุด + ใครใช้ (ชื่อ LINE) + ใช้ได้ถึงวันไหน (ไม่เห็นข้อมูลนิสัย/ไดอารี่ของใคร)
create or replace function public.admin_list_pass_codes(p_limit int default 200)
returns table (code text, note text, created_at timestamptz, used_at timestamptz, used_by_name text, member_until date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  return query
    select c.code, c.note, c.created_at, c.used_at, p.display_name, p.member_until
    from public.pass_codes c
    left join public.profiles p on p.user_id = c.used_by
    order by c.created_at desc
    limit least(greatest(p_limit, 1), 500);
end;
$$;
revoke all on function public.admin_list_pass_codes(int) from public, anon;
grant execute on function public.admin_list_pass_codes(int) to authenticated;
