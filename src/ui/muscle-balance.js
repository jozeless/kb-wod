import { summarizeMuscleBalance } from '../domain/muscle-balance.js';
import { el } from './components.js';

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
  const svg = svgElement('svg', {
    viewBox: '0 0 120 256', class: 'balance-silhouette', role: 'img',
    'aria-label': 'Front view of the upper body, core, and lower body training regions.',
  });
  const path = (className, d) => svgElement('path', {class: className, d});

  svg.append(
    // Head, neck, and hair
    path('balance-head', 'M49 18C46 16 45 21 47 25Q48 28 51 29L50 40L60 49L70 40L69 29Q72 28 73 25C75 21 74 16 71 18C71 7 66 5 60 5C53 5 49 9 49 18Z'),
    path('balance-shadow', 'M48 20L47 12L45 9L49 6L48 4L54 4L56 2C66 1 74 5 74 14L72 22L70 15L68 10Q61 14 53 11L51 14L50 22ZM50 28Q55 36 60 36Q65 36 70 28L69 37L60 44L51 37Z'),
    path('balance-shadow', 'M52 18Q55 16 58 18L58 20Q55 19 52 20ZM62 18Q65 16 68 18V20Q65 19 62 20ZM58 26H62L60 28ZM56 30Q60 28 64 30Q60 32 56 30Z'),
    // Core, including the obliques
    path('balance-core', 'M39 70Q51 72 60 64Q69 72 81 70L82 81Q80 87 78 92L79 105L69 114Q60 119 51 114L41 105L42 92Q40 87 38 81Z'),
    path('balance-shadow', 'M60 72L62 80L72 81L75 75L74 84L73 97L70 111L69 101L62 101L60 107L58 101H51L50 111L47 97L46 84L45 75L48 81L58 80ZM49 84L50 89H59V83ZM61 83V89H70L71 84ZM50 92L51 98H59V92ZM61 92V98H69L70 92Z'),
    path('balance-shadow', 'M40 80L46 85L41 83ZM80 80L74 85L79 83ZM43 93L50 100L46 98ZM77 93L70 100L74 98Z'),
  );

  // Mirror the shoulder, arm, and leg contours across the front view.
  for (const transform of ['translate(0 0)', 'translate(120 0) scale(-1 1)']) {
    const side = svgElement('g', {transform});
    side.append(
      path('balance-upper', 'M51 36L60 46L60 68C54 75 43 75 37 69Q35 65 34 62Q31 67 25 69Q22 72 20 77C18 67 18 61 22 55Q26 47 37 46Q43 41 51 38Z'),
      path('balance-upper', 'M34 66C36 72 34 84 29 90C25 95 25 98 25 102C24 109 18 112 16 119L13 125Q16 128 17 132L18 139Q17 143 14 140L12 135Q10 139 12 142L16 146Q17 149 14 149L8 145L5 139Q4 137 6 129C4 126 7 120 7 115C7 104 8 98 13 91Q16 87 16 82C15 75 19 70 23 68Q22 73 22 77C25 70 30 66 34 66Z'),
      path('balance-shadow', 'M40 48Q53 46 58 52Q51 50 40 48ZM27 62Q30 53 40 51Q32 55 27 62ZM33 65Q44 77 58 69Q48 79 37 73ZM17 84Q20 92 27 90Q22 95 21 100Q20 94 17 84ZM12 116Q14 108 20 103Q17 111 12 116Z'),
      path('balance-highlight', 'M22 61Q25 51 34 49Q27 53 22 61ZM12 105Q11 98 16 95Q14 100 12 105Z'),
      path('balance-lower', 'M42 105Q51 114 60 114L60 132C58 137 59 147 55 155Q53 161 53 167C52 175 49 179 48 185C47 190 51 197 50 205C49 211 44 216 43 223Q40 229 42 233Q43 236 41 239L44 246Q45 249 41 250Q42 254 36 254H29Q24 253 26 250L31 245Q34 241 34 237Q32 234 34 230Q34 222 31 214C27 205 26 197 30 190Q34 183 34 178Q35 173 34 168C32 159 28 154 29 145C30 134 34 129 36 119Q38 110 42 105Z'),
      path('balance-shadow', 'M47 117Q54 122 57 130L60 132L59 142Q57 133 47 117ZM47 132Q53 142 52 151Q49 142 47 132ZM38 165Q38 152 45 141Q41 155 38 165ZM35 171Q39 176 43 172Q46 169 47 166Q47 173 52 175Q47 175 43 180Q38 177 35 171ZM35 180Q39 188 45 181Q44 186 39 190ZM39 214Q39 205 42 197Q43 209 46 213L43 224Q42 217 39 214Z'),
      path('balance-highlight', 'M33 145Q33 135 38 130Q35 138 33 145ZM31 206Q28 197 33 191Q31 198 31 206Z'),
    );
    svg.append(side);
  }

  for (const [region, y] of [['upper', 60], ['core', 95], ['lower', 151]]) {
    svg.append(svgElement('text', {x: 54, y, 'text-anchor': 'middle', 'aria-hidden': 'true'}, regionKeys[region]));
  }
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
  const root = el('div', {className: 'muscle-balance'}, el('label', {}, 'Muscle Balance period', period), results,
    el('details', {}, el('summary', {}, 'How Muscle Balance is calculated'),
      el('p', {}, 'Each completed round contributes the prescribed repetitions of every exercise in the saved circuit. Fixed coefficients divide those repetitions across the three regions. Additional repetitions lack an exercise label in saved results and are left out.'),
      el('p', {}, 'These percentages estimate the distribution of recorded exercise activity. Muscle growth, strength, muscle activation and mechanical workload require measurements outside this estimate. Actual kettlebell weight is unavailable to this calculation.')));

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
