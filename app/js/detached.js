/* Janela destacada: espelha o vídeo e os desenhos da janela principal (segundo monitor ou TV) */
(function () {
  const v = document.querySelector('video'), msg = document.querySelector('p'), cv = document.querySelector('canvas'), ctx = cv.getContext('2d');
  let last = null, shown = null, frame = 0; // shown = tempo do quadro na tela; frame = quantos quadros já passaram
  const time = () => (shown != null && Math.abs(v.currentTime - shown) < 0.1 ? shown : v.currentTime) - ((last && last.offset) || 0);
  function contentRect() {
    const W = innerWidth, H = innerHeight;
    if (!v.videoWidth) return { x: 0, y: 0, w: W, h: H };
    const k = Math.min(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }
  function drawOverlay() {
    const r = contentRect(), dpr = devicePixelRatio || 1;
    Object.assign(cv.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    if (cv.width !== Math.round(r.w * dpr) || cv.height !== Math.round(r.h * dpr)) { cv.width = Math.round(r.w * dpr); cv.height = Math.round(r.h * dpr); }
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const d of (last && last.drawings) || []) { try { Ozzy.draw.render(ctx, d, cv.width, cv.height, v, { t: time(), frame }); } catch (e) { } }
  }
  window.ozzyNative.on('player-sync', s => {
    if (!s || !s.src) return;
    const drawings = 'drawings' in s ? s.drawings : (last && last.drawings) || [];
    last = Object.assign(s, { drawings });
    if (v.getAttribute('src') !== s.src) { v.setAttribute('src', s.src); if (msg) msg.remove(); }
    const target = s.t + (s.offset || 0);
    // pausado: alinhamento exato (quadro a quadro); tocando: só corrige diferenças grandes, para não travar a imagem
    const tol = s.playing ? 0.3 : 0.004;
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - target) > tol) v.currentTime = target;
    if (v.playbackRate !== s.rate) v.playbackRate = s.rate;
    if (s.playing && v.paused) v.play().catch(() => { }); else if (!s.playing && !v.paused) v.pause();
    drawOverlay();
  });
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function cb(now, m) { shown = m.mediaTime; frame++; drawOverlay(); v.requestVideoFrameCallback(cb); });
  addEventListener('resize', drawOverlay);
  // redesenha a cada quadro durante o play (a lupa mostra a imagem em movimento)
  (function loop() { if (!v.paused) drawOverlay(); requestAnimationFrame(loop); })();
  v.addEventListener('seeked', drawOverlay);
  document.addEventListener('dblclick', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
})();
