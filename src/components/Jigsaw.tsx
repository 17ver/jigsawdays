// จิ๊กซอว์แบบ SVG: ชิ้นรูปจิ๊กซอว์จริง (ปุ่มยื่น/ช่องเว้า) จัดเป็นแถวตาม layout ภาพสมบูรณ์ทุกจำนวนชิ้น
// ชิ้นที่เพิ่งต่อจะเด้งลงช่อง และเมื่อภาพครบจะมีพลุเล็ก ๆ (ปิดเองเมื่อเครื่องตั้งลดการเคลื่อนไหว)
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PuzzleSlot } from '../lib/rules';

const COLORS = ['#7ACDD1', '#F0B323', '#DB3E33', '#347886', '#8B572A', '#666333', '#F0B323', '#7ACDD1', '#DB3E33'];
const CELL = 100;
/** ความสูงของปุ่มจิ๊กซอว์ (สัดส่วนของด้าน) */
const TAB = 0.24;

type Pt = [number, number];

/**
 * เส้นขอบหนึ่งด้านจาก a ไป b: sign = 1 ปุ่มยื่นออก, -1 ช่องเว้าเข้า, 0 ขอบตรง
 * n = ทิศ "ออกนอกชิ้น" ของด้านนั้น; ปุ่มมีขนาดคงที่ (อิง CELL) อยู่กลางด้าน
 * ด้านที่สั้นเกินไป (< 0.6 ช่อง) เป็นขอบตรง
 */
function edge(a: Pt, b: Pt, n: Pt, sign: number): string {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (sign === 0 || L < CELL * 0.6) return `L${b[0]},${b[1]}`;
  const d: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const p = (u: number, v: number) => {
    const x = m[0] + d[0] * (u - 0.5) * CELL + n[0] * v * CELL * sign;
    const y = m[1] + d[1] * (u - 0.5) * CELL + n[1] * v * CELL * sign;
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

interface Piece {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  d: string;
}

/**
 * สร้างชิ้นจิ๊กซอว์จากรูปภาพ (จำนวนชิ้นในแต่ละแถว) — แถวที่ชิ้นน้อยกว่า ชิ้นจะกว้างขึ้นให้เต็มแถว
 * ปุ่ม/ช่องสลับกันเป็นลายหมากรุก ให้ชิ้นข้างเคียงต่อกันพอดี
 */
function buildPieces(layout: number[]): { pieces: Piece[]; width: number; height: number } {
  const width = Math.max(...layout) * CELL;
  const height = layout.length * CELL;
  const cuts = layout.map((n) => Array.from({ length: n + 1 }, (_, k) => (k * width) / n));
  // ขอบแนวนอนระหว่างแถว r กับ r+1: แบ่งเป็นช่วงตามรอยตัดของทั้งสองแถว
  const seams = layout.slice(0, -1).map((_, r) => {
    const xs = [...new Set([...cuts[r], ...cuts[r + 1]].map((x) => Math.round(x * 100) / 100))].sort((p, q) => p - q);
    // s = 1: ปุ่มยื่นลงไปในแถวล่าง
    return xs.slice(0, -1).map((x, k) => ({ a: x, b: xs[k + 1], s: (r + k) % 2 === 0 ? 1 : -1 }));
  });
  const hSign = (r: number, c: number) => ((r + c) % 2 === 0 ? 1 : -1); // ขอบขวาของชิ้น: 1 = ปุ่มยื่นไปทางขวา
  const pieces: Piece[] = [];
  layout.forEach((n, r) => {
    for (let c = 0; c < n; c++) {
      const x0 = cuts[r][c];
      const x1 = cuts[r][c + 1];
      const y0 = r * CELL;
      const y1 = y0 + CELL;
      const inside = (g: { a: number; b: number }) => g.a >= x0 - 0.01 && g.b <= x1 + 0.01;
      const parts = [`M${x0},${y0}`];
      if (r === 0) parts.push(`L${x1},${y0}`);
      else for (const g of seams[r - 1].filter(inside)) parts.push(edge([g.a, y0], [g.b, y0], [0, -1], -g.s));
      parts.push(edge([x1, y0], [x1, y1], [1, 0], c === n - 1 ? 0 : hSign(r, c)));
      if (r === layout.length - 1) parts.push(`L${x0},${y1}`);
      else for (const g of seams[r].filter(inside).reverse()) parts.push(edge([g.b, y1], [g.a, y1], [0, 1], g.s));
      parts.push(edge([x0, y1], [x0, y0], [-1, 0], c === 0 ? 0 : -hSign(r, c - 1)));
      parts.push('Z');
      pieces.push({ x0, x1, y0, y1, d: parts.join(' ') });
    }
  });
  return { pieces, width, height };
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
  /** จำนวนชิ้นในแต่ละแถว เช่น [2, 3] (ภาพของวัน: puzzleLayout, ภาพของสัปดาห์: [เป้า]) */
  layout: number[];
  slots: PuzzleSlot[];
  /** ด้านที่ยาวที่สุดของภาพเป็น px (อีกด้านคิดตามสัดส่วน) */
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

export function Jigsaw({ layout, slots, px = 132, label, still, color, stars = 'all' }: Props) {
  const { pieces, width: spanX, height: spanY } = useMemo(() => buildPieces(layout), [layout.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const pad = 6;
  const vbW = spanX + pad * 2;
  const vbH = spanY + pad * 2;
  const scale = px / Math.max(vbW, vbH);
  const lastGold = slots.lastIndexOf('gold');
  return (
    <svg
      className={`jigsaw${complete ? ' complete' : ''}`}
      viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
      width={Math.round(vbW * scale)}
      height={Math.round(vbH * scale)}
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
        const d = pieces[i]?.d;
        if (!d) return null;
        if (s === 'spare') return <path key={`e${i}`} d={d} fill="#DCEBEB" stroke="#C7DDDD" strokeWidth={2} />;
        if (s === 'rest') return <path key={`e${i}`} d={d} fill="#F3F9F9" stroke="#B9CFCF" strokeWidth={2.5} strokeDasharray="2 7" strokeLinecap="round" />;
        return <path key={`e${i}`} d={d} fill="#FFFFFF" stroke="#9FB8B8" strokeWidth={2.5} strokeDasharray="7 6" />;
      })}
      {slots.map((s, i) => {
        if (s !== 'done' && s !== 'gold') return null;
        const pc = pieces[i];
        if (!pc) return null;
        const d = pc.d;
        const cx = (pc.x0 + pc.x1) / 2;
        const cy = (pc.y0 + pc.y1) / 2;
        const gold = s === 'gold';
        return (
          <g key={`p${i}-${s}`} className={`jig-piece${popped[i] ? ' pop' : ''}`}>
            <path d={d} fill={gold ? `url(#${uid}-gold)` : (color ?? COLORS[i % COLORS.length])} stroke="#FFFFFF" strokeWidth={3} strokeLinejoin="round" />
            <path d={d} fill={`url(#${uid}-shine)`} stroke="none" />
            {gold && (stars === 'all' || i === lastGold) ? (

              <path
                d={starPath(cx, cy, CELL * 0.24)}
                fill="#FFFFFF"
                stroke="#8B572A"
                strokeWidth={3}
                strokeLinejoin="round"
              />
            ) : (
              // ประกายเล็ก ๆ มุมซ้ายบนของชิ้น
              <circle cx={pc.x0 + CELL * 0.27} cy={pc.y0 + CELL * 0.27} r={CELL * 0.055} fill="#FFFFFF" opacity={0.55} />
            )}
          </g>
        );
      })}

      {complete && !still && <rect className="jig-glow" x={-3} y={-3} width={spanX + 6} height={spanY + 6} rx={14} fill="none" stroke="#F0B323" strokeWidth={4} />}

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
