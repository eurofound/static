/* Eurofound embed v2 (EF26035_embed.js). Published data omit country identifiers. No external chart or export service. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const stage = $('charts'), tooltip = $('tooltip'), root = document.querySelector('.chart-embed');
  const state = { mode: 'multiple', indicator: 'housing_barometer', hiddenGroups: new Set() };
  const number = new Intl.NumberFormat(document.documentElement.lang,{minimumFractionDigits:1,maximumFractionDigits:2});
  let data, ready=false, lastWidth=0, resizeFrame=0;
  let morphFrame=0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const samples=new Map(), curves=new Map();
  const esc=(v)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const key=(m,g)=>`${m}:${g}`;
  const SVG_CSS=`
    .density-chart{font-family:var(--font-source-sans-3);font-size:14px}
    .density-chart .grid-line{stroke:var(--chart-grid);stroke-width:.5;opacity:.75}
    .density-chart .axis-line{stroke:var(--chart-axis);stroke-width:1}
    .density-chart .axis-text{fill:var(--chart-label);font-size:14px}
    .density-chart .axis-x-text{font-size:10.92px}
    .density-chart.is-single .axis-x-text{font-size:14.196px}
    .density-chart .export-title{fill:var(--heading);font-family:var(--font-roboto);font-size:17px;font-weight:600}
    .density-chart .curve-area{fill:var(--series);fill-opacity:.13;stroke:none}
    .density-chart .curve-halo{fill:none;stroke:var(--series-outline);stroke-width:4.3}
    .density-chart .curve-line{fill:none;stroke:var(--series);stroke-width:2.3}
    .density-chart .mean-halo{stroke:var(--series-outline);stroke-width:3.04;stroke-dasharray:6 5;opacity:.7}
    .density-chart .mean-line{stroke:var(--series);stroke-width:1.44;stroke-dasharray:6 5;opacity:.7}
    .density-chart .mean-hit{fill:transparent;stroke:none;pointer-events:all}
    .density-chart .mean-point{cursor:pointer}
    .density-chart .mean-point:focus,.density-chart .mean-point:focus-visible{outline:none}
    .density-chart .mean-point:focus-visible .mean-hit{stroke:var(--focus-ring);stroke-width:3}
    .density-chart .rug-halo{stroke:var(--series-outline);stroke-width:3.4}
    .density-chart .rug-line{stroke:var(--series);stroke-width:1.8}
    .density-chart .rug-point{cursor:pointer}
    .density-chart .rug-focus{stroke:var(--focus-ring);fill:none;stroke-width:3;opacity:0}
    .density-chart .rug-point:focus-visible .rug-focus{opacity:1}
    .density-chart .rug-point:focus,.density-chart .rug-point:focus-visible{outline:none}
    .density-chart .series-layer{opacity:1;visibility:visible;transition:opacity 300ms ease,visibility 0s}
    .density-chart .series-layer.is-hidden{opacity:0;visibility:hidden;pointer-events:none;transition:opacity 300ms ease,visibility 0s 300ms}
    @media(prefers-reduced-motion:reduce){.density-chart .series-layer,.density-chart .series-layer.is-hidden{transition:none}}
    .export-legend{fill:var(--foreground);font-family:var(--font-source-sans-3);font-size:14px}
    .export-swatch{stroke:var(--series);stroke-width:2.5}
  `;

  function prepare(input) {
    if(input.status!=='supplied_data'||input.measures.length!==4)throw Error('The chart data are incomplete.');
    input.measures.forEach(m=>input.groups.forEach(g=>{
      const values=m.values[g];
      if(values.length!==27||values.some(v=>!Number.isFinite(v)||v<0||v>100)||!(m.bandwidth[g]>0)||!Number.isFinite(m.averages[g]))throw Error('A score or curve parameter is invalid.');
      const rows=values.map((v,i)=>({[m.key]:v,group:g,sample_id:'sample-'+i}));samples.set(key(m.key,g),rows);
      const h=m.bandwidth[g],coefficient=rows.length*h*Math.sqrt(2*Math.PI);
      curves.set(key(m.key,g),Array.from({length:201},(_,i)=>{const x=i/2;return [x,rows.reduce((total,r)=>total+Math.exp(-.5*((x-r[m.key])/h)**2),0)/coefficient]}));
    }));
  }

  function axisScale(m) {
    const groups=data.groups.filter(g=>!state.hiddenGroups.has(g));
    const measures=state.mode==='multiple'?data.measures:[m];
    if(!groups.length){
      const largest=measures.reduce((a,b)=>a.yMax>=b.yMax?a:b);
      return {max:largest.yMax,step:largest.yStep};
    }
    const peak=Math.max(...measures.flatMap(measure=>groups.flatMap(g=>curves.get(key(measure.key,g)).map(p=>p[1]))));
    const target=peak*1.06,rawStep=target/4,power=10**Math.floor(Math.log10(rawStep));
    const step=[1,2,5,10].find(n=>n>=rawStep/power)*power;
    return {max:Math.ceil(target/step)*step,step};
  }
  function chartSvg(m,w,h,{interactive=true,x=0,y=0,title=false,showYAxis=true,showYTitle=true,largeXLabels=false,idPrefix='plot'}={}) {
    const left=46,right=13,top=title?49:24,bottom=32,markHeight=18,rugGap=6;
    const axisY=h-bottom,base=axisY-markHeight-rugGap;
    const pw=Math.max(1,w-left-right),ph=Math.max(1,base-top);
    const scale=axisScale(m),precision=Math.max(2,-Math.floor(Math.log10(scale.step)));
    const axisNumber=new Intl.NumberFormat(document.documentElement.lang,{minimumFractionDigits:precision,maximumFractionDigits:precision});
    const sx=v=>left+v/100*pw, sy=v=>base-v/scale.max*ph;
    let content=`<style>${SVG_CSS}</style><desc>Fitted density curves with 27 Member State scores per group. Dashed vertical lines show supplied EU27 averages; hover or focus for their values. Country ticks sit below the distributions. Use arrow keys on country ticks to inspect scores.</desc>`;
    if(title)content+=`<text class="export-title" x="${left}" y="21">${esc(m.label)}</text>`;
    content+=`<defs><clipPath id="${idPrefix}-${esc(m.key)}"><rect x="${left}" y="${top-2}" width="${pw+1}" height="${ph+3}"/></clipPath></defs>`;
    [0,25,50,75,100].forEach(v=>content+=`<line class="grid-line grid-vertical" x1="${sx(v)}" x2="${sx(v)}" y1="${top}" y2="${base}"/>`);
    for(let i=0;i<=Math.round(scale.max/scale.step);i++){
      const v=i*scale.step;
      const yy=sy(v);content+=`<line class="grid-line" x1="${left}" x2="${w-right}" y1="${yy}" y2="${yy}"/>`;
      if(showYAxis)content+=`<text class="axis-text axis-y-text" x="${left-7}" y="${yy+4}" text-anchor="end">${axisNumber.format(v)}</text>`;
    }
    [0,25,50,75,100].forEach(v=>content+=`<text class="axis-text axis-x-text" x="${sx(v)}" y="${axisY+21}" text-anchor="middle">${v}</text>`);
    if(showYAxis&&showYTitle)content+=`<text class="axis-text axis-y-title" x="${left}" y="${top-9}">Density of Member States</text>`;
    data.groups.forEach((g,gi)=>{
      if(!interactive&&state.hiddenGroups.has(g))return;
      const rows=samples.get(key(m.key,g));
      const line=curves.get(key(m.key,g)).map(([xx,yy],i)=>`${i?'L':'M'}${sx(xx).toFixed(3)},${sy(yy).toFixed(3)}`).join(' ');
      const mean=m.averages[g];
      const meanAttributes=interactive?`class="mean-point" tabindex="${state.hiddenGroups.has(g)?-1:0}" role="button" aria-label="${esc(m.label)}, ${g} EU27 average, ${number.format(mean)} out of 100." data-metric="${m.key}" data-group="${g}" data-value="${mean}"`:'';
      content+=`<g class="group-${gi} series-layer${state.hiddenGroups.has(g)?' is-hidden':''}" data-series="${g}" aria-hidden="${state.hiddenGroups.has(g)}" clip-path="url(#${idPrefix}-${esc(m.key)})"><path class="curve-area" data-morph="area-${gi}" d="${line} L${sx(100)},${base} L${sx(0)},${base} Z"/><path class="curve-halo" data-morph="halo-${gi}" d="${line}"/><path class="curve-line" data-morph="line-${gi}" d="${line}"/><g ${meanAttributes}><line class="mean-halo" data-morph="mean-halo-${gi}" x1="${sx(mean)}" x2="${sx(mean)}" y1="${top}" y2="${base}"/><line class="mean-line" data-morph="mean-${gi}" x1="${sx(mean)}" x2="${sx(mean)}" y1="${top}" y2="${base}"/>${interactive?`<rect class="mean-hit" data-morph="mean-hit-${gi}" x="${sx(mean)-6}" y="${top}" width="12" height="${ph}"/>`:''}</g></g>`;
    });
    data.groups.forEach((g,gi)=>{
      if(!interactive&&state.hiddenGroups.has(g))return;
      const rows=samples.get(key(m.key,g));
      content+=`<g class="group-${gi} series-layer${state.hiddenGroups.has(g)?' is-hidden':''}" data-series="${g}" aria-hidden="${state.hiddenGroups.has(g)}">`;
      rows.forEach((r,i)=>{
        const xx=sx(r[m.key]), yy=axisY;
        const a=interactive?`class="rug-point" tabindex="${i===0&&!state.hiddenGroups.has(g)?0:-1}" role="button" aria-label="${g}, Member State score, ${number.format(r[m.key])} out of 100." aria-describedby="keyboard-help" data-metric="${m.key}" data-group="${g}" data-index="${i}" data-value="${r[m.key]}"`:'';
        content+=`<g ${a} data-morph="rug-${gi}-${r.sample_id}" transform="translate(${xx},0)"><line class="rug-halo" x1="0" x2="0" y1="${yy}" y2="${yy-markHeight}"/><line class="rug-line" x1="0" x2="0" y1="${yy}" y2="${yy-markHeight}"/>`;
        if(interactive)content+=`<rect class="rug-focus" x="-4" y="${yy-markHeight-3}" width="8" height="${markHeight+6}" rx="2"/><rect x="-4" y="${yy-markHeight-3}" width="8" height="${markHeight+6}" fill="transparent"/>`;
        content+='</g>';
      });content+='</g>';
    });
    content+=`<line class="axis-line" x1="${left}" x2="${w-right}" y1="${axisY}" y2="${axisY}"/>`;
    return `<svg class="density-chart${largeXLabels?' is-single':''}" xmlns="http://www.w3.org/2000/svg" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-y-max="${scale.max}" data-y-step="${scale.step}" role="group" aria-label="${esc(m.label)} distribution and country scores">${content}</svg>`;
  }

  const visibleMeasures=()=>state.mode==='multiple'?data.measures:data.measures.filter(m=>m.key===state.indicator);
  const visibleGroups=()=>data.groups.filter(g=>!state.hiddenGroups.has(g));
  const geometryAttributes=['d','x','y','x1','x2','y1','y2','transform'];
  function captureGeometry() {
    const captured=new Map();
    stage.querySelectorAll('.chart-panel').forEach((panel,i)=>panel.querySelectorAll('[data-morph]').forEach(el=>{
      captured.set(`${i}:${el.dataset.morph}`,Object.fromEntries(geometryAttributes.filter(a=>el.hasAttribute(a)).map(a=>[a,el.getAttribute(a)])));
    }));
    return captured;
  }
  function morphFrom(previous,forceMotion=false) {
    const numbers=/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi, tweens=[];
    stage.querySelectorAll('.chart-panel').forEach((panel,i)=>panel.querySelectorAll('[data-morph]').forEach(el=>{
      const old=previous.get(`${i}:${el.dataset.morph}`);if(!old)return;
      geometryAttributes.forEach(attr=>{
        const finish=el.getAttribute(attr),start=old[attr];
        if(start==null||finish==null||start===finish)return;
        const from=start.match(numbers)?.map(Number),to=finish.match(numbers)?.map(Number);
        if(!from||!to||from.length!==to.length)return;
        el.setAttribute(attr,start);
        tweens.push({el,attr,finish,from,to});
      });
    }));
    if(!tweens.length)return;
    const started=performance.now();stage.dataset.animating='true';
    const frame=now=>{
      const progress=reducedMotion.matches&&!forceMotion?1:Math.min(1,(now-started)/300),ease=1-Math.pow(1-progress,3);
      tweens.forEach(({el,attr,finish,from,to})=>{
        let i=0;el.setAttribute(attr,progress===1?finish:finish.replace(numbers,()=>{const n=from[i]+(to[i]-from[i])*ease;i++;return n.toFixed(3);}));
      });
      if(progress<1)morphFrame=requestAnimationFrame(frame);
      else {morphFrame=0;delete stage.dataset.animating;}
    };
    stage.querySelectorAll('.axis-text,.grid-line').forEach(el=>el.animate?.([{opacity:.25},{opacity:1}],{duration:300,easing:'ease-out'}));
    morphFrame=requestAnimationFrame(frame);
  }
  function updateEmptyState() {
    stage.querySelector('.chart-empty')?.remove();
    if(!visibleGroups().length){
      const empty=document.createElement('p');empty.className='chart-empty';
      empty.textContent='Select a group above to display the distributions.';stage.append(empty);
    }
  }
  function render({animate=false,forceMotion=false}={}) {
    if(!data)return;
    cancelAnimationFrame(morphFrame);morphFrame=0;delete stage.dataset.animating;
    const previous=animate&&(!reducedMotion.matches||forceMotion)?captureGeometry():null;
    closeTooltip(true);
    stage.dataset.mode=state.mode;
    stage.setAttribute('aria-label',state.mode==='multiple'?'Four housing indicators':'Selected housing indicator');
    stage.innerHTML=visibleMeasures().map(m=>`<figure class="chart-panel" data-indicator="${m.key}"><h2>${esc(m.label)}</h2><div class="chart-surface"></div></figure>`).join('');
    [...stage.children].forEach((panel,i)=>{
      const surface=panel.querySelector('.chart-surface'), rect=surface.getBoundingClientRect();
      const showYAxis=state.mode==='single'||matchMedia('(max-width: 580px)').matches||i%2===0;
      surface.innerHTML=chartSvg(visibleMeasures()[i],Math.max(200,rect.width),Math.max(180,rect.height),{showYAxis,showYTitle:i===0,largeXLabels:state.mode==='single'});
    });
    updateEmptyState();
    if(previous)morphFrom(previous,forceMotion);
    stage.setAttribute('aria-busy','false');
  }
  function toggleGroup(group) {
    if(!ready)return;
    closeTooltip(true);
    const previousOpacity=getComputedStyle(stage.querySelector(`[data-series="${group}"]`)).opacity;
    if(state.hiddenGroups.has(group))state.hiddenGroups.delete(group);else state.hiddenGroups.add(group);
    const hidden=state.hiddenGroups.has(group);
    document.querySelector(`.legend-item[data-income="${group}"]`).setAttribute('aria-pressed',String(!hidden));
    render({animate:true,forceMotion:true});
    {
      const layers=[...stage.querySelectorAll(`[data-series="${group}"]`)];
      layers.forEach(layer=>{layer.style.transition='none';layer.style.opacity=previousOpacity;layer.style.visibility='visible';});
      // Establish the current opacity before fading to the newly selected state.
      layers.forEach(layer=>void getComputedStyle(layer).opacity);
      layers.forEach(layer=>layer.style.removeProperty('transition'));
      requestAnimationFrame(()=>layers.forEach(layer=>{layer.style.removeProperty('opacity');layer.style.removeProperty('visibility');}));
    }
    $('status').textContent=visibleGroups().length?`Showing ${data.groupLabel.toLowerCase()}: ${visibleGroups().join(', ')}.`:'No groups selected. Select a group in the legend to display it.';
    reportView();
  }
  document.querySelectorAll('.legend-item').forEach(button=>button.addEventListener('click',()=>toggleGroup(button.dataset.income)));

  function closeTooltip(){tooltipUI.close();}
  function showTooltip(mark,pointer=null) {
    const metric=data.measures.find(m=>m.key===mark.dataset.metric),group=mark.dataset.group;
    const isMean=mark.classList.contains('mean-point');
    if(isMean){
      tooltip.innerHTML=`<div class="tooltip-heading">${esc(metric.label)}</div><table class="tooltip-table"><tbody><tr class="tooltip-income-row group-${data.groups.indexOf(group)}"><th scope="row">${esc(group)} · EU27 average</th><td>${number.format(Number(mark.dataset.value))}</td></tr></tbody></table>`;
    }else{
      const rows=samples.get(key(metric.key,group)),selected=rows[Number(mark.dataset.index)],svg=mark.closest('svg'),span=Math.max(1,svg.getBoundingClientRect().width-59);
      const nearby=visibleGroups().flatMap(g=>samples.get(key(metric.key,g))).filter(r=>Math.abs(r[metric.key]-selected[metric.key])*span/100<=3).sort((a,b)=>a[metric.key]-b[metric.key]||data.groups.indexOf(a.group)-data.groups.indexOf(b.group));
      tooltip.innerHTML=`<div class="tooltip-heading">${esc(metric.label)}</div><table class="tooltip-table"><caption class="sr-only">Scores out of 100; country identities withheld</caption><tbody>${nearby.map(r=>`<tr class="tooltip-income-row group-${data.groups.indexOf(r.group)}"><th scope="row">${esc(r.group)}</th><td>${number.format(r[metric.key])}</td></tr>`).join('')}</tbody></table>`;
    }
    tooltip.hidden=false;
    const anchor=mark.getBoundingClientRect(),outer=root.getBoundingClientRect(),box=tooltip.getBoundingClientRect();
    tooltip.style.left=`${Math.max(4,Math.min(anchor.left-outer.left-12,outer.width-box.width-4))}px`;
    const anchorY=isMean?(pointer?.clientY??anchor.top+Math.min(anchor.height/2,120)):anchor.top;
    tooltip.style.top=`${Math.max(2,anchorY-outer.top-box.height-12)}px`;
  }
  const tooltipTarget='.rug-point,.mean-point';
  const tooltipUI=EFReportTooltip({stage,tooltip,target:tooltipTarget,draw:showTooltip,
    canShow:mark=>ready&&!state.hiddenGroups.has(mark.dataset.group)});
  stage.addEventListener('keydown',event=>{
    const mark=event.target.closest(tooltipTarget);if(!mark)return;
    if(mark.classList.contains('mean-point'))return;
    const rows=samples.get(key(mark.dataset.metric,mark.dataset.group));let next=Number(mark.dataset.index);
    if(event.key==='ArrowRight')next=Math.min(rows.length-1,next+1);
    else if(event.key==='ArrowLeft')next=Math.max(0,next-1);
    else if(event.key==='Home')next=0;
    else if(event.key==='End')next=rows.length-1;
    else return;
    event.preventDefault();tooltipUI.release();
    stage.querySelectorAll(`.rug-point[data-metric="${mark.dataset.metric}"][data-group="${mark.dataset.group}"]`).forEach(point=>point.setAttribute('tabindex','-1'));
    const target=stage.querySelector(`[data-metric="${mark.dataset.metric}"][data-group="${mark.dataset.group}"][data-index="${next}"]`);
    target.setAttribute('tabindex','0');target.focus({preventScroll:true});tooltipUI.preview(target);
  });

  function changeMode(mode) {
    if(!ready||state.mode===mode)return;
    state.mode=mode;
    $('single-view').setAttribute('aria-pressed',String(mode==='single'));
    $('multiple-view').setAttribute('aria-pressed',String(mode==='multiple'));
    $('indicator-control').hidden=mode!=='single';
    render();
    $('status').textContent=mode==='multiple'?'Showing all four indicators.':`Showing ${data.measures.find(m=>m.key===state.indicator).label}.`;
    reportView();
  }
  $('single-view').addEventListener('click',()=>changeMode('single'));
  $('multiple-view').addEventListener('click',()=>changeMode('multiple'));
  function updateIndicatorLabel() {
    const label=data.measures.find(m=>m.key===state.indicator).label;
    $('indicator-value').textContent=label;
    $('indicator').title=`Selected - ${label}`;
  }
  function selectIndicator(value) {
    if(!ready||state.indicator===value)return;
    state.indicator=value;$('indicator').value=value;updateIndicatorLabel();render({animate:true,forceMotion:true});
    $('status').textContent=`Showing ${data.measures.find(m=>m.key===state.indicator).label}.`;
    reportView();
  }
  function stepIndicator(direction) {
    if(!ready)return;
    const index=data.measures.findIndex(m=>m.key===state.indicator);
    selectIndicator(data.measures[(index+direction+data.measures.length)%data.measures.length].key);
  }
  $('indicator').addEventListener('change',event=>selectIndicator(event.target.value));
  $('indicator-previous').addEventListener('click',()=>stepIndicator(-1));
  $('indicator-next').addEventListener('click',()=>stepIndicator(1));

  // Light-theme export of the view on screen: legend, panel titles, axes and units; the site adds
  // the data item's title, source, notes and logo around it.
  function exportMarkup() {
    const measures=visibleMeasures(),groups=visibleGroups(),multiple=measures.length>1;
    const width=900,height=multiple?520:450,legendHeight=36,cols=multiple?2:1,gap=multiple?16:0;
    const cellWidth=(width-gap*(cols-1))/cols,cellHeight=(height-legendHeight)/Math.ceil(measures.length/cols);
    const {fontText}=EFEmbed.readTokens(),labelFont=`14px ${fontText}`;
    let x=0,legend=`<text class="export-legend" x="0" y="20">${esc(data.groupLabel)}</text>`;
    x+=EFEmbed.textWidth(data.groupLabel,labelFont)+16;
    groups.forEach(g=>{
      legend+=`<g class="group-${data.groups.indexOf(g)}"><line class="export-swatch" x1="${x}" x2="${x+24}" y1="15" y2="15"/><text class="export-legend" x="${x+30}" y="20">${esc(g)}</text></g>`;
      x+=30+EFEmbed.textWidth(g,labelFont)+20;
    });
    const panels=measures.map((m,i)=>chartSvg(m,cellWidth,cellHeight,{interactive:false,x:(i%cols)*(cellWidth+gap),y:legendHeight+Math.floor(i/cols)*cellHeight,title:true,showYAxis:cols===1||i%cols===0,showYTitle:i===0,largeXLabels:!multiple,idPrefix:'export-plot'})).join('');
    return {markup:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${legend}${panels}</svg>`,width,height};
  }
  async function buildExport(format) {
    const measures=visibleMeasures(),groups=visibleGroups();
    if(format==='csv'){
      const lines=[['Title',data.title],['Indicators',measures.map(m=>m.label).join('; ')],[data.groupLabel,groups.join('; ')||'None selected'],['Unit','Score (0–100)'],['Source',data.source],['Notes',data.notes],['Exported at',new Date().toISOString()],[],['Indicator','Group','Observation type','Score']];
      measures.forEach(m=>groups.forEach(g=>{m.values[g].forEach(v=>lines.push([m.label,g,'Member State',v]));lines.push([m.label,g,'EU27 average',m.averages[g]])}));
      return EFEmbed.csvFile(lines,data.id);
    }
    if(!groups.length)return null;
    const {markup,width,height}=exportMarkup();
    return EFEmbed.exportSvg(markup,{width,height,format,filename:data.id});
  }

  // The view in the page URL: ?view=single, ?indicator=<key> and ?hide=<groups>, defaults left out.
  const DEFAULT_INDICATOR='housing_barometer';
  function readView() {
    const params=EFEmbed.viewParams();
    if(params.get('view')==='single')state.mode='single';
    if(data.measures.some(m=>m.key===params.get('indicator')))state.indicator=params.get('indicator');
    const hidden=(params.get('hide')||'').toLowerCase().split(',');
    data.groups.filter(g=>hidden.includes(g.toLowerCase())).forEach(g=>state.hiddenGroups.add(g));
    if(state.hiddenGroups.size===data.groups.length)state.hiddenGroups.clear();
    $('single-view').setAttribute('aria-pressed',String(state.mode==='single'));
    $('multiple-view').setAttribute('aria-pressed',String(state.mode==='multiple'));
    $('indicator-control').hidden=state.mode!=='single';
    $('indicator').value=state.indicator;
    document.querySelectorAll('.legend-item').forEach(b=>b.setAttribute('aria-pressed',String(!state.hiddenGroups.has(b.dataset.income))));
  }
  function reportView() {
    EFEmbed.reportState({
      view:state.mode==='single'?'single':undefined,
      indicator:state.indicator!==DEFAULT_INDICATOR?state.indicator:undefined,
      hide:[...state.hiddenGroups].map(g=>g.toLowerCase()).join(',')||undefined,
    });
  }

  // Inline SVG uses live CSS tokens, so a theme change needs no redraw.
  EFEmbed.init({exports:['png','pdf','csv'],redraw(){},buildExport});
  new ResizeObserver(()=>{
    const width=stage.getBoundingClientRect().width;
    if(Math.abs(width-lastWidth)>.5){lastWidth=width;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{if(ready)render();});}
  }).observe(stage);

  fetch(document.body.dataset.source).then(response=>{if(!response.ok)throw Error('The chart data could not be loaded.');return response.json();}).then(async input=>{
    prepare(input);data=input;
    $('indicator').innerHTML=data.measures.map(m=>`<option value="${m.key}">${esc(m.label)}</option>`).join('');
    readView();updateIndicatorLabel();
    await document.fonts.ready;
    render();ready=true;
    ['single-view','multiple-view','indicator','indicator-previous','indicator-next'].forEach(id=>$(id).disabled=false);
    document.querySelectorAll('.legend-item').forEach(button=>button.disabled=false);
    $('status').className='sr-only';$('status').textContent=`${state.mode==='multiple'?'Four charts':'One chart'} loaded. Each group contains 27 Member State scores.`;
    reportView();EFEmbed.markReady();
  }).catch(error=>{
    $('status').className='ef-notice ef-notice--danger loading-message';$('status').textContent=`${error.message} Please reload the page.`;
    stage.setAttribute('aria-busy','false');EFEmbed.postHeight(true);
  });
})();
