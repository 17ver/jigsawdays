// นิสัยเกินจำนวนที่ตั้งได้ (เช่น รวมข้อมูลสองเครื่องตอนเข้าสู่ระบบ) → ให้เลือกข้อที่ใช้ต่อ
// ข้อที่ไม่ได้เลือกพักไว้ในหน้า "นิสัย" ไม่ลบ ประวัติการติ๊กยังอยู่ กลับมาใช้ได้ (หมอนัท 2026-12-24)
import { useEffect, useRef, useState } from 'react';
import { cloudEnabled } from '../config';
import { isWeekly, type HabitLimits } from '../lib/rules';
import type { Habit } from '../lib/types';
import { HabitIcon } from './HabitIcon';

/** ข้อที่เลือกไว้ตั้งต้น: แต่ละกลุ่มเอาข้อแรก ๆ ตามลำดับเท่าที่ตั้งได้ */
function initialKeep(habits: Habit[], limits: HabitLimits) {
  const sorted = [...habits].sort((a, b) => a.order - b.order);
  const daily = sorted.filter((h) => !isWeekly(h)).slice(0, limits.daily);
  const weekly = sorted.filter((h) => isWeekly(h)).slice(0, limits.weekly);
  return new Set([...daily, ...weekly].map((h) => h.id));
}

export function KeepHabitsPicker({
  open,
  habits,
  limits,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  /** นิสัยที่ใช้อยู่ทั้งหมด (ไม่รวมข้อที่พักไว้แล้ว) */
  habits: Habit[];
  limits: HabitLimits;
  onConfirm: (keepIds: string[]) => void;
  /** ไม่ส่ง = ต้องเลือก (ตอนรวมข้อมูล) */
  onCancel?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [keep, setKeep] = useState<Set<string>>(() => initialKeep(habits, limits));

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setKeep(initialKeep(habits, limits));
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
    // เปิดใหม่แต่ละครั้งเริ่มจากข้อแรก ๆ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const sorted = [...habits].sort((a, b) => a.order - b.order);
  const groups = [
    { weekly: false, title: 'นิสัยทุกวัน', list: sorted.filter((h) => !isWeekly(h)), max: limits.daily },
    { weekly: true, title: 'นิสัยรายสัปดาห์', list: sorted.filter((h) => isWeekly(h)), max: limits.weekly },
  ].filter((g) => g.list.length > g.max);
  const countIn = (list: Habit[]) => list.filter((h) => keep.has(h.id)).length;
  const ok = groups.every((g) => countIn(g.list) === g.max);
  // กลุ่มที่ไม่เกิน ใช้ต่อทุกข้อ
  const keepIds = () => {
    const over = new Set(groups.flatMap((g) => g.list.map((h) => h.id)));
    return habits.filter((h) => !over.has(h.id) || keep.has(h.id)).map((h) => h.id);
  };
  const toPause = habits.length - keepIds().length;

  const toggle = (h: Habit, max: number, list: Habit[]) => {
    const next = new Set(keep);
    if (next.has(h.id)) next.delete(h.id);
    else if (countIn(list) < max) next.add(h.id);
    setKeep(next);
  };

  return (
    <dialog
      ref={ref}
      className="confirm-dialog keep-dialog"
      aria-labelledby="keep-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel?.();
      }}
    >
      {open && (
        <div className="confirm-dialog-body">
          <h2 id="keep-dialog-title">เลือกนิสัยที่จะใช้ต่อ</h2>
          <p>
            ตอนนี้มีนิสัยเกินจำนวนที่ตั้งได้ ข้อที่ไม่ได้เลือกจะพักไว้ในหน้า “นิสัย” ไม่ลบ ประวัติการติ๊กยังอยู่
            กลับมาใช้ได้ทุกเมื่อ
          </p>
          {groups.map((g) => (
            <fieldset key={String(g.weekly)} className={`keep-group${g.weekly ? ' keep-group-weekly' : ''}`}>
              <legend>
                {g.title} เลือก {countIn(g.list)} / {g.max} ข้อ
              </legend>
              <ul>
                {g.list.map((h) => {
                  const on = keep.has(h.id);
                  const full = !on && countIn(g.list) >= g.max;
                  return (
                    <li key={h.id}>
                      <label className={`keep-item${on ? ' on' : ''}${full ? ' full' : ''}`}>
                        <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(h, g.max, g.list)} />
                        <HabitIcon habit={h} size={24} />
                        <span>{h.name}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}
          <div className={onCancel ? 'confirm-dialog-actions' : 'keep-actions'}>
            {onCancel && (
              <button type="button" className="secondary-btn" onClick={onCancel}>
                ยังไม่เลือก
              </button>
            )}
            <button type="button" className="primary-btn" disabled={!ok} onClick={() => onConfirm(keepIds())}>
              {ok ? `ใช้ข้อที่เลือก · พักไว้ ${toPause} ข้อ` : 'เลือกให้ครบก่อน'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** หน้าต่างที่ขึ้นตอนรวมข้อมูลแล้วเกิน (รอคำตอบจากตัวควบคุมการซิงก์) */
export function KeepHabitsAsk() {
  const [ask, setAsk] = useState<{ habits: Habit[]; limits: HabitLimits } | null>(null);
  const answer = useRef<((ids: string[]) => void) | null>(null);

  useEffect(() => {
    if (!cloudEnabled()) return;
    let unsub: (() => void) | undefined;
    let alive = true;
    void import('../sync/controller').then(({ accountStore, answerKeep }) => {
      if (!alive) return;
      answer.current = answerKeep;
      const read = () => setAsk(accountStore.get().keepAsk);
      read();
      unsub = accountStore.subscribe(read);
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  if (!ask) return null;
  return <KeepHabitsPicker open habits={ask.habits} limits={ask.limits} onConfirm={(ids) => answer.current?.(ids)} />;
}
