-- สมัคร/ต่อ Jigsawdays Pro อัตโนมัติด้วยสลิปโอนเงิน (หมอนัทเลือก 2026-12-15)
-- ผู้ใช้โอน 250 บาท → อัปโหลดสลิปในแอป → Edge Function `verify-slip` ส่งไปตรวจกับ SlipOK
-- ผ่านแล้วเรียก grant_pro_from_slip() ด้วย service role → ได้ Pro 365 วัน ไม่ต้องใช้รหัส
-- รหัสจากหน้าแอดมิน (โอน/ทดลอง) ยังใช้ได้เหมือนเดิม

create table if not exists public.slip_payments (
  trans_ref text primary key,      -- เลขอ้างอิงรายการจากธนาคาร: สลิปเดียวใช้ได้ครั้งเดียว
  user_id uuid references auth.users (id) on delete set null,
  amount numeric(12, 2) not null,
  trans_at timestamptz,            -- เวลาโอนตามสลิป
  days int not null,
  member_until date not null,      -- วันหมดอายุหลังได้ Pro จากสลิปนี้
  created_at timestamptz not null default now()
);
-- ไม่เก็บชื่อ/เลขบัญชีผู้โอน (เก็บเท่าที่จำเป็น ตาม PDPA)
alter table public.slip_payments enable row level security;
revoke all on public.slip_payments from anon, authenticated;

-- เรียกจาก Edge Function เท่านั้น (service role) ผู้ใช้เรียกตรงไม่ได้
-- คืนวันหมดอายุใหม่; สลิปนี้เคยใช้แล้ว → คืนวันหมดอายุเดิมถ้าเป็นของคนเดิม (กดซ้ำ/เน็ตหลุด) หรือ null ถ้าเป็นของคนอื่น
create or replace function public.grant_pro_from_slip(
  p_user uuid, p_trans_ref text, p_amount numeric, p_trans_at timestamptz, p_days int default 365)
returns date language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_current date;
  v_until date;
  v_owner uuid;
begin
  if p_user is null or coalesce(trim(p_trans_ref), '') = '' then
    raise exception 'bad input';
  end if;

  select user_id, member_until into v_owner, v_until from public.slip_payments where trans_ref = p_trans_ref;
  if found then
    return case when v_owner = p_user then v_until else null end;
  end if;

  -- ล็อกแถวโปรไฟล์กันกดพร้อมกันสองสลิป
  insert into public.profiles (user_id) values (p_user) on conflict (user_id) do nothing;
  select member_until into v_current from public.profiles where user_id = p_user for update;
  v_until := greatest(coalesce(v_current, v_today), v_today) + p_days;

  begin
    insert into public.slip_payments (trans_ref, user_id, amount, trans_at, days, member_until)
      values (p_trans_ref, p_user, p_amount, p_trans_at, p_days, v_until);
  exception when unique_violation then
    return null; -- มีคนส่งสลิปเดียวกันเข้ามาพร้อมกัน
  end;

  update public.profiles set member_until = v_until where user_id = p_user;
  return v_until;
end;
$$;
revoke all on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int) from public, anon, authenticated;
grant execute on function public.grant_pro_from_slip(uuid, text, numeric, timestamptz, int) to service_role;

-- หน้าแอดมิน: ดูรายการที่สมัครด้วยสลิป (เห็นแค่ชื่อ LINE ยอด เวลา ไม่เห็นข้อมูลนิสัย)
create or replace function public.admin_list_slip_payments(p_token text, p_limit int default 200)
returns table (trans_ref text, amount numeric, trans_at timestamptz, created_at timestamptz,
  display_name text, member_until date)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query
    select s.trans_ref, s.amount, s.trans_at, s.created_at, p.display_name, p.member_until
    from public.slip_payments s
    left join public.profiles p on p.user_id = s.user_id
    order by s.created_at desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;
revoke all on function public.admin_list_slip_payments(text, int) from public;
grant execute on function public.admin_list_slip_payments(text, int) to anon, authenticated;
