import { findWorkout, isAvailableSession } from '../data/catalog.js';
import { exerciseMuscleShares } from '../data/muscle-classification.js';
import { completedSessions, sessionsInPeriod, trainingDate } from './progress-analytics.js';
import { validateRoundAmrapResults } from './round-amrap-results.js';

const supportedWorkouts = new Set(['classic-iron', 'iron-arms', 'core-blast', 'saturday-morning-beef', 'iron-twist']);
const regions = [
  {id: 'upper', label: 'Upper body'},
  {id: 'core', label: 'Core'},
  {id: 'lower', label: 'Lower body'},
];

function circuitExercises(snapshot, definition) {
  const phase = snapshot.phases?.[0];
  const order = definition.phases[0].exerciseIds;
  if (snapshot.phases?.length !== 1 || phase?.format !== 'amrap' ||
      !Array.isArray(phase.exerciseIds) || phase.exerciseIds.length !== order.length ||
      !Array.isArray(snapshot.exercises) || snapshot.exercises.length !== order.length ||
      !order.every((id, index) => phase.exerciseIds[index] === id)) return null;

  const exercises = [];
  for (const id of order) {
    const exercise = snapshot.exercises.find(item => item?.id === id);
    const original = definition.exercises.find(item => item.id === id);
    const target = exercise?.target;
    const shares = exerciseMuscleShares(id);
    if (!shares || !original || exercise?.name !== original.name ||
        !Number.isSafeInteger(target?.max) || target.max < 1 || target.min !== target.max ||
        target.min !== original.target.min || target.max !== original.target.max ||
        target.unit !== original.target.unit || !['repetitions', 'repetitions total'].includes(target.unit)) return null;
    exercises.push({reps: target.max, shares});
  }
  return exercises;
}

function sessionActivity({record, date}) {
  const finished = trainingDate(record.completedAt);
  if (!finished || finished < date || !isAvailableSession(record) || record.workoutVersion !== 1 ||
      (record.schemaVersion !== undefined && record.schemaVersion !== 1)) return null;
  const snapshot = record.workoutSnapshot;
  const definition = findWorkout(record.workoutId, record.workoutVersion);
  if (snapshot.execution?.schema !== definition.execution.schema ||
      (snapshot.durationSeconds !== definition.durationSeconds &&
      !definition.historicalDurations?.includes(snapshot.durationSeconds))) return null;
  const exercises = circuitExercises(snapshot, definition);
  if (!exercises) return null;

  const durationMs = snapshot.durationSeconds * 1000;
  if (record.activeDurationMs != null && record.activeDurationMs !== durationMs) return null;
  let result;
  try { result = validateRoundAmrapResults(record.results, snapshot); } catch { return null; }
  if (result.roundTimesMs?.reduce((total, ms) => total + ms, 0) > durationMs) return null;
  const activity = [0, 0, 0];
  for (const {reps, shares} of exercises) {
    for (const [index, coefficient] of shares.entries()) {
      activity[index] += result.completedRounds * reps * coefficient;
    }
  }
  // The stored partial total has no per-exercise attribution.
  return {activity, unattributedReps: result.partialReps};
}

export function muscleBalanceSessions(records, canRead) {
  const sessions = completedSessions(records, canRead, record => supportedWorkouts.has(record.workoutId));
  return sessions.map(session => ({day: session.day, estimate: sessionActivity(session)}));
}

export function summarizeMuscleBalance(sessions, periodDays = 30, now = new Date()) {
  const selected = sessionsInPeriod(sessions, periodDays, now);
  const totals = [0, 0, 0];
  let analyzedSessions = 0;
  let unattributedReps = 0;
  for (const {estimate} of selected) {
    if (!estimate) continue;
    analyzedSessions++;
    unattributedReps += estimate.unattributedReps;
    for (const [index, value] of estimate.activity.entries()) totals[index] += value;
  }
  const activityTotal = totals.reduce((sum, value) => sum + value, 0);
  const distribution = activityTotal > 0 ? normalizedDistribution(totals, activityTotal) : null;
  return {
    selectedSessions: selected.length, analyzedSessions, unattributedReps,
    excludedSessions: selected.length - analyzedSessions,
    distribution, insight: distribution ? describeDistribution(distribution) : null,
  };
}

function normalizedDistribution(totals, total) {
  const shares = totals.map(value => value / total * 100);
  const percentages = shares.map(Math.floor);
  const remaining = 100 - percentages.reduce((sum, value) => sum + value, 0);
  // Give leftover percentage points to the largest fractional shares.
  const order = [0, 1, 2].sort((a, b) => (shares[b] - percentages[b]) - (shares[a] - percentages[a]));
  for (const index of order.slice(0, remaining)) percentages[index]++;
  return regions.map((region, index) => ({...region, activity: totals[index], percentage: percentages[index]}));
}

function describeDistribution(distribution) {
  const [largest, middle, smallest] = [...distribution].sort((a, b) => b.percentage - a.percentage);
  if (largest.percentage - smallest.percentage <= 5) return 'Recorded activity shares are similar across all three regions.';
  if (largest.percentage - middle.percentage <= 5) return `${smallest.label} has the smallest share of recorded exercise activity.`;
  return `${largest.label} has the largest share of recorded exercise activity.`;
}
