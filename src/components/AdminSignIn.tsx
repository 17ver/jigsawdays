// เข้าสู่ระบบแอดมิน: บัญชีของแอป (LINE) + รหัส 6 หลักจากแอป Authenticator (migration 018)
// ทางเข้าเดิม (ชื่อผู้ใช้ + รหัสผ่าน) ยังอยู่จนกว่าจะรัน migration 019
import { useEffect, useState, useSyncExternalStore } from "react";
import { IS_STAGING_BUILD } from "../config";
import {
  accountStore,
  adminLineLogin,
  adminLogin,
  adminMfaSetup,
  adminMfaVerify,
  adminState,
  signInStaging,
  type MfaSetup,
} from "../sync/controller";

const OFFLINE = "เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง";

export function AdminSignIn({ onDone }: { onDone: () => void }) {
  const account = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const userId = account.session?.user.id;
  const [old, setOld] = useState(false);
  const [step, setStep] = useState<"loading" | "none" | "error" | MfaSetup>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!account.ready || !userId) return;
    let live = true;
    setStep("loading");
    void (async () => {
      const s = await adminState();
      if (!live) return;
      if (s === "ok") return onDone();
      if (s === "none") return setStep("none");
      const setup = await adminMfaSetup();
      if (live) setStep(setup);
    })().catch(() => live && setStep("error"));
    return () => {
      live = false;
    };
    // onDone เป็นแค่การเปลี่ยนหน้า ไม่ต้องตรวจใหม่เมื่อเปลี่ยน
  }, [account.ready, userId, attempt]);

  return (
    <div className="card admin-card">
      <h2 className="card-title">เข้าสู่ระบบแอดมิน</h2>
      {old ? (
        <PasswordForm onDone={onDone} />
      ) : !account.ready ? (
        <p>กำลังโหลด…</p>
      ) : !userId ? (
        IS_STAGING_BUILD ? <StagingForm /> : <LineButton />
      ) : step === "loading" ? (
        <p>กำลังตรวจสอบสิทธิ์…</p>
      ) : step === "none" ? (
        <p>
          บัญชี {account.displayName ?? account.session?.user.email ?? "นี้"} ไม่ใช่แอดมิน
        </p>
      ) : step === "error" ? (
        <>
          <p className="warn">{OFFLINE}</p>
          <button type="button" className="secondary-btn admin-make" onClick={() => setAttempt((n) => n + 1)}>
            ลองใหม่
          </button>
        </>
      ) : (
        <CodeStep setup={step} onDone={onDone} />
      )}
      <button type="button" className="link-btn admin-gap" onClick={() => setOld((v) => !v)}>
        {old ? "กลับ" : "เข้าด้วยรหัสผ่านเดิม"}
      </button>
    </div>
  );
}

/** ฟอร์มที่กดแล้วรอผล: คืนข้อความผิดพลาด หรือ null เมื่อสำเร็จ */
function useSubmit(action: () => Promise<string | null>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      setErr(await action());
    } catch {
      setErr(OFFLINE);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, submit };
}

function LineButton() {
  const { busy, err, submit } = useSubmit(async () => {
    await adminLineLogin();
    return null;
  });
  return (
    <>
      <p>ใช้บัญชี LINE ของแอดมิน แล้วใส่รหัส 6 หลักจากแอป Authenticator</p>
      <button type="button" className="primary-btn admin-make" disabled={busy} onClick={() => void submit()}>
        เข้าสู่ระบบด้วย LINE
      </button>
      {err && <p className="warn">{err}</p>}
    </>
  );
}

function CodeStep({ setup, onDone }: { setup: MfaSetup; onDone: () => void }) {
  const [code, setCode] = useState("");
  const { busy, err, submit } = useSubmit(async () => {
    const ok = await adminMfaVerify(setup.factorId, code);
    if (ok && (await adminState()) === "ok") {
      onDone();
      return null;
    }
    setCode("");
    return "รหัสไม่ถูกต้องหรือหมดเวลา ใส่รหัสล่าสุดจากแอปอีกครั้ง";
  });
  return (
    <form onSubmit={(e) => void submit(e)}>
      {setup.enroll && (
        <>
          <p>
            ตั้งค่าครั้งแรก: เปิดแอป Authenticator (เช่น Google Authenticator) แล้วสแกน QR นี้
          </p>
          <img className="admin-qr" src={setup.enroll.qr} alt="QR สำหรับแอป Authenticator" width={200} height={200} />
          <p className="admin-meta">สแกนไม่ได้ ให้พิมพ์รหัสนี้ในแอปแทน (ห้ามส่งให้ใคร)</p>
          <p className="admin-code small admin-secret">{setup.enroll.secret}</p>
        </>
      )}
      <label className="admin-label admin-gap" htmlFor="admin-otp">
        รหัส 6 หลักจากแอป Authenticator
      </label>
      <input
        id="admin-otp"
        className="text-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
      />
      <button type="submit" className="primary-btn admin-make" disabled={busy || code.length !== 6}>
        {busy ? "กำลังตรวจ…" : "ยืนยัน"}
      </button>
      {err && <p className="warn">{err}</p>}
    </form>
  );
}

function LoginForm({
  userLabel,
  login,
}: {
  userLabel: string;
  login: (user: string, pass: string) => Promise<string | null>;
}) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const { busy, err, submit } = useSubmit(() => login(user, pass));
  return (
    <form onSubmit={(e) => void submit(e)}>
      <label className="admin-label" htmlFor="admin-user">
        {userLabel}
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
      <button type="submit" className="primary-btn admin-make" disabled={busy || !user || !pass}>
        {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
      </button>
      {err && <p className="warn">{err}</p>}
    </form>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  return (
    <LoginForm
      userLabel="ชื่อผู้ใช้"
      login={async (user, pass) => {
        const r = await adminLogin(user, pass);
        if (r === "ok") {
          onDone();
          return null;
        }
        return r === "locked" ? "ใส่ผิดหลายครั้ง ระบบล็อกไว้ 15 นาที" : "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง";
      }}
    />
  );
}

/** staging ไม่มี LINE: ใช้บัญชีทดสอบแบบอีเมล */
function StagingForm() {
  return (
    <LoginForm
      userLabel="อีเมลบัญชีทดสอบ"
      login={async (user, pass) => {
        await signInStaging(user, pass);
        return null;
      }}
    />
  );
}
