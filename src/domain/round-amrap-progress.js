import { findWorkout } from '../data/catalog.js';
import { fastestPerformanceRound, workoutPerformanceSessions } from './workout-performance.js';

/** All-time records remain isolated by released workout identity and duration. */
export function fastestWorkoutRound(records, canRead, workoutId = 'classic-iron', durationSeconds) {
  const points = workoutPerformanceSessions(records, canRead).filter(session =>
    session.workoutId === workoutId &&
    session.durationSeconds === (durationSeconds ?? findWorkout(workoutId, session.workoutVersion).durationSeconds));
  return fastestPerformanceRound(points);
}
