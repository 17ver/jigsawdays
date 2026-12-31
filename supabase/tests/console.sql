-- เทสต์หน้าแอดมินรุ่นใหม่ (migration 021) ใช้กับฐานทดสอบเท่านั้น ทุกอย่าง rollback ตอนจบ
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/console.sql
begin;
insert into auth.users (id, email)
  select ('00000000-0000-4000-8000-0000000000' || x)::uuid, x || '@test.invalid' from unnest(array['0a', '0b', '0c', '0d']) x;
insert into public.profiles (user_id, display_name, member_until, created_at) values
  ('00000000-0000-4000-8000-00000000000a', 'แอดมิน', null, now()),
  ('00000000-0000-4000-8000-00000000000b', 'สมชาย 100%', (now() at time zone 'Asia/Bangkok')::date + 5, now()),
  ('00000000-0000-4000-8000-00000000000c', 'Suda', (now() at time zone 'Asia/Bangkok')::date + 200, now()),
  ('00000000-0000-4000-8000-00000000000d', 'Old', (now() at time zone 'Asia/Bangkok')::date - 3, now());
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-00000000000a', now(), now());
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), '00000000-0000-4000-8000-00000000000a', 'totp', 'verified', now(), now(), 'x');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-00000000000a');
-- เที่ยงคืนวันที่ 1 ตามเวลาไทยเป็นของเดือนใหม่ ก่อนหน้านั้น 1 วินาทีเป็นของเดือนเก่า
insert into public.slip_payments (trans_ref, user_id, amount, trans_at, days, member_until, created_at) values
  ('REF1', '00000000-0000-4000-8000-00000000000c', 299, now(), 365, '2027-01-01', '2026-02-28 16:59:59+00'),
  ('REF2', '00000000-0000-4000-8000-00000000000c', 299, now(), 365, '2027-01-01', '2026-02-28 17:00:00+00');
insert into public.slip_queue (user_id, status, reason, created_at) values
  ('00000000-0000-4000-8000-00000000000b', 'failed', 'amount', now() - interval '1 day'),
  ('00000000-0000-4000-8000-00000000000b', 'waiting', null, now() - interval '2 hours');

create function pg_temp.act(u text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-00000000000' || u,
    'role', 'authenticated', 'aal', 'aal2', 'session_id', '00000000-0000-4000-8000-0000000000' || u || '1',
    'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
$$;

do $$
declare
  one text; room text; r jsonb; n int;
begin
  perform pg_temp.act('a');
  -- รหัส: ปิดแล้วใช้ไม่ได้ เปิดกลับแล้วใช้ได้ ใช้ไปแล้วปิดไม่ได้
  select code into one from public.admin_make_pass_codes(null, 1, 'โอน 299: test_a', 365);
  select code into room from public.admin_make_pass_codes(null, 1, 'ทดลอง 60 วัน: ห้อง 1', 60, 7);
  assert public.admin_set_code_closed(null, one, true) and public.admin_set_code_closed(null, room, true), 'close';
  assert not public.admin_set_code_closed(null, one, true), 'close twice';
  assert public.check_pass_code(one) is null and public.check_pass_code(room) is null, 'closed code hidden';
  perform pg_temp.act('b');
  assert public.redeem_member_code(one) is null and public.redeem_member_code(room) is null, 'closed code refused';
  perform pg_temp.act('a');
  assert (public.admin_page_codes(null, 'closed', '', 20, 0) ->> 'total')::int >= 2, 'closed list';
  assert public.admin_set_code_closed(null, one, false) and public.admin_set_code_closed(null, room, false), 'open';
  perform pg_temp.act('b');
  assert public.redeem_member_code(room) is not null and public.redeem_member_code(upper(one)) is not null, 'works again';
  perform pg_temp.act('a');
  assert not public.admin_set_code_closed(null, one, true), 'used code cannot be closed';
  r := public.admin_page_codes(null, 'used', replace(one, '-', ''), 20, 0);
  assert (r ->> 'total')::int = 1 and r -> 'rows' -> 0 ->> 'used_by_name' = 'สมชาย 100%', 'search code';
  assert (public.admin_page_codes(null, 'open', 'ห้อง 1', 20, 0) -> 'rows' -> 0 ->> 'uses')::int = 1, 'uses';
  -- บัญชีที่ใช้รหัสถูกลบ รหัสต้องไม่กลับมาใช้ได้
  update public.pass_codes set used_by = null where code = one;
  assert public.check_pass_code(one) is null, 'used code stays used';

  -- สมาชิก: กลุ่ม ค้นหาแบบตรงตัว (% ไม่ใช่ตัวแทน) แบ่งหน้า
  update public.profiles set member_until = (now() at time zone 'Asia/Bangkok')::date + 5 where user_id = '00000000-0000-4000-8000-00000000000b';
  r := public.admin_page_members(null, 'soon', '100%', 20, 0);
  assert (r ->> 'total')::int = 1 and (r -> 'rows' -> 0 ->> 'days_left')::int = 5, 'soon';
  assert (public.admin_page_members(null, 'soon', 'ส%น', 20, 0) ->> 'total')::int = 0, 'literal search';
  assert (public.admin_page_members(null, 'expired', 'old', 20, 0) ->> 'total')::int = 1, 'expired';
  assert (public.admin_page_members(null, 'active', 'suda', 20, 0) -> 'rows' -> 0 ->> 'slip_total')::numeric = 598, 'paid total';
  assert jsonb_array_length(public.admin_page_members(null, 'active', 'suda', 20, 1) -> 'rows') = 0, 'offset';
  perform public.admin_set_member_note(null, '00000000-0000-4000-8000-00000000000b', 'ข้อความลับ');
  r := public.admin_member_history(null, '00000000-0000-4000-8000-00000000000b');
  assert jsonb_array_length(r -> 'events') = 3, 'history: ' || r::text; -- ห้อง + สลิปไม่ผ่าน + รอตรวจ

  -- เงิน: ตัดเดือนตามเวลาไทย
  assert (public.admin_page_slips(null, '2026-02', '', 20, 0) ->> 'sum')::numeric = 299, 'feb';
  r := public.admin_page_slips(null, '2026-03', '', 20, 0);
  assert (r ->> 'total')::int = 1 and r -> 'rows' -> 0 ->> 'trans_ref' = 'REF2', 'mar';
  assert (public.admin_page_slips(null, null, 'suda', 1, 0) ->> 'total')::int = 2, 'all';
  r := public.admin_slip_issues(null);
  assert jsonb_array_length(r) = 2 and not (r -> 0 ? 'image'), 'issues';

  r := public.admin_overview(null);
  assert (r ->> 'slips_stuck')::int = 1 and (r ->> 'slips_failed_7d')::int = 1 and (r ->> 'pro_14d')::int >= 1, 'attention: ' || r::text;
  assert jsonb_array_length(r -> 'months') = 12 and (r -> 'months' -> 11 ->> 'accounts')::int >= 4, 'months';
  assert (r ->> 'db_bytes')::bigint > 0 and jsonb_array_length(r -> 'jobs') >= 1, 'system';

  -- ประวัติ: สร้าง 2 ปิด 2 เปิด 2 หมายเหตุ 1 และไม่เก็บเนื้อหาหมายเหตุ
  r := public.admin_page_log(null, 20, 0);
  select count(*) into n from public.admin_log where admin_id = '00000000-0000-4000-8000-00000000000a';
  assert n = 7 and r -> 'rows' -> 0 ->> 'admin_name' = 'แอดมิน', 'log ' || n;
  assert r::text not like '%ข้อความลับ%', 'log keeps no note text';
end;
$$;
rollback;
\echo console tests passed
