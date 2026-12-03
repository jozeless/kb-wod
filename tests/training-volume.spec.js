import { test, expect } from '@playwright/test';
import { openProgressPanel } from './helpers/progress-panels.js';
import { mockCloud } from './helpers/cloud.js';

test.use({timezoneId: 'Europe/Amsterdam'});
const date = '2026-11-30T12:00:00Z';
const weights = page => page.locator('details.hm-exercise-loads');
const load = (page, name) => weights(page).getByRole('combobox', {name: `${name} load`, exact: true});
const volume = page => page.getByRole('region', {name: 'Strength & Training Volume', exact: true});
const metric = (section, name) => section.getByText(name, {exact: true}).locator('xpath=following-sibling::dd');
const stored = page => page.evaluate(async () => (await import('./src/storage/session-store.js')).listSessions());

async function clock(page) {
  await page.clock.install({time: new Date(date)});
  await page.clock.pauseAt(new Date('2026-11-30T12:00:01Z'));
}

async function offlineReady(page, path) {
  await page.goto(path);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
}

async function editWeights(page) {
  await weights(page).getByText('Exercise weights (optional)').click();
  const toggle = weights(page).getByRole('checkbox', {name: 'Record exercise weights'});
  await expect(toggle).not.toBeChecked();
  await toggle.check();
}

async function completeRoundWorkout(page, seconds) {
  await page.getByRole('button', {name: 'Start Workout', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Workout Results'})).toHaveCount(0);
  await expect(weights(page)).toHaveCount(0);
  await page.clock.runFor(4000);
  await page.getByRole('button', {name: 'Ronda completa', exact: true}).click();
  await page.clock.fastForward(seconds * 1000);
  await expect(page.getByRole('heading', {name: 'Workout Results', exact: true})).toBeVisible();
}

async function saveWorkout(page) {
  await page.getByRole('button', {name: 'Save Workout', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Workout saved', exact: true})).toBeVisible();
}

async function seed(page, fixtures) {
  await page.evaluate(async fixtures => {
    const {findWorkout} = await import('./src/data/catalog.js');
    const {createRoundAmrapSession} = await import('./src/domain/round-amrap-results.js');
    const {completeSession} = await import('./src/storage/session-store.js');
    for (const {id, date, duration, workoutId = 'classic-iron', exerciseLoads} of fixtures) {
      const workout = structuredClone(findWorkout(workoutId, 1));
      if (duration) {
        workout.durationSeconds = duration;
        workout.phases[0].durationSeconds = duration;
        workout.phases[0].timer.durationSeconds = duration;
      }
      const startedAt = `${date}T12:00:00.000Z`;
      const activeDurationMs = workout.durationSeconds * 1000;
      const record = {
        ...createRoundAmrapSession(workout, null, id, startedAt), activeDurationMs,
        completedAt: new Date(Date.parse(startedAt) + activeDurationMs).toISOString(),
        results: {completedRounds: 1},
        ...(exerciseLoads ? {exerciseLoads} : {}),
      };
      await completeSession(record);
    }
  }, fixtures);
}

test('optional weights can be corrected and remembered offline after v48 without changing saved sessions', async ({page, context}) => {
  await page.addInitScript(() => { window.KB_SUPABASE_CONFIG = {url: '', publishableKey: ''}; });
  await clock(page);
  await page.goto('./manifest.webmanifest');
  await page.evaluate(async () => {
    const cache = await caches.open('kb2-static-v47');
    await cache.put(new URL('./', location.href), new Response('v47 fixture'));
  });
  await offlineReady(page, './#workout/classic-iron/1');
  expect(await page.evaluate(() => caches.keys())).toContain('kb2-static-v48');
  expect(await page.evaluate(() => caches.keys())).not.toContain('kb2-static-v47');
  await context.setOffline(true);
  await page.reload();

  await editWeights(page);
  await expect(load(page, 'KB Swing')).toHaveValue('unknown');
  await expect(load(page, 'KB Swing').locator('option')).toHaveText([
    'Unrecorded', 'Bodyweight', '4 kg', '6 kg', '8 kg', '10 kg', '12 kg', '14 kg', '16 kg', '20 kg', '24 kg', 'Custom kg',
  ]);
  await load(page, 'KB Swing').selectOption('8');
  await weights(page).getByRole('combobox', {name: 'KB Swing kettlebells per repetition'}).selectOption('2');
  await weights(page).getByRole('combobox', {name: 'KB Swing second kettlebell', exact: true}).selectOption('custom');
  const custom = weights(page).getByRole('spinbutton', {name: 'KB Swing second kettlebell custom kg'});
  await custom.fill('7.5');
  await expect(weights(page).getByText('15.5 kg total per repetition')).toBeVisible();
  await load(page, 'KB Hollow-Ups').selectOption('bodyweight');
  expect(await weights(page).evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await stored(page)).toEqual([]);
  await completeRoundWorkout(page, 1200);
  await expect(load(page, 'KB Swing')).toHaveValue('8');
  await load(page, 'KB Swing').selectOption('10');
  await custom.fill('0');
  await page.getByRole('button', {name: 'Save Workout', exact: true}).click();
  await expect(custom).toBeFocused();
  expect(await stored(page)).toEqual([]);
  await custom.fill('7.5');
  await page.getByRole('spinbutton', {name: 'Additional repetitions'}).fill('6');
  await saveWorkout(page);
  const [first] = await stored(page);
  expect(first.exerciseLoads).toEqual([
    {exerciseId: 'swing', kind: 'kettlebell', bellsKg: [10, 7.5]},
    {exerciseId: 'hollow-ups', kind: 'bodyweight'},
  ]);
  await page.getByRole('button', {name: 'View saved session'}).click();
  const history = page.getByRole('region', {name: 'Exercise weights', exact: true});
  await expect(history.getByText('10 kg + 7.5 kg · 17.5 kg total')).toBeVisible();
  await expect(history.getByText('Bodyweight', {exact: true})).toBeVisible();
  await expect(history.getByText('Unrecorded', {exact: true})).toHaveCount(5);
  await page.goto('./#progress');
  await openProgressPanel(page, 'Strength & Training Volume');
  await expect(metric(volume(page), 'Recorded external-load volume')).toHaveText('175 kg·reps');
  await expect(metric(volume(page), 'Total known repetitions')).toHaveText('70');
  await expect(metric(volume(page), 'Weight-data coverage')).toHaveText('28.57%');
  await expect(volume(page).getByText(/^6 additional repetitions omitted/)).toBeVisible();

  await page.goto('./#workout/classic-iron/1');
  await editWeights(page);
  await expect(load(page, 'KB Swing')).toHaveValue('10');
  await expect(custom).toHaveValue('7.5');
  await load(page, 'KB Swing').selectOption('12');
  await completeRoundWorkout(page, 1200);
  await saveWorkout(page);
  const after = await stored(page);
  expect(after.find(record => record.id === first.id)).toEqual(first);
  expect(after.find(record => record.id !== first.id).exerciseLoads[0].bellsKg).toEqual([12, 7.5]);

  await page.goto('./#workout/classic-iron/1');
  await completeRoundWorkout(page, 1200);
  await saveWorkout(page);
  expect((await stored(page))[0]).not.toHaveProperty('exerciseLoads');
});

test('volume charts show missing weeks, confirmed zero, period coverage, and comparable exercise configurations', async ({page}) => {
  await page.addInitScript(() => { window.KB_SUPABASE_CONFIG = {url: '', publishableKey: ''}; });
  await page.clock.setFixedTime(new Date(date));
  await page.goto('./#progress');
  await openProgressPanel(page, 'Strength & Training Volume');
  const view = volume(page);
  await expect(view.getByText('No compatible saved workouts in this period.')).toBeVisible();
  await expect(metric(view, 'Recorded external-load volume')).toHaveText('Not recorded');
  const single = kg => [{exerciseId: 'swing', kind: 'kettlebell', bellsKg: [kg]}];
  const bodyweight = [{exerciseId: 'swing', kind: 'bodyweight'}];
  await seed(page, [
    {id: 'older', date: '2026-09-01', workoutId: 'core-blast', duration: 300},
    {id: 'legacy', date: '2026-11-11', workoutId: 'core-blast', duration: 300},
    {id: 'first', date: '2026-11-20', exerciseLoads: single(8)},
    {id: 'zero', date: '2026-11-23', exerciseLoads: bodyweight},
    {id: 'zero-later', date: '2026-11-29', exerciseLoads: bodyweight},
    {id: 'latest', date: '2026-11-30', exerciseLoads: single(12)},
    {id: 'double', date: '2026-11-30', exerciseLoads: [{exerciseId: 'swing', kind: 'kettlebell', bellsKg: [6, 8]}]},
  ]);
  await expect(metric(view, 'Recorded external-load volume')).toHaveText('340 kg·reps');
  await expect(metric(view, 'Total known repetitions')).toHaveText('400');
  await expect(metric(view, 'Sessions with confirmed weight data')).toHaveText('5');
  await expect(metric(view, 'Weight-data coverage')).toHaveText('12.5%');
  await expect(view.getByRole('img', {name: /Recorded training volume by week starting Monday/})).toBeVisible();
  const weekly = view.getByRole('figure', {name: /Only weeks with confirmed load data/});
  await weekly.getByText('View chart data', {exact: true}).click();
  await expect(weekly.getByRole('table').locator('tbody td')).toHaveText(['Not recorded', '80 kg·reps', '0 kg·reps', '260 kg·reps · Latest plotted result']);

  const period = view.getByRole('combobox', {name: 'Training Volume period'});
  await period.selectOption('90');
  await expect(metric(view, 'Total known repetitions')).toHaveText('400');
  await period.selectOption('all');
  await expect(metric(view, 'Total known repetitions')).toHaveText('450');

  await view.getByText('Exercise load progression', {exact: true}).click();
  await expect(view.getByRole('combobox', {name: 'Exercise', exact: true})).toBeVisible();
  await expect(metric(view, 'First confirmed weight')).toHaveText('8 kg');
  await expect(metric(view, 'Latest confirmed weight')).toHaveText('12 kg');
  await expect(metric(view, 'Highest confirmed weight')).toHaveText('12 kg');
  await expect(metric(view, 'Load change')).toHaveText('+50%');
  await expect(metric(view, 'Comparable recorded sessions')).toHaveText('2');
  await expect(view.getByRole('img', {name: /Confirmed exercise load by session date/})).toBeVisible();
  const equipment = view.getByRole('combobox', {name: 'Equipment'});
  await equipment.selectOption('2');
  await expect(metric(view, 'Latest confirmed weight')).toHaveText('14 kg');
  await expect(metric(view, 'Load change')).toHaveText('Unavailable from one session');
  await equipment.selectOption('bodyweight');
  await expect(metric(view, 'Latest confirmed weight')).toHaveText('0 kg');
  await expect(metric(view, 'Load change')).toHaveText('Unavailable from a zero baseline');
  const selector = view.getByRole('combobox', {name: 'Exercise', exact: true});
  await selector.selectOption({label: 'KB Thrusters · Classic Iron'});
  await expect(view.getByText('No confirmed loads for this exercise and equipment in the selected period.')).toBeVisible();
  for (const panel of ['Weekly Consistency', 'Workout Performance', 'Hall of Fame', 'Muscle Balance']) await openProgressPanel(page, panel);
  for (const name of ['Monthly overview', 'Weekly Consistency', 'Workout Performance', 'Hall of Fame', 'Muscle Balance']) {
    await expect(page.getByRole('region', {name, exact: true})).toBeVisible();
  }
  expect(await view.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('offline weight metadata synchronizes and downloads intact while account preferences stay local', async ({page, context, browser, baseURL}) => {
  const cloud = await mockCloud(page);
  await clock(page);
  async function login(target, email) {
    await target.goto('./#account');
    await target.getByLabel('Email', {exact: true}).fill(email);
    await target.getByLabel('Password', {exact: true}).fill('fixture-password');
    await target.getByRole('button', {name: 'Log in', exact: true}).click();
    await expect(target.locator('.cloud-indicator')).toHaveText('Synced');
  }
  await login(page, 'alice@example.test');
  await offlineReady(page, './#workout/iron-twist/1');
  await context.setOffline(true);
  await editWeights(page);
  await expect(page.getByText('Prescribed kettlebell: 8 kg')).toBeVisible();
  await expect(load(page, 'Rotational Thruster')).toHaveValue('unknown');
  await load(page, 'Rotational Thruster').selectOption('6');
  await completeRoundWorkout(page, 300);
  await saveWorkout(page);
  const [saved] = await stored(page);
  expect(saved.exerciseLoads).toEqual([{exerciseId: 'rotational-thruster', kind: 'kettlebell', bellsKg: [6]}]);
  expect(cloud.sessions.size).toBe(0);
  await context.setOffline(false);
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(() => cloud.sessions.size).toBe(1);
  const [remote] = cloud.sessions.values();
  expect(remote.session_data.exerciseLoads).toEqual(saved.exerciseLoads);
  expect(remote.results).toEqual(saved.results);

  await page.goto('./#account');
  await page.getByRole('button', {name: 'Log out', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Log in', exact: true})).toBeVisible();
  await page.goto('./#workout/iron-twist/1');
  await editWeights(page);
  await expect(load(page, 'Rotational Thruster')).toHaveValue('unknown');
  await login(page, 'bob@example.test');
  await page.goto('./#workout/iron-twist/1');
  await editWeights(page);
  await expect(load(page, 'Rotational Thruster')).toHaveValue('unknown');
  await page.goto('./#progress');
  await openProgressPanel(page, 'Strength & Training Volume');
  await expect(metric(volume(page), 'Recorded external-load volume')).toHaveText('Not recorded');

  const otherContext = await browser.newContext({baseURL});
  try {
    const other = await otherContext.newPage();
    await mockCloud(other, cloud);
    await other.clock.setFixedTime(new Date(date));
    await login(other, 'alice@example.test');
    const [downloaded] = await stored(other);
    expect(downloaded.exerciseLoads).toEqual(saved.exerciseLoads);
    await other.goto('./#progress');
    await openProgressPanel(other, 'Strength & Training Volume');
    await expect(metric(volume(other), 'Recorded external-load volume')).toHaveText('60 kg·reps');
    await other.goto('./#workout/iron-twist/1');
    await editWeights(other);
    await expect(load(other, 'Rotational Thruster')).toHaveValue('unknown');
  } finally { await otherContext.close(); }
});
