const { chromium } = require('playwright');
const { render } = require('./render.cjs');
const fs = require('fs'),
  path = require('path');
(async () => {
  for (const key of [
    'HUGGINGFACE_API_KEY',
    'REALTIME_SECRET',
    'UPSTASH_REDIS_REST_TOKEN',
    'RAZORPAY_KEY_ID',
    'NEXT_PUBLIC_SOCKET_URL',
  ])
    delete process.env[key];
  const { f, html, js } = await render();
  const b = await chromium.launch();
  let page;
  try {
    let dest = 'build/shots/';
    fs.mkdirSync(dest, { recursive: true });
    const started = Date.now();
    page = await b.newPage({
      recordVideo: { dir: 'build/video', size: { width: 1152, height: 784 } },
      viewport: { width: 1440, height: 980 },
    });
    page.setDefaultTimeout(4000);
    page.on('pageerror', (e) => console.log('ui', e.message.slice(0, 100)));
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 95));
    });
    let active = 'home';
    await page.route('**/*', async (r) => {
      const req = r.request(),
        url = new URL(req.url()),
        p = url.pathname;
      if (url.hostname !== 'localhost') return r.abort();
      if (p === '/ui.js')
        return r.fulfill({ body: Buffer.from(js), contentType: 'application/javascript' });
      if (p.endsWith('.woff2'))
        return r.fulfill({ path: 'apps/web/.next/static/media/' + path.basename(p) });
      const endpoint = {
        '/api/gigs': f.list,
        '/api/ai/match': f.match,
        '/api/notifications': f.notifications,
        '/api/search': f.search,
        '/api/messages': f.messages,
      }[p];
      if (endpoint) {
        const response = await endpoint[req.method()](
          new Request(url, { method: req.method(), body: req.postData() }),
        );
        return r.fulfill({
          status: response.status,
          body: await response.text(),
          contentType: 'application/json',
        });
      }
      if (req.isNavigationRequest())
        return r.fulfill({ body: await html(active), contentType: 'text/html' });
      return r.abort();
    });
    async function visit(name, role = 'client') {
      f.userId = role;
      active = name;
      await page.goto('http://localhost/dashboard/' + name);
      await page.waitForTimeout(850);
    }
    async function shot(name) {
      await page.waitForTimeout(350);
      console.log(
        name,
        await page.evaluate(() => [
          document.body.scrollWidth,
          document.fonts.check('16px "Space Grotesk Variable"'),
        ]),
      );
      await page.screenshot({ path: dest + name + '.png' });
    }
    await visit('gigs');
    await shot('gigs');
    await page.getByText('Post a Gig', { exact: true }).click();
    await page.waitForTimeout(450);
    await page
      .locator('[name=title]')
      .pressSequentially('Build a volunteer scheduling tool', { delay: 52 });
    await page
      .locator('[name=description]')
      .fill('Help a community kitchen plan shifts and notify volunteers about changes.');
    await page.locator('[name=budget]').fill('15000');
    await shot('create');
    await page.waitForTimeout(950);
    await visit('search', 'designer');
    await shot('search');
    console.log('Search starts at', (Date.now() - started) / 1000);
    const query = page.getByPlaceholder('Search gigs');
    await query.pressSequentially('booking', { delay: 160 });
    await query.press('Enter');
    await page.waitForTimeout(1100);
    await page
      .getByText(/Found 1/)
      .first()
      .waitFor();
    await query.fill('ZZZ_nomatch');
    await query.press('Enter');
    await page.waitForTimeout(800);
    await page
      .getByText(/No gigs/)
      .first()
      .waitFor();
    await query.fill('');
    await query.press('Enter');
    await page.waitForTimeout(900);
    await page
      .getByText(/Found 4/)
      .first()
      .waitFor();
    console.log('Search ends at', (Date.now() - started) / 1000);

    await visit('proposals');
    await shot('proposals');
    await visit('profile');
    await shot('profile');
    await visit('details');
    await shot('detail');
    await page.getByText('Find Best Matches').click();
    await page.getByText(/Ranked by reputation/).waitFor();
    await shot('ranking');
    await f.proposal.POST(new Request('http://localhost/', { method: 'POST' }), {
      params: Promise.resolve({ id: f.bids[0].id }),
    });
    for (const [user, content] of [
      ['client', 'Can the notes be filtered by research session?'],
      ['designer', 'Yes. I will include a session filter in the prototype.'],
    ]) {
      f.userId = user;
      await f.messages.POST(
        new Request('http://localhost/', {
          method: 'POST',
          body: JSON.stringify({ gigId: f.gig.id, content }),
        }),
      );
    }
    await visit('details', 'designer');
    await page.getByText(/Live updates offline/).waitFor();
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.getByText(/include a session filter/).waitFor();
    await shot('work');
    await visit('details');
    await page.getByText('Test checkout is unavailable for this project.').waitFor();
    process.env.RAZORPAY_KEY_ID = 'rzp_test_' + require('node:crypto').randomUUID();
    process.env.RAZORPAY_KEY_SECRET = require('node:crypto').randomUUID();
    // Test the browser contract separately from the SDK signature and persistence tests.
    await visit('details');
    await page.route('https://checkout.razorpay.com/v1/checkout.js', (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: 'window.Razorpay=class { constructor(opts){this.opts=opts} on(){} open(){this.opts.handler({razorpay_order_id:"fixture",razorpay_payment_id:"sample",razorpay_signature:"sample"})} }',
      }),
    );
    await page.route('**/api/payments/create-order', (r) =>
      r.fulfill({
        json: { key: 'fixture', data: { id: 'fixture', amount: 2000000, currency: 'INR' } },
      }),
    );
    await page.route('**/api/payments/verify', (r) => r.fulfill({ json: { captured: true } }));
    await Promise.all([
      page.waitForEvent('framenavigated', {
        predicate: (frame) => frame === page.mainFrame(),
        timeout: 5000,
      }),
      page.getByRole('button', { name: 'Test checkout' }).click(),
    ]);
    console.log('Offline refresh and simulated checkout callback passed');
    await visit('home');
    await shot('home');
    await visit('home', 'designer');
    await shot('worker');
    await page.setViewportSize({ width: 390, height: 844 });
    await visit('search', 'designer');
    await shot('phone');
    await page.route('**/api/search', (r) => r.fulfill({ status: 503, json: { error: 'unavailable' } }));
    await page.getByText('Apply Filters', { exact: true }).click();
    await page.getByRole('alert').waitFor();
    console.log('search error state checked');
  } finally {
    if (page) console.log(await page.video().path());
    await page?.close();
    await b.close();
    await f.pg.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 500), e.stack?.split('\n').slice(-4));
  process.exitCode = 1;
});
