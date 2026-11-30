import { libraryWorkouts } from '../data/catalog.js';
import { formatRoundTime } from '../domain/round-amrap-results.js';
import { summarizeWorkoutPerformance } from '../domain/workout-performance.js';
import { el } from './components.js';
import { progressSeriesChart } from './progress-chart.js';

const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 1});
const fullDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'});
const modes = [
  ['completedRounds', 'Completed rounds'],
  ['averageRoundTimeMs', 'Average round time'],
];

function selector(title, options, selected) {
  const input = el('select');
  for (const [value, label] of options) input.append(el('option', {value}, label));
  input.value = selected;
  return {input, label: el('label', {}, title, input)};
}

function performanceChart(points, mode) {
  const timed = mode === 'averageRoundTimeMs';
  return progressSeriesChart(points.filter(point => point[mode] !== null).map(point =>
    ({date: point.date, day: point.day, value: point[mode]})), {
    title: timed ? 'Average round time' : 'Completed rounds',
    format: timed ? formatRoundTime : String,
    unit: timed ? 1000 : 1,
    description: timed ? 'Average round time per session. Lower times indicate faster rounds.' : 'Completed rounds per session. The highlighted point is the latest result.',
    emptyMessage: 'No valid round times are recorded for this selection.',
  });
}

function performanceMetrics(summary) {
  const {points, first, latest, best, averageRounds, fastestRoundMs, improvementPercent} = summary;
  const timed = value => value === null ? 'Not recorded' : formatRoundTime(value);
  const resultDate = point => fullDate.format(point.date);
  const rounds = point => `${point.completedRounds} ${point.completedRounds === 1 ? 'round' : 'rounds'}`;
  let improvement = 'Unavailable with a zero starting result';
  if (points.length === 1) improvement = 'Unavailable with one session';
  else if (improvementPercent === 0) improvement = 'Unchanged (0%)';
  else if (improvementPercent !== null) {
    improvement = `${improvementPercent > 0 ? 'Up' : 'Down'} ${number.format(Math.abs(improvementPercent))}%`;
  }
  const metrics = [
    ['Completed sessions', points.length],
    ['First recorded result', rounds(first), resultDate(first)],
    ['Latest recorded result', rounds(latest), resultDate(latest)],
    ['Best recorded result', rounds(best), resultDate(best)],
    ['Average completed rounds', number.format(averageRounds)],
    ['Fastest recorded round', timed(fastestRoundMs)],
    ['Latest session average round time', timed(latest.averageRoundTimeMs)],
    ['Completed-round improvement', improvement],
  ];
  return el('dl', {className: 'progress-overview progress-performance-metrics'}, ...metrics.map(([label, value, detail]) =>
    el('div', {className: 'progress-metric'}, el('dt', {}, label), el('dd', {}, String(value),
      detail ? el('small', {}, detail) : null))));
}

export function workoutPerformanceView() {
  const workout = selector('Workout', libraryWorkouts.map(({id, name}) => [id, name]), libraryWorkouts[0].id);
  const duration = selector('Workout duration', [], '');
  const durationControl = el('div', {hidden: ''}, duration.label);
  const period = selector('Period', [['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']], 'all');
  const mode = selector('Chart metric', modes, 'completedRounds');
  const results = el('div');
  const root = el('section', {className: 'progress-section workout-performance', 'aria-label': 'Workout Performance'},
    el('h2', {}, 'Workout Performance'),
    el('div', {className: 'progress-performance-filters'}, workout.label, durationControl, period.label, mode.label),
    results);
  let sessions = [];
  let durations = [];
  function render() {
    if (!durations.length) {
      results.replaceChildren(el('p', {}, 'No recorded sessions for this workout.'));
      return;
    }
    const summary = summarizeWorkoutPerformance(sessions, {workoutId: workout.input.value,
      durationSeconds: Number(duration.input.value), periodDays: period.input.value === 'all' ? null : Number(period.input.value)});
    if (!summary.points.length) {
      results.replaceChildren(el('p', {}, 'No results within the selected period.'));
      return;
    }
    results.replaceChildren(performanceMetrics(summary), performanceChart(summary.points, mode.input.value));
  }
  function refreshDurations(previous) {
    const definition = libraryWorkouts.find(({id}) => id === workout.input.value);
    durations = [...new Set(sessions.filter(session => session.workoutId === definition.id).map(session => session.durationSeconds))].sort((a, b) => b - a);
    duration.input.replaceChildren(...durations.map(value => el('option', {value}, `${value / 60} min`)));
    duration.input.value = durations.includes(previous) ? previous : durations[0] ?? '';
    durationControl.hidden = !definition.historicalDurations || !durations.length;
    render();
  }

  workout.input.addEventListener('change', () => refreshDurations());
  for (const input of [duration.input, period.input, mode.input]) input.addEventListener('change', render);
  return {root, update(nextSessions) {
    sessions = nextSessions;
    refreshDurations(Number(duration.input.value));
  }};
}
