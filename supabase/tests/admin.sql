-- เทสต์สิทธิ์แอดมิน (migration 018) ใช้กับฐานทดสอบเท่านั้น ทุกอย่าง rollback ตอนจบ
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/admin.sql
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.invalid'), ('00000000-0000-4000-8000-00000000000b', 'b@test.invalid');
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', now(), now()),
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-00000000000b', now(), now());
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
  select gen_random_uuid(), id, 'totp', 'verified', now(), now(), 'x' from auth.users where email in ('a@test.invalid', 'b@test.invalid');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-00000000000a');

create function pg_temp.act(u text, aal text, age interval, method text default 'totp') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
    'sub', '00000000-0000-4000-8000-00000000000' || u, 'role', 'authenticated', 'aal', aal,
    'session_id', '00000000-0000-4000-8000-0000000000' || u || '1',
    'amr', jsonb_build_array(jsonb_build_object('method', method, 'timestamp', extract(epoch from now() - age)::bigint)))::text, true);
$$;

do $$
declare
  f record; r text; t text; n int;
begin
  -- คนนอกแตะตารางและฟังก์ชันภายในไม่ได้
  foreach r in array array['anon', 'authenticated'] loop
    foreach t in array array['admin_users', 'admin_accounts', 'admin_sessions', 'admin_attempts', 'pass_codes'] loop
      assert not has_table_privilege(r, 'public.' || t, 'select,insert,update,delete'), r || ' ' || t;
    end loop;
    foreach t in array array['admin_check(text)', 'admin_token_hash(text)', 'make_pass_codes(int,text,int)', 'set_admin_password(text,text)'] loop
      assert not has_function_privilege(r, 'public.' || t, 'execute'), r || ' ' || t;
    end loop;
  end loop;
  assert not has_function_privilege('anon', 'public.admin_state()', 'execute');
  assert not has_function_privilege('anon', 'public.admin_sign_out()', 'execute');

  -- สถานะ
  assert public.admin_state() = 'none' and not public.admin_check(null) and not public.admin_check(''), 'no login';
  perform pg_temp.act('b', 'aal2', '1 minute');
  assert public.admin_state() = 'none' and not public.admin_check(null), 'not an admin';
  perform pg_temp.act('a', 'aal1', '1 minute', 'oauth');
  assert public.admin_state() = 'mfa' and not public.admin_check(null), 'no code';
  perform pg_temp.act('a', 'aal2', '1 minute', 'oauth');
  assert public.admin_state() = 'mfa', 'no totp';
  perform pg_temp.act('a', 'aal2', '13 hours');
  assert public.admin_state() = 'mfa', 'expired';
  perform pg_temp.act('a', 'aal2', '1 minute');
  assert public.admin_state() = 'ok' and public.admin_check(null), 'ok';

  -- ออกจากระบบแอดมินแล้วรหัสรอบเดิมใช้ไม่ได้
  perform public.admin_sign_out();
  assert public.admin_state() = 'mfa', 'signed out';
  perform pg_temp.act('a', 'aal2', '-1 minute');
  assert public.admin_state() = 'ok', 'new code';
  -- ถอด Authenticator หรือ session หายไป
  update auth.mfa_factors set status = 'unverified' where user_id = '00000000-0000-4000-8000-00000000000a';
  assert public.admin_state() = 'mfa', 'factor removed';
  update auth.mfa_factors set status = 'verified' where user_id = '00000000-0000-4000-8000-00000000000a';
  delete from auth.sessions where id = '00000000-0000-4000-8000-0000000000a1';
  assert public.admin_state() = 'mfa', 'session gone';
  insert into auth.sessions (id, user_id, created_at, updated_at)
    values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', now(), now());

  -- ทุกฟังก์ชันแอดมินที่คนนอกเรียกได้ ต้องปฏิเสธคนที่ไม่ใช่แอดมิน (ฟังก์ชันใหม่ถูกตรวจเองอัตโนมัติ)
  perform pg_temp.act('b', 'aal2', '1 minute');
  n := 0;
  for f in select p.oid::regprocedure as sig, p.proargtypes::regtype[] as args from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
             and p.proname not in ('admin_login', 'admin_logout', 'admin_state', 'admin_sign_out')
             and has_function_privilege('authenticated', p.oid, 'execute') loop
    begin
      select string_agg('null::' || a, ',') into t from unnest(f.args) a;
      execute format('select * from %s(%s)', split_part(f.sig::text, '(', 1), t);
      raise exception 'open: %', f.sig using errcode = 'P0999';
    exception when raise_exception then
      assert sqlerrm = 'not admin', f.sig::text || ': ' || sqlerrm;
    end;
    n := n + 1;
  end loop;
  assert n >= 7, 'admin functions checked: ' || n;

  -- แอดมินสร้างรหัสได้ รูปแบบเดิม
  perform pg_temp.act('a', 'aal2', '-1 minute');
  select count(*) into n from public.admin_make_pass_codes(null, 20, 'test', 365)
    where code ~ '^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$';
  assert n = 20, 'codes';
  perform * from public.admin_stats(null);

  -- ทางเข้าเดิมยังใช้ได้ และเก็บ token แบบ hash
  perform set_config('request.jwt.claims', '', true);
  delete from public.admin_attempts;
  perform public.set_admin_password('test-only', 'only-for-this-test');
  t := public.admin_login('test-only', 'only-for-this-test');
  assert public.admin_check(t) and not public.admin_check(t || 'x');
  assert not exists (select 1 from public.admin_sessions where token = t), 'hashed';
  assert not public.admin_check((select token from public.admin_sessions where username = 'test-only')), 'hash is not a token';
  perform public.admin_logout(t);
  assert not public.admin_check(t), 'logged out';
  assert public.admin_login('test-only', 'wrong') is null;
end;
$$;
rollback;
\echo admin tests passed
