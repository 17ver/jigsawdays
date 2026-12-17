import { describe, expect, it } from 'vitest';
import { claimAutoReload, isChunkLoadError } from '../lib/staleApp';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('isChunkLoadError', () => {
  it('รู้จักข้อความของแต่ละเบราว์เซอร์', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true); // Chrome
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true); // Safari
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://x/a.js'))).toBe(true); // Firefox
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true);
  });
  it('ไม่นับข้อผิดพลาดอื่น', () => {
    expect(isChunkLoadError(new Error('Failed to fetch'))).toBe(false);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('claimAutoReload', () => {
  it('โหลดใหม่เองได้ 1 ครั้ง แล้วไม่วนลูปภายใน 1 นาที', () => {
    const s = memStore();
    expect(claimAutoReload(s, 1_000_000)).toBe(true);
    expect(claimAutoReload(s, 1_030_000)).toBe(false);
    expect(claimAutoReload(s, 1_061_000)).toBe(true);
  });
  it('ไม่มีที่จด = ไม่โหลดเอง (กันลูป)', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    expect(claimAutoReload(broken)).toBe(false);
  });
});
