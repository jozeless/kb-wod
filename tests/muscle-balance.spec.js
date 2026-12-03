import { test, expect } from '@playwright/test';
import { openProgressPanel } from './helpers/progress-panels.js';
import { mockCloud } from './helpers/cloud.js';

test.use({timezoneId: 'Europe/Amsterdam'});

const balance = page => page.getByRole('region', {name: 'Muscle Balance', exact: true});
const analyzed = (view, count) => view.getByText(`Analyzed sessions: ${count}`, {exact: true});

async function sessions(page, fixtures, storeLocally) {
  return page.evaluate(async ({fixtures, storeLocally}) => {
    const {findWorkout} = await import('./src/data/catalog.js');
    const {createRoundAmrapSession} = await import('./src/domain/round-amrap-results.js');
    const {completeSession} = await import('./src/storage/session-store.js');
    const saved = [];
    for (const {id, workoutId, date, rounds = 1, partialReps = 0, duration, owner = null, unknown = false} of fixtures) {
      const workout = structuredClone(findWorkout(workoutId, 1));
      if (duration) {
        workout.durationSeconds = duration;
        workout.phases[0].durationSeconds = duration;
        workout.phases[0].timer.durationSeconds = duration;
      }
      if (unknown) {
        workout.exercises[0].id = 'unknown-exercise';
        workout.phases[0].exerciseIds[0] = 'unknown-exercise';
      }
      const startedAt = `${date}T12:00:00.000Z`;
      const activeDurationMs = workout.durationSeconds * 1000;
      const record = {
        ...createRoundAmrapSession(workout, null, id, startedAt), status: 'completed', ownerId: owner,
        activeDurationMs, completedAt: new Date(Date.parse(startedAt) + activeDurationMs).toISOString(),
        results: {completedRounds: rounds, partialReps},
      };
      saved.push(storeLocally ? await completeSession(record) : record);
    }
    return saved;
  }, {fixtures, storeLocally});
}

async function expectDistribution(view, percentages) {
  const labels = ['Upper body', 'Core', 'Lower body'];
  for (const [index, percentage] of percentages.entries()) {
    const bar = view.getByRole('progressbar', {name: `${labels[index]} share`, exact: true});
    await expect(bar).toHaveAttribute('value', String(percentage));
    await expect(bar).toHaveAttribute('aria-valuetext', `${percentage}%`);
  }
  const shares = percentages.map((value, index) => `${labels[index]} ${value}%`).join(', ');
  await expect(view.getByRole('img', {name: `Combined distribution. ${shares}.`, exact: true})).toBeVisible();
}

test('period filters, empty states, and accessible estimates work offline after the v49 upgrade', async ({page, context}) => {
  await page.addInitScript(() => { window.KB_SUPABASE_CONFIG = {url: '', publishableKey: ''}; });
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async () => {
    const cache = await caches.open('kb2-static-v48');
    await cache.put(new URL('./', location.href), new Response('v48 fixture'));
  });
  await page.goto('./#progress');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  expect(await page.evaluate(() => caches.keys())).toContain('kb2-static-v49');
  expect(await page.evaluate(() => caches.keys())).not.toContain('kb2-static-v48');
  await context.setOffline(true);
  await page.reload();

  await openProgressPanel(page, 'Muscle Balance');
  const view = balance(page);
  const period = view.getByRole('combobox', {name: 'Muscle Balance period'});
  await expect(period).toHaveValue('30');
  await expect(period.locator('option')).toHaveText(['Last 7 days', 'Last 30 days', 'Last 90 days', 'All time']);
  await expect(view.getByText('No saved workout sessions.', {exact: true})).toBeVisible();
  await expect(view.getByRole('progressbar')).toHaveCount(0);

  await sessions(page, [
    {id: 'historic-five', workoutId: 'core-blast', duration: 300, date: '2026-09-20'},
    {id: 'older', workoutId: 'saturday-morning-beef', date: '2026-08-01'},
  ], true);
  await expect(view.getByText('No saved workout sessions in this period.')).toBeVisible();
  await sessions(page, [{id: 'unknown', workoutId: 'classic-iron', date: '2026-11-26', unknown: true}], true);
  await expect(view.getByText('There is insufficient compatible exercise data in this period.')).toBeVisible();
  await expect(view.getByText(/^1 saved session was excluded/)).toBeVisible();
  await sessions(page, [{id: 'zero', workoutId: 'iron-arms', date: '2026-11-27', rounds: 0}], true);
  await expect(analyzed(view, 1)).toBeVisible();
  await expect(view.getByText('The analyzed sessions have no completed rounds.')).toBeVisible();
  await expect(view.getByRole('progressbar')).toHaveCount(0);

  const recent = {id: 'recent', workoutId: 'core-blast', date: '2026-11-28', partialReps: 6};
  await sessions(page, [{id: 'classic', workoutId: 'classic-iron', date: '2026-11-20'}, recent, recent], true);
  await expect(analyzed(view, 3)).toBeVisible();
  await expect(view.getByText(/^6 additional repetitions were left out/)).toBeVisible();
  await expectDistribution(view, [23, 51, 26]);
  const illustration = view.getByRole('img', {
    name: 'Front view of the upper body, core, and lower body training regions.', exact: true,
  });
  await expect(illustration).toBeVisible();
  for (const [region, color] of [
    ['upper', 'rgb(179, 122, 203)'], ['core', 'rgb(238, 239, 88)'], ['lower', 'rgb(129, 149, 186)'],
  ]) {
    await expect(illustration.locator(`path.balance-${region}`).first()).toHaveCSS('fill', color);
  }
  expect(await illustration.evaluate(svg => {
    const figure = svg.getBoundingClientRect();
    const chart = svg.parentElement.getBoundingClientRect();
    const rows = svg.nextElementSibling.getBoundingClientRect();
    return figure.height > figure.width && figure.left >= chart.left && figure.right <= rows.left;
  })).toBe(true);
  await page.emulateMedia({forcedColors: 'active'});
  for (const region of ['U', 'C', 'L']) {
    await expect(illustration.getByText(region, {exact: true})).toBeVisible();
  }
  await page.emulateMedia({forcedColors: 'none'});

  await period.selectOption('7');
  await expect(analyzed(view, 2)).toBeVisible();
  await expectDistribution(view, [19, 74, 7]);
  await expect(view.getByText('Core has the largest share of recorded exercise activity.')).toBeVisible();
  await period.selectOption('90');
  await expect(analyzed(view, 4)).toBeVisible();
  await expectDistribution(view, [22, 57, 21]);
  await period.selectOption('all');
  await expect(analyzed(view, 5)).toBeVisible();
  await expectDistribution(view, [23, 49, 28]);

  await view.getByText('How Muscle Balance is calculated', {exact: true}).click();
  await expect(view.getByText(/Additional repetitions lack an exercise label/)).toBeVisible();
  await expect(view.getByText(/mechanical workload require measurements outside this estimate/)).toBeVisible();
  expect(await view.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  for (const panel of ['Weekly Consistency', 'Workout Performance', 'Hall of Fame']) await openProgressPanel(page, panel);
  for (const name of ['Monthly overview', 'Weekly Consistency', 'Workout Performance', 'Hall of Fame']) {
    await expect(page.getByRole('region', {name, exact: true})).toBeVisible();
  }

  await page.reload();
  await openProgressPanel(page, 'Muscle Balance');
  await expect(period).toHaveValue('30');
  await expectDistribution(view, [23, 51, 26]);
  await expect(illustration).toBeVisible();
});

test('Muscle Balance follows guest and account visibility after Supabase session downloads', async ({page}) => {
  const cloud = await mockCloud(page);
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.goto('./manifest.webmanifest');
  const remote = await sessions(page, [
    {id: '00000000-0000-4000-8000-000000000081', workoutId: 'core-blast', date: '2026-11-23',
      owner: '11111111-1111-4111-8111-111111111111'},
    {id: '00000000-0000-4000-8000-000000000082', workoutId: 'saturday-morning-beef', date: '2026-11-24',
      owner: '22222222-2222-4222-8222-222222222222'},
  ], false);
  for (const record of remote) cloud.sessions.set(`${record.ownerId}:${record.id}`, {
    id: record.id, user_id: record.ownerId, workout_id: record.workoutId, workout_version: record.workoutVersion,
    workout_snapshot: record.workoutSnapshot, results: record.results, session_data: record,
  });
  await sessions(page, [{id: 'guest', workoutId: 'classic-iron', date: '2026-11-22'}], true);

  async function login(email) {
    await page.goto('./#account');
    await page.getByLabel('Email', {exact: true}).fill(email);
    await page.getByLabel('Password', {exact: true}).fill('fixture-password');
    await page.getByRole('button', {name: 'Log in', exact: true}).click();
    await expect(page.locator('.cloud-indicator')).toHaveText('Synced');
    await page.goto('./#progress');
    await openProgressPanel(page, 'Muscle Balance');
  }

  const view = balance(page);
  await login('alice@example.test');
  await expect(analyzed(view, 2)).toBeVisible();
  await expectDistribution(view, [23, 51, 26]);

  await page.goto('./#account');
  await page.getByRole('button', {name: 'Log out', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Log in', exact: true})).toBeVisible();
  await page.goto('./#progress');
  await openProgressPanel(page, 'Muscle Balance');
  await expect(analyzed(view, 1)).toBeVisible();
  await expectDistribution(view, [26, 34, 40]);

  await login('bob@example.test');
  await expect(analyzed(view, 2)).toBeVisible();
  await expectDistribution(view, [26, 29, 45]);
  expect(cloud.sessions.size).toBe(2);
});
