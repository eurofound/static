let housingCountryMap, housingRegionalMap;
window.efChartNumber = value => new Intl.NumberFormat('en-IE', Math.abs(value) >= 10 || Number.isInteger(value) ?
  {maximumFractionDigits: 0} : {maximumSignificantDigits: 2}).format(Object.is(value, -0) ? 0 : value);

let housingMapLabelsVisible = false;

// Find an interior label position, retaining only labels with enough room.
// Coordinates and containment use the exact projected country path.
function housingNumericalLabels(svg, rendered, tokens) {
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
    const panel = fit.insets.find(p=>p.id===mark.dataset.inset) || fit;
    const label = efChartNumber(value), halfWidth = ctx.measureText(label).width/2 + 3, halfHeight = 10;
    if (box.width*panel.scale < halfWidth*2 || box.height*panel.scale < halfHeight*2) continue;
    const dx = halfWidth/panel.scale, dy = halfHeight/panel.scale;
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
      const cx=panel.translate[0]+x*panel.scale, cy=panel.translate[1]+y*panel.scale;
      const bounds={left:cx-halfWidth,right:cx+halfWidth,top:cy-halfHeight,bottom:cy+halfHeight};
      if(occupied.some(b=>bounds.left<b.right+3&&bounds.right>b.left-3&&bounds.top<b.bottom+3&&bounds.bottom>b.top-3))continue;
      const text=document.createElementNS(ns,'text');
      for(const [key,val] of Object.entries({x:cx,y:cy,'text-anchor':'middle','dominant-baseline':'central',
        'font-family':tokens.fontText,'font-size':14,'font-weight':600,fill:'#262626',stroke:'#ffffff',
        'stroke-opacity':.9,'stroke-width':3.5,'stroke-linejoin':'round','paint-order':'stroke fill',
        'data-country-label':id,'data-label-inset':mark.dataset.inset||''}))text.setAttribute(key,val);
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



// Use the same country reference frame for both geography views. The inset
// column must never change the mainland's scale or horizontal position.
function housingCentreMap(svg, rendered, width, reference) {
  const fit=rendered.layout, [x0,y0,x1,y1]=reference.projectedBounds, padding=8, gap=12;
  const oldScale=fit.scale, oldTranslate=[...fit.translate];
  const columns=2*Math.max(1,Math.min(4,Math.floor((reference.width-2*padding)/140)));
  const sidebarWidth=(reference.width-2*padding-(columns-1)*4)/columns;
  const mapLeft=reference.legendWidth+padding, mapRight=width-padding-sidebarWidth-gap;
  const scale=Math.min(reference.scale*.86,(mapRight-mapLeft)/(x1-x0));
  const geographyWidth=(x1-x0)*scale;
  const centredLeft=(mapLeft+width-padding-geographyWidth)/2;
  const geographyLeft=Math.max(mapLeft,Math.min(centredLeft,mapRight-geographyWidth));
  fit.scale=scale;fit.mapLeft=mapLeft;fit.mapWidth=mapRight-mapLeft;
  fit.translate=[geographyLeft-x0*scale,2-y0*scale];
  fit.mainHeight=Math.max(200,Math.ceil((y1-y0)*scale+2*padding));
  const main=rendered.marks.find(({mark})=>!mark.dataset.inset)?.mark.parentNode;
  if(main){
    main.setAttribute('transform',`translate(${fit.translate[0]},${fit.translate[1]}) scale(${scale})`);
    const clipId=main.parentNode.getAttribute('clip-path').slice(5,-1);
    const clip=svg.querySelector('#'+clipId+' rect');
    for(const [key,value]of Object.entries({x:mapLeft,width:fit.mapWidth,height:fit.mainHeight}))clip.setAttribute(key,value);
    const target=main.parentNode.querySelector('[data-malta-target]');
    if(target){
      for(const [i,key]of ['cx','cy'].entries())target.setAttribute(key,fit.translate[i]+(Number(target.getAttribute(key))-oldTranslate[i])*scale/oldScale);
      for(const key of ['rx','ry'])target.setAttribute(key,Math.max(12,Number(target.getAttribute(key))*scale/oldScale));
    }
  }
  // Leave the top-right numerical-label toggle clear of the first inset.
  let bottom=56;
  for(const panel of fit.insets){
    const left=width-padding-panel.width, top=bottom, dx=left-panel.left, dy=top-panel.top;
    svg.querySelector('[data-map-inset="'+panel.id+'"]').setAttribute('transform',`translate(${dx},${dy})`);
    panel.left=left;panel.top=top;panel.translate=[panel.translate[0]+dx,panel.translate[1]+dy];
    bottom+=panel.height+4;
  }
  fit.width=width;fit.height=Math.max(fit.mainHeight,fit.insets.length?bottom+4:0);
  rendered.height=fit.height;
  svg.setAttribute('width',width);svg.setAttribute('height',fit.height);
  svg.setAttribute('viewBox',`0 0 ${width} ${fit.height}`);svg.style.width=width+'px';
}

function housingNativeMap(host, options, tokens, exporting=false) {
  const api=state.mapViewMode==='nuts'?housingRegionalMap:housingCountryMap;
  const ns='http://www.w3.org/2000/svg', width=exporting?options.chart.width:host.clientWidth;
  const data=options.series[0].data.map(point=>({...point, [api.asset.level==='region'?'region':'country']:point.id, value:Number.isFinite(point.value)?point.value:null}));
  const joined=api.join(data);
  if(joined.unmatched.length||joined.duplicates.length||joined.invalid.length)throw Error('Unmatched or invalid housing geography: '+JSON.stringify({unmatched:joined.unmatched,duplicates:joined.duplicates,invalid:joined.invalid}));
  const max=options.colorAxis.max;
  const breaks=Array.from({length:10},(_,i)=>max*i/9);
  const mapOptions={width,breaks,dark:tokens.dark,unit:axisTitle(state.indicator)};
  const original=housingCountryMap.layout(width,mapOptions);
  const height=Math.max(200,16+(original.projectedBounds[3]-original.projectedBounds[1])*original.scale*.86);
  host.replaceChildren();host.classList.add('housing-native-map');host.style.height='auto';host.style.overflow='visible';
  host.setAttribute('aria-hidden','false');host.setAttribute('role','region');host.setAttribute('aria-label',options.title.text);
  const heading=document.createElement('h2');heading.className='housing-map-title';heading.textContent=options.title.text;
  const sub=document.createElement('p');sub.className='housing-map-subtitle';sub.textContent=options.subtitle.text;
  const svg=document.createElementNS(ns,'svg');host.append(heading,sub,svg);
  const rendered=api.draw(svg,data,{...mapOptions,height,title:options.title.text+'. '+sub.textContent,interactive:!exporting});
  housingCentreMap(svg,rendered,width,original);
  rendered.marks.forEach(({mark})=>mark.querySelectorAll('title').forEach(t=>t.remove()));
  const labels=housingNumericalLabels(svg,rendered,tokens);
  labels.layer.setAttribute('display',housingMapLabelsVisible?'inline':'none');
  const headerHeight=heading.offsetHeight+sub.offsetHeight+20;
  const top=Math.max(width<600?142:96,headerHeight);svg.style.marginTop=(top-headerHeight)+'px';
  const chart={nativeMap:true,renderTo:host,options,chartWidth:width,chartHeight:top+rendered.height,
    series:[],colorAxis:[{min:breaks[0],max:breaks.at(-1)}],nativeScale:{breaks,colours:rendered.scale.colours},
    destroy(){labels.dispose();svg.efMapDispose?.();host.replaceChildren();},
    setLabels(show){labels.layer.setAttribute('display',show?'inline':'none');host.querySelector('.housing-map-label-toggle')?.setAttribute('aria-pressed',String(show));},
    getSVG(){
      const root=document.createElementNS(ns,'svg');root.setAttribute('xmlns',ns);root.setAttribute('width',width);root.setAttribute('height',chart.chartHeight);root.setAttribute('viewBox',`0 0 ${width} ${chart.chartHeight}`);
      const ctx=document.createElement('canvas').getContext('2d');
      const addText=(text,y,size,weight,font)=>{const t=document.createElementNS(ns,'text');
        for(const [k,v]of Object.entries({x:4,y,fill:tokens.heading,'font-family':font,'font-size':size,'font-weight':weight}))t.setAttribute(k,v);t.textContent=text;root.append(t);};
      ctx.font=`600 25px ${tokens.fontHeading}`;const titleLines=wrapText(ctx,heading.textContent,width-12);
      titleLines.forEach((line,i)=>addText(line,28+i*32.5,25,600,tokens.fontHeading));
      ctx.font=`17.25px ${tokens.fontText}`;wrapText(ctx,sub.textContent,width-12).forEach((line,i)=>addText(line,28+titleLines.length*32.5+i*24,17.25,400,tokens.fontText));
      const map=svg.cloneNode(true);map.style.marginTop='0';map.setAttribute('y',top);root.append(map);return new XMLSerializer().serializeToString(root);
    }};
  if(exporting)return chart;
  const toggle=document.createElement('button');toggle.type='button';toggle.className='ef-button housing-map-label-toggle';
  toggle.title='Display numerical labels';toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-pressed',String(housingMapLabelsVisible));
  toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16M4 19h16"/><text x="12" y="15.5" text-anchor="middle">123</text></svg>';
  toggle.style.top=top+'px';host.append(toggle);
  toggle.onclick=()=>{releaseTooltip();housingMapLabelsVisible=!housingMapLabelsVisible;activeCharts.filter(c=>c.nativeMap).forEach(c=>c.setLabels(housingMapLabelsVisible));};
  const tip=document.createElement('div');tip.className='housing-map-tooltip';tip.hidden=true;tip.setAttribute('role','status');host.append(tip);
  chart.tooltip={container:tip,isHidden:true,hide(){if(pinnedTooltip)return;tip.hidden=true;this.isHidden=true;}};
  const show=mark=>{
    if(pinnedTooltip||!mark)return;
    activeCharts.filter(c=>c!==chart).forEach(c=>c.tooltip?.hide(0));
    const id=mark.dataset.geography,row=rendered.joined.values.get(id),feature=api.asset.geojson.features.find(f=>f.properties.id===id);
    const point={id,name:row?.name||feature?.properties.name||mark.getAttribute('aria-label').split(':')[0],properties:feature?.properties||{},value:row?.value??null,color:rendered.scale.colour(row?.value),series:{chart}};
    tip.innerHTML=options.tooltip.formatter.call({point});tip.hidden=false;chart.tooltip.isHidden=false;
    const r=mark.getBoundingClientRect(),frame=host.getBoundingClientRect();
    tip.style.left=Math.max(4,Math.min(width-tip.offsetWidth-4,r.right-frame.left+8))+'px';
    tip.style.top=Math.max(top,Math.min(chart.chartHeight-tip.offsetHeight-4,r.top-frame.top))+'px';
  };
  const geography=event=>event.target.closest?.('[data-geography]')||(event.target.closest?.('[data-malta-target]')?rendered.marks.find(e=>e.id.startsWith('MT'))?.mark:null);
  let releaseClick=false;
  const beforeClick=()=>{releaseClick=!!pinnedTooltip;};window.addEventListener('click',beforeClick,true);
  for(const type of ['pointerenter','pointermove','focus','pointerleave','blur','click','keydown'])svg.addEventListener(type,event=>{
    const mark=geography(event);if(!mark)return;event.stopImmediatePropagation();
    if(type==='pointerenter'||type==='focus')show(mark);
    else if(type==='pointerleave'||type==='blur')chart.tooltip.hide();
    else if(type==='keydown'&&event.key==='Escape')releaseTooltip();
    else if(type==='keydown'&&['Enter',' '].includes(event.key)){event.preventDefault();if(pinnedTooltip)releaseTooltip();else{show(mark);pinDisplayedTooltip(chart);}}
    else if(type==='click'&&chart.tooltip.isHidden&&!releaseClick){show(mark);pinDisplayedTooltip(chart);}
  },true);
  const destroy=chart.destroy;chart.destroy=()=>{window.removeEventListener('click',beforeClick,true);destroy();};
  return chart;
}
