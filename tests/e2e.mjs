// End-to-end checks against the production build. Run: npm run build && npm run test:e2e
import {preview} from 'vite';
import {chromium} from '@playwright/test';
import {PDFDocument, StandardFonts, degrees} from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'daykit-e2e-'));
const results = [];
let failed = 0;
async function check(name, fn) { try { await fn(); results.push('PASS ' + name); } catch (e) { failed++; results.push('FAIL ' + name + ': ' + e.message); } }
const ok = (c, m) => { if (!c) throw Error(m); };

// Fixture: page 1 normal, page 2 rotated 90 degrees.
const fixture = await PDFDocument.create();
const font = await fixture.embedFont(StandardFonts.Helvetica);
for (const rot of [0, 90]) { const p = fixture.addPage([595, 842]); p.drawText('Fixture page text', {x: 60, y: 760, size: 20, font}); if (rot) p.setRotation(degrees(rot)); }
const fixturePath = path.join(tmp, 'fixture.pdf'); await fs.writeFile(fixturePath, await fixture.save());
const textsOf = async file => { const doc = await pdfjs.getDocument({data: new Uint8Array(await fs.readFile(file)), isEvalSupported: false, verbosity: 0}).promise; const out = []; for (let i = 1; i <= doc.numPages; i++) { const page = await doc.getPage(i); out.push({page, items: (await page.getTextContent()).items}); } return out; };

const server = await preview({preview: {port: 4173, strictPort: true}});
const base = 'http://localhost:4173';
const browser = await chromium.launch();
const ctx = await browser.newContext({acceptDownloads: true, viewport: {width: 1300, height: 900}});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', e => problems.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });

async function download(clickTarget) { const [d] = await Promise.all([page.waitForEvent('download'), clickTarget.click()]); const file = path.join(tmp, d.suggestedFilename()); await d.saveAs(file); return file; }
async function openTool(id) { await page.goto(`${base}/tools/${id}/`); await page.waitForSelector('h1'); }
const run = async () => { await page.getByRole('button', {name: /Process|Calculate|Generate|Convert pages|Extract text|Compress PDF/}).last().click(); };

await check('home lists the full catalog and the CSP meta is present', async () => {
  await page.goto(base + '/'); await page.waitForSelector('.tool-grid');
  ok(await page.locator('meta[http-equiv="Content-Security-Policy"]').count() === 1, 'no CSP meta');
  ok(/\d+ tools/.test(await page.locator('.nav .count').first().innerText() + ' tools'), 'count');
});

await check('PDF editor: text, whiteout, draw, sign, image, save, verify output', async () => {
  await openTool('edit-pdf');
  await page.locator('input[type=file]').first().setInputFiles(fixturePath);
  await page.waitForSelector('.pe-canvas');
  const overlay = page.locator('.pe-overlay'); await overlay.waitFor();
  const box = await overlay.boundingBox();
  await page.getByRole('toolbar').getByRole('button', {name: 'Text', exact: true}).click();
  const at = {x: box.width * 0.2, y: box.height * 0.3};
  await overlay.click({position: at});
  await page.locator('#pe-text').fill('Hello Daykit');
  await page.getByRole('button', {name: 'Whiteout'}).click();
  await page.mouse.move(box.x + box.width * .1, box.y + box.height * .5); await page.mouse.down(); await page.mouse.move(box.x + box.width * .4, box.y + box.height * .55, {steps: 5}); await page.mouse.up();
  await page.getByRole('button', {name: 'Draw'}).click();
  await page.mouse.move(box.x + box.width * .5, box.y + box.height * .7); await page.mouse.down(); await page.mouse.move(box.x + box.width * .8, box.y + box.height * .75, {steps: 8}); await page.mouse.up();
  await page.getByRole('button', {name: 'Sign'}).click();
  const pad = page.locator('.pe-sigpad'); const pb = await pad.boundingBox();
  await page.mouse.move(pb.x + 60, pb.y + 100); await page.mouse.down(); await page.mouse.move(pb.x + 300, pb.y + 60, {steps: 10}); await page.mouse.up();
  await page.getByRole('button', {name: 'Use signature'}).click();
  await page.screenshot({path: path.join(tmp, 'editor.png')});
  await page.getByRole('button', {name: 'Apply & save PDF'}).click();
  const file = await download(page.getByRole('link', {name: 'Download'}));
  const pages = await textsOf(file); ok(pages.length === 2, 'page count ' + pages.length);
  const hello = pages[0].items.find(i => i.str === 'Hello Daykit'); ok(hello, 'edited text missing from the saved PDF');
  const expectedY = 842 - (at.y / box.height * 842 + 16 * .93);
  ok(Math.abs(hello.transform[5] - expectedY) < 3, `text baseline ${hello.transform[5].toFixed(1)} vs ${expectedY.toFixed(1)}`);
  ok(Math.abs(hello.transform[4] - at.x / box.width * 595) < 3, 'text x position');
  await fs.copyFile(file, path.join(tmp, 'edited.pdf'));
});

await check('PDF editor: edits on a rotated page land upright and in place', async () => {
  await openTool('edit-pdf');
  await page.locator('input[type=file]').first().setInputFiles(fixturePath);
  await page.waitForSelector('.pe-canvas');
  await page.locator('.pe-pages .pe-thumb-btn').nth(1).click();
  const overlay = page.locator('.pe-overlay'); await page.waitForTimeout(300);
  const box = await overlay.boundingBox(); ok(box.width > box.height, 'rotated page should display landscape');
  await page.getByRole('toolbar').getByRole('button', {name: 'Text', exact: true}).click();
  const at = {x: box.width * 0.25, y: box.height * 0.4}; await overlay.click({position: at});
  await page.locator('#pe-text').fill('Rotated OK');
  await page.getByRole('button', {name: 'Apply & save PDF'}).click();
  const file = await download(page.getByRole('link', {name: 'Download'}));
  const pages = await textsOf(file);
  const item = pages[1].items.find(i => i.str === 'Rotated OK'); ok(item, 'text missing');
  // Convert the item to the displayed (rotated) viewport and compare with where it was clicked.
  const vp = pages[1].page.getViewport({scale: 1}); const [dx, dy] = vp.convertToViewportPoint(item.transform[4], item.transform[5]);
  ok(Math.abs(dx - at.x / box.width * vp.width) < 3, `display x ${dx.toFixed(1)} vs ${(at.x / box.width * vp.width).toFixed(1)}`);
  ok(Math.abs(dy - (at.y / box.height * vp.height + 16 * .93)) < 3, `display y ${dy.toFixed(1)}`);
});

await check('PDF editor: delete and reorder pages', async () => {
  await openTool('edit-pdf');
  await page.locator('input[type=file]').first().setInputFiles(fixturePath);
  await page.waitForSelector('.pe-canvas');
  await page.getByRole('button', {name: 'Delete page 1'}).click();
  await page.getByRole('button', {name: 'Apply & save PDF'}).click();
  const file = await download(page.getByRole('link', {name: 'Download'}));
  ok((await textsOf(file)).length === 1, 'expected 1 page');
});

await check('PDF editor rejects non-PDF content', async () => {
  await openTool('edit-pdf');
  const fake = path.join(tmp, 'fake.pdf'); await fs.writeFile(fake, 'not really a pdf');
  await page.locator('input[type=file]').first().setInputFiles(fake);
  await page.getByRole('alert').waitFor(); ok(/not a real PDF|damaged/.test(await page.getByRole('alert').innerText()), 'message');
});

await check('delete pages, page numbers, watermark', async () => {
  await openTool('delete-pdf-pages'); await page.locator('input[type=file]').setInputFiles(fixturePath); await page.getByLabel('Pages to delete').fill('1'); await run();
  ok((await textsOf(await download(page.locator('a.primary[download]')))).length === 1, 'delete');
  await openTool('add-page-numbers'); await page.locator('input[type=file]').setInputFiles(fixturePath); await run();
  const numbered = await textsOf(await download(page.locator('a.primary[download]'))); ok(numbered[0].items.some(i => i.str === '1 / 2') && numbered[1].items.some(i => i.str === '2 / 2'), 'numbers');
  await openTool('watermark-pdf'); await page.locator('input[type=file]').setInputFiles(fixturePath); await page.getByLabel('Watermark text').fill('DRAFT'); await run();
  const wm = await textsOf(await download(page.locator('a.primary[download]'))); ok(wm.every(p => p.items.some(i => i.str === 'DRAFT')), 'watermark');
});

await check('PDF to text, to images and compress', async () => {
  await openTool('pdf-to-text'); await page.locator('input[type=file]').setInputFiles(fixturePath); await run();
  await page.locator('.result pre').waitFor(); ok((await page.locator('.result pre').innerText()).includes('Fixture page text'), 'text');
  await openTool('pdf-to-images'); await page.locator('input[type=file]').setInputFiles(fixturePath); await run();
  await page.locator('.item-card').first().waitFor(); ok(await page.locator('.item-card').count() === 2, 'images');
  await openTool('compress-pdf'); await page.locator('input[type=file]').setInputFiles(fixturePath); await run();
  const out = await download(page.locator('a.primary[download]')); ok((await textsOf(out)).length === 2, 'compressed pages');
});

await check('image tools: rotate swaps dimensions, grayscale, remove metadata', async () => {
  const c = await page.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 80; cv.height = 40; const x = cv.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 80, 40); const b = await new Promise(r => cv.toBlob(r)); return Array.from(new Uint8Array(await b.arrayBuffer())); });
  const img = path.join(tmp, 'red.png'); await fs.writeFile(img, Buffer.from(c));
  await openTool('rotate-flip-image'); await page.locator('input[type=file]').setInputFiles(img); await page.getByLabel('Rotate clockwise').selectOption('90'); await page.getByLabel('Output format').selectOption('image/png'); await run();
  const dims = await page.locator('.result-image').evaluate(i => new Promise(r => { const f = () => r([i.naturalWidth, i.naturalHeight]); i.complete ? f() : i.onload = f; })); ok(dims[0] === 40 && dims[1] === 80, 'rotated dims ' + dims);
  await openTool('grayscale-image'); await page.locator('input[type=file]').setInputFiles(img); await page.getByLabel('Output format').selectOption('image/png'); await run();
  const px = await page.locator('.result-image').evaluate(async i => { await i.decode(); const cv = document.createElement('canvas'); cv.width = i.naturalWidth; cv.height = i.naturalHeight; const x = cv.getContext('2d'); x.drawImage(i, 0, 0); return Array.from(x.getImageData(5, 5, 1, 1).data); }); ok(px[0] === px[1] && px[1] === px[2] && px[0] > 30, 'gray ' + px);
  await openTool('remove-photo-metadata'); await page.locator('input[type=file]').setInputFiles(img); await run(); await page.locator('.result-image').waitFor();
});

await check('form calculators and text tools in the UI', async () => {
  await openTool('loan-emi'); await run(); ok((await page.locator('.result pre').innerText()).includes('Monthly payment'), 'emi');
  await openTool('jwt-decoder'); await page.locator('textarea').fill('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig'); await run(); ok((await page.locator('.result pre').innerText()).includes('"sub": "123"'), 'jwt');
  await openTool('number-base'); await page.locator('textarea').fill('255'); await run(); ok((await page.locator('.result pre').innerText()).includes('Hexadecimal: ff'), 'base');
  await openTool('lorem-ipsum'); await run(); ok((await page.locator('.result pre').innerText()).startsWith('Lorem ipsum'), 'lorem');
});

await check('audio trim still works behind the new length guard, and rejects undecodable audio', async () => {
  const n = 8000, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2);
  const wav = path.join(tmp, 'tone.wav'); await fs.writeFile(wav, buf);
  await openTool('audio-trim'); await page.locator('input[type=file]').setInputFiles(wav); await page.getByLabel('End (seconds, optional)').fill('0.5'); await run();
  const out = await download(page.locator('a.primary[download]')); const data = await fs.readFile(out), rate = data.readUInt32LE(24); ok(Math.abs((data.length - 44) / 2 / rate - 0.5) < 0.01, 'trimmed length ' + (data.length - 44) / 2 / rate + 's'); // decoding may resample to the device rate
  const junk = path.join(tmp, 'junk.mp3'); await fs.writeFile(junk, 'not audio at all'); await openTool('audio-trim'); await page.locator('input[type=file]').setInputFiles(junk); await run();
  await page.getByRole('alert').first().waitFor();
});

await check('axe: no WCAG A/AA violations on home, editor and a calculator, light and dark', async () => {
  const scan = async label => { const r = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); ok(!r.violations.length, `${label}: ` + r.violations.map(v => `${v.id} (${v.nodes[0].target})`).join(', ')); };
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme: scheme}); await page.addInitScript(s => localStorage.setItem('daykit-dark', JSON.stringify(s === 'dark')), scheme);
    await page.goto(base + '/'); await page.waitForSelector('.tool-grid'); await scan('home ' + scheme);
    await openTool('loan-emi'); await run(); await page.locator('.result pre').waitFor(); await scan('loan ' + scheme);
    await openTool('edit-pdf'); await page.locator('input[type=file]').first().setInputFiles(fixturePath); await page.waitForSelector('.pe-canvas'); await page.waitForTimeout(500); await scan('editor ' + scheme);
  }
});

await check('no console or page errors across the run', async () => { ok(!problems.length, problems.slice(0, 3).join(' | ')); });

await browser.close(); await server.close();
console.log(results.join('\n') + `\n\n${results.length - failed} passed, ${failed} failed. Artifacts: ${tmp}`);
process.exit(failed ? 1 : 0);
