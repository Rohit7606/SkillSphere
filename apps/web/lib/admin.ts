import { auth } from '@clerk/nextjs/server';
import { db } from './db';
import { users } from './db/schema';
import { eq } from 'drizzle-orm';
export async function activeAdmin() {
  const { userId } = await auth();
  if (!userId) return false;
  const [u] = await db.select().from(users).where(eq(users.clerkId, userId));
  return u?.role === 'admin' && u.status === 'active';
}
