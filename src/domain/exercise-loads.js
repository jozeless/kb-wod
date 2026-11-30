export const kettlebellPresets = Object.freeze([4, 6, 8, 10, 12, 14, 16, 20, 24]);

export function exerciseLoadKey(exercise) {
  const {id, name, equipment, target, note} = exercise;
  return JSON.stringify([id, name, equipment, target.min, target.max, target.unit, note ?? null]);
}

export function parseKettlebellKg(raw) {
  if (typeof raw !== 'string' || !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) throw new Error('Enter a positive kettlebell weight in kg.');
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER) throw new Error('Enter a positive kettlebell weight in kg.');
  return value;
}

export function isExerciseLoad(load) {
  return load?.kind === 'bodyweight' ? load.bellsKg === undefined :
    load?.kind === 'kettlebell' && Array.isArray(load.bellsKg) &&
    (load.bellsKg.length === 1 || load.bellsKg.length === 2) &&
    Array.from(load.bellsKg).every(weight => Number.isFinite(weight) && weight > 0 && weight <= Number.MAX_SAFE_INTEGER);
}

export function recordedExerciseLoads(workout, loads) {
  const known = new Set(workout.exercises.map(({id}) => id));
  const byExercise = new Map();
  const duplicates = new Set();
  if (!Array.isArray(loads)) return byExercise;
  for (const load of loads) {
    const id = load?.exerciseId;
    if (!known.has(id) || duplicates.has(id)) continue;
    if (byExercise.has(id)) {
      byExercise.delete(id);
      duplicates.add(id);
    } else {
      // Keep invalid entries unrecorded, including when another entry uses the same ID.
      byExercise.set(id, isExerciseLoad(load) ? load : null);
    }
  }
  return byExercise;
}

export function externalLoadKg(load) {
  return load.kind === 'bodyweight' ? 0 : load.bellsKg.reduce((total, weight) => total + weight, 0);
}
