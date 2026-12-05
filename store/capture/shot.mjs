// Кадры приложения для Google Play.
// Запуск: npm run build && npx vite preview --port 4799, затем node store/capture/shot.mjs <out-dir> [сцены...]
import { chromium } from '/Users/alexander/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';

const inject = readFileSync(new URL('./inject.js', import.meta.url), 'utf8');
const APP = 'http://localhost:4799/';
const TIPS = ['created', 'mode-play', 'moved', 'played', 'recorded', 'resized'];

// Перевод подписей интерфейса для английского набора (английский интерфейс в работе отдельно).
const EN = {
  'Нейлон': 'Nylon', 'Игра': 'Play', 'Сборка': 'Build', 'Арфа': 'Harp', 'Гитара': 'Guitar', 'Калимба': 'Kalimba',
};

export async function open({ w = 360, h = 640, dpr = 3, video, lang = 'ru' } = {}) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, recordVideo: video });
  await ctx.addInitScript(inject);
  await ctx.addInitScript((tips) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('struna.v2', JSON.stringify({ settings: { onboarded: true, tips }, layout: null, mine: [] }));
    }
  }, TIPS);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto(APP);
  await page.waitForTimeout(700);
  if (lang === 'en') await page.evaluate((map) => {
    const run = () => {
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode()); ) { const k = n.nodeValue.trim(); if (map[k]) n.nodeValue = n.nodeValue.replace(k, map[k]); }
    };
    run();
    new MutationObserver(run).observe(document.body, { subtree: true, childList: true, characterData: true });
  }, EN);
  return { browser, ctx, page };
}

export async function preset(page, name) {
  await page.click('[aria-label="Наборы и песни"]');
  await page.waitForTimeout(500);
  await page.locator('.card').nth({ 'Гитара': 0, 'Арфа': 1, 'Калимба': 2 }[name]).click();
  await page.waitForTimeout(700);
}

export async function mode(page, m) {
  await page.locator('.modes button').nth(m === 'build' ? 0 : 1).click();
  await page.waitForTimeout(300);
}

export async function camera(page) {
  await page.click('[aria-label="Играть руками в воздухе"]');
  await page.waitForTimeout(1200);
}

if (process.argv[1] && process.argv[1].endsWith('shot.mjs')) {
  const out = process.argv[2];
  const { browser, page } = await open();
  await preset(page, 'Арфа');
  await mode(page, 'play');
  await camera(page);
  await page.evaluate(() => {
    window.__pose = (t) => [
      { side: 'L', x: 0.3 + 0.12 * Math.sin(t * 2.2), y: 0.62, s: 0.2, rot: -0.25, curl: [0.2, 0.1, 0.25, 0.35, 0.45] },
      { side: 'R', x: 0.72 + 0.1 * Math.sin(t * 2.2 + 1.3), y: 0.55, s: 0.2, rot: 0.3, curl: [0.2, 0, 0.2, 0.3, 0.4] },
    ];
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: out });
  await browser.close();
}
