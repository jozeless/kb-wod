// Heuristic shares in upper-body, core, lower-body order. See docs/MUSCLE_BALANCE.md.
const coefficients = new Map([
  // Classic Iron
  ['swing', [0.10, 0.20, 0.70]],
  ['thrusters', [0.35, 0.15, 0.50]],
  ['single-arm-bent-over-row', [0.80, 0.20, 0]],
  ['wood-choppers', [0.25, 0.60, 0.15]],
  ['hollow-ups', [0, 0.90, 0.10]],
  ['reverse-lunge-biceps-curl', [0.30, 0.15, 0.55]],
  ['goblet-squat', [0.05, 0.15, 0.80]],

  // Iron Arms shares swing and single-arm bent-over row with Classic Iron.
  ['clean-press', [0.50, 0.15, 0.35]],
  ['around-the-world', [0.30, 0.60, 0.10]],
  ['dead-bug-pullover', [0.35, 0.55, 0.10]],
  ['squat-biceps-curl', [0.30, 0.15, 0.55]],
  ['standing-calf-raise', [0, 0.05, 0.95]],

  // Core Blast shares hollow-ups with Classic Iron.
  ['north-south-plank', [0.30, 0.65, 0.05]],
  ['plank-pull-through', [0.30, 0.65, 0.05]],
  ['single-arm-sit-up', [0.20, 0.75, 0.05]],
  ['twist-ups', [0.15, 0.75, 0.10]],

  // Iron Twist
  ['rotational-thruster', [0.30, 0.25, 0.45]],
  ['deadlift-halo', [0.30, 0.20, 0.50]],
  ['lunge-to-press-out', [0.25, 0.20, 0.55]],
  ['pullover-to-rotation', [0.35, 0.55, 0.10]],
  ['cross-body-lunges', [0.10, 0.25, 0.65]],

  // Saturday Morning Beef
  ['snatch', [0.25, 0.20, 0.55]],
  ['squat-halo', [0.25, 0.20, 0.55]],
  ['ballistic-row', [0.65, 0.25, 0.10]],
  ['lunge-knee-drive', [0.05, 0.20, 0.75]],
  ['alternating-swing', [0.10, 0.25, 0.65]],
].map(([id, shares]) => [id, Object.freeze(shares)]));

export const exerciseMuscleShares = exerciseId => coefficients.get(exerciseId);
