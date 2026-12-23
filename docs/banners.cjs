const fs = require('node:fs');
const { chromium } = require('playwright');
const font = fs
  .readFileSync(
    require.resolve('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'),
  )
  .toString('base64');
const image = (name) =>
  'data:image/png;base64,' + fs.readFileSync('docs/assets/' + name + '.png').toString('base64');
const paper = '#EAEFFE',
  ink = '#32275E';
const style = `<style>
@font-face{font-family:Space;src:url(data:font/woff2;base64,${font});font-weight:300 700}
body{margin:0;color:${ink};font-family:Space;overflow:hidden}
main{width:1800px;height:675px;border-radius:45px;overflow:hidden;position:relative;background:${paper}}
h1{font-size:112px;line-height:1;letter-spacing:-7px;margin:0 0 36px;font-weight:700}
p{font-size:40px;line-height:1.26;margin:0;letter-spacing:-1px;font-weight:500}
section{position:absolute;left:96px;top:148px;z-index:2}
b{height:82px;width:82px;display:grid;place-content:center;border-radius:23px;color:white;background:#8B6CEF;font-size:55px;margin-bottom:45px;box-shadow:0 10px 25px #32275e24}
img{position:absolute;box-shadow:0 36px 65px #26165935;border:9px solid white;border-radius:28px}
.a img{width:863px;right:64px;top:35px}
.a:before{content:'';position:absolute;left:970px;top:-280px;width:1210px;height:1210px;background:#d5cefb;border-radius:50%;box-shadow:0 0 0 78px #e2e1ff,0 0 0 80px #d9d7ff}
.b{background:#32275E;color:white}
.b section{top:130px}.b p{color:#e5deff}
.b img{height:556px;left:1110px;top:48px;border:8px solid #fff;border-radius:40px;transform:rotate(7deg)}
svg{position:absolute;inset:0}
</style>`;
const orbit = `<svg width="1800" height="675" viewBox="0 0 1800 675">
<circle cx="1250" cy="336" r="461" fill="#423475"/>
<circle cx="1250" cy="336" r="395" fill="#5a469a"/>
<circle cx="1250" cy="336" r="319" fill="#7056cf"/>
<g stroke="#D2CCEB" fill="none" stroke-width="3" stroke-dasharray="8 10">
<path d="M920 180 Q907 496 1070 494 T1550 433 Q1670 220 1450 148 T920 180Z"/></g>
<g stroke="#32275E" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none">
<g transform="translate(911 194) rotate(-12)"><rect x="-80" y="-80" width="160" height="160" rx="38" fill="white" stroke="none"/><rect x="-46" y="-24" width="92" height="64" rx="9"/><path d="M-18 -24v-18h36v18M-46 0Q0 20 46 0M0 3v10"/></g>
<g transform="translate(1547 435) rotate(12)"><rect x="-80" y="-80" width="160" height="160" rx="38" fill="white" stroke="none"/><circle cy="-24" r="24"/><path d="M-42 43v-8q0 -25 42 -25t42 25v8"/></g>
<g transform="translate(994 497)"><circle r="50" fill="#05cd99" stroke="none"/><path d="M-21 1l14 14 29-31"/></g></g></svg>`;
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 675 } });
    for (const mode of ['a', 'b']) {
      await page.setContent(
        style +
          '<main class="' +
          mode +
          '">' +
          (mode === 'b' ? orbit : '') +
          '<section><b>S</b><h1>SkillSphere</h1><p>Find a freelancer.<br>Follow the work.</p></section><img src="' +
          image(mode === 'a' ? 'ranking' : 'phone') +
          '"></main>',
      );
      await page.evaluate(async () => {
        await document.fonts.ready;
        await document.images[0].decode();
      });
      await page.screenshot({ path: 'docs/assets/banner-' + mode + '.png', omitBackground: true });
    }
  } finally {
    await browser.close();
  }
})();
