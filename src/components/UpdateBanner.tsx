import { useEffect, useState, useSyncExternalStore } from 'react';
import { appUpdate } from '../lib/appUpdate';
import { Jigsaw } from './Jigsaw';
import type { PuzzleSlot } from '../lib/rules';

/**
 * แถบแจ้งว่ามีแอปรุ่นใหม่ + ปุ่ม "อัปเดต" ให้กดเองเมื่อสะดวก (หมอนัทขอ 2026-12-24)
 * หน้าตาแบบจิ๊กซอว์ (หมอนัทขอ): ชิ้นทองชิ้นสุดท้ายเด้งลงช่อง = ชิ้นใหม่ของแอปมาแล้ว
 * ไม่บังหน้าจอ ไม่รีโหลดเอง; มีข้อความที่ยังไม่บันทึก → บอกให้บันทึกก่อน
 */
export function UpdateBanner() {
  const ready = useSyncExternalStore(appUpdate.subscribe, appUpdate.get);
  const unsaved = useSyncExternalStore(appUpdate.subscribe, appUpdate.hasUnsaved);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState(false);
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setArrived(true), 450);
    return () => clearTimeout(t);
  }, [ready]);
  if (!ready || later) return null;
  const slots: PuzzleSlot[] = ['done', 'done', 'done', arrived ? 'gold' : 'todo'];
  const warning = warn && unsaved;
  return (
    <div className="update-banner" role="status">
      <span className="update-puzzle" aria-hidden="true">
        <Jigsaw layout={[2, 2]} slots={slots} px={46} stars="last" label="" />
      </span>
      <div className="update-text">
        <strong>ชิ้นใหม่ของแอปมาแล้ว</strong>
        <span>{warning ? 'บันทึกที่พิมพ์ไว้ก่อน แล้วค่อยอัปเดต' : 'กดอัปเดตเพื่อต่อชิ้นนี้ ข้อมูลของคุณไม่หาย'}</span>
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
