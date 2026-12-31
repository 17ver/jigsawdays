import { describe, expect, it } from 'vitest';
import { resolveAppEnvironment } from '../lib/environment';

describe('environment isolation', () => {
  it('allows production only on its canonical host with production mode', () => {
    expect(resolveAppEnvironment('jigsawdays.com', 'production')).toBe('production');
    expect(resolveAppEnvironment('jigsawdays.com', 'staging')).toBe('offline');
    expect(resolveAppEnvironment('jigsawdays.com', 'development')).toBe('offline');
  });
  it('accepts the staging domain and project preview host only in staging mode', () => {
    for (const host of ['staging.jigsawdays.com', 'jigsawdays-staging.pages.dev', 'abc.jigsawdays-staging.pages.dev']) {
      expect(resolveAppEnvironment(host, 'staging')).toBe('staging');
      expect(resolveAppEnvironment(host, 'production')).toBe('offline');
    }
  });
  it('rejects other hosts, including localhost and lookalikes', () => {
    for (const host of ['', 'localhost', '127.0.0.1', 'jigsawdays.pages.dev', 'staging.jigsawdays.com.example.com', 'fakejigsawdays-staging.pages.dev']) {
      for (const mode of ['production', 'staging', 'test', 'development']) {
        expect(resolveAppEnvironment(host, mode)).toBe('offline');
      }
    }
  });
});
