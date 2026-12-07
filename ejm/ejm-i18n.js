/* Standalone adaptation of Eurofound chart_i18n.mjs, per CHART_TRANSLATION.md.
   Only registered, hash-verified text packs are fetched. Never a translation API. */
(() => {
  'use strict';
  const supported = ['bg','cs','da','de','el','es','et','fi','fr','ga','hr','hu','it','lt','lv','mt','nl','pl','pt','ro','sk','sl','sv'];
  const own = (value,key) => Object.prototype.hasOwnProperty.call(value,key);
  const english = JSON.parse(document.getElementById('ef-chart-labels').textContent);
  const manifest = JSON.parse(document.getElementById('ef-chart-translations')?.textContent || '{}');
  const requested = (new URLSearchParams(location.search).get('lang') || 'en').toLowerCase().split('-')[0];
  let language = 'en', strings = english;
  const displayLocale = () => language === 'pt' ? 'pt-PT' : language;
  const canonical = value => JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)));
  const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const encoder = new TextEncoder();
  const tokens = value => (value.match(/\{\d+\}/g) || []).sort().join('|');
  const readyLanguages = Object.keys(manifest.languages || {}).filter(lang => supported.includes(lang));
  window.EF_LANGUAGES = ['en',...readyLanguages];
  const countries = {Austria:'AT',Belgium:'BE',Bulgaria:'BG',Croatia:'HR',Cyprus:'CY',Czechia:'CZ','Czech Rep.':'CZ','Czech Republic':'CZ',Denmark:'DK',Estonia:'EE',Finland:'FI',France:'FR',Germany:'DE',Greece:'GR',Hungary:'HU',Ireland:'IE',Italy:'IT',Latvia:'LV',Lithuania:'LT',Luxembourg:'LU',Malta:'MT',Netherlands:'NL',Poland:'PL',Portugal:'PT',Romania:'RO',Slovakia:'SK',Slovenia:'SI',Spain:'ES',Sweden:'SE',Norway:'NO',Iceland:'IS',Switzerland:'CH','United Kingdom':'GB',UK:'GB',EL:'GR',Türkiye:'TR',Turkey:'TR',Ukraine:'UA',Serbia:'RS','North Macedonia':'MK',Montenegro:'ME','Bosnia and Herzegovina':'BA',Kosovo:'XK',Albania:'AL'};
  const byEnglish = new Map(Object.entries(english).map(([key,value]) => [value,key]));
  const api = {
    t(key,fallback) { return own(strings,key) ? strings[key] : fallback ?? english[key] ?? key; },
    label(text) { return byEnglish.has(text) ? api.t(byEnglish.get(text)) : text; },
    country(name) {
      if(['EU','EU27','EU-27','European Union'].includes(name))return api.t('country.eu');
      if(language === 'en')return name;
      const code=countries[name] || (/^[A-Z]{2}$/.test(name) ? name : null);
      if(!code)return name;
      try{return new Intl.DisplayNames([displayLocale()],{type:'region'}).of(code) || name;}catch{return name;}
    },
    number(value, options = {}) {
      if(value === null || value === undefined || value === '' || !Number.isFinite(Number(value)))return '–';
      return new Intl.NumberFormat(displayLocale(),{maximumFractionDigits:20,...options}).format(Number(value));
    },
    compact(value, tooltip) {
      const n = Math.abs(value), digits = n >= 1e6 ? (tooltip ? 3 : n < 1e7 ? 1 : 0) : n >= 1e3 ? (tooltip || n < 1e4 ? 1 : 0) : 0;
      // Round in the original EJM units before formatting. Local compact-unit
      // conventions must not increase or decrease the source display precision.
      const divisor = n >= 1e6 ? 1e6 : n >= 1e3 ? 1e3 : 1;
      const rounded = Number((n/divisor).toFixed(digits))*divisor*(value < 0 ? -1 : 1);
      return api.number(rounded,{notation:n >= 1e3 ? 'compact' : 'standard',maximumFractionDigits:digits});
    },
    localiseControls() {
      for(const element of document.querySelectorAll('[data-i18n]'))element.textContent=api.t(element.dataset.i18n);
      for(const [attribute,key] of [['aria-label','i18nAria'],['title','i18nTitle']])
        for(const element of document.querySelectorAll(key === 'i18nAria' ? '[data-i18n-aria]' : '[data-i18n-title]'))element.setAttribute(attribute,api.t(element.dataset[key]));
    },
    highchartsLanguage() {
      const parts=new Intl.NumberFormat(displayLocale()).formatToParts(12345.6);
      return {locale:displayLocale(),decimalPoint:parts.find(p=>p.type==='decimal')?.value || '.',thousandsSep:parts.find(p=>p.type==='group')?.value || ',',
        accessibility:{defaultChartTitle:api.t('a11y.interactive'),chartContainerLabel:api.t('a11y.chart').replace('{0}','{title}'),
          svgContainerLabel:api.t('a11y.interactive'),screenReaderSection:{endOfChartMarker:api.t('a11y.end')},
          legend:{legendLabelNoTitle:api.t('a11y.legend').replace('{0}','{chartTitle}'),legendItem:api.t('a11y.legendItem').replace('{0}','{itemName}')}}};
    },
    get language(){return language;}, get locale(){return displayLocale();}
  };
  api.ready = (async () => {
    if(requested === 'en' || !readyLanguages.includes(requested))return api;
    const controller = new AbortController(), timeout=setTimeout(()=>controller.abort(),6000);
    try {
      if(manifest.version !== 1 || await digest(encoder.encode(canonical(english))) !== manifest.sourceHash)throw Error('Stale dictionary');
      const ref=manifest.languages[requested];
      if(!/^[a-f0-9]{64}$/.test(ref.sha256) || ref.path !== './locales/'+ref.sha256+'.json' || !Number.isInteger(ref.size) || ref.size < 1 || ref.size > 128000)throw Error('Invalid pack reference');
      const response=await fetch(new URL(ref.path,document.baseURI),{signal:controller.signal,credentials:'same-origin',cache:'force-cache'});
      if(!response.ok)throw Error('Missing language pack');
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength !== ref.size || await digest(bytes) !== ref.sha256)throw Error('Language pack integrity');
      const pack=JSON.parse(new TextDecoder().decode(bytes));
      const keys=Object.keys(english);
      if(pack.version !== 1 || pack.language !== requested || pack.sourceHash !== manifest.sourceHash || !pack.strings || Object.keys(pack.strings).length !== keys.length ||
        keys.some(key=>!own(pack.strings,key) || typeof pack.strings[key] !== 'string' || !pack.strings[key].trim() || pack.strings[key].length > 1000 || tokens(pack.strings[key]) !== tokens(english[key])))throw Error('Incomplete pack');
      language=requested;strings=pack.strings;
    } catch { language='en';strings=english; }
    finally {clearTimeout(timeout);document.documentElement.lang=language;}
    return api;
  })();
  window.efChartI18n=api;
  window.efChartNumber=api.number;
})();
