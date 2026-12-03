import { exerciseMuscleShares } from '../data/muscle-classification.js';
import { sessionsInPeriod } from './progress-analytics.js';

const regions = [
  {id: 'upper', label: 'Upper body'},
  {id: 'core', label: 'Core'},
  {id: 'lower', label: 'Lower body'},
];

export function muscleBalanceSessions(repetitionSessions) {
  return repetitionSessions.map(({day, repetitions}) => {
    let estimate = null;
    if (repetitions) {
      const activity = [0, 0, 0];
      const exercises = repetitions.exercises.map(({exercise, reps}) => ({shares: exerciseMuscleShares(exercise.id), reps}));
      if (exercises.every(({shares}) => shares)) {
        for (const {shares, reps} of exercises) {
          for (const [index, coefficient] of shares.entries()) activity[index] += reps * coefficient;
        }
        estimate = {activity, unattributedReps: repetitions.unattributedReps};
      }
    }
    return {day, estimate};
  });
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
