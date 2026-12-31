import { CardIcon } from './CardIcon';
import { useSyncExternalStore } from 'react';
import { playPiece, setSoundOn, soundOn, subscribeSound } from '../lib/sound';

/** เปิด/ปิดเสียงตอนติ๊ก (เก็บในเครื่องนี้) */
export function SoundCard() {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => true);
  return (
    <div className="card sound-card">
      <div>
        <h2 className="card-title"><CardIcon name="sound" />เสียงตอนติ๊ก</h2>
        <p className="sound-hint">{on ? 'มีเสียงเบา ๆ ตอนได้ชิ้นจิ๊กซอว์' : 'ปิดเสียงอยู่'} · ตั้งแยกแต่ละเครื่อง</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="เสียงตอนติ๊ก"
        className="switch"
        onClick={() => {
          const next = !on;
          setSoundOn(next);
          if (next) playPiece();
        }}
      >
        <span className="switch-knob" aria-hidden="true" />
        <span className="switch-text" aria-hidden="true">{on ? 'เปิด' : 'ปิด'}</span>
      </button>
    </div>
  );
}
