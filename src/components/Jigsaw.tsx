// จิ๊กซอว์ 2×2 แบบ SVG (rect + วงกลมเป็นปุ่ม/ช่องต่อ)
const COLORS = ['#7ACDD1', '#F0B323', '#347886', '#DB3E33'];
const EMPTY_FILL = '#FFFFFF';
const EMPTY_STROKE = '#9FB8B8';

interface Props {
  filled: boolean[]; // ยาว 4
  size?: number;
  label?: string;
}

// ตำแหน่งชิ้น และ "ปุ่ม" ที่ยื่นออกไปทับชิ้นข้าง ๆ (วงกลมเป็นของชิ้นเจ้าของ)
const PIECES = [
  { x: 0, y: 0, tabs: [[100, 50], [50, 100]] },
  { x: 100, y: 0, tabs: [[150, 100]] },
  { x: 0, y: 100, tabs: [[100, 150]] },
  { x: 100, y: 100, tabs: [] as number[][] },
];

export function Jigsaw({ filled, size = 132, label }: Props) {
  const count = filled.filter(Boolean).length;
  return (
    <svg
      viewBox="-4 -4 208 208"
      width={size}
      height={size}
      role="img"
      aria-label={label ?? `จิ๊กซอว์วันนี้ ${count} จาก 4 ชิ้น`}
    >
      {PIECES.map((p, i) => (
        <rect
          key={`r${i}`}
          x={p.x + 2}
          y={p.y + 2}
          width={96}
          height={96}
          rx={10}
          fill={filled[i] ? COLORS[i] : EMPTY_FILL}
          stroke={filled[i] ? 'none' : EMPTY_STROKE}
          strokeWidth={3}
          strokeDasharray={filled[i] ? undefined : '8 6'}
        />
      ))}
      {PIECES.flatMap((p, i) =>
        p.tabs.map(([cx, cy], j) => (
          <circle
            key={`c${i}-${j}`}
            cx={cx}
            cy={cy}
            r={15}
            fill={filled[i] ? COLORS[i] : EMPTY_FILL}
            stroke={filled[i] ? 'none' : EMPTY_STROKE}
            strokeWidth={3}
            strokeDasharray={filled[i] ? undefined : '6 5'}
          />
        )),
      )}
    </svg>
  );
}
