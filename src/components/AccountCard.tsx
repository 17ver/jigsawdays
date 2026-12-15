import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { db, META } from "../db/db";
import {
  accountStore,
  deleteCloudData,
  redeemCode,
  signInWithLine,
  signOut,
  syncNow,
} from "../sync/controller";
import { cloudPurgeDate } from "../lib/pro";
import { PRO_LOGIN_KEY } from "../sync/usePro";
import { LEVEL2_PRICE_THB, LINE_OA_URL, YOUTUBE_JOIN_URL } from "../config";

function fmtDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, day)));
}

function daysLeft(until: string): number {
  const [y, m, d] = until.split("-").map(Number);
  const end = Date.UTC(y, m - 1, d);
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  const today = Date.UTC(
    bkk.getUTCFullYear(),
    bkk.getUTCMonth(),
    bkk.getUTCDate(),
  );
  return Math.max(0, Math.round((end - today) / 86_400_000));
}

/** วิธีรับรหัส Jigsawdays Pro: โอน 250 บาท/ปี หรือเมมเบอร์ YouTube ใช้ฟรี → ขอรหัสทาง LINE @sappaya */
function GetCodeSteps() {
  return (
    <>
      <div className="get-code">
        <div className="get-code-opt">
          <strong>{LEVEL2_PRICE_THB} บาท / ปี</strong>
          <span>โอนเงิน แล้วส่งสลิปทาง LINE @sappaya</span>
        </div>
        <div className="get-code-or">หรือ</div>
        <div className="get-code-opt yt">
          <strong>เมมเบอร์ YouTube ใช้ฟรี</strong>
          <span>ส่งชื่อผู้ใช้ YouTube ช่อง Nosickhandup ทาง LINE @sappaya</span>
        </div>
      </div>
      <p className="get-code-note">
        ทีมงานจะส่งรหัสให้ทาง LINE กรอกแล้วใช้ได้ 1 ปีนับจากวันที่กรอก
        หมดแล้วขอรหัสใหม่ได้
      </p>
      <div className="get-code-btns">
        <a
          className="line-oa-btn"
          href={LINE_OA_URL}
          target="_blank"
          rel="noopener"
        >
          แอด LINE @sappaya
        </a>
        {YOUTUBE_JOIN_URL && (
          <a
            className="yt-link-btn"
            href={YOUTUBE_JOIN_URL}
            target="_blank"
            rel="noopener"
          >
            สมัครเมมเบอร์ YouTube
          </a>
        )}
      </div>
    </>
  );
}

const STEP_KEY = "jigsawdays.passStep";
const STEPS = 4;

/** สมัคร Jigsawdays Pro ทีละขั้น (หมอนัทขอ 2026-12-10): อ่านทีละหน้า กดถัดไปเรื่อย ๆ */
function JoinForm() {
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  // จำขั้นไว้ เผื่อผู้ใช้สลับไปแอป LINE แล้วกลับมา
  const [step, setStepRaw] = useState<number>(
    () => Number(sessionStorage.getItem(STEP_KEY)) || 0,
  );
  const setStep = (n: number) => {
    sessionStorage.setItem(STEP_KEY, String(n));
    setStepRaw(n);
  };
  const [committed, setCommitted] = useState(false);
  const [consent, setConsent] = useState(false);
  // เคยสมัคร Pro แล้ว (เช่น เพิ่งออกจากระบบ หรือเปลี่ยนเครื่อง) → เข้าสู่ระบบได้เลย ไม่ต้องเดินทุกขั้น
  const [returning, setReturning] = useState(() => {
    const fromToday = sessionStorage.getItem(PRO_LOGIN_KEY) === "1";
    sessionStorage.removeItem(PRO_LOGIN_KEY);
    return fromToday;
  });
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (returning) cardRef.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idText =
    typeof identity?.value === "string" ? identity.value : "ดูแลตัวเองทุกวัน";

  async function join() {
    setBusy(true);
    setErr(null);
    try {
      sessionStorage.removeItem(STEP_KEY);
      await signInWithLine();
    } catch {
      setErr("เปิดหน้า LINE ไม่สำเร็จ ลองใหม่อีกครั้ง");
      setBusy(false);
    }
  }

  if (returning) {
    return (
      <div className="wizard" ref={cardRef}>
        <div className="wizard-top">
          <button
            type="button"
            className="link-btn"
            onClick={() => setReturning(false)}
          >
            ‹ ย้อนกลับ
          </button>
        </div>
        <h3 className="wizard-title">เข้าสู่ระบบ Jigsawdays Pro</h3>
        <p className="wizard-lead">
          สำหรับคนที่สมัคร Pro แล้ว เข้าสู่ระบบด้วยบัญชี LINE เดิม
          ข้อมูลบนคลาวด์จะซิงก์กลับมาที่เครื่องนี้
        </p>
        <label className="check-row">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            ฉันยินยอมให้เก็บข้อมูลนิสัยและไดอารี่ไว้บนคลาวด์ เพื่อซิงก์ระหว่างเครื่อง
            ตาม{" "}
            <a href="./privacy.html" target="_blank" rel="noopener">
              นโยบายความเป็นส่วนตัว
            </a>
          </span>
        </label>
        <button
          type="button"
          className="line-oa-btn line-login"
          disabled={busy || !consent}
          onClick={join}
        >
          เข้าสู่ระบบด้วย LINE
        </button>
        {err && <p className="msg msg-err">{err}</p>}
      </div>
    );
  }

  if (step === 0) {
    return (
      <>
        <div className="offer-hero">
          <div className="offer-top">
            <span className="offer-badge">Jigsawdays Pro</span>
            <svg className="offer-art" viewBox="0 0 120 96" aria-hidden="true">
              <path
                className="offer-cloud"
                d="M34 44a18 18 0 0 1 34-8 14 14 0 0 1 22 12 12 12 0 0 1-2 24H36a14 14 0 0 1-2-28z"
              />
              <path
                className="offer-sync"
                d="M50 52a12 12 0 0 1 20 0M70 60a12 12 0 0 1-20 0"
              />
              <path
                className="offer-sync-tip"
                d="M70 52l-4-1 3-3M50 60l4 1-3 3"
              />
              <rect
                className="offer-device"
                x="6"
                y="62"
                width="20"
                height="32"
                rx="4"
              />
              <rect
                className="offer-device"
                x="84"
                y="66"
                width="32"
                height="20"
                rx="3"
              />
              <path className="offer-device" d="M80 90h40" />
              <path className="offer-link" d="M16 62V54h14M100 66V58H90" />
            </svg>
          </div>
          <strong className="offer-title">
            เปิดได้ทุกเครื่อง
            <br />
            ข้อมูลอยู่บน Cloud
          </strong>
          <div className="offer-price">
            <span className="offer-price-num">{LEVEL2_PRICE_THB}</span>
            <span>
              บาท/ปี
              <small>
                ตกวันละราว {Math.round((LEVEL2_PRICE_THB * 100) / 365)} สตางค์
              </small>
            </span>
          </div>
          <span className="offer-yt">
            <span aria-hidden="true">▶</span> เมมเบอร์ YouTube ใช้ฟรี
          </span>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={() => setStep(1)}
        >
          ดูวิธีสมัคร
        </button>
        <p className="offer-free">
          ไม่สมัคร Pro ก็ใช้ฟรีครบทุกอย่างในเครื่องนี้
        </p>
        <div className="returning-login">
          <span>สมัคร Pro แล้ว?</span>
          <button
            type="button"
            className="line-oa-btn line-login"
            onClick={() => setReturning(true)}
          >
            เข้าสู่ระบบด้วย LINE
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="wizard">
      <div className="wizard-top">
        <button
          type="button"
          className="link-btn"
          onClick={() => setStep(step - 1)}
        >
          ‹ ย้อนกลับ
        </button>
        <span
          className="wizard-count"
          aria-label={`ขั้นที่ ${step} จาก ${STEPS}`}
        >
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`wizard-dot${i < step ? " on" : ""}`} />
          ))}
          <span>
            ขั้นที่ {step}/{STEPS}
          </span>
        </span>
      </div>

      {step === 1 && (
        <>
          <h3 className="wizard-title">Jigsawdays Pro ได้อะไรบ้าง</h3>
          <ul className="offer-perks">
            <li>
              <span className="perk-icon" aria-hidden="true">
                📱
              </span>
              <span>
                <strong>ข้อมูลตามไปทุกเครื่อง</strong>
                <span>
                  มือถือ แท็บเล็ต คอม เปลี่ยนเครื่องก็ต่อจิ๊กซอว์ต่อได้ทันที
                </span>
              </span>
            </li>
            <li>
              <span className="perk-icon" aria-hidden="true">
                ☁️
              </span>
              <span>
                <strong>ไม่ต้องคอยสำรองไฟล์เอง</strong>
                <span>ติ๊กแล้วซิงก์ให้อัตโนมัติ</span>
              </span>
            </li>
            <li>
              <span className="perk-icon" aria-hidden="true">
                🧩
              </span>
              <span>
                <strong>
                  ชาเลนจ์กลุ่ม <em className="soon">เร็ว ๆ นี้</em>
                </strong>
                <span>ต่อภาพใหญ่ร่วมกัน เห็นแค่ตัวเลขรวม</span>
              </span>
            </li>
          </ul>
          <p className="privacy-note">
            🔒 นิสัยและไดอารี่ของคุณ คนอื่นมองไม่เห็นแน่นอน
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={() => setStep(2)}
          >
            ถัดไป
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <h3 className="wizard-title">ขอรหัส Jigsawdays Pro</h3>
          <p className="wizard-lead">
            แอด LINE @sappaya แล้วส่งอย่างใดอย่างหนึ่ง ทีมงานจะส่งรหัสกลับมาให้
          </p>
          <GetCodeSteps />
          <button
            type="button"
            className="primary-btn"
            onClick={() => setStep(3)}
          >
            ส่งแล้ว ไปขั้นถัดไป
          </button>
        </>
      )}

      {step === 3 && (
        <>
          <h3 className="wizard-title">ตั้งใจและยินยอม</h3>
          <div className="pledge">
            <span className="identity-label">ฉันกำลังเป็นคนที่</span>
            <strong>{idText}</strong>
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={committed}
              onChange={(e) => setCommitted(e.target.checked)}
            />
            <span>ฉันตั้งใจจะเป็นคนแบบนี้ และจะต่อจิ๊กซอว์ทุกวัน</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              ฉันยินยอมให้เก็บข้อมูลนิสัยและไดอารี่
              (ซึ่งอาจเป็นข้อมูลด้านสุขภาพ) ไว้บนคลาวด์อย่างปลอดภัย
              เพื่อซิงก์ระหว่างเครื่อง ตาม{" "}
              <a href="./privacy.html" target="_blank" rel="noopener">
                นโยบายความเป็นส่วนตัว
              </a>{" "}
              และขอถอนความยินยอมได้ทุกเมื่อ
            </span>
          </label>
          <button
            type="button"
            className="primary-btn"
            disabled={!committed || !consent}
            onClick={() => setStep(4)}
          >
            ถัดไป
          </button>
        </>
      )}

      {step === 4 && (
        <>
          <h3 className="wizard-title">เข้าสู่ระบบด้วย LINE</h3>
          <p className="wizard-lead">
            กดปุ่มด้านล่าง ระบบจะพาไปยืนยันตัวตนที่ LINE แล้วกลับมาที่หน้านี้
            จากนั้นกรอกรหัสที่ได้จากทีมงาน ก็เปิดใช้ Jigsawdays Pro ได้ทันที
          </p>
          <button
            type="button"
            className="line-oa-btn line-login"
            disabled={busy}
            onClick={join}
          >
            เข้าสู่ระบบด้วย LINE
          </button>
          {err && <p className="msg msg-err">{err}</p>}
        </>
      )}
    </div>
  );
}

function CodeForm() {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const until = await redeemCode(code);
      setMsg(
        until
          ? {
              kind: "ok",
              text: `เปิด Jigsawdays Pro แล้ว ใช้ได้ถึง ${fmtDate(until)}`,
            }
          : {
              kind: "err",
              text: "รหัสไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดอายุ ลองตรวจอีกครั้ง หรือทักทีมงานที่ LINE @sappaya",
            },
      );
    } catch {
      setMsg({ kind: "err", text: "ตรวจรหัสไม่สำเร็จ ลองใหม่อีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="code-form">
      <label htmlFor="member-code">
        รหัส Jigsawdays Pro (ได้จาก LINE @sappaya)
      </label>
      <div className="code-row">
        <input
          id="member-code"
          className="text-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
        />
        <button
          type="submit"
          className="secondary-btn"
          disabled={!code.trim() || busy}
        >
          ยืนยัน
        </button>
      </div>
      {msg && <p className={`msg msg-${msg.kind}`}>{msg.text}</p>}
    </form>
  );
}

export function AccountCard() {
  const s = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const pending = useLiveQuery(() => db.outbox.count(), []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // กดแล้วต้องเห็นว่ากำลังทำงาน แม้ซิงก์จะเสร็จเร็วมาก (ค้างวงหมุนไว้อย่างน้อย ~0.7 วิ)
  const [pressing, setPressing] = useState(false);
  const [justSynced, setJustSynced] = useState(0);
  const [leaving, setLeaving] = useState<null | "signout" | "delete">(null);

  const pressSync = async () => {
    setPressing(true);
    const min = new Promise((r) => setTimeout(r, 700));
    try {
      await Promise.all([syncNow(), min]);
    } finally {
      setPressing(false);
      setJustSynced((n) => n + 1);
    }
  };
  const runLeave = async (kind: "signout" | "delete", fn: () => Promise<void>) => {
    setLeaving(kind);
    try {
      await fn();
    } finally {
      setLeaving(null);
    }
  };

  if (!s.enabled || !s.ready) return null;
  const syncBusy = pressing || s.phase === "syncing";

  return (
    <div className={`card${s.session && s.isMember ? " pro-card" : ""}`}>
      <div className="pro-head">
        <h2 className="card-title">Jigsawdays Pro</h2>
        {s.session && s.isMember && (
          <span className="pro-mark" aria-hidden="true">
            PRO
          </span>
        )}
      </div>
      {!s.session && <JoinForm />}
      {s.session && (
        <>
          {s.isMember ? (
            <div className="pro-account">
              <span className="pro-avatar" aria-hidden="true">
                {(s.displayName ?? "L").trim().charAt(0)}
              </span>
              <span className="pro-account-text">
                <small>เข้าสู่ระบบด้วย LINE</small>
                <strong>{s.displayName ?? "LINE"}</strong>
              </span>
            </div>
          ) : (
            <p className="facts-line">
              เข้าสู่ระบบด้วย LINE: <strong>{s.displayName ?? "LINE"}</strong>
            </p>
          )}
          {s.isMember && s.memberUntil && (
            <div
              className={`pro-days${daysLeft(s.memberUntil) <= 30 ? " soon-end" : ""}`}
            >
              <span className="pro-days-label">เหลืออีก</span>
              <span className="pro-days-num">
                {daysLeft(s.memberUntil)}
                <span className="pro-days-unit">วัน</span>
              </span>
              <span className="pro-days-until">
                ใช้ได้ถึง {fmtDate(s.memberUntil)}
              </span>
            </div>
          )}
          {s.isMember && (
            <div className="pro-sync">
              <span
                key={justSynced}
                role="status"
                className={`pro-sync-status${s.phase === "error" ? " is-error" : ""}${justSynced && !syncBusy ? " chip-pop" : ""}`}
              >
                <span className="pro-sync-dot" aria-hidden="true" />
                <span>
                  {syncBusy
                    ? "กำลังซิงก์…"
                    : s.phase === "offline"
                      ? "ออฟไลน์ จะซิงก์เมื่อมีเน็ต"
                      : s.phase === "error"
                        ? "ซิงก์ไม่สำเร็จ"
                        : pending
                          ? `รอส่ง ${pending} รายการ`
                          : "ซิงก์ครบแล้ว"}
                  {!syncBusy && s.lastSyncedAt && s.phase === "idle" && (
                    <small>
                      ล่าสุด{" "}
                      {new Intl.DateTimeFormat("th-TH", {
                        timeStyle: "short",
                        timeZone: "Asia/Bangkok",
                      }).format(new Date(s.lastSyncedAt))}{" "}
                      น.
                    </small>
                  )}
                </span>
              </span>
              <button
                type="button"
                className="primary-btn busy-btn sync-now"
                aria-busy={syncBusy}
                disabled={syncBusy}
                onClick={() => void pressSync()}
              >
                {syncBusy && <span className="spinner" aria-hidden="true" />}
                {syncBusy ? "กำลังซิงก์…" : "ซิงก์ตอนนี้"}
              </button>
            </div>
          )}
          {s.isMember && s.memberUntil && daysLeft(s.memberUntil) <= 30 && (
            <div className="renew-box">
              <h3>ต่ออายุอีก 1 ปี</h3>
              <p>
                ขอรหัสใหม่ทาง LINE @sappaya (โอน {LEVEL2_PRICE_THB} บาท
                หรือเมมเบอร์ YouTube ใช้ฟรี) แล้วกรอกด้านล่าง
                วันที่เหลืออยู่จะต่อให้ ไม่หาย ถ้าหมดอายุแล้วไม่ต่อ
                ข้อมูลบนคลาวด์จะเก็บไว้อีก 1 เดือนแล้วลบ (ข้อมูลในเครื่องยังอยู่)
              </p>
              <CodeForm />
              <details className="no-code">
                <summary>ดูวิธีขอรหัส</summary>
                <GetCodeSteps />
              </details>
            </div>
          )}
          {!s.isMember && (
            <>
              <h3 className="wizard-title">
                {s.memberUntil
                  ? "Pro หมดอายุแล้ว กรอกรหัสใหม่"
                  : "ขั้นสุดท้าย: กรอกรหัส Jigsawdays Pro"}
              </h3>
              {s.memberUntil && (
                <p className="lapse-note" role="note">
                  {s.cloudPurgedAt && s.cloudPurgedAt.slice(0, 10) > s.memberUntil
                    ? "ข้อมูลบนคลาวด์ถูกลบแล้ว เพราะหมดอายุเกิน 1 เดือน ข้อมูลในเครื่องนี้ยังอยู่ครบ ต่ออายุแล้วแอปจะส่งขึ้นคลาวด์ให้ใหม่"
                    : `ตอนนี้หยุดซิงก์ ข้อมูลในเครื่องนี้ยังใช้ได้ตามปกติ ถ้ายังไม่ต่ออายุ ข้อมูลบนคลาวด์จะถูกลบวันที่ ${fmtDate(cloudPurgeDate(s.memberUntil))}`}
                </p>
              )}
              <CodeForm />
              <details className="no-code">
                <summary>ยังไม่มีรหัส? ดูวิธีขอรหัส</summary>
                <GetCodeSteps />
              </details>
            </>
          )}
          <p className="privacy-note">
            🔒 ข้อมูลของคุณเห็นได้เฉพาะคุณ สมาชิกคนอื่นมองไม่เห็น
          </p>
          <div className="account-actions">
            <button
              type="button"
              className="link-btn busy-btn"
              aria-busy={leaving === "signout"}
              disabled={leaving !== null}
              onClick={() => void runLeave("signout", signOut)}
            >
              {leaving === "signout" && <span className="spinner" aria-hidden="true" />}
              {leaving === "signout" ? "กำลังออกจากระบบ…" : "ออกจากระบบ (ล้างข้อมูลในเครื่องนี้)"}
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                className="link-btn danger"
                onClick={() => setConfirmDelete(true)}
              >
                ลบข้อมูลของฉันบนคลาวด์
              </button>
            ) : (
              <div
                className="confirm"
                role="alertdialog"
                aria-labelledby="del-title"
              >
                <strong id="del-title">ลบข้อมูลทั้งหมดของคุณบนคลาวด์?</strong>
                <p className="warn">
                  ลบแล้วกู้คืนไม่ได้ ข้อมูลในเครื่องนี้ยังอยู่
                </p>
                <div className="confirm-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setConfirmDelete(false)}
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    className="danger-btn busy-btn"
                    aria-busy={leaving === "delete"}
                    disabled={leaving !== null}
                    onClick={() => void runLeave("delete", deleteCloudData)}
                  >
                    {leaving === "delete" && <span className="spinner" aria-hidden="true" />}
                    {leaving === "delete" ? "กำลังลบ…" : "ลบเลย"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
