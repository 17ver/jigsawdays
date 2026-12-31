-- ย้อน migration 018: กลับไปใช้ชื่อผู้ใช้ + รหัสผ่านอย่างเดียว (บัญชีแอดมินเดิมอยู่ครบ ต้องเข้าสู่ระบบใหม่)
-- แอปรุ่นใหม่ยังใช้กับฐานที่ย้อนแล้วได้ผ่านลิงก์ "เข้าด้วยรหัสผ่านเดิม"
begin;
delete from public.admin_sessions;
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

create or replace function public.admin_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.admin_sessions where token = p_token;
$$;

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

grant execute on function public.admin_login(text, text), public.admin_logout(text) to anon, authenticated;
drop function if exists public.admin_sign_out();
drop function if exists public.admin_state();
drop function if exists public.admin_token_hash(text);
drop table if exists public.admin_users;
commit;
