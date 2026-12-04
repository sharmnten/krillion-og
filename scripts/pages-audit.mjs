import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.argv[2];
if (!url) throw new Error('Usage: node scripts/pages-audit.mjs <Pages site URL>');

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (!response.ok() && response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.clock.install();
  await page.goto(url);
  await page.waitForFunction(() => /^DIVE #/.test(document.querySelector('#day-number')?.textContent));
  assert.ok(await page.locator('#sample-note').isVisible());
  assert.ok(await page.evaluate(async () => {
    const [font] = await document.fonts.load('24px VT323');
    return font?.status === 'loaded' && document.querySelector('#mascot img').naturalWidth > 0;
  }));
  const phase = (name) => page.waitForFunction(
    expected => JSON.parse(window.render_game_to_text()).phase === expected, name);
  const answers = ['mashed', 'Mara', 'Bob Pettit', 'Yttrium', 'Ghost station', 'France', ''];
  const answer = page.locator('#answer');
  await page.locator('#start-btn').click();
  for (const [round, text] of answers.entries()) {
    await phase('preview');
    await page.clock.fastForward(3100);
    await phase('answering');
    assert.equal(await page.locator('#prompt-number').textContent(), `PROMPT ${round + 1} OF 7`);
    if (round === 0) {
      await answer.fill('zzzzzzzzzz');
      await answer.press('Enter');
      await page.waitForFunction(() => document.querySelector('#answer-status').textContent.includes('no echo'));
    }
    if (round === 1) {
      await page.locator('#menu-btn').click();
      await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).paused);
      await page.clock.fastForward(26000);
      await page.getByRole('button', { name: 'Close menu' }).click();
      await page.waitForFunction(() => !JSON.parse(window.render_game_to_text()).paused);
    }
    if (round === 6) {
      await page.clock.fastForward(26000);
    } else {
      await answer.fill(text);
      await answer.press('Enter');
      if (round === 0) {
        await page.waitForFunction(() => document.querySelector('#answer-status').textContent.includes('corrects to'));
        assert.equal(await answer.inputValue(), 'Mashed potatoes');
        await answer.press('Enter');
      }
    }
    await phase('landed');
    await page.locator('#next-btn').click();
  }
  await phase('done');
  assert.equal(await page.locator('.result-score strong').textContent(), '420');
  await page.locator('[data-review="3"]').click();
  assert.ok(await page.locator('.review-expanded').nth(3).getByText('Yttrium').isVisible());
  await page.locator('#copy-result').click();
  await page.waitForFunction(() => document.querySelector('#copy-result').textContent.startsWith('Copied'));
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /420\/700/);
  await page.reload();
  await phase('done');
  assert.equal(await page.locator('.result-score strong').textContent(), '420');
  await page.getByRole('button', { name: 'KEEP DIVING' }).click();
  await phase('preview');
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).mode), 'practice');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('#menu-dialog [data-action="daily"]').click();
  await phase('done');
  assert.equal(await page.locator('.result-score strong').textContent(), '420');
  await page.locator('.result-footer').getByRole('link', { name: 'Privacy' }).click();
  assert.match(page.url(), /\/privacy\/$/);
  assert.ok(await page.getByRole('heading', { name: 'Privacy at OpenKrillion' }).isVisible());
  assert.deepEqual(errors, []);
  console.log('Pages browser acceptance passed (seven rounds, review, sharing, reload, practice, privacy).');
} finally {
  await browser.close();
}
