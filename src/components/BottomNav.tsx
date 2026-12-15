export type Tab = 'today' | 'habits' | 'diary' | 'review';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'วันนี้', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'habits', label: 'นิสัย', icon: 'M12 4v16M4 12h16' },
  { id: 'diary', label: 'ไดอารี่', icon: 'M6 4h12v16H6zM9 9h6M9 13h6' },
  { id: 'review', label: 'ทบทวน', icon: 'M5 19V11M12 19V5M19 19v-6' },
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="เมนูหลัก">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`nav-btn${tab === t.id ? ' active' : ''}`}
          aria-current={tab === t.id ? 'page' : undefined}
          onClick={() => onChange(t.id)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d={t.icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
