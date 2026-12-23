import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db } from '../../../../../lib/db';
import { proposals, gigs, users, clients } from '../../../../../lib/db/schema';
import { eq, and } from 'drizzle-orm';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    if (!dbUser) return NextResponse.json({ error: 'User not found in database' }, { status: 404 });

    const [client] = await db.select().from(clients).where(eq(clients.userId, dbUser.id));
    if (!client || dbUser.status !== 'active' || dbUser.role !== 'client')
      return NextResponse.json({ error: 'Only clients can decline proposals' }, { status: 403 });

    const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id));
    if (!proposal) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });

    const [gig] = await db.select().from(gigs).where(eq(gigs.id, proposal.gigId));
    if (!gig || gig.clientId !== client.id)
      return NextResponse.json({ error: 'You do not own this gig' }, { status: 403 });

    const changed = await db
      .update(proposals)
      .set({ status: 'rejected' })
      .where(and(eq(proposals.id, proposal.id), eq(proposals.status, 'pending')))
      .returning();
    if (!changed.length) return NextResponse.json({ error: 'Proposal unavailable' }, { status: 409 });

    return NextResponse.json({ success: true, message: 'Proposal declined' });
  } catch (error) {
    console.error('Request failed');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
