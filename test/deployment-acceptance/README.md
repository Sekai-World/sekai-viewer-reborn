# Deployed-site Playwright acceptance

This independent suite targets an already-deployed Test environment. It never deploys, seeds or
cleans cluster state. A trusted orchestrator must serialize runs, provide Test-only fixtures, apply
the independent default-deny deployment egress policy, and clean/reconcile fixture-owned data even
after a failed or interrupted run. Browser tests do not issue cleanup writes.

## Runtime inputs

Pass these names only through the trusted runner's protected environment injection. Do not put
values in repository files, `.env` files, command-line arguments, logs or reports.

- `CLASSIC_BASE_URL`: `https://classic-site-test.<test-tailnet>/`.
- `NEO_BASE_URL`: `https://neo-site-test.<test-tailnet>/`.
- `OIDC_ISSUER_URL`: `https://<canonical-test-issuer-host>/realms/sekai-viewer`.
- `ACCEPTANCE_OIDC_CLIENT_ID`: fixed to `sekai-viewer-test`.
- `ACCEPTANCE_USERS_JSON`: exactly 11 role entries (`ordinary`, `other`, `level1`, `level2`,
  `level3`, `level4`, `expired`, `ticket`, `vote`, `sync`, `passkey`). Each username must be
  exactly `sv-acceptance-<role>` and every password must be distinct.
- `ACCEPTANCE_TICKET_CODE`: a Test-only, single-use, 16-character Crockford Base32 fixture.
- `ACCEPTANCE_POLL_ID`: the canonical UUID of an open Test poll with at least two options and a
  vote identity with a positive allowance.

The canonical issuer must resolve privately through cluster DNS. URL parsing rejects short names,
aliases, unlisted hosts, ports, credentials, query strings, hashes
and path suffixes. Before entering either credential field, the browser verifies the actual OIDC
authorization URL, realm path, fixed client ID, exact redirect URI, Keycloak login page and POST
form action. It never fills credentials on a mismatch. The same client ID is checked for logout;
after logout, the suite verifies that Keycloak presents the credential form again.

## Offline commands

From the repository root:

```bash
pnpm check:acceptance
pnpm exec vitest run test/deployment-acceptance/ad-config.test.ts
pnpm test:acceptance:list
docker run --rm --init sekai-viewer-acceptance:1.65.1 --list --reporter=list
```

The container command uses an already-built local image and only enumerates tests; it does not
connect to a deployment or read runtime inputs. The Dockerfile pins Playwright `1.65.1` by digest,
uses a non-root user and prepares writable temporary paths.

## Containment, ads and evidence

- Chromium can reject a token refresh from a Playwright-fulfilled document with
  `LocalNetworkAccessPermissionDenied`. Each disposable context grants `localNetwork` only to
  the two fixed HTTPS Test site origins. Loopback stays denied. This permission controls which
  pages can initiate requests; the route guard and NetworkPolicy still restrict destinations.
- TLS verification stays enabled and service workers are blocked. Only the two site hosts' top-level
  document navigations are fetched by the harness; `maxRedirects: 0` prevents a response redirect
  from forwarding any navigation data, and redirects are rejected. Other browser requests are
  limited to the exact HTTPS Test origins; WebSockets and all other external requests are blocked.
  The Test asset host permits image GETs and chart SVG HEAD probes without redirects. For Classic
  only, the private static gateway allows regional raster images and chart PNG/SVG previews by
  image GET and chart SVG probes by HEAD. SVG previews require `image/svg+xml` and are sandboxed.
  The harness makes a separate anonymous request with no browser headers, query
  parameters, cookies or redirects and never forwards upstream cookies. The browser
  aborts MP3 preloads locally and answers public dictionary lookups with a local 404 to exercise
  bundled English. The independent deployment egress policy remains required.
- The deployed `PUBLIC_ADSENSE_*` values must remain blank. The harness verifies each site's exact
  SvelteKit bootstrap `env` values occur once and are empty, then changes only those values in the
  browser's document response. Real site
  ad components render and gate the synthetic units. The only fulfilled external script URL is the
  exact synthetic publisher URL; its stub processes queued pushes, sets `data-ad-status` and fills
  responsive slots with an empty fixed-height creative. It never contacts an ad service.
- The cases cover real home/detail components, responsive placement, unfilled collapse, entitlement
  pending/503, supporter-level convergence, ticket redemption/duplicate business code, and Neo's
  hidden ad-free component. An unconfigured run separately confirms that blank deployment settings
  render no ad slots or load no script.
- `preserveOutput` is `never`; traces, screenshots, videos, storage state and console output are
  disabled. Playwright's temporary output directory is under `/tmp`. The evidence file is
  `cases.json`; each case contains exactly an `id` and `status`, where `id` is the project and stable
  case ID joined as `chromium-390/AC-P0-001`. It contains no URLs, durations, response bodies,
  usernames, ticket codes, tokens or error text.
- A skip, timeout, interruption, missing result or unassigned stable ID makes the report and run
  fail. There are no retries. A missing report is invalid evidence for an independent trusted
  endpoint.

## Current coverage boundary

P0 Chromium checks run at 390 px, with selected layout/navigation checks also enumerated at 1440 px:
OIDC return/SSO/logout, private cache headers and callbacks, account isolation and sync,
representative detail routes, supporter entitlement parity, ticket redemption, poll
validation/replacement/quota, and real-component ad gates. `ordinary` account data and `vote`
changes are intentionally left for the trusted fixture cleanup job; the browser never restores them
with unconditional API writes.

P1 remains follow-up coverage: Firefox/WebKit, locale/theme, refresh-token expiry, cross-tab state,
virtual WebAuthn, supporter privacy, legacy links and the service-worker upgrade test.
