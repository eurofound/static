/*
 * Eurofound embed v2 bridge and exports shared by the EF26035 figures.
 * https://www.eurofound.europa.eu/api/embed/v2/ — theme, resize, ready, state and export messages,
 * plus light-theme PNG (2x) and vector PDF exports with the site's fonts. Each figure calls
 * EFEmbed.init({ exports, redraw, buildExport }), then reportState() and markReady().
 */
(() => {
  'use strict';
  const EF_SOURCE = 'ef-embed';
  const L=text=>window.efChartI18n.label(text), msg=(text,...args)=>window.efChartI18n.msg(text,...args);
  const API = 'https://www.eurofound.europa.eu/api/embed/v2';
  const root = document.documentElement;
  const isEmbedded = window.parent !== window;
  let config = { exports: [], redraw() {}, buildExport: async () => null };
  let ready = false, themeFromHost = false, lastHeight = 0, lastState = null;

  function toHost(message) {
    if (isEmbedded) window.parent.postMessage({ source: EF_SOURCE, ...message }, '*');
  }
  function announce() {
    toHost({ type: 'ready', exports: config.exports, languages: window.EF_LANGUAGES || ['en'] });
    // The site forgets the view on every load, so report it again.
    if (lastState) toHost({ type: 'state', params: lastState });
  }
  // Measure <body>: documentElement.scrollHeight never drops below the iframe's height.
  function postHeight(force = false) {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (force || height !== lastHeight) toHost({ type: 'resize', height: (lastHeight = height) });
  }
  function setTheme(theme) {
    if (theme !== 'light' && theme !== 'dark') return;
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
    config.redraw();
  }
  /** The whole view as { name: 'value' } strings, defaults left out; on start and on every change. */
  function reportState(params) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    lastState = clean;
    toHost({ type: 'state', params: clean });
  }
  function markReady() {
    ready = true;
    announce();
    postHeight(true);
  }

  new ResizeObserver(() => requestAnimationFrame(() => postHeight())).observe(document.body);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    const fromUrl = ['light', 'dark'].includes(new URLSearchParams(location.search).get('theme'));
    if (!fromUrl && !themeFromHost) setTheme(e.matches ? 'dark' : 'light');
  });
  window.addEventListener('message', async (event) => {
    const data = event.data;
    if (event.source !== window.parent || !data || typeof data !== 'object') return;
    if (data.type === 'set-theme') {
      themeFromHost = true;
      setTheme(data.theme);
    } else if (data.type === 'hello') {
      // The site sizes the frame to the content from now on, so theme.css hides the scrollbar.
      root.setAttribute('data-ef-site', '');
      root.toggleAttribute('data-ef-site-downloads', Array.isArray(data.features) && data.features.includes('download'));
      if (ready) announce();
      postHeight(true);
    } else if (data.type === 'export') {
      const reply = (message) => event.source.postMessage(
        { source: EF_SOURCE, id: data.id, format: data.format, ...message },
        event.origin === 'null' ? '*' : event.origin,
      );
      try {
        if (!ready) throw new Error(L('Data is still loading'));
        if (!data.visual && !config.exports.includes(data.format)) throw new Error(msg('No {0} export',data.format));
        const file = await config.buildExport(data.format, data.visual);
        if (!file) throw new Error(L('Nothing to export in the current view'));
        reply({ type: 'export-result', ...file });
      } catch (error) {
        reply({ type: 'export-error', message: error.message });
      }
    }
  });

  /* ---------- Tokens ---------- */

  function readTokens(el = root) {
    const cs = getComputedStyle(el);
    const v = (name) => cs.getPropertyValue(name).trim();
    const steps = (name) => {
      const out = [];
      for (let i = 1; v(`${name}-${i}`); i++) out.push(v(`${name}-${i}`));
      return out;
    };
    const dark = v('color-scheme') === 'dark';
    const ramp = steps('--map-scale');
    return {
      dark,
      series: steps('--chart'),
      background: v('--background'),
      surface: v('--surface'),
      text: v('--foreground'),
      heading: v('--heading'),
      muted: v('--muted-foreground'),
      subtle: v('--subtle-foreground'),
      border: v('--border'),
      context: v('--border-strong'),
      axis: v('--chart-axis'),
      grid: v('--chart-grid'),
      label: v('--chart-label'),
      labelStrong: v('--chart-label-strong'),
      onData: v('--chart-label-on-data'),
      ramp: dark ? ramp.reverse() : ramp,
      diverging: steps('--diverging'),
      noData: v('--map-no-data'),
      fontText: v('--font-source-sans-3'),
      fontHeading: v('--font-roboto'),
    };
  }
  /** Light-theme tokens whatever the visitor's theme, for exports. */
  function lightTokens() {
    const probe = document.createElement('div');
    probe.dataset.theme = 'light';
    probe.hidden = true;
    document.body.append(probe);
    try { return readTokens(probe); } finally { probe.remove(); }
  }

  /* ---------- Exports ---------- */

  // The site's own font files; svg2pdf.js looks fonts up by family and combined style.
  const FONTS = [
    ['Source Sans 3', 'normal', 'sourcesans3-400.ttf', 400, 'normal'],
    ['Source Sans 3', 'italic', 'sourcesans3-400-italic.ttf', 400, 'italic'],
    ['Source Sans 3', '600normal', 'sourcesans3-600.ttf', 600, 'normal'],
    ['Source Sans 3', 'bold', 'sourcesans3-700.ttf', 700, 'normal'],
    ['Roboto', 'normal', 'roboto-400.ttf', 400, 'normal'],
    ['Roboto', '500normal', 'roboto-500.ttf', 500, 'normal'],
    ['Roboto', '600normal', 'roboto-600.ttf', 600, 'normal'],
    ['Roboto', 'bold', 'roboto-700.ttf', 700, 'normal'],
  ];
  const LIBRARIES = [
    ['https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'],
    ['https://cdn.jsdelivr.net/npm/svg2pdf.js@2.9.0/dist/svg2pdf.umd.min.js', 'sha384-vNyMZsDT/d+7kwFpauX34njiwXMRe3ZxsLNeO1NooSoUpIkeO77S39xRAJ4VQ+D2'],
  ];
  let fontsPromise = null, librariesPromise = null;

  function loadFonts() {
    fontsPromise ??= Promise.all(FONTS.map(async ([family, style, file, weight, fontStyle]) => {
      const response = await fetch(`${API}/fonts/${file}`);
      if (!response.ok) throw new Error(msg('Could not load the font {0}',file));
      const bytes = await response.arrayBuffer();
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([bytes], { type: 'font/ttf' }));
      });
      return { family, style, file, weight, fontStyle, dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
    })).catch((error) => { fontsPromise = null; throw error; });
    return fontsPromise;
  }
  function loadScript([src, integrity]) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.integrity = integrity;
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = () => reject(new Error(L('Could not load the PDF library')));
      document.head.append(script);
    });
  }
  function loadLibraries() {
    librariesPromise ??= LIBRARIES.reduce((chain, lib) => chain.then(() => loadScript(lib)), Promise.resolve())
      .catch((error) => { librariesPromise = null; throw error; });
    return librariesPromise;
  }

  // Resolve the CSS (tokens, classes) to presentation attributes so the SVG stands alone.
  const PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
    'stroke-linecap', 'stroke-linejoin', 'opacity', 'visibility', 'font-family', 'font-size', 'font-weight',
    'font-style', 'text-anchor', 'stop-color', 'stop-opacity'];
  const SKIP = new Set(['style', 'desc', 'title', 'metadata']);
  function inlineStyles(svg) {
    // Read every element first: removing classes as we go would stop descendant selectors matching.
    const elements = [svg, ...svg.querySelectorAll('*')].filter((el) => !SKIP.has(el.localName));
    const computed = elements.map((el) => {
      const cs = getComputedStyle(el);
      return PROPS.map((prop) => {
        let value = cs.getPropertyValue(prop).trim();
        if (value.startsWith('url(')) value = value.replace(/^url\(\s*["']?[^#"')]*(#[^"')]+)["']?\s*\)$/, 'url($1)');
        return [prop, value];
      });
    });
    elements.forEach((el, i) => {
      for (const [prop, value] of computed[i]) if (value) el.setAttribute(prop, value);
      el.removeAttribute('style');
      el.removeAttribute('class');
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
      el.removeAttribute('aria-describedby');
      el.removeAttribute('data-morph');
    });
    svg.querySelectorAll('style').forEach((node) => node.remove());
  }

  async function toPng(svg, width, height) {
    const fonts = await loadFonts().catch(() => []);
    const used = [...svg.querySelectorAll('text, tspan')].map((el) => el.getAttribute('font-family')).join(',');
    const faces = fonts.filter((f) => used.includes(f.family))
      .map((f) => `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.fontStyle};src:url(${f.dataUrl}) format('truetype')}`)
      .join('');
    const clone = svg.cloneNode(true);
    if (faces) {
      const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      style.textContent = faces;
      clone.prepend(style);
    }
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      canvas.getContext('2d').drawImage(image, 0, 0, width * 2, height * 2);
      return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(L('Could not create the image')))), 'image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function toPdf(svg, width, height) {
    const [fonts] = await Promise.all([loadFonts(), loadLibraries()]);
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: [width, height], orientation: width > height ? 'l' : 'p' });
    for (const f of fonts) {
      doc.addFileToVFS(f.file, f.base64);
      doc.addFont(f.file, f.family, f.style);
    }
    await doc.svg(svg, { x: 0, y: 0, width, height });
    return doc.output('blob');
  }

  /**
   * Draws SVG markup in the light theme and returns { blob, filename, mimeType }.
   * The markup is styled by the page's CSS (tokens and classes) inside a light-theme container,
   * then the computed styles are written onto the elements before conversion.
   */
  async function exportSvg(markup, { width, height, format, filename }) {
    if (format !== 'png' && format !== 'pdf') throw new Error(msg('No {0} export',format));
    const host = document.createElement('div');
    host.dataset.theme = 'light';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:${height}px;overflow:hidden;pointer-events:none;color-scheme:light`;
    host.innerHTML = markup;
    document.body.append(host);
    try {
      const svg = host.querySelector('svg');
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      inlineStyles(svg);
      const blob = format === 'pdf' ? await toPdf(svg, width, height) : await toPng(svg, width, height);
      return { blob, filename: `${filename}.${format}`, mimeType: format === 'pdf' ? 'application/pdf' : 'image/png' };
    } finally {
      host.remove();
    }
  }

  const quote = (v) => (/[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  /** UTF-8 CSV with metadata rows, a blank row and the header; numbers stay machine-readable. */
  function csvFile(rows, filename) {
    const text = '﻿' + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
    return { blob: new Blob([text], { type: 'text/csv;charset=utf-8' }), filename: `${filename}.csv`, mimeType: 'text/csv' };
  }

  let measureContext = null;
  /** Width of a label in an export, with the same font as its CSS (for example '600 16px Roboto'). */
  function textWidth(text, font) {
    measureContext ??= document.createElement('canvas').getContext('2d');
    measureContext.font = font;
    return measureContext.measureText(text).width;
  }

  /** Query parameters for the saved view: unknown values fall back to the defaults. */
  function viewParams() {
    return new URLSearchParams(location.search);
  }

  window.EFEmbed = {
    init(options) { config = { ...config, ...options }; },
    markReady,
    reportState,
    postHeight,
    readTokens,
    lightTokens,
    exportSvg,
    csvFile,
    textWidth,
    viewParams,
  };
})();

