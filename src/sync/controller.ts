// ตัวควบคุมบัญชี + ซิงก์ ที่หน้าจอใช้ (สถานะเป็น store เดียว)
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { cloudEnabled, IS_STAGING, IS_PRODUCTION, LINE_PROVIDER, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { db, META, onLocalChange } from '../db/db';
import { forgetProUntil, rememberProUntil } from './usePro';
import { wipeLocalData } from '../db/backup';
import { habitLimits, type HabitLimits } from '../lib/rules';
import type { Habit } from '../lib/types';
import { ensureLatestApp } from '../lib/appUpdate';
import { rememberEverPro } from '../lib/loginReminder';
import {
  attachAccount,
  checkCloud,
  detachAccount,
  resendAll,
  syncOnce,
  type LocalSummary,
  type MergeChoice,
  type Remote,
  type RemoteRow,
} from './engine';

export type SyncPhase = 'idle' | 'syncing' | 'error' | 'offline';

export interface AccountState {
  enabled: boolean;
  ready: boolean;
  session: Session | null;
  displayName: string | null;
  memberUntil: string | null; // YYYY-MM-DD
  isMember: boolean;
  /** เวลาที่ระบบลบข้อมูลบนคลาวด์เพราะ Pro หมดอายุเกิน 1 เดือน (null = ยังไม่เคยลบ) */
  cloudPurgedAt: string | null;
  phase: SyncPhase;
  lastSyncedAt: number | null;
  error: string | null;
  /** ข้อมูลในเครื่องนี้เพิ่งถูกล้าง เพราะผู้ใช้กดลบข้อมูลทั้งหมดจากอีกเครื่อง */
  wipedFromOtherDevice: boolean;
  /** ล็อกอินแล้ว ในเครื่องมีข้อมูลอื่นอยู่ → รอผู้ใช้เลือกว่าจะรวมไหม */
  mergeAsk: LocalSummary | null;
  /** รวมแล้วนิสัยเกินเพดาน → รอผู้ใช้เลือกข้อที่ใช้ต่อ (หมอนัท 2026-12-24) */
  keepAsk: { habits: Habit[]; limits: HabitLimits } | null;
}

let state: AccountState = {
  enabled: cloudEnabled(),
  ready: !cloudEnabled(),
  session: null,
  displayName: null,
  memberUntil: null,
  isMember: false,
  cloudPurgedAt: null,
  phase: 'idle',
  lastSyncedAt: null,
  error: null,
  wipedFromOtherDevice: false,
  mergeAsk: null,
  keepAsk: null,
};
const listeners = new Set<() => void>();
function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  // ออกจากระบบ = ลืมวันหมดอายุ Pro ที่จำไว้ (ใช้กำหนดจำนวนนิสัยตอนออฟไลน์)
  if ('session' in patch && !patch.session) forgetProUntil();
  listeners.forEach((l) => l());
}
export const accountStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (!cloudEnabled()) throw new Error('Cloud connection disabled for this environment');
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, autoRefreshToken: true },
    });
  }
  return client;
}

/** ชื่อช่องใน user_metadata: เวลาที่เจ้าของกดลบข้อมูลทั้งหมด ให้เครื่องอื่นแยกออกจากคลาวด์เสียเอง */
const DELETED_MARK = 'cloud_deleted_at';

function makeRemote(c: SupabaseClient, userId: string): Remote {
  return {
    async push(rows: RemoteRow[]) {
      const { error } = await c
        .from('records')
        .upsert(rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,tbl,key' });
      if (error) throw error;
    },
    async pull(since) {
      const out: RemoteRow[] = [];
      let cursor = since;
      for (;;) {
        let q = c.from('records').select('tbl,key,data,deleted,client_ts,updated_at').order('updated_at').limit(1000);
        if (cursor) q = q.gt('updated_at', cursor);
        const { data, error } = await q;
        if (error) throw error;
        out.push(...(data as RemoteRow[]));
        if (!data || data.length < 1000) return out;
        cursor = data[data.length - 1].updated_at as string;
      }
    },
    async hasAnyData() {
      const { count, error } = await c
        .from('records')
        .select('key', { count: 'exact', head: true })
        .eq('deleted', false);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
    async newest() {
      const { data, error } = await c
        .from('records')
        .select('updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0]?.updated_at as string | undefined) ?? null;
    },
    async deletedMark() {
      // ถามเซิร์ฟเวอร์เสมอ (session ในเครื่องอาจเก่า) ถามไม่ได้ = error ไม่เดา
      const { data, error } = await c.auth.getUser();
      if (error) throw error;
      const v = data.user.user_metadata?.[DELETED_MARK];
      return typeof v === 'string' ? v : null;
    },
    async deleteAll() {
      const { error } = await c.from('records').delete().eq('user_id', userId);
      if (error) throw error;
      // ตรวจซ้ำว่าลบหมดจริง (ถ้าสิทธิ์ลบไม่ผ่าน Supabase จะไม่แจ้ง error แค่ลบได้ 0 แถว)
      const { count, error: e2 } = await c
        .from('records')
        .select('key', { count: 'exact', head: true })
        .eq('user_id', userId);
      if (e2) throw e2;
      if ((count ?? 0) > 0) throw new Error(`ลบไม่ครบ ยังเหลือ ${count} รายการบนคลาวด์`);
    },
  };
}

const CONSENT_KEY = 'jigsawdays.pendingConsent';

export async function loadProfile() {
  const s = state.session;
  if (!s) return;
  let res = await sb().from('profiles').select('member_until, cloud_purged_at').eq('user_id', s.user.id).maybeSingle();
  // ยังไม่ได้รัน migration 007 (ไม่มีคอลัมน์ cloud_purged_at) → อ่านแค่วันหมดอายุ
  if (res.error) res = await sb().from('profiles').select('member_until').eq('user_id', s.user.id).maybeSingle();
  const data = res.data as { member_until?: string | null; cloud_purged_at?: string | null } | null;
  const until = data?.member_until ?? null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  // จำวันหมดอายุไว้ในเครื่อง เฉพาะตอนอ่านจากเซิร์ฟเวอร์ได้จริง (ออฟไลน์ = ใช้ค่าที่จำไว้)
  if (!res.error) rememberProUntil(until);
  const isMember = !!until && until >= today;
  // จำไว้ว่าเครื่องนี้เคยใช้ Pro พร้อมวันหมดอายุ (หมดแล้วก็จำ) → ถ้าหลุดหรือออกจากระบบ หน้าวันนี้เตือนให้เข้าสู่ระบบ
  // หรือต่ออายุ (หมอนัท 2026-12-25)
  if (!res.error && until) rememberEverPro(until.slice(0, 10));
  set({ memberUntil: until, isMember, cloudPurgedAt: data?.cloud_purged_at ?? null });
}

let syncing: Promise<void> | null = null;
/** กำลังลบข้อมูลบนคลาวด์ → ห้ามซิงก์ (กันส่งข้อมูลขึ้นไปซ้ำระหว่างลบ) */
let deletingCloud = false;
let attached = false;
let mergeAnswer: ((c: MergeChoice) => void) | null = null;

function askMerge(local: LocalSummary): Promise<MergeChoice> {
  return new Promise((resolve) => {
    mergeAnswer = resolve;
    set({ mergeAsk: local });
  });
}

let keepAnswer: ((ids: string[]) => void) | null = null;

function askKeep(habits: Habit[], limits: HabitLimits): Promise<string[]> {
  return new Promise((resolve) => {
    keepAnswer = resolve;
    set({ keepAsk: { habits, limits } });
  });
}

/** ผู้ใช้เลือกนิสัยที่ใช้ต่อแล้ว (ข้อที่เหลือพักไว้) */
export function answerKeep(ids: string[]) {
  const r = keepAnswer;
  keepAnswer = null;
  set({ keepAsk: null });
  r?.(ids);
}

/** ผู้ใช้ตอบหน้าต่าง "รวมข้อมูลในเครื่องนี้ไหม" */
export function answerMerge(choice: MergeChoice) {
  const r = mergeAnswer;
  mergeAnswer = null;
  set({ mergeAsk: null });
  r?.(choice);
}

/** ซิงก์เดี๋ยวนี้ (เฉพาะเมมเบอร์ที่ล็อกอินอยู่) */
export async function syncNow(): Promise<void> {
  if (!state.session || !state.isMember || deletingCloud) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    set({ phase: 'offline' });
    return;
  }
  if (syncing) return syncing;
  const remote = makeRemote(sb(), state.session.user.id);
  syncing = (async () => {
    set({ phase: 'syncing', error: null });
    try {
      // คลาวด์เคยถูกลบ (หมดอายุเกิน 1 เดือน) แล้วกลับมาต่ออายุ → ส่งข้อมูลในเครื่องขึ้นใหม่ทั้งหมด
      const purgedAt = state.cloudPurgedAt;
      const seen = (await db.meta.get(META.cloudPurgeSeen))?.value;
      const reupload = !!purgedAt && seen !== purgedAt;
      const linked = (await db.meta.get(META.syncUser))?.value === state.session!.user.id;
      // ผูกบัญชีนี้อยู่แล้ว → ตรวจว่าคลาวด์ว่าง/ย้อนกลับไปหรือไม่ ก่อนซิงก์
      const cloud = linked ? await checkCloud(remote, db, reupload) : 'ok';
      if (cloud === 'deleted') {
        // ผู้ใช้กดลบข้อมูลทั้งหมดจากอีกเครื่อง → ล้างเครื่องนี้ด้วย แล้วออกจากระบบ (หมอนัท 2026-12-21)
        await wipeThisDeviceAfterCloudDelete();
        set({ wipedFromOtherDevice: true });
        return;
      }
      if (cloud === 'behind') {
        // คลาวด์ขาดข้อมูลโดยเจ้าของไม่ได้ลบ → ไม่ล้างเครื่อง ส่งข้อมูลขึ้นใหม่
        await resendAll(remote);
        attached = true;
        if (purgedAt) await db.meta.put({ key: META.cloudPurgeSeen, value: purgedAt });
      } else if (!attached) {
        // ผูกบัญชีครั้งแรกในเครื่องนี้ → ให้แอปเป็นรุ่นล่าสุดก่อนรวมข้อมูล (แอปรุ่นเก่าที่ค้างในเครื่องรวมโดยไม่ถาม
        // หมอนัท 2026-12-24) ถ้ามีรุ่นใหม่ จะโหลดใหม่แล้วซิงก์ต่อเองหลังเปิดขึ้นมา
        if (await ensureLatestApp()) {
          set({ phase: 'idle' });
          return;
        }
        const ok = await attachAccount(remote, state.session!.user.id, db, askMerge, {
          limits: habitLimits(state.isMember),
          ask: askKeep,
        });
        if (!ok) {
          // ยกเลิก → ออกจากระบบ โดยไม่แตะข้อมูลในเครื่องและบนคลาวด์
          await sb().auth.signOut();
          set({ session: null, memberUntil: null, isMember: false, cloudPurgedAt: null, phase: 'idle' });
          return;
        }
        attached = true;
        if (purgedAt) await db.meta.put({ key: META.cloudPurgeSeen, value: purgedAt });
      } else {
        await syncOnce(remote);
      }
      set({ phase: 'idle', lastSyncedAt: Date.now() });
    } catch (e) {
      set({ phase: 'error', error: e instanceof Error ? e.message : String(e) });
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

let debounce: ReturnType<typeof setTimeout> | undefined;
function scheduleSync(ms = 1500) {
  clearTimeout(debounce);
  debounce = setTimeout(() => void syncNow(), ms);
}

async function onSession(session: Session | null) {
  const meta = session?.user.user_metadata ?? {};
  set({
    session,
    displayName: (meta.name || meta.full_name || meta.nickname || null) as string | null,
  });
  if (!session) {
    set({ memberUntil: null, isMember: false, cloudPurgedAt: null });
    return;
  }
  const pending = localStorage.getItem(CONSENT_KEY);
  if (pending) {
    await sb().rpc('record_consent', { p_display_name: state.displayName ?? '' });
    localStorage.removeItem(CONSENT_KEY);
  }
  await loadProfile();
  // ถ้าเครื่องนี้เคยผูกกับบัญชีอื่น ให้ถือว่ายังไม่ได้ผูก
  const syncUser = (await db.meta.get(META.syncUser))?.value;
  attached = syncUser === session.user.id;
  void syncNow();
}

/** เรียกครั้งเดียวตอนเปิดแอป */
export async function initAccount() {
  if (!state.enabled) return;
  const c = sb();
  const { data } = await c.auth.getSession();
  await onSession(data.session);
  set({ ready: true });
  c.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
      if (session?.user.id !== state.session?.user.id) void onSession(session);
    } else if (session) {
      set({ session });
    }
  });
  onLocalChange(() => scheduleSync());
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
}

/** เข้าร่วมด้วย LINE (จดการยินยอมไว้ก่อน แล้วไปหน้า LINE); แอดมินเข้าหน้า #admin = ไม่ใช่การยินยอมสมัคร Pro */
export async function signInWithLine(consent = true) {
  if (!IS_PRODUCTION) throw new Error('LINE login is available only in production');
  if (consent) localStorage.setItem(CONSENT_KEY, new Date().toISOString());
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await sb().auth.signInWithOAuth({ provider: LINE_PROVIDER as never, options: { redirectTo } });
  if (error) {
    localStorage.removeItem(CONSENT_KEY);
    throw error;
  }
}

/** Staging uses pre-created test accounts only. Do not reuse production credentials. */
export async function signInStaging(email: string, password: string) {
  if (!IS_STAGING) throw new Error('Staging login is disabled on this host');
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** รหัสที่กรอกไว้ก่อนเข้าสู่ระบบ LINE: กลับมาจาก LINE แล้วแอปใช้รหัสให้อัตโนมัติ */
export const PENDING_CODE_KEY = 'jigsawdays.pendingCode';

/** รหัสที่ผู้ใช้กรอก: ตัดช่องว่างหัวท้าย + เป็นตัวเล็ก (เซิร์ฟเวอร์เทียบแบบไม่สนตัวเล็ก/ใหญ่อยู่แล้ว รหัสเก่าตัวใหญ่ใช้ได้) */
export function normalizeCode(code: string): string {
  return code.trim().toLowerCase();
}

/**
 * ตรวจรหัสก่อนเข้าสู่ระบบ (แค่ดู ไม่ใช้รหัส, migration 011)
 * คืนจำนวนวัน, null = รหัสใช้ไม่ได้, 'unknown' = ตรวจล่วงหน้าไม่ได้ (ยังไม่รัน 011) ให้ตรวจหลังล็อกอินแทน
 */
export async function checkCode(code: string): Promise<number | null | 'unknown'> {
  const { data, error } = await sb().rpc('check_pass_code', { p_code: normalizeCode(code) });
  if (error) {
    // ไม่มีฟังก์ชันบนเซิร์ฟเวอร์ (PGRST202 / 404)
    if ((error as { code?: string }).code === 'PGRST202' || /check_pass_code/.test(error.message)) return 'unknown';
    throw error;
  }
  return typeof data === 'number' ? data : null;
}

/** กรอกรหัสเมมเบอร์ → คืนวันหมดอายุ หรือ null ถ้ารหัสไม่ถูก/หมดอายุ */
export async function redeemCode(code: string): Promise<string | null> {
  const { data, error } = await sb().rpc('redeem_member_code', { p_code: normalizeCode(code) });
  if (error) throw error;
  await loadProfile();
  if (data) void syncNow();
  return (data as string | null) ?? null;
}

export type SlipReason =
  | 'not_slip' | 'amount' | 'receiver' | 'too_old' | 'pending' | 'unavailable'
  | 'config' | 'used' | 'too_big' | 'signin' | 'network' | 'queued' | 'too_many';

export interface SlipStatus {
  status: 'waiting' | 'done' | 'failed';
  reason: SlipReason | null;
  member_until: string | null;
  retry_at: string;
  created_at: string;
}

/** สถานะสลิปล่าสุดในคิวตรวจ (migration 012) null = ไม่มี / ยังไม่ได้รัน 012 */
export async function mySlipStatus(): Promise<SlipStatus | null> {
  if (!state.session) return null;
  const { data, error } = await sb().rpc('my_slip_status');
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as SlipStatus | undefined;
  if (!row) return null;
  if (row.status === 'done') {
    void loadProfile()
      .then(() => syncNow())
      .catch(() => {});
  }
  return row;
}

/** ส่งสลิปให้ Edge Function `verify-slip` ตรวจกับ SlipOK → ผ่านแล้วได้ Pro ทันที คืนวันหมดอายุใหม่ */
export async function verifySlip(
  file: Blob,
): Promise<{ ok: true; until: string } | { ok: false; reason: SlipReason; detail?: string; minutes?: number }> {
  if (!IS_PRODUCTION) return { ok: false, reason: 'config' };
  const form = new FormData();
  form.append('slip', file, 'slip.jpg');
  const { data, error } = await sb().functions.invoke('verify-slip', { body: form });
  let res = data as { ok?: boolean; until?: string; reason?: SlipReason; detail?: string; minutes?: number } | null;
  if (error) {
    // ตอบกลับเป็น 4xx/5xx → อ่านเหตุผลจากเนื้อคำตอบ
    const ctx = (error as { context?: Response }).context;
    res = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    if (!res) return { ok: false, reason: 'network' };
  }
  if (res?.ok && res.until) {
    await loadProfile();
    void syncNow();
    return { ok: true, until: res.until };
  }
  return { ok: false, reason: res?.reason ?? 'unavailable', detail: res?.detail, minutes: res?.minutes };
}

export async function signOut() {
  const s = state.session;
  // ยังไม่เคยเป็น Pro = ไม่เคยผูกข้อมูลกับบัญชี → ออกจากระบบ LINE เฉย ๆ ข้อมูลในเครื่องอยู่ครบ (หมอนัท 2026-12-17)
  const everAttached = !!(await db.meta.get(META.syncUser));
  const remote = s && state.isMember ? makeRemote(sb(), s.user.id) : null;
  if (everAttached) await detachAccount(remote);
  attached = false;
  await sb().auth.signOut();
  set({ session: null, memberUntil: null, isMember: false, cloudPurgedAt: null, lastSyncedAt: null, phase: 'idle' });
}

/**
 * ก่อนลบข้อมูลทั้งหมดในเครื่อง: ถ้าล็อกอินอยู่ ให้ออกจากระบบก่อน (ส่งของค้างขึ้นคลาวด์ถ้าเป็น Pro)
 * ไม่แตะข้อมูลบนคลาวด์ ถ้าออฟไลน์ก็ยังออกจากระบบในเครื่องนี้ได้
 */
export async function signOutBeforeLocalWipe() {
  if (!state.session) return;
  try {
    await signOut();
  } catch {
    attached = false;
    await sb().auth.signOut({ scope: 'local' }).catch(() => undefined);
    set({ session: null, memberUntil: null, isMember: false, cloudPurgedAt: null, lastSyncedAt: null, phase: 'idle' });
  }
}

/** ล้างข้อมูลในเครื่องนี้ + ออกจากระบบเฉพาะเครื่องนี้ (หลังข้อมูลบนคลาวด์ถูกลบแล้ว) */
async function wipeThisDeviceAfterCloudDelete() {
  attached = false;
  await wipeLocalData();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('jigsawdays.')) localStorage.removeItem(k);
  } catch {
    /* ไม่มี localStorage ก็ไม่เป็นไร */
  }
  await sb().auth.signOut({ scope: 'local' }).catch(() => undefined);
  set({ session: null, memberUntil: null, isMember: false, cloudPurgedAt: null, lastSyncedAt: null, phase: 'idle' });
}

export function dismissWipedNotice() {
  set({ wipedFromOtherDevice: false });
}

/**
 * ลบข้อมูลทั้งหมดบนคลาวด์ แล้วออกจากระบบเครื่องนี้ (ข้อมูลในเครื่องหน้าจอเป็นคนล้างต่อ)
 * เครื่องอื่นยังล็อกอินอยู่ พอเปิดแอปครั้งถัดไปจะเห็นว่าคลาวด์ว่าง แล้วล้างตัวเองด้วย
 */
export async function deleteCloudData() {
  const s = state.session;
  if (!s) return;
  deletingCloud = true;
  try {
    // หยุดซิงก์ที่ตั้งเวลาไว้ และรอรอบที่กำลังส่งอยู่ให้จบก่อน ไม่งั้นอาจส่งข้อมูลขึ้นไปหลังลบ
    clearTimeout(debounce);
    if (syncing) await syncing.catch(() => undefined);
    // ทำเครื่องหมายก่อนลบ: ถ้าลบสำเร็จแต่ทำเครื่องหมายไม่ได้ เครื่องอื่นจะส่งข้อมูลกลับขึ้นไป
    const { error } = await sb().auth.updateUser({ data: { [DELETED_MARK]: new Date().toISOString() } });
    if (error) throw error;
    await makeRemote(sb(), s.user.id).deleteAll();
    await db.meta.delete(META.syncUser);
    await db.meta.delete(META.syncCursor);
    await db.outbox.clear();
    attached = false;
    // ออกจากระบบเฉพาะเครื่องนี้: เครื่องอื่นต้องยังล็อกอินอยู่ จึงจะตรวจเจอว่าคลาวด์ว่างแล้วล้างตัวเอง
    await sb().auth.signOut({ scope: 'local' });
    set({ session: null, memberUntil: null, isMember: false, cloudPurgedAt: null, lastSyncedAt: null, phase: 'idle' });
  } finally {
    deletingCloud = false;
  }
}

/** ออกจากระบบแอดมิน: ทุกเครื่องต้องใส่รหัส 6 หลักใหม่ (ไม่ออกจากบัญชี LINE ในแอป) */
export async function adminLogout() {
  const { error } = await sb().rpc('admin_sign_out');
  if (error) throw error;
}

// แอดมิน: บัญชีของแอป (LINE) + รหัส 6 หลักจากแอป Authenticator (migration 018)
// ฟังก์ชัน admin_* ยังรับ p_token จากระบบเดิม ส่ง null เสมอ เซิร์ฟเวอร์ดูสิทธิ์จาก session เอง
export const ADMIN_RETURN_KEY = 'jigsawdays.adminReturn';

/** ไปหน้า LINE แล้วกลับมาที่หน้าแอดมิน */
export async function adminLineLogin() {
  sessionStorage.setItem(ADMIN_RETURN_KEY, '1');
  try {
    await signInWithLine(false);
  } catch (e) {
    sessionStorage.removeItem(ADMIN_RETURN_KEY);
    throw e;
  }
}

/** none = บัญชีนี้ไม่ใช่แอดมิน, mfa = ต้องใส่รหัส 6 หลัก, ok = เข้าได้ */
export type AdminState = 'none' | 'mfa' | 'ok';
export async function adminState(): Promise<AdminState> {
  const { data, error } = await sb().rpc('admin_state');
  if (error) throw error;
  return data as AdminState;
}

export interface MfaSetup {
  factorId: string;
  /** รูป QR + รหัสสำหรับพิมพ์เอง (null = ตั้งไว้แล้ว ใส่รหัส 6 หลักได้เลย) */
  enroll: { qr: string; secret: string } | null;
}

export async function adminMfaSetup(): Promise<MfaSetup> {
  const { mfa } = sb().auth;
  const { data, error } = await mfa.listFactors();
  if (error) throw error;
  if (data.totp[0]) return { factorId: data.totp[0].id, enroll: null };
  // ตั้งค้างไว้ยังไม่ยืนยัน → ล้างแล้วเริ่มใหม่ (QR แสดงได้ครั้งเดียว)
  for (const f of data.all.filter((x) => x.factor_type === 'totp')) {
    const r = await mfa.unenroll({ factorId: f.id });
    if (r.error) throw r.error;
  }
  const r = await mfa.enroll({ factorType: 'totp', issuer: 'Jigsawdays', friendlyName: 'admin' });
  if (r.error) throw r.error;
  return { factorId: r.data.id, enroll: { qr: r.data.totp.qr_code, secret: r.data.totp.secret } };
}

/** คืน false = รหัสไม่ถูกต้องหรือหมดเวลา */
export async function adminMfaVerify(factorId: string, code: string): Promise<boolean> {
  const { error } = await sb().auth.mfa.challengeAndVerify({ factorId, code });
  if (!error) return true;
  if (error.code === 'mfa_verification_failed') return false;
  throw error;
}

/** แอดมิน: สร้างรหัส Jigsawdays Pro — 365 วัน = ใช้ครั้งเดียว; 1–364 วัน (ทดลอง, migration 009) = 1 รหัสใช้ร่วมทั้งห้อง กรอกได้ภายใน openDays วัน */
export async function adminMakeCodes(count: number, note: string, days = 365, openDays = 7): Promise<string[]> {
  const { data, error } = await sb().rpc('admin_make_pass_codes', {
    p_token: null,
    p_count: count,
    p_note: note,
    p_days: days,
    ...(days !== 365 ? { p_open_days: openDays } : {}),
  });
  if (error) throw error;
  return ((data as { code: string }[] | null) ?? []).map((r) => r.code);
}

// แอดมินรุ่นใหม่ (migration 021): ค้นหาและแบ่งหน้าที่เซิร์ฟเวอร์ ข้อมูลเยอะแค่ไหนก็โหลดทีละหน้า
async function adminRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(fn, { p_token: null, ...args });
  if (error) throw error;
  return data as T;
}

export interface Paged<Row> {
  total: number;
  rows: Row[];
}

export type MemberFilter = 'active' | 'soon' | 'expired';
export interface MemberRow {
  user_id: string;
  display_name: string | null;
  member_until: string;
  days_left: number;
  last_seen_at: string | null;
  admin_note: string | null;
  slip_count: number;
  slip_total: number;
}
export const adminPageMembers = (filter: MemberFilter, q: string, limit: number, offset: number) =>
  adminRpc<Paged<MemberRow> & { counts: Record<MemberFilter, number> }>('admin_page_members', {
    p_filter: filter, p_q: q, p_limit: limit, p_offset: offset,
  });

export interface MemberEvent {
  kind: 'slip' | 'team' | 'trial' | 'slip_waiting' | 'slip_failed';
  at: string;
  days: number | null;
  amount: number | null;
  /** เลขอ้างอิงการโอน หรือรหัส Pro */
  ref: string | null;
  /** หมายเหตุของรหัส หรือเหตุผลที่สลิปไม่ผ่าน */
  note: string | null;
}
export const adminMemberHistory = (userId: string) =>
  adminRpc<{ joined_at: string | null; consented_at: string | null; events: MemberEvent[] }>(
    'admin_member_history', { p_user: userId },
  );

export type CodeFilter = 'open' | 'used' | 'closed';
export interface PassCodeRow {
  code: string;
  note: string | null;
  days: number;
  created_at: string;
  /** รหัสทดลองใช้ร่วมทั้งห้อง (migration 006) */
  shared: boolean;
  redeem_until: string | null;
  closed_at: string | null;
  used_at: string | null;
  used_by_name: string | null;
  member_until: string | null;
  uses: number;
}
export const adminPageCodes = (filter: CodeFilter, q: string, limit: number, offset: number) =>
  adminRpc<Paged<PassCodeRow> & { counts: Record<CodeFilter, number> }>('admin_page_codes', {
    p_filter: filter, p_q: q, p_limit: limit, p_offset: offset,
  });

/** ปิด/เปิดรหัสที่ยังไม่ถูกใช้ คืน false = มีคนใช้ไปแล้วหรือสถานะเปลี่ยนไปก่อน */
export const adminSetCodeClosed = (code: string, closed: boolean) =>
  adminRpc<boolean>('admin_set_code_closed', { p_code: code, p_closed: closed });

export interface SlipRow {
  trans_ref: string;
  amount: number;
  trans_at: string | null;
  created_at: string;
  days: number;
  member_until: string | null;
  display_name: string | null;
}
/** month = 'YYYY-MM' ตามเวลาไทย หรือ null = ทั้งหมด */
export const adminPageSlips = (month: string | null, q: string, limit: number, offset: number) =>
  adminRpc<Paged<SlipRow> & { sum: number }>('admin_page_slips', {
    p_month: month, p_q: q, p_limit: limit, p_offset: offset,
  });

export interface SlipIssue {
  id: number | string;
  status: 'waiting' | 'failed';
  reason: SlipReason | null;
  created_at: string;
  display_name: string | null;
  /** โอนผ่านทีหลังแล้ว */
  solved: boolean;
}
export const adminSlipIssues = () => adminRpc<SlipIssue[]>('admin_slip_issues');

export interface AdminOverview {
  slips_stuck: number;
  slips_failed_7d: number;
  pro_14d: number;
  db_bytes: number;
  months: { month: string; accounts: number; slips: number; thb: number }[];
  jobs: { name: string; active: boolean; last_at: string | null; status: string | null }[];
}
export const adminOverview = () => adminRpc<AdminOverview>('admin_overview');

export interface AdminLogRow {
  id: number;
  at: string;
  action: 'code_new' | 'code_close' | 'code_open' | 'member_note';
  detail: string | null;
  admin_name: string | null;
}
export const adminPageLog = (limit: number, offset: number) =>
  adminRpc<Paged<AdminLogRow>>('admin_page_log', { p_limit: limit, p_offset: offset });

export async function adminSetMemberNote(userId: string, note: string): Promise<void> {
  const { error } = await sb().rpc('admin_set_member_note', { p_token: null, p_user: userId, p_note: note });
  if (error) throw error;
}

export interface CodeUseRow {
  display_name: string | null;
  used_at: string;
  member_until: string | null;
}

/** แอดมิน: ใครกรอกรหัสงานบรรยาย (รหัสใช้ร่วม) นี้บ้าง */
export async function adminListCodeUses(code: string): Promise<CodeUseRow[]> {
  const { data, error } = await sb().rpc('admin_list_code_uses', { p_token: null, p_code: code });
  if (error) throw error;
  return (data as CodeUseRow[] | null) ?? [];
}

/** แอดมิน: ตัวเลขภาพรวมแบบนับรวม ไม่มีข้อมูลรายคน (migration 014) */
export interface AdminStats {
  accounts: number;
  accounts_7d: number;
  accounts_30d: number;
  pro_active: number;
  pro_soon: number;
  pro_expired: number;
  seen_7d: number;
  seen_30d: number;
  slips_month: number;
  slips_month_thb: number;
  slips_all: number;
  slips_all_thb: number;
  slips_waiting: number;
  trial_uses_30d: number;
  team_codes_30d: number;
}

export async function adminStats(): Promise<AdminStats> {
  const { data, error } = await sb().rpc('admin_stats', { p_token: null });
  if (error) throw error;
  const row = ((data as Record<string, unknown>[] | null) ?? [])[0] ?? {};
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v) || 0])) as unknown as AdminStats;
}
