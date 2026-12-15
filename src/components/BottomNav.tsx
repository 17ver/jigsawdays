export type Tab = 'today' | 'habits' | 'diary' | 'review';

type TabDef = { id: Tab; label: string; icon: string };

const TODAY: TabDef = { id: 'today', label: 'วันนี้', icon: 'M4 6h16M4 12h16M4 18h10' };
// วันนี้อยู่ตรงกลางเสมอ (หมอนัทขอ 2026-12-15): ซ้าย นิสัย / ขวา ไดอารี่ + ทบทวน
const LEFT: TabDef[] = [{ id: 'habits', label: 'นิสัย', icon: 'M12 4v16M4 12h16' }];
const RIGHT: TabDef[] = [
  { id: 'diary', label: 'ไดอารี่', icon: 'M6 4h12v16H6zM9 9h6M9 13h6' },
  { id: 'review', label: 'ทบทวน', icon: 'M5 19V11M12 19V5M19 19v-6' },
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const button = (t: TabDef, extra = '') => (
    <button
      key={t.id}
      type="button"
      className={`nav-btn${extra}${tab === t.id ? ' active' : ''}`}
      aria-current={tab === t.id ? 'page' : undefined}
      onClick={() => onChange(t.id)}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d={t.icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{t.label}</span>
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label="เมนูหลัก">
      <div className="nav-side">{LEFT.map((t) => button(t))}</div>
      {button(TODAY, ' nav-today')}
      <div className="nav-side">{RIGHT.map((t) => button(t))}</div>
    </nav>
  );
}
