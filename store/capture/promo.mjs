// Сцены промо-ролика: запись экрана приложения, по одной webm на сцену.
import { open, preset, mode, camera } from './shot.mjs';
import { mkdirSync, renameSync } from 'node:fs';

const OUT = new URL('../graphics/raw/video/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const size = { width: 540, height: 960 };

async function scene(name, fn) {
  const { browser, ctx, page } = await open({ w: 540, h: 960, dpr: 2, lang: 'en', video: { dir: OUT, size } });
  await fn(page);
  const v = page.video();
  await ctx.close();
  await browser.close();
  renameSync(await v.path(), OUT + name + '.webm');
  console.log(name);
}

async function drag(page, a, b, steps = 20) {
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

await scene('1-build', async (page) => {
  await mode(page, 'build');
  await page.evaluate(() => (window.__mark = performance.now()));
  for (let i = 0; i < 6; i++) await drag(page, [90 + i * 72, 760 - i * 9], [120 + i * 72, 300 + i * 50]);
  await mode(page, 'play');
  for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { await page.mouse.click(105 + i * 72, 640); await page.waitForTimeout(130); }
  await page.waitForTimeout(400);
});

await scene('2-hands', async (page) => {
  await preset(page, 'Арфа');
  await mode(page, 'play');
  await camera(page);
  await page.evaluate(() => {
    window.__pose = (t) => [
      { side: 'L', x: 0.27 + 0.13 * Math.sin(t * 2.6), y: 0.6, s: 0.25, rot: -0.3, curl: [0.25, 0.05, 0.25, 0.4, 0.5] },
      { side: 'R', x: 0.73 + 0.13 * Math.sin(t * 2.6 + 1.4), y: 0.52, s: 0.25, rot: 0.32, curl: [0.25, 0, 0.2, 0.35, 0.45] },
    ];
  });
  await page.waitForTimeout(8000);
});

await scene('3-voice', async (page) => {
  await page.click('[aria-label="Звук новых струн"], [aria-label="Sound for new strings"]');
  await page.waitForTimeout(400);
  await page.locator('[role=tab]').nth(1).click();
  await page.waitForTimeout(2500);
});

await scene('4-kalimba', async (page) => {
  await preset(page, 'Калимба');
  await mode(page, 'play');
  for (const x of [180, 140, 220, 110, 250, 180, 140, 220, 180]) { await page.mouse.click(x * 1.5, 380); await page.waitForTimeout(220); }
  await page.waitForTimeout(500);
});
