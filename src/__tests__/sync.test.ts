import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteHabit, JigsawDB, moveHabit, pressHabit, saveDiary, saveHabit, seedIfNeeded, setIdentity } from '../db/db';
import { restoreBackup, readAllData } from '../db/backup';
import { attachAccount, checkCloud, detachAccount, resendAll, syncOnce, type Remote, type RemoteRow } from '../sync/engine';
import { buildBackup, parseBackup } from '../lib/backup';

/** คลาวด์จำลอง: เหมือน Supabase + trigger LWW */
class FakeRemote implements Remote {
  rows = new Map<string, Required<RemoteRow>>();
  mark: string | null = null;
  private clock = 0;
  async push(rows: RemoteRow[]) {
    for (const r of rows) {
      const id = `${r.tbl}|${r.key}`;
      const old = this.rows.get(id);
      if (old && r.client_ts < old.client_ts) continue;
      this.rows.set(id, { ...r, updated_at: new Date((this.clock = Math.max(this.clock + 1, Date.now()))).toISOString() });
    }
  }
  async pull(since: string | null) {
    return [...this.rows.values()]
      .filter((r) => since === null || r.updated_at > since)
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  }
  async hasAnyData() {
    return [...this.rows.values()].some((r) => !r.deleted);
  }
  async deleteAll() {
    this.rows.clear();
  }
  async newest() {
    return [...this.rows.values()].map((r) => r.updated_at).sort().at(-1) ?? null;
  }
  async deletedMark() {
    return this.mark;
  }
}

let n = 0;
const newDb = () => new JigsawDB(`sync-${n++}`);
const TODAY = '2026-12-10';
const sorted = <T,>(xs: T[]) => [...xs].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
async function snapshot(db: JigsawDB) {
  const d = await readAllData(db);
  return { ...d, habits: sorted(d.habits), logs: sorted(d.logs), diaries: sorted(d.diaries) };
}

let remote: FakeRemote;
beforeEach(() => {
  remote = new FakeRemote();
});

describe('ซิงก์ข้ามเครื่อง', () => {
  it('เครื่องแรกที่ล็อกอินส่งข้อมูลขึ้น เครื่องที่สอง (ยังไม่เคยใช้) ได้ข้อมูลเดียวกัน ไม่มีนิสัยตัวอย่างซ้ำ', async () => {
    const phone = newDb();
    await seedIfNeeded(phone, TODAY);
    const [h] = await phone.habits.orderBy('order').toArray();
    await pressHabit(h.id, TODAY, 'short', phone);
    await attachAccount(remote, 'u1', phone);

    const laptop = newDb();
    await seedIfNeeded(laptop, TODAY); // มีนิสัยตัวอย่าง 5 อันของตัวเอง
    await attachAccount(remote, 'u1', laptop);

    expect(await laptop.habits.count()).toBe(5);
    expect(await snapshot(laptop)).toEqual(await snapshot(phone));
  });

  it('ติ๊ก / undo / ไดอารี่ ในเครื่องหนึ่ง ไปโผล่อีกเครื่อง', async () => {
    const a = newDb();
    const b = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    await attachAccount(remote, 'u1', b);
    const habits = await b.habits.orderBy('order').toArray();

    await pressHabit(habits[1].id, TODAY, 'full', b);
    await saveDiary({ date: TODAY, oneLine: 'ดีมาก' }, b);
    await syncOnce(remote, b);
    await syncOnce(remote, a);
    expect(await snapshot(a)).toEqual(await snapshot(b));
    expect(await a.logs.count()).toBe(2); // ยืดเส้น + เขียนไดอารี่อัตโนมัติ

    await pressHabit(habits[1].id, TODAY, 'full', a); // undo ในเครื่อง a
    await syncOnce(remote, a);
    await syncOnce(remote, b);
    expect(await b.logs.get([habits[1].id, TODAY])).toBeUndefined();
  });

  it('แก้ชนกัน: อันที่แก้ทีหลังชนะ และไม่ทับของในเครื่องที่ยังไม่ได้ส่ง', async () => {
    const a = newDb();
    const b = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    await attachAccount(remote, 'u1', b);
    const [h] = await a.habits.orderBy('order').toArray();

    await pressHabit(h.id, TODAY, 'full', a);
    await new Promise((r) => setTimeout(r, 5));
    await pressHabit(h.id, TODAY, 'short', b); // ทีหลัง
    await syncOnce(remote, b);
    await syncOnce(remote, a); // a ส่ง full ที่เก่ากว่า → คลาวด์ไม่รับ แล้วดึง short ลงมา
    await syncOnce(remote, b);
    expect((await a.logs.get([h.id, TODAY]))?.kind).toBe('short');
    expect((await b.logs.get([h.id, TODAY]))?.kind).toBe('short');
  });

  it('เครื่องที่มีข้อมูลจริงอยู่แล้วตอนล็อกอิน จะรวมกับคลาวด์ ไม่ถูกลบ นิสัยชื่อซ้ำรวมเป็นอันเดียว', async () => {
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    const b = newDb();
    await seedIfNeeded(b, TODAY);
    const [hb] = await b.habits.orderBy('order').toArray();
    await pressHabit(hb.id, TODAY, 'full', b); // b ใช้งานจริงแล้ว
    await attachAccount(remote, 'u1', b);
    await syncOnce(remote, a);
    expect(await b.habits.count()).toBe(5); // ไม่เกินขีดจำกัด (เดิมได้ 10)
    expect(await a.habits.count()).toBe(5);
    const kept = (await a.habits.toArray()).find((h) => h.name === hb.name)!;
    expect(await a.logs.get([kept.id, TODAY])).toBeTruthy(); // การติ๊กไม่หาย
    expect(await snapshot(a)).toEqual(await snapshot(b));
  });

  it('ล็อกอินกลับหลังกดเล่นตอนออกจากระบบ: ถามก่อน แล้วทำตามที่เลือก', async () => {
    const setup = async () => {
      const r = new FakeRemote();
      const a = newDb();
      await seedIfNeeded(a, TODAY);
      await attachAccount(r, 'u1', a);
      const play = newDb();
      await seedIfNeeded(play, TODAY);
      const [h] = await play.habits.orderBy('order').toArray();
      await pressHabit(h.id, TODAY, 'full', play);
      return { r, a, play };
    };

    // ยกเลิก → ไม่แตะอะไรเลย ยังไม่ผูก
    {
      const { r, play } = await setup();
      const before = await snapshot(play);
      const cloudBefore = r.rows.size;
      let asked: unknown = null;
      const ok = await attachAccount(r, 'u1', play, async (s) => {
        asked = s;
        return 'cancel';
      });
      expect(ok).toBe(false);
      expect(asked).toEqual({ habits: 5, days: 1, diaries: 0 });
      expect(await snapshot(play)).toEqual(before);
      expect(r.rows.size).toBe(cloudBefore);
    }
    // ใช้คลาวด์ → ของที่เล่นหายจากเครื่อง ไม่ขึ้นคลาวด์
    {
      const { r, a, play } = await setup();
      expect(await attachAccount(r, 'u1', play, async () => 'cloud')).toBe(true);
      expect(await snapshot(play)).toEqual(await snapshot(a));
      expect(await play.logs.count()).toBe(0);
    }
    // รวม → เหมือนเดิม
    {
      const { r, play } = await setup();
      await attachAccount(r, 'u1', play, async () => 'merge');
      expect(await play.habits.count()).toBe(5);
      expect(await play.logs.count()).toBe(1);
    }
  });

  it('ไม่ถาม ถ้าคลาวด์ยังว่าง หรือในเครื่องยังไม่เคยใช้', async () => {
    const ask = async () => {
      throw new Error('ไม่ควรถาม');
    };
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    const [h] = await a.habits.orderBy('order').toArray();
    await pressHabit(h.id, TODAY, 'full', a);
    await attachAccount(remote, 'u1', a, ask); // คลาวด์ว่าง
    const b = newDb();
    await seedIfNeeded(b, TODAY);
    await attachAccount(remote, 'u1', b, ask); // เครื่องใหม่ยังไม่เคยใช้
    expect(await snapshot(b)).toEqual(await snapshot(a));
  });

  it('เพิ่ม/แก้นิสัยเองแต่ยังไม่ติ๊ก แล้วล็อกอิน → ถามก่อน ไม่แทนที่เงียบ ๆ', async () => {
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a); // คลาวด์มีข้อมูลแล้ว

    // เพิ่มนิสัยใหม่ 1 ข้อ
    const b = newDb();
    await seedIfNeeded(b, TODAY);
    await saveHabit({ id: 'mine', name: 'นั่งสมาธิ 5 นาที', cue: '', miniVersion: '', startDate: TODAY, order: 5 }, b);
    let asked: unknown = null;
    const ok = await attachAccount(remote, 'u1', b, async (s) => {
      asked = s;
      return 'merge';
    });
    expect(ok).toBe(true);
    expect(asked).toEqual({ habits: 6, days: 0, diaries: 0 });
    expect((await b.habits.toArray()).some((h) => h.name === 'นั่งสมาธิ 5 นาที')).toBe(true);

    // แก้ชื่อนิสัยตั้งต้น
    const c = newDb();
    await seedIfNeeded(c, TODAY);
    const [h] = await c.habits.orderBy('order').toArray();
    await saveHabit({ ...h, name: 'ดื่มน้ำ 2 แก้ว' }, c);
    let askedC = false;
    await attachAccount(remote, 'u1', c, async () => {
      askedC = true;
      return 'cancel';
    });
    expect(askedC).toBe(true);
    expect((await c.habits.toArray()).some((x) => x.name === 'ดื่มน้ำ 2 แก้ว')).toBe(true);

    // ลบนิสัยตั้งต้นไป 1 ข้อ
    const d = newDb();
    await seedIfNeeded(d, TODAY);
    const [hd] = await d.habits.orderBy('order').toArray();
    await deleteHabit(hd.id, d);
    let askedD = false;
    await attachAccount(remote, 'u1', d, async () => {
      askedD = true;
      return 'cloud';
    });
    expect(askedD).toBe(true);
    // ใช้คลาวด์ = นิสัยตั้งต้นครบ + ข้อที่ b รวมขึ้นไป
    expect((await d.habits.toArray()).map((x) => x.name).sort()).toEqual((await b.habits.toArray()).map((x) => x.name).sort());
  });

  it('เปลี่ยนตัวตนอย่างเดียว แล้วล็อกอิน → ถามก่อน', async () => {
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    const b = newDb();
    await seedIfNeeded(b, TODAY);
    await setIdentity('เป็นคนนอนเร็ว', b);
    let asked: unknown = null;
    await attachAccount(remote, 'u1', b, async (s) => {
      asked = s;
      return 'cancel';
    });
    expect(asked).toEqual({ habits: 5, days: 0, diaries: 0, identity: true });
  });

  it('สลับลำดับนิสัยตั้งต้นอย่างเดียว ยังนับว่าไม่เคยใช้ (ไม่ถาม)', async () => {
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    const b = newDb();
    await seedIfNeeded(b, '2026-12-01');
    const [h] = await b.habits.orderBy('order').toArray();
    await moveHabit(h.id, 1, b);
    await attachAccount(remote, 'u1', b, async () => {
      throw new Error('ไม่ควรถาม');
    });
    expect(await snapshot(b)).toEqual(await snapshot(a));
  });

  it('กู้คืนจากไฟล์ตอนล็อกอินอยู่ → คลาวด์และอีกเครื่องตรงกับไฟล์', async () => {
    const a = newDb();
    const b = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    await attachAccount(remote, 'u1', b);

    const other = newDb();
    await seedIfNeeded(other, '2026-01-01');
    const file = parseBackup(JSON.stringify(buildBackup(await readAllData(other))));
    await restoreBackup(file, a);
    await syncOnce(remote, a);
    await syncOnce(remote, b);
    expect(await snapshot(b)).toEqual(await snapshot(other));
  });

  it('ออกจากระบบล้างข้อมูลในเครื่อง แต่ข้อมูลยังอยู่บนคลาวด์', async () => {
    const a = newDb();
    await seedIfNeeded(a, TODAY);
    await attachAccount(remote, 'u1', a);
    const before = await snapshot(a);
    await detachAccount(remote, a);
    expect(await a.habits.count()).toBe(0);
    await attachAccount(remote, 'u1', a);
    expect(await snapshot(a)).toEqual(before);
  });
});

describe('คลาวด์ว่างหรือย้อนกลับไป', () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));
  async function linked() {
    const phone = newDb();
    await seedIfNeeded(phone, TODAY);
    await attachAccount(remote, 'u1', phone);
    return phone;
  }

  it('เจ้าของกดลบจากอีกเครื่อง = deleted; เครื่องที่ผูกใหม่หลังลบไม่โดน', async () => {
    const phone = await linked();
    expect(await checkCloud(remote, phone)).toBe('ok');
    remote.mark = 'del-1';
    await remote.deleteAll();
    expect(await checkCloud(remote, phone)).toBe('deleted');

    const fresh = await linked();
    expect(await checkCloud(remote, fresh)).toBe('ok');
    await remote.deleteAll(); // คราวนี้คลาวด์หายเอง
    expect(await checkCloud(remote, fresh)).toBe('behind');
    remote.mark = 'del-2'; // กดลบอีกครั้ง
    expect(await checkCloud(remote, fresh)).toBe('deleted');
  });

  it('คลาวด์ว่างเองโดยไม่มีใครกดลบ → ไม่ล้าง ส่งขึ้นใหม่ครบ', async () => {
    const phone = await linked();
    const before = await snapshot(phone);
    await remote.deleteAll();
    expect(await checkCloud(remote, phone)).toBe('behind');
    await resendAll(remote, phone);
    expect(await snapshot(phone)).toEqual(before);
    expect(await checkCloud(remote, phone)).toBe('ok');
    const other = newDb();
    await attachAccount(remote, 'u1', other);
    expect(await snapshot(other)).toEqual(before);
  });

  it('กู้คลาวด์จากไฟล์สำรองเก่า → ส่วนที่ขาดและที่แก้หลังสำรองกลับขึ้นไป ไม่ทับของที่อีกเครื่องแก้ทีหลัง', async () => {
    const a = await linked();
    const b = newDb();
    await attachAccount(remote, 'u1', b);
    await saveDiary({ date: '2026-12-09', oneLine: 'ก่อนสำรอง' }, a);
    await syncOnce(remote, a);
    const backup = new Map(structuredClone([...remote.rows]));
    await tick();
    await saveDiary({ date: '2026-12-09', oneLine: 'แก้หลังสำรอง' }, a);
    await saveDiary({ date: TODAY, oneLine: 'หลังสำรอง' }, a);
    await syncOnce(remote, a);
    await syncOnce(remote, b);
    remote.rows = backup;
    expect(await checkCloud(remote, a)).toBe('behind');

    // b เปิดก่อนและแก้ตัวตนหลังกู้ → คลาวด์มีแถวใหม่แล้ว a จึงรู้จากสัญญาณเท่านั้น (force)
    await tick();
    await setIdentity('จาก b หลังกู้', b);
    await syncOnce(remote, b);
    expect(await checkCloud(remote, a)).toBe('ok');
    expect(await checkCloud(remote, a, true)).toBe('behind');
    await resendAll(remote, a);

    const fresh = newDb();
    await attachAccount(remote, 'u1', fresh);
    expect((await fresh.diaries.get('2026-12-09'))?.oneLine).toBe('แก้หลังสำรอง');
    expect((await fresh.diaries.get(TODAY))?.oneLine).toBe('หลังสำรอง');
    expect((await readAllData(fresh)).identity).toBe('จาก b หลังกู้');
    expect((await readAllData(a)).identity).toBe('จาก b หลังกู้');
  });

  // เหมือน supabase/restore/one-user.sql: เติมแถวที่หาย/ถูกลบด้วย client_ts เดิม ไม่ทับแถวที่ยังใช้อยู่
  async function restoreOneUser(backup: Map<string, Required<RemoteRow>>) {
    const rows = [...backup.values()].filter((r) => !r.deleted && (remote.rows.get(`${r.tbl}|${r.key}`)?.deleted ?? true));
    await remote.push(
      rows.map((r) => ({ ...r, client_ts: Math.max(r.client_ts, remote.rows.get(`${r.tbl}|${r.key}`)?.client_ts ?? 0) })),
    );
  }

  it('กู้เฉพาะคน: นิสัยที่ลบไปกลับมาทุกเครื่อง และของที่แก้หลังสำรองไม่ถูกทับ', async () => {
    const a = await linked();
    const b = newDb();
    const [h] = await a.habits.toArray();
    await pressHabit(h.id, '2026-12-09', 'full', a);
    await saveDiary({ date: '2026-12-09', oneLine: 'ก่อนสำรอง' }, a);
    await syncOnce(remote, a);
    await attachAccount(remote, 'u1', b);
    const backup = structuredClone(remote.rows);
    await tick();
    await deleteHabit(h.id, a);
    await saveDiary({ date: '2026-12-09', oneLine: 'แก้หลังสำรอง' }, a);
    await syncOnce(remote, a);
    await tick();
    await restoreOneUser(backup);
    // b ยังไม่ได้เปิดตั้งแต่ก่อนลบ
    for (const d of [a, b, a]) {
      expect(await checkCloud(remote, d, true)).toBe('behind');
      await resendAll(remote, d);
    }
    for (const d of [a, b]) {
      expect((await d.habits.get(h.id))?.name).toBe(h.name);
      expect((await d.logs.get([h.id, '2026-12-09']))?.kind).toBe('full');
      expect((await d.diaries.get('2026-12-09'))?.oneLine).toBe('แก้หลังสำรอง');
    }
  });

  it('กู้เฉพาะคน: คลาวด์หาย แต่เครื่องยังมีของใหม่กว่าไฟล์สำรอง → ของใหม่ชนะ', async () => {
    const a = await linked();
    await saveDiary({ date: '2026-12-09', oneLine: 'ก่อนสำรอง' }, a);
    await syncOnce(remote, a);
    const backup = structuredClone(remote.rows);
    await tick();
    await saveDiary({ date: '2026-12-09', oneLine: 'แก้หลังสำรอง' }, a);
    await syncOnce(remote, a);
    await remote.deleteAll();
    await tick();
    await restoreOneUser(backup);
    expect(await checkCloud(remote, a, true)).toBe('behind');
    await resendAll(remote, a);
    expect((await a.diaries.get('2026-12-09'))?.oneLine).toBe('แก้หลังสำรอง');
    expect(remote.rows.get('diaries|2026-12-09')?.data).toMatchObject({ oneLine: 'แก้หลังสำรอง' });
  });

  it('ของที่แก้ในเครื่องแต่ยังไม่ได้ส่ง ไม่หายตอนส่งขึ้นใหม่', async () => {
    const a = await linked();
    const [h] = await a.habits.toArray();
    await tick();
    await deleteHabit(h.id, a);
    await saveDiary({ date: TODAY, oneLine: 'ยังไม่ได้ส่ง' }, a);
    await resendAll(remote, a);
    expect(remote.rows.get(`habits|${h.id}`)?.deleted).toBe(true);
    expect(await a.habits.get(h.id)).toBeUndefined();
    expect((await a.diaries.get(TODAY))?.oneLine).toBe('ยังไม่ได้ส่ง');
  });

  it('ถามเครื่องหมายไม่ได้ (เน็ตมีปัญหา) → error ไม่เดาว่าถูกลบ', async () => {
    const phone = await linked();
    await remote.deleteAll();
    remote.deletedMark = () => Promise.reject(new Error('network'));
    await expect(checkCloud(remote, phone)).rejects.toThrow('network');
  });

  it('ยังไม่เคยดึงจากคลาวด์ (ไม่มี syncCursor) ไม่ถือว่าผิดปกติ', async () => {
    expect(await checkCloud(remote, newDb())).toBe('ok');
  });
});

describe('รวมข้อมูลแล้วเกินเพดาน → เลือกข้อที่ใช้ต่อ ข้อที่เหลือพักไว้ (หมอนัท 2026-12-24)', () => {
  const LIMITS = { daily: 10, weekly: 5 };
  async function addDaily(db: JigsawDB, names: string[], start = 0) {
    for (let i = 0; i < names.length; i++) {
      await saveHabit({ id: `${names[i]}-id`, name: names[i], cue: '', miniVersion: '', startDate: TODAY, order: start + i }, db);
    }
  }

  async function twoDevices() {
    const a = newDb();
    await addDaily(a, Array.from({ length: 8 }, (_, i) => `A${i}`));
    await attachAccount(remote, 'u1', a);
    const b = newDb();
    await addDaily(b, Array.from({ length: 8 }, (_, i) => `B${i}`), 100);
    return { a, b };
  }

  it('ไม่ถามและไม่พักอะไร ถ้ารวมแล้วไม่เกิน', async () => {
    const a = newDb();
    await addDaily(a, ['ดื่มน้ำ']);
    await attachAccount(remote, 'u1', a);
    const b = newDb();
    await addDaily(b, ['เดิน']);
    await attachAccount(remote, 'u1', b, async () => 'merge', {
      limits: LIMITS,
      ask: async () => {
        throw new Error('ไม่ควรถาม');
      },
    });
    expect((await b.habits.toArray()).filter((h) => h.paused)).toHaveLength(0);
  });

  it('รวม 8 + 8 = 16 → ถาม แล้วพักข้อที่ไม่ได้เลือก 6 ข้อ ไม่ลบ ประวัติการติ๊กยังอยู่ และซิงก์ไปอีกเครื่อง', async () => {
    const { a, b } = await twoDevices();
    await pressHabit('B7-id', TODAY, 'full', b);
    let asked: string[] = [];
    await attachAccount(remote, 'u1', b, async () => 'merge', {
      limits: LIMITS,
      ask: async (habits) => {
        asked = habits.map((h) => h.name);
        // เลือก B ทั้งหมด + A0, A1
        return habits.filter((h) => h.name.startsWith('B') || h.name === 'A0' || h.name === 'A1').map((h) => h.id);
      },
    });
    expect(asked).toHaveLength(16);
    const all = await b.habits.toArray();
    expect(all).toHaveLength(16);
    const paused = all.filter((h) => h.paused).map((h) => h.name).sort();
    expect(paused).toEqual(['A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
    expect(await b.logs.get(['B7-id', TODAY])).toBeTruthy();
    await syncOnce(remote, a);
    expect((await a.habits.toArray()).filter((h) => h.paused)).toHaveLength(6);
  });

  it('ไม่ส่งตัวถาม = พักข้อท้าย ๆ ตามลำดับ', async () => {
    const { b } = await twoDevices();
    await attachAccount(remote, 'u1', b, async () => 'merge', { limits: LIMITS });
    const active = (await b.habits.orderBy('order').toArray()).filter((h) => !h.paused);
    expect(active).toHaveLength(10);
  });

  it('เลือก "ใช้ข้อมูลบนคลาวด์" ไม่ถามเรื่องเพดาน', async () => {
    const { b } = await twoDevices();
    await attachAccount(remote, 'u1', b, async () => 'cloud', {
      limits: LIMITS,
      ask: async () => {
        throw new Error('ไม่ควรถาม');
      },
    });
    expect(await b.habits.count()).toBe(8);
  });
});
