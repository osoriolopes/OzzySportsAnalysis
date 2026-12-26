/* Partida simulada para testar o tracking: câmera de verdade (posição, giro, zoom), gramado com textura e linhas,
 * jogadores que correm. A posição certa de tudo é conhecida em cada instante. Roda no Node e dentro da página. */
(function (root, factory) { const m = factory(); if (typeof module !== 'undefined' && module.exports) module.exports = m; else root.Scene = m; })(typeof self !== 'undefined' ? self : this, function () {
  const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = hash(X, Y), b = hash(X + 1, Y), c = hash(X, Y + 1), d = hash(X + 1, Y + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  /** câmera de transmissão na lateral de baixo; pan em graus, zoom = distância focal em larguras de imagem */
  function camera(pan, tilt, f, w, h) {
    const C = [52.5, 100, 22], a = pan * Math.PI / 180, b = tilt * Math.PI / 180, F = f * w;
    const right = [Math.cos(a), Math.sin(a), 0], fwd = [Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), -Math.sin(b)];
    const down = [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]];
    const row = (v, k, c) => { const r = [F * k * v[0] + c * fwd[0], F * k * v[1] + c * fwd[1], F * k * v[2] + c * fwd[2]]; r.push(-(r[0] * C[0] + r[1] * C[1] + r[2] * C[2])); return r; };
    const P = [row(right, 1, w / 2), row(down, 1, h / 2), [...fwd, -(fwd[0] * C[0] + fwd[1] * C[1] + fwd[2] * C[2])]];
    if (P[1][2] > 0) { for (let i = 0; i < 4; i++) P[1][i] = h * P[2][i] - P[1][i]; } // "para cima" no mundo = para cima na imagem
    return (x, y, z) => { const v = P.map(r => r[0] * x + r[1] * y + r[2] * (z || 0) + r[3]); return [v[0] / v[2], v[1] / v[2], v[2]]; };
  }
  function lineAt(x, y) { // linhas do campo, 14 cm
    const e = 0.07, on = (a, b) => Math.abs(a - b) < e; if (x < -e || y < -e || x > 105 + e || y > 68 + e) return false;
    if (on(x, 0) || on(x, 105) || on(y, 0) || on(y, 68) || on(x, 52.5)) return true; if (on(Math.hypot(x - 52.5, y - 34), 9.15)) return true;
    const u = Math.min(x, 105 - x); if (u < 16.5 + e && y > 13.84 - e && y < 54.16 + e && (on(u, 16.5) || on(y, 13.84) || on(y, 54.16))) return true;
    if (u < 5.5 + e && y > 24.84 - e && y < 43.16 + e && (on(u, 5.5) || on(y, 24.84) || on(y, 43.16))) return true; return u > 16.5 && on(Math.hypot(u - 11, y - 34), 9.15);
  }
  /** opts: {w, h, pan(t), tilt(t), f(t), players: [{pos(t) → [x, y], shirt, shorts}], seed, plain} */
  function make(opts) {
    const o = Object.assign({ w: 640, h: 360, pan: () => 0, tilt: () => 16, f: () => 1.1, players: [], grain: 5 }, opts);
    const cam = t => camera(o.pan(t), o.tilt(t), o.f(t), o.w, o.h);
    function homo(c) { // metros → imagem, tirada da própria câmera (z = 0)
      const p = (x, y) => { const v = c(x, y, 0); return [v[0] * v[2], v[1] * v[2], v[2]]; }, O = p(0, 0), X = p(1, 0), Y = p(0, 1);
      return [X[0] - O[0], Y[0] - O[0], O[0], X[1] - O[1], Y[1] - O[1], O[1], X[2] - O[2], Y[2] - O[2], O[2]];
    }
    function inv(m) { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, D = d * h - e * g, t = a * A + b * B + c * D; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, D, b * g - a * h, a * e - b * d].map(v => v / t); }
    function frame(t) {
      const { w, h } = o, d = new Uint8ClampedArray(w * h * 4), c = cam(t), M = homo(c), I = inv(M), fr = Math.round(t * 1000);
      for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
        const q = I[6] * x + I[7] * y + I[8], X = (I[0] * x + I[1] * y + I[2]) / q, Y = (I[3] * x + I[4] * y + I[5]) / q, g = (hash(x + fr * 7, y + fr * 13) - 0.5) * 2 * o.grain; let r, G, b;
        const front = M[6] * X + M[7] * Y + M[8] > 0;
        if (!front || Y < -6) { const n = noise(front ? X * 1.5 : x / 6, front ? Y * 0.4 : y / 6); r = 60 + n * 90; G = 60 + n * 60; b = 80 + n * 80; } // arquibancada
        else if (lineAt(X, Y)) { r = 225; G = 232; b = 225; }
        else { const s = Math.floor(X / 5.25) & 1 ? 12 : 0, n = o.plain ? 0 : (noise(X * 2.2, Y * 2.2) - 0.5) * 22 + (noise(X * 0.6 + 50, Y * 0.6) - 0.5) * 16; r = 52 + s + n; G = 118 + s + n; b = 56 + s * 0.5 + n; }
        d[p] = r + g; d[p + 1] = G + g; d[p + 2] = b + g; d[p + 3] = 255;
      }
      const ps = o.players.map((pl, i) => ({ pl, i, pos: pl.pos(t) })).filter(v => v.pos).sort((a, b) => a.pos[1] - b.pos[1]);
      for (const { pl, i, pos } of ps) {
        const f = c(pos[0], pos[1], 0), top = c(pos[0], pos[1], 1.82); if (!(f[2] > 0)) continue; const H = f[1] - top[1], cx = f[0], sw = Math.sin(t * 14 + i) * 0.09;
        const put = (X, Y, col) => { X = Math.round(X); Y = Math.round(Y); if (X < 0 || Y < 0 || X >= w || Y >= h) return; const p = (Y * w + X) * 4; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; };
        for (let Y = Math.floor(top[1]); Y <= f[1]; Y++) for (let X = Math.floor(cx - H * 0.24); X <= cx + H * 0.24; X++) {
          const u = (X - cx) / H, v = (f[1] - Y) / H; let col = null;
          if (v > 0.86) { if (Math.hypot(u, v - 0.93) < 0.07) col = [150, 105, 80]; } else if (v > 0.5) { if (Math.abs(u) < 0.13) col = pl.shirt; else if (Math.abs(u) < 0.18 && v > 0.62) col = [150, 105, 80]; } else if (v > 0.34) { if (Math.abs(u) < 0.12) col = pl.shorts; }
          else { const k = (0.34 - v) / 0.34; if (Math.abs(u - (0.05 + sw * k)) < 0.045 || Math.abs(u + (0.05 + sw * k)) < 0.045) col = v < 0.2 ? pl.socks || pl.shirt : [150, 105, 80]; }
          if (col) put(X, Y, col);
        }
      }
      return { w, h, data: d };
    }
    /** posição certa na imagem (0–1) de um ponto do campo */
    const project = (t, x, y, z) => { const v = cam(t)(x, y, z || 0); return [v[0] / o.w, v[1] / o.h]; };
    return { frame, project, homo: t => homo(cam(t)), w: o.w, h: o.h, players: o.players };
  }
  const RED = { shirt: [200, 30, 35], shorts: [240, 240, 240], socks: [200, 30, 35] }, BLUE = { shirt: [30, 60, 190], shorts: [30, 60, 190], socks: [240, 240, 240] }, WHITE = { shirt: [240, 240, 240], shorts: [30, 30, 40] };
  return { make, RED, BLUE, WHITE };
});
