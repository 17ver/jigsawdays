// หน้าแอดมิน jigsawdays.com/#admin: เข้าด้วยชื่อผู้ใช้+รหัสผ่าน (ตรวจที่เซิร์ฟเวอร์) แล้วสร้างและดูรหัส Jigsawdays Pro
import { useEffect, useState } from "react";
import { LEVEL2_PRICE_THB } from "../config";
import {
  adminListCodes,
  adminLogin,
  adminLogout,
  adminMakeCodes,
  adminToken,
  type PassCodeRow,
} from "../sync/controller";

type Kind = "pay" | "yt" | "trial";
const KIND_LABEL: Record<Kind, string> = {
  pay: `โอน ${LEVEL2_PRICE_THB}`,
  yt: "YT",
  trial: "ทดลอง 30 วัน",
};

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
    days === 30
      ? "ทดลองใช้ฟรี 30 วันนับจากวันที่กรอก (ใช้ได้ 1 บัญชี)"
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
  const [count, setCount] = useState(10);
  const [freshDays, setFreshDays] = useState<30 | 365>(365);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [rows, setRows] = useState<PassCodeRow[] | null>(null);
  const [filter, setFilter] = useState<"unused" | "used">("unused");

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
      const note = `${KIND_LABEL[kind]}${who.trim() ? `: ${who.trim()}` : ""}`;
      const codes =
        kind === "trial"
          ? await adminMakeCodes(count, note, 30)
          : await adminMakeCodes(1, note, 365);
      setFresh(codes);
      setFreshDays(kind === "trial" ? 30 : 365);
      setWho("");
      await load();
    } catch {
      setErr("สร้างรหัสไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  const doCopy = async (key: string, text: string) => {
    if (await copy(text)) {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    }
  };

  const list = (rows ?? []).filter((r) =>
    filter === "unused" ? !r.used_at : !!r.used_at,
  );

  return (
    <section>
      <header className="page-head sub-head">
        <button type="button" className="back-btn" onClick={onBack}>
          ← กลับ
        </button>
        <h1>แอดมิน: รหัส Pro</h1>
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
            <h2 className="card-title">สร้างรหัสใหม่ (1 คน 1 รหัส)</h2>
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
                aria-checked={kind === "yt"}
                onClick={() => setKind("yt")}
              >
                เมมเบอร์ YouTube
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={kind === "trial"}
                onClick={() => setKind("trial")}
              >
                ทดลอง 30 วัน
              </button>
            </div>
            <label className="admin-label" htmlFor="admin-who">
              {kind === "pay"
                ? "ชื่อผู้โอน (ไว้จำ ไม่บังคับ)"
                : kind === "yt"
                  ? "ชื่อผู้ใช้ YouTube (ไว้จำ ไม่บังคับ)"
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
                  : kind === "yt"
                    ? "เช่น @somchai"
                    : "เช่น บรรยาย รพ.ศิริราช 12/12"
              }
            />
            {kind === "trial" && (
              <>
                <label className="admin-label admin-gap" htmlFor="admin-count">
                  จำนวนรหัส (1 คน 1 รหัส สูงสุด 50)
                </label>
                <input
                  id="admin-count"
                  className="text-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) =>
                    setCount(
                      Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                    )
                  }
                />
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

          <div className="card admin-card">
            <h2 className="card-title">รหัสทั้งหมด</h2>
            <div className="admin-kind" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "unused"}
                onClick={() => setFilter("unused")}
              >
                ยังไม่ใช้ ({(rows ?? []).filter((r) => !r.used_at).length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "used"}
                onClick={() => setFilter("used")}
              >
                ใช้แล้ว ({(rows ?? []).filter((r) => !!r.used_at).length})
              </button>
            </div>
            {rows === null ? (
              <p>กำลังโหลด…</p>
            ) : list.length === 0 ? (
              <p className="admin-meta">ยังไม่มี</p>
            ) : (
              <ul className="admin-list">
                {list.map((r) => (
                  <li key={r.code}>
                    <div>
                      <span className="admin-code small">{r.code}</span>
                      <span className="admin-meta">
                        {r.note ?? "-"} · {r.days === 30 ? "30 วัน" : "1 ปี"} ·
                        สร้าง {fmt(r.created_at)}
                      </span>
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
                    {!r.used_at && (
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
            )}
          </div>
          <p className="privacy-note">
            🔒 หน้านี้เห็นแค่รหัสและชื่อ LINE ไม่เห็นนิสัยหรือไดอารี่ของใคร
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
