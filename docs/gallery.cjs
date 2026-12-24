// Run from the repository root. The application raster is always placed at 1:1.
const sharp = require('sharp');
const path = require('node:path');
const assert = require('node:assert/strict');
const asset = (name) => path.join(__dirname, 'assets', name);

const themes = {
  home: ['#694cbb', '#362963', '#b6f1df', '#e8e3ff'],
  profile: ['#291f4a', '#7360ae', '#ece9ff', '#acafde'],
  ranking: ['#7053c7', '#231c42', '#c7c2ff', '#87d9cc'],
  work: ['#30254e', '#7858c8', '#d8deff', '#9fefde'],
  phone: ['#9478ee', '#2b204f', '#e6e1ff', '#7760bd'],
};

async function frame(name, colors) {
  const input = asset(name + '.png');
  const mobile = name === 'phone';
  const { width: w, height: h } = await sharp(input).metadata();
  assert.deepEqual([w, h], mobile ? [390, 844] : [1440, 980]);
  const [width, height, bar] = mobile ? [478, 932, 0] : [1776, 1184, 50];
  const x = (width - w) / 2;
  const y = (height - h - bar) / 2;
  const [top, base, light, glow] = colors;
  const svg = (body) =>
    Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
  const background = svg(`
    <defs>
      <linearGradient id="surface" x2=".32" y2="1">
        <stop stop-color="${top}"/><stop offset="1" stop-color="${base}"/>
      </linearGradient>
      <radialGradient id="light" cx=".06" cy=".12" r=".63">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${light}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glow" cx=".8" cy="1.08" r=".48">
        <stop stop-color="${glow}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path fill="url(#surface)" d="M0 0h${width}v${height}H0Z"/>
    <path fill="url(#light)" d="M0 0h${width}v${height}H0Z"/>
    <path fill="url(#glow)" d="M0 0h${width}v${height}H0Z"/>`);
  const layers = [];
  for (const [offset, blur, opacity] of [[18, 22, 0.33], [5, 6, 0.2]]) {
    const shadow = svg(`<rect x="${x}" y="${y + offset}" width="${w}" height="${h + bar}"
      rx="10" fill="#130e29" opacity="${opacity}"/>`);
    layers.push({ input: await sharp(shadow).blur(blur).png().toBuffer() });
  }
  // The frame sits outside the image, including at all four corners.
  const surround = mobile
    ? '<rect x="36" y="36" width="406" height="860" rx="12" fill="#271e45"/>'
    : `<g transform="translate(${x},${y})">
        <rect x="-3" y="0" width="1446" height="1033" rx="10" fill="#fff"/>
        <circle cx="28" cy="25" r="6" fill="#ed6a5f"/><circle cx="48" cy="25" r="6" fill="#f5bf4f"/>
        <circle cx="68" cy="25" r="6" fill="#61c554"/>
        <rect x="460" y="10" width="520" height="30" rx="7" fill="#f1f1f5"/>
        <g stroke="#777583" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round">
          <rect x="104" y="17" width="20" height="16" rx="3"/>
          <path d="M111 17v16m48-15-7 7 7 7m29-14 7 7-7 7m1158-7h16m-8-8v16"/>
          <rect x="1390" y="18" width="15" height="14" rx="3"/><path d="M1395 14h15v13"/>
          <path d="M714 22v-3a6 6 0 0 1 12 0v3"/><rect x="711" y="22" width="18" height="12" rx="3"/>
        </g>
        <path d="M0 49.5h1440" stroke="#e5e5ee"/>
      </g>`;
  layers.push({ input: svg(surround) }, { input, left: x, top: y + bar });
  const output = asset(name + '.webp');
  await sharp(background).composite(layers).webp({ lossless: true }).toFile(output);
  const rgb = (image) => image.removeAlpha().raw().toBuffer();
  const crop = sharp(output).extract({ left: x, top: y + bar, width: w, height: h });
  assert((await rgb(crop)).equals(await rgb(sharp(input))), 'Changed pixels in ' + name);
}

(async () => {
  for (const [name, colors] of Object.entries(themes)) await frame(name, colors);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
