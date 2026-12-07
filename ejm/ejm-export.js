/* v2 exports contain only the selected chart. The website supplies branding. */
(function () {
  'use strict';
  const FONT_ROOT = 'https://www.eurofound.europa.eu/api/embed/v2/fonts/';
  const FONTS = [
    ['sourcesans3-400.ttf', 'Source Sans 3', 400, 'normal'],
    ['sourcesans3-600.ttf', 'Source Sans 3', 600, '600normal'],
    ['sourcesans3-700.ttf', 'Source Sans 3', 700, 'bold'],
    ['roboto-700.ttf', 'Roboto', 700, 'bold']
  ];
  let fontPromise, pdfPromise;
  function base64(buffer) {
    const bytes = new Uint8Array(buffer), chunks = [];
    for (let i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
    return btoa(chunks.join(''));
  }
  function fonts() {
    if (!fontPromise) fontPromise = Promise.all(FONTS.map(async ([file, family, weight, style]) => {
      const response = await fetch(FONT_ROOT + file, {signal: AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error('Could not load export font');
      return {file, family, weight, style, data: base64(await response.arrayBuffer())};
    })).catch(error => {fontPromise = null; throw error;});
    return fontPromise;
  }
  function script(src) {
    return new Promise((resolve, reject) => {
      const element = document.createElement('script'); element.src = src;
      element.onload = resolve;
      element.onerror = () => {element.remove(); reject(new Error('Could not load PDF library'));};
      document.head.append(element);
    });
  }
  function pdfLibrary() {
    if (!pdfPromise) pdfPromise = (async () => {
      if (!window.jspdf) await script('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js');
      if (!window.svg2pdf) await script('https://cdn.jsdelivr.net/npm/svg2pdf.js@2.9.0/dist/svg2pdf.umd.min.js');
    })().catch(error => {pdfPromise = null; throw error;});
    return pdfPromise;
  }
  async function build({format, svgText, width, height, background}) {
    const packs = await fonts();
    const svg = new DOMParser().parseFromString(svgText, 'image/svg+xml').documentElement;
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = packs.map(font => `@font-face{font-family:'${font.family}';font-weight:${font.weight};font-style:normal;src:url(data:font/ttf;base64,${font.data}) format('truetype');}`).join('\n');
    svg.insertBefore(style, svg.firstChild);
    if (format === 'pdf') {
      await pdfLibrary();
      const pdf = new window.jspdf.jsPDF({unit:'pt', format:[width,height], orientation:'landscape'});
      for (const font of packs) {pdf.addFileToVFS(font.file,font.data); pdf.addFont(font.file,font.family,font.style);}
      await pdf.svg(svg, {width, height});
      return pdf.output('blob');
    }
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml;charset=utf-8'}));
    try {
      const image = new Image();
      await new Promise((resolve,reject) => {image.onload=resolve;image.onerror=()=>reject(new Error('Could not render export image'));image.src=url;});
      const canvas = document.createElement('canvas');canvas.width=width*2;canvas.height=height*2;
      const context=canvas.getContext('2d');context.fillStyle=background;context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not build PNG')),'image/png'));
    } finally {URL.revokeObjectURL(url);}
  }
  window.EJMExport = {build};
})();
