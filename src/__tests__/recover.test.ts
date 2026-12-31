import { describe, expect, it } from 'vitest';
import { appScriptUrls, isChunkLoadError } from '../lib/recover';

const O = 'https://jigsawdays.com';

describe('ไฟล์ย่อยของแอปโหลดไม่ได้หลังขึ้นรุ่นใหม่', () => {
  it('รวมไฟล์จาก error กับไฟล์ที่หน้านี้เคยขอ ไม่ซ้ำ', () => {
    const err = new TypeError(`Failed to fetch dynamically imported module: ${O}/assets/AccountCard-abc.js`);
    expect(isChunkLoadError(err)).toBe(true);
    expect(appScriptUrls(err, [`${O}/assets/controller-x.js`, `${O}/assets/AccountCard-abc.js`], O)).toEqual([
      `${O}/assets/AccountCard-abc.js`,
      `${O}/assets/controller-x.js`,
    ]);
  });
  it('ไม่แตะไฟล์จากเว็บอื่นหรือไฟล์ที่ไม่ใช่ JS ของแอป', () => {
    expect(appScriptUrls(undefined, ['https://other.example/assets/a.js', `${O}/assets/a.svg`, `${O}/sw.js`], O)).toEqual([]);
  });
});
