# Hosting migration — 2026-12-30 (Asia/Bangkok)

## Current architecture
- Source repo: `17ver/jigsawdays`, branch `main`.
- Cloudflare Pages project: `jigsawdays`; Git-integrated automatic deploy; build `npm test && npm run build`; output `dist`; root repo; environment `NODE_VERSION=22`.
- Production: https://jigsawdays.com ; preview/diagnostics: https://jigsawdays.pages.dev.
- Custom domains: apex and www both showed Active and SSL enabled in Cloudflare dashboard. DNS changed to CNAME targets `jigsawdays.pages.dev`. No nameserver move.
- Added enabled Single Redirect named `Jigsawdays - www to canonical domain`: host equals www.jigsawdays.com; dynamic URL `concat("https://jigsawdays.com", http.request.uri.path)`; 301, preserve query. Verify via fresh browser.
- GitHub workflow deploy.yml is CI-only (no GitHub Pages publish); keep weekly DB backup workflow untouched.
- No database migration, Auth redirect change, payment modification, PWA code change or data deletion. IndexedDB remains `jigsawme`; production origin remains https://jigsawdays.com.

## Validation performed
- Cloudflare reported successful first deploy using the existing main branch (including npm test then build).
- On pages.dev: opened home, toggled a sample habit then undid it; accessed Diary and Review. No production data manipulation.
- Production browser loaded existing local habit data after DNS cutover; both custom domains reported Active + SSL.
- Not yet fully tested: real LINE login, cloud sync, slip verification/payment, PWA updates on all devices, offline behavior. Verify using non-destructive flows; never make a real payment as a test without permission.
- User should export local JSON backups from each relevant device; do not clear browser storage or uninstall PWA. Do not copy private diary content into GitHub.

## Future deployments
Push/merge to main → Cloudflare builds and publishes on success. Use Pages deployment previews for test data. CI workflow independently tests/builds; no publish to GitHub Pages. Roll back a bad build via Cloudflare Pages deployment history or revert the offending commit; no DB schema changes during rollback.

## Emergency hosting rollback (only if required and explicitly approved)
Original DNS was four apex A records 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 and www CNAME 17ver.github.io, all DNS only and TTL Auto. Before restoring these, confirm GitHub Pages is still or again serving the exact canonical host with SSL; restore original deployment workflow from Git history if necessary. Remove conflicting Pages custom-domain bindings and disable the new www redirect if needed. Never change Supabase or erase IndexedDB to fix hosting. Prefer Cloudflare rollback instead of returning to GitHub Pages for commercial usage.
