import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findWorkout, libraryWorkouts } from '../src/data/catalog.js';
import { exerciseMuscleShares } from '../src/data/muscle-classification.js';
import { muscleBalanceSessions, summarizeMuscleBalance } from '../src/domain/muscle-balance.js';
import { workoutRepetitionSessions } from '../src/domain/session-repetitions.js';
import { createRoundAmrapSession } from '../src/domain/round-amrap-results.js';

const now = new Date(2026, 10, 30, 12);
const canRead = record => !record.ownerId;

function saved(id, workoutId, days, rounds, {duration, partialReps, ...overrides} = {}) {
  const workout = structuredClone(findWorkout(workoutId, 1));
  workout.durationSeconds = duration ?? workout.durationSeconds;
  workout.phases[0].durationSeconds = workout.durationSeconds;
  workout.phases[0].timer.durationSeconds = workout.durationSeconds;
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  const activeDurationMs = workout.durationSeconds * 1000;
  return {
    ...createRoundAmrapSession(workout, null, id, date.toISOString()), status: 'completed',
    completedAt: new Date(+date + activeDurationMs).toISOString(), activeDurationMs,
    results: {completedRounds: rounds, ...(partialReps === undefined ? {} : {partialReps})}, ...overrides,
  };
}

function summarize(records, days = 30) {
  return summarizeMuscleBalance(muscleBalanceSessions(workoutRepetitionSessions(records, canRead)), days, now);
}

test('all released exercises have exactly three normalized, documented shares and unknown IDs have none', () => {
  const documentation = fs.readFileSync(new URL('../docs/MUSCLE_BALANCE.md', import.meta.url), 'utf8');
  const exercises = new Set(libraryWorkouts.flatMap(workout => workout.exercises.map(exercise => exercise.id)));
  assert.equal(exercises.size, 26);
  for (const id of exercises) {
    const shares = exerciseMuscleShares(id);
    assert.equal(shares?.length, 3, id);
    assert.ok(shares.every(share => share >= 0 && share <= 1), id);
    assert.ok(Math.abs(shares.reduce((sum, share) => sum + share, 0) - 1) < 1e-12, id);
    const row = documentation.split('\n').find(line => line.includes(`| \`${id}\` |`));
    assert.ok(row?.endsWith(`| ${shares.map(share => share.toFixed(2)).join(' | ')} |`), id);
  }
  assert.ok(exerciseMuscleShares('rotational-thruster').every(share => share > 0));
  assert.equal(exerciseMuscleShares('unclassified-movement'), undefined);
});

test('complete rounds use prescribed totals once for compound and unilateral reps, with extra reps excluded', () => {
  const record = saved('arms', 'iron-arms', 1, 2, {partialReps: 17});
  const original = structuredClone(record);
  const summary = summarize([record, structuredClone(record)]);
  assert.deepEqual(summary.distribution.map(({activity}) => activity), [47, 38.5, 64.5]);
  assert.deepEqual(summary.distribution.map(({percentage}) => percentage), [31, 26, 43]);
  assert.equal(summary.analyzedSessions, 1);
  assert.equal(summary.unattributedReps, 17);
  assert.match(summary.insight, /^Lower body has the largest share/);
  assert.deepEqual(record, original);

  const zeroRounds = summarize([saved('zero', 'iron-arms', 1, 0, {partialReps: 12})]);
  assert.equal(zeroRounds.analyzedSessions, 1);
  assert.equal(zeroRounds.unattributedReps, 12);
  assert.equal(zeroRounds.distribution, null);
});

test('compatible five- and ten-minute snapshots give equal activity per round across both upgraded workouts', () => {
  for (const workoutId of ['core-blast', 'saturday-morning-beef']) {
    const current = saved('now', workoutId, 1, 1);
    const historical = saved('then', workoutId, 8, 1, {duration: 300, activeDurationMs: null});
    delete historical.workoutSnapshot.historicalDurations;
    const rows = muscleBalanceSessions(workoutRepetitionSessions([current, historical], canRead));
    assert.deepEqual(rows[0].estimate.activity, rows[1].estimate.activity);
    assert.equal(summarize([current, historical]).analyzedSessions, 2);
  }
  assert.deepEqual(summarize([saved('classic', 'classic-iron', 2, 1)]).distribution.map(d => d.percentage), [26, 34, 40]);
  assert.deepEqual(summarize([saved('twist', 'iron-twist', 2, 1)]).distribution.map(d => d.percentage), [26, 29, 45]);
});

test('local date ranges include the boundary day, exclude future dates, and deduplicate synced IDs', () => {
  const records = [-1, 0, 6, 7, 29, 30, 89, 90].map(days => saved(String(days), 'core-blast', days, 1));
  records.push(structuredClone(records[2]), saved('foreign', 'core-blast', 1, 20, {ownerId: 'someone'}),
    saved('draft', 'core-blast', 1, 20, {status: 'in-progress'}));
  assert.equal(summarize(records, 7).analyzedSessions, 2);
  assert.equal(summarize(records, 30).analyzedSessions, 4);
  assert.equal(summarize(records, 90).analyzedSessions, 6);
  assert.equal(summarize(records, null).analyzedSessions, 7);
  assert.equal(summarize(records, 7).distribution[1].percentage, 74);
});

test('reports invalid and incompatible results, prescriptions, schemas, and exercise IDs without substituting data', () => {
  const unknown = saved('unknown', 'core-blast', 1, 5);
  unknown.workoutSnapshot.exercises[0].id = 'unclassified-exercise';
  unknown.workoutSnapshot.phases[0].exerciseIds[0] = 'unclassified-exercise';
  const amended = saved('changed-reps', 'core-blast', 1, 5);
  amended.workoutSnapshot.exercises[0].target.max = 50;
  const schema = saved('wrong-schema', 'core-blast', 1, 5);
  schema.workoutSnapshot.execution.schema = 'unsupported-round-structure';
  const former = saved('former-version', 'classic-iron', 1, 5);
  former.workoutVersion = former.workoutSnapshot.version = 0;
  const incomplete = saved('short-session', 'core-blast', 1, 3, {activeDurationMs: 30000});
  const invalidTime = saved('invalid-time', 'core-blast', 1, 4, {completedAt: '2026-02-30T12:00:00Z'});
  const invalidResult = saved('invalid-result', 'core-blast', 1, -4);
  const unplaced = saved('invalid-start', 'core-blast', 1, 2, {startedAt: '2026-02-30T12:00:00Z'});
  const summary = summarize([unknown, amended, schema, former, incomplete, invalidTime, invalidResult, unplaced]);
  assert.equal(summary.selectedSessions, 7);
  assert.equal(summary.excludedSessions, 7);
  assert.equal(summary.analyzedSessions, 0);
  assert.equal(summary.distribution, null);
  assert.equal(summary.insight, null);
  assert.equal(summarize([]).selectedSessions, 0);
  assert.equal(summarize([saved('old', 'core-blast', 8, 1)], 7).selectedSessions, 0);
});

test('rounding always allocates 100 points and near-tie insights follow stable descriptive rules', () => {
  function distribution(activity) {
    return summarizeMuscleBalance([{day: '2026-11-29', estimate: {activity, unattributedReps: 0}}], null, now);
  }
  const equal = distribution([1, 1, 1]);
  assert.deepEqual(equal.distribution.map(d => d.percentage), [34, 33, 33]);
  assert.match(equal.insight, /similar across all three regions/);
  const smaller = distribution([45, 42, 13]);
  assert.match(smaller.insight, /^Lower body has the smallest share/);
  const largest = distribution([1, 7, 0]);
  assert.equal(largest.distribution.reduce((sum, d) => sum + d.percentage, 0), 100);
  assert.match(largest.insight, /^Core has the largest share/);
});
