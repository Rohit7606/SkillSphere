// Run from the repository root with the optional tools in VERIFICATION.md.
const fs = require('node:fs');
const save = (name, s) => fs.writeFileSync('docs/assets/' + name + '.svg', s + '\n');
fs.mkdirSync('docs/assets', { recursive: true });
const ink = '#32275E',
  violet = '#7256D6',
  paper = '#EAEFFE',
  line = '#D2CCEB',
  muted = '#615887';
const rect = (x, y, w, h, fill = '#fff', r = 22, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
// Outline each label to avoid system-font substitutions in inline and standalone SVGs.
async function generate() {
  const bytes = await require('wawoff2').decompress(require('./space-grotesk.cjs'));
  const font = require('fontkit').create(Buffer.from(bytes));
  const regular = font.getVariation({ wght: 400 });
  const bold = font.getVariation({ wght: 700 });
  function text(x, y, label, size = 22, color = ink, weight = 700) {
    const run = (weight === 400 ? regular : bold).layout(label);
    const scale = size / font.unitsPerEm;
    let cursor = 0;
    const d = run.glyphs
      .map((glyph, i) => {
        if (!glyph.id) throw new Error('Unsupported character in ' + label);
        const { xOffset, yOffset, xAdvance } = run.positions[i];
        const outline = glyph.path.translate(Math.round(cursor + xOffset), yOffset).toSVG();
        cursor += xAdvance;
        return outline;
      })
      .join('');
    const title = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    return `<path transform="translate(${x} ${y}) scale(${scale} -${scale})" fill="${color}" d="${d}"><title>${title}</title></path>\n`;
  }
  const svg = (title, w, h, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${title}</title>${body}</svg>`;
  const paths = {
    people:
      'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M16 4q6 4 0 7m2 4q4 0 4 6',
    brief: 'M3 7h18v14H3zM8 7V3h8v4M3 12q9 5 18 0M12 12v4',
    db: 'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    match: 'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2ZM20 2v5m-2.5-2.5h5',
    code: 'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
    chat: 'M3 4h18v13H10l-6 5v-5H3zM7 9h10M7 13h6',
    pay: 'M2 5h20v14H2zM2 10h20M6 15h4',
    list: 'M4 6h1m4 0h12M4 12h1m4 0h9M4 18h1m4 0h6',
    check: 'M3 12l6 6L21 5',
    trend: 'M2 18l7-7 4 4 9-10M15 5h7v7M3 22h18',
  };
  const icon = (name, x, y, scale = 1, color = violet) =>
    `<path d="${paths[name]}" transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const [name, label, i] of [
    ['next', 'Next.js', 'code'],
    ['ts', 'TypeScript', 'check'],
    ['pg', 'PostgreSQL', 'db'],
    ['drizzle', 'Drizzle ORM', 'list'],
    ['socket', 'Socket.IO', 'chat'],
    ['match', 'Matching', 'match'],
  ]) {
    const size = 13.5;
    const width = 40 + Math.ceil((bold.layout(label).advanceWidth * size) / font.unitsPerEm);
    save(
      name,
      svg(
        label,
        width,
        30,
        rect(1, 1, width - 2, 28, '#F4F6FF', 7, line) +
          icon(i, 9, 7, 16 / 24) +
          text(31, 19.5, label, size),
      ),
    );
  }
  save(
    'work',
    svg(
      'Decent work and economic growth — briefcase with rising bars',
      72,
      72,
      rect(0, 0, 72, 72, '#A21942', 12) +
        '<g fill="none" stroke="white" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">' +
        '<path d="M26 21v-5q0-3 3-3h14q3 0 3 3v5"/><rect x="11" y="21" width="50" height="37" rx="5"/>' +
        '<path d="M20 41l10-7 8 3 13-10m-7 0h7v7"/></g>' +
        '<path fill="white" d="M18 46h6v6h-6zM28 41h6v11h-6zM38 43h6v9h-6zM48 38h6v14h-6z"/>',
    ),
  );
  const arrow =
    '<defs><marker id="end" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#7256D6"/></marker></defs>';
  const edge = (d, dash = false) =>
    `<path d="${d}" stroke="#7256D6" stroke-width="3" fill="none" marker-end="url(#end)" ${dash ? 'stroke-dasharray="7 6"' : ''}/>`;
  const card = (x, y, w, title, sub, i, focus = false) =>
    rect(x, y, w, 108, focus ? ink : '#fff', 20, focus ? ink : line) +
    icon(i, x + 20, y + 20, 1.1, focus ? '#D2CCEB' : violet) +
    text(x + 58, y + 42, title, 23, focus ? 'white' : ink) +
    text(x + 20, y + 80, sub, 19, focus ? paper : muted, 400);
  const board = (title, h, subtitle) =>
    rect(0, 0, 1200, h, paper, 30) +
    arrow +
    text(38, 57, title, 36) +
    text(39, 90, subtitle, 20, muted, 400);
  save(
    'architecture',
    svg(
      'Application boundaries',
      1200,
      640,
      board(
        'Who handles each request?',
        640,
        'Solid lines show application dependencies. Dashed lines show optional services.',
      ) +
        card(40, 135, 310, 'Clerk', 'Session identity', 'lock') +
        card(40, 323, 310, 'Marketplace UI', 'Client and freelancer views', 'people') +
        card(444, 323, 306, 'Next.js', 'Routes and server actions', 'code', true) +
        card(444, 490, 306, 'PostgreSQL', 'Drizzle queries and writes', 'db') +
        card(850, 125, 310, 'Hugging Face', 'Text similarity, if available', 'match') +
        card(850, 257, 310, 'Razorpay', 'Test orders and capture', 'pay') +
        card(850, 389, 310, 'Socket.IO', 'Private refresh events', 'chat') +
        card(850, 521, 310, 'Cloudinary', 'Optional media uploads', 'brief') +
        edge('M195 323V245') +
        edge('M350 377H441') +
        edge('M597 431V487') +
        edge('M597 323V189H353') +
        edge('M750 342H781V179H846', true) +
        edge('M750 362H805V311H846', true) +
        edge('M750 390H805V443H846', true) +
        edge('M750 413H780V575H846', true) +
        text(40, 508, 'Access checks', 22) +
        text(40, 543, 'Next.js checks role and ownership.', 18, muted, 400) +
        text(40, 573, 'Messages stay in PostgreSQL.', 18, muted, 400),
    ),
  );
  const steps = [
    [40, 135, 'Gig brief', 'Title and description', 'brief'],
    [440, 135, 'Up to 50 profiles', 'Active freelancers by ID', 'people'],
    [840, 135, 'Compare text', 'Brief against bio and skills', 'match'],
    [840, 345, 'Similarity', 'Sort valid cosine values', 'list'],
    [440, 345, 'Reputation', 'No similarity displayed', 'trend'],
    [40, 345, 'Up to five results', 'Show the ranking source', 'check'],
  ];
  for (const animated of [false, true]) {
    const motion = animated
      ? `<style>@media (prefers-reduced-motion:no-preference){.pulse{animation:focus 10s ease-in-out infinite;opacity:0}@keyframes focus{0%,15%,100%{opacity:0}3%,11%{opacity:1}}}</style>`
      : '';
    let body =
      board('How a shortlist is ranked', 493, 'A single source determines the order of every result.') +
      motion +
      edge('M360 189H437') +
      edge('M760 189H837') +
      edge('M1000 243V342') +
      edge('M844 243L738 342', true) +
      edge('M440 399H363', true) +
      edge('M1000 453V474H200V457') +
      text(1030, 301, 'Valid', 18, violet) +
      text(463, 323, 'Unavailable or invalid', 17, muted);
    steps.forEach(([x, y, label, sub, i], n) => {
      body += card(x, y, 320, label, sub, i, n === 5);
      if (animated)
        body +=
          `<g class="pulse" opacity="0" style="animation-delay:${[0, 1.4, 2.8, 4.2, 6.2, 8][n]}s">` +
          rect(x - 5, y - 5, 330, 118, 'none', 24, '#7256D6') +
          rect(x + 16, y + 95, 288, 5, '#8B6CEF', 3) +
          '</g>';
    });
    save(animated ? 'matching-motion' : 'matching', svg('Ranking paths', 1200, 493, body));
  }
  save(
    'checkout',
    svg(
      'Two independent state machines',
      1200,
      438,
      board(
        'Delivery and checkout are independent',
        438,
        'An accepted bid starts work. Neither milestone approval nor dispute resolution transfers money.',
      ) +
        card(40, 128, 320, 'Proposal accepted', 'One worker per gig', 'people') +
        card(440, 128, 320, 'Work submitted', 'Assigned freelancer', 'brief') +
        card(840, 128, 320, 'Milestone approved', 'Client reviews delivery', 'check') +
        card(40, 282, 320, 'Test order', 'Accepted bid in paise', 'pay') +
        card(440, 282, 320, 'Signed evidence', 'Checkout or raw webhook', 'lock') +
        card(840, 282, 320, 'Test capture', 'Provider fetch confirms it', 'check', true) +
        edge('M360 182H437') +
        edge('M760 182H837') +
        edge('M360 336H437') +
        edge('M760 336H837') +
        edge('M200 236V279', true),
    ),
  );
}
generate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
