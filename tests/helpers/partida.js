// Partida simulada em vídeo H.264, com a posição certa de tudo conhecida em cada quadro: usada nos testes de tracking e de desenho atrás do jogador.
const fs = require('fs'), path = require('path');
const Scene = require('./scene.js'), SRC = fs.readFileSync(path.join(__dirname, 'scene.js'), 'utf8');

/** câmera girando; vermelho corre e cruza com o azul; a câmera corta para outro plano em 4,4 s */
const SPEC = `({ w: 960, h: 540, pan: t => t < 4.4 ? -4 + 3 * t : 26, f: t => t < 4.4 ? 1.1 : 2.6, players: [
  Object.assign({ pos: t => [44 + 5 * t, 38 + 2 * Math.sin(t)] }, Scene.RED), Object.assign({ pos: t => [60 - 3 * t, 40] }, Scene.BLUE), Object.assign({ pos: t => [48 + t, 26] }, Scene.WHITE), Object.assign({ pos: t => [58, 28 + t] }, Scene.RED)] })`;
const scene = Scene.make(new Function('Scene', 'return ' + SPEC)(Scene)), pos = (i, t, z) => scene.project(t, ...scene.players[i].pos(t), z || 0), px = (a, b) => Math.hypot((a[0] - b[0]) * 960, (a[1] - b[1]) * 540);
let file = null; // o vídeo é feito uma vez, na primeira página
async function open(pg) {
  const make = async ready => {
    let b;
    if (ready) b = Uint8Array.from(atob(ready), c => c.charCodeAt(0));
    else {
      const s = __SCENE__;
      const parts = [], w = Ozzy.mp4.createMp4Writer(async (d, at) => { if (at != null) { let o = 0; for (const p of parts) { if (at >= o && at < o + p.length) { p.set(d, at - o); return; } o += p.length; } } else parts.push(new Uint8Array(d)); }), tr = w.addVideo({ width: s.w, height: s.h }); let chain = Promise.resolve();
      const enc = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength), t = c.timestamp / 1e6, k = c.type === 'key'; c.copyTo(d); if (m && m.decoderConfig && !tr.avcC) tr.avcC = new Uint8Array(m.decoderConfig.description.slice(0)); chain = chain.then(() => tr.add(d, t, 1 / 25, k)); }, error: e => { throw e; } });
      enc.configure({ codec: 'avc1.4d0028', width: s.w, height: s.h, bitrate: 4e6, framerate: 25, avc: { format: 'avc' } }); await w.start(); const c = new OffscreenCanvas(s.w, s.h), x = c.getContext('2d');
      for (let i = 0; i < 130; i++) { x.putImageData(new ImageData(s.frame(i / 25).data, s.w, s.h), 0, 0); const f = new VideoFrame(c, { timestamp: i * 40000, duration: 40000 }); enc.encode(f, { keyFrame: i % 50 === 0 }); f.close(); while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2)); }
      await enc.flush(); await chain; await w.finish(); b = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
    }
    window.__url = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t);
  };
  // o texto da partida simulada entra na própria função: a política de segurança do programa não deixa a página avaliar texto
  file = await pg.eval(String(make).replace('__SCENE__', () => '(() => { const module = { exports: {} }; ' + SRC + '; const Scene = module.exports; return Scene.make(' + SPEC + '); })()'), file);
  if (process.env.OZZY_SHOTS) fs.writeFileSync(path.join(process.env.OZZY_SHOTS, 'partida.mp4'), Buffer.from(file, 'base64'));
  await pg.match({});
  await pg.eval(async () => { const S = Ozzy.store; S.project.noVideo = false; S.project.videos = [{ id: 'v', path: __url, name: 'Câmera 1', offset: 0, fps: 25 }]; await Ozzy.workspace.loadProject(); });
  await pg.wait(() => Ozzy.workspace.player.duration() > 5 && Ozzy.workspace.player.master.readyState >= 2); await pg.eval(() => { Ozzy.workspace.toggleDraw(true); });
}
const seek = async (pg, t) => { await pg.eval(async t => { const P = Ozzy.workspace.player, v = P.master; const s = new Promise(r => { v.onseeked = r; }); P.seek(t); await s; }, t); await pg.wait(t => Math.abs(Ozzy.workspace.layer.frameTime() - t) < 0.041, 3000, t); };
const set = (pg, name, value) => pg.eval((n, v) => { const e = document.querySelector('.stage-wrap .drawprops [name=' + n + ']'); if (typeof v === 'boolean') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, name, value);
/** arrasta de a até b (0–1 do quadro) com o mouse, na camada de desenho */
const draw = async (pg, tool, ...pts) => { if (tool) await pg.eval(t => { Ozzy.workspace.layer.setTool(t); }, tool); const r = await pg.eval(() => { const b = Ozzy.workspace.layer.canvas.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }); await pg.drag(...pts.map(p => [r[0] + p[0] * r[2], r[1] + p[1] * r[3]])); };
const idle = pg => pg.wait(() => !Ozzy.tracking.busy() && !document.querySelector('.trkprog'), 30000);
/** pontos do desenho k como aparecem no quadro mostrado em t */
const at = (pg, k, t) => pg.eval((k, t) => { const o = Ozzy.track.at(Ozzy.store.project.drawings[k], t); return { pts: o.pts, m: o.m, kmh: o.kmh }; }, k, t);
const T = n => n / 25, up = (p, d) => [p[0] + d, p[1]];
module.exports = { SPEC, scene, pos, px, open, seek, set, draw, idle, at, T, up };
