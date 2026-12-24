import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db/db';
import { HabitIcon } from '../components/HabitIcon';
import { FeatherMark } from '../components/FeatherMark';
import { addDays, formatThaiDate, formatThaiDateYear, THAI_WEEKDAY_SHORT, weekStartOf, type ISODate } from '../lib/dates';
import { journeyStart } from '../lib/journey';
import { weeklyReview } from '../lib/weeklyReview';
import { isPaused } from '../lib/rules';
import { useToday } from '../useToday';
import './ReviewPage.css';

const RANGE_FORMAT = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const STATUS = {
  done: ['✓', 'ทำแล้ว'],
  skipped: ['○', 'ไม่ได้ทำ'],
  'not-yet': ['○', 'วันนี้ยังไม่ได้ทำ'],
  rest: ['–', 'วันพัก'],
  'before-start': ['', 'ก่อนเริ่มนิสัย'],
  future: ['', 'ยังไม่ถึงวัน'],
} as const;

export function ReviewPage() {
  const today = useToday();
  const current = weekStartOf(today);
  const [selected, setSelected] = useState<ISODate>();
  const history = useLiveQuery(async () => {
    const [habits, [firstReflectionWeek]] = await Promise.all([
      db.habits.orderBy('order').toArray(),
      db.weeklyReflections.orderBy('weekStart').limit(1).primaryKeys(),
    ]);
    const first = habits.reduce((date, habit) => habit.startDate < date ? habit.startDate : date, firstReflectionWeek ?? current);
    return { habits, earliest: weekStartOf(first < current ? first : current) };
  }, [current]);
  const journey = useLiveQuery(async () => journeyStart(await db.logs.toArray(), today), [today]);
  const week = !selected || selected >= current ? current : history && selected < history.earliest ? history.earliest : selected;
  const end = addDays(week, 6);
  const weekData = useLiveQuery(async () => ({
    week,
    logs: await db.logs.where('date').between(week, end, true, true).toArray(),
  }), [week]);
  // ข้อที่พักไว้ แสดงเฉพาะสัปดาห์ที่เคยติ๊กไว้ (หมอนัท 2026-12-24)
  const weekHabits =
    history && weekData?.week === week
      ? history.habits.filter((h) => !isPaused(h) || weekData.logs.some((l) => l.habitId === h.id))
      : [];
  const review = history && weekData?.week === week && weeklyReview(weekHabits, weekData.logs, week, today);
  const dailyRows = review ? review.rows.filter((r) => !r.weekly) : [];
  const weeklyRows = review ? review.rows.filter((r) => r.weekly) : [];
  const label = RANGE_FORMAT.formatRange(new Date(week + 'T00:00:00Z'), new Date(end + 'T00:00:00Z'));

  return (
    <>
      <header className="page-head review-head">
        <h1>ทบทวน</h1>
        <p className="page-date">มองย้อนดูสิ่งเล็ก ๆ ที่เราทำได้ในแต่ละสัปดาห์</p>
      </header>

      {journey && (
        <section className="card review-journey" aria-labelledby="review-journey-heading">
          <h2 id="review-journey-heading">คุณเริ่มต้นจริงจังเมื่อ</h2>
          <p className="review-journey-date"><time dateTime={journey.start}>{formatThaiDateYear(journey.start)}</time></p>
          <p>
            {journey.daysAgo === 0 ? 'วันนี้เองคือวันแรก' : `ผ่านมาแล้ว ${journey.daysAgo} วัน`}
            {' · '}ต่อจิ๊กซอว์ไปแล้ว {journey.pieces} ชิ้น
          </p>
        </section>
      )}

      <div className="review-nav" role="group" aria-label="เลือกสัปดาห์">
        <button type="button" className="icon-btn" aria-label="สัปดาห์ก่อน" disabled={!history || week <= history.earliest}
          onClick={() => setSelected(addDays(week, -7))}><span aria-hidden="true">‹</span></button>
        <div className="review-range" aria-live="polite">
          <strong>{week === current ? 'สัปดาห์นี้' : 'สัปดาห์ย้อนหลัง'}</strong>
          <span>{label}</span>
        </div>
        <button type="button" className="icon-btn" aria-label="สัปดาห์ถัดไป" disabled={week === current}
          onClick={() => setSelected(week >= addDays(current, -7) ? undefined : addDays(week, 7))}><span aria-hidden="true">›</span></button>
      </div>

      {!review ? <p role="status">กำลังโหลดสัปดาห์นี้…</p> : (
        <>
          {review.rows.length > 0 ? (
            <section className="card review-summary" aria-labelledby="review-summary-heading">
              <h2 id="review-summary-heading" className="review-title">
                ต่อจิ๊กซอว์ได้ <strong>{review.score.pieces}</strong> จาก {review.score.possible} ชิ้น
              </h2>
              <progress aria-label="ชิ้นจิ๊กซอว์ที่ต่อได้" max={review.score.possible} value={review.score.pieces} />
              <p>ทำแบบเต็มหรือแบบสั้น ก็นับ 1 ชิ้นเท่ากัน</p>
            </section>
          ) : (
            <section className="card review-summary">
              <h2 className="review-title">สัปดาห์นี้ยังไม่มีนิสัยให้ทบทวน</h2>
              <p>เพิ่มสิ่งเล็ก ๆ ที่อยากทำได้ที่เมนู “นิสัย”</p>
            </section>
          )}

          {dailyRows.length > 0 && (
            <ReviewTable id="review-grid-heading" title={weeklyRows.length > 0 ? 'นิสัยทุกวันในสัปดาห์นี้' : 'นิสัยในสัปดาห์นี้'}
              days={review.days} rows={dailyRows} today={today} marks={['full', 'light', 'open']} />
          )}

          <section className="review-encouragement" aria-labelledby="review-encouragement-heading">
            <h2 id="review-encouragement-heading">ค่อย ๆ ต่อทีละชิ้นก็พอ</h2>
            <p>{review.score.pieces > 0
              ? 'วันที่พลาดไม่ได้ลบชิ้นที่ต่อมาแล้ว ครั้งต่อไปเริ่มจากแบบสั้น ๆ ได้'
              : 'เริ่มใหม่ได้เสมอ แค่ก้าวเล็ก ๆ ก็นับแล้ว'}</p>
          </section>

          {/* หมอนัท 2026-12-24: ข้อมูลนิสัยรายสัปดาห์อยู่ล่างสุดของหน้า */}
          {weeklyRows.length > 0 && (
            <ReviewTable id="review-weekly-heading" title="นิสัยรายสัปดาห์" days={review.days} rows={weeklyRows} today={today}
              marks={dailyRows.length === 0 ? ['full', 'light', 'open', 'rest'] : ['rest']} note="นิสัยรายสัปดาห์นับชิ้นได้ถึงเป้าที่ตั้งไว้" />
          )}
        </>
      )}
    </>
  );
}

type Review = ReturnType<typeof weeklyReview>;

type KeyMark = 'full' | 'light' | 'open' | 'rest';

function ReviewTable({ id, title, days, rows, today, marks, note }: {
  id: string; title: string; days: Review['days']; rows: Review['rows']; today: string; marks: KeyMark[]; note?: string;
}) {
  return (
    <section className="card review-grid" aria-labelledby={id}>
      <h2 className="review-title" id={id}>{title}</h2>
      <table aria-labelledby={id}>
        <colgroup><col />{days.map((date) => <col className="review-day-column" key={date} />)}</colgroup>
        <thead>
          <tr>
            <th scope="col">นิสัย</th>
            {days.map((date, i) => (
              <th key={date} scope="col" className={date === today ? 'review-today' : undefined} aria-label={formatThaiDate(date)}>
                <span>{THAI_WEEKDAY_SHORT[i]}</span>
                <time dateTime={date}>{Number(date.slice(-2))}</time>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ habit, weekly, cells }) => (
            <tr key={habit.id}>
              <th scope="row">
                <span className="review-habit-name">
                  <HabitIcon habit={habit} size={18} />
                  <span>{habit.name}</span>
                </span>
                {weekly && <small className="review-goal">{weekly.done} / {weekly.target} ครั้ง{weekly.met && ' · ครบเป้า'}</small>}
              </th>
              {cells.map(({ date, status, kind }) => {
                const [mark, description] = STATUS[status];
                const light = status === 'done' && kind === 'short';
                const hint = status === 'done' ? (light ? 'ทำแบบเบา ๆ แล้ว' : 'ทำแบบเต็มแล้ว') : description;
                return (
                  <td key={date} aria-label={hint}>
                    <span className={`review-mark review-mark-${status}${light ? ' review-mark-light' : ''}`} aria-hidden="true">{light ? <FeatherMark size={15} /> : mark}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="review-key" aria-label="ความหมายของสัญลักษณ์">
        {marks.includes('full') && <li><span className="review-mark review-mark-done" aria-hidden="true">✓</span> ทำแบบเต็ม</li>}
        {marks.includes('light') && <li><span className="review-mark review-mark-done review-mark-light" aria-hidden="true"><FeatherMark size={15} /></span> ทำแบบเบา ๆ</li>}
        {marks.includes('open') && <li><span className="review-mark" aria-hidden="true">○</span> ยังไม่ได้ทำ</li>}
        {marks.includes('rest') && <li><span className="review-mark" aria-hidden="true">–</span> วันพัก (วันที่ผ่านไปแล้วไม่ได้ทำ ไม่นับว่าพลาด)</li>}
      </ul>
      {note && <p>{note}</p>}
    </section>
  );
}
