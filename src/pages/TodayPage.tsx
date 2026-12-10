import { useLiveQuery } from 'dexie-react-hooks';
import { db, META, pressHabit } from '../db/db';
import { Jigsaw } from '../components/Jigsaw';
import { formatThaiDate } from '../lib/dates';
import { dayStatus, getLog, habitsAtRiskOfMissingTwice, indexLogs, totalPieces } from '../lib/rules';
import type { DayStatus, Habit, HabitLog } from '../lib/types';
import { useToday } from '../useToday';

const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'ทำแล้ว',
  skipped: 'ข้าม',
  'before-start': 'ยังไม่เริ่ม',
  'not-yet': 'ยังไม่ได้ทำ',
};

const BACKUP_REMIND_DAYS = 7;

function Banner({ habits, logs, today }: { habits: Habit[]; logs: HabitLog[]; today: string }) {
  const index = indexLogs(logs);
  const active = habits.filter((h) => h.startDate <= today);
  const done = active.filter((h) => dayStatus(h, today, today, getLog(index, h.id, today)) === 'done');
  const atRisk = habitsAtRiskOfMissingTwice(active, logs, today);

  let title: string;
  let body: string;
  if (atRisk.length > 0) {
    const h = atRisk[0];
    title = 'พลาดไปวันเดียว ไม่เป็นไร';
    body = `แค่อย่าพลาดซ้ำสองวัน ลอง “${h.name}” แบบ 2 นาที: ${h.miniVersion}`;
  } else if (active.length > 0 && done.length === active.length) {
    title = 'ภาพวันนี้ครบแล้ว';
    body = 'ทุกชิ้นต่อกันสมบูรณ์ พรุ่งนี้มาต่อภาพใหม่กัน';
  } else if (done.length === 0) {
    const h = active[0];
    title = 'เริ่มเล็ก ๆ ก็พอ';
    body = h ? `ลองแบบ 2 นาทีก่อน: ${h.miniVersion}` : 'เพิ่มนิสัยแรกของคุณที่แท็บ “นิสัย”';
  } else {
    title = 'กำลังไปได้ดี';
    body = `อีก ${active.length - done.length} ชิ้นจะครบภาพวันนี้`;
  }
  return (
    <div className="banner" role="status">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

function HabitRow({ habit, log, today }: { habit: Habit; log: HabitLog | undefined; today: string }) {
  const status = dayStatus(habit, today, today, log);
  const isFull = log?.kind === 'full';
  const isShort = log?.kind === 'short';
  const disabled = status === 'before-start';
  return (
    <li className={`habit-row status-${status}`}>
      <button
        type="button"
        className={`check-btn${isFull || isShort ? ' checked' : ''}`}
        aria-pressed={isFull}
        aria-label={isFull ? `ยกเลิก ${habit.name}` : `ทำ ${habit.name} แบบเต็ม`}
        disabled={disabled}
        onClick={() => pressHabit(habit.id, today, 'full')}
      >
        {isFull ? (
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : isShort ? (
          <span className="short-mark" aria-hidden="true">2′</span>
        ) : null}
      </button>
      <div className="habit-body">
        <div className="habit-name">{habit.name}</div>
        {habit.cue && <div className="habit-cue">{habit.cue}</div>}
        <div className="habit-actions">
          <button
            type="button"
            className={`mini-btn${isShort ? ' on' : ''}`}
            aria-pressed={isShort}
            disabled={disabled}
            onClick={() => pressHabit(habit.id, today, 'short')}
          >
            {isShort ? 'ทำแบบ 2 นาทีแล้ว · กดเพื่อยกเลิก' : `ทำแบบ 2 นาที: ${habit.miniVersion}`}
          </button>
          <span className={`chip chip-${status}`}>{STATUS_LABEL[status]}</span>
        </div>
      </div>
    </li>
  );
}

export function TodayPage({ onOpenBackup }: { onOpenBackup: () => void }) {
  const today = useToday();
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const logs = useLiveQuery(() => db.logs.toArray(), []);
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const lastBackup = useLiveQuery(() => db.meta.get(META.lastBackupAt), []);

  if (!habits || !logs) return null;

  const index = indexLogs(logs);
  const puzzleHabits = habits.slice(0, 4);
  const filled = [0, 1, 2, 3].map((i) => {
    const h = puzzleHabits[i];
    return !!h && dayStatus(h, today, today, getLog(index, h.id, today)) === 'done';
  });
  const total = totalPieces(logs);

  const lastBackupAt = typeof lastBackup?.value === 'string' ? new Date(lastBackup.value) : null;
  const daysSinceBackup = lastBackupAt ? (Date.now() - lastBackupAt.getTime()) / 86_400_000 : Infinity;
  const remindBackup = total > 0 && daysSinceBackup > BACKUP_REMIND_DAYS;

  return (
    <section>
      <div className="brand-row">
        <h2 className="brand">
          <img src="./logo-horizontal.png" alt="Jigsawdays" width="153" height="32" />
          <span className="by-line">by Sappaya</span>
        </h2>
        <button
          type="button"
          className="sync-btn"
          aria-label="Sync & Share: ซิงก์ข้ามเครื่องและแชร์ไฟล์สำรอง"
          onClick={onOpenBackup}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Sync &amp; Share</span>
        </button>
      </div>
      <header className="page-head">
        <div>
          <p className="page-date">{formatThaiDate(today)}</p>
          <h1>วันนี้</h1>
        </div>
        <div className="head-right">
          <span className="total-count">ทำแล้ว {total} ครั้ง</span>
        </div>
      </header>

      <div className="identity-card">
        <div className="identity-text">
          <span className="identity-label">ฉันคือคนที่</span>
          <strong>{typeof identity?.value === 'string' ? identity.value : 'ตั้งตัวตนของคุณ'}</strong>
          <span className="identity-sub">ต่อได้ {filled.filter(Boolean).length} จาก 4 ชิ้นวันนี้</span>
        </div>
        <Jigsaw filled={filled} />
      </div>

      <Banner habits={habits} logs={logs} today={today} />

      {remindBackup && (
        <button type="button" className="backup-remind" onClick={onOpenBackup}>
          {lastBackupAt ? 'ไม่ได้สำรองข้อมูลมาเกิน 7 วัน' : 'ยังไม่เคยสำรองข้อมูล'} — แตะเพื่อเก็บไฟล์สำรองไว้กันข้อมูลหาย
        </button>
      )}

      <h2 className="section-title">นิสัยของวันนี้</h2>
      <ul className="habit-list">
        {habits.map((h) => (
          <HabitRow key={h.id} habit={h} log={getLog(index, h.id, today)} today={today} />
        ))}
      </ul>
    </section>
  );
}
