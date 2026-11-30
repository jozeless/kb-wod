import { externalLoadKg, kettlebellPresets, parseKettlebellKg, recordedExerciseLoads } from '../domain/exercise-loads.js';
import { readWeightPreferences } from '../storage/weight-preferences.js';
import { el } from './components.js';

const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 3});
export const formatKg = value => `${number.format(value)} kg`;

function select(options, label, value) {
  const input = el('select', {'aria-label': label}, ...options.map(([key, name]) => el('option', {value: key}, name)));
  input.value = value;
  return input;
}

function bellInput(name, initial, otherOptions) {
  const preset = kettlebellPresets.includes(initial);
  const selection = select([...otherOptions, ...kettlebellPresets.map(kg => [String(kg), formatKg(kg)]), ['custom', 'Custom kg']],
    name, initial === undefined ? otherOptions[0][0] : preset ? String(initial) : 'custom');
  const input = el('input', {'aria-label': `${name} custom kg`, type: 'number', step: 'any', inputmode: 'decimal'});
  if (initial !== undefined && !preset) input.value = String(initial);
  const label = el('label', {}, 'Custom kg', input);
  function update() { label.hidden = selection.value !== 'custom'; }
  selection.addEventListener('change', update);
  input.addEventListener('input', () => input.setCustomValidity(''));
  update();
  return {
    selection,
    root: el('div', {className: 'exercise-bell-input'}, el('label', {}, name, selection), label),
    weight(report = true) {
      if (selection.value !== 'custom') return parseKettlebellKg(selection.value);
      try { return parseKettlebellKg(input.value); }
      catch (error) {
        if (report) {
          input.setCustomValidity(error.message);
          input.focus();
          input.reportValidity();
        }
        throw error;
      }
    },
    setDisabled(disabled) { selection.disabled = disabled; input.disabled = disabled; },
  };
}

function loadFields(exercise, saved) {
  const first = bellInput(`${exercise.name} load`, saved?.bellsKg?.[0], [
    ['unknown', 'Unrecorded'], ['bodyweight', 'Bodyweight'],
  ]);
  if (saved?.kind === 'bodyweight') first.selection.value = 'bodyweight';
  const count = select([['1', 'One kettlebell'], ['2', 'Two kettlebells']], `${exercise.name} kettlebells per repetition`,
    String(saved?.bellsKg?.length ?? 1));
  const second = bellInput(`${exercise.name} second kettlebell`, saved?.bellsKg?.[1], [['same', 'Same as first']]);
  const total = el('output');
  const equipment = el('div', {}, el('label', {}, 'Kettlebells used together per repetition', count), second.root, total);
  const root = el('div', {className: 'exercise-load-row'}, first.root, equipment);
  function read(report = true) {
    const exerciseId = exercise.id;
    if (first.selection.value === 'unknown') return null;
    if (first.selection.value === 'bodyweight') return {exerciseId, kind: 'bodyweight'};
    const kg = first.weight(report);
    const bellsKg = [kg];
    if (count.value === '2') bellsKg.push(second.selection.value === 'same' ? kg : second.weight(report));
    return {exerciseId, kind: 'kettlebell', bellsKg};
  }
  function update() {
    equipment.hidden = ['unknown', 'bodyweight'].includes(first.selection.value);
    second.root.hidden = count.value !== '2';
    total.textContent = '';
    if (equipment.hidden) return;
    try { total.textContent = `${formatKg(externalLoadKg(read(false)))} total per repetition`; }
    catch { /* Wait until custom weights are complete. */ }
  }
  root.addEventListener('input', update);
  root.addEventListener('change', update);
  update();
  return {
    root, read,
    setDisabled(disabled) { first.setDisabled(disabled); second.setDisabled(disabled); count.disabled = disabled; },
  };
}

export function exerciseLoadEditor(workout, owner, {prepared, reviewing = false} = {}) {
  const root = el('details', {className: 'hm-exercise-loads'}, el('summary', {}, 'Exercise weights (optional)'));
  let tracking;
  let rows = [];
  let disabled = false;

  function initialize() {
    if (tracking) return;
    tracking = el('input', {type: 'checkbox'});
    tracking.checked = prepared !== undefined;
    const inputs = el('div', {className: 'exercise-load-inputs'});
    const status = el('p', {role: 'alert'});
    function toggle() {
      if (tracking.checked && !rows.length) {
        let initial = prepared;
        if (initial === undefined) {
          try { initial = readWeightPreferences(globalThis.localStorage, owner, workout); }
          catch { status.textContent = 'Remembered weights are unavailable. You can enter weights for this workout.'; }
        }
        const weights = recordedExerciseLoads(workout, initial);
        rows = workout.exercises.map(exercise => loadFields(exercise, weights.get(exercise.id)));
        inputs.append(...rows.map(row => row.root));
      }
      inputs.hidden = !tracking.checked;
      tracking.disabled = disabled;
      for (const row of rows) row.setDisabled(disabled);
    }
    tracking.addEventListener('change', toggle);
    root.append(el('label', {className: 'exercise-load-opt-in'}, tracking, 'Record exercise weights'),
      el('p', {}, reviewing ? 'Save Workout confirms the weights shown here. Review or change them first if needed.' :
        'Enter the weight of each kettlebell you plan to use. You can confirm or change it in Workout Results.'), status, inputs);
    toggle();
  }

  if (prepared !== undefined) {
    root.open = true;
    initialize();
  }
  root.addEventListener('toggle', () => { if (root.open) initialize(); });

  return {
    root,
    read() {
      if (!tracking?.checked) return undefined;
      if (root.open) return rows.map(row => row.read()).filter(Boolean);
      try { return rows.map(row => row.read()).filter(Boolean); }
      catch { root.open = true; return rows.map(row => row.read()).filter(Boolean); }
    },
    setDisabled(value) {
      disabled = value;
      if (tracking) tracking.disabled = value;
      for (const row of rows) row.setDisabled(value);
    },
  };
}

export function savedExerciseLoads(workout, loads) {
  const byExercise = recordedExerciseLoads(workout, loads);
  if (![...byExercise.values()].some(Boolean)) return null;
  return el('section', {'aria-label': 'Exercise weights', className: 'hm-exercise-loads'},
    el('h2', {}, 'Exercise weights'), el('dl', {className: 'exercise-load-history'}, ...workout.exercises.map(exercise => {
      const load = byExercise.get(exercise.id);
      const description = !load ? 'Unrecorded' : load.kind === 'bodyweight' ? 'Bodyweight' :
        load.bellsKg.length === 1 ? formatKg(load.bellsKg[0]) :
          `${load.bellsKg.map(formatKg).join(' + ')} · ${formatKg(externalLoadKg(load))} total`;
      return el('div', {}, el('dt', {}, exercise.name), el('dd', {}, description));
    })));
}
