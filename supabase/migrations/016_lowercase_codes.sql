-- รหัส Pro ตัวเล็ก (หมอนัทขอ 2026-12-17: ตัวใหญ่บางคนกดไม่เป็น)
--   รหัสใหม่ = a–z ตัวเล็ก + เลข 2–9 ไม่มีตัวที่สับสน (i l o 0 1) เช่น abcd-2345
--   กรอกรหัสได้ทั้งตัวเล็ก/ตัวใหญ่ เว้นวรรคหรือขีดก็ได้ → รหัสตัวใหญ่ที่แจกไปแล้วยังใช้ได้เหมือนเดิม
--   ไม่แก้รหัสเดิมในฐานข้อมูล (ไม่จำเป็น เพราะเทียบแบบไม่สนตัวเล็ก/ใหญ่)
-- รันไฟล์นี้ใน Supabase SQL Editor ครั้งเดียว (ต่อจาก 015)

create or replace function public.make_pass_codes(p_count int, p_note text default null, p_days int default 365)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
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
      -- กันซ้ำกับรหัสตัวใหญ่รุ่นเก่า (ตัวอักษรเดียวกันแต่ต่างตัวเล็ก/ใหญ่)
      if exists (select 1 from public.pass_codes p where lower(p.code) = c) then
        continue;
      end if;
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

-- กรอกรหัส: เหมือน 006 ทุกอย่าง ต่างแค่เทียบแบบไม่สนตัวเล็ก/ใหญ่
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
revoke all on function public.redeem_member_code(text) from public, anon;
grant execute on function public.redeem_member_code(text) to authenticated;

-- ตรวจรหัสก่อนเข้าสู่ระบบ (011) แบบไม่สนตัวเล็ก/ใหญ่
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
revoke all on function public.check_pass_code(text) from public;
grant execute on function public.check_pass_code(text) to anon, authenticated;
