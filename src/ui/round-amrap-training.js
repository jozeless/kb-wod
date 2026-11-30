import { RoundAmrapTimer, createRoundAmrapCues } from '../domain/round-amrap-timer.js';
import { createRoundAmrapSession, roundAmrapFinalResults, parseRoundAmrapPartialReps, partialRepMaximum } from '../domain/round-amrap-results.js';
import { currentUserId } from '../cloud/identity.js';
import { rememberSavedExerciseLoads } from '../storage/weight-preferences.js';
import { exerciseLoadEditor } from './exercise-loads.js';
import { completeSession } from '../storage/session-store.js';
import { createWorkoutAudio } from '../platform/workout-audio.js';
import { syncStatus } from './account.js';
import { roundAmrapPresentation } from './round-amrap-presentation.js';
import { roundTimesView } from './round-times.js';
import { el, button, heading } from './components.js';

/** Completed-only lifecycle: the round counter and rest deadline never leave memory. */
export function createRoundAmrapTraining(workout, {onExit, onHistory, weights}) {
  const id = crypto.randomUUID();
  let record = {...createRoundAmrapSession(workout, null, id), ownerId: currentUserId()};
  const root = el('div', {className: 'active-workout'});
  const engine = new RoundAmrapTimer(workout);
  const cues = createRoundAmrapCues();
  const audio = createWorkoutAudio({profile: workout.audioProfile});
  let ticker = null, disposed = false, busy = false, finished = false, form;
  const stopTicker = () => { if (ticker !== null) clearInterval(ticker); ticker = null; };
  function showResults(s) {
    finished = true; stopTicker();
    record.completedAt = new Date().toISOString();
    record.activeDurationMs = s.elapsedMs;
    record.results = {completedRounds: s.completedRounds, partialReps: 0, roundTimesMs: s.roundTimesMs};
    const message = el('p', {className: 'result-message', role: 'status'});
    const saveButton = button('Save Workout', save);
    const inputId = `partial-reps-${id}`;
    const partialRepsInput = el('input', {id: inputId, type: 'number', min: '0', max: String(partialRepMaximum(workout)), step: '1', inputmode: 'numeric', style: 'font-size:1rem;font-weight:400', 'aria-describedby': `${inputId}-hint ${inputId}-error`});
    partialRepsInput.value = '0';
    const hint = el('p', {id: `${inputId}-hint`, className: 'muted'}, 'Repetitions completed in your final unfinished round.');
    const error = el('p', {id: `${inputId}-error`, className: 'result-message', role: 'status'});
    function readPartialReps() {
      partialRepsInput.setCustomValidity('');
      try {
        const value = parseRoundAmrapPartialReps(partialRepsInput.value, workout);
        error.textContent = ''; partialRepsInput.setAttribute('aria-invalid', 'false');
        return value;
      } catch (invalid) {
        error.textContent = invalid.message; partialRepsInput.setCustomValidity(invalid.message); partialRepsInput.setAttribute('aria-invalid', 'true');
        throw invalid;
      }
    }
    partialRepsInput.addEventListener('input', () => { message.textContent = ''; try { readPartialReps(); } catch { /* Keep the entry and its inline error. */ } });
    const loads = exerciseLoadEditor(workout, record.ownerId, {prepared: weights, reviewing: true});
    form = {message, saveButton, partialRepsInput, readPartialReps, loads};
    root.replaceChildren(heading(workout.name.toUpperCase(), 'Workout Results', `All ${workout.durationSeconds / 60} minutes are complete. Only complete ${workout.exercises.length}-exercise rounds count.`),
      el('p', {}, `Completed rounds: ${s.completedRounds}`), roundTimesView(record.results, workout.durationSeconds * 1000),
      el('label', {for: inputId}, el('span', {}, 'Additional repetitions'), partialRepsInput), hint, error,
      loads.root, saveButton, message, button('Return to Today', onExit, true));
  }
  async function save() {
    if (disposed || busy || record.status === 'completed') return;
    if (record.ownerId !== currentUserId()) { form.message.textContent = 'Account changed. Start a new workout before saving.'; return; }
    let partialReps;
    try { partialReps = form.readPartialReps(); }
    catch { form.partialRepsInput.focus(); return; }
    try { record.results = roundAmrapFinalResults({...record, results: {...record.results, partialReps}}); }
    catch (error) { form.message.textContent = error.message; return; }
    let confirmedLoads;
    try { confirmedLoads = form.loads.read(); } catch { return; }
    if (confirmedLoads?.length) record.exerciseLoads = confirmedLoads;
    else delete record.exerciseLoads;
    busy = true; form.saveButton.disabled = true; form.partialRepsInput.disabled = true;
    form.loads.setDisabled(true); form.message.textContent = 'Saving workout…';
    try {
      const saved = await completeSession(record);
      record = saved;
      let preferenceNotice = null;
      if (saved.exerciseLoads?.length) {
        try {
          await rememberSavedExerciseLoads(workout, saved);
        } catch {
          preferenceNotice = el('p', {role: 'status'}, 'Weights were saved with this workout. This device could not remember them for next time.');
        }
      }
      if (disposed) return;
      root.replaceChildren(heading('SAVED', 'Workout saved', 'Your completed rounds were saved locally.'), syncStatus(record), ...(preferenceNotice ? [preferenceNotice] : []),
        button('View saved session', () => onHistory(record.id)), button('Return to Today', onExit, true));
    } catch { if (!disposed) form.message.textContent = 'Workout could not be saved. Your rounds are still here. Retry Save Workout.'; }
    finally { busy = false; if (!disposed) { form.saveButton.disabled = false; form.partialRepsInput.disabled = false; form.loads.setDisabled(false); } }
  }
  function update(audible = true) {
    if (disposed || finished) return;
    const s = engine.snapshot();
    const cue = cues.next(s, audible && !document.hidden);
    if (cue) audio.cue(cue);
    if (s.stage === 'complete') { showResults(s); return; }
    presentation.update(s);
  }
  function tick(audible = true) {
    update(audible);
    if (!disposed && !finished && engine.snapshot().status === 'running' && ticker === null) ticker = setInterval(update, 100);
  }
  const presentation = roundAmrapPresentation(workout, {
    completeRound() {
      // Consume any elapsed boundary before handling this fresh user action.
      update();
      if (!disposed && !finished && engine.completeRound()) update();
    },
    togglePause() {
      if (engine.snapshot().status === 'paused') { void audio.enable(); engine.resume(); tick(false); }
      else { engine.pause(); stopTicker(); audio.silence(); update(false); }
    },
    end: onExit,
  });
  root.append(presentation.root);
  // Unlock directly in the Start gesture; failure must never hold up the clock.
  void audio.enable(); engine.start(); tick(false);
  function visibility() { if (document.hidden) audio.silence(); update(false); }
  function pageHide() { stopTicker(); audio.silence(); }
  function pageShow() { if (!disposed && !finished) tick(false); }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', pageHide); window.addEventListener('pageshow', pageShow);
  return {id, root, exitMessage: 'End this workout? Your progress will not be saved.',
    get inProgress() { return !disposed && record.status !== 'completed'; },
    dispose() { disposed = true; engine.end(); stopTicker(); audio.dispose(); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', pageHide); window.removeEventListener('pageshow', pageShow); },
  };
}
