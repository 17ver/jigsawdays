-- จำกัดจำนวนครั้งที่ส่งสลิปต่อบัญชี (ตรวจความปลอดภัย 2026-12-17)
-- เหตุผล: ทุกครั้งที่ส่งสลิป Edge Function `verify-slip` ใช้โควตา SlipOK 1 ครั้ง (แพ็กเกจฟรี 100 สลิป/เดือน)
-- และสลิปที่ธนาคารให้รอถูกเก็บรูปไว้ในคิว ถ้าไม่จำกัด คนที่ล็อกอิน LINE คนเดียวก็กดส่งรัว ๆ
-- จนโควตาหมด (คนจ่ายเงินจริงตรวจไม่ได้) หรือฐานข้อมูลเต็มได้
-- กติกา: ไม่เกิน 5 ครั้งใน 10 นาที และไม่เกิน 20 ครั้งใน 1 วัน ต่อบัญชี (คนจ่ายจริงใช้ 1–2 ครั้ง)
-- เก็บแค่ user_id + เวลา ไม่เก็บรูปหรือข้อมูลสลิป ลบแถวเก่าเกิน 2 วันเอง

create table if not exists public.slip_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists slip_attempts_user_at on public.slip_attempts (user_id, at);
alter table public.slip_attempts enable row level security;
revoke all on public.slip_attempts from anon, authenticated;

-- เรียกจาก Edge Function (service role) ก่อนส่งสลิปไป SlipOK: true = ส่งได้ (และนับครั้งนี้), false = ถี่เกินไป
create or replace function public.slip_attempt_ok(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then
    return false;
  end if;
  -- กันกดพร้อมกันหลายคำขอ
  perform pg_advisory_xact_lock(hashtext('slip_attempt:' || p_user::text));
  if (select count(*) from public.slip_attempts where user_id = p_user and at > now() - interval '10 minutes') >= 5
     or (select count(*) from public.slip_attempts where user_id = p_user and at > now() - interval '1 day') >= 20 then
    return false;
  end if;
  insert into public.slip_attempts (user_id) values (p_user);
  delete from public.slip_attempts where at < now() - interval '2 days';
  return true;
end;
$$;
revoke all on function public.slip_attempt_ok(uuid) from public, anon, authenticated;
grant execute on function public.slip_attempt_ok(uuid) to service_role;
