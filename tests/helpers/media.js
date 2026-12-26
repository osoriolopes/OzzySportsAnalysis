// Vídeos pequenos para os testes, montados sem programas externos.
const fs = require('fs'), path = require('path');
const JPG = [0, 1, 2, 3].map(k => fs.readFileSync(path.join(__dirname, 'quadro' + k + '.jpg'))); // 320×240, cores diferentes
const ck = (id, d) => { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(d.length, 4); return Buffer.concat(d.length & 1 ? [h, d, Buffer.alloc(1)] : [h, d]); };
const list = (t, ...d) => ck('LIST', Buffer.concat([Buffer.from(t, 'latin1'), ...d]));
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x | 0, i * 4)); return b; };
const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16LE(x, i * 2)); return b; };
/** AVI (Motion JPEG 25 q/s + som PCM 440 Hz) com "sec" segundos; o quadro muda de cor a cada 10 quadros */
function makeAvi(file, sec) {
  const W = 320, H = 240, FPS = 25, N = sec * FPS, SR = 44100, sp = SR / FPS;
  const avih = u32(40000, 0, 0, 0x10, N, 0, 2, 1 << 20, W, H, 0, 0, 0, 0);
  const sv = Buffer.concat([Buffer.from('vidsMJPG'), u32(0), u16(0, 0), u32(0, 1, FPS, 0, N, 1 << 20, -1, 0), u16(0, 0, W, H)]);
  const bi = Buffer.concat([u32(40, W, H), u16(1, 24), Buffer.from('MJPG'), u32(W * H * 3, 0, 0, 0, 0)]);
  const sa = Buffer.concat([Buffer.from('auds\0\0\0\0', 'latin1'), u32(0), u16(0, 0), u32(0, 1, SR, 0, SR * sec, 1 << 16, -1, 2), u16(0, 0, 0, 0)]);
  const wf = Buffer.concat([u16(1, 1), u32(SR, SR * 2), u16(2, 16, 0)]);
  const mv = [], ix = []; let off = 4;
  for (let k = 0; k < N; k++) {
    const au = Buffer.alloc(sp * 2); for (let j = 0; j < sp; j++) au.writeInt16LE(Math.round(9000 * Math.sin(2 * Math.PI * 440 * (k * sp + j) / SR)), j * 2);
    for (const [id, d] of [['00dc', JPG[Math.floor(k / 10) % 4]], ['01wb', au]]) { const c = ck(id, d); mv.push(c); ix.push(Buffer.concat([Buffer.from(id), u32(0x10, off, d.length)])); off += c.length; }
  }
  fs.writeFileSync(file, ck('RIFF', Buffer.concat([Buffer.from('AVI '), list('hdrl', ck('avih', avih), list('strl', ck('strh', sv), ck('strf', bi)), list('strl', ck('strh', sa), ck('strf', wf))), list('movi', ...mv), ck('idx1', Buffer.concat(ix))])));
}
module.exports = { makeAvi };
