import { useEffect, useState, useSyncExternalStore } from 'react';
import { appUpdate } from '../lib/appUpdate';

/**
 * แถบแจ้งว่ามีแอปรุ่นใหม่ + ปุ่ม "อัปเดต" ให้กดเองเมื่อสะดวก (หมอนัทขอ 2026-12-24)
 * หน้าตาแบบจิ๊กซอว์ (หมอนัทเลือกแบบ B): ชิ้นฟ้า 2 ชิ้นรอ ชิ้นทองเด้งลงต่อเป็นชิ้นที่ 3
 * ไม่บังหน้าจอ ไม่รีโหลดเอง; มีข้อความที่ยังไม่บันทึก → บอกให้บันทึกก่อน
 */
const TITLE = 'แอปมีรุ่นใหม่';
// หมอนัทเลือก 2026-12-24; ตัดบรรทัดได้แค่หลัง "อัปเดตแล้ว" ไม่ให้คำท้ายตกบรรทัดเดี่ยว
const BODY = (
  <>
    <span className="nowrap">อัปเดตแล้ว</span>
    <wbr />
    <span className="nowrap">ข้อมูลเดิมยังอยู่ครบ</span>
  </>
);

/** ชิ้นจิ๊กซอว์ 1 ชิ้น (ปุ่มยื่นบน/ขวา ช่องเว้าซ้าย) */
function PuzzlePiece({ size = 22, fill = '#F0B323', stroke = '#C98A12' }: { size?: number; fill?: string; stroke?: string }) {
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
  const warning = warn && unsaved;
  return (
    <div className="update-banner" role="status">
      <span className={`update-icon${arrived ? ' in' : ''}`} aria-hidden="true">
        <span className="update-row">
          <PuzzlePiece fill="#7ACDD1" stroke="#4FA8AD" />
          <PuzzlePiece fill="#7ACDD1" stroke="#4FA8AD" />
          <span className="update-slot"><PuzzlePiece /></span>
        </span>
      </span>
      <div className="update-text">
        <strong>{TITLE}</strong>
        <span className="update-body">{warning ? 'บันทึกที่พิมพ์ไว้ก่อน แล้วค่อยอัปเดต' : BODY}</span>
      </div>
      <button
        type="button"
        className="update-now"
        disabled={busy}
        onClick={() => {
          if (appUpdate.hasUnsaved() && !warn) {
            setWarn(true);
            return;
          }
          setBusy(true);
          appUpdate.apply();
        }}
      >
        {busy ? 'กำลังอัปเดต…' : warning ? 'อัปเดตเลย' : 'อัปเดต'}
      </button>
      <button type="button" className="update-later" aria-label="ไว้ทีหลัง" onClick={() => setLater(true)}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
