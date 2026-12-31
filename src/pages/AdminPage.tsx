// หน้าแอดมิน jigsawdays.com/#admin: เข้าสู่ระบบ (AdminSignIn ตรวจสิทธิ์ที่เซิร์ฟเวอร์) แล้วแบ่งเป็น 5 แท็บ
// แต่ละแท็บโหลดข้อมูลใหม่ตอนเปิด และค้นหา/แบ่งหน้าที่เซิร์ฟเวอร์ (migration 021)
import { useCallback, useState } from "react";
import { IS_STAGING_BUILD } from "../config";
import { AdminSignIn } from "../components/AdminSignIn";
import { AdminCodes } from "../components/admin/AdminCodes";
import { AdminLog } from "../components/admin/AdminLog";
import { AdminMembers } from "../components/admin/AdminMembers";
import { AdminMoney } from "../components/admin/AdminMoney";
import { AdminOverview, type AdminTab } from "../components/admin/AdminOverview";
import { AdminExpired } from "../components/admin/shared";
import { adminLogout } from "../sync/controller";

const TABS: [AdminTab, string][] = [
  ["overview", "ภาพรวม"],
  ["members", "สมาชิก"],
  ["codes", "รหัส"],
  ["money", "การเงิน"],
  ["log", "ประวัติ"],
];

export function AdminPage({ onBack }: { onBack: () => void }) {
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [soon, setSoon] = useState(false);
  // เปลี่ยนเลขนี้ = เปิดแท็บเดิมใหม่ โหลดข้อมูลล่าสุด
  const [round, setRound] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const expired = useCallback(() => setAuthed(false), []);

  const go = (t: AdminTab, filter?: "soon") => {
    setTab(t);
    setSoon(filter === "soon");
    setRound((n) => n + 1);
    window.scrollTo(0, 0);
  };

  const logout = async () => {
    setErr(null);
    try {
      await adminLogout();
      setAuthed(false);
    } catch {
      setErr("ออกจากระบบไม่สำเร็จ ลองใหม่อีกครั้ง");
    }
  };

  return (
    <section>
      <header className="page-head sub-head admin-head">
        <button type="button" className="back-btn" onClick={onBack}>
          ← กลับ
        </button>
        {authed && (
          <button type="button" className="secondary-btn admin-refresh" onClick={() => setRound((n) => n + 1)}>
            โหลดใหม่
          </button>
        )}
        <h1>แอดมิน</h1>
      </header>

      {!authed ? (
        <AdminSignIn onDone={() => setAuthed(true)} />
      ) : (
        <AdminExpired.Provider value={expired}>
          <nav className={`admin-tabs${IS_STAGING_BUILD ? " under-banner" : ""}`} aria-label="หมวดของหน้าแอดมิน">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}>
                {label}
              </button>
            ))}
          </nav>
          <div key={`${tab}-${round}`}>
            {tab === "overview" && <AdminOverview onGo={go} />}
            {tab === "members" && <AdminMembers initial={soon ? "soon" : "active"} />}
            {tab === "codes" && <AdminCodes />}
            {tab === "money" && <AdminMoney />}
            {tab === "log" && <AdminLog />}
          </div>
          <p className="privacy-note">
            🔒 หน้านี้เห็นแค่รหัส ชื่อ LINE การโอน และวันที่ ไม่เห็นนิสัยหรือไดอารี่ของใคร
          </p>
          {err && <p className="warn">{err}</p>}
          <button type="button" className="link-btn" onClick={() => void logout()}>
            ออกจากระบบแอดมิน
          </button>
        </AdminExpired.Provider>
      )}
    </section>
  );
}
