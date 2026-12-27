// Telas: desenho atrás do jogador. A posição de cada jogador é conhecida em cada quadro do vídeo.
const { ui, assert } = require('./helpers/ui.js')({});
const { pos, open, seek, set, T } = require('./helpers/partida.js');
/** faixa que cobre o jogador k do peito ao gramado em volta */
const over = (k, t) => { const p = pos(k, t, 1.2); return [[p[0] - 0.09, p[1] - 0.05], [p[0] + 0.09, p[1] + 0.05]]; };
const body = (k, t) => pos(k, t, 1.15), side = (k, t) => { const p = body(k, t); return [p[0] + 0.05, p[1]]; };
const add = (pg, tool, pts, o) => pg.eval((tool, pts, o) => { const L = Ozzy.workspace.layer; L.color = '#ff00ff'; L.add(Object.assign(L.base(tool, pts), o)); }, tool, pts, o || {});
/** quanto o desenho cobre o vídeo (0–255) em cada ponto, na camada da tela */
const alpha = (pg, ...pts) => pg.eval(pts => { const c = Ozzy.workspace.layer.canvas, x = c.getContext('2d'); return pts.map(p => { const q = x.getImageData(Math.round(p[0] * c.width) - 1, Math.round(p[1] * c.height) - 1, 3, 3).data; let s = 0; for (let i = 3; i < 36; i += 4) s += q[i]; return Math.round(s / 9); }); }, pts);

ui('na tela: o desenho some onde está o jogador e continua no gramado; desligar volta ao normal', async pg => {
  await open(pg); await seek(pg, T(25)); await add(pg, 'rect', over(0, T(25))); let a = await alpha(pg, body(0, T(25)), side(0, T(25))); assert.ok(a[0] > 25 && a[1] > 25, 'na frente: ' + a);
  await pg.eval(() => { const L = Ozzy.workspace.layer; L.setTool('select'); L.selected = Ozzy.store.project.drawings[0]; L.o.onSelect(L.selected); }); await set(pg, 'behind', true); a = await alpha(pg, body(0, T(25)), side(0, T(25)));
  assert.ok(a[0] < 8 && a[1] > 25, 'atrás: ' + a); assert.equal(await pg.eval(() => Ozzy.store.project.drawings[0].behind), true);
  await pg.eval(() => { Ozzy.workspace.undo(); }); assert.equal(await pg.eval(() => Ozzy.store.project.drawings[0].behind), undefined, 'Ctrl+Z desfaz'); a = await alpha(pg, body(0, T(25))); assert.ok(a[0] > 25);
});
ui('marcado antes de desenhar: vale para os próximos; texto e lupa não têm a opção', async pg => {
  await open(pg); await seek(pg, T(25)); await set(pg, 'behind', true); await add(pg, 'line', over(0, T(25))); await add(pg, 'text', [[0.1, 0.1]], { text: 'x' });
  assert.deepEqual(await pg.eval(() => Ozzy.store.project.drawings.map(d => !!d.behind)), [true, false]);
  assert.deepEqual(await pg.eval(() => { const L = Ozzy.workspace.layer, e = document.querySelector('.stage-wrap .drawprops [name=behind]'); return Ozzy.store.project.drawings.map(d => { L.selected = d; L.o.onSelect(d); return [e.checked, e.disabled]; }); }), [[true, false], [false, true]]);
});
ui('o recorte acompanha o vídeo: outro quadro, outro lugar', async pg => {
  await open(pg); await seek(pg, T(25)); const p = pos(0, T(25), 1.2), pts = [[p[0] - 0.1, p[1] - 0.06], [p[0] + 0.32, p[1] + 0.06]]; await add(pg, 'rect', pts, { behind: true }); let a = await alpha(pg, body(0, T(25)), body(0, T(50))); assert.ok(a[0] < 8 && a[1] > 25, 'em 1 s: ' + a);
  await seek(pg, T(50) + 0.02); await pg.eval(() => new Promise(r => setTimeout(r, 150))); a = await alpha(pg, body(0, T(25)), body(0, T(50))); assert.ok(a[0] > 25 && a[1] < 8, 'em 2 s: ' + a);
  // tocando: quantos quadros por segundo a tela mostra com o recorte ligado
  const r = await pg.eval(async () => { const P = Ozzy.workspace.player, L = Ozzy.workspace.layer, v = P.master, D = L.draw; let n = 0, ms = 0; L.draw = function () { const t = performance.now(); D.call(this); ms += performance.now() - t; n++; }; P.seek(1); P.play(); await new Promise(r => setTimeout(r, 1500)); const q = v.getVideoPlaybackQuality(); P.pause(); delete L.draw; return { t: P.time(), n, ms: ms / n, perdidos: q.droppedVideoFrames, total: q.totalVideoFrames }; });
  console.log('# tocando com o recorte:', JSON.stringify(r)); assert.ok(r.t > 2.1, 'o vídeo não pode travar: ' + JSON.stringify(r));
});
ui('medida e seleção continuam por cima do jogador', async pg => {
  await open(pg); await seek(pg, T(25)); const b = body(0, T(25)); await add(pg, 'ruler', [[b[0] - 0.1, b[1] + 0.022], [b[0] + 0.1, b[1] + 0.022]], { behind: true, text: '12 m' }); assert.ok((await alpha(pg, b))[0] > 150, 'rótulo legível ' + await alpha(pg, b));
});
ui('imagem salva, exportação rápida e exportação em tempo real também recortam', async pg => {
  await open(pg); await seek(pg, T(25)); await add(pg, 'rect', over(0, T(25)), { behind: true, dur: 0.2 }); await pg.eval(() => { Ozzy.store.project.drawings[0].width = 1; });
  const pts = [body(0, T(25)), side(0, T(25))], r = await pg.eval(async pts => {
    const B = Ozzy.bridge, out = {}; let blob; B.saveFile = async (n, b) => { blob = b; return n; }; B.keepAwake = async () => { }; const look = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(src, 0, 0, w, h); return pts.map(p => [...x.getImageData(Math.round(p[0] * w), Math.round(p[1] * h), 1, 1).data].slice(0, 3)); };
    Ozzy.workspace.snapshot(); for (let k = 0; k < 100 && !blob; k++) await new Promise(r => setTimeout(r, 20)); const im = await createImageBitmap(blob); out.foto = look(im, im.width, im.height);
    const F = Ozzy.fastExport.prepare; for (const mode of ['rapido', 'tempo real']) { blob = null; if (mode !== 'rapido') Ozzy.fastExport.prepare = async () => null; await Ozzy.exporter.render([{ type: 'clip', path: __url, start: 0.8, end: 1.6, drawings: JSON.parse(JSON.stringify(Ozzy.store.project.drawings)), label: '' }], { q: 'media', audio: false, draw: true, cap: false }, 'x.mp4', '', { cancelled: false, preview: document.createElement('canvas'), set() { }, close() { } }, 1, 1);
      const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob); await new Promise(r => { v.onloadeddata = r; }); const s = new Promise(r => { v.onseeked = r; }); v.currentTime = 0.22; await s; await new Promise(r => setTimeout(r, 100)); out[mode] = look(v, v.videoWidth, v.videoHeight); out[mode + '?'] = Ozzy.exporter.lastMode; }
    Ozzy.fastExport.prepare = F; return out;
  }, pts); console.log('#', JSON.stringify(r)); assert.equal(r['rapido?'], 'rapido'); assert.equal(r['tempo real?'], 'tempo real');
  for (const k of ['foto', 'rapido', 'tempo real']) { const [b, g] = r[k]; assert.ok(b[0] > 150 && b[1] < 80 && b[2] < 52, k + ': camisa vermelha limpa ' + b); assert.ok(g[2] > 70 && g[0] > 65, k + ': gramado pintado ' + g); }
}, { timeout: 60000 });
ui('imagem do vídeo não pode ser lida: o desenho aparece na frente, sem erro', async pg => {
  await open(pg); await seek(pg, T(25)); await pg.eval(() => { const g = CanvasRenderingContext2D.prototype.getImageData; window.__g = g; CanvasRenderingContext2D.prototype.getImageData = function () { throw new DOMException('x', 'SecurityError'); }; }); await add(pg, 'rect', over(0, T(25)), { behind: true });
  await pg.eval(() => { CanvasRenderingContext2D.prototype.getImageData = window.__g; }); assert.ok((await alpha(pg, body(0, T(25))))[0] > 25);
});
