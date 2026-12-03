import { test, expect } from '@playwright/test';
import { openProgressPanel } from './helpers/progress-panels.js';
import { mockCloud } from './helpers/cloud.js';

test.use({timezoneId: 'Europe/Amsterdam'});

const hall = page => page.getByRole('region', {name: 'Hall of Fame', exact: true});
const metric = (section, name) => section.getByText(name, {exact: true}).locator('xpath=following-sibling::dd');
const workout = (section, name) => section.getByRole('region', {name: `${name} workout records`, exact: true});

async function sessions(page, fixtures, storeLocally) {
  return page.evaluate(async ({fixtures, storeLocally}) => {
    const {findWorkout} = await import('./src/data/catalog.js');
    const {createRoundAmrapSession} = await import('./src/domain/round-amrap-results.js');
    const {completeSession} = await import('./src/storage/session-store.js');
    const records = [];
    for (const [id, workoutId, durationSeconds, day, rounds, times, options = {}] of fixtures) {
      const definition = {...findWorkout(workoutId, 1), durationSeconds};
      const startedAt = `${day}T12:00:00.000Z`;
      const durationMs = durationSeconds * 1000;
      const record = {
        ...createRoundAmrapSession(definition, null, id, startedAt), status: 'completed',
        ownerId: options.ownerId ?? null, activeDurationMs: options.missingDuration ? null : durationMs,
        completedAt: new Date(Date.parse(startedAt) + durationMs).toISOString(),
        results: {completedRounds: rounds, ...(times === null ? {} : {roundTimesMs: times})},
      };
      records.push(storeLocally ? await completeSession(record) : record);
    }
    return records;
  }, {fixtures, storeLocally});
}

test('shows lifetime history, separated workout records, and live medals offline after v49 activation', async ({page, context}) => {
  await page.addInitScript(() => { window.KB_SUPABASE_CONFIG = {url: '', publishableKey: ''}; });
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async () => {
    const cache = await caches.open('kb2-static-v47');
    await cache.put(new URL('./', location.href), new Response('v47 fixture'));
  });
  await page.goto('./#progress');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  expect(await page.evaluate(() => caches.keys())).toContain('kb2-static-v49');
  expect(await page.evaluate(() => caches.keys())).not.toContain('kb2-static-v47');
  await context.setOffline(true);
  await page.reload();

  await openProgressPanel(page, 'Hall of Fame');
  const view = hall(page);
  const medals = view.getByRole('list', {name: 'Workout count achievements'});
  await expect(medals.getByRole('listitem', {name: / · Locked · /})).toHaveCount(8);
  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('0');
  await expect(metric(view, 'Total recorded training time')).toHaveText('Not recorded');
  await expect(metric(view, 'Most active calendar week')).toHaveText('No recorded weeks');
  await expect(workout(view, 'Iron Twist').getByText('No recorded sessions.')).toBeVisible();
  await expect(view.getByText(/Next achievement · First Blood · 1 workout remaining/)).toBeVisible();

  await page.evaluate(() => localStorage.setItem('kb2.weekly-goal.v1:guest',
    JSON.stringify([{effectiveWeek: '2026-11-16', goal: 3}])));
  const zero = ['zero', 'iron-arms', 1200, '2026-11-18', 0, []];
  await sessions(page, [
    ['highest', 'core-blast', 600, '2026-11-09', 8, null],
    ['fastest', 'core-blast', 600, '2026-11-10', 2, [62000, 59000]],
    ['five-min', 'core-blast', 300, '2026-11-11', 3, [33000, 31000, 30000]],
    ['a', 'classic-iron', 1200, '2026-11-12', 3, null],
    ['b', 'classic-iron', 1200, '2026-11-16', 1, [82000]],
    ['c', 'classic-iron', 1200, '2026-11-17', 1, [80000]],
    ['d', 'classic-iron', 1200, '2026-11-17', 1, [76000]],
    ['missing', 'classic-iron', 1200, '2026-11-18', 1, null, {missingDuration: true}],
    zero, zero,
    ['remove', 'classic-iron', 1200, '2026-11-18', 1, [74000]],
  ], true);

  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('10');
  await expect(metric(view, 'Total recorded training time')).toHaveText('2 h 25 min');
  await expect(metric(view, 'Longest weekly goal streak')).toHaveText('2 weeks');
  await expect(metric(view, 'Most active calendar week')).toHaveText('4 days · Week of Nov 9, 2026');
  await expect(view.getByText('Training time is recorded for 9 of 10 workouts.')).toBeVisible();
  await expect(medals.getByRole('listitem', {name: / · Unlocked · /})).toHaveCount(2);
  await expect(medals.getByRole('listitem', {name: 'Iron Rookie · Unlocked · 10 saved workouts required'})).toBeVisible();
  await expect(view.getByText(/Next achievement · Metal Warrior · 15 workouts remaining/)).toBeVisible();

  const core = workout(view, 'Core Blast');
  const current = core.getByRole('region', {name: '10-minute sessions', exact: true});
  const older = core.getByRole('region', {name: '5-minute sessions', exact: true});
  await expect(metric(current, 'Highest completed rounds')).toHaveText('8');
  await expect(metric(current, 'Rounds record date')).toHaveText('11/9/2026');
  await expect(metric(current, 'Fastest recorded round')).toHaveText('00:59');
  await expect(metric(current, 'Fastest round date')).toHaveText('11/10/2026');
  await expect(metric(current, 'Round number')).toHaveText('2');
  await expect(metric(older, 'Highest completed rounds')).toHaveText('3');
  await expect(metric(older, 'Fastest recorded round')).toHaveText('00:30');
  await expect(metric(workout(view, 'Iron Arms'), 'Highest completed rounds')).toHaveText('0');
  await expect(workout(view, 'Iron Arms').getByText('Round times not recorded')).toBeVisible();
  expect(await view.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

  await view.getByText('Workout Records', {exact: true}).click();
  await expect(core).toBeHidden();
  await view.getByText('Workout Records', {exact: true}).click();
  await expect(core).toBeVisible();
  for (const panel of ['Weekly Consistency', 'Monthly Training Calendar', 'Workout Performance']) await openProgressPanel(page, panel);
  for (const name of ['Monthly overview', 'Weekly Consistency', 'Monthly Training Calendar', 'Workout Performance']) {
    await expect(page.getByRole('region', {name, exact: true})).toBeVisible();
  }

  // Simulate corrected data arriving from storage, without exposing edit/delete actions in the app.
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('kb2.training.sessions', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('sessions', 'readwrite');
        const store = transaction.objectStore('sessions');
        store.delete('remove');
        const highest = store.get('highest');
        highest.onsuccess = () => store.put({...highest.result, results: {completedRounds: 1}});
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => { db.close(); reject(transaction.error); };
      };
    });
    dispatchEvent(new Event('kb-session-change'));
  });
  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('9');
  await expect(medals.getByRole('listitem', {name: 'Iron Rookie · Locked · 10 saved workouts required'})).toBeVisible();
  await expect(view.getByText(/Next achievement · Iron Rookie · 1 workout remaining/)).toBeVisible();
  await expect(metric(current, 'Highest completed rounds')).toHaveText('2');
});

test('Hall of Fame follows guest and account visibility after Supabase session downloads', async ({page}) => {
  const cloud = await mockCloud(page);
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.goto('./manifest.webmanifest');
  const owners = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const remote = await sessions(page, [
    ['00000000-0000-4000-8000-000000000071', 'classic-iron', 1200, '2026-11-16', 2, [80000, 75000], {ownerId: owners[0]}],
    ['00000000-0000-4000-8000-000000000072', 'classic-iron', 1200, '2026-11-23', 4, [60000, 60000, 60000, 60000], {ownerId: owners[1]}],
  ], false);
  for (const record of remote) cloud.sessions.set(`${record.ownerId}:${record.id}`, {
    id: record.id, user_id: record.ownerId, workout_id: record.workoutId, workout_version: record.workoutVersion,
    workout_snapshot: record.workoutSnapshot, results: record.results, session_data: record,
  });
  await sessions(page, [['guest', 'classic-iron', 1200, '2026-10-12', 1, [90000]]], true);

  async function login(email) {
    await page.goto('./#account');
    await page.getByLabel('Email', {exact: true}).fill(email);
    await page.getByLabel('Password', {exact: true}).fill('fixture-password');
    await page.getByRole('button', {name: 'Log in', exact: true}).click();
    await expect(page.locator('.cloud-indicator')).toHaveText('Synced');
    await page.goto('./#progress');
    await openProgressPanel(page, 'Hall of Fame');
  }

  const view = hall(page);
  const classic = workout(view, 'Classic Iron');
  await login('alice@example.test');
  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('2');
  await expect(metric(classic, 'Highest completed rounds')).toHaveText('2');
  await expect(metric(classic, 'Fastest recorded round')).toHaveText('01:15');

  await page.goto('./#account');
  await page.getByRole('button', {name: 'Log out', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Log in', exact: true})).toBeVisible();
  await page.goto('./#progress');
  await openProgressPanel(page, 'Hall of Fame');
  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('1');
  await expect(metric(classic, 'Fastest recorded round')).toHaveText('01:30');

  await login('bob@example.test');
  await expect(metric(view, 'Lifetime completed workouts')).toHaveText('2');
  await expect(metric(classic, 'Highest completed rounds')).toHaveText('4');
  await expect(metric(classic, 'Fastest recorded round')).toHaveText('01:00');
  expect(cloud.sessions.size).toBe(2);
});
