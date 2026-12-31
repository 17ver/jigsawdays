// หน้าแอดมิน แท็บสมาชิก: รายชื่อ Pro คนละแถว (migration 013, แบ่งหน้าที่เซิร์ฟเวอร์ 021)
// เห็นแค่ชื่อ LINE · ใช้ได้ถึง · จ่ายแล้วกี่ครั้ง · ใช้ล่าสุด · หมายเหตุแอดมิน · ประวัติการได้ Pro
// ไม่เห็นนิสัยหรือไดอารี่ของใคร
import { useState } from "react";
import {
  adminMemberHistory,
  adminPageMembers,
  adminSetMemberNote,
  type MemberEvent,
  type MemberFilter,
  type MemberRow,
} from "../../sync/controller";
import { ago, baht, fmtDate, fmtDateTime, slipReason } from "../../lib/adminFormat";
import { Filters, LoadState, PAGE, Pager, Search, useAdminData, useAdminError, useListState } from "./shared";

function eventText(e: MemberEvent) {
  const note = e.note ? ` (${e.note})` : "";
  switch (e.kind) {
    case "slip":
      return `โอน ${baht(e.amount ?? 0)} บาท ได้ ${e.days} วัน · อ้างอิง ${e.ref}`;
    case "team":
      return `รหัสทีมงาน ${e.ref} ได้ ${e.days} วัน${note}`;
    case "trial":
      return `รหัสงานบรรยาย ${e.ref} ใช้ได้ ${e.days} วัน${note}`;
    case "slip_waiting":
      return "ส่งสลิปแล้ว รอตรวจ";
    default:
      return `ส่งสลิปไม่ผ่าน: ${slipReason(e.note)}`;
  }
}

function History({ userId }: { userId: string }) {
  const { data, err, loading, reload } = useAdminData(userId, () => adminMemberHistory(userId));
  if (!data || err) return <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />;
  return (
    <div className="admin-history">
      <span className="admin-meta">
        สร้างบัญชี {fmtDate(data.joined_at)} · ยินยอม PDPA {fmtDate(data.consented_at)}
      </span>
      {data.events.length === 0 ? (
        <span className="admin-meta">ไม่มีประวัติการโอนหรือใช้รหัส (อาจเป็นรหัสแบบเก่า)</span>
      ) : (
        <ol className="admin-uses">
          {data.events.map((e, i) => (
            <li key={i}>
              {fmtDateTime(e.at)} · {eventText(e)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function NoteEditor({ row, onSaved, onCancel }: { row: MemberRow; onSaved: () => void; onCancel: () => void }) {
  const [text, setText] = useState(row.admin_note ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const explain = useAdminError();
  const save = async () => {
    setSaving(true);
    try {
      await adminSetMemberNote(row.user_id, text);
      onSaved();
    } catch (e) {
      setErr(explain(e, "บันทึกหมายเหตุไม่สำเร็จ ลองใหม่อีกครั้ง"));
      setSaving(false);
    }
  };
  return (
    <form
      className="admin-note-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <input
        className="text-input"
        value={text}
        maxLength={200}
        onChange={(e) => setText(e.target.value)}
        placeholder="เช่น ผู้ฟังงาน รพ.X"
        aria-label={`หมายเหตุของ ${row.display_name ?? "ผู้ใช้"}`}
        autoFocus
      />
      <button type="submit" className="secondary-btn" disabled={saving}>
        {saving ? "กำลังบันทึก…" : "บันทึก"}
      </button>
      <button type="button" className="link-btn" onClick={onCancel}>
        ยกเลิก
      </button>
      {err && <p className="warn">{err}</p>}
    </form>
  );
}

export function AdminMembers({ initial = "active" }: { initial?: MemberFilter }) {
  const l = useListState<MemberFilter>(initial);
  const { data, err, loading, reload } = useAdminData(l.key, () =>
    adminPageMembers(l.filter, l.q, PAGE, l.page * PAGE),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const n = (f: MemberFilter) => (data ? ` (${baht(data.counts[f])})` : "");

  return (
    <div className="card admin-card">
      <h2 className="card-title">รายชื่อ Pro</h2>
      <Filters
        label="กลุ่มสมาชิก"
        value={l.filter}
        onChange={l.setFilter}
        items={[
          ["active", `ใช้อยู่${n("active")}`],
          ["soon", `ใกล้หมด${n("soon")}`],
          ["expired", `หมดแล้ว${n("expired")}`],
        ]}
      />
      <p className="admin-meta">
        {l.filter === "active" ? "เหลือมากกว่า 30 วัน" : l.filter === "soon" ? "เหลือไม่เกิน 30 วัน" : "หมดอายุล่าสุดอยู่บนสุด"}
      </p>
      <Search value={l.text} onChange={l.setText} placeholder="ค้นหาชื่อ LINE หรือหมายเหตุ" />
      <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />
      {data && (
        <div aria-busy={loading} className="admin-results">
          {l.q && <p className="admin-meta">พบ {baht(data.total)} คน</p>}
          {data.total === 0 && !l.q && <p className="admin-meta">ยังไม่มี</p>}
          <ul className="admin-list admin-members">
            {data.rows.map((r) => (
              <li key={r.user_id}>
                <div className="admin-member">
                  <strong className="admin-member-name">{r.display_name ?? "ไม่ทราบชื่อ"}</strong>
                  <span className={`admin-meta${r.days_left >= 0 && r.days_left <= 30 ? " admin-soon" : ""}`}>
                    {r.days_left < 0
                      ? `หมดแล้วเมื่อ ${fmtDate(r.member_until)}`
                      : `ใช้ได้ถึง ${fmtDate(r.member_until)} (อีก ${r.days_left} วัน)`}
                  </span>
                  <span className="admin-meta">
                    โอนแล้ว {r.slip_count} ครั้ง ({baht(r.slip_total)} บาท) · {ago(r.last_seen_at)}
                  </span>
                  {r.admin_note && editing !== r.user_id && <span className="admin-note">📝 {r.admin_note}</span>}
                  {editing === r.user_id ? (
                    <NoteEditor
                      row={r}
                      onCancel={() => setEditing(null)}
                      onSaved={() => {
                        setEditing(null);
                        void reload();
                      }}
                    />
                  ) : (
                    <div className="admin-row-btns">
                      <button
                        type="button"
                        className="link-btn"
                        aria-expanded={open === r.user_id}
                        onClick={() => setOpen(open === r.user_id ? null : r.user_id)}
                      >
                        {open === r.user_id ? "ซ่อนประวัติ" : "ดูประวัติ"}
                      </button>
                      <button type="button" className="link-btn" onClick={() => setEditing(r.user_id)}>
                        {r.admin_note ? "แก้หมายเหตุ" : "+ หมายเหตุ"}
                      </button>
                    </div>
                  )}
                  {open === r.user_id && <History userId={r.user_id} />}
                </div>
              </li>
            ))}
          </ul>
          <Pager page={l.page} total={data.total} loading={loading} onPage={l.setPage} />
        </div>
      )}
    </div>
  );
}
