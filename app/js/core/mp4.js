/* OzzySportsAnalysis — leitura e gravação de MP4 (UMD: navegador e Node). Usado pela exportação rápida:
 * parseMp4 acha onde está cada quadro (arquivos comuns e os gravados em fragmentos pela captura ao vivo);
 * createMp4Writer monta o arquivo exportado. Os tempos são sempre em segundos, na mesma linha do tempo do <video>. */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.mp4 = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  const hex = n => (n < 16 ? '0' : '') + n.toString(16);

  /* ---------- leitura ---------- */
  class View {
    constructor(b) { this.b = b; this.d = new DataView(b.buffer, b.byteOffset, b.byteLength); }
    u8(o) { return this.d.getUint8(o); } u16(o) { return this.d.getUint16(o); } u32(o) { return this.d.getUint32(o); } i32(o) { return this.d.getInt32(o); }
    u64(o) { return this.u32(o) * 4294967296 + this.u32(o + 4); } i64(o) { return this.i32(o) * 4294967296 + this.u32(o + 4); }
    type(o) { return String.fromCharCode(this.b[o], this.b[o + 1], this.b[o + 2], this.b[o + 3]); }
    sub(a, b) { return new View(this.b.subarray(a, b)); }
    get len() { return this.b.length; }
    /** caixas entre a e o fim: [{type, v (conteúdo)}] */
    boxes(a) {
      const out = []; let o = a || 0;
      while (o + 8 <= this.len) {
        let s = this.u32(o), h = 8; if (s === 1) { s = this.u64(o + 8); h = 16; } else if (s === 0) s = this.len - o;
        if (s < h || o + s > this.len) break;
        out.push({ type: this.type(o + 4), v: this.sub(o + h, o + s) }); o += s;
      }
      return out;
    }
    box(...path) { let v = this; for (const t of path) { const f = v && v.boxes().find(x => x.type === t); if (!f) return null; v = f.v; } return v; }
  }
  /** descrição dentro de "esds": tipo do som e configuração do AAC */
  function esds(v) {
    let o = 4, oti = 0, asc = null;
    const len = () => { let n = 0, c; do { c = v.u8(o++); n = n * 128 + (c & 127); } while (c & 128); return n; };
    while (o < v.len) {
      const tag = v.u8(o++), n = len();
      if (tag === 3) { const f = v.u8(o + 2); o += 3; if (f & 128) o += 2; if (f & 64) o += 1 + v.u8(o); if (f & 32) o += 2; }
      else if (tag === 4) { oti = v.u8(o); o += 13; }
      else { if (tag === 5) asc = v.b.slice(o, o + n); o += n; }
    }
    return { oti, asc };
  }
  function sampleEntry(type, stsd) {
    const e = stsd.boxes(8)[0]; if (!e) return null;
    if (type === 'video') {
      const w = e.v.u16(24), h = e.v.u16(26), kids = e.v.boxes(78), get = t => (kids.find(x => x.type === t) || {}).v, pasp = get('pasp');
      const o = { width: w, height: h, square: !pasp || pasp.u32(0) === pasp.u32(4) };
      const avc = get('avcC'), hvc = get('hvcC'), vpc = get('vpcC'), av1 = get('av1C');
      if (avc) return Object.assign(o, { codec: 'avc1.' + hex(avc.u8(1)) + hex(avc.u8(2)) + hex(avc.u8(3)), description: avc.b.slice() });
      if (hvc) {
        const p = hvc.u8(1); let c = hvc.u32(2), r = 0; for (let k = 0; k < 32; k++) { r = (r << 1) | (c & 1); c >>>= 1; }
        let s = 'hvc1.' + ['', 'A', 'B', 'C'][p >> 6] + (p & 31) + '.' + (r >>> 0).toString(16) + '.' + (p & 32 ? 'H' : 'L') + hvc.u8(12);
        let last = 6; while (last > 0 && !hvc.u8(5 + last)) last--; for (let k = 1; k <= last; k++) s += '.' + hvc.u8(5 + k).toString(16);
        return Object.assign(o, { codec: s, description: hvc.b.slice() });
      }
      if (vpc) return Object.assign(o, { codec: (e.type === 'vp08' ? 'vp08' : 'vp09') + '.' + [vpc.u8(4), vpc.u8(5), vpc.u8(6) >> 4].map(x => String(x).padStart(2, '0')).join('.') });
      if (av1) { const a = av1.u8(1), b = av1.u8(2); return Object.assign(o, { codec: 'av01.' + (a >> 5) + '.' + String(a & 31).padStart(2, '0') + (b & 128 ? 'H' : 'M') + '.' + (b & 64 ? '10' : '08') }); }
      return Object.assign(o, { codec: e.type });
    }
    const ver = e.v.u16(8), kids = e.v.boxes(ver === 1 ? 44 : 28), o = { channels: e.v.u16(16), sampleRate: e.v.u32(24) / 65536 };
    let es = kids.find(x => x.type === 'esds'); const wave = kids.find(x => x.type === 'wave'); if (!es && wave) es = wave.v.boxes().find(x => x.type === 'esds');
    if (e.type === 'mp4a' && es) { const d = esds(es.v); if (d.oti === 0x6b || d.oti === 0x69) return Object.assign(o, { codec: 'mp3' }); if (d.asc) { let a = d.asc[0] >> 3; if (a === 31) a = 32 + ((d.asc[0] & 7) << 3 | d.asc[1] >> 5); return Object.assign(o, { codec: 'mp4a.40.' + a, description: d.asc }); } }
    if (e.type === 'Opus') return Object.assign(o, { codec: 'opus', sampleRate: 48000 });
    return Object.assign(o, { codec: e.type });
  }
  /** listas que crescem sem criar um objeto por quadro (uma partida tem centenas de milhares) */
  class Col { constructor(T) { this.T = T; this.a = new T(1024); this.n = 0; } push(v) { if (this.n === this.a.length) { const b = new this.T(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } done() { return this.a.subarray(0, this.n); } }

  function trackFrom(trak, movieScale) {
    const tk = trak.box('tkhd'), md = trak.box('mdia', 'mdhd'), hd = trak.box('mdia', 'hdlr'), st = trak.box('mdia', 'minf', 'stbl');
    if (!tk || !md || !hd || !st) return null;
    const kind = { vide: 'video', soun: 'audio' }[hd.type(8)]; if (!kind) return null;
    const v1 = tk.u8(0) === 1, id = tk.u32(v1 ? 20 : 12), mo = v1 ? 52 : 40, e = sampleEntry(kind, st.box('stsd')); if (!e) return null;
    const t = Object.assign({ id, type: kind, scale: md.u32(md.u8(0) === 1 ? 20 : 12), shift: 0 }, e, { c: { off: new Col(Float64Array), size: new Col(Uint32Array), dts: new Col(Float64Array), pts: new Col(Float64Array), dur: new Col(Float64Array), key: new Col(Uint8Array) } });
    t.rotated = kind === 'video' && !(tk.i32(mo) === 65536 && tk.i32(mo + 4) === 0 && tk.i32(mo + 12) === 0 && tk.i32(mo + 16) === 65536);
    // lista de edição: pausa no começo e início dentro da faixa
    const el = trak.box('edts', 'elst');
    if (el) { const w = el.u8(0) === 1, n = el.u32(4); let o = 8, used = 0; for (let k = 0; k < n; k++) { const dur = w ? el.u64(o) : el.u32(o), mt = w ? el.i64(o + 8) : el.i32(o + 4); o += w ? 20 : 12; if (mt === -1) { if (!used) t.shift += dur / movieScale; } else { if (used++) t.edited = true; else t.shift -= mt / t.scale; } } }
    const stsz = st.box('stsz'), stsc = st.box('stsc'), co = st.box('stco') || st.box('co64'), wide = !st.box('stco'), stts = st.box('stts'), ctts = st.box('ctts'), stss = st.box('stss');
    const n = stsz ? stsz.u32(8) : 0; if (!n) return t;
    const fixed = stsz.u32(4), chunks = co.u32(4), runs = stsc.u32(4), sync = stss ? new Set(Array.from({ length: stss.u32(4) }, (_, k) => stss.u32(8 + k * 4))) : null;
    let ri = 0, s = 0, dts = 0, ti = 0, tl = stts.u32(8), ci = 0, cl = ctts ? ctts.u32(8) : 0;
    for (let c = 1; c <= chunks && s < n; c++) {
      while (ri + 1 < runs && stsc.u32(8 + (ri + 1) * 12) <= c) ri++;
      let off = wide ? co.u64(8 + (c - 1) * 8) : co.u32(8 + (c - 1) * 4);
      for (let k = stsc.u32(12 + ri * 12); k > 0 && s < n; k--, s++) {
        const size = fixed || stsz.u32(12 + s * 4);
        while (!tl && ti + 1 < stts.u32(4)) tl = stts.u32(8 + ++ti * 8);
        while (ctts && !cl && ci + 1 < ctts.u32(4)) cl = ctts.u32(8 + ++ci * 8);
        const d = stts.u32(12 + ti * 8), cto = ctts ? ctts.i32(12 + ci * 8) : 0; tl--; cl--;
        add(t, off, size, dts, cto, d, !sync || sync.has(s + 1)); off += size; dts += d;
      }
    }
    t.end = dts; return t;
  }
  function add(t, off, size, dts, cto, dur, key) { const c = t.c; c.off.push(off); c.size.push(size); c.dts.push(dts / t.scale + t.shift); c.pts.push((dts + cto) / t.scale + t.shift); c.dur.push(dur / t.scale); c.key.push(key ? 1 : 0); }

  function fragment(moof, at, tracks, trex) {
    for (const { type, v } of moof.boxes()) {
      if (type !== 'traf') continue;
      const h = v.box('tfhd'), fl = h.u32(0) & 0xffffff, t = tracks.find(x => x.id === h.u32(4)); if (!t) continue;
      const def = Object.assign({ dur: 0, size: 0, flags: 0 }, trex[t.id]); let o = 8, base = at;
      if (fl & 1) { base = h.u64(o); o += 8; } if (fl & 2) o += 4; if (fl & 8) { def.dur = h.u32(o); o += 4; } if (fl & 16) { def.size = h.u32(o); o += 4; } if (fl & 32) def.flags = h.u32(o);
      const td = v.box('tfdt'); let dts = td ? (td.u8(0) === 1 ? td.u64(4) : td.u32(4)) : t.end || 0, pos = base;
      for (const r of v.boxes()) {
        if (r.type !== 'trun') continue;
        const x = r.v, f = x.u32(0) & 0xffffff, n = x.u32(4); let p = 8, first = null;
        if (f & 1) { pos = base + x.i32(p); p += 4; } if (f & 4) { first = x.u32(p); p += 4; }
        for (let k = 0; k < n; k++) {
          let dur = def.dur, size = def.size, flags = k === 0 && first != null ? first : def.flags, cto = 0;
          if (f & 256) { dur = x.u32(p); p += 4; } if (f & 512) { size = x.u32(p); p += 4; } if (f & 1024) { flags = x.u32(p); p += 4; } if (f & 2048) { cto = x.i32(p); p += 4; }
          add(t, pos, size, dts, cto, dur, !(flags & 0x10000)); pos += size; dts += dur;
        }
      }
      t.end = dts;
    }
  }

  /** reader: {size, read(posição, tamanho) → Uint8Array}. Lança erro se o arquivo não puder ser usado. */
  async function parseMp4(reader) {
    let o = 0, tracks = null, trex = {}, ok = false;
    while (o + 8 <= reader.size) {
      const h = new View(await reader.read(o, 16)); if (h.len < 8) break;
      let s = h.u32(0), hl = 8; const type = h.type(4);
      if (s === 1 && h.len >= 16) { s = h.u64(8); hl = 16; } else if (s === 0) s = reader.size - o;
      if (s < hl || !/^[\w ©-]{4}$/.test(type)) break;
      if (type === 'ftyp' || type === 'moov') ok = true;
      if (!ok) break;
      if (type === 'moov') {
        const m = new View(await reader.read(o + hl, s - hl)), mh = m.box('mvhd'), scale = mh.u32(mh.u8(0) === 1 ? 20 : 12);
        tracks = m.boxes().filter(x => x.type === 'trak').map(x => trackFrom(x.v, scale)).filter(Boolean);
        const mx = m.box('mvex'); if (mx) for (const x of mx.boxes()) if (x.type === 'trex') trex[x.v.u32(4)] = { dur: x.v.u32(12), size: x.v.u32(16), flags: x.v.u32(20) };
      } else if (type === 'moof' && tracks) fragment(new View(await reader.read(o + hl, s - hl)), o, tracks, trex);
      o += s;
    }
    if (!tracks) throw new Error('não é um MP4 que dê para ler por partes');
    for (const t of tracks) { for (const k in t.c) t[k] = t.c[k].done(); t.count = t.off.length; delete t.c; }
    tracks = tracks.filter(t => t.count);
    // o <video> começa a contar no primeiro quadro ou som do arquivo
    const min = list => { let m = Infinity; for (let k = 0; k < Math.min(list.length, 64); k++) m = Math.min(m, list[k]); return m; };
    const t0 = tracks.length ? Math.max(0, Math.min(...tracks.map(t => min(t.pts)))) : 0;
    if (t0) for (const t of tracks) for (let k = 0; k < t.count; k++) { t.pts[k] -= t0; t.dts[k] -= t0; }
    return { tracks };
  }

  /** índices [de, até) dos quadros a decodificar para mostrar de t0 a t1 (começa num quadro-chave) */
  function rangeOf(t, t0, t1) {
    let a = 0; for (let k = 0; k < t.count; k++) { if (t.key[k] && t.pts[k] <= t0 + 1e-6) a = k; else if (t.dts[k] > t0) break; }
    let b = a + 1; while (b < t.count && t.dts[b] <= t1 + 1e-6) b++;
    return [a, b];
  }
  /** leitor de arquivo para Node (testes) */
  function fileReader(f) { const fs = require('fs'), size = fs.statSync(f).size; return { size, read: async (o, l) => { const b = Buffer.alloc(Math.min(l, Math.max(0, size - o))), fd = fs.openSync(f, 'r'); try { fs.readSync(fd, b, 0, b.length, o); } finally { fs.closeSync(fd); } return new Uint8Array(b.buffer, b.byteOffset, b.length); } }; }

  /* ---------- gravação ---------- */
  const cat = (...p) => { p = p.flat(9).map(x => x instanceof Uint8Array ? x : typeof x === 'string' ? Uint8Array.from(x, c => c.charCodeAt(0)) : Uint8Array.of(x)); const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of p) { r.set(x, o); o += x.length; } return r; };
  const u16 = (...v) => cat(v.map(x => Uint8Array.of(x >> 8 & 255, x & 255)));
  const u32 = (...v) => { const r = new Uint8Array(v.length * 4), d = new DataView(r.buffer); v.forEach((x, k) => d.setUint32(k * 4, x >>> 0)); return r; };
  const u64 = x => u32(Math.floor(x / 4294967296), x % 4294967296);
  const box = (type, ...p) => { const b = cat(...p); return cat(u32(b.length + 8), type, b); };
  const full = (type, flags, ...p) => box(type, u32(flags), ...p);
  const MATRIX = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000);
  const desc = (tag, ...p) => { const b = cat(...p); return cat(tag, b.length, b); }; // todos têm menos de 128 bytes

  /** write(bytes) acrescenta; write(bytes, posição) regrava. Uso: addVideo/addAudio, start(), faixa.add(...), finish() */
  function createMp4Writer(write) {
    const tracks = []; let pos = 0, mdat = 0;
    const HEAD = box('ftyp', 'isom', u32(512), 'isomiso2avc1mp41');
    const mk = o => {
      const t = Object.assign(o, { id: tracks.length + 1, sizes: [], durs: [], keys: [], chunks: [], per: [], len: 0 }); tracks.push(t);
      t.put = async (data, dur, key) => {
        if (tracks.last !== t) { t.chunks.push(pos); t.per.push(0); tracks.last = t; }
        t.per[t.per.length - 1]++; t.sizes.push(data.length); t.durs.push(dur); t.len += dur; if (key) t.keys.push(t.sizes.length); pos += data.length; await write(data);
      };
      return t;
    };
    function addVideo(o) { // {width, height, avcC}
      const t = mk(Object.assign({ kind: 'video', scale: 90000 }, o));
      return { get avcC() { return t.avcC; }, set avcC(v) { t.avcC = v; }, add: (data, time, dur, key) => { const end = Math.round((time + dur) * t.scale), d = end - t.len; if (d <= 0) throw new Error('quadros fora de ordem'); return t.put(data, d, key); } };
    }
    function addAudio(o) { // {sampleRate, channels, asc, delay (amostras de atraso do codificador)}
      const t = mk(Object.assign({ kind: 'audio', scale: o.sampleRate, delay: 0 }, o));
      return { set asc(v) { t.asc = v; }, add: (data, dur) => t.put(data, Math.round(dur * t.scale), false) };
    }
    async function start() { await write(HEAD); mdat = HEAD.length; await write(cat(u32(1), 'mdat', u64(16))); pos = mdat + 16; }
    function runs(list) { const r = []; for (const x of list) { const l = r[r.length - 1]; if (l && l[1] === x) l[0]++; else r.push([1, x]); } return r; }
    function trak(t, scale) {
      const V = t.kind === 'video', dur = Math.round((t.len - (V ? 0 : t.delay)) / t.scale * scale), stsc = []; t.per.forEach((n, k) => { if (!stsc.length || stsc[stsc.length - 1][1] !== n) stsc.push([k + 1, n]); });
      const entry = V ? box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(t.width, t.height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 65535), box('avcC', t.avcC))
        : box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(t.channels, 16, 0, 0), u32(t.sampleRate * 65536), full('esds', 0, desc(3, u16(t.id), 0, desc(4, 0x40, 0x15, 0, 0, 0, u32(192000, 160000), desc(5, t.asc)), desc(6, 2))));
      const st = runs(t.durs), big = t.chunks.length && t.chunks[t.chunks.length - 1] > 4294967295;
      const list = (a, per) => { const r = new Uint8Array(a.length * per), d = new DataView(r.buffer); a.forEach((x, k) => { if (per === 8) { d.setUint32(k * 8, Math.floor(x / 4294967296)); d.setUint32(k * 8 + 4, x % 4294967296); } else d.setUint32(k * 4, x); }); return r; };
      return box('trak', full('tkhd', 3, u32(0, 0, t.id, 0, dur, 0, 0), u16(0, 0, V ? 0 : 256, 0), MATRIX, u32((t.width || 0) * 65536, (t.height || 0) * 65536)),
        box('edts', full('elst', 0, u32(1, dur, V ? 0 : t.delay, 65536))),
        box('mdia', full('mdhd', 0, u32(0, 0, t.scale, t.len), u16(0x55c4, 0)), full('hdlr', 0, u32(0), V ? 'vide' : 'soun', u32(0, 0, 0), 'Ozzy\0'),
          box('minf', V ? full('vmhd', 1, u32(0, 0)) : full('smhd', 0, u32(0)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box('stbl', full('stsd', 0, u32(1), entry), full('stts', 0, u32(st.length), list(st.flat(), 4)), ...(V ? [full('stss', 0, u32(t.keys.length), list(t.keys, 4))] : []),
              full('stsc', 0, u32(stsc.length), list(stsc.flatMap(([c, n]) => [c, n, 1]), 4)), full('stsz', 0, u32(0, t.sizes.length), list(t.sizes, 4)), big ? full('co64', 0, u32(t.chunks.length), list(t.chunks, 8)) : full('stco', 0, u32(t.chunks.length), list(t.chunks, 4))))));
    }
    async function finish() {
      const used = tracks.filter(t => t.sizes.length), scale = 1000, dur = Math.max(0, ...used.map(t => Math.round((t.len - (t.delay || 0)) / t.scale * scale)));
      await write(box('moov', full('mvhd', 0, u32(0, 0, scale, dur, 65536), u16(256, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)), ...used.map(t => trak(t, scale))));
      await write(u64(pos - mdat), mdat + 8);
    }
    return { addVideo, addAudio, start, finish };
  }
  return { parseMp4, rangeOf, fileReader, createMp4Writer };
});
