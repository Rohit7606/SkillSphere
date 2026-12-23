import { publish } from './publish';
import { db } from './db';
import { notifications, users } from './db/schema';
import { eq } from 'drizzle-orm';

export async function sendNotification({
  userId,
  type,
  message,
  link,
}: {
  userId: string; // The internal database UUID of the user
  type: string;
  message: string;
  link?: string;
}) {
  try {
    // 1. Insert into database
    const [newNotif] = await db
      .insert(notifications)
      .values({
        userId,
        type,
        payload: { message, link },
      })
      .returning();

    // 2. Fetch the user's clerkId so we can push to socket server
    const [targetUser] = await db
      .select({ clerkId: users.clerkId })
      .from(users)
      .where(eq(users.id, userId));

    if (targetUser?.clerkId) {
      await publish('notify', targetUser.clerkId);
    }

    return newNotif;
  } catch (err) {
    console.error('Request failed');
    return null;
  }
}
