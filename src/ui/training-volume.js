import { exerciseLoadOptions, summarizeExerciseLoads, summarizeTrainingVolume } from '../domain/training-volume.js';
import { el } from './components.js';
import { formatKg } from './exercise-loads.js';
import { metric, section } from './progress-cards.js';
import { progressSeriesChart } from './progress-chart.js';

const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});
const compactNumber = new Intl.NumberFormat(undefined, {notation: 'compact', maximumFractionDigits: 1});
const weekDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'});
const asVolume = value => value === null ? 'Not recorded' : `${number.format(value)} kg·reps`;
const asLoad = value => value === null ? 'Not recorded' : formatKg(value);

function select(options, initial) {
  const input = el('select', {}, ...options.map(([value, label]) => el('option', {value}, label)));
  input.value = initial;
  return input;
}

function volumeSummary(summary) {
  return el('div', {},
    el('dl', {className: 'progress-overview'},
      metric('Recorded external-load volume', asVolume(summary.volume)),
      metric('Total known repetitions', number.format(summary.knownReps)),
      metric('Sessions with confirmed weight data', number.format(summary.confirmedSessions)),
      metric('Weight-data coverage', summary.coverage === null ? 'No known reps' : `${number.format(summary.coverage)}%`)),
    el('p', {}, `${number.format(summary.confirmedReps)} of ${number.format(summary.knownReps)} known repetitions have a confirmed kettlebell or bodyweight entry.`),
    summary.analyzedSessions === 0 ? el('p', {}, 'No compatible saved workouts in this period.') : null,
    summary.excludedSessions ? el('p', {}, `${number.format(summary.excludedSessions)} excluded sessions with incompatible circuits or results.`) : null,
    summary.unattributedReps ? el('p', {}, `${number.format(summary.unattributedReps)} additional repetitions omitted because their exercises were unrecorded.`) : null,
    el('h3', {}, 'Weekly training volume'),
    progressSeriesChart(summary.weeks.map(({date, day, volume}) => ({date, day, value: volume})), {
      title: 'Recorded training volume', dateLabel: 'Week starting Monday', dateFormat: weekDate,
      format: asVolume, axisFormat: compactNumber.format, connect: false,
      description: 'Only weeks with confirmed load data have a point. Confirmed bodyweight can contribute a zero.',
      emptyMessage: 'No recorded external-load volume in this period.',
    }));
}

export function trainingVolumeView() {
  let sessions = [];
  let comparable = [];
  let choseExercise = false;
  const exercises = exerciseLoadOptions();
  const period = select([['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']], '30');
  const exercise = select(exercises.map(({key, name, workouts}) => [key, `${name} · ${workouts.join(', ')}`]), exercises[0].key);
  const configuration = select([['1', 'One kettlebell'], ['2', 'Two kettlebells'], ['bodyweight', 'Bodyweight']], '1');
  const volume = el('div');
  const progression = el('div');
  const root = section('Training Volume',
    el('label', {}, 'Training Volume period', period),
    el('p', {}, 'Recorded volume multiplies known repetitions by confirmed external load. Mechanical work, energy expenditure and muscle growth require other measurements.'),
    volume,
    el('details', {}, el('summary', {}, 'Exercise load progression'),
      el('label', {}, 'Exercise', exercise), el('label', {}, 'Equipment', configuration), progression));
  root.classList.add('training-volume');

  function renderProgression() {
    const summary = summarizeExerciseLoads(comparable, exercise.value, configuration.value);
    if (!summary.points.length) {
      progression.replaceChildren(el('p', {}, 'No confirmed loads for this exercise and equipment in the selected period.'));
      return;
    }
    let change = 'Unavailable from one session';
    if (summary.points.length > 1) {
      change = summary.change === null ? 'Unavailable from a zero baseline' :
        `${summary.change > 0 ? '+' : ''}${number.format(summary.change)}%`;
    }
    progression.replaceChildren(
      el('dl', {className: 'progress-overview'},
        metric('First confirmed weight', asLoad(summary.first)),
        metric('Latest confirmed weight', asLoad(summary.latest)),
        metric('Highest confirmed weight', asLoad(summary.highest)),
        metric('Load change', change), metric('Comparable recorded sessions', number.format(summary.points.length))),
      progressSeriesChart(summary.points.map(({date, day, totalKg}) => ({date, day, value: totalKg})), {
        title: 'Confirmed exercise load', format: asLoad, axisFormat: compactNumber.format,
        description: 'Each point shows the confirmed total external load for one session.',
      }));
  }

  function render() {
    const summary = summarizeTrainingVolume(sessions, period.value === 'all' ? null : Number(period.value));
    comparable = summary.sessions;
    if (!choseExercise) {
      const firstLoad = comparable.find(({result}) => result.loads.length)?.result.loads[0];
      if (firstLoad) {
        exercise.value = firstLoad.key;
        configuration.value = firstLoad.configuration;
      }
    }
    volume.replaceChildren(volumeSummary(summary));
    renderProgression();
  }

  period.addEventListener('change', render);
  for (const input of [exercise, configuration]) {
    input.addEventListener('change', () => { choseExercise = true; renderProgression(); });
  }
  return {root, update(nextSessions) { sessions = nextSessions; render(); }};
}
