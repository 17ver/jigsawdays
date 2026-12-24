import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type FormEvent } from 'react';
import { useUnsavedWork } from '../lib/appUpdate';
import { addTemplateHabits, db, deleteHabit, HabitLimitError, META, moveHabit, newId, pauseOverLimit, saveHabit, setHabitPaused, setIdentity } from '../db/db';
import { KeepHabitsPicker } from '../components/KeepHabitsDialog';
import { HABIT_PACKS, PACK_DISCLAIMER, type HabitPack } from '../lib/templates';
import { Jigsaw } from '../components/Jigsaw';
import { activeHabits, habitsOverLimit, habitLimits, isPaused, isWeekly, puzzleLayout, PRO_LIMITS, MAX_HABITS, MAX_WEEKLY_HABITS, MAX_WEEKLY_TARGET, MIN_WEEKLY_TARGET, OPTIONAL_FROM, type HabitLimits } from '../lib/rules';
import { useProForLimits } from '../sync/usePro';
import type { Habit } from '../lib/types';
import { useToday } from '../useToday';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { HabitIcon } from '../components/HabitIcon';
import { guessHabitIcon, HABIT_ICON_GROUPS, habitIconLabel, resolveHabitIcon } from '../lib/habitIcons';

/** ตัวอย่างให้แตะเลือก แทนการคิดเอง */
const CUE_SUGGESTIONS = ['หลังตื่นนอน', 'หลังแปรงฟัน', 'หลังกินข้าวเช้า', 'หลังกินข้าวเที่ยง', 'ในเวลางาน', 'หลังเลิกงาน', 'ก่อนนอน'];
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
  /** null = ยังไม่ได้เลือก ใช้ไอคอนที่เดาจากชื่อ */
  icon: string | null;
}

const DEFAULT_WEEKLY_TARGET = 3;

const emptyDraft = (today: string, weekly = false): Draft => ({
  name: '',
  cue: '',
  miniVersion: '',
  place: '',
  bundle: '',
  startDate: today,
  weeklyTarget: weekly ? DEFAULT_WEEKLY_TARGET : null,
  icon: null,
});

const toDraft = (h: Habit): Draft => ({
  name: h.name,
  cue: h.cue,
  miniVersion: h.miniVersion,
  place: h.place ?? '',
  bundle: h.bundle ?? '',
  startDate: h.startDate,
  weeklyTarget: isWeekly(h) ? h.weeklyTarget! : null,
  icon: resolveHabitIcon(h.icon),
});

/** ตัวเลือกไอคอน: ปุ่มไอคอนข้างช่องชื่อ แตะแล้วเปิดตาราง */
function IconPicker({
  value,
  name,
  open,
  onPick,
}: {
  value: string | null;
  name: string;
  open: boolean;
  onPick: (id: string | null) => void;
}) {
  if (!open) return null;
  const current = value ?? guessHabitIcon(name);
  return (
    <div className="icon-picker" role="group" aria-label="เลือกไอคอน">
      {HABIT_ICON_GROUPS.map((g) => (
        <div key={g.title} className="icon-picker-group">
          <span className="icon-picker-title">{g.title}</span>
          <div className="icon-picker-grid">
            {g.icons.map((i) => (
              <button
                key={i.id}
                type="button"
                className="icon-choice"
                aria-pressed={current === i.id}
                aria-label={i.label}
                title={i.label}
                onClick={() => onPick(i.id)}
              >
                <HabitIcon id={i.id} size={32} />
              </button>
            ))}
          </div>
        </div>
      ))}
      {value !== null && (
        <button type="button" className="link-btn icon-picker-auto" onClick={() => onPick(null)}>
          ให้แอปเลือกจากชื่อนิสัย
        </button>
      )}
    </div>
  );
}

function HabitIdentity() {
  const identity = useLiveQuery(() => db.meta.get(META.identity), []);
  const current = typeof identity?.value === 'string' ? identity.value : '';
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  useUnsavedWork(editing);

  if (!editing) {
    return (
      <div className="habits-identity">
        <div>
          <span className="habits-identity-label">ฉันกำลังเป็นคนที่</span>
          <p className="habits-identity-value">{current || 'ยังไม่ได้ตั้ง'}</p>
        </div>
        <button
          type="button"
          className="habits-identity-edit"
          aria-label="แก้ไข(edit) ข้อความตัวตน"
          onClick={() => {
            setText(current);
            setEditing(true);
          }}
        >
          แก้ไข(edit)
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
        <span className="field-label">ฉันกำลังเป็นคนที่…</span>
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
  const [iconOpen, setIconOpen] = useState(false);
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
      <div className="field">
        <label className="field-label" htmlFor="habit-name">ฉันจะ</label>
        <div className="name-row">
          <button
            type="button"
            className="icon-pick-btn"
            aria-expanded={iconOpen}
            aria-label={`เลือกไอคอน ตอนนี้เป็นรูป${habitIconLabel(d.icon ?? guessHabitIcon(d.name))}`}
            onClick={() => setIconOpen(!iconOpen)}
          >
            <HabitIcon id={d.icon ?? guessHabitIcon(d.name)} size={34} />
            <span className="icon-pick-caret" aria-hidden="true">{iconOpen ? '▴' : '▾'}</span>
          </button>
          <input id="habit-name" className="text-input" value={d.name} onChange={set('name')} placeholder={d.weeklyTarget !== null ? "เช่น ออกกำลังกาย 30 นาที" : "เช่น ดื่มน้ำ 1 แก้ว"} maxLength={60} required />
        </div>
        <IconPicker
          value={d.icon}
          name={d.name}
          open={iconOpen}
          onPick={(icon) => {
            setD({ ...d, icon });
            setIconOpen(false);
          }}
        />
        {!iconOpen && <span className="field-hint">แตะไอคอนเพื่อเลือกรูปที่ชอบ</span>}
      </div>
      {d.weeklyTarget !== null && (
        <fieldset className="field">
          <legend className="field-label">สัปดาห์ละกี่ครั้ง</legend>
          <div className="freq-row" role="group" aria-label="จำนวนครั้งต่อสัปดาห์">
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
          <span className="field-hint">ทำวันไหนก็ได้ วันที่ไม่ทำเป็นวันพัก ทำครบเป้าในสัปดาห์ได้ชิ้นทอง</span>
        </fieldset>
      )}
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
      <label className="field">
        <span className="field-label">เริ่มนับตั้งแต่วันที่</span>
        <input className="text-input" type="date" value={d.startDate} onChange={set('startDate')} required />
      </label>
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
  limits,
}: {
  habit: Habit;
  index: number;
  count: number;
  onEdit: () => void;
  limits: HabitLimits;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);
  const weekly = isWeekly(habit);
  const max = weekly ? limits.weekly : limits.daily;
  const appMax = weekly ? MAX_WEEKLY_HABITS : MAX_HABITS;
  // พักแล้วยังเกิน/เต็มเพดานของแพ็กเกจ = กลับมาใช้ทันทีไม่ได้ → เตือนก่อน (หมอนัท 2026-12-24)
  const pauseLocks = count - 1 >= max;
  const pause = () => void setHabitPaused(habit.id, true, undefined, limits);
  return (
    <li className="card habit-card">
      <div className="habit-card-main">
        <span className="habit-no" aria-hidden="true">
          {index + 1}
        </span>
        <div className="habit-body">
          <div className="habit-name">
            <HabitIcon habit={habit} size={26} className="habit-icon-inline" />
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
          <span className="card-links">
            <button
              type="button"
              className="link-btn"
              aria-label={`พัก ${habit.name} ไว้ก่อน`}
              onClick={() => (pauseLocks ? setConfirmPause(true) : pause())}
            >
              พักไว้
            </button>
            <button type="button" className="link-btn danger" onClick={() => setConfirmDelete(true)}>
              ลบ
            </button>
          </span>
        </div>
      <ConfirmDialog
        open={confirmDelete}
        title={`ลบ “${habit.name}”?`}
        confirmLabel="ลบเลย"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteHabit(habit.id);
        }}
      >
        <p className="warn">บันทึกการทำทั้งหมดของนิสัยนี้จะหายไปด้วย กู้คืนไม่ได้</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmPause}
        title={`พัก “${habit.name}” ไว้ก่อน?`}
        confirmLabel="พักไว้"
        onCancel={() => setConfirmPause(false)}
        onConfirm={() => {
          setConfirmPause(false);
          pause();
        }}
      >
        {/* ข้อความตามที่หมอนัทเลือก 2026-12-24 (ตัวเลขจริงจากแอป) */}
        <p>
          {max < appMax ? 'แบบฟรี' : 'Pro '}ใช้นิสัย{weekly ? 'รายสัปดาห์' : 'ทุกวัน'}ได้ {max} ข้อ ตอนนี้มี {count} ข้อ
          ถ้าพักข้อนี้ จะเอากลับมาใช้ได้เมื่อนิสัยที่ใช้อยู่ต่ำกว่า {max} ข้อ
          {max < appMax ? ' หรือต่ออายุ Pro' : ''} ประวัติการติ๊กไม่หาย
        </p>
      </ConfirmDialog>
    </li>
  );
}

type Editing = Habit | 'new-daily' | 'new-weekly' | null;

/** เลือกชุดนิสัยแนะนำ (ฟรี ไม่ต้องสมัคร Pro): เลือกชุด → ติ๊กข้อที่อยากได้ → เพิ่มทีเดียว */
function PackPicker({
  room,
  limits,
  existing,
  today,
  onClose,
}: {
  room: number;
  limits: HabitLimits;
  existing: Habit[];
  today: string;
  onClose: () => void;
}) {
  const [pack, setPack] = useState<HabitPack | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const names = new Set(existing.map((h) => h.name.trim()));

  const open = (p: HabitPack) => {
    let left = room;
    setPack(p);
    setMsg(null);
    setPicked(
      p.habits.map((t) => {
        if (names.has(t.name) || left <= 0) return false;
        left--;
        return true;
      }),
    );
  };
  const count = picked.filter(Boolean).length;

  const add = async () => {
    if (!pack) return;
    const n = await addTemplateHabits(
      pack.habits.filter((_, i) => picked[i]),
      today,
      undefined,
      limits,
    );
    setMsg(`เพิ่มแล้ว ${n} นิสัย ไปติ๊กได้ที่หน้าวันนี้`);
    setPack(null);
  };

  return (
    <div className="pack-picker">
      <div className="pack-head">
        <strong>{pack ? `${pack.icon} ${pack.title}` : 'ชุดนิสัยแนะนำ'}</strong>
        <button type="button" className="link-btn" onClick={pack ? () => setPack(null) : onClose}>
          {pack ? '‹ เลือกชุดอื่น' : 'ปิด'}
        </button>
      </div>
      {msg && <p className="msg msg-ok">{msg}</p>}
      {!pack ? (
        <ul className="pack-list">
          {HABIT_PACKS.map((p) => (
            <li key={p.id}>
              <button type="button" className="pack-card" onClick={() => open(p)}>
                <span className="pack-icon" aria-hidden="true">
                  {p.icon}
                </span>
                <span>
                  <strong>{p.title}</strong>
                  <span>{p.forWho}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="field-hint">{pack.forWho} · เลือกเฉพาะข้อที่อยากเริ่ม เริ่มน้อย ๆ ก็พอ</p>
          <ul className="pack-habits">
            {pack.habits.map((t, i) => {
              const has = names.has(t.name);
              const blocked = !picked[i] && count >= room;
              return (
                <li key={t.name}>
                  <label className={`check-row${has ? ' muted' : ''}`}>
                    <input
                      type="checkbox"
                      checked={picked[i] ?? false}
                      disabled={has || blocked}
                      onChange={(e) => setPicked(picked.map((v, k) => (k === i ? e.target.checked : v)))}
                    />
                    <HabitIcon habit={t} size={28} className="pack-habit-icon" />
                    <span>
                      <strong>{t.name}</strong>
                      <span className="pack-sub">
                        {has ? 'มีอยู่แล้ว' : t.miniVersion ? `${t.cue} · หากไม่ไหว: ${t.miniVersion}` : t.cue}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {room <= 0 ? (
            <p className="msg msg-err">
              นิสัยทุกวันครบ {limits.daily} ข้อแล้ว
              {limits.daily < PRO_LIMITS.daily ? ` (สมาชิก Pro ตั้งได้ ${PRO_LIMITS.daily} ข้อ)` : ' ลบหรือย้ายบางข้อก่อน'}
            </p>
          ) : (
            <button type="button" className="primary-btn" disabled={count === 0} onClick={() => void add()}>
              เพิ่ม {count} นิสัย
            </button>
          )}
        </>
      )}
      <p className="pack-disclaimer">{PACK_DISCLAIMER}</p>
    </div>
  );
}

/** โซนของนิสัยแต่ละกลุ่ม: สีต่างกัน มีภาพตัวอย่าง รายการ และปุ่มเพิ่มของตัวเอง */
function Zone({
  weekly,
  list,
  editing,
  setEditing,
  save,
  today,
  onCancelNew,
  limits,
  onPickKeep,
}: {
  onCancelNew?: () => void;
  onPickKeep?: () => void;
  limits: HabitLimits;
  weekly: boolean;
  list: Habit[];
  editing: Editing;
  setEditing: (e: Editing) => void;
  save: (d: Draft) => Promise<void>;
  today: string;
}) {
  const max = weekly ? limits.weekly : limits.daily;
  const appMax = weekly ? MAX_WEEKLY_HABITS : MAX_HABITS;
  const full = list.length >= max;
  // แพ็กเกจฟรีเต็มแล้ว แต่ Pro ยังเพิ่มได้
  const proMore = full && max < appMax;
  // ข้อที่จะเพิ่มต่อไปเป็นข้อ 8 ขึ้นไป = ช่องเสริม (กรอบเส้นประจาง ๆ ยังกดได้ตามปกติ)
  const optionalSlot = !weekly && list.length + 1 >= OPTIONAL_FROM;
  const newKey = weekly ? 'new-weekly' : 'new-daily';
  const preview = weekly ? (
    <span className="zone-preview">
      {(list.length ? list : [null]).map((h, k) => {
        const n = h ? h.weeklyTarget! : 3;
        return (
          <Jigsaw
            key={h?.id ?? k}
            layout={[n]}
            slots={Array.from({ length: n }, () => (h ? 'gold' : 'todo') as 'gold' | 'todo')}
            px={60}
            stars="last"
            still
            label=""
          />
        );
      })}
    </span>
  ) : (
    <span className="zone-preview">
      <Jigsaw
        layout={puzzleLayout(list.length)}
        slots={list.length ? list.map(() => 'done' as const) : ['todo']}
        px={60}
        still
        label=""
      />
    </span>
  );
  return (
    <section className={`zone ${weekly ? 'zone-weekly' : 'zone-daily'}`} aria-label={weekly ? 'นิสัยรายสัปดาห์' : 'นิสัยทุกวัน'}>
      <header className="zone-head">
        <div className="zone-title">
          <h2>{weekly ? 'นิสัยรายสัปดาห์' : 'นิสัยทุกวัน'}</h2>
          <p>{weekly ? 'ต่อเป็นภาพสัปดาห์นี้ ทำครบเป้าได้ชิ้นทอง' : 'ทำทุกวัน ต่อเป็นภาพวันนี้'}</p>
          <span className="zone-count">
            {list.length} / {max}
          </span>
        </div>
        {preview}
      </header>

      {list.length > appMax && (
        <div className="msg msg-err over-limit" role="alert">
          <p>
            ตอนนี้มีนิสัย{weekly ? 'รายสัปดาห์' : 'ทุกวัน'} {list.length} ข้อ เกิน {appMax} ข้อ (อาจมาจากการรวมข้อมูลตอนเข้าสู่ระบบ)
            {weekly ? '' : ` ภาพวันนี้นับได้แค่ ${appMax} ข้อแรก`}
          </p>
          {onPickKeep && (
            <button type="button" className="secondary-btn" onClick={onPickKeep}>
              เลือกข้อที่จะใช้ต่อ
            </button>
          )}
        </div>
      )}

      {list.length === 0 && editing !== newKey && (
        <p className="zone-empty">
          {weekly ? 'เช่น ออกกำลังกายจริงจัง สัปดาห์ละ 3 ครั้ง วันที่ไม่ได้ทำคือวันพัก' : 'เช่น ดื่มน้ำ 1 แก้ว หลังตื่นนอน'}
        </p>
      )}

      <ul className="habit-manage-list">
        {list.map((h, i) =>
          editing && typeof editing === 'object' && editing.id === h.id ? (
            <li key={h.id}>
              <HabitForm initial={toDraft(h)} title="แก้นิสัย" onSave={save} onCancel={() => setEditing(null)} />
            </li>
          ) : (
            <HabitCard key={h.id} habit={h} index={i} count={list.length} onEdit={() => setEditing(h)} limits={limits} />
          ),
        )}
      </ul>

      {editing === newKey ? (
        <HabitForm
          initial={emptyDraft(today, weekly)}
          title={weekly ? 'นิสัยรายสัปดาห์ใหม่' : 'นิสัยทุกวันใหม่'}
          onSave={save}
          onCancel={() => {
            setEditing(null);
            onCancelNew?.();
          }}
        />
      ) : (
        <>
          <button
            type="button"
            className={`zone-add${optionalSlot && !full ? ' zone-add-optional' : ''}`}
            disabled={full}
            onClick={() => setEditing(newKey)}
          >
            {full
              ? `ครบ ${max} ข้อแล้ว`
              : optionalSlot
                ? `+ ข้อ ${list.length + 1} (ถ้ายังไหว)`
                : weekly
                  ? '+ เพิ่มนิสัยรายสัปดาห์'
                  : '+ เพิ่มนิสัยทุกวัน'}
          </button>
          {proMore && (
            <p className="zone-pro-more">
              แบบฟรีตั้งได้{weekly ? 'รายสัปดาห์' : 'ทุกวัน'} {max} ข้อ · สมาชิก Pro ตั้งได้ {appMax} ข้อ
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** นิสัยที่พักไว้: ไม่อยู่ในหน้าวันนี้ ไม่นับเพดาน กลับมาใช้ได้เมื่อกลุ่มยังไม่เต็ม (หมอนัท 2026-12-24) */
function PausedSection({ paused, room, limits }: { paused: Habit[]; room: { daily: number; weekly: number }; limits: HabitLimits }) {
  const [err, setErr] = useState<string | null>(null);
  if (paused.length === 0) return null;
  return (
    <section className="card paused-zone" aria-labelledby="paused-zone-title">
      <h2 id="paused-zone-title">พักไว้ {paused.length} ข้อ</h2>
      <p className="field-hint">ไม่อยู่ในหน้าวันนี้ ประวัติการติ๊กยังอยู่ กลับมาใช้ได้เมื่อยังมีที่ว่าง</p>
      <ul className="paused-list">
        {paused.map((h) => {
          const full = (isWeekly(h) ? room.weekly : room.daily) <= 0;
          return (
            <li key={h.id} className="paused-item">
              <HabitIcon habit={h} size={24} />
              <span className="paused-name">
                {h.name}
                <small>{isWeekly(h) ? `รายสัปดาห์ ${h.weeklyTarget} ครั้ง` : 'ทุกวัน'}</small>
              </span>
              <button
                type="button"
                className="secondary-btn"
                disabled={full}
                onClick={() => {
                  setErr(null);
                  setHabitPaused(h.id, false, undefined, limits).catch((e) =>
                    setErr(e instanceof HabitLimitError ? e.message : 'กลับมาใช้ไม่ได้ ลองใหม่อีกครั้ง'),
                  );
                }}
              >
                {full ? 'เต็มแล้ว' : 'กลับมาใช้'}
              </button>
            </li>
          );
        })}
      </ul>
      {paused.some((h) => (isWeekly(h) ? room.weekly : room.daily) <= 0) && (
        <p className="field-hint">กลุ่มที่เต็มแล้ว กด “พักไว้” ข้ออื่นก่อน จึงจะกลับมาใช้ข้อนี้ได้</p>
      )}
      {err && <p className="msg msg-err">{err}</p>}
    </section>
  );
}

export function HabitsPage() {
  const today = useToday();
  const habits = useLiveQuery(() => db.habits.orderBy('order').toArray(), []);
  const [editing, setEditing] = useState<Editing>(null);
  useUnsavedWork(editing !== null);
  // เป้ารายสัปดาห์เป็นทางเลือก: ซ่อนโซนไว้จนกว่าจะมีนิสัยรายสัปดาห์ หรือกดเปิดเอง
  const [showWeekly, setShowWeekly] = useState(false);
  const [showPacks, setShowPacks] = useState(false);
  const packButton = useRef<HTMLButtonElement>(null);
  const limits = habitLimits(useProForLimits());
  const [picking, setPicking] = useState(false);

  if (!habits) return null;
  const active = activeHabits(habits);
  const paused = habits.filter(isPaused);
  const daily = active.filter((h) => !isWeekly(h));
  const weekly = active.filter((h) => isWeekly(h));
  // ภาพวันนี้รับได้สูงสุดตามเพดานของแอป (10/5) คนที่เกินเพดานแพ็กเกจฟรีแต่ไม่เกินนี้ ใช้ต่อได้ตามปกติ ไม่ต้องเลือก
  const over = habitsOverLimit(habits, PRO_LIMITS);
  const canPick = over.daily > 0 || over.weekly > 0;

  const save = async (d: Draft) => {
    const base: Habit =
      editing && typeof editing === 'object'
        ? editing
        : {
            id: newId(),
            name: '',
            cue: '',
            miniVersion: '',
            startDate: today,
            order: habits.length ? Math.max(...habits.map((h) => h.order)) + 1 : 0,
          };
    await saveHabit({
      ...base,
      name: d.name.trim(),
      cue: d.cue.trim(),
      miniVersion: d.miniVersion.trim(),
      place: d.place.trim() || undefined,
      bundle: d.bundle.trim() || undefined,
      startDate: d.startDate,
      weeklyTarget: d.weeklyTarget ?? undefined,
      icon: d.icon ?? undefined,
    }, undefined, limits);
    setEditing(null);
  };

  return (
    <section>
      <header className="page-head">
        <div>
          <p className="page-date">
            ทุกวัน {daily.length}/{limits.daily}
            {weekly.length > 0 && ` · รายสัปดาห์ ${weekly.length}/${limits.weekly}`}
          </p>
          <h1>นิสัย</h1>
        </div>
      </header>

      <HabitIdentity />

      <p className="field-hint center habits-tip">
        เริ่มน้อย ๆ ค่อย ๆ เพิ่มทีละนิด
        <br />
        สำคัญที่ความสม่ำเสมอ
      </p>

      <Zone
        weekly={false}
        limits={limits}
        list={daily}
        editing={editing}
        setEditing={setEditing}
        save={save}
        today={today}
        onPickKeep={canPick ? () => setPicking(true) : undefined}
      />
      {weekly.length > 0 || showWeekly || editing === 'new-weekly' ? (
        <Zone
          weekly
          limits={limits}
          list={weekly}
          editing={editing}
          setEditing={setEditing}
          save={save}
          today={today}
          onCancelNew={() => weekly.length === 0 && setShowWeekly(false)}
          onPickKeep={canPick ? () => setPicking(true) : undefined}
        />
      ) : (
        <button
          type="button"
          className="weekly-optin"
          onClick={() => {
            setShowWeekly(true);
            setEditing('new-weekly');
          }}
        >
          <strong>+ ตั้งเป้ารายสัปดาห์</strong>
          <span>ไม่บังคับ · เช่น ออกกำลังกายสัปดาห์ละ 3 ครั้ง</span>
        </button>
      )}

      <PausedSection
        paused={paused}
        room={{ daily: limits.daily - daily.length, weekly: limits.weekly - weekly.length }}
        limits={limits}
      />

      <KeepHabitsPicker
        open={picking && canPick}
        habits={active}
        limits={PRO_LIMITS}
        onCancel={() => setPicking(false)}
        onConfirm={(ids) => {
          setPicking(false);
          void pauseOverLimit(PRO_LIMITS, new Set(ids));
        }}
      />

      <div>
        <button
          ref={packButton}
          type="button"
          className="link-btn pack-open"
          aria-expanded={showPacks}
          aria-controls="habit-packs"
          aria-describedby="habit-packs-optional"
          onClick={() => setShowPacks(!showPacks)}
        >
          เลือกจากชุดนิสัยแนะนำ
        </button>
        <span id="habit-packs-optional" className="optional-tag">ไม่บังคับ</span>
        <div id="habit-packs" hidden={!showPacks}>
          {showPacks && (
            <PackPicker
              room={limits.daily - daily.length}
              limits={limits}
              existing={habits}
              today={today}
              onClose={() => {
                setShowPacks(false);
                packButton.current?.focus();
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
