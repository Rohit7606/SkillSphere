[![SkillSphere — Find a freelancer. Follow the work.](docs/assets/banner-b.png)](docs/assets/banner-b.png)

# SkillSphere

SkillSphere is a freelance marketplace where clients post projects and compare bids by price, delivery time and approach. Freelancers can find work by location and budget, submit a proposal and share progress with the client in a project chat.

[![Next.js](docs/assets/next.svg)](apps/web/package.json)
[![TypeScript](docs/assets/ts.svg)](apps/web/tsconfig.json)
[![PostgreSQL](docs/assets/pg.svg)](docs/ARCHITECTURE.md)
[![Drizzle ORM](docs/assets/drizzle.svg)](apps/web/lib/db/schema/index.ts)
[![Socket.IO](docs/assets/socket.svg)](server/index.ts)
[![Matching](docs/assets/match.svg)](apps/web/lib/ranking.ts)

[Explore the product](#product-tour) · [Ranking](#how-ranking-works) · [Architecture](#architecture) · [Local setup](#local-setup) · [Verification](#verification) · [Original gallery](#original-gallery)

## Product tour

**Find a project.** A freelancer looking for calendar work searches for “booking” and narrows four open briefs to one. The recording also shows what happens when a search comes up empty and how to return to the full list.

[![Discover Gigs search, empty state and reset](docs/assets/search.gif)](docs/assets/search.gif)

[Open the full-size search screen](docs/assets/search.png) · The recording and the two galleries below use sample accounts and projects.

<details>
<summary><strong>Client workspace · project overview, brief and bids</strong></summary>

[![Client dashboard with a labelled sample chart](docs/assets/home.webp)](docs/assets/home.png)
[![Client filling out a new gig form](docs/assets/create.webp)](docs/assets/create.png)
[![Incoming proposals showing scope, price and delivery time](docs/assets/proposals.webp)](docs/assets/proposals.png)

</details>

<details>
<summary><strong>From shortlist to delivery · four more screens</strong></summary>

[![Gig details with reputation fallback clearly labelled](docs/assets/ranking.webp)](docs/assets/ranking.png)
[![Freelancer profile with skills and empty portfolio](docs/assets/profile.webp)](docs/assets/profile.png)
[![Accepted freelancer’s progress tracker beside saved messages](docs/assets/work.webp)](docs/assets/work.png)
[![Mobile discovery filters](docs/assets/phone.webp)](docs/assets/phone.png)

</details>

Open any screenshot to see it at full size. On a phone, start with the [mobile search view](docs/assets/phone.png).

### Original gallery

These screens from the original SkillSphere README show both sides of the marketplace. Open a gallery to see the forms and project views from that version.

<details>
<summary><strong>Posting and bidding · new gig, discovery and proposal form</strong></summary>

A client sets the brief, budget and location. Freelancers can filter open gigs and respond with a price, delivery estimate and cover letter.

[![Client entering a mobile app brief, location and budget](docs/assets/original-brief.png)](docs/assets/original-brief.png)

[![Freelancer browsing open gigs with location and budget filters](docs/assets/original-search.png)](docs/assets/original-search.png)

[![Freelancer writing a proposal with a bid amount and delivery time](docs/assets/original-proposal.png)](docs/assets/original-proposal.png)

</details>

<details>
<summary><strong>Managing a project · received bids, meetings and milestone progress</strong></summary>

The client can revisit accepted proposals, check meeting times and review the project’s milestones alongside the original bid.

[![Received proposals with bid amounts and delivery estimates](docs/assets/original-bids.png)](docs/assets/original-bids.png)

[![Meeting schedule with completed and confirmed bookings](docs/assets/original-schedule.png)](docs/assets/original-schedule.png)

[![Project detail with completed milestone and accepted proposal](docs/assets/original-milestones.png)](docs/assets/original-milestones.png)

</details>

## From a brief to a review

For a research dashboard with a ₹24,000 budget, a freelancer offers a clickable prototype and annotated components for ₹20,000 in eight days. The client can check the scope against the brief before accepting. The agreed price then follows the project into test checkout.

| Stage | Client | Freelancer |
| --- | --- | --- |
| Discovery | Post the brief, location and budget | Search open projects and inspect the scope |
| Selection | Compare proposals and choose one | Submit a price, timeline and approach |
| Delivery | Add milestones and review submissions | Ask questions in project chat and submit work |
| Closeout | Approve completed milestones or raise a dispute | Check progress and review the completed engagement |

Acceptance starts the project. A transaction locks the gig while the server checks for an existing decision. If two requests compete, the later request sees a conflict. This prevents two freelancers from receiving the same assignment through the acceptance route.

Administrators can inspect disputes and record decisions. A decision changes project records only. It cannot issue refunds or release funds.

## How ranking works

[![Animation tracing the gig brief and profile text through similarity or reputation ranking](docs/assets/matching-motion.svg)](docs/assets/matching.svg)

[Static diagram](docs/assets/matching.svg) · [Ranking code](apps/web/lib/ranking.ts) · [API route](apps/web/app/api/ai/match/route.ts)

The gig owner can request up to five recommendations. The route takes up to 50 active freelancer profiles in stable ID order. It compares the title and description with each bio and skill list through an optional Hugging Face sentence-similarity request targeting `sentence-transformers/all-MiniLM-L6-v2`.

A usable response must contain one finite number per candidate within the accepted cosine range of −1 to 1. Results sort by descending similarity with an ID tie-breaker. The value measures text similarity. It cannot predict whether a freelancer will deliver good work.

Without a token, or when the request times out, fails or returns invalid data, the server sorts by stored reputation and omits similarity. The interface explains the switch. An empty candidate pool returns no results. The candidate limit bounds request size by profile count but can exclude strong matches beyond the first page.

## Architecture

[![Identity, web application, database and optional integrations](docs/assets/architecture.svg)](docs/assets/architecture.svg)

[Full-size architecture](docs/assets/architecture.svg) · [Follow a request](docs/ARCHITECTURE.md)

The npm workspace contains a Next.js 16 application, an Express and Socket.IO process, and a small shared Zod package. Next.js handles server-rendered pages, interactive React components, server actions and HTTP routes. Clerk supplies identity. Drizzle maps application users to client and freelancer records in PostgreSQL.

**Message delivery.** Only the gig owner and accepted freelancer can exchange messages through the project API. The application saves a message first. The socket service then signals private user rooms to refresh. Clients reload the conversation through the authorized endpoint. That adds a read, but keeps chat content out of the notification channel. If the service is down, the page offers manual refresh.

**Test checkout.** Razorpay runs in test mode. SkillSphere does not hold or transfer money. The server uses the accepted bid in rupees to calculate paise, records the order and snapshots the current milestone IDs. It checks signed evidence and retrieves the payment from Razorpay before recording a test capture. Repeated confirmations converge on the same order. A milestone amount is a planning field. There is no per-milestone settlement.

[![Independent work approval and test capture workflows](docs/assets/checkout.svg)](docs/assets/checkout.svg)

[Full-size checkout diagram](docs/assets/checkout.svg) · [How confirmation works](docs/PAYMENTS.md)

## Local setup

Use Node.js 24 and npm 11. Run the following from the repository root on the revision containing this README.

```sh
npm ci
npm run typecheck
npm test
```

The tests create a disposable database in memory. They use synthetic identities and simulated provider responses. No external account is required for those commands.

For the interactive application, configure a disposable PostgreSQL database and Clerk development instance using [the setup guide](docs/SETUP.md). Copy the workspace examples to the locations listed there. Start the web process with `npm run dev -w web`. For both processes, set matching realtime configuration and run `npm run dev`. Open [localhost](http://localhost:3000).

Deploy the web app and long-running socket process separately. The web origin, published socket URL and server credential must agree. Keep database access, payment secrets and service credentials on the server. Review the [hosting checklist](docs/SETUP.md#hosting) before publishing.

## Verification

All three workspaces built and 12 automated tests passed locally on 23 December 2026. The [verification record](docs/VERIFICATION.md) covers the test environment, browser captures and [hosted sign-in](https://skill-sphere-web-chi.vercel.app).

| Local check | Scope |
| --- | --- |
| `npm run lint` | Web ESLint rules |
| `npm run typecheck` | Web, shared and server TypeScript |
| `npm test` | Ranking, role checks, proposal selection, messages, checkout, milestones and local sockets |
| `npm run build` | Next.js production build and both TypeScript packages |

[GitHub Actions runs](https://github.com/Rohit7606/SkillSphere/actions/workflows/verify.yml) · [CI configuration](.github/workflows/verify.yml) · [Architecture and data model](docs/ARCHITECTURE.md) · [Checkout boundaries](docs/PAYMENTS.md)

### Integration scope

- The automated checks use sample accounts and simulated provider responses. Signed-in pages and external services need separate checks in the deployed environment.
- Search uses text and location filters. It does not calculate geographic distance.
- Reputation is a stored field. A new review does not guarantee an immediate ranking change.
- Booking confirmation records a decision. It does not provision a video call.
- Legacy payment rows and sample charts cannot establish earnings or platform revenue.

## Work and opportunity

<img src="docs/assets/work.svg" width="52" alt="Original illustration of an upward path">

The connection to [SDG 8 · Decent Work and Economic Growth](https://sdgs.un.org/goals/goal8) is a design goal. Visible budgets, local discovery and written milestones help people discuss the scope and terms of freelance work. The project has no measured employment or income outcomes.

## Contributors and reuse

Rohit A contributed the initial project, build fixes and freelancer profile changes. The later engineering and documentation updates used coding assistance. Please confirm reuse permissions before redistributing the project or its artwork.
