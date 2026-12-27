/* Núcleo do tracking: contas do campo, caminho no tempo, câmera e jogador numa partida simulada */
const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../app/js/core/track.js'), Scene = require('./helpers/scene.js');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, (m || '') + ' esperado ' + b + ' ± ' + e + ', veio ' + a);
const { RED, BLUE, WHITE } = Scene;

test('homografia: ida e volta exatas, com 4 e com 7 pontos', () => {
  const H = [0.012, 0.004, 0.1, -0.001, 0.015, 0.2, 0.0004, 0.004, 1], pts = [[0, 0], [105, 0], [105, 68], [0, 68], [52, 34], [16.5, 13.8], [88, 54]];
  for (const n of [4, 7]) { const G = K.homography(pts.slice(0, n), pts.slice(0, n).map(p => K.apply(H, ...p))); for (const p of pts) { const a = K.apply(G, ...p), b = K.apply(H, ...p); near(a[0], b[0], 1e-9); near(a[1], b[1], 1e-9); const v = K.apply(K.inv(G), ...a); near(v[0], p[0], 1e-6); near(v[1], p[1], 1e-6); } }
});
test('calibração: recusa pontos em linha, repetidos ou poucos', () => {
  const s = Scene.make({}), P = (x, y) => [x, y, ...s.project(0, x, y)];
  assert.equal(K.calibrate([P(52.5, 0), P(52.5, 34), P(52.5, 68)]), null);
  assert.equal(K.calibrate([P(52.5, 0), P(52.5, 24.85), P(52.5, 34), P(52.5, 68)]), null);
  assert.equal(K.calibrate([P(52.5, 0), P(52.5, 0), P(43.35, 34), P(61.65, 34)]), null);
  const c = K.calibrate([P(52.5, 24.85), P(52.5, 43.15), P(43.35, 34), P(61.65, 34)]); assert.ok(c); near(c.err, 0, 1e-6);
  const m = K.toMeters(c.H, ...s.project(0, 40, 20)); near(m[0], 40, 0.05); near(m[1], 20, 0.05);
});
test('calibração: um erro de clique aparece no erro médio', () => {
  const s = Scene.make({}), P = (x, y, e) => { const q = s.project(0, x, y); return [x, y, q[0] + (e || 0), q[1]]; };
  const ok = K.calibrate([P(52.5, 24.85), P(52.5, 43.15), P(43.35, 34), P(61.65, 34), P(52.5, 34)]), bad = K.calibrate([P(52.5, 24.85), P(52.5, 43.15), P(43.35, 34), P(61.65, 34), P(52.5, 34, 0.06)]);
  assert.ok(ok.err < 1e-6); assert.ok(!bad || bad.err > 0.005);
});
test('caminho: passa pelos pontos, não ultrapassa e para nas pontas', () => {
  const k = [[0, 0.1, 0.5, 1, 1], [1, 0.5, 0.5, 1, 1], [2, 0.5, 0.7, 1, 1], [3, 0.2, 0.7, 1, 2]];
  for (const q of k) { const p = K.pathAt(k, q[0]); near(p.x, q[1], 1e-9); near(p.y, q[2], 1e-9); }
  for (let t = 0; t <= 3; t += 0.02) { const p = K.pathAt(k, t); assert.ok(p.x >= 0.1 - 1e-9 && p.x <= 0.5 + 1e-9, 'x passou do ponto em ' + t); assert.ok(p.y >= 0.5 - 1e-9 && p.y <= 0.7 + 1e-9); }
  assert.equal(K.pathAt(k, -5).x, 0.1); assert.equal(K.pathAt(k, 99).x, 0.2); near(K.pathAt(k, 2.5).s, 1.5, 1e-9);
});
test('correção à mão: vale no quadro e tira as marcações automáticas vizinhas', () => {
  let k = []; for (let t = 0; t <= 2.0001; t += 0.1) k.push([K.r4(t), 0.1 + t * 0.1, 0.5, t ? 0 : 1, 1]);
  k = K.setKey(k, 1, 0.3, 0.6); const p = K.pathAt(k, 1); near(p.x, 0.3, 1e-9); near(p.y, 0.6, 1e-9);
  assert.ok(!k.some(q => !q[3] && Math.abs(q[0] - 1) < 0.4)); assert.equal(k[0][0], 0); assert.ok(k.every((q, i) => !i || q[0] > k[i - 1][0]));
  k = K.setKey(k, 1, 0.31, 0.6); assert.equal(k.filter(q => q[0] === 1).length, 1);
});
test('velocidade: 5 m/s = 18 km/h; sem metros não inventa', () => {
  const k = []; for (let t = 0; t <= 2.001; t += 0.1) k.push([K.r4(t), 0.1, 0.5, 0, 1, 10 + 5 * t, 20]);
  near(K.speedAt(k, 1), 18, 0.01); near(K.speedAt(k, 0), 18, 0.01); assert.equal(K.speedAt(k.map(q => q.slice(0, 5)), 1), null); assert.equal(K.speedAt([k[0]], 0), null);
});
test('enxugar marcações não muda o caminho além da tolerância', () => {
  const k = []; for (let i = 0; i <= 125; i++) { const t = i / 25; k.push([t, 0.2 + 0.1 * t, 0.5 + 0.05 * Math.sin(t * 2), 0, 1]); }
  const s = K.thin(k, 0.0008); assert.ok(s.length < 45, String(s.length)); for (const q of k) { const p = K.pathAt(s, q[0]); assert.ok(Math.hypot(p.x - q[1], p.y - q[2]) < 0.0025); }
});

test('desenho em movimento: cada ponto segue o seu; o círculo anda inteiro e cresce', () => {
  const line = { tool: 'link', t: 10, pts: [[0.1, 0.5], [0.5, 0.5], [0.9, 0.9]], trk: { 0: [[0, 0.1, 0.5, 1, 1], [1, 0.2, 0.5, 0, 1]], 1: [[0, 0.5, 0.5, 1, 1], [1, 0.5, 0.7, 0, 1]] } };
  const a = K.at(line, 11); assert.deepEqual(a.pts, [[0.2, 0.5], [0.5, 0.7], [0.9, 0.9]]); assert.deepEqual(line.pts[0], [0.1, 0.5], 'o original não muda');
  const c = K.at({ tool: 'circle', t: 0, pts: [[0.3, 0.6], [0.35, 0.6]], trk: { 0: [[0, 0.3, 0.6, 1, 1], [2, 0.5, 0.6, 0, 2]] } }, 2); near(c.pts[0][0], 0.5, 1e-9); near(c.pts[1][0], 0.6, 1e-9);
  const still = { tool: 'arrow', t: 0, pts: [[0, 0], [1, 1]] }; assert.equal(K.at(still, 5), still);
});
test('desenho antes do começo e muito depois: fica nas pontas do caminho', () => {
  const d = { tool: 'circle', t: 5, pts: [[0.3, 0.6], [0.35, 0.6]], trk: { 0: [[0, 0.3, 0.6, 1, 1], [2, 0.5, 0.6, 0, 1]] } };
  near(K.at(d, 0).pts[0][0], 0.3, 1e-9); near(K.at(d, 60).pts[0][0], 0.5, 1e-9); near(K.at(d).pts[0][0], 0.3, 1e-9);
});
test('dados estranhos vindos de arquivo são descartados', () => {
  const d = K.cleanDrawing({ tool: 'arrow', pts: [[0, 0], [1, 1]], mov: 'xyz', lost: 'a', fld: [[1, 2]], cam: [[0, 1]], trk: { 0: [[1, 0.2, 0.2, 0, 1], [0, 0.1, 0.1, 1, 1], ['x', 1, 1, 1]], 7: [[0, 0, 0, 0]], __proto__x: 1 } });
  assert.deepEqual(Object.keys(d.trk), ['0']); assert.deepEqual(d.trk[0].map(k => k[0]), [0, 1]); for (const k of ['mov', 'lost', 'fld', 'cam']) assert.equal(d[k], undefined, k);
  assert.equal(K.cleanDrawing({ tool: 'text', pts: [[0, 0]], trk: 'x' }).trk, undefined);
  assert.deepEqual(K.cleanCals([null, { keys: 'x' }, { id: '<b>', t: 3, keys: [[0, 1, 0, 0, 0, 1, 0, 0, 0, 1]] }]).map(c => [c.id, c.t]), [['b', 3]]);
});
test('pontos do campo ficam sobre as linhas, em todos os esportes', () => {
  for (const s of ['futebol', 'futsal', 'basquete', 'volei']) { const g = K.geometry(s); assert.ok(g.points.length >= 10, s); for (const p of g.points) assert.ok(p.x >= 0 && p.y >= 0 && p.x <= g.L && p.y <= g.W, s + ' ' + p.name); assert.equal(new Set(g.points.map(p => p.name)).size, g.points.length); assert.equal(new Set(g.points.map(p => p.x + ',' + p.y)).size, g.points.length, s + ': pontos repetidos'); }
});

/* ---------- partida simulada ---------- */
function run(s, secs, fps, start) {
  const cam = new K.Camera(), out = []; let pl = null;
  for (let i = 0; i <= secs * fps; i++) { const t = i / fps, img = s.frame(t), c = cam.next(img); let p = null; if (start) { if (!i) pl = new K.Player(img, start[0], start[1]); else if (pl && !c.cut) p = pl.next(img, c.step, 25 / fps); } out.push({ t, cam: c, p, pl }); if (c.cut || (p && p.lost)) break; }
  return out;
}
const px = (s, a, b) => Math.hypot((a[0] - b[0]) * s.w, (a[1] - b[1]) * s.h);

test('câmera: giro com zoom em 3 s mantém pontos do gramado no lugar', () => {
  const s = Scene.make({ pan: t => -6 + 5 * t, f: t => 1.1 + 0.1 * t, players: [0, 1, 2, 3, 4, 5].map(i => Object.assign({ pos: t => [40 + i * 5 + t * 6, 20 + i * 5] }, i % 2 ? RED : BLUE)) });
  const r = run(s, 3.2, 12.5), end = r[r.length - 1]; near(end.t, 3.2, 0.001); assert.ok(!r.some(x => x.cam.cut));
  let worst = 0; for (const [x, y] of [[52.5, 34], [58, 25], [60, 45], [50, 20]]) { const a = s.project(0, x, y); worst = Math.max(worst, px(s, K.apply(end.cam.H, ...a), s.project(3.2, x, y))); }
  console.log('# câmera: erro máximo após 3 s =', worst.toFixed(2), 'px em 640'); assert.ok(worst < 4, String(worst));
});
test('câmera parada não deriva; corte de câmera é percebido', () => {
  const s = Scene.make({ players: [Object.assign({ pos: t => [50 + t * 5, 30] }, RED)] }), r = run(s, 1, 12.5), H = r[r.length - 1].cam.H; for (const p of [[0.2, 0.5], [0.8, 0.9]]) assert.ok(px(s, K.apply(H, ...p), p) < 0.6);
  const cut = Scene.make({ pan: t => t < 0.5 ? 0 : 28, f: t => t < 0.5 ? 1.1 : 2.4 }), q = run(cut, 1, 12.5); assert.ok(q[q.length - 1].cam.cut, 'não percebeu o corte'); near(q[q.length - 1].t, 0.56, 0.05);
});
function follow(name, scene, who, secs, fps, tol, kind) {
  test(name, () => {
    const s = Scene.make(scene), P = s.players[who], z = kind || 0, truth = t => s.project(t, ...P.pos(t), z), r = run(s, secs, fps, truth(0)), last = r[r.length - 1];
    let worst = 0, at = 0; for (const x of r) if (x.p) { const e = px(s, [x.p.x, x.p.y], truth(x.t)); if (e > worst) { worst = e; at = x.t; } }
    console.log('# ' + name + ': erro máximo', worst.toFixed(1), 'px em', at.toFixed(2) + ' s; altura', last.pl.size.toFixed(0), 'px'); near(last.t, secs, 0.001, 'parou antes: '); assert.ok(worst < tol, worst + ' px');
  });
}
const others = [Object.assign({ pos: t => [46 + t * 2, 44] }, RED), Object.assign({ pos: t => [62 - t * 3, 27] }, BLUE)];
follow('jogador: corre e muda de direção com a câmera girando', { pan: t => -4 + 4 * t, players: [Object.assign({ pos: t => [45 + 6 * t, 36 + 3 * Math.sin(t * 1.5)] }, RED), ...others] }, 0, 4, 25, 9);
follow('jogador: cruza com um adversário', { pan: t => 2 * t, players: [Object.assign({ pos: t => [46 + 5 * t, 36] }, RED), Object.assign({ pos: t => [58 - 5 * t, 37] }, BLUE)] }, 0, 2.4, 25, 12);
follow('jogador: passa por um companheiro de mesma camisa', { players: [Object.assign({ pos: t => [46 + 6 * t, 36] }, RED), Object.assign({ pos: t => [53, 34.2] }, RED)] }, 0, 2.4, 25, 12);
follow('jogador: camisa branca, a 12,5 quadros por segundo', { pan: t => 3 * t, players: [Object.assign({ pos: t => [46 + 5 * t, 40 - 2 * t] }, WHITE), ...others] }, 0, 3.2, 12.5, 10);
follow('jogador: clique no meio do corpo', { pan: t => 3 * t, players: [Object.assign({ pos: t => [46 + 5 * t, 40 - 2 * t] }, BLUE)] }, 0, 3, 25, 10, 0.95);

follow('jogador: clique na cabeça', { pan: t => 3 * t, players: [Object.assign({ pos: t => [46 + 5 * t, 40 - 2 * t] }, RED)] }, 0, 3, 25, 10, 1.7);
test('jogador que passa por dentro de um companheiro igual: o cruzamento é apontado para conferir', () => {
  const mk = y => { const s = Scene.make({ players: [Object.assign({ pos: t => [46 + 5 * t, 36] }, RED), Object.assign({ pos: t => [56 - 4 * t, y] }, RED)] }), r = run(s, 2, 25, s.project(0, 46, 36)); return r.filter(x => x.p && x.p.doubt).map(x => x.t); };
  const a = mk(36.2), far = mk(46); assert.ok(a.length && a[0] > 0.7 && a[a.length - 1] < 1.6, 'aviso em ' + a); assert.deepEqual(far, []);
});
test('jogador que sai da imagem é dado como perdido, sem grudar em outra coisa', () => {
  const s = Scene.make({ players: [Object.assign({ pos: t => [66 + 9 * t, 40] }, RED), ...others] }), P = s.players[0], r = run(s, 5, 25, s.project(0, ...P.pos(0))), last = r[r.length - 1];
  let out = 0; while (s.project(out, ...P.pos(out))[0] < 1) out += 0.04; console.log('# saiu em', out.toFixed(2), 's; perdido em', last.t.toFixed(2)); assert.ok(last.p.lost); assert.ok(last.t < out + 0.9 && last.t > out - 0.4);
});
test('clique no gramado vazio: avisa que não há jogador ali', () => {
  const s = Scene.make({ players: others }), img = s.frame(0), p = s.project(0, 55, 50); assert.equal(new K.Player(img, p[0], p[1]).ok, false);
  for (const [x, y] of [[52.5, 45], [52.5, 34], [58, 41.3], [52.5, 60]]) assert.equal(new K.Player(img, ...s.project(0, x, y)).ok, false, 'linha do campo em ' + x + ',' + y);
});
test('medida do jogador: altura achada na imagem perto da real', () => {
  const s = Scene.make({ players: others }), img = s.frame(0), a = s.project(0, 46, 44), b = s.project(0, 46, 44, 1.82), real = (a[1] - b[1]) * s.h; for (const z of [0, 0.9, 1.7]) { const c = s.project(0, 46, 44, z), l = K.locate(img, c[0] * s.w, c[1] * s.h); near(l.h, real, real * 0.2); near(l.x, a[0] * s.w, 2.5); near(l.y, a[1] * s.h, 2.5); }
  const up = s.project(0, 46, 44, 2.6); assert.equal(K.locate(img, up[0] * s.w, up[1] * s.h), null); near(K.locate(img, up[0] * s.w, up[1] * s.h, true).y, a[1] * s.h, 2.5);
});

test('arrastar: corrige o ponto naquele quadro; ponto preso ao gramado muda em todos', () => {
  const H = [1, 0, 0.1, 0, 1, 0, 0, 0, 1], d = { tool: 'link', t: 0, pts: [[0.1, 0.5], [0.5, 0.5]], trk: { 0: [[0, 0.1, 0.5, 1, 1], [1, 0.2, 0.5, 0, 1]] }, cam: [[0, ...K.ID], [1, ...H]] };
  const a = K.drag(JSON.parse(JSON.stringify(d)), d, 1, 0.05, 0.1); const e = K.at(a, 1).pts; near(e[0][0], 0.25, 1e-6); near(e[0][1], 0.6, 1e-6); near(e[1][0], 0.65, 1e-6); near(e[1][1], 0.6, 1e-6); near(K.at(a, 0).pts[0][0], 0.1, 1e-6); near(K.at(a, 0).pts[1][0], 0.55, 1e-6);
  const b = K.drag(JSON.parse(JSON.stringify(d)), d, 1, 0.05, 0, 1); near(K.at(b, 1).pts[0][0], 0.2, 1e-6); near(K.at(b, 1).pts[1][0], 0.65, 1e-6);
  const c = { tool: 'circle', t: 2, pts: [[0.3, 0.5], [0.4, 0.5]], trk: { 0: [[0, 0.3, 0.5, 1, 1]] } }, m = K.drag(JSON.parse(JSON.stringify(c)), c, 4, 0.2, 0); near(K.at(m, 4).pts[0][0], 0.5, 1e-6); near(K.at(m, 3).pts[0][0], 0.4, 1e-6); near(K.at(m, 3).pts[1][0], 0.5, 1e-6);
  const z = { tool: 'circle', t: 0, pts: [[0.9, 0.5], [0.95, 0.5]] }; assert.ok(K.drag(JSON.parse(JSON.stringify(z)), z, 0, 0.5, 0).pts.every(p => p[0] <= 1));
});
test('com calibração: metros pelos pés, anel no chão e retângulo alinhado ao campo', () => {
  const s = Scene.make({ pan: t => 4 * t }), keys = [0, 0.5, 1, 1.5, 2].map(t => { const H = K.normH(K.mul([1 / s.w, 0, 0, 0, 1 / s.h, 0, 0, 0, 1], s.homo(t))); return [t, ...H]; }), cals = K.cleanCals([{ id: 'c', t: 10, asp: s.w / s.h, keys }]);
  const pos = t => [46 + 6 * t, 40], body = t => s.project(t, ...pos(t), 0.9), feet = t => s.project(t, ...pos(t)), o = [body(0)[0] - feet(0)[0], body(0)[1] - feet(0)[1]];
  const d = K.measureDrawing({ tool: 'circle', t: 10, meas: true, pts: [body(0), [body(0)[0] + 0.03, body(0)[1]]], off: { 0: o }, trk: { 0: [0, 0.5, 1, 1.5, 2].map(t => [t, ...body(t), 0, 1]) } }, cals);
  near(d.trk[0][0][5], 46, 0.2); near(d.trk[0][0][6], 40, 0.2); near(K.at(d, 11).kmh, 21.6, 1); assert.ok(d.ring[0] > 0.15 && d.ring[0] < 0.6, 'achatamento ' + d.ring[0]);
  const r = K.measureDrawing({ tool: 'rect', mov: 'campo', t: 10, pts: [s.project(0, 45, 20), s.project(0, 60, 40)], cam: [[0, ...K.ID]] }, cals); const q = s.project(0, 60, 20); near(r.quad[1][0], q[0], 0.002); near(r.quad[1][1], q[1], 0.002); assert.equal(K.at(r, 10).pts.length, 4);
  assert.equal(K.measureDrawing({ tool: 'line', t: 50, pts: [[0, 0], [1, 1]] }, cals).fld, undefined, 'fora do trecho calibrado não mede');
});
test('enxugar as matrizes da câmera mantém o movimento', () => {
  const k = []; for (let i = 0; i <= 100; i++) { const t = i / 25; k.push([t, 1, 0, 0.1 * t + 0.02 * Math.sin(t * 3), 0, 1, 0, 0, 0, 1]); } const m = K.thinMat(k, 0.0006); assert.ok(m.length < 60 && m.length > 5, String(m.length)); assert.equal(m[m.length - 1], k[100]);
  for (const q of k) { const a = K.apply(K.matAt(m, q[0]), 0.5, 0.5); assert.ok(Math.abs(a[0] - 0.5 - q[3]) < 0.0007); }
});

test('atrás do jogador: vindo de arquivo, só liga ou desliga; desenho antigo continua sem', () => {
  const d = o => K.cleanDrawing(Object.assign({ tool: 'line', pts: [[0, 0], [1, 1]] }, o));
  assert.equal(d({ behind: '<x>' }).behind, true); assert.ok(!('behind' in d({ behind: 0 }))); assert.ok(!('behind' in d({})));
});
test('2º monitor: a janela carrega o recorte do jogador antes dos desenhos', () => {
  const h = require('fs').readFileSync(require('path').join(__dirname, '../app/player.html'), 'utf8'); assert.ok(h.indexOf('js/core/keying.js') > 0 && h.indexOf('js/core/keying.js') < h.indexOf('js/ui/draw.js')); assert.match(h, /<video[^>]*crossorigin="anonymous"/);
});
