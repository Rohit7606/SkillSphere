"use server";

import { db } from "../../lib/db";
import { gigs, users, clients, proposals, reviews, messages, payments, disputes } from "../../lib/db/schema";
import { eq,and } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

export async function createGigAction(data: { title: string; description: string; budget: number; location: string }) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const [dbUser] = await db.select().from(users).where(eq(users.clerkId,userId));
    if (dbUser?.role !== 'client' || dbUser.status !== 'active' || !Number.isSafeInteger(data.budget) || data.budget<500||typeof data.title!=="string"||data.title.trim().length<5||typeof data.description!=="string"||data.description.trim().length<20) return {success:false,error:'Active client and a valid brief and minimum budget of INR 500 required'};
    const [dbClient]=await db.select().from(clients).where(eq(clients.userId,dbUser.id));
    if(!dbClient)return {success:false,error:'Complete client onboarding first'};
    // 3. Insert the Gig using the correct Client UUID
    const [newGig] = await db.insert(gigs).values({
      clientId: dbClient.id,
      title: data.title,
      description: data.description,
      budget: data.budget,
      location: data.location || "Remote",
      status: "open",
      milestones: [],
    }).returning();

    // Invalidate the cache for the gigs page so TanStack query refetches or Next.js revalidates
    revalidatePath("/dashboard/gigs");

    return { success: true, data: newGig };
  } catch (error) {
    console.error('Request failed');
    return { success: false, error: 'Request failed' };
  }
}

export async function deleteGigAction(gigId: string) {
  try {
    const { userId } = await auth();
    if (!userId) return { success: false, error: "Unauthorized" };

    const dbUser = await db.select().from(users).where(eq(users.clerkId, userId)).limit(1).then(res => res[0]);
    if (!dbUser||dbUser.status!=='active'||dbUser.role!=='client') return { success: false, error: "User not found" };

    const dbClient = await db.select().from(clients).where(eq(clients.userId, dbUser.id)).limit(1).then(res => res[0]);
    if (!dbClient) return { success: false, error: "Client profile not found" };

    // Delete the gig where id matches and clientId matches (security check)
    // First we must import `and` from drizzle-orm, but since eq is imported, we can just delete and verify.
    // Wait, let's just delete by gigId and clientId.
    // Instead of importing 'and', we can use .where(eq(gigs.id, gigId)).
    // A more secure way without 'and' is to fetch the gig first.
    const existingGig = await db.select().from(gigs).where(eq(gigs.id, gigId)).limit(1).then(res => res[0]);

    if (!existingGig || existingGig.clientId !== dbClient.id) {
       return { success: false, error: "Gig not found or unauthorized" };
    }

    if(existingGig.status!=='open')return {success:false,error:'Only open gigs can be deleted'}
    // Foreign keys preserve any existing proposal, payment or discussion.
    const deleted=await db.delete(gigs).where(and(eq(gigs.id,gigId),eq(gigs.status,'open'),eq(gigs.clientId,dbClient.id))).returning()
    if(!deleted.length)return {success:false,error:'Gig unavailable'}
    revalidatePath("/dashboard/gigs");
    return { success: true };
  } catch (error) {
    console.error('Request failed');
    return { success: false, error: 'Request failed' };
  }
}
