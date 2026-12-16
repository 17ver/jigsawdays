// หน้าต่างยืนยันเด้งกลางจอ ก่อนลบ/ล้างข้อมูล (หมอนัทขอ 2026-12-16)
// ใช้ <dialog> ของเบราว์เซอร์: จับโฟกัสไว้ในหน้าต่าง กด Esc หรือแตะพื้นหลังเพื่อยกเลิก
import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, children, confirmLabel, busyLabel, busy, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      cancelRef.current?.focus(); // โฟกัสที่ "ยกเลิก" กันกดยืนยันพลาด
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      {open && (
        <div className="confirm-dialog-body">
          <span className="confirm-dialog-icon" aria-hidden="true">
            !
          </span>
          <h2 id="confirm-dialog-title">{title}</h2>
          {children}
          <div className="confirm-dialog-actions">
            <button ref={cancelRef} type="button" className="secondary-btn" onClick={onCancel} disabled={busy}>
              ยกเลิก
            </button>
            <button type="button" className="danger-btn busy-btn" aria-busy={busy} onClick={onConfirm} disabled={busy}>
              {busy && <span className="spinner" aria-hidden="true" />}
              {busy && busyLabel ? busyLabel : confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
