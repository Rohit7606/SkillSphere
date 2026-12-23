import { NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { rank } from '../../../../lib/ranking';
import { clients, gigs, freelancers, users } from '../../../../lib/db/schema';
import { eq, and, asc } from 'drizzle-orm';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { auth } from '@clerk/nextjs/server';

// Initialize rate limiter: 20 req/min per user
const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

let ratelimit: Ratelimit | null = null;

if (redisUrl && redisToken) {
  ratelimit = new Ratelimit({
    redis: new Redis({ url: redisUrl, token: redisToken }),
    limiter: Ratelimit.slidingWindow(20, '1 m'),
  });
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized', data: null }, { status: 401 });
    }

    // Rate limiting check
    if (ratelimit) {
      const { success } = await ratelimit.limit(userId);
      if (!success) {
        return NextResponse.json({ error: 'Rate limit exceeded', data: null }, { status: 429 });
      }
    }

    const body = await req.json();
    const gigId = body.gigId;

    if (!gigId) {
      return NextResponse.json({ error: 'gigId is required', data: null }, { status: 400 });
    }

    const [gig] = await db
      .select({ title: gigs.title, description: gigs.description })
      .from(gigs)
      .innerJoin(clients, eq(clients.id, gigs.clientId))
      .innerJoin(users, eq(users.id, clients.userId))
      .where(
        and(
          eq(gigs.id, gigId),
          eq(users.clerkId, userId),
          eq(users.role, 'client'),
          eq(users.status, 'active'),
        ),
      );
    if (!gig) return NextResponse.json({ error: 'Client access required' }, { status: 403 });
    const candidates = await db
      .select({
        id: freelancers.id,
        bio: freelancers.bio,
        skills: freelancers.skills,
        reputationScore: freelancers.reputationScore,
        name: users.name,
      })
      .from(freelancers)
      .innerJoin(users, eq(freelancers.userId, users.id))
      .where(and(eq(users.status, 'active'), eq(users.role, 'freelancer')))
      .orderBy(asc(freelancers.id))
      .limit(50);
    const data = await rank(gig, candidates, process.env.HUGGINGFACE_API_KEY);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: 'Recommendations unavailable' }, { status: 503 });
  }
}
