import { el } from './components.js';

const icons = {
  consistency: 'M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 10 2.5 2.5L16 12',
  calendar: 'M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 9h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01',
  performance: 'M4 4v16h16M7 15l4-4 3 2 6-7m-5 0h5v5',
  records: 'M8 4h8v6a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8',
  balance: 'M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-7 3 4 1h6l4-1m-9 1-1 5-2 4m7-9 1 5 2 4m-8-4h6',
  volume: 'M2 12h3m14 0h3M9 12h6M5 8h4v8H5zM15 8h4v8h-4z',
};

function icon(path, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', className);
  const line = document.createElementNS(svg.namespaceURI, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

export function progressAccordion(id, title, symbol, content) {
  const headerId = `progress-${id}-toggle`;
  const panelId = `progress-${id}-panel`;
  const panel = el('div', {className: 'progress-panel-body', id: panelId, role: 'region',
    'aria-labelledby': headerId, hidden: ''}, content);
  const header = el('button', {className: 'progress-accordion-toggle', type: 'button', id: headerId,
    'aria-expanded': 'false', 'aria-controls': panelId, onClick() {
      const expanded = panel.hidden;
      panel.hidden = !expanded;
      header.setAttribute('aria-expanded', String(expanded));
    }},
  icon(icons[symbol], 'progress-section-icon'), el('span', {}, title), icon('m6 9 6 6 6-6', 'progress-chevron'));
  return el('div', {className: 'progress-section progress-accordion'},
    el('h2', {}, header), panel);
}
