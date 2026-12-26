// Teste do desenvolvedor (só roda com --ozzy-shot): narração e imagem guardadas em arquivo (file://) entram na exportação?
(async () => {
  const B = Ozzy.bridge, w = ms => new Promise(r => setTimeout(r, ms)), R = {};
  // narração de teste: tom de 440 Hz gravado por 1,5 s
  const ac0 = new AudioContext(), osc = ac0.createOscillator(), dst = ac0.createMediaStreamDestination(); osc.connect(dst); osc.start();
  const mr = new MediaRecorder(dst.stream), ch = []; mr.ondataavailable = e => ch.push(e.data); mr.start(); await w(1500); mr.stop(); await new Promise(r => mr.onstop = r); osc.stop(); ac0.close();
  const narr = await B.mediaSave('teste-narracao.webm', new Uint8Array(await new Blob(ch).arrayBuffer()));
  // imagem de teste
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#F2C230'; x.fillRect(0, 0, 320, 180);
  const img = await B.mediaSave('teste-imagem.png', new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()));
  async function audioPeak(cross) {
    const a = new Audio(); if (cross) a.crossOrigin = 'anonymous'; a.src = B.media(narr);
    try { await new Promise((ok, no) => { a.oncanplay = ok; a.onerror = () => no(new Error('não carregou')); }); } catch (e) { return e.message; }
    const ac = new AudioContext(), s = ac.createMediaElementSource(a), an = ac.createAnalyser(); s.connect(an);
    const buf = new Float32Array(an.fftSize); let peak = 0; await a.play();
    for (let k = 0; k < 8; k++) { await w(100); an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); }
    a.pause(); ac.close(); return +peak.toFixed(3);
  }
  async function imageOk(cross) {
    const im = new Image(); if (cross) im.crossOrigin = 'anonymous'; im.src = B.media(img);
    try { await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('não carregou')); }); } catch (e) { return e.message; }
    const cv = document.createElement('canvas'); cv.width = 10; cv.height = 10; const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, 10, 10);
    try { cx.getImageData(0, 0, 1, 1); return 'ok (canvas não bloqueado)'; } catch (e) { return 'canvas bloqueado: ' + e.name; }
  }
  async function videoLoads(cross) {
    const v = document.createElement('video'); if (cross) v.crossOrigin = 'anonymous'; v.src = Ozzy.workspace.player.master.src;
    try { await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('não carregou')); }); return 'ok'; } catch (e) { return e.message; }
  }
  R.narracaoSemCrossOrigin = await audioPeak(false);
  R.narracaoComCrossOrigin = await audioPeak(true);
  R.imagemSemCrossOrigin = await imageOk(false);
  R.imagemComCrossOrigin = await imageOk(true);
  R.videoComCrossOrigin = await videoLoads(true);
  // exportação completa (cartão de imagem + clipe com narração), gravando na memória
  let out = null; const sv = { o: B.streamOpen, w: B.streamWrite, c: B.streamClose, a: B.streamAbort, r: B.streamReset };
  B.streamOpen = async n => ({ name: n, chunks: [] }); B.streamReset = async h => { h.chunks = []; }; B.streamWrite = async (h, b, pos) => { if (pos == null) { h.chunks.push(b); return; } for (const c of h.chunks) { if (pos < c.length) { c.set(b, pos); return; } pos -= c.length; } }; B.streamClose = async (h, m) => { out = new Blob(h.chunks, { type: m }); return h.name; }; B.streamAbort = async () => true;
  try {
    const prog = { cancelled: false, preview: document.createElement('canvas'), set() { }, close() { } };
    await Ozzy.exporter.render([{ type: 'image', img, dur: 1 }, { type: 'clip', path: Ozzy.store.project.videos[0].path, start: 30, end: 32, drawings: [], label: 'teste', narration: narr }], { q: 'baixa', audio: true, draw: true, cap: true }, 'x.mp4', '', prog, 1, 1);
    const v = document.createElement('video'); v.src = URL.createObjectURL(out); await new Promise(r => v.onloadedmetadata = r);
    let d = v.duration; if (!isFinite(d)) { v.currentTime = 1e9; await new Promise(r => v.ondurationchange = r); d = v.duration; }
    // o quadro do cartão de imagem saiu amarelo?
    v.currentTime = 0.5; await new Promise(r => v.onseeked = r);
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 9; const cx = cv.getContext('2d'); cx.drawImage(v, 0, 0, 16, 9); const px = cx.getImageData(8, 4, 1, 1).data;
    R.exportacao = { duracao: +d.toFixed(2), esperado: '1 s de imagem + 2 s de clipe = ~3 s', corDoCartao: [px[0], px[1], px[2]].join(','), tamanhoKB: Math.round(out.size / 1024), modo: Ozzy.exporter.lastMode };
  } catch (e) { R.exportacao = 'erro: ' + e.message; }
  Object.assign(B, { streamOpen: sv.o, streamWrite: sv.w, streamClose: sv.c, streamAbort: sv.a, streamReset: sv.r });
  return JSON.stringify(R);
})()
