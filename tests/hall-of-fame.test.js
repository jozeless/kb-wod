import test from 'node:test';
import assert from 'node:assert/strict';
import { findWorkout } from '../src/data/catalog.js';
import { analyzeHallOfFame } from '../src/domain/hall-of-fame.js';
import { completedSessions } from '../src/domain/progress-analytics.js';
import { createRoundAmrapSession } from '../src/domain/round-amrap-results.js';
import { analyzeWeeklyConsistency } from '../src/domain/weekly-consistency.js';
import { workoutPerformanceSessions } from '../src/domain/workout-performance.js';

const now = new Date(2026, 10, 30, 12);

function saved(id, day, {workoutId = 'classic-iron', durationSeconds, completedRounds = 1, times, ...overrides} = {}) {
  const workout = findWorkout(workoutId, 1);
  const duration = durationSeconds ?? workout.durationSeconds;
  const started = new Date(`${day}T12:00:00`);
  return {
    ...createRoundAmrapSession({...workout, durationSeconds: duration}, null, id, started.toISOString()),
    status: 'completed', completedAt: new Date(+started + duration * 1000).toISOString(),
    activeDurationMs: duration * 1000,
    results: {completedRounds, ...(times === undefined ? {} : {roundTimesMs: times})},
    ...overrides,
  };
}

function analyze(records, history = []) {
  const canRead = record => !record.ownerId;
  const weekly = analyzeWeeklyConsistency(completedSessions(records, canRead), history, now);
  return analyzeHallOfFame(weekly, workoutPerformanceSessions(records, canRead), now);
}

test('lifetime activity deduplicates IDs and days, uses recorded durations, and reuses the device goal streak', () => {
  const records = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12',
    '2026-11-16', '2026-11-17', '2026-11-18'].map(day => saved(day, day));
  records.push(saved('missing', '2026-11-16', {activeDurationMs: null}), structuredClone(records[0]),
    saved('draft', '2026-11-20', {status: 'draft'}), saved('foreign', '2026-11-20', {ownerId: 'other'}),
    saved('wrong-date', '2026-11-20', {startedAt: '2026-02-30T12:00:00Z'}),
    saved('wrong-result', '2026-11-20', {completedRounds: -1}));
  const before = structuredClone(records);
  const summary = analyze(records, [{effectiveWeek: '2026-11-16', goal: 3}]);
  assert.equal(summary.workouts, 8);
  assert.equal(summary.durationSessions, 7);
  assert.equal(summary.totalDurationMs, 7 * 1200000);
  assert.equal(summary.longestStreak, 2);
  assert.equal(analyze(records).longestStreak, 1);
  assert.equal(summary.mostActiveWeek.start, '2026-11-09');
  assert.equal(summary.mostActiveWeek.activeDays, 4);
  assert.deepEqual(records, before);
});

test('workout records independently select best rounds and fastest round by compatible duration and schema', () => {
  const records = [
    saved('best-count', '2026-11-09', {workoutId: 'core-blast', completedRounds: 8}),
    saved('best-time', '2026-11-10', {workoutId: 'core-blast', completedRounds: 2, times: [62000, 59000]}),
    saved('older-duration', '2026-11-12', {workoutId: 'core-blast', durationSeconds: 300, completedRounds: 12, times: Array(12).fill(19000)}),
    saved('bad-timing', '2026-11-15', {workoutId: 'core-blast', completedRounds: 90, times: [1]}),
    saved('zero', '2026-11-20', {workoutId: 'iron-arms', completedRounds: 0, times: []}),
  ];
  const mismatched = saved('mismatched', '2026-11-20', {workoutId: 'core-blast', completedRounds: 99});
  mismatched.workoutSnapshot.execution.schema = 'classic-iron-rounds-v1';
  const {workoutRecords} = analyze([...records, mismatched]);
  assert.equal(workoutRecords.length, 5);
  const [current, older] = workoutRecords.find(record => record.name === 'Core Blast').durations;
  assert.equal(current.durationSeconds, 600);
  assert.equal(current.best.completedRounds, 8);
  assert.equal(current.best.day, '2026-11-09');
  assert.deepEqual(current.fastest, {durationMs: 59000, roundNumber: 2, sessionId: 'best-time', startedAt: records[1].startedAt});
  assert.equal(older.durationSeconds, 300);
  assert.equal(older.best.completedRounds, 12);
  assert.equal(older.fastest.durationMs, 19000);
  const [zero] = workoutRecords.find(record => record.name === 'Iron Arms').durations;
  assert.equal(zero.best.completedRounds, 0);
  assert.equal(zero.fastest, null);
  const [empty] = workoutRecords.find(record => record.name === 'Iron Twist').durations;
  assert.equal(empty.best, null);
  assert.equal(empty.fastest, null);
});

test('all eight medal thresholds and next achievement are derived again after removals or corrections', () => {
  const counts = [1, 10, 25, 50, 100, 250, 500, 1000];
  const names = ['First Blood', 'Iron Rookie', 'Metal Warrior', 'Heavy Metal', 'Iron Legend', 'Metal Titan', 'Immortal', 'God of Iron'];
  const empty = analyze([]);
  assert.deepEqual(empty.achievements.map(achievement => achievement.name), names);
  assert.equal(empty.mostActiveWeek, null);
  assert.equal(empty.totalDurationMs, null);
  const records = Array.from({length: 1000}, (_, index) => saved(String(index), '2026-11-01'));
  for (const [index, threshold] of counts.entries()) {
    const before = analyze(records.slice(0, threshold - 1));
    assert.equal(before.achievements.filter(achievement => achievement.unlocked).length, index);
    assert.deepEqual(before.nextAchievement, {name: names[index], required: threshold, unlocked: false, remaining: 1});

    const unlocked = analyze(records.slice(0, threshold));
    assert.equal(unlocked.achievements.filter(achievement => achievement.unlocked).length, index + 1);
    assert.equal(unlocked.nextAchievement?.remaining, counts[index + 1] ? counts[index + 1] - threshold : undefined);
  }
  const corrected = {...records[0], results: {completedRounds: -1}};
  const recalculated = analyze([corrected]);
  assert.equal(recalculated.workouts, 0);
  assert.equal(recalculated.achievements[0].unlocked, false);
});
