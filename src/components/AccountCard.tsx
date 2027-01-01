import { CardIcon } from "./CardIcon";
import { DeleteScope } from "./DeleteScope";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { db } from "../db/db";
import { makeBackupFile, markBackedUp, readAllData, shareOrDownload, wipeLocalData } from "../db/backup";
import {
  accountStore,
  checkCode,
  loadProfile,
  deleteCloudData,
  dismissWipedNotice,
  PENDING_CODE_KEY,
  redeemCode,
  signInWithLine,
  signInStaging,
  signOut,
  syncNow,
  verifySlip,
  mySlipStatus,
  type SlipReason,
} from "../sync/controller";
import { prepareSlip } from "../lib/slipImage";
import { isSlipDown, slipMessage } from "../lib/slipMessage";
import { slipWaitStore } from "../lib/slipWait";
import { SlipTimeLeft } from "./SlipWaitDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { CONTACT_EMAIL } from "./ContactFooter";
import { cloudPurgeDate, codeEffect, codeEffectText, TEAM_CODE_DAYS } from "../lib/pro";
import { PRO_LOGIN_KEY } from "../sync/usePro";
import { FREE_LIMITS, PRO_LIMITS } from "../lib/rules";
import { IS_STAGING_BUILD, LEVEL2_PRICE_THB, LINE_OA_URL, PAY_ACCOUNT } from "../config";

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

/** วันที่ (YYYY-MM-DD) อีก n วันนับจากวันนี้ เวลาไทย */
function addDaysFromToday(n: number): string {
  const bkk = new Date(Date.now() + 7 * 3600_000);
  const d = new Date(
    Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate() + n),
  );
  return d.toISOString().slice(0, 10);
}

/** ข้อความหลังใช้รหัส: เทียบวันหมดอายุก่อน/หลัง ให้คนที่มี Pro อยู่แล้วรู้ว่าวันเพิ่มหรือไม่ (หมอนัทขอ 2026-12-17) */
function redeemResultText(before: string | null, after: string): string {
  const wasPro = !!before && daysLeft(before) > 0;
  if (wasPro && before === after)
    return `คุณเป็น Pro อยู่แล้ว เหลือ ${daysLeft(after)} วัน (ถึง ${fmtDate(after)}) รหัสนี้ไม่ได้เพิ่มวัน เพราะรหัสทดลองไม่บวกต่อ หรือบัญชีนี้เคยกรอกรหัสนี้แล้ว`;
  if (wasPro)
    return `ต่ออายุ Jigsawdays Pro แล้ว จาก ${daysLeft(before!)} วัน เป็น ${daysLeft(after)} วัน (ถึง ${fmtDate(after)})`;
  return `เปิด Jigsawdays Pro แล้ว ใช้ได้อีก ${daysLeft(after)} วัน (ถึง ${fmtDate(after)})`;
}

/**
 * มีรหัสแล้ว (หมอนัทขอ 2026-12-16): กรอกรหัส → บอกว่าใช้ได้กี่วัน → ยินยอม → เข้าสู่ระบบด้วย LINE
 * รหัสยังไม่ถูกใช้จนกว่าจะเข้าสู่ระบบ กลับจาก LINE แล้ว PendingCode ใช้รหัสให้อัตโนมัติ
 */
function CodeFirst({
  onBack,
  onLogin,
  busy,
  err,
}: {
  onBack: () => void;
  onLogin: () => void;
  busy: boolean;
  err: string | null;
}) {
  const [code, setCode] = useState(
    () => sessionStorage.getItem(PENDING_CODE_KEY) ?? "",
  );
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<
    | null
    | { kind: "ok"; days: number }
    | { kind: "unknown" }
    | { kind: "bad" }
    | { kind: "fail" }
  >(null);
  const [consent, setConsent] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: "start" });
  }, []);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setResult(null);
    try {
      const r = await checkCode(code);
      setResult(
        r === "unknown"
          ? { kind: "unknown" }
          : r === null
            ? { kind: "bad" }
            : { kind: "ok", days: r },
      );
    } catch {
      setResult({ kind: "fail" });
    } finally {
      setChecking(false);
    }
  }

  const canLogin = result?.kind === "ok" || result?.kind === "unknown";

  return (
    <div className="wizard" ref={cardRef}>
      <div className="wizard-top">
        <button type="button" className="link-btn" onClick={onBack}>
          ‹ ย้อนกลับ
        </button>
      </div>
      <h3 className="wizard-title">กรอกรหัส Jigsawdays Pro</h3>
      <p className="wizard-lead">
        รหัสจากทีมงานหรือจากงานบรรยาย กรอกแล้วกดตรวจรหัส
      </p>
      <form onSubmit={check} className="code-form">
        <label htmlFor="first-code">รหัส Jigsawdays Pro</label>
        <div className="code-row">
          <input
            id="first-code"
            className="text-input"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setResult(null);
            }}
            placeholder="เช่น abcd-2345"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            type="submit"
            className="secondary-btn busy-btn"
            aria-busy={checking}
            disabled={!code.trim() || checking}
          >
            {checking && <span className="spinner" aria-hidden="true" />}
            ตรวจรหัส
          </button>
        </div>
      </form>

      {result?.kind === "bad" && (
        <p className="msg msg-err" role="alert">
          รหัสไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดเวลากรอก ลองตรวจอีกครั้ง
          หรือทักทีมงานที่ LINE @sappaya
        </p>
      )}
      {result?.kind === "fail" && (
        <p className="msg msg-err" role="alert">
          ตรวจรหัสไม่สำเร็จ ตรวจการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่
        </p>
      )}
      {result?.kind === "ok" && (
        <div className="code-days" role="status">
          <span className="code-days-label">รหัสนี้ใช้ Jigsawdays Pro ได้</span>
          <span className="code-days-num">
            {result.days}
            <span className="code-days-unit">วัน</span>
          </span>
          <span className="code-days-until">
            นับจากวันนี้ ใช้ได้ถึง {fmtDate(addDaysFromToday(result.days))}
          </span>
          <span className="code-days-note">
            {result.days >= TEAM_CODE_DAYS
              ? `ถ้าบัญชี LINE นี้มี Pro อยู่แล้ว จะบวกเพิ่ม ${result.days} วันต่อจากวันที่เหลือ`
              : `ถ้าบัญชี LINE นี้มี Pro อยู่แล้ว รหัสทดลองไม่บวกต่อ: เหลือน้อยกว่า ${result.days} วัน จะขยับเป็น ${result.days} วัน ถ้าเหลือมากกว่านั้นอยู่แล้ว จะเท่าเดิม`}
          </span>
        </div>
      )}
      {result?.kind === "unknown" && (
        <p className="msg msg-ok" role="status">
          จำรหัสไว้แล้ว เข้าสู่ระบบด้วย LINE แล้วระบบจะตรวจรหัสและบอกจำนวนวันให้ทันที
        </p>
      )}

      {canLogin && (
        <>
          <p className="wizard-lead code-next">
            ขั้นสุดท้าย: เข้าสู่ระบบด้วย LINE เพื่อเปิดใช้ Pro
            กลับมาแล้วรหัสจะถูกใช้ให้อัตโนมัติ
          </p>
          <label className="check-row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              ฉันยินยอมให้เก็บข้อมูล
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
            className="line-oa-btn line-login"
            disabled={busy || !consent}
            onClick={() => {
              sessionStorage.setItem(PENDING_CODE_KEY, code.trim());
              localStorage.setItem(PENDING_CODE_KEY, code.trim());
              onLogin();
            }}
          >
            เข้าสู่ระบบด้วย LINE
          </button>
          {err && <p className="msg msg-err">{err}</p>}
        </>
      )}
    </div>
  );
}

/** กลับจาก LINE แล้วมีรหัสค้างไว้ → ใช้รหัสให้ แล้วบอกว่าใช้ได้อีกกี่วัน */
let pendingRedeeming = false;
function PendingCode() {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(
    () => !!localStorage.getItem(PENDING_CODE_KEY),
  );
  useEffect(() => {
    const code = localStorage.getItem(PENDING_CODE_KEY);
    if (!code || pendingRedeeming) return;
    pendingRedeeming = true;
    localStorage.removeItem(PENDING_CODE_KEY);
    sessionStorage.removeItem(PENDING_CODE_KEY);
    let before: string | null = null;
    loadProfile()
      .catch(() => undefined)
      .then(() => {
        before = accountStore.get().memberUntil;
        return redeemCode(code);
      })
      .then((until) =>
        setMsg(
          until
            ? { kind: "ok", text: redeemResultText(before, until) }
            : {
                kind: "err",
                text: `รหัส ${code} ใช้ไม่ได้ (ไม่ถูกต้อง ถูกใช้แล้ว หรือหมดเวลากรอก) ลองกรอกใหม่ด้านล่าง หรือทักทีมงานที่ LINE @sappaya`,
              },
        ),
      )
      .catch(() =>
        setMsg({
          kind: "err",
          text: "ใช้รหัสไม่สำเร็จ ลองกรอกรหัสอีกครั้งด้านล่าง",
        }),
      )
      .finally(() => {
        pendingRedeeming = false;
        setBusy(false);
      });
  }, []);
  if (busy)
    return (
      <p className="msg msg-ok" role="status">
        กำลังเปิดใช้รหัส Jigsawdays Pro…
      </p>
    );
  if (!msg) return null;
  return (
    <p className={`msg msg-${msg.kind}`} role={msg.kind === "err" ? "alert" : "status"}>
      {msg.text}
    </p>
  );
}

/** วิธีรับรหัส Jigsawdays Pro: โอน 299 บาท/ปี → ส่งสลิปทาง LINE @sappaya → ได้รหัส (หมอนัทตัดทางเมมเบอร์ YouTube 2026-12-15) */
function GetCodeSteps() {
  return (
    <>
      <div className="get-code">
        <div className="get-code-opt">
          <strong>{LEVEL2_PRICE_THB} บาท / ปี</strong>
          <span>โอนเงิน แล้วส่งสลิปทาง LINE @sappaya</span>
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
      </div>
    </>
  );
}

/** บัญชีที่ต้องโอน (ระบบสลิปอัตโนมัติ, หมอนัทเลือก 2026-12-15) */
function PayInfo() {
  const [copied, setCopied] = useState(false);
  const acct = PAY_ACCOUNT;
  // เตรียมไฟล์รูป QR ไว้ก่อน ให้ navigator.share ถูกเรียกทันทีตอนกด (iOS ต้องการ user gesture)
  // เดิมใช้ <a download> แต่ในแอปที่ติดตั้งบน iPhone จะเปิดรูปเต็มจอและไม่มีปุ่มย้อนกลับ (หมอนัทเจอ 2026-12-16)
  const qrFile = useRef<File | null>(null);
  useEffect(() => {
    if (!acct?.qr) return;
    let alive = true;
    fetch(`./${acct.qr}`)
      .then((r) => r.blob())
      .then((b) => {
        if (alive) qrFile.current = new File([b], `jigsawdays-promptpay-${LEVEL2_PRICE_THB}.jpg`, { type: b.type || "image/jpeg" });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [acct?.qr]);
  if (!acct) return null;
  const saveQr = async () => {
    const f = qrFile.current;
    if (f && navigator.canShare?.({ files: [f] }) && navigator.share) {
      try {
        await navigator.share({ files: [f] });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    // แชร์ไม่ได้ (เช่น คอม) → ดาวน์โหลดไฟล์ โดยไม่เปลี่ยนหน้า
    const blob: Blob = f !== null ? f : await fetch(`./${acct.qr}`).then((r) => r.blob());
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jigsawdays-promptpay-${LEVEL2_PRICE_THB}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(acct.number.replace(/[^0-9]/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // คัดลอกไม่ได้ ให้ผู้ใช้จดเอง
    }
  };
  return (
    <div className="pay-info">
      <div className="pay-amount">
        โอน <strong>{LEVEL2_PRICE_THB}</strong> บาท
      </div>
      {acct.qr && (
        <figure className="pay-qr">
          <img src={`./${acct.qr}`} alt={`QR พร้อมเพย์ ${LEVEL2_PRICE_THB} บาท`} width={720} height={1055} loading="lazy" />
          <figcaption>
            สแกนด้วยแอปธนาคาร ยอด {LEVEL2_PRICE_THB} บาทใส่ไว้ให้แล้ว
            <br />
            ใช้มือถือเครื่องนี้จ่าย? กด "บันทึกรูป QR" แล้วเลือก "บันทึกภาพ"
            จากนั้นเปิดรูปในแอปธนาคาร
          </figcaption>
          <button type="button" className="secondary-btn" onClick={() => void saveQr()}>
            บันทึกรูป QR
          </button>
        </figure>
      )}
      <p className="pay-or">{acct.qr ? "หรือโอนเข้าบัญชี" : "โอนเข้าบัญชี"}</p>
      <dl>
        <dt>ธนาคาร</dt>
        <dd className="pay-bank">
          {/* โลโก้ SCB (ไฟล์จากหมอนัท) */}
          {acct.bank.includes("SCB") && (
            <img className="bank-logo" src="bank-scb.png" alt="" width={34} height={34} />
          )}
          {acct.bank}
        </dd>
        <dt>เลขบัญชี</dt>
        <dd className="pay-number">
          <span>{acct.number}</span>
          <button type="button" className="secondary-btn" onClick={() => void copy()}>
            {copied ? "คัดลอกแล้ว" : "คัดลอก"}
          </button>
        </dd>
        <dt>ชื่อบัญชี</dt>
        <dd>{acct.name}</dd>
      </dl>
      {/* ธนาคารต้นทางที่ตรวจสลิปได้ (หมอนัทขอ 2027-01-01) ตามคู่มือบริการตรวจสลิป */}
      <div className="pay-banks">
        <h4>โอนจากธนาคารไหนได้บ้าง</h4>
        <p>
          ทุกธนาคารไทยที่สลิปมี QR เช่น กสิกรไทย ไทยพาณิชย์ กรุงไทย กรุงเทพ กรุงศรี ttb ออมสิน ธ.ก.ส. ธอส. ยูโอบี
          ซีไอเอ็มบี เกียรตินาคินภัทร ทิสโก้ แลนด์ แอนด์ เฮ้าส์
        </p>
        <ul>
          <li>กรุงเทพและไทยพาณิชย์ อาจต้องรอประมาณ 10 นาที ระบบตรวจให้เอง</li>
          <li>TrueMoney หรือสลิปที่ไม่มี QR ส่งสลิปให้ทีมงานทาง LINE @sappaya</li>
        </ul>
      </div>
    </div>
  );
}

function SlipDown() {
  return (
    <div className="msg msg-err slip-down" role="alert">
      <p>ขออภัยครับ ระบบตรวจสอบสลิปขัดข้อง</p>
      <p>
        คุณสามารถส่งสลิปโดยตรงได้ที่{" "}
        <a href={LINE_OA_URL} target="_blank" rel="noopener">
          LINE OA : @sappaya
        </a>{" "}
        หรือ <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
      <p>ขอบคุณครับ</p>
    </div>
  );
}

/** อัปโหลดสลิป → ตรวจอัตโนมัติ → เปิด Pro ทันที */
function SlipForm({ renew = false }: { renew?: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err" | "down"; text: string } | null>(null);
  // ธนาคารยังให้รอ → ระบบหลังบ้านตรวจซ้ำเอง (หมอนัท 2026-12-16: การตรวจสลิปไม่ใช่หน้าที่ลูกค้า)
  // การถามสถานะและหน้าต่างรอ/บอกผลอยู่ที่ SlipWaitDialog
  const { wait, result } = useSyncExternalStore(slipWaitStore.subscribe, slipWaitStore.get);
  const inputRef = useRef<HTMLInputElement>(null);
  const showErr = (reason: SlipReason, detail?: string) =>
    setMsg(isSlipDown(reason) ? { kind: "down", text: "" } : { kind: "err", text: slipMessage(reason, detail) });
  const okText = (until: string) =>
    `ตรวจสลิปผ่านแล้ว ${renew ? "ต่ออายุ" : "เปิด"} Jigsawdays Pro ใช้ได้ถึง ${fmtDate(until)}`;

  // เปิดหน้ามาแล้วมีสลิปค้างตรวจอยู่ (เช่น ส่งจากเครื่องอื่น) → บอกสถานะ
  useEffect(() => {
    void mySlipStatus().then((st) => {
      const user = accountStore.get().session?.user.id;
      if (user && st?.status === "waiting") slipWaitStore.waiting(user, st.created_at, st.retry_at);
    });
  }, []);

  // ตรวจเสร็จระหว่างอยู่หน้านี้ → ทิ้งข้อความไว้ในฟอร์มด้วย ปิดหน้าต่างแล้วยังอ่านได้
  useEffect(() => {
    if (!result) return;
    if (result.ok) setMsg({ kind: "ok", text: okText(result.until) });
    else showErr(result.reason);
    // okText ใช้แค่ค่า renew ที่ไม่เปลี่ยน
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await verifySlip(await prepareSlip(file));
      if (r.ok) {
        setMsg({ kind: "ok", text: okText(r.until) });
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      } else if (r.reason === "queued") {
        slipWaitStore.begin(accountStore.get().session?.user.id ?? "", r.minutes ?? 5);
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      } else {
        showErr(r.reason, r.detail);
      }
    } catch {
      showErr("network");
    } finally {
      setBusy(false);
    }
  }

  if (wait && !result) {
    return (
      <div className="slip-wait" role="status">
        <strong>ได้รับสลิปแล้ว กำลังรอธนาคาร</strong>
        <p>
          <SlipTimeLeft wait={wait} /> ระบบจะ{renew ? "ต่ออายุ" : "เปิด"} Pro ให้อัตโนมัติ ไม่ต้องโอนหรือส่งสลิปซ้ำ
        </p>
        <button type="button" className="secondary-btn" onClick={slipWaitStore.show}>
          ดูสถานะ
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="slip-form">
      <label htmlFor="slip-file" className="slip-pick">
        <span className="slip-pick-icon" aria-hidden="true">🧾</span>
        <span>{file ? file.name : "เลือกภาพสลิป"}</span>
      </label>
      <input
        id="slip-file"
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept="image/*"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setMsg(null);
        }}
      />
      <button type="submit" className="primary-btn busy-btn" aria-busy={busy} disabled={!file || busy}>
        {busy && <span className="spinner" aria-hidden="true" />}
        {busy ? "กำลังตรวจสลิป…" : renew ? "ส่งสลิป ต่ออายุ Pro" : "ส่งสลิป"}
      </button>
      <p className="slip-note">
        ภาพสลิปจะถูกส่งไปตรวจกับบริการ SlipOK (<a href="privacy.html" target="_blank" rel="noopener">นโยบายความเป็นส่วนตัว</a>)
        · ถ้าโอนแล้วแต่ Pro ยังไม่เปิด ไม่ต้องโอนซ้ำ ทัก{" "}
        <a href="https://line.me/R/ti/p/@sappaya" target="_blank" rel="noopener">LINE @sappaya</a>
      </p>
      {msg?.kind === "down" && <SlipDown />}
      {msg && msg.kind !== "down" && (
        <p className={`msg msg-${msg.kind}`} role="status">
          {msg.text}
        </p>
      )}
    </form>
  );
}

const STEP_KEY = "jigsawdays.passStep";
// มีบัญชีรับโอน (ตรวจสลิปอัตโนมัติ): ได้อะไร → ยินยอม → เข้าสู่ระบบ LINE แล้วค่อยโอน+ส่งสลิป
// (หมอนัท 2026-12-17: ไม่ให้จ่ายเงินก่อนมีบัญชี) ไม่มี: ได้อะไร → ขอรหัสทาง LINE → ยินยอม → เข้าสู่ระบบ
const STEPS = PAY_ACCOUNT ? 3 : 4;
/** ขั้นในโค้ด (1–4) → เลขที่แสดงให้ผู้ใช้เห็น */
const shownStep = (step: number) => (PAY_ACCOUNT && step > 2 ? step - 1 : step);

/** สมัคร Jigsawdays Pro ทีละขั้น (หมอนัทขอ 2026-12-10): อ่านทีละหน้า กดถัดไปเรื่อย ๆ */
function JoinForm() {
  // จำขั้นไว้ เผื่อผู้ใช้สลับไปแอป LINE แล้วกลับมา
  const [step, setStepRaw] = useState<number>(
    () => {
      const n = Number(sessionStorage.getItem(STEP_KEY)) || 0;
      return PAY_ACCOUNT && n === 2 ? 3 : n; // ขั้นโอนเงินย้ายไปหลังเข้าสู่ระบบแล้ว
    },
  );
  const setStep = (n: number) => {
    sessionStorage.setItem(STEP_KEY, String(n));
    setStepRaw(n);
  };
  const [consent, setConsent] = useState(false);
  // เคยสมัคร Pro แล้ว (เช่น เพิ่งออกจากระบบ หรือเปลี่ยนเครื่อง) → เข้าสู่ระบบได้เลย ไม่ต้องเดินทุกขั้น
  const [returning, setReturning] = useState(() => {
    const fromToday = sessionStorage.getItem(PRO_LOGIN_KEY) === "1";
    sessionStorage.removeItem(PRO_LOGIN_KEY);
    return fromToday;
  });
  const [withCode, setWithCode] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (returning) cardRef.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  if (withCode) {
    return (
      <CodeFirst
        onBack={() => setWithCode(false)}
        onLogin={() => void join()}
        busy={busy}
        err={err}
      />
    );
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
            ฉันยินยอมให้เก็บข้อมูลไว้บนคลาวด์ เพื่อซิงก์ระหว่างเครื่อง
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
          <span>มีรหัส Pro จากทีมงานหรืองานบรรยาย?</span>
          <button
            type="button"
            className="secondary-btn code-entry-btn"
            onClick={() => setWithCode(true)}
          >
            กรอกรหัส
          </button>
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
          onClick={() => setStep(PAY_ACCOUNT && step === 3 ? 1 : step - 1)}
        >
          ‹ ย้อนกลับ
        </button>
        <span
          className="wizard-count"
          aria-label={`ขั้นที่ ${shownStep(step)} จาก ${STEPS}`}
        >
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`wizard-dot${i < shownStep(step) ? " on" : ""}`} />
          ))}
          <span>
            ขั้นที่ {shownStep(step)}/{STEPS}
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
                ➕
              </span>
              <span>
                <strong>ตั้งนิสัยได้มากขึ้น</strong>
                <span>
                  ทุกวัน {PRO_LIMITS.daily} ข้อ · รายสัปดาห์ {PRO_LIMITS.weekly} ข้อ (แบบฟรี {FREE_LIMITS.daily} และ {FREE_LIMITS.weekly})
                </span>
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
            onClick={() => setStep(PAY_ACCOUNT ? 3 : 2)}
          >
            ถัดไป
          </button>
        </>
      )}

      {step === 2 && PAY_ACCOUNT && (
        <>
          <h3 className="wizard-title">โอนเงิน {LEVEL2_PRICE_THB} บาท</h3>
          <p className="wizard-lead">
            {PAY_ACCOUNT.qr ? "สแกน QR หรือโอนเข้าบัญชีด้านล่าง" : "โอนเข้าบัญชีด้านล่าง"} แล้วบันทึกสลิปไว้ หลังเข้าสู่ระบบ LINE
            ให้อัปโหลดสลิป ระบบจะตรวจและเปิด Pro ให้ทันที ไม่ต้องรอรหัส
          </p>
          <PayInfo />
          <button
            type="button"
            className="primary-btn"
            onClick={() => setStep(3)}
          >
            โอนแล้ว ไปขั้นถัดไป
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => setWithCode(true)}
          >
            มีรหัสจากทีมงานหรืองานบรรยาย? กรอกรหัสที่นี่
          </button>
        </>
      )}

      {step === 2 && !PAY_ACCOUNT && (
        <>
          <h3 className="wizard-title">ขอรหัส Jigsawdays Pro</h3>
          <p className="wizard-lead">
            โอนเงินแล้วส่งสลิปทาง LINE @sappaya ทีมงานจะส่งรหัสกลับมาให้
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
          <h3 className="wizard-title">ยินยอมเก็บข้อมูล</h3>
          <label className="check-row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              ฉันยินยอมให้เก็บข้อมูล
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
            disabled={!consent}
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
            กดปุ่มด้านล่าง ระบบจะพาไปยืนยันตัวตนที่ LINE แล้วกลับมาที่หน้านี้{" "}
            {PAY_ACCOUNT
              ? `จากนั้นโอน ${LEVEL2_PRICE_THB} บาท แล้วส่งสลิปในหน้านี้ ระบบตรวจและเปิด Pro ให้ทันที (ยังไม่ต้องโอนตอนนี้)`
              : "จากนั้นกรอกรหัสที่ได้จากทีมงาน ก็เปิดใช้ Jigsawdays Pro ได้ทันที"}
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
  const memberUntil = useSyncExternalStore(
    accountStore.subscribe,
    () => accountStore.get().memberUntil,
  );
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );
  // คนที่มี Pro อยู่: ตรวจรหัสก่อน บอกว่าวันจะเปลี่ยนอย่างไร แล้วค่อยกดใช้ (หมอนัทขอ 2026-12-17)
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function redeem() {
    const before = memberUntil;
    const until = await redeemCode(code);
    setPreview(null);
    setMsg(
      until
        ? { kind: "ok", text: redeemResultText(before, until) }
        : {
            kind: "err",
            text: "รหัสไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดอายุ ลองตรวจอีกครั้ง หรือทักทีมงานที่ LINE @sappaya",
          },
    );
    if (until) setCode("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const left = memberUntil ? daysLeft(memberUntil) : 0;
      if (preview === null && left > 0) {
        const days = await checkCode(code);
        if (days === null) {
          setMsg({
            kind: "err",
            text: "รหัสไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดเวลากรอก ลองตรวจอีกครั้ง หรือทักทีมงานที่ LINE @sappaya",
          });
          return;
        }
        if (days !== "unknown") {
          setPreview(codeEffectText(codeEffect(left, days)));
          return;
        }
      }
      await redeem();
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
          onChange={(e) => {
            setCode(e.target.value);
            setPreview(null);
            setMsg(null);
          }}
          placeholder="เช่น abcd-2345"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          type="submit"
          className="secondary-btn"
          disabled={!code.trim() || busy}
        >
          {preview !== null ? "ใช้รหัสนี้" : "ยืนยัน"}
        </button>
      </div>
      {preview !== null && (
        <p className="msg msg-ok" role="status">
          {preview}
          {" "}กด "ใช้รหัสนี้" เพื่อยืนยัน
        </p>
      )}
      {msg && <p className={`msg msg-${msg.kind}`}>{msg.text}</p>}
    </form>
  );
}

function ProductionAccountCard() {
  const s = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const pending = useLiveQuery(() => db.outbox.count(), []);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  // กดแล้วต้องเห็นว่ากำลังทำงาน แม้ซิงก์จะเสร็จเร็วมาก (ค้างวงหมุนไว้อย่างน้อย ~0.7 วิ)
  const [pressing, setPressing] = useState(false);
  const [justSynced, setJustSynced] = useState(0);
  const [leaving, setLeaving] = useState(false);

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
  const runSignOut = async () => {
    setLeaving(true);
    try {
      await signOut();
    } finally {
      setLeaving(false);
    }
  };

  if (!s.enabled || !s.ready) return null;
  const syncBusy = pressing || s.phase === "syncing";
  /** ล็อกอินแล้วแต่ยังไม่เคยเป็น Pro (ไม่มีข้อมูลบนคลาวด์) */
  const neverPro = !s.isMember && !s.memberUntil;

  return (
    <div className={`card${s.session && s.isMember ? " pro-card" : ""}`}>
      <div className="pro-head">
        <h2 className="card-title"><CardIcon name="pro" />Jigsawdays Pro</h2>
        {s.session && s.isMember && (
          <span className="pro-mark" aria-hidden="true">
            PRO
          </span>
        )}
      </div>
      {s.wipedFromOtherDevice && (
        <div className="msg msg-ok" role="status">
          <p>
            ข้อมูลในเครื่องนี้ถูกลบแล้ว เพราะคุณกด "ลบข้อมูลของฉันทั้งหมด" จากอีกเครื่อง และออกจากระบบให้แล้ว
          </p>
          <button type="button" className="link-btn" onClick={dismissWipedNotice}>
            รับทราบ
          </button>
        </div>
      )}
      {!s.session && <JoinForm />}
      {s.session && (
        <>
          <PendingCode />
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
              {PAY_ACCOUNT ? (
                <>
                  <p>
                    โอน {LEVEL2_PRICE_THB} บาท แล้วอัปโหลดสลิป ระบบต่อให้ทันที
                    วันที่เหลืออยู่ไม่หาย ถ้าหมดอายุแล้วไม่ต่อ
                    ข้อมูลบนคลาวด์จะเก็บไว้อีก 1 เดือนแล้วลบ (ข้อมูลในเครื่องยังอยู่)
                  </p>
                  <PayInfo />
                  <SlipForm renew />
                  <details className="no-code">
                    <summary>มีรหัสจากทีมงาน? กรอกรหัส</summary>
                    <CodeForm />
                  </details>
                </>
              ) : (
              <>
              <p>
                ขอรหัสใหม่ทาง LINE @sappaya (โอน {LEVEL2_PRICE_THB} บาท
                แล้วส่งสลิป) แล้วกรอกด้านล่าง
                วันที่เหลืออยู่จะต่อให้ ไม่หาย ถ้าหมดอายุแล้วไม่ต่อ
                ข้อมูลบนคลาวด์จะเก็บไว้อีก 1 เดือนแล้วลบ (ข้อมูลในเครื่องยังอยู่)
              </p>
              <CodeForm />
              <details className="no-code">
                <summary>ดูวิธีขอรหัส</summary>
                <GetCodeSteps />
              </details>
              </>
              )}
            </div>
          )}
          {/* ใช้ Pro อยู่และยังเหลือเกิน 30 วัน แต่โอนต่ออายุมาแล้ว (เช่น จ่ายก่อนแล้วค่อยล็อกอิน) ต้องมีที่ส่งสลิป (หมอนัทถาม 2026-12-16) */}
          {PAY_ACCOUNT && s.isMember && s.memberUntil && daysLeft(s.memberUntil) > 30 && (
            <details className="no-code">
              <summary>โอนต่ออายุแล้ว? ส่งสลิปที่นี่</summary>
              <p className="get-code-note">
                วันที่เหลืออยู่ไม่หาย ระบบต่อให้อีก 1 ปีจากวันหมดอายุเดิม
              </p>
              <PayInfo />
              <SlipForm renew />
            </details>
          )}
          {!s.isMember && (
            <>
              <h3 className="wizard-title">
                {PAY_ACCOUNT
                  ? s.memberUntil
                    ? "Pro หมดอายุแล้ว ต่ออายุด้วยสลิป"
                    : "ขั้นตอนสุดท้าย: ส่งสลิป"
                  : s.memberUntil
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
              {PAY_ACCOUNT ? (
                <>
                  <PayInfo />
                  <SlipForm renew={!!s.memberUntil} />
                  <details className="no-code">
                    <summary>มีรหัสจากทีมงานหรืองานบรรยาย? กรอกรหัส</summary>
                    <CodeForm />
                  </details>
                </>
              ) : (
                <>
                  <CodeForm />
                  <details className="no-code">
                    <summary>ยังไม่มีรหัส? ดูวิธีขอรหัส</summary>
                    <GetCodeSteps />
                  </details>
                </>
              )}
            </>
          )}
          <p className="privacy-note">
            🔒 ข้อมูลของคุณเห็นได้เฉพาะคุณ สมาชิกคนอื่นมองไม่เห็น
          </p>
          <div className="account-actions">
            <button
              type="button"
              className="link-btn busy-btn"
              aria-busy={leaving}
              disabled={leaving}
              onClick={() => (neverPro ? void runSignOut() : setConfirmSignOut(true))}
            >
              {leaving && <span className="spinner" aria-hidden="true" />}
              {leaving
                ? "กำลังออกจากระบบ…"
                : s.isMember
                  ? "ออกจากระบบ (ข้อมูลยังอยู่บนคลาวด์)"
                  : neverPro
                    ? "ออกจากระบบ LINE"
                    : "ออกจากระบบ (ล้างข้อมูลในเครื่องนี้)"}
            </button>
          </div>
          <ConfirmDialog
            open={confirmSignOut}
            title={s.isMember ? "ออกจากระบบ?" : "ออกจากระบบ และล้างข้อมูลในเครื่องนี้?"}
            confirmLabel="ออกจากระบบ"
            busyLabel="กำลังออกจากระบบ…"
            busy={leaving}
            onCancel={() => setConfirmSignOut(false)}
            onConfirm={() => void runSignOut().then(() => setConfirmSignOut(false))}
          >
            {s.isMember ? (
              <p>
                ข้อมูลของคุณยังอยู่บนคลาวด์ครบ เข้าสู่ระบบด้วย LINE บัญชีเดิมเมื่อไรก็ดึงกลับมาได้
                (เครื่องนี้จะไม่เก็บข้อมูลไว้ เพื่อไม่ให้คนอื่นที่ใช้เครื่องนี้เห็น)
              </p>
            ) : (
              <p className="warn">
                Pro หมดอายุแล้ว สิ่งที่บันทึกหลังหมดอายุยังไม่ได้ขึ้นคลาวด์ ออกจากระบบแล้วข้อมูลในเครื่องนี้จะถูกล้าง
                ควรแชร์ไฟล์สำรองเก็บไว้ก่อน
              </p>
            )}
          </ConfirmDialog>
        </>
      )}
    </div>
  );
}

/**
 * เมนูลบข้อมูลทั้งหมด (คลาวด์ + เครื่องนี้) แยกเป็นการ์ดของตัวเอง หัวข้อและปุ่มสีแดง (หมอนัทขอ 2026-12-31)
 * แสดงเฉพาะคนที่ล็อกอินและเคยเป็น Pro (คนอื่นไม่มีข้อมูลบนคลาวด์ให้ลบ)
 */
function ProductionDeleteAllCard() {
  const s = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  // ถามยืนยัน 2 ครั้งก่อนลบ (หมอนัทขอ 2026-12-31): 0 = ปิด, 1 = ครั้งแรก, 2 = ครั้งสุดท้าย
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const step2At = useRef(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // เตรียมไฟล์สำรองไว้ล่วงหน้า ให้กด "แชร์ไฟล์สำรองก่อน" ในหน้าต่างลบได้ทันที (iOS ต้องการ user gesture)
  const backupData = useLiveQuery(() => (step > 0 ? readAllData() : undefined), [step > 0]);
  const backupFile = useMemo(() => (backupData ? makeBackupFile(backupData) : null), [backupData]);
  const shareBeforeDelete = async () => {
    if (!backupFile) return;
    const outcome = await shareOrDownload(backupFile);
    if (outcome !== "cancelled") await markBackedUp();
  };
  /** ลบบนคลาวด์ก่อน สำเร็จแล้วค่อยล้างในเครื่อง (ลบคลาวด์ไม่สำเร็จ = ในเครื่องยังอยู่ครบ) หมอนัท 2026-12-21 */
  const deleteEverywhere = async () => {
    await deleteCloudData();
    await wipeLocalData();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith("jigsawdays.")) localStorage.removeItem(k);
    } catch {
      /* ไม่มี localStorage ก็ไม่เป็นไร */
    }
  };
  const runDelete = async () => {
    setDeleting(true);
    try {
      await deleteEverywhere();
    } finally {
      setDeleting(false);
    }
  };

  if (!s.enabled || !s.ready || !s.session) return null;
  if (!s.isMember && !s.memberUntil) return null;

  return (
    <>
      {/* พับไว้ กดหัวข้อแล้วค่อยกาง (หมอนัทขอ 2026-12-31) */}
      <details className="card fold-card danger-card">
        <summary>
          <h2 className="card-title">
            <CardIcon name="cloudDelete" />
            ลบทั้งบนคลาวด์และในเครื่องนี้
          </h2>
          <span className="fold-hint">ลบทุกที่ รวมเครื่องอื่นที่ล็อกอินไว้</span>
        </summary>
        <p>
          ลบนิสัย บันทึกการทำ และไดอารี่ของคุณทุกที่ ถ้าไม่มีไฟล์สำรองจะกู้คืนไม่ได้
          ระบบจะถามยืนยัน 2 ครั้งก่อนลบ
        </p>
        <DeleteScope cloudToo />
        <button type="button" className="danger-outline-btn" disabled={deleting} onClick={() => setStep(1)}>
          ลบข้อมูลของฉันทั้งหมด (คลาวด์ + เครื่องนี้)
        </button>
      </details>
      {/* อยู่นอก <details> เพราะหน้าต่างในการ์ดที่พับอยู่อาจไม่แสดง */}
      <ConfirmDialog
        open={step === 1}
        title="ลบข้อมูลทั้งหมด ทั้งบนคลาวด์และในเครื่องนี้?"
        confirmLabel="ลบข้อมูล"
        onCancel={() => setStep(0)}
        onConfirm={() => {
          step2At.current = Date.now();
          setStep(2);
        }}
      >
        <p className="warn">
          นิสัย บันทึกการทำ และไดอารี่ของคุณจะถูกลบทั้งบนคลาวด์และในเครื่องนี้ กู้คืนไม่ได้
        </p>
        <p>
          เครื่องอื่นที่ล็อกอินบัญชีนี้ไว้ (เช่น มือถือ) จะถูกล้างข้อมูลและออกจากระบบเองเมื่อเปิดแอปครั้งถัดไป
          ถ้าอยากเก็บข้อมูลไว้ ให้แชร์ไฟล์สำรองก่อน
        </p>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => void shareBeforeDelete()}
          disabled={!backupFile}
        >
          แชร์ไฟล์สำรองก่อน
        </button>
      </ConfirmDialog>
      <ConfirmDialog
        open={step === 2}
        title="ถามอีกครั้ง แน่ใจว่าจะลบทั้งหมด?"
        confirmLabel="ยืนยัน ลบเลย"
        busyLabel="กำลังลบ…"
        busy={deleting}
        onCancel={() => {
          setStep(0);
          setDeleteError(null);
        }}
        onConfirm={() => {
          // แตะรัว ๆ จากหน้าต่างแรก ไม่นับเป็นการยืนยันครั้งที่ 2
          if (Date.now() - step2At.current < 700) return;
          setDeleteError(null);
          void runDelete()
            .then(() => setStep(0))
            .catch((e: unknown) =>
              setDeleteError(
                `ลบไม่สำเร็จ ข้อมูลบนคลาวด์ยังอยู่ ลองใหม่อีกครั้ง (${(e as { message?: string } | null)?.message ?? String(e)})`,
              ),
            );
        }}
      >
        <p className="warn">กดยืนยันแล้วจะลบทันที ไม่มีทางเอาข้อมูลกลับมาได้ ถ้าไม่มีไฟล์สำรอง</p>
        {deleteError && (
          <p className="warn" role="alert">
            {deleteError}
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}

/** Test-only login, without production LINE, transfers or slip verification. */
function StagingAccountCard() {
  const s = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try { await action(); }
    catch { setNotice("ไม่สำเร็จ โปรดตรวจสอบข้อมูลบัญชีทดสอบหรือการเชื่อมต่อ"); }
    finally { setBusy(false); }
  }
  return (
    <div className="card staging-account">
      <h2 className="card-title">บัญชีทดสอบ Staging</h2>
      <p>ใช้บัญชีและข้อมูลสมมติเท่านั้น ไม่ต้องโอนเงินหรือส่งสลิป</p>
      {!s.ready ? <p>กำลังตรวจสอบบัญชี…</p> : !s.session ? (
        <form className="code-form" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => { await signInStaging(email, password); setPassword(""); });
        }}>
          <label htmlFor="stage-email">อีเมลบัญชีทดสอบ</label>
          <input id="stage-email" className="text-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label htmlFor="stage-password">รหัสผ่านสำหรับทดสอบ</label>
          <input id="stage-password" className="text-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" className="primary-btn" disabled={busy}>เข้าสู่ระบบทดสอบ</button>
        </form>
      ) : (
        <>
          <p>เข้าสู่ระบบทดสอบแล้ว · {s.session.user.email}</p>
          <p>{s.isMember ? "สถานะ Pro ทดสอบ" : "ยังไม่มีสิทธิ์ Pro ทดสอบ"} · {s.phase}</p>
          {s.error && <p className="msg msg-err">{s.error}</p>}
          <button type="button" className="primary-btn" disabled={busy || !s.isMember} onClick={() => void run(syncNow)}>ซิงก์ข้อมูลทดสอบ</button>
          <form className="code-form" onSubmit={(e) => {
            e.preventDefault();
            void run(async () => { const until = await redeemCode(code); setNotice(until ? "เปิดสิทธิ์ทดสอบแล้ว" : "รหัสทดสอบใช้ไม่ได้"); });
          }}>
            <label htmlFor="stage-code">รหัส Pro สำหรับทดสอบ</label>
            <input id="stage-code" className="text-input" value={code} onChange={(e) => setCode(e.target.value)} required />
            <button type="submit" className="secondary-btn" disabled={busy}>ใช้รหัสทดสอบ</button>
          </form>
          <button type="button" className="secondary-btn" disabled={busy} onClick={() => void run(signOut)}>ออกจากระบบทดสอบ</button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}

export function AccountCard() {
  return IS_STAGING_BUILD ? <StagingAccountCard /> : <ProductionAccountCard />;
}

export function DeleteAllCard() {
  return IS_STAGING_BUILD ? null : <ProductionDeleteAllCard />;
}

/** โอนแล้วแต่ไม่ได้วันเพิ่ม → บอกช่องทาง และสิ่งที่ต้องส่ง ให้ทีมงานตรวจได้ในรอบเดียว (หมอนัทขอ 2027-01-01) */
// แยกเป็นการ์ดของตัวเองต่อจากการ์ด Pro (หมอนัทขอ 2027-01-01) เดิมอยู่ในการ์ด Pro พื้นเข้ม มองไม่เห็น
export function PaidHelpCard() {
  const { session, displayName: name, memberUntil: until } = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const [copied, setCopied] = useState(false);
  const info = `โอนแล้วแต่ไม่ได้วันเพิ่ม\nชื่อ LINE ในแอป: ${name ?? "ไม่ทราบ"}\nสถานะ Pro: ${until ? `ถึง ${fmtDate(until)}` : "ยังไม่มี"}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* คัดลอกไม่ได้ ลูกค้ายังอ่านและพิมพ์เองได้ */
    }
  };
  if (!PAY_ACCOUNT || !session) return null;
  return (
    <details className="card fold-card paid-help">
      <summary>
        <h2 className="card-title"><CardIcon name="help" />โอนแล้ว แต่ไม่ได้วันเพิ่ม?</h2>
        <span className="fold-hint">ไม่ต้องโอนซ้ำ · แตะดูวิธีติดต่อทีมงาน</span>
      </summary>
      <p>ไม่ต้องโอนซ้ำ ติดต่อทีมงานทางนี้ แล้วส่ง 2 อย่าง</p>
      <ol>
        <li>ภาพสลิปเต็มใบ ให้เห็นเลขอ้างอิง</li>
        <li>
          ข้อมูลนี้
          <span className="paid-help-info">{info}</span>
          <button type="button" className="secondary-btn" onClick={() => void copy()}>
            <span aria-live="polite">{copied ? "คัดลอกแล้ว" : "คัดลอกข้อมูล"}</span>
          </button>
        </li>
      </ol>
      <a className="line-oa-btn" href={LINE_OA_URL} target="_blank" rel="noopener">
        ทัก LINE @sappaya
      </a>
      <p className="paid-help-mail">
        หรืออีเมล <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </details>
  );
}
