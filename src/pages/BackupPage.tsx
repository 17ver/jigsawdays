import { CardIcon } from '../components/CardIcon';
import { useLiveQuery } from 'dexie-react-hooks';
import { reloadLatestApp } from '../lib/reloadApp';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { db, META } from '../db/db';
import { makeBackupFile, markBackedUp, readAllData, restoreBackup, shareOrDownload, wipeLocalData } from '../db/backup';
import { BackupError, parseBackup, type BackupFile } from '../lib/backup';
import { cloudEnabled, IS_STAGING_BUILD } from '../config';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ContactFooter } from '../components/ContactFooter';
import { DeleteScope } from '../components/DeleteScope';
import { InstallCard } from '../components/InstallCard';
import { SoundCard } from '../components/SoundCard';
import { usePro } from '../sync/usePro';

const AccountCard = lazy(() => import('../components/AccountCard').then((m) => ({ default: m.AccountCard })));
const DeleteAllCard = lazy(() => import('../components/AccountCard').then((m) => ({ default: m.DeleteAllCard })));
const PaidHelpCard = lazy(() => import('../components/AccountCard').then((m) => ({ default: m.PaidHelpCard })));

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
  // ลบข้อมูลทั้งหมดในเครื่อง (ไม่บังคับ ผู้ใช้กดเองเท่านั้น หมอนัท 2026-12-17)
  const isPro = usePro() !== null;
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeSignedIn, setWipeSignedIn] = useState(false);
  const [wiping, setWiping] = useState(false);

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

  async function openWipe() {
    setMsg(null);
    let signedIn = false;
    if (cloudEnabled()) {
      try {
        const m = await import('../sync/controller');
        signedIn = !!m.accountStore.get().session;
      } catch {
        /* โหลดระบบบัญชีไม่ได้ = ถือว่าไม่ได้ล็อกอิน */
      }
    }
    setWipeSignedIn(signedIn);
    setWipeOpen(true);
  }

  async function onConfirmWipe() {
    setWiping(true);
    try {
      // ล็อกอินอยู่ → ออกจากระบบก่อน ข้อมูลบนคลาวด์ไม่ถูกลบ และการลบในเครื่องจะไม่ถูกส่งขึ้นคลาวด์
      if (cloudEnabled()) {
        const m = await import('../sync/controller');
        await m.signOutBeforeLocalWipe();
      }
      await wipeLocalData();
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('jigsawdays.')) localStorage.removeItem(k);
      } catch {
        /* ไม่มี localStorage ก็ไม่เป็นไร */
      }
      setWipeOpen(false);
      setMsg({ kind: 'ok', text: 'ลบข้อมูลทั้งหมดในเครื่องนี้แล้ว เริ่มตั้งนิสัยใหม่ได้ที่แท็บ นิสัย' });
    } catch {
      setMsg({ kind: 'err', text: 'ลบไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ ลองใหม่อีกครั้ง' });
    } finally {
      setWiping(false);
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

      {/* พับไว้ เห็นแค่หัวการ์ด กดแล้วค่อยกาง (หมอนัทขอ 2026-12-17) */}
      <details className="card fold-card">
        <summary>
          <h2 className="card-title"><CardIcon name="backup" />สำรองและกู้คืนข้อมูล</h2>
          <span className="fold-hint">สำรองล่าสุด: {lastAt ? fmtDateTime(lastAt) : 'ยังไม่เคย'} · แตะเพื่อเปิด</span>
        </summary>
        <p className="lead">
          ข้อมูลของคุณเก็บอยู่ในเครื่องนี้เท่านั้น ไม่ได้ส่งขึ้นเซิร์ฟเวอร์ใด ๆ
          ถ้าจะเปลี่ยนเครื่องหรือกลัวข้อมูลหาย ให้แชร์ไฟล์สำรองไปเก็บไว้ เช่น ส่งเข้า LINE ของตัวเอง อีเมล หรือบันทึกลง iCloud/Files
        </p>
        <ul className="facts">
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
      </details>

      {/* อยู่นอก <details> เพราะหน้าต่างในการ์ดที่พับอยู่อาจไม่แสดง */}
      <ConfirmDialog
        open={!!pending}
        title="กู้คืนข้อมูลจากไฟล์นี้?"
        confirmLabel="กู้คืนเลย"
        busyLabel="กำลังกู้คืน…"
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => void onConfirmRestore()}
      >
        {pending && (
          <>
          <p>
            ไฟล์สำรองเมื่อ {pending.exportedAt ? fmtDateTime(pending.exportedAt) : '-'} มี {pending.data.habits.length} นิสัย,{' '}
            {pending.data.logs.length} บันทึกการทำ, {pending.data.diaries.length} ไดอารี่
          </p>
          <p className="warn">ข้อมูลที่อยู่ในเครื่องนี้ตอนนี้จะถูกแทนที่ทั้งหมด</p>
          </>
        )}
      </ConfirmDialog>

      {cloudEnabled() && (
        <Suspense fallback={null}>
          <AccountCard />
          <PaidHelpCard />
        </Suspense>
      )}

      <SoundCard />

      <InstallCard />

      {/* ซ่อนรายละเอียดไว้ กดแล้วค่อยกาง (หมอนัทขอ 2026-12-17) */}
      <details className="card fold-card">
        <summary>
          <h2 className="card-title"><CardIcon name="deviceDelete" />ลบเฉพาะในเครื่องนี้</h2>
          <span className="fold-hint">{isPro ? 'ข้อมูลบนคลาวด์และเครื่องอื่นยังอยู่' : 'สำหรับเริ่มใหม่ หรือให้คนอื่นใช้เครื่องต่อ'}</span>
        </summary>
        <p>
          ลบนิสัย บันทึกการทำ และไดอารี่ทั้งหมดในเครื่องนี้ ควรแชร์ไฟล์สำรองเก็บไว้ก่อน ระบบจะถามยืนยันก่อนลบ
        </p>
        {isPro && (
          <>
            <DeleteScope cloudToo={false} />
            <p>เข้าสู่ระบบด้วย LINE บัญชีเดิม ก็ได้ข้อมูลคืน</p>
          </>
        )}
        <button type="button" className="danger-outline-btn" onClick={() => void openWipe()}>
          ลบข้อมูลทั้งหมดในเครื่อง
        </button>
      </details>

      {cloudEnabled() && (
        <Suspense fallback={null}>
          <DeleteAllCard />
        </Suspense>
      )}

      <ConfirmDialog
        open={wipeOpen}
        title="ลบข้อมูลทั้งหมดในเครื่องนี้?"
        confirmLabel="ลบทั้งหมด"
        busyLabel="กำลังลบ…"
        busy={wiping}
        onCancel={() => setWipeOpen(false)}
        onConfirm={() => void onConfirmWipe()}
      >
        {data && (
          <p>
            จะลบ {data.habits.length} นิสัย, {data.logs.length} บันทึกการทำ, {data.diaries.length} ไดอารี่
            และข้อความตัวตน ออกจากเครื่องนี้
          </p>
        )}
        <p className="warn">ลบแล้วกู้คืนไม่ได้ ถ้าไม่มีไฟล์สำรอง</p>
        <div className="wipe-backup">
          <p>แนะนำ: แชร์ไฟล์สำรองเก็บไว้ก่อน เผื่ออยากได้ข้อมูลคืน</p>
          <button type="button" className="secondary-btn" onClick={() => void onShare()} disabled={!file || wiping}>
            แชร์ไฟล์สำรองก่อน
          </button>
          <p className="hint">สำรองล่าสุด: {lastAt ? fmtDateTime(lastAt) : 'ยังไม่เคย'}</p>
        </div>
        {wipeSignedIn && (
          <p>
            คุณล็อกอิน LINE อยู่ ระบบจะออกจากระบบให้ด้วย ข้อมูลบนคลาวด์ไม่ถูกลบ ล็อกอินบัญชีเดิมอีกครั้งก็ดึงกลับมาได้
            (ถ้าจะลบบนคลาวด์ด้วย ใช้ปุ่ม "ลบข้อมูลของฉันทั้งหมด (คลาวด์ + เครื่องนี้)")
          </p>
        )}
      </ConfirmDialog>

      {/* หน้าคำถามที่พบบ่อย เป็นไฟล์ static public/faq.html (หมอนัทขอ 2026-12-17) */}
      {!IS_STAGING_BUILD && <a className="card faq-link" href="./faq.html" target="_blank" rel="noopener">
        <span>
          <span className="card-title"><CardIcon name="faq" />คำถามที่พบบ่อย (FAQ)</span>
          <span className="fold-hint">ติ๊กย้อนหลัง · ย้ายเครื่อง · สมัคร Pro · ส่งสลิป</span>
        </span>
        <span className="faq-arrow" aria-hidden="true">›</span>
      </a>}

      {/* อัปเดตแอปอยู่ล่างสุด (หมอนัทขอ 2026-12-17) */}
      <div className="card">
        <h2 className="card-title"><CardIcon name="update" />อัปเดตแอป</h2>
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
      <ContactFooter />
    </main>
  );
}
