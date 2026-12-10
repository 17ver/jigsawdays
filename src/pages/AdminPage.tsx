// หน้าแอดมิน (เฉพาะบัญชีในตาราง admins): สร้างและดูรหัส Jigsawdays Pro
import { useEffect, useState, useSyncExternalStore } from 'react';
import { accountStore, adminListCodes, adminMakeCodes, type PassCodeRow } from '../sync/controller';

type Kind = 'pay' | 'yt';
const KIND_LABEL: Record<Kind, string> = { pay: 'โอน 200', yt: 'YT' };

function fmt(iso: string | null) {
  if (!iso) return '-';
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(new Date(iso));
}

function messageFor(code: string) {
  return [
    `รหัส Jigsawdays Pro ของคุณ: ${code}`,
    'ใช้ได้ 1 ปีนับจากวันที่กรอก (ใช้ได้ 1 บัญชี)',
    'วิธีใช้: เปิด jigsawdays.com → แตะ Sync & Share → เข้าสู่ระบบด้วย LINE → กรอกรหัส',
  ].join('\n');
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function AdminPage({ onBack }: { onBack: () => void }) {
  const s = useSyncExternalStore(accountStore.subscribe, accountStore.get);
  const [kind, setKind] = useState<Kind>('pay');
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [rows, setRows] = useState<PassCodeRow[] | null>(null);
  const [filter, setFilter] = useState<'unused' | 'used'>('unused');

  const load = () =>
    adminListCodes()
      .then(setRows)
      .catch(() => setErr('โหลดรายการรหัสไม่สำเร็จ'));

  useEffect(() => {
    if (s.isAdmin) void load();
  }, [s.isAdmin]);

  const make = async () => {
    setBusy(true);
    setErr(null);
    try {
      const note = `${KIND_LABEL[kind]}${who.trim() ? `: ${who.trim()}` : ''}`;
      const codes = await adminMakeCodes(1, note);
      setFresh(codes);
      setWho('');
      await load();
    } catch {
      setErr('สร้างรหัสไม่สำเร็จ ลองใหม่อีกครั้ง');
    } finally {
      setBusy(false);
    }
  };

  const doCopy = async (key: string, text: string) => {
    if (await copy(text)) {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    }
  };

  const list = (rows ?? []).filter((r) => (filter === 'unused' ? !r.used_at : !!r.used_at));

  return (
    <section>
      <header className="page-head sub-head">
        <button type="button" className="back-btn" onClick={onBack}>
          ← กลับ
        </button>
        <h1>แอดมิน: รหัส Pro</h1>
      </header>

      {!s.isAdmin ? (
        <div className="card">
          <p>บัญชีนี้ไม่ใช่แอดมิน</p>
        </div>
      ) : (
        <>
          <div className="card admin-card">
            <h2 className="card-title">สร้างรหัสใหม่ (1 คน 1 รหัส)</h2>
            <div className="admin-kind" role="radiogroup" aria-label="ได้สิทธิ์จาก">
              <button type="button" role="radio" aria-checked={kind === 'pay'} onClick={() => setKind('pay')}>
                โอน 200 บาท
              </button>
              <button type="button" role="radio" aria-checked={kind === 'yt'} onClick={() => setKind('yt')}>
                เมมเบอร์ YouTube
              </button>
            </div>
            <label className="admin-label" htmlFor="admin-who">
              {kind === 'pay' ? 'ชื่อผู้โอน (ไว้จำ ไม่บังคับ)' : 'ชื่อผู้ใช้ YouTube (ไว้จำ ไม่บังคับ)'}
            </label>
            <input
              id="admin-who"
              className="text-input"
              value={who}
              maxLength={100}
              onChange={(e) => setWho(e.target.value)}
              placeholder={kind === 'pay' ? 'เช่น สมชาย 10/12' : 'เช่น @somchai'}
            />
            <button type="button" className="primary-btn admin-make" disabled={busy} onClick={() => void make()}>
              {busy ? 'กำลังสร้าง…' : 'สร้างรหัส'}
            </button>
            {err && <p className="warn">{err}</p>}
            {fresh.map((c) => (
              <div className="admin-fresh" key={c}>
                <span className="admin-code">{c}</span>
                <button type="button" className="primary-btn" onClick={() => void doCopy(`msg-${c}`, messageFor(c))}>
                  {copied === `msg-${c}` ? 'คัดลอกแล้ว ✓' : 'คัดลอกข้อความส่ง LINE'}
                </button>
                <button type="button" className="secondary-btn" onClick={() => void doCopy(`code-${c}`, c)}>
                  {copied === `code-${c}` ? 'คัดลอกแล้ว ✓' : 'คัดลอกแค่รหัส'}
                </button>
              </div>
            ))}
          </div>

          <div className="card admin-card">
            <h2 className="card-title">รหัสทั้งหมด</h2>
            <div className="admin-kind" role="tablist">
              <button type="button" role="tab" aria-selected={filter === 'unused'} onClick={() => setFilter('unused')}>
                ยังไม่ใช้ ({(rows ?? []).filter((r) => !r.used_at).length})
              </button>
              <button type="button" role="tab" aria-selected={filter === 'used'} onClick={() => setFilter('used')}>
                ใช้แล้ว ({(rows ?? []).filter((r) => !!r.used_at).length})
              </button>
            </div>
            {rows === null ? (
              <p>กำลังโหลด…</p>
            ) : list.length === 0 ? (
              <p className="admin-meta">ยังไม่มี</p>
            ) : (
              <ul className="admin-list">
                {list.map((r) => (
                  <li key={r.code}>
                    <div>
                      <span className="admin-code small">{r.code}</span>
                      <span className="admin-meta">
                        {r.note ?? '-'} · สร้าง {fmt(r.created_at)}
                      </span>
                      {r.used_at && (
                        <span className="admin-meta">
                          ใช้โดย {r.used_by_name ?? 'ไม่ทราบชื่อ'} เมื่อ {fmt(r.used_at)}
                          {r.member_until ? ` · Pro ถึง ${fmt(r.member_until)}` : ''}
                        </span>
                      )}
                    </div>
                    {!r.used_at && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => void doCopy(`row-${r.code}`, messageFor(r.code))}
                      >
                        {copied === `row-${r.code}` ? '✓' : 'คัดลอก'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="privacy-note">🔒 หน้านี้เห็นแค่รหัสและชื่อ LINE ไม่เห็นนิสัยหรือไดอารี่ของใคร</p>
        </>
      )}
    </section>
  );
}
