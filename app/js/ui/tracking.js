/* Tracking: faz os desenhos seguirem o jogador ou o gramado, e calibra o campo para medir em metros.
 * As contas ficam em core/track.js; aqui ficam a leitura dos quadros do vídeo, os controles e as janelas. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, B = Ozzy.bridge, K = Ozzy.track, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  const MAX = 30, LOOK = 1280; // trecho máximo (s) e largura da imagem analisada
  const clock = t => U.fmtTime(Math.max(0, t));

  /* ---------- quadros do vídeo, em ordem ---------- */
  const breathe = (() => { const c = new MessageChannel(), q = []; c.port1.onmessage = () => q.shift()(); return () => new Promise(r => { q.push(r); c.port2.postMessage(0); }); })(); // deixa a tela respirar (setTimeout atrasa com a janela escondida)
  const limit = (p, ms, why) => { let t; return Promise.race([p, new Promise((ok, no) => { t = setTimeout(() => no(new Error(why)), ms); })]).finally(() => clearTimeout(t)); };
  function grabber() {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    return (src, w, hh) => { const k = Math.min(1, LOOK / w), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(hh * k)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } x.drawImage(src, 0, 0, W, H); return { w: W, h: H, data: x.getImageData(0, 0, W, H).data }; };
  }
  /** direto do arquivo MP4: rápido e com o tempo exato de cada quadro */
  async function openFast(path, t0, t1) {
    if (!window.VideoDecoder || !Ozzy.fastExport) throw new Error('sem decodificador');
    const src = await Ozzy.fastExport.Source.open(path, false), v = src.v, durs = Array.from({ length: Math.min(60, v.count) }, (_, i) => v.dur[i]).sort((a, b) => a - b), grab = grabber(), fr = src.frames(t0, t1 + 0.2);
    return { fps: 1 / (durs[durs.length >> 1] || 1 / 30), next: async t => { const f = await limit(fr.frameAt(t), 15000, 'o decodificador parou de responder'); return f ? { t: f.timestamp / 1e6, img: grab(f, f.displayWidth, f.displayHeight) } : null; }, close() { fr.close(); src.close(); } };
  }
  /** pelo tocador de vídeo, avançando quadro a quadro: serve para qualquer formato que o programa abre */
  async function openSlow(path, fps) {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = B.fileUrl(path); const grab = grabber();
    await limit(new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('não foi possível ler o vídeo')); }), 15000, 'o vídeo demorou demais para abrir');
    return { fps, next: async t => {
      if (isFinite(v.duration) && t > v.duration - 0.01) return null; let shown = null; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback((n, m) => { shown = m.mediaTime; });
      await limit(new Promise(ok => { v.onseeked = ok; v.currentTime = t; }), 15000, 'o vídeo parou de responder'); for (let k = 0; k < 4 && shown == null; k++) await new Promise(r => setTimeout(r, 8));
      return { t: shown != null && Math.abs(shown - t) < 0.1 ? shown : t, img: grab(v, v.videoWidth, v.videoHeight) };
    }, close() { v.removeAttribute('src'); v.load(); } };
  }
  /** passa os quadros de t0 a t1 (tempo do arquivo) por visit({t, img}); visit devolve false para parar. make() recomeça do zero se o modo rápido falhar */
  async function scan(path, fps, t0, t1, job, make) {
    for (const mode of ['fast', 'slow']) {
      let r = null; const visit = make();
      try {
        r = mode === 'fast' ? await openFast(path, t0, t1) : await openSlow(path, fps);
        const step = (r.fps > 40 ? 2 : 1) / r.fps; let last = -1, beat = performance.now(); // 50/60 quadros por segundo: um sim, um não
        for (let t = t0; t <= t1 + 0.001; ) {
          if (job.cancelled) return false; const f = await r.next(t); if (!f) break;
          if (f.t > last + 1e-4) { last = f.t; if (visit(f) === false) break; }
          job.set((t - t0) / Math.max(0.1, t1 - t0)); t = Math.max(t + step * 0.5, f.t + step + 0.001);
          if (performance.now() - beat > 24) { await breathe(); beat = performance.now(); }
        }
        api.lastMode = mode; return true;
      } catch (e) { if (mode === 'slow') throw e; console.info('Tracking pelo tocador de vídeo: ' + e.message); } finally { if (r) r.close(); }
    }
  }

  /** aviso com progresso e botão de cancelar, sobre o vídeo */
  function progress(host, text) {
    const el = h('<div class="trkprog" role="status"><span></span><div class="progress"><i></i></div><button class="btn sm">Cancelar</button></div>'); $('span', el).textContent = text; host.appendChild(el);
    const j = { cancelled: false, set(p) { $('i', el).style.width = Math.round(U.clamp(p, 0, 1) * 100) + '%'; }, done() { el.remove(); } }; $('button', el).onclick = () => { j.cancelled = true; }; return j;
  }
  let chain = Promise.resolve(), busy = 0;
  const queue = fn => { busy++; const p = chain.then(fn).catch(e => { console.warn(e); UI.toast('Não foi possível seguir: ' + e.message, 'err'); return false; }).finally(() => { busy--; }); chain = p; return p; };

  /* ---------- seguir ---------- */
  const mine = (layer, d) => layer.temp.includes(d) || !layer.o.owns || layer.o.owns(d);
  const current = (layer, id) => layer.list().concat(layer.temp).find(d => d.id === id);
  function sourceOf(layer, d) { const a = d.angle || 0, s = layer.p.sources[a]; return s && s.path && !layer.p.isLive() ? { path: s.path, off: a ? s.offset || 0 : 0, fps: layer.p.fpsOf(a) } : null; }
  const endOf = (layer, d) => d.dur == null || d.dur > 0 ? d.t + (d.dur == null ? 4 : d.dur) : d.until != null ? d.until : layer.p.duration();
  /** grava a mudança no desenho com um passo de desfazer */
  function commit(layer, d, fn) { if (!layer.temp.includes(d)) { layer.endEdit(); layer.beginEdit(d); } fn(d); layer.changed(d); if (!layer.temp.includes(d) && layer.o.onUpdate) layer.o.onUpdate(d); layer.endEdit(); layer.draw(); if (layer.selected && layer.selected.id === d.id && layer.o.onSelect) layer.o.onSelect(d); }
  function still(d) { for (const k of ['trk', 'cam', 'mov', 'off', 'lost', 'why', 'quad', 'chk']) delete d[k]; }
  /** posição marcada à mão: cada ponto (ou o desenho inteiro) ganha o seu caminho; o que já foi seguido continua */
  function byHand(d) {
    const pts = K.perPoint(d) ? d.pts : [K.anchor(d)], trk = {}, cam = d.cam; pts.forEach((p, i) => { trk[i] = d.trk && d.trk[i] ? d.trk[i] : cam ? cam.map((c, n) => { const q = K.apply(c.slice(1), p[0], p[1]); return [c[0], K.r5(q[0]), K.r5(q[1]), n ? 0 : 1, 1]; }) : [[0, p[0], p[1], 1, 1]]; });
    const off = d.off; still(d); if (off) d.off = off; d.trk = trk; d.mov = 'mao';
  }

  /** segue o jogador (mode 'auto') ou o gramado ('campo'); from = instante, contado do início do desenho, a partir do qual refaz */
  function follow(layer, d0, o) {
    o = o || {}; const id = d0.id, mode = o.mode || d0.mov;
    if (!mine(layer, d0)) { UI.toast('Este desenho pertence à partida; mude o movimento dele na tela Análise', 'err'); return Promise.resolve(false); }
    if (mode === 'mao') { commit(layer, d0, byHand); return Promise.resolve(true); }
    if (!mode) { commit(layer, d0, still); return Promise.resolve(true); }
    if (!sourceOf(layer, d0)) { UI.toast('Para seguir o jogador é preciso um vídeo gravado neste ângulo', 'err'); return Promise.resolve(false); }
    return queue(async () => {
      const d = current(layer, id); if (!d) return false; const src = sourceOf(layer, d); if (!src) return false;
      let from = o.from || 0; const whole = !K.perPoint(d), n = whole ? 1 : d.pts.length, had = d.trk || {};
      if (mode !== d.mov || (mode === 'campo' && !d.cam) || (mode === 'auto' && !d.trk) || (!whole && mode === 'auto' && !d.cam && Object.keys(had).length < n)) from = 0;
      const end = Math.min(endOf(layer, d), d.t + MAX), start = d.t + from; if (end - start < 0.05) { UI.toast('O desenho termina aqui; aumente a duração para seguir por mais tempo', 'err'); return false; }
      const now = K.at(d, start), H0 = from ? K.matAt(d.cam || [[0, ...K.ID]], from) : K.ID;
      // corrigiu um ponto só: refaz só ele; os outros continuam como estavam
      const fixed = from ? Object.keys(had).filter(i => had[i].some(k => k[3] && Math.abs(k[0] - from) < 0.1)).map(Number) : [], redo = i => !from || !fixed.length || fixed.includes(i);
      const spot = i => { if (!whole) return now.pts[i]; const a = K.anchor(d); if (from && had[0]) { const p = K.pathAt(had[0], from); return [p.x, p.y]; } return K.apply(H0, a[0], a[1]); };
      const job = progress(layer.canvas.closest('.stagebox, .stage-wrap') || document.body, mode === 'campo' ? 'Prendendo ao gramado…' : 'Seguindo o jogador…'); let res = null;
      try {
        const ok = await scan(src.path, src.fps, start + src.off + 0.003, end + src.off, job, () => {
          const camera = new K.Camera(), r = res = { trk: {}, cam: [], off: {}, why: null, lost: null, last: from, chk: [] }; let list = null;
          return f => {
            const dt = K.r4(f.t - src.off - d.t), c = camera.next(f.img);
            if (c.cut) { r.why = 'corte'; r.lost = r.last; return false; }
            if (!list) {
              list = []; if (mode === 'auto') for (let i = 0; i < n; i++) {
                if (!redo(i)) continue; const p = spot(i), pl = new K.Player(f.img, p[0], p[1], ['text', 'tag', 'image'].includes(d.tool)), s0 = whole && now.k || (from && had[i] ? K.pathAt(had[i], from).s : 1);
                if (pl.ok) { if (pl.crowded) r.chk.push(dt); const v = pl.offset(f.img); r.off[i] = [K.r5(v[0] / s0), K.r5(v[1] / s0)]; } else if (!(from && had[i])) continue; // aqui não há jogador: o ponto fica no gramado
                list.push({ i, pl: pl.ok ? pl : null, p, s0, seen: dt, keys: [[dt, K.r5(p[0]), K.r5(p[1]), 1, K.r4(s0)]] });
              }
            } else for (const q of list) {
              if (!q.pl) { const g = K.apply(c.H, q.p[0], q.p[1]); q.keys.push([dt, g[0], g[1], 0, K.r4(q.s0 * K.scaleAt(c.H, q.p[0], q.p[1]))]); q.seen = dt; continue; }
              const g = q.pl.next(f.img, c.step, (dt - r.last) * 25); q.keys.push([dt, g.x, g.y, 0, K.r4(q.s0 * g.s)]); if (g.ok) q.seen = dt; if (g.doubt) { if (!(dt - q.mixed < 0.5)) r.chk.push(dt); q.mixed = dt; }
              if (g.lost) { r.why = 'jogador'; r.lost = q.seen; }
            }
            r.list = list; r.cam.push([dt, ...K.normH(K.mul(c.H, H0))]); r.last = dt; return r.why ? false : undefined;
          };
        });
        if (!ok || !res || !res.cam.length) return false;
      } finally { job.done(); }
      const t = current(layer, id); if (!t) return false; // apagado ou desfeito enquanto o vídeo era lido
      const stop = res.lost != null ? res.lost : res.last, ground = mode === 'campo' || !res.list.length, tidy = l => K.thin(K.smooth(l.filter(k => k[0] <= stop + 1e-6)), 0.0005).map(k => [k[0], K.r5(k[1]), K.r5(k[2]), k[3], k[4]]);
      commit(layer, t, x => {
        const chk = (from ? x.chk || [] : []).filter(k => k < from - 0.005 || (fixed.length && fixed.length < Object.keys(had).length)).concat(ground ? [] : res.chk.filter(k => k <= stop)).sort((p, q) => p - q), keep = from ? x.trk || {} : {}, off = from ? x.off || {} : {}, oldCam = from ? (x.cam || []).filter(k => k[0] < from - 0.005) : []; still(x);
        x.mov = ground ? 'campo' : 'auto'; if (chk.length) x.chk = chk;
        if (!ground) { x.trk = Object.assign({}, keep); x.off = Object.assign({}, off, res.off); for (const q of res.list) x.trk[q.i] = (keep[q.i] || []).filter(k => k[0] < from - 0.005).concat(tidy(q.keys)); }
        if (ground || Object.keys(x.trk).length < n) x.cam = oldCam.concat(K.thinMat(res.cam.filter(k => k[0] <= stop + 1e-6), 0.0005).map(k => [k[0], ...k.slice(1).map(K.sig)]));
        if (res.why) { x.lost = stop; x.why = res.why; } else if (endOf(layer, x) - x.t > MAX + 0.3 && stop > MAX - 0.5) { x.lost = stop; x.why = 'limite'; }
      });
      if (res.why === 'jogador') UI.toast('Perdi o jogador em ' + clock(t.t + stop) + '. Vá até lá, arraste o desenho até ele e clique em "Seguir daqui".', 'err');
      else if (res.why === 'corte') UI.toast('A câmera mudou em ' + clock(t.t + stop) + '; o desenho termina ali.');
      else if (mode === 'auto' && ground) UI.toast('Não encontrei um jogador nesse ponto; o desenho ficou preso ao gramado.', 'err');
      else if (t.chk) UI.toast('Desenho seguindo o jogador por ' + U.fmtNum(stop, 1) + ' s. Ele passou junto de alguém parecido em ' + clock(t.t + t.chk[0]) + (t.chk.length > 1 ? ' e em mais ' + (t.chk.length - 1) + (t.chk.length > 2 ? ' momentos' : ' momento') : '') + ': confira se o desenho continuou no jogador certo.');
      else UI.toast((ground ? 'Desenho preso ao gramado' : 'Desenho seguindo o jogador') + ' por ' + U.fmtNum(stop, 1) + ' s' + (t.why === 'limite' ? ' (o máximo por desenho)' : ''));
      return true;
    });
  }

  /* ---------- controles na barra do desenho ---------- */
  const propsHTML = '<label>Movimento <select class="input" name="mov" style="width:auto" title="Vale para o desenho selecionado; sem seleção, para os próximos desenhos">' +
    '<option value="">Parado</option><option value="auto">Seguir jogador (automático)</option><option value="mao">Seguir jogador (à mão)</option><option value="campo">Preso ao gramado</option></select></label>' +
    '<button class="btn sm" data-re title="Refaz o caminho a partir deste quadro. Antes, arraste o desenho até o jogador">Seguir daqui</button><button class="btn sm" data-lost></button><button class="btn sm" data-chk title="Vai até o momento em que o jogador passou junto de alguém parecido"></button>' +
    '<label class="chk"><input type="checkbox" name="meas"> Medidas</label><button class="btn sm" data-cal title="Marque pontos do campo para medir em metros e km/h">Calibrar campo</button><span class="movinfo muted"></span>';
  function bindProps(layer, props, host) {
    const mov = $('[name=mov]', props), meas = $('[name=meas]', props), re = $('[data-re]', props), lost = $('[data-lost]', props), chk = $('[data-chk]', props), cal = $('[data-cal]', props), info = $('.movinfo', props);
    const sel = () => layer.selected, covered = t => !!K.fieldAt(layer.o.cals ? layer.o.cals() : [], t, layer.p.active || 0);
    cal.classList.toggle('hidden', !layer.o.canCalibrate);
    mov.onchange = () => { const d = sel(); mov.blur(); if (!d) { layer.mov = mov.value; show(null); return; } follow(layer, d, { mode: mov.value }).then(() => show(sel())); };
    meas.onchange = () => {
      const d = sel(), on = meas.checked; if (!d) { layer.meas = on; if (on && !covered(layer.p.time())) hint(); return; }
      if (!mine(layer, d)) { meas.checked = !!d.meas; return UI.toast('Este desenho pertence à partida; mude na tela Análise', 'err'); }
      commit(layer, d, x => { if (on) x.meas = true; else delete x.meas; }); if (on && !covered(d.t)) hint();
    };
    const hint = () => UI.toast('As medidas em metros e km/h aparecem nos trechos com o campo calibrado' + (layer.o.canCalibrate ? ': use "Calibrar campo".' : ' (na tela Análise, "Calibrar campo").'));
    re.onclick = () => { const d = sel(); if (d) follow(layer, d, { mode: 'auto', from: Math.max(0, layer.frameTime() - d.t) }); };
    lost.onclick = () => { const d = sel(); if (d && d.lost != null) { layer.p.pause(); layer.p.seek(d.t + Math.max(0, d.lost - 0.02)); } };
    const nextChk = d => d.chk.find(k => d.t + k + 0.5 > layer.p.time() + 0.05) ?? d.chk[0]; // meio segundo depois do cruzamento já se vê quem o desenho seguiu
    chk.onclick = () => { const d = sel(); if (!d || !d.chk) return; layer.p.pause(); layer.p.seek(d.t + Math.min(nextChk(d) + 0.5, d.lost != null ? d.lost : Infinity, Math.max(0, endOf(layer, d) - d.t - 0.05))); show(d); };
    cal.onclick = () => calibrate(layer.p);
    function show(d) {
      mov.value = d ? d.mov || '' : layer.mov || ''; meas.checked = d ? !!d.meas : !!layer.meas; re.classList.toggle('hidden', !d || (d.mov !== 'auto' && d.mov !== 'mao'));
      lost.classList.toggle('hidden', !d || d.lost == null || d.why !== 'jogador'); if (d && d.lost != null) lost.textContent = 'Perdido em ' + clock(d.t + d.lost);
      chk.classList.toggle('hidden', !d || !d.chk); if (d && d.chk) chk.textContent = 'Conferir cruzamento em ' + clock(d.t + nextChk(d)) + (d.chk.length > 1 ? ' (' + d.chk.length + ')' : '');
      info.textContent = d && d.mov === 'mao' ? 'Avance o vídeo e arraste o desenho até o jogador (' + Math.max(...Object.values(d.trk || { 0: [] }).map(k => k.filter(q => q[3]).length)) + ' marcações)' : d && d.why === 'corte' ? 'Termina na troca de câmera' : d && d.why === 'limite' ? 'Segue por no máximo ' + MAX + ' s' : '';
    }
    show(null);
    return { show, durationChanged() { // duração maior: continua de onde o rastreio parou
      const d = sel(); if (!d || !['auto', 'campo'].includes(d.mov) || d.why === 'jogador' || d.why === 'corte' || !mine(layer, d)) return;
      const ks = d.cam ? [d.cam] : Object.values(d.trk || {}), last = Math.min(...ks.map(k => k[k.length - 1][0])); if (Math.min(endOf(layer, d), d.t + MAX) - d.t > last + 0.15) follow(layer, d, { mode: d.mov, from: last }); } };
  }

  /* ---------- calibração do campo ---------- */
  async function calibrate(player) {
    const p = S.project; if (!p) return; const a = player.active || 0, src = player.sources[a], v = player.activeVideo;
    if (!src || !v || !v.videoWidth || player.isLive()) return UI.toast('Abra uma partida com vídeo gravado para calibrar o campo', 'err');
    player.pause(); await new Promise(r => setTimeout(r, 60)); const off = a ? src.offset || 0 : 0, t = player.time(), G = K.geometry(S.sport(p), S.rules(p)), asp = v.videoWidth / v.videoHeight;
    const shot = document.createElement('canvas'); shot.width = v.videoWidth; shot.height = v.videoHeight; shot.getContext('2d').drawImage(v, 0, 0);
    const old = K.fieldAt(p.fieldCal, t, a), pairs = new Map(); let pick = null, fit = null, drag = null, mouse = null;
    if (old) for (const q of old.cal.pairs) { const i = G.points.findIndex(g => g.x === q[0] && g.y === q[1]), z = K.apply(old.H, q[0], q[1]); if (i >= 0 && z[0] > -0.02 && z[0] < 1.02 && z[1] > -0.02 && z[1] < 1.02) pairs.set(i, z); }
    const body = h('<div class="calib"><div class="calv"><canvas></canvas><canvas class="loupe hidden" width="150" height="150"></canvas></div><div class="calside"><p class="muted small">1. Clique num ponto do campo abaixo. 2. Clique no mesmo ponto no vídeo. Marque pelo menos 4, bem espalhados. A parte de cima do desenho é o lado mais longe da câmera.</p><svg class="calmap" role="group" aria-label="Pontos do campo"></svg><b class="calpick"></b><div class="calstat small" role="status"></div><div class="row"><button class="btn sm" data-del>Tirar este ponto</button><button class="btn sm" data-clear>Limpar</button></div>' +
      '<fieldset class="calcam"><legend>Câmera</legend><label class="chk"><input type="radio" name="cam" value="move"' + (old && old.fixed ? '' : ' checked') + '> Em movimento: acompanhar</label><div class="row small">antes <input class="input num" type="number" name="before" min="0" max="60" value="3"> s, depois <input class="input num" type="number" name="after" min="0" max="60" value="10"> s</div><label class="chk"><input type="radio" name="cam" value="fixed"' + (old && old.fixed ? ' checked' : '') + '> Parada: vale para todo o vídeo deste ângulo</label></fieldset></div></div>');
    const cv = $('.calv canvas', body), lens = $('.loupe', body), map = $('.calmap', body), ctx = cv.getContext('2d'); cv.width = Math.min(1600, v.videoWidth); cv.height = Math.round(cv.width / asp);
    const PAD = Math.max(G.L, G.W) * 0.03, r = G.L / 75; map.setAttribute('viewBox', [-PAD, -PAD, G.L + 2 * PAD, G.W + 2 * PAD].join(' '));
    map.innerHTML = '<rect x="' + -PAD + '" y="' + -PAD + '" width="' + (G.L + 2 * PAD) + '" height="' + (G.W + 2 * PAD) + '" fill="var(--turf)"/>' + G.lines.map(l => '<polyline fill="none" stroke="var(--chalk)" stroke-width="' + G.L / 260 + '" points="' + l.map(q => q.join(',')).join(' ') + '"/>').join('') +
      G.points.map((q, i) => '<g data-p="' + i + '" tabindex="0" role="button" aria-label="' + U.esc(q.name) + '"><title>' + U.esc(q.name) + '</title><circle class="hitarea" cx="' + q.x + '" cy="' + q.y + '" r="' + r * 1.7 + '"/><circle class="dot" cx="' + q.x + '" cy="' + q.y + '" r="' + r + '"/></g>').join('');
    const paint = () => {
      const W = cv.width, H = cv.height; ctx.drawImage(shot, 0, 0, W, H); fit = K.calibrate([...pairs].map(([i, q]) => [G.points[i].x, G.points[i].y, q[0], q[1]]));
      if (fit) { // linhas do campo projetadas: se caem em cima das do vídeo, a calibração está certa
        const M = fit.H, front = q => M[6] * q[0] + M[7] * q[1] + M[8]; ctx.lineWidth = Math.max(1.5, W / 700); ctx.strokeStyle = '#F2C230'; ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 3;
        for (const l of G.lines) for (let k = 1; k < l.length; k++) { let last = null; const n = Math.max(1, Math.ceil(Math.hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1]) / 3)); ctx.beginPath(); for (let j = 0; j <= n; j++) { const q = [l[k - 1][0] + (l[k][0] - l[k - 1][0]) * j / n, l[k - 1][1] + (l[k][1] - l[k - 1][1]) * j / n]; if (front(q) <= 1e-6) { last = null; continue; } const z = K.apply(M, q[0], q[1]); if (Math.abs(z[0]) > 6 || Math.abs(z[1]) > 6) { last = null; continue; } if (last) ctx.lineTo(z[0] * W, z[1] * H); else ctx.moveTo(z[0] * W, z[1] * H); last = z; } ctx.stroke(); }
        ctx.shadowBlur = 0;
      }
      for (const [i, q] of pairs) { ctx.beginPath(); ctx.arc(q[0] * W, q[1] * H, W / 160, 0, 7); ctx.lineWidth = W / 500; ctx.strokeStyle = i === pick ? '#fff' : '#111'; ctx.fillStyle = i === pick ? '#E5484D' : '#F2C230'; ctx.fill(); ctx.stroke(); }
      $$('[data-p]', map).forEach(g => { g.classList.toggle('on', pairs.has(+g.dataset.p)); g.classList.toggle('pick', +g.dataset.p === pick); });
      $('.calpick', body).textContent = pick != null ? G.points[pick].name + (pairs.has(pick) ? '' : ': clique nele no vídeo') : 'Escolha um ponto do campo'; $('[data-del]', body).disabled = !pairs.has(pick);
      const n = pairs.size, e = fit ? fit.err : 0, st = $('.calstat', body);
      st.textContent = n < 4 ? n + ' de 4 pontos marcados' : !fit ? 'Os pontos não servem: há três em linha reta ou algum trocado. Marque outro, longe dessa linha.' : e < 0.004 ? n + ' pontos. Confira se as linhas amarelas caem sobre as do vídeo.' : 'As marcações não combinam bem entre si. Confira se algum ponto está trocado.'; st.classList.toggle('bad', n >= 4 && (!fit || e >= 0.004));
      loupe();
    };
    const loupe = () => { lens.classList.toggle('hidden', !mouse); if (!mouse) return; const x = lens.getContext('2d'), z = 25 * shot.width / 1280, X = mouse[0] * shot.width, Y = mouse[1] * shot.height; x.fillStyle = '#000'; x.fillRect(0, 0, 150, 150); x.drawImage(shot, X - z, Y - z, 2 * z, 2 * z, 0, 0, 150, 150); x.strokeStyle = '#E5484D'; x.beginPath(); x.moveTo(75, 55); x.lineTo(75, 95); x.moveTo(55, 75); x.lineTo(95, 75); x.stroke(); lens.style.left = mouse[0] > 0.5 ? '8px' : 'auto'; lens.style.right = mouse[0] > 0.5 ? 'auto' : '8px'; };
    const at = e => { const q = cv.getBoundingClientRect(); return [U.clamp((e.clientX - q.left) / q.width, 0, 1), U.clamp((e.clientY - q.top) / q.height, 0, 1)]; };
    cv.onpointerdown = e => { e.preventDefault(); const q = at(e), R = cv.getBoundingClientRect(); let near = null, d = 12; for (const [i, z] of pairs) { const k = Math.hypot((z[0] - q[0]) * R.width, (z[1] - q[1]) * R.height); if (k < d) { d = k; near = i; } } if (near != null && (pick == null || pairs.has(pick))) { pick = near; drag = near; } else if (pick != null) { pairs.set(pick, q); drag = pick; } else return UI.toast('Primeiro escolha um ponto no desenho do campo'); cv.setPointerCapture(e.pointerId); paint(); };
    cv.onpointermove = e => { mouse = at(e); if (drag != null && e.buttons) { pairs.set(drag, mouse); paint(); } else loupe(); }; cv.onpointerup = () => { drag = null; }; cv.onpointerleave = () => { mouse = null; loupe(); };
    const choose = g => { pick = +g.dataset.p; paint(); }; $$('[data-p]', map).forEach(g => { g.onclick = () => choose(g); g.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); choose(g); } }; });
    $('[data-del]', body).onclick = () => { pairs.delete(pick); paint(); }; $('[data-clear]', body).onclick = () => { pairs.clear(); pick = null; paint(); }; paint();
    const buttons = [{ label: 'Cancelar', value: null }, { label: 'Salvar calibração', primary: true, onClick: () => { if (!fit) { UI.toast('Marque pelo menos 4 pontos que não estejam em linha reta', 'err'); return false; } const fixed = $('[value=fixed]', body).checked, n = k => U.clamp(+$('[name=' + k + ']', body).value || 0, 0, 60); return { fixed, before: n('before'), after: n('after'), H: fit.H, pairs: [...pairs].map(([i, q]) => [G.points[i].x, G.points[i].y, K.r5(q[0]), K.r5(q[1])]) }; } }];
    if (old) buttons.splice(1, 0, { label: 'Excluir calibração', danger: true, value: 'del' });
    const r2 = await UI.modal({ title: 'Calibrar campo em ' + clock(t), size: 'xl', body, focus: false, enter: false, dismiss: false, buttons }); if (!r2 || S.project !== p) return;
    const store = (label, c) => { S.mutate(label, q => { q.fieldCal = (q.fieldCal || []).filter(x => !old || x.id !== old.cal.id).concat(c || []); if (!q.fieldCal.length) delete q.fieldCal; for (const d of q.drawings) if ((d.angle || 0) === a) { K.measureDrawing(d, q.fieldCal || []); d.rev = (d.rev || 0) + 1; } }); };
    if (r2 === 'del') { store('Excluir calibração'); return UI.toast('Calibração excluída'); }
    const base = { id: U.uid('cal'), angle: a, t: K.r4(t), fixed: r2.fixed, L: G.L, W: G.W, asp: Math.round(asp * 1e4) / 1e4, pairs: r2.pairs }, H = r2.H.map(K.sig);
    if (r2.fixed) { store('Calibrar campo', Object.assign(base, { keys: [[0, ...H]] })); return UI.toast('Campo calibrado para todo o vídeo deste ângulo'); }
    return queue(async () => {
      const t0 = Math.max(0, t - r2.before), dur = player.duration(), t1 = Math.min(t + r2.after, dur || t + r2.after), job = progress($('.stage-wrap', document) || document.body, 'Acompanhando a câmera…'); let keys = null, ref = null, cut = false;
      try { // vai do começo ao fim; o quadro calibrado serve de referência para os dois lados
        const ok = await scan(src.path, player.fpsOf(a), Math.max(0, t0 + off), t1 + off, job, () => { const cam = new K.Camera(); keys = []; ref = null; cut = false; let c0 = cam;
          return f => { const dt = K.r4(f.t - off - t); let c = c0.next(f.img); if (c.cut) { if (dt > 0.004) { cut = true; return false; } keys = []; c0 = new K.Camera(); c = c0.next(f.img); } keys.push([dt, c.H]); if (!ref || dt <= 0.004) ref = c.H; }; });
        if (!ok || !keys.length) return false;
      } finally { job.done(); }
      if (S.project !== p) return false; const back = K.inv(ref || K.ID) || K.ID;
      const ks = K.thinMat(keys.map(([dt, M]) => [dt, ...K.normH(K.mul(K.mul(M, back), H))]), 0.0004).map(k => [k[0], ...k.slice(1).map(K.sig)]); store('Calibrar campo', Object.assign(base, { keys: ks }));
      UI.toast('Campo calibrado de ' + clock(t + ks[0][0]) + ' a ' + clock(t + ks[ks.length - 1][0]) + (cut ? ' (até a troca de câmera)' : '')); return true;
    });
  }

  const api = Ozzy.tracking = { follow, calibrate, propsHTML, bindProps, scan, lastMode: null, busy: () => busy > 0, idle: () => chain };
})();
