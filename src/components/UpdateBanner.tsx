import { useEffect, useState, useSyncExternalStore } from 'react';
import { appUpdate } from '../lib/appUpdate';

/**
 * แถบแจ้งว่ามีแอปรุ่นใหม่ + ปุ่ม "อัปเดต" ให้กดเองเมื่อสะดวก (หมอนัทขอ 2026-12-24)
 * หน้าตาแบบจิ๊กซอว์ (หมอนัทขอ) ไม่บังหน้าจอ ไม่รีโหลดเอง; มีข้อความที่ยังไม่บันทึก → บอกให้บันทึกก่อน
 */
const VARIANT = (import.meta.env.VITE_UPDATE_VARIANT as 'a' | 'b' | 'c' | undefined) ?? 'a';

/** ชิ้นจิ๊กซอว์ 1 ชิ้น (ปุ่มยื่นบน/ขวา ช่องเว้าซ้าย) */
export function PuzzlePiece({ size = 40, fill = '#F0B323', stroke = '#C98A12' }: { size?: number; fill?: string; stroke?: string }) {
  return (
    <svg width={size} height={size} viewBox="12 10 86 86" aria-hidden="true">
      <path
        d="M20 32 H40 C30 14 70 14 60 32 H80 V51 C98 41 98 79 80 69 V90 H20 V69 C38 79 38 41 20 51 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <path d="M26 39 H36" stroke="#fff" strokeOpacity={0.55} strokeWidth={4} strokeLinecap="round" />
    </svg>
  );
}

const TEXT = {
  a: { title: 'มีชิ้นใหม่มาต่อแล้ว', body: 'รุ่นใหม่พร้อมแล้ว ข้อมูลอยู่ครบ', button: 'อัปเดต' },
  b: { title: 'แอปมีรุ่นใหม่', body: 'ข้อมูลของคุณไม่หาย', button: 'อัปเดต' },
  c: { title: 'อัปเดตแอป', body: 'มีรุ่นใหม่ให้ใช้แล้ว นิสัยและไดอารี่ของคุณอยู่ครบ', button: 'อัปเดตเลย' },
} as const;

export function UpdateBanner() {
  const ready = useSyncExternalStore(appUpdate.subscribe, appUpdate.get);
  const unsaved = useSyncExternalStore(appUpdate.subscribe, appUpdate.hasUnsaved);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState(false);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setArrived(true), 300);
    return () => clearTimeout(t);
  }, [ready]);
  if (!ready || later) return null;
  const t = TEXT[VARIANT];
  const warning = warn && unsaved;
  const body = warning ? 'บันทึกที่พิมพ์ไว้ก่อน แล้วค่อยอัปเดต' : t.body;
  const onUpdate = () => {
    if (appUpdate.hasUnsaved() && !warn) {
      setWarn(true);
      return;
    }
    setBusy(true);
    appUpdate.apply();
  };
  const updateButton = (
    <button type="button" className="update-now" disabled={busy} onClick={onUpdate}>
      {busy ? 'กำลังอัปเดต…' : warning ? 'อัปเดตเลย' : t.button}
    </button>
  );

  if (VARIANT === 'c') {
    return (
      <div className="update-banner update-c" role="status">
        <span className={`update-c-piece${arrived ? ' in' : ''}`} aria-hidden="true">
          <PuzzlePiece size={56} />
        </span>
        <strong>{t.title}</strong>
        <span className="update-body">{body}</span>
        {updateButton}
        <button type="button" className="update-later-text" onClick={() => setLater(true)}>ไว้ทีหลัง</button>
      </div>
    );
  }
  return (
    <div className={`update-banner update-${VARIANT}`} role="status">
      <span className={`update-icon${arrived ? ' in' : ''}`} aria-hidden="true">
        {VARIANT === 'a' ? <PuzzlePiece size={38} /> : (
          <span className="update-row">
            <PuzzlePiece size={22} fill="#7ACDD1" stroke="#4FA8AD" />
            <PuzzlePiece size={22} fill="#7ACDD1" stroke="#4FA8AD" />
            <span className="update-slot"><PuzzlePiece size={22} /></span>
          </span>
        )}
      </span>
      <div className="update-text">
        <strong>{t.title}</strong>
        <span className="update-body">{body}</span>
      </div>
      {updateButton}
      <button type="button" className="update-later" aria-label="ไว้ทีหลัง" onClick={() => setLater(true)}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
