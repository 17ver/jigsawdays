-- คิวตรวจสลิปที่ธนาคารยังให้รอ (หมอนัทขอ 2026-12-16: "การตรวจสลิปไม่ใช่หน้าที่ของลูกค้า")
-- สลิปบางธนาคาร (เช่น กรุงเทพ) ตรวจกับ SlipOK ได้หลังโอนไปสักพัก
-- → Edge Function `verify-slip` เก็บรูปสลิปไว้ในคิวชั่วคราว แล้วบอกลูกค้าว่า "ได้รับสลิปแล้ว กำลังตรวจสอบ"
-- → cron เรียก verify-slip (โหมด process) ทุก 2 นาที ตรวจซ้ำเอง ผ่านแล้วเปิด/ต่อ Pro และลบรูปทิ้งทันที
-- รูปสลิปมีชื่อผู้โอน: เก็บเท่าที่จำเป็น ลบรูปทันทีที่ตรวจเสร็จ (ผ่านหรือไม่ผ่าน) ลบแถวเก่าเกิน 30 วัน

create table if not exists public.slip_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  image bytea,                         -- รูปสลิป (ลบเป็น null เมื่อตรวจเสร็จ)
  mime text not null default 'image/jpeg',
  status text not null default 'waiting' check (status in ('waiting', 'done', 'failed')),
  reason text,                         -- เหตุผลเมื่อไม่ผ่าน (amount/receiver/used/...)
  member_until date,                   -- วันหมดอายุใหม่เมื่อผ่าน
  tries int not null default 0,
  retry_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists slip_queue_due on public.slip_queue (retry_at) where status = 'waiting';
alter table public.slip_queue enable row level security;
revoke all on public.slip_queue from anon, authenticated;

-- ลูกค้าดูสถานะสลิปล่าสุดของตัวเอง (ไม่เห็นรูป)
create or replace function public.my_slip_status()
returns table (status text, reason text, member_until date, retry_at timestamptz, created_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select q.status, q.reason, q.member_until, q.retry_at, q.created_at
  from public.slip_queue q
  where q.user_id = auth.uid() and q.created_at > now() - interval '1 day'
  order by q.created_at desc
  limit 1;
$$;
revoke all on function public.my_slip_status() from public, anon;
grant execute on function public.my_slip_status() to authenticated;

-- ล้างแถวเก่า (รูปถูกลบไปแล้วตั้งแต่ตรวจเสร็จ)
create or replace function public.purge_slip_queue()
returns void language sql security definer set search_path = '' as $$
  update public.slip_queue set image = null where status <> 'waiting' and image is not null;
  delete from public.slip_queue where created_at < now() - interval '30 days';
$$;
revoke all on function public.purge_slip_queue() from public, anon, authenticated;

-- ตัวตั้งเวลา: เรียก Edge Function ให้ตรวจคิวทุก 2 นาที
-- verify-slip ปิด "Verify JWT" ไว้ และโหมด process ไม่รับข้อมูลจากผู้เรียก (ตรวจเฉพาะคิวที่ถึงเวลา) จึงไม่ต้องใช้คีย์
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname in ('process-slip-queue', 'purge-slip-queue');
select cron.schedule(
  'process-slip-queue',
  '*/2 * * * *',
  $$select net.http_post(
      url := 'https://ofwaakudifnpnxdnbbjz.supabase.co/functions/v1/verify-slip',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{"process": true}'::jsonb
    )
    where exists (select 1 from public.slip_queue where status = 'waiting' and retry_at <= now());$$
);
select cron.schedule('purge-slip-queue', '30 20 * * *', $$select public.purge_slip_queue();$$);
