import { describe, expect, it } from 'vitest';
import { detectPlatform, isInAppBrowser } from './install';

describe('detectPlatform', () => {
  it('iPhone / iPad / Android / คอม', () => {
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', 5)).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5)).toBe('ios'); // iPadOS
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0)).toBe('desktop');
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile', 5)).toBe('android');
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', 0)).toBe('desktop');
  });
});

describe('isInAppBrowser', () => {
  it('จับ LINE/Facebook ได้ ไม่จับ Safari', () => {
    expect(isInAppBrowser('Mozilla/5.0 (iPhone) Mobile/15E148 Line/14.20.0')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]')).toBe(true);
    expect(isInAppBrowser('Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/604.1')).toBe(false);
  });
});
