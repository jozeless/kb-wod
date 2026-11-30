import { summarizeMuscleBalance } from '../domain/muscle-balance.js';
import { el } from './components.js';
import { section } from './progress-cards.js';

const periods = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']];
const regionKeys = {upper: 'U', core: 'C', lower: 'L'};
const number = new Intl.NumberFormat();
const svgNamespace = 'http://www.w3.org/2000/svg';

function svgElement(name, attrs, text) {
  const node = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

function bodySilhouette() {
  const svg = svgElement('svg', {viewBox: '0 0 124 184', class: 'balance-silhouette', role: 'img',
    'aria-label': 'Body regions. U for upper body, C for core, L for lower body.'});
  svg.append(
    svgElement('circle', {class: 'balance-head', cx: 62, cy: 16, r: 12}),
    svgElement('path', {class: 'balance-upper', d: 'M54 31H70L89 39L107 77L100 92H91L93 77L82 59L81 75H43L42 59L31 77L33 92H24L17 77L35 39Z'}),
    svgElement('path', {class: 'balance-core', d: 'M43 78H81L77 106H47Z'}),
    svgElement('path', {class: 'balance-lower', d: 'M47 109H77L83 132L79 173L83 181H65L62 139L59 181H41L45 173L41 132Z'}),
    ...[['upper', 55], ['core', 93], ['lower', 124]].map(([id, y]) =>
      svgElement('text', {x: 62, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'aria-hidden': 'true'}, regionKeys[id])),
  );
  return svg;
}

function balanceCharts(distribution) {
  const rows = el('div', {className: 'balance-regions'}, ...distribution.map(({id, label, percentage}) =>
    el('div', {className: `balance-region balance-${id}`},
      el('div', {className: 'balance-region-label'}, el('strong', {}, `${regionKeys[id]} · ${label}`), el('span', {}, `${percentage}%`)),
      el('progress', {max: 100, value: percentage, 'aria-label': `${label} share`, 'aria-valuetext': `${percentage}%`}))));

  const alt = distribution.map(({label, percentage}) => `${label} ${percentage}%`).join(', ');
  const stack = el('div', {className: 'balance-stack', role: 'img', 'aria-label': `Combined distribution. ${alt}.`},
    ...distribution.filter(({percentage}) => percentage > 0).map(({id, percentage}) =>
      el('span', {className: `balance-${id}`, style: `inline-size:${percentage}%`, 'aria-hidden': 'true'},
        percentage >= 10 ? regionKeys[id] : null)));

  return el('div', {},
    el('div', {className: 'balance-charts'}, bodySilhouette(), rows),
    el('p', {className: 'balance-stack-label'}, 'Combined distribution'), stack);
}

export function muscleBalanceView() {
  let sessions = [];
  const period = el('select', {}, ...periods.map(([value, label]) => el('option', {value}, label)));
  period.value = '30';
  const results = el('div');
  const root = section('Muscle Balance', el('label', {}, 'Muscle Balance period', period), results,
    el('details', {}, el('summary', {}, 'How Muscle Balance is calculated'),
      el('p', {}, 'Each completed round contributes the prescribed repetitions of every exercise in the saved circuit. Fixed coefficients divide those repetitions across the three regions. Additional repetitions lack an exercise label in saved results and are left out.'),
      el('p', {}, 'These percentages estimate the distribution of recorded exercise activity. Muscle growth, strength, muscle activation and mechanical workload require measurements outside this estimate. Actual kettlebell weight is unavailable to this calculation.')));
  root.classList.add('muscle-balance');

  function render() {
    const days = period.value === 'all' ? null : Number(period.value);
    const {selectedSessions, analyzedSessions, excludedSessions, unattributedReps, distribution, insight} =
      summarizeMuscleBalance(sessions, days);
    const empty = !sessions.length ? 'No saved workout sessions.' :
      !selectedSessions ? 'No saved workout sessions in this period.' :
      !analyzedSessions ? 'There is insufficient compatible exercise data in this period.' :
      'The analyzed sessions have no completed rounds.';
    results.replaceChildren(el('p', {}, `Analyzed sessions: ${number.format(analyzedSessions)}`));
    if (excludedSessions) {
      const count = number.format(excludedSessions);
      const label = excludedSessions === 1 ? 'saved session was' : 'saved sessions were';
      results.append(el('p', {}, `${count} ${label} excluded because the workout circuit or results could not be reconstructed.`));
    }
    if (unattributedReps) {
      const count = number.format(unattributedReps);
      const label = unattributedReps === 1 ? 'additional repetition was' : 'additional repetitions were';
      results.append(el('p', {}, `${count} ${label} left out because the exercise was unrecorded.`));
    }
    if (distribution) results.append(balanceCharts(distribution), el('p', {className: 'balance-insight'}, insight));
    else results.append(el('p', {}, empty));
  }

  period.addEventListener('change', render);
  return {
    root,
    update(nextSessions) {
      sessions = nextSessions;
      render();
    },
  };
}
