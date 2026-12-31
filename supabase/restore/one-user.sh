#!/usr/bin/env bash
# กู้ข้อมูลของผู้ใช้คนเดียวจากไฟล์สำรองรายสัปดาห์ (ดู docs/restore-one-user.md)
# - ถอดรหัสแบบส่งต่อในท่อ ข้อมูลของคนอื่นไม่ถูกเขียนลงดิสก์ และไม่พิมพ์เนื้อหาของใคร แสดงแค่จำนวน
# - ค่าเริ่มต้นคือ "ดูตัวอย่าง" ไม่เขียนอะไร ต้องตั้ง APPLY=true จึงเขียนจริง
# ใช้ผ่านตัวแปร: BACKUP_FILE BACKUP_PASSPHRASE DB_URL USER_ID [MODE=missing|deleted] [FROM] [TO] [APPLY=true]
set -euo pipefail
umask 077
cd_dir=$(cd "$(dirname "$0")" && pwd)
MODE=${MODE:-missing} FROM=${FROM:-} TO=${TO:-} APPLY=${APPLY:-false}
die() { echo "หยุด: $*" >&2; exit 1; }

for v in BACKUP_FILE BACKUP_PASSPHRASE DB_URL USER_ID; do [ -n "${!v:-}" ] || die "ไม่ได้ใส่ $v"; done
[[ $USER_ID =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || die 'รหัสผู้ใช้ (User UID) ไม่ถูกรูปแบบ'
[[ $MODE == missing || $MODE == deleted ]] || die 'MODE ต้องเป็น missing หรือ deleted'
[[ $APPLY == true || $APPLY == false ]] || die 'APPLY ต้องเป็น true หรือ false'
for d in "$FROM" "$TO"; do
  [ -z "$d" ] && continue
  [[ $d =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && $(date -d "$d" +%F 2>/dev/null) == "$d" ]] || die 'วันที่ต้องเป็นปี ค.ศ. แบบ YYYY-MM-DD'
done
[[ -z $FROM || -z $TO || ! $FROM > $TO ]] || die 'วันเริ่มต้องไม่หลังวันสุดท้าย'

tmp=$(mktemp -d)
trap 'shred -u "$tmp"/* 2>/dev/null || true; rm -rf "$tmp"' EXIT

# หยิบเฉพาะแถวของคนนี้จากตาราง records (รูปแบบ COPY: 1 แถว = 1 บรรทัด คั่นด้วย tab)
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt "$BACKUP_FILE" 3<<<"$BACKUP_PASSPHRASE" 2>"$tmp/gpg.log" |
  tar -xzO data.sql |
  UID_WANTED=$USER_ID awk -F'\t' '
    BEGIN { uid = ENVIRON["UID_WANTED"]; n = split("user_id tbl key data deleted client_ts", want, " ") }
    copying && $0 == "\\." { copying = 0; ours = 0; next }
    copying { if (ours && $at["user_id"] == uid) { line = $at[want[1]]; for (i = 2; i <= n; i++) line = line "\t" $at[want[i]]; print line } next }
    /^COPY .* FROM stdin;$/ {
      copying = 1; head = $0; gsub(/"/, "", head)
      if (head ~ /^COPY public\.records \(/) {
        ours = 1; found = 1; sub(/^[^(]*\(/, "", head); sub(/\).*$/, "", head)
        m = split(head, cols, /, */); for (i = 1; i <= m; i++) at[cols[i]] = i
        for (i = 1; i <= n; i++) if (!(want[i] in at)) bad = 1
      }
    }
    END { if (!found || bad || copying) exit 3 }' >"$tmp/rows" ||
  die 'อ่านไฟล์สำรองไม่ได้ (รหัสผ่านผิด ไฟล์เสีย หรือรูปแบบไฟล์เปลี่ยน)'
[ -s "$tmp/rows" ] || die 'ไม่มีข้อมูลของผู้ใช้คนนี้ในไฟล์สำรองชุดนี้ ลองชุดอื่น'

# VERBOSITY=terse ใน one-user.sql กันไม่ให้ข้อความ error พ่วงเนื้อหาของแถวออกมา
psql -X -q --dbname "$DB_URL" -v uid="$USER_ID" -v mode="$MODE" -v from_day="$FROM" -v to_day="$TO" -v apply="$APPLY" \
  -f "$cd_dir/one-user.sql" <"$tmp/rows"
