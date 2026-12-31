import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeHandler, MAX_TRIES, type AdminClient } from './handler.ts';
import { mockAllowed, mockSlipOk } from './mock.ts';

const NOW = new Date('2026-12-15T10:00:00Z');
const SECRET = 'a'.repeat(64);
const paid = {
  success: true,
  data: {
    transRef: 'REF1', transDate: '20261215', transTime: '15:30:00', amount: 299,
    receivingBank: '014', receiver: { account: { type: 'BANKAC', value: 'xxx-x-x2571-x' } },
  },
};
const hex = (o: unknown) => '\\x' + Buffer.from(JSON.stringify(o)).toString('hex');

type Answer = { data: unknown; error: { message: string } | null };
let rpc: Record<string, (args: Record<string, unknown>) => Answer>;
let calls: string[];
let inserts: Record<string, unknown>[];
let updates: { patch: Record<string, unknown>; where: Record<string, unknown> }[];
let env: Record<string, string>;
let slipok: ReturnType<typeof vi.fn<typeof mockSlipOk>>;

const admin: AdminClient = {
  auth: { getUser: async (jwt) => ({ data: { user: jwt === 'user-a' ? { id: 'A' } : null } }) },
  rpc: async (fn, args) => {
    calls.push(fn);
    return rpc[fn](args) as never;
  },
  from: () => ({
    insert: async (row) => (inserts.push(row), { data: null, error: null }),
    update: (patch) => ({
      eq: (c1, v1) => ({
        eq: async (c2, v2) => (updates.push({ patch, where: { [c1]: v1, [c2]: v2 } }), { data: null, error: null }),
      }),
    }),
  }),
};
const run = (req: Request) =>
  makeHandler({ admin, env: (n) => env[n], fetch: slipok as never, now: () => NOW })(req);
const upload = (body: unknown, jwt = 'user-a', type = 'image/png') => {
  const f = new FormData();
  f.append('slip', new File([JSON.stringify(body)], 's.png', { type }));
  return run(new Request('http://x/', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: f }));
};
const cron = (secret?: string) =>
  run(new Request('http://x/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(secret ? { 'x-cron-secret': secret } : {}) },
    body: '{"process":true}',
  }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  calls = [];
  inserts = [];
  updates = [];
  env = { SLIPOK_API_KEY: 'k', SLIPOK_BRANCH_ID: 'b' };
  slipok = vi.fn(mockSlipOk);
  rpc = {
    slip_attempt_ok: () => ({ data: true, error: null }),
    grant_pro_from_slip: () => ({ data: '2027-12-15', error: null }),
    check_slip_cron_secret: (a) => ({ data: a.p_secret === SECRET, error: null }),
    claim_slip_queue: () => ({ data: [], error: null }),
  };
});

describe('ส่งสลิปจากแอป', () => {
  it('สลิปถูกต้อง = ได้ Pro ของผู้ใช้จาก token เท่านั้น', async () => {
    const grant = vi.fn(rpc.grant_pro_from_slip);
    rpc.grant_pro_from_slip = grant;
    expect(await (await upload(paid)).json()).toEqual({ ok: true, until: '2027-12-15' });
    expect(grant).toHaveBeenCalledWith(expect.objectContaining({ p_user: 'A', p_trans_ref: 'REF1', p_days: 365 }));
  });
  it('ไม่ล็อกอิน = 401 และไม่เรียก SlipOK', async () => {
    expect((await upload(paid, 'bad')).status).toBe(401);
    expect(slipok).not.toHaveBeenCalled();
  });
  it('ตัวจำกัดขัดข้อง = หยุด ไม่เรียก SlipOK', async () => {
    for (const a of [{ data: null, error: { message: 'down' } }, { data: null, error: null }]) {
      rpc.slip_attempt_ok = () => a;
      const res = await upload(paid);
      expect([res.status, (await res.json()).reason]).toEqual([503, 'unavailable']);
    }
    rpc.slip_attempt_ok = () => ({ data: false, error: null });
    expect((await upload(paid)).status).toBe(429);
    expect(slipok).not.toHaveBeenCalled();
    expect(calls).not.toContain('grant_pro_from_slip');
  });
  it('โอนเข้าบัญชีอื่น = ไม่ได้ Pro แม้คำตอบเป็นสลิปซ้ำ', async () => {
    const data = { ...paid.data, receiver: { account: { value: 'xxx-x-x3109-x' } } };
    for (const b of [{ success: true, data }, { code: 1012, data }]) {
      expect((await (await upload(b)).json()).reason).toBe('receiver');
    }
    expect(calls).not.toContain('grant_pro_from_slip');
  });
  it('สลิปถูกใช้โดยคนอื่น = used', async () => {
    rpc.grant_pro_from_slip = () => ({ data: null, error: null });
    expect((await (await upload(paid)).json()).reason).toBe('used');
  });
  it('ธนาคารให้รอ = เข้าคิวของผู้ใช้คนนั้น', async () => {
    const r = await (await upload({ code: 1010, message: 'รอ 8 นาที' })).json();
    expect(r).toEqual({ ok: false, reason: 'queued', minutes: 8 });
    expect(inserts[0]).toMatchObject({ user_id: 'A', retry_at: '2026-12-15T10:08:00.000Z' });
  });
  it('SlipOK ล่ม = unavailable', async () => {
    slipok.mockRejectedValue(new Error('timeout'));
    expect((await (await upload(paid)).json()).reason).toBe('unavailable');
  });
});

describe('งานตั้งเวลา', () => {
  const row = (body: unknown, tries = 1) => ({ id: 'q1', user_id: 'A', image: hex(body), mime: 'image/png', tries, claim_id: 'c1' });

  it('ไม่มีรหัส/รหัสผิด/ตรวจรหัสไม่ได้ = ไม่แตะคิว', async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron('b'.repeat(64))).status).toBe(401);
    rpc.check_slip_cron_secret = () => ({ data: null, error: { message: 'down' } });
    expect((await cron(SECRET)).status).toBe(503);
    expect(calls).not.toContain('claim_slip_queue');
  });
  it('ผ่าน = เปิด Pro ลบรูป และบันทึกเฉพาะรอบที่จองไว้', async () => {
    rpc.claim_slip_queue = () => ({ data: [row(paid)], error: null });
    expect(await (await cron(SECRET)).json()).toEqual({ ok: true, checked: 1, done: 1 });
    expect(updates).toEqual([{
      patch: expect.objectContaining({ status: 'done', member_until: '2027-12-15', image: null, claim_id: null }),
      where: { id: 'q1', claim_id: 'c1' },
    }]);
  });
  it('ยังต้องรอ = เลื่อนเวลา; ครบจำนวนครั้ง = ปิดรายการ', async () => {
    const wait = { code: 1010, message: 'รอ 5 นาที' };
    rpc.claim_slip_queue = () => ({ data: [row(wait)], error: null });
    await cron(SECRET);
    expect(updates[0].patch).toMatchObject({ retry_at: '2026-12-15T10:05:00.000Z' });
    rpc.claim_slip_queue = () => ({ data: [row(wait, MAX_TRIES)], error: null });
    await cron(SECRET);
    expect(updates[1].patch).toMatchObject({ status: 'failed', reason: 'pending', image: null });
  });
  it('ใบหนึ่งพลาด ใบอื่นไปต่อ', async () => {
    let n = 0;
    rpc.grant_pro_from_slip = () => (n++ ? { data: '2027-12-15', error: null } : { data: null, error: { message: 'x' } });
    rpc.claim_slip_queue = () => ({ data: [row(paid), { ...row(paid), id: 'q2' }], error: null });
    expect(await (await cron(SECRET)).json()).toEqual({ ok: true, checked: 2, done: 1 });
    expect(updates.map((u) => u.where.id)).toEqual(['q2']);
  });
});

it('สลิปจำลองเปิดได้เฉพาะโปรเจกต์ทดสอบ', () => {
  expect(mockAllowed('https://fbahhwksbrweteydvpfn.supabase.co', 'on')).toBe(true);
  expect(mockAllowed('https://fbahhwksbrweteydvpfn.supabase.co', undefined)).toBe(false);
  expect(mockAllowed('https://ofwaakudifnpnxdnbbjz.supabase.co', 'on')).toBe(false);
  expect(mockAllowed('https://fbahhwksbrweteydvpfn.supabase.co.evil.com', 'on')).toBe(false);
});
