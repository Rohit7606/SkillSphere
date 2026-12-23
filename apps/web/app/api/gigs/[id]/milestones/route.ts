import { NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { gigs, users, clients, freelancers, proposals, payments } from '../../../../../lib/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';
import { sendNotification } from '../../../../../lib/notifications';

const updateSchema = z.object({
  milestoneId: z.string(),
  status: z.enum(['pending', 'submitted', 'completed']),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: gigId } = await params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const [gig] = await db.select().from(gigs).where(eq(gigs.id, gigId));
    if (!gig) return NextResponse.json({ error: 'Gig not found' }, { status: 404 });

    const body = await req.json();
    const { milestoneId, status } = updateSchema.parse(body);

    const original=JSON.stringify(gig.milestones)
    const milestones = (gig.milestones || []);
    const milestoneIndex = milestones.findIndex(m => m.id === milestoneId);
    if (milestoneIndex === -1) return NextResponse.json({ error: 'Milestone not found' }, { status: 404 });

    // Validate access (only client can approve, freelancer can submit)
    const [client] = await db.select().from(clients).where(eq(clients.userId, dbUser.id));
    const [freelancer] = await db.select().from(freelancers).where(eq(freelancers.userId, dbUser.id));

    const isClient = client?.id === gig.clientId;
    let isAssignedFreelancer = false;

    if (freelancer) {
      const acceptedProposals = await db.select().from(proposals).where(and(eq(proposals.gigId, gig.id), eq(proposals.status, 'accepted')));
      if (acceptedProposals.some(p => p.freelancerId === freelancer.id)) {
        isAssignedFreelancer = true;
      }
    }

    if (!isClient && !isAssignedFreelancer) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const current=milestones[milestoneIndex].status
    if(dbUser.status!=='active'||gig.status!=='in_progress'||!((isAssignedFreelancer&&current==='pending'&&status==='submitted')||(isClient&&current==='submitted'&&['completed','pending'].includes(status))))
      return NextResponse.json({error:'Invalid milestone transition'},{status:403})
    // Update milestone
    milestones[milestoneIndex].status = status;

    // Check if all milestones are completed to auto-complete gig
    const allCompleted = milestones.every(m => m.status === 'completed');
    const newGigStatus = allCompleted ? 'completed' : gig.status;

    const updated=await db.update(gigs).set({
      milestones,
      status: newGigStatus
     }).where(and(eq(gigs.id,gigId),eq(gigs.status,gig.status),sql`coalesce(${gigs.milestones}::jsonb,'null'::jsonb) = ${original}::jsonb`)).returning({id:gigs.id})
    if(!updated.length)return NextResponse.json({error:'Refresh the gig and retry'},{status:409})

    if(status==='submitted'){
      const [owner]=await db.select().from(clients).where(eq(clients.id,gig.clientId))
      if(owner) await sendNotification({userId:owner.userId,type:'milestone_submitted',message:'Milestone ready for review',link:'/dashboard/gigs/'+gigId})
    }
    return NextResponse.json({ data: { success: true } });
  } catch (error) {
    console.error('Request failed');
    return NextResponse.json({ error: 'Request failed' }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: gigId } = await params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId, clerkId));
    if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const [gig] = await db.select().from(gigs).where(eq(gigs.id, gigId));
    if (!gig) return NextResponse.json({ error: 'Gig not found' }, { status: 404 });

    const [client] = await db.select().from(clients).where(eq(clients.userId, dbUser.id));
    if (dbUser.status!=='active'||!['open','in_progress'].includes(gig.status)||!client || client.id !== gig.clientId) {
      return NextResponse.json({ error: 'Only the client who owns this gig can add milestones' }, { status: 403 });
    }

    const body = await req.json();
    if(!z.object({title:z.string().trim().min(1).max(150),amount:z.number().int().positive()}).safeParse(body).success)return NextResponse.json({error:'Invalid milestone'},{status:400})
    const newMilestone = {
      id: crypto.randomUUID(),
      title: body.title,
      amount: body.amount,
      dueDate: body.dueDate,
      status: 'pending'
    };

    const original=JSON.stringify(gig.milestones)
    const milestones = (gig.milestones || []);
    milestones.push(newMilestone);

    const updated=await db.update(gigs).set({ milestones  }).where(and(eq(gigs.id,gigId),eq(gigs.status,gig.status),sql`coalesce(${gigs.milestones}::jsonb,'null'::jsonb) = ${original}::jsonb`)).returning({id:gigs.id})
    if(!updated.length)return NextResponse.json({error:'Refresh the gig and retry'},{status:409})

    return NextResponse.json({ data: newMilestone }, { status: 201 });
  } catch (error) {
    console.error('Request failed');
    return NextResponse.json({ error: 'Request failed' }, { status: 500 });
  }
}
