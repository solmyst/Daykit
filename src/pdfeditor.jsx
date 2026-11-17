import React, {useEffect, useRef, useState} from 'react';
import {Icon} from './main';
import {openPdf, renderPage} from './pdfjs';
import {pageView, toPage} from './pdfgeom';
import {kindOf, checkFiles} from './files';

const COLORS = ['#111111', '#d32f2f', '#1565c0', '#2e7d32', '#ffeb3b', '#ffffff'];
const FONTS = {Helvetica: 'Arial, Helvetica, sans-serif', TimesRoman: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace'};
const LATIN1 = /[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/;
const TOOLS = [['select', 'MousePointer2', 'Select'], ['text', 'Type', 'Text'], ['highlight', 'Highlighter', 'Highlight'], ['whiteout', 'Eraser', 'Whiteout'], ['box', 'Square', 'Box'], ['draw', 'Pencil', 'Draw']];
const DEFAULT_COLOR = {text: '#111111', highlight: '#ffeb3b', whiteout: '#ffffff', box: '#d32f2f', draw: '#1565c0'};
const KIND_LABEL = {highlight: 'Highlight', whiteout: 'Whiteout', box: 'Box'};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
let counter = 0;
const newId = () => `a${++counter}`;

function Thumb({pdf, src, rot, active, number, onClick, children}) {
  const ref = useRef(null), box = useRef(null);
  useEffect(() => {
    let dead = false;
    const io = new IntersectionObserver(async entries => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      try {
        const page = await pdf.getPage(src + 1), rotation = (page.rotate + rot) % 360, canvas = document.createElement('canvas');
        await renderPage(page, 90 / page.getViewport({scale: 1, rotation}).width, canvas, rotation);
        if (dead || !ref.current) return;
        ref.current.width = canvas.width; ref.current.height = canvas.height;
        ref.current.getContext('2d').drawImage(canvas, 0, 0);
      } catch { /* thumbnails are optional */ }
    }, {rootMargin: '200px'});
    io.observe(box.current);
    return () => { dead = true; io.disconnect(); };
  }, [pdf, src, rot]);
  return <div className={`pe-thumb ${active ? 'active' : ''}`} ref={box}><button className="pe-thumb-btn" onClick={onClick} aria-label={`Open page ${number}`} aria-current={active}><canvas ref={ref} width="90" height="120"/></button><span className="pe-thumb-num">{number}</span><div className="pe-thumb-tools">{children}</div></div>;
}

function SignaturePad({onDone, onCancel}) {
  const ref = useRef(null), drawing = useRef(false), [empty, setEmpty] = useState(true), [error, setError] = useState('');
  const pos = e => { const r = ref.current.getBoundingClientRect(); return [(e.clientX - r.left) * ref.current.width / r.width, (e.clientY - r.top) * ref.current.height / r.height]; };
  function down(e) { drawing.current = true; ref.current.setPointerCapture(e.pointerId); const c = ref.current.getContext('2d'), [x, y] = pos(e); c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#0b1f4d'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + .01, y + .01); c.stroke(); setEmpty(false); setError(''); }
  function move(e) { if (!drawing.current) return; const c = ref.current.getContext('2d'), [x, y] = pos(e); c.lineTo(x, y); c.stroke(); }
  async function done() {
    const canvas = ref.current, ctx = canvas.getContext('2d'), {data, width, height} = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < x0) { setError('Draw your signature first.'); return; }
    const pad = 6, out = document.createElement('canvas'); out.width = x1 - x0 + 1 + 2 * pad; out.height = y1 - y0 + 1 + 2 * pad;
    out.getContext('2d').drawImage(canvas, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height);
    onDone(await new Promise(r => out.toBlob(r, 'image/png')), out.width / out.height);
  }
  return <div className="pe-modal" role="dialog" aria-modal="true" aria-label="Draw your signature"><div className="pe-modal-card"><h3>Draw your signature</h3><p className="hint">Use your mouse, finger, or stylus. It stays on your device.</p><canvas ref={ref} className="pe-sigpad" width="720" height="260" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drawing.current = false; }} aria-label="Signature drawing area"/>{error && <div role="alert" className="error">{error}</div>}<div className="button-row"><button className="primary" onClick={done}>Use signature</button><button className="secondary" disabled={empty} onClick={() => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setEmpty(true); }}>Clear</button><button className="text-button" onClick={onCancel}>Cancel</button></div></div></div>;
}

export default function PdfEditor({initialFile, mode}) {
  const [file, setFile] = useState(initialFile || null), [pdf, setPdf] = useState(null), [doc, setDocState] = useState(null), [cur, setCur] = useState(0), [tool, setTool] = useState('select'), [selected, setSelected] = useState(null);
  const [colors, setColors] = useState(DEFAULT_COLOR), [size, setSize] = useState(16), [font, setFont] = useState('Helvetica'), [zoom, setZoom] = useState(1), [stageW, setStageW] = useState(700);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [result, setResult] = useState(null), [sig, setSig] = useState(false), [pageDims, setPageDims] = useState({Wd: 595, Hd: 842}), [, force] = useState(0);
  const bytes = useRef(null), docRef = useRef(null), history = useRef([]), drag = useRef(null), stage = useRef(null), overlay = useRef(null), mainCanvas = useRef(null), imageInput = useRef(null), urls = useRef(new Set());
  const setDoc = next => { docRef.current = next; setDocState(next); };
  const record = () => { history.current.push(docRef.current); if (history.current.length > 60) history.current.shift(); force(n => n + 1); };
  const edit = (fn, rec = true) => { if (rec) record(); setDoc(fn(docRef.current)); setResult(null); };
  const annotsOf = src => docRef.current?.annots[src] || [];
  const page = doc?.pages[cur], list = page ? (doc.annots[page.src] || []) : [], sel = list.find(a => a.id === selected);
  const displayW = Math.max(240, stageW - 32) * zoom, scalePts = displayW / pageDims.Wd, displayH = displayW * pageDims.Hd / pageDims.Wd;

  useEffect(() => () => { urls.current.forEach(u => URL.revokeObjectURL(u)); }, []);
  useEffect(() => { if (result?.url) return () => URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => {
    if (!file) return;
    let dead = false, opened;
    (async () => {
      setError(''); setPdf(null); setDocState(null); docRef.current = null; history.current = []; setResult(null); setCur(0); setSelected(null);
      try {
        checkFiles([file], /\.pdf$/i);
        const buffer = await file.arrayBuffer();
        if (await kindOf(file) !== 'pdf') throw Error('This file is not a real PDF.');
        const {PDFDocument} = await import('pdf-lib');
        let count;
        try { count = (await PDFDocument.load(buffer)).getPageCount(); } catch { throw Error('This PDF is damaged or password-protected. Please use an unencrypted PDF.'); }
        if (count > 1000) throw Error('Use a PDF with at most 1,000 pages.');
        opened = await openPdf(buffer);
        if (dead) { opened.destroy(); return; }
        bytes.current = buffer;
        setPdf(opened);
        setDoc({pages: Array.from({length: count}, (_, i) => ({src: i, rot: 0})), annots: {}});
        if (mode === 'sign') setSig(true);
      } catch (e) { if (!dead) { setError(e.message); setFile(null); } }
    })();
    return () => { dead = true; };
  }, [file]);
  useEffect(() => () => { pdf?.destroy(); }, [pdf]);
  useEffect(() => { const el = stage.current; if (!el) return; const ro = new ResizeObserver(() => setStageW(el.clientWidth)); ro.observe(el); setStageW(el.clientWidth); return () => ro.disconnect(); }, [!!doc]);
  // Draw the current page whenever the page, its rotation or the zoom changes.
  useEffect(() => {
    if (!pdf || !page) return;
    let dead = false;
    (async () => {
      const p = await pdf.getPage(page.src + 1), rotation = (p.rotate + page.rot) % 360, vp1 = p.getViewport({scale: 1, rotation});
      if (dead) return;
      setPageDims({Wd: vp1.width, Hd: vp1.height});
      const dpr = Math.min(window.devicePixelRatio || 1, 2), off = document.createElement('canvas');
      try { await renderPage(p, displayW / vp1.width * dpr, off, rotation); } catch { return; }
      if (dead || !mainCanvas.current) return;
      const c = mainCanvas.current; c.width = off.width; c.height = off.height; c.getContext('2d').drawImage(off, 0, 0);
    })();
    return () => { dead = true; };
  }, [pdf, page?.src, page?.rot, Math.round(displayW)]);
  useEffect(() => {
    const key = e => {
      if (!doc || e.target.closest('input,textarea,select,[role=dialog]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); remove(selected); }
      else if (e.key === 'Escape') { setSelected(null); setTool('select'); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });

  function undo() { const prev = history.current.pop(); if (!prev) return; setDoc(prev); setSelected(null); setResult(null); setCur(c => Math.min(c, prev.pages.length - 1)); force(n => n + 1); }
  function remove(id) { edit(d => ({...d, annots: {...d.annots, [page.src]: annotsOf(page.src).filter(a => a.id !== id)}})); setSelected(null); }
  function update(id, patch, rec = false) { edit(d => ({...d, annots: {...d.annots, [page.src]: annotsOf(page.src).map(a => a.id === id ? {...a, ...patch} : a)}}), rec); }
  function add(a) { edit(d => ({...d, annots: {...d.annots, [page.src]: [...annotsOf(page.src), a]}})); setSelected(a.id); }
  const point = e => { const r = overlay.current.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };

  function onDown(e) {
    if (!page || e.button > 0) return;
    const [u, v] = point(e), target = e.target.closest('[data-aid]');
    if (tool === 'select') {
      if (!target) { setSelected(null); return; }
      const a = list.find(x => x.id === target.dataset.aid); setSelected(a.id);
      if (a.type === 'draw') return;
      record(); overlay.current.setPointerCapture(e.pointerId);
      drag.current = {id: a.id, mode: e.target.dataset.handle ? 'resize' : 'move', du: u - a.u, dv: v - a.v, ratio: a.w && a.h ? a.w * displayW / (a.h * displayH) : 1};
      return;
    }
    overlay.current.setPointerCapture(e.pointerId);
    if (tool === 'text') {
      add({id: newId(), type: 'text', u: clamp(u, 0, .9), v: clamp(v, 0, .95), text: 'Text', size, color: colors.text, font});
      setTool('select'); setTimeout(() => document.querySelector('#pe-text')?.select(), 30); drag.current = null; return;
    }
    record();
    const id = newId(), put = a => setDoc({...docRef.current, annots: {...docRef.current.annots, [page.src]: [...annotsOf(page.src), a]}});
    if (tool === 'draw') { put({id, type: 'draw', points: [[u, v]], color: colors.draw, width: 2.5}); drag.current = {id, mode: 'draw'}; }
    else { put({id, type: 'rect', kind: tool, u, v, w: 0, h: 0, color: colors[tool]}); drag.current = {id, mode: 'create', u0: u, v0: v}; }
    setSelected(id); setResult(null);
  }
  function onMove(e) {
    const d = drag.current; if (!d) return;
    const [u, v] = point(e), src = page.src, map = fn => setDoc({...docRef.current, annots: {...docRef.current.annots, [src]: annotsOf(src).map(a => a.id === d.id ? fn(a) : a)}});
    if (d.mode === 'draw') map(a => ({...a, points: [...a.points, [u, v]]}));
    else if (d.mode === 'create') map(a => ({...a, u: Math.min(u, d.u0), v: Math.min(v, d.v0), w: Math.abs(u - d.u0), h: Math.abs(v - d.v0)}));
    else if (d.mode === 'move') map(a => ({...a, u: clamp(u - d.du, 0, .98), v: clamp(v - d.dv, 0, .98)}));
    else map(a => { const w = clamp(u - a.u, .02, 1 - a.u); return {...a, w, h: a.type === 'image' ? w * displayW / d.ratio / displayH : clamp(v - a.v, .01, 1 - a.v)}; });
    setResult(null);
  }
  function onUp() {
    const d = drag.current; drag.current = null;
    if (d?.mode === 'create') {
      const a = annotsOf(page.src).find(x => x.id === d.id);
      if (a && (a.w < .004 || a.h < .004)) { setDoc({...docRef.current, annots: {...docRef.current.annots, [page.src]: annotsOf(page.src).filter(x => x.id !== d.id)}}); setSelected(null); } else setTool('select');
    }
    if (d?.mode === 'draw') setTool('select');
  }

  function placeImage(blob, ratio) {
    const url = URL.createObjectURL(blob); urls.current.add(url);
    const w = .28; add({id: newId(), type: 'image', url, blob, u: .36, v: .4, w, h: w * displayW / ratio / displayH});
    setTool('select');
  }
  async function pickImage(files) {
    try {
      const f = files[0]; if (!f) return;
      checkFiles([f], /\.(png|jpe?g|webp)$/i, 10);
      const bmp = await createImageBitmap(f), scale = Math.min(1, 1600 / bmp.width), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); const ratio = c.width / c.height; bmp.close();
      placeImage(await new Promise(r => c.toBlob(r, 'image/png')), ratio);
    } catch (e) { setError(e.message || 'This image could not be read.'); }
  }
  function rotatePage() {
    if (list.length) { setNotice('Rotate pages before adding edits to them. Delete this page’s edits first.'); return; }
    setNotice(''); edit(d => ({...d, pages: d.pages.map((p, i) => i === cur ? {...p, rot: (p.rot + 90) % 360} : p)}));
  }
  function movePage(i, dir) { edit(d => { const pages = [...d.pages]; [pages[i], pages[i + dir]] = [pages[i + dir], pages[i]]; return {...d, pages}; }); setCur(c => c === i ? i + dir : c === i + dir ? i : c); }
  function deletePage(i) {
    if (doc.pages.length === 1) { setNotice('A PDF needs at least one page.'); return; }
    edit(d => ({...d, pages: d.pages.filter((_, n) => n !== i)})); setCur(c => clamp(c > i ? c - 1 : c, 0, doc.pages.length - 2)); setSelected(null);
  }

  async function save() {
    setBusy(true); setError(''); setNotice('');
    try {
      const {PDFDocument, StandardFonts, rgb, degrees} = await import('pdf-lib');
      const cur = docRef.current, all = cur.pages.flatMap(p => cur.annots[p.src] || []);
      if (all.some(a => a.type === 'text' && LATIN1.test(a.text))) throw Error('Text edits support Latin-1 characters (English and most European languages). Remove other scripts, or add them as a drawing or image.');
      const src = await PDFDocument.load(bytes.current), out = await PDFDocument.create(), fonts = {};
      const copied = await out.copyPages(src, cur.pages.map(p => p.src));
      const embedFont = async name => fonts[name] ||= await out.embedFont(StandardFonts[name]);
      for (let i = 0; i < copied.length; i++) {
        const meta = cur.pages[i], pg = copied[i];
        if (meta.rot) pg.setRotation(degrees((pg.getRotation().angle + meta.rot) % 360));
        out.addPage(pg);
        const view = pageView(pg), P = (u, v) => toPage(view, u * view.Wd, v * view.Hd);
        for (const a of cur.annots[meta.src] || []) {
          if (a.type === 'rect') {
            const p1 = P(a.u, a.v), p2 = P(a.u + a.w, a.v + a.h), box = {x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), width: Math.abs(p2.x - p1.x), height: Math.abs(p2.y - p1.y)};
            const [r, g, b] = hex(a.color);
            if (a.kind === 'box') pg.drawRectangle({...box, borderColor: rgb(r, g, b), borderWidth: 2});
            else pg.drawRectangle({...box, color: rgb(r, g, b), opacity: a.kind === 'highlight' ? .4 : 1});
          } else if (a.type === 'draw') {
            const [r, g, b] = hex(a.color);
            for (let k = 1; k < a.points.length; k++) pg.drawLine({start: P(...a.points[k - 1]), end: P(...a.points[k]), thickness: a.width, color: rgb(r, g, b), lineCap: 1});
          } else if (a.type === 'image') {
            const img = await out.embedPng(await a.blob.arrayBuffer()), o = P(a.u, a.v + a.h);
            pg.drawImage(img, {x: o.x, y: o.y, width: a.w * view.Wd, height: a.h * view.Hd, rotate: degrees(view.r)});
          } else if (a.type === 'text') {
            const f = await embedFont(a.font), [r, g, b] = hex(a.color);
            a.text.split(/\r?\n/).forEach((line, k) => { if (!line) return; const p = P(a.u, a.v + (a.size * (.93 + 1.2 * k)) / view.Hd); pg.drawText(line, {x: p.x, y: p.y, size: a.size, font: f, color: rgb(r, g, b), rotate: degrees(view.r)}); });
          }
        }
      }
      const blob = new Blob([await out.save()], {type: 'application/pdf'});
      setResult({blob, url: URL.createObjectURL(blob), name: `${file.name.replace(/\.pdf$/i, '')}-edited.pdf`});
    } catch (e) { setError(e.message || 'The PDF could not be saved.'); } finally { setBusy(false); }
  }

  if (!doc) return <section className="work-panel pe-open" aria-label="Open a PDF"><div className="panel-heading"><span className="step">1</span><h2>Open a PDF</h2><span className="local-badge"><Icon name="ShieldCheck" size={14}/>On-device</span></div>
    <label className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); setFile(e.dataTransfer.files[0] || null); }}><input aria-label="Choose a PDF" type="file" accept=".pdf" onChange={e => { setFile(e.target.files[0] || null); e.target.value = ''; }}/><span className="upload-icon"><Icon name="Upload" size={27}/></span><strong>{file ? 'Opening your PDF…' : 'Drop your PDF here'}</strong><span>or <b>browse your device</b></span><small>PDF · 50 MB · up to 1,000 pages · never uploaded</small></label>
    {error && <div role="alert" className="error"><Icon name="CircleAlert" size={19}/>{error}</div>}</section>;

  const colorKey = sel ? (sel.type === 'rect' ? sel.kind : sel.type) : tool === 'select' ? 'text' : tool, color = colors[colorKey];
  const setColor = c => { setColors(o => ({...o, [colorKey]: c})); if (sel && sel.type !== 'image') update(sel.id, {color: c}, true); };
  const title = sel ? (sel.type === 'rect' ? KIND_LABEL[sel.kind] : {text: 'Text', image: 'Image', draw: 'Drawing'}[sel.type]) : 'Properties';
  return <section className="pe" aria-label="PDF editor">
    <div className="pe-toolbar" role="toolbar" aria-label="Editing tools">
      {TOOLS.map(([id, icon, label]) => <button key={id} className={`pe-tool ${tool === id ? 'on' : ''}`} aria-label={label} aria-pressed={tool === id} onClick={() => { setTool(id); if (id !== 'select') setSelected(null); }}><Icon name={icon} size={17}/><span>{label}</span></button>)}
      <button className="pe-tool" aria-label="Sign" onClick={() => setSig(true)}><Icon name="PenLine" size={17}/><span>Sign</span></button>
      <button className="pe-tool" aria-label="Add image" onClick={() => imageInput.current.click()}><Icon name="ImagePlus" size={17}/><span>Image</span></button>
      <input ref={imageInput} type="file" accept=".png,.jpg,.jpeg,.webp" hidden aria-label="Choose an image to place" onChange={e => { pickImage(e.target.files); e.target.value = ''; }}/>
      <span className="pe-sep"/>
      <button className="pe-tool" onClick={undo} disabled={!history.current.length} aria-label="Undo"><Icon name="Undo2" size={17}/><span>Undo</span></button>
      <button className="pe-tool" onClick={() => setZoom(z => clamp(+(z - .25).toFixed(2), .5, 2.5))} aria-label="Zoom out"><Icon name="ZoomOut" size={17}/></button>
      <span className="pe-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button className="pe-tool" onClick={() => setZoom(z => clamp(+(z + .25).toFixed(2), .5, 2.5))} aria-label="Zoom in"><Icon name="ZoomIn" size={17}/></button>
      <button className="primary pe-save" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Apply & save PDF'}</button>
    </div>
    {error && <div role="alert" className="error"><Icon name="CircleAlert" size={19}/>{error}</div>}{notice && <div role="status" className="notice">{notice}</div>}
    {result && <div className="pe-result" role="status"><Icon name="Check" size={18}/><span>Your edited PDF is ready · {(result.blob.size / 1024).toFixed(1)} KB</span><a className="primary" href={result.url} download={result.name}><Icon name="Download" size={17}/>Download</a></div>}
    <div className="pe-body">
      <div className="pe-pages" role="region" tabIndex={0} aria-label="Pages">{doc.pages.map((p, i) => <Thumb key={p.src} pdf={pdf} src={p.src} rot={p.rot} active={i === cur} number={i + 1} onClick={() => { setCur(i); setSelected(null); }}>
        <button className="icon-button" aria-label={`Move page ${i + 1} up`} disabled={i === 0} onClick={() => movePage(i, -1)}><Icon name="ArrowUp" size={14}/></button><button className="icon-button" aria-label={`Move page ${i + 1} down`} disabled={i === doc.pages.length - 1} onClick={() => movePage(i, 1)}><Icon name="ArrowDown" size={14}/></button><button className="icon-button" aria-label={`Delete page ${i + 1}`} onClick={() => deletePage(i)}><Icon name="Trash2" size={14}/></button></Thumb>)}</div>
      <div className="pe-stage" ref={stage} role="region" tabIndex={0} aria-label="Page preview"><div className="pe-page" style={{width: displayW, height: displayH}}>
        <canvas ref={mainCanvas} className="pe-canvas" aria-label={`Page ${cur + 1} of ${doc.pages.length}`}/>
        <div ref={overlay} className={`pe-overlay tool-${tool}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <svg className="pe-svg" width={displayW} height={displayH} aria-hidden="true">{list.filter(a => a.type === 'draw').map(a => <polyline key={a.id} data-aid={a.id} points={a.points.map(([u, v]) => `${u * displayW},${v * displayH}`).join(' ')} fill="none" stroke={a.color} strokeWidth={a.width * scalePts} strokeLinecap="round" strokeLinejoin="round" className={a.id === selected ? 'sel' : ''}/>)}</svg>
          {list.filter(a => a.type !== 'draw').map(a => <div key={a.id} data-aid={a.id} className={`pe-item pe-${a.type} ${a.id === selected ? 'sel' : ''}`} style={a.type === 'text' ? {left: `${a.u * 100}%`, top: `${a.v * 100}%`, fontSize: a.size * scalePts, color: a.color, fontFamily: FONTS[a.font]} : {left: `${a.u * 100}%`, top: `${a.v * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%`, ...(a.type === 'rect' ? (a.kind === 'box' ? {border: `${2 * scalePts}px solid ${a.color}`} : {background: a.color, opacity: a.kind === 'highlight' ? .4 : 1}) : {})}}>
            {a.type === 'text' && a.text}{a.type === 'image' && <img src={a.url} alt="" draggable="false"/>}{a.id === selected && a.type !== 'text' && <span className="pe-handle" data-handle="1"/>}</div>)}
        </div></div></div>
      <aside className="pe-props" aria-label="Properties"><h3>{title}</h3>
        {!sel && <p className="hint">{tool === 'select' ? 'Pick a tool, then click or drag on the page. Select an item to move, resize, recolor, or delete it.' : tool === 'text' ? 'Click on the page where the text should go.' : 'Drag on the page to add.'}</p>}
        {sel?.type === 'text' && <><label className="field"><span>Text</span><textarea id="pe-text" rows={3} value={sel.text} onChange={e => update(sel.id, {text: e.target.value})} onFocus={() => record()}/></label><label className="field"><span>Size: {sel.size} pt</span><input type="range" min="8" max="72" value={sel.size} onChange={e => { setSize(+e.target.value); update(sel.id, {size: +e.target.value}); }}/></label><label className="field"><span>Font</span><select value={sel.font} onChange={e => { setFont(e.target.value); update(sel.id, {font: e.target.value}, true); }}>{Object.keys(FONTS).map(f => <option key={f} value={f}>{f === 'TimesRoman' ? 'Times' : f}</option>)}</select></label></>}
        {(!sel || sel.type !== 'image') && <div className="pe-swatches" role="group" aria-label="Color">{COLORS.map(c => <button key={c} className={`pe-swatch ${c === color ? 'on' : ''}`} style={{background: c}} aria-label={`Color ${c}`} aria-pressed={c === color} onClick={() => setColor(c)}/>)}</div>}
        {tool === 'text' && !sel && <label className="field"><span>Size: {size} pt</span><input type="range" min="8" max="72" value={size} onChange={e => setSize(+e.target.value)}/></label>}
        {sel && <button className="secondary" onClick={() => remove(sel.id)}><Icon name="Trash2" size={16}/>Delete</button>}
        <div className="pe-pagebar"><span>Page {cur + 1} of {doc.pages.length}</span><button className="secondary" onClick={rotatePage}><Icon name="RotateCw" size={16}/>Rotate</button></div>
        <p className="hint">Whiteout covers content visually; it does not remove the text underneath. Do not use it to hide sensitive information.</p>
      </aside>
    </div>
    {sig && <SignaturePad onCancel={() => setSig(false)} onDone={(blob, ratio) => { setSig(false); placeImage(blob, ratio); }}/>}
  </section>;
}
