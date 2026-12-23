import {activeAdmin} from '../../../../../../lib/admin'
import { NextResponse } from 'next/server';
import { db } from '../../../../../../lib/db';
import { users } from '../../../../../../lib/db/schema';
import { eq } from 'drizzle-orm';
import { auth } from '@clerk/nextjs/server';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if(!await activeAdmin())return NextResponse.json({error:'Forbidden'},{status:403});
    const { id } = await params;
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });



    // Fetch target user
    const [targetUser] = await db.select().from(users).where(eq(users.id, id));
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Toggle status
    const newStatus = targetUser.status === 'suspended' ? 'active' : 'suspended';

    await db.update(users)
      .set({ status: newStatus })
      .where(eq(users.id, id));

    return NextResponse.json({ success: true, newStatus });
  } catch (error) {
    console.error('Request failed');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
