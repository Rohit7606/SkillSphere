import Razorpay from 'razorpay';
import {
  validatePaymentVerification,
  validateWebhookSignature,
} from 'razorpay/dist/utils/razorpay-utils';
import { db } from './db';
import { clients, users, gigs, proposals, testOrders } from './db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';

const input = z.object({ gigId: z.string().uuid() });
const receipt = input.extend({
  orderId: z.string().min(1),
  paymentId: z.string().min(1),
  signature: z.string().min(1),
});
const fail = (status: number, error: string) => Response.json({ error }, { status });

function testCredentials() {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (key?.startsWith('rzp_test_') && secret) return { key, secret };
}

export async function testCheckoutState(gigId: string) {
  if (!testCredentials()) return 'unavailable';
  try {
    const [order] = await db
      .select({ capturedAt: testOrders.capturedAt })
      .from(testOrders)
      .where(eq(testOrders.gigId, gigId))
      .limit(1);
    return order?.capturedAt ? 'captured' : 'ready';
  } catch {
    // Existing installations may predate test_orders. Keep the rest of the gig accessible.
    return 'unavailable';
  }
}

export async function checkout(req: Request, kind: 'order' | 'verify' | 'webhook') {
  try {
    const credentials = testCredentials();
    if (!credentials) return fail(503, 'Test checkout unavailable');
    const { key, secret } = credentials;
    const gateway = new Razorpay({ key_id: key, key_secret: secret });
    let orderId: string, paymentId: string;
    if (kind === 'webhook') {
      const raw = await req.text(),
        signature = req.headers.get('x-razorpay-signature');
      const hook = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!hook || !signature || !validateWebhookSignature(raw, signature, hook))
        return fail(400, 'Invalid webhook');
      const event = JSON.parse(raw);
      if (event.event !== 'payment.captured') return Response.json({ ignored: true });
      const entity = event.payload?.payment?.entity;
      orderId = entity?.order_id;
      paymentId = entity?.id;
      if (typeof orderId !== 'string' || typeof paymentId !== 'string')
        return fail(400, 'Missing identifiers');
    } else {
      const { userId } = await auth();
      if (!userId) return fail(401, 'Sign in required');
      const body = await req.json();
      const { gigId } = input.parse(body);
      const [owner] = await db
        .select({ id: clients.id })
        .from(clients)
        .innerJoin(users, eq(users.id, clients.userId))
        .where(and(eq(users.clerkId, userId), eq(users.status, 'active'), eq(users.role, 'client')));
      if (!owner) return fail(403, 'Client access required');
      const result = await db.transaction(async (tx) => {
        const [gig] = await tx
          .select()
          .from(gigs)
          .where(and(eq(gigs.id, gigId), eq(gigs.clientId, owner.id)))
          .for('update');
        if (!gig) return fail(403, 'Unavailable gig');
        const accepted = await tx
          .select()
          .from(proposals)
          .where(and(eq(proposals.gigId, gigId), eq(proposals.status, 'accepted')));
        if (accepted.length !== 1) return fail(409, 'One accepted proposal required');
        const bid = accepted[0],
          amount = bid.bidAmount * 100;
        if (!Number.isSafeInteger(amount) || amount < 100 || amount > 2147483647)
          return fail(400, 'Invalid bid');
        const [prior] = await tx.select().from(testOrders).where(eq(testOrders.gigId, gigId));
        if (prior && (prior.proposalId !== bid.id || prior.amount !== amount))
          return fail(409, 'Order mismatch');
        if (kind === 'verify') {
          const proof = receipt.parse(body);
          if (
            !prior ||
            prior.orderId !== proof.orderId ||
            !validatePaymentVerification(
              { order_id: prior.orderId, payment_id: proof.paymentId },
              proof.signature,
              secret,
            )
          )
            return fail(400, 'Invalid checkout proof');
          return { orderId: prior.orderId, paymentId: proof.paymentId };
        }
        if (!['open', 'in_progress'].includes(gig.status) || prior?.paymentId)
          return fail(409, 'Checkout closed');
        const currency = 'INR';
        if (prior) return Response.json({ key, data: { id: prior.orderId, amount, currency } });
        const order = await gateway.orders.create({ amount, currency, receipt: gigId });
        if (!order.id || Number(order.amount) !== amount || order.currency !== currency)
          return fail(502, 'Order mismatch');
        await tx
          .insert(testOrders)
          .values({
            gigId,
            proposalId: bid.id,
            amount,
            currency,
            orderId: order.id,
            milestoneIds: (gig.milestones ?? []).map((m) => m.id),
          });
        return Response.json({ key, data: { id: order.id, amount, currency } });
      });
      if (result instanceof Response) return result;
      ({ orderId, paymentId } = result);
    }
    const [order] = await db.select().from(testOrders).where(eq(testOrders.orderId, orderId));
    if (!order) return fail(404, 'Unknown order');
    if (order.paymentId)
      return order.paymentId === paymentId
        ? Response.json({ captured: true })
        : fail(409, 'Conflicting payment');
    const payment = await gateway.payments.fetch(paymentId);
    if (
      payment.id !== paymentId ||
      payment.order_id !== order.orderId ||
      payment.currency !== order.currency ||
      Number(payment.amount) !== order.amount
    )
      return fail(400, 'Payment mismatch');
    if (payment.status !== 'captured' || payment.captured !== true)
      return fail(409, 'Capture not confirmed');
    // Both callbacks converge on one conditional write. No release or payout is implied.
    const changed = await db
      .update(testOrders)
      .set({ paymentId, capturedAt: new Date() })
      .where(and(eq(testOrders.orderId, orderId), isNull(testOrders.paymentId)))
      .returning();
    if (!changed.length) {
      const [current] = await db.select().from(testOrders).where(eq(testOrders.orderId, orderId));
      if (current?.paymentId !== paymentId) return fail(409, 'Conflicting payment');
    }
    return Response.json({ captured: true });
  } catch (e) {
    return e instanceof z.ZodError || e instanceof SyntaxError
      ? fail(400, 'Invalid request')
      : fail(503, 'Test checkout unavailable. Retry later.');
  }
}
