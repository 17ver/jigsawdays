-- รหัสทดลอง: แอดมินใส่จำนวนวันเองได้ 1–364 วัน (หน้าแอดมินตั้งค่าเริ่ม 60) — หมอนัทสั่ง 2026-12-15
-- 365 วัน = รหัสโอน 250 บาท ใช้ครั้งเดียว 1 คน 1 รหัส เหมือนเดิม
-- แทนที่ฟังก์ชันจาก 006/008 ทั้งหมด (รันไฟล์นี้อย่างเดียวก็พอ ไม่ต้องรัน 008 ก่อน)

create or replace function public.admin_make_pass_codes(
  p_token text, p_count int, p_note text, p_days int default 365, p_open_days int default 7)
returns table (code text) language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_code text;
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'days must be 1-365';
  end if;
  if p_days < 365 then
    select m.code into v_code from public.make_pass_codes(1, left(p_note, 120), p_days) m;
    update public.pass_codes c
      set shared = true, redeem_until = v_today + least(greatest(coalesce(p_open_days, 7), 1), 60)
      where c.code = v_code;
    code := v_code;
    return next;
    return;
  end if;
  return query select m.code from public.make_pass_codes(least(greatest(p_count, 1), 50), left(p_note, 120), p_days) m;
end;
$$;

revoke all on function public.admin_make_pass_codes(text, int, text, int, int) from public;
grant execute on function public.admin_make_pass_codes(text, int, text, int, int) to anon, authenticated;
