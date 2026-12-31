#!/usr/bin/env bash
# เทสต์สิทธิ์ฐานข้อมูลทั้งชุดในฐานชั่วคราว (ต้องมี Docker): bash supabase/tests/run.sh
# ไม่ต่อกับฐาน staging หรือฐานจริง และลบฐานชั่วคราวเมื่อจบ
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=${IMAGE:-supabase/postgres:17.6.1.063@sha256:178f0976b54a39237096bfa310c1a352dbc82fb1b08dda45cdb8acb5d40c1426}
NAME=jigsawdays-dbtest-$$
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres -p 127.0.0.1::5432 -v "$PWD:/supabase:ro" "$IMAGE" >/dev/null

sql() { # sql <role> <psql args...>
  local role=$1; shift
  docker exec -e PGPASSWORD=postgres -e PGOPTIONS=--client-min-messages=warning "$NAME" psql -X -q -v ON_ERROR_STOP=1 -h localhost -U "$role" -d postgres "$@" >/dev/null
}
ready=0
for _ in $(seq 1 60); do
  # รอให้ผ่านทั้งช่วงตั้งค่าครั้งแรกและการเริ่มใหม่ของ image
  if docker exec "$NAME" pg_isready -q -h localhost && sql postgres -c 'select 1 from auth.users limit 1' 2>/dev/null; then ready=$((ready + 1)); else ready=0; fi
  [ "$ready" -ge 3 ] && break
  sleep 1
done
[ "$ready" -ge 3 ] || { docker logs --tail 40 "$NAME"; echo 'ฐานทดสอบไม่พร้อม'; exit 1; }

run_tests() { for t in access admin console payment; do sql postgres -f "/supabase/tests/$t.sql"; echo "ok  $1: $t"; done; }

sql supabase_admin -f /supabase/tests/bootstrap.sql
for f in migrations/*.sql; do
  case $f in *019_*) continue;; esac # 019 ต้องมีแอดมินที่ตั้ง Authenticator แล้ว (admin.sql ทดสอบทางเข้าแทน)
  sql postgres -f "/supabase/$f"
done
run_tests 'ติดตั้งใหม่'

# เทสต์ต้องจับได้จริง: ถอนสิทธิ์เท่าที่จำเป็นออก แล้ว access.sql ต้องไม่ผ่าน
sql postgres -f /supabase/rollback/020_down.sql
if sql postgres -f /supabase/tests/access.sql 2>/dev/null; then echo 'access.sql จับสิทธิ์ที่เกินไม่ได้'; exit 1; fi
echo 'ok  access.sql จับสิทธิ์ที่เกินได้'

# ย้อน 021 แล้วต้องกลับเป็นฟังก์ชันชุดเดิมได้โดยไม่มี error
sql postgres -f /supabase/rollback/021_down.sql
echo 'ok  ย้อน 021 ได้'

# ขั้นตอนหลังกู้คืน (รัน 017, 018, 020, 021 ซ้ำ + ตรวจสิทธิ์)
sql postgres -v project_ref=abcdefghijklmnopqrst -f /supabase/restore/after.sql
run_tests 'หลังกู้คืน'

# กู้ข้อมูลผู้ใช้คนเดียวจากไฟล์สำรอง (docs/restore-one-user.md)
CONTAINER=$NAME bash tests/one-user.sh
