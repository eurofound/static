// Trusted offline choropleth helpers. The server supplies one versioned asset.
// ef-map-layout-v8: content-sized legends and top-left aligned geography.
function installEfMap(asset) {
  const names = {
    AT:['Austria','AUT'],BE:['Belgium','BEL'],BG:['Bulgaria','BGR'],HR:['Croatia','HRV'],CY:['Cyprus','CYP'],
    CZ:['Czechia','CZE','Czech Republic'],DK:['Denmark','DNK'],EE:['Estonia','EST'],FI:['Finland','FIN'],
    FR:['France','FRA'],DE:['Germany','DEU'],EL:['Greece','GRC','GR'],HU:['Hungary','HUN'],IE:['Ireland','IRL'],
    IT:['Italy','ITA'],LV:['Latvia','LVA'],LT:['Lithuania','LTU'],LU:['Luxembourg','LUX'],MT:['Malta','MLT'],
    NL:['Netherlands','NLD','The Netherlands'],PL:['Poland','POL'],PT:['Portugal','PRT'],RO:['Romania','ROU'],
    SK:['Slovakia','SVK','Slovak Republic'],SI:['Slovenia','SVN'],ES:['Spain','ESP'],SE:['Sweden','SWE'],
    UK:['United Kingdom','GBR','GB','UK'],NO:['Norway','NOR'],IS:['Iceland','ISL'],CH:['Switzerland','CHE'],
    LI:['Liechtenstein','LIE'],AL:['Albania','ALB'],MK:['North Macedonia','MKD','Macedonia'],
    ME:['Montenegro','MNE'],RS:['Serbia','SRB'],BA:['Bosnia and Herzegovina','BIH','Bosnia-Herzegovina'],
    XK:['Kosovo','XKX','XKS'],UA:['Ukraine','UKR'],TR:['Türkiye','TUR','Turkey']
  };
  const normal = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[\s._–-]+/g,' ');
  const aliases = new Map();
  Object.entries(names).forEach(([id, values]) => [id,...values].forEach(value=>aliases.set(normal(value),id)));
  if (asset.level === 'country') asset.geojson.features.forEach(f=>aliases.set(normal(f.properties.name),f.properties.id));
  const features = new Map(asset.geojson.features.map(f=>[f.properties.id,f]));
  // Context outlines supply orientation only. They are never regional data keys
  // and cannot turn missing NUTS coverage into an accepted national observation.
  const displayGeography = {type:'FeatureCollection',features:[
    ...(asset.contextGeojson?.features || []), ...asset.geojson.features
  ]};
  const aggregates = /^(eu ?\d*|eu ?\d* ?\(.*\)|european union.*|euro area.*|ea ?\d*|europe|total|average|oecd|efta)$/i;
  const countryCode = value => aliases.get(normal(value)) || null;
  const nominal = {
    blue:['#046C99','#9ABBD9'],orange:['#AD5D20','#E3A36D'],green:['#4E6B3C','#A6BF94'],purple:['#5C4E8E','#B3A6DB'],
    teal:['#4E7F8C','#94BDC7'],red:['#A03B45','#DF939B'],gold:['#C0A05C','#DBC58F'],slate:['#21374F','#A9BED4']
  };
  function categorical(options) {
    if(options.mode!==undefined&&!['numeric','categorical'].includes(options.mode))throw Error('Choose numeric or categorical map mode.');
    return options.mode==='categorical';
  }
  function categoryScale(categories, options={}) {
    if(!Array.isArray(categories)||!categories.length||categories.length>8)throw Error('Categorical maps need 1–8 explicit categories; use separate panels for more categories.');
    const used=new Set(),usedColours=new Set();
    const definitions=categories.map((category,i)=>{
      if(!category||typeof category.key!=='string'||!category.key.trim()||typeof category.label!=='string'||!category.label.trim())throw Error('Each map category needs a nonempty string key and label.');
      if(used.has(category.key))throw Error('Duplicate map category: '+category.key);
      used.add(category.key);
      const colour=category.colour??Object.keys(nominal)[i];
      if(!Object.hasOwn(nominal,colour)||usedColours.has(colour))throw Error('Use a distinct Eurofound palette colour name for each map category.');
      usedColours.add(colour);
      return {key:category.key,label:category.label,colour:nominal[colour][options.dark===true?1:0]};
    });
    const byKey=new Map(definitions.map((entry,i)=>[entry.key,i]));
    const index=key=>byKey.get(key)??-1,noData=options.dark===true?asset.noDataDark:asset.noData;
    const entry=key=>{
      if(key===null)return null;
      if(!byKey.has(key))throw Error('Unknown map category: '+String(key));
      return definitions[byKey.get(key)];
    };
    return {categories:definitions,colours:definitions.map(d=>d.colour),noData,index,
      colour:key=>entry(key)?.colour??noData,label:key=>entry(key)?.label??'No data'};
  }
  function join(rows, options={}) {
    const isCategory=categorical(options),categories=isCategory?categoryScale(options.categories,options):null;
    const values = new Map(), unmatched = [], duplicates = [], invalid = [], aggregateRows = [];
    for (const row of rows) {
      const raw = row.country ?? row.region;
      if (aggregates.test(normal(raw))) { aggregateRows.push(row); continue; }
      const id = asset.level === 'region' ? String(raw ?? '').trim().toUpperCase() : countryCode(raw);
      if (!features.has(id)) { unmatched.push(String(raw ?? '')); continue; }
      if (values.has(id)) { duplicates.push(id); continue; }
      // Null/missing is never coerced to zero, and source flags are retained.
      if(isCategory) {
        if(row.category!==null&&(typeof row.category!=='string'||categories.index(row.category)<0))invalid.push(id);
        values.set(id,{...row,id,category:row.category});
      } else {
        if (row.value !== null && (typeof row.value !== 'number' || !Number.isFinite(row.value))) invalid.push(id);
        values.set(id, {...row, id, value:typeof row.value === 'number' && Number.isFinite(row.value) ? row.value : null});
      }
    }
    return {values, unmatched, duplicates, invalid, aggregates:aggregateRows};
  }
  const nice = value => {
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const fraction = value / magnitude;
    return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10) * magnitude;
  };
  function scale(values, options={}) {
    const numbers = values.filter(v=>typeof v==='number' && Number.isFinite(v));
    const dark = options.dark === true;
    let colours = dark ? [...asset.ramp].reverse() : [...asset.ramp];
    if (options.diverging) colours = dark
      ? ['#E3A36D','#D8B190','#C9BCAE','#BDC1C8','#B5BDCE','#AFBFD2','#A8BFD6','#A1BED8','#9ABBD9']
      : ['#AD5D20','#C38960','#D8B59E','#EADFD7','#ECEFF2','#D3E3EB','#A2C7D8','#73AAC3','#046C99'];
    const noData = dark ? asset.noDataDark : asset.noData;
    if (!numbers.length) return {breaks:[],colours:[],noData,index:()=>-1,colour:()=>noData};
    let breaks = options.breaks ? [...options.breaks] : null;
    if (breaks && (breaks.length < 2 || breaks.length > 10 || breaks.some((v,i)=>!Number.isFinite(v)||(i>0&&v<=breaks[i-1])))) throw Error('Map legend boundaries must be 2–10 increasing numbers.');
    if (!breaks) {
      let low, high;
      if (options.domain) {
        [low, high] = options.domain;
        if (!Number.isFinite(low)||!Number.isFinite(high)||low>=high) throw Error('Invalid map domain.');
      } else {
        low = Math.min(0,...numbers); high = Math.max(0,...numbers);
        if (options.diverging) { high = Math.max(Math.abs(low),Math.abs(high)); low = -high; }
        if (low === high) high = low + 1;
        const step = nice((high-low)/9);
        if (options.diverging) { high = Math.ceil(high/(step*4.5))*step*4.5; low = -high; }
        else { low = Math.floor(low/step)*step; high = low + 9*step; }
      }
      breaks = Array.from({length:10},(_,i)=>low+(high-low)*i/9);
    }
    if (Math.min(...numbers)<breaks[0] || Math.max(...numbers)>breaks.at(-1)) throw Error('Map legend would clip verified values. Widen its domain.');
    colours = Array.from({length:breaks.length-1},(_,i)=>colours[Math.round(i*(colours.length-1)/Math.max(1,breaks.length-2))]);
    const index = value => {
      if (typeof value!=='number'||!Number.isFinite(value)) return -1;
      if (value<breaks[0]||value>breaks.at(-1)) return -1;
      const upper = breaks.findIndex((b,i)=>i>0&&value<b);
      return upper === -1 ? breaks.length-2 : upper-1;
    };
    return {breaks,colours,noData,index,colour:value=>colours[index(value)] || noData};
  }
  const project = point => efMapProject(point);
  const geometryCache = new Map();
  const defaultBounds = asset.viewportBounds || asset.bounds || [-25,34,45,72];
  // The same regional identifier can contain several distant polygons (FRY at
  // NUTS1). Each geographic panel clips the original feature, never invents or
  // reallocates regional values. These extents contain the bundled 2021/2024
  // boundaries, including Saint-Martin in Guadeloupe and the Madeira islets.
  const overseas = [
    {id:'azores',label:'Azores',prefix:'PT2',bounds:[-31.5,36.7,-24.8,40]},
    {id:'madeira',label:'Madeira',prefix:'PT3',bounds:[-17.5,29.9,-15.5,33.4]},
    {id:'canarias',label:'Canary Islands',prefix:'ES7',bounds:[-18.4,27.4,-13.1,29.5]},
    {id:'guadeloupe',label:'Guadeloupe',prefix:'FRY1',bounds:[-63.3,15.6,-60.9,18.4]},
    {id:'martinique',label:'Martinique',prefix:'FRY2',bounds:[-61.4,14.2,-60.6,15.1]},
    {id:'guyane',label:'French Guiana',prefix:'FRY3',bounds:[-54.8,1.9,-51.4,6]},
    {id:'reunion',label:'Réunion',prefix:'FRY4',bounds:[55,-21.6,56,-20.6]},
    {id:'mayotte',label:'Mayotte',prefix:'FRY5',bounds:[44.8,-13.2,45.5,-12.4]},
    {id:'svalbard',label:'Svalbard',prefix:'NO0B2',bounds:[10,74,34,81]}
  ];
  // Native SVG and Highcharts share the same clipped, sampled geometry. Overseas
  // islands cannot distort the mainland fit or silently hide observed values.
  function visibleGeometry(bounds=defaultBounds) {
    const key=Array.isArray(bounds)?bounds.join(','):'';
    if(geometryCache.has(key))return geometryCache.get(key);
    const geojson=efMapClipGeometry(displayGeography,bounds);
    const projectedBounds=[Infinity,Infinity,-Infinity,-Infinity],visible=[];
    for(const feature of geojson.features) {
      const rings=feature.geometry.coordinates.flatMap(polygon=>polygon.map(ring=>ring.map(point=>{
        const p=project(point);
        if(!p.every(Number.isFinite))throw Error('The geographic extent reaches beyond the supported map projection.');
        projectedBounds[0]=Math.min(projectedBounds[0],p[0]);projectedBounds[1]=Math.min(projectedBounds[1],p[1]);
        projectedBounds[2]=Math.max(projectedBounds[2],p[0]);projectedBounds[3]=Math.max(projectedBounds[3],p[1]);
        return p;
      })));
      visible.push({feature,rings,path:rings.map(ring=>ring.map((p,i)=>(i?'L':'M')+p[0].toFixed(7)+','+p[1].toFixed(7)).join('')+'Z').join('')});
    }
    if(!visible.length)throw Error('No bundled geography is visible within the map extent.');
    const result={features:visible,projectedBounds,geojson};
    if(geometryCache.size>=24)geometryCache.delete(geometryCache.keys().next().value);
    geometryCache.set(key,result);return result;
  }
  function insetPanels(rows=[], options={}) {
    if(asset.level!=='region')return [];
    const bounds=options.bounds || defaultBounds;
    visibleGeometry(bounds); // Validate an explicitly supplied mainland extent.
    const selected=new Set(join(rows,options).values.keys());
    const panels=[];
    for(const definition of overseas) {
      // Null and true zero are observations too: show their region and let the
      // shared scale distinguish zero from the explicit No data fill.
      const ids=[...selected].filter(id=>id.startsWith(definition.prefix)||(id==='FRY'&&definition.prefix.startsWith('FRY')));
      if(!ids.length)continue;
      const geometry=visibleGeometry(definition.bounds);
      const outside=geometry.geojson.features.filter(feature=>ids.includes(feature.properties.id)).some(feature=>
        feature.geometry.coordinates.some(polygon=>polygon.some(ring=>ring.some(([lon,lat])=>lon<bounds[0]||lon>bounds[2]||lat<bounds[1]||lat>bounds[3]))));
      if(outside)panels.push({...definition,geometry});
    }
    return panels;
  }
  function validateRows(rows, geometry, options={}) {
    const isCategory=categorical(options),joined=join(rows,options);
    if (joined.unmatched.length || joined.duplicates.length || joined.invalid.length) throw Error([
      joined.unmatched.length && 'Unmatched geography: '+joined.unmatched.join(', ')+
        (joined.unmatched.some(value=>countryCode(value)==='TR'||/^TR[A-Z0-9]/i.test(value))&&!asset.includesTurkey?' — use the matching -with-turkey geography to include Türkiye.':''),
      joined.duplicates.length && 'Multiple values for geography (select a year/series first): '+joined.duplicates.join(', '),
      joined.invalid.length && (isCategory?'Unknown or invalid map categories: ':'Non-numeric map values: ')+joined.invalid.join(', ')
    ].filter(Boolean).join('; '));
    const visibleIds=new Set(geometry.features.map(({feature})=>feature.properties.id));
    const offMap=[...joined.values.values()].filter(row=>(isCategory?row.category:row.value)!==null && !visibleIds.has(row.id));
    if(offMap.length)throw Error('Geography outside the map extent; add an inset or widen bounds: '+offMap.map(r=>r.id).join(', '));
    return joined;
  }
  function highchartsMapView(rows=[], options={}) {
    validateRows(rows,visibleGeometry(options.bounds || defaultBounds),options);
    installHighchartsMaltaTarget(window.Highcharts);
    return installEfMapProjection(window.Highcharts);
  }
  const isMalta = properties => (properties.country || properties.id)==='MT';
  // A small coastline-following shadow fades out behind the unchanged islands.
  // The larger pointer target is invisible and never appears in image exports.
  // One target serves the archipelago; at NUTS3 its nearest region handles it.
  function maltaShadowLayers(box) {
    const width=Math.min(2.3,Math.max(box.width,box.height)*.6);
    return [[width,.045],[width*1.3/2.3,.075],[width*.6/2.3,.14]];
  }
  function maltaTarget(boxes) {
    if(!boxes.length)return null;
    const x0=Math.min(...boxes.map(b=>b.x)),y0=Math.min(...boxes.map(b=>b.y));
    const x1=Math.max(...boxes.map(b=>b.x+b.width)),y1=Math.max(...boxes.map(b=>b.y+b.height));
    return {cx:(x0+x1)/2,cy:(y0+y1)/2,rx:Math.max(12,(x1-x0)*2),ry:Math.max(12,(y1-y0)*2)};
  }
  function nearestMalta(entries,x,y) {
    return entries.reduce((best,entry)=>{
      const d=(entry.x+entry.width/2-x)**2+(entry.y+entry.height/2-y)**2;
      return !best||d<best.distance?{entry,distance:d}:best;
    },null)?.entry;
  }
  function installHighchartsMaltaTarget(Highcharts) {
    if(!Highcharts?.addEvent || !Highcharts.Chart || Highcharts._efMaltaTargetInstalled)return;
    Highcharts._efMaltaTargetInstalled=true;
    Highcharts.addEvent(Highcharts.Chart,'render',function(){
      this.efMaltaTarget?.destroy();this.efMaltaTarget=null;
      if(this.options?.mapView?.projection?.name!==efMapProjection.name)return;
      const chart=this,container=chart.container.getBoundingClientRect();
      if(!container.width||!container.height)return;
      const sx=chart.chartWidth/container.width,sy=chart.chartHeight/container.height,entries=[];
      for(const series of chart.series || [])if(series.visible!==false)for(const point of series.points || []) {
        if(!isMalta(point.properties || point.options?.properties || {id:point.id}))continue;
        const rect=point.graphic?.element?.getBoundingClientRect();
        if(!rect || !rect.width || !rect.height)continue;
        entries.push({point,x:(rect.left-container.left)*sx,y:(rect.top-container.top)*sy,width:rect.width*sx,height:rect.height*sy});
      }
      const target=maltaTarget(entries);if(!target)return;
      const layers=[];
      chart.efMaltaTarget={destroy(){layers.forEach(layer=>layer.destroy());}};
      for(const entry of entries) {
        const graphic=entry.point.graphic,d=graphic.attr('d');
        for(const [width,opacity] of maltaShadowLayers(entry))layers.push(chart.renderer.createElement('path').attr({
          d,fill:'none',stroke:'#8493a3','stroke-width':width,'stroke-opacity':opacity,
          'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke',
          'pointer-events':'none','aria-hidden':'true','data-malta-shadow':'true',zIndex:-1
        }).add(graphic.parentGroup));
      }
      // Exported SVG keeps only the faint coastline shadow, never a target oval.
      if(chart.renderer.forExport)return;
      const group=chart.renderer.g('ef-malta-target').attr({zIndex:2}).add();layers.push(group);
      const halo=chart.renderer.createElement('ellipse').attr({...target,fill:'transparent',stroke:'none',
        'pointer-events':'all','data-malta-target':'true','aria-hidden':'true'}).add(group);
      let active;
      const selected=event=>nearestMalta(entries,(event.clientX-container.left)*sx,(event.clientY-container.top)*sy)?.point;
      halo.on('mousemove',event=>{const point=selected(event);if(point&&point!==active){active?.onMouseOut?.();active=point;point.onMouseOver?.(event);}});
      halo.on('mouseout',()=>{active?.onMouseOut?.();active=null;});
      halo.on('click',event=>{const point=selected(event);point?.onMouseOver?.(event);point?.firePointEvent?.('click',event);});
    });
    Highcharts.addEvent(Highcharts.Chart,'destroy',function(){this.efMaltaTarget?.destroy();});
  }
  function legendLines(unit, width) {
    const lines=[''],limit=Math.max(1,width-16);
    for(const word of String(unit||'').split(/\s+/).filter(Boolean)) {
      const chunks=[''];
      for(const character of word) {
        if(chunks.at(-1)&&legendTextWidth(chunks.at(-1)+character)>limit)chunks.push(character);
        else chunks[chunks.length-1]+=character;
      }
      for(const chunk of chunks) {
        if(legendTextWidth((lines.at(-1)+' '+chunk).trim())>limit&&lines.at(-1))lines.push(chunk);
        else lines[lines.length-1]=(lines.at(-1)+' '+chunk).trim();
      }
    }
    return lines.filter(Boolean);
  }
  function insetLabelLines(label,width) {
    const limit=Math.max(8,Math.floor((width-8)/6)),lines=[''];
    for(const word of label.split(' ')) {
      if((lines.at(-1)+' '+word).trim().length>limit&&lines.at(-1))lines.push(word);
      else lines[lines.length-1]=(lines.at(-1)+' '+word).trim();
    }
    return lines;
  }
  function categoryLegend(options,width) {
    const scale=categoryScale(options.categories,options),heading=legendLines(options.legendTitle,width);
    let y=heading.length?heading.length*17+20:20;
    const entries=scale.categories.map(entry=>{
      const lines=legendLines(entry.label,width-22),top=y;
      y+=Math.max(18,lines.length*17)+10;
      return {...entry,lines,top};
    });
    return {entries,heading,noDataY:y+4,height:y+34};
  }
  let measureContext;
  function legendTextWidth(value, size=13) {
    if(measureContext===undefined)measureContext=document.createElement?.('canvas')?.getContext?.('2d') || null;
    if(measureContext) {
      measureContext.font=size+'px "Source Sans 3", sans-serif';
      return measureContext.measureText(String(value || '')).width;
    }
    // Conservative fallback for non-browser rendering/measurement.
    return String(value || '').length*size*.54;
  }
  function legendColumn(options,maximum) {
    if(categorical(options))return Math.min(maximum,Math.max(112,
      16+legendTextWidth(options.legendTitle),
      ...categoryScale(options.categories,options).categories.map(c=>38+legendTextWidth(c.label))));
    const numeric=scale((options.rows || []).map(r=>r.value),options),format=window.efChartNumber || String;
    return Math.min(maximum,Math.max(88,16+legendTextWidth(options.unit),
      ...[numeric.breaks[0],numeric.breaks.at(-1)].filter(Number.isFinite).map(v=>38+legendTextWidth(format(v),14))));
  }
  function layout(requestedWidth=800, options={}) {
    if(!Number.isFinite(requestedWidth)||requestedWidth<=0)throw Error('Invalid map width.');
    const available=Math.max(280,requestedWidth),bounds=options.bounds || defaultBounds;
    const geometry=visibleGeometry(bounds),[x0,y0,x1,y1]=geometry.projectedBounds;
    const isCategory=categorical(options);
    const dx=x1-x0,dy=y1-y0,padding=8,topPadding=2;
    const maximumLegendWidth=Math.floor(isCategory?Math.min(240,Math.max(144,available*.3)):available<480?104:144);
    const legendWidth=Math.ceil(legendColumn(options,maximumLegendWidth));
    // Scale the map geometry, not the SVG's typography. The legend occupies the
    // recovered width; on narrow screens reserve legible labels before fitting.
    // Reclaim only blank legend space: keep the established geographic scale.
    const mapWidth=Math.min((available-2*padding)*.73,available-maximumLegendWidth-2*padding);
    const width=Math.ceil(legendWidth+mapWidth+2*padding),naturalHeight=mapWidth*dy/dx+2*padding;
    const legendLayout=isCategory?categoryLegend(options,legendWidth):null;
    const minHeight=isCategory?200:Math.max(200,legendLines(options.unit,legendWidth).length*17+142);
    for(const key of ['maxHeight','height'])if(options[key]!==undefined&&(!Number.isFinite(options[key])||options[key]<minHeight))throw Error('Invalid '+(key==='maxHeight'?'maximum ':'')+'map height.');
    const cap=options.height===undefined?options.maxHeight:Math.min(options.height,options.maxHeight??Infinity);
    const geographyHeight=Math.max(minHeight,Math.ceil(Math.min(cap??Infinity,naturalHeight)));
    const mainHeight=Math.max(geographyHeight,legendLayout?.height||0);
    const factor=Math.min(mapWidth/dx,(geographyHeight-2*padding)/dy);
    const translate=[legendWidth+padding-x0*factor,topPadding-y0*factor];
    // Half the previous card width and height, packing twice as many columns.
    // Keep captions at 12px and wrap them instead of scaling their typography.
    const definitions=insetPanels(options.rows || [],options),columns=2*Math.max(1,Math.min(4,Math.floor((width-2*padding)/140)));
    const gap=4,cardWidth=(width-2*padding-(columns-1)*gap)/columns,cardHeight=56;
    const insets=definitions.map((panel,i)=>{
      const left=padding+(i%columns)*(cardWidth+gap),top=mainHeight+8+Math.floor(i/columns)*(cardHeight+gap);
      const [ix0,iy0,ix1,iy1]=panel.geometry.projectedBounds,idx=ix1-ix0,idy=iy1-iy0;
      const labelLines=insetLabelLines(panel.label,cardWidth),plotTop=labelLines.length*13+5;
      const scale=Math.min((cardWidth-8)/idx,(cardHeight-plotTop-4)/idy);
      return {...panel,left,top,width:cardWidth,height:cardHeight,scale,labelLines,plotTop,
        translate:[left+4+(cardWidth-8-idx*scale)/2-ix0*scale,top+plotTop+(cardHeight-plotTop-4-idy*scale)/2-iy0*scale]};
    });
    const height=mainHeight+(insets.length?Math.ceil(insets.length/columns)*(cardHeight+gap)+8:0);
    return {width,height,mainHeight,legendWidth,legendLayout,mapLeft:legendWidth+padding,mapWidth,bounds:[...bounds],projectedBounds:[...geometry.projectedBounds],scale:factor,translate,geometry,insets};
  }
  let serial = 0;
  function draw(svg, rows, options={}) {
    svg.efMapDispose?.();
    const fit=layout(options.width===undefined?800:options.width,{...options,rows}),{width,height}=fit;
    const isCategory=categorical(options);
    const joined=validateRows(rows,{features:[...fit.geometry.features,...fit.insets.flatMap(panel=>panel.geometry.features)]},options);
    const colourScale = isCategory?categoryScale(options.categories,options):scale([...joined.values.values()].map(r=>r.value),options);
    const ns = 'http://www.w3.org/2000/svg', dark = options.dark===true;
    const ink = dark?'#E8EAEE':'#3A4664', border = dark?'#314466':'#ffffff';
    const format = window.efChartNumber || (v=>String(v));
    const label = value => isCategory?colourScale.label(value):format(value)+(options.unit?' '+options.unit:'');
    svg.replaceChildren(); svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.setAttribute('width',width);svg.setAttribute('height',height);svg.style.width=width+'px';svg.style.maxWidth='100%';svg.style.height='auto';
    svg.setAttribute('role','img');svg.setAttribute('aria-label',options.title || 'Choropleth map');
    const add = (parent,tag,attrs={},text='') => {const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text)el.textContent=text;parent.appendChild(el);return el;};
    const text = (parent,x,y,value,attrs={})=>add(parent,'text',{x,y,fill:ink,'font-family':'Source Sans 3, sans-serif','font-size':14,...attrs},value);
    const legend = add(svg,'g',{'aria-label':isCategory?'Map categories':'Map colour scale','data-position':'left'}), keys=[];
    const left=8,n=colourScale.colours.length,unitLines=legendLines(options.unit,fit.legendWidth);
    if(!isCategory)unitLines.forEach((line,i)=>text(legend,left,20+i*17,line,{'font-size':13}));
    const legendTop=options.unit?unitLines.length*17+20:20;
    const legendHeight=Math.max(72,Math.min(200,fit.mainHeight-legendTop-58)),swatchWidth=16;
    if(isCategory) {
      fit.legendLayout.heading.forEach((line,i)=>text(legend,left,20+i*17,line,{'font-size':13}));
      fit.legendLayout.entries.forEach(entry=>{
        const key=add(legend,'g',{'aria-label':entry.label,'data-category':entry.key});
        add(key,'rect',{x:left,y:entry.top,width:16,height:14,fill:entry.colour});
        entry.lines.forEach((line,i)=>text(key,left+22,entry.top+12+i*17,line,{'font-size':13}));
        keys.push(key);
      });
    } else if (n) {
      text(legend,left+swatchWidth+6,legendTop+5,format(colourScale.breaks.at(-1)));
      text(legend,left+swatchWidth+6,legendTop+legendHeight,format(colourScale.breaks[0]));
      colourScale.colours.forEach((fill,i)=>{
        const swatch=add(legend,'rect',{x:left,y:legendTop+(n-1-i)*legendHeight/n,width:swatchWidth,height:legendHeight/n,fill});
        const caption=label(colourScale.breaks[i])+' to '+label(colourScale.breaks[i+1])+(i<n-1?' (upper bound excluded)':'');
        add(swatch,'title',{},caption);swatch.setAttribute('aria-label',caption);keys.push(swatch);
      });
    }
    const noDataY=isCategory?fit.legendLayout.noDataY:n?legendTop+legendHeight+22:legendTop;
    add(legend,'rect',{x:left,y:noDataY,width:16,height:12,fill:colourScale.noData,stroke:dark?'#6B7690':'#aab5c1','stroke-width':.5});
    text(legend,left+22,noDataY+11,'No data',{'font-size':12});
    const clip='ef-map-clip-'+(++serial), defs=add(svg,'defs');
    add(add(defs,'clipPath',{id:clip}),'rect',{x:fit.mapLeft,y:0,width:fit.mapWidth,height:fit.mainHeight});
    const clipped=add(svg,'g',{'clip-path':`url(#${clip})`});
    const malta=fit.geometry.features.filter(({feature})=>isMalta(feature.properties)).map(({feature,rings,path})=>{
      const points=rings.flat(),xs=points.map(p=>fit.translate[0]+fit.scale*p[0]),ys=points.map(p=>fit.translate[1]+fit.scale*p[1]);
      return {id:feature.properties.id,path,x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
    });
    const target=maltaTarget(malta);
    // This layer precedes all real shapes, so an exact island hit always wins.
    const maltaHalo=target&&options.interactive!==false?add(clipped,'ellipse',{...target,fill:'transparent',stroke:'none',
      'data-malta-target':'true','aria-hidden':'true','pointer-events':'all'}):null;
    const map=add(clipped,'g',{transform:`translate(${fit.translate[0]},${fit.translate[1]}) scale(${fit.scale})`});
    for(const entry of malta)for(const [width,opacity] of maltaShadowLayers(entry))add(map,'path',{
      d:entry.path,fill:'none',stroke:dark?'#c2ccd7':'#8493a3','stroke-width':width,'stroke-opacity':opacity,
      'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke',
      'pointer-events':'none','aria-hidden':'true','data-malta-shadow':entry.id
    });
    const marks=[];
    const drawFeatures=(parent,geometry,panelId)=>geometry.features.forEach(({feature:f,path})=>{
      const contextOnly=f.properties.contextOnly===true;
      const row=contextOnly?undefined:joined.values.get(f.properties.id),value=(isCategory?row?.category:row?.value) ?? null;
      const name=asset.level==='country' ? names[f.properties.id]?.[0] || f.properties.name : f.properties.name;
      const caption=name+': '+(value===null?'No data':label(value))+(row?.flag?' ('+row.flag+')':'');
      // Tiny zero-valued islands must remain visible against white even when
      // their legitimate fill is the lightest ramp colour.
      const outline=panelId?(dark?'#7d8da5':'#92a3b5'):border;
      const mark=add(parent,'path',{d:path,fill:colourScale.colour(value),stroke:outline,'stroke-width':.65,'vector-effect':'non-scaling-stroke','fill-rule':'evenodd','data-geography':f.properties.id,'data-context':String(contextOnly),'data-inset':panelId || '', 'aria-label':caption});
      add(mark,'title',{},caption);marks.push({mark,value,caption,contextOnly,id:f.properties.id});
    });
    drawFeatures(map,fit.geometry);
    for(const panel of fit.insets) {
      const group=add(svg,'g',{'data-map-inset':panel.id,'aria-label':panel.label+' inset'});
      add(group,'rect',{x:panel.left,y:panel.top,width:panel.width,height:panel.height,rx:2,fill:'none',stroke:dark?'#64728a':'#d7dde4','stroke-width':.7});
      panel.labelLines.forEach((line,i)=>text(group,panel.left+4,panel.top+13+i*13,line,{'font-size':12}));
      const insetClip=clip+'-'+panel.id;
      add(add(defs,'clipPath',{id:insetClip}),'rect',{x:panel.left+2,y:panel.top+panel.plotTop-2,width:panel.width-4,height:panel.height-panel.plotTop});
      const clippedInset=add(group,'g',{'clip-path':`url(#${insetClip})`});
      const insetMap=add(clippedInset,'g',{transform:`translate(${panel.translate[0]},${panel.translate[1]}) scale(${panel.scale})`});
      drawFeatures(insetMap,panel.geometry,panel.id);
    }
    if (options.interactive !== false) {
      let pinned=false;
      const tip=add(svg,'g',{'pointer-events':'none','visibility':'hidden','aria-hidden':'true'});
      const clear=()=>{pinned=false;tip.setAttribute('visibility','hidden');};
      const show=({mark,caption})=>{
        tip.replaceChildren();const r=mark.getBoundingClientRect(),s=svg.getBoundingClientRect();
        const lines=[''];for(const word of caption.split(' ')){if((lines.at(-1)+' '+word).trim().length>32&&lines.at(-1))lines.push(word);else lines[lines.length-1]=(lines.at(-1)+' '+word).trim();}
        const tipHeight=lines.length*18+14;
        const x=Math.max(8,Math.min(width-260,(r.left-s.left)/s.width*width)),y=Math.max(50,Math.min(height-tipHeight-8,(r.top-s.top)/s.height*height));
        add(tip,'rect',{x,y,width:252,height:tipHeight,rx:4,fill:dark?'#172b4d':'#ffffff',stroke:dark?'#6b7690':'#aab5c1'});
        lines.forEach((line,i)=>text(tip,x+9,y+20+i*18,line,{'font-size':13}));tip.setAttribute('visibility','visible');
      };
      marks.forEach(entry=>{
        entry.mark.setAttribute('tabindex','0');
        entry.mark.addEventListener('pointerenter',()=>{if(!pinned)show(entry);});
        entry.mark.addEventListener('pointerleave',()=>{if(!pinned)clear();});
        entry.mark.addEventListener('focus',()=>{if(!pinned)show(entry);});
        entry.mark.addEventListener('blur',()=>{if(!pinned)clear();});
        const pin=e=>{e.stopPropagation();show(entry);pinned=true;};
        entry.mark.addEventListener('click',pin);
        entry.mark.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pin(e);}if(e.key==='Escape')clear();});
      });
      if(maltaHalo) {
        const selected=event=>{
          const rect=svg.getBoundingClientRect();
          const nearest=nearestMalta(malta,(event.clientX-rect.left)/rect.width*width,(event.clientY-rect.top)/rect.height*height);
          return marks.find(entry=>entry.id===nearest?.id);
        };
        const hover=event=>{const entry=selected(event);if(entry&&!pinned)show(entry);};
        maltaHalo.addEventListener('pointerenter',hover);maltaHalo.addEventListener('pointermove',hover);
        maltaHalo.addEventListener('pointerleave',()=>{if(!pinned)clear();});
        maltaHalo.addEventListener('click',event=>{event.stopPropagation();const entry=selected(event);if(entry){show(entry);pinned=true;}});
      }
      keys.forEach((key,i)=>{
        const highlight=()=>marks.forEach(({mark,value,contextOnly})=>mark.setAttribute('opacity',contextOnly||colourScale.index(value)===i?1:.22));
        const restore=()=>marks.forEach(({mark})=>mark.setAttribute('opacity',1));
        key.setAttribute('tabindex','0');key.addEventListener('pointerenter',highlight);key.addEventListener('pointerleave',restore);
        key.addEventListener('focus',highlight);key.addEventListener('blur',restore);
      });
      svg.onclick=clear;svg.onkeydown=e=>{if(e.key==='Escape')clear();};
      const outside=e=>{if(!svg.contains(e.target))clear();};
      document.addEventListener?.('pointerdown',outside);
      svg.efMapDispose=()=>document.removeEventListener?.('pointerdown',outside);
    }
    return {svg,joined,scale:colourScale,marks,legend,height,layout:fit};
  }
  window.efMap = {asset, countryCode, join, scale, categoryScale, draw, project, layout, insetPanels, projection:efMapProjection,
    get geojson() {return visibleGeometry().geojson;},
    geography:(options={})=>visibleGeometry(options.bounds || defaultBounds).geojson,
    highchartsMapView};
}
