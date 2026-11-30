import { formatRoundTime } from '../domain/round-amrap-results.js';
import { el } from './components.js';
import { dayLabel, duration, metric } from './progress-cards.js';

const count = new Intl.NumberFormat();
const quantity = (value, unit) => `${count.format(value)} ${value === 1 ? unit : `${unit}s`}`;

function medalIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [name, attributes] of [
    ['path', {class: 'medal-ribbon', d: 'M9 3h18l-4 15H13z'}],
    ['circle', {class: 'medal-face', cx: 18, cy: 23, r: 10}],
    ['path', {class: 'medal-star', d: 'm18 17 1.7 3.5 3.9.6-2.8 2.7.6 3.9-3.4-1.9-3.4 1.9.6-3.9-2.8-2.7 3.9-.6z'}],
  ]) {
    const node = document.createElementNS(svg.namespaceURI, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    svg.append(node);
  }
  return svg;
}

function workoutCard({name, durations}) {
  return el('section', {className: 'hall-workout', 'aria-label': `${name} workout records`},
    el('h3', {}, name),
    ...durations.map(({durationSeconds, best, fastest}) =>
      el('section', {className: 'hall-duration', 'aria-label': `${durationSeconds / 60}-minute sessions`},
        el('h4', {}, `${durationSeconds / 60}-minute sessions`),
        best ? el('dl', {className: 'progress-overview'},
          metric('Highest completed rounds', best.completedRounds),
          metric('Rounds record date', best.date.toLocaleDateString()),
          ...(fastest ? [
            metric('Fastest recorded round', formatRoundTime(fastest.durationMs)),
            metric('Fastest round date', new Date(fastest.startedAt).toLocaleDateString()),
            metric('Round number', fastest.roundNumber),
          ] : [])) : el('p', {}, 'No recorded sessions.'),
        !fastest ? el('p', {}, 'Round times not recorded') : null)));
}

function achievementMedal({name, required, unlocked}) {
  const status = unlocked ? 'Unlocked' : 'Locked';
  const requirement = quantity(required, 'saved workout');
  return el('li', {className: unlocked ? 'hall-medal is-unlocked' : 'hall-medal',
    'aria-label': `${name} · ${status} · ${requirement} required`},
    medalIcon(), el('div', {}, el('strong', {}, name), el('span', {}, status), el('span', {}, requirement)));
}

export function hallOfFameView() {
  const lifetime = el('div');
  const workouts = el('div', {className: 'hall-workouts'});
  const achievements = el('div');
  const root = el('section', {className: 'progress-section hall-of-fame', 'aria-label': 'Hall of Fame'},
    el('header', {}, el('h2', {}, 'Hall of Fame'), el('p', {}, 'Your best. Your legacy.')),
    lifetime,
    el('details', {open: ''}, el('summary', {}, 'Workout Records'), workouts),
    el('details', {open: ''}, el('summary', {}, 'Achievements'), achievements));

  return {
    root,
    update(summary) {
      const {mostActiveWeek, nextAchievement} = summary;
      const metrics =
        el('dl', {className: 'progress-overview'},
          metric('Lifetime completed workouts', count.format(summary.workouts)),
          metric('Total recorded training time', duration(summary.totalDurationMs)),
          metric('Longest weekly goal streak', quantity(summary.longestStreak, 'week')),
          metric('Most active calendar week', mostActiveWeek ?
            `${quantity(mostActiveWeek.activeDays, 'day')} · Week of ${dayLabel(mostActiveWeek.start)}` : 'No recorded weeks'));
      lifetime.replaceChildren(metrics);
      if (summary.durationSessions < summary.workouts) lifetime.append(
        el('p', {}, `Training time is recorded for ${count.format(summary.durationSessions)} of ${count.format(summary.workouts)} workouts.`));
      workouts.replaceChildren(...summary.workoutRecords.map(workoutCard));
      achievements.replaceChildren(
        el('p', {className: 'hall-next-achievement'}, nextAchievement ?
          `Next achievement · ${nextAchievement.name} · ${quantity(nextAchievement.remaining, 'workout')} remaining` : 'All eight achievements unlocked.'),
        el('ul', {className: 'hall-medals', 'aria-label': 'Workout count achievements'},
          ...summary.achievements.map(achievementMedal)));
    },
  };
}
