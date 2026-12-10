// จิ๊กซอว์ของวันแบบ SVG: ชิ้นรูปจิ๊กซอว์จริง (ปุ่มยื่น/ช่องเว้า) ขนาด 1×1, 2×2 หรือ 3×3
// ชิ้นที่เพิ่งต่อจะเด้งลงช่อง และเมื่อภาพครบจะมีพลุเล็ก ๆ (ปิดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว)
import { useEffect, useId, useRef, useState } from 'react';
import type { PuzzleSlot } from '../lib/rules';

const COLORS = ['#7ACDD1', '#F0B323', '#DB3E33', '#347886', '#8B572A', '#666333', '#F0B323', '#7ACDD1', '#DB3E33'];
const CELL = 100;
/** ความสูงของปุ่มจิ๊กซอว์ (สัดส่วนของด้าน) */
const TAB = 0.24;

type Pt = [number, number];

/**
 * เส้นขอบหนึ่งด้านจาก a ไป b: sign = 1 ปุ่มยื่นออก, -1 ช่องเว้าเข้า, 0 ขอบตรง
 * n = ทิศ "ออกนอกชิ้น" ของด้านนั้น
 */
function edge(a: Pt, b: Pt, n: Pt, sign: number): string {
  if (sign === 0) return `L${b[0]},${b[1]}`;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const p = (u: number, v: number) => {
    const x = a[0] + (b[0] - a[0]) * u + n[0] * v * L * sign;
    const y = a[1] + (b[1] - a[1]) * u + n[1] * v * L * sign;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const h = TAB;
  return [
    `L${p(0.37, 0)}`,
    `C${p(0.42, 0)} ${p(0.44, h * 0.15)} ${p(0.41, h * 0.32)}`,
    `C${p(0.35, h * 0.7)} ${p(0.4, h)} ${p(0.5, h)}`,
    `C${p(0.6, h)} ${p(0.65, h * 0.7)} ${p(0.59, h * 0.32)}`,
    `C${p(0.56, h * 0.15)} ${p(0.58, 0)} ${p(0.63, 0)}`,
    `L${b[0]},${b[1]}`,
  ].join(' ');
}

/** ทิศปุ่มของขอบระหว่างชิ้น: สลับกันเป็นลายหมากรุก ให้ทุกชิ้นมีทั้งปุ่มและช่อง */
function piecePath(r: number, c: number, rows: number, cols: number): string {
  const x0 = c * CELL;
  const y0 = r * CELL;
  const x1 = x0 + CELL;
  const y1 = y0 + CELL;
  const hSign = (rr: number, cc: number) => ((rr + cc) % 2 === 0 ? 1 : -1); // ขอบขวาของ (rr,cc)
  const vSign = (rr: number, cc: number) => ((rr + cc) % 2 === 0 ? -1 : 1); // ขอบล่างของ (rr,cc)
  const top = r === 0 ? 0 : -vSign(r - 1, c);
  const right = c === cols - 1 ? 0 : hSign(r, c);
  const bottom = r === rows - 1 ? 0 : vSign(r, c);
  const left = c === 0 ? 0 : -hSign(r, c - 1);
  return [
    `M${x0},${y0}`,
    edge([x0, y0], [x1, y0], [0, -1], top),
    edge([x1, y0], [x1, y1], [1, 0], right),
    edge([x1, y1], [x0, y1], [0, 1], bottom),
    edge([x0, y1], [x0, y0], [-1, 0], left),
    'Z',
  ].join(' ');
}

/** ดาว 5 แฉกบนชิ้นทอง */
function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

interface Props {
  /** ภาพสี่เหลี่ยมจัตุรัส size×size (ภาพของวัน) */
  size?: 1 | 2 | 3;
  /** หรือกำหนดแถว/คอลัมน์เอง (ภาพของสัปดาห์ = 1 แถว) */
  rows?: number;
  cols?: number;
  slots: PuzzleSlot[];
  /** ความกว้างเป็น px (ความสูงคิดตามสัดส่วน) */
  px?: number;
  /** สีเดียวทุกชิ้น (ไม่ใส่ = สลับสีตามช่อง) */
  color?: string;
  /** ดาวบนชิ้นทอง: ทุกชิ้น หรือเฉพาะชิ้นสุดท้าย */
  stars?: 'all' | 'last';
  label?: string;
  /** ปิดแอนิเมชัน (เช่น ภาพตัวอย่างเล็ก ๆ) */
  still?: boolean;
}

const CONFETTI = Array.from({ length: 12 }, (_, k) => {
  const a = (k / 12) * Math.PI * 2;
  const d = 70 + (k % 3) * 22;
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, color: COLORS[k % COLORS.length], round: k % 2 === 0 };
});

export function Jigsaw({ size, rows: rowsIn, cols: colsIn, slots, px = 132, label, still, color, stars = 'all' }: Props) {
  const rows = rowsIn ?? size ?? 1;
  const cols = colsIn ?? size ?? 1;
  const uid = useId().replace(/:/g, '');
  const done = slots.filter((s) => s === 'done' || s === 'gold').length;
  const total = slots.filter((s) => s !== 'spare' && s !== 'rest').length;
  const complete = total > 0 && done === total;
  const hasGold = slots.includes('gold');

  // จำสถานะเดิม เพื่อให้เด้งเฉพาะชิ้นที่เพิ่งต่อ (ไม่เด้งตอนเปิดหน้า)
  const prev = useRef<PuzzleSlot[] | null>(null);
  const prevComplete = useRef(complete);
  const popped = slots.map((s, i) => !still && prev.current !== null && prev.current[i] !== s && (s === 'done' || s === 'gold'));
  const [party, setParty] = useState(0);
  useEffect(() => {
    if (!still && prev.current !== null && complete && !prevComplete.current) setParty((n) => n + 1);
    prev.current = slots;
    prevComplete.current = complete;
  });
  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(0), 1400);
    return () => clearTimeout(t);
  }, [party]);

  const spanX = cols * CELL;
  const spanY = rows * CELL;
  const pad = 6;
  const lastGold = slots.lastIndexOf('gold');
  return (
    <svg
      className={`jigsaw${complete ? ' complete' : ''}`}
      viewBox={`${-pad} ${-pad} ${spanX + pad * 2} ${spanY + pad * 2}`}
      width={px}
      height={Math.round((px * (spanY + pad * 2)) / (spanX + pad * 2))}
      role="img"
      aria-label={label ?? `จิ๊กซอว์วันนี้ ${done} จาก ${total} ชิ้น${hasGold ? ' มีชิ้นทอง' : ''}${complete ? ' ครบภาพแล้ว' : ''}`}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={`${uid}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset="0.5" stopColor="#F0B323" />
          <stop offset="1" stopColor="#C98A12" />
        </linearGradient>
      </defs>

      {/* ช่องว่างก่อน แล้วค่อยวางชิ้นที่ต่อแล้วทับ ให้ปุ่มของชิ้นที่ต่อแล้วอยู่ด้านบน */}
      {slots.map((s, i) => {
        if (s === 'done' || s === 'gold') return null;
        const d = piecePath(Math.floor(i / cols), i % cols, rows, cols);
        if (s === 'spare') return <path key={`e${i}`} d={d} fill="#DCEBEB" stroke="#C7DDDD" strokeWidth={2} />;
        if (s === 'rest') return <path key={`e${i}`} d={d} fill="#F3F9F9" stroke="#B9CFCF" strokeWidth={2.5} strokeDasharray="2 7" strokeLinecap="round" />;
        return <path key={`e${i}`} d={d} fill="#FFFFFF" stroke="#9FB8B8" strokeWidth={2.5} strokeDasharray="7 6" />;
      })}
      {slots.map((s, i) => {
        if (s !== 'done' && s !== 'gold') return null;
        const r = Math.floor(i / cols);
        const c = i % cols;
        const d = piecePath(r, c, rows, cols);
        const gold = s === 'gold';
        return (
          <g key={`p${i}-${s}`} className={`jig-piece${popped[i] ? ' pop' : ''}`}>
            <path d={d} fill={gold ? `url(#${uid}-gold)` : (color ?? COLORS[i % COLORS.length])} stroke="#FFFFFF" strokeWidth={3} strokeLinejoin="round" />
            <path d={d} fill={`url(#${uid}-shine)`} stroke="none" />
            {gold && (stars === 'all' || i === lastGold) ? (

              <path
                d={starPath(c * CELL + CELL / 2, r * CELL + CELL / 2, CELL * 0.24)}
                fill="#FFFFFF"
                stroke="#8B572A"
                strokeWidth={3}
                strokeLinejoin="round"
              />
            ) : (
              // ประกายเล็ก ๆ มุมซ้ายบนของชิ้น
              <circle cx={c * CELL + CELL * 0.27} cy={r * CELL + CELL * 0.27} r={CELL * 0.055} fill="#FFFFFF" opacity={0.55} />
            )}
          </g>
        );
      })}

      {complete && <rect className="jig-glow" x={-3} y={-3} width={spanX + 6} height={spanY + 6} rx={14} fill="none" stroke="#F0B323" strokeWidth={4} />}

      {party > 0 && (
        <g key={party} className="jig-confetti" aria-hidden="true">
          {CONFETTI.map((p, k) =>
            p.round ? (
              <circle key={k} cx={spanX / 2} cy={spanY / 2} r={7} fill={p.color} style={{ ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px` }} />
            ) : (
              <rect
                key={k}
                x={spanX / 2 - 6}
                y={spanY / 2 - 3}
                width={12}
                height={6}
                rx={2}
                fill={p.color}
                style={{ ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px` }}
              />
            ),
          )}
        </g>
      )}
    </svg>
  );
}
