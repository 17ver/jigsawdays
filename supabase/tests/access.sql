-- เทสต์การเข้าถึงข้อมูลข้ามบัญชีและสิทธิ์ที่เปิดให้คนนอก (migration 020) ใช้กับฐานทดสอบเท่านั้น ทุกอย่าง rollback ตอนจบ
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/access.sql
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.invalid'), ('00000000-0000-4000-8000-00000000000b', 'b@test.invalid'),
  ('00000000-0000-4000-8000-00000000000c', 'c@test.invalid');
insert into public.profiles (user_id, display_name, member_until) values
  ('00000000-0000-4000-8000-00000000000a', 'A', current_date + 30), ('00000000-0000-4000-8000-00000000000b', 'B', current_date + 30),
  ('00000000-0000-4000-8000-00000000000c', 'C', current_date - 30);
insert into public.records (user_id, tbl, key, data, deleted, client_ts) values
  ('00000000-0000-4000-8000-00000000000a', 'habits', 'k', '{"v":"a"}', false, 1),
  ('00000000-0000-4000-8000-00000000000b', 'habits', 'k', '{"v":"b"}', false, 1),
  ('00000000-0000-4000-8000-00000000000c', 'habits', 'k', '{"v":"c"}', false, 1);

-- สิ่งที่คนนอกเรียกหรือเข้าถึงได้ ต้องตรงกับรายการนี้เท่านั้น (เพิ่มของใหม่ = ต้องตั้งใจแก้รายการนี้)
do $$
declare
  got text; r text; want text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    select string_agg(p.proname, ' ' order by p.proname) into got from pg_proc p
      where p.pronamespace = 'public'::regnamespace and has_function_privilege(r, p.oid, 'execute')
        and p.proname not in ('admin_login', 'admin_logout'); -- ปิดด้วย 019
    want := case r when 'anon' then 'check_pass_code' else
      'admin_list_code_uses admin_list_members admin_list_pass_codes admin_list_slip_payments admin_make_pass_codes '
      || 'admin_member_history admin_overview admin_page_codes admin_page_log admin_page_members admin_page_slips '
      || 'admin_set_code_closed admin_set_member_note admin_sign_out admin_slip_issues admin_state admin_stats '
      || 'check_pass_code is_member my_slip_status '
      || 'record_consent redeem_member_code' end;
    assert got = want, format('%s functions: %s', r, got);
    select string_agg(c.relname || ':' || pr, ' ' order by c.relname, pr) into got
      from pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) pr
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f') and has_table_privilege(r, c.oid, pr);
    want := case r when 'anon' then null else 'records:DELETE records:INSERT records:SELECT records:UPDATE' end;
    assert got is not distinct from want, format('%s tables: %s', r, got);
  end loop;
  assert not has_column_privilege('authenticated', 'public.profiles', 'admin_note', 'select');
  assert not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 'rls';
  assert not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
    and not coalesce(array_to_string(proconfig, ',') like '%search_path=%', false)), 'search_path';
  -- ของที่สร้างใหม่ต้องปิดไว้ก่อน
  create table public.zz_new (id int);
  assert not has_table_privilege('authenticated', 'public.zz_new', 'select') and not has_table_privilege('anon', 'public.zz_new', 'select');
  drop table public.zz_new;
end;
$$;

-- ผู้ใช้ A (Pro) กับข้อมูลของ B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true) \g /dev/null
set local role authenticated;
do $$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  n int; q text;
begin
  assert (select count(*) from public.records) = 1 and (select data ->> 'v' from public.records) = 'a', 'reads only own';
  assert (select count(*) from (select user_id from public.profiles) p) = 1, 'own profile only';
  update public.records set data = '{"v":"x"}', client_ts = 9 where user_id = b;
  get diagnostics n = row_count; assert n = 0, 'update other';
  delete from public.records where user_id = b;
  get diagnostics n = row_count; assert n = 0, 'delete other';
  update public.records set data = '{"v":"a2"}', client_ts = 2 where user_id = a;
  get diagnostics n = row_count; assert n = 1, 'update own';
  insert into public.records (user_id, tbl, key, data, deleted, client_ts) values (a, 'habits', 'k2', '{}', false, 1);
  assert public.is_member(a) and not public.is_member(b), 'membership of others hidden';
  -- ต้องถูกปฏิเสธทั้งหมด
  foreach q in array array[
    format('insert into public.records (user_id, tbl, key, data, deleted, client_ts) values (%L, ''habits'', ''k3'', ''{}'', false, 1)', b),
    format('update public.records set user_id = %L where key = ''k2''', b),
    format('update public.profiles set member_until = ''2099-01-01'' where user_id = %L', a),
    format('insert into public.profiles (user_id) values (%L)', a),
    'select admin_note from public.profiles', 'select * from public.admin_users', 'select * from public.admin_log',
    'select public.write_admin_log(''x'', ''x'')', 'select * from public.pass_codes',
    'select * from public.pass_code_uses', 'select * from public.member_codes', 'select * from public.slip_payments',
    'select * from public.slip_queue', 'truncate public.records',
    'select public.make_pass_codes(1)', format('select public.grant_pro_from_slip(%L, ''X'', 299, now(), 365)', a)] loop
    begin
      execute q;
      raise exception 'allowed: %', q using errcode = 'P0999';
    exception when insufficient_privilege then null;
    end;
  end loop;
end;
$$;

-- C (Pro หมดอายุ): อ่านและลบของตัวเองได้ แต่เขียนไม่ได้
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  assert (select count(*) from public.records) = 1, 'expired reads own';
  begin
    insert into public.records (user_id, tbl, key, data, deleted, client_ts) values ('00000000-0000-4000-8000-00000000000c', 'habits', 'k4', '{}', false, 1);
    raise exception 'expired wrote' using errcode = 'P0999';
  exception when insufficient_privilege then null;
  end;
  delete from public.records;
  get diagnostics n = row_count; assert n = 1, 'expired deletes own';
end;
$$;
reset role;
do $$
begin
  assert (select data ->> 'v' from public.records where user_id = '00000000-0000-4000-8000-00000000000b') = 'b', 'B untouched';
end;
$$;
rollback;
\echo access tests passed
