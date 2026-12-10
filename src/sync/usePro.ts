// สถานะ Jigsawdays Pro สำหรับหน้าจอทั่วไป (โหลดตัวควบคุมแบบ lazy ไม่ดึง supabase เข้า bundle หลัก)
import { useEffect, useState } from 'react';
import { cloudEnabled } from '../config';

export interface ProStatus {
  until: string; // YYYY-MM-DD
  daysLeft: number;
}

function bangkokToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

export function proDaysLeft(until: string, today = bangkokToday()): number {
  const ms = Date.parse(`${until}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/** null = ไม่ได้ใช้ Pro (หรือยังไม่ล็อกอิน / ปิดระบบคลาวด์) */
export function usePro(): ProStatus | null {
  const [pro, setPro] = useState<ProStatus | null>(null);
  useEffect(() => {
    if (!cloudEnabled()) return;
    let unsub: (() => void) | undefined;
    let alive = true;
    void import('./controller').then(({ accountStore }) => {
      if (!alive) return;
      const read = () => {
        const s = accountStore.get();
        setPro(s.session && s.isMember && s.memberUntil ? { until: s.memberUntil, daysLeft: proDaysLeft(s.memberUntil) } : null);
      };
      read();
      unsub = accountStore.subscribe(read);
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);
  return pro;
}
