[![SkillSphere — Find a freelancer. Follow the work.](docs/assets/banner-b.png)](docs/assets/banner-b.png)

# SkillSphere

SkillSphere helps clients compare freelance proposals by price, timing and approach. Freelancers can filter projects by location and budget, agree on milestones and share work in project chat.

[![Next.js](docs/assets/next.svg)](apps/web/package.json) [![TypeScript](docs/assets/ts.svg)](apps/web/tsconfig.json) [![PostgreSQL](docs/assets/pg.svg)](docs/ARCHITECTURE.md) [![Drizzle ORM](docs/assets/drizzle.svg)](apps/web/lib/db/schema/index.ts) [![Socket.IO](docs/assets/socket.svg)](server/index.ts)

[Run locally](#local-setup)

## Product tour

Follow clients and freelancers from a project search to the final milestone using sample projects.

### Freelancer — Find a gig

A freelancer looking for remote work can set a budget range, compare three open briefs and choose which projects to bid on.

[![Discover Gigs with a remote location filter, budget range and three open briefs](docs/assets/original-search.png)](docs/assets/original-search.png)

<details>
<summary><strong>Search walkthrough and mobile filters</strong></summary>

### Freelancer — Narrow the results

Watch a search for “booking” narrow four sample projects to one. A second search shows the empty state before the freelancer resets the list.

[![Search recording showing one booking project, no matches and the restored list](docs/assets/search.gif)](docs/assets/search.png)

### Freelancer — Filter on a phone

On a narrow screen, the location and budget fields sit above the results so freelancers can adjust the search without opening another page.

<a href="docs/assets/phone.png"><img src="docs/assets/phone.webp" width="248" alt="Mobile discovery screen with location, minimum and maximum budgets, and a keyword field"></a>

</details>

<details>
<summary><strong>Client workspace and gig publishing</strong></summary>

### Client — Check project activity

The dashboard shows active gigs, freelancers hired and recent activity. The chart uses sample data to illustrate the monthly view.

[![Client dashboard showing one active gig, a proposal acceptance and a chart marked as sample data](docs/assets/home.webp)](docs/assets/home.png)

### Client — Publish a gig

A Chennai client needs a Flutter developer for Android and iOS. The brief sets out the requirements and a ₹45,000 budget.

[![Post a New Gig form with the app requirements, ₹45,000 budget and Chennai location](docs/assets/original-brief.png)](docs/assets/original-brief.png)

</details>

<details>
<summary><strong>Submitting a proposal and comparing bids</strong></summary>

### Freelancer — Submit a proposal

The designer quotes a price and a seven-day turnaround, then uses the cover letter to ask which users the client wants to reach.

[![Proposal form for a UI/UX project with a ₹45,000 bid, seven-day estimate and cover letter](docs/assets/original-proposal.png)](docs/assets/original-proposal.png)

### Client — Review incoming bids

Clients can filter their inbox by status and revisit accepted proposals to check what each freelancer quoted and when they promised delivery.

[![Received Proposals inbox with accepted bids of ₹12,000 and ₹6,000 and their delivery times](docs/assets/original-bids.png)](docs/assets/original-bids.png)

</details>

<details>
<summary><strong>Freelancer profiles, semantic matching and reputation fallback</strong></summary>

### Client — Read a freelancer profile

Asha lists Figma, prototyping and design systems. A client can see her hourly rate and location even before she adds portfolio samples or receives reviews.

[![Asha Rao’s sample profile showing skills, hourly rate, location and empty portfolio and review sections](docs/assets/profile.webp)](docs/assets/profile.png)

### Client — Check how recommendations were ranked

When semantic matching is unavailable, the shortlist switches to reputation. The panel explains the change beside a pending proposal and omits similarity percentages.

[![Research dashboard brief with a pending bid and three recommendations explicitly ranked by reputation](docs/assets/ranking.webp)](docs/assets/ranking.png)

</details>

<details>
<summary><strong>Meetings, project chat and milestone delivery</strong></summary>

### Client — Check meeting times

The calendar separates past meetings from confirmed bookings. Clients can check the agreed date and time here. Video calls require a separate service.

[![Meeting schedule with one completed booking and one confirmed booking, including dates and times](docs/assets/original-schedule.png)](docs/assets/original-schedule.png)

### Freelancer — Clarify a deliverable

The client asks for a research session filter. The freelancer confirms the change in project chat beside the prototype and handoff milestones.

[![Saved conversation about filtering notes alongside two milestones with submission controls and an offline refresh option](docs/assets/work.webp)](docs/assets/work.png)

### Client — Review completed milestones

The Android project reaches 100% after the client approves the milestone. The progress bar tracks completed work. Test checkout has its own status.

[![Completed Android project with a full progress bar, a checked milestone and the accepted bid](docs/assets/original-milestones.png)](docs/assets/original-milestones.png)

</details>

## From a brief to a review

For a research dashboard with a ₹24,000 budget, a freelancer offers a clickable prototype and annotated components for ₹20,000 in eight days. The client can check the scope against the brief before accepting. The agreed price then follows the project into test checkout.

| Stage | Client | Freelancer |
| --- | --- | --- |
| Post | List scope, location and budget. | Find open gigs. |
| Bid | Compare bids and choose one. | Quote a price and timeline. |
| Work | Set milestones. | Clarify details in chat and submit work. |
| Close | Approve or dispute work. | Review the client. |

Both parties can review the completed engagement.

Acceptance starts the project. A transaction locks the gig while the server checks for an existing decision. If two requests compete, the later request sees a conflict. This prevents two freelancers from receiving the same assignment through the acceptance route.

Administrators can inspect disputes and record decisions. A decision changes project records only. It cannot issue refunds or release funds.

## How ranking works

<p align="center"><a href="docs/assets/matching.svg"><img src="docs/assets/matching-motion.svg" width="94%" alt="Animation tracing the gig brief and profile text through similarity or reputation ranking"></a></p>

The gig owner can request up to five recommendations. The route takes up to 50 active freelancer profiles in stable ID order. It compares the title and description with each bio and skill list through an optional Hugging Face sentence-similarity request targeting `sentence-transformers/all-MiniLM-L6-v2`.

A usable response must contain one finite number per candidate within the accepted cosine range of −1 to 1. Results sort by descending similarity with an ID tie-breaker. The value measures text similarity. It cannot predict whether a freelancer will deliver good work.

Without a token, or when the request times out, fails or returns invalid data, the server sorts by stored reputation and omits similarity. The interface explains the switch. An empty candidate pool returns no results. The candidate limit bounds request size by profile count but can exclude strong matches beyond the first page.

## Architecture

<p align="center"><a href="docs/assets/architecture.svg"><img src="docs/assets/architecture.svg" width="94%" alt="Identity, web application, database and optional integrations"></a></p>

### Technology stack

The npm workspace contains a Next.js 16 application, an Express and Socket.IO process, and a small shared Zod package. Next.js handles server-rendered pages, interactive React components, server actions and HTTP routes. Clerk supplies identity. Drizzle maps application users to client and freelancer records in PostgreSQL.

**Message delivery.** Only the gig owner and accepted freelancer can exchange messages through the project API. The application saves a message first. The socket service then signals private user rooms to refresh. Clients reload the conversation through the authorized endpoint. That adds a read, but keeps chat content out of the notification channel. If the service is down, the page offers manual refresh.

### Test checkout

Razorpay runs in test mode. SkillSphere provides no escrow and never holds or transfers money. The server uses the accepted bid in rupees to calculate paise, records the order and snapshots the current milestone IDs. It checks signed evidence and retrieves the payment from Razorpay before recording a test capture. Repeated confirmations converge on the same order. A milestone amount is a planning field. There is no per-milestone settlement.

<p align="center"><a href="docs/assets/checkout.svg"><img src="docs/assets/checkout.svg" width="94%" alt="Independent work approval and test capture workflows"></a></p>

## Local setup

Use Node.js 24 and npm 11. Run the following from the repository root.

```sh
npm ci
npm run typecheck
npm test
```

The tests create a disposable database in memory. They use synthetic identities and simulated provider responses. No external account is required for those commands.

For the interactive application, configure a disposable PostgreSQL database and Clerk development instance using [the setup guide](docs/SETUP.md). Copy the workspace examples to the locations listed there. Start the web process with `npm run dev -w web`. For both processes, set matching realtime configuration and run `npm run dev`. Open [localhost](http://localhost:3000).

Deploy the web app and long-running socket process separately. The web origin, published socket URL and server credential must agree. Keep database access, payment secrets and service credentials on the server. The [hosting checklist](docs/SETUP.md#hosting) covers deployment settings.

## Verification

On 23 December 2026, all three workspaces built and 12 local tests passed. The [verification record](docs/VERIFICATION.md) describes the browser tests and their setup.

- `npm run lint` — Web ESLint rules
- `npm run typecheck` — Web, shared and server TypeScript
- `npm test` — Ranking, role checks, proposal selection, messages, checkout, milestones and local sockets
- `npm run build` — Next.js production build and both TypeScript packages

### Integration scope

- The automated checks use sample accounts and simulated provider responses. Signed-in pages and external services need separate checks in the deployed environment.
- Search uses text and location filters. It does not calculate geographic distance.
- Reputation is a stored field. A new review does not guarantee an immediate ranking change.
- Booking confirmation records a decision. It does not provision a video call.
- Legacy payment rows and sample charts cannot establish earnings or platform revenue.

## Documentation

- **[Architecture and data model](docs/ARCHITECTURE.md)** — Request flow, services and stored records.
- **[Ranking logic](apps/web/lib/ranking.ts)** — Scoring rules used by the [matching endpoint](apps/web/app/api/ai/match/route.ts).
- **[Test payments](docs/PAYMENTS.md)** — Checkout confirmation and its relationship to milestone approval.
- **[CI workflow](.github/workflows/verify.yml)** — Automated checks and [run history](https://github.com/Rohit7606/SkillSphere/actions/workflows/verify.yml).

## Sustainability & Social Impact

<p><a href="https://sdgs.un.org/goals/goal8"><img src="docs/assets/work.svg" alt="Briefcase" width="48" height="48" align="left"></a><strong><a href="https://sdgs.un.org/goals/goal8">SDG 8 — Decent Work and Economic Growth</a></strong><br>
Freelancers can compare budgets, set their own price and record agreed deliverables in writing.</p>
