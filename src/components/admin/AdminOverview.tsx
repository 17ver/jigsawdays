// หน้าแอดมิน แท็บภาพรวม: เรื่องที่ต้องดูแล, ตัวเลขรวม (migration 014), 12 เดือนล่าสุด, สถานะระบบ (migration 021)
// นับรวมอย่างเดียว ไม่แตะนิสัย/ไดอารี่ จำนวนคนเข้าเว็บดูใน Cloudflare Web Analytics
import { adminOverview, adminStats, type AdminOverview as Overview, type AdminStats } from "../../sync/controller";
import { baht, fmtDateTime, fmtMonth } from "../../lib/adminFormat";
import { LoadState, useAdminData } from "./shared";

const CF_ANALYTICS_URL = "https://dash.cloudflare.com/?to=/:account/web-analytics";
/** ขนาดฐานข้อมูลสูงสุดของแพ็กเกจฟรี */
const DB_LIMIT = 500 * 1024 * 1024;

const JOBS: Record<string, string> = {
  "process-slip-queue": "ตรวจสลิปที่รออยู่ (ทุก 2 นาที)",
  "purge-slip-queue": "ล้างคิวสลิปเก่า (ทุกวัน)",
  "purge-lapsed-cloud-data": "ลบข้อมูลคลาวด์ของ Pro ที่หมดอายุเกินกำหนด (ทุกวัน)",
  "purge-cron-history": "ล้างประวัติงานอัตโนมัติเก่า (ทุกวัน)",
};

type Job = Overview["jobs"][number];
/** null = ปกติ */
function jobProblem(j: Job) {
  if (!j.active) return "ปิดอยู่";
  if (j.status === "failed") return "ครั้งล่าสุดไม่สำเร็จ";
  if (j.last_at && Date.now() - Date.parse(j.last_at) > 2 * 86_400_000) return "ไม่ได้ทำงานเกิน 2 วัน";
  return null;
}

export type AdminTab = "overview" | "members" | "codes" | "money" | "log";

export function AdminOverview({ onGo }: { onGo: (tab: AdminTab, filter?: "soon") => void }) {
  const { data, err, loading, reload } = useAdminData<[AdminStats, Overview]>("", () =>
    Promise.all([adminStats(), adminOverview()]),
  );
  if (!data)
    return (
      <div className="card admin-card">
        <LoadState err={err} loading={loading} hasData={false} onRetry={() => void reload()} />
      </div>
    );
  const [s, o] = data;

  const todo: { text: string; go?: () => void }[] = [];
  if (o.slips_stuck) todo.push({ text: `สลิปรอตรวจนานเกิน 1 ชั่วโมง ${o.slips_stuck} รายการ`, go: () => onGo("money") });
  if (o.slips_failed_7d) todo.push({ text: `สลิปไม่ผ่านใน 7 วัน ${o.slips_failed_7d} รายการ`, go: () => onGo("money") });
  if (o.pro_14d) todo.push({ text: `Pro จะหมดอายุใน 14 วัน ${o.pro_14d} คน`, go: () => onGo("members", "soon") });
  for (const j of o.jobs) {
    const p = jobProblem(j);
    if (p) todo.push({ text: `งานอัตโนมัติ "${JOBS[j.name] ?? j.name}" ${p}` });
  }
  const dbPct = (o.db_bytes / DB_LIMIT) * 100;
  if (dbPct >= 80) todo.push({ text: `ฐานข้อมูลใช้ไปแล้ว ${Math.round(dbPct)}% ของแพ็กเกจฟรี` });

  const tiles: [string, string, string?][] = [
    ["บัญชี LINE ทั้งหมด", baht(s.accounts), `ใหม่ 7 วัน ${s.accounts_7d} · 30 วัน ${s.accounts_30d}`],
    ["Pro ใช้อยู่", baht(s.pro_active), `หมดใน 30 วัน ${s.pro_soon} · หมดแล้ว ${s.pro_expired}`],
    ["ใช้งาน (ซิงก์) 7 วัน", baht(s.seen_7d), `30 วัน ${s.seen_30d}`],
    ["สลิปผ่านเดือนนี้", baht(s.slips_month), `${baht(s.slips_month_thb)} บาท`],
    ["สลิปผ่านทั้งหมด", baht(s.slips_all), `${baht(s.slips_all_thb)} บาท`],
    ["สลิปรอตรวจ", baht(s.slips_waiting)],
    ["กรอกรหัสงานบรรยาย 30 วัน", baht(s.trial_uses_30d)],
    ["ใช้รหัสทีมงาน 30 วัน", baht(s.team_codes_30d)],
  ];
  const maxThb = Math.max(1, ...o.months.map((m) => Number(m.thb)));

  return (
    <>
      <div className={`card admin-card ${todo.length ? "admin-todo" : ""}`}>
        <h2 className="card-title">เรื่องที่ต้องดูแล</h2>
        {err && <LoadState err={err} loading={loading} hasData onRetry={() => void reload()} />}
        {todo.length === 0 ? (
          <p className="admin-ok">✓ ตอนนี้ไม่มีเรื่องค้าง</p>
        ) : (
          <ul className="admin-list">
            {todo.map((t) => (
              <li key={t.text}>
                <span>{t.text}</span>
                {t.go && (
                  <button type="button" className="secondary-btn" onClick={t.go}>
                    ดู
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card admin-card">
        <h2 className="card-title">ตัวเลขภาพรวม</h2>
        <div className="admin-stats">
          {tiles.map(([label, value, sub]) => (
            <div key={label} className="admin-stat">
              <div className="admin-stat-label">{label}</div>
              <div className="admin-stat-value">{value}</div>
              {sub && <div className="admin-stat-sub">{sub}</div>}
            </div>
          ))}
        </div>
        <p className="admin-stats-note admin-gap">
          จำนวนคนเข้าเว็บดูที่{" "}
          <a href={CF_ANALYTICS_URL} target="_blank" rel="noreferrer">
            Cloudflare Web Analytics
          </a>
        </p>
      </div>

      <div className="card admin-card">
        <h2 className="card-title">12 เดือนล่าสุด</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">เดือน</th>
              <th scope="col">บัญชีใหม่</th>
              <th scope="col">โอนผ่าน</th>
              <th scope="col">ยอด (บาท)</th>
            </tr>
          </thead>
          <tbody>
            {[...o.months].reverse().map((m) => (
              <tr key={m.month}>
                <th scope="row">{fmtMonth(m.month)}</th>
                <td>{baht(m.accounts)}</td>
                <td>{baht(m.slips)}</td>
                <td>
                  {baht(m.thb)}
                  <span className="admin-bar" style={{ width: `${(Number(m.thb) / maxThb) * 100}%` }} aria-hidden="true" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card admin-card">
        <h2 className="card-title">สถานะระบบ</h2>
        <p className="admin-meta">
          ขนาดฐานข้อมูล {(o.db_bytes / 1024 / 1024).toFixed(1)} จาก 500 MB ({dbPct.toFixed(1)}%)
        </p>
        <div className="admin-meter" aria-hidden="true">
          <span style={{ width: `${Math.min(100, dbPct)}%` }} />
        </div>
        <ul className="admin-list admin-gap">
          {o.jobs.map((j) => {
            const p = jobProblem(j);
            return (
              <li key={j.name}>
                <div>
                  {JOBS[j.name] ?? j.name}
                  <span className="admin-meta">
                    {j.last_at ? `ทำงานล่าสุด ${fmtDateTime(j.last_at)}` : "ยังไม่ถึงรอบแรก"}
                  </span>
                </div>
                <span className={p ? "admin-bad" : "admin-good"}>{p ?? "ปกติ"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
