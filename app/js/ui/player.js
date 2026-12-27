/* Player de vídeo: até 4 ângulos sincronizados, câmera lenta, quadro a quadro, trechos (clipes),
 * relógio virtual (partida sem vídeo) e fonte ao vivo (câmera/placa de captura). */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, B = Ozzy.bridge;
  const { h, $, $$, I } = UI;

  class Player {
    constructor(container, opts) {
      this.opts = opts || {};
      this.el = container;
      this.el.innerHTML = '';
      this.stage = h('<div class="stage"></div>');
      this.el.appendChild(this.stage);
      this.angles = []; this.sources = []; this.active = 0; this.layout = 'single';
      this.listeners = {}; this._rate = 1;
      this.virtual = null; // {base, startedAt, playing}
      this.range = null; this._lastT = -1; this._held = new Set();
      this.noVideoEl = h('<div class="novideo hidden"><div class="big num" title="Clique para ajustar o cronômetro" style="cursor:pointer">00:00</div><div class="msg"></div><div class="row" data-acts></div></div>');
      this.noVideoEl.querySelector('.big').addEventListener('click', () => this.emit('clockclick'));
      this._tick = this._tick.bind(this);
      this._raf = requestAnimationFrame(this._tick);
      this._ro = new ResizeObserver(() => this.emit('resize')); this._ro.observe(this.el);
    }
    on(ev, cb) { (this.listeners[ev] = this.listeners[ev] || []).push(cb); return this; }
    emit(ev, d) { (this.listeners[ev] || []).forEach(cb => cb(d)); }

    /** videos: [{path, name, offset}] ; opts.noVideo usa relógio virtual */
    async setSources(videos, opts) {
      opts = opts || {};
      const key = JSON.stringify((videos || []).map(v => [v.path, v.offset || 0])) + (opts.noVideo ? 'nv' : '') + (opts.key ? '|' + opts.key : ''); // a partida faz parte da chave
      if (key === this._key && !opts.force) return;
      this._key = key; this._fps = {}; this._detecting = null; // FPS é de cada vídeo: detecta de novo
      const keepT = opts.keepTime ? this.time() : 0;
      this.pause();
      this.stage.innerHTML = ''; this.angles = []; this.sources = (videos || []).slice(0, 4);
      this.liveStream = null;
      if (!this.sources.length) {
        const a = h('<div class="angle"></div>');
        a.appendChild(this.noVideoEl); this.noVideoEl.classList.remove('hidden');
        this.stage.appendChild(a); this.angles.push({ el: a, video: null });
        this.virtual = { base: opts.start != null ? opts.start : keepT || 0, startedAt: null, dur: opts.duration || 0 };
        this.noVideoEl.querySelector('.msg').textContent = opts.noVideoMsg || 'Partida sem vídeo: os lances usam este cronômetro. Use Espaço para iniciar e pausar.';
        this._layoutApply(); this.emit('sources'); this.emit('meta');
        return;
      }
      this.virtual = null;
      this.sources.forEach((s, i) => {
        const a = h('<div class="angle"><span class="tag">' + U.esc(s.name || ('Ângulo ' + (i + 1))) + '</span></div>');
        const v = document.createElement('video');
        v.preload = 'auto'; v.playsInline = true; v.crossOrigin = 'anonymous'; /* deixa ler a imagem (desenho atrás do jogador) */ v.muted = i !== 0; v.defaultPlaybackRate = v.playbackRate = this._rate; /* a velocidade escolhida vale para o vídeo novo */ v.src = B.fileUrl(s.path);
        v.addEventListener('loadedmetadata', () => {
          if (!isFinite(v.duration)) { // WebM gravado ao vivo não informa a duração: força o cálculo e só volta quando ela for real
            const fix = () => {
              if (!isFinite(v.duration) || v.duration < 0.5) return;
              v.removeEventListener('durationchange', fix); v.removeEventListener('seeked', fix);
              v.currentTime = i === 0 ? keepT || 0 : 0; if (i === 0) this.emit('meta');
            };
            v.addEventListener('durationchange', fix); v.addEventListener('seeked', fix);
            v.currentTime = 1e101;
          } else if (i === 0) { if (keepT) v.currentTime = keepT; this.emit('meta'); }
          this.emit('resize');
        });
        v.addEventListener('error', () => { if (v.crossOrigin != null) { v.removeAttribute('crossorigin'); v.src = B.fileUrl(s.path); return; } this.emit('error', { index: i, path: s.path, name: s.name }); }); // a leitura da imagem pode ser o que impede: tenta sem ela antes de avisar
        v.addEventListener('play', () => { if (i === 0) this.emit('state'); this._detectFps(i, v); });
        v.addEventListener('pause', () => i === 0 && this.emit('state'));
        v.addEventListener('ended', () => i === 0 && this.emit('ended'));
        a.appendChild(v);
        a.addEventListener('click', () => { if (this.layout === 'grid') this.setAngle(i); });
        this.stage.appendChild(a);
        this.angles.push({ el: a, video: v });
      });
      if (this.active >= this.angles.length) this.active = 0;
      this._layoutApply(); this.emit('sources');
    }
    /** ao vivo: mostra a câmera e usa o relógio fornecido (tempo de gravação) */
    setLive(stream, clockFn) {
      this.pause(); this._key = 'live';
      this.stage.innerHTML = '';
      const a = h('<div class="angle"><span class="tag" style="background:#E5484D">Ao vivo</span></div>');
      const v = document.createElement('video'); v.muted = true; v.autoplay = true; v.srcObject = stream; a.appendChild(v);
      this.stage.appendChild(a); this.angles = [{ el: a, video: v, live: true }]; this.active = 0; this.liveClock = clockFn; this.virtual = null;
      this._layoutApply(); this.emit('sources'); this.emit('meta');
    }
    get master() { const a = this.angles[0]; return a && a.video && !a.live ? a.video : null; }
    get activeVideo() { const a = this.angles[this.active]; return a ? a.video : null; }
    hasVideo() { return !!this.master; }
    isLive() { return !!this.liveClock && this.angles[0] && this.angles[0].live; }

    time() {
      if (this.isLive()) return this.liveClock();
      if (this.virtual) { const v = this.virtual; return v.startedAt != null ? v.base + (performance.now() - v.startedAt) / 1000 * this._rate : v.base; }
      const m = this.master; return m ? m.currentTime : 0;
    }
    duration() {
      if (this.isLive()) return this.liveClock();
      if (this.virtual) return Math.max(this.virtual.dur || 0, this.time());
      const m = this.master; return m && isFinite(m.duration) && m.duration >= 0.5 ? m.duration : 0; // duração ainda não confiável = 0 (nada é cortado)
    }
    playing() {
      if (this.isLive()) return true;
      if (this.virtual) return this.virtual.startedAt != null;
      const m = this.master; return !!m && !m.paused && !m.ended;
    }
    play() {
      if (this.isLive()) return;
      if (this.virtual) { if (this.virtual.startedAt == null) { this.virtual.startedAt = performance.now(); this.emit('state'); } return; }
      this.angles.forEach(a => a.video && a.video.play().catch(() => { }));
      this.emit('play');
    }
    pause() {
      if (this.virtual) { if (this.virtual.startedAt != null) { this.virtual.base = this.time(); this.virtual.startedAt = null; this.emit('state'); } return; }
      this.angles.forEach(a => a.video && !a.live && a.video.pause());
    }
    toggle() { if (this._holdT) return this.userPause(); this.playing() ? this.userPause() : this.play(); } // no congelamento, Espaço = pausar
    seek(t) {
      if (this.isLive()) return;
      t = Math.max(0, t);
      if (this.virtual) { const p = this.virtual.startedAt != null; this.virtual.base = t; if (p) this.virtual.startedAt = performance.now(); this._lastT = t; this.emit('time', t); return; }
      const d = this.duration(); if (d) t = Math.min(t, d - 0.01);
      this.angles.forEach((a, i) => { if (a.video) a.video.currentTime = Math.max(0, t + (i ? (this.sources[i].offset || 0) : 0)); });
      this._lastT = t; this._held.clear(); this.emit('time', t);
    }
    /** FPS de um ângulo: o escolhido em Vídeos, senão o detectado, senão 30 */
    fpsOf(i) { const s = this.sources[i == null ? this.active : i]; return (s && (s.fps || s.fpsAuto)) || (this._fps && this._fps[i == null ? this.active : i]) || 30; }
    /** detecta o FPS pelos quadros realmente exibidos (requestVideoFrameCallback) na primeira reprodução */
    _detectFps(i, v) {
      this._fps = this._fps || {};
      if (this._fps[i] || this._detecting === v || !v.requestVideoFrameCallback) return;
      this._detecting = v;
      const deltas = []; let last = null, n = 0;
      const cb = (now, meta) => {
        if (this._dead || v.paused) { this._detecting = null; return; }
        if (last != null && meta.mediaTime > last) deltas.push(meta.mediaTime - last);
        last = meta.mediaTime;
        if (++n < 45) { v.requestVideoFrameCallback(cb); return; }
        this._detecting = null;
        if (deltas.length < 10 || Math.abs(this._rate - 1) > 0.01) return;
        deltas.sort((a, b) => a - b);
        const raw = 1 / deltas[Math.floor(deltas.length * 0.25)]; // o menor intervalo típico = 1 quadro
        const std = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 100, 119.88, 120];
        const fps = std.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
        if (Math.abs(fps - raw) / fps < 0.06) { this._fps[i] = fps; this.emit('fps', { index: i, fps }); }
      };
      v.requestVideoFrameCallback(cb);
    }
    step(dir) {
      this.pause();
      const off = this.active && this.sources[this.active] ? this.sources[this.active].offset || 0 : 0;
      this.seek(U.frameStep(this.time() + off, dir, this.fpsOf(this.active)) - off);
    }
    skip(s) { this.seek(this.time() + s); }
    rate(r) {
      if (r == null) return this._rate;
      if (this.virtual && this.virtual.startedAt != null) { this.virtual.base = this.time(); this.virtual.startedAt = performance.now(); }
      this._rate = r; this.angles.forEach(a => { if (a.video && !a.live) a.video.playbackRate = r; }); this.emit('rate', r); return r;
    }
    volume(v) { const m = this.master; if (m) m.volume = v; }
    setAngle(i) { if (i < 0 || i >= this.angles.length) return; this.active = i; this.angles.forEach((a, j) => { if (a.video) a.video.muted = j !== i; }); this._layoutApply(); this.emit('angle', i); }
    setLayout(l) { this.layout = l; this._layoutApply(); this.emit('layout', l); }
    _layoutApply() {
      const grid = this.layout === 'grid' && this.angles.length > 1;
      this.stage.classList.toggle('grid', grid);
      this.angles.forEach((a, i) => { a.el.classList.toggle('hide', !grid && i !== this.active); a.el.classList.toggle('active', grid && i === this.active); });
      this.emit('resize');
    }
    /** reproduz um trecho; opts: {onEnd, loop, autoplay(true)} */
    playRange(start, end, opts) {
      opts = opts || {};
      this.range = { start, end, onEnd: opts.onEnd, loop: opts.loop };
      this.seek(start);
      if (opts.autoplay !== false) this.play();
    }
    clearRange() { this.range = null; }
    /** pausa por alguns segundos (desenhos com congelamento) */
    hold(sec) {
      if (!this.playing()) return;
      this.pause(); clearTimeout(this._holdT);
      this._holdT = setTimeout(() => { this._holdT = null; this.play(); }, sec * 1000);
    }
    /** pausa pedida pelo usuário: também cancela a retomada de um congelamento em andamento */
    userPause() { clearTimeout(this._holdT); this._holdT = null; this.pause(); }
    _tick() {
      if (this._dead) return;
      this._raf = requestAnimationFrame(this._tick);
      const t = this.time(), playing = this.playing();
      // sincroniza ângulos
      if (this.master && this.angles.length > 1) {
        for (let i = 1; i < this.angles.length; i++) {
          const v = this.angles[i].video; if (!v) continue;
          const target = t + (this.sources[i].offset || 0);
          if (target < 0 || (isFinite(v.duration) && target > v.duration)) { if (!v.paused) v.pause(); continue; }
          const diff = v.currentTime - target;
          if (!playing) { if (!v.seeking && Math.abs(diff) > 0.004) v.currentTime = target; }   // pausado: alinhamento exato (quadro a quadro)
          else if (Math.abs(diff) > 0.3) { v.currentTime = target; v.playbackRate = this._rate; }  // salto grande: reposiciona
          else if (Math.abs(diff) > 0.03) v.playbackRate = this._rate * (diff > 0 ? 0.95 : 1.05); // deriva pequena: corrige sem travar a imagem
          else if (v.playbackRate !== this._rate) v.playbackRate = this._rate;
          if (playing && v.paused) v.play().catch(() => { }); else if (!playing && !v.paused) v.pause();
        }
      }
      if (this.virtual) this.noVideoEl.querySelector('.big').textContent = U.fmtTime(t, { noDec: true });
      if (t !== this._lastT) {
        // congelamentos de desenhos
        if (playing && this.opts.drawings && this._lastT >= 0 && t > this._lastT && t - this._lastT < 1) {
          for (const d of this.opts.drawings()) {
            if (d.pause > 0 && d.t > this._lastT && d.t <= t && !this._held.has(d.id)) { this._held.add(d.id); this.hold(d.pause); }
          }
        }
        if (t < this._lastT) this._held.clear();
        this._lastT = t;
        this.emit('time', t);
      }
      const over = !!this.master && this.master.ended && !this.master.seeking; // o vídeo acabou antes do fim do trecho
      if (this.range && ((playing && t >= this.range.end) || over)) {
        const r = this.range;
        if (r.loop) { this.seek(r.start); if (over) this.play(); }
        else { this.pause(); this.range = null; if (r.onEnd) r.onEnd(); }
      }
    }
    /** área do vídeo dentro do elemento (sem as faixas pretas) */
    contentRect(i) {
      const a = this.angles[i == null ? this.active : i]; if (!a) return null;
      const W = a.el.clientWidth, H = a.el.clientHeight, v = a.video;
      if (!v || !v.videoWidth) return { x: 0, y: 0, w: W, h: H, el: a.el };
      const k = Math.min(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, hh = v.videoHeight * k;
      return { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh, el: a.el };
    }
    /** quadro atual (com desenhos, se drawFn for passado) */
    snapshot(drawFn) {
      const v = this.activeVideo;
      const W = v && v.videoWidth ? v.videoWidth : 1280, H = v && v.videoHeight ? v.videoHeight : 720;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (v) try { ctx.drawImage(v, 0, 0, W, H); } catch (e) { }
      if (drawFn) drawFn(ctx, W, H, v);
      return c;
    }
    destroy() {
      this._dead = true; cancelAnimationFrame(this._raf); if (this._ro) this._ro.disconnect();
      this.pause(); clearTimeout(this._holdT);
      this.angles.forEach(a => { if (a.video && !a.live) { a.video.removeAttribute('src'); a.video.load(); } });
      this.stage.innerHTML = ''; this.angles = []; this.listeners = {};
    }
  }

  /* ---------- barra de transporte reutilizável ---------- */
  const RATES = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 4];
  function transport(player, opts) {
    opts = opts || {};
    const el = h('<div class="transport"><div class="scrub"><div class="bar"></div><div class="marks"></div><div class="fill"></div><div class="knob"></div></div>' +
      '<div class="tbar"><button class="btn ghost icon" data-a="back" title="Voltar ' + (opts.skipLong || 10) + ' s (Shift+←)">' + I.back + '</button>' +
      '<button class="btn ghost icon" data-a="stepb" title="Quadro anterior (←)">' + I.stepb + '</button>' +
      '<button class="btn icon" data-a="play" title="Reproduzir/pausar (Espaço)" style="width:38px">' + I.play + '</button>' +
      '<button class="btn ghost icon" data-a="stepf" title="Próximo quadro (→)">' + I.stepf + '</button>' +
      '<button class="btn ghost icon" data-a="fwd" title="Avançar ' + (opts.skipLong || 10) + ' s (Shift+→)">' + I.fwd + '</button>' +
      '<div class="sep"></div><span class="tc num"></span><span class="spacer"></span>' +
      '<select data-a="rate" title="Velocidade (↑/↓)">' + RATES.map(r => '<option value="' + r + '"' + (r === 1 ? ' selected' : '') + '>' + String(r).replace('.', ',') + '×</option>').join('') + '</select>' +
      '<span data-extra></span></div></div>');
    const scrub = $('.scrub', el), fill = $('.fill', el), knob = $('.knob', el), tc = $('.tc', el), playBtn = $('[data-a=play]', el), rateSel = $('[data-a=rate]', el);
    const upd = () => {
      const t = player.time(), d = player.duration() || 1, p = Math.min(1, t / d) * 100;
      fill.style.width = p + '%'; knob.style.left = p + '%';
      tc.innerHTML = U.fmtTime(t) + ' <small>/ ' + U.fmtTime(player.duration()) + '</small>' + (opts.clock ? ' <small>· ' + opts.clock(t) + '</small>' : '');
    };
    player.on('time', upd).on('meta', upd);
    player.on('state', () => { playBtn.innerHTML = player.playing() ? I.pause : I.play; });
    player.on('play', () => { playBtn.innerHTML = I.pause; });
    player.on('rate', r => { rateSel.value = String(r); });
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const s = typeof opts.skipLong === 'function' ? opts.skipLong() : opts.skipLong || 10; // valor atual de Ajustes
      ({ back: () => player.skip(-s), fwd: () => player.skip(s), stepb: () => player.step(-1), stepf: () => player.step(1), play: () => player.toggle() }[a.dataset.a] || (() => { }))();
    });
    rateSel.onchange = () => player.rate(parseFloat(rateSel.value));
    let drag = false;
    const seekAt = e => { const r = scrub.getBoundingClientRect(); player.seek(U.clamp((e.clientX - r.left) / r.width, 0, 1) * player.duration()); };
    scrub.addEventListener('pointerdown', e => { drag = true; scrub.setPointerCapture(e.pointerId); seekAt(e); });
    scrub.addEventListener('pointermove', e => { if (drag) seekAt(e); });
    scrub.addEventListener('pointerup', () => { drag = false; });
    el.setMarks = marks => { // [{t, color}]
      const d = player.duration() || 1;
      $('.marks', el).innerHTML = marks.map(m => '<i class="mk" style="left:' + (m.t / d * 100) + '%;background:' + m.color + '"></i>').join('');
    };
    el.extra = $('[data-extra]', el);
    upd();
    return el;
  }
  function nextRate(r, dir) { const i = RATES.indexOf(r); return RATES[U.clamp((i < 0 ? 4 : i) + dir, 0, RATES.length - 1)]; }

  /* ---------- visualizador de clipes (busca, Matrix, campo, números) ---------- */
  async function clipViewer(clips, title) {
    if (!clips.length) return UI.toast('Nenhum lance para mostrar');
    const S = Ozzy.store;
    const body = h('<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;height:100%;min-height:0">' +
      '<div style="display:flex;flex-direction:column;min-height:0"><div class="pv" style="flex:1;position:relative;background:#000;min-height:200px"></div><div class="tp"></div></div>' +
      '<div style="display:flex;flex-direction:column;min-height:0;gap:8px"><div class="row"><label class="chk small"><input type="checkbox" checked data-auto> Seguir para o próximo</label><span class="spacer"></span><span class="muted small cnt"></span></div><div class="cl" style="overflow:auto;flex:1;display:flex;flex-direction:column;gap:3px"></div>' +
      '<div class="row wrap"><button class="btn sm" data-pl>' + I.list + 'Enviar para playlist</button><button class="btn sm" data-csv>' + I.download + 'CSV</button></div></div></div>');
    let player, idx = 0, drawLayer;
    const list = $('.cl', body);
    clips.forEach((c, i) => {
      const it = h('<div class="pli" data-i="' + i + '"><span class="num small muted">' + (i + 1) + '</span><i class="swatch" style="background:' + (c.color || '#888') + ';height:28px;width:4px"></i><div><div>' + U.esc(c.label) + '</div><div class="sub">' + U.esc(c.sub || '') + '</div></div><span class="num small">' + U.fmtTime(c.end - c.start, { noDec: true }) + '</span></div>');
      it.onclick = () => go(i);
      list.appendChild(it);
    });
    $('.cnt', body).textContent = clips.length + ' lances';
    async function go(i) {
      idx = U.clamp(i, 0, clips.length - 1);
      const c = clips[idx], old = $('.pv .verr', body); if (old) old.remove();
      $$('.pli', list).forEach(e => e.classList.toggle('on', +e.dataset.i === idx));
      const it = $('.pli.on', list); if (it) it.scrollIntoView({ block: 'nearest' });
      const p = c.projectId ? await S.loadProject(c.projectId) : S.project;
      await player.setSources(p ? p.videos : [], { noVideo: !p || !p.videos.length });
      drawLayer.project = p;
      const start = () => player.playRange(c.start, c.end, { onEnd: () => { if ($('[data-auto]', body).checked && idx < clips.length - 1) go(idx + 1); } });
      if (player.master && player.master.readyState < 1) player.master.addEventListener('loadedmetadata', start, { once: true }); else start();
    }
    UI.modal({ title: title || 'Lances', size: 'xl', body, focus: false, onOpen: () => {
      player = new Player($('.pv', body), { drawings: () => drawLayer ? drawLayer.visibleList() : [] });
      drawLayer = Ozzy.draw ? new Ozzy.draw.Layer(player, { readonly: true, list: () => (drawLayer.project && drawLayer.project.drawings) || [] }) : null;
      player.on('error', e => { const old = $('.pv .verr', body); if (old) old.remove(); $('.pv', body).appendChild(h('<div class="verr" style="position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;background:rgba(5,9,14,.85)"><div><h3>O vídeo não abriu</h3><p class="muted">"' + U.esc(e.name || e.path) + '" foi movido, apagado ou está num formato que o programa não lê. Abra a partida em Análise para localizar o arquivo.</p></div></div>')); });
      const tp = transport(player, {});
      $('.tp', body).appendChild(tp);
      tp.extra.innerHTML = '<button class="btn ghost icon" data-prev title="Lance anterior">' + I.prev + '</button><button class="btn ghost icon" data-next title="Próximo lance">' + I.next + '</button>';
      $('[data-prev]', tp).onclick = () => go(idx - 1); $('[data-next]', tp).onclick = () => go(idx + 1);
      body._key = e => { if (e.key === ' ') { e.preventDefault(); player.toggle(); } };
      document.addEventListener('keydown', body._key);
      go(0);
    }, onClose: () => { document.removeEventListener('keydown', body._key); if (player) player.destroy(); } });
    $('[data-pl]', body).onclick = () => Ozzy.playlists.addClips(clips);
    $('[data-csv]', body).onclick = () => Ozzy.exporter.clipsCSV(clips, title);
  }
  /** converte instâncias em clipes do visualizador */
  function clipsFrom(instances, project) {
    const S = Ozzy.store; project = project || S.project;
    return instances.map(i => {
      const pl = S.playerLabel(i.player);
      return { projectId: project ? project.id : '', instanceId: i.id, start: i.start, end: i.end, color: Ozzy.model.rowColor(project, i.code),
        label: i.code + (pl ? ' — ' + pl : ''), sub: (project && S.project && project.id !== S.project.id ? project.title + ' · ' : '') + U.fmtTime(i.start, { noDec: true }) + ((i.labels || []).length ? ' · ' + i.labels.map(l => l.text).join(', ') : ''), code: i.code };
    });
  }

  Ozzy.Player = Player;
  Ozzy.player = { transport, nextRate, clipViewer, clipsFrom, RATES };
})();
