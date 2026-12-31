-- ปรับคิวตรวจสลิปให้ทนทานขึ้น (2026-12-31)
--   ก) งานตั้งเวลาส่งรหัสยืนยันไปกับคำขอ รหัสสุ่มและเก็บใน Supabase Vault ไม่มีใครต้องเห็นหรือคัดลอก
--   ข) สลิปแต่ละใบถูกจองตรวจได้ทีละรอบ
--   ค) ส่งสลิปใบเดิมพร้อมกันสองครั้งจากบัญชีเดียวกัน ได้คำตอบเดียวกัน
-- ลำดับติดตั้ง: 1) รันไฟล์นี้  2) select public.install_slip_cron('<project ref>');  3) deploy verify-slip รุ่นใหม่
-- (ฟังก์ชันรุ่นเก่าไม่สนใจรหัสที่ส่งไป จึงไม่มีช่วงที่ระบบหยุด) ย้อนกลับ: supabase/rollback/017_down.sql
begin;

alter table public.slip_queue
  add column if not exists claim_id uuid,
  add column if not exists claimed_until timestamptz;

-- จองสลิปที่ถึงเวลา: skip locked = สองรอบที่ทำงานพร้อมกันไม่ได้ใบเดียวกัน
-- จองได้ 5 นาที ถ้ารอบนั้นล้มกลางทาง รอบหลังรับช่วงได้; นับจำนวนครั้งตั้งแต่ตอนจอง
create or replace function public.claim_slip_queue(p_limit int default 10, p_max_tries int default 8)
returns table (id uuid, user_id uuid, image bytea, mime text, tries int, claim_id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- ล้มกลางทางครบจำนวนครั้งแล้ว: ปิดรายการ ลบรูป
  update public.slip_queue q
    set status = 'failed', reason = 'unavailable', image = null, claim_id = null, claimed_until = null, updated_at = now()
    where q.status = 'waiting' and q.tries >= p_max_tries and q.retry_at <= now()
      and (q.claimed_until is null or q.claimed_until < now());
  return query
    update public.slip_queue q
      set claim_id = gen_random_uuid(), claimed_until = now() + interval '5 minutes', tries = q.tries + 1, updated_at = now()
      where q.id in (
        select w.id from public.slip_queue w
        where w.status = 'waiting' and w.retry_at <= now() and w.tries < p_max_tries
          and (w.claimed_until is null or w.claimed_until < now())
        order by w.retry_at
        limit least(greatest(coalesce(p_limit, 10), 1), 10)
        for update skip locked)
      returning q.id, q.user_id, q.image, q.mime, q.tries, q.claim_id;
end;
$$;

-- ตรวจรหัสที่งานตั้งเวลาส่งมา (เทียบค่า hash) ไม่มีรหัสใน Vault = ไม่ผ่าน
create or replace function public.check_slip_cron_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and exists (
    select 1 from vault.decrypted_secrets s
    where s.name = 'slip_cron_secret'
      and extensions.digest(s.decrypted_secret, 'sha256') = extensions.digest(p_secret, 'sha256')), false);
$$;

-- งานตั้งเวลาเรียกตัวนี้: มีสลิปถึงเวลาเท่านั้นจึงเรียก Edge Function
create or replace function public.run_slip_queue(p_project_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_secret text;
begin
  if not exists (select 1 from public.slip_queue where status = 'waiting' and retry_at <= now()
                   and (claimed_until is null or claimed_until < now())) then
    return;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'slip_cron_secret';
  if v_secret is null then
    raise exception 'slip_cron_secret missing: run install_slip_cron';
  end if;
  perform net.http_post(
    url := format('https://%s.supabase.co/functions/v1/verify-slip', p_project_ref),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{"process": true}'::jsonb);
end;
$$;

-- ติดตั้ง/เปลี่ยนรหัสใหม่: รันซ้ำได้ ทุกครั้งสุ่มรหัสใหม่ และตั้งงานตั้งเวลาให้ชี้โปรเจกต์นี้
create or replace function public.install_slip_cron(p_project_ref text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_new text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if p_project_ref is null or p_project_ref !~ '^[a-z0-9]{20}$' then
    raise exception 'bad project ref';
  end if;
  select id into v_id from vault.secrets where name = 'slip_cron_secret';
  if v_id is null then
    perform vault.create_secret(v_new, 'slip_cron_secret', 'verify-slip queue scheduler');
  else
    perform vault.update_secret(v_id, v_new);
  end if;
  perform cron.schedule('process-slip-queue', '*/2 * * * *',
    format('select public.run_slip_queue(%L);', p_project_ref));
end;
$$;

-- เหมือน migration 010 แต่: ตรวจค่าที่รับเข้ามา และส่งใบเดิมพร้อมกันจากบัญชีเดิม → คืนวันหมดอายุเดิม
create or replace function public.grant_pro_from_slip(
  p_user uuid, p_trans_ref text, p_amount numeric, p_trans_at timestamptz, p_days int default 365)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_current date;
  v_until date;
  v_owner uuid;
begin
  if p_user is null or coalesce(trim(p_trans_ref), '') = '' or p_trans_at is null
     or coalesce(p_amount, 0) <= 0 or p_days is null or p_days not between 1 and 366 then
    raise exception 'bad input';
  end if;

  -- ทีละคำขอต่อเลขอ้างอิง แล้วจึงดูว่าใช้ไปหรือยัง
  perform pg_advisory_xact_lock(hashtextextended('slip_ref:' || p_trans_ref, 0));
  select user_id, member_until into v_owner, v_until from public.slip_payments where trans_ref = p_trans_ref;
  if found then
    return case when v_owner = p_user then v_until else null end;
  end if;

  -- ล็อกแถวโปรไฟล์กันกดพร้อมกันสองสลิป
  insert into public.profiles (user_id) values (p_user) on conflict (user_id) do nothing;
  select member_until into v_current from public.profiles where user_id = p_user for update;
  v_until := greatest(coalesce(v_current, v_today), v_today) + p_days;
  insert into public.slip_payments (trans_ref, user_id, amount, trans_at, days, member_until)
    values (p_trans_ref, p_user, p_amount, p_trans_at, p_days, v_until);
  update public.profiles set member_until = v_until where user_id = p_user;
  return v_until;
end;
$$;

revoke all on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int),
  public.claim_slip_queue(int, int), public.check_slip_cron_secret(text),
  public.run_slip_queue(text), public.install_slip_cron(text) from public, anon, authenticated, service_role;
grant execute on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int),
  public.claim_slip_queue(int, int), public.check_slip_cron_secret(text) to service_role;

commit;
