# Run SkillSphere locally

## Without accounts

Start with Node.js 24, npm 11 and the root lockfile. From the repository root run `npm ci`, then `npm test`. The suite applies [the initial migration](../apps/web/drizzle/migrations/0000_baseline.sql) to PGlite in memory. It creates its own client, freelancers, administrator, gigs and proposals. The test adapter replaces Clerk and gateway calls inside the test process only. No development login bypass is available in the app.

For a build-only check, use the non-listening loopback database URL from [Verify](../.github/workflows/verify.yml) in the build process. The database module requires a URL at import. A successful build says nothing about database connectivity. See [verification](VERIFICATION.md) for exact commands.

## Interactive development

1. Create an empty disposable PostgreSQL database named `skillsphere_local` and a role with permission to create tables in it. Use an isolated Clerk development instance. Keep accounts synthetic.
2. Copy [apps/web/.env.example](../apps/web/.env.example) to `apps/web/.env.local`. Set the local connection URL, Clerk publishable key and Clerk secret in the private file. Use the supplied login and registration paths. Only variables prefixed with `NEXT_PUBLIC_` belong in the browser. Check that inherited environment variables do not point elsewhere.
3. From the root apply the migration below. The [Drizzle configuration](../apps/web/drizzle.config.ts) loads the web workspace's local environment. Check the target before running. The baseline creates the full schema, including test orders.
4. Start the web process and open [localhost](http://localhost:3000). Register a client in one profile and a freelancer in a separate profile. Complete onboarding, post a brief as the client, then find it in Discover Gigs. Submit a positive whole-rupee bid, a delivery estimate and a proposal of 20–1,000 characters. Return to the client to accept the bid. An administrator requires a separately provisioned database role.

```sh
cd apps/web
npx drizzle-kit migrate
cd ../..
npm run dev -w web
```

**Existing databases** need a separate migration review. Compare an isolated schema copy with the baseline, reconcile migration history and check existing proposal states before applying a reviewed delta. Do not replay the full baseline on a populated schema or copy historical payment flags into test orders. If the `test_orders` table is missing or the test keys are unavailable, the owner can still use the gig page. Checkout stays disabled.

## Optional services

| Capability | Configuration and failure behavior |
| --- | --- |
| Live refresh | Copy [server/.env.example](../server/.env.example) to `server/.env`. Set the same private `REALTIME_SECRET` in both services. Set `WEB_ORIGIN` to the exact web origin without a trailing slash. Set `NEXT_PUBLIC_SOCKET_URL` in the web app to the socket origin. Development defaults to http://127.0.0.1:3001 on the web side. Run `npm run dev` from the root instead of the web-only command. Check `GET /health` on the socket origin. Chat supports manual refresh without it. |
| Similarity | Leave `HUGGINGFACE_API_KEY` unset to use reputation locally. Enabling similarity sends brief text, bios and skill names to an external inference provider. Obtain consent and verify endpoint availability first. |
| Throttling | Both Upstash REST settings enable the matching route's per-user limit. No Redis enforcement without them. |
| Attachments | Cloudinary credentials enable the upload integration. Treat returned URLs as potentially public. Use synthetic files only until delivery permissions and retention have been reviewed. |
| Checkout | Leave all Razorpay settings blank for the offline suite. See [test checkout](PAYMENTS.md) for the separate provider configuration. |

## Hosting

Build from the workspace root with `npm run build`. The Next.js service starts with `npm run start -w web`. The socket service needs its own persistent Node process, `node server/dist/index.js`, with runtime variables supplied by the host. Use HTTPS, an exact allowed origin and a public socket URL fixed at web build time. Keep the socket service on one instance while tickets live in memory.

Before granting access, verify Clerk instance and redirect settings, migration history, database permissions, restricted secrets, WebSocket forwarding and authorized webhook delivery in isolation. Test signed-out access, both participants, an unrelated user, a suspended user and failover. Review any automatic deployment triggers before pushing a branch. No production release or live payment configuration is covered here.
