import { findWorkout, isAvailableSession } from '../data/catalog.js';
import { completedSessions, trainingDate } from './progress-analytics.js';
import { validateRoundAmrapResults } from './round-amrap-results.js';

const supportedWorkouts = new Set(['classic-iron', 'iron-arms', 'core-blast', 'saturday-morning-beef', 'iron-twist']);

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
    if (!original || exercise?.name !== original.name ||
        !Number.isSafeInteger(target?.max) || target.max < 1 || target.min !== target.max ||
        target.min !== original.target.min || target.max !== original.target.max ||
        target.unit !== original.target.unit || !['repetitions', 'repetitions total'].includes(target.unit)) return null;
    exercises.push(exercise);
  }
  return exercises;
}

function sessionRepetitions({record, date}) {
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
  return {
    exercises: exercises.map(exercise => ({exercise, reps: result.completedRounds * exercise.target.max})),
    // The saved total has no per-exercise attribution.
    unattributedReps: result.partialReps,
  };
}

export function workoutRepetitionSessions(records, canRead) {
  const sessions = completedSessions(records, canRead, record => supportedWorkouts.has(record.workoutId));
  return sessions.map(session => ({...session, repetitions: sessionRepetitions(session)}));
}
