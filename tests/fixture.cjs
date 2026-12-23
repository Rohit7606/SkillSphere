// Test-only module graph. No application entrypoint imports this fixture.
const { build } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
async function fixture() {
  const pg = new PGlite();
  await pg.exec(readFileSync('apps/web/drizzle/migrations/0000_baseline.sql', 'utf8'));
  const db = drizzle(pg);
  const state = { userId: 'client', db, pg, gateway: {}, user: {}, profiles: [], gigs: [] };
  const source = await build({
    stdin: {
      contents: `
 export * as tables from './apps/web/lib/db/schema'
 export * from './apps/web/lib/ranking'
 export * from './apps/web/lib/checkout'
 export * from './apps/web/lib/admin'
 export * as messages from './apps/web/app/api/messages/route'
 export * as match from './apps/web/app/api/ai/match/route'
 export * as milestone from './apps/web/app/api/gigs/[id]/milestones/route'
 export * as proposal from './apps/web/app/api/proposals/[id]/accept/route'
 export * as list from './apps/web/app/api/gigs/route'
 export * as search from './apps/web/app/api/search/route'
 export * as reviews from './apps/web/app/api/reviews/route'
 export * as readNotice from './apps/web/app/api/notifications/[id]/read/route'
 export * as ticket from './apps/web/app/api/ticket/route'
 export * as notifications from './apps/web/app/api/notifications/route'
 export * from './server/index'
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: 'node',
    packages: 'external',
    format: 'cjs',
    write: false,
    plugins: [
      {
        name: 'fixtures',
        setup(b) {
          b.onResolve({ filter: /\/db$/ }, (args) =>
            args.path.startsWith('.') ? { path: 'fixture-db', external: true } : undefined,
          );
        },
      },
    ],
  });
  const mod = { exports: {} };
  const replace = (id) => {
    if (id === 'fixture-db') return { db };
    if (id === '@clerk/nextjs/server') return { auth: async () => ({ userId: state.userId }) };
    if (id === 'razorpay')
      return class {
        constructor() {
          return state.gateway;
        }
      };
    if (id === 'dotenv/config') return {};
    return require(id);
  };
  new Function('module', 'exports', 'require', source.outputFiles[0].text)(mod, mod.exports, replace);
  Object.assign(state, mod.exports);
  const t = state.tables;
  async function insert(table, values) {
    return (await db.insert(table).values(values).returning())[0];
  }
  for (const [id, name, role] of [
    ['client', 'Mira Sen', 'client'],
    ['designer', 'Asha Rao', 'freelancer'],
    ['engineer', 'Kabir Shah', 'freelancer'],
    ['writer', 'Neha Roy', 'freelancer'],
    ['admin', 'Admin', 'admin'],
  ]) {
    const u = await insert(t.users, { name, clerkId: id, role, email: id + '@example.invalid' });
    state.user[id] = u;
    if (role === 'client')
      state.client = await insert(t.clients, {
        userId: u.id,
        company: 'Fieldnote Studio',
        location: 'Pune',
      });
    if (role === 'freelancer')
      state.profiles.push(
        await insert(t.freelancers, {
          userId: u.id,
          skills: {
            designer: ['Figma', 'Prototyping', 'Design systems'],
            engineer: ['TypeScript', 'Next.js', 'Drizzle'],
            writer: ['Research', 'UX writing'],
          }[id],
          bio: 'Independent specialist for small teams.',
          reputationScore: 48 - state.profiles.length * 6,
          hourlyRate: 800,
          location: 'Pune',
        }),
      );
  }
  for (const [title, budget, location, description] of [
    [
      'Design a field research dashboard',
      24000,
      'Pune',
      'Turn interview notes into a searchable workspace. Deliver a clickable prototype and a responsive component library.',
    ],
    [
      'Build a booking calendar',
      18000,
      'Remote',
      'Connect a shared team calendar to an existing web app. Include appointment reminders and conflict handling.',
    ],
    [
      'Illustrate a cycling route map',
      12000,
      'Bengaluru',
      'Draw a print-ready map of the neighbourhood cycling network, with a legend and accessible route colours.',
    ],
    [
      'Write a product onboarding guide',
      9500,
      'Remote',
      'Interview the design team and prepare a short first-run guide for independent creators.',
    ],
  ]) {
    state.gigs.push(
      await insert(t.gigs, {
        title,
        budget,
        description,
        location,
        status: 'open',
        clientId: state.client.id,
        milestones: [
          { id: randomUUID(), title: 'Interactive prototype', amount: 8000, status: 'pending' },
          { id: randomUUID(), title: 'Component handoff', amount: 12000, status: 'pending' },
        ],
      }),
    );
  }
  state.gig = state.gigs[0];
  state.bids = [];
  for (const [i, f] of state.profiles.entries())
    state.bids.push(
      await insert(t.proposals, {
        gigId: state.gig.id,
        freelancerId: f.id,
        bidAmount: 20000 + i * 1000,
        deliveryDays: 8 + i,
        description: [
          'I will map the research workflow, test a clickable Figma prototype and deliver annotated components.',
          'I can implement the dashboard with typed filters and an accessible table for interview notes.',
          'I can help structure the interview archive and refine labels for each research stage.',
        ][i],
        status: 'pending',
      }),
    );
  return state;
}
module.exports = { fixture };
