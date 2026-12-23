# How a project moves through SkillSphere

[![Service boundaries and optional integrations](assets/architecture.svg)](assets/architecture.svg)

## From sign-in to a shortlist

[Proxy](../apps/web/proxy.ts) invokes Clerk protection outside login, registration and the exact webhook route. Server-side handlers use the session ID to look up an application user. [Onboarding](../apps/web/app/actions/onboarding.ts) creates a client or freelancer profile. The [administrator check](../apps/web/lib/admin.ts) requires an active administrator. A hidden menu alone cannot authorize a mutation.

The [search handler](../apps/web/app/api/search/route.ts) searches open gigs with case-insensitive title, description and location filters plus budget bounds. “Remote” is a location string. There is no radius calculation. A leading wildcard can become expensive as the dataset grows.

The [matching route](../apps/web/app/api/ai/match/route.ts) checks the active client against the gig. It sends at most 50 active profiles in ID order to the [ranker](../apps/web/lib/ranking.ts). A five-second timeout bounds the provider wait. With Upstash configured, a sliding window admits 20 requests per user per minute.

[![Both ranking paths](assets/matching.svg)](assets/matching.svg)

For three candidates, a response of `[0.3, -0.5, 0.3]` puts the first and third profiles ahead of the second. IDs break the tie. A response with only two entries discards the entire score vector. In that case the server returns the five highest stored reputation values available in the same pool, treating missing reputation as zero for ordering. No similarity field appears. The panel shows the source. Sorting costs O(n log n) for the bounded pool. The ID cutoff is reproducible but may exclude relevant profiles. A larger marketplace would need retrieval and evaluation against a representative set of briefs.

## From proposal to delivery

The [schema](../apps/web/lib/db/schema/index.ts) joins users to role profiles, gigs to clients and proposals to gig and freelancer IDs. The acceptance transaction locks the gig and checks its state and existing decisions before changing a pending proposal. The selected proposal identifies the freelancer who can submit work. Milestones are stored together as JSON on the gig. Approval changes project progress. [Test orders](PAYMENTS.md) have an independent lifecycle.

## When a message arrives

1. The [chat handler](../apps/web/app/api/messages/route.ts) derives both parties from [the accepted assignment](../apps/web/lib/participants.ts). It saves the message before requesting refresh for each participant. The browser cannot select the sender.
2. An active browser session obtains a [ticket](../apps/web/app/api/ticket/route.ts). The web server authenticates its request to the [socket process](../server/index.ts). Each ticket expires after 15 seconds and works once. The socket server assigns the user room.
3. The socket carries an empty refresh signal. Chat reloads authorized history. The notification bell reloads its own latest 20 records. Marking a notice read also checks the recipient.
4. A lost signal leaves persisted data intact. [Reconnection](../apps/web/lib/subscribe.ts) requests another ticket. Manual refresh covers offline chat. Multiple instances would need shared ticket consumption and cross-instance delivery. Long histories need pagination.

The web workspace owns the routes and Drizzle queries. The shared package builds separately. Client components handle interactive state. [Fixture rendering](../tests/render.cjs) mounts these components outside Next.js with synthetic data and navigation adapters. It cannot establish proxy behavior in a deployed app.
