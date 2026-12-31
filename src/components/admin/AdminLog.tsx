// หน้าแอดมิน แท็บประวัติ: แอดมินคนไหนทำอะไรเมื่อไร (migration 021)
import { useState } from "react";
import { adminPageLog, type AdminLogRow } from "../../sync/controller";
import { fmtDateTime } from "../../lib/adminFormat";
import { LoadState, PAGE, Pager, useAdminData } from "./shared";

const ACTION: Record<AdminLogRow["action"], string> = {
  code_new: "สร้างรหัส",
  code_close: "ปิดรหัส",
  code_open: "เปิดรหัสอีกครั้ง",
  member_note: "แก้หมายเหตุของ",
};

export function AdminLog() {
  const [page, setPage] = useState(0);
  const { data, err, loading, reload } = useAdminData(String(page), () => adminPageLog(PAGE, page * PAGE));
  return (
    <div className="card admin-card">
      <h2 className="card-title">ประวัติการทำงานของแอดมิน</h2>
      <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />
      {data && (
        <div aria-busy={loading} className="admin-results">
          {data.total === 0 && <p className="admin-meta">ยังไม่มี เริ่มบันทึกตั้งแต่รุ่นนี้เป็นต้นไป</p>}
          <ul className="admin-list">
            {data.rows.map((r) => (
              <li key={r.id}>
                <div>
                  {ACTION[r.action] ?? r.action} {r.detail}
                  <span className="admin-meta">
                    {fmtDateTime(r.at)} · {r.admin_name ?? "ไม่ทราบชื่อ"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <Pager page={page} total={data.total} loading={loading} onPage={setPage} />
        </div>
      )}
    </div>
  );
}
