// จิ๊กซอว์ของวันแบบ SVG (rect + วงกลมเป็นปุ่ม/ช่องต่อ) ขนาด 1×1, 2×2 หรือ 3×3
import type { PuzzleSlot } from '../lib/rules';

const COLORS = ['#7ACDD1', '#F0B323', '#347886', '#DB3E33', '#666333', '#8B572A', '#7ACDD1', '#F0B323', '#347886'];
const EMPTY_FILL = '#FFFFFF';
const EMPTY_STROKE = '#9FB8B8';
const SPARE_FILL = '#DCEBEB';
const REST_FILL = '#F3F9F9';
const REST_STROKE = '#B9CFCF';
const GOLD_FILL = '#F0B323';
const GOLD_STROKE = '#8B572A';
const CELL = 100;

interface Props {
  size: 1 | 2 | 3;
  slots: PuzzleSlot[];
  px?: number;
  label?: string;
}

interface Tab {
  cx: number;
  cy: number;
  owner: number;
}

/** ปุ่มต่อระหว่างชิ้นข้างเคียง: วงกลมที่กลางขอบ สีตามชิ้นเจ้าของ (สลับกันให้ดูเป็นจิ๊กซอว์) */
function tabsFor(size: number): Tab[] {
  const tabs: Tab[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (c < size - 1) tabs.push({ cx: (c + 1) * CELL, cy: r * CELL + CELL / 2, owner: (r + c) % 2 === 0 ? i : i + 1 });
      if (r < size - 1) tabs.push({ cx: c * CELL + CELL / 2, cy: (r + 1) * CELL, owner: (r + c) % 2 === 0 ? i : i + size });
    }
  }
  return tabs;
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

function look(slot: PuzzleSlot, i: number) {
  if (slot === 'done') return { fill: COLORS[i % COLORS.length], stroke: 'none', dash: undefined };
  if (slot === 'gold') return { fill: GOLD_FILL, stroke: GOLD_STROKE, dash: undefined };
  if (slot === 'spare') return { fill: SPARE_FILL, stroke: 'none', dash: undefined };
  if (slot === 'rest') return { fill: REST_FILL, stroke: REST_STROKE, dash: '3 7' };
  return { fill: EMPTY_FILL, stroke: EMPTY_STROKE, dash: '8 6' };
}

export function Jigsaw({ size, slots, px = 132, label }: Props) {
  const done = slots.filter((s) => s === 'done' || s === 'gold').length;
  const total = slots.filter((s) => s !== 'spare' && s !== 'rest').length;
  const gold = slots.some((s) => s === 'gold');
  const span = size * CELL;
  const r = size === 3 ? 12 : 15;
  return (
    <svg
      viewBox={`-4 -4 ${span + 8} ${span + 8}`}
      width={px}
      height={px}
      role="img"
      aria-label={label ?? `จิ๊กซอว์วันนี้ ${done} จาก ${total} ชิ้น${gold ? ' มีชิ้นทอง' : ''}`}
    >
      {slots.map((s, i) => {
        const l = look(s, i);
        return (
          <rect
            key={`r${i}`}
            x={(i % size) * CELL + 2}
            y={Math.floor(i / size) * CELL + 2}
            width={CELL - 4}
            height={CELL - 4}
            rx={size === 3 ? 8 : 10}
            fill={l.fill}
            stroke={l.stroke}
            strokeWidth={3}
            strokeDasharray={l.dash}
          />
        );
      })}
      {tabsFor(size).map((t, j) => {
        const l = look(slots[t.owner], t.owner);
        return (
          <circle
            key={`c${j}`}
            cx={t.cx}
            cy={t.cy}
            r={r}
            fill={l.fill}
            stroke={l.stroke}
            strokeWidth={3}
            strokeDasharray={l.dash ? '6 5' : undefined}
          />
        );
      })}
      {slots.map((s, i) =>
        s === 'gold' ? (
          <path
            key={`s${i}`}
            d={starPath((i % size) * CELL + CELL / 2, Math.floor(i / size) * CELL + CELL / 2, CELL * 0.26)}
            fill="#FFFFFF"
            stroke={GOLD_STROKE}
            strokeWidth={3}
            strokeLinejoin="round"
          />
        ) : null,
      )}
    </svg>
  );
}
