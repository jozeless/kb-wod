import { libraryWorkouts } from '../data/catalog.js';
import { exerciseLoadKey, externalLoadKg, recordedExerciseLoads } from './exercise-loads.js';
import { civilKey, sessionsInPeriod } from './progress-analytics.js';
import { localMonday } from './weekly-consistency.js';

export function exerciseLoadOptions() {
  const options = new Map();
  for (const workout of libraryWorkouts) {
    for (const exercise of workout.exercises) {
      const key = exerciseLoadKey(exercise);
      if (!options.has(key)) options.set(key, {key, id: exercise.id, name: exercise.name, workouts: []});
      options.get(key).workouts.push(workout.name);
    }
  }
  return [...options.values()];
}

export function trainingVolumeSessions(repetitionSessions) {
  return repetitionSessions.map(({record, date, day, repetitions}) => {
    if (!repetitions) return {date, day, result: null};
    const weights = recordedExerciseLoads(record.workoutSnapshot, record.exerciseLoads);
    let knownReps = 0;
    let confirmedReps = 0;
    let volume = null;
    const loads = [];
    for (const {exercise, reps} of repetitions.exercises) {
      knownReps += reps;
      const load = weights.get(exercise.id);
      if (!load) continue;
      const totalKg = externalLoadKg(load);
      confirmedReps += reps;
      volume = (volume ?? 0) + reps * totalKg;
      loads.push({key: exerciseLoadKey(exercise), configuration: load.kind === 'bodyweight' ? 'bodyweight' : String(load.bellsKg.length), totalKg});
    }
    return {date, day, result: {knownReps, confirmedReps, volume, loads, unattributedReps: repetitions.unattributedReps}};
  });
}

export function summarizeTrainingVolume(sessions, periodDays = 30, now = new Date()) {
  const selected = sessionsInPeriod(sessions, periodDays, now);
  const weeks = new Map();
  let knownReps = 0;
  let confirmedReps = 0;
  let unattributedReps = 0;
  let volume = null;
  let confirmedSessions = 0;
  const compatible = selected.filter(session => session.result);
  for (const session of compatible) {
    const {result, date} = session;
    const monday = localMonday(date);
    const day = civilKey(monday);
    if (!weeks.has(day)) {
      const weekDate = new Date(date);
      weekDate.setFullYear(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate());
      weekDate.setHours(12, 0, 0, 0);
      weeks.set(day, {day, date: weekDate, volume: null});
    }
    const week = weeks.get(day);
    knownReps += result.knownReps;
    confirmedReps += result.confirmedReps;
    unattributedReps += result.unattributedReps;
    if (result.volume !== null) {
      confirmedSessions++;
      volume = (volume ?? 0) + result.volume;
      week.volume = (week.volume ?? 0) + result.volume;
    }
  }
  return {
    volume, knownReps, confirmedReps, unattributedReps, confirmedSessions, analyzedSessions: compatible.length,
    excludedSessions: selected.length - compatible.length,
    coverage: knownReps ? confirmedReps / knownReps * 100 : null,
    weeks: [...weeks.values()],
    sessions: compatible,
  };
}

export function summarizeExerciseLoads(sessions, key, configuration) {
  const points = sessions.flatMap(({date, day, result}) =>
    result.loads.filter(load => load.key === key && load.configuration === configuration)
      .map(({totalKg}) => ({date, day, totalKg})));
  const first = points[0]?.totalKg ?? null;
  const latest = points.at(-1)?.totalKg ?? null;
  return {
    points, first, latest,
    highest: points.length ? points.reduce((highest, point) => Math.max(highest, point.totalKg), 0) : null,
    change: points.length > 1 && first > 0 ? (latest - first) / first * 100 : null,
  };
}
