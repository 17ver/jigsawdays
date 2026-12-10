import { useEffect, useState } from 'react';
import { todayISO } from './lib/dates';

/** วันนี้ (เวลาไทย) — อัปเดตเองเมื่อข้ามเที่ยงคืน หรือกลับมาเปิดแอป */
export function useToday(): string {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const tick = () => setToday(todayISO());
    const id = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}
