import { libraryWorkouts } from '../data/catalog.js';
import { summarizeWorkoutPerformance } from './workout-performance.js';

const achievementLevels = [
  [1, 'First Blood'],
  [10, 'Iron Rookie'],
  [25, 'Metal Warrior'],
  [50, 'Heavy Metal'],
  [100, 'Iron Legend'],
  [250, 'Metal Titan'],
  [500, 'Immortal'],
  [1000, 'God of Iron'],
];

export function analyzeHallOfFame(weekly, performanceSessions, now = new Date()) {
  const {lifetime, longestStreak} = weekly;
  const achievements = achievementLevels.map(([required, name]) => ({
    required, name, unlocked: lifetime.workouts >= required,
  }));
  const next = achievements.find(achievement => !achievement.unlocked);
  return {
    ...lifetime, longestStreak, achievements,
    nextAchievement: next ? {...next, remaining: next.required - lifetime.workouts} : null,
    workoutRecords: libraryWorkouts.map(workout => ({
      name: workout.name,
      durations: [workout.durationSeconds, ...(workout.historicalDurations ?? [])].map(durationSeconds => {
        const {best, fastest} = summarizeWorkoutPerformance(performanceSessions, {workoutId: workout.id, durationSeconds, now});
        return {durationSeconds, best, fastest};
      }),
    })),
  };
}
