import { describe, expect, it } from 'vitest';
import { minutesLeft, parseWait, waitProgress } from './slipWait';

const M = 60_000;
const w = { user: 'u', start: 0, until: 10 * M };

describe('เวลารอตรวจสลิป', () => {
  it('นับนาทีที่เหลือปัดขึ้น และไม่ติดลบ', () => {
    expect(minutesLeft(w, 0)).toBe(10);
    expect(minutesLeft(w, 9 * M + 1)).toBe(1);
    expect(minutesLeft(w, 12 * M)).toBe(0);
    expect(waitProgress(w, 5 * M)).toBe(0.5);
    expect(waitProgress(w, 99 * M)).toBe(1);
  });
  it('ค่าที่จำไว้เสียหรือเก่าเกิน 1 วัน = ไม่ได้รอ', () => {
    expect(parseWait(JSON.stringify(w), 5 * M)).toEqual(w);
    expect(parseWait(JSON.stringify(w), 25 * 60 * M)).toBeNull();
    expect(parseWait('{"user":1}', 0)).toBeNull();
    expect(parseWait('x', 0)).toBeNull();
    expect(parseWait(null, 0)).toBeNull();
  });
});
