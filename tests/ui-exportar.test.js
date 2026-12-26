// Telas: exportação de vídeo. O programa de verdade, num navegador escondido; o arquivo exportado é aberto e conferido quadro a quadro.
const { ui, assert } = require('./helpers/ui.js')({ a: 6, b: 4 });

/** exporta e guarda na página: arquivo, tempo gasto e funções para conferir a imagem e o som */
const run = (pg, items, opts, before) => pg.eval(async (items, opts, before, base) => {
  const B = Ozzy.bridge, log = window.__log = []; B.saveFile = async (n, blob) => { window.__out = blob; log.push('salvou ' + n); return n; };
  const ab = B.streamAbort; B.streamAbort = async h => { log.push('apagou'); return ab.call(B, h); }; B.keepAwake = async (r, on) => { log.push((on ? 'acordado ' : 'pode dormir ') + r); };
  const prog = window.__prog = { cancelled: false, preview: document.createElement('canvas'), max: 0, set(p) { this.max = Math.max(this.max, p); }, close() { } };
  if (before) (0, eval)(before);
  for (const i of items) if (i.path) i.path = base + '/media/' + i.path;
  const t0 = performance.now(); let out, err = null;
  try { out = await Ozzy.exporter.render(items, Object.assign({ q: 'baixa', audio: true, draw: true, cap: false }, opts), 'x.mp4', '', prog, 1, 1); } catch (e) { err = e.message; }
  const r = { out, err, log, gasto: (performance.now() - t0) / 1000, max: prog.max, rapido: Ozzy.exporter.lastMode === 'rapido' };
  if (out) { const v = window.__v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(window.__out); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('o arquivo exportado não abre')); });
    if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise(r => { v.ondurationchange = r; }); } r.dur = v.duration; r.tam = [v.videoWidth, v.videoHeight]; }
  return r;
}, items, opts || {}, before || '', pg.url);
/** cor do meio da imagem no segundo t: do arquivo exportado (sem src) ou de um vídeo de teste */
const color = (pg, times, src) => pg.eval(async (times, src) => {
  let v = window.__v; if (src) { v = document.createElement('video'); v.muted = true; v.src = src; await new Promise(r => { v.onloadeddata = r; }); }
  const c = document.createElement('canvas'); c.width = 8; c.height = 8; const x = c.getContext('2d', { willReadFrequently: true }), out = [];
  for (const t of times) { const s = new Promise(r => { v.onseeked = r; }); v.currentTime = t; await s; await Promise.race([new Promise(r => v.requestVideoFrameCallback(r)), new Promise(r => setTimeout(r, 120))]); /* espera a imagem trocar */ x.drawImage(v, v.videoWidth * .4, v.videoHeight * .4, v.videoWidth * .2, v.videoHeight * .2, 0, 0, 8, 8); const d = x.getImageData(4, 4, 1, 1).data; out.push([d[0], d[1], d[2]]); }
  return out;
}, times, src ? pg.url + '/media/' + src : '');
const near = (a, b, msg) => a.forEach((c, k) => assert.ok(Math.max(...c.map((x, j) => Math.abs(x - b[k][j]))) < 40, msg + ' [' + k + ']: ' + c + ' ≠ ' + b[k]));
/** volume (RMS) do arquivo exportado em cada trecho [de, até] */
const rms = (pg, parts) => pg.eval(async parts => { const b = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(await window.__out.arrayBuffer()), d = b.getChannelData(0); return parts.map(([a, z]) => { let s = 0, n = 0; for (let k = Math.round(a * 48000); k < Math.min(d.length, z * 48000); k++) { s += d[k] * d[k]; n++; } return n ? Math.sqrt(s / n) : -1; }); }, parts);
const clip = o => Object.assign({ type: 'clip', path: 'a.mp4', start: 1, end: 4, drawings: [], label: '' }, o);

ui('exporta mais rápido que o tempo real, com cada quadro no tempo certo', async pg => {
  const r = await run(pg, [clip()]);
  assert.equal(r.err, null); assert.equal(r.rapido, true);
  assert.ok(Math.abs(r.dur - 3) < 0.05, 'duração ' + r.dur); assert.deepEqual(r.tam, [854, 480]); assert.ok(r.max > 0.9);
  const u = [0.02, 0.18, 0.21, 0.4, 0.58, 0.61, 1.38, 1.41, 2.2, 2.9]; // a cor muda em 1,2 s, 1,6 s, 2,4 s… do original
  near(await color(pg, u), await color(pg, u.map(t => Math.floor((1 + Math.floor(t * 30 + 0.001) / 30) * 25 + 0.01) / 25 + 0.01), 'a.mp4'), 'quadro');
  const [som, pico] = await rms(pg, [[0.2, 2.8], [2.9, 2.98]]); assert.ok(som > 0.1 && pico > 0.1, 'som ' + som + ' ' + pico);
  const l = await run(pg, [clip({ start: 0, end: 5.9 })]); assert.ok(l.rapido && l.gasto < 3.5, 'levou ' + l.gasto + ' s para 5,9 s de vídeo'); // o codificador já está aberto: mede só a exportação
});
ui('vários itens: título, clipe de um arquivo e clipe de outro, na ordem', async pg => {
  const r = await run(pg, [{ type: 'title', title: 'Abertura', dur: 1 }, clip({ start: 2, end: 3 }), clip({ path: 'b.mp4', start: 0.4, end: 1.4 })]);
  assert.equal(r.rapido, true); assert.ok(Math.abs(r.dur - 3) < 0.05, 'duração ' + r.dur);
  const [titulo] = await color(pg, [0.5]); assert.ok(Math.max(...titulo) < 60, 'fundo do título ' + titulo);
  near(await color(pg, [1.2, 2.2]), [(await color(pg, [2.2], 'a.mp4'))[0], (await color(pg, [0.6], 'b.mp4'))[0]], 'clipe');
  const [mudo, som] = await rms(pg, [[0.1, 0.9], [1.1, 2.9]]); assert.ok(mudo < 0.01 && som > 0.1, mudo + ' ' + som);
});
ui('desenho que congela a imagem: segura o quadro, cala o som na hora certa e depois continua', async pg => {
  const d = { id: 'd', tool: 'rect', pts: [[0.3, 0.3], [0.7, 0.7]], t: 2.2, dur: 1, pause: 1, color: '#ffffff', width: 3 };
  const r = await run(pg, [clip({ drawings: [d] })]);
  assert.equal(r.rapido, true); assert.ok(Math.abs(r.dur - 4) < 0.05, 'duração ' + r.dur);
  const [a] = await color(pg, [2.2], 'a.mp4'); near(await color(pg, [1.3, 1.7, 2.15]), [a, a, a], 'imagem parada');
  near(await color(pg, [3.2]), await color(pg, [3.2], 'a.mp4'), 'depois de soltar'); // 3,2 s do arquivo = 1 + 3,2 − 1 do original
  const v = await rms(pg, [[1.1, 1.19], [1.21, 1.25], [1.3, 2.15], [2.22, 2.3]]); assert.ok(v[0] > 0.1 && v[1] < 0.03 && v[2] < 0.005 && v[3] > 0.1, 'som ' + v);
});
ui('narração: a voz entra e o som do jogo baixa', async pg => {
  const sem = await run(pg, [clip({ end: 3 })]).then(() => rms(pg, [[0.3, 1.7]]));
  const wav = await pg.eval(() => { const n = 48000 * 3, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, k) => b.setUint8(o + k, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 48000, true); b.setUint32(28, 96000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true); return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })); }); // narração muda
  const r = await run(pg, [clip({ end: 3, narration: wav })]), com = await rms(pg, [[0.3, 1.7]]);
  assert.equal(r.rapido, true); assert.ok(Math.abs(com[0] / sem[0] - 0.3) < 0.05, com[0] + ' / ' + sem[0]);
});
ui('sem som: o arquivo sai sem faixa de áudio', async pg => {
  const r = await run(pg, [clip({ end: 2 })], { audio: false }); assert.equal(r.rapido, true);
  assert.deepEqual(await pg.eval(async () => (await Ozzy.mp4.parseMp4({ size: __out.size, read: async (o, l) => new Uint8Array(await __out.slice(o, o + l).arrayBuffer()) })).tracks.map(t => t.type)), ['video']);
});
ui('codificador rápido indisponível: usa o modo em tempo real e o vídeo sai igual', async pg => {
  const r = await run(pg, [clip({ start: 1, end: 2.5 })], {}, 'delete window.VideoEncoder');
  assert.equal(r.err, null); assert.equal(r.rapido, false); assert.ok(r.gasto > 1.4); assert.ok(Math.abs(r.dur - 1.5) < 0.4, 'duração ' + r.dur);
});
ui('codificador rápido falha no meio: recomeça sozinho no modo em tempo real', async pg => {
  const r = await run(pg, [clip({ start: 1, end: 2.5 })], {}, 'const E = VideoEncoder.prototype, enc = E.encode; let n = 0; E.encode = function (f, o) { if (++n > 25) throw new Error("falhou"); return enc.call(this, f, o); };');
  assert.equal(r.err, null); assert.equal(r.rapido, false); assert.ok(Math.abs(r.dur - 1.5) < 0.4, 'duração ' + r.dur);
});
ui('cancelar apaga o arquivo incompleto; disco cheio avisa em vez de tentar de novo', async pg => {
  const c = await run(pg, [clip()], {}, '__prog.set = function (p) { if (p > 0.3) this.cancelled = true; }'); assert.equal(c.out, null); assert.ok(c.log.includes('apagou')); assert.ok(!c.log.some(x => /salvou/.test(x)));
  const d = await run(pg, [clip()], {}, 'Ozzy.bridge.streamWrite = async () => { throw new Error("O disco está cheio"); }'); assert.equal(d.err, 'O disco está cheio'); assert.ok(d.log.includes('apagou'));
});
ui('exportar pela tela mantém o PC acordado até terminar', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [{ code: 'Gol', start: 1, end: 2 }] });
  await pg.eval(() => { window.__log = []; const B = Ozzy.bridge; B.saveFile = async n => { __log.push('salvou ' + n); return n; }; B.keepAwake = async (r, on) => { __log.push((on ? 'acordado ' : 'pode dormir ') + r); }; Ozzy.exporter.exportClips(Ozzy.player.clipsFrom(Ozzy.store.project.instances), 'gol'); });
  await pg.dialog('Exportar', { q: 'baixa' }); await pg.wait(() => __log.includes('pode dormir exportacao'), 15000);
  assert.deepEqual(await pg.eval(() => __log), ['acordado exportacao', 'salvou gol.mp4', 'pode dormir exportacao']);
});
/** decodificador como o de uma placa de vídeo: só entrega quadro novo quando há menos de 3 quadros ainda não devolvidos */
const POUCA_MEMORIA = `{ const R = VideoDecoder; window.VideoDecoder = class extends EventTarget {
  static isConfigSupported(c) { return R.isConfigSupported(c); }
  constructor(i) { super(); this.i = i; this.q = []; this.n = 0; this.d = new R({ output: f => { this.q.push(f); this.go(); }, error: i.error }); this.d.addEventListener('dequeue', () => this.dispatchEvent(new Event('dequeue'))); }
  go() { while (this.q.length && this.n < 3) { const f = this.q.shift(), c = f.close.bind(f); this.n++; f.close = () => { c(); this.n--; queueMicrotask(() => this.go()); }; this.i.output(f); } if (!this.q.length && this.fim) this.fim(); }
  get decodeQueueSize() { return this.d.decodeQueueSize; } get state() { return this.d.state; } configure(c) { this.d.configure(c); } decode(c) { this.d.decode(c); }
  async flush() { await this.d.flush(); if (this.q.length) await new Promise(r => { this.fim = r; }); } close() { this.d.close(); this.q.forEach(f => f.close()); this.q = []; } }; }`;
ui('placa de vídeo com pouca memória: a exportação não trava no fim do clipe', async pg => {
  const r = await run(pg, [clip(), clip({ path: 'b.mp4', start: 1, end: 2 })], {}, POUCA_MEMORIA);
  assert.equal(r.err, null); assert.equal(r.rapido, true); assert.ok(Math.abs(r.dur - 4) < 0.05, 'duração ' + r.dur);
  near(await color(pg, [2.9]), await color(pg, [3.9], 'a.mp4'), 'último quadro do primeiro clipe');
}, { timeout: 12000 });
ui('codificador rápido que para de responder: recomeça sozinho no modo em tempo real', async pg => {
  const r = await run(pg, [clip({ start: 1, end: 2.5 })], {}, 'Ozzy.fastExport.stallMs = 1200; const D = VideoDecoder.prototype, dec = D.decode; let n = 0; D.decode = function (c) { if (++n < 45) dec.call(this, c); }; D.flush = () => new Promise(() => { });');
  assert.equal(r.err, null); assert.equal(r.rapido, false); assert.ok(Math.abs(r.dur - 1.5) < 0.4, 'duração ' + r.dur);
}, { timeout: 12000 });
