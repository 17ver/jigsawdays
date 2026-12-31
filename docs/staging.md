# Jigsawdays Staging (2026-12-30)

- Live: main, jigsawdays.com, production Supabase. Do not change live data.
- Test: staging branch, separate Cloudflare Pages project `jigsawdays-staging`, domain staging.jigsawdays.com, Supabase project `jigsawdays-staging` (fbahhwksbrweteydvpfn).
- Build staging: `npm test && npm run build:staging`, Node 22, output `dist`. Normal `npm run build` is production mode. The staging command validates generated assets and refuses to deploy if they contain the production database project reference.
- The application requires a matching mode AND hostname to enable the cloud. Unknown hosts, mismatched modes, and localhost are intentionally offline. CSP selects the matching Supabase origin.
- No production data/secret keys are copied. The publishable client key is public by design; RLS is required. Production payment and LINE login are disabled outside the canonical production host.
- Staging uses pre-created test-only email/password accounts; create these separately in the staging Supabase dashboard. Never use real diary/health data, real backup files, payment slips, or production login credentials. Staging has its own `verify-slip` function in mock mode (`SLIP_MOCK=on`, no SlipOK key, no real payments) and one scheduled job for its queue; steps are in `supabase/README.md`.
- The staging UI has a visible test banner and a separate login panel; test Pro by issuing a staging-only code or granting test membership in staging. Stage analytics beacon is removed from the app build. Public FAQ link is hidden in the staging UI; it is production guidance, not a staging payment workflow.
- Before deploying: check branch and build mode. Do not point staging.jigsawdays.com at the production Pages project. Do not merge a branch to main without testing and explicit approval.
- Remaining hardening: restrict public access to the staging site (Cloudflare Access), review whether public self-sign-up is disabled, review/disable production-project preview builds (not changed as part of this work), and test mobile/PWA installations on actual devices. This is not a full application security audit.

## Deployment and acceptance results — 2026-12-30 (Bangkok)

- Staging Pages project: `jigsawdays-staging` — connected to `17ver/jigsawdays`, production branch **staging** (Cloudflare's production label applies only to this separate project); other branch automatic previews disabled.
- URL: https://staging.jigsawdays.com (Cloudflare Active; SSL enabled). Alternate URL https://jigsawdays-staging.pages.dev. Use the custom domain for normal testing; the alternate domain has independent local browser storage and is useful to simulate another client.
- Tested deployed commit `ce86cefad0056837edb72d777bdaa0422b5fe60b`. CI: 136/136 tests passed; standard and staging builds succeeded. Staging output validator confirmed no production database reference, correct staging reference, noindex, and no production analytics beacon.
- One synthetic email/password account exists: `staging-tester@example.com`, test Pro expiry 2027-01-29. Its password is intentionally not stored in Git. Do not copy credentials into repository docs or production.
- Live UI tests: login, new daily habit, completion, diary creation, two-way sync between staging.jigsawdays.com and jigsawdays-staging.pages.dev, including edited diary from second origin back to first. Both independent origins displayed the expected data. Actual phone/PWA not tested.
- Staging database confirmed 11 live records for the test account (6 habits, 3 completion logs, 1 diary, 1 meta). Synthetic marker: `STAGING QA 20261230`. Production read-only check: zero matching test accounts and zero matching test records.
- RLS read checks in staging: authenticated owner returned 11 records; simulated unrelated authenticated user returned 0; anon was denied table SELECT (42501). Both database projects were separate; this is a targeted verification, not an exhaustive audit of all policies or endpoints.
- Main was not changed: `642b34dc20fb805d6d5214feeaa16b4f3cbac63d`. No live data writes, payment test or real LINE login. Test records intentionally remain for further testing.

## Slip check acceptance — 2026-12-31

- Migration 017 and the matching `verify-slip` were installed on staging; `supabase/tests/payment.sql` passed there.
- End-to-end with mock slips and two temporary fake users: accepted, rejected, duplicate, queued-then-approved by the real scheduler, and too-many-requests cases all behaved as expected. Test users and mock payments were removed afterwards.
- Not covered: a real SlipOK response and the slip screen in the app (payment UI is off on staging).
