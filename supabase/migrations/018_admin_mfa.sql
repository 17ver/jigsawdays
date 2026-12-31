-- แอดมินเข้าด้วยบัญชีของแอป (LINE) + รหัส 6 หลักจากแอป Authenticator (Supabase Auth TOTP)
-- ทางเข้าด้วยชื่อผู้ใช้ + รหัสผ่านเดิมยังใช้ได้ จนกว่าจะรัน 019 (หลังทดลองทางใหม่ผ่านแล้ว)
-- รันซ้ำได้ / ย้อนกลับด้วย supabase/rollback/018_down.sql
begin;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- กดออกจากระบบแอดมิน = ต้องใส่รหัส 6 หลักใหม่ทุกเครื่อง
  signed_out_at timestamptz not null default '-infinity'
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;

-- none = ไม่ใช่แอดมิน, mfa = เป็นแอดมินแต่ต้องใส่รหัส 6 หลัก, ok = ผ่านครบ (รหัสมีผล 12 ชั่วโมง)
create or replace function public.admin_state()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_jwt jsonb := auth.jwt();
  v_out timestamptz;
  v_mfa timestamptz;
begin
  if v_uid is null then
    return 'none';
  end if;
  select signed_out_at into v_out from public.admin_users where user_id = v_uid;
  if not found then
    return 'none';
  end if;
  if v_jwt ->> 'aal' is distinct from 'aal2' then
    return 'mfa';
  end if;
  select to_timestamp(max((m ->> 'timestamp')::bigint)) into v_mfa
    from jsonb_array_elements(v_jwt -> 'amr') m where m ->> 'method' = 'totp';
  if v_mfa is null or v_mfa <= v_out or v_mfa <= now() - interval '12 hours' then
    return 'mfa';
  end if;
  -- ออกจากระบบแล้ว หรือถอด Authenticator แล้ว token เดิมใช้ต่อไม่ได้
  if not exists (select 1 from auth.sessions s where s.id = (v_jwt ->> 'session_id')::uuid and s.user_id = v_uid)
     or not exists (select 1 from auth.mfa_factors f
                    where f.user_id = v_uid and f.factor_type = 'totp' and f.status = 'verified') then
    return 'mfa';
  end if;
  return 'ok';
end;
$$;

create or replace function public.admin_sign_out()
returns void language sql security definer set search_path = '' as $$
  update public.admin_users set signed_out_at = now() where user_id = auth.uid();
$$;

revoke all on function public.admin_state(), public.admin_sign_out() from public, anon, authenticated;
grant execute on function public.admin_state(), public.admin_sign_out() to authenticated;

-- ทางเข้าเดิม: เก็บ token แบบ hash (แถวเดิมเป็นแบบไม่ hash จึงลบทิ้ง แอดมินเข้าสู่ระบบใหม่ครั้งเดียว)
delete from public.admin_sessions where token !~ '^sha256:';

create or replace function public.admin_token_hash(p_token text)
returns text language sql immutable set search_path = '' as $$
  select 'sha256:' || encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;
revoke all on function public.admin_token_hash(text) from public, anon, authenticated;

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
  if v_hash is null or extensions.crypt(p_pass, v_hash) is distinct from v_hash then
    insert into public.admin_attempts (ok) values (false);
    return null;
  end if;
  insert into public.admin_attempts (ok) values (true);
  delete from public.admin_attempts where at < now() - interval '1 day';
  delete from public.admin_sessions where expires_at < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.admin_sessions (token, username, expires_at)
  values (public.admin_token_hash(v_token), lower(trim(p_user)), now() + interval '12 hours');
  return v_token;
end;
$$;

create or replace function public.admin_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.admin_sessions where token = public.admin_token_hash(p_token);
$$;

-- จุดตรวจสิทธิ์เดียวของทุกฟังก์ชันแอดมิน (admin_*) ผ่านได้ 2 ทาง: บัญชี + รหัส 6 หลัก หรือ token เดิม
create or replace function public.admin_check(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.admin_state() = 'ok', false)
      or exists (select 1 from public.admin_sessions
                 where token = public.admin_token_hash(p_token) and expires_at > now());
$$;
revoke all on function public.admin_check(text) from public, anon, authenticated;

-- รหัส Pro: สุ่มด้วยตัวสุ่มสำหรับงานความปลอดภัย (รูปแบบรหัสเหมือนเดิม)
create or replace function public.make_pass_codes(p_count int, p_note text default null, p_days int default 365)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  c text;
  b int;
begin
  for n in 1..least(greatest(p_count, 1), 500) loop
    loop
      c := '';
      while length(c) < 8 loop
        b := get_byte(extensions.gen_random_bytes(1), 0);
        -- 248 = 31 × 8: ตัดเศษทิ้งให้ทุกตัวอักษรมีโอกาสเท่ากัน
        if b < 248 then c := c || substr(alphabet, 1 + b % 31, 1); end if;
      end loop;
      c := substr(c, 1, 4) || '-' || substr(c, 5);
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

commit;
