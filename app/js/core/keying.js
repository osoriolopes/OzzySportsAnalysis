/* OzzySportsAnalysis — recorte do jogador (UMD: navegador e Node). Diz quais pontos da imagem são de alguém em cima
 * do piso, para o desenho passar por trás dele. Aprende a cor do piso na própria imagem, a cada quadro. */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.keying = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  const NEAR = 30, FAR = 58, SHARE = 0.16; // distância de cor em que ainda é piso / já não é; parte da imagem a partir da qual outra cor também é piso
  /** cores do piso: a mais comum, os tons dela (faixas do gramado, sombra) e outras cores que ocupam boa parte (garrafão, área pintada) */
  function floorTones(img) {
    const d = img.data, n = img.w * img.h, st = Math.max(1, Math.round(Math.sqrt(n / 40000))), bins = new Map(); let all = 0;
    for (let y = 0; y < img.h; y += st) for (let x = 0; x < img.w; x += st) { const p = (y * img.w + x) * 4, k = (d[p] >> 4) << 8 | (d[p + 1] >> 4) << 4 | d[p + 2] >> 4; let b = bins.get(k); if (!b) bins.set(k, b = [0, 0, 0, 0]); b[0]++; b[1] += d[p]; b[2] += d[p + 1]; b[3] += d[p + 2]; all++; }
    const l = [...bins.values()].map(b => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]] })).sort((a, b) => b.n - a.n), out = [];
    while (l.length && out.length < 6) { // junta as cores vizinhas em grupos, do maior para o menor
      const c = l[0].c, g = l.filter(b => Math.hypot(b.c[0] - c[0], b.c[1] - c[1], b.c[2] - c[2]) < 34), s = g.reduce((a, b) => a + b.n, 0); for (const b of g) l.splice(l.indexOf(b), 1);
      const m = [0, 1, 2].map(k => g.reduce((a, b) => a + b.c[k] * b.n, 0) / s), share = s / all;
      if (!out.length || share > SHARE || (share > 0.02 && shade(m, out[0]))) out.push(m); else if (share < 0.02) break;
    }
    return out;
  }
  /** a mesma cor, mais clara ou mais escura (sol e sombra)? */
  function shade(c, f) { const a = c[0] + c[1] + c[2], b = f[0] + f[1] + f[2], k = a / b; if (k < 0.35 || k > 2.2 || Math.max(...f) - Math.min(...f) < 25) return false; return Math.hypot(c[0] / k - f[0], c[1] / k - f[1], c[2] / k - f[2]) < 26; }
  /** tabela cor → 0 (piso) a 255 (outra coisa), com 5 bits por canal */
  function table(tones) {
    const t = new Uint8Array(32768), near = tones.map(c => [c, Math.min(1, Math.max(0.6, (c[0] + c[1] + c[2]) / 240))]); let i = 0; // na sombra, as diferenças de cor também encolhem
    for (let r = 4; r < 256; r += 8) for (let g = 4; g < 256; g += 8) for (let b = 4; b < 256; b += 8, i++) { let q = 1e9; for (const [c, k] of near) q = Math.min(q, Math.hypot(r - c[0], g - c[1], b - c[2]) / k); t[i] = q <= NEAR ? 0 : q >= FAR ? 255 : (q - NEAR) / (FAR - NEAR) * 255; }
    return t;
  }
  /** menor (dir = 1) ou maior (dir = 0) valor em janelas de 2r+1, nos dois sentidos: afina ou engorda as manchas */
  function spread(src, w, h, r, val) { // val = 0: some o que tem um 0 por perto (afina); val = 1: cresce em volta dos 1 (engorda)
    const a = new Uint8Array(src.length), o = new Uint8Array(src.length), far = 1e6;
    for (let y = 0; y < h; y++) { let q = far; const L = y * w; for (let x = 0; x < w; x++) { q = src[L + x] === val ? 0 : q + 1; a[L + x] = q <= r ? 1 : 0; } q = far; for (let x = w - 1; x >= 0; x--) { q = src[L + x] === val ? 0 : q + 1; if (q <= r) a[L + x] = 1; } }
    const c = new Int32Array(w).fill(far); for (let y = 0; y < h; y++) for (let x = 0, p = y * w; x < w; x++, p++) { c[x] = a[p] ? 0 : c[x] + 1; if (c[x] <= r) o[p] = 1; }
    c.fill(far); for (let y = h - 1; y >= 0; y--) for (let x = 0, p = y * w; x < w; x++, p++) { c[x] = a[p] ? 0 : c[x] + 1; if (c[x] <= r) o[p] = 1; }
    if (val === 0) for (let i = 0; i < o.length; i++) o[i] = o[i] ? 0 : 1; return o;
  }
  /** manchas ligadas (8 vizinhos): chama each(lista de pontos, caixa) para cada uma */
  function blobs(on, w, h, each) {
    const seen = new Uint8Array(on.length), q = new Int32Array(on.length);
    for (let s = 0; s < on.length; s++) {
      if (!on[s] || seen[s]) continue; let n = 0, e = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; q[e++] = s; seen[s] = 1;
      while (n < e) { const p = q[n++], x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let j = y ? -1 : 0; j <= (y < h - 1 ? 1 : 0); j++) for (let i = x ? -1 : 0; i <= (x < w - 1 ? 1 : 0); i++) { const z = p + j * w + i; if (on[z] && !seen[z]) { seen[z] = 1; q[e++] = z; } } }
      each(q.subarray(0, e), x0, y0, x1, y1);
    }
  }
  /** img {w, h, data RGBA}: pedaço do quadro em volta do desenho. o.h: altura do quadro inteiro nesta escala. Devolve 0 (piso) a 255 (jogador) por ponto */
  function mask(img, o) {
    const { w, h, data: d } = img, H = (o && o.h) || h, n = w * h, lut = table(floorTones(img)), out = new Uint8ClampedArray(n), on = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) { const v = lut[(d[p] >> 3) << 10 | (d[p + 1] >> 3) << 5 | d[p + 2] >> 3]; out[i] = v; on[i] = v > 100 ? 1 : 0; }
    // linhas do campo: finas e compridas. São piso; braços e pernas também são finos, mas curtos
    const r = Math.max(1, Math.round(H * 0.006)), long = H * 0.13, body = spread(spread(on, w, h, r, 0), w, h, r + 1, 1), thin = new Uint8Array(n); for (let i = 0; i < n; i++) thin[i] = on[i] && !body[i] ? 1 : 0;
    const line = new Uint8Array(n), hist = new Map(), key = i => (d[i * 4] >> 5) << 6 | (d[i * 4 + 1] >> 5) << 3 | d[i * 4 + 2] >> 5; let total = 0;
    blobs(thin, w, h, (q, x0, y0, x1, y1) => { const cut = !x0 || !y0 || x1 === w - 1 || y1 === h - 1; if (Math.hypot(x1 - x0, y1 - y0) < long * (cut ? 0.5 : 1)) return; // cortada pela borda da região: basta metade
      for (const i of q) { line[i] = 1; const k = key(i), b = hist.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += d[i * 4]; b[2] += d[i * 4 + 1]; b[3] += d[i * 4 + 2]; hist.set(k, b); total++; } });
    if (total) {
      const tone = [...hist.values()].filter(b => b[0] > total * 0.08).map(b => [b[1] / b[0], b[2] / b[0], b[3] / b[0]]); // cores das linhas: junto de alguém, só elas saem (a perna que encosta na linha fica)
      const close = spread(body, w, h, r * 3, 1);
      for (let i = 0; i < n; i++) if (line[i]) { const p = i * 4; if (!close[i] || tone.some(c => Math.hypot(d[p] - c[0], d[p + 1] - c[1], d[p + 2] - c[2]) < 60)) { out[i] = 0; on[i] = 0; } }
    }
    // borda da linha, sujeira da compressão: manchas pequenas demais para ser alguém
    const min = Math.max(4, H * H * 0.00004); blobs(on, w, h, q => { if (q.length < min) for (const i of q) on[i] = 0; });
    const fat = spread(on, w, h, 1, 1), full = spread(fat, w, h, 1, 0); for (let i = 0; i < n; i++) if (!fat[i]) out[i] = 0; else if (full[i]) out[i] = 255; // fecha furos pequenos (número, meia, sombra na camisa)
    return out;
  }
  return { mask, floorTones };
});
