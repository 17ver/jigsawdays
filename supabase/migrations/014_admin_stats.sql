-- หน้าแอดมิน "ตัวเลขภาพรวม" (หมอนัทขอ 2026-12-17)
-- นับรวมอย่างเดียว ไม่คืนชื่อหรือข้อมูลรายคน ไม่แตะนิสัย/ไดอารี่ (ตาราง records)
-- ใช้ต่อจาก 013 (ต้องมี profiles.last_seen_at)

create or replace function public.admin_stats(p_token text)
returns table (
  accounts int, accounts_7d int, accounts_30d int,
  pro_active int, pro_soon int, pro_expired int,
  seen_7d int, seen_30d int,
  slips_month int, slips_month_thb numeric, slips_all int, slips_all_thb numeric,
  slips_waiting int, trial_uses_30d int, team_codes_30d int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_month timestamptz := date_trunc('month', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
begin
  if not public.admin_check(p_token) then
    raise exception 'not admin';
  end if;
  return query select
    (select count(*)::int from public.profiles),
    (select count(*)::int from public.profiles p where p.created_at > now() - interval '7 days'),
    (select count(*)::int from public.profiles p where p.created_at > now() - interval '30 days'),
    (select count(*)::int from public.profiles p where p.member_until >= v_today),
    (select count(*)::int from public.profiles p where p.member_until between v_today and v_today + 30),
    (select count(*)::int from public.profiles p where p.member_until < v_today),
    (select count(*)::int from public.profiles p where p.last_seen_at > now() - interval '7 days'),
    (select count(*)::int from public.profiles p where p.last_seen_at > now() - interval '30 days'),
    (select count(*)::int from public.slip_payments s where s.created_at >= v_month),
    (select coalesce(sum(s.amount), 0) from public.slip_payments s where s.created_at >= v_month),
    (select count(*)::int from public.slip_payments),
    (select coalesce(sum(s.amount), 0) from public.slip_payments s),
    (select count(*)::int from public.slip_queue q where q.status = 'waiting'),
    (select count(*)::int from public.pass_code_uses u where u.used_at > now() - interval '30 days'),
    (select count(*)::int from public.pass_codes c
       where not c.shared and c.used_at > now() - interval '30 days');
end;
$$;

revoke all on function public.admin_stats(text) from public;
grant execute on function public.admin_stats(text) to anon, authenticated;
