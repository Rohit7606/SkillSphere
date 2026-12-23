import { auth } from '@clerk/nextjs/server';
import { db } from '../../../lib/db';
import { users } from '../../../lib/db/schema';
import { eq } from 'drizzle-orm';
import { publish } from '../../../lib/publish';
export async function POST() {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });
  const [user] = await db.select({ status: users.status }).from(users).where(eq(users.clerkId, userId));
  if (user?.status !== 'active') return new Response(null, { status: 403 });
  const ticket = await publish('ticket', userId);
  return ticket
    ? Response.json({ ticket }, { headers: { 'Cache-Control': 'no-store' } })
    : new Response(null, { status: 503 });
}
