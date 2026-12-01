// Child Guarantee adapter for the pinned Eurofound native country renderer.
// The shared renderer owns geography, fitting, legend bins and Malta's target.
// The dashboard owns its existing EU27 comparison, pinning and export contract.
const cgMapAsset = fetch(new URL('./vendor/eurofound-maps/europe.json', document.baseURI))
  .then(response => { if (!response.ok) throw Error('Map asset could not be loaded'); return response.json(); })
  .then(asset => { installEfMap(asset); return window.efMap; });
window.efChartNumber = value => new Intl.NumberFormat('en-IE', Math.abs(value) >= 10 || Number.isInteger(value) ?
  {maximumFractionDigits: 0} : {maximumSignificantDigits: 2}).format(Object.is(value, -0) ? 0 : value);

let cgMapLabelsVisible = false;

// Find an interior label position, retaining only labels with enough room.
// Coordinates and containment use the exact projected country path.
function cgNumericalLabels(svg, rendered, tokens) {
  const ns = 'http://www.w3.org/2000/svg', fit = rendered.layout;
  const layer = document.createElementNS(ns, 'g');
  layer.setAttribute('data-numerical-labels', '');
  layer.setAttribute('pointer-events', 'none'); layer.setAttribute('aria-hidden', 'true');
  svg.append(layer);
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `600 14px ${tokens.fontText}`;
  const occupied = [];
  const entries = rendered.marks.filter(entry => !entry.contextOnly && Number.isFinite(entry.value))
    .map(entry => ({...entry, box: entry.mark.getBBox()}))
    .sort((a,b) => a.box.width*a.box.height-b.box.width*b.box.height);
  for (const {mark, value, id, box} of entries) {
    const label = efChartNumber(value), halfWidth = ctx.measureText(label).width/2 + 3, halfHeight = 10;
    if (box.width*fit.scale < halfWidth*2 || box.height*fit.scale < halfHeight*2) continue;
    const dx = halfWidth/fit.scale, dy = halfHeight/fit.scale;
    const inside = (x,y) => mark.isPointInFill(new DOMPoint(x,y));
    const candidates = [];
    // Prefer the bounding-box centre; use an interior nearby position for
    // concave/coastal countries instead of placing numbers on water.
    for (let iy=0;iy<=20;iy++) for(let ix=0;ix<=20;ix++) {
      const x=box.x+box.width*ix/20, y=box.y+box.height*iy/20;
      candidates.push({x,y,score:((x-box.x-box.width/2)/box.width)**2+((y-box.y-box.height/2)/box.height)**2});
    }
    candidates.sort((a,b)=>a.score-b.score);
    for(const {x,y} of candidates) {
      if(![-1,-.5,0,.5,1].every(tx=>[-1,0,1].every(ty=>inside(x+tx*dx,y+ty*dy)))) continue;
      const cx=fit.translate[0]+x*fit.scale, cy=fit.translate[1]+y*fit.scale;
      const bounds={left:cx-halfWidth,right:cx+halfWidth,top:cy-halfHeight,bottom:cy+halfHeight};
      if(occupied.some(b=>bounds.left<b.right+3&&bounds.right>b.left-3&&bounds.top<b.bottom+3&&bounds.bottom>b.top-3))continue;
      const text=document.createElementNS(ns,'text');
      for(const [key,val] of Object.entries({x:cx,y:cy,'text-anchor':'middle','dominant-baseline':'central',
        'font-family':tokens.fontText,'font-size':14,'font-weight':600,fill:'#262626',stroke:'#ffffff',
        'stroke-opacity':.9,'stroke-width':3.5,'stroke-linejoin':'round','paint-order':'stroke fill',
        'data-country-label':id}))text.setAttribute(key,val);
      text.textContent=label;layer.append(text);occupied.push(bounds);break;
    }
  }
  // The range-highlight legend dims labels together with their countries.
  const observer = new MutationObserver(changes => changes.forEach(({target}) => {
    const label=layer.querySelector(`[data-country-label="${target.dataset.geography}"]`);
    if(label)label.setAttribute('opacity',target.getAttribute('opacity')||'1');
  }));
  rendered.marks.forEach(({mark})=>observer.observe(mark,{attributes:true,attributeFilter:['opacity']}));
  return {layer,dispose:()=>observer.disconnect()};
}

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
  host.setAttribute('aria-hidden', 'false'); host.setAttribute('role', 'region'); host.setAttribute('aria-label', view.title);
  const heading = document.createElement('h2'); heading.className = 'cg-map-title'; heading.textContent = view.title;
  const sub = document.createElement('p'); sub.className = 'cg-map-subtitle';
  sub.textContent = `Breakdown: ${view.breakdown} · ${view.measure.label}`;
  const svg = document.createElementNS(ns, 'svg');
  host.append(heading, sub, svg);
  const mapOptions = {width, breaks, dark: tokens.dark, unit: view.measure.suffix || 'Ratio'};
  const originalFit = api.layout(width, {...mapOptions, rows: data});
  const height = Math.max(200, 16 + (originalFit.projectedBounds[3] - originalFit.projectedBounds[1]) * originalFit.scale * .86);
  const rendered = api.draw(svg, data, {...mapOptions, height,
    title: `${view.title}. ${sub.textContent}`, interactive: !exporting});
  // Suppress browser title balloons as well as the renderer's card; the
  // dashboard's EU27 comparison is the only tooltip for country shapes.
  rendered.marks.forEach(({mark}) => mark.querySelectorAll('title').forEach(title => title.remove()));
  const labels = cgNumericalLabels(svg, rendered, tokens);
  labels.layer.setAttribute('display', cgMapLabelsVisible ? 'inline' : 'none');
  const top = heading.offsetHeight + sub.offsetHeight + 20;
  const series = [{points: data.map(row => ({name: row.country, value: row.value, flag: row.flag, color: rendered.scale.colour(row.value)}))}];
  const target = {nativeMap: true, renderTo: host, series, chartWidth: width, chartHeight: top + rendered.height,
    destroy() { labels.dispose(); svg.efMapDispose?.(); host.replaceChildren(); host.classList.remove('cg-native-map'); },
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
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'ef-button cg-map-label-toggle';
  toggle.title = 'Display numerical labels'; toggle.setAttribute('aria-label', toggle.title);
  toggle.setAttribute('aria-pressed', String(cgMapLabelsVisible));
  toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16M4 19h16"/><text x="12" y="15.5" text-anchor="middle">123</text></svg>';
  toggle.style.top = top + 'px'; host.append(toggle);
  toggle.addEventListener('click', () => {
    releaseTooltip(); cgMapLabelsVisible = !cgMapLabelsVisible;
    toggle.setAttribute('aria-pressed', String(cgMapLabelsVisible));
    labels.layer.setAttribute('display', cgMapLabelsVisible ? 'inline' : 'none');
  });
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
  for (const type of ['pointerenter', 'pointermove', 'focus', 'pointerleave', 'blur', 'click', 'keydown']) {
    svg.addEventListener(type, event => {
      const mark = geography(event); if (!mark) return;
      event.stopImmediatePropagation();
      if (type === 'pointerenter' || type === 'focus') show(mark);
      else if (type === 'pointerleave' || type === 'blur') target.tooltip.hide();
      else if (type === 'keydown' && event.key === 'Escape') { releaseTooltip(); }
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
