-- Jigsawdays: เก็บข้อมูลของผู้ใช้แต่ละคนแบบ record ต่อ record (ใช้ซิงก์ข้ามเครื่อง)
-- แต่ละคนอ่าน/เขียนได้เฉพาะข้อมูลของตัวเอง (Row Level Security)

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null check (tbl in ('habits', 'logs', 'diaries', 'weeklyReflections', 'meta')),
  key text not null,
  data jsonb,
  deleted boolean not null default false,
  client_ts bigint not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, tbl, key)
);

create index if not exists records_user_updated on public.records (user_id, updated_at);

alter table public.records enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- อันที่แก้ล่าสุด (client_ts มากกว่า) ชนะ และตั้ง updated_at ใหม่ทุกครั้งที่เปลี่ยนจริง
create or replace function public.records_lww() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.client_ts < old.client_ts then
    return old;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_lww on public.records;
create trigger records_lww before insert or update on public.records
  for each row execute function public.records_lww();
