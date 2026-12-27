// Recorte do jogador (desenho atrás dele): partida simulada, em que se sabe quais pontos são de jogador, de linha e de gramado.
const test = require('node:test'), assert = require('node:assert/strict');
const Q = require('../app/js/core/keying.js'), Scene = require('./helpers/scene.js');
const BLACK = { shirt: [25, 25, 28], shorts: [25, 25, 28], socks: [25, 25, 28] }, SPEC = { w: 960, h: 540, pan: t => -4 + 3 * t, f: () => 1.1 };
const who = [[Scene.RED, 44, 38], [Scene.BLUE, 50, 36], [Scene.WHITE, 48, 28], [BLACK, 55, 40], [Scene.WHITE, 52.5, 44]]; // o último pisa na linha do meio
const scene = Scene.make(Object.assign({ players: who.map(([c, x, y]) => Object.assign({ pos: t => [x + t, y] }, c)) }, SPEC)), empty = Scene.make(Object.assign({ players: [] }, SPEC));
const crop = (im, x, y, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) d.set(im.data.subarray(((y + j) * im.w + x) * 4, ((y + j) * im.w + x + w) * 4), j * w * 4); return { w, h, data: d }; };
/** compara com a verdade: parte do jogador recortada, piso recortado por engano e linhas recortadas por engano (0–1) */
function score(full, bare, x, y, w, h, fix) {
  const a = crop(full, x, y, w, h), b = crop(bare, x, y, w, h); if (fix) { fix(a); fix(b); }
  const m = Q.mask(a, { h: 540 }); let pl = 0, hit = 0, fl = 0, bad = 0, ln = 0, lbad = 0;
  const diff = i => Math.abs(a.data[i * 4] - b.data[i * 4]) + Math.abs(a.data[i * 4 + 1] - b.data[i * 4 + 1]) + Math.abs(a.data[i * 4 + 2] - b.data[i * 4 + 2]) > 0;
  for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) {
    const p = j * w + i; if (diff(p)) { pl++; if (m[p] > 127) hit++; continue; }
    let near = false; for (let v = -2; v <= 2 && !near; v++) for (let u = -2; u <= 2; u++) if (diff(p + v * w + u)) { near = true; break; } if (near) continue; // borda do corpo
    if (b.data[p * 4] > 190 * (fix ? 0.5 : 1)) { ln++; if (m[p] > 127) lbad++; } else { fl++; if (m[p] > 127) bad++; }
  }
  return { hit: hit / pl, bad: bad / fl, line: ln ? lbad / ln : 0, ln, pl };
}
const T = 1, FIELD = 200, /* acima disto é arquibancada */ full = scene.frame(T), bare = empty.frame(T), box = (k, r) => { const [, x, y] = who[k], p = scene.project(T, x + T, y, 0.9), cx = Math.round(p[0] * 960), cy = Math.round(p[1] * 540); const x0 = Math.max(0, cx - r), y0 = Math.max(FIELD, cy - r); return [x0, y0, Math.min(960, cx + r) - x0, Math.min(540, cy + r) - y0]; };

for (const [k, name] of ['vermelho', 'azul', 'branco', 'preto'].entries()) test('jogador de ' + name + ' é separado do gramado', () => {
  const s = score(full, bare, ...box(k, 100)); assert.ok(s.pl > 300, 'pontos de jogador ' + s.pl); assert.ok(s.hit > 0.88, 'recortou ' + s.hit); assert.ok(s.bad < 0.01, 'gramado recortado ' + s.bad);
});
test('linhas do campo ficam por baixo do desenho; o jogador que pisa nela continua recortado', () => {
  const s = score(full, bare, ...box(4, 120)); assert.ok(s.ln > 300, 'pontos de linha ' + s.ln); assert.ok(s.line < 0.15, 'linha recortada ' + s.line); assert.ok(s.hit > 0.8, 'recortou ' + s.hit);
});
test('quadro inteiro do campo: todos de uma vez', () => { const s = score(full, bare, 0, FIELD, 960, 540 - FIELD); assert.ok(s.hit > 0.85, 'recortou ' + s.hit); assert.ok(s.bad < 0.01 && s.line < 0.15, JSON.stringify(s)); });
test('metade do campo na sombra do estádio', () => {
  const s = score(full, bare, ...box(1, 120), im => { for (let j = 0; j < im.h; j++) for (let i = 0; i < im.w / 2 + j * 0.2; i++) for (let c = 0; c < 3; c++) im.data[(j * im.w + i) * 4 + c] *= 0.5; });
  assert.ok(s.hit > 0.8, 'recortou ' + s.hit); assert.ok(s.bad < 0.04, 'piso recortado ' + s.bad);
});
test('quadra de madeira com garrafão pintado e linhas de outra cor', () => {
  const w = 480, h = 270, d = new Uint8ClampedArray(w * h * 4), truth = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = ((x * 31 + y * 17) % 13) - 6, plank = (Math.floor(y / 6) % 3) * 6; let c = [198 + n + plank, 156 + n + plank, 108 + n + plank]; if (x > 250 && y > 90) c = [40 + n, 70 + n, 140 + n]; // garrafão azul
    if (Math.abs(y - 90) < 2 || Math.abs(x - 250) < 2) c = [240, 240, 240]; if (Math.abs(y - 40 - x * 0.1) < 1.5) c = [30, 120, 60];
    const u = (x - 160) / 80, v = (y - 170) / 80; if (Math.abs(u) < 0.17 && Math.abs(v) < 0.5) { c = v < -0.36 ? [120, 80, 60] : v < 0.1 ? [200, 30, 40] : [235, 235, 240]; truth[y * w + x] = 1; }
    d.set([...c, 255], (y * w + x) * 4);
  }
  const m = Q.mask({ w, h, data: d }, { h: 540 }); let hit = 0, pl = 0, bad = 0, fl = 0; for (let i = 0; i < w * h; i++) if (truth[i]) { pl++; if (m[i] > 127) hit++; } else { fl++; if (m[i] > 127) bad++; }
  assert.ok(hit / pl > 0.9, 'recortou ' + hit / pl); assert.ok(bad / fl < 0.03, 'piso recortado ' + bad / fl);
});
test('linha de vídeo real, com borda suavizada: some inteira', () => {
  const w = 300, h = 200, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = ((x * 31 + y * 17) % 9) - 4, k = Math.max(0, 1 - Math.abs(y - 60 - x * 0.3) / 2.6) * 0.75; let c = [70 + n + (225 - 70) * k, 95 + n + (230 - 95) * k, 40 + n + (215 - 40) * k]; // uma linha branca apagada…
    if (y > 20 && [0, 14, 28, 170, 184].some(o => Math.abs(y - o - x * 0.05) < 2)) c = [230, 60, 40]; d.set([...c, 255], (y * w + x) * 4); } // …no meio de várias de outra cor
  const m = Q.mask({ w, h, data: d }, { h: 720 }); assert.ok(m.filter(v => v > 60).length < 30, 'sobraram ' + m.filter(v => v > 60).length);
});
test('só piso: nada é recortado', () => { const [x, y, w, h] = box(0, 90), m = Q.mask(crop(bare, x, y, w, h), { h: 540 }); assert.ok(m.filter(v => v > 60).length / m.length < 0.005); });
test('cabe no tempo de um quadro', () => { let ms = 1e9; for (let k = 0; k < 8; k++) { const t = performance.now(); Q.mask(full, { h: 540 }); ms = Math.min(ms, performance.now() - t); } console.log('# recorte de 960×540: ' + ms.toFixed(1) + ' ms'); assert.ok(ms < (process.env.CI ? 600 : 150), ms + ' ms'); }); // folga: na bateria completa o computador está ocupado (sozinho, leva cerca de 30 ms); o do GitHub é mais lento
