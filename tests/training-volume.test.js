import test from 'node:test';
import assert from 'node:assert/strict';
import { findWorkout } from '../src/data/catalog.js';
import { exerciseLoadKey, externalLoadKg, isExerciseLoad, kettlebellPresets, parseKettlebellKg, recordedExerciseLoads } from '../src/domain/exercise-loads.js';
import { createRoundAmrapSession } from '../src/domain/round-amrap-results.js';
import { workoutRepetitionSessions } from '../src/domain/session-repetitions.js';
import { exerciseLoadOptions, summarizeExerciseLoads, summarizeTrainingVolume, trainingVolumeSessions } from '../src/domain/training-volume.js';
import { readWeightPreferences, rememberWeightPreferences, weightPreferencesKey } from '../src/storage/weight-preferences.js';

const now = new Date(2026, 10, 30, 12);
const iron = findWorkout('classic-iron', 1);
const single = (exerciseId, weight) => ({exerciseId, kind: 'kettlebell', bellsKg: [weight]});
const pair = (exerciseId, first, second) => ({exerciseId, kind: 'kettlebell', bellsKg: [first, second]});
const bodyweight = exerciseId => ({exerciseId, kind: 'bodyweight'});

function record(id, day, {workoutId = iron.id, rounds = 1, partialReps, loads, historicalDuration, ...overrides} = {}) {
  const workout = structuredClone(findWorkout(workoutId, 1));
  if (historicalDuration) {
    workout.durationSeconds = historicalDuration;
    workout.phases[0].durationSeconds = historicalDuration;
    workout.phases[0].timer.durationSeconds = historicalDuration;
  }
  const date = new Date(`${day}T12:00:00`);
  return {
    ...createRoundAmrapSession(workout, null, id, date.toISOString()), status: 'completed',
    completedAt: new Date(+date + workout.durationSeconds * 1000).toISOString(),
    activeDurationMs: workout.durationSeconds * 1000,
    results: {completedRounds: rounds, ...(partialReps === undefined ? {} : {partialReps})},
    ...(loads ? {exerciseLoads: loads} : {}), ...overrides,
  };
}
const analyze = (records, days = null) => summarizeTrainingVolume(
  trainingVolumeSessions(workoutRepetitionSessions(records, row => !row.ownerId)), days, now);

test('validates explicit bodyweight and individual bells while retaining unknown and duplicate loads as unrecorded', () => {
  assert.deepEqual(kettlebellPresets, [4, 6, 8, 10, 12, 14, 16, 20, 24]);
  assert.equal(parseKettlebellKg('7.25'), 7.25);
  for (const value of ['', '0', '-1', 'Infinity', '1e2', 8, null]) assert.throws(() => parseKettlebellKg(value));
  assert.equal(externalLoadKg(single('swing', 8)), 8);
  assert.equal(externalLoadKg(pair('swing', 6, 8)), 14);
  assert.equal(externalLoadKg(bodyweight('swing')), 0);
  assert.equal(isExerciseLoad({kind: 'bodyweight', bellsKg: []}), false);
  assert.equal(isExerciseLoad({kind: 'kettlebell', bellsKg: [0]}), false);
  const loads = recordedExerciseLoads(iron, [single('swing', 8), single('swing', 6), bodyweight('hollow-ups'), single('unknown', 4)]);
  assert.equal(loads.has('swing'), false);
  assert.equal(loads.get('hollow-ups').kind, 'bodyweight');
  assert.equal(loads.has('unknown'), false);
});

test('remembers scoped confirmed preferences without mutating existing session metadata', () => {
  const values = new Map();
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
  const first = record('snapshot', '2026-11-30', {loads: [single('swing', 8)]});
  rememberWeightPreferences(storage, null, iron, first.exerciseLoads);
  rememberWeightPreferences(storage, 'alice', iron, [pair('swing', 12, 14)]);
  assert.deepEqual(readWeightPreferences(storage, 'alice', iron), [pair('swing', 12, 14)]);
  assert.deepEqual(readWeightPreferences(storage, 'bob', iron), []);
  assert.deepEqual(readWeightPreferences(storage, null, iron), [single('swing', 8)]);
  assert.notEqual(weightPreferencesKey(null), weightPreferencesKey('guest'));
  rememberWeightPreferences(storage, null, iron, [single('swing', 6)]);
  assert.deepEqual(first.exerciseLoads, [single('swing', 8)]);
  assert.equal(analyze([first]).volume, 80);
});

test('volume counts prescribed reps once, leaves partial reps out, and includes missing weights only in known reps', () => {
  const tracked = record('tracked', '2026-11-30', {rounds: 2, partialReps: 9, loads: [
    single('swing', 8), pair('single-arm-bent-over-row', 6, 10), bodyweight('hollow-ups'),
  ]});
  const historical = record('old', '2026-11-14', {workoutId: 'core-blast', historicalDuration: 300});
  const other = record('owned', '2026-11-30', {loads: [single('swing', 16)], ownerId: 'someone'});
  const unfinished = record('unfinished', '2026-11-30', {status: 'in-progress'});
  const totals = analyze([tracked, structuredClone(tracked), historical, other, unfinished]);
  assert.equal(totals.knownReps, 190);
  assert.equal(totals.confirmedReps, 60);
  assert.equal(totals.coverage, 60 / 190 * 100);
  assert.equal(totals.unattributedReps, 9);
  assert.equal(totals.volume, 480);
  assert.equal(totals.confirmedSessions, 1);
  assert.equal(totals.analyzedSessions, 2);
});

test('Monday weeks and local-date filters distinguish missing volume and confirmed zero', () => {
  const records = [
    record('past', '2026-09-01'),
    record('outside', '2026-10-31', {loads: [single('swing', 20)]}),
    record('boundary', '2026-11-01', {loads: [single('swing', 4)]}),
    record('sunday', '2026-11-29', {loads: [bodyweight('swing')]}),
    record('monday', '2026-11-30', {loads: [single('swing', 6)]}),
    record('unknown', '2026-11-15'),
    record('future', '2026-12-01', {loads: [single('swing', 24)]}),
  ];
  const summary = analyze(records, 30);
  assert.equal(summary.volume, 100);
  assert.deepEqual(summary.weeks.map(week => [week.day, week.volume]), [
    ['2026-10-26', 40], ['2026-11-09', null], ['2026-11-23', 0], ['2026-11-30', 60],
  ]);
  assert.equal(analyze(records, 90).analyzedSessions, 5);
  assert.equal(analyze(records, null).analyzedSessions, 6);
  assert.equal(analyze([records[3]]).volume, 0);
  assert.equal(analyze([records[5]]).volume, null);
  assert.equal(analyze([]).coverage, null);
});

test('exercise progression uses chronological compatible configurations and reports unavailable zero baselines', () => {
  const records = [
    record('recent', '2026-11-30', {loads: [single('swing', 12)]}),
    record('double', '2026-11-24', {loads: [pair('swing', 16, 16)]}),
    record('body-a', '2026-11-24', {loads: [bodyweight('swing')]}),
    record('body-b', '2026-11-25', {loads: [bodyweight('swing')]}),
    record('first', '2026-11-22', {loads: [single('swing', 8)]}),
    record('highest', '2026-11-26', {loads: [single('swing', 14)]}),
  ];
  const incompatible = record('bad', '2026-11-26', {loads: [single('swing', 24)]});
  incompatible.workoutSnapshot.exercises[0].target = {min: 15, max: 15, unit: 'repetitions'};
  const summary = analyze([...records, incompatible]);
  assert.equal(summary.excludedSessions, 1);
  const key = exerciseLoadKey(iron.exercises[0]);
  assert.ok(exerciseLoadOptions().some(option => option.key === key && option.workouts.includes('Iron Arms')));
  const progression = summarizeExerciseLoads(summary.sessions, key, '1');
  assert.deepEqual(progression.points.map(point => point.totalKg), [8, 14, 12]);
  assert.deepEqual([progression.first, progression.latest, progression.highest, progression.change], [8, 12, 14, 50]);
  assert.equal(summarizeExerciseLoads(summary.sessions, key, '2').change, null);
  const body = summarizeExerciseLoads(summary.sessions, key, 'bodyweight');
  assert.equal(body.points.length, 2);
  assert.equal(body.first, 0);
  assert.equal(body.change, null);
});
