import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import diaryIllustration from '../assets/diary-one-line.webp';
import moodArtwork from '../assets/diary-mood-puzzles.webp?inline';
import { db, META, saveDiary } from '../db/db';
import { useUnsavedWork } from '../lib/appUpdate';
import { addDays, formatShortThaiDate, formatThaiDate, formatThaiDateYear, type ISODate } from '../lib/dates';
import type { Diary } from '../lib/types';
import { useToday } from '../useToday';
import { IS_STAGING } from '../config';
import { companionVisible, diaryAsker, diaryCompanion, DIARY_QUESTIONS, type Companion, type CompanionMessage } from '../lib/companions';
import { CompanionArt } from '../components/CompanionArt';
import './DiaryPage.css';

type DiaryDraft = { oneLine: string; mood?: Diary['mood']; blocker: string; tomorrow: string };

// ตำแหน่งกึ่งกลางของแต่ละชิ้นบนภาพอารมณ์ 2172 × 724
const MOODS = [
  [1, 'หนักมาก', 278],
  [2, 'ค่อนข้างหนัก', 691],
  [3, 'กลาง ๆ', 1104],
  [4, 'ค่อนข้างดี', 1516],
  [5, 'ดีมาก', 1928],
] as const;

function toDraft(entry: Diary | null): DiaryDraft {
  return {
    oneLine: entry?.oneLine ?? '',
    mood: entry?.mood,
    blocker: entry?.extra?.blocker ?? '',
    tomorrow: entry?.extra?.tomorrow ?? '',
  };
}

/** หัวข้อของช่อง: ให้เพื่อนเป็นคนถาม ถ้าซ่อนเพื่อนอยู่ใช้คำถามกลาง ๆ แทน */
function QuestionLabel({ htmlFor, asker, kind, fallback }: { htmlFor: string; asker?: Companion; kind: 'blocker' | 'tomorrow'; fallback: string }) {
  if (!asker) return <label htmlFor={htmlFor} className="field-label">{fallback}</label>;
  return (
    <label htmlFor={htmlFor} className="field-label diary-ask">
      <CompanionArt friend={asker} pose="reflect" size={40} />
      <span><strong>{asker.name}:</strong> {DIARY_QUESTIONS[asker.id][kind]}</span>
    </label>
  );
}

function DiaryEditor({
  date,
  entry,
  draft,
  onChange,
  onSaved,
  isPast = false,
  companion,
  asker,
}: {
  asker?: Companion;
  companion?: CompanionMessage;
  isPast?: boolean;
  date: ISODate;
  entry: Diary | null;
  draft?: DiaryDraft;
  onChange: (draft: DiaryDraft) => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [hasJustSaved, setHasJustSaved] = useState(false);
  const current = draft ?? toDraft(entry);
  const oneLine = current.oneLine.trim();
  const promptCompanion = !hasJustSaved && !entry?.oneLine.trim() ? companion : undefined;
  const moodLabel = MOODS.find(([value]) => value === current.mood)?.[1];

  const update = (patch: Partial<DiaryDraft>) => {
    setHasJustSaved(false);
    setError(false);
    onChange({ ...current, ...patch });
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!oneLine || !draft || busy) return;
    setBusy(true);
    setError(false);
    const blocker = current.blocker.trim();
    const tomorrow = current.tomorrow.trim();
    try {
      await saveDiary({
        date,
        oneLine,
        ...(current.mood !== undefined ? { mood: current.mood } : {}),
        ...(blocker || tomorrow ? { extra: { ...(blocker ? { blocker } : {}), ...(tomorrow ? { tomorrow } : {}) } } : {}),
      });
      onSaved();
      setHasJustSaved(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card diary-card" onSubmit={submit}>
      <fieldset className="diary-fields" disabled={busy}>
        <div className="field">
          <div className="diary-prompt">
            <div className="diary-prompt-copy">
              <label htmlFor="diary-line" className="field-label diary-main-label">{isPast ? 'วันนั้น' : 'วันนี้'}ในหนึ่งบรรทัด</label>
              {promptCompanion ? (
                <p className="diary-companion-quote" id="diary-line-hint"><strong>{promptCompanion.friend.name}:</strong> {promptCompanion.line}</p>
              ) : (
                <span className="field-hint" id="diary-line-hint">
                  มีชิ้นเล็ก ๆ อะไรที่อยากจำ? จะเป็นสิ่งที่ทำได้ หรือสิ่งที่สังเกตในวันที่ยังไม่ได้ทำก็ได้
                </span>
              )}
            </div>
            {promptCompanion ? (
              <CompanionArt friend={promptCompanion.friend} pose={promptCompanion.pose} size={72} />
            ) : !hasJustSaved && !entry?.oneLine.trim() && (
              <img className="diary-illustration" src={diaryIllustration} alt="" width={64} height={64} />
            )}
          </div>
          <textarea
            id="diary-line"
            aria-describedby="diary-line-hint"
            className="text-input diary-input"
            rows={3}
            maxLength={500}
            value={current.oneLine}
            onChange={(e) => update({ oneLine: e.target.value })}
            required
          />
        </div>

        <details className="diary-more">
          <summary>ทบทวนอีกนิด <span className="optional-tag">ไม่บังคับ</span></summary>
          <div className="diary-extra">
            <fieldset className="diary-fields">
              <legend className="field-label">{isPast ? 'วันนั้น' : 'วันนี้'}รู้สึกอย่างไร?</legend>
              <div className="diary-moods">
                {MOODS.map(([value, label, center]) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`อารมณ์ ${value} จาก 5: ${label}`}
                    aria-pressed={current.mood === value}
                    onClick={() => update({ mood: current.mood === value ? undefined : value })}
                  >
                    <svg
                      className="diary-mood-icon"
                      viewBox={`${center - 194} 172 388 372`}
                      aria-hidden="true"
                      focusable="false"
                    >
                      <image href={moodArtwork} width={2172} height={724} />
                    </svg>
                    {current.mood === value && <span className="diary-mood-check" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
              <p className="field-hint diary-scale" aria-live="polite">
                {moodLabel ? `เลือก: ${moodLabel} · แตะซ้ำเพื่อล้าง` : 'แตะรูปที่ตรงกับความรู้สึก'}
              </p>
            </fieldset>

            <div className="field">
              <QuestionLabel htmlFor="diary-context" asker={asker} kind="blocker" fallback="อุปสรรคคืออะไร?" />
              <textarea
                id="diary-context"
                className="text-input diary-input"
                rows={2}
                maxLength={500}
                value={current.blocker}
                onChange={(e) => update({ blocker: e.target.value })}
              />
            </div>

            <div className="field">
              <QuestionLabel htmlFor="diary-tomorrow" asker={asker} kind="tomorrow" fallback={`${isPast ? 'วันถัดไป' : 'พรุ่งนี้'}อยากลองอะไรเล็ก ๆ สักอย่างไหม?`} />
              <textarea
                id="diary-tomorrow"
                className="text-input diary-input"
                rows={2}
                maxLength={500}
                value={current.tomorrow}
                onChange={(e) => update({ tomorrow: e.target.value })}
              />
            </div>
          </div>
        </details>

        <button type="submit" className="primary-btn diary-save" disabled={!oneLine || !draft || busy}>
          {busy ? 'กำลังบันทึก…' : entry ? 'บันทึกการแก้ไข' : 'บันทึกไดอารี่'}
        </button>
        <div className="diary-status" role="status">
          {hasJustSaved ? `บันทึกแล้ว · ชิ้นเล็ก ๆ ${isPast ? '' : 'วันนี้'}ก็มีความหมาย` : entry && !draft ? 'บันทึกแล้ว' : ''}
        </div>
        {error && <p className="error-text" role="alert">บันทึกไม่สำเร็จ ข้อความยังอยู่ ลองบันทึกอีกครั้งได้</p>}
      </fieldset>
    </form>
  );
}

export function DiaryPage() {
  const today = useToday();
  const [day, setDay] = useState<ISODate | null>(null);
  const [showCompanions] = useState(() => IS_STAGING && companionVisible());
  const date = day && day <= today ? day : today;
  // เก็บฉบับร่างไว้เมื่อเปิดดูบันทึกวันอื่นในหน้าเดียวกัน
  const [drafts, setDrafts] = useState<Partial<Record<ISODate, DiaryDraft>>>({});
  useUnsavedWork(Object.keys(drafts).length > 0);

  const entries = useLiveQuery(() => db.diaries.where('date').below(today).reverse().limit(7).toArray(), [today]);
  const entry = useLiveQuery(
    async () => ({ date, record: (await db.diaries.get(date)) ?? null }),
    [date],
  );
  const nextStep = useLiveQuery(async () => {
    const previous = await db.diaries.get(addDays(date, -1));
    return { date, text: previous?.extra?.tomorrow?.trim() ?? '' };
  }, [date]);
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const identityText = typeof identity?.value === 'string' ? identity.value.trim() : '';

  function selectDate(next: ISODate) {
    if (!next || next > today) return;
    setDay(next === today ? null : next);
  }

  function clearDraft() {
    setDrafts(({ [date]: _saved, ...otherDays }) => otherDays);
  }

  // ดูบันทึกย้อนหลัง: โทนน้ำเงินแบบเดียวกับหน้าวันนี้โหมดย้อนหลัง ให้รู้ทันทีว่าไม่ใช่วันนี้ (หมอนัทขอ 2026-12-15)
  const isPast = date !== today;

  return (
    <section className={isPast ? 'past-mode' : undefined}>
      <header className="page-head">
        <div>
          <p className="page-date">{formatThaiDate(date)}</p>
          <h1>
            ไดอารี่
            {isPast && <span className="past-tag">ย้อนหลัง</span>}
          </h1>
          <p className="diary-subtitle">เก็บชิ้นเล็ก ๆ ที่ทำให้รู้จักนิสัยตัวเองมากขึ้น</p>
        </div>
      </header>

      {isPast && (
        <div className="banner banner-past" role="status">
          <strong>บันทึกของ{formatThaiDate(date)}</strong>
          <span>กำลังดูหรือแก้บันทึกย้อนหลัง ไม่ใช่ของวันนี้</span>
          <button type="button" className="back-today" onClick={() => setDay(null)}>
            กลับไปวันนี้
          </button>
        </div>
      )}

      {identityText && (
        <p className="diary-identity">
          <span>ฉันกำลังเป็นคนที่</span> <strong>{identityText}</strong>
        </p>
      )}

      {nextStep?.date === date && nextStep.text && (
        <aside className="diary-next">
          <strong>ก้าวเล็กที่ตั้งใจไว้เมื่อวาน</strong>
          <p>{nextStep.text}</p>
        </aside>
      )}

      {entry?.date === date ? (
        <DiaryEditor
          key={date}
          date={date}
          entry={entry.record}
          draft={drafts[date]}
          onChange={(next) => setDrafts((prev) => ({ ...prev, [date]: next }))}
          onSaved={clearDraft}
          isPast={isPast}
          asker={diaryAsker(today, date, showCompanions)}
          companion={diaryCompanion(today, date, showCompanions, !!entry.record?.oneLine.trim())}
        />
      ) : (
        <p className="card" role="status">กำลังเปิดไดอารี่…</p>
      )}

      <section className="diary-history" aria-labelledby="diary-history-title">
        <h2 id="diary-history-title">บันทึกย้อนหลัง</h2>
        {entries && entries.length > 0 && (
          <ul>
            {entries.map((past) => (
              <li key={past.date}>
                <button
                  type="button"
                  className="diary-history-row"
                  aria-current={date === past.date ? 'date' : undefined}
                  onClick={() => {
                    selectDate(past.date);
                    window.scrollTo(0, 0);
                  }}
                >
                  <strong>{formatShortThaiDate(past.date)}</strong>
                  <span>{past.oneLine || 'เปิดบันทึก'}</span>
                  <span aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* แสดงวันที่เป็นภาษาไทย (ช่อง date ของเบราว์เซอร์อาจขึ้น 12/14/2026) ช่องจริงโปร่งใสทับไว้ คลิกแล้วเปิดปฏิทิน */}
        <span className="diary-date-label">เลือกวันที่</span>
        <label className="diary-date-pick">
          <span aria-hidden="true">📅 {formatThaiDateYear(date)}</span>
          <input
            type="date"
            aria-label="เลือกวันที่ของบันทึก"
            max={today}
            value={date}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                /* เบราว์เซอร์ที่ไม่รองรับ */
              }
            }}
            onChange={(e) => selectDate(e.target.value)}
          />
        </label>
      </section>
    </section>
  );
}
