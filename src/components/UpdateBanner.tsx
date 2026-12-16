import { useState, useSyncExternalStore } from 'react';
import { appUpdate } from '../lib/appUpdate';

/** แถบเล็กแจ้งว่ามีแอปรุ่นใหม่ กดเมื่อสะดวก (ไม่รีโหลดเองกลางการใช้งาน) */
export function UpdateBanner() {
  const ready = useSyncExternalStore(appUpdate.subscribe, appUpdate.get);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ready || later) return null;
  return (
    <div className="update-banner" role="status">
      <span>มีแอปรุ่นใหม่</span>
      <button type="button" className="update-later" onClick={() => setLater(true)}>
        ไว้ทีหลัง
      </button>
      <button
        type="button"
        className="update-now"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          appUpdate.apply();
        }}
      >
        {busy ? 'กำลังอัปเดต…' : 'อัปเดตเลย'}
      </button>
    </div>
  );
}
