import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { db, META, pressHabit } from '../db/db';
import { Jigsaw } from '../components/Jigsaw';
import { HabitIcon } from '../components/HabitIcon';
import { FeatherMark } from '../components/FeatherMark';
import { tapHaptic } from '../lib/haptics';
import { playComplete, playPiece } from '../lib/sound';
import { addDays, formatShortThaiDate, formatThaiDate, weekStartOf } from '../lib/dates';

const formatShortThai = (d: string) =>
  new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
import {
  activeHabits,
  MAX_HABITS,
  dailyPuzzle,
  dayStatus,
  getLog,
  goldPieces,
  habitsAtRiskOfMissingTwice,
  indexLogs,
  isWeekly,
  totalPieces,
  weeklyHabitsNeedingToday,
  weeklyStrip,
  weekProgress,
  type PuzzleSlot,
  type WeekProgress,
} from '../lib/rules';
import type { DayStatus, Habit, HabitLog } from '../lib/types';
import type { ISODate } from '../lib/dates';
import { useToday } from '../useToday';
import { PRO_LOGIN_KEY, usePro, useSignedOut } from '../sync/usePro';
import { ContactFooter } from '../components/ContactFooter';
import { cloudEnabled, IS_STAGING } from '../config';
import { bannerSituation, companionForDay, companionLineIndex, companionMessage, isCompanionEvening, rewardSituation, type Companion, type CompanionMessage } from '../lib/companions';
import { CompanionArt } from '../components/CompanionArt';
const COMPANION_PREF = 'jigsawdays.companion-visible';
import {
  dismissCount,
  everPro,
  hideLoginReminder,
  hideUntil,
  loginReminderKind,
  markLoginReminderShown,
  rememberedProUntil,
  shownEarlierToday,
} from '../lib/loginReminder';

const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'ทำแล้ว',
  skipped: 'ข้าม',
  'before-start': 'ยังไม่เริ่ม',
  'not-yet': 'ยังไม่ได้ทำ',
  rest: 'วันพัก',
};

const BACKUP_REMIND_DAYS = 7;

/** ": แบบง่าย" ถ้าตั้งไว้ */
const mini = (h: Habit) => (h.miniVersion.trim() ? `: ${h.miniVersion}` : '');

function Banner({
  habits,
  logs,
  today,
  puzzle,
  companion,
  evening,
  diaryWritten,
  onToggleCompanion,
}: {
  habits: Habit[];
  logs: HabitLog[];
  today: string;
  puzzle: ReturnType<typeof dailyPuzzle>;
  companion?: Companion;
  evening: boolean;
  diaryWritten: boolean | undefined;
  onToggleCompanion?: () => void;
}) {
  const index = indexLogs(logs);
  const active = habits.filter((h) => h.startDate <= today);
  const daily = active.filter((h) => !isWeekly(h));
  const ws = weekStartOf(today);
  const goldToday = active.find(
    (h) => isWeekly(h) && getLog(index, h.id, today) && dayStatus(h, today, today, getLog(index, h.id, today)) === 'done' && weekProgress(h, index, ws, today).met,
  );
  const atRisk = habitsAtRiskOfMissingTwice(active, logs, today);
  const weeklyNeed = weeklyHabitsNeedingToday(active, logs, today);

  let title: string;
  let body: string;
  let gold = false;
  if (goldToday) {
    gold = true;
    title = 'ได้ชิ้นทอง!';
    body = `“${goldToday.name}” ครบเป้าสัปดาห์นี้แล้ว ได้ชิ้นทองไป 1 ชิ้น`;
  } else if (atRisk.length > 0) {
    const h = atRisk[0];
    title = 'พลาดไปวันเดียว ไม่เป็นไร';
    body = `แค่อย่าพลาดซ้ำสองวัน ลอง “${h.name}” แบบเบา ๆ${mini(h)}`;
  } else if (weeklyNeed.length > 0) {
    const h = weeklyNeed[0];
    const p = weekProgress(h, index, ws, today);
    title = `อีก ${p.target - p.done} ครั้งจะได้ชิ้นทอง`;
    body = `“${h.name}” วันนี้ทำแบบเบา ๆ ก็นับนะ${mini(h)}`;
  } else if (puzzle.total > 0 && puzzle.done === puzzle.total) {
    title = 'ภาพใหญ่วันนี้ครบแล้ว';
    body = 'ทุกชิ้นต่อกันสมบูรณ์ พรุ่งนี้มาต่อภาพใหม่กัน';
  } else if (puzzle.done === 0) {
    const h = daily[0] ?? active[0];
    title = 'เริ่มเล็ก ๆ ก็พอ';
    body = h ? `ลองแบบเบา ๆ ก่อน${mini(h) || ` เช่น “${h.name}” แค่ 2 นาที`}` : 'เพิ่มนิสัยแรกของคุณที่แท็บ “นิสัย”';
  } else {
    title = 'กำลังไปได้ดี';
    body = `อีก ${puzzle.total - puzzle.done} ชิ้นจะครบภาพวันนี้`;
  }
  const situation = companion && bannerSituation({
    missed: atRisk.length > 0, evening, diaryWritten,
    allDone: puzzle.total > 0 && puzzle.done === puzzle.total,
    anyDone: active.some(h => dayStatus(h, today, today, getLog(index, h.id, today)) === 'done'),
  });
  const message = companion && situation ? companionMessage(companion, situation, companionLineIndex(today)) : undefined;
  if (onToggleCompanion) return (
    <div className={`banner companion-banner${gold ? ' banner-gold' : ''}`}>
      <div className="companion-banner-row" role="status">
        {companion && <CompanionArt friend={companion} pose={message?.pose ?? 'greet'} size={76} />}
        <div className="companion-banner-copy">
          <strong>{title}</strong>
          <span>{body}</span>
          {message && <span className="companion-quote">{message.friend.name}: {message.line}</span>}
        </div>
      </div>
      <button className="companion-toggle" type="button" onClick={onToggleCompanion} aria-pressed={!!companion}>{companion ? 'ซ่อนเพื่อน' : 'แสดงเพื่อน'}</button>
    </div>
  );
  return (
    <div className={`banner${gold ? ' banner-gold' : ''}`} role="status">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  );
}

const WEEK_COLORS = ['#347886', '#DB3E33', '#7ACDD1', '#8B572A', '#666333', '#F0B323'];

/** ภาพของสัปดาห์: นิสัยรายสัปดาห์ละ 1 แถบ ยาวเท่าเป้า ครบเป้าเป็นชิ้นทอง */
function WeekBoard({ habits, index, today }: { habits: Habit[]; index: Map<string, HabitLog>; today: string }) {
  const ws = weekStartOf(today);
  const we = addDays(ws, 6);
  return (
    <div className="card week-board">
      <div className="week-board-head">
        <h3 className="card-title">ภาพสัปดาห์นี้</h3>
        <span className="week-board-dates">
          {formatShortThai(ws)} – {formatShortThai(we)}
        </span>
      </div>
      <ul className="week-board-list">
        {habits.map((h, k) => {
          const { slots, progress } = weeklyStrip(h, index, ws, today);
          return (
            <li key={h.id} className="week-board-row">
              <div className="week-board-name">
                <strong>
                  <HabitIcon habit={h} size={22} className="habit-icon-inline" />
                  {h.name}
                </strong>
                <span className={progress.met ? 'week-met' : 'week-count'}>
                  {progress.met
                    ? `ครบเป้า ได้ชิ้นทอง${progress.done > progress.target ? ` (+${progress.done - progress.target})` : ''}`
                    : `ต่อได้ ${progress.done} จาก ${progress.target} ชิ้น`}
                </span>
              </div>
              <Jigsaw
                layout={[Math.max(1, slots.length)]}
                slots={slots.length ? slots : ['spare']}
                px={Math.max(1, slots.length) * 40}
                color={WEEK_COLORS[k % WEEK_COLORS.length]}
                stars="last"
                label={`ภาพสัปดาห์ของ ${h.name} ${progress.done} จาก ${progress.target} ชิ้น${progress.met ? ' ครบเป้า ได้ชิ้นทอง' : ''}`}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HabitRow({
  habit,
  log,
  date,
  week,
  onGain,
}: {
  habit: Habit;
  log: HabitLog | undefined;
  /** วันที่กำลังดู (วันนี้ หรือเมื่อวานเพื่อติ๊กย้อนหลัง) */
  date: string;
  week: WeekProgress | null;
  /** เรียกเมื่อการกดนี้ได้ชิ้นใหม่ (ไม่ใช่ยกเลิก หรือสลับเต็ม/สั้น) เพื่อโชว์รางวัลทันที */
  onGain: (habit: Habit, kind: 'full' | 'short') => void;
}) {
  const [justDone, setJustDone] = useState(false);
  const [pressError, setPressError] = useState(false);
  const press = (kind: 'full' | 'short') => {
    // Staging: celebrate only when the real transaction has completed.
    if (IS_STAGING) {
      setPressError(false);
      setJustDone(log?.kind !== kind);
      void pressHabit(habit.id, date, kind).then((gained) => {
        if (gained) { onGain(habit, kind); tapHaptic(); }
      }).catch(() => { setJustDone(false); setPressError(true); });
      return;
    }
    const wasDone = log?.kind === 'full' || log?.kind === 'short';
    if (!wasDone) {
      onGain(habit, kind);
      tapHaptic();
    }
    // เด้งเฉพาะตอนได้ชิ้น หรือสลับไปอีกแบบ ไม่เด้งตอนยกเลิก
    setJustDone(log?.kind !== kind);
    void pressHabit(habit.id, date, kind);
  };
  // มองวันที่ดูอยู่เหมือน "วันนี้" ที่ยังติ๊กได้ จึงยังไม่ทำ = ยังไม่ได้ทำ (ไม่ใช่ข้าม)
  const status = dayStatus(habit, date, date, log);
  const isFull = log?.kind === 'full';
  const isShort = log?.kind === 'short';
  const disabled = status === 'before-start';
  return (
    <li className={`habit-row status-${status}${habit.weeklyTarget ? ' is-weekly' : ''}`}>
      <button
        type="button"
        className={`check-btn${isFull || isShort ? ' checked' : ''}${isShort ? ' light' : ''}${justDone && (isFull || isShort) ? ' just-done' : ''}`}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setJustDone(false);
        }}
        aria-pressed={isFull}
        aria-label={isFull ? `ยกเลิก ${habit.name}` : `ทำ ${habit.name} แบบเต็ม`}
        disabled={disabled}
        onClick={() => press('full')}
      >
        {isFull ? (
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : isShort ? (
          <FeatherMark className="short-mark" size={30} />
        ) : null}
      </button>
      <HabitIcon habit={habit} size={30} className="habit-row-icon" />
      <div className="habit-body">
        <div className="habit-name">{habit.name}</div>
        {pressError && <p role="alert" className="companion-save-error">บันทึกไม่สำเร็จ ลองอีกครั้งได้เลย</p>}
        {habit.cue && <div className="habit-cue">{habit.cue}</div>}
        <div className="habit-actions">
          <button
            type="button"
            className={`mini-btn${isShort ? ' on' : ''}`}
            aria-pressed={isShort}
            disabled={disabled}
            onClick={() => press('short')}
          >
            <span className="mini-btn-text">
              {isShort
                ? 'ทำแบบเบาแล้ว · กดเพื่อยกเลิก'
                : habit.miniVersion
                  ? `หากไม่ไหว: ${habit.miniVersion}`
                  : 'ทำแบบเบา ๆ'}
            </span>
          </button>
          {week && status === 'not-yet' ? (
            <span className="chip">{week.met ? 'ครบเป้าแล้ว ทำเพิ่มได้' : `สัปดาห์นี้ ${week.done}/${week.target}`}</span>
          ) : (
            <span className={`chip chip-${status}`}>{STATUS_LABEL[status]}</span>
          )}
        </div>
      </div>
    </li>
  );
}

export function TodayPage({ onOpenBackup }: { onOpenBackup: () => void }) {
  const pro = usePro();
  const signedOut = useSignedOut();
  const today = useToday();
  const [showCompanions, setShowCompanions] = useState(() => {
    if (!IS_STAGING) return false;
    try { return localStorage.getItem(COMPANION_PREF) !== '0'; } catch { return true; }
  });
  const companion = IS_STAGING && showCompanions ? companionForDay(today) : undefined;
  const [evening, setEvening] = useState(isCompanionEvening);
  useEffect(() => {
    if (!IS_STAGING) return;
    const refresh = () => setEvening(isCompanionEvening());
    refresh();
    const timer = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const diaryRecord = useLiveQuery(async () => IS_STAGING ? (await db.diaries.get(today)) ?? null : null, [today]);
  const diaryWritten = diaryRecord === undefined ? undefined : !!diaryRecord?.oneLine.trim();
  const rewardIndexes = useRef<Record<string, number>>({});
  const toggleCompanion = () => {
    const next = !showCompanions;
    setShowCompanions(next);
    try { localStorage.setItem(COMPANION_PREF, next ? '1' : '0'); } catch { /* local preference is optional */ }
  };
  // ติ๊กย้อนหลังได้ (นิสัยที่ทำตอนดึก เช่น นอนห้าทุ่ม หรือลืมติ๊ก): ปุ่มลัด วันนี้/เมื่อวาน + เลือกวันในอดีต
  const [picked, setPicked] = useState<ISODate | null>(null);
  const yesterday = addDays(today, -1);
  const viewDate = picked && picked < today ? picked : today;
  const isToday = viewDate === today;
  const isYesterday = viewDate === yesterday;
  const isOther = !isToday && !isYesterday;
  const dayWord = isToday ? 'วันนี้' : isYesterday ? 'เมื่อวาน' : 'วันนั้น';
  const dayTitle = isOther ? formatShortThaiDate(viewDate) : dayWord;
  // แถบจิ๊กซอว์ค้างด้านบน: โชว์เมื่อการ์ดตัวตน (ภาพวันนี้) เลื่อนพ้นจอ
  const [cardEl, setCardEl] = useState<HTMLDivElement | null>(null);
  const [cardHidden, setCardHidden] = useState(false);
  useEffect(() => {
    if (!cardEl || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCardHidden(!e.isIntersecting && e.boundingClientRect.top < 0), {
      threshold: 0,
    });
    io.observe(cardEl);
    return () => io.disconnect();
  }, [cardEl]);
  // รางวัลทันทีตอนติ๊ก: แถบ +1 ชิ้น ด้านบน (นิ้วไม่บัง) หายเองใน ~2.6 วิ
  const [reward, setReward] = useState<{ id: number; title: string; sub?: string; message?: CompanionMessage } | null>(null);
  useEffect(() => {
    if (!reward) return;
    const t = setTimeout(() => setReward(null), 2600);
    return () => clearTimeout(t);
  }, [reward]);
  // ครบภาพ / ได้ชิ้นทอง: การ์ดกลางจอ มีปุ่มปิด หรือหายเองใน ~7 วิ
  const [celebrate, setCelebrate] = useState<Celebration | null>(null);
  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(null), 7000);
    return () => clearTimeout(t);
  }, [celebrate]);
  // ข้อที่พักไว้ไม่อยู่ในหน้าวันนี้ (หมอนัท 2026-12-24)
  const allHabits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const habits = allHabits && activeHabits(allHabits);
  const logs = useLiveQuery(() => db.logs.toArray(), []);
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const lastBackup = useLiveQuery(() => db.meta.get(META.lastBackupAt), []);
  const syncUser = useLiveQuery(async () => !!(await db.meta.get(META.syncUser)), []);
  const [remindHidden, setRemindHidden] = useState(() => hideUntil());
  const loginReminder = loginReminderKind({
    cloud: cloudEnabled(),
    ready: signedOut,
    signedIn: !signedOut,
    syncUser: !!syncUser,
    everPro: everPro(),
    proUntil: rememberedProUntil(),
    today,
    hideUntil: remindHidden,
    now: Date.now(),
    dismissed: dismissCount(),
    shownEarlierToday: shownEarlierToday(today),
  });
  useEffect(() => {
    if (loginReminder) markLoginReminderShown(today);
  }, [loginReminder, today]);
  const openLogin = () => {
    sessionStorage.setItem(PRO_LOGIN_KEY, '1');
    onOpenBackup();
  };

  if (!habits || !logs) return null;

  const index = indexLogs(logs);
  const puzzle = dailyPuzzle(habits, index, viewDate, today);
  const total = totalPieces(logs);
  // ชิ้นทองที่เคยได้ ยังนับแม้นิสัยนั้นพักไว้แล้ว
  const gold = goldPieces(allHabits ?? habits, logs, today);
  const ws = weekStartOf(viewDate);
  const earliest = habits.reduce<ISODate | undefined>((m, h) => (!m || h.startDate < m ? h.startDate : m), undefined);
  const daily = habits.filter((h) => !isWeekly(h));
  const weekly = habits.filter((h) => isWeekly(h));

  const identityText = typeof identity?.value === 'string' ? identity.value.trim() : '';
  const onGain = (h: Habit, kind: 'full' | 'short') => {
    const nextMessage = (gold: boolean, allDone: boolean) => {
      if (!companion || !isToday) return undefined;
      const situation = rewardSituation(kind, gold, allDone);
      const key = companion.id + ':' + situation;
      const next = rewardIndexes.current[key] ?? companionLineIndex(today);
      rewardIndexes.current[key] = (next + 1) % 5;
      return companionMessage(companion, situation, next);
    };
    const id = Date.now();
    if (isWeekly(h)) {
      const p = weekProgress(h, index, ws, viewDate);
      const n = p.done + 1;
      if (!p.met && n >= p.target) {
        playComplete();
        setReward(null);
        setCelebrate({
          id,
          gold: true,
          message: nextMessage(true, false),
          layout: [p.target],
          from: weeklyStrip(h, index, ws, viewDate).slots,
          to: Array(p.target).fill('gold'),
          eyebrow: 'เป้าสัปดาห์นี้สำเร็จ',
          title: 'ได้ชิ้นทอง!',
          line: `${h.name} ครบ ${p.target} ครั้ง ตามที่ตั้งใจไว้`,
          foot: 'คนที่ทำตามที่ตั้งใจได้จริง คือคุณ',
        });
      } else {
        playPiece();
        setReward({ id, title: '+1 ชิ้น', sub: `${h.name} สัปดาห์นี้ ${Math.min(n, p.target)}/${p.target}`, message: nextMessage(false, false) });
      }
      return;
    }
    const n = puzzle.done + 1;
    if (puzzle.total > 0 && n >= puzzle.total) {
      playComplete();
      const day = isToday ? 'วันนี้' : isYesterday ? 'เมื่อวาน' : 'วันนั้น';
      const who = `${day}คุณ`;
      // ตัวตนปกติไม่มี "คนที่" นำหน้า (ช่องกรอกเขียนไว้ให้แล้ว) แต่ถ้าผู้ใช้พิมพ์มาเองก็ตัดออก ไม่ให้ซ้ำ
      const idText = identityText.replace(/^คนที่\s*/, '');
      setReward(null);
      setCelebrate({
        id,
        message: nextMessage(false, true),
        layout: puzzle.layout,
        from: puzzle.slots,
        to: puzzle.slots.map((x) => (x === 'todo' ? 'done' : x)),
        eyebrow: `ภาพ${dayWord}สมบูรณ์`,
        title: 'ครบทุกชิ้นแล้ว!',
        line: identityText
          ? `ทุกชิ้นที่ต่อ${day} พาคุณใกล้การเป็นคนที่${idText}`
          : `${who}ทำครบทุกอย่างที่ตั้งใจไว้`,
        foot: 'ชิ้นเล็ก ๆ ทุกวัน ต่อเป็นตัวตนใหม่',
      });
    } else {
      playPiece();
      setReward({ id, title: '+1 ชิ้น', sub: `ภาพ${dayWord} ${n}/${puzzle.total}`, message: nextMessage(false, false) });
    }
  };

  const lastBackupAt = typeof lastBackup?.value === 'string' ? new Date(lastBackup.value) : null;
  const daysSinceBackup = lastBackupAt ? (Date.now() - lastBackupAt.getTime()) / 86_400_000 : Infinity;
  // ใช้ Pro อยู่ = ข้อมูลซิงก์ขึ้นคลาวด์แล้ว ไม่ต้องเตือนสำรองไฟล์ (หมอนัทถาม 2026-12-15) ปุ่มสำรองใน Sync & Share ยังใช้ได้
  const remindBackup = !pro && total > 0 && daysSinceBackup > BACKUP_REMIND_DAYS;

  return (
    <section className={isToday ? undefined : 'past-mode'}>
      <div className="brand-row">
        <h2 className="brand">
          {/* โลโก้ 2 บรรทัด: ไอคอนสูงเท่า 2 บรรทัด, "by Sappaya" อยู่ใต้ตัวอักษร Jigsawdays (หมอนัท 2026-12-24) */}
          <img className="brand-icon" src="./logo-icon.png" alt="" width="112" height="96" />
          <span className="brand-text">
            <img className="brand-word" src="./logo-wordmark.png" alt="Jigsawdays" width="331" height="65" />
            <span className="by-line">by Sappaya</span>
          </span>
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
      {loginReminder && (
        <div className="login-remind" role="status">
          <div className="login-remind-text">
            <strong>{loginReminder === 'lapsed' || loginReminder === 'lapsedOld' ? 'Pro หมดอายุแล้ว' : 'อย่าลืมเข้าสู่ระบบ'}</strong>
            <span>
              {loginReminder === 'lapsed' ? (
                <>
                  ใช้แอปต่อได้ตามปกติ ถ้าต่ออายุแล้วเข้าสู่ระบบ จะดึงนิสัยและบันทึก<span className="nowrap">กลับมา</span>
                </>
              ) : loginReminder === 'lapsedOld' ? (
                <>
                  ใช้แอปต่อได้ตามปกติ ถ้าต่ออายุแล้วเข้าสู่ระบบ จะซิงก์<span className="nowrap">ข้ามเครื่องได้อีกครั้ง</span>
                </>
              ) : loginReminder === 'dropped' ? (
                <>
                  เครื่องนี้หลุดจากระบบ ข้อมูลในเครื่องยังอยู่ครบ แต่ยังไม่<span className="nowrap">ซิงก์ข้ามเครื่อง</span>
                </>
              ) : (
                <>
                  เคยใช้ Pro ในเครื่องนี้ เข้าสู่ระบบด้วย LINE เพื่อดึงนิสัยและบันทึก<span className="nowrap">กลับมา</span>
                </>
              )}
            </span>
          </div>
          <button type="button" className="login-remind-btn" onClick={openLogin}>
            {loginReminder === 'lapsed' || loginReminder === 'lapsedOld' ? 'ต่ออายุ' : 'เข้าสู่ระบบ'}
          </button>
          <button
            type="button"
            className="login-remind-close"
            aria-label="ซ่อนไว้ก่อน"
            onClick={() => {
              hideLoginReminder(loginReminder);
              setRemindHidden(hideUntil());
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
      {signedOut && !loginReminder && (
        <button
          type="button"
          className="pro-login-link"
          onClick={openLogin}
        >
          <span className="pro-login-text">เข้าสู่ระบบ</span>
          <span className="pro-login-note">สำหรับสมาชิก Pro</span>
        </button>
      )}
      {pro && (
        <button
          type="button"
          className={`pro-badge${pro.daysLeft <= 30 ? ' soon-end' : ''}`}
          onClick={onOpenBackup}
          aria-label={`ใช้ Jigsawdays Pro อยู่ เหลืออีก ${pro.daysLeft} วัน แตะเพื่อดูรายละเอียด`}
        >
          <span className="pro-mark" aria-hidden="true">
            PRO
          </span>
          <span>
            ใช้ <strong>Jigsawdays Pro</strong> อยู่ · {pro.daysLeft <= 30 ? `เหลือ ${pro.daysLeft} วัน ต่ออายุได้` : 'ซิงก์ข้ามเครื่องได้'}
          </span>
        </button>
      )}
      <header className="page-head">
        <div>
          <p className="page-date">{formatThaiDate(viewDate)}</p>
          <h1>
            {dayTitle}
            {!isToday && <span className="past-tag">ย้อนหลัง</span>}
          </h1>
        </div>
        <div className="head-right">
          <span className="total-count">ทำแล้ว {total} ครั้ง</span>
          {gold > 0 && (
            <span className="gold-count" aria-label={`ชิ้นทองสะสม ${gold} ชิ้น`}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z" fill="currentColor" />
              </svg>
              ชิ้นทอง {gold}
            </span>
          )}
        </div>
      </header>

      <button
        type="button"
        className={`sticky-puzzle${cardHidden ? ' show' : ''}`}
        aria-hidden={!cardHidden}
        tabIndex={cardHidden ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label={`ภาพ${dayWord} ต่อได้ ${puzzle.done} จาก ${puzzle.total} ชิ้น แตะเพื่อขึ้นไปด้านบน`}
      >
        <Jigsaw key={viewDate} layout={puzzle.layout} slots={puzzle.slots} px={52} label="" />
        <span className="sticky-puzzle-text">
          <strong>
            ภาพ{dayWord} {puzzle.done}/{puzzle.total}
          </strong>
          <span>{puzzle.total > 0 && puzzle.done === puzzle.total ? 'ครบภาพแล้ว' : 'ค่อย ๆ ต่อทีละชิ้น'}</span>
        </span>
        {gold > 0 && <span className="sticky-gold">★ {gold}</span>}
      </button>

      <div className="identity-card" ref={setCardEl}>
        <div className="identity-text">
          <span className="identity-label">ฉันกำลังเป็นคนที่</span>
          <strong>{typeof identity?.value === 'string' ? identity.value : 'ตั้งตัวตนของคุณ'}</strong>
          <span className="identity-sub">
            {puzzle.total > 0 ? `ภาพ${dayWord} ต่อได้ ${puzzle.done} จาก ${puzzle.total} ชิ้น` : 'ยังไม่มีนิสัยทุกวัน'}
          </span>
        </div>
        <Jigsaw
          key={viewDate}
          layout={puzzle.layout}
          slots={puzzle.slots}
          label={`จิ๊กซอว์${dayWord} ${puzzle.done} จาก ${puzzle.total} ชิ้น`}
        />
      </div>

      <div className="day-switch" role="group" aria-label="เลือกวันที่จะติ๊ก">
        <button type="button" aria-pressed={isYesterday} onClick={() => setPicked(yesterday)}>
          เมื่อวาน
        </button>
        {/* วันนี้อยู่ตรงกลาง เมื่อวานอยู่ซ้าย (หมอนัทขอ 2026-12-15) */}
        <button type="button" aria-pressed={isToday} onClick={() => setPicked(null)}>
          วันนี้
        </button>
        <label className="day-pick" data-pressed={isOther}>
          <span aria-hidden="true">{isOther ? formatShortThaiDate(viewDate) : 'เลือกวัน'}</span>
          <input
            type="date"
            aria-label="เลือกวันย้อนหลัง"
            max={today}
            min={earliest}
            value={viewDate}
            // คอม (Chrome/Edge/Firefox): คลิกช่องวันที่ที่โปร่งใสไม่เปิดปฏิทินเอง ต้องเรียก showPicker (หมอนัทแจ้ง 2026-12-15)
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                /* เบราว์เซอร์ที่ไม่รองรับ: ปล่อยให้เปิดตามปกติ */
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              setPicked(v && v < today ? v : null);
            }}
          />
        </label>
      </div>

      {!isToday ? (
        <div className="banner banner-past" role="status">
          <strong>ติ๊กย้อนหลัง · {formatThaiDate(viewDate)}</strong>
          <span>ทำตอนดึก (เช่น นอนห้าทุ่ม) หรือลืมติ๊ก ติ๊กย้อนได้ ชิ้นจะไปต่อในภาพของวันนั้น</span>
          <button type="button" className="back-today" onClick={() => setPicked(null)}>
            กลับไปวันนี้
          </button>
        </div>
      ) : (
        <Banner habits={habits} logs={logs} today={today} puzzle={puzzle} companion={companion} evening={evening} diaryWritten={diaryWritten} onToggleCompanion={IS_STAGING ? toggleCompanion : undefined} />
      )}

      {remindBackup && (
        <button type="button" className="backup-remind" onClick={onOpenBackup}>
          {lastBackupAt ? 'ไม่ได้สำรองข้อมูลมาเกิน 7 วัน' : 'ยังไม่เคยสำรองข้อมูล'} — แตะเพื่อเก็บไฟล์สำรองไว้กันข้อมูลหาย
        </button>
      )}

      {daily.length > 0 && (
        <>
          <h2 className="section-title tone-daily">นิสัยทุกวัน</h2>
          {daily.length > MAX_HABITS && (
            <p className="over-limit-note">
              ภาพ{dayWord}นับได้ {MAX_HABITS} ข้อแรก อีก {daily.length - MAX_HABITS} ข้อติ๊กได้ตามปกติแต่ไม่อยู่ในภาพ
              เลือกพักบางข้อได้ที่หน้า “นิสัย”
            </p>
          )}
          <ul className="habit-list tone-daily">
            {daily.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                log={getLog(index, h.id, viewDate)}
                date={viewDate}
                week={null}
                onGain={onGain}
              />
            ))}
          </ul>
        </>
      )}

      {weekly.length > 0 && (
        <>
          <h2 className="section-title tone-weekly">เป้าสัปดาห์นี้</h2>
          <WeekBoard habits={weekly.filter((h) => h.startDate <= viewDate)} index={index} today={viewDate} />
          <ul className="habit-list tone-weekly">
            {weekly.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                log={getLog(index, h.id, viewDate)}
                date={viewDate}
                week={h.startDate <= viewDate ? weekProgress(h, index, ws, viewDate) : null}
                onGain={onGain}
              />
            ))}
          </ul>
        </>
      )}
      <div className="reward-toast-wrap" role="status" aria-live="polite">
        {reward && (
          <div key={reward.id} className="reward-toast">
            {companion && isToday && reward.message ? <CompanionArt friend={reward.message.friend} pose={reward.message.pose} size={48} /> : <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" className="reward-piece">
              <path
                d="M4 7h4.2a2.6 2.6 0 1 1 5.2 0H17v4.2a2.6 2.6 0 1 1 0 5.2V20H4z"
                fill="currentColor"
              />
            </svg>}
            <span className="reward-text">
              <strong>{reward.title}</strong>
              {reward.sub && <span>{reward.sub}</span>}
              {companion && isToday && reward.message && <span>{reward.message.friend.name}: {reward.message.line}</span>}
            </span>
          </div>
        )}
      </div>
      <ContactFooter />
      {celebrate && <CelebrateCard key={celebrate.id} c={celebrate} companion={isToday ? companion : undefined} onClose={() => setCelebrate(null)} />}
    </section>
  );
}

type Celebration = {
  id: number;
  gold?: boolean;
  message?: CompanionMessage;
  layout: number[];
  from: PuzzleSlot[];
  to: PuzzleSlot[];
  eyebrow: string;
  title: string;
  line: string;
  foot: string;
};

/** การ์ดฉลองกลางจอ: ชิ้นสุดท้ายเด้งลงช่อง + พลุ แล้วขึ้นประโยคตัวตน */
const CONFETTI_COLORS = ['#7ACDD1', '#F0B323', '#DB3E33', '#347886', '#8B572A', '#666333'];
const CONFETTI_GOLD = ['#F0B323', '#F7D06B', '#E09E0E', '#FFF1C2'];

/** ชิ้นจิ๊กซอว์เล็ก ๆ หลากสีพุ่งออกจากกลางจอตอนครบภาพ (ไม่ขึ้นถ้าตั้งลดการเคลื่อนไหว — ซ่อนด้วย CSS) */
function Confetti({ gold }: { gold: boolean }) {
  const colors = gold ? CONFETTI_GOLD : CONFETTI_COLORS;
  const pieces = Array.from({ length: 36 }, (_, i) => {
    // สุ่มแบบคงที่ตามลำดับ ไม่ต้องใช้ Math.random ตอน render
    const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    const angle = (i / 36) * Math.PI * 2 + r(1) * 0.4;
    const dist = 170 + r(2) * 190;
    return {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 60,
      rot: (r(3) - 0.5) * 540,
      delay: r(4) * 0.15,
      size: 12 + Math.round(r(5) * 10),
      color: colors[i % colors.length],
    };
  });
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <svg
          key={i}
          className="confetti-piece"
          viewBox="0 0 20 20"
          width={p.size}
          height={p.size}
          style={
            {
              '--x': `${p.x}px`,
              '--y': `${p.y}px`,
              '--r': `${p.rot}deg`,
              animationDelay: `${p.delay}s`,
            } as CSSProperties
          }
        >
          <path
            d="M3 6h4a3 3 0 1 1 6 0h4v4a3 3 0 1 1 0 6v1H3v-4a3 3 0 1 0 0-6z"
            fill={p.color}
          />
        </svg>
      ))}
    </div>
  );
}

function CelebrateCard({ c, onClose, companion }: { c: Celebration; onClose: () => void; companion?: Companion }) {
  const [slots, setSlots] = useState(c.from);
  useEffect(() => {
    const t = setTimeout(() => setSlots(c.to), 180);
    return () => clearTimeout(t);
  }, [c]);
  return (
    <div className="celebrate-backdrop" onClick={onClose}>
      <Confetti gold={!!c.gold} />
      <div className={`celebrate-card${c.gold ? ' gold' : ''}`} role="status" aria-live="polite">
        <button type="button" className="celebrate-close" aria-label="ปิดหน้าต่างนี้" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
        <span className="celebrate-eyebrow">{c.eyebrow}</span>
        <Jigsaw layout={c.layout} slots={slots} px={c.layout.length === 1 && c.layout[0] > 2 ? 220 : 150} label="" />
        {companion && c.message ? <div className="companion-celebrate-heading"><CompanionArt friend={c.message.friend} pose={c.message.pose} size={64} /><div><strong className="celebrate-title">{c.title}</strong><p className="companion-celebrate-line">{c.message.friend.name}: {c.message.line}</p></div></div> : <strong className="celebrate-title">{c.title}</strong>}
        <p className="celebrate-line">{c.line}</p>
        <p className="celebrate-foot">{c.foot}</p>
        <button type="button" className="celebrate-btn" onClick={onClose}>
          ไปต่อ
        </button>
      </div>
    </div>
  );
}
