import { db } from '../../../lib/db';
import { messages, users } from '../../../lib/db/schema';
import { eq, asc, and, inArray } from 'drizzle-orm';
import { auth } from '@clerk/nextjs/server';
import { participants } from '../../../lib/participants';
import { publish } from '../../../lib/publish';
import { z } from 'zod';

async function handle(req: Request) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });
  const body = req.method === 'POST' ? await req.json().catch(() => null) : null;
  const gigId = body?.gigId ?? new URL(req.url).searchParams.get('gigId');
  if (!z.string().uuid().safeParse(gigId).success) return new Response(null, { status: 400 });
  const pair = await participants(gigId, userId);
  if (!pair) return new Response(null, { status: 403 });
  const { sender, receiver } = pair;
  const ids = [sender.id, receiver.id];
  if (req.method === 'GET') {
    const data = await db
      .select({
        id: messages.id,
        senderId: users.clerkId,
        content: messages.content,
        fileUrl: messages.fileUrl,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(users, eq(users.id, messages.senderId))
      .where(
        and(
          eq(messages.gigId, gigId),
          inArray(messages.senderId, ids),
          inArray(messages.receiverId, ids),
        ),
      )
      .orderBy(asc(messages.createdAt));
    return Response.json({ data });
  }
  const input = z
    .object({
      content: z.string().trim().min(1).max(4000),
      fileUrl: z.string().url().startsWith('https://res.cloudinary.com/').optional(),
    })
    .safeParse(body);
  if (!input.success) return new Response(null, { status: 400 });
  const [saved] = await db
    .insert(messages)
    .values({ ...input.data, gigId, senderId: sender.id, receiverId: receiver.id })
    .returning({ id: messages.id });
  await Promise.all([publish('notify', receiver.clerkId), publish('notify', sender.clerkId)]);
  return Response.json({ data: saved }, { status: 201 });
}
export { handle as GET, handle as POST };
