// หน้าแอดมิน: รายชื่อ Pro คนละแถว (หมอนัทขอ 2026-12-17, migration 013)
// เห็นแค่ชื่อ LINE · ได้ Pro มาจากทางไหน · ใช้ได้ถึง · จ่ายแล้วกี่ครั้ง · ใช้ล่าสุด · หมายเหตุแอดมิน
// ไม่เห็นนิสัยหรือไดอารี่ของใคร
import { useEffect, useState } from "react";
import { adminListMembers, adminSetMemberNote, type MemberRow } from "../sync/controller";

const SOURCE_LABEL: Record<NonNullable<MemberRow["source_latest"]>, string> = {
  slip: "โอน + สลิป",
  team: "รหัสทีมงาน",
  trial: "รหัสงานบรรยาย",
};

const PAGE = 20;

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

function fmtDate(iso: string | null) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(new Date(iso));
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/** "วันนี้" / "เมื่อวาน" / "5 วันก่อน" */
function ago(iso: string | null) {
  if (!iso) return "ยังไม่เคยซิงก์";
  const d = new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  const n = daysBetween(d, today());
  if (n <= 0) return "ใช้ล่าสุดวันนี้";
  if (n === 1) return "ใช้ล่าสุดเมื่อวาน";
  return `ใช้ล่าสุด ${n} วันก่อน`;
}

type Filter = "active" | "soon" | "expired";

export function AdminMembers() {
  const [rows, setRows] = useState<MemberRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setRows(await adminListMembers());
      setErr(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(
        msg.includes("admin_list_members")
          ? "ยังใช้ไม่ได้: ต้องรัน migration 013_admin_members.sql ใน Supabase ก่อน"
          : "โหลดรายชื่อไม่สำเร็จ ลองใหม่อีกครั้ง",
      );
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const t = today();
  const left = (r: MemberRow) => (r.member_until ? daysBetween(t, r.member_until) : -1);
  const group = (r: MemberRow): Filter => (left(r) < 0 ? "expired" : left(r) <= 30 ? "soon" : "active");
  const q = query.trim().toLowerCase();
  const matches = (r: MemberRow) =>
    !q || [r.display_name ?? "", r.admin_note ?? "", r.source_note ?? ""].some((s) => s.toLowerCase().includes(q));
  const all = rows ?? [];
  const list = all.filter((r) => group(r) === filter && matches(r));
  const count = (f: Filter) => all.filter((r) => group(r) === f).length;

  const save = async (userId: string) => {
    setSaving(true);
    try {
      await adminSetMemberNote(userId, noteText);
      setRows((rs) =>
        (rs ?? []).map((r) => (r.user_id === userId ? { ...r, admin_note: noteText.trim() || null } : r)),
      );
      setEditing(null);
    } catch {
      setErr("บันทึกหมายเหตุไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card admin-card">
      <h2 className="card-title">รายชื่อ Pro</h2>
      {err && <p className="msg msg-err">{err}</p>}
      <div className="admin-kind" role="tablist">
        <button type="button" role="tab" aria-selected={filter === "active"} onClick={() => setFilter("active")}>
          ใช้อยู่ ({count("active")})
        </button>
        <button type="button" role="tab" aria-selected={filter === "soon"} onClick={() => setFilter("soon")}>
          ใกล้หมด ({count("soon")})
        </button>
        <button type="button" role="tab" aria-selected={filter === "expired"} onClick={() => setFilter("expired")}>
          หมดแล้ว ({count("expired")})
        </button>
      </div>
      <input
        className="text-input admin-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="ค้นหาชื่อ LINE หรือหมายเหตุ"
        aria-label="ค้นหารายชื่อ Pro"
      />
      {rows === null && !err ? (
        <p>กำลังโหลด…</p>
      ) : list.length === 0 ? (
        <p className="admin-meta">{q ? "ไม่พบ" : "ยังไม่มี"}</p>
      ) : (
        <>
          <ul className="admin-list admin-members">
            {list.slice(0, shown).map((r) => {
              const n = left(r);
              return (
                <li key={r.user_id}>
                  <div className="admin-member">
                    <strong className="admin-member-name">{r.display_name ?? "ไม่ทราบชื่อ"}</strong>
                    <span className="admin-meta">
                      {r.source_latest
                        ? `ได้มาจาก ${SOURCE_LABEL[r.source_latest]}${r.source_note ? ` (${r.source_note})` : ""} เมื่อ ${fmtDate(r.source_latest_at)}`
                        : "ได้มาจาก ไม่ทราบ (รหัสแบบเก่า)"}
                    </span>
                    <span className={`admin-meta${n >= 0 && n <= 30 ? " admin-soon" : ""}`}>
                      {n < 0 ? `หมดแล้วเมื่อ ${fmtDate(r.member_until)}` : `ใช้ได้ถึง ${fmtDate(r.member_until)} (อีก ${n} วัน)`}
                    </span>
                    <span className="admin-meta">
                      จ่ายแล้ว {r.slip_count} ครั้ง ({r.slip_total.toLocaleString("th-TH")} บาท) · รหัสทีมงาน{" "}
                      {r.team_codes} · รหัสงานบรรยาย {r.trial_codes} · {ago(r.last_seen_at)}
                    </span>
                    {editing === r.user_id ? (
                      <div className="admin-note-edit">
                        <input
                          className="text-input"
                          value={noteText}
                          maxLength={200}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="เช่น ผู้ฟังงาน รพ.X"
                          aria-label={`หมายเหตุของ ${r.display_name ?? "ผู้ใช้"}`}
                          autoFocus
                        />
                        <button type="button" className="secondary-btn" disabled={saving} onClick={() => void save(r.user_id)}>
                          {saving ? "กำลังบันทึก…" : "บันทึก"}
                        </button>
                        <button type="button" className="link-btn" onClick={() => setEditing(null)}>
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="link-btn admin-note-btn"
                        onClick={() => {
                          setEditing(r.user_id);
                          setNoteText(r.admin_note ?? "");
                        }}
                      >
                        {r.admin_note ? `📝 ${r.admin_note}` : "+ เพิ่มหมายเหตุ"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {list.length > shown && (
            <button type="button" className="secondary-btn admin-more" onClick={() => setShown((n) => n + PAGE)}>
              ดูเพิ่ม ({list.length - shown} คน)
            </button>
          )}
        </>
      )}
    </div>
  );
}
