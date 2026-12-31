// ส่วนที่ทุกแท็บของหน้าแอดมินใช้ร่วมกัน: โหลดข้อมูล, ค้นหา, แบ่งหน้า
import { createContext, useContext, useEffect, useRef, useState } from "react";

export const PAGE = 20;

/** สิทธิ์แอดมินหมดอายุ (12 ชม.) → กลับไปหน้าเข้าสู่ระบบ */
export const AdminExpired = createContext<() => void>(() => {});

const isExpired = (e: unknown) =>
  /not admin|permission denied|JWT/i.test((e as { message?: string } | null)?.message ?? "");

/** ข้อความเมื่อทำงานไม่สำเร็จ; สิทธิ์หมดอายุ = พาไปเข้าสู่ระบบใหม่ */
export function useAdminError() {
  const expired = useContext(AdminExpired);
  return (e: unknown, text: string) => {
    if (isExpired(e)) expired();
    return (e as { code?: string } | null)?.code === "PGRST202"
      ? "ฐานข้อมูลยังเป็นรุ่นเก่า ต้องรัน migration 021 ก่อน"
      : text;
  };
}

/** โหลดใหม่เมื่อ key เปลี่ยน ผลที่ตอบช้ากว่าคำขอล่าสุดจะไม่ถูกใช้ ระหว่างโหลดยังเห็นข้อมูลเดิม */
export function useAdminData<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const explain = useAdminError();

  const reload = async () => {
    const n = ++seq.current;
    setLoading(true);
    try {
      const d = await load();
      if (n !== seq.current) return;
      setData(d);
      setErr(null);
    } catch (e) {
      if (n === seq.current) setErr(explain(e, "โหลดข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      if (n === seq.current) setLoading(false);
    }
  };
  useEffect(() => {
    void reload();
    return () => {
      seq.current += 1;
    };
  }, [key]);

  return { data, err, loading, reload };
}

/** ตัวกรอง + คำค้น + หน้า; เปลี่ยนตัวกรองหรือคำค้นแล้วกลับไปหน้าแรก คำค้นรอพิมพ์หยุดก่อนค่อยถาม */
export function useListState<F extends string>(first: F) {
  const [s, setS] = useState({ filter: first, q: "", page: 0 });
  const [text, setText] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => {
      const q = text.trim();
      setS((old) => (old.q === q ? old : { ...old, q, page: 0 }));
    }, 350);
    return () => window.clearTimeout(id);
  }, [text]);
  return {
    ...s,
    text,
    setText,
    setFilter: (filter: F) => setS((old) => ({ ...old, filter, page: 0 })),
    setPage: (page: number) => setS((old) => ({ ...old, page })),
    key: `${s.filter}|${s.page}|${s.q}`,
  };
}

export function LoadState({ err, loading, hasData, onRetry }: {
  err: string | null;
  loading: boolean;
  hasData: boolean;
  onRetry: () => void;
}) {
  if (err)
    return (
      <div role="alert">
        <p className="warn">{err}</p>
        <button type="button" className="secondary-btn admin-more" disabled={loading} onClick={onRetry}>
          {loading ? "กำลังโหลด…" : "ลองใหม่"}
        </button>
      </div>
    );
  return hasData ? null : <p className="admin-meta">กำลังโหลด…</p>;
}

export function Filters<F extends string>({ label, value, items, onChange }: {
  label: string;
  value: F;
  items: [F, string][];
  onChange: (v: F) => void;
}) {
  return (
    <div className="admin-kind" role="radiogroup" aria-label={label}>
      {items.map(([k, text]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Search({ value, onChange, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      className="text-input admin-search"
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
    />
  );
}

export function Pager({ page, total, loading, onPage }: {
  page: number;
  total: number;
  loading: boolean;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  // รายการลดลงจนหน้านี้ไม่มีแล้ว (เช่น ปิดรหัสตัวสุดท้ายของหน้า) → ถอยไปหน้าสุดท้ายที่มี
  useEffect(() => {
    if (!loading && page >= pages) onPage(pages - 1);
  }, [loading, page, pages]);
  if (pages === 1) return null;
  return (
    <nav className="admin-pager" aria-label="แบ่งหน้า">
      <button type="button" className="secondary-btn" disabled={loading || page === 0} onClick={() => onPage(page - 1)}>
        ‹ ก่อนหน้า
      </button>
      <span aria-live="polite">
        หน้า {page + 1} / {pages}
      </span>
      <button type="button" className="secondary-btn" disabled={loading || page + 1 >= pages} onClick={() => onPage(page + 1)}>
        ถัดไป ›
      </button>
    </nav>
  );
}
