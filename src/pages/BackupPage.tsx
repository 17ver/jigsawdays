import { useLiveQuery } from 'dexie-react-hooks';
import { reloadLatestApp } from '../lib/reloadApp';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { db, META } from '../db/db';
import { makeBackupFile, markBackedUp, readAllData, restoreBackup, shareOrDownload } from '../db/backup';
import { BackupError, parseBackup, type BackupFile } from '../lib/backup';
import { cloudEnabled } from '../config';

const AccountCard = lazy(() => import('../components/AccountCard').then((m) => ({ default: m.AccountCard })));

type Msg = { kind: 'ok' | 'err'; text: string } | null;

function fmtDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(d);
}

export function BackupPage({ onBack }: { onBack: () => void }) {
  // เตรียมข้อมูลไว้ล่วงหน้า เพื่อให้กดแชร์แล้วเรียก navigator.share ได้ทันที (iOS ต้องการ user gesture)
  const data = useLiveQuery(() => readAllData(), []);
  const lastBackup = useLiveQuery(() => db.meta.get(META.lastBackupAt), []);
  const persisted = useLiveQuery(() => db.meta.get(META.persisted), []);
  const file = useMemo(() => (data ? makeBackupFile(data) : null), [data]);

  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onShare() {
    if (!file) return;
    setMsg(null);
    const outcome = await shareOrDownload(file);
    if (outcome === 'cancelled') return;
    await markBackedUp();
    setMsg({
      kind: 'ok',
      text:
        outcome === 'shared'
          ? 'ส่งไฟล์สำรองแล้ว เก็บไฟล์นี้ไว้ให้ดี ใช้กู้คืนเมื่อเปลี่ยนเครื่อง'
          : `ดาวน์โหลดไฟล์ ${file.name} แล้ว เก็บไฟล์นี้ไว้ให้ดี`,
    });
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setMsg(null);
    try {
      setPending(parseBackup(await f.text()));
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof BackupError ? err.message : 'อ่านไฟล์ไม่สำเร็จ' });
    }
  }

  async function onConfirmRestore() {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending);
      setMsg({ kind: 'ok', text: 'กู้คืนข้อมูลเรียบร้อย' });
      setPending(null);
    } catch {
      setMsg({ kind: 'err', text: 'กู้คืนไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ ลองใหม่อีกครั้ง' });
    } finally {
      setBusy(false);
    }
  }

  const lastAt = typeof lastBackup?.value === 'string' ? lastBackup.value : null;

  return (
    <main className="page">
      <header className="page-head sub-head">
        <button type="button" className="back-btn" onClick={onBack}>
          ‹ กลับ
        </button>
        <div>
          <h1>Sync &amp; Share</h1>
          <p className="page-date">ซิงก์ข้ามเครื่อง และแชร์ไฟล์สำรองข้อมูล</p>
        </div>
      </header>

      <div className="card">
        <h2 className="card-title">สำรองและกู้คืนข้อมูล</h2>
        <p className="lead">
          ข้อมูลของคุณเก็บอยู่ในเครื่องนี้เท่านั้น ไม่ได้ส่งขึ้นเซิร์ฟเวอร์ใด ๆ
          ถ้าจะเปลี่ยนเครื่องหรือกลัวข้อมูลหาย ให้แชร์ไฟล์สำรองไปเก็บไว้ เช่น ส่งเข้า LINE ของตัวเอง อีเมล หรือบันทึกลง iCloud/Files
        </p>
        <ul className="facts">
          <li>สำรองล่าสุด: {lastAt ? fmtDateTime(lastAt) : 'ยังไม่เคย'}</li>
          {data && (
            <li>
              ในเครื่องนี้มี {data.habits.length} นิสัย, {data.logs.length} บันทึกการทำ, {data.diaries.length} ไดอารี่
            </li>
          )}
          {persisted?.value === true && <li>เบราว์เซอร์อนุญาตให้เก็บข้อมูลแบบถาวรแล้ว</li>}
        </ul>
        <button type="button" className="primary-btn" onClick={onShare} disabled={!file}>
          แชร์ไฟล์สำรองข้อมูล
        </button>
        <p className="hint">ถ้าเบราว์เซอร์แชร์ไฟล์ไม่ได้ ระบบจะดาวน์โหลดไฟล์ .json ให้แทน</p>

        <div className="backup-divider" role="presentation" />
        <h3 className="backup-sub">กู้คืนจากไฟล์สำรอง</h3>
        <p className="backup-restore-text">เลือกไฟล์ jigsawdays-backup-….json ที่เคยเก็บไว้ (เปิดจาก LINE/อีเมลแล้วบันทึกลง Files ก่อน)</p>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={onPickFile}
          tabIndex={-1}
          aria-hidden="true"
        />
        <button type="button" className="secondary-btn backup-pick" onClick={() => inputRef.current?.click()}>
          เลือกไฟล์สำรอง
        </button>

        {pending && (
          <div className="confirm" role="alertdialog" aria-labelledby="restore-title">
            <strong id="restore-title">กู้คืนข้อมูลจากไฟล์นี้?</strong>
            <p>
              ไฟล์สำรองเมื่อ {pending.exportedAt ? fmtDateTime(pending.exportedAt) : '-'} มี {pending.data.habits.length} นิสัย,{' '}
              {pending.data.logs.length} บันทึกการทำ, {pending.data.diaries.length} ไดอารี่
            </p>
            <p className="warn">ข้อมูลที่อยู่ในเครื่องนี้ตอนนี้จะถูกแทนที่ทั้งหมด</p>
            <div className="confirm-actions">
              <button type="button" className="secondary-btn" onClick={() => setPending(null)} disabled={busy}>
                ยกเลิก
              </button>
              <button type="button" className="danger-btn" onClick={onConfirmRestore} disabled={busy}>
                กู้คืนเลย
              </button>
            </div>
          </div>
        )}
      </div>

      {cloudEnabled() && (
        <Suspense fallback={null}>
          <AccountCard />
        </Suspense>
      )}

      <div className="card">
        <h2 className="card-title">อัปเดตแอป</h2>
        <p>ถ้าหน้าจอดูไม่เหมือนรุ่นล่าสุด กดปุ่มนี้เพื่อล้างไฟล์แอปเก่าแล้วโหลดใหม่ ข้อมูลนิสัย บันทึก และไดอารี่ในเครื่องยังอยู่ครบ</p>
        <button
          type="button"
          className="secondary-btn reload-btn"
          aria-busy={reloading}
          disabled={reloading}
          onClick={() => {
            setReloading(true);
            void reloadLatestApp();
          }}
        >
          {reloading && <span className="spinner" aria-hidden="true" />}
          {reloading ? 'กำลังโหลดรุ่นล่าสุด…' : 'โหลดแอปรุ่นล่าสุด'}
        </button>
      </div>

      {msg && (
        <p className={`msg msg-${msg.kind}`} role="status">
          {msg.text}
        </p>
      )}
    </main>
  );
}
