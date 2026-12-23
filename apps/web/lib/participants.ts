import { db } from './db';
import { clients, freelancers, users, gigs, proposals } from './db/schema';
import { and, eq, inArray } from 'drizzle-orm';
export async function participants(gigId: string, clerkId: string) {
  const rows = await db
    .select({ client: clients.userId, worker: freelancers.userId })
    .from(gigs)
    .innerJoin(clients, eq(clients.id, gigs.clientId))
    .innerJoin(proposals, eq(proposals.gigId, gigs.id))
    .innerJoin(freelancers, eq(freelancers.id, proposals.freelancerId))
    .where(and(eq(gigs.id, gigId), eq(proposals.status, 'accepted')));
  if (rows.length !== 1) return;
  const { client, worker } = rows[0];
  const pair = await db
    .select({ id: users.id, clerkId: users.clerkId, status: users.status })
    .from(users)
    .where(inArray(users.id, [client, worker]));
  const sender = pair.find((u) => u.clerkId === clerkId && u.status === 'active'),
    receiver = pair.find((u) => u.clerkId !== clerkId);
  if (sender && receiver) return { sender, receiver };
}
