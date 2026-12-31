import { CardIcon } from './CardIcon';
import { useState, useSyncExternalStore } from 'react';
import { detectPlatform, installPrompt, isInAppBrowser, isStandalone, type Platform } from '../lib/install';

const TABS: { id: Platform; label: string }[] = [
  { id: 'ios', label: 'iPhone / iPad' },
  { id: 'android', label: 'Android' },
  { id: 'desktop', label: 'คอมพิวเตอร์' },
];

function ShareIcon() {
  // ไอคอนแชร์ของ Safari (สี่เหลี่ยมมีลูกศรชี้ขึ้น)
  return (
    <svg className="install-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function InstallCard() {
  const [tab, setTab] = useState<Platform>(() => detectPlatform());
  const canPrompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.canPrompt);
  const [installed, setInstalled] = useState(isStandalone);
  const inApp = isInAppBrowser();

  async function onInstall() {
    if (await installPrompt.prompt()) setInstalled(true);
  }

  return (
    // ซ่อนรายละเอียดไว้ กดหัวการ์ดแล้วค่อยกางให้อ่าน (หมอนัทขอ 2026-12-17)
    <details className="card fold-card install-card">
      <summary>
        <h2 className="card-title"><CardIcon name="install" />ติดตั้งแอปไว้บนหน้าจอ</h2>
        <span className="fold-hint">{installed ? 'ติดตั้งแล้ว · ดูวิธี' : 'iPhone · Android · คอม — แตะดูวิธี'}</span>
      </summary>
      {installed ? (
        <p className="install-done">✓ คุณเปิดจากแอปที่ติดตั้งแล้ว แตะไอคอน Jigsawdays บนหน้าจอได้เลย</p>
      ) : (
        <p className="lead">
          เปิดได้ทันทีจากไอคอน เหมือนแอปทั่วไป ใช้ได้แม้ไม่มีเน็ต และเบราว์เซอร์มีโอกาสล้างข้อมูลน้อยลง ไม่ต้องโหลดจาก App Store
        </p>
      )}

      {!installed && inApp && (
        <p className="install-warn">
          ตอนนี้เปิดอยู่ในแอป LINE/Facebook ซึ่งติดตั้งไม่ได้ ให้กดเมนู (⋯ หรือ ⋮) แล้วเลือกเปิดใน Safari หรือ Chrome ก่อน
        </p>
      )}

      {!installed && canPrompt && (
        <button type="button" className="primary-btn install-now" onClick={() => void onInstall()}>
          ติดตั้งเลย
        </button>
      )}

      <div className="install-tabs" role="group" aria-label="เลือกเครื่องที่ใช้">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'ios' && (
        <>
          <ol className="install-steps">
            <li>เปิด jigsawdays.com ใน <strong>Safari</strong></li>
            <li>
              แตะปุ่มแชร์ <ShareIcon /> ที่แถบด้านล่าง (ถ้าไม่เห็น แตะ ⋯ ก่อน แล้วแตะ "แชร์")
            </li>
            <li>
              เลื่อนลงแล้วแตะ <strong>"เพิ่มไปยังหน้าจอโฮม"</strong>
            </li>
            <li>
              แตะ <strong>"เพิ่ม"</strong> มุมขวาบน ไอคอน Jigsawdays จะอยู่บนหน้าจอ
            </li>
          </ol>
          <p className="hint">ใน Chrome บน iPhone ก็ทำได้: แตะปุ่มแชร์ที่ช่องที่อยู่ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"</p>
          <p className="install-note">
            บน iPhone แอปที่ติดตั้งจะเก็บข้อมูลแยกจาก Safari ถ้าเคยติ๊กใน Safari มาก่อน ให้กด "แชร์ไฟล์สำรองข้อมูล" ด้านบนไว้ก่อน
            แล้วเปิดแอปจากไอคอนมากู้คืน (ผู้ใช้ Pro ล็อกอิน LINE ในแอปแล้วข้อมูลตามมาเอง)
          </p>
        </>
      )}

      {tab === 'android' && (
        <>
          <ol className="install-steps">
            <li>เปิด jigsawdays.com ใน <strong>Chrome</strong></li>
            <li>แตะ ⋮ มุมขวาบน</li>
            <li>
              แตะ <strong>"เพิ่มลงในหน้าจอหลัก"</strong> หรือ <strong>"ติดตั้งแอป"</strong>
            </li>
            <li>
              แตะ <strong>"ติดตั้ง"</strong> ไอคอน Jigsawdays จะอยู่บนหน้าจอ
            </li>
          </ol>
          <p className="hint">Samsung Internet: แตะ ≡ ด้านล่าง → "เพิ่มหน้าลงใน" → "หน้าจอหลัก"</p>
        </>
      )}

      {tab === 'desktop' && (
        <>
          <ol className="install-steps">
            <li>เปิด jigsawdays.com ใน <strong>Chrome</strong> หรือ <strong>Edge</strong></li>
            <li>คลิกไอคอนติดตั้ง (รูปจอมีลูกศรลง) ท้ายช่องที่อยู่ด้านบน</li>
            <li>
              คลิก <strong>"ติดตั้ง"</strong> แอปจะเปิดเป็นหน้าต่างของตัวเอง และมีไอคอนในเมนู Start / Launchpad
            </li>
          </ol>
          <p className="hint">ถ้าไม่เห็นไอคอน: Chrome กด ⋮ → "แคสต์ บันทึก และแชร์" → "ติดตั้งหน้าเว็บเป็นแอป" · Edge กด ⋯ → "แอป" → "ติดตั้งไซต์นี้เป็นแอป"</p>
          <p className="hint">Safari บน Mac: เมนู "ไฟล์" → "เพิ่มไปยัง Dock"</p>
        </>
      )}
    </details>
  );
}
