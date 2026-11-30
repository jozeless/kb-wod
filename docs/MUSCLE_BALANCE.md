# Muscle Balance

Muscle Balance estimates the distribution of recorded exercise activity across the upper body, core and lower body. It uses fixed heuristic coefficients. Muscle activation, strength, growth and mechanical workload require measurements outside this calculation. Actual kettlebell weight is outside the calculation.

## Calculation

- Expand each completed round into the prescribed repetitions in the saved circuit. Multiply each exercise's completed repetitions by its three coefficients, then sum by region across the selected sessions. Normalize those totals to 100%. When whole percentages need rounding, assign remaining points to the largest fractional shares.
- Use the saved **total** for unilateral and alternating movements. A 10-rep prescription split five per side contributes 10 repetitions. Iron Arms calf raises contribute 15 repetitions per round.
- Additional repetitions in an unfinished round are stored as a single total without exercise attribution. They are left out, even when a workout prescribes an exercise order. Zero completed rounds yield zero activity and can still count as an analyzed session.
- Select finished, account-visible sessions by local start date and count each session ID once. The 7-, 30- and 90-day windows include today. An invalid start date cannot be assigned to a period. Unsupported results, incompatible snapshots and unknown exercises in the five supported workouts are excluded. Retired workouts remain outside the supported set.
- The five v1 circuits support their released durations, including the historical five-minute Core Blast and Saturday Morning Beef sessions, when their saved exercise order, identity and repetition prescriptions match. Older records with absent round times or additional repetitions are supported. A missing active duration does not block a compatible round result. Recorded durations and times, when present, must be consistent with the saved workout.
- Insights describe relative shares. Near-ties are within five displayed percentage points. The calculation uses existing history and is available offline through PWA cache v46.

## Exercise classification

Each row sums to 1. Compound exercises allocate weight across regions. Squats, swings and lunges emphasize lower-body activity. Rows and presses emphasize upper-body activity, with core or lower-body shares for the rest of the movement. Planks, rotations and hollow-body exercises emphasize core activity, with additional shares for the supporting movement.

| Exercise | Exercise ID | Workouts | Upper body | Core | Lower body |
|---|---|---|---:|---:|---:|
| KB Swing | `swing` | Classic Iron, Iron Arms | 0.10 | 0.20 | 0.70 |
| KB Thrusters | `thrusters` | Classic Iron | 0.35 | 0.15 | 0.50 |
| Single-Arm KB Bent-Over Row | `single-arm-bent-over-row` | Classic Iron, Iron Arms | 0.80 | 0.20 | 0.00 |
| KB Wood Choppers | `wood-choppers` | Classic Iron | 0.25 | 0.60 | 0.15 |
| KB Hollow-Ups / Hollow-Ups | `hollow-ups` | Classic Iron, Core Blast | 0.00 | 0.90 | 0.10 |
| KB Reverse Lunge + Biceps Curl | `reverse-lunge-biceps-curl` | Classic Iron | 0.30 | 0.15 | 0.55 |
| KB Goblet Squat | `goblet-squat` | Classic Iron | 0.05 | 0.15 | 0.80 |
| North-South Plank | `north-south-plank` | Core Blast | 0.30 | 0.65 | 0.05 |
| Plank Pull-Through | `plank-pull-through` | Core Blast | 0.30 | 0.65 | 0.05 |
| Single-Arm Sit-Up | `single-arm-sit-up` | Core Blast | 0.20 | 0.75 | 0.05 |
| Twist-Ups | `twist-ups` | Core Blast | 0.15 | 0.75 | 0.10 |
| Rotational Thruster | `rotational-thruster` | Iron Twist | 0.30 | 0.25 | 0.45 |
| Deadlift + Halo | `deadlift-halo` | Iron Twist | 0.30 | 0.20 | 0.50 |
| Lunge to Press-Out | `lunge-to-press-out` | Iron Twist | 0.25 | 0.20 | 0.55 |
| Pullover to Rotation | `pullover-to-rotation` | Iron Twist | 0.35 | 0.55 | 0.10 |
| Cross-Body Lunges | `cross-body-lunges` | Iron Twist | 0.10 | 0.25 | 0.65 |
| Snatch | `snatch` | Saturday Morning Beef | 0.25 | 0.20 | 0.55 |
| Squat Halo | `squat-halo` | Saturday Morning Beef | 0.25 | 0.20 | 0.55 |
| Ballistic Row | `ballistic-row` | Saturday Morning Beef | 0.65 | 0.25 | 0.10 |
| Lunge Knee Drive | `lunge-knee-drive` | Saturday Morning Beef | 0.05 | 0.20 | 0.75 |
| Alternating Swing | `alternating-swing` | Saturday Morning Beef | 0.10 | 0.25 | 0.65 |
| KB Clean & Press | `clean-press` | Iron Arms | 0.50 | 0.15 | 0.35 |
| Around the World | `around-the-world` | Iron Arms | 0.30 | 0.60 | 0.10 |
| Dead Bug + Pullover | `dead-bug-pullover` | Iron Arms | 0.35 | 0.55 | 0.10 |
| KB Squat + Biceps Curl | `squat-biceps-curl` | Iron Arms | 0.30 | 0.15 | 0.55 |
| KB Standing Calf Raise | `standing-calf-raise` | Iron Arms | 0.00 | 0.05 | 0.95 |
