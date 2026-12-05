// Скриншоты Google Play: кадры приложения + подпись сверху.
// node store/capture/screens.mjs  (нужен vite preview на :4799)
import { chromium } from '/Users/alexander/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, preset, mode, camera } from './shot.mjs';

const ROOT = new URL('../graphics/', import.meta.url).pathname;
const RAW = new URL('../graphics/raw/', import.meta.url).pathname;
const FONT = new URL('../../node_modules/@fontsource/cormorant-garamond/files/', import.meta.url).pathname;

const CAPTIONS = {
  en: [
    'Play strings in the air with your hands',
    'Draw a string. Its length sets the note',
    'Record your voice and play it on strings',
    'Guitar, harp, kalimba: ready sets',
    'Learn songs one note at a time',
    'Record a vertical video and share it',
  ],
  ru: [
    'Играйте на струнах руками в воздухе',
    'Проведите струну. Длина задает ноту',
    'Запишите голос и сыграйте его на струнах',
    'Гитара, арфа, калимба: готовые наборы',
    'Песни по нотам, в своем темпе',
    'Снимите вертикальный ролик и поделитесь',
  ],
};

const EN_EXTRA = {
  'Звук': 'Sound', 'Инструменты': 'Instruments', 'Свои звуки': 'My sounds', 'Мои звуки': 'Saved sounds',
  'Голос, хлопок, лай, звон стакана: любой звук станет струной': 'Voice, clap, bark, a glass ring: any sound becomes a string',
  'Загрузить файл': 'Load a file', 'Пока пусто. Запишите первый звук.': 'Nothing yet. Record your first sound.',
  'Ода к радости': 'Ode to Joy', 'Играйте подсвеченную струну': 'Play the highlighted string',
  'Наборы': 'Sets', 'Готовые': 'Presets', 'Песни': 'Songs', 'Мои': 'Mine',
  'Шесть струн: E A D G B E': 'Six strings: E A D G B E', 'Десять струн лада, мимо не сыграть': 'Ten in-key strings, no wrong notes',
  'Веер коротких язычков': 'A fan of short tines', 'Бас и мелодия': 'Bass and melody', 'Две басовые струны и пять мелодических': 'Two bass strings, five melody strings',
  'Калимба': 'Kalimba', 'Гитара': 'Guitar', 'Арфа': 'Harp',
  'Новые струны берут выбранный звук. Звук отдельной струны меняется в «Сборке» тапом по ней.': 'New strings use the selected sound. To change one string, tap it in Build.',
  'Стоп': 'Stop',
};

const handsPose = () => {
  window.__pose = (t) => [
    { side: 'L', x: 0.27 + 0.1 * Math.sin(t * 2.4), y: 0.6, s: 0.25, rot: -0.3, curl: [0.25, 0.05, 0.25, 0.4, 0.5] },
    { side: 'R', x: 0.73 + 0.1 * Math.sin(t * 2.4 + 1.4), y: 0.52, s: 0.25, rot: 0.32, curl: [0.25, 0, 0.2, 0.35, 0.45] },
  ];
};

async function drag(page, a, b, steps = 14, release = true) {
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps);
    await page.waitForTimeout(16);
  }
  if (release) await page.mouse.up();
  await page.waitForTimeout(250);
}

const SCENES = [
  async (page) => {
    await preset(page, 'Арфа');
    await mode(page, 'play');
    await camera(page);
    await page.evaluate(handsPose);
    await page.waitForTimeout(2300);
  },
  async (page) => {
    await mode(page, 'build');
    await drag(page, [70, 470], [110, 190]);
    await drag(page, [130, 480], [170, 250]);
    await drag(page, [190, 490], [225, 300]);
    await drag(page, [250, 500], [280, 360]);
    await drag(page, [300, 510], [320, 280], 10, false);
    await page.waitForTimeout(200);
  },
  async (page) => {
    await preset(page, 'Гитара');
    await page.click('[aria-label="Звук новых струн"]');
    await page.waitForTimeout(500);
    await page.locator('[role=tab]').nth(1).click();
    await page.waitForTimeout(500);
  },
  async (page) => {
    await preset(page, 'Калимба');
    await mode(page, 'play');
    for (const x of [180, 140, 220]) { await page.mouse.click(x, 260); await page.waitForTimeout(60); }
    await page.waitForTimeout(120);
  },
  async (page) => {
    await page.click('[aria-label="Наборы и песни"]');
    await page.waitForTimeout(500);
    await page.locator('[role=tab]').nth(1).click();
    await page.waitForTimeout(300);
    await page.locator('.row-item').first().click();
    await page.waitForTimeout(1000);
  },
  async (page) => {
    await preset(page, 'Арфа');
    await mode(page, 'play');
    await camera(page);
    await page.evaluate(handsPose);
    await page.click('[aria-label="Записать ролик"]');
    await page.waitForTimeout(4600);
  },
];

function html(img, caption, lang) {
  return `<!doctype html><html><head><style>
@font-face{font-family:C;src:url(file://${FONT}cormorant-garamond-latin-500-normal.woff2)}
@font-face{font-family:C;src:url(file://${FONT}cormorant-garamond-cyrillic-500-normal.woff2);unicode-range:U+0400-04FF}
html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#090706}
body{background:radial-gradient(120% 70% at 50% 0%,#211a12 0%,#0b0907 55%,#070605 100%)}
h1{position:absolute;left:96px;right:96px;top:118px;margin:0;font:500 84px/1.04 C;color:#f3ead9;letter-spacing:-.005em;text-wrap:balance}
.ph{position:absolute;left:150px;top:470px;width:780px;height:1387px;border-radius:56px;overflow:hidden;
box-shadow:0 0 0 2px rgba(214,178,120,.16),0 40px 120px rgba(0,0,0,.7),0 0 160px rgba(224,170,90,.07)}
.ph img{width:100%;height:100%;display:block}
</style></head><body lang="${lang}"><h1>${caption}</h1><div class="ph"><img src="file://${img}"></div></body></html>`;
}

mkdirSync(RAW, { recursive: true });
const only = process.argv[2] ? Number(process.argv[2]) : null;
const langs = process.argv[3] ? [process.argv[3]] : ['en', 'ru'];
for (const lang of langs) {
  mkdirSync(ROOT + lang, { recursive: true });
  for (let i = 0; i < SCENES.length; i++) {
    if (only && only !== i + 1) continue;
    const { browser, page } = await open({ lang });
    if (lang === 'en') await page.evaluate((m) => new MutationObserver(() => {
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode()); ) { for (const k in m) if (n.nodeValue.includes(k)) n.nodeValue = n.nodeValue.replace(k, m[k]); }
    }).observe(document.body, { subtree: true, childList: true, characterData: true }), EN_EXTRA);
    await SCENES[i](page);
    const raw = `${RAW}${lang}-${i + 1}.png`;
    await page.screenshot({ path: raw });
    await browser.close();
    const b = await chromium.launch();
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    writeFileSync(raw + '.html', html(raw, CAPTIONS[lang][i], lang));
    await p.goto('file://' + raw + '.html');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${ROOT}${lang}/screenshot-${i + 1}.png` });
    await b.close();
    console.log(lang, i + 1);
  }
}
