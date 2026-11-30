import { currentUserId } from '../cloud/identity.js';
import { withWorkspaceLock } from '../platform/workspace-lock.js';
import { exerciseLoadKey, isExerciseLoad } from '../domain/exercise-loads.js';

// v1 weights belonged to retired workouts and had no account scope.
export const weightPreferencesKey = owner => `kb2.weight-preference.v2:${owner === null ? 'guest' : `account:${encodeURIComponent(owner)}`}`;

function preferences(storage, owner) {
  const raw = storage.getItem(weightPreferencesKey(owner));
  const values = raw === null ? {} : JSON.parse(raw);
  if (!values || typeof values !== 'object' || Array.isArray(values) ||
      !Object.values(values).every(isExerciseLoad)) throw new Error('Stored exercise weights are invalid.');
  return values;
}

export function readWeightPreferences(storage, owner, workout) {
  const saved = preferences(storage, owner);
  return workout.exercises.flatMap(exercise => {
    const load = saved[exerciseLoadKey(exercise)];
    return load ? [{...load, exerciseId: exercise.id}] : [];
  });
}

export function rememberWeightPreferences(storage, owner, workout, loads) {
  const saved = preferences(storage, owner);
  for (const load of loads) {
    const exercise = workout.exercises.find(({id}) => id === load.exerciseId);
    if (!exercise || !isExerciseLoad(load)) throw new Error('Invalid exercise weight.');
    saved[exerciseLoadKey(exercise)] = load.kind === 'bodyweight' ?
      {kind: 'bodyweight'} : {kind: 'kettlebell', bellsKg: [...load.bellsKg]};
  }
  storage.setItem(weightPreferencesKey(owner), JSON.stringify(saved));
}

export function rememberSavedExerciseLoads(workout, record) {
  return withWorkspaceLock(() => {
    if (currentUserId() === record.ownerId) {
      rememberWeightPreferences(globalThis.localStorage, record.ownerId, workout, record.exerciseLoads);
    }
  });
}
