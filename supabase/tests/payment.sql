-- เทสต์สิทธิ์และคิวของระบบสลิป (migration 017) ใช้กับฐานทดสอบเท่านั้น ทุกอย่าง rollback ตอนจบ
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/payment.sql
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.invalid'), ('00000000-0000-4000-8000-00000000000b', 'b@test.invalid');
delete from public.slip_queue;
select public.install_slip_cron('abcdefghijklmnopqrst');
do $$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  today date := (now() at time zone 'Asia/Bangkok')::date;
  s text; old text; n int; r text; f text; q record;
begin
  -- สิทธิ์: ผู้ใช้ทั่วไปเรียกฟังก์ชันหลังบ้านไม่ได้
  foreach r in array array['anon', 'authenticated'] loop
    foreach f in array array['grant_pro_from_slip(uuid,text,numeric,timestamptz,int)', 'slip_attempt_ok(uuid)',
      'claim_slip_queue(int,int)', 'check_slip_cron_secret(text)', 'run_slip_queue(text)', 'install_slip_cron(text)'] loop
      assert not has_function_privilege(r, 'public.' || f, 'execute'), r || ' ' || f;
    end loop;
    foreach f in array array['slip_queue', 'slip_payments', 'slip_attempts'] loop
      assert not has_table_privilege(r, 'public.' || f, 'select,insert,update,delete'), r || ' ' || f;
    end loop;
  end loop;
  assert has_function_privilege('service_role', 'public.claim_slip_queue(int,int)', 'execute');
  assert not has_function_privilege('service_role', 'public.install_slip_cron(text)', 'execute');

  -- รหัสของงานตั้งเวลา
  select decrypted_secret into old from vault.decrypted_secrets where name = 'slip_cron_secret';
  assert length(old) = 64 and public.check_slip_cron_secret(old), 'secret ok';
  assert not public.check_slip_cron_secret(repeat('0', 64)) and not public.check_slip_cron_secret('') and not public.check_slip_cron_secret(null);
  perform public.install_slip_cron('abcdefghijklmnopqrst');
  select decrypted_secret into s from vault.decrypted_secrets where name = 'slip_cron_secret';
  assert s <> old and public.check_slip_cron_secret(s) and not public.check_slip_cron_secret(old), 'rotated';
  select count(*), min(command) into n, f from cron.job where jobname = 'process-slip-queue';
  assert n = 1 and position(s in f) = 0, 'one job, no secret in it';
  delete from vault.secrets where name = 'slip_cron_secret';
  assert not public.check_slip_cron_secret(s), 'no secret = closed';

  -- คิว: จองแล้วรอบอื่นไม่ได้ใบเดิม, หมดเวลาจองแล้วรับช่วงได้, ครบจำนวนครั้งปิดรายการ
  insert into public.slip_queue (user_id, image) values (a, '\x01');
  insert into public.slip_queue (user_id, image, retry_at) values (a, '\x02', now() + interval '5 minutes');
  select * into q from public.claim_slip_queue(10, 8);
  assert q.user_id = a and q.tries = 1 and q.claim_id is not null, 'claimed';
  assert (select count(*) from public.claim_slip_queue(10, 8)) = 0, 'not twice';
  update public.slip_queue set claimed_until = now() - interval '1 second' where id = q.id;
  assert (select tries from public.claim_slip_queue(10, 8)) = 2, 'taken over';
  update public.slip_queue set claimed_until = null, tries = 8 where id = q.id;
  assert (select count(*) from public.claim_slip_queue(10, 8)) = 0, 'max tries';
  assert (select status = 'failed' and image is null from public.slip_queue where id = q.id), 'closed';

  -- Pro: สลิปเดียวใช้ได้ครั้งเดียว
  assert public.grant_pro_from_slip(a, 'T1', 299, now(), 365) = today + 365;
  assert public.grant_pro_from_slip(a, 'T1', 299, now(), 365) = today + 365, 'same slip, same answer';
  assert public.grant_pro_from_slip(b, 'T1', 299, now(), 365) is null, 'other user';
  assert (select member_until from public.profiles where user_id = a) = today + 365, 'granted once';
  assert not exists (select 1 from public.profiles where user_id = b and member_until is not null);
  assert public.grant_pro_from_slip(a, 'T2', 299, now(), 365) = today + 730, 'renewal stacks';
  begin
    perform public.grant_pro_from_slip(a, 'T3', 299, null, 365);
    raise exception 'accepted null time' using errcode = 'P0999';
  exception when raise_exception then null;
  end;

  -- จำกัดจำนวนครั้ง
  for n in 1..5 loop assert public.slip_attempt_ok(b); end loop;
  assert not public.slip_attempt_ok(b), '6th blocked';
  assert public.slip_attempt_ok(a), 'per user';
end;
$$;
rollback;
\echo payment tests passed
