import { test, expect } from '@playwright/test';
import { openProgressPanel } from './helpers/progress-panels.js';

const panels = ['Weekly Consistency', 'Monthly Training Calendar', 'Workout Performance',
  'Hall of Fame', 'Muscle Balance', 'Strength & Training Volume'];
const toggle = (page, name) => page.getByRole('button', {name, exact: true});
const region = (page, name) => page.getByRole('region', {name, exact: true});

async function localMode(page) {
  await page.addInitScript(() => { window.KB_SUPABASE_CONFIG = {url: '', publishableKey: ''}; });
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
}

async function expectDefaultLayout(page) {
  await expect(region(page, 'Monthly overview')).toBeVisible();
  await expect(region(page, 'Monthly overview').getByRole('button')).toHaveCount(0);
  const titles = page.locator('.progress-content').locator(':scope > div > section > h2, :scope > .progress-accordion > h2');
  await expect(titles).toHaveText(['Monthly overview', ...panels]);
  for (const name of panels) {
    await expect(toggle(page, name)).toHaveAttribute('aria-expanded', 'false');
    await expect(region(page, name)).toBeHidden();
  }
}

test('the six Progress panels open independently and are keyboard-accessible at narrow and wide layouts', async ({page}, info) => {
  await localMode(page);
  await page.setViewportSize({width: info.project.name === 'mobile' ? 320 : 1280, height: 900});
  await page.goto('./#progress');
  await expectDefaultLayout(page);
  const weekly = toggle(page, 'Weekly Consistency');
  const calendar = toggle(page, 'Monthly Training Calendar');
  for (const name of panels) {
    const button = toggle(page, name);
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const id = await button.getAttribute('id');
    const target = await button.getAttribute('aria-controls');
    await expect(page.locator(`#${target}`)).toHaveAttribute('aria-labelledby', id);
    await expect(button.locator('svg[aria-hidden="true"]')).toHaveCount(2);
  }

  await weekly.focus();
  expect(await weekly.evaluate(button => getComputedStyle(button).outlineStyle)).toBe('solid');
  await page.keyboard.press('Tab');
  await expect(calendar).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(weekly).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(weekly).toHaveAttribute('aria-expanded', 'true');
  await expect(region(page, 'Weekly Consistency')).toBeVisible();
  await expect(weekly.locator('.progress-chevron')).toHaveCSS('transform', 'matrix(-1, 0, 0, -1, 0, 0)');
  await page.keyboard.press('Tab');
  await expect(region(page, 'Weekly Consistency').getByRole('combobox', {name: 'Weekly goal'})).toBeFocused();

  const calendarBox = await calendar.boundingBox();
  await calendar.click({position: {x: calendarBox.width - 6, y: calendarBox.height / 2}});
  await expect(calendar).toHaveAttribute('aria-expanded', 'true');
  await expect(weekly).toHaveAttribute('aria-expanded', 'true');
  await weekly.focus();
  await page.keyboard.press('Space');
  await expect(weekly).toHaveAttribute('aria-expanded', 'false');
  await expect(weekly.locator('.progress-chevron')).toHaveCSS('transform', 'none');
  await expect(region(page, 'Weekly Consistency')).toBeHidden();
  await expect(calendar).toHaveAttribute('aria-expanded', 'true');
  await expect(region(page, 'Monthly overview')).toBeVisible();

  for (const name of panels) await openProgressPanel(page, name);
  await page.addStyleTag({content: 'html { font-size: 200%; }'});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('./#today');
  await page.getByRole('link', {name: 'Progress', exact: true}).click();
  await expectDefaultLayout(page);
});

test('v48 panels keep filters and chart nodes on the same offline visit without reading storage on toggle', async ({page, context}) => {
  await localMode(page);
  await page.addInitScript(() => {
    window.sessionReads = 0;
    const getAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (...args) {
      if (this.name === 'sessions') window.sessionReads++;
      return getAll.apply(this, args);
    };
  });
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async () => {
    const cache = await caches.open('kb2-static-v47');
    await cache.put(new URL('./', location.href), new Response('v47 fixture'));
    const {findWorkout} = await import('./src/data/catalog.js');
    const {createRoundAmrapSession} = await import('./src/domain/round-amrap-results.js');
    const {completeSession} = await import('./src/storage/session-store.js');
    for (const seconds of [300, 600]) {
      const workout = structuredClone(findWorkout('core-blast', 1));
      workout.durationSeconds = seconds;
      const start = '2026-12-01T12:00:00.000Z';
      await completeSession({
        ...createRoundAmrapSession(workout, null, String(seconds), start),
        activeDurationMs: seconds * 1000,
        completedAt: new Date(Date.parse(start) + seconds * 1000).toISOString(),
        results: {completedRounds: 1, roundTimesMs: [60000]},
      });
    }
  });
  await page.goto('./#progress');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  expect(await page.evaluate(() => caches.keys())).toContain('kb2-static-v48');
  expect(await page.evaluate(() => caches.keys())).not.toContain('kb2-static-v47');
  await context.setOffline(true);
  await page.reload();
  await expectDefaultLayout(page);

  await openProgressPanel(page, 'Workout Performance');
  await openProgressPanel(page, 'Muscle Balance');
  await openProgressPanel(page, 'Strength & Training Volume');
  const workout = region(page, 'Workout Performance');
  const chooser = name => workout.getByRole('combobox', {name, exact: true});
  await chooser('Workout').selectOption('core-blast');
  await chooser('Workout duration').selectOption('300');
  await chooser('Period').selectOption('90');
  await chooser('Chart metric').selectOption('averageRoundTimeMs');
  const chart = workout.getByRole('img', {name: /Average round time by session date/});
  await expect(chart).toBeVisible();
  const chartWidth = (await chart.boundingBox()).width;
  expect(chartWidth).toBeGreaterThan(0);
  await chart.evaluate(node => { window.firstProgressChart = node; });
  const muscle = region(page, 'Muscle Balance').getByRole('combobox', {name: 'Muscle Balance period'});
  const volume = region(page, 'Strength & Training Volume').getByRole('combobox', {name: 'Training Volume period'});
  await muscle.selectOption('7');
  await volume.selectOption('all');
  const reads = await page.evaluate(() => window.sessionReads);

  for (const name of ['Workout Performance', 'Muscle Balance', 'Strength & Training Volume']) {
    await toggle(page, name).click();
    await expect(region(page, name)).toBeHidden();
    await openProgressPanel(page, name);
  }
  await expect(chooser('Workout')).toHaveValue('core-blast');
  await expect(chooser('Workout duration')).toHaveValue('300');
  await expect(chooser('Period')).toHaveValue('90');
  await expect(chooser('Chart metric')).toHaveValue('averageRoundTimeMs');
  await expect(muscle).toHaveValue('7');
  await expect(volume).toHaveValue('all');
  await expect(chart).toBeVisible();
  expect((await chart.boundingBox()).width).toBe(chartWidth);
  expect(await chart.evaluate(node => node === window.firstProgressChart)).toBe(true);
  await expect(chart.locator('circle')).toHaveCount(1);

  await page.evaluate(() => dispatchEvent(new Event('kb-plan-restored')));
  await expect(chart).toBeVisible();
  expect(await page.evaluate(() => window.sessionReads)).toBe(reads);
  await page.getByRole('button', {name: '← Previous month', exact: true}).click();
  await expect(chooser('Period')).toHaveValue('90');
  await expect(chart).toBeVisible();
  expect(await page.evaluate(() => window.sessionReads)).toBe(reads);

  await page.goto('./#today');
  await page.getByRole('link', {name: 'Progress', exact: true}).click();
  await expectDefaultLayout(page);
  await openProgressPanel(page, 'Muscle Balance');
  await expect(muscle).toHaveValue('30');
});
