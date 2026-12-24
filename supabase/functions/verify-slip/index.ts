// Edge Function: ตรวจสลิปโอน 299 บาทกับ SlipOK แล้วเปิด Jigsawdays Pro 365 วันให้ทันที (หมอนัทเลือก 2026-12-15)
// คีย์ลับอยู่ใน Supabase → Edge Functions → Secrets เท่านั้น ห้ามใส่ในโค้ด (repo เป็นสาธารณะ)
//   SLIPOK_API_KEY, SLIPOK_BRANCH_ID (จำเป็น)
//   PRO_PRICE_THB (ไม่ใส่ = 299; เดิม 250 หมอนัทเปลี่ยน 2026-12-24), SLIP_MAX_AGE_DAYS (ไม่ใส่ = 3), PRO_DAYS (ไม่ใส่ = 365)
//   TEST_PRICE_THB + TEST_DAYS: แผนทดลองหลังบ้าน (หมอนัทขอ 2026-12-16 เช่น 30 บาท = 30 วัน) ไม่มีในหน้าแอป
//     ลบ secret TEST_PRICE_THB ทิ้ง = ปิดแผนนี้
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
// สลิปที่ธนาคารยังให้รอ (SlipOK 1010) → เก็บเข้าคิว slip_queue (migration 012) แล้วตอบ reason 'queued'
//   cron ส่ง {"process": true} มาทุก 2 นาที → ตรวจคิวที่ถึงเวลาเอง ลูกค้าไม่ต้องส่งซ้ำ (หมอนัทขอ 2026-12-16)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { interpretSlipOk, pendingMinutes, type SlipResult } from './logic.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 4 * 1024 * 1024;

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function num(name: string, fallback: number) {
  const v = Number(Deno.env.get(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const MAX_TRIES = 8;

type Admin = ReturnType<typeof createClient>;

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
  body.append('log', 'true'); // ให้ SlipOK เช็กบัญชีผู้รับ + สลิปซ้ำ
  // ส่งยอดให้ SlipOK เช็กด้วยเมื่อมีแผนเดียว ถ้ามีแผนทดลองด้วย เราเช็กยอดเอง (logic.ts)
  if (ps.length === 1) body.append('amount', String(ps[0].amount));
  let json: unknown;
  try {
    const res = await fetch(`https://api.slipok.com/api/line/apikey/${encodeURIComponent(branch)}`, {
      method: 'POST',
      headers: { 'x-authorization': apiKey },
      body,
    });
    json = await res.json().catch(() => ({}));
  } catch {
    return { kind: 'error', reason: 'unavailable' };
  }
  const r = interpretSlipOk(json, { plans: ps, maxAgeDays: num('SLIP_MAX_AGE_DAYS', 3), now: new Date() });
  if (r.kind === 'error' && r.reason === 'config') console.error('slipok', r.detail);
  return r;
}

/** สลิปผ่านแล้ว → เปิด/ต่อ Pro; คืนวันหมดอายุใหม่ หรือ null ถ้าสลิปถูกใช้ไปแล้ว */
async function grant(admin: Admin, userId: string, r: Extract<SlipResult, { kind: 'ok' }>) {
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

function fromBytea(v: unknown): Uint8Array {
  // PostgREST ส่ง bytea มาเป็น "\\x<hex>"
  const hex = String(v ?? '').replace(/^\\x/, '');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** cron: ตรวจสลิปในคิวที่ถึงเวลา */
async function processQueue(admin: Admin, apiKey: string, branch: string) {
  const { data: rows, error } = await admin
    .from('slip_queue')
    .select('id, user_id, image, mime, tries')
    .eq('status', 'waiting')
    .lte('retry_at', new Date().toISOString())
    .order('retry_at')
    .limit(10);
  if (error) throw new Error(error.message);
  let done = 0;
  for (const row of rows ?? []) {
    const now = new Date().toISOString();
    const bytes = fromBytea(row.image);
    const r = await checkSlip(new Blob([bytes], { type: row.mime }), 'slip.jpg', apiKey, branch);
    const tries = row.tries + 1;
    if (r.kind === 'ok') {
      const until = await grant(admin, row.user_id, r);
      await admin
        .from('slip_queue')
        .update(
          until
            ? { status: 'done', member_until: until, image: null, tries, updated_at: now }
            : { status: 'failed', reason: 'used', image: null, tries, updated_at: now },
        )
        .eq('id', row.id);
      done++;
    } else if ((r.reason === 'pending' || r.reason === 'unavailable') && tries < MAX_TRIES) {
      const wait = r.reason === 'pending' ? pendingMinutes(r.detail) : 2;
      await admin
        .from('slip_queue')
        .update({ tries, retry_at: new Date(Date.now() + wait * 60_000).toISOString(), updated_at: now })
        .eq('id', row.id);
    } else {
      await admin
        .from('slip_queue')
        .update({ status: 'failed', reason: r.reason, image: null, tries, updated_at: now })
        .eq('id', row.id);
    }
  }
  return reply({ ok: true, checked: rows?.length ?? 0, done });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, reason: 'method' }, 405);

  const apiKey = Deno.env.get('SLIPOK_API_KEY');
  const branch = Deno.env.get('SLIPOK_BRANCH_ID');
  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if (!apiKey || !branch) return reply({ ok: false, reason: 'config' }, 503);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  // โหมด cron: ไม่รับข้อมูลใด ๆ จากผู้เรียก ตรวจเฉพาะคิวที่ถึงเวลา
  if ((req.headers.get('content-type') ?? '').includes('application/json')) {
    const b = await req.json().catch(() => ({}));
    if (b && (b as { process?: boolean }).process === true) {
      try {
        return await processQueue(admin, apiKey, branch);
      } catch (e) {
        console.error('queue', e instanceof Error ? e.message : e);
        return reply({ ok: false, reason: 'unavailable' }, 500);
      }
    }
    return reply({ ok: false, reason: 'not_slip' }, 400);
  }

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await admin.auth.getUser(jwt);
  const user = who?.user;
  if (!user) return reply({ ok: false, reason: 'signin' }, 401);

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get('slip');
    if (f instanceof File) file = f;
  } catch {
    // ไม่ใช่ multipart
  }
  if (!file || file.size === 0) return reply({ ok: false, reason: 'not_slip' }, 400);
  if (file.size > MAX_BYTES) return reply({ ok: false, reason: 'too_big' }, 400);
  if (file.type && !file.type.startsWith('image/')) return reply({ ok: false, reason: 'not_slip' }, 400);

  // จำกัดความถี่ต่อบัญชี (migration 015) กันโควตา SlipOK หมด/คิวรูปล้น
  // ยังไม่ได้รัน 015 = ข้ามการจำกัดไปก่อน ไม่ให้การจ่ายเงินจริงพัง
  const { data: allowed, error: rateErr } = await admin.rpc('slip_attempt_ok', { p_user: user.id });
  if (rateErr) console.error('rate', rateErr.message);
  else if (allowed === false) return reply({ ok: false, reason: 'too_many' }, 429);

  const r = await checkSlip(file, file.name || 'slip.jpg', apiKey, branch);
  if (r.kind === 'error') {
    if (r.reason === 'pending') {
      // ธนาคารยังให้รอ → เก็บเข้าคิว ระบบตรวจซ้ำเอง
      const minutes = pendingMinutes(r.detail);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { error } = await admin.from('slip_queue').insert({
        user_id: user.id,
        image: '\\x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
        mime: file.type || 'image/jpeg',
        retry_at: new Date(Date.now() + minutes * 60_000).toISOString(),
      });
      if (error) {
        console.error('queue insert', error.message);
        return reply({ ok: false, reason: 'pending', detail: r.detail });
      }
      return reply({ ok: false, reason: 'queued', minutes });
    }
    return reply({ ok: false, reason: r.reason });
  }

  try {
    const until = await grant(admin, user.id, r);
    if (!until) return reply({ ok: false, reason: 'used' });
    return reply({ ok: true, until });
  } catch (e) {
    console.error('grant', e instanceof Error ? e.message : e);
    return reply({ ok: false, reason: 'unavailable' }, 500);
  }
});
