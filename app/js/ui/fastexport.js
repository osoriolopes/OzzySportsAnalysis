/* Exportação rápida: lê os quadros direto do MP4, desenha e codifica sem esperar o tempo do vídeo passar.
 * prepare() devolve null quando algum arquivo ou codificador não serve; nesse caso o exportador usa o modo em tempo real. */
(function () {
  const U = Ozzy.util, B = Ozzy.bridge, MP = Ozzy.mp4;
  const FPS = 30, RATE = 48000, PER = RATE / FPS, SLICE = 60; // 1600 amostras de som por quadro; trabalha de 2 em 2 segundos
  const once = (t, ev) => new Promise(r => t.addEventListener(ev, r, { once: true }));

  /** leitura em blocos de 2 MB: pedir quadro por quadro ao disco seria lento */
  function blocks(file) {
    let at = 0, buf = new Uint8Array(0);
    return async (off, size) => {
      if (off < at || off + size > at + buf.length) { at = off; buf = await file.read(off, Math.max(size, 2 << 20)); }
      if (off + size > at + buf.length) throw new Error('o arquivo de vídeo terminou antes do esperado');
      return buf.subarray(off - at, off - at + size);
    };
  }
  const videoCfg = t => Object.assign({ codec: t.codec, codedWidth: t.width, codedHeight: t.height }, t.description ? { description: t.description } : {});
  const audioCfg = t => Object.assign({ codec: t.codec, sampleRate: t.sampleRate, numberOfChannels: t.channels }, t.description ? { description: t.description } : {});

  /** um arquivo de origem: quadros e som em qualquer ponto */
  class Source {
    static async open(path, sound) {
      const file = await B.openVideo(path);
      try {
        const tracks = (await MP.parseMp4(file)).tracks, v = tracks.find(t => t.type === 'video'), a = tracks.find(t => t.type === 'audio');
        if (!v || v.rotated || v.edited || !v.square || !(await VideoDecoder.isConfigSupported(videoCfg(v))).supported) throw new Error('vídeo não serve para o modo rápido');
        if (sound && a && (a.edited || !(await AudioDecoder.isConfigSupported(audioCfg(a))).supported)) throw new Error('som não serve para o modo rápido');
        return Object.assign(new Source(), { file, v, a: sound ? a : null });
      } catch (e) { file.close(); throw e; }
    }
    /** quadros em ordem a partir de t0: devolve frameAt(t), que dá o quadro mostrado no segundo t (t só cresce) */
    frames(t0, t1) {
      const v = this.v, read = blocks(this.file); let [k, end] = MP.rangeOf(v, t0, t1), out = [], want = t0 * 1e6, done = false, ending = false, err = null, wake = null;
      const ping = () => { if (wake) { wake(); wake = null; } };
      const dec = new VideoDecoder({ output: f => { while (out.length && f.timestamp <= want) out.shift().close(); out.push(f); ping(); }, error: e => { err = e; ping(); } });
      dec.addEventListener('dequeue', ping); dec.configure(videoCfg(v));
      const frameAt = async t => {
        want = t * 1e6 + 500; // meio milésimo de folga nos arredondamentos
        for (;;) {
          if (err) throw err;
          while (out.length > 1 && out[1].timestamp <= want) out.shift().close();
          if (out.length > 1 || done) return out[0] || null;
          if (k < end) {
            if (dec.decodeQueueSize > 6) { await new Promise(r => { wake = r; }); continue; }
            const data = await read(v.off[k], v.size[k]);
            if (err) throw err;
            dec.decode(new EncodedVideoChunk({ type: v.key[k] ? 'key' : 'delta', timestamp: Math.round(v.pts[k] * 1e6), duration: Math.round(v.dur[k] * 1e6), data })); k++;
          } else {
            // o fim não pode ser esperado aqui parado: a placa de vídeo só entrega os últimos quadros se os anteriores forem devolvidos
            if (!ending) { ending = true; dec.flush().then(() => { done = true; ping(); }, e => { err = err || e; ping(); }); }
            await new Promise(r => { wake = r; });
          }
        }
      };
      return { frameAt, close() { out.forEach(f => f.close()); out = []; if (dec.state !== 'closed') dec.close(); } };
    }
    /** som de t0 a t1 já descomprimido: {t (início), rate, ch: [Float32Array]} ou null */
    async sound(t0, t1) {
      const a = this.a; if (!a || t0 >= a.pts[a.count - 1] + a.dur[a.count - 1]) return null;
      let lo = 0, hi = a.count - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a.pts[m] <= t0) lo = m; else hi = m - 1; }
      const from = Math.max(0, lo - 3); let to = lo; while (to < a.count && a.pts[to] <= t1) to++; // 3 pacotes antes: o AAC precisa deles para começar limpo
      const parts = []; let err = null;
      const dec = new AudioDecoder({ output: d => { const ch = []; for (let c = 0; c < d.numberOfChannels; c++) { const x = new Float32Array(d.numberOfFrames); d.copyTo(x, { planeIndex: c, format: 'f32-planar' }); ch.push(x); } parts.push({ t: d.timestamp / 1e6, rate: d.sampleRate, ch }); d.close(); }, error: e => { err = e; } });
      try {
        dec.configure(audioCfg(a)); this._read = this._read || blocks(this.file);
        for (let k = from; k < to; k++) dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(a.pts[k] * 1e6), duration: Math.round(a.dur[k] * 1e6), data: await this._read(a.off[k], a.size[k]) }));
        await dec.flush(); if (err) throw err;
      } finally { if (dec.state !== 'closed') dec.close(); }
      if (!parts.length) return null;
      const rate = parts[0].rate, base = parts[0].t, nc = parts[0].ch.length, last = parts[parts.length - 1];
      const ch = Array.from({ length: nc }, () => new Float32Array(Math.ceil((last.t - base) * rate) + last.ch[0].length + 64)); let next = 0;
      for (const p of parts) { let at = Math.round((p.t - base) * rate); if (Math.abs(at - next) < rate * 0.01) at = next; p.ch.forEach((x, c) => { if (c < nc && at >= 0) ch[c].set(x.subarray(0, Math.max(0, ch[c].length - at)), at); }); next = at + p.ch[0].length; }
      return { t: base, rate, ch };
    }
    close() { this.file.close(); }
  }

  /* ---------- codificadores ---------- */
  async function pick(cls, list) { for (const c of list) { try { if ((await cls.isConfigSupported(c)).supported) return c; } catch (e) { } } return null; }
  const vEnc = (W, H, bitrate) => pick(VideoEncoder, ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'].map(codec => ({ codec, width: W, height: H, bitrate, framerate: FPS, avc: { format: 'avc' } })));
  const aEnc = () => pick(AudioEncoder, [{ codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 }]);
  const pcm = (l, r, at) => { const d = new Float32Array(l.length * 2); d.set(l); d.set(r, l.length); return new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: l.length, numberOfChannels: 2, timestamp: Math.round(at / RATE * 1e6), data: d }); };
  /** atraso do codificador de som (amostras de silêncio que ele põe no começo): medido com um estalo; varia entre computadores */
  let delayP = null;
  function encoderDelay(cfg) {
    return delayP = delayP || (async () => {
      const chunks = []; let desc = null;
      const enc = new AudioEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); chunks.push(d); if (m && m.decoderConfig) desc = m.decoderConfig.description; }, error() { } });
      enc.configure(cfg); const x = new Float32Array(9600), P = 4800; for (let k = 0; k < 960; k++) x[P + k] = Math.sin(k * 0.13) * 0.8; // bipe de 20 ms que começa na amostra 4800
      const a = pcm(x, x, 0); enc.encode(a); a.close(); await enc.flush(); enc.close();
      const got = []; const dec = new AudioDecoder({ output: d => { const y = new Float32Array(d.numberOfFrames); d.copyTo(y, { planeIndex: 0, format: 'f32-planar' }); got.push(...y); d.close(); }, error() { } });
      dec.configure(Object.assign({}, cfg, { description: desc })); chunks.forEach((data, k) => dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: k * 21333, data }))); await dec.flush(); dec.close();
      let best = 0, lag = 0; // onde o bipe decodificado mais se parece com o original
      for (let l = 0; l <= 4096; l++) { let s = 0; for (let k = 0; k < 960; k += 2) s += (got[P + l + k] || 0) * x[P + k]; if (s > best) { best = s; lag = l; } }
      return { delay: lag, asc: desc ? new Uint8Array(desc.buffer ? desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength) : desc) : null };
    })().catch(e => { delayP = null; throw e; });
  }

  /** trechos de um item, em quadros de saída: [{n, t (segundo do original, ou null para cartão), hold}] */
  function partsOf(it, opts) {
    if (it.type !== 'clip') return [{ n: Math.max(1, Math.round((it.dur || 4) * FPS)), t: null }];
    const holds = !opts.draw ? [] : it.drawings.filter(d => d.pause > 0 && d.t > it.start - 0.5 && d.t < it.end).map(d => ({ t: Math.max(d.t, it.start), sec: d.pause })).sort((a, b) => a.t - b.t);
    const out = []; let t = it.start;
    const play = to => { const n = Math.round((to - t) * FPS); if (n > 0) out.push({ n, t }); t = to; };
    for (const h of holds) { play(h.t); out.push({ n: Math.max(1, Math.round(h.sec * FPS)), t: h.t, hold: true }); }
    play(it.end); if (!out.length) out.push({ n: 1, t: it.start });
    return out;
  }

  /** null = não dá para usar o modo rápido com estes itens neste computador */
  async function prepare(items, opts, W, H, bitrate) {
    if (!window.VideoEncoder || !window.VideoDecoder || !window.AudioEncoder || !window.OffscreenCanvas) return null;
    const sources = new Map(), close = () => { for (const s of sources.values()) s.close(); };
    try {
      const vc = await vEnc(W, H, bitrate), ac = opts.audio ? await aEnc() : null; if (!vc || (opts.audio && !ac)) return null;
      const aac = ac ? await encoderDelay(ac) : null; if (ac && !aac.asc) return null;
      for (const it of items) if (it.type === 'clip' && !sources.has(it.path)) sources.set(it.path, await Source.open(it.path, opts.audio));
      const plan = items.map(it => ({ it, parts: partsOf(it, opts) }));
      return { sources, vc, ac, aac, plan, frames: U.sum(plan, p => U.sum(p.parts, x => x.n)), close };
    } catch (e) { console.info('Exportação em tempo real: ' + e.message); close(); return null; }
  }

  /** run com vigia: se o codificador ou o decodificador parar de responder, dá erro (e o exportador recomeça em tempo real) */
  function run(p, o) {
    let last = performance.now(), dead = false, timer; const beat = () => { last = performance.now(); if (dead) throw new Error('exportação encerrada'); };
    const job = encode(p, Object.assign({}, o, { beat, write: async (b, pos) => { beat(); await o.write(b, pos); last = performance.now(); } }));
    const stall = new Promise((ok, no) => { timer = setInterval(() => { if (o.state.cancelled) { dead = true; ok(false); } else if (performance.now() - last > Ozzy.fastExport.stallMs) { dead = true; no(new Error('o codificador parou de responder')); } }, 200); });
    job.catch(() => { }); return Promise.race([job, stall]).finally(() => { dead = true; clearInterval(timer); });
  }
  /** p: resultado de prepare; paint(item, t, quadro) desenha no canvas; write(bytes, pos); state: {cancelled}; onProgress(0–1, item) */
  async function encode(p, o) {
    const { canvas, paint, state, onProgress, beat } = o; let pend = [], size = 0, err = null, chain = Promise.resolve();
    // junta pedaços pequenos antes de mandar gravar; um erro de gravação é marcado para não ser confundido com falha do codificador
    const send = async (b, pos) => { try { await o.write(b, pos); } catch (e) { e.gravacao = true; throw e; } };
    const flush = async () => { if (!size) return; const b = new Uint8Array(size); let k = 0; for (const x of pend) { b.set(x, k); k += x.length; } pend = []; size = 0; await send(b); };
    const w = MP.createMp4Writer(async (b, pos) => { if (pos != null) { await flush(); return send(b, pos); } pend.push(b); size += b.length; if (size > 1 << 20) await flush(); });
    const vt = w.addVideo({ width: canvas.width, height: canvas.height }), at = p.ac ? w.addAudio({ sampleRate: RATE, channels: 2, asc: p.aac.asc, delay: p.aac.delay }) : null;
    const queue = f => { chain = chain.then(f); chain.catch(e => { err = err || e; }); };
    const bytes = c => { const d = new Uint8Array(c.byteLength); c.copyTo(d); return d; };
    const ve = new VideoEncoder({ output: (c, m) => { const d = bytes(c), t = c.timestamp / 1e6, key = c.type === 'key'; if (m && m.decoderConfig && m.decoderConfig.description && !vt.avcC) { const x = m.decoderConfig.description; vt.avcC = new Uint8Array(ArrayBuffer.isView(x) ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)); } queue(() => vt.add(d, Math.round(t * FPS) / FPS, 1 / FPS, key)); }, error: e => { err = err || e; } });
    const ae = p.ac ? new AudioEncoder({ output: c => { const d = bytes(c); queue(() => at.add(d, 1024 / RATE)); }, error: e => { err = err || e; } }) : null;
    let n = 0, reader = null;
    try {
      ve.configure(p.vc); if (ae) ae.configure(p.ac);
      await w.start();
      for (const { it, parts } of p.plan) {
        const src = it.type === 'clip' ? p.sources.get(it.path) : null, voice = ae && it.narration ? await loadVoice(it.narration) : null; let played = 0;
        reader = src ? src.frames(it.start, it.end) : null;
        for (const part of parts) for (let k = 0; k < part.n; k += SLICE) {
          const m = Math.min(SLICE, part.n - k);
          if (ae) { const [l, r] = src && !part.hold ? await mix(src, part.t + k / FPS, m, voice, (played + k) / FPS) : [new Float32Array(m * PER), new Float32Array(m * PER)]; const d = pcm(l, r, n * PER); ae.encode(d); d.close(); }
          for (let j = 0; j < m; j++, n++) {
            if (state.cancelled) return false; beat();
            const t = part.t == null ? null : part.hold ? part.t : part.t + (k + j) / FPS;
            if (!(part.hold || part.t == null) || !k && !j) { const f = reader ? await reader.frameAt(t) : null; if (f) { f.videoWidth = f.displayWidth; f.videoHeight = f.displayHeight; } paint(it, t, f); } // imagem parada: desenha uma vez só
            const frame = new VideoFrame(canvas, { timestamp: Math.round(n / FPS * 1e6), duration: Math.round(1e6 / FPS) });
            ve.encode(frame, { keyFrame: n % (FPS * 2) === 0 }); frame.close();
            while (ve.encodeQueueSize > 6 && !err) await once(ve, 'dequeue');
            if (err) throw err;
          }
          await chain; onProgress(n / p.frames, it);
        }
        for (const part of parts) if (!part.hold) played += part.n;
        if (reader) { reader.close(); reader = null; }
      }
      await ve.flush(); if (ae) await ae.flush(); await chain; if (err) throw err;
      await w.finish(); await flush();
      return true;
    } finally { if (reader) reader.close(); if (ve.state !== 'closed') ve.close(); if (ae && ae.state !== 'closed') ae.close(); }
  }
  async function loadVoice(ref) {
    try { const r = await fetch(B.media(ref)); return await new OfflineAudioContext(2, RATE, RATE).decodeAudioData(await r.arrayBuffer()); }
    catch (e) { const el = new Error('a narração não pôde ser lida no modo rápido: ' + e.message); throw el; } // o modo em tempo real ainda pode tocá-la
  }
  /** mistura o som do jogo (a partir de t) com a narração (a partir de at); m quadros */
  async function mix(src, t, m, voice, at) {
    const s = await src.sound(t - 0.05, t + m / FPS + 0.05); if (!s && !voice) return [new Float32Array(m * PER), new Float32Array(m * PER)];
    const c = new OfflineAudioContext(2, m * PER, RATE);
    if (s) {
      const b = c.createBuffer(s.ch.length, s.ch[0].length, s.rate); s.ch.forEach((x, k) => b.copyToChannel(x, k));
      const n = c.createBufferSource(), g = c.createGain(); n.buffer = b; g.gain.value = voice ? 0.3 : 1; n.connect(g).connect(c.destination); n.start(Math.max(0, s.t - t), Math.max(0, t - s.t));
    }
    if (voice && at < voice.duration) { const n = c.createBufferSource(); n.buffer = voice; n.connect(c.destination); n.start(0, at); }
    const r = await c.startRendering(); return [r.getChannelData(0), r.getChannelData(1)];
  }
  Ozzy.fastExport = { Source, prepare, run, partsOf, stallMs: 30000 };
})();
