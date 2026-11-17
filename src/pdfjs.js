// pdf.js is used only to look at PDFs (render, extract text). pdf-lib writes the output files.
let lib;
async function load() {
  if (!lib) {
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/build/pdf.min.mjs'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    lib = pdfjs;
  }
  return lib;
}
export async function openPdf(buffer) {
  const pdfjs = await load();
  try { return await pdfjs.getDocument({data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, enableXfa: false}).promise; }
  catch (e) { throw Error(e?.name === 'PasswordException' ? 'This PDF is password-protected. Remove the password first, then try again.' : 'This PDF is damaged or not supported.'); }
}
const MAX_PIXELS = 16e6;
// Render to a canvas at `scale` (CSS px per PDF point), shrinking if the page would be enormous.
export async function renderPage(page, scale, canvas, rotation) {
  let viewport = page.getViewport({scale, rotation});
  const pixels = viewport.width * viewport.height;
  if (pixels > MAX_PIXELS) viewport = page.getViewport({scale: scale * Math.sqrt(MAX_PIXELS / pixels), rotation});
  canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({canvasContext: ctx, viewport}).promise;
  return viewport;
}
const toBlob = (canvas, type, quality) => new Promise(r => canvas.toBlob(r, type, quality));
export async function pdfToImages(file, {format = 'image/png', scale = 2} = {}) {
  const pdf = await openPdf(await file.arrayBuffer());
  try {
    if (pdf.numPages > 30) throw Error('Use a PDF with at most 30 pages for this tool.');
    const ext = format === 'image/png' ? 'png' : 'jpg', out = [], canvas = document.createElement('canvas');
    for (let i = 1; i <= pdf.numPages; i++) {
      await renderPage(await pdf.getPage(i), scale, canvas);
      out.push({name: `page-${String(i).padStart(2, '0')}.${ext}`, blob: await toBlob(canvas, format, 0.92)});
    }
    return out;
  } finally { pdf.destroy(); }
}
export async function pdfToText(file) {
  const pdf = await openPdf(await file.arrayBuffer());
  try {
    if (pdf.numPages > 500) throw Error('Use a PDF with at most 500 pages for this tool.');
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      let line = '', text = '';
      for (const item of content.items) { line += item.str; if (item.hasEOL) { text += line + '\n'; line = ''; } else if (item.str && !item.str.endsWith(' ')) line += ' '; }
      pages.push(`--- Page ${i} ---\n${(text + line).trim()}`);
    }
    const all = pages.join('\n\n');
    if (all.replace(/--- Page \d+ ---/g, '').trim() === '') throw Error('No selectable text found. This may be a scanned document; it needs OCR, which Daykit does not offer yet.');
    return all;
  } finally { pdf.destroy(); }
}
// Rebuilds the PDF from JPEG page images. Smaller for scans and photos, but text stops being selectable.
export async function compressPdf(file, {quality = 0.6, scale = 1.4} = {}) {
  const pdf = await openPdf(await file.arrayBuffer());
  try {
    if (pdf.numPages > 60) throw Error('Use a PDF with at most 60 pages for this tool.');
    const {PDFDocument} = await import('pdf-lib'), out = await PDFDocument.create(), canvas = document.createElement('canvas');
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i), base = page.getViewport({scale: 1});
      await renderPage(page, scale, canvas);
      const image = await out.embedJpg(await (await toBlob(canvas, 'image/jpeg', quality)).arrayBuffer());
      out.addPage([base.width, base.height]).drawImage(image, {x: 0, y: 0, width: base.width, height: base.height});
    }
    return new Blob([await out.save()], {type: 'application/pdf'});
  } finally { pdf.destroy(); }
}
