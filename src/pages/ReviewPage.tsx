import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, saveWeeklyTweak } from '../db/db';
import { addDays, formatThaiDate, THAI_WEEKDAY_SHORT, weekStartOf, type ISODate } from '../lib/dates';
import { weeklyReview } from '../lib/weeklyReview';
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

const TWEAKS = [
  { label: 'เริ่มให้เล็กลง', example: 'เช่น จากเดิน 10 นาที เหลือเดินรอบห้อง 1 รอบ' },
  { label: 'ทำต่อจากกิจวัตรเดิม', example: 'เช่น หลังแปรงฟัน จะยืดแขนขึ้นฟ้า 1 ครั้ง' },
  { label: 'เตรียมของไว้ให้เห็น', example: 'เช่น วางรองเท้าเดินไว้ข้างประตูตั้งแต่คืนนี้' },
] as const;

function WeekTweak({ weekStart, chosen }: { weekStart: ISODate; chosen?: string }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const selected = TWEAKS.find(({ label }) => label === chosen);

  async function choose(value: string) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const next = chosen === value ? undefined : value;
      await saveWeeklyTweak(weekStart, next);
      setNotice(next ? 'บันทึกแล้ว' : 'ยกเลิกตัวเลือกแล้ว');
    } catch {
      setNotice('บันทึกไม่สำเร็จ ลองอีกครั้งนะ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card review-tweak" aria-labelledby="review-tweak-heading">
      <h2 className="review-title" id="review-tweak-heading">ครั้งหน้าจะลองปรับอะไร?</h2>
      <p>เลือกแค่อย่างเดียวให้เริ่มง่ายขึ้น หรือข้ามได้</p>
      <div className="review-tweaks">
        {TWEAKS.map(({ label }) => (
          <button key={label} type="button" disabled={busy} aria-pressed={chosen === label} onClick={() => void choose(label)}>
            {chosen === label && <span aria-hidden="true">✓ </span>}{label}
          </button>
        ))}
      </div>
      {selected ? <p className="review-example">{selected.example}</p> : chosen && <p className="review-example">ที่เลือกไว้: {chosen}</p>}
      <p className="review-notice" role="status">{notice}</p>
    </section>
  );
}

export function ReviewPage() {
  const today = useToday();
  const current = weekStartOf(today);
  const [selected, setSelected] = useState<ISODate>();
  const history = useLiveQuery(async () => {
    const [habits, firstReflection] = await Promise.all([
      db.habits.orderBy('order').toArray(),
      db.weeklyReflections.orderBy('weekStart').first(),
    ]);
    const first = habits.reduce((date, habit) => habit.startDate < date ? habit.startDate : date, firstReflection?.weekStart ?? current);
    return { habits, earliest: weekStartOf(first < current ? first : current) };
  }, [current]);
  const week = !selected || selected >= current ? current : history && selected < history.earliest ? history.earliest : selected;
  const end = addDays(week, 6);
  const weekData = useLiveQuery(() => Promise.all([
    db.logs.where('date').between(week, end, true, true).toArray(),
    db.weeklyReflections.get(week),
  ]).then(([logs, reflection]) => ({ week, logs, reflection })), [week]);
  const review = history && weekData?.week === week && weeklyReview(history.habits, weekData.logs, week, today);
  const label = RANGE_FORMAT.formatRange(new Date(week + 'T00:00:00Z'), new Date(end + 'T00:00:00Z'));

  return (
    <>
      <header className="page-head review-head">
        <h1>ทบทวน</h1>
        <p className="page-date">มองย้อนดูทีละสัปดาห์ แล้วเลือกสิ่งเล็ก ๆ ที่จะลองต่อ</p>
      </header>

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

          {review.rows.length > 0 && (
            <section className="card review-grid" aria-labelledby="review-grid-heading">
              <h2 className="review-title" id="review-grid-heading">นิสัยในสัปดาห์นี้</h2>
              <table aria-labelledby="review-grid-heading">
                <colgroup><col />{review.days.map((date) => <col className="review-day-column" key={date} />)}</colgroup>
                <thead>
                  <tr>
                    <th scope="col">นิสัย</th>
                    {review.days.map((date, i) => (
                      <th key={date} scope="col" className={date === today ? 'review-today' : undefined} aria-label={formatThaiDate(date)}>
                        <span>{THAI_WEEKDAY_SHORT[i]}</span>
                        <time dateTime={date}>{Number(date.slice(-2))}</time>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {review.rows.map(({ habit, weekly, cells }) => (
                    <tr key={habit.id}>
                      <th scope="row">
                        {habit.name}
                        {weekly && <small className="review-goal">{weekly.done} / {weekly.target} ครั้ง{weekly.met && ' · ครบเป้า'}</small>}
                      </th>
                      {cells.map(({ date, status, kind }) => {
                        const [mark, description] = STATUS[status];
                        const hint = status === 'done' ? (kind === 'short' ? 'ทำแบบสั้นแล้ว' : 'ทำแบบเต็มแล้ว') : description;
                        return (
                          <td key={date} aria-label={hint}>
                            <span className={`review-mark review-mark-${status}`} aria-hidden="true">{mark}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="review-key" aria-label="ความหมายของสัญลักษณ์">
                <li><span className="review-mark review-mark-done" aria-hidden="true">✓</span> ทำแล้ว</li>
                <li><span className="review-mark" aria-hidden="true">○</span> ยังไม่ได้ทำ</li>
                <li><span className="review-mark" aria-hidden="true">–</span> วันพัก</li>
              </ul>
              {review.rows.some(({ weekly }) => weekly) && <p>นิสัยรายสัปดาห์นับชิ้นได้ถึงเป้าที่ตั้งไว้</p>}
            </section>
          )}

          {(review.rows.length > 0 || weekData?.reflection?.chosenTweak) && (
            <WeekTweak key={week} weekStart={week} chosen={weekData?.reflection?.chosenTweak} />
          )}
        </>
      )}
    </>
  );
}
