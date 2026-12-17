// หน้าแอดมิน: ตัวเลขภาพรวม (หมอนัทขอ 2026-12-17, migration 014)
// นับรวมอย่างเดียว ไม่มีชื่อหรือข้อมูลรายคน ไม่แตะนิสัย/ไดอารี่
// จำนวนคนเข้าเว็บ (รวมคนที่ไม่ล็อกอิน) ดูใน Cloudflare Web Analytics
import { useEffect, useState } from "react";
import { adminStats, type AdminStats as Stats } from "../sync/controller";

const CF_ANALYTICS_URL = "https://dash.cloudflare.com/?to=/:account/web-analytics";
const baht = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 0 });

export function AdminStats() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    adminStats()
      .then(setS)
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        setErr(
          msg.includes("admin_stats")
            ? "ยังใช้ไม่ได้: ต้องรัน migration 014_admin_stats.sql ใน Supabase ก่อน"
            : "โหลดตัวเลขไม่สำเร็จ ลองใหม่อีกครั้ง",
        );
      });
  }, []);

  const tiles: [string, string, string?][] = s
    ? [
        ["บัญชี LINE ทั้งหมด", String(s.accounts), `ใหม่ 7 วัน ${s.accounts_7d} · 30 วัน ${s.accounts_30d}`],
        ["Pro ใช้อยู่", String(s.pro_active), `หมดใน 30 วัน ${s.pro_soon} · หมดแล้ว ${s.pro_expired}`],
        ["ใช้งาน (ซิงก์) 7 วัน", String(s.seen_7d), `30 วัน ${s.seen_30d}`],
        ["สลิปผ่านเดือนนี้", String(s.slips_month), `${baht(s.slips_month_thb)} บาท`],
        ["สลิปผ่านทั้งหมด", String(s.slips_all), `${baht(s.slips_all_thb)} บาท`],
        ["สลิปรอตรวจ", String(s.slips_waiting)],
        ["กรอกรหัสงานบรรยาย 30 วัน", String(s.trial_uses_30d)],
        ["ใช้รหัสทีมงาน 30 วัน", String(s.team_codes_30d)],
      ]
    : [];

  return (
    <div className="card admin-card">
      <h2 className="card-title">ตัวเลขภาพรวม</h2>
      <p className="admin-stats-note">
        นับรวมอย่างเดียว ไม่เห็นนิสัยหรือไดอารี่ของใคร · จำนวนคนเข้าเว็บดูที่{" "}
        <a href={CF_ANALYTICS_URL} target="_blank" rel="noreferrer">
          Cloudflare Web Analytics
        </a>
      </p>
      {err && <p className="admin-stats-note">{err}</p>}
      {!s && !err && <p className="admin-stats-note">กำลังโหลด…</p>}
      {s && (
        <div className="admin-stats">
          {tiles.map(([label, value, sub]) => (
            <div key={label} className="admin-stat">
              <div className="admin-stat-label">{label}</div>
              <div className="admin-stat-value">{value}</div>
              {sub && <div className="admin-stat-sub">{sub}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
