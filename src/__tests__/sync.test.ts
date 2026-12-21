import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteHabit, JigsawDB, moveHabit, pressHabit, saveDiary, saveHabit, seedIfNeeded, setIdentity } from '../db/db';
import { restoreBackup, readAllData } from '../db/backup';
import { attachAccount, cloudDeletedElsewhere, detachAccount, syncOnce, type Remote, type RemoteRow } from '../sync/engine';
import { buildBackup, parseBackup } from '../lib/backup';

/** คลาวด์จำลอง: เหมือน Supabase + trigger LWW */
class FakeRemote implements Remote {
  rows = new Map<string, Required<RemoteRow>>();
  private clock = 0;
  async push(rows: RemoteRow[]) {
    for (const r of rows) {
      const id = `${r.tbl}|${r.key}`;
      const old = this.rows.get(id);
      if (old && r.client_ts < old.client_ts) continue;
      this.rows.set(id, { ...r, updated_at: String(++this.clock).padStart(10, '0') });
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
  async countAll() {
    return this.rows.size;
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

describe('cloudDeletedElsewhere', () => {
  it('เครื่องที่เคยซิงก์แล้ว เจอคลาวด์ว่าง = ถูกลบจากอีกเครื่อง', async () => {
    const remote = new FakeRemote();
    const phone = newDb();
    await seedIfNeeded(phone, TODAY);
    await attachAccount(remote, 'u1', phone);
    expect(await cloudDeletedElsewhere(remote, phone)).toBe(false);
    await remote.deleteAll();
    expect(await cloudDeletedElsewhere(remote, phone)).toBe(true);
  });
  it('ยังไม่เคยดึงจากคลาวด์ (ไม่มี syncCursor) ไม่ถือว่าถูกลบ', async () => {
    const remote = new FakeRemote();
    expect(await cloudDeletedElsewhere(remote, newDb())).toBe(false);
  });
});
