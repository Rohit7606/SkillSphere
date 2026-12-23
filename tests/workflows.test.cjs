const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHmac, randomUUID } = require('node:crypto');
const { io } = require('socket.io-client');
const { fixture } = require('./fixture.cjs');
let f, gigId, order, proof, payment, ctx;
const send = (body = {}) =>
  new Request('http://localhost/', { method: 'POST', body: JSON.stringify({ gigId, ...body }) });
const key = randomUUID(),
  hook = randomUUID();
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest('hex');
before(async () => {
  for (const k of [
    'HUGGINGFACE_API_KEY',
    'UPSTASH_REDIS_REST_TOKEN',
    'REALTIME_SECRET',
    'RAZORPAY_KEY_ID',
  ])
    delete process.env[k];
  f = await fixture();
  gigId = f.gig.id;
  ctx = { params: Promise.resolve({ id: gigId }) };
});
after(async () => await f?.pg.close());
test('ranking accepts bounded cosine values, stable ties and excludes all synthetic percentages', async () => {
  const people = f.profiles;
  const call = (s) => f.rank(f.gig, people, 'fixture', async () => ({ ok: true, json: async () => s }));
  const result = await call([-0.5, 0.3, 0.3]);
  assert.equal(result.source, 'semantic');
  assert.deepEqual(
    result.recommendations.map((p) => p.similarity),
    [0.3, 0.3, -0.5],
  );
  assert.deepEqual(
    result.recommendations.slice(0, 2).map((p) => p.id),
    people
      .slice(1)
      .map((p) => p.id)
      .sort(),
  );
  for (const s of [[1], [1, 2, 3], [-2, 0, 0], [NaN, 0, 0], [Infinity, 0, 0], ['0', 0, 0], null]) {
    const r = await call(s);
    assert.equal(r.source, 'reputation');
    assert.ok(r.recommendations.every((p) => !('similarity' in p)));
  }
});
test('provider timeout, non-OK, empty and unconfigured fallbacks', async () => {
  for (const request of [
    async () => {
      throw Error('timeout');
    },
    async () => ({ ok: false }),
  ]) {
    assert.equal((await f.rank(f.gig, f.profiles, 'fixture', request)).source, 'reputation');
  }
  assert.equal((await f.rank(f.gig, [])).source, 'empty');
  assert.equal((await f.rank(f.gig, [...f.profiles].reverse())).recommendations[0].id, f.profiles[0].id);
});
test('session, admin and gig owner boundaries', async () => {
  f.userId = null;
  assert.equal((await f.match.POST(send())).status, 401);
  f.userId = 'designer';
  assert.equal(await f.activeAdmin(), false);
  assert.equal((await f.match.POST(send())).status, 403);
  f.userId = 'admin';
  assert.equal(await f.activeAdmin(), true);
  f.userId = 'client';
  assert.equal((await (await f.match.POST(send())).json()).data.source, 'reputation');
});
test('test-mode gating, no accepted bid, and competing proposals', async () => {
  assert.equal((await f.checkout(send(), 'order')).status, 503);
  assert.equal(await f.testCheckoutState(gigId), 'unavailable');
  process.env.RAZORPAY_KEY_ID = 'rzp_live_' + randomUUID();
  process.env.RAZORPAY_KEY_SECRET = key;
  assert.equal((await f.checkout(send(), 'order')).status, 503);
  assert.equal(await f.testCheckoutState(gigId), 'unavailable');
  Object.assign(process.env, {
    RAZORPAY_KEY_ID: 'rzp_test_' + randomUUID(),
    RAZORPAY_KEY_SECRET: key,
    RAZORPAY_WEBHOOK_SECRET: hook,
  });
  assert.equal((await f.checkout(send(), 'order')).status, 409);
  for (const [i, bid] of f.bids.entries()) {
    const res = await f.proposal.POST(send(), { params: Promise.resolve({ id: bid.id }) });
    assert.equal(res.status, i ? 409 : 200);
  }
  await f.pg.exec('ALTER TABLE test_orders RENAME TO hidden_orders');
  try {
    assert.equal(await f.testCheckoutState(gigId), 'unavailable');
    assert.equal((await f.checkout(send(), 'order')).status, 503);
  } finally {
    await f.pg.exec('ALTER TABLE hidden_orders RENAME TO test_orders');
  }
  assert.equal(await f.testCheckoutState(gigId), 'ready');
});
test('private history and persistent messages ignore the supplied sender', async () => {
  const history = () => f.messages.GET(new Request('http://localhost/?gigId=' + gigId));
  f.userId = 'writer';
  assert.equal((await history()).status, 403);
  assert.equal((await f.messages.POST(send({ content: 'hi' }))).status, 403);
  f.userId = 'designer';
  assert.equal(
    (await f.messages.POST(send({ content: 'Prototype attached tomorrow', senderId: 'writer' }))).status,
    201,
  );
  f.userId = 'client';
  const data = (await (await history()).json()).data;
  assert.equal(data[0].senderId, 'designer');
});
test('order retries use one server-priced order with milestone IDs', async () => {
  order = { id: 'order_' + randomUUID(), currency: 'INR', amount: 2000000 };
  let calls = 0;
  f.gateway.orders = {
    create: async (data) => {
      calls++;
      assert.equal(data.amount, order.amount);
      return order;
    },
  };
  f.userId = 'writer';
  assert.equal((await f.checkout(send(), 'order')).status, 403);
  f.userId = 'client';
  for (let n = 0; n < 2; n++) assert.equal((await f.checkout(send({ amount: 1 }), 'order')).status, 200);
  assert.equal(calls, 1);
  const [row] = await f.db.select().from(f.tables.testOrders);
  assert.deepEqual(
    row.milestoneIds,
    f.gig.milestones.map((m) => m.id),
  );
});
test('wrong proof, order, amount, currency and uncaptured provider state cannot advance checkout', async () => {
  const paymentId = 'pay_' + randomUUID();
  proof = { orderId: order.id, paymentId, signature: sign(order.id + '|' + paymentId, key) };
  payment = {
    id: paymentId,
    order_id: order.id,
    amount: order.amount,
    currency: 'INR',
    status: 'captured',
    captured: true,
  };
  assert.equal((await f.checkout(send({ ...proof, signature: 'invalid' }), 'verify')).status, 400);
  for (const mismatch of [
    { order_id: 'wrong' },
    { currency: 'USD' },
    { amount: 1 },
    { status: 'failed' },
    { captured: false },
  ]) {
    f.gateway.payments = { fetch: async () => ({ ...payment, ...mismatch }) };
    assert.ok([400, 409].includes((await f.checkout(send(proof), 'verify')).status));
  }
  assert.equal(await f.testCheckoutState(gigId), 'ready');
  assert.equal((await f.db.select().from(f.tables.testOrders))[0].paymentId, null);
});
test('signed raw webhook, callback and duplicate delivery converge without escrow', async () => {
  f.gateway.payments = { fetch: async () => payment };
  const raw = JSON.stringify(
    { event: 'payment.captured', payload: { payment: { entity: payment } } },
    null,
    2,
  );
  const webhook = (body) =>
    f.checkout(
      new Request('http://localhost', {
        method: 'POST',
        headers: { 'x-razorpay-signature': sign(raw, hook) },
        body,
      }),
      'webhook',
    );
  assert.equal((await webhook(raw + ' ')).status, 400);
  assert.equal((await webhook(raw)).status, 200);
  assert.equal((await f.checkout(send(proof), 'verify')).status, 200);
  assert.equal((await webhook(raw)).status, 200);
  assert.equal(await f.testCheckoutState(gigId), 'captured');
  assert.equal((await f.db.select().from(f.tables.testOrders))[0].paymentId, payment.id);
  assert.equal((await f.db.select().from(f.tables.payments)).length, 0);
});
test('only assigned worker submits, only owner approves, completion moves no money', async () => {
  for (const m of f.gig.milestones) {
    const step = async (user, status) => {
      f.userId = user;
      return (await f.milestone.PATCH(send({ milestoneId: m.id, status }), ctx)).status;
    };
    assert.equal(await step('client', 'submitted'), 403);
    assert.equal(await step('designer', 'submitted'), 200);
    assert.equal(await step('designer', 'completed'), 403);
    assert.equal(await step('client', 'completed'), 200);
  }
  assert.equal((await f.db.select().from(f.tables.payments)).length, 0);
});
test(
  'local Socket.IO requires one-use tickets and only publishes refresh to the target',
  { timeout: 12000 },
  async (t) => {
    const origin = 'http://localhost:3000',
      secret = randomUUID();
    const rt = f.realtime(origin, secret);
    rt.server.listen(0, '127.0.0.1');
    await once(rt.server, 'listening');
    const base = 'http://127.0.0.1:' + rt.server.address().port;
    const clients = [];
    t.after(() => {
      clients.forEach((c) => c.disconnect());
      rt.io.close();
    });
    const post = (path, user, pass = secret) =>
      fetch(base + '/' + path, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + pass, 'content-type': 'application/json' },
        body: JSON.stringify({ user }),
      });
    const open = (ticket, from = origin) => {
      const s = io(base, {
        auth: { ticket },
        extraHeaders: { origin: from },
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
      });
      clients.push(s);
      return s;
    };
    assert.equal((await post('notify', 'a', 'bad')).status, 403);
    const issue = async (user) => (await (await post('ticket', user)).json()).ticket;
    const ticket = await issue('a');
    await once(open(ticket, 'http://other.invalid'), 'connect_error');
    const a = open(ticket);
    await once(a, 'connect');
    await once(open(ticket), 'connect_error');
    const b = open(await issue('b'));
    await once(b, 'connect');
    let leaked = false;
    b.on('refresh', () => {
      leaked = true;
    });
    b.emit('join_room', { gigId: 'user:a' });
    const update = once(a, 'refresh');
    await post('notify', 'a');
    await update;
    a.disconnect();
    await once(open(await issue('a')), 'connect');
    assert.equal(leaked, false);
  },
);
test('notice reads are private and suspended users cannot obtain realtime access', async () => {
  const { eq } = require('drizzle-orm');
  const { users } = f.tables;
  const notices = async () => (await (await f.notifications.GET(send())).json()).data;
  f.userId = 'designer';
  const [notice] = await notices();
  assert.ok(notice);
  const mark = () => f.readNotice.PATCH(send(), { params: Promise.resolve({ id: notice.id }) });
  f.userId = 'writer';
  assert.deepEqual(await notices(), []);
  assert.equal((await mark()).status, 404);
  f.userId = 'designer';
  assert.equal((await notices())[0].readAt, null);
  assert.equal((await mark()).status, 200);
  assert.ok((await notices())[0].readAt);
  assert.equal((await f.ticket.POST()).status, 503);
  const status = (status) => f.db.update(users).set({ status }).where(eq(users.id, f.user.designer.id));
  await status('suspended');
  try {
    assert.equal((await f.ticket.POST()).status, 403);
    assert.equal((await f.notifications.GET(send())).status, 404);
    assert.equal((await f.messages.POST(send({ content: 'blocked' }))).status, 403);
  } finally {
    await status('active');
    f.userId = 'client';
  }
});

test('a failed event is ignored and competing capture reports converge on one payment', async () => {
  const id = f.gigs[1].id;
  const [bid] = await f.db
    .insert(f.tables.proposals)
    .values({
      gigId: id,
      freelancerId: f.profiles[0].id,
      bidAmount: 20000,
      deliveryDays: 3,
      description: 'Sample',
      status: 'pending',
    })
    .returning();
  assert.equal((await f.proposal.POST(send(), { params: Promise.resolve({ id: bid.id }) })).status, 200);
  const orderId = 'order_' + randomUUID(),
    paymentId = 'pay_' + randomUUID();
  f.gateway.orders = { create: async () => ({ ...order, id: orderId }) };
  assert.equal((await f.checkout(send({ gigId: id }), 'order')).status, 200);
  const callback = (p) =>
    f.checkout(
      send({ gigId: id, orderId, paymentId: p, signature: sign(orderId + '|' + p, key) }),
      'verify',
    );
  const entity = { ...payment, id: paymentId, order_id: orderId };
  const notify = (event) => {
    const body = JSON.stringify({ event, payload: { payment: { entity } } });
    return f.checkout(
      new Request('http://localhost/', {
        method: 'POST',
        body,
        headers: { 'x-razorpay-signature': sign(body, hook) },
      }),
      'webhook',
    );
  };
  assert.equal((await (await notify('payment.failed')).json()).ignored, true);
  f.gateway.payments = {
    fetch: async () => {
      throw Error('provider unavailable');
    },
  };
  assert.equal((await callback(paymentId)).status, 503);
  f.gateway.payments = { fetch: async () => entity };
  const results = await Promise.all([callback(paymentId), notify('payment.captured')]);
  for (const response of results) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { captured: true });
  }
  assert.equal((await callback('pay_other')).status, 409);
  assert.equal((await f.db.select().from(f.tables.payments)).length, 0);
});
