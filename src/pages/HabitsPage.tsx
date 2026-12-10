import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { db, deleteHabit, HabitLimitError, META, moveHabit, newId, saveHabit, setIdentity } from '../db/db';
import { Jigsaw } from '../components/Jigsaw';
import { isWeekly, puzzleLayout, MAX_HABITS, MAX_WEEKLY_TARGET, MIN_WEEKLY_TARGET } from '../lib/rules';
import type { Habit } from '../lib/types';
import { useToday } from '../useToday';

/** ตัวอย่างให้แตะเลือก แทนการคิดเอง */
const CUE_SUGGESTIONS = ['หลังตื่นนอน', 'หลังแปรงฟัน', 'หลังกินข้าวเช้า', 'หลังกินข้าวเที่ยง', 'หลังเลิกงาน', 'ก่อนนอน'];
const MINI_SUGGESTIONS = ['ทำแค่ 2 นาที', 'ทำแค่ 1 ครั้ง', 'แค่เตรียมของไว้'];

function SuggestChips({
  options,
  value,
  onPick,
  label,
}: {
  options: string[];
  value: string;
  onPick: (v: string) => void;
  label: string;
}) {
  return (
    <div className="suggest-row" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" className="suggest-chip" aria-pressed={value === o} onClick={() => onPick(value === o ? '' : o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

interface Draft {
  name: string;
  cue: string;
  miniVersion: string;
  place: string;
  bundle: string;
  startDate: string;
  /** null = ทุกวัน, 1–6 = ครั้งต่อสัปดาห์ */
  weeklyTarget: number | null;
}

const DEFAULT_WEEKLY_TARGET = 3;

const emptyDraft = (today: string): Draft => ({
  name: '',
  cue: '',
  miniVersion: '',
  place: '',
  bundle: '',
  startDate: today,
  weeklyTarget: null,
});

const toDraft = (h: Habit): Draft => ({
  name: h.name,
  cue: h.cue,
  miniVersion: h.miniVersion,
  place: h.place ?? '',
  bundle: h.bundle ?? '',
  startDate: h.startDate,
  weeklyTarget: isWeekly(h) ? h.weeklyTarget! : null,
});

function IdentityCard() {
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const current = typeof identity?.value === 'string' ? identity.value : '';
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');

  if (!editing) {
    return (
      <div className="card">
        <span className="identity-label">ฉันคือคนที่</span>
        <p className="identity-big">{current || 'ยังไม่ได้ตั้ง'}</p>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => {
            setText(current);
            setEditing(true);
          }}
        >
          แก้ตัวตน
        </button>
      </div>
    );
  }
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        await setIdentity(text);
        setEditing(false);
      }}
    >
      <label className="field">
        <span className="field-label">ฉันคือคนที่…</span>
        <input
          className="text-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="เช่น ดูแลสุขภาพของตัวเองทุกวัน"
          maxLength={80}
          autoFocus
        />
      </label>
      <div className="confirm-actions">
        <button type="button" className="secondary-btn" onClick={() => setEditing(false)}>
          ยกเลิก
        </button>
        <button type="submit" className="primary-btn" disabled={!text.trim()}>
          บันทึก
        </button>
      </div>
    </form>
  );
}

function HabitForm({
  initial,
  title,
  onSave,
  onCancel,
}: {
  initial: Draft;
  title: string;
  onSave: (d: Draft) => Promise<void>;
  onCancel: () => void;
}) {
  const [d, setD] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  const ready = d.name.trim() && d.startDate;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setErr(null);
    try {
      await onSave(d);
    } catch (x) {
      setErr(x instanceof HabitLimitError ? x.message : 'บันทึกไม่สำเร็จ ลองอีกครั้ง');
      setBusy(false);
    }
  };

  return (
    <form className="card habit-form" onSubmit={submit}>
      <h2 className="card-title">{title}</h2>
      <label className="field">
        <span className="field-label">ฉันจะ</span>
        <input className="text-input" value={d.name} onChange={set('name')} placeholder="เช่น ดื่มน้ำ 1 แก้ว" maxLength={60} required />
      </label>
      <fieldset className="field">
        <legend className="field-label">บ่อยแค่ไหน</legend>
        <div className="freq-row">
          <button type="button" className="freq-btn" aria-pressed={d.weeklyTarget === null} onClick={() => setD({ ...d, weeklyTarget: null })}>
            ทุกวัน
          </button>
          <button
            type="button"
            className="freq-btn"
            aria-pressed={d.weeklyTarget !== null}
            onClick={() => setD({ ...d, weeklyTarget: d.weeklyTarget ?? DEFAULT_WEEKLY_TARGET })}
          >
            ตั้งเป้ารายสัปดาห์
          </button>
        </div>
        {d.weeklyTarget !== null && (
          <>
            <div className="freq-row" role="group" aria-label="จำนวนครั้งต่อสัปดาห์" style={{ marginTop: 8 }}>
              {Array.from({ length: MAX_WEEKLY_TARGET - MIN_WEEKLY_TARGET + 1 }, (_, i) => i + MIN_WEEKLY_TARGET).map((n) => (
                <button
                  key={n}
                  type="button"
                  className="freq-btn"
                  aria-pressed={d.weeklyTarget === n}
                  aria-label={`สัปดาห์ละ ${n} ครั้ง`}
                  onClick={() => setD({ ...d, weeklyTarget: n })}
                >
                  {n}
                </button>
              ))}
            </div>
            <span className="field-hint">
              สัปดาห์ละ {d.weeklyTarget} ครั้ง ทำวันไหนก็ได้ วันที่ไม่ทำเป็นวันพัก ไม่ทำให้ภาพวันนั้นขาด ทำครบเป้าในสัปดาห์ได้ชิ้นทอง
            </span>
          </>
        )}
      </fieldset>
      <div className="field">
        <label className="field-label" htmlFor="habit-cue">
          ทำตอนไหน <span className="optional-tag">ไม่ใส่ก็ได้</span>
        </label>
        <input id="habit-cue" className="text-input" value={d.cue} onChange={set('cue')} placeholder="เช่น หลังตื่นนอน" maxLength={60} />
        <SuggestChips options={CUE_SUGGESTIONS} value={d.cue} onPick={(v) => setD({ ...d, cue: v })} label="เลือกเวลาทำ" />
        <span className="field-hint">ผูกกับสิ่งที่ทำอยู่แล้วทุกวัน จะได้ไม่ลืม</span>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="habit-mini">
          วันที่ไม่ไหว ทำแค่… <span className="optional-tag">ไม่ใส่ก็ได้</span>
        </label>
        <input
          id="habit-mini"
          className="text-input"
          value={d.miniVersion}
          onChange={set('miniVersion')}
          placeholder="เช่น ใส่รองเท้าวิ่ง, จิบน้ำ 1 อึก"
          maxLength={60}
        />
        <SuggestChips options={MINI_SUGGESTIONS} value={d.miniVersion} onPick={(v) => setD({ ...d, miniVersion: v })} label="เลือกแบบง่าย" />
        <span className="field-hint">ทำแค่นี้ก็ได้ 1 ชิ้นเท่ากับทำเต็ม</span>
      </div>
      <details className="optional-fields" open={!!(d.place || d.bundle)}>
        <summary>เพิ่มเติม (ไม่บังคับ)</summary>
        <label className="field">
          <span className="field-label">ที่</span>
          <input className="text-input" value={d.place} onChange={set('place')} placeholder="เช่น ห้องครัว" maxLength={60} />
        </label>
        <label className="field">
          <span className="field-label">ทำคู่กับ</span>
          <input className="text-input" value={d.bundle} onChange={set('bundle')} placeholder="เช่น ฟังเพลงที่ชอบ" maxLength={60} />
        </label>
        <label className="field">
          <span className="field-label">เริ่มนับตั้งแต่วันที่</span>
          <input className="text-input" type="date" value={d.startDate} onChange={set('startDate')} required />
        </label>
      </details>
      {err && <p className="msg msg-err">{err}</p>}
      <div className="confirm-actions">
        <button type="button" className="secondary-btn" onClick={onCancel} disabled={busy}>
          ยกเลิก
        </button>
        <button type="submit" className="primary-btn" disabled={!ready || busy}>
          บันทึก
        </button>
      </div>
    </form>
  );
}

function HabitCard({
  habit,
  index,
  count,
  onEdit,
}: {
  habit: Habit;
  index: number;
  count: number;
  onEdit: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className="card habit-card">
      <div className="habit-card-main">
        <span className="habit-no" aria-hidden="true">
          {index + 1}
        </span>
        <div className="habit-body">
          <div className="habit-name">
            ฉันจะ{habit.name}
            {isWeekly(habit) && <span className="freq-tag">สัปดาห์ละ {habit.weeklyTarget} ครั้ง</span>}
          </div>
          {habit.cue && <div className="habit-cue">{habit.cue}</div>}
          {habit.miniVersion && <div className="habit-cue">วันที่ไม่ไหว: {habit.miniVersion}</div>}
          {(habit.place || habit.bundle) && (
            <div className="habit-cue">
              {habit.place && <>ที่ {habit.place} </>}
              {habit.bundle && <>· ทำคู่กับ {habit.bundle}</>}
            </div>
          )}
        </div>
      </div>
      {!confirmDelete ? (
        <div className="habit-card-actions">
          <button type="button" className="icon-btn" aria-label={`เลื่อน ${habit.name} ขึ้น`} disabled={index === 0} onClick={() => moveHabit(habit.id, -1)}>
            ↑
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={`เลื่อน ${habit.name} ลง`}
            disabled={index === count - 1}
            onClick={() => moveHabit(habit.id, 1)}
          >
            ↓
          </button>
          <button type="button" className="secondary-btn" onClick={onEdit}>
            แก้ไข
          </button>
          <button type="button" className="link-btn danger" onClick={() => setConfirmDelete(true)}>
            ลบ
          </button>
        </div>
      ) : (
        <div className="confirm" role="alertdialog" aria-label={`ยืนยันลบ ${habit.name}`}>
          <strong>ลบ “{habit.name}”?</strong>
          <p className="warn">บันทึกการทำทั้งหมดของนิสัยนี้จะหายไปด้วย กู้คืนไม่ได้</p>
          <div className="confirm-actions">
            <button type="button" className="secondary-btn" onClick={() => setConfirmDelete(false)}>
              ยกเลิก
            </button>
            <button type="button" className="danger-btn" onClick={() => deleteHabit(habit.id)}>
              ลบเลย
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function HabitsPage() {
  const today = useToday();
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const [editing, setEditing] = useState<Habit | 'new' | null>(null);

  if (!habits) return null;
  const count = habits.length;
  const full = count >= MAX_HABITS;
  const dailyCount = habits.filter((h) => !isWeekly(h)).length;
  const weeklyHabits = habits.filter((h) => isWeekly(h));
  const layout = puzzleLayout(dailyCount);

  const save = async (d: Draft) => {
    const base: Habit =
      editing && editing !== 'new'
        ? editing
        : { id: newId(), name: '', cue: '', miniVersion: '', startDate: today, order: count ? Math.max(...habits.map((h) => h.order)) + 1 : 0 };
    await saveHabit({
      ...base,
      name: d.name.trim(),
      cue: d.cue.trim(),
      miniVersion: d.miniVersion.trim(),
      place: d.place.trim() || undefined,
      bundle: d.bundle.trim() || undefined,
      startDate: d.startDate,
      weeklyTarget: d.weeklyTarget ?? undefined,
    });
    setEditing(null);
  };

  return (
    <section>
      <header className="page-head">
        <div>
          <p className="page-date">
            {count} จาก {MAX_HABITS} นิสัย · ภาพวันนี้ {dailyCount} ชิ้น{weeklyHabits.length > 0 && ` · รายสัปดาห์ ${weeklyHabits.length}`}
          </p>
          <h1>นิสัย</h1>
        </div>
        <span className="habits-jigsaw" role="img" aria-label={`ตัวอย่างภาพ: ภาพวันนี้ ${dailyCount} ชิ้น${weeklyHabits.length ? ` และภาพสัปดาห์ ${weeklyHabits.length} แถบ` : ''}`}>
          {dailyCount > 0 && (
            <Jigsaw layout={layout} slots={Array.from({ length: dailyCount }, () => 'done' as const)} px={weeklyHabits.length ? 56 : 72} still label="" />
          )}
          {weeklyHabits.map((h) => (
            <Jigsaw
              key={h.id}
              layout={[h.weeklyTarget!]}
              slots={Array.from({ length: h.weeklyTarget! }, () => 'done' as const)}
              px={56}
              color="#F0B323"
              still
              label=""
            />
          ))}
          {dailyCount === 0 && weeklyHabits.length === 0 && <Jigsaw layout={[1]} slots={['spare']} px={56} still label="" />}
        </span>
      </header>

      <IdentityCard />

      {editing === 'new' ? (
        <HabitForm initial={emptyDraft(today)} title="นิสัยใหม่" onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <button type="button" className="primary-btn add-habit-btn" disabled={full} onClick={() => setEditing('new')}>
          {full ? `ครบ ${MAX_HABITS} นิสัยแล้ว` : '+ เพิ่มนิสัย'}
        </button>
      )}
      {!full && count >= 4 && editing !== 'new' && (
        <p className="field-hint center">เริ่มน้อย ๆ แล้วค่อยเพิ่ม ทำได้สม่ำเสมอสำคัญกว่าทำได้เยอะ</p>
      )}

      {[
        { title: 'นิสัยทุกวัน', hint: 'อยู่ในภาพวันนี้', list: habits.filter((h) => !isWeekly(h)) },
        { title: 'นิสัยรายสัปดาห์', hint: 'อยู่ในภาพสัปดาห์นี้', list: habits.filter((h) => isWeekly(h)) },
      ].map((g) =>
        g.list.length === 0 ? null : (
          <div key={g.title}>
            <h2 className="section-title">
              {g.title} <span className="section-hint">{g.hint}</span>
            </h2>
            <ul className="habit-manage-list">
              {g.list.map((h, i) =>
                editing !== 'new' && editing?.id === h.id ? (
                  <li key={h.id}>
                    <HabitForm initial={toDraft(h)} title="แก้นิสัย" onSave={save} onCancel={() => setEditing(null)} />
                  </li>
                ) : (
                  <HabitCard key={h.id} habit={h} index={i} count={g.list.length} onEdit={() => setEditing(h)} />
                ),
              )}
            </ul>
          </div>
        ),
      )}
    </section>
  );
}
