/* Prepared EF26035 labels only. English is built in; one requested pack is served by Vercel.
   No visitor-time translation, credentials, parent-language inference or data mutation. */
(() => {
  'use strict';
  const ORIGIN='https://eurofound-dashboards.vercel.app';
  const supported=['bg','cs','da','de','el','es','et','fi','fr','ga','hr','hu','it','lt','lv','mt','nl','pl','pt','ro','sk','sl','sv'];
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const english=JSON.parse(document.getElementById('ef-chart-labels').textContent);
  const manifest=JSON.parse(document.getElementById('ef-chart-translations').textContent);
  const requested=(new URLSearchParams(location.search).get('lang')||'en').toLowerCase().split('-')[0];
  const readyLanguages=Object.keys(manifest.languages||{}).filter(lang=>supported.includes(lang));
  window.EF_LANGUAGES=['en',...readyLanguages];
  let language='en',strings=english;
  document.documentElement.lang='en';
  const byEnglish=new Map(Object.entries(english).map(([key,value])=>[value,key]));
  const canonical=value=>JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0)));
  const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const tokens=value=>(value.match(/\{\d+\}/g)||[]).sort().join('|');
  const api={
    t(key,fallback){return own(strings,key)?strings[key]:fallback??english[key]??key;},
    label(text){return byEnglish.has(text)?api.t(byEnglish.get(text)):text;},
    msg(text,...values){return api.label(text).replace(/\{(\d+)\}/g,(token,index)=>index<values.length?String(values[index]):token);},
    number(value,options={}){
      if(value===null||value===undefined||value===''||!Number.isFinite(Number(value)))return '–';
      return new Intl.NumberFormat(api.locale,{maximumFractionDigits:20,...options}).format(Number(value));
    },
    localiseControls(){
      const root=document.querySelector('main');
      if(!root)return;
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode())){
        if(node.parentElement?.closest('script,style,noscript'))continue;
        const text=node.data.trim();
        if(byEnglish.has(text))node.data=node.data.replace(text,()=>api.label(text));
      }
      for(const element of [root,...root.querySelectorAll('[aria-label],[title]')]){
        for(const attribute of ['aria-label','title']){
          const text=element.getAttribute(attribute);
          if(byEnglish.has(text))element.setAttribute(attribute,api.label(text));
        }
      }
    },
    get language(){return language;},get locale(){return language==='pt'?'pt-PT':language;}
  };
  api.ready=(async()=>{
    if(requested==='en'||!readyLanguages.includes(requested))return api;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
    try{
      if(manifest.version!==1||await digest(new TextEncoder().encode(canonical(english)))!==manifest.sourceHash)throw Error('Stale dictionary');
      const ref=manifest.languages[requested];
      if(!/^[a-f0-9]{64}$/.test(ref.sha256)||ref.path!=='/chart-locales/EF26035/'+ref.sha256+'.json'||!Number.isInteger(ref.size)||ref.size<1||ref.size>128000)throw Error('Invalid pack reference');
      const response=await fetch(ORIGIN+ref.path,{signal:controller.signal,credentials:'omit',cache:'force-cache',redirect:'error'});
      if(!response.ok)throw Error('Missing language pack');
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength!==ref.size||await digest(bytes)!==ref.sha256)throw Error('Language pack integrity');
      const pack=JSON.parse(new TextDecoder().decode(bytes)),keys=Object.keys(english);
      if(pack.version!==1||pack.language!==requested||pack.sourceHash!==manifest.sourceHash||!pack.strings||Object.keys(pack.strings).length!==keys.length||keys.some(key=>!own(pack.strings,key)||typeof pack.strings[key]!=='string'||!pack.strings[key].trim()||pack.strings[key].length>1000||tokens(pack.strings[key])!==tokens(english[key])))throw Error('Incomplete pack');
      language=requested;strings=pack.strings;
    }catch{language='en';strings=english;}
    finally{clearTimeout(timeout);document.documentElement.lang=language;}
    return api;
  })();
  window.efChartI18n=api;
  window.efChartNumber=api.number;
})();
