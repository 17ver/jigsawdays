// หน้าแอดมิน jigsawdays.com/#admin: เข้าด้วยชื่อผู้ใช้+รหัสผ่าน (ตรวจที่เซิร์ฟเวอร์) แล้วสร้างและดูรหัส Jigsawdays Pro
import { useEffect, useState } from "react";
import { LEVEL2_PRICE_THB } from "../config";
import { AdminMembers } from "../components/AdminMembers";
import { AdminStats } from "../components/AdminStats";
import {
  adminListCodeUses,
  adminListCodes,
  adminLogin,
  adminLogout,
  adminMakeCodes,
  adminToken,
  type CodeUseRow,
  type PassCodeRow,
} from "../sync/controller";

// ทางเมมเบอร์ YouTube ตัดออกแล้ว (หมอนัทสั่ง 2026-12-15)
// รหัสทดลอง: แอดมินใส่จำนวนวันเอง 1–364 ค่าเริ่ม 60 (หมอนัทสั่ง 2026-12-15, migration 009)
type Kind = "pay" | "trial";
const TRIAL_DEFAULT_DAYS = 60;
const PAGE = 20;
const TRIAL_MAX_DAYS = 364;
const clampTrial = (v: string) =>
  Math.max(
    1,
    Math.min(TRIAL_MAX_DAYS, Math.round(Number(v)) || TRIAL_DEFAULT_DAYS),
  );

function fmt(iso: string | null) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

function messageFor(code: string, days = 365) {
  return [
    `รหัส Jigsawdays Pro ของคุณ: ${code}`,
    days < 365
      ? `ทดลองใช้ฟรี ${days} วันนับจากวันที่กรอก (ทุกคนในห้องใช้รหัสเดียวกันนี้ได้ คนละ 1 บัญชี)`
      : "ใช้ได้ 1 ปีนับจากวันที่กรอก (ใช้ได้ 1 บัญชี)",
    "วิธีใช้: เปิด jigsawdays.com → แตะ Sync & Share → เข้าสู่ระบบด้วย LINE → กรอกรหัส",
  ].join("\n");
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function AdminPage({ onBack }: { onBack: () => void }) {
  const [authed, setAuthed] = useState(() => !!adminToken());
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [kind, setKind] = useState<Kind>("pay");
  const [openDays, setOpenDays] = useState(7);
  const [trialDaysText, setTrialDaysText] = useState(
    String(TRIAL_DEFAULT_DAYS),
  );
  const trialDays = clampTrial(trialDaysText);
  const [freshDays, setFreshDays] = useState<number>(365);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [rows, setRows] = useState<PassCodeRow[] | null>(null);
  const [filter, setFilter] = useState<"unused" | "used">("unused");
  // คนสมัครเยอะแล้วรายการยาว (หมอนัทขอ 2026-12-15): ค้นหา + แสดงทีละ PAGE รายการ
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [filter, query]);

  const load = () =>
    adminListCodes()
      .then(setRows)
      .catch(() => {
        // token หมดอายุ (12 ชม.) → กลับไปหน้าเข้าสู่ระบบ
        void adminLogout();
        setAuthed(false);
      });

  useEffect(() => {
    if (authed) void load();
  }, [authed]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await adminLogin(user, pass);
      if (r === "ok") {
        setPass("");
        setAuthed(true);
      } else
        setErr(
          r === "locked"
            ? "ใส่ผิดหลายครั้ง ระบบล็อกไว้ 15 นาที"
            : "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
        );
    } catch {
      setErr("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await adminLogout();
    setAuthed(false);
    setRows(null);
    setFresh([]);
  };

  const make = async () => {
    setBusy(true);
    setErr(null);
    try {
      const label =
        kind === "trial" ? `ทดลอง ${trialDays} วัน` : `โอน ${LEVEL2_PRICE_THB}`;
      const note = `${label}${who.trim() ? `: ${who.trim()}` : ""}`;
      const codes =
        kind === "trial"
          ? await adminMakeCodes(1, note, trialDays, openDays)
          : await adminMakeCodes(1, note, 365);
      setFresh(codes);
      setFreshDays(kind === "trial" ? trialDays : 365);
      if (kind === "trial") setTrialDaysText(String(trialDays));
      setWho("");
      await load();
    } catch {
      setErr("สร้างรหัสไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  // รายชื่อคนที่กรอกรหัสงานบรรยาย (กดดูทีละรหัส, migration 013)
  const [uses, setUses] = useState<Record<string, CodeUseRow[] | "loading" | "error">>({});
  const toggleUses = async (code: string) => {
    if (uses[code] && uses[code] !== "error") {
      setUses(({ [code]: _, ...rest }) => rest);
      return;
    }
    setUses((u) => ({ ...u, [code]: "loading" }));
    try {
      const list = await adminListCodeUses(code);
      setUses((u) => ({ ...u, [code]: list }));
    } catch {
      setUses((u) => ({ ...u, [code]: "error" }));
    }
  };
  const doCopy = async (key: string, text: string) => {
    if (await copy(text)) {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    }
  };

  // รหัสใช้ร่วม: อยู่แท็บ "ยังไม่ใช้" ระหว่างยังเปิดให้กรอก แล้วย้ายไป "ใช้แล้ว"
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Bangkok",
  });
  const isUsed = (r: PassCodeRow) =>
    r.shared ? !!r.redeem_until && r.redeem_until < today : !!r.used_at;
  const q = query.trim().toLowerCase().replace(/-/g, "");
  const matches = (r: PassCodeRow) =>
    !q ||
    [r.code.replace(/-/g, ""), r.note ?? "", r.used_by_name ?? ""].some((t) =>
      t.toLowerCase().replace(/-/g, "").includes(q),
    );
  const list = (rows ?? []).filter(
    (r) => (filter === "unused" ? !isUsed(r) : isUsed(r)) && matches(r),
  );
  const visible = list.slice(0, shown);

  return (
    <section>
      <header className="page-head sub-head">
        <button type="button" className="back-btn" onClick={onBack}>
          ← กลับ
        </button>
        <h1>แอดมิน: Pro</h1>
      </header>

      {!authed ? (
        <form className="card admin-card" onSubmit={(e) => void login(e)}>
          <h2 className="card-title">เข้าสู่ระบบแอดมิน</h2>
          <label className="admin-label" htmlFor="admin-user">
            ชื่อผู้ใช้
          </label>
          <input
            id="admin-user"
            className="text-input"
            autoComplete="username"
            autoCapitalize="none"
            value={user}
            onChange={(e) => setUser(e.target.value)}
          />
          <label className="admin-label admin-gap" htmlFor="admin-pass">
            รหัสผ่าน
          </label>
          <input
            id="admin-pass"
            className="text-input"
            type="password"
            autoComplete="current-password"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
          />
          <button
            type="submit"
            className="primary-btn admin-make"
            disabled={busy || !user || !pass}
          >
            {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
          </button>
          {err && <p className="warn">{err}</p>}
        </form>
      ) : (
        <>
          <div className="card admin-card">
            <h2 className="card-title">
              {kind === "trial"
                ? "สร้างรหัสทดลอง (1 รหัสใช้ได้ทั้งห้อง)"
                : "สร้างรหัสใหม่ (1 คน 1 รหัส)"}
            </h2>
            <div
              className="admin-kind"
              role="radiogroup"
              aria-label="ได้สิทธิ์จาก"
            >
              <button
                type="button"
                role="radio"
                aria-checked={kind === "pay"}
                onClick={() => setKind("pay")}
              >
                โอน {LEVEL2_PRICE_THB} บาท
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={kind === "trial"}
                onClick={() => setKind("trial")}
              >
                ทดลอง
              </button>
            </div>
            <label className="admin-label" htmlFor="admin-who">
              {kind === "pay"
                ? "ชื่อผู้โอน (ไว้จำ ไม่บังคับ)"
                : "ชื่องานบรรยาย (ไว้จำ ไม่บังคับ)"}
            </label>
            <input
              id="admin-who"
              className="text-input"
              value={who}
              maxLength={100}
              onChange={(e) => setWho(e.target.value)}
              placeholder={
                kind === "pay"
                  ? "เช่น สมชาย 10/12"
                  : "เช่น บรรยาย รพ.ศิริราช 12/12"
              }
            />
            {kind === "trial" && (
              <>
                <label
                  className="admin-label admin-gap"
                  htmlFor="admin-trial-days"
                >
                  ใช้ Pro ได้กี่วัน (1–{TRIAL_MAX_DAYS} วัน)
                </label>
                <input
                  id="admin-trial-days"
                  className="text-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={TRIAL_MAX_DAYS}
                  value={trialDaysText}
                  onChange={(e) => setTrialDaysText(e.target.value)}
                  onBlur={() => setTrialDaysText(String(trialDays))}
                />
                <label className="admin-label admin-gap" htmlFor="admin-open">
                  เปิดให้กรอกรหัสได้กี่วัน (1–60 วัน)
                </label>
                <input
                  id="admin-open"
                  className="text-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={60}
                  value={openDays}
                  onChange={(e) =>
                    setOpenDays(
                      Math.max(1, Math.min(60, Number(e.target.value) || 1)),
                    )
                  }
                />
                <p className="admin-meta">
                  ได้ 1 รหัส ทุกคนในห้องกรอกรหัสเดียวกัน คนละ 1 บัญชี ได้ใช้ Pro{" "}
                  {trialDays} วันนับจากวันที่กรอก พ้นช่วงนี้แล้วรหัสจะกรอกไม่ได้
                </p>
              </>
            )}
            <button
              type="button"
              className="primary-btn admin-make"
              disabled={busy}
              onClick={() => void make()}
            >
              {busy ? "กำลังสร้าง…" : "สร้างรหัส"}
            </button>
            {err && <p className="warn">{err}</p>}
            {fresh.length > 1 && (
              <button
                type="button"
                className="secondary-btn admin-make"
                onClick={() => void doCopy("all", fresh.join("\n"))}
              >
                {copied === "all"
                  ? "คัดลอกแล้ว ✓"
                  : `คัดลอกรหัสทั้งหมด ${fresh.length} รหัส`}
              </button>
            )}
            {fresh.map((c) => (
              <div className="admin-fresh" key={c}>
                <span className="admin-code">{c}</span>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() =>
                    void doCopy(`msg-${c}`, messageFor(c, freshDays))
                  }
                >
                  {copied === `msg-${c}`
                    ? "คัดลอกแล้ว ✓"
                    : "คัดลอกข้อความส่ง LINE"}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => void doCopy(`code-${c}`, c)}
                >
                  {copied === `code-${c}` ? "คัดลอกแล้ว ✓" : "คัดลอกแค่รหัส"}
                </button>
              </div>
            ))}
          </div>

          <AdminStats />

          <AdminMembers />

          <div className="card admin-card">
            <h2 className="card-title">รหัสทั้งหมด</h2>
            <div className="admin-kind" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "unused"}
                onClick={() => setFilter("unused")}
              >
                ยังไม่ใช้ ({(rows ?? []).filter((r) => !isUsed(r)).length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "used"}
                onClick={() => setFilter("used")}
              >
                ใช้แล้ว ({(rows ?? []).filter(isUsed).length})
              </button>
            </div>
            <input
              className="text-input admin-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหารหัส ชื่อ LINE หรือหมายเหตุ"
              aria-label="ค้นหารหัส"
            />
            {rows === null ? (
              <p>กำลังโหลด…</p>
            ) : list.length === 0 ? (
              <p className="admin-meta">{q ? "ไม่พบ" : "ยังไม่มี"}</p>
            ) : (
              <>
                {q && <p className="admin-meta">พบ {list.length} รายการ</p>}
                <ul className="admin-list">
                  {visible.map((r) => (
                    <li key={r.code}>
                      <div>
                        <span className="admin-code small">{r.code}</span>
                        <span className="admin-meta">
                          {r.note ?? "-"} ·{" "}
                          {r.days >= 365 ? "1 ปี" : `${r.days} วัน`} · สร้าง{" "}
                          {fmt(r.created_at)}
                        </span>
                        {r.shared && (
                          <span className="admin-meta">
                            รหัสใช้ร่วม · ใช้แล้ว {r.uses ?? 0} คน · กรอกได้ถึง{" "}
                            {fmt(r.redeem_until ?? null)}
                          </span>
                        )}
                        {r.shared && (r.uses ?? 0) > 0 && (
                          <button
                            type="button"
                            className="link-btn admin-uses-btn"
                            aria-expanded={Array.isArray(uses[r.code])}
                            onClick={() => void toggleUses(r.code)}
                          >
                            {Array.isArray(uses[r.code]) ? "ซ่อนรายชื่อ" : `ดูรายชื่อ ${r.uses} คน`}
                          </button>
                        )}
                        {uses[r.code] === "loading" && <span className="admin-meta">กำลังโหลด…</span>}
                        {uses[r.code] === "error" && (
                          <span className="admin-meta">
                            โหลดรายชื่อไม่สำเร็จ (ต้องรัน migration 013 ก่อน)
                          </span>
                        )}
                        {Array.isArray(uses[r.code]) && (
                          <ol className="admin-uses">
                            {(uses[r.code] as CodeUseRow[]).map((u, i) => (
                              <li key={i}>
                                {u.display_name ?? "ไม่ทราบชื่อ"} · กรอก {fmt(u.used_at)}
                                {u.member_until ? ` · Pro ถึง ${fmt(u.member_until)}` : ""}
                              </li>
                            ))}
                          </ol>
                        )}
                        {r.used_at && (
                          <span className="admin-meta">
                            ใช้โดย {r.used_by_name ?? "ไม่ทราบชื่อ"} เมื่อ{" "}
                            {fmt(r.used_at)}
                            {r.member_until
                              ? ` · Pro ถึง ${fmt(r.member_until)}`
                              : ""}
                          </span>
                        )}
                      </div>
                      {!isUsed(r) && (
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() =>
                            void doCopy(
                              `row-${r.code}`,
                              messageFor(r.code, r.days),
                            )
                          }
                        >
                          {copied === `row-${r.code}` ? "✓" : "คัดลอก"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {list.length > shown && (
                  <button
                    type="button"
                    className="secondary-btn admin-more"
                    onClick={() => setShown((n) => n + PAGE)}
                  >
                    ดูเพิ่ม ({list.length - shown} รายการ)
                  </button>
                )}
              </>
            )}
          </div>
          <p className="privacy-note">
            🔒 หน้านี้เห็นแค่รหัส ชื่อ LINE และวันที่ ไม่เห็นนิสัยหรือไดอารี่ของใคร
          </p>
          <button
            type="button"
            className="link-btn"
            onClick={() => void logout()}
          >
            ออกจากระบบแอดมิน
          </button>
        </>
      )}
    </section>
  );
}
