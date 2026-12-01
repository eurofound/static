// Child Guarantee adapter for the pinned Eurofound native country renderer.
// The shared renderer owns geography, fitting, legend bins and Malta's target.
// The dashboard owns its existing EU27 comparison, pinning and export contract.
const cgMapAsset = fetch(new URL('./vendor/eurofound-maps/europe.json', document.baseURI))
  .then(response => { if (!response.ok) throw Error('Map asset could not be loaded'); return response.json(); })
  .then(asset => { installEfMap(asset); return window.efMap; });
window.efChartNumber = value => new Intl.NumberFormat('en-IE', Math.abs(value) >= 10 || Number.isInteger(value) ?
  {maximumFractionDigits: 0} : {maximumSignificantDigits: 2}).format(Object.is(value, -0) ? 0 : value);

function nativeMapChart(host, view, tokens, options, exporting = false) {
  const api = window.efMap, ns = 'http://www.w3.org/2000/svg';
  const width = exporting ? 1200 : host.clientWidth;
  const data = view.rows.map(row => ({country: row[H.Country], value: Number.isFinite(row[H.Value]) ? row[H.Value] : null, flag: row._flag}));
  const joined = api.join(data);
  if (joined.unmatched.length || joined.duplicates.length || joined.invalid.length) {
    throw Error('Map geography could not be reconciled: ' + JSON.stringify({unmatched: joined.unmatched, duplicates: joined.duplicates, invalid: joined.invalid}));
  }
  // All published years for this indicator/breakdown share the exact same bins.
  const breaks = api.scale(view.mapScaleValues).breaks;
  host.replaceChildren(); host.classList.add('cg-native-map'); host.style.height = 'auto';
  const heading = document.createElement('h2'); heading.className = 'cg-map-title'; heading.textContent = view.title;
  const sub = document.createElement('p'); sub.className = 'cg-map-subtitle';
  sub.textContent = `Breakdown: ${view.breakdown} · ${view.measure.label}`;
  const svg = document.createElementNS(ns, 'svg');
  host.append(heading, sub, svg);
  const rendered = api.draw(svg, data, {width, breaks, dark: tokens.dark, unit: view.measure.suffix || 'Ratio',
    title: `${view.title}. ${sub.textContent}`, interactive: !exporting});
  const top = heading.offsetHeight + sub.offsetHeight + 20;
  const series = [{points: data.map(row => ({name: row.country, value: row.value, flag: row.flag, color: rendered.scale.colour(row.value)}))}];
  const target = {nativeMap: true, renderTo: host, series, chartWidth: width, chartHeight: top + rendered.height,
    destroy() { svg.efMapDispose?.(); host.replaceChildren(); host.classList.remove('cg-native-map'); },
    getSVG() {
      const result = document.createElementNS(ns, 'svg');
      result.setAttribute('xmlns', ns); result.setAttribute('width', width); result.setAttribute('height', target.chartHeight);
      result.setAttribute('viewBox', `0 0 ${width} ${target.chartHeight}`);
      const addText = (text, y, size, weight, font) => {
        const el = document.createElementNS(ns, 'text'); el.setAttribute('x', 4); el.setAttribute('y', y);
        el.setAttribute('fill', tokens.heading); el.setAttribute('font-family', font); el.setAttribute('font-size', size); el.setAttribute('font-weight', weight);
        el.textContent = text; result.append(el);
      };
      // Wrap export headings at the same measured width as the visible layout.
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      ctx.font = `600 22.5px ${tokens.fontHeading}`;
      const lines = [''];
      for (const word of view.title.split(/\s+/)) { const next = [lines.at(-1), word].filter(Boolean).join(' ');
        if (ctx.measureText(next).width > width - 16 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next; }
      lines.forEach((line, i) => addText(line, 27 + i * 29, 22.5, 600, tokens.fontHeading));
      addText(sub.textContent, 27 + lines.length * 29, 17.25, 400, tokens.fontText);
      const map = svg.cloneNode(true); map.setAttribute('y', top); result.append(map);
      return new XMLSerializer().serializeToString(result);
    }
  };
  if (exporting) return target;
  const tip = document.createElement('div'); tip.className = 'cg-map-tooltip'; tip.hidden = true;
  tip.setAttribute('role', 'status'); host.append(tip);
  target.tooltip = {container: tip, isHidden: true, hide() { if (pinnedTooltip) return; tip.hidden = true; this.isHidden = true; }};
  const formatter = options.tooltip.formatter;
  const show = mark => {
    if (pinnedTooltip || !mark) return;
    const row = rendered.joined.values.get(mark.dataset.geography);
    const point = {name: row?.country || mark.getAttribute('aria-label').split(':')[0], value: row?.value ?? null,
      flag: row?.flag || '', color: rendered.scale.colour(row?.value), series: {chart: target}};
    tip.innerHTML = formatter.call({point}); tip.hidden = false; target.tooltip.isHidden = false;
    const bounds = mark.getBoundingClientRect(), frame = host.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(width - tip.offsetWidth - 4, bounds.right - frame.left + 8)) + 'px';
    tip.style.top = Math.max(top, Math.min(target.chartHeight - tip.offsetHeight - 4, bounds.top - frame.top)) + 'px';
  };
  const geography = event => event.target.closest?.('[data-geography]') ||
    (event.target.closest?.('[data-malta-target]') ? svg.querySelector('[data-geography="MT"]') : null);
  // Intercept only geographic interaction: retain the renderer's legend handlers.
  for (const type of ['pointerenter', 'focus', 'pointerleave', 'blur', 'click', 'keydown']) {
    svg.addEventListener(type, event => {
      const mark = geography(event); if (!mark) return;
      event.stopImmediatePropagation();
      if (type === 'pointerenter' || type === 'focus') show(mark);
      else if (type === 'pointerleave' || type === 'blur') target.tooltip.hide();
      else if (type === 'keydown' && ['Enter', ' '].includes(event.key)) {
        event.preventDefault(); if (pinnedTooltip) releaseTooltip(); else { show(mark); pinNative(); }
      } else if (type === 'click') { if (!target.tooltip.isHidden) return; show(mark); pinNative(); }
    }, true);
  }
  // Document capture already pins a visible card and releases on a second click.
  // A release click must not immediately pin it again at the SVG target.
  let releaseClick = false;
  const beforeClick = () => { releaseClick = !!pinnedTooltip; };
  window.addEventListener('click', beforeClick, true);
  const pinNative = () => {
    if (releaseClick) { target.tooltip.hide(); return; }
    const bounds = tip.getBoundingClientRect(), frame = host.getBoundingClientRect();
    pinnedTooltip = {...target.tooltipSnapshot, left: (bounds.left - frame.left) / width, top: (bounds.top - frame.top) / target.chartHeight};
    stopYearPlayback();
  };
  const destroy = target.destroy;
  target.destroy = () => { window.removeEventListener('click', beforeClick, true); destroy(); };
  return target;
}
