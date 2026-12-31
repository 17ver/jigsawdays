#!/usr/bin/env bash
# ลองกู้ข้อมูลผู้ใช้คนเดียวด้วยข้อมูลสมมติ (เรียกจาก run.sh): สำรอง → เข้ารหัส → ทำข้อมูลหาย → กู้ → ตรวจ
set -euo pipefail
cd "$(dirname "$0")/.."
A=00000000-0000-4000-8000-0000000000a1 B=00000000-0000-4000-8000-0000000000b1 C=00000000-0000-4000-8000-0000000000c1
export BACKUP_PASSPHRASE=test-only-passphrase
DB_URL="postgresql://postgres:postgres@$(docker port "$CONTAINER" 5432/tcp | head -n 1)/postgres"
export DB_URL
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export BACKUP_FILE=$work/backup.gpg
q() { psql -X -qAt -v ON_ERROR_STOP=1 "$DB_URL" "$@"; }
fail() { echo "one-user ไม่ผ่าน: $*"; cat "$work/out" 2>/dev/null || true; exit 1; }
is() { [ "$(q -c "$2")" = "$3" ] || fail "$1: ได้ $(q -c "$2") ควรเป็น $3"; }
restore() { env USER_ID="$A" "$@" bash restore/one-user.sh >"$work/out" 2>&1; }
# ข้อความในไดอารี่ของใครก็ตามต้องไม่โผล่ในสิ่งที่พิมพ์ออกมา
quiet() { ! grep -q 'ลับ' "$work/out" || fail "$1: มีเนื้อหาหลุดออกมา"; }
refuses() { local name=$1; shift; if restore "$@"; then fail "$name: ควรถูกปฏิเสธ"; fi; quiet "$name"; }
live="select count(*) from records where user_id='$A' and not deleted"
others="select md5(string_agg(r::text, '' order by user_id, tbl, key)) from records r where user_id <> '$A'"

q <<SQL
insert into auth.users (id, email, raw_user_meta_data) values ('$A', 'a1@test.invalid', '{"name":"A"}'), ('$B', 'b1@test.invalid', '{}'), ('$C', 'c1@test.invalid', '{}');
insert into profiles (user_id, member_until) values ('$A', current_date + 30), ('$B', current_date + 30), ('$C', current_date - 5);
insert into records (user_id, tbl, key, data, deleted, client_ts)
select u::uuid, t, k, d, false, 1000 from unnest(array['$A', '$B', '$C']) u, (values
  ('habits', 'h1', '{"id":"h1","name":"ลับ เดิน"}'::jsonb), ('habits', 'h2', '{"id":"h2","name":"ลับ น้ำ"}'),
  ('logs', 'h1|2026-12-01', '{"kind":"full"}'), ('logs', 'h1|2026-12-10', '{"kind":"full"}'), ('logs', 'h2|2026-12-10', '{"kind":"short"}'),
  ('diaries', '2026-12-01', '{"oneLine":"ลับ 1"}'),
  ('diaries', '2026-12-10', jsonb_build_object('oneLine', E'ลับ\t"สอง"\n\\\\.\nCOPY public.records (x) FROM stdin;\\\\N')),
  ('weeklyReflections', '2026-12-07', '{"note":"ลับ"}'), ('meta', 'identity', '"ลับ ตัวตน"')) v(t, k, d);
SQL
# คำสั่งแบบเดียวกับที่ supabase db dump ใช้
for s in roles schema; do echo '--' >"$work/$s.sql"; done
docker exec -e PGPASSWORD=postgres "$CONTAINER" pg_dump -h localhost -U postgres -d postgres --data-only --quote-all-identifiers -n public >"$work/data.sql" 2>/dev/null
tar -C "$work" -cz roles.sql schema.sql data.sql | gpg --batch --quiet --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" --symmetric --cipher-algo AES256 -o "$BACKUP_FILE"
q -c "create table zz_before as select tbl, key, data from records where user_id='$A'"
other_before=$(q -c "$others")
same="select count(*) from zz_before b join records r on r.user_id='$A' and r.tbl=b.tbl and r.key=b.key and not r.deleted and r.data=b.data"

# 1) แถวหายจากคลาวด์ + มีไดอารี่ที่แก้หลังสำรอง + มีวันที่เพิ่มหลังสำรอง
q -c "delete from records where user_id='$A' and (tbl in ('habits','logs') or key='2026-12-10');
  update records set data='{\"oneLine\":\"ลับ ใหม่\"}', client_ts=5000 where user_id='$A' and key='2026-12-01';
  insert into records (user_id, tbl, key, data, deleted, client_ts) values ('$A','diaries','2026-12-20','{}',false,6000)"
restore || fail 'ตัวอย่าง'; quiet 'ตัวอย่าง'
is 'ตัวอย่างไม่เขียน' "$live" 4
is 'ตัวอย่างไม่ส่งสัญญาณ' "select cloud_purged_at is null from profiles where user_id='$A'" t
restore APPLY=true || fail 'กู้แถวที่หาย'; quiet 'กู้แถวที่หาย'
is 'ครบเท่าเดิม ยกเว้นที่แก้ทีหลัง' "$same" 8
is 'ไม่ทับของใหม่กว่า' "select data->>'oneLine' from records where user_id='$A' and key='2026-12-01' and tbl='diaries'" 'ลับ ใหม่'
is 'ของหลังสำรองยังอยู่' "$live" 10
is 'ใช้เวลาเดิม' "select client_ts from records where user_id='$A' and key='h1'" 1000
is 'บอกแอปให้ซิงก์ใหม่' "select cloud_purged_at is not null from profiles where user_id='$A'" t

# 2) ผู้ใช้ลบนิสัยเอง: missing ไม่แตะ, deleted + ช่วงวัน กู้เฉพาะวันนั้นกับนิสัยที่ต้องใช้
q -c "update records set data=null, deleted=true, client_ts=7000 where user_id='$A' and (tbl in ('habits','logs') or key='2026-12-07')"
restore APPLY=true || fail missing; is 'missing ไม่กู้สิ่งที่ลบเอง' "$live" 4
restore MODE=deleted FROM=2026-12-01 TO=2026-12-02 APPLY=true || fail 'ช่วงวัน'
is 'เฉพาะช่วงวัน' "select string_agg(key, ' ' order by key) from records where user_id='$A' and not deleted and tbl in ('habits','logs')" 'h1 h1|2026-12-01'
is 'ไม่แพ้การลบเดิม' "select client_ts from records where user_id='$A' and key='h1'" 7000
restore MODE=deleted APPLY=true || fail deleted; is 'กู้ทั้งหมด' "$live" 10

# 3) เจ้าของกดลบข้อมูลทั้งหมด
q -c "delete from records where user_id='$A'; update auth.users set raw_user_meta_data = raw_user_meta_data || '{\"cloud_deleted_at\":\"2026-12-30T00:00:00.000Z\"}' where id='$A'"
refuses 'เจ้าของลบเอง' APPLY=true; is 'ยังไม่กู้' "$live" 0
restore MODE=deleted APPLY=true || fail 'กู้หลังเจ้าของลบ'; is 'กู้หลังเจ้าของลบ' "$same" 9
is 'เอาเครื่องหมายลบออก ชื่ออยู่ครบ' "select raw_user_meta_data::text from auth.users where id='$A'" '{"name": "A"}'

# 4) ต้องปฏิเสธ
refuses 'Pro หมดอายุ' USER_ID=$C
refuses 'ไม่มีในไฟล์' USER_ID=00000000-0000-4000-8000-0000000000ff
refuses 'รหัสผ่านผิด' BACKUP_PASSPHRASE=wrong
refuses 'วันที่ผิด' FROM=2026-02-31
refuses 'รหัสผู้ใช้ผิดรูปแบบ' USER_ID="x' or true"
refuses 'ฐานล่ม' DB_URL=postgresql://postgres@127.0.0.1:1/postgres

is 'ข้อมูลคนอื่นไม่เปลี่ยน' "$others" "$other_before"
q -c "drop table zz_before; delete from auth.users where id in ('$A', '$B', '$C')"
echo 'ok  กู้ข้อมูลผู้ใช้คนเดียว'
