// Edge Function: ตรวจสลิปโอน 250 บาทกับ SlipOK แล้วเปิด Jigsawdays Pro 365 วันให้ทันที (หมอนัทเลือก 2026-12-15)
// คีย์ลับอยู่ใน Supabase → Edge Functions → Secrets เท่านั้น ห้ามใส่ในโค้ด (repo เป็นสาธารณะ)
//   SLIPOK_API_KEY, SLIPOK_BRANCH_ID (จำเป็น)
//   PRO_PRICE_THB (ไม่ใส่ = 250), SLIP_MAX_AGE_DAYS (ไม่ใส่ = 3), PRO_DAYS (ไม่ใส่ = 365)
//   TEST_PRICE_THB + TEST_DAYS: แผนทดลองหลังบ้าน (หมอนัทขอ 2026-12-16 เช่น 30 บาท = 30 วัน) ไม่มีในหน้าแอป
//     ลบ secret TEST_PRICE_THB ทิ้ง = ปิดแผนนี้
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ระบบใส่ให้เอง
import { createClient } from 'npm:@supabase/supabase-js@2';
import { interpretSlipOk } from './logic.ts';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ ok: false, reason: 'method' }, 405);

  const apiKey = Deno.env.get('SLIPOK_API_KEY');
  const branch = Deno.env.get('SLIPOK_BRANCH_ID');
  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if (!apiKey || !branch) return reply({ ok: false, reason: 'config' }, 503);

  const admin = createClient(url, service, { auth: { persistSession: false } });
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

  const plans = [{ amount: num('PRO_PRICE_THB', 250), days: Math.round(num('PRO_DAYS', 365)) }];
  const testPrice = num('TEST_PRICE_THB', 0);
  if (testPrice > 0) plans.push({ amount: testPrice, days: Math.round(num('TEST_DAYS', 30)) });

  const body = new FormData();
  body.append('files', file, file.name || 'slip.jpg');
  body.append('log', 'true'); // ให้ SlipOK เช็กบัญชีผู้รับ + สลิปซ้ำ
  // ส่งยอดให้ SlipOK เช็กด้วยเมื่อมีแผนเดียว ถ้ามีแผนทดลองด้วย เราเช็กยอดเอง (logic.ts)
  if (plans.length === 1) body.append('amount', String(plans[0].amount));

  let json: unknown;
  try {
    const res = await fetch(`https://api.slipok.com/api/line/apikey/${encodeURIComponent(branch)}`, {
      method: 'POST',
      headers: { 'x-authorization': apiKey },
      body,
    });
    json = await res.json().catch(() => ({}));
  } catch {
    return reply({ ok: false, reason: 'unavailable' }, 502);
  }

  const r = interpretSlipOk(json, { plans, maxAgeDays: num('SLIP_MAX_AGE_DAYS', 3), now: new Date() });
  if (r.kind === 'error') {
    if (r.reason === 'config') console.error('slipok', r.detail);
    return reply({ ok: false, reason: r.reason, detail: r.reason === 'pending' ? r.detail : undefined });
  }

  const { data: until, error } = await admin.rpc('grant_pro_from_slip', {
    p_user: user.id,
    p_trans_ref: r.transRef,
    p_amount: r.amount,
    p_trans_at: r.transAt,
    p_days: r.days,
  });
  if (error) {
    console.error('grant', error.message);
    return reply({ ok: false, reason: 'unavailable' }, 500);
  }
  if (!until) return reply({ ok: false, reason: 'used' });
  return reply({ ok: true, until });
});
