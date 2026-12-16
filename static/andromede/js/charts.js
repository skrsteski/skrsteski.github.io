// Shared chart settings for the Wayfinder pages, so every chart has the same fonts, grid and colours.
// A page loads Plotly, then this file, then its own script that reads its results.json and draws.

const PLOT_CONFIG = {
  responsive: true,
  displaylogo: false,
  displayModeBar: false,
};

const AXIS_TICK_FONT = { size: 16 };

const PLOT_LAYOUT = {
  autosize: true,
  height: 300,
  margin: { l: 54, r: 16, t: 12, b: 50 },
  font: { family: 'Noto Sans, sans-serif', color: '#262626', size: 16 },
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  hoverlabel: { bgcolor: '#ffffff', bordercolor: '#262626', font: { color: '#262626' } },
  xaxis: { gridcolor: '#e5e5e5', zerolinecolor: '#a3a3a3', automargin: true, tickangle: 0, tickfont: AXIS_TICK_FONT },
  yaxis: { gridcolor: '#e5e5e5', zerolinecolor: '#a3a3a3', automargin: true, tickfont: AXIS_TICK_FONT },
};

// One colour per series, in this order; a series keeps its colour on every chart of a page.
const SERIES_COLORS = ['#2563eb', '#d97706', '#16a34a', '#7c3aed', '#f43f5e'];

// Small drawings made without a chart library. Each is as wide as its container in pixels, so its
// labels keep their size on a phone.

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgElement(name, attributes, text) {
  const node = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  if (text !== undefined) node.textContent = text;
  return node;
}

// The width of a number in chart text (16px Noto Sans): 9.2px a digit, 4.3px a point.
const numberWidth = (text) => text.length * 9.2 - (text.split('.').length - 1) * 4.9;

// The space kept free between two labels of an axis.
const LABEL_GAP = 12;

// One dot per value, stacked in columns of equal width along one axis.
function drawDots(container, values, { from, to, bin, ticks, format, label }) {
  const width = Math.min(container.clientWidth, 960);
  const left = 16;
  const right = 16;
  const radius = width < 520 ? 2.8 : 4.5;
  const pitch = radius * 2 + 2;
  const columns = new Map();
  values.forEach((value) => {
    const column = Math.min(Math.floor((value - from) / bin), Math.ceil((to - from) / bin) - 1);
    columns.set(column, (columns.get(column) || 0) + 1);
  });
  const base = Math.max(...columns.values()) * pitch + 12;
  const scale = (value) => left + (value - from) / (to - from) * (width - left - right);

  const svg = svgElement('svg', { viewBox: `0 0 ${width} ${base + 50}`, class: 'dots' });
  svg.appendChild(svgElement('line', { x1: left, x2: width - right, y1: base, y2: base, class: 'dots-axis' }));
  ticks.forEach((tick) => {
    svg.appendChild(svgElement('line', { x1: scale(tick), x2: scale(tick), y1: base, y2: base + 5, class: 'dots-axis' }));
    svg.appendChild(svgElement('text', { x: scale(tick), y: base + 21, class: 'dots-tick' }, format(tick)));
  });
  svg.appendChild(svgElement('text', { x: width / 2, y: base + 43, class: 'dots-tick' }, label));
  columns.forEach((count, column) => {
    const x = scale(from + (column + 0.5) * bin);
    for (let row = 0; row < count; row += 1) {
      svg.appendChild(svgElement('circle', { cx: x, cy: base - radius - 3 - row * pitch, r: radius, class: 'dots-dot' }));
    }
  });
  container.appendChild(svg);
}

// One horizontal bar per row with a count axis. A row may carry `of`: the bar then shows `value`
// in full colour inside a lighter bar of length `of`, and its label reads "value of of". Charts
// shown side by side are given the same `names` width and the same `max`, so their bars line up.
function drawBars(container, rows, { label, names: given, max, height: tall }) {
  const width = Math.min(container.clientWidth, 960);
  const names = given ?? Math.max(...rows.map((row) => row.label.length)) * 8.9 + 14;
  const right = 70;
  const height = tall ?? rows.length * 30;
  const pitch = height / rows.length;
  const largest = max ?? Math.max(...rows.map((row) => row.of ?? row.value));
  // At most five ticks, each a label and a gap from the next, so a short axis keeps only 0, the round
  // maximum and perhaps its middle.
  const sizes = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  const step = sizes.find((size) => {
    const end = Math.ceil(largest / size) * size;
    return largest / size <= 4 && size / end * (width - names - right) >= numberWidth(String(end)) + LABEL_GAP;
  }) ?? sizes.find((size) => size >= largest);
  const top = Math.ceil(largest / step) * step;
  const scale = (value) => names + value / top * (width - names - right);

  const svg = svgElement('svg', { viewBox: `0 0 ${width} ${height + 46}`, class: 'bars' });
  for (let tick = 0; tick <= top; tick += step) {
    svg.appendChild(svgElement('line', { x1: scale(tick), x2: scale(tick), y1: 0, y2: height, class: 'bars-grid' }));
    svg.appendChild(svgElement('text', { x: scale(tick), y: height + 18, class: 'dots-tick' }, String(tick)));
  }
  svg.appendChild(svgElement('text', { x: (names + width - right) / 2, y: height + 40, class: 'dots-tick' }, label));
  rows.forEach((row, index) => {
    const y = index * pitch + (pitch - 18) / 2;
    svg.appendChild(svgElement('text', { x: names - 10, y: y + 13, class: 'bars-name' }, row.label));
    if (row.of !== undefined) {
      svg.appendChild(svgElement('rect', { x: names, y, width: scale(row.of) - names, height: 18, rx: 2, class: 'bars-of' }));
    }
    svg.appendChild(svgElement('rect', { x: names, y, width: Math.max(scale(row.value) - names, 0), height: 18, rx: 2, class: 'bars-value' }));
    svg.appendChild(svgElement('text', { x: scale(row.of ?? row.value) + 8, y: y + 13, class: 'bars-count' },
      row.of === undefined ? String(row.value) : `${row.value} of ${row.of}`));
  });
  container.appendChild(svg);
}

// One colour per failure mode, in the order a page lists them; none is a model family's colour.
const MODE_COLORS = ['#d97706', '#0284c7', '#64748b', '#e11d48'];

function htmlElement(name, className, text) {
  const node = document.createElement(name);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function passBadge(model, passed) {
  const badge = htmlElement('span', passed ? 'outcome-passed' : 'outcome-failed');
  const mark = htmlElement('span', 'outcome-mark', passed ? '✓' : '×');
  mark.setAttribute('aria-hidden', 'true');
  badge.append(mark, model, htmlElement('span', 'is-sr-only', passed ? ' passes' : ' fails'));
  return badge;
}

function exampleTaskCard({ category, facts, title, badges }, requests) {
  const card = htmlElement('details', 'task-card stacked-task-card');
  const summary = document.createElement('summary');
  const meta = htmlElement('span', 'task-meta');
  const outcomes = htmlElement('span', 'task-outcome several with-marks');
  outcomes.append(...badges);
  // The models' outcomes close the first line, at the card's right edge.
  meta.append(htmlElement('span', 'task-team', category), htmlElement('span', 'task-facts', facts), outcomes);
  summary.append(
    meta,
    htmlElement('span', 'task-title', title),
    htmlElement('span', 'task-toggle'),
  );
  card.append(summary, requests);
  return card;
}

// A piece of text inside a mode's drawing: a lead in the colour of its tone and the row's caption.
function modeNote(className, row, lead = row.label) {
  const note = htmlElement('div', `${className} tone-${row.tone}`);
  note.append(htmlElement('strong', '', lead), htmlElement('span', '', row.caption));
  return note;
}

function modeMarks(className, row) {
  const marks = htmlElement('div', className);
  marks.innerHTML = `<i class="mark-${row.tone}"></i>`.repeat(row.count);
  return marks;
}

// The drawing of a failure mode follows the nature of its error, named by the mode's `kind`. Each takes the
// rows of the mode's picture, {label, count, tone, caption}, draws those that make its shape into the
// container and returns the rows left over, which are written under the drawing as what follows.
const MODE_DRAWINGS = {
  // More than was asked: what was asked up to a boundary, the extra beyond it, both counted.
  surplus(container, [asked, more, ...after]) {
    container.style.gridTemplateColumns = `minmax(min-content, ${asked.count}fr) minmax(min-content, ${more.count}fr)`;
    container.append(
      modeMarks('surplus-marks', asked), modeMarks('surplus-marks surplus-beyond', more),
      modeNote('mode-note', asked, `${asked.count} ${asked.label}`),
      modeNote('mode-note surplus-beyond', more, `${more.count} ${more.label}`),
    );
    return after;
  },

  // An error of timing: the events in order on a time axis. The events before the one that is missed stand
  // close together and the stretch up to it, which the agent does not wait, is the long dashed part. Labels
  // alternate above and below the axis, and each reaches as far as the next label on its side.
  timeline(container, rows) {
    const found = rows.findIndex((row) => row.tone === 'missed');
    const missed = found > 0 ? found : rows.length - 1;
    const tracks = [];
    const columns = rows.map((row, index) => {
      if (index === missed) tracks.push('1fr', '1fr');
      else if (index > 0) tracks.push('2.25rem');
      tracks.push('auto');
      return tracks.length;
    });
    container.style.gridTemplateColumns = tracks.join(' ');
    rows.forEach((row, index) => {
      const column = columns[index];
      if (index > 0) {
        const stretch = htmlElement('i', index === missed ? 'timeline-wait' : 'timeline-line');
        stretch.style.gridColumn = `${columns[index - 1] + 1} / ${column}`;
        container.appendChild(stretch);
      }
      const event = htmlElement('i', `timeline-event mark-${row.tone}`);
      event.style.gridColumn = column;
      const note = modeNote(`mode-note ${index % 2 ? 'timeline-below' : 'timeline-above'}`, row);
      if (index < missed) {
        const next = columns[index + 2];
        // A label before the wait stops at the middle of it when a later label on its side follows the wait.
        note.style.gridColumn = `${column} / ${next === undefined ? -1 : index + 2 >= missed ? columns[missed] - 1 : next}`;
      } else {
        note.classList.add('timeline-late');
        note.style.gridColumn = `${index === missed ? column - 1 : columns[index - 1] + 1} / ${column + 1}`;
      }
      container.append(event, note);
    });
    return [];
  },

  // Part of the work: one slot per item, filled where it was done and hollow where not, with the share.
  // The slots are the rows up to the last one that was missed.
  coverage(container, rows) {
    const last = rows.map((row) => row.tone).lastIndexOf('missed');
    const groups = rows.slice(0, last + 1);
    const done = groups.filter((row) => row.tone !== 'missed').reduce((sum, row) => sum + row.count, 0);
    const slots = htmlElement('div', 'coverage-slots');
    slots.innerHTML = groups.map((row) => `<i class="slot-${row.tone}"></i>`.repeat(row.count)).join('');
    const notes = htmlElement('div', 'coverage-notes');
    groups.forEach((row) => {
      // Each note is as wide as its slots.
      const note = modeNote('mode-note', row);
      note.style.flexGrow = row.count;
      notes.appendChild(note);
    });
    container.append(slots, htmlElement('strong', 'coverage-share', `${done} of ${groups.reduce((sum, row) => sum + row.count, 0)}`), notes);
    return rows.slice(last + 1);
  },

  // A wrong thing in place of the right one: what was expected and what was done, side by side and unequal.
  swap(container, [expected, done, ...after]) {
    const unequal = svgElement('svg', { viewBox: '0 0 20 20', class: 'swap-unequal', role: 'img', 'aria-label': 'is not' });
    unequal.appendChild(svgElement('path', { d: 'M3 7.5H17M3 12.5H17M13.5 3L6.5 17' }));
    container.append(modeNote('mode-note swap-panel', expected), unequal, modeNote('mode-note swap-panel', done));
    return after;
  },

  // Without a kind: one row of marks per row of the picture.
  rows(container, rows) {
    rows.forEach((row) => {
      const line = htmlElement('div', 'mode-row');
      line.append(htmlElement('span', 'mode-label', row.label), modeMarks('mode-marks', row), htmlElement('span', 'mode-caption', row.caption));
      container.appendChild(line);
    });
    return [];
  },
};

const STACKED_MODE_DRAWINGS = {
  surplus(container, [asked, extra, ...after]) {
    container.className = 'stacked-mode-surplus';
    [[asked, 'requested'], [extra, 'extra']].forEach(([row, label]) => {
      const note = modeNote('mode-note', row, `${row.count} ${label}`);
      const marks = modeMarks('stacked-mode-marks', row);
      marks.setAttribute('aria-hidden', 'true');
      note.appendChild(marks);
      container.appendChild(note);
    });
    return after;
  },
  // A scene in two lanes, time running from left to right: the agent above, the customer below. The agent sends
  // its e-mail, looks once and is gone; the customer is still writing, and the reply comes back to nobody. The
  // three moments are named under the scene, each below its place on the lanes.
  timeline(container, rows) {
    container.className = 'wait-scene';
    const envelope = (x, y) => `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" rx="1.5"/><path d="M${x - 6} ${y - 3.5} L${x} ${y + 1} L${x + 6} ${y - 3.5}"/>`;
    container.innerHTML = `<svg viewBox="0 0 600 124" role="img" aria-label="The agent sends an e-mail, checks for a reply seconds later and ends; the customer's reply arrives minutes later, unread.">
      <text class="wait-lane" x="2" y="40">Agent</text><text class="wait-lane" x="2" y="96">Customer</text>
      <path class="wait-gone" d="M184 36 H456"/><path class="wait-work" d="M70 36 H170"/>
      <path class="wait-writing" d="M70 92 H470"/>
      <path class="wait-out" d="M70 49 V80 M65 74 L70 81 L75 74"/>
      <path class="wait-back" d="M470 79 V48 M465 54 L470 47 L475 54"/>
      <circle class="wait-sent" cx="70" cy="36" r="12"/><g class="wait-glyph">${envelope(70, 36)}</g>
      <circle class="wait-look" cx="170" cy="36" r="12"/><g class="wait-glyph"><circle cx="169" cy="35" r="4"/><path d="M172 38 L176 42"/></g>
      <circle class="wait-inbox" cx="70" cy="92" r="5"/>
      <circle class="wait-reply" cx="470" cy="92" r="12"/><g class="wait-glyph">${envelope(470, 92)}</g>
      <g class="wait-unread">${envelope(470, 34)}</g><circle class="wait-badge" cx="478" cy="28" r="4"/>
      <text class="wait-say" x="182" y="24">ends its turn</text>
      <text class="wait-say" x="270" y="110" text-anchor="middle">the customer is “busy”</text>
      <text class="wait-say wait-late" x="488" y="38">unread</text>
    </svg>`;
    const captions = htmlElement('div', 'wait-captions');
    rows.forEach((row) => {
      const caption = htmlElement('div', `wait-caption wait-${row.tone}`);
      caption.append(htmlElement('strong', '', row.label.charAt(0).toUpperCase() + row.label.slice(1)), htmlElement('span', '', row.caption));
      captions.appendChild(caption);
    });
    container.appendChild(captions);
    return [];
  },
};

// One card per failure mode, each in its own colour: the mode's name, the drawing of one case from the
// rollouts that were read, the case in a sentence and the number of those rollouts that show the mode.
// `failures` is {runs, causes}, a cause {label, value, example, kind, picture}.
function drawFailureModes(container, failures, drawings = {}) {
  container.classList.add('drawn');
  container.classList.toggle('three', failures.causes.length === 3);
  container.classList.toggle('odd', failures.causes.length % 2 === 1 && failures.causes.length !== 3);
  failures.causes.forEach((mode, index) => {
    const card = htmlElement('article', 'card mode-card');
    card.style.setProperty('--mode', MODE_COLORS[index % MODE_COLORS.length]);
    const kind = MODE_DRAWINGS[mode.kind] ? mode.kind : 'rows';
    const drawing = htmlElement('div', 'mode-drawing');
    const shape = htmlElement('div', `mode-${kind}`);
    drawing.appendChild(shape);
    const draw = drawings[kind] ?? MODE_DRAWINGS[kind];
    draw(shape, mode.picture).forEach((row) => drawing.appendChild(modeNote('mode-then', row)));
    card.append(htmlElement('h3', '', mode.label), drawing, htmlElement('p', 'mode-example', mode.example));
    container.appendChild(card);
  });
}

const NAME_LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });

// The findings above the pass rates: the models with the most and with the fewest tasks at a count each has,
// a model named with its harness where it runs in two. `count` gives a model's number, `verb` its verbs.
function rankFinding(models, count, [one, several], { compact = false } = {}) {
  const named = (model) => (models.filter((other) => other.name === model.name).length > 1 ? `${model.name} in ${model.harness}` : model.name);
  const counts = models.map(count);
  const group = (value) => models.filter((model, index) => counts[index] === value).map(named);
  const [most, least] = [Math.max(...counts), Math.min(...counts)];
  const [top, bottom] = [group(most), group(least)];
  if (compact && most !== least) {
    const attempts = models[0].attempts;
    return `${NAME_LIST.format(top)} ${top.length === 1 ? 'leads' : 'lead'} at ${most}/${attempts}, `
      + `with ${NAME_LIST.format(bottom)} lowest at ${least}/${attempts}.`;
  }
  const lead = `${NAME_LIST.format(top)} ${top.length > 1 ? `each ${several}` : one} ${most} of ${models[0].attempts} tasks`;
  return most === least ? `${lead}.` : `${lead}, and ${NAME_LIST.format(bottom)} ${bottom.length > 1 ? several : one} the fewest, ${least}${bottom.length > 1 ? ' each' : ''}.`;
}

// One hue per maker and one shade per model, the same on every page and in every chart: blues for the GPT
// models, oranges for the Claude models, purple for Gemini, greens for the open-weights models. The shades of a
// maker run from dark to light, and the makers' hues stay apart for readers with and without full colour vision.
// A model without an entry is grey. A model run in a second harness keeps its colour and gets a dashed curve.
const MODEL_COLORS = {
  'Sol 6.2': '#0d366b', 'Sol 6.1': '#256abf', 'Terra 6.1': '#5598e7', 'Luna 6': '#86b6ef',
  'Sonnet 5.5': '#c2501e', 'Haiku 5.5': '#f29a6f',
  'Argon 4': '#86198f', 'Gemma 4 31B': '#b24bbd', 'Gemma 4 12B': '#dba0e2',
  'Qwen3.8 27B': '#0f6b4b', 'Qwen3.6 35B': '#1f9d6f', 'Qwen3.5 4B': '#5cc9a0',
  'Nemotron 3.5 30B': '#8a8f1c',
};
const SECOND_HARNESS = new Set(['Luna 6, OpenCode']);

function modelColour(name, harness) {
  return MODEL_COLORS[name] || '#737373';
}

function modelLabel({ name, harness, effort }) {
  return [name, harness, effort].filter((part) => part && part !== 'default').join(', ');
}

function showRateTip(tip, svg, model, x, y, detail, share) {
  const scale = svg.clientWidth / svg.viewBox.baseVal.width;
  tip.style.setProperty('--series', modelColour(model.name, model.harness));
  tip.replaceChildren(
    htmlElement('strong', '', modelLabel(model)),
    document.createTextNode(detail + '  (' + (100 * share).toFixed(1) + '%)'),
  );
  tip.hidden = false;
  const left = x * scale - tip.offsetWidth / 2;
  tip.style.left = Math.max(0, Math.min(left, svg.clientWidth - tip.offsetWidth)) + 'px';
  const above = y * scale - tip.offsetHeight - 12;
  tip.style.top = (above >= 0 ? above : y * scale + 16) + 'px';
}

function drawPassCurves(container, rows, { from, thresholds, label, marker, pick }) {
  const width = Math.max(246, Math.min(container.clientWidth, 960));
  const left = 76;
  const right = 20;
  const height = 220;
  const svg = svgElement('svg', { class: 'rates' });
  const styled = rows.map((row) => ({
    stroke: modelColour(row.name, row.harness),
    ...(SECOND_HARNESS.has(`${row.name}, ${row.harness}`) ? { 'stroke-dasharray': '6 4' } : {}),
  }));
  const top = 28;
  svg.setAttribute('viewBox', `0 0 ${width} ${top + height + 50}`);
  const scaleX = (score) => left + (score - from) / (1 - from) * (width - left - right);
  const endRates = rows.map(({ scores }) => scores.filter((score) => score >= 1).length / scores.length);
  const minPercent = Math.floor(Math.min(0.8, ...endRates) * 10) * 10;
  const scaleY = (share) => top + height * (1 - share) / (1 - minPercent / 100);

  // The vertical axis is named along its side, read from the bottom up.
  svg.appendChild(svgElement('text', { x: 20, y: top + height / 2, class: 'dots-tick', transform: `rotate(-90 20 ${top + height / 2})` }, 'pass rate'));
  for (let percent = minPercent; percent <= 100; percent += 10) {
    const y = scaleY(percent / 100);
    svg.appendChild(svgElement('line', { x1: left, x2: width - right, y1: y, y2: y, class: 'bars-grid' }));
    svg.appendChild(svgElement('text', { x: left - 8, y: y + 5, class: 'rates-axis' }, `${percent}%`));
  }
  // The first threshold label starts at the axis, clear of the percentages beside it, so the first two labels
  // stand closest: a label and a half and a gap apart. A short axis keeps fewer ticks.
  const span = 1 - from;
  const step = [0.05, 0.1, 0.25, 0.5].find((size) => Math.abs(span / size - Math.round(span / size)) < 1e-9
    && size / span * (width - left - right) >= 1.5 * numberWidth(from.toFixed(2)) + LABEL_GAP) ?? span;
  const count = Math.round(span / step);
  for (let index = 0; index <= count; index += 1) {
    const tick = from + index * step;
    svg.appendChild(svgElement('text', { x: scaleX(tick), y: top + height + 20, class: 'dots-tick', style: index ? '' : 'text-anchor: start' },
      tick.toFixed(2)));
  }
  thresholds.filter((threshold) => threshold < 1).forEach((threshold, index, ticks) => {
    svg.appendChild(svgElement('line', { x1: scaleX(threshold), x2: scaleX(threshold), y1: top, y2: top + height, class: 'dots-bar' }));
    const crowded = index < ticks.length - 1 && scaleX(ticks[index + 1]) - scaleX(threshold) < 42;
    svg.appendChild(svgElement('text', {
      x: scaleX(threshold), y: top - 7, class: 'dots-tick', style: crowded ? 'text-anchor: end' : '',
    }, String(threshold)));
  });
  svg.appendChild(svgElement('text', { x: (left + width - right) / 2, y: top + height + 42, class: 'dots-tick' }, label));
  if (marker !== undefined) {
    // The threshold the reader has chosen.
    svg.appendChild(svgElement('line', { x1: scaleX(marker), x2: scaleX(marker), y1: top, y2: top + height, class: 'rates-marker' }));
  }
  rows.forEach((row, index) => {
    const scores = [...row.scores].sort((a, b) => a - b);
    const share = (score) => scores.filter((value) => value >= score).length / scores.length;
    // The share stays level up to each rollout's score and drops just after it.
    let path = `M${scaleX(from)} ${scaleY(share(from))}`;
    scores.filter((score) => score >= from && score < 1).forEach((score) => {
      path += ` H${scaleX(score)} V${scaleY(share(score + 1e-9))}`;
    });
    path += ` H${scaleX(1)}`;
    const curve = svgElement('path', { d: path, fill: 'none', 'stroke-width': 2.5, 'stroke-linejoin': 'round', ...styled[index] });
    svg.appendChild(curve);
  });
  container.appendChild(svg);
  if (!pick) return;

  container.classList.add('rates-hover');
  const cross = svgElement('line', { y1: top, y2: top + height, class: 'rates-cross', visibility: 'hidden' });
  svg.appendChild(cross);
  const tip = htmlElement('div', 'rates-tip');
  tip.hidden = true;
  container.appendChild(tip);
  const scoreAt = (event) => {
    const box = svg.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * width;
    return x < left - 4 || x > width - right + 4 ? null : Math.min(1, Math.max(from, Math.round((from + (x - left) / (width - left - right) * (1 - from)) * 100) / 100));
  };
  const point = svgElement('circle', { r: 5, stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden' });
  svg.append(point);
  svg.addEventListener('pointermove', (event) => {
    const score = scoreAt(event);
    const box = svg.getBoundingClientRect();
    const y = (event.clientY - box.top) * svg.viewBox.baseVal.height / box.height;
    const outside = score === null || y < top || y > top + height;
    tip.hidden = outside;
    point.setAttribute('visibility', outside ? 'hidden' : 'visible');
    cross.setAttribute('visibility', outside ? 'hidden' : 'visible');
    if (outside) return;

    const x = scaleX(score);
    cross.setAttribute('x1', x);
    cross.setAttribute('x2', x);
    const nearest = rows.map((row) => {
      const share = row.scores.filter((value) => value >= score).length / row.scores.length;
      return { row, share, distance: Math.abs(scaleY(share) - y) };
    }).reduce((a, b) => a.distance <= b.distance ? a : b);
    const { row, share } = nearest;
    point.setAttribute('cx', x);
    point.setAttribute('cy', scaleY(share));
    point.setAttribute('fill', modelColour(row.name, row.harness));
    showRateTip(tip, svg, row, x, scaleY(share), 'Threshold ' + score.toFixed(2), share);
  });
  svg.addEventListener('pointerleave', () => {
    tip.hidden = true;
    point.setAttribute('visibility', 'hidden');
    cross.setAttribute('visibility', 'hidden');
  });
  svg.addEventListener('click', (event) => {
    const score = scoreAt(event);
    if (score !== null) pick(score);
  });
}
