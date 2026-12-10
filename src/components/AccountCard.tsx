import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useSyncExternalStore } from 'react';
import { db, META } from '../db/db';
import {
  accountStore,
  deleteCloudData,
  redeemCode,
  signInWithLine,
  signOut,
  syncNow,
} from '../sync/controller';
import { LEVEL2_PRICE_THB, LINE_OA_URL, YOUTUBE_JOIN_URL } from '../config';

function fmtDate(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, day)));
}

function daysLeft(until: string): number {
  const [y, m, d] = until.split('-').map(Number);
  const end = Date.UTC(y, m - 1, d);
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  const today = Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate());
  return Math.max(0, Math.round((end - today) / 86_400_000));
}

/** วิธีรับรหัส Jigsaw Pass: โอน 222 บาท/ปี หรือเมมเบอร์ YouTube ใช้ฟรี → ขอรหัสทาง LINE @sappaya */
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
      <p className="get-code-note">ทีมงานจะส่งรหัสให้ทาง LINE กรอกแล้วใช้ได้ 1 ปีนับจากวันที่กรอก หมดแล้วขอรหัสใหม่ได้</p>
      <div className="get-code-btns">
        <a className="line-oa-btn" href={LINE_OA_URL} target="_blank" rel="noopener">
          แอด LINE @sappaya
        </a>
        {YOUTUBE_JOIN_URL && (
          <a className="yt-link-btn" href={YOUTUBE_JOIN_URL} target="_blank" rel="noopener">
            สมัครเมมเบอร์ YouTube
          </a>
        )}
      </div>
    </>
  );
}

function JoinForm() {
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const [committed, setCommitted] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idText = typeof identity?.value === 'string' ? identity.value : 'ดูแลตัวเองทุกวัน';

  async function join() {
    setBusy(true);
    setErr(null);
    try {
      await signInWithLine();
    } catch {
      setErr('เปิดหน้า LINE ไม่สำเร็จ ลองใหม่อีกครั้ง');
      setBusy(false);
    }
  }

  return (
    <>
      <div className="offer-hero">
        <span className="offer-badge">Jigsaw Pass</span>
        <strong className="offer-title">เปิดได้ทุกเครื่อง ข้อมูลอัปเดตเอง</strong>
        <span className="offer-sub">
          {LEVEL2_PRICE_THB} บาท/ปี (ตกวันละราว 60 สตางค์) · เมมเบอร์ YouTube ใช้ฟรี
        </span>
      </div>
      <ul className="offer-perks">
        <li>
          <span className="perk-icon" aria-hidden="true">📱</span>
          <span>
            <strong>ข้อมูลตามไปทุกเครื่อง</strong>
            <span>มือถือ แท็บเล็ต คอม เปลี่ยนเครื่องก็ต่อจิ๊กซอว์ต่อได้ทันที</span>
          </span>
        </li>
        <li>
          <span className="perk-icon" aria-hidden="true">☁️</span>
          <span>
            <strong>ไม่ต้องคอยสำรองไฟล์เอง</strong>
            <span>ติ๊กแล้วซิงก์ให้อัตโนมัติ ใช้ต่อยาว ๆ ได้อย่างสบายใจ</span>
          </span>
        </li>
        <li>
          <span className="perk-icon" aria-hidden="true">🧩</span>
          <span>
            <strong>
              ชาเลนจ์กลุ่มกับคอมมูนิตี้ <em className="soon">เร็ว ๆ นี้</em>
            </strong>
            <span>ต่อภาพใหญ่ร่วมกันทั้งกลุ่ม เห็นแค่ตัวเลขรวม ไม่มีใครเห็นนิสัยของคุณ</span>
          </span>
        </li>
      </ul>
      <h3 className="offer-join-title">รับรหัส Jigsaw Pass</h3>
      <GetCodeSteps />
      <p className="privacy-note">
        🔒 นิสัย บันทึก และไดอารี่ของคุณเป็นของคุณคนเดียว สมาชิกคนอื่นมองไม่เห็นแน่นอน
        ระบบให้แต่ละบัญชีเปิดได้เฉพาะข้อมูลของตัวเอง ชาเลนจ์กลุ่มจะแสดงแค่ตัวเลขรวมของกลุ่ม
      </p>
      <h3 className="offer-join-title">เข้าร่วมด้วย LINE แล้วกรอกรหัส</h3>
      <div className="pledge">
        <span className="identity-label">ฉันคือคนที่</span>
        <strong>{idText}</strong>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={committed} onChange={(e) => setCommitted(e.target.checked)} />
        <span>ฉันตั้งใจจะเป็นคนแบบนี้ และจะต่อจิ๊กซอว์ทุกวัน</span>
      </label>
      <label className="check-row">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          ฉันยินยอมให้จัดเก็บข้อมูลนิสัยและไดอารี่ของฉัน (ซึ่งอาจเป็นข้อมูลด้านสุขภาพ) ไว้บนคลาวด์อย่างปลอดภัย เพื่อใช้ซิงก์ข้อมูลระหว่างอุปกรณ์และร่วมกิจกรรมของชุมชน ตาม{' '}
          <a href="./privacy.html" target="_blank" rel="noopener">
            นโยบายความเป็นส่วนตัว
          </a>{' '}
          และขอถอนความยินยอมได้ทุกเมื่อ
        </span>
      </label>
      <button type="button" className="primary-btn" disabled={!committed || !consent || busy} onClick={join}>
        เข้าร่วมสัปปายะ Space ด้วย LINE
      </button>
      {err && <p className="msg msg-err">{err}</p>}
      <p className="offer-free">ไม่มี Pass ก็ใช้ฟรีครบทุกอย่างในเครื่องนี้ ไม่ต้องสมัครก็ได้</p>
    </>
  );
}

function CodeForm() {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const until = await redeemCode(code);
      setMsg(
        until
          ? { kind: 'ok', text: `เปิด Jigsaw Pass แล้ว ใช้ได้ถึง ${fmtDate(until)}` }
          : { kind: 'err', text: 'รหัสไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดอายุ ลองตรวจอีกครั้ง หรือทักทีมงานที่ LINE @sappaya' },
      );
    } catch {
      setMsg({ kind: 'err', text: 'ตรวจรหัสไม่สำเร็จ ลองใหม่อีกครั้ง' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="code-form">
      <label htmlFor="member-code">รหัส Jigsaw Pass (ได้จาก LINE @sappaya)</label>
      <div className="code-row">
        <input
          id="member-code"
          className="text-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
        />
        <button type="submit" className="secondary-btn" disabled={!code.trim() || busy}>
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

  if (!s.enabled || !s.ready) return null;

  return (
    <div className="card">
      <h2 className="card-title">สัปปายะ Space</h2>
      {!s.session && <JoinForm />}
      {s.session && (
        <>
          <p className="facts-line">
            เข้าร่วมแล้วในชื่อ <strong>{s.displayName ?? 'LINE'}</strong>
          </p>
          {s.isMember && s.memberUntil && (
            <div className={`level2-left${daysLeft(s.memberUntil) <= 30 ? ' soon-end' : ''}`}>
              <strong>Jigsaw Pass · เหลืออีก {daysLeft(s.memberUntil)} วัน</strong>
              <span>ใช้ได้ถึง {fmtDate(s.memberUntil)}</span>
              {daysLeft(s.memberUntil) <= 30 && (
                <span>
                  ใกล้หมดแล้ว ขอรหัสใหม่ทาง{' '}
                  <a href={LINE_OA_URL} target="_blank" rel="noopener">
                    LINE @sappaya
                  </a>{' '}
                  แล้วกรอกด้านล่าง วันที่เหลือจะต่อให้ ไม่หาย
                </span>
              )}
            </div>
          )}
          {s.isMember && s.memberUntil && daysLeft(s.memberUntil) <= 30 && <CodeForm />}
          <p className="privacy-note">🔒 ข้อมูลของคุณเห็นได้เฉพาะคุณ สมาชิกคนอื่นมองไม่เห็น</p>
          {!s.isMember && (
            <>
              <p>
                {s.memberUntil ? 'Jigsaw Pass หมดอายุแล้ว ขอรหัสใหม่ได้เลย' : 'อีกขั้นเดียว'} กรอกรหัส Jigsaw Pass เพื่อเปิดการซิงก์
              </p>
              <CodeForm />
              <GetCodeSteps />
            </>
          )}
          {s.isMember && (
            <div className="sync-row">
              <span className={`chip chip-${s.phase === 'error' ? 'skipped' : 'done'}`}>
                {s.phase === 'syncing'
                  ? 'กำลังซิงก์…'
                  : s.phase === 'offline'
                    ? 'ออฟไลน์ จะซิงก์เมื่อมีเน็ต'
                    : s.phase === 'error'
                      ? 'ซิงก์ไม่สำเร็จ'
                      : pending
                        ? `รอส่ง ${pending} รายการ`
                        : 'ซิงก์ครบแล้ว'}
              </span>
              <button type="button" className="secondary-btn" onClick={() => void syncNow()}>
                ซิงก์ตอนนี้
              </button>
            </div>
          )}
          <div className="account-actions">
            <button type="button" className="link-btn" onClick={() => void signOut()}>
              ออกจากระบบ (ล้างข้อมูลในเครื่องนี้)
            </button>
            {!confirmDelete ? (
              <button type="button" className="link-btn danger" onClick={() => setConfirmDelete(true)}>
                ลบข้อมูลของฉันบนคลาวด์
              </button>
            ) : (
              <div className="confirm" role="alertdialog" aria-labelledby="del-title">
                <strong id="del-title">ลบข้อมูลทั้งหมดของคุณบนคลาวด์?</strong>
                <p className="warn">ลบแล้วกู้คืนไม่ได้ ข้อมูลในเครื่องนี้ยังอยู่</p>
                <div className="confirm-actions">
                  <button type="button" className="secondary-btn" onClick={() => setConfirmDelete(false)}>
                    ยกเลิก
                  </button>
                  <button type="button" className="danger-btn" onClick={() => void deleteCloudData()}>
                    ลบเลย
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
