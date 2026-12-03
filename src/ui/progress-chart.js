import { el } from './components.js';

const shortDate = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});
const fullDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'});
const lowercaseFirst = text => text.charAt(0).toLowerCase() + text.slice(1);

function svgNode(name, attributes, content) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (content !== undefined) node.textContent = content;
  return node;
}

export function progressSeriesChart(points, {
  title, description, format = String, axisFormat = format, unit = 1,
  dateLabel = 'Session date', connect = true, dateFormat = fullDate,
  emptyMessage = 'No recorded values for this selection.',
}) {
  const measured = points.filter(point => point.value !== null);
  const table = seriesTable(points, measured.at(-1), {title, format, dateLabel, dateFormat});
  if (!measured.length) return el('div', {}, el('p', {}, emptyMessage), points.length ? table : null);
  const svg = svgNode('svg', {class: 'progress-chart', viewBox: '0 0 360 174', role: 'img',
    'aria-label': `${title} by ${lowercaseFirst(dateLabel)}. ${measured.length} plotted. Latest plotted value ${format(measured.at(-1).value)}.`});
  const left = 48, right = 318, top = 12, bottom = 135;
  const maximum = measured.reduce((max, point) => Math.max(max, point.value), 0);
  const step = Math.max(1, Math.ceil(maximum / (4 * unit))) * unit;
  const y = value => bottom - value / (4 * step) * (bottom - top);
  const lastIndex = points.length - 1;
  const firstDate = points[0].date;
  const dateSpan = points[lastIndex].date - firstDate;
  function x(index) {
    if (lastIndex === 0) return (left + right) / 2;
    const fraction = dateSpan ? (points[index].date - firstDate) / dateSpan : index / lastIndex;
    return left + fraction * (right - left);
  }

  svg.append(svgNode('path', {class: 'progress-axis', d: `M${left} ${top} V${bottom} H${right}`}));
  for (let tick = 0; tick <= 4; tick++) {
    const value = tick * step;
    svg.append(svgNode('text', {x: left - 7, y: y(value), 'text-anchor': 'end', 'dominant-baseline': 'middle'}, axisFormat(value)));
  }
  if (connect && measured.length > 1 && measured.length === points.length) svg.append(svgNode('polyline', {class: 'progress-line',
    points: points.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')}));

  for (const [index, point] of points.entries()) {
    if (point.value === null) continue;
    const latest = point === measured.at(-1);
    const marker = svgNode('circle', {cx: x(index), cy: y(point.value), r: latest ? 6 : 4,
      class: latest ? 'progress-latest-point' : 'progress-point'});
    marker.append(svgNode('title', {}, `${dateFormat.format(point.date)} · ${format(point.value)}${latest ? ' · Latest plotted result' : ''}`));
    svg.append(marker);
  }
  const middleIndex = points.findIndex((point, index) =>
    point.day !== points[0].day && point.day !== points[lastIndex].day &&
    x(index) >= left + (right - left) / 3 && x(index) <= right - (right - left) / 3);
  const ticks = new Set([0, ...(middleIndex >= 0 ? [middleIndex] : []), lastIndex]);
  let previousDay;
  for (const index of ticks) {
    const point = points[index];
    if (point.day === previousDay) continue;
    svg.append(svgNode('text', {x: x(index), y: bottom + 19, 'text-anchor': 'middle'}, shortDate.format(point.date)));
    previousDay = point.day;
  }
  svg.append(svgNode('text', {x: (left + right) / 2, y: 172, 'text-anchor': 'middle'}, dateLabel));

  return el('figure', {className: 'progress-performance-chart'}, el('figcaption', {}, description), svg,
    measured.length === 1 ? el('p', {}, 'Only one result is available for this chart.') : null, table);
}

function seriesTable(points, latest, {title, format, dateLabel, dateFormat}) {
  const table = el('table', {},
    el('caption', {}, `${title} by ${lowercaseFirst(dateLabel)}, oldest first`),
    el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, dateLabel), el('th', {scope: 'col'}, title))));
  const body = el('tbody');
  for (const point of points) {
    body.append(el('tr', {}, el('th', {scope: 'row'}, dateFormat.format(point.date)),
      el('td', {}, point.value === null ? 'Not recorded' : format(point.value),
        point === latest ? ' · Latest plotted result' : null)));
  }
  table.append(body);
  return el('details', {}, el('summary', {}, 'View chart data'), table);
}
