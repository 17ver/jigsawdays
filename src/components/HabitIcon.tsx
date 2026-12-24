import { DEFAULT_HABIT_ICON, habitIconLabel, habitIconOf } from '../lib/habitIcons';

// รูป SVG จาก Microsoft Fluent Emoji (Flat, MIT) — ดู src/assets/habit-icons/LICENSE.txt
const files = import.meta.glob<string>('../assets/habit-icons/*.svg', { eager: true, query: '?no-inline', import: 'default' });
const URLS = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/(.+)\.svg$/, '$1'), url]));

export function iconUrl(id: string): string {
  return URLS.get(id) ?? URLS.get(DEFAULT_HABIT_ICON)!;
}

/** ไอคอนของนิสัย (ตกแต่ง ไม่ให้โปรแกรมอ่านหน้าจออ่านซ้ำกับชื่อ ยกเว้นส่ง label) */
export function HabitIcon({
  habit,
  id,
  size = 28,
  className = '',
  label,
}: {
  habit?: { name: string; icon?: string };
  id?: string;
  size?: number;
  className?: string;
  label?: boolean;
}) {
  const iconId = id ?? (habit ? habitIconOf(habit) : DEFAULT_HABIT_ICON);
  return (
    <img
      className={`habit-icon ${className}`.trim()}
      src={iconUrl(iconId)}
      width={size}
      height={size}
      alt={label ? habitIconLabel(iconId) : ''}
      aria-hidden={label ? undefined : true}
      draggable={false}
      decoding="async"
    />
  );
}
