# Verification record

**23 December 2026** · Engineering commit `e55ac61` · Windows x64, Node 24.22.3, npm 11.6.2, Next.js 16.2.6. The counts below refer to this revision and environment.

## Reproduce the local checks

Use a new checkout, without environment files. In PowerShell, from the root run each command in order and stop on a nonzero exit.

```powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:DATABASE_URL = 'postgres://127.0.0.1:1/skillsphere_build'
$env:npm_config_audit = 'false'
$env:npm_config_fund = 'false'
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

The database URL is a build placeholder. The suite replaces the database module before loading routes. [CI](../.github/workflows/verify.yml) runs the same five npm steps on Ubuntu with read-only repository permissions. See the [GitHub Actions runs](https://github.com/Rohit7606/SkillSphere/actions/workflows/verify.yml) for results by commit.

| Check | Baseline `f50bb59` | Local engineering revision |
| --- | --- | --- |
| Install | Clean install succeeded | Clean export installed 835 packages. Deprecation notices for two esbuild-kit packages and node-domexception. No dependency audit claim. |
| Lint | Web reported 79 errors and 69 warnings. Shared and server lacked lint scripts. | Web ESLint passed with 81 warnings. 72 unused variables, eight image element warnings and one React compiler compatibility warning. Shared and server have TypeScript checks only. |
| Types | Six Motion errors in the freelancer profile | All three workspaces passed. |
| Tests | No root test script | 12 passed, zero failed or skipped. |
| Build | Web failed on Motion types. Shared and server compiled. | All three built. Next generated 17 static pages. The nested clean export emitted a workspace-root warning because the parent tooling directory also contained a lockfile. |

## What the tests exercise

- [The suite](../tests/workflows.test.cjs) checks score shape, finite range, tie order, missing configuration, simulated timeout and provider failure. It exercises signed-out, wrong-role, owner and administrator decisions with a substituted session.
- [The fixture](../tests/fixture.cjs) applies the baseline SQL to PGlite. Route calls cover competing proposals, persisted chat, suspension, notification ownership, assigned milestone transitions and test checkout. The release checks at `3dc2dd6` also verify that a live-mode key prefix or a missing `test_orders` table disables checkout. The actual signature helpers run with temporary test material. Provider requests are simulated. Callback and webhook retries converge on one record. This does not reproduce multi-connection database contention.
- Socket.IO runs on a temporary loopback port. The test rejects the wrong origin, a replayed ticket and an unauthorized publisher. It checks targeted refresh, disconnect and a new connection with a fresh ticket. Hosted reconnect behavior remains open.

## Browser evidence and regeneration

The optional [capture script](../tests/capture.cjs) uses Playwright 1.63.0 and Chromium. Install them separately for documentation work after the build. For example, from the repository root in PowerShell use an isolated tooling folder.

```powershell
npm install --prefix build/browser --no-save playwright@1.63.0 fontkit@2.0.4 wawoff2@2.0.1 sharp@0.34.5
$env:NODE_PATH = (Resolve-Path build/browser/node_modules).Path
& ./build/browser/node_modules/.bin/playwright.cmd install chromium
node tests/capture.cjs
node docs/artwork.cjs
node docs/gallery.cjs
node docs/banners.cjs
```

The README uses banner B, with the mobile search view and illustrated briefcase and profile. Both banner layouts and all ten text-bearing SVGs share [the app’s Space Grotesk font](space-grotesk.cjs). Edit wording in [the generator](artwork.cjs). It shapes and outlines regular and bold labels so badges and diagrams keep their typography without a local font installation. Each outlined label retains its wording in an SVG title. The animation and static version use the same layout.

The [renderer](../tests/render.cjs) uses the built CSS, local fonts and real page modules. It substitutes navigation, Clerk identity and server actions. The browser intercepts requests locally. Desktop ran at 1440 × 980 and the phone viewport at 390 × 844. The search path showed four open gigs, one result for “booking”, an empty state, a reset and an injected 503 alert. The client saw reputation fallback. The worker saw saved messages with live updates offline. Manual refresh and a simulated checkout response triggered the expected browser actions. The browser callback check stubs the checkout script and JSON endpoints. It never opens a real checkout.

Review files under `build/shots` before copying the eight named PNGs into `docs/assets`. Keep original aspect ratios. Run [the framing script](gallery.cjs) after updating the PNGs. It surrounds each selected capture with a gradient and a frame, then verifies that the application pixels in the lossless WebP match the original PNG. The full-size links open the untouched captures. For the GIF, trim the continuous recording under `build/video` to the search sequence using the printed offsets as a guide. Check the first and last frames. Export at 900 pixels wide and nine frames per second. The checked-in animation has 47 frames. Timings vary by machine. Regenerate the two banners after updating the source PNGs. [SVG artwork](artwork.cjs) and [banner layouts](banners.cjs) are editable.

## Screenshot sources

The six images with the `original-` prefix are unchanged PNGs from the [earlier README](https://github.com/Rohit7606/SkillSphere/blob/f50bb59f9d54d3b231b2434811c97c2d7f1ced9a/README.md). These Shots presentations show the previous interface. Their captions identify the earlier views within each workflow. The recording and the other captures use local components with sample data. The checkout diagram documents the test flow. The earlier payment confirmation does not establish a verified capture. The sample bid in the walkthrough comes from the [fixture](../tests/fixture.cjs).

## Hosted sign-in

On 23 December 2026, an anonymous visit to the [public URL](https://skill-sphere-web-chi.vercel.app) followed HTTP 307 redirects to a 200 sign-in page in Clerk development mode. No signed-in hosted screen, live inference, hosted socket service, upload, external payment, full PostgreSQL migration or production operation was verified.
