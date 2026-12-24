import { MAX_HABITS, MAX_WEEKLY_HABITS } from '../lib/rules';
// ล็อกอินกลับ แล้วในเครื่องมีข้อมูลที่ไม่ได้มาจากบัญชีนี้ → ถามก่อนรวมกับคลาวด์ (หมอนัทขอ 2026-12-16)
import { useEffect, useRef, useState } from 'react';
import { cloudEnabled } from '../config';
import type { LocalSummary, MergeChoice } from '../sync/engine';

export function MergeDialog() {
  const [ask, setAsk] = useState<LocalSummary | null>(null);
  const answer = useRef<((c: MergeChoice) => void) | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const cloudRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!cloudEnabled()) return;
    let unsub: (() => void) | undefined;
    let alive = true;
    void import('../sync/controller').then(({ accountStore, answerMerge }) => {
      if (!alive) return;
      answer.current = answerMerge;
      const read = () => setAsk(accountStore.get().mergeAsk);
      read();
      unsub = accountStore.subscribe(read);
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ask && !d.open) {
      d.showModal();
      cloudRef.current?.focus();
    } else if (!ask && d.open) {
      d.close();
    }
  }, [ask]);

  const choose = (c: MergeChoice) => answer.current?.(c);

  const parts = ask
    ? [
        `นิสัย ${ask.habits} อัน`,
        ask.days > 0 ? `ติ๊กไว้ ${ask.days} วัน` : null,
        ask.diaries > 0 ? `ไดอารี่ ${ask.diaries} วัน` : null,
        ask.identity ? 'ตัวตนที่ตั้งไว้' : null,
      ].filter(Boolean)
    : [];

  return (
    <dialog
      ref={ref}
      className="confirm-dialog merge-dialog"
      aria-labelledby="merge-dialog-title"
      onCancel={(e) => {
        e.preventDefault(); // ต้องเลือกจากปุ่ม
      }}
    >
      {ask && (
        <div className="confirm-dialog-body">
          <span className="confirm-dialog-icon merge-icon" aria-hidden="true">
            ?
          </span>
          <h2 id="merge-dialog-title">ในเครื่องนี้มีข้อมูลอื่นอยู่</h2>
          <p>
            ในเครื่องนี้มี {parts.join(' · ')} ที่ยังไม่ได้อยู่ในบัญชีของคุณ
            ส่วนบนคลาวด์ก็มีข้อมูลของคุณอยู่แล้ว จะทำอย่างไรดี?
          </p>
          <p className="merge-dialog-note">
            ถ้ารวม นิสัยชื่อเดียวกันจะรวมเป็นอันเดียวให้เอง นิสัยทุกข้อยังอยู่ครบ ถ้ารวมแล้วเกิน (ทุกวัน {MAX_HABITS} /
            รายสัปดาห์ {MAX_WEEKLY_HABITS} ข้อ) จะเพิ่มข้อใหม่ไม่ได้ และภาพวันนี้ใช้แค่ {MAX_HABITS} ข้อแรก
          </p>
          <div className="merge-dialog-actions">
            <button ref={cloudRef} type="button" className="primary-btn merge-cloud-btn" onClick={() => choose('cloud')}>
              ใช้ข้อมูลบนคลาวด์ (แนะนำ)
              <small>ข้อมูลในเครื่องนี้จะถูกแทนที่</small>
            </button>
            <button type="button" className="secondary-btn" onClick={() => choose('merge')}>
              รวมเข้าด้วยกัน
              <small>ส่งข้อมูลในเครื่องนี้ขึ้นไปรวมในบัญชี</small>
            </button>
            <button type="button" className="link-btn" onClick={() => choose('cancel')}>
              ยกเลิก (ออกจากระบบ ไม่แตะข้อมูล)
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
