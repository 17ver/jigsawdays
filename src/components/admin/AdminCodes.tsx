// หน้าแอดมิน แท็บรหัส: สร้างรหัส Pro, ค้นหา, ปิด/เปิดรหัส (แบ่งหน้าที่เซิร์ฟเวอร์ migration 021)
import { useState } from "react";
import { LEVEL2_PRICE_THB } from "../../config";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  adminListCodeUses,
  adminMakeCodes,
  adminPageCodes,
  adminSetCodeClosed,
  type CodeFilter,
  type PassCodeRow,
} from "../../sync/controller";
import { baht, fmtDate } from "../../lib/adminFormat";
import { Filters, LoadState, PAGE, Pager, Search, useAdminData, useAdminError, useListState } from "./shared";

// ทางเมมเบอร์ YouTube ตัดออกแล้ว (หมอนัทสั่ง 2026-12-15)
// รหัสทดลอง: แอดมินใส่จำนวนวันเอง 1–364 ค่าเริ่ม 60 (หมอนัทสั่ง 2026-12-15, migration 009)
type Kind = "pay" | "trial";
const TRIAL_DEFAULT_DAYS = 60;
const TRIAL_MAX_DAYS = 364;
const clampTrial = (v: string) =>
  Math.max(
    1,
    Math.min(TRIAL_MAX_DAYS, Math.round(Number(v)) || TRIAL_DEFAULT_DAYS),
  );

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

function Uses({ code }: { code: string }) {
  const { data, err, loading, reload } = useAdminData(code, () => adminListCodeUses(code));
  if (!data || err) return <LoadState err={err} loading={loading} hasData={!!data} onRetry={() => void reload()} />;
  return (
    <ol className="admin-uses">
      {data.map((u, i) => (
        <li key={i}>
          {u.display_name ?? "ไม่ทราบชื่อ"} · กรอก {fmtDate(u.used_at)}
          {u.member_until ? ` · Pro ถึง ${fmtDate(u.member_until)}` : ""}
        </li>
      ))}
    </ol>
  );
}

export function AdminCodes() {
  const [kind, setKind] = useState<Kind>("pay");
  const [openDays, setOpenDays] = useState(7);
  const [trialDaysText, setTrialDaysText] = useState(String(TRIAL_DEFAULT_DAYS));
  const trialDays = clampTrial(trialDaysText);
  const [freshDays, setFreshDays] = useState<number>(365);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const explain = useAdminError();

  const l = useListState<CodeFilter>("open");
  const list = useAdminData(l.key, () => adminPageCodes(l.filter, l.q, PAGE, l.page * PAGE));
  const [open, setOpen] = useState<string | null>(null);
  const [closing, setClosing] = useState<PassCodeRow | null>(null);
  const [switching, setSwitching] = useState(false);
  const [listErr, setListErr] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setErr(null);
    try {
      const label = kind === "trial" ? `ทดลอง ${trialDays} วัน` : `โอน ${LEVEL2_PRICE_THB}`;
      const note = `${label}${who.trim() ? `: ${who.trim()}` : ""}`;
      const codes =
        kind === "trial" ? await adminMakeCodes(1, note, trialDays, openDays) : await adminMakeCodes(1, note, 365);
      setFresh(codes);
      setFreshDays(kind === "trial" ? trialDays : 365);
      if (kind === "trial") setTrialDaysText(String(trialDays));
      setWho("");
      void list.reload();
    } catch (e) {
      setErr(explain(e, "สร้างรหัสไม่สำเร็จ ลองใหม่อีกครั้ง"));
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

  const setClosed = async (code: string, closed: boolean) => {
    setSwitching(true);
    setListErr(null);
    try {
      if (!(await adminSetCodeClosed(code, closed))) setListErr("รหัสนี้เปลี่ยนสถานะไปก่อนแล้ว (อาจมีคนใช้ไปแล้ว)");
      else if (closed) setFresh((f) => f.filter((c) => c !== code));
      await list.reload();
    } catch (e) {
      setListErr(explain(e, closed ? "ปิดรหัสไม่สำเร็จ ลองใหม่อีกครั้ง" : "เปิดรหัสไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setSwitching(false);
      setClosing(null);
    }
  };

  const { data } = list;
  const n = (f: CodeFilter) => (data ? ` (${baht(data.counts[f])})` : "");

  return (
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

      <div className="card admin-card">
        <h2 className="card-title">รหัสทั้งหมด</h2>
        <Filters
          label="สถานะรหัส"
          value={l.filter}
          onChange={l.setFilter}
          items={[
            ["open", `ใช้ได้${n("open")}`],
            ["used", `ใช้แล้ว${n("used")}`],
            ["closed", `ปิดแล้ว${n("closed")}`],
          ]}
        />
        <p className="admin-meta">
          {l.filter === "open"
            ? "รหัสที่ยังกรอกได้"
            : l.filter === "used"
              ? "รหัส 1 คน 1 รหัสที่มีคนใช้แล้ว"
              : "รหัสที่แอดมินปิด และรหัสงานบรรยายที่พ้นช่วงให้กรอก"}
        </p>
        <Search value={l.text} onChange={l.setText} placeholder="ค้นหารหัส ชื่อ LINE หรือหมายเหตุ" />
        {listErr && <p className="warn" role="alert">{listErr}</p>}
        <LoadState err={list.err} loading={list.loading} hasData={!!data} onRetry={() => void list.reload()} />
        {data && (
          <div aria-busy={list.loading} className="admin-results">
            {l.q && <p className="admin-meta">พบ {baht(data.total)} รหัส</p>}
            {data.total === 0 && !l.q && <p className="admin-meta">ยังไม่มี</p>}
            <ul className="admin-list">
              {data.rows.map((r) => (
                <li key={r.code}>
                  <div className="admin-member">
                    <span className="admin-code small">{r.code}</span>
                    <span className="admin-meta">
                      {r.note ?? "-"} · {r.days >= 365 ? "1 ปี" : `${r.days} วัน`} · สร้าง {fmtDate(r.created_at)}
                    </span>
                    {r.shared && (
                      <span className="admin-meta">
                        รหัสใช้ร่วม · ใช้แล้ว {baht(r.uses)} คน · กรอกได้ถึง {fmtDate(r.redeem_until)}
                      </span>
                    )}
                    {r.closed_at && <span className="admin-meta admin-soon">แอดมินปิดเมื่อ {fmtDate(r.closed_at)}</span>}
                    {r.used_at && (
                      <span className="admin-meta">
                        ใช้โดย {r.used_by_name ?? "ไม่ทราบชื่อ"} เมื่อ {fmtDate(r.used_at)}
                        {r.member_until ? ` · Pro ถึง ${fmtDate(r.member_until)}` : ""}
                      </span>
                    )}
                    <div className="admin-row-btns">
                      {l.filter === "open" && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => void doCopy(`row-${r.code}`, messageFor(r.code, r.days))}
                        >
                          {copied === `row-${r.code}` ? "คัดลอกแล้ว ✓" : "คัดลอกข้อความ"}
                        </button>
                      )}
                      {r.shared && r.uses > 0 && (
                        <button
                          type="button"
                          className="link-btn"
                          aria-expanded={open === r.code}
                          onClick={() => setOpen(open === r.code ? null : r.code)}
                        >
                          {open === r.code ? "ซ่อนรายชื่อ" : `ดูรายชื่อ ${baht(r.uses)} คน`}
                        </button>
                      )}
                      {l.filter === "open" && (
                        <button type="button" className="link-btn" onClick={() => setClosing(r)}>
                          ปิดรหัส
                        </button>
                      )}
                      {r.closed_at && !r.used_at && (
                        <button
                          type="button"
                          className="link-btn"
                          disabled={switching}
                          onClick={() => void setClosed(r.code, false)}
                        >
                          เปิดอีกครั้ง
                        </button>
                      )}
                    </div>
                    {open === r.code && <Uses code={r.code} />}
                  </div>
                </li>
              ))}
            </ul>
            <Pager page={l.page} total={data.total} loading={list.loading} onPage={l.setPage} />
          </div>
        )}
      </div>

      <ConfirmDialog
        open={closing !== null}
        title="ปิดรหัสนี้ไหม"
        confirmLabel="ปิดรหัส"
        busyLabel="กำลังปิด…"
        busy={switching}
        onCancel={() => setClosing(null)}
        onConfirm={() => closing && void setClosed(closing.code, true)}
      >
        <p>
          รหัส {closing?.code} จะกรอกไม่ได้อีก คนที่กรอกไปแล้วใช้ Pro ต่อได้ตามเดิม และเปิดรหัสอีกครั้งได้ที่ "ปิดแล้ว"
        </p>
      </ConfirmDialog>
    </>
  );
}
