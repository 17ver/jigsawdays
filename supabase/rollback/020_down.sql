-- ย้อน migration 020 (RLS ไม่ได้เปลี่ยน จึงไม่ต้องย้อน)
begin;
grant truncate, references, trigger on public.records to authenticated;
grant insert, update, delete, truncate, references, trigger on public.profiles to authenticated;
create or replace function public.is_member(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = p_user
      and member_until >= (now() at time zone 'Asia/Bangkok')::date
  );
$$;
grant execute on function
  public.admin_list_code_uses(text, text), public.admin_list_members(text), public.admin_list_pass_codes(text, int),
  public.admin_list_slip_payments(text, int), public.admin_make_pass_codes(text, int, text, int, int),
  public.admin_set_member_note(text, uuid, text), public.admin_stats(text)
to anon;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
commit;
