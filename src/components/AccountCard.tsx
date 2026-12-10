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
import { YOUTUBE_JOIN_URL } from '../config';

function fmtDate(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, day)));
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
        <span className="offer-badge">สำหรับเมมเบอร์ YouTube สัปปายะ</span>
        <strong className="offer-title">ต่อจิ๊กซอว์ไปด้วยกัน ไม่ต้องเดินคนเดียว</strong>
        <span className="offer-sub">นิสัยดีอยู่ได้นานกว่า เมื่อมีเพื่อนที่ตั้งใจแบบเดียวกัน</span>
      </div>
      <ul className="offer-perks">
        <li>
          <span className="perk-icon" aria-hidden="true">📱</span>
          <span>
            <strong>ข้อมูลตามไปทุกเครื่อง</strong>
            <span>มือถือ แท็บเล็ต คอม เปลี่ยนเครื่องก็ไม่หาย ไม่ต้องคอยสำรองไฟล์เอง</span>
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
        <li>
          <span className="perk-icon" aria-hidden="true">💛</span>
          <span>
            <strong>ได้สนับสนุนช่องสัปปายะ</strong>
            <span>ให้มีคลิปความรู้สุขภาพดี ๆ ต่อไป</span>
          </span>
        </li>
      </ul>
      <ol className="offer-steps">
        <li>สมัครเมมเบอร์ช่อง YouTube Nosickhandup</li>
        <li>เข้าร่วมด้วย LINE ด้านล่าง</li>
        <li>กรอกรหัสเมมเบอร์จากโพสต์เฉพาะเมมเบอร์</li>
      </ol>
      {YOUTUBE_JOIN_URL && (
        <a className="yt-join-btn" href={YOUTUBE_JOIN_URL} target="_blank" rel="noopener">
          สมัครเมมเบอร์ YouTube
        </a>
      )}
      <p className="privacy-note">
        🔒 นิสัย บันทึก และไดอารี่ของคุณเป็นของคุณคนเดียว สมาชิกคนอื่นมองไม่เห็นแน่นอน
        ระบบให้แต่ละบัญชีเปิดได้เฉพาะข้อมูลของตัวเอง ชาเลนจ์กลุ่มจะแสดงแค่ตัวเลขรวมของกลุ่ม
      </p>
      <h3 className="offer-join-title">เป็นเมมเบอร์แล้ว? เข้าร่วมเลย</h3>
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
      <p className="offer-free">ยังไม่สมัครก็ได้ ใช้แอปในเครื่องนี้ได้ฟรีครบทุกอย่างเหมือนเดิม</p>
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
          ? { kind: 'ok', text: `ยินดีต้อนรับเมมเบอร์ ใช้ได้ถึง ${fmtDate(until)}` }
          : { kind: 'err', text: 'รหัสไม่ถูกต้องหรือหมดอายุแล้ว ดูรหัสล่าสุดในโพสต์เมมเบอร์ YouTube' },
      );
    } catch {
      setMsg({ kind: 'err', text: 'ตรวจรหัสไม่สำเร็จ ลองใหม่อีกครั้ง' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="code-form">
      <label htmlFor="member-code">รหัสเมมเบอร์ (ดูในโพสต์เฉพาะเมมเบอร์ YouTube)</label>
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
            {s.isMember && s.memberUntil && <> · เมมเบอร์ถึง {fmtDate(s.memberUntil)}</>}
          </p>
          <p className="privacy-note">🔒 ข้อมูลของคุณเห็นได้เฉพาะคุณ สมาชิกคนอื่นมองไม่เห็น</p>
          {!s.isMember && (
            <>
              <p>{s.memberUntil ? 'สิทธิ์เมมเบอร์หมดอายุแล้ว' : 'อีกขั้นเดียว'} กรอกรหัสเมมเบอร์เพื่อเปิดการซิงก์</p>
              <CodeForm />
              {YOUTUBE_JOIN_URL && (
                <a className="yt-join-btn" href={YOUTUBE_JOIN_URL} target="_blank" rel="noopener">
                  ยังไม่เป็นเมมเบอร์? สมัครเมมเบอร์ YouTube
                </a>
              )}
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
