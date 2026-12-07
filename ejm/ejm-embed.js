'use strict';
const i18n = window.efChartI18n;
const tr = (key, ...args) => i18n.t(key).replace(/\{(\d+)\}/g, (match, index) => args[index] ?? match);
const displayLabel = value => i18n.label(value);
const displayCountry = value => value === 'European Union' ? i18n.t('country.eu') : i18n.country(value);

/* CONSTANTS */
const CSV_URL = new URL('./EJM2026update.csv', document.baseURI).href;
const FIELD_COUNTRY   = 'Country';
const FIELD_METRIC    = 'Metric';
const FIELD_PERIOD    = 'Year';
const FIELD_LEVEL1_A  = 'Level 1';
const FIELD_LEVEL1_B  = 'Level 1 ';
const FIELD_CATEGORY  = 'Category';
const FIELD_CRITERION = 'Calc Type';
const FIELD_QUINTILE  = 'Quintile';
const FIELD_VALUE     = 'Value';
const QUINTILE_ORDER  = ['Low','Mid-low','Mid','Mid-high','High'];

const EU_ALIASES = new Set(["EU","EU27","EU-27","EU28","EU-28","European Union","European union","EU 27","EU 28"]);
const ISO2_TO_NAME = {
  "AT":"Austria","BE":"Belgium","BG":"Bulgaria","HR":"Croatia","CY":"Cyprus","CZ":"Czechia",
  "DK":"Denmark","EE":"Estonia","FI":"Finland","FR":"France","DE":"Germany","EL":"Greece","GR":"Greece",
  "HU":"Hungary","IE":"Ireland","IT":"Italy","LV":"Latvia","LT":"Lithuania","LU":"Luxembourg",
  "MT":"Malta","NL":"Netherlands","PL":"Poland","PT":"Portugal","RO":"Romania","SK":"Slovakia",
  "SI":"Slovenia","ES":"Spain","SE":"Sweden","IS":"Iceland","NO":"Norway","CH":"Switzerland",
  "AL":"Albania","ME":"Montenegro","MK":"North Macedonia","RS":"Serbia","TR":"Türkiye","XK":"Kosovo",
  "GB":"United Kingdom","UK":"United Kingdom"
};
const NAME_TO_ISO2 = Object.fromEntries(Object.entries(ISO2_TO_NAME).map(([k,v])=>[v,k]));

/* DOM */
const cSel       = document.getElementById('countrySel');
const yearPills  = document.getElementById('yearPills');
const filterWrap = document.getElementById('filterList');
const critWrap   = document.getElementById('critList');
const metricPills= document.getElementById('metricPills');

const tgWrap  = document.getElementById('chartToggles');
const btnBar  = document.getElementById('btnBar');
const btnRad  = document.getElementById('btnRadar');

/* STATE */
let rows = [];
let selCountryName = 'European Union';
let selPeriod = null, selFilterGroup = 'All', selCriterion, selMetric;
let selChart = 'bar'; // 'bar' | 'radar'
let chart;
const countryKeys = new Map();

/* HELPERS */
const lvl1 = r => (r[FIELD_LEVEL1_A] ?? r[FIELD_LEVEL1_B] ?? '').trim();
const uniq = a => [...new Set(a)];
const sortAlpha = a => a.slice().sort((x,y)=>x.localeCompare(y));

function displayPeriod(p){ const m=(p||'').match(/(\d{4})\D+(\d{4})/); return m ? `${m[1]} \u2013 ${m[2]}` : p; }
function startYear(p){ const m=(p||'').match(/(\d{4})/); return m?+m[1]:-Infinity; }
function endYear(p){ const m=(p||'').match(/(\d{4})\D+(\d{4})/); return m?+m[2]:startYear(p); }
function sortYearsDesc(list){ return list.slice().sort((a,b)=> (endYear(b)-endYear(a)) || (startYear(b)-startYear(a))); }
function datasetUsesCodes(){ const sample = rows[0]?.[FIELD_COUNTRY] || ''; return sample.length <= 3 || ISO2_TO_NAME[sample]; }
function toDisplayName(v){
  if (!v) return v;
  if (EU_ALIASES.has(v)) return 'European Union';
  if (v.length>2 && !ISO2_TO_NAME[v]) return v;
  return ISO2_TO_NAME[v] || v;
}
function toDatasetKey(name){ return name === 'European Union' ? 'EU_ANY' : (countryKeys.get(name) || name); }

/* Number formatting rules */
function fmtVal(v){
  if(i18n.language !== 'en') return i18n.compact(v, false);
  const abs = Math.abs(v);
  
  // Millions formatting (e.g., 2.7M or 27M)
  if (abs >= 1_000_000){
    const m = abs / 1e6;
    const digits = m < 10 ? m.toFixed(1) : Math.round(m).toString();
    return (v<0?'-':'') + digits.replace(/\.0$/,'') + 'M';
  }
  
  // Tens of thousands formatting (Fixes the 265.5K -> 266K rounding issue)
  if (abs >= 10_000){
    return (v<0?'-':'') + Math.round(abs / 1e3) + 'K';
  }
  
  // Single thousands formatting (e.g., 1.5K or 9.5K)
  if (abs >= 1_000){
    return (v<0?'-':'') + (abs / 1e3).toFixed(1).replace(/\.0$/,'') + 'K';
  }
  
  // Under 1,000 formatting
  return (v<0?'-':'') + Math.round(abs).toString();
}
function formatTooltip3(v){
  if(i18n.language !== 'en') return i18n.compact(v, true);
  const sign = v < 0 ? '-' : '';
  const abs  = Math.abs(v);
  if (abs >= 1_000_000) return sign + (abs/1e6).toFixed(3).replace(/\.?0+$/,'') + 'M';
  if (abs >= 1_000)     return sign + (abs/1e3).toFixed(1).replace(/\.0$/,'') + 'K';
  return sign + Math.round(abs).toString();
}

/* Export filenames */
function safeFile(s){ return s.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').replace(/\s+/g, ' ').trim(); }
function exportName(kind){ const yr = displayPeriod(selPeriod); return safeFile(`EJM_${kind} ${selCountryName} ${selMetric} ${yr}`); }

/* Radar toggle visibility */
function updateToggleVisibility(){
  document.querySelectorAll('.pill').forEach(button => button.setAttribute('aria-pressed', String(button.classList.contains('active'))));
  const show = /^total employment$/i.test((selMetric || '').trim());
  tgWrap.classList.toggle('hidden', !show);
  if (!show && selChart === 'radar') selChart = 'bar';
  btnBar.classList.toggle('active', selChart === 'bar');
  btnRad.classList.toggle('active', selChart === 'radar');
  btnBar.setAttribute('aria-pressed', String(selChart === 'bar'));
  btnRad.setAttribute('aria-pressed', String(selChart === 'radar'));
}

/* EJM country choices keep their flag and name, with native keyboard controls. */
function nameToFlagCode(name) {
  if (name === 'European Union') return 'eu';
  const code = NAME_TO_ISO2[name] || '';
  return ({EL:'GR', UK:'GB'}[code] || code).toLowerCase();
}
function buildFlagCountryDropdown(countries) {
  const ui = document.getElementById('countryUI');
  ui.innerHTML = '<button type="button" class="ef-select btn" id="flagBtn" aria-expanded="false" aria-controls="flagList"><span id="labelCurr"></span><svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 5 5 5 5-5z"/></svg></button><div class="ef-popover list" id="flagList" hidden></div>';
  const btn = ui.querySelector('#flagBtn'), list = ui.querySelector('#flagList');
  function label(name) {
    const fragment = document.createDocumentFragment(), code = nameToFlagCode(name);
    if (code) {
      const flag = document.createElement('img');
      flag.className = 'country-flag'; flag.alt = ''; flag.setAttribute('aria-hidden', 'true');
      flag.width = 24; flag.height = 18;
      flag.src = new URL(`../assets/flags/4-3/${code}.svg`, document.baseURI).href;
      flag.onerror = () => { flag.hidden = true; };
      fragment.append(flag);
    }
    const text = document.createElement('span'); text.textContent = displayCountry(name); fragment.append(text);
    return fragment;
  }
  function select(name) {
    const current = ui.querySelector('#labelCurr');
    current.replaceChildren(label(name));
    current.style.cssText = 'display:flex;align-items:center;gap:.6rem;';
    list.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.name === name)));
  }
  function close(focus = false) { list.hidden = true; btn.setAttribute('aria-expanded','false'); if (focus) btn.focus(); }
  countries.forEach(name => {
    const item = document.createElement('button'); item.type = 'button'; item.className = 'item'; item.dataset.name = name;
    item.append(label(name)); item.onclick = () => { cSel.value = name; select(name); close(true); cSel.onchange(); };
    list.append(item);
  });
  select(selCountryName);
  btn.onclick = () => { const opening = list.hidden; list.hidden = !opening; btn.setAttribute('aria-expanded', String(opening)); };
  ui.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
    if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault(); list.hidden = false; btn.setAttribute('aria-expanded','true');
      const items = [...list.children], current = items.indexOf(document.activeElement);
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        current < 0 ? (event.key === 'ArrowDown' ? 0 : items.length - 1) :
        (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[index]?.focus();
    }
  });
  document.addEventListener('click', event => { if (!ui.contains(event.target)) close(); });
  document.addEventListener('focusin', event => { if (!ui.contains(event.target)) close(); });
}

/* UI */
function initUI(){
  // Countries (EU first, UK removed)
  const allNames = uniq(rows.map(r => toDisplayName(r[FIELD_COUNTRY]))).filter(n=>n && n!=='United Kingdom');
  const countries = [
    ...(allNames.includes('European Union') ? ['European Union'] : []),
    ...sortAlpha(allNames.filter(n=>n!=='European Union'))
  ];
  // hidden select to keep rest of code working
  cSel.replaceChildren(...countries.map(n => new Option(displayCountry(n), n)));
  const restored = restoreChartState(countries);
  selCountryName = restored.country;
  cSel.value = selCountryName;
  cSel.onchange = ()=>{ selCountryName=cSel.value; buildYears(true); draw(); };
  // visible flag dropdown
  buildFlagCountryDropdown(countries);

  // Metric buttons
  const metrics = sortAlpha(uniq(rows.map(r=>r[FIELD_METRIC]))).filter(Boolean);
  metricPills.innerHTML = metrics.map((m,i)=>`<button class="ef-chip pill ${m===restored.metric?'active':''}" data-v="${m}">${escapeHTML(displayLabel(m))}</button>`).join('');
  selMetric = restored.metric;
  metricPills.onclick = e=>{
    const v=e.target?.dataset?.v; if(!v) return;
    selMetric=v;
    metricPills.querySelectorAll('button').forEach(b=>b.classList.toggle('active', b.dataset.v===selMetric));
    updateToggleVisibility();
    buildYears(true); draw();
  };

  // Criterion (ordered)
  const critOrder=['Job-wage','Education','Broad job quality'];
  const critsAvail=uniq(rows.map(r=>r[FIELD_CRITERION])).filter(Boolean);
  const crits=critOrder.filter(c=>critsAvail.includes(c));
  critWrap.innerHTML = crits.map((c,i)=>`<label><input type="radio" name="crit" value="${c}" ${c===restored.criterion?'checked':''}>${escapeHTML(displayLabel(c))}</label>`).join('');
  selCriterion=restored.criterion;
  critWrap.onchange = e=>{ selCriterion=e.target.value; buildYears(true); draw(); };

  // Filter-by (ordered, single All)
  const order=['All','Age','Sector','Gender','Contractual status','Employment status','Working hours','Core/non-core'];
  const avail=uniq(rows.map(r=>lvl1(r))).filter(Boolean);
  const groups=order.filter(f=>f==='All'||avail.includes(f));
  filterWrap.innerHTML = groups.map((g,i)=>`<label><input type="radio" name="f" value="${g}" ${g===restored.filter?'checked':''}>${escapeHTML(displayLabel(g))}</label>`).join('');
  selFilterGroup=restored.filter;
  selPeriod=restored.period;
  selChart=restored.view;
  filterWrap.onchange = e=>{ selFilterGroup=e.target.value; draw(); };

  // Years
  buildYears(true);

  // Radar toggle initial visibility
  updateToggleVisibility();

  // Toggle handlers
  btnBar.onclick = ()=>{ selChart='bar';   btnBar.classList.add('active');   btnRad.classList.remove('active'); draw(); };
  btnRad.onclick = ()=>{ selChart='radar'; btnRad.classList.add('active'); btnBar.classList.remove('active');   draw(); };
}

function availablePeriods(country,metric,criterion) {
  const key=toDatasetKey(country);
  return sortYearsDesc(uniq(rows.filter(r=>(key==='EU_ANY' ? EU_ALIASES.has(r[FIELD_COUNTRY]) : r[FIELD_COUNTRY]===key) &&
    r[FIELD_METRIC]===metric && r[FIELD_CRITERION]===criterion).map(r=>r[FIELD_PERIOD])));
}
function countryStateKey(name) {
  if(EU_ALIASES.has(name) || name==='eu')return 'EU';
  const normalized=toDisplayName(String(name ?? '').toUpperCase());
  return NAME_TO_ISO2[name] || NAME_TO_ISO2[normalized] || String(name ?? '').toUpperCase();
}
function restoreChartState(countries) {
  return EJMState.restore(new URLSearchParams(location.search), {
    countries,countryKey:countryStateKey,
    metrics:sortAlpha(uniq(rows.map(r=>r[FIELD_METRIC]))).filter(Boolean),
    criteria:['Job-wage','Education','Broad job quality'].filter(c=>rows.some(r=>r[FIELD_CRITERION]===c)),
    filters:['All','Age','Sector','Gender','Contractual status','Employment status','Working hours','Core/non-core'].filter(f=>f==='All'||rows.some(r=>lvl1(r)===f)),
    periods:availablePeriods
  });
}
function chartStateParams() {
  const defaults={country:cSel.options[0]?.value,metric:metricPills.querySelector('button')?.dataset.v,
    criterion:critWrap.querySelector('input')?.value,filter:'All',view:'bar',
    period:availablePeriods(selCountryName,selMetric,selCriterion)[0]};
  return EJMState.serialize({country:selCountryName,metric:selMetric,criterion:selCriterion,
    filter:selFilterGroup,period:selPeriod,view:selChart},defaults,countryStateKey);
}
function buildYears(preserve){
  const years = availablePeriods(selCountryName,selMetric,selCriterion);
  if (!(preserve && selPeriod && years.includes(selPeriod))) selPeriod = years[0] || null;

  yearPills.innerHTML = years.map(y=>`<button class="ef-chip pill ${y===selPeriod?'active':''}" data-v="${y}">${displayPeriod(y)}</button>`).join('');
  yearPills.onclick = e=>{
    const v=e.target?.dataset?.v; if(!v) return;
    selPeriod=v;
    yearPills.querySelectorAll('button').forEach(b=>b.classList.toggle('active', b.dataset.v===selPeriod));
    draw();
  };
}


const CORE_NOTE = '“core” workers are full time dependent employees with a permanent contract whilst non-core are any combination of part-time, self-employed or temporary workers.';
const EXPORTS = ['png', 'pdf', 'csv'];
const isEmbedded = window.parent !== window;
let ready = false, themeFromHost = false, lastHeight = 0;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Selection transitions are explicitly requested for this dashboard. Pass the
// duration on every redraw so they cannot inherit a disabled animation option.
const animationOptions = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? false : ({duration:270});
let chartMode = null;
const pinnedPoints = new Set();
const pointKey = point => JSON.stringify([point.series.options.id,point.index]);

function togglePinnedPoint(point) {
  const key = pointKey(point);
  if(pinnedPoints.has(key))pinnedPoints.delete(key);else pinnedPoints.add(key);
  const target = point.series.chart;
  target.ejmView = currentView(true);
  target.tooltip.hide(0);
  renderPinnedTooltips(target,target.ejmView,readTokens());
}

function renderPinnedTooltips(target,view,t) {
  const labels = target.ejmPinnedLabels || (target.ejmPinnedLabels = new Map());
  const wanted = new Set(view.pins), placed = [];
  for(const [key,label] of labels)if(!wanted.has(key)){label.group.destroy();labels.delete(key);}
  const fontSize = 15.456, lineHeight = fontSize * 1.4, padding = 14;
  for(const key of wanted) {
    const [seriesId,index] = JSON.parse(key), series = target.series.find(s => s.options.id === seriesId);
    const point = series?.points[index];
    if(!series?.visible || !point || !Number.isFinite(point.y)) {
      labels.get(key)?.group.destroy();labels.delete(key);continue;
    }
    const lines = [
      `<b>${escapeHTML(displayCountry(view.country))}</b>`,
      `${escapeHTML(displayLabel(view.metric))}: <b style="color:${point.y >= 0 ? t.positive : t.negative}">${formatTooltip3(point.y)}</b> ${escapeHTML(i18n.t('tooltip.jobs'))}`,
      ...(view.filter === 'All' ? [] : [`${escapeHTML(displayLabel(view.filter))}: <b>${escapeHTML(series.name)}</b>`]),
      `${escapeHTML(tr('tooltip.quintile', displayLabel(QUINTILE_ORDER[index])))}`
    ];
    let label = labels.get(key);
    if(!label) {
      const group = target.renderer.g('ejm-pinned-tooltip').attr({zIndex:9}).add();
      const box = target.renderer.path().attr({fill:t.surface,stroke:t.border,'stroke-width':1}).add(group);
      box.shadow({color:t.labelStrong,opacity:.15,offsetX:0,offsetY:2,width:5});
      label = {group,box,texts:[]};labels.set(key,label);
      if(!target.options.chart.forExport) {
        const dismiss = () => {pinnedPoints.delete(key);target.ejmView=currentView(true);target.tooltip.hide(0);renderPinnedTooltips(target,target.ejmView,readTokens());};
        group.attr({role:'button',tabindex:0,'aria-label':i18n.t('a11y.unpin')}).css({cursor:'pointer'}).on('click',dismiss)
          .on('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();dismiss();}});
      }
    }
    if(!target.options.chart.forExport) {
      label.group.attr({'aria-label':tr('a11y.unpinPoint',displayCountry(view.country),displayLabel(QUINTILE_ORDER[index]),series.name)});
      // Highcharts' accessibility refresh hides custom SVG groups after redraw.
      // Keep these interactive tooltip dismiss buttons in the reading order.
      const group = label.group;
      queueMicrotask(()=>{if(group.element)group.attr({'aria-hidden':false});});
    }
    label.texts.forEach(text=>text.destroy());
    // The export embeds the same fonts used to measure the callouts here.
    const fontFamily = t.fontText;
    label.texts = lines.map(line=>target.renderer.text(line,0,0).css({color:t.text,fontFamily,fontSize:fontSize+'px',width:Math.max(100,target.plotWidth-padding*2-8)+'px'}).add(label.group));
    const width = Math.min(target.chartWidth-16,Math.ceil(Math.max(...label.texts.map(text=>text.getBBox().width))+padding*2));
    let textY = padding+fontSize;
    label.texts.forEach((text,i)=>{text.attr({x:i===0?width/2:padding,y:textY,align:i===0?'center':'left'});textY+=Math.max(lineHeight,text.getBBox().height);});
    const height = Math.ceil(textY-fontSize+padding);
    const tip = point.tooltipPos || [point.plotX,point.plotY];
    const anchorX = target.plotLeft+tip[0], anchorY = target.plotTop+tip[1], gap = 12;
    const clamp = (x,y) => ({x:Math.max(target.plotLeft+4,Math.min(x,target.chartWidth-width-8)),
      y:Math.max(target.plotTop+4,Math.min(y,target.plotTop+target.plotHeight-height-4))});
    const candidates = [clamp(anchorX-width/2,anchorY-height-gap),clamp(anchorX+gap,anchorY-height/2),
      clamp(anchorX-width-gap,anchorY-height/2),clamp(anchorX-width/2,anchorY+gap),
      ...placed.flatMap(p=>[clamp(p.x,p.y+p.height+gap),clamp(p.x,p.y-height-gap)])];
    const overlap = p => placed.reduce((sum,q)=>sum+Math.max(0,Math.min(p.x+width+6,q.x+q.width+6)-Math.max(p.x,q.x))
      *Math.max(0,Math.min(p.y+height+6,q.y+q.height+6)-Math.max(p.y,q.y)),
      anchorX>p.x&&anchorX<p.x+width&&anchorY>p.y&&anchorY<p.y+height ? width*height : 0);
    const position = candidates.reduce((best,p)=>overlap(p)<overlap(best)?p:best,candidates[0]);
    label.group.attr({translateX:position.x,translateY:position.y});
    label.box.attr({d:target.renderer.symbols.callout(0,0,width,height,{r:3,anchorX:anchorX-position.x,anchorY:anchorY-position.y})});
    placed.push({...position,width,height});
  }
}

function lightForeground() {
  const probe = document.createElement('span');probe.dataset.theme='light';probe.hidden=true;
  document.body.append(probe);
  const value=getComputedStyle(probe).getPropertyValue('--foreground').trim();probe.remove();return value;
}
function readTokens(element = document.documentElement) {
  const css = getComputedStyle(element), v = name => css.getPropertyValue(name).trim();
  return {
    dark:css.colorScheme === 'dark',
    series: Array.from({length:9}, (_,i) => v(`--chart-${i+1}`)).filter(Boolean),
    background:v('--background'), surface:v('--surface'), text:v('--foreground'), heading:v('--heading'),
    muted:v('--muted-foreground'), border:v('--border'), context:v('--border-strong'), axis:v('--chart-axis'),
    grid:v('--chart-grid'), label:v('--chart-label'), labelStrong:v('--chart-label-strong'), onData:v('--chart-label-on-data'),
    darkText:lightForeground(),
    positive:v('--foreground'), negative:v('--foreground'),
    fontText:v('--font-source-sans-3'), fontHeading:v('--font-roboto')
  };
}

function currentView(preserveVisibility = false) {
  const key = toDatasetKey(selCountryName);
  const data = rows.filter(r => (key === 'EU_ANY' ? EU_ALIASES.has(r[FIELD_COUNTRY]) : r[FIELD_COUNTRY] === key) &&
    r[FIELD_METRIC] === selMetric && r[FIELD_CRITERION] === selCriterion && r[FIELD_PERIOD] === selPeriod);
  const isAll = selFilterGroup === 'All';
  const categories = isAll ? ['All'] : sortAlpha(uniq(data.filter(r => lvl1(r) === selFilterGroup).map(r => r[FIELD_CATEGORY])));
  const colourCategories = isAll ? ['All'] : sortAlpha(uniq(rows.filter(r => lvl1(r) === selFilterGroup).map(r => r[FIELD_CATEGORY])));
  const hidden = new Set(preserveVisibility ? chart?.series.filter(s => !s.visible).map(s => s.options.custom.rawName) : []);
  const series = categories.map((cat, index) => ({
    name:cat, colorIndex:colourCategories.indexOf(cat), visible:!hidden.has(cat),
    data:QUINTILE_ORDER.map(q => {
      const row = data.find(r => (isAll ? lvl1(r).toLowerCase() === 'all' && (r[FIELD_CATEGORY] || '').trim().toLowerCase() === 'all' :
        lvl1(r) === selFilterGroup && r[FIELD_CATEGORY] === cat) && r[FIELD_QUINTILE] === q);
      // A missing observation remains missing; a published zero remains zero.
      return row && row[FIELD_VALUE].trim() !== '' && Number.isFinite(+row[FIELD_VALUE]) ? +row[FIELD_VALUE] : null;
    })
  }));
  return {
    country:selCountryName, period:selPeriod, periodLabel:displayPeriod(selPeriod), metric:selMetric,
    criterion:selCriterion, filter:selFilterGroup,
    mode:selMetric === 'Total employment' && selChart === 'radar' ? 'radar' : 'bar', series, pins:[...pinnedPoints],
    title:tr(`panel.${{'Employment change':'change','Employment level':'level','Total employment':'total'}[selMetric]}.${{'Job-wage':'wage','Education':'education','Broad job quality':'quality'}[selCriterion]}`,displayCountry(selCountryName),displayPeriod(selPeriod)),
    rawTitle:`${selMetric} by ${selCriterion.toLowerCase()} quintile in ${selCountryName} (${displayPeriod(selPeriod)})`,
    notes:selFilterGroup === 'Core/non-core' ? CORE_NOTE : ''
  };
}

function chartOptions(view, t, exporting = false) {
  const motion = exporting ? false : animationOptions();
  // Resolve rem units before SVG/PDF export; PDF renderers do not have a document root.
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const size = rem => exporting ? (parseFloat(rem) * rootPx) + 'px' : rem;
  const inside = {color:t.onData, fontSize:size('.857142857rem'), fontWeight:400, textOutline:'none'};
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `400 ${rootPx * .857142857}px ${t.fontText}`;
  const fitsInside = point => {
    const shape = point.shapeArgs;
    return shape && point.series.chart.series.length <= 2 && Math.abs(shape.height) >= 19 &&
      shape.width >= measure.measureText(fmtVal(point.y)).width + 8;
  };
  const outside = {...inside, color:t.label};
  const labels = [
    {enabled:true, inside:true, verticalAlign:'top', align:'center', y:4, padding:0, crop:true, overflow:'none', allowOverlap:false,
      style:inside, formatter(){ return this.y > 0 && fitsInside(this.point) ? fmtVal(this.y) : ''; }},
    {enabled:true, inside:true, verticalAlign:'bottom', align:'center', y:-4, padding:0, crop:true, overflow:'none', allowOverlap:false,
      style:inside, formatter(){ return this.y < 0 && fitsInside(this.point) ? fmtVal(this.y) : ''; }},
    {enabled:true, inside:false, align:'center', verticalAlign:'bottom', y:-2, crop:false, overflow:'none', allowOverlap:false,
      style:outside, formatter(){ return this.point?.shapeArgs && this.y > 0 && !fitsInside(this.point) ? fmtVal(this.y) : ''; }},
    {enabled:true, inside:false, align:'center', verticalAlign:'top', y:12, crop:false, overflow:'none', allowOverlap:false,
      style:outside, formatter(){ return this.point?.shapeArgs && this.y < 0 && !fitsInside(this.point) ? fmtVal(this.y) : ''; }}
  ];
  const radar = view.mode === 'radar';
  const options = {
    colors:t.series,
    chart:{type:radar ? 'line' : 'column', polar:radar, height:exporting ? 450 : null, forExport:exporting,
      events:{render(){renderPinnedTooltips(this,this.ejmView || view,t);}},
      backgroundColor:exporting ? t.background : 'transparent', spacingBottom:20, animation:motion,
      style:{fontFamily:t.fontText, fontSize:size('1rem')}},
    title:{text:escapeHTML(view.title), style:{color:t.heading, fontFamily:t.fontHeading, fontSize:exporting ? '20px' : '1.285714286rem', fontWeight:'700'}},
    credits:{enabled:false}, exporting:{enabled:false, local:true, fallbackToExportServer:false},
    accessibility:{enabled:!exporting, description:tr('a11y.description',view.title,displayLabel(view.filter)),
      screenReaderSection:{beforeChartFormatter(){return '<div>'+escapeHTML(tr('a11y.description',view.title,displayLabel(view.filter)))+'</div>';}},
      series:{descriptionFormatter(s){return tr('a11y.series',s.name,i18n.number(s.points.length));}},
      point:{descriptionFormatter(p){return tr('a11y.point',displayLabel(QUINTILE_ORDER[p.index]),p.series.name,Number.isFinite(p.y)?i18n.number(p.y):i18n.t('a11y.missing'));}}},
    xAxis:{categories:QUINTILE_ORDER.map(displayLabel), title:radar ? null : {text:i18n.t('axis.quintile'), style:{color:t.label,fontSize:size('.985714286rem')}},
      lineColor:t.axis, lineWidth:radar ? 0 : .8, tickLength:0,
      labels:{style:{color:t.label,fontSize:size('.985714286rem'),fontWeight:400}},
      ...(radar ? {tickmarkPlacement:'on'} : {})},
    yAxis:{title:{text:displayLabel(view.metric), style:{color:t.label,fontSize:size('.985714286rem')}},
      gridLineColor:t.grid, gridLineWidth:1,
      plotLines:view.metric === 'Employment change' ? [{id:'employment-zero',value:0,width:2,color:t.axis,zIndex:3}] : [],
      labels:{style:{color:t.muted,fontSize:size('.985714286rem'),fontWeight:400},formatter(){return fmtVal(this.value);}},
      ...(radar ? {gridLineInterpolation:'polygon',lineWidth:0,min:0} : {})},
    legend:{align:'center',verticalAlign:'top',layout:'horizontal',symbolRadius:2,
      itemStyle:{color:t.text,fontSize:size('1.028571428rem'),fontWeight:400},itemHoverStyle:{color:t.heading},itemHiddenStyle:{color:t.muted}},
    tooltip:{useHTML:true, shared:radar, backgroundColor:'transparent', borderWidth:0, shadow:false, padding:0,
      style:{color:t.text,fontSize:'.96rem',pointerEvents:'auto'},
      formatter(){
        if(!exporting && pinnedPoints.has(pointKey(this.point || this)))return false;
        // Preserve the original EJM tooltip content and layout.
        if (radar) {
          const pts = this.points || [this.point];
          const lines = pts.map(p => `<span style="color:${p.series.color}">●</span> ${escapeHTML(p.series.name)}: <b style="color:${p.y >= 0 ? t.positive : t.negative}">${formatTooltip3(p.y)}</b>`);
          return `<div class="ef-tooltip"><b>${escapeHTML(displayCountry(view.country))}</b><br>${lines.join('<br>')}<br>${escapeHTML(tr('tooltip.quintile', this.key ?? this.x))}</div>`;
        }
        const lines = [`<div style="text-align:center"><b>${escapeHTML(displayCountry(view.country))}</b></div>`,
          `${escapeHTML(displayLabel(view.metric))}: <b style="color:${this.y >= 0 ? t.positive : t.negative}">${formatTooltip3(this.y)}</b> ${escapeHTML(i18n.t('tooltip.jobs'))}`];
        if(view.filter !== 'All') lines.push(`${escapeHTML(displayLabel(view.filter))}: <b>${escapeHTML(this.series.name)}</b>`);
        lines.push(`${escapeHTML(tr('tooltip.quintile', this.key))}`);
        return `<div class="ef-tooltip">${lines.join('<br>')}</div>`;
      }},
    plotOptions:{series:{animation:motion, borderColor:t.dark ? t.label : t.background, borderWidth:1, states:{inactive:{opacity:.2}},
      point:{events:{click(){if(!exporting)togglePinnedPoint(this);}}}}},
    series:view.series.map(s => ({id:JSON.stringify([view.filter,s.name]),name:displayLabel(s.name), custom:{rawName:s.name}, color:t.series[s.colorIndex], data:s.data.slice(), visible:s.visible,
      ...(radar ? {pointPlacement:'on',marker:{enabled:true,radius:3},dataLabels:{enabled:false}} : {dataLabels:labels.map((label,index)=>({...label,style:{...label.style,...(index<2 ? {color:t.dark || [1,6,8].includes(s.colorIndex) ? t.darkText : t.onData} : {})}}))})}))
  };
  if(radar) options.pane = {size:'80%'};
  if(exporting) {
    options.chart.width=900;
    if(view.notes)options.caption={text:escapeHTML(view.notes),align:'left',style:{color:t.text,fontFamily:t.fontText,fontSize:'13px'}};
  }
  return options;
}

function footnotes(view) { return view.notes ? [['Notes',view.notes]] : []; }
function updateNotes(view) {
  const p = document.createElement('p');
  footnotes(view).forEach(([key,value],index) => {
    const span = document.createElement('span'), bold = document.createElement('strong');
    span.className = 'footnote-segment'; bold.textContent = key + ': ';
    span.append(bold, document.createTextNode(value));
    if(index) p.append(document.createTextNode(' ')); p.append(span);
  });
  document.getElementById('viewNotes').replaceChildren(...(view.notes ? [p] : []));
}
function showStatus(message, danger = false) {
  const status = document.getElementById('status'); status.textContent = message;
  status.className = danger ? 'ef-notice ef-notice--danger' : 'ef-notice';
}
function draw(preserveVisibility = false, rebuild = false) {
  updateToggleVisibility();
  const view = currentView(preserveVisibility);
  const validPins = new Set(view.series.flatMap(s => s.data.map((value,index)=>Number.isFinite(value)?JSON.stringify([JSON.stringify([view.filter,s.name]),index]):null)));
  for(const key of pinnedPoints)if(!validPins.has(key))pinnedPoints.delete(key);
  view.pins = [...pinnedPoints];
  updateNotes(view);
  reportState(chartStateParams());
  if(!selPeriod || !view.series.some(s => s.data.some(Number.isFinite))) {
    chart?.destroy(); chart = null; chartMode = null;
    document.getElementById('container').replaceChildren();
    showStatus(i18n.t('error.selection'));
  } else {
    showStatus('');
    const options = chartOptions(view,readTokens());
    if(!chart || rebuild || chartMode !== view.mode) {
      chart?.destroy();
      chart = Highcharts.chart('container',options); chartMode = view.mode;
    } else {
      const motion = animationOptions(), wanted = new Set(options.series.map(s => s.id));
      chart.ejmView = view;
      chart.tooltip.hide(0);
      chart.update({title:options.title,tooltip:options.tooltip,accessibility:options.accessibility},false,false,false);
      chart.yAxis[0].setTitle(options.yAxis.title,false);
      chart.yAxis[0].removePlotLine('employment-zero');
      options.yAxis.plotLines.forEach(line=>chart.yAxis[0].addPlotLine(line));
      // Match subgroup identities and fixed quintile positions. Existing points
      // keep their SVG graphics, so setData animates from their current heights.
      chart.series.slice().forEach(s => { if(!wanted.has(s.options.id))s.remove(false); });
      options.series.forEach(next => {
        const existing = chart.series.find(s => s.options.id === next.id);
        if(existing) {
          if(existing.visible !== next.visible)existing.setVisible(next.visible,false);
          existing.setData(next.data,false,motion,true);
        } else chart.addSeries(next,false,motion);
      });
      chart.redraw(motion);
    }
    if(!ready) { ready = true; announce(); }
  }
  document.getElementById('container').setAttribute('aria-busy','false');
  postHeight(true);
}

function toHost(message) { if(isEmbedded) window.parent.postMessage({source:'ef-embed',...message},'*'); }
let lastState = null;
function reportState(params) {
  lastState=params;
  toHost({type:'state',params});
  // Direct dashboard links use the same state keys. The website owns its ef_* URL.
  if(!isEmbedded) {
    const url=new URL(location.href);
    EJMState.keys.forEach(key=>url.searchParams.delete(key));
    Object.entries(params).forEach(([key,value])=>url.searchParams.set(key,value));
    history.replaceState(null,'',url);
  }
}
function announce() {
  toHost({type:'ready',exports:EXPORTS,languages:EF_LANGUAGES});
  if(lastState)toHost({type:'state',params:lastState});
}
function postHeight(force = false) {
  const height = Math.ceil(document.body.getBoundingClientRect().height);
  if(force || height !== lastHeight) { lastHeight = height; toHost({type:'resize',height}); }
}
function setTheme(theme) {
  if(!['light','dark'].includes(theme) || document.documentElement.dataset.theme === theme)return;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]').content=theme;
  if(ready) draw(true,true);
}
new ResizeObserver(() => requestAnimationFrame(() => postHeight())).observe(document.body);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', event => {
  const fromUrl = new URLSearchParams(location.search).get('theme');
  if(!['light','dark'].includes(fromUrl) && !themeFromHost)setTheme(event.matches ? 'dark' : 'light');
});

function exportFilename(view, extension) {
  return safeFile(`EJM ${view.country} ${view.metric} ${view.criterion} ${view.filter} ${view.periodLabel}`) + '.' + extension;
}
async function buildExport(format) {
  if(!ready)throw new Error(i18n.t('error.loading'));
  if(!EXPORTS.includes(format))throw new Error(tr('error.format',format));
  const view = currentView(true);
  if(!view.series.some(s => s.visible && s.data.some(Number.isFinite)))throw new Error(i18n.t('error.emptyExport'));
  if(format === 'csv') {
    const metadata = [['Title',view.rawTitle],['Country',view.country],['Period',view.periodLabel],
      ['Metric',view.metric],['Job quality criterion',view.criterion],['Filter',view.filter],['View',view.mode],
      ['Unit','Jobs'],...(view.notes ? [['Notes',view.notes]] : []),['Exported at',new Date().toISOString()]];
    const records = view.series.filter(s => s.visible).flatMap(s => s.data.map((value,index) =>
      [view.country,view.periodLabel,view.metric,view.criterion,view.filter,s.name,QUINTILE_ORDER[index],Number.isFinite(value) ? value : '']));
    const csv = Papa.unparse([...metadata,[],['Country','Period','Metric','Job quality criterion','Filter','Category','Quintile','Value (jobs)'],...records],
      {newline:'\r\n',escapeFormulae:true});
    return {blob:new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),filename:exportFilename(view,'csv'),mimeType:'text/csv'};
  }
  // Keep the on-screen chart, pinned callouts and current theme intact.
  await document.fonts.ready;
  const probe=document.createElement('div');probe.dataset.theme='light';probe.hidden=true;
  document.body.append(probe);const light=readTokens(probe);probe.remove();
  const holder=document.createElement('div');holder.dataset.theme='light';holder.setAttribute('aria-hidden','true');
  holder.style.cssText='position:fixed;left:-20000px;top:0;width:900px;visibility:hidden;';document.body.append(holder);
  let exportChart;
  try {
    const options=chartOptions(view,light,true);
    exportChart=Highcharts.chart(holder,options);
    const blob=await EJMExport.build({format,svgText:exportChart.getSVG(),width:900,height:450,background:light.background});
    return {blob,filename:exportFilename(view,format),mimeType:format==='pdf'?'application/pdf':'image/png'};
  } finally {exportChart?.destroy();holder.remove();}
}

window.addEventListener('message',async event => {
  if(event.source !== window.parent || !event.data)return;
  if(typeof event.data !== 'object')return;
  const data=event.data;
  if(data.type === 'set-theme' && ['light','dark'].includes(data.theme)){themeFromHost=true;setTheme(data.theme);}
  else if(data.type === 'hello'){document.documentElement.setAttribute('data-ef-site','');if(ready)announce();postHeight(true);}
  else if(data.type === 'export') {
    const reply=message=>event.source.postMessage({source:'ef-embed',id:data.id,format:data.format,...message},event.origin==='null'?'*':event.origin);
    try {reply({type:'export-result',...await buildExport(data.format)});}
    catch(error){reply({type:'export-error',message:error.message});}
  }
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){
  pinnedPoints.clear();chart?.tooltip?.hide(0);
  if(chart){chart.ejmView=currentView(true);renderPinnedTooltips(chart,chart.ejmView,readTokens());}
}});
document.getElementById('retry').onclick=()=>location.reload();
function fail(message) {
  showStatus(message,true);document.getElementById('retry').hidden=false;
  document.getElementById('container').setAttribute('aria-busy','false');postHeight(true);
}
async function startDashboard() {
await i18n.ready;
i18n.localiseControls();
await document.fonts.ready;
if(typeof Highcharts === 'undefined' || typeof Papa === 'undefined' || !Highcharts.Chart.prototype.getSVG) {
  fail(i18n.t('error.libraries'));
} else {
  Highcharts.setOptions({lang:i18n.highchartsLanguage()});
  Papa.parse(CSV_URL,{
    download:true,header:true,dynamicTyping:false,skipEmptyLines:true,
    error:()=>fail(i18n.t('error.data')),
    complete:({data,errors})=>{
      try {
        if(errors.length)throw new Error('Invalid CSV');
        rows=data.filter(r=>r && r[FIELD_COUNTRY]);
        if(!rows.length || ![FIELD_COUNTRY,FIELD_METRIC,FIELD_PERIOD,FIELD_CATEGORY,FIELD_CRITERION,FIELD_QUINTILE,FIELD_VALUE].every(key=>key in rows[0]))throw new Error('Invalid columns');
        rows.forEach(r=>countryKeys.set(toDisplayName(r[FIELD_COUNTRY]),r[FIELD_COUNTRY]));
        document.getElementById('controls').hidden=false;initUI();draw();
      } catch(error){console.error(error);fail(i18n.t('error.display'));}
    }
  });
}


}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',startDashboard,{once:true});
else startDashboard();
