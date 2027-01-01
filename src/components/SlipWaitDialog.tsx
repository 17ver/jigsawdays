// หน้าต่างรอตรวจสลิป + บอกผลเมื่อตรวจเสร็จ (หมอนัทขอ 2027-01-01)
// อยู่ระดับแอป: ปิดหน้าต่างแล้วไปหน้าอื่น หรือปิดแอปแล้วเปิดใหม่ ก็ยังรู้ผล
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cloudEnabled, LINE_OA_URL } from '../config';
import { fmtDate } from '../lib/adminFormat';
import { isSlipDown, slipMessage } from '../lib/slipMessage';
import { minutesLeft, slipWaitStore, waitProgress, type SlipWait } from '../lib/slipWait';

const POLL_MS = 20_000;

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function SlipTimeLeft({ wait }: { wait: SlipWait }) {
  const m = minutesLeft(wait, useNow(10_000));
  return <>{m > 0 ? `อีกประมาณ ${m} นาที` : 'ใกล้เสร็จแล้ว บางครั้งธนาคารใช้เวลานานกว่าปกติ'}</>;
}

function Ring({ wait }: { wait: SlipWait }) {
  const now = useNow(1000);
  const m = minutesLeft(wait, now);
  return (
    <div className="slip-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" />
        <circle className="slip-ring-fill" cx="60" cy="60" r="52" pathLength={100} strokeDasharray={`${waitProgress(wait, now) * 100} 100`} />
      </svg>
      <div className="slip-ring-text">
        {m > 0 ? (
          <>
            <small>อีกประมาณ</small>
            <strong>{m}</strong>
            <small>นาที</small>
          </>
        ) : (
          <strong className="slip-ring-soon">ใกล้เสร็จแล้ว</strong>
        )}
      </div>
    </div>
  );
}

export function SlipWaitDialog() {
  const { wait, result, open } = useSyncExternalStore(slipWaitStore.subscribe, slipWaitStore.get);
  const ref = useRef<HTMLDialogElement>(null);
  const polling = !!wait && !result && cloudEnabled();

  // ถามสถานะเป็นระยะเฉพาะตอนมีสลิปรอตรวจ
  useEffect(() => {
    if (!polling) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    let check = () => {};
    void import('../sync/controller').then(({ accountStore, mySlipStatus }) => {
      if (!alive) return;
      let busy = false;
      let user: string | undefined;
      check = () => {
        const w = slipWaitStore.get().wait;
        if (!w || !user || busy || document.visibilityState === 'hidden') return;
        if (w.user !== user) return slipWaitStore.clear(); // คนละบัญชีกับที่ส่งสลิป
        busy = true;
        void mySlipStatus()
          .then((st) => {
            if (!alive || !st || accountStore.get().session?.user.id !== w.user) return;
            if (st.status === 'waiting') slipWaitStore.waiting(w.user, st.created_at, st.retry_at);
            else if (st.status === 'done' && st.member_until) slipWaitStore.finish({ ok: true, until: st.member_until });
            else slipWaitStore.finish({ ok: false, reason: st.reason ?? 'unavailable' });
          })
          .catch(() => {})
          .finally(() => {
            busy = false;
          });
      };
      // ถามทันทีที่รู้ว่าใครเข้าสู่ระบบอยู่ (ตอนเปิดแอปใหม่)
      const onAccount = () => {
        const id = accountStore.get().session?.user.id;
        if (id === user) return;
        user = id;
        check();
      };
      onAccount();
      unsub = accountStore.subscribe(onAccount);
    });
    const tick = () => check();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      alive = false;
      unsub?.();
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [polling]);

  const shown = open && !!(wait || result);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (shown && !d.open) d.showModal();
    else if (!shown && d.open) d.close();
  }, [shown]);

  const close = slipWaitStore.close;
  return (
    <dialog ref={ref} className="confirm-dialog slip-dialog" aria-labelledby="slip-dialog-title" onClose={() => slipWaitStore.get().open && close()}>
      {shown && result?.ok && (
        <div className="confirm-dialog-body">
          <span className="confirm-dialog-icon slip-ok-icon" aria-hidden="true">✓</span>
          <h2 id="slip-dialog-title">Jigsawdays Pro พร้อมใช้แล้ว!</h2>
          <p>ตรวจสลิปผ่านแล้ว ใช้ได้ถึง {fmtDate(result.until)}</p>
          <button type="button" className="primary-btn" onClick={close}>เริ่มใช้เลย</button>
        </div>
      )}
      {shown && result && !result.ok && (
        <div className="confirm-dialog-body">
          <span className="confirm-dialog-icon" aria-hidden="true">!</span>
          <h2 id="slip-dialog-title">ยังเปิด Pro ให้ไม่ได้</h2>
          <p>
            {isSlipDown(result.reason)
              ? 'ระบบตรวจสลิปขัดข้อง ส่งสลิปให้ทีมงานทาง LINE ได้เลย'
              : slipMessage(result.reason)}
          </p>
          <p>ถ้าโอนแล้ว ไม่ต้องโอนซ้ำ</p>
          <a className="line-oa-btn" href={LINE_OA_URL} target="_blank" rel="noopener">ทัก LINE @sappaya</a>
          <button type="button" className="link-btn" onClick={close}>ปิด</button>
        </div>
      )}
      {shown && wait && !result && (
        <div className="confirm-dialog-body">
          <h2 id="slip-dialog-title">ได้รับสลิปแล้ว</h2>
          <p>ธนาคารนี้ใช้เวลายืนยันสักครู่</p>
          <Ring wait={wait} />
          <ol className="slip-steps">
            <li className="is-done">ได้รับสลิป</li>
            <li className="is-now" aria-current="step">รอธนาคารยืนยัน</li>
            <li>Pro เปิดให้อัตโนมัติ</li>
          </ol>
          <p className="slip-no-repeat">ไม่ต้องโอนซ้ำ และไม่ต้องส่งสลิปซ้ำ</p>
          <p>
            ระหว่างนี้ใช้แอปต่อ หรือปิดแอปไว้ก่อนได้
            <br />
            ตรวจเสร็จแล้ว ผลจะแสดงในแอปให้ทราบ
          </p>
          <button type="button" className="primary-btn" onClick={close}>เข้าใจแล้ว</button>
        </div>
      )}
    </dialog>
  );
}
