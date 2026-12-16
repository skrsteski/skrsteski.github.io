function showBenchmarkCharts(models, thresholds) {
  const threshold = document.getElementById('threshold');
  const rates = document.getElementById('plot-rates');
  const curves = document.getElementById('plot-scores');
  let width = 0;

  function drawResults() {
    const score = Number(threshold.value);
    width = rates.clientWidth;
    rates.replaceChildren();
    curves.replaceChildren();
    drawRates(rates, models.map((model) => ({
      ...model,
      value: model.scores.filter((value) => value >= score).length,
      of: model.scores.length,
    })));
    drawPassCurves(curves, models, {
      from: Number(threshold.min),
      thresholds,
      marker: score,
      label: 'threshold',
      pick: (chosen) => {
        threshold.value = chosen;
        drawResults();
      },
    });
    document.getElementById('threshold-value').textContent = score.toFixed(2);
  }

  threshold.addEventListener('input', drawResults);
  new ResizeObserver(() => {
    if (rates.clientWidth !== width) drawResults();
  }).observe(rates);
  drawResults();
}

// A model's name on the two lines under its bar: the last word goes below, or all but the first of a long name.
function nameLines(name) {
  const last = name.lastIndexOf(' ');
  const cut = last > 8 ? name.indexOf(' ') : last;
  return [name.slice(0, cut), name.slice(cut + 1)];
}

const LOGOS = { Gemini: 'gemini', GPT: 'openai', Claude: 'claude', Qwen: 'qwen', Google: 'google', NVIDIA: 'nvidia' };

// The pass rates as bars over a table. Each bar shows its maker's logo, its rate and, where there is room, the
// model's name; a narrow chart numbers the bars as the table does.
function drawRates(container, rows) {
  const width = Math.max(246, Math.min(container.clientWidth, 960));
  const compact = width < 520;
  const sorted = [...rows].sort((a, b) => b.value / b.of - a.value / a.of);
  const svg = svgElement('svg', { class: 'rates' });
  const top = compact ? 24 : 34;
  const height = compact ? 190 : 290;
  const foot = compact ? 28 : 50;
  const slot = width / sorted.length;
  const bar = slot * 0.69;
  const y = (share) => top + height * (1 - share);
  const tip = htmlElement('div', 'rates-tip');
  tip.hidden = true;
  const table = htmlElement('table', 'rates-table');
  table.setAttribute('aria-label', 'Task pass rates by model');
  const heading = table.createTHead().insertRow();
  for (const label of ['#', 'Model', 'Passed', 'Rate']) {
    const cell = htmlElement('th', '', label);
    cell.scope = 'col';
    heading.append(cell);
  }
  const body = table.createTBody();
  svg.setAttribute('viewBox', `0 0 ${width} ${top + height + foot}`);
  svg.setAttribute('aria-hidden', 'true');
  sorted.forEach((row, index) => {
    const share = row.value / row.of;
    const error = 1.96 * Math.sqrt(share * (1 - share) / (row.of - 1));
    const [low, high] = [Math.max(share - error, 0), Math.min(share + error, 1)];
    const centre = slot * (index + 0.5);
    const colour = modelColour(row.name, row.harness);
    const second = SECOND_HARNESS.has(`${row.name}, ${row.harness}`);
    const group = svgElement('g', { class: 'rates-column' });
    group.append(
      svgElement('rect', {
        x: centre - bar / 2, y: y(share), width: bar, height: height * share, rx: 3,
        ...(second ? { fill: '#fff', stroke: colour, 'stroke-width': 2 } : { fill: colour }),
      }),
      svgElement('path', {
        d: `M${centre} ${y(low)} V${y(high)} M${centre - 5} ${y(low)} H${centre + 5} M${centre - 5} ${y(high)} H${centre + 5}`,
        class: 'rates-error',
      }),
    );
    // The logo stays below the error bar, so it is smaller in a very short bar.
    const gap = height * 0.02;
    const size = Math.max(Math.min(height * 0.09, bar * 0.72, height * low - gap - 2), 0);
    group.append(
      svgElement('image', { href: `/andromede/images/logos/${LOGOS[row.family]}.png`, x: centre - size / 2, y: y(0) - size - gap, width: size, height: size }),
      svgElement('text', {
        x: centre, y: y(high) - (compact ? 6 : 9), class: 'rates-value', ...(compact && { style: `font-size: ${Math.min(slot * 0.33, 14)}px` }),
      }, `${(share * 100).toFixed(1)}%`),
    );
    (compact ? [index + 1] : nameLines(row.name)).forEach((line, number) => {
      group.append(svgElement('text', { x: centre, y: top + height + 19 + number * 18, class: 'rates-index' }, line));
    });
    group.append(svgElement('rect', { x: centre - slot / 2, y: 0, width: slot, height: top + height + foot - 4, fill: 'transparent' }));
    svg.append(group);

    const tr = body.insertRow();
    tr.style.setProperty('--series', colour);
    tr.insertCell().textContent = index + 1;
    const name = htmlElement('th', '', row.name);
    name.scope = 'row';
    const details = row.effort && row.effort !== 'default' ? row.harness + ', ' + row.effort : row.harness;
    name.append(htmlElement('span', '', details));
    tr.append(name);
    tr.insertCell().textContent = width < 286 ? row.value : row.value + ' / ' + row.of;
    tr.insertCell().textContent = (share * 100).toFixed(1) + '%';

    for (const target of [group, tr]) {
      target.addEventListener('pointerenter', () => {
        group.classList.add('active');
        tr.classList.add('active');
        if (target === group) {
          showRateTip(tip, svg, row, centre, y(high), row.value + ' of ' + row.of + ' tasks', share);
        }
      });
      target.addEventListener('pointerleave', () => {
        group.classList.remove('active');
        tr.classList.remove('active');
        tip.hidden = true;
      });
    }
  });
  svg.append(svgElement('line', { x1: 0, x2: width, y1: y(0), y2: y(0), class: 'rates-base' }));
  container.append(svg, tip, table);
}
