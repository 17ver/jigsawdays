-- เติมส่วนของ Supabase Auth ที่ไม่มีใน image ฐานข้อมูลเปล่า (ใช้กับฐานทดสอบชั่วคราวเท่านั้น)
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists auth.sessions (id uuid primary key, user_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz, updated_at timestamptz);
create table if not exists auth.mfa_factors (id uuid primary key, user_id uuid references auth.users (id) on delete cascade,
  friendly_name text, factor_type text, status text, created_at timestamptz, updated_at timestamptz, secret text);
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to postgres, anon, authenticated, service_role;
grant all on auth.sessions, auth.mfa_factors to postgres;
grant execute on function auth.jwt(), auth.uid() to public;
