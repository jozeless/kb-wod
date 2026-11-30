import { trainingVolumeSessions } from '../domain/training-volume.js';
import { trainingVolumeView } from './training-volume.js';
import { completedSessions, monthlyOverview, shiftMonth } from '../domain/progress-analytics.js';
import { workoutRepetitionSessions } from '../domain/session-repetitions.js';
import { muscleBalanceSessions } from '../domain/muscle-balance.js';
import { muscleBalanceView } from './muscle-balance.js';
import { analyzeHallOfFame } from '../domain/hall-of-fame.js';
import { hallOfFameView } from './hall-of-fame.js';
import { workoutPerformanceSessions } from '../domain/workout-performance.js';
import { workoutPerformanceView } from './workout-performance.js';
import { duration, localDay, metric, monthlyCalendar, section, weeklyConsistencyView } from './progress-cards.js';
import { weeklyGoalKey } from '../storage/weekly-goal.js';
import { listSessions } from '../storage/session-store.js';
import { canReadLocal, currentUserId } from '../cloud/identity.js';
import { auth, sync } from '../cloud/runtime.js';
import { authKey } from '../cloud/auth.js';
import { el, button, heading, emptyState } from './components.js';

export function progressView() {
  const now = new Date(); let month = {year: now.getFullYear(), month: now.getMonth() + 1}, overview = null;
  let disposed = false, generation = 0, owner = currentUserId(), performanceSessions = [];
  const root = el('div', {className: 'hm-progress'}), content = el('div', {className: 'progress-content', 'aria-live': 'polite'});
  const performance = workoutPerformanceView();
  const hall = hallOfFameView();
  const balance = muscleBalanceView();
  const volume = trainingVolumeView();
  const weekly = weeklyConsistencyView(summary => hall.update(analyzeHallOfFame(summary, performanceSessions)));
  const monthTitle = el('h2', {id: 'progress-month'});
  const previous = button('← Previous month', () => changeMonth(-1), true), next = button('Next month →', () => changeMonth(1), true);
  const navigation = el('div', {className: 'progress-month-nav', 'aria-label': 'Month navigation'}, previous, monthTitle, next);
  root.append(heading('YOUR TRAINING', 'Progress', 'From saved completed sessions visible to your current account.'), navigation, content);
  function render() {
    monthTitle.textContent = localDay(`${month.year}-${String(month.month).padStart(2, '0')}-01`).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
    if (!overview) return;
    const monthly = section('Monthly overview', el('dl', {className: 'progress-overview'}, metric('Completed workouts', overview.workouts),
      metric('Active duration', overview.workouts ? duration(overview.activeDurationMs) : 'No sessions'), metric('Active days', overview.activeDays), metric('Active weeks', overview.activeWeeks)));
    if (!overview.workouts) monthly.append(emptyState('No completed workouts this month', 'Only saved completed sessions count. Your weekly plan and unfinished drafts do not add training days.'));
    if (overview.missingDurations) monthly.append(el('p', {className: 'progress-notice'}, `Active duration is recorded for ${overview.durationSessions} of ${overview.workouts} sessions. ${overview.missingDurations} missing or invalid duration ${overview.missingDurations === 1 ? 'entry is' : 'entries are'} excluded.`));
    content.replaceChildren(monthly, weekly.root, monthlyCalendar(overview.weeks), performance.root, hall.root, balance.root, volume.root);
  }
  async function load() {
    const ticket = ++generation, identity = currentUserId(); owner = identity;
    overview = null; performanceSessions = []; content.replaceChildren(el('p', {role: 'status'}, 'Loading saved sessions…')); content.setAttribute('aria-busy', 'true'); render();
    try {
      const records = await listSessions();
      if (disposed || ticket !== generation || identity !== currentUserId()) return;
      const sessions = completedSessions(records, canReadLocal);
      overview = monthlyOverview(sessions, month);
      performanceSessions = workoutPerformanceSessions(records, canReadLocal);
      performance.update(performanceSessions);
      const repetitions = workoutRepetitionSessions(records, canReadLocal);
      balance.update(muscleBalanceSessions(repetitions));
      volume.update(trainingVolumeSessions(repetitions));
      weekly.update(sessions, identity);
      render();
    } catch {
      if (disposed || ticket !== generation || identity !== currentUserId()) return;
      content.replaceChildren(emptyState('Progress unavailable', 'Saved session storage could not be read. Your data has not been changed.'), button('Retry loading sessions', () => void load(), true));
    } finally { if (!disposed && ticket === generation) content.removeAttribute('aria-busy'); }
  }
  function changeMonth(delta) { month = shiftMonth(month, delta); void load(); }
  const offAuth = auth.subscribe(() => { if (owner !== currentUserId()) { void load(); } });
  const offSync = sync.subscribe(() => void load());
  const refresh = () => void load();
  const storageChanged = event => {
    if (event.key === authKey || event.key === null) { void load(); }
    else if (event.key === weeklyGoalKey(currentUserId())) weekly.refresh();
  };
  window.addEventListener('kb-session-change', refresh);
  window.addEventListener('storage', storageChanged);
  void load();
  return {root, dispose() { disposed = true; generation++; weekly.dispose(); offAuth(); offSync(); window.removeEventListener('kb-session-change', refresh); window.removeEventListener('storage', storageChanged); content.replaceChildren(); overview = null; performanceSessions = []; }};
}
