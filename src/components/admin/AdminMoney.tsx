// หน้าแอดมิน แท็บการเงิน: สลิปที่ต้องตาม, การโอนที่ผ่านแล้วรายเดือน, ดาวน์โหลดเป็นตาราง (migration 021)
import { useState } from "react";
import { adminPageSlips, adminSlipIssues, type SlipRow } from "../../sync/controller";
import { baht, bangkokDay, fmtDate, fmtDateTime, fmtMonth, monthsSince, slipReason, toCsv } from "../../lib/adminFormat";
import { LoadState, PAGE, Pager, Search, useAdminData, useAdminError, useListState } from "./shared";

/** เดือนแรกที่เปิดขาย Pro */
const FIRST_MONTH = "2026-12";
const CHUNK = 500;

function Issues() {
  const { data, err, loading, reload } = useAdminData("", adminSlipIssues);
  const [all, setAll] = useState(false);
  const open = (data ?? []).filter((r) => !r.solved);
  const rows = all ? (data ?? []) : open;
  const solved = (data?.length ?? 0) - open.length;
  return (
    <div className="card admin-card">
      <h2 className="card-title">สลิปที่ต้องตาม{data ? ` (${open.length})` : ""}</h2>
      <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />
      {data && open.length === 0 && <p className="admin-ok">✓ ไม่มีสลิปค้าง</p>}
      <ul className="admin-list">
        {rows.map((r) => (
          <li key={r.id}>
            <div>
              <strong className="admin-member-name">{r.display_name ?? "ไม่ทราบชื่อ"}</strong>
              <span className="admin-meta">ส่งเมื่อ {fmtDateTime(r.created_at)}</span>
              <span className="admin-meta">
                {r.status === "waiting" ? "กำลังรอตรวจ ระบบตรวจซ้ำให้เอง" : `ไม่ผ่าน: ${slipReason(r.reason)}`}
              </span>
            </div>
            <span className={r.solved ? "admin-good" : "admin-bad"}>
              {r.solved ? "โอนผ่านแล้ว" : r.status === "waiting" ? "รอตรวจ" : "ไม่ผ่าน"}
            </span>
          </li>
        ))}
      </ul>
      {solved > 0 && (
        <button type="button" className="link-btn" onClick={() => setAll((v) => !v)}>
          {all ? "ซ่อนรายการที่โอนผ่านแล้ว" : `ดูรายการที่โอนผ่านทีหลังแล้ว (${solved})`}
        </button>
      )}
      <p className="admin-meta">แสดงย้อนหลัง 30 วัน ไม่เห็นภาพสลิป</p>
    </div>
  );
}

export function AdminMoney() {
  const l = useListState<string>(bangkokDay(new Date()).slice(0, 7));
  const month = l.filter === "all" ? null : l.filter;
  const { data, err, loading, reload } = useAdminData(l.key, () => adminPageSlips(month, l.q, PAGE, l.page * PAGE));
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const explain = useAdminError();

  const download = async () => {
    setSaving(true);
    setSaveErr(null);
    try {
      const rows: SlipRow[] = [];
      for (;;) {
        const p = await adminPageSlips(month, l.q, CHUNK, rows.length);
        rows.push(...p.rows);
        if (p.rows.length === 0 || rows.length >= p.total) break;
      }
      const csv = toCsv([
        ["ผ่านเมื่อ", "โอนเมื่อ", "ชื่อ LINE", "ยอด (บาท)", "ได้กี่วัน", "Pro ถึง", "เลขอ้างอิง"],
        ...rows.map((r) => [
          fmtDateTime(r.created_at), fmtDateTime(r.trans_at), r.display_name, Number(r.amount), r.days,
          fmtDate(r.member_until), r.trans_ref,
        ]),
      ]);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `jigsawdays-payments-${month ?? "all"}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setSaveErr(explain(e, "ดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Issues />
      <div className="card admin-card">
        <h2 className="card-title">การโอนที่ผ่านแล้ว</h2>
        <label className="admin-label" htmlFor="admin-month">
          เดือน
        </label>
        <select id="admin-month" className="text-input" value={l.filter} onChange={(e) => l.setFilter(e.target.value)}>
          {monthsSince(FIRST_MONTH).map((m) => (
            <option key={m} value={m}>
              {fmtMonth(m)}
            </option>
          ))}
          <option value="all">ทั้งหมด</option>
        </select>
        <Search value={l.text} onChange={l.setText} placeholder="ค้นหาชื่อ LINE หรือเลขอ้างอิง" />
        <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />
        {data && (
          <div aria-busy={loading} className="admin-results">
            <p className="admin-sum">
              {baht(data.total)} รายการ · รวม {baht(data.sum)} บาท
            </p>
            <ul className="admin-list">
              {data.rows.map((r) => (
                <li key={r.trans_ref}>
                  <div>
                    <strong className="admin-member-name">{r.display_name ?? "ไม่ทราบชื่อ"}</strong>
                    <span className="admin-meta">
                      ผ่านเมื่อ {fmtDateTime(r.created_at)} · Pro ถึง {fmtDate(r.member_until)}
                    </span>
                    <span className="admin-meta admin-ref">อ้างอิง {r.trans_ref}</span>
                  </div>
                  <strong className="admin-amount">{baht(r.amount)} บาท</strong>
                </li>
              ))}
            </ul>
            <Pager page={l.page} total={data.total} loading={loading} onPage={l.setPage} />
            {data.total > 0 && (
              <button type="button" className="secondary-btn admin-more" disabled={saving} onClick={() => void download()}>
                {saving ? "กำลังเตรียมไฟล์…" : "ดาวน์โหลดเป็นตาราง (Excel เปิดได้)"}
              </button>
            )}
            {saveErr && <p className="warn">{saveErr}</p>}
          </div>
        )}
      </div>
    </>
  );
}
