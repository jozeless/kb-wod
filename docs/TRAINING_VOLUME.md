# Strength & Training Volume

## Recording actual loads

Open **Exercise weights (optional)** on workout preparation and select **Record exercise weights**. The presets are 4, 6, 8, 10, 12, 14, 16, 20 and 24 kg. An exercise may also be left unrecorded, marked as bodyweight, or given a custom positive weight. For two kettlebells used together per repetition, record each bell separately. Alternating sides with one bell is a one-kettlebell configuration. The recorded configuration applies to all completed repetitions of that exercise in the session.

Start Workout carries the selected values in memory. The timer requires no weight input. Workout Results supports opting in, correcting the weights, or skipping them. **Save Workout** confirms the entry and saves the completed session. Once that write succeeds, confirmed values are remembered for matching exercise prescriptions on this device. Guest mode and each signed-in account have separate preferences. Skipping tracking leaves remembered values available for the next workout.

## Session metadata and synchronization

A completed session can include an optional top-level `exerciseLoads` array. Each entry references the existing exercise ID in the saved circuit. A kettlebell entry has `kind: 'kettlebell'` and a `bellsKg` array with one or two individual weights. Bodyweight has `kind: 'bodyweight'`. Missing entries mean unrecorded. The completed session snapshot remains independent of later preferences.

IndexedDB's existing completed-session write stores the array with the rest of the session. The existing Supabase upload and download include the complete `session_data` JSONB object. The workout snapshot, result schema, ownership checks and database schema keep their existing contract. The device-local preparation preferences are separate from the synchronized session data. Old unscoped preferences from retired workouts remain outside this workflow.

## Calculation and coverage

- Training Volume uses completed rounds and prescribed repetitions from compatible saved circuits. Unilateral and alternating prescriptions already contain the total repetitions across sides. Compatible historical five- and ten-minute sessions are included. Sessions are deduplicated by ID and follow existing Progress account visibility.
- **Known repetitions** include eligible repetitions even when load data is absent. Unattributed additional repetitions remain outside both totals.
- **Recorded external-load volume** sums repetitions multiplied by total confirmed kilograms across the kettlebells used together. Bodyweight contributes zero external load. Unknown weight stays unrecorded. Coverage is the share of known repetitions with a confirmed kettlebell or bodyweight entry.
- Dates are local and weeks run Monday through Sunday. Only activity in the chosen window contributes. A week with compatible workouts and missing loads is listed as unrecorded in the data table. Confirmed zero volume gets a zero point. Empty weeks have no point.
- **Exercise load progression** compares chronological confirmed loads for the same exercise identity and repetition prescription. One bell, two bells and bodyweight have separate series. The change uses the first and latest total confirmed kilograms and is unavailable for a single observation or a zero starting load.
- Recorded external-load volume is expressed in kg·reps. Mechanical work, energy expenditure, muscle growth, measured strength and one-repetition maxima require other measurements. Historical entries without confirmed weights provide repetitions only. The PWA precaches this workflow in v47.
