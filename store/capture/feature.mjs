// Feature graphic 1024x500 и концевая карточка ролика. Нужны raw-кадры от screens.mjs.
import { chromium } from '/Users/alexander/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';

const G = new URL('../graphics/', import.meta.url).pathname;
const FONT = new URL('../../node_modules/@fontsource/cormorant-garamond/files/', import.meta.url).pathname;
const TAG = { en: 'Strings in the air.<br>Play them with your hands.', ru: 'Струны в воздухе.<br>Играйте руками.' };
const css = `@font-face{font-family:C;src:url(file://${FONT}cormorant-garamond-latin-500-normal.woff2)}
@font-face{font-family:C;src:url(file://${FONT}cormorant-garamond-cyrillic-500-normal.woff2);unicode-range:U+0400-04FF}
html,body{margin:0;overflow:hidden;background:#080605}`;

const b = await chromium.launch();
for (const lang of ['en', 'ru']) {
  const html = `<!doctype html><style>${css}
body{width:1024px;height:500px;background:radial-gradient(90% 120% at 78% 50%,#2a2015 0%,#0c0a08 55%,#070605 100%)}
.l{position:absolute;left:72px;top:150px}
h1{margin:0;font:500 112px/1 C;color:#f3ead9;letter-spacing:.01em}
p{margin:22px 0 0;font:500 38px/1.15 C;color:#cdb58a;max-width:470px}
.shot{position:absolute;right:-30px;top:-120px;width:560px;height:996px;
background:url(file://${G}raw/${lang}-1.png) center/cover;-webkit-mask:radial-gradient(60% 46% at 50% 56%,#000 55%,transparent 100%)}
</style><div class="shot"></div><div class="l"><h1>Struna</h1><p>${TAG[lang]}</p></div>`;
  writeFileSync(`${G}raw/feature-${lang}.html`, html);
  const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  await p.goto(`file://${G}raw/feature-${lang}.html`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${G}${lang}/feature-graphic.png` });
  await p.close();
}
const end = `<!doctype html><style>${css}
body{width:1080px;height:1920px;background:radial-gradient(80% 50% at 50% 50%,#231a11 0%,#080605 70%);display:flex;flex-direction:column;align-items:center;justify-content:center}
h1{margin:0;font:500 190px/1 C;color:#f3ead9}p{margin:28px 0 0;font:500 72px/1 C;color:#d8b77a;letter-spacing:.02em}
i{display:block;width:420px;height:2px;margin:60px 0 0;background:linear-gradient(90deg,transparent,#e9c27a,transparent);box-shadow:0 0 18px #e9b45a}
</style><h1>Struna</h1><p>Air Strings</p><i></i>`;
writeFileSync(`${G}raw/end.html`, end);
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto(`file://${G}raw/end.html`);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: `${G}raw/end.png` });
await b.close();
