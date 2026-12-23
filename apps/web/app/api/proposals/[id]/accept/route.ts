import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db } from '../../../../../lib/db';
import { proposals, gigs, users, clients, freelancers } from '../../../../../lib/db/schema';
import { sendNotification } from '../../../../../lib/notifications';
import { eq, and } from 'drizzle-orm';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Resolve db user
    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    if (!dbUser) {
      return NextResponse.json({ error: 'User not found in database' }, { status: 404 });
    }

    // Verify user is a client
    const [client] = await db.select().from(clients).where(eq(clients.userId, dbUser.id));
    if (!client) {
      return NextResponse.json({ error: 'Only clients can accept proposals' }, { status: 403 });
    }

    // Get proposal
    const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id));
    if (!proposal) {
      return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });
    }

    // Get gig and verify ownership
    const [gig] = await db.select().from(gigs).where(eq(gigs.id, proposal.gigId));
    if (!gig || gig.clientId !== client.id) {
      return NextResponse.json({ error: 'You do not own this gig' }, { status: 403 });
    }

    if (gig.status !== 'open') {
      return NextResponse.json({ error: 'Gig is not open for new proposals' }, { status: 409 });
    }

    if (dbUser.role !== 'client' || dbUser.status !== 'active')
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const won = await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(gigs).where(eq(gigs.id, gig.id)).for('update');
      if (locked?.status !== 'open') return false;
      const existing = await tx
        .select()
        .from(proposals)
        .where(and(eq(proposals.gigId, gig.id), eq(proposals.status, 'accepted')));
      if (existing.length) return false;
      const rows = await tx
        .update(proposals)
        .set({ status: 'accepted' })
        .where(and(eq(proposals.id, id), eq(proposals.status, 'pending')))
        .returning();
      if (!rows.length) return false;
      await tx.update(gigs).set({ status: 'in_progress' }).where(eq(gigs.id, gig.id));
      return true;
    });
    if (!won) return NextResponse.json({ error: 'Proposal no longer available' }, { status: 409 });
    // Trigger Notification to Freelancer
    const [freelancer] = await db
      .select()
      .from(freelancers)
      .where(eq(freelancers.id, proposal.freelancerId));
    if (freelancer) {
      await sendNotification({
        userId: freelancer.userId,
        type: 'proposal_accepted',
        message: `Congratulations! Your proposal for "${gig.title}" has been accepted.`,
        link: `/dashboard/gigs/${gig.id}`,
      });
    }

    return NextResponse.json({ success: true, message: 'Proposal accepted' });
  } catch (error) {
    console.error('Request failed');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
