// ตัวจัดการคำขอของ verify-slip แยกจาก Deno เพื่อเทสต์ได้ (handler.test.ts)
// หลัก: ตรวจสิทธิ์/จำกัดจำนวนครั้งไม่ได้ = ไม่ทำต่อ (fail closed) แล้วให้ลูกค้าส่งสลิปถึงทีมงานแทน
import { interpretSlipOk, pendingMinutes, RECEIVER, type SlipResult } from './logic.ts';

type Res<T = unknown> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
/** ส่วนของ supabase-js ที่ใช้ (service role) */
export interface AdminClient {
  auth: { getUser(jwt: string): Promise<{ data: { user: { id: string } | null } | null }> };
  rpc(fn: string, args: Record<string, unknown>): Res;
  from(table: string): {
    insert(row: Record<string, unknown>): Res;
    update(row: Record<string, unknown>): { eq(c: string, v: unknown): { eq(c: string, v: unknown): Res } };
  };
}
export interface Deps {
  admin: AdminClient;
  env: (name: string) => string | undefined;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  now?: () => Date;
}
interface QueueRow {
  id: string;
  user_id: string;
  image: string;
  mime: string;
  tries: number;
  claim_id: string;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_TRIES = 8;
/** งานหนึ่งรอบ: 10 สลิป × 10 วิ ต้องจบก่อนเวลาจองคิว 5 นาทีใน claim_slip_queue (migration 017) */
const BATCH = 10;
const SLIPOK_TIMEOUT_MS = 10_000;

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function fromBytea(v: unknown): Uint8Array<ArrayBuffer> {
  // PostgREST ส่ง bytea มาเป็น "\\x<hex>"
  const hex = String(v ?? '').replace(/^\\x/, '');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function makeHandler({ admin, env, fetch, now = () => new Date() }: Deps) {
  function num(name: string, fallback: number) {
    const v = Number(env(name));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  }

  function plans() {
    const p = [{ amount: num('PRO_PRICE_THB', 299), days: Math.round(num('PRO_DAYS', 365)) }];
    const testPrice = num('TEST_PRICE_THB', 0);
    if (testPrice > 0) p.push({ amount: testPrice, days: Math.round(num('TEST_DAYS', 30)) });
    return p;
  }

  /** ส่งสลิปไปตรวจกับ SlipOK */
  async function checkSlip(file: Blob, name: string, apiKey: string, branch: string): Promise<SlipResult> {
    const ps = plans();
    const body = new FormData();
    body.append('files', file, name);
    body.append('log', 'true'); // ให้ SlipOK เช็กบัญชีผู้รับ + สลิปซ้ำ (เราตรวจเองซ้ำอีกชั้นใน logic.ts)
    // ส่งยอดให้ SlipOK เช็กด้วยเมื่อมีแผนเดียว ถ้ามีแผนทดลองด้วย เราเช็กยอดเอง (logic.ts)
    if (ps.length === 1) body.append('amount', String(ps[0].amount));
    let json: unknown;
    try {
      const res = await fetch(`https://api.slipok.com/api/line/apikey/${encodeURIComponent(branch)}`, {
        method: 'POST',
        headers: { 'x-authorization': apiKey },
        body,
        signal: AbortSignal.timeout(SLIPOK_TIMEOUT_MS),
      });
      json = await res.json().catch(() => ({}));
    } catch {
      return { kind: 'error', reason: 'unavailable' };
    }
    const r = interpretSlipOk(json, {
      plans: ps,
      receiver: RECEIVER,
      maxAgeDays: num('SLIP_MAX_AGE_DAYS', 3),
      now: now(),
    });
    if (r.kind === 'error' && r.reason === 'config') console.error('slipok', r.detail);
    return r;
  }

  /** สลิปผ่านแล้ว → เปิด/ต่อ Pro; คืนวันหมดอายุใหม่ หรือ null ถ้าสลิปถูกใช้ไปแล้ว */
  async function grant(userId: string, r: Extract<SlipResult, { kind: 'ok' }>) {
    const { data, error } = await admin.rpc('grant_pro_from_slip', {
      p_user: userId,
      p_trans_ref: r.transRef,
      p_amount: r.amount,
      p_trans_at: r.transAt,
      p_days: r.days,
    });
    if (error) throw new Error(error.message);
    return (data as string | null) ?? null;
  }

  /** ตรวจสลิปในคิว 1 ใบ แล้วบันทึกผล; คืน true ถ้าได้ Pro */
  async function processRow(row: QueueRow, apiKey: string, branch: string): Promise<boolean> {
    const at = now();
    // บันทึกผลเฉพาะเมื่อยังเป็นรอบที่เราจองไว้ (รอบอื่นรับช่วงไปแล้ว = ไม่เขียนทับ)
    const save = async (patch: Record<string, unknown>) => {
      const { error } = await admin
        .from('slip_queue')
        .update({ ...patch, claim_id: null, claimed_until: null, updated_at: at.toISOString() })
        .eq('id', row.id)
        .eq('claim_id', row.claim_id);
      if (error) throw new Error(error.message);
    };
    const r = await checkSlip(new Blob([fromBytea(row.image)], { type: row.mime }), 'slip.jpg', apiKey, branch);
    if (r.kind === 'ok') {
      const until = await grant(row.user_id, r);
      await save(
        until ? { status: 'done', member_until: until, image: null } : { status: 'failed', reason: 'used', image: null },
      );
      return until !== null;
    }
    // tries ถูกนับเพิ่มแล้วตอนจองคิว
    if ((r.reason === 'pending' || r.reason === 'unavailable') && row.tries < MAX_TRIES) {
      const wait = r.reason === 'pending' ? pendingMinutes(r.detail) : 2;
      await save({ retry_at: new Date(at.getTime() + wait * 60_000).toISOString() });
    } else {
      await save({ status: 'failed', reason: r.reason, image: null });
    }
    return false;
  }

  /** cron: จองสลิปที่ถึงเวลา (แต่ละใบถูกจองได้ทีละรอบเดียว) แล้วตรวจ */
  async function processQueue(req: Request, apiKey: string, branch: string) {
    const secret = req.headers.get('x-cron-secret') ?? '';
    if (secret.length < 32 || secret.length > 200) return reply({ ok: false, reason: 'forbidden' }, 401);
    const { data: valid, error: authErr } = await admin.rpc('check_slip_cron_secret', { p_secret: secret });
    if (authErr) {
      console.error('cron auth', authErr.message);
      return reply({ ok: false, reason: 'unavailable' }, 503);
    }
    if (valid !== true) return reply({ ok: false, reason: 'forbidden' }, 401);

    const { data, error } = await admin.rpc('claim_slip_queue', { p_limit: BATCH, p_max_tries: MAX_TRIES });
    if (error) {
      console.error('queue', error.message);
      return reply({ ok: false, reason: 'unavailable' }, 500);
    }
    const rows = (data as QueueRow[] | null) ?? [];
    let done = 0;
    for (const row of rows) {
      try {
        if (await processRow(row, apiKey, branch)) done++;
      } catch (e) {
        // ใบนี้พลาด: หมดเวลาจองแล้วรอบหน้าตรวจใหม่เอง ใบอื่นไปต่อ
        console.error('queue row', e instanceof Error ? e.message : e);
      }
    }
    return reply({ ok: true, checked: rows.length, done });
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return reply({ ok: false, reason: 'method' }, 405);

    const apiKey = env('SLIPOK_API_KEY');
    const branch = env('SLIPOK_BRANCH_ID');
    if (!apiKey || !branch) return reply({ ok: false, reason: 'config' }, 503);

    // โหมด cron: ต้องมีรหัสยืนยัน และไม่รับข้อมูลอื่นจากผู้เรียก
    if ((req.headers.get('content-type') ?? '').includes('application/json')) {
      const b = (await req.json().catch(() => null)) as { process?: boolean } | null;
      if (b?.process === true) return processQueue(req, apiKey, branch);
      return reply({ ok: false, reason: 'not_slip' }, 400);
    }

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const user = jwt ? (await admin.auth.getUser(jwt)).data?.user : null;
    if (!user) return reply({ ok: false, reason: 'signin' }, 401);

    let file: File | null = null;
    try {
      const f = (await req.formData()).get('slip');
      if (f instanceof File) file = f;
    } catch {
      // ไม่ใช่ multipart
    }
    if (!file || file.size === 0) return reply({ ok: false, reason: 'not_slip' }, 400);
    if (file.size > MAX_BYTES) return reply({ ok: false, reason: 'too_big' }, 400);
    if (file.type && !file.type.startsWith('image/')) return reply({ ok: false, reason: 'not_slip' }, 400);

    // จำกัดความถี่ต่อบัญชี (migration 015) ก่อนใช้โควตา SlipOK
    const { data: allowed, error: rateErr } = await admin.rpc('slip_attempt_ok', { p_user: user.id });
    if (rateErr || typeof allowed !== 'boolean') {
      console.error('rate', rateErr?.message ?? 'no answer');
      return reply({ ok: false, reason: 'unavailable' }, 503);
    }
    if (!allowed) return reply({ ok: false, reason: 'too_many' }, 429);

    const r = await checkSlip(file, file.name || 'slip.jpg', apiKey, branch);
    if (r.kind === 'error') {
      if (r.reason !== 'pending') return reply({ ok: false, reason: r.reason });
      // ธนาคารยังให้รอ → เก็บเข้าคิว ระบบตรวจซ้ำเอง
      const minutes = pendingMinutes(r.detail);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { error } = await admin.from('slip_queue').insert({
        user_id: user.id,
        image: '\\x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
        mime: file.type || 'image/jpeg',
        retry_at: new Date(now().getTime() + minutes * 60_000).toISOString(),
      });
      if (error) {
        console.error('queue insert', error.message);
        return reply({ ok: false, reason: 'pending', detail: r.detail });
      }
      return reply({ ok: false, reason: 'queued', minutes });
    }

    try {
      const until = await grant(user.id, r);
      if (!until) return reply({ ok: false, reason: 'used' });
      return reply({ ok: true, until });
    } catch (e) {
      console.error('grant', e instanceof Error ? e.message : e);
      return reply({ ok: false, reason: 'unavailable' }, 500);
    }
  };
}
