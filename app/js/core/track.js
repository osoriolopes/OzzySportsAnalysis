/* OzzySportsAnalysis — tracking (UMD: navegador e Node): homografia do campo, movimento da câmera, rastreador de jogador
 * e a posição de um desenho que segue alguém em cada instante. Sem dependências. Imagens: {w, h, data (RGBA)}. */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.track = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ---------- homografias (matriz 3×3 em lista de 9) ---------- */
  function apply(H, x, y) { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }
  function mul(A, B) { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[j + 3] + A[i * 3 + 2] * B[j + 6]; return r; }
  function inv(m) {
    const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
    if (!isFinite(det) || Math.abs(det) < 1e-18) return null;
    return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / det);
  }
  /** mesma escala e mesmo sinal, para poder comparar e interpolar */
  function normH(H, like) { let n = Math.hypot(...H); if (like ? H.reduce((s, v, i) => s + v * like[i], 0) < 0 : H[8] < 0) n = -n; return H.map(v => v / n); }
  function solve(A, b, n) { // eliminação de Gauss com pivô
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null;
      if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; [b[p], b[c]] = [b[c], b[p]]; }
      for (let r = c + 1; r < n; r++) { const k = A[r][c] / A[c][c]; if (!k) continue; for (let j = c; j < n; j++) A[r][j] -= k * A[c][j]; b[r] -= k * b[c]; }
    }
    for (let r = n - 1; r >= 0; r--) { for (let j = r + 1; j < n; j++) b[r] -= A[r][j] * b[j]; b[r] /= A[r][r]; }
    return b;
  }
  function norm2(pts) { let mx = 0, my = 0, d = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= pts.length; my /= pts.length; for (const p of pts) d += Math.hypot(p[0] - mx, p[1] - my); const s = d > 0 ? Math.SQRT2 * pts.length / d : 1; return [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1]; }
  /** homografia que leva src → dst (4 ou mais pares, mínimos quadrados); null se os pontos não bastam */
  function homography(src, dst) {
    if (src.length < 4) return null;
    const T1 = norm2(src), T2 = norm2(dst), A = Array.from({ length: 8 }, () => new Float64Array(8)), b = new Float64Array(8), r = new Float64Array(8);
    const add = (row, v) => { for (let i = 0; i < 8; i++) { if (!row[i]) continue; for (let j = 0; j < 8; j++) A[i][j] += row[i] * row[j]; b[i] += row[i] * v; } };
    for (let k = 0; k < src.length; k++) {
      const [x, y] = apply(T1, src[k][0], src[k][1]), [u, v] = apply(T2, dst[k][0], dst[k][1]);
      r.set([x, y, 1, 0, 0, 0, -u * x, -u * y]); add(r, u); r.set([0, 0, 0, x, y, 1, -v * x, -v * y]); add(r, v);
    }
    const s = solve(A, b, 8); if (!s) return null;
    const H = mul(mul(inv(T2), [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], 1]), T1);
    return H.every(isFinite) ? H : null;
  }
  /** só deslocamento, giro e zoom (2 ou mais pares): para quando há poucos pontos na imagem */
  function similarity(src, dst) {
    const n = src.length; if (n < 2) return null; let ax = 0, ay = 0, bx = 0, by = 0;
    for (let k = 0; k < n; k++) { ax += src[k][0]; ay += src[k][1]; bx += dst[k][0]; by += dst[k][1]; } ax /= n; ay /= n; bx /= n; by /= n;
    let d = 0, p = 0, q = 0; for (let k = 0; k < n; k++) { const x = src[k][0] - ax, y = src[k][1] - ay, u = dst[k][0] - bx, v = dst[k][1] - by; d += x * x + y * y; p += x * u + y * v; q += x * v - y * u; }
    if (d < 1e-9) return null; p /= d; q /= d; return [p, -q, bx - p * ax + q * ay, q, p, by - q * ax - p * ay, 0, 0, 1];
  }
  /** calibração do campo: pares [mx, my, x, y] (metros → imagem). Devolve {H, err} (erro médio na imagem) ou null se os pontos não servem */
  function calibrate(pairs) {
    const src = pairs.map(p => [p[0], p[1]]), dst = pairs.map(p => [p[2], p[3]]);
    if (src.length < 4) return null;
    // precisa haver 4 pontos sem três em linha (nem no campo, nem na imagem)
    const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
    const span = l => Math.max(...l.map(p => p[0])) - Math.min(...l.map(p => p[0])) + Math.max(...l.map(p => p[1])) - Math.min(...l.map(p => p[1])), n = src.length;
    const ok = (l, q, k) => { for (let i = 0; i < 4; i++) { const t = q.filter((_, j) => j !== i).map(j => l[j]); if (area(...t) < k * k * 0.002) return false; } return true; };
    let good = false; const s1 = span(src), s2 = span(dst);
    for (let a = 0; a < n && !good; a++) for (let b = a + 1; b < n && !good; b++) for (let c = b + 1; c < n && !good; c++) for (let d = c + 1; d < n && !good; d++) good = ok(src, [a, b, c, d], s1) && ok(dst, [a, b, c, d], s2);
    if (!good) return null;
    const H = homography(src, dst); if (!H || !inv(H)) return null;
    const sg = src.map(p => Math.sign(H[6] * p[0] + H[7] * p[1] + H[8])); if (sg.some(v => v !== sg[0])) return null; // pontos trocados: o campo "vira do avesso"
    let err = 0; src.forEach((p, k) => { const q = apply(H, p[0], p[1]); err += Math.hypot(q[0] - dst[k][0], q[1] - dst[k][1]); });
    return { H: normH(H.map(v => v * sg[0])), err: err / n };
  }
  /** quantas vezes a imagem cresce perto de (x, y) ao passar por H */
  function scaleAt(H, x, y) { const e = 1e-3, a = apply(H, x, y), b = apply(H, x + e, y), c = apply(H, x, y + e); return Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]))) / e; }

  /* ---------- imagem em cinza e pirâmide ---------- */
  /** cinza reduzido por um fator inteiro (média dos blocos) */
  function gray(img, f) {
    const w = Math.floor(img.w / f), h = Math.floor(img.h / f), out = new Float32Array(w * h), d = img.data, W = img.w, k = 1 / (f * f);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < f; j++) { let p = ((y * f + j) * W + x * f) * 4; for (let i = 0; i < f; i++, p += 4) s += d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114; } out[y * w + x] = s * k; }
    return { w, h, d: out };
  }
  function half(g) { const w = g.w >> 1, h = g.h >> 1, d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = 2 * y * g.w + 2 * x; d[y * w + x] = (g.d[p] + g.d[p + 1] + g.d[p + g.w] + g.d[p + g.w + 1]) / 4; } return { w, h, d }; }
  function pyramid(g, n) { const l = [g]; while (l.length < n && l[l.length - 1].w >= 80) l.push(half(l[l.length - 1])); return l; }

  /** cantos bem marcados, no máximo um por célula, para espalhar pela imagem */
  function corners(g, nx, ny) {
    const { w, h, d } = g, out = [], m = 10; let top = 0;
    const cw = (w - 2 * m) / nx, ch = (h - 2 * m) / ny;
    for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
      let best = 0, bx = 0, by = 0;
      for (let y = Math.round(m + cy * ch); y < m + (cy + 1) * ch; y += 2) for (let x = Math.round(m + cx * cw); x < m + (cx + 1) * cw; x += 2) {
        let a = 0, b = 0, c = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = (y + j) * w + x + i, gx = d[p + 1] - d[p - 1], gy = d[p + w] - d[p - w]; a += gx * gx; b += gx * gy; c += gy * gy; }
        const e = (a + c) / 2 - Math.sqrt((a - c) * (a - c) / 4 + b * b); if (e > best) { best = e; bx = x; by = y; }
      }
      if (best > 0) { out.push([bx, by, best]); top = Math.max(top, best); }
    }
    return out.filter(p => p[2] > Math.max(300, top * 0.004));
  }
  /** acha em B o ponto (x, y) de A (Lucas-Kanade em pirâmide); (gx, gy) = palpite. Devolve [x, y] ou null */
  const R = 6, N = (2 * R + 1) * (2 * R + 1), Ia = new Float32Array(N), Gx = new Float32Array(N), Gy = new Float32Array(N);
  function flow(A, B, x, y, gx, gy) {
    let dx = 0, dy = 0; const top = A.length - 1; dx = (gx - x) / (1 << top); dy = (gy - y) / (1 << top);
    for (let l = top; l >= 0; l--) {
      const a = A[l], b = B[l], s = 1 << l, px = x / s, py = y / s, w = a.w, h = a.h;
      if (px < R + 2 || py < R + 2 || px > w - R - 3 || py > h - R - 3) { if (l === 0) return null; dx *= 2; dy *= 2; continue; }
      const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy, D = a.d;
      const at = p => D[p] * w00 + D[p + 1] * w10 + D[p + w] * w01 + D[p + w + 1] * w11;
      let xx = 0, xy = 0, yy = 0, ma = 0, k = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, k++) { const p = (y0 + j) * w + x0 + i, u = (at(p + 1) - at(p - 1)) / 2, v = (at(p + w) - at(p - w)) / 2; Ia[k] = at(p); ma += Ia[k]; Gx[k] = u; Gy[k] = v; xx += u * u; xy += u * v; yy += v * v; }
      ma /= N; const det = xx * yy - xy * xy; if (det < 1e-3 * N) { if (l === 0) return null; dx *= 2; dy *= 2; continue; }
      for (let it = 0; it < 10; it++) {
        const qx = px + dx, qy = py + dy; if (!(qx > R + 1 && qy > R + 1 && qx < w - R - 2 && qy < h - R - 2)) { if (l === 0) return null; break; }
        const X = Math.floor(qx), Y = Math.floor(qy), ax = qx - X, ay = qy - Y, v00 = (1 - ax) * (1 - ay), v10 = ax * (1 - ay), v01 = (1 - ax) * ay, v11 = ax * ay, E = b.d;
        let mb = 0, sx = 0, sy = 0, tx = 0, ty = 0; k = 0;
        for (let j = -R; j <= R; j++) for (let i = -R, p = (Y + j) * w + X - R; i <= R; i++, k++, p++) { const v = E[p] * v00 + E[p + 1] * v10 + E[p + w] * v01 + E[p + w + 1] * v11, e = Ia[k] - v; mb += v; sx += e * Gx[k]; sy += e * Gy[k]; tx += Gx[k]; ty += Gy[k]; }
        const o = ma - mb / N; sx -= o * tx; sy -= o * ty; // desconta mudança de brilho
        const ux = (yy * sx - xy * sy) / det, uy = (xx * sy - xy * sx) / det; dx += ux; dy += uy; if (ux * ux + uy * uy < 4e-4) break;
      }
      if (l) { dx *= 2; dy *= 2; }
    }
    return isFinite(dx + dy) ? [x + dx, y + dy] : null;
  }
  /** movimento comum à maioria dos pares; jogadores e placares ficam de fora. {H, inl (índices)} ou null */
  function consensus(src, dst, tol) {
    const n = src.length; if (n < 4) return null; let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const inliers = (H, t) => { const l = []; for (let k = 0; k < n; k++) { const q = apply(H, src[k][0], src[k][1]); if (Math.hypot(q[0] - dst[k][0], q[1] - dst[k][1]) < t) l.push(k); } return l; };
    let best = []; const pickN = l => l.map(k => src[k]), pickD = l => l.map(k => dst[k]);
    for (let it = 0; it < 160; it++) {
      const m = it % 2 ? 4 : 2, s = new Set(); while (s.size < m) s.add(Math.min(n - 1, Math.floor(rnd() * n))); const l = [...s];
      const H = m === 4 ? homography(pickN(l), pickD(l)) : similarity(pickN(l), pickD(l)); if (!H) continue;
      const i = inliers(H, tol); if (i.length > best.length) { best = i; if (it > 30 && i.length > n * 0.9) break; }
    }
    if (best.length < 4) return null;
    let H = null; for (let r = 0; r < 3; r++) { const s = pickN(best), d = pickD(best); H = (best.length >= 20 && homography(s, d)) || similarity(s, d); if (!H) return null; const i = inliers(H, tol); if (i.length < 4) break; best = i; }
    return { H, inl: best };
  }

  /** acompanha a câmera: next(img) devolve {H (do 1º quadro para este, em 0–1), step (do quadro anterior para este), cut} */
  class Camera {
    constructor() { this.ref = null; this.base = ID; this.cur = ID; }
    next(img) {
      const f = Math.max(1, Math.round(img.w / 640)), g = pyramid(gray(img, f), 4), W = g[0].w, HH = g[0].h;
      const S = [W, 0, 0, 0, HH, 0, 0, 0, 1], Si = [1 / W, 0, 0, 0, 1 / HH, 0, 0, 0, 1];
      if (!this.ref) { this._setRef(g, ID); this.prev = g; return { H: ID, step: ID, cut: false }; }
      let M = this._match(this.ref, g, this.cur);
      // longe demais do quadro de referência: passa a usar o quadro anterior
      if (!M || M.inl.length < Math.max(12, this.ref.pts.length * 0.45)) {
        const before = mul(this.base, ID); this._setRef(this.prev, mul(this.cur, before));
        const M2 = this._match(this.ref, g, ID); M = M2;
      }
      const old = mul(this.last || ID, ID); let cut = false;
      if (!M) { // sem textura para comparar (gramado liso): considera a câmera parada; imagem muito diferente = corte
        cut = this._changed(this.prev, g); if (!cut) M = { H: this.cur, inl: [] };
      } else if (M.inl.length < M.n * 0.25 && this._changed(this.prev, g)) cut = true;
      if (cut) { this.prev = g; return { H: old, step: ID, cut: true }; }
      this.cur = M.H; const T = mul(M.H, this.base), H = mul(mul(Si, T), S), step = mul(H, inv(old) || ID);
      this.last = H; this.prev = g; return { H, step, cut: false };
    }
    _setRef(g, base) { this.ref = { g, pts: corners(g[0], 16, 9) }; this.base = base; this.cur = ID; }
    _match(ref, g, guess) {
      const s = [], d = []; for (const p of ref.pts) { const q = apply(guess, p[0], p[1]), r = flow(ref.g, g, p[0], p[1], q[0], q[1]); if (r) { s.push([p[0], p[1]]); d.push(r); } }
      const c = consensus(s, d, 1.2); if (c) c.n = s.length; return c;
    }
    _changed(a, b) { const x = a[a.length - 1], y = b[b.length - 1], n = x.d.length; let s = 0, ma = 0, mb = 0, va = 0; for (let k = 0; k < n; k++) { ma += x.d[k]; mb += y.d[k]; } ma /= n; mb /= n; for (let k = 0; k < n; k++) { s += Math.abs(x.d[k] - ma - y.d[k] + mb); va += Math.abs(x.d[k] - ma); } return Math.abs(ma - mb) > 25 || s > va * 0.8 + n * 3; }
  }

  /* ---------- jogador ---------- */
  const TW = 13, TH = 26; // pontos comparados na caixa do jogador
  /** cor do piso em volta (a mais comum), para separar jogador e gramado */
  function floorColor(img, x, y, r) {
    const bins = new Map(), st = Math.max(1, Math.round(r / 16));
    for (let j = -r; j <= r; j += st) for (let i = -r; i <= r; i += st) { const X = Math.round(x + i), Y = Math.round(y + j); if (X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue; const p = (Y * img.w + X) * 4, d = img.data, k = (d[p] >> 4) << 8 | (d[p + 1] >> 4) << 4 | d[p + 2] >> 4; let b = bins.get(k); if (!b) bins.set(k, b = [0, 0, 0, 0]); b[0]++; b[1] += d[p]; b[2] += d[p + 1]; b[3] += d[p + 2]; }
    const l = [...bins.values()].sort((a, b) => b[0] - a[0]); if (!l.length) return [60, 120, 60];
    const c = [l[0][1] / l[0][0], l[0][2] / l[0][0], l[0][3] / l[0][0]]; let n = 0, s = [0, 0, 0]; // junta os tons vizinhos (faixas do gramado)
    for (const b of l) if (Math.hypot(b[1] / b[0] - c[0], b[2] / b[0] - c[1], b[3] / b[0] - c[2]) < 34) { n += b[0]; s[0] += b[1]; s[1] += b[2]; s[2] += b[3]; }
    return s.map(v => v / n);
  }
  /** acha o jogador em volta do clique (em qualquer parte do corpo): {x, y (pés), h (altura)} em pixels, ou null se ali só há piso.
   *  below: o clique pode estar acima da cabeça (texto, identificação) */
  function locate(img, X, Y, below) {
    const W = img.w, H = img.h, d = img.data, floor = floorColor(img, X, Y, Math.max(16, Math.round(H * 0.12)));
    const fg = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const p = (y * W + x) * 4; return Math.hypot(d[p] - floor[0], d[p + 1] - floor[1], d[p + 2] - floor[2]) > 48; };
    const solid = (x, y) => { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (fg(x + i, y + j)) n++; return n >= 5; };
    const box = (cx, cy) => {
      let x = cx, top = cy, bot = cy; const gap = Math.max(3, Math.round(H * 0.012)), max = H * 0.45;
      for (let it = 0; it < 3; it++) {
        for (const dir of [-1, 1]) { let y = cy, last = cy, g = 0; while (g <= gap && Math.abs(y - cy) < max) { const b = Math.max(3, Math.round(0.13 * Math.max(Math.abs(y - cy), H * 0.05))); let n = 0; for (let i = -b; i <= b; i++) if (fg(Math.round(x) + i, y)) n++; if (n >= Math.max(2, b * 0.35)) { last = y; g = 0; } else g++; y += dir; } if (dir < 0) top = last; else bot = last; }
        const h = bot - top + 1, b = Math.max(3, Math.round(h * 0.2)); let m = 0, sx = 0; for (let y = top; y <= top + h * 0.6; y++) for (let i = -b; i <= b; i++) if (fg(Math.round(x) + i, y)) { m++; sx += Math.round(x) + i; } if (m) x = sx / m;
      }
      const h = bot - top + 1; if (h < Math.max(8, H * 0.02) || h > H * 0.4) return null; const b = Math.max(2, Math.round(h * 0.2)); let n = 0, all = 0; for (let y = top; y <= bot; y++) for (let i = -b; i <= b; i++) { all++; if (fg(Math.round(x) + i, y)) n++; }
      return n / all > 0.24 ? { x, y: bot, h, floor } : null; // linha do campo ocupa muito pouco da caixa
    };
    const r = Math.max(4, Math.round(H * 0.025)), x0 = Math.round(X), y0 = Math.round(Y), c = []; for (let j = -r; j <= (below ? H * 0.16 : r); j++) for (let i = -r; i <= r; i++) { const q = Math.hypot(i, j); if ((j > r || q <= r) && solid(x0 + i, y0 + j)) c.push([q, x0 + i, y0 + j]); }
    c.sort((a, b) => a[0] - b[0]); for (let k = 0, n = 0; k < c.length && n < 8; k += Math.max(1, Math.floor(c.length / 8)), n++) { const b = box(c[k][1], c[k][2]); if (b) return b; }
    return null;
  }
  class Player {
    /** (x, y) em 0–1: qualquer ponto do jogador. ok = false quando ali só há piso */
    constructor(img, x, y, below) {
      const X = x * img.w, Y = y * img.h, l = locate(img, X, Y, below); this.ok = false; if (!l) return;
      this.floor = l.floor; this.h = l.h; this.x = l.x; this.y = l.y; this.ox = X - l.x; this.oy = Y - l.y; this.vx = 0; this.vy = 0; this.miss = 0; this.scale = 1;
      this.t0 = this._sample(img, this.x, this.y, this.h); this.tm = this.t0.slice(); this._weights();
      this.void = this._void(); this.ok = this.void > 14; // jogador da mesma cor do piso não dá para seguir
      this.crowded = this.ok && this._twin(img, this.x, this.y, this.h, this.void) < 0.6;
    }
    /** do ponto marcado aos pés, em 0–1 */
    offset(img) { return [this.ox / img.w, this.oy / img.h]; }
    get size() { return this.h; }
    _sample(img, x, y, h) {
      const out = new Float32Array(TW * TH * 3), w = h * 0.5, x0 = x - w / 2, y0 = y - h * 0.97, d = img.data; let k = 0;
      for (let j = 0; j < TH; j++) { const Y = clamp(Math.round(y0 + (j + 0.5) * h / TH), 0, img.h - 1) * img.w; for (let i = 0; i < TW; i++) { const p = (Y + clamp(Math.round(x0 + (i + 0.5) * w / TW), 0, img.w - 1)) * 4; out[k++] = d[p]; out[k++] = d[p + 1]; out[k++] = d[p + 2]; } }
      return out;
    }
    /** peso de cada ponto: vale mais o que não é piso, no meio do corpo e no tronco */
    _weights() {
      const w = this.w = new Float32Array(TW * TH); let s = 0;
      for (let j = 0, k = 0; j < TH; j++) for (let i = 0; i < TW; i++, k++) { const t = this.t0, d = Math.hypot(t[k * 3] - this.floor[0], t[k * 3 + 1] - this.floor[1], t[k * 3 + 2] - this.floor[2]), u = (i + 0.5) / TW * 2 - 1, v = (j + 0.5) / TH; w[k] = (0.06 + clamp((d - 18) / 50, 0, 1)) * Math.exp(-u * u * 2.2) * (v < 0.62 ? 1 : 0.45); s += w[k]; }
      for (let k = 0; k < w.length; k++) w[k] /= s;
    }
    /** quanto custaria comparar com o piso vazio: serve de régua para saber se o jogador está mesmo ali */
    _void() { let s = 0; for (let k = 0; k < this.w.length; k++) s += this.w[k] * (Math.abs(this.tm[k * 3] - this.floor[0]) + Math.abs(this.tm[k * 3 + 1] - this.floor[1]) + Math.abs(this.tm[k * 3 + 2] - this.floor[2])) / 3; return s; }
    _cost(img, x, y, h, lim) {
      const w = h * 0.5, x0 = x - w / 2, y0 = y - h * 0.97, d = img.data, a = this.t0, b = this.tm, W = this.w; let c0 = 0, c1 = 0, k = 0;
      for (let j = 0; j < TH; j++) {
        const yy = Math.round(y0 + (j + 0.5) * h / TH), out = yy < 0 || yy >= img.h, Y = yy * img.w;
        for (let i = 0; i < TW; i++, k++) { const X = Math.round(x0 + (i + 0.5) * w / TW); if (out || X < 0 || X >= img.w) { c0 += W[k] * 60; c1 += W[k] * 60; continue; } const p = (Y + X) * 4, q = k * 3; c0 += W[k] * (Math.abs(d[p] - a[q]) + Math.abs(d[p + 1] - a[q + 1]) + Math.abs(d[p + 2] - a[q + 2])) / 3; c1 += W[k] * (Math.abs(d[p] - b[q]) + Math.abs(d[p + 1] - b[q + 1]) + Math.abs(d[p + 2] - b[q + 2])) / 3; }
        if (lim != null && c1 * 0.65 + Math.min(c0, c1) * 0.35 > lim) return Infinity;
      }
      return c1 * 0.65 + Math.min(c0, c1) * 0.35;
    }
    /** distância (em alturas) da pessoa parecida mais próxima; 9 = ninguém por perto */
    _twin(img, x, y, h, v) { const st = h / 8, lim = v * 0.45; let near = 9; for (let j = -8; j <= 8; j++) for (let i = -9; i <= 9; i++) { const dx = i * st, dy = j * st, q = Math.hypot(dx, dy) / h; if (q < 0.3 || q > 1.15 || q >= near || (Math.abs(i) < 2 && Math.abs(dy) < h * 0.5)) continue; if (this._cost(img, x + dx, y + dy, h, lim) < lim) near = q; } return near; }
    /** próximo quadro; step = movimento da câmera (0–1) desde o anterior; k = intervalo em relação a 1/25 s. {x, y (0–1), ok, lost} */
    next(img, step, k) {
      k = k || 1; const W = img.w, H = img.h, p = apply(step || ID, this.x / W, this.y / H), s = clamp(scaleAt(step || ID, this.x / W, this.y / H), 0.9, 1.1);
      this.h *= s; this.scale *= s; const cx = p[0] * W, cy = p[1] * H, px = cx + this.vx * k, py = cy + this.vy * k, h = this.h, v = this.void;
      const rad = Math.max(6, h * 0.36 * Math.min(2, Math.max(1, k)) * (1 + Math.min(1, this.miss * 0.12))), firm = this.near > 0 ? 3 : 0.5, prior = (x, y) => v * firm * ((x - px) * (x - px) + (y - py) * (y - py)) / (h * h * 0.36);
      let best = Infinity, bx = px, by = py; const st = Math.max(1, Math.round(h / 22));
      const look = (x, y) => { const e = prior(x, y); if (e >= best) return; const c = this._cost(img, x, y, h, best - e) + e; if (c < best) { best = c; bx = x; by = y; } };
      look(px, py); for (let dy = -rad; dy <= rad; dy += st) for (let dx = -rad; dx <= rad; dx += st) if (dx * dx + dy * dy <= rad * rad) look(px + dx, py + dy);
      for (let q = st / 2; q >= 0.5; q /= 2) { const X = bx, Y = by; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) look(X + i * q, Y + j * q); }
      const cost = this._cost(img, bx, by, h), rel = cost / v, twin = this._twin(img, bx, by, h, v), seen = rel < 0.62, inside = bx > -h * 0.1 && by > 0 && bx < W + h * 0.1 && by < H + h * 0.3;
      // perto de alguém parecido (e até um pouco depois), o embalo pesa mais que a aparência
      this.near = twin < 0.95 ? 5 : Math.max(0, (this.near || 0) - k); const mixed = twin < 0.6;
      if (seen) {
        const nx = (bx - cx) / k, ny = (by - cy) / k, a = (this.near ? 0.05 : this.miss ? 0.25 : 0.35) * clamp((0.62 - rel) / 0.3, 0.15, 1); this.vx += (nx - this.vx) * a; this.vy += (ny - this.vy) * a; this.x = bx; this.y = by; this.miss = 0;
        if (rel < (this.near ? 0.2 : 0.42)) { const t = this._sample(img, bx, by, h), u = 0.08; for (let q = 0; q < t.length; q++) this.tm[q] += (t[q] - this.tm[q]) * u; }
      } else { this.miss += k; this.vx *= 0.94; this.vy *= 0.94; this.x = px; this.y = py; } // encoberto: segue pelo embalo, sem aprender a imagem errada
      return { x: (this.x + this.ox * this.scale) / W, y: (this.y + this.oy * this.scale) / H, s: this.scale, ok: seen, rel, doubt: !!mixed, lost: this.miss > 14 || !inside };
    }
  }

  /* ---------- caminho no tempo: [[dt, x, y, manual, escala, mx, my], …] ---------- */
  const find = (keys, t) => { let a = 0, b = keys.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (keys[m][0] <= t) a = m; else b = m; } return a; };
  /** valor da coluna c no instante t: curva suave que não passa do ponto (importante entre marcações feitas à mão) */
  function col(keys, t, c, i) {
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], d = (b[c] - a[c]) / h, u = (t - a[0]) / h;
    const slope = (p, q, r) => { if (!p || !r) return (q === a ? d : d); const h1 = q[0] - p[0], h2 = r[0] - q[0], d1 = (q[c] - p[c]) / h1, d2 = (r[c] - q[c]) / h2; if (d1 * d2 <= 0) return 0; const w1 = 2 * h2 + h1, w2 = h2 + 2 * h1; return (w1 + w2) / (w1 / d1 + w2 / d2); };
    const m0 = slope(keys[i - 1], a, b), m1 = slope(a, b, keys[i + 2]), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * m1;
  }
  /** {x, y, s, m: [mx, my] | null} no instante dt; antes do primeiro e depois do último ponto, fica parado nele */
  function pathAt(keys, t) {
    const n = keys.length; if (!n) return null; const give = k => ({ x: k[1], y: k[2], s: k[4] || 1, m: k[5] != null && k[6] != null ? [k[5], k[6]] : null });
    if (n === 1 || t <= keys[0][0]) return give(keys[0]); if (t >= keys[n - 1][0]) return give(keys[n - 1]);
    const i = find(keys, t), a = keys[i], b = keys[i + 1], u = (t - a[0]) / (b[0] - a[0]);
    return { x: col(keys, t, 1, i), y: col(keys, t, 2, i), s: (a[4] || 1) * (1 - u) + (b[4] || 1) * u, m: a[5] != null && b[5] != null && a[6] != null && b[6] != null ? [a[5] + (b[5] - a[5]) * u, a[6] + (b[6] - a[6]) * u] : null };
  }
  /** velocidade em km/h (janela de 0,8 s); null sem metros */
  function speedAt(keys, t) {
    const n = keys.length; if (n < 2) return null; const a = Math.max(keys[0][0], t - 0.4), b = Math.min(keys[n - 1][0], t + 0.4); if (b - a < 0.25) return null;
    let len = 0, prev = null; const N = 4; // soma os trechos: uma curva não encurta a distância
    for (let k = 0; k <= N; k++) { const p = pathAt(keys, a + (b - a) * k / N); if (!p.m) return null; if (prev) len += Math.hypot(p.m[0] - prev[0], p.m[1] - prev[1]); prev = p.m; }
    return len / (b - a) * 3.6;
  }
  function matAt(keys, t) {
    const n = keys.length; if (!n) return null; if (n === 1 || t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    const i = find(keys, t), a = keys[i], b = keys[i + 1], u = (t - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * u);
  }
  /** marca (ou corrige) a posição num instante: as marcações automáticas vizinhas saem, para a correção não dar um tranco */
  function setKey(keys, t, x, y) {
    t = r4(t); const at = keys.length ? pathAt(keys, t) : { s: 1 };
    const out = keys.filter(k => Math.abs(k[0] - t) > (k[3] ? 0.015 : k === keys[0] ? 0.015 : 0.4)); out.push([t, r5(x), r5(y), 1, r4(at.s)]); return out.sort((a, b) => a[0] - b[0]);
  }
  const r4 = v => Math.round(v * 1e4) / 1e4, r5 = v => Math.round(v * 1e5) / 1e5, sig = v => +v.toPrecision(7);
  /** tira o tremido do rastreio automático (média de 5 quadros) sem mexer nas marcações feitas à mão */
  function smooth(keys) {
    const w = [1, 4, 6, 4, 1]; return keys.map((k, i) => { if (k[3] || !i || i === keys.length - 1) return k.slice(); const r = Math.min(2, i, keys.length - 1 - i); let s = 0, x = 0, y = 0; for (let j = -r; j <= r; j++) { const q = keys[i + j], g = w[j + 2]; s += g; x += g * q[1]; y += g * q[2]; } const o = k.slice(); o[1] = x / s; o[2] = y / s; return o; });
  }
  /** guarda só os pontos necessários (diferença menor que "tol" some); um a cada 0,4 s no mínimo */
  function thin(keys, tol) {
    if (keys.length < 3) return keys.slice(); const keep = new Uint8Array(keys.length); keep[0] = keep[keys.length - 1] = 1; keys.forEach((k, i) => { if (k[3]) keep[i] = 1; });
    const go = (a, b) => { if (b - a < 2) return; let m = -1, e = tol; const p = keys[a], q = keys[b]; for (let i = a + 1; i < b; i++) { const u = (keys[i][0] - p[0]) / (q[0] - p[0]), d = Math.hypot(keys[i][1] - p[1] - (q[1] - p[1]) * u, keys[i][2] - p[2] - (q[2] - p[2]) * u); if (d > e) { e = d; m = i; } } if (m < 0 && q[0] - p[0] > 0.4) m = (a + b) >> 1; if (m >= 0) { keep[m] = 1; go(a, m); go(m, b); } };
    let last = 0; for (let i = 1; i < keys.length; i++) if (keep[i]) { go(last, i); last = i; } return keys.filter((_, i) => keep[i]);
  }

  /* ---------- desenho que se move ---------- */
  const VERTEX = ['arrow', 'line', 'dashed', 'tee', 'ruler', 'link', 'area', 'angle']; // cada ponto pode seguir um jogador
  const perPoint = d => VERTEX.includes(d.tool);
  const moves = d => !!(d.trk || d.cam);
  /** ponto do desenho que segue o jogador, nos desenhos que andam inteiros */
  function anchor(d) { if (d.tool !== 'rect' && d.tool !== 'free') return d.pts[0]; const x = d.pts.map(p => p[0]), y = d.pts.map(p => p[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; }
  /** o desenho como aparece no instante t (cópia com os pontos no lugar certo). d.m = metros de cada ponto; d.kmh = velocidade */
  function at(d, t) {
    if (!moves(d) && !d.fld) return d; const dt = (t == null ? d.t : t) - d.t, o = Object.assign({}, d), H = d.cam && d.cam.length ? matAt(d.cam, dt) : null, trk = d.trk || {}; let m = d.pts.map((_, i) => (d.fld && d.fld[i]) || null);
    if (!perPoint(d) && trk[0]) {
      const a = anchor(d), b = pathAt(trk[0], dt); o.pts = d.pts.map(p => [b.x + (p[0] - a[0]) * b.s, b.y + (p[1] - a[1]) * b.s]); m = [b.m]; o.k = b.s;
      if (d.meas) o.kmh = speedAt(trk[0], Math.floor(dt * 4 + 1e-6) / 4); // muda 4 vezes por segundo, para dar tempo de ler
    } else if (H || d.trk) {
      let src = d.pts; if (H && d.tool === 'rect' && src.length >= 2) { const [a, b] = src; src = d.quad || [a, [b[0], a[1]], b, [a[0], b[1]]]; o.tool = 'area'; o.solid = true; m = []; }
      if (H && ['circle', 'spot', 'zoom', 'text', 'tag', 'image'].includes(d.tool)) { const c = src[0], q = apply(H, c[0], c[1]), s = clamp(scaleAt(H, c[0], c[1]), 0.1, 10); o.pts = src.map(p => [q[0] + (p[0] - c[0]) * s, q[1] + (p[1] - c[1]) * s]); o.k = s; }
      else o.pts = src.map((p, i) => { if (trk[i]) { const b = pathAt(trk[i], dt); m[i] = b.m; return [b.x, b.y]; } return H ? apply(H, p[0], p[1]) : p; });
    }
    o.m = m; return o;
  }
  /** campo que vale no instante t (e ângulo): {H metros → imagem} ou null */
  function fieldAt(cals, t, angle) {
    let best = null; for (const c of cals || []) { if ((c.angle || 0) !== (angle || 0) || !c.keys || !c.keys.length) continue; const dt = t - c.t, a = c.keys[0][0], b = c.keys[c.keys.length - 1][0]; if (!c.fixed && (dt < a - 0.06 || dt > b + 0.06)) continue; const far = Math.abs(dt); if (!best || (best.fixed && !c.fixed) || (best.fixed === !!c.fixed && far < best.far)) best = { far, fixed: !!c.fixed, cal: c, H: matAt(c.keys, dt) }; }
    return best;
  }
  function toMeters(H, x, y) { const i = inv(H); if (!i) return null; const p = apply(i, x, y); return isFinite(p[0] + p[1]) && Math.abs(p[0]) < 400 && Math.abs(p[1]) < 400 ? [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] : null; }
  /** como um círculo no chão aparece na imagem, perto de (x, y): [achatamento, giro]; asp = largura/altura do vídeo */
  function ringShape(H, x, y, asp) {
    const g = inv(H); if (!g) return null; const [mx, my] = apply(g, x, y), e = 0.05, c = apply(H, mx, my), a = apply(H, mx + e, my), b = apply(H, mx, my + e);
    const p = (a[0] - c[0]) * asp, q = (b[0] - c[0]) * asp, r = a[1] - c[1], s = b[1] - c[1], E = p * p + q * q, F = p * r + q * s, G = r * r + s * s, m = (E + G) / 2, k = Math.sqrt((E - G) * (E - G) / 4 + F * F); if (!(m - k > 0)) return null;
    const v = [r4(clamp(Math.sqrt((m - k) / (m + k)), 0.08, 1)), r4(0.5 * Math.atan2(2 * F, E - G))]; return v.every(isFinite) ? v : null;
  }
  /** refaz o que depende da calibração: metros de cada ponto, forma do círculo no chão, retângulo alinhado ao campo */
  function measureDrawing(d, cals) {
    const a = d.angle || 0, f = fieldAt(cals, d.t, a), off = d.off || {}, feet = (i, x, y, s) => { const o = off[i]; return o ? [x - o[0] * s, y - o[1] * s] : [x, y]; };
    delete d.fld; delete d.ring; delete d.quad;
    if (f) {
      const m = d.pts.map((p, i) => toMeters(f.H, ...(d.trk && d.trk[i] ? feet(i, p[0], p[1], 1) : p))); if (m.every(Boolean)) d.fld = m;
      if (d.tool === 'circle' || d.tool === 'link') { const r = ringShape(f.H, d.pts[0][0], d.pts[0][1], f.cal.asp || 16 / 9); if (r) d.ring = r; }
      if (d.tool === 'rect' && d.mov === 'campo' && d.fld) { const [p, q] = d.fld; d.quad = [p, [q[0], p[1]], q, [p[0], q[1]]].map(v => apply(f.H, v[0], v[1]).map(r5)); }
    }
    for (const k in d.trk || {}) d.trk[k] = d.trk[k].map(q => { const g = fieldAt(cals, d.t + q[0], a), m = g && toMeters(g.H, ...feet(k, q[1], q[2], q[4] || 1)); return m ? [q[0], q[1], q[2], q[3], q[4], m[0], m[1]] : q.slice(0, 5); });
    return d;
  }
  /** arrasta o desenho (ou só o ponto ix) no instante t: em movimento, vira uma correção naquele quadro */
  function drag(d, from, t, dx, dy, ix) {
    const o = at(from, t), dt = t - d.t, all = ix == null, cl = v => moves(from) ? clamp(v, -1, 2) : clamp(v, 0, 1), H = from.cam && from.cam.length ? matAt(from.cam, dt) : null, Hi = H && inv(H);
    if (!perPoint(d) && from.trk && from.trk[0]) { const p = pathAt(from.trk[0], dt); d.trk = Object.assign({}, from.trk, { 0: setKey(from.trk[0], dt, cl(p.x + dx), cl(p.y + dy)) }); return d; }
    if (H && !perPoint(d)) { const a = anchor(from), q = apply(H, a[0], a[1]), n = apply(Hi, q[0] + dx, q[1] + dy), ex = n[0] - a[0], ey = n[1] - a[1]; d.pts = from.pts.map(p => [r5(p[0] + ex), r5(p[1] + ey)]); return d; }
    d.pts = from.pts.map(p => p.slice()); if (from.trk) d.trk = Object.assign({}, from.trk);
    from.pts.forEach((p, i) => {
      if (!all && i !== ix) return; const x = cl(o.pts[i][0] + dx), y = cl(o.pts[i][1] + dy);
      if (from.trk && from.trk[i]) { d.trk[i] = setKey(from.trk[i], dt, x, y); if (Math.abs(d.trk[i][0][0] - dt) < 0.015) d.pts[i] = [r5(x), r5(y)]; } else if (Hi) d.pts[i] = apply(Hi, x, y).map(r5); else d.pts[i] = [x, y];
    });
    return d;
  }
  /** guarda só as matrizes necessárias: as do meio saem quando a interpolação dá o mesmo resultado */
  function thinMat(keys, tol) {
    if (keys.length < 3) return keys.slice(); const C = [[0, 0.2], [1, 0.2], [0, 1], [1, 1], [0.5, 0.6]], out = [keys[0]]; let a = 0;
    while (a < keys.length - 1) { let b = Math.min(keys.length - 1, a + 12); for (; b > a + 1; b--) { let ok = true; for (let i = a + 1; i < b && ok; i++) { const m = matAt([keys[a], keys[b]], keys[i][0]); ok = C.every(c => { const p = apply(m, c[0], c[1]), q = apply(keys[i].slice(1), c[0], c[1]); return Math.hypot(p[0] - q[0], p[1] - q[1]) < tol; }); } if (ok) break; } out.push(keys[b]); a = b; }
    return out;
  }

  /* ---------- limpeza de dados vindos de arquivo ---------- */
  const num = v => typeof v === 'number' && isFinite(v);
  function cleanKeys(l, min, max) { if (!Array.isArray(l)) return null; const o = l.filter(k => Array.isArray(k) && k.length >= min && k.length <= max && k.every(num)).slice(0, 4000).sort((a, b) => a[0] - b[0]).filter((k, i, s) => !i || k[0] > s[i - 1][0]); return o.length ? o : null; }
  function cleanDrawing(d) {
    if (d.trk != null) { const t = {}; if (d.trk && typeof d.trk === 'object') for (const k of Object.keys(d.trk)) if (/^\d{1,2}$/.test(k) && +k < d.pts.length) { const c = cleanKeys(d.trk[k], 4, 7); if (c) t[k] = c; } if (Object.keys(t).length) d.trk = t; else delete d.trk; }
    if (d.cam != null) { const c = cleanKeys(d.cam, 10, 10); if (c) d.cam = c; else delete d.cam; }
    if (d.fld != null && !(Array.isArray(d.fld) && d.fld.length === d.pts.length && d.fld.every(p => Array.isArray(p) && p.length === 2 && p.every(num)))) delete d.fld;
    if (d.quad != null && !(Array.isArray(d.quad) && d.quad.length === 4 && d.quad.every(p => Array.isArray(p) && p.length === 2 && p.every(num)))) delete d.quad;
    if (d.ring != null && !(Array.isArray(d.ring) && d.ring.length === 2 && d.ring.every(num))) delete d.ring;
    if (d.off != null) { const o = {}; if (typeof d.off === 'object') for (const k of Object.keys(d.off)) if (/^\d{1,2}$/.test(k) && Array.isArray(d.off[k]) && d.off[k].length === 2 && d.off[k].every(num)) o[k] = d.off[k]; d.off = o; }
    if (d.why != null && !['jogador', 'corte', 'limite'].includes(d.why)) delete d.why;
    if (d.chk != null) { d.chk = Array.isArray(d.chk) ? d.chk.filter(num).slice(0, 50) : []; if (!d.chk.length) delete d.chk; }
    if (d.lost != null && !num(d.lost)) delete d.lost; if (d.mov != null && !['auto', 'mao', 'campo'].includes(d.mov)) delete d.mov; if (d.mov && !moves(d)) delete d.mov;
    if (d.behind) d.behind = true; else delete d.behind;
    if (d.meas != null) d.meas = !!d.meas; if (d.rev != null) d.rev = +d.rev || 0; return d;
  }
  function cleanCals(l) {
    return (Array.isArray(l) ? l : []).filter(c => c && typeof c === 'object').map((c, i) => ({ id: String(c.id || '').replace(/[^\w-]/g, '') || 'cal_' + i, angle: +c.angle || 0, t: +c.t || 0, fixed: !!c.fixed, L: +c.L || 105, W: +c.W || 68, asp: +c.asp || 16 / 9, pairs: (Array.isArray(c.pairs) ? c.pairs : []).filter(p => Array.isArray(p) && p.length === 4 && p.every(num)), keys: cleanKeys(c.keys, 10, 10) })).filter(c => c.keys);
  }

  /* ---------- pontos e linhas do campo, em metros ---------- */
  function geometry(sport, rules) {
    const P = [], lines = [], pt = (n, x, y) => P.push({ name: n, x, y }), ln = (...p) => lines.push(p), arc = (cx, cy, r, a, b) => { const l = [], n = Math.max(8, Math.round(Math.abs(b - a) * 10)); for (let k = 0; k <= n; k++) { const t = a + (b - a) * k / n; l.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } lines.push(l); };
    let L = 105, W = 68, both; const box = (x, y, X, Y) => ln([x, y], [X, y], [X, Y], [x, Y], [x, y]);
    both = f => { for (const s of [0, 1]) f(x => s ? L - x : x, s ? 'direita' : 'esquerda', s); };
    if (sport === 'futsal') {
      L = 40; W = 20; box(0, 0, L, W); ln([20, 0], [20, 20]); arc(20, 10, 3, 0, 2 * Math.PI);
      both((X, n, s) => { const a = [], c = (cy, t0, t1) => { for (let k = 0; k <= 10; k++) { const t = t0 + (t1 - t0) * k / 10; a.push([X(6 * Math.cos(t)), cy + 6 * Math.sin(t)]); } }; c(8.5, -Math.PI / 2, 0); c(11.5, 0, Math.PI / 2); ln(...a);
        pt('Canto de cima, ' + n, X(0), 0); pt('Canto de baixo, ' + n, X(0), 20); pt('Área na linha de fundo (cima), ' + n, X(0), 2.5); pt('Área na linha de fundo (baixo), ' + n, X(0), 17.5); pt('Trave de cima, ' + n, X(0), 8.5); pt('Trave de baixo, ' + n, X(0), 11.5); pt('Pênalti (6 m), ' + n, X(6), 10); pt('Tiro livre (10 m), ' + n, X(10), 10); });
      pt('Meio com a lateral de cima', 20, 0); pt('Centro da quadra', 20, 10); pt('Meio com a lateral de baixo', 20, 20); pt('Círculo central (cima)', 20, 7); pt('Círculo central (baixo)', 20, 13);
    } else if (sport === 'basquete') {
      const r = Object.assign({ keyW: 4.9, keyL: 5.8, hoop: 1.575, corner: 6.6, three: 6.75, court: { L: 28, W: 15 } }, rules || {}); L = r.court.L; W = r.court.W; const c = W / 2; box(0, 0, L, W); ln([L / 2, 0], [L / 2, W]); arc(L / 2, c, 1.8, 0, 2 * Math.PI);
      const xa = r.hoop + Math.sqrt(Math.max(0, r.three * r.three - r.corner * r.corner)), ang = Math.asin(Math.min(1, r.corner / r.three));
      both((X, n) => { box(X(0), c - r.keyW / 2, X(r.keyL), c + r.keyW / 2); const a = [[X(0), c - r.corner], [X(xa), c - r.corner]]; for (let k = 1; k < 20; k++) { const t = -ang + 2 * ang * k / 20; a.push([X(r.hoop + r.three * Math.cos(t)), c + r.three * Math.sin(t)]); } a.push([X(xa), c + r.corner], [X(0), c + r.corner]); ln(...a);
        pt('Canto de cima, ' + n, X(0), 0); pt('Canto de baixo, ' + n, X(0), W); pt('Garrafão no fundo (cima), ' + n, X(0), c - r.keyW / 2); pt('Garrafão no fundo (baixo), ' + n, X(0), c + r.keyW / 2); pt('Lance livre (cima), ' + n, X(r.keyL), c - r.keyW / 2); pt('Lance livre (baixo), ' + n, X(r.keyL), c + r.keyW / 2); pt('Linha de 3 no fundo (cima), ' + n, X(0), c - r.corner); pt('Linha de 3 no fundo (baixo), ' + n, X(0), c + r.corner); });
      pt('Meio com a lateral de cima', L / 2, 0); pt('Centro da quadra', L / 2, c); pt('Meio com a lateral de baixo', L / 2, W);
    } else if (sport === 'volei') {
      L = 24; W = 13; box(3, 2, 21, 11); for (const x of [9, 12, 15]) ln([x, 2], [x, 11]);
      both((X, n) => { pt('Canto de cima, ' + n, X(3), 2); pt('Canto de baixo, ' + n, X(3), 11); pt('Linha de 3 m (cima), ' + n, X(9), 2); pt('Linha de 3 m (baixo), ' + n, X(9), 11); }); pt('Sob a rede (cima)', 12, 2); pt('Sob a rede (baixo)', 12, 11);
    } else {
      box(0, 0, L, W); ln([52.5, 0], [52.5, 68]); arc(52.5, 34, 9.15, 0, 2 * Math.PI); const da = Math.acos(5.5 / 9.15);
      both((X, n, s) => { box(X(0), 13.84, X(16.5), 54.16); box(X(0), 24.84, X(5.5), 43.16); arc(X(11), 34, 9.15, s ? Math.PI - da : -da, s ? Math.PI + da : da);
        pt('Escanteio de cima, ' + n, X(0), 0); pt('Escanteio de baixo, ' + n, X(0), 68); pt('Grande área no fundo (cima), ' + n, X(0), 13.84); pt('Grande área no fundo (baixo), ' + n, X(0), 54.16); pt('Canto da grande área (cima), ' + n, X(16.5), 13.84); pt('Canto da grande área (baixo), ' + n, X(16.5), 54.16);
        pt('Pequena área no fundo (cima), ' + n, X(0), 24.84); pt('Pequena área no fundo (baixo), ' + n, X(0), 43.16); pt('Canto da pequena área (cima), ' + n, X(5.5), 24.84); pt('Canto da pequena área (baixo), ' + n, X(5.5), 43.16); pt('Marca do pênalti, ' + n, X(11), 34); pt('Meia-lua com a área (cima), ' + n, X(16.5), 34 - Math.sqrt(9.15 * 9.15 - 5.5 * 5.5)); pt('Meia-lua com a área (baixo), ' + n, X(16.5), 34 + Math.sqrt(9.15 * 9.15 - 5.5 * 5.5)); });
      pt('Meio com a lateral de cima', 52.5, 0); pt('Centro do campo', 52.5, 34); pt('Meio com a lateral de baixo', 52.5, 68); pt('Círculo central com o meio (cima)', 52.5, 24.85); pt('Círculo central com o meio (baixo)', 52.5, 43.15); pt('Círculo central, lado esquerdo', 43.35, 34); pt('Círculo central, lado direito', 61.65, 34);
    }
    return { L, W, points: P, lines };
  }

  return { ID, apply, mul, inv, normH, homography, similarity, calibrate, scaleAt, gray, corners, flow, pyramid, consensus, Camera, Player, pathAt, speedAt, matAt, setKey, smooth, thin, thinMat, locate, perPoint, moves, anchor, at, drag, ringShape, fieldAt, toMeters, measureDrawing, cleanDrawing, cleanCals, geometry, r4, r5, sig };
});
