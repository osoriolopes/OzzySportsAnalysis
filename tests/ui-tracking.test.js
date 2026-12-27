// Telas: tracking. O programa de verdade segue jogadores num vídeo H.264 de partida simulada (posição certa conhecida em cada quadro).
const path = require('path');
const { ui, assert } = require('./helpers/ui.js')({});
const { scene, pos, px, open, seek, set, draw, idle, at, T, up } = require('./helpers/partida.js');

ui('seguir jogador: o círculo acompanha quem corre, com a câmera girando e um cruzamento no caminho', async pg => {
  await open(pg); await seek(pg, 0.42); await set(pg, 'mov', 'auto'); await set(pg, 'dur', 3.4); const p = pos(0, 0.4); await draw(pg, 'circle', p, up(p, 0.03)); await idle(pg);
  assert.equal(await pg.eval(() => Ozzy.tracking.lastMode), 'fast'); const d = await pg.eval(() => { const d = Ozzy.store.project.drawings[0]; return { mov: d.mov, lost: d.lost, n: d.trk[0].length, bytes: JSON.stringify(d).length }; }); assert.equal(d.mov, 'auto'); assert.equal(d.lost, undefined);
  let worst = 0; for (let n = 10; n <= 94; n += 3) { const e = px((await at(pg, 0, T(n))).pts[0], pos(0, T(n))); worst = Math.max(worst, e); } console.log('# erro máximo', worst.toFixed(1), 'px em 960;', d.n, 'marcações;', d.bytes, 'bytes'); assert.ok(worst < 7, worst + ' px');
  // o que está pintado na tela também fica no jogador, durante a reprodução
  const seen = await pg.eval(async () => { const W = Ozzy.workspace, P = W.player, out = []; P.seek(0.5); P.play(); await new Promise(r => { const iv = setInterval(() => { out.push([W.layer.frameTime(), P.time()]); if (P.time() > 2.5) { clearInterval(iv); P.pause(); r(); } }, 30); }); return out; }); assert.ok(seen.length > 20 && seen.every(x => Math.abs(x[0] - x[1]) < 0.1));
  await pg.eval(() => { Ozzy.workspace.undo(); }); assert.equal(await pg.eval(() => Ozzy.store.project.drawings[0].trk), undefined, 'desfazer tira só o movimento'); await pg.eval(() => { Ozzy.workspace.redo(); }); assert.ok(await pg.eval(() => !!Ozzy.store.project.drawings[0].trk));
});
ui('ligação: cada ponta segue o seu jogador; ponto no gramado fica no gramado', async pg => {
  await open(pg); await seek(pg, 0.02); await set(pg, 'dur', 3); await pg.eval(pts => { const L = Ozzy.workspace.layer; L.mov = 'auto'; const d = L.base('link', pts); L.add(d); }, [pos(0, 0), pos(2, 0, 0.9), scene.project(0, 50, 44)]); await idle(pg);
  for (const t of [T(25), T(50), T(74)]) { const o = (await at(pg, 0, t)).pts; assert.ok(px(o[0], pos(0, t)) < 8, 'vermelho ' + px(o[0], pos(0, t))); assert.ok(px(o[1], pos(2, t, 0.9)) < 8, 'branco ' + px(o[1], pos(2, t, 0.9))); assert.ok(px(o[2], scene.project(t, 50, 44)) < 3, 'gramado ' + px(o[2], scene.project(t, 50, 44))); }
});
ui('preso ao gramado: a área fica no lugar enquanto a câmera gira e some no corte de câmera', async pg => {
  await open(pg); await seek(pg, 1.02); await set(pg, 'dur', 5); const C = [[48, 30], [58, 30], [58, 42], [48, 42]]; await pg.eval(pts => { const L = Ozzy.workspace.layer; L.mov = 'campo'; L.add(L.base('area', pts)); }, C.map(c => scene.project(1, ...c))); await idle(pg);
  for (const t of [T(50), T(80), T(108)]) (await at(pg, 0, t)).pts.forEach((p, i) => assert.ok(px(p, scene.project(t, ...C[i])) < 3, t + ' s: ' + px(p, scene.project(t, ...C[i]))));
  const d = await pg.eval(() => { const d = Ozzy.store.project.drawings[0]; return { lost: d.t + d.lost, why: d.why, a: Ozzy.draw.isVisible(d, 4.3), b: Ozzy.draw.isVisible(d, 4.6) }; }); assert.ok(Math.abs(d.lost - 4.36) < 0.05, 'corte em ' + d.lost); assert.deepEqual([d.why, d.a, d.b], ['corte', true, false]);
});
ui('à mão: arrastar em cada momento cria o caminho; "Seguir daqui" corrige o resto', async pg => {
  await open(pg); await seek(pg, 0.02); await set(pg, 'dur', 4); await set(pg, 'mov', 'mao'); const a = pos(0, 0); await draw(pg, 'circle', a, up(a, 0.03));
  for (const t of [T(25), T(50)]) { await seek(pg, t + 0.02); const c = (await at(pg, 0, t)).pts[0]; await draw(pg, 'select', c, up(c, 0.01), pos(0, t)); assert.ok(px((await at(pg, 0, t)).pts[0], pos(0, t)) < 2); }
  const mid = (await at(pg, 0, T(37))).pts[0]; assert.ok(px(mid, pos(0, T(37))) < 12, 'no meio: ' + px(mid, pos(0, T(37)))); assert.ok(px((await at(pg, 0, 0)).pts[0], a) < 1.5);
  await pg.click('.stage-wrap [data-re]'); await pg.wait(() => Ozzy.store.project.drawings[0].mov === 'auto', 20000); await idle(pg); for (const t of [T(60), T(75), T(95)]) assert.ok(px((await at(pg, 0, t)).pts[0], pos(0, t)) < 8, t + ': ' + px((await at(pg, 0, t)).pts[0], pos(0, t)));
  assert.ok(px((await at(pg, 0, T(25))).pts[0], pos(0, T(25))) < 3, 'o que veio antes fica');
});
ui('calibrar campo: quatro pontos dão metros, km/h e anel no chão', async pg => {
  await open(pg); await seek(pg, 1.02); await pg.click('.stage-wrap [data-cal]'); await pg.wait(() => !!document.querySelector('.calib'));
  for (const [x, y] of [[52.5, 24.85], [52.5, 43.15], [43.35, 34], [61.65, 34]]) {
    await pg.eval((x, y) => { const G = Ozzy.track.geometry('futebol'), i = G.points.findIndex(p => p.x === x && p.y === y); document.querySelector('.calmap [data-p="' + i + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); }, x, y);
    const p = scene.project(1, x, y), r = await pg.eval(() => { const b = document.querySelector('.calv canvas').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }); await pg.drag([r[0] + p[0] * r[2], r[1] + p[1] * r[3]]);
  }
  if (process.env.OZZY_SHOTS) await pg.shot(path.join(process.env.OZZY_SHOTS, 'calibrar.png'));
  await pg.dialog('Salvar calibração'); await pg.wait(() => Ozzy.store.project.fieldCal, 20000); await idle(pg);
  for (const t of [T(5), T(60), T(100)]) { const m = await pg.eval((t, p) => { const f = Ozzy.track.fieldAt(Ozzy.store.project.fieldCal, t, 0); return f && Ozzy.track.toMeters(f.H, p[0], p[1]); }, t, scene.project(t, 50, 30)); assert.ok(m && Math.hypot(m[0] - 50, m[1] - 30) < 0.6, t + ' s: ' + m); }
  assert.equal(await pg.eval(() => Ozzy.track.fieldAt(Ozzy.store.project.fieldCal, 4.8, 0)), null, 'depois do corte de câmera não vale');
  await set(pg, 'dur', 2.4); await set(pg, 'meas', true); await set(pg, 'mov', 'auto'); const p = pos(0, 1); await draw(pg, 'circle', p, up(p, 0.03)); await idle(pg);
  const o = await at(pg, 0, 2.2), V = Math.hypot(5, 2 * Math.cos(2.2)) * 3.6; console.log('# velocidade', o.kmh.toFixed(1), 'km/h; certa', V.toFixed(1)); assert.ok(Math.abs(o.kmh - V) < 2.5); assert.ok(await pg.eval(() => Ozzy.store.project.drawings[0].ring[0] > 0.1));
  await set(pg, 'mov', ''); await draw(pg, 'ruler', scene.project(1, 45, 34), scene.project(1, 57, 34)); assert.ok(!await pg.eval(() => !!document.querySelector('.modal-back')), 'com o campo calibrado não pede o rótulo'); const m = (await at(pg, 1, 1)).m; assert.ok(Math.abs(Math.hypot(m[0][0] - m[1][0], m[0][1] - m[1][1]) - 12) < 0.4, 'régua ' + JSON.stringify(m));
  if (process.env.OZZY_SHOTS) { await pg.eval(() => { Ozzy.workspace.layer.setTool('select'); }); await seek(pg, 1.3); await pg.shot(path.join(process.env.OZZY_SHOTS, 'medidas.png')); }
  await pg.eval(async () => { await Ozzy.store.saveProject(); const p = await Ozzy.store.loadProject(Ozzy.store.project.id); window.__n = [p.fieldCal.length, !!p.drawings[0].trk]; }); assert.deepEqual(await pg.eval(() => __n), [1, true]);
});
ui('vídeo que o modo rápido não lê: segue pelo tocador; cancelar não muda o desenho', async pg => {
  await open(pg); await pg.eval(() => { Ozzy.fastExport.Source.open = async () => { throw new Error('teste'); }; }); await seek(pg, 0.42); await set(pg, 'mov', 'auto'); await set(pg, 'dur', 1.2); const p = pos(0, 0.4); await draw(pg, 'circle', p, up(p, 0.03)); await idle(pg);
  assert.equal(await pg.eval(() => Ozzy.tracking.lastMode), 'slow'); for (const t of [T(20), T(38)]) assert.ok(px((await at(pg, 0, t)).pts[0], pos(0, t)) < 8);
  await set(pg, 'dur', 4); await draw(pg, 'circle', p, up(p, 0.03)); await pg.click('.trkprog button'); await idle(pg); assert.equal(await pg.eval(() => { const d = Ozzy.store.project.drawings; return d.length + ':' + !!d[1].trk; }), '2:false');
});
ui('exportação: o desenho sai em cima do jogador no arquivo', async pg => {
  await open(pg); await seek(pg, 0.42); await set(pg, 'mov', 'auto'); await set(pg, 'dur', 3.4); const p = pos(0, 0.4); await pg.eval(() => { Ozzy.workspace.layer.color = '#ff00ff'; }); await draw(pg, 'circle', p, up(p, 0.03)); await idle(pg);
  const found = await pg.eval(async times => {
    const B = Ozzy.bridge; let blob = null; B.saveFile = async (n, b) => { blob = b; return n; }; B.keepAwake = async () => { }; const d = JSON.parse(JSON.stringify(Ozzy.store.project.drawings));
    await Ozzy.exporter.render([{ type: 'clip', path: __url, start: 0.4, end: 3.6, drawings: d, label: '' }], { q: 'baixa', audio: false, draw: true, cap: false }, 'x.mp4', '', { cancelled: false, preview: document.createElement('canvas'), set() { }, close() { } }, 1, 1);
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob); await new Promise(r => { v.onloadeddata = r; }); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d', { willReadFrequently: true }), out = [];
    for (const t of times) { const s = new Promise(r => { v.onseeked = r; }); v.currentTime = t - 0.4 + 0.01; await s; await new Promise(r => setTimeout(r, 80)); x.drawImage(v, 0, 0); const q = x.getImageData(0, 0, c.width, c.height).data; let a = 0, b = 0, n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] > 170 && q[i + 2] > 170 && q[i + 1] < 90) { a += i / 4 % c.width; b += Math.floor(i / 4 / c.width); n++; } out.push(n > 20 ? [a / n / c.width, b / n / c.height] : null); } return { out, modo: Ozzy.exporter.lastMode };
  }, [1.2, 2.4, 3.2]);
  assert.equal(found.modo, 'rapido'); [1.2, 2.4, 3.2].forEach((t, k) => { assert.ok(found.out[k], 'sem desenho em ' + t); assert.ok(px(found.out[k], pos(0, t)) < 14, t + ' s: ' + px(found.out[k], pos(0, t)) + ' px'); });
});
ui('segundo ângulo com outro início e playlist: o desenho continua em cima do jogador', async pg => {
  await open(pg); await pg.eval(async () => { Ozzy.store.project.videos.push({ id: 'v2', path: __url + '#2', name: 'Câmera 2', offset: 0.4, fps: 25 }); await Ozzy.workspace.loadProject(); }); await pg.wait(() => Ozzy.workspace.player.angles.length === 2 && Ozzy.workspace.player.angles.every(a => a.video.readyState >= 2) && Ozzy.workspace.player.duration() > 5);
  await pg.eval(() => { Ozzy.workspace.player.setAngle(1); const L = Ozzy.workspace.layer; L.color = '#ff00ff'; }); await seek(pg, 0.42); await set(pg, 'mov', 'auto'); await set(pg, 'dur', 2.5); const p = pos(0, 0.8); await draw(pg, 'circle', p, up(p, 0.03)); await idle(pg);
  assert.equal(await pg.eval(() => Ozzy.store.project.drawings[0].angle), 1); for (const t of [T(25), T(60)]) assert.ok(px((await at(pg, 0, t)).pts[0], pos(0, t + 0.4)) < 7, 'ângulo 2: ' + px((await at(pg, 0, t)).pts[0], pos(0, t + 0.4)));
  // o mesmo rastreio no ângulo principal, visto pela playlist
  const seen = await pg.eval(async () => {
    const S = Ozzy.store, p = S.project; p.videos.length = 1; p.drawings[0].angle = 0; p.drawings[0].t += 0.4; const i = Ozzy.model.newInstance({ timeline: p.activeTimeline, code: 'Gol', start: 0.5, end: 3.5 }); p.instances.push(i); S.dirty = true; await S.saveProject();
    S.lib.playlists.unshift({ id: 'pl', name: 'P', items: Ozzy.player.clipsFrom(p.instances).map((c, k) => Object.assign({ id: 'it' + k, type: 'clip', drawings: [] }, c)) }); await Ozzy.ui.go('playlists'); document.querySelector('.pll .listitem').click(); document.querySelector('.pl-items .pli').click();
    const box = document.querySelector('.pl-player'), w = ms => new Promise(r => setTimeout(r, ms)); let v; for (let k = 0; k < 100 && !((v = box.querySelector('video')) && v.readyState >= 2 && v.currentTime > 0.6); k++) await w(50); v.pause(); await w(300);
    let ft = null; const pl = Ozzy.playlists._ctx().player; pl.pause(); pl.seek(2.02); await w(600); ft = pl.time(); const c = box.querySelector('canvas.draw'), q = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let a = 0, b = 0, n = 0; for (let i = 0; i < q.length; i += 4) if (q[i + 3] > 200 && q[i] > 200 && q[i + 2] > 200 && q[i + 1] < 60) { a += i / 4 % c.width; b += Math.floor(i / 4 / c.width); n++; } return { ft, n, x: a / n / c.width, y: b / n / c.height };
  });
  assert.ok(seen.n > 20, 'desenho não apareceu na playlist ' + JSON.stringify(seen)); assert.ok(px([seen.x, seen.y], pos(0, 2)) < 10, 'playlist: ' + px([seen.x, seen.y], pos(0, 2)));
});
