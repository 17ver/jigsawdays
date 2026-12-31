// Fail closed: both the build mode and deployed hostname must match.
export type AppEnvironment = 'production' | 'staging' | 'offline';

export function resolveAppEnvironment(hostname: string, mode: string): AppEnvironment {
  if (mode === 'production' && hostname === 'jigsawdays.com') return 'production';
  if (mode === 'staging' && (
    hostname === 'staging.jigsawdays.com' ||
    hostname === 'jigsawdays-staging.pages.dev' ||
    hostname.endsWith('.jigsawdays-staging.pages.dev')
  )) return 'staging';
  return 'offline';
}
