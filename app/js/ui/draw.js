/* Telestration: desenhos sobre o vídeo (setas, curvas, círculos, spotlight, ligações, áreas, ângulos,
 * medições, lupa, texto, imagem, identificação de jogador). Coordenadas normalizadas 0..1 no quadro do vídeo. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, K = Ozzy.track, Q = Ozzy.keying;
  const { h, $, $$, I } = UI;
  const TOOLS = [
    ['select', 'Selecionar e mover', 'select'], ['arrow', 'Seta', 'arrow'], ['curve', 'Seta curva (desmarque)', 'curve'], ['line', 'Linha', 'line'],
    ['dashed', 'Linha tracejada (passe)', 'dashed'], ['tee', 'Bloqueio (T)', 'tee'], ['free', 'Traço livre', 'free'], ['circle', 'Círculo no jogador', 'circle'],
    ['rect', 'Retângulo', 'rect'], ['spot', 'Spotlight', 'spot'], ['link', 'Ligar jogadores (clique em cada um, duplo clique termina)', 'link'],
    ['area', 'Área/região (clique nos cantos, duplo clique termina)', 'area'], ['angle', 'Ângulo (3 cliques)', 'angle'], ['ruler', 'Medição', 'ruler'],
    ['zoom', 'Lupa', 'zoom'], ['text', 'Texto', 'text'], ['tag', 'Identificar jogador', 'tag'], ['image', 'Imagem externa', 'image'], ['eraser', 'Apagar desenho', 'eraser']
  ];
  const imgCache = new Map();
  function img(src) { if (!imgCache.has(src)) { const i = new Image(); i.src = src; imgCache.set(src, i); } return imgCache.get(src); }
  /** carrega e decodifica as imagens dos desenhos (imagem externa, foto do jogador) antes de usar */
  function preload(list) {
    const srcs = [];
    for (const d of list || []) { if (d.tool === 'image' && d.img) srcs.push(d.img); if (d.tool === 'tag' && d.player) { const p = S.player(d.player); if (p && p.photo) srcs.push(p.photo); } }
    return Promise.all(srcs.map(s => { const i = img(s); return i.complete ? Promise.resolve() : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }).then(() => i.decode ? i.decode().catch(() => { }) : null); }));
  }

  /* ---------- desenho atrás do jogador ----------
   * O desenho é feito numa folha à parte; dela se apaga onde há alguém em cima do piso (core/keying.js); o resto vai para a tela.
   * Rótulos (metros, km/h, graus) e a marca de seleção ficam por cima, para continuarem legíveis. */
  const BEHIND = ['arrow', 'curve', 'line', 'dashed', 'tee', 'free', 'circle', 'rect', 'link', 'area', 'angle', 'ruler', 'image'];
  const canvas2d = o => document.createElement('canvas').getContext('2d', o), cuts = new Map(); let sheet = null, eye = null, warned = false;
  /** retângulo (em pontos da tela) que o desenho pode ocupar */
  function reach(d, W, H) {
    const k = H / 540, lw = (d.width || 4) * k, P = d.pts.map(p => [p[0] * W, p[1] * H]); let pad = lw * 5 + 30 * k;
    if (d.tool === 'circle' && P[1]) pad += Math.abs(P[1][0] - P[0][0]) * Math.max(1, d.ring ? d.ring[0] : 1);
    if (d.tool === 'curve') { const a = P[0], b = P[P.length - 1], m = P[Math.floor(P.length / 2)]; P.push([2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2]); }
    if (d.tool === 'image' && d.img) { const im = img(d.img), w = (d.w || 0.2) * W; P.push([P[0][0] + w, P[0][1] + (im.naturalWidth ? w * im.naturalHeight / im.naturalWidth : w)]); }
    return clip(Math.min(...P.map(p => p[0])) - pad, Math.min(...P.map(p => p[1])) - pad, Math.max(...P.map(p => p[0])) + pad, Math.max(...P.map(p => p[1])) + pad, W, H);
  }
  function clip(x0, y0, x1, y1, W, H) { x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); return { x: x0, y: y0, w: Math.min(W, Math.ceil(x1)) - x0, h: Math.min(H, Math.ceil(y1)) - y0 }; }
  /** imagem com o que há em cima do piso em volta da caixa. frame: número do quadro na tela; no mesmo quadro e lugar, o recorte é reaproveitado */
  function cutout(d, video, W, H, box, opts) {
    const m = H * 0.1, a = clip(box.x - m, box.y - m, box.x + box.w + m, box.y + box.h + m, W, H), key = [a.x, a.y, a.w, a.h, W, H, !!opts.fine].join(), old = cuts.get(d.id);
    if (old && opts.frame != null && old.video === video && old.frame === opts.frame && old.key === key) return old;
    const vw = video.videoWidth, vh = video.videoHeight, sw = a.w / W * vw, sh = a.h / H * vh, s = Math.min(1, (opts.fine ? 1080 : 720) / vh, Math.sqrt((opts.fine ? 9e5 : 2.3e5) / (sw * sh))), w = Math.max(2, Math.round(sw * s)), hh = Math.max(2, Math.round(sh * s));
    eye = eye || canvas2d({ willReadFrequently: true }); eye.canvas.width = w; eye.canvas.height = hh; eye.drawImage(video, a.x / W * vw, a.y / H * vh, sw, sh, 0, 0, w, hh);
    const im = eye.getImageData(0, 0, w, hh), mk = Q.mask({ w, h: hh, data: im.data }, { h: vh * s }); for (let i = 0; i < mk.length; i++) im.data[i * 4 + 3] = mk[i];
    const c = old ? old.ctx : canvas2d(); c.canvas.width = w; c.canvas.height = hh; c.putImageData(im, 0, 0);
    if (!old && cuts.size > 30) cuts.clear(); const r = { ctx: c, a, key, video, frame: opts.frame }; cuts.set(d.id, r); return r;
  }
  function paintBehind(ctx, d, W, H, video, opts) {
    const box = reach(d, W, H); if (box.w < 1 || box.h < 1) return true; // fora do quadro
    let cut; try { cut = cutout(d, video, W, H, box, opts); } catch (e) { if (!warned) { warned = true; console.warn('Desenho atrás do jogador: a imagem do vídeo não pôde ser lida (' + e.message + ')'); } return false; }
    sheet = sheet || canvas2d(); sheet.canvas.width = box.w; sheet.canvas.height = box.h; sheet.translate(-box.x, -box.y); const labels = [];
    paint(sheet, d, W, H, video, Object.assign({}, opts, { selected: false, labels }));
    sheet.globalCompositeOperation = 'destination-out'; sheet.drawImage(cut.ctx.canvas, cut.a.x, cut.a.y, cut.a.w, cut.a.h);
    ctx.drawImage(sheet.canvas, box.x, box.y); ctx.save(); labels.forEach(l => label(ctx, ...l)); if (opts.selected) handles(ctx, d, W, H); ctx.restore(); return true;
  }

  /* ---------- desenho de um elemento ---------- */
  /** opts: t (momento), selected, open, frame (número do quadro na tela, para não refazer o recorte à toa), fine (recorte com mais detalhe: imagem salva e exportação) */
  function render(ctx, d, W, H, video, opts) {
    opts = opts || {};
    if (opts.t != null) d = K.at(d, opts.t); // desenho que segue alguém: como está naquele quadro
    if (d.behind && BEHIND.includes(d.tool) && video && video.videoWidth && !(video.readyState < 2) && paintBehind(ctx, d, W, H, video, opts)) return;
    paint(ctx, d, W, H, video, opts);
  }
  function paint(ctx, d, W, H, video, opts) {
    const say = (...a) => opts.labels ? opts.labels.push(a) : label(ctx, ...a);
    const k = H / 540, lw = (d.width || 4) * k, col = d.color || '#F2C230';
    const P = d.pts.map(p => [p[0] * W, p[1] * H]);
    ctx.save();
    ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 4 * k;
    const head = (x1, y1, x2, y2) => {
      const a = Math.atan2(y2 - y1, x2 - x1), s = Math.max(10, lw * 3.4);
      ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)); ctx.lineTo(x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
    };
    const t = d.tool;
    if ((t === 'arrow' || t === 'line' || t === 'dashed' || t === 'tee' || t === 'ruler') && P.length >= 2) {
      const [a, b] = [P[0], P[P.length - 1]];
      if (t === 'dashed') ctx.setLineDash([lw * 3, lw * 2.2]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const end = t === 'arrow' || t === 'dashed' ? [b[0] - Math.cos(ang) * lw * 2, b[1] - Math.sin(ang) * lw * 2] : b;
      ctx.lineTo(end[0], end[1]); ctx.stroke(); ctx.setLineDash([]);
      if (t === 'arrow' || t === 'dashed') head(a[0], a[1], b[0], b[1]);
      if (t === 'tee' || t === 'ruler') {
        const s = t === 'tee' ? lw * 4 : lw * 2.5, px = -Math.sin(ang) * s, py = Math.cos(ang) * s;
        const ends = t === 'tee' ? [b] : [a, b];
        for (const e of ends) { ctx.beginPath(); ctx.moveTo(e[0] - px, e[1] - py); ctx.lineTo(e[0] + px, e[1] + py); ctx.stroke(); }
      }
      const tx = t === 'ruler' && d.text || (d.meas || t === 'ruler' ? meters(d, 0, P.length - 1) : ''); if (tx) say(tx, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - lw * 3, k, col);
    } else if (t === 'curve' && P.length >= 2) {
      const a = P[0], b = P[P.length - 1], m = P[Math.floor(P.length / 2)];
      const c = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2];
      ctx.setLineDash([lw * 2.6, lw * 1.8]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
      head(c[0], c[1], b[0], b[1]);
    } else if (t === 'free' && P.length >= 2) {
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < P.length - 1; i++) { const xc = (P[i][0] + P[i + 1][0]) / 2, yc = (P[i][1] + P[i + 1][1]) / 2; ctx.quadraticCurveTo(P[i][0], P[i][1], xc, yc); }
      ctx.lineTo(P[P.length - 1][0], P[P.length - 1][1]); ctx.stroke();
    } else if (t === 'circle' && P.length >= 2) {
      const rx = Math.max(8, Math.abs(P[1][0] - P[0][0])), ry = rx * (d.ring ? d.ring[0] : 0.38), rot = d.ring ? d.ring[1] : 0; // com o campo calibrado, o anel deita no chão
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(P[0][0], P[0][1], rx, ry, rot, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(P[0][0], P[0][1], rx, ry, rot, 0, Math.PI * 2); ctx.stroke();
      if (d.kmh != null) say(kmh(d), P[0][0], P[0][1] + ry + 18 * k, k, col);
    } else if (t === 'rect' && P.length >= 2) {
      const x = Math.min(P[0][0], P[1][0]), y = Math.min(P[0][1], P[1][1]), w = Math.abs(P[1][0] - P[0][0]), hh = Math.abs(P[1][1] - P[0][1]);
      ctx.globalAlpha = 0.15; ctx.fillRect(x, y, w, hh); ctx.globalAlpha = 1; ctx.strokeRect(x, y, w, hh);
    } else if (t === 'spot' && P.length >= 2) {
      const rx = Math.max(10, Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1])), ry = rx * 1.25;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,' + (d.dim == null ? 0.55 : d.dim) + ')';
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.ellipse(P[0][0], P[0][1] - ry * 0.25, rx, ry, 0, 0, Math.PI * 2, true); ctx.fill('evenodd');
      ctx.beginPath(); ctx.ellipse(P[0][0], P[0][1] + ry * 0.7, rx * 0.9, rx * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (t === 'link' && P.length >= 1) {
      ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      for (const p of P) { ctx.beginPath(); ctx.ellipse(p[0], p[1], lw * 3.5, lw * 3.5 * (d.ring ? d.ring[0] : 0.4), d.ring ? d.ring[1] : 0, 0, Math.PI * 2); ctx.stroke(); }
      if (d.meas) for (let i = 1; i < P.length; i++) { const tx = meters(d, i - 1, i); if (tx) say(tx, (P[i - 1][0] + P[i][0]) / 2, (P[i - 1][1] + P[i][1]) / 2 - lw * 3, k, col); }
    } else if (t === 'area' && P.length >= 2) {
      ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (!opts.open) ctx.closePath();
      ctx.globalAlpha = d.solid ? 0.15 : 0.28; ctx.fill(); ctx.globalAlpha = 1; if (!d.solid) ctx.setLineDash([lw * 2, lw * 1.5]); ctx.stroke(); ctx.setLineDash([]);
      if (d.meas && P.length > 2 && d.m && d.m.length === P.length && d.m.every(Boolean)) say(Math.round(Math.abs(U.sum(d.m, (p, i) => { const q = d.m[(i + 1) % d.m.length]; return p[0] * q[1] - q[0] * p[1]; })) / 2) + ' m²', U.sum(P, p => p[0]) / P.length, U.sum(P, p => p[1]) / P.length, k, col);
    } else if (t === 'angle' && P.length >= 2) {
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[1][0], P[1][1]); if (P[2]) ctx.lineTo(P[2][0], P[2][1]); ctx.stroke();
      if (P[2]) {
        const a1 = Math.atan2(P[0][1] - P[1][1], P[0][0] - P[1][0]), a2 = Math.atan2(P[2][1] - P[1][1], P[2][0] - P[1][0]);
        let diff = a2 - a1; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        const r = 26 * k; ctx.beginPath(); ctx.arc(P[1][0], P[1][1], r, a1, a1 + diff, diff < 0); ctx.stroke();
        const deg = Math.round(Math.abs(diff) * 180 / Math.PI), mid = a1 + diff / 2;
        say(deg + '°', P[1][0] + Math.cos(mid) * r * 1.9, P[1][1] + Math.sin(mid) * r * 1.9, k, col);
      }
    } else if (t === 'zoom' && P.length >= 2) {
      const r = Math.max(14, Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1])), z = d.zoom || 2;
      ctx.shadowBlur = 10 * k;
      ctx.beginPath(); ctx.arc(P[0][0], P[0][1], r, 0, Math.PI * 2); ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowBlur = 0;
      if (video && video.videoWidth) {
        ctx.save(); ctx.beginPath(); ctx.arc(P[0][0], P[0][1], r, 0, Math.PI * 2); ctx.clip();
        const sx = d.pts[0][0] * video.videoWidth, sy = d.pts[0][1] * video.videoHeight, sr = r / z * (video.videoWidth / W);
        try { ctx.drawImage(video, sx - sr, sy - sr, sr * 2, sr * 2, P[0][0] - r, P[0][1] - r, r * 2, r * 2); } catch (e) { }
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(P[0][0], P[0][1], r, 0, Math.PI * 2); ctx.stroke();
    } else if (t === 'text' && P.length >= 1) {
      const fs = (d.size || 28) * k;
      ctx.font = '600 ' + fs + 'px Bahnschrift, Segoe UI, sans-serif'; ctx.textBaseline = 'top';
      const lines = String(d.text || '').split('\n'), w = Math.max(...lines.map(l => ctx.measureText(l).width));
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(10,14,20,.78)'; ctx.fillRect(P[0][0] - 8 * k, P[0][1] - 6 * k, w + 16 * k, lines.length * fs * 1.2 + 10 * k);
      ctx.fillStyle = col; lines.forEach((l, i) => ctx.fillText(l, P[0][0], P[0][1] + i * fs * 1.2));
    } else if (t === 'tag' && P.length >= 1) {
      const pl = d.player && S.player(d.player);
      const txt = (d.text || (pl ? (pl.number ? pl.number + ' ' : '') + pl.name : 'Jogador')) + (d.kmh != null ? ' · ' + kmh(d) : '');
      const fs = 20 * k; ctx.font = '600 ' + fs + 'px Bahnschrift, Segoe UI, sans-serif'; ctx.textBaseline = 'middle';
      const photo = pl && pl.photo ? img(pl.photo) : null, ph = photo ? fs * 2.2 : 0;
      const w = ctx.measureText(txt).width + 18 * k + (photo ? ph + 6 * k : 0), hh = Math.max(fs * 1.6, ph + 6 * k);
      const x = P[0][0] - w / 2, y = P[0][1] - hh - 26 * k;
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[0][0], y + hh); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(P[0][0], P[0][1], 14 * k, 5 * k, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(x, y, w, hh); ctx.shadowBlur = 0;
      if (photo && photo.complete) try { ctx.drawImage(photo, x + 3 * k, y + 3 * k, ph, ph); } catch (e) { }
      ctx.fillStyle = U.textOn(col); ctx.fillText(txt, x + 9 * k + (photo ? ph + 6 * k : 0), y + hh / 2);
    } else if (t === 'image' && P.length >= 1 && d.img) {
      const im = img(d.img), w = (d.w || 0.2) * W;
      if (im.complete && im.naturalWidth) { const hh = w * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, P[0][0], P[0][1], w, hh); }
    }
    if (opts.selected) handles(ctx, d, W, H);
    ctx.restore();
  }
  /** marca de seleção */
  function handles(ctx, d, W, H) {
    ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    const b = bbox(d, W, H); ctx.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
    if (K.perPoint(d) && !d.solid) { ctx.setLineDash([]); ctx.fillStyle = d.color || '#F2C230'; ctx.lineWidth = 2; for (const p of d.pts) { ctx.beginPath(); ctx.arc(p[0] * W, p[1] * H, 5 * Math.max(1, H / 540), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } } // alças: arraste um ponto só
  }
  /** distância entre dois pontos do desenho, com o campo calibrado ('' = sem medida) */
  function meters(d, i, j) { const a = d.m && d.m[i], b = d.m && d.m[j]; return a && b ? U.fmtNum(Math.hypot(a[0] - b[0], a[1] - b[1]), 1) + ' m' : ''; }
  const kmh = d => Math.round(d.kmh) + ' km/h';
  function label(ctx, txt, x, y, k, col) {
    const fs = 18 * k; ctx.save(); ctx.font = '600 ' + fs + 'px Bahnschrift, Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(txt).width + 12 * k; ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(10,14,20,.8)'; ctx.fillRect(x - w / 2, y - fs * 0.7, w, fs * 1.4);
    ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.restore();
  }
  function bbox(d, W, H) {
    const xs = d.pts.map(p => p[0] * W), ys = d.pts.map(p => p[1] * H);
    let x = Math.min(...xs), y = Math.min(...ys), x2 = Math.max(...xs), y2 = Math.max(...ys);
    if (d.tool === 'circle' || d.tool === 'spot' || d.tool === 'zoom') { const r = Math.hypot(x2 - x, y2 - y); x = xs[0] - r; x2 = xs[0] + r; y = ys[0] - r; y2 = ys[0] + r; }
    if (d.tool === 'text' || d.tool === 'tag' || d.tool === 'image') { x2 = x + W * 0.15; y2 = y + H * 0.06; if (d.tool === 'tag') y -= H * 0.1; }
    return { x, y, w: Math.max(8, x2 - x), h: Math.max(8, y2 - y) };
  }
  /** duração 0 = até o fim do lance daquele momento (d.until); sem lance, até o fim do vídeo */
  function isVisible(d, t) { if (d.lost != null && t > d.t + d.lost + 0.1) return false; /* perdeu o jogador: some, em vez de ficar no lugar errado */ const dur = d.dur == null ? 4 : d.dur; return t >= d.t - 0.05 && (dur > 0 ? t <= d.t + dur : d.until == null || t <= d.until + 0.05); }

  /* ---------- camada interativa sobre o player ---------- */
  class Layer {
    constructor(player, opts) {
      this.p = player; this.o = opts || {};
      this.canvas = h('<canvas class="draw"></canvas>');
      this.ctx = this.canvas.getContext('2d');
      this.tool = null; this.color = '#F2C230'; this.width = 4; this.dur = 4; this.pauseSec = 0; this.temporary = false; this.mov = ''; this.behind = false; this._fn = 0;
      this.temp = []; this.draft = null; this.selected = null;
      const place = () => this.place();
      player.on('resize', place).on('sources', place).on('angle', place).on('meta', place).on('time', () => this.draw());
      player.on('play', () => { if (this.temp.length) { this.temp = []; this.draw(); } });
      player.on('sources', () => this.watch()).on('angle', () => this.watch()); this.watch();
      this.canvas.addEventListener('pointerdown', e => this.down(e));
      this.canvas.addEventListener('pointermove', e => this.move(e));
      this.canvas.addEventListener('pointerup', e => this.up(e));
      this.canvas.addEventListener('dblclick', e => this.finishMulti());
      this.place();
    }
    /** acompanha o quadro que está de fato na tela: o desenho em movimento usa o tempo dele, e não o do relógio */
    watch() {
      const v = this.p.activeVideo; if (v === this._wv) return; this._wv = v; this._ft = null; if (!v || !v.requestVideoFrameCallback || this.p.isLive()) return;
      const cb = (now, m) => { if (this._wv !== v || this.p._dead) return; this._ft = m.mediaTime; this._fn++; if (this.list().concat(this.temp).some(d => d.behind || K.moves(d))) this.draw(); v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb);
    }
    /** tempo (principal) do quadro na tela */
    frameTime() { const v = this.p.activeVideo, t = this.p.time(); if (!v || v !== this._wv || this._ft == null || Math.abs(v.currentTime - this._ft) > 0.1) return t; const s = this.p.sources[this.p.active]; return this._ft - (this.p.active && s ? s.offset || 0 : 0); }
    list() { return (this.o.list ? this.o.list() : []) || []; }
    visibleList() {
      const t = this.p.time(), a = this.p.active || 0;
      return this.list().concat(this.temp).filter(d => {
        if (d.untilRef && this.o.refEnd) { const e = this.o.refEnd(d.untilRef); if (e != null) d.until = e; } // "até o fim do lance" acompanha ajustes no lance
        return (d.angle || 0) === a && isVisible(d, t);
      });
    }
    place() {
      const r = this.p.contentRect(); if (!r) return;
      if (this.canvas.parentNode !== r.el) r.el.appendChild(this.canvas);
      const dpr = window.devicePixelRatio || 1;
      Object.assign(this.canvas.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', pointerEvents: this.tool ? 'auto' : 'none', cursor: this.tool === 'select' ? 'default' : 'crosshair' });
      this.canvas.width = Math.max(1, Math.round(r.w * dpr)); this.canvas.height = Math.max(1, Math.round(r.h * dpr));
      this.draw();
    }
    setTool(t) { this.tool = t; this.draft = null; if (t !== 'select') this.selected = null; this.place(); if (this.o.onTool) this.o.onTool(t); }
    draw() {
      const c = this.canvas, ctx = this.ctx, W = c.width, H = c.height;
      ctx.clearRect(0, 0, W, H);
      const v = this.p.activeVideo, t = this.frameTime(), vis = this.visibleList(), frame = v && v === this._wv && v.requestVideoFrameCallback && !this.p.isLive() ? this._fn : null;
      if (this.selected) { const s = vis.find(d => d.id === this.selected.id); if (s && s !== this.selected) this.selected = s; } // desfazer troca o objeto
      for (const d of vis) render(ctx, d, W, H, v, { t, frame, selected: this.selected && d.id === this.selected.id });
      if (this.draft) render(ctx, this.draft, W, H, v, { open: true, frame });
    }
    pos(e) { const r = this.canvas.getBoundingClientRect(); return [U.clamp((e.clientX - r.left) / r.width, 0, 1), U.clamp((e.clientY - r.top) / r.height, 0, 1)]; }
    base(tool, pts) {
      const t = Math.round(this.p.time() * 1e4) / 1e4;
      const d = { id: U.uid('dr'), tool, pts, t, dur: this.dur, pause: this.pauseSec, color: this.color, width: this.width, angle: this.p.active || 0 };
      if (this.behind && BEHIND.includes(tool)) d.behind = true;
      if (!(d.dur > 0) && this.o.untilFor) { const u = this.o.untilFor(t); if (u) { d.until = u.end; d.untilRef = u.id; } }
      return d;
    }
    /** antes de mudar um desenho existente: registra o desfazer uma vez por gesto */
    beginEdit(d) { if (d && this._editing !== d) { this._editing = d; if (this.o.onBeforeEdit) this.o.onBeforeEdit(d); } }
    endEdit() { this._editing = null; }
    hit(pt) {
      const W = this.canvas.width, H = this.canvas.height, x = pt[0] * W, y = pt[1] * H;
      const vis = this.visibleList().slice().reverse(), t = this.frameTime();
      return vis.find(d => { const b = bbox(K.at(d, t), W, H); return x >= b.x - 10 && x <= b.x + b.w + 10 && y >= b.y - 10 && y <= b.y + b.h + 10; }) || null;
    }
    /** ponto do desenho selecionado que está sob o cursor (setas, linhas, ligações, áreas, ângulos); null = nenhum */
    grip(pt) {
      const s = this.selected; if (!s || !K.perPoint(s)) return null; const r = this.canvas.getBoundingClientRect(), o = K.at(s, this.frameTime()); if (o.pts.length !== s.pts.length || !this.visibleList().includes(s)) return null;
      let best = null, bd = 13; o.pts.forEach((p, i) => { const q = Math.hypot((p[0] - pt[0]) * r.width, (p[1] - pt[1]) * r.height); if (q < bd) { bd = q; best = i; } }); return best;
    }
    async down(e) {
      if (!this.tool) return;
      e.preventDefault(); this.p.pause();
      const pt = this.pos(e), t = this.tool;
      if (t === 'select') {
        this.endEdit();
        this.dragIx = this.grip(pt); if (this.dragIx == null) this.selected = this.hit(pt); this.dragFrom = this.selected ? pt : null; this.dragOrig = this.selected ? JSON.stringify(this.selected) : null; this.dragT = this.frameTime(); this.dragged = false;
        if (this.o.onSelect) this.o.onSelect(this.selected); this.draw(); if (this.selected) this.canvas.setPointerCapture(e.pointerId); return;
      }
      if (t === 'eraser') { const d = this.hit(pt); if (d) this.remove(d); return; }
      if (t === 'link' || t === 'area' || t === 'angle') {
        if (!this.draft) this.draft = this.base(t, [pt, pt]);
        else { this.draft.pts[this.draft.pts.length - 1] = pt; this.draft.pts.push(pt); }
        if (t === 'angle' && this.draft.pts.length > 3) this.finishMulti(); // 3 vértices + o ponto provisório
        this.draw(); return;
      }
      if (t === 'text') { const tx = await UI.promptBox('Texto no vídeo', 'Texto', '', 'Inserir'); if (tx) this.add(Object.assign(this.base('text', [pt]), { text: tx })); return; }
      if (t === 'tag') { const pid = await pickPlayer(); if (pid !== null) this.add(Object.assign(this.base('tag', [pt]), pid.id ? { player: pid.id } : { text: pid.text })); return; }
      if (t === 'image') { const f = await Ozzy.bridge.openFile('image'); if (f.length) this.add(Object.assign(this.base('image', [pt]), { img: await shrinkKeep(await Ozzy.bridge.readDataURL(f[0].path)), w: 0.22 })); return; }
      this.draft = this.base(t, [pt, pt]); this.canvas.setPointerCapture(e.pointerId); this.draw();
    }
    move(e) {
      const pt = this.pos(e);
      if (this.tool === 'select' && this.selected && this.dragFrom && e.buttons) {
        this.beginEdit(this.selected);
        const dx = pt[0] - this.dragFrom[0], dy = pt[1] - this.dragFrom[1];
        K.drag(this.selected, JSON.parse(this.dragOrig), this.dragT, dx, dy, this.dragIx); this.dragged = true; this.draw(); return;
      }
      if (!this.draft) return;
      if (this.draft.tool === 'free' || this.draft.tool === 'curve') { if (e.buttons) this.draft.pts.push(pt); }
      else if (['link', 'area', 'angle'].includes(this.draft.tool)) this.draft.pts[this.draft.pts.length - 1] = pt;
      else if (e.buttons) this.draft.pts[1] = pt;
      this.draw();
    }
    /** depois de mudar a posição: refaz as medidas em metros */
    changed(d) { d.rev = (d.rev || 0) + 1; K.measureDrawing(d, this.o.cals ? this.o.cals() : []); }
    async up(e) {
      if (this.tool === 'select' && this.selected && this.dragFrom) {
        this.endEdit();
        this.dragFrom = null;
        if (this.dragged && JSON.stringify(this.selected) !== this.dragOrig) { this.changed(this.selected); if (this.o.onUpdate) this.o.onUpdate(this.selected); if (this.o.onSelect) this.o.onSelect(this.selected); this.draw(); }
        return;
      }
      const d = this.draft; if (!d || ['link', 'area', 'angle'].includes(d.tool)) return;
      this.draft = null;
      const a = d.pts[0], b = d.pts[d.pts.length - 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.008 && d.tool !== 'free') { this.draw(); return; }
      if (d.tool === 'free' || d.tool === 'curve') d.pts = simplify(d.pts);
      if (d.tool === 'ruler' && !(this.o.cals && K.fieldAt(this.o.cals(), d.t, d.angle))) { const tx = await UI.promptBox('Medição', 'Rótulo (ex.: 12 m) — opcional', '', 'Inserir'); d.text = tx || ''; }
      this.add(d);
    }
    finishMulti() {
      const d = this.draft; if (!d) return;
      d.pts.pop();
      this.draft = null;
      if ((d.tool === 'angle' && d.pts.length === 3) || (d.tool === 'link' && d.pts.length >= 2) || (d.tool === 'area' && d.pts.length >= 3)) this.add(d);
      else this.draw();
    }
    add(d) {
      this.changed(d); if (this.meas) d.meas = true;
      if (this.temporary) this.temp.push(d);
      else if (this.o.onAdd) this.o.onAdd(d);
      this.draw(); if (this.mov && Ozzy.tracking) Ozzy.tracking.follow(this, d, { mode: this.mov });
    }
    remove(d) {
      if (this.temp.includes(d)) this.temp = this.temp.filter(x => x !== d);
      else if (this.o.onDelete) this.o.onDelete(d);
      if (this.selected === d) this.selected = null;
      this.draw();
    }
    keydown(e) {
      if (e.key === 'Escape' && this.draft) { this.draft = null; this.draw(); return true; }
      if (e.key === 'Enter' && this.draft) { this.finishMulti(); return true; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) { this.remove(this.selected); return true; }
      return false;
    }
  }
  function simplify(pts) { const out = [pts[0]]; for (const p of pts) { const l = out[out.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.006) out.push(p); } if (out.length === 1) out.push(pts[pts.length - 1]); return out; }
  function shrinkKeep(dataURL) {
    return new Promise(res => { const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); }; im.onerror = () => res(''); im.src = dataURL; });
  }
  async function pickPlayer() {
    const p = S.project; const opts = [];
    for (const side of ['home', 'away']) { const t = p && S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); if (t) for (const pl of t.players.filter(x => !x.out)) opts.push('<option value="' + pl.id + '">' + U.esc(t.short + ' ' + pl.number + ' · ' + pl.name) + '</option>'); }
    return UI.modal({ title: 'Identificar jogador', body: '<label class="f"><span>Jogador</span><select class="input"><option value="">— Escrever um nome —</option>' + opts.join('') + '</select></label><label class="f"><span>Ou texto livre</span><input class="input" placeholder="Ex.: Lateral adversário"></label>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Inserir', primary: true, onClick: b => { const id = $('select', b).value, tx = $('input', b).value.trim(); return id ? { id } : tx ? { text: tx } : false; } }] });
  }

  /** barra de ferramentas de desenho (para qualquer Layer) */
  function toolbar(layer, host) {
    const bar = h('<div class="drawbar hidden" role="toolbar" aria-label="Ferramentas de desenho"></div>');
    for (const [id, title, icon] of TOOLS) {
      const b = h('<button title="' + U.esc(title) + '" aria-label="' + U.esc(title) + '" data-t="' + id + '">' + I[icon] + '</button>');
      b.onclick = () => { layer.setTool(layer.tool === id ? 'select' : id); sync(); };
      bar.appendChild(b);
    }
    bar.appendChild(h('<hr>'));
    const color = h('<input type="color" value="' + layer.color + '" title="Cor">');
    // cada controle registra um passo de desfazer por ajuste (não um por movimento)
    const edit = fn => { if (!layer.selected) return; layer.beginEdit(layer.selected); fn(layer.selected); layer.o.onUpdate && layer.o.onUpdate(layer.selected); layer.draw(); };
    color.oninput = () => { layer.color = color.value; edit(d => d.color = color.value); };
    color.onchange = () => layer.endEdit();
    bar.appendChild(color);
    const props = h('<div class="drawprops hidden"><label>Espessura <input class="input" type="number" min="1" max="20" name="w" value="4"></label>' +
      '<label>Duração (s) <input class="input" type="number" min="0" step="0.5" name="dur" value="4" title="0 = até o fim do lance (sem lance, até o fim do vídeo)"></label>' +
      '<label>Congelar (s) <input class="input" type="number" min="0" step="0.5" name="pause" value="0" title="Pausa o vídeo neste ponto durante a reprodução e na exportação"></label>' +
      '<label class="chk"><input type="checkbox" name="temp"> Temporário (some ao dar play)</label><label class="chk" title="O desenho passa por baixo de quem está em cima dele. Se a camisa tiver a cor do piso, parte do jogador pode ficar coberta"><input type="checkbox" name="behind"> Atrás do jogador</label>' + (Ozzy.tracking ? Ozzy.tracking.propsHTML : '') + '<span class="sel muted"></span></div>');
    const num = n => $('[name=' + n + ']', props);
    num('w').oninput = () => { layer.width = +num('w').value || 4; edit(d => d.width = layer.width); };
    num('dur').oninput = () => { layer.dur = +num('dur').value; edit(d => { d.dur = layer.dur; const u = !(d.dur > 0) && layer.o.untilFor ? layer.o.untilFor(d.t) : null; if (u) { d.until = u.end; d.untilRef = u.id; } else { delete d.until; delete d.untilRef; } }); };
    num('pause').oninput = () => { layer.pauseSec = +num('pause').value; edit(d => d.pause = layer.pauseSec); };
    ['w', 'dur', 'pause'].forEach(n => num(n).addEventListener('change', () => layer.endEdit()));
    num('temp').onchange = () => { layer.temporary = num('temp').checked; };
    num('behind').onchange = () => {
      const on = num('behind').checked, d = layer.selected; if (!d) { layer.behind = on; return; }
      if (layer.o.owns && !layer.temp.includes(d) && !layer.o.owns(d)) { num('behind').checked = !!d.behind; return UI.toast('Este desenho pertence à partida; mude na tela Análise', 'err'); }
      edit(x => { if (on) x.behind = true; else delete x.behind; }); layer.endEdit();
    };
    const showBehind = d => { const can = !d || BEHIND.includes(d.tool); num('behind').checked = can && (d ? !!d.behind : layer.behind); num('behind').disabled = !can; };
    const track = Ozzy.tracking ? Ozzy.tracking.bindProps(layer, props, host) : null; if (track) num('dur').addEventListener('change', () => track.durationChanged());
    layer.o.onSelect = d => { layer.endEdit(); showBehind(d); if (d) { num('w').value = d.width || 4; num('dur').value = d.dur == null ? 4 : d.dur; num('pause').value = d.pause || 0; color.value = d.color || '#F2C230'; $('.sel', props).textContent = 'Selecionado: aperte Delete para apagar'; } else $('.sel', props).textContent = ''; if (track) track.show(d); };
    function sync() { $$('button[data-t]', bar).forEach(b => b.setAttribute('aria-pressed', b.dataset.t === layer.tool)); }
    host.appendChild(bar); host.appendChild(props);
    return {
      bar, props,
      show(on) { bar.classList.toggle('hidden', !on); props.classList.toggle('hidden', !on); layer.setTool(on ? 'select' : null); sync(); },
      visible() { return !bar.classList.contains('hidden'); }
    };
  }

  Ozzy.draw = { preload, Layer, render, toolbar, isVisible, TOOLS };
})();
