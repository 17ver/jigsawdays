# Jigsawdays Staging (2026-12-30)

- Live: main, jigsawdays.com, production Supabase. Do not change live data.
- Test: staging branch, planned separate Cloudflare Pages project `jigsawdays-staging`, domain staging.jigsawdays.com, Supabase project `jigsawdays-staging` (fbahhwksbrweteydvpfn).
- Build staging: `npm test && npm run build:staging`, Node 22, output `dist`. Normal `npm run build` is production mode. The staging command validates generated assets and refuses to deploy if they contain the production database project reference.
- The application requires a matching mode AND hostname to enable the cloud. Unknown hosts, mismatched modes, and localhost are intentionally offline. CSP selects the matching Supabase origin.
- No production data/secret keys are copied. The publishable client key is public by design; RLS is required. Production payment and LINE login are disabled outside the canonical production host.
- Staging uses pre-created test-only email/password accounts; create these separately in the staging Supabase dashboard. Never use real diary/health data, real backup files, payment slips, or production login credentials. No payment Edge Function or production scheduled jobs are installed on staging.
- The staging UI has a visible test banner and a separate login panel; test Pro by issuing a staging-only code or granting test membership in staging. Stage analytics beacon is removed from the app build. Public FAQ link is hidden in the staging UI; it is production guidance, not a staging payment workflow.
- Before deploying: check branch and build mode. Do not point staging.jigsawdays.com at the production Pages project. Do not merge a branch to main without testing and explicit approval.
- Next: create the dedicated Pages project, configure hostname, disable production preview builds or ensure previews cannot use production, configure access restrictions and test accounts, then verify actual network requests and cross-device sync against staging.
