// เสียงเบา ๆ ตอนติ๊กได้ชิ้นจิ๊กซอว์ (หมอนัทขอ 2026-12-24) ปิดได้ในหน้า Sync & Share
// สร้างเสียงด้วย Web Audio ในเครื่อง ไม่มีไฟล์เสียง ไม่ต้องโหลดอะไรเพิ่ม
// ตั้งค่าเปิด/ปิดเก็บในเครื่องนี้ (localStorage) ไม่ซิงก์ข้ามเครื่อง
// ไม่มีเสียงตอนกดยกเลิก

const KEY = 'jigsawdays.sound';
const subs = new Set<() => void>();

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
  subs.forEach((f) => f());
}

export function subscribeSound(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    // iPhone: เล่นแบบ ambient = เคารพปุ่มปิดเสียงข้างเครื่อง และไม่หยุดเพลงที่ผู้ใช้ฟังอยู่
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'ambient';
      } catch {
        /* เบราว์เซอร์รุ่นเก่า */
      }
    }
    ctx = new AC();
  }
  // ต้องเรียกจากการแตะของผู้ใช้ (iOS) — ที่นี่ถูกเรียกในตัวจัดการการกดอยู่แล้ว
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** โน้ตสั้น ๆ เสียงใส นุ่ม (sine + ลดเสียงลงเร็ว) */
function note(ac: AudioContext, freq: number, start: number, dur: number, peak: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** ได้ 1 ชิ้น: เสียง "ติ๊ง" เบา ๆ สองโน้ตใกล้กัน */
export function playPiece() {
  if (!soundOn()) return;
  try {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + 0.005;
    note(ac, 880, t, 0.16, 0.06);
    note(ac, 1318.5, t + 0.06, 0.2, 0.045);
  } catch {
    /* เล่นเสียงไม่ได้ ไม่เป็นไร */
  }
}

/** ครบภาพ / ได้ชิ้นทอง: คอร์ดขึ้นสามโน้ต ยังเบาอยู่ */
export function playComplete() {
  if (!soundOn()) return;
  try {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + 0.005;
    note(ac, 659.25, t, 0.3, 0.05);
    note(ac, 880, t + 0.09, 0.3, 0.05);
    note(ac, 1318.5, t + 0.18, 0.45, 0.045);
  } catch {
    /* เล่นเสียงไม่ได้ ไม่เป็นไร */
  }
}
