-- รหัสทดลองใช้ร่วมทั้งห้อง: 30 → 60 วัน (หมอนัทสั่ง 2026-12-15)
-- และตัดทางเมมเบอร์ YouTube ออก เหลือรหัสโอน 250 บาท (365 วัน, 1 คน 1 รหัส) กับรหัสทดลอง 60 วัน
-- รหัสทดลอง 30 วันที่สร้างไว้ก่อนหน้า ยังกรอกได้ตามเดิมจนพ้นช่วงที่ตั้งไว้ (redeem_member_code ใช้ days ของแต่ละรหัส)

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
  if p_days not in (60, 365) then
    raise exception 'days must be 60 or 365';
  end if;
  if p_days = 60 then
    select m.code into v_code from public.make_pass_codes(1, left(p_note, 120), 60) m;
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
