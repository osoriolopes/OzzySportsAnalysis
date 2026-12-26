const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMp4, createMp4Writer, rangeOf } = require('../app/js/core/mp4.js');

const bytes = (n, v) => new Uint8Array(n).fill(v);
/** arquivo na memória com a mesma interface da gravação em partes */
function mem() { let b = new Uint8Array(0); return { write: async (d, pos) => { if (pos == null) { const n = new Uint8Array(b.length + d.length); n.set(b); n.set(d, b.length); b = n; } else b.set(d, pos); }, reader: () => ({ size: b.length, read: async (o, l) => b.slice(o, o + l) }) }; }
const avcC = new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 2, 0x67, 0x64, 1, 0, 1, 0x68]), asc = new Uint8Array([0x11, 0x90]);

test('MP4 gravado é lido de volta: tamanhos, tempos, quadros-chave, codecs', async () => {
  const f = mem(), w = createMp4Writer(f.write);
  const v = w.addVideo({ width: 1280, height: 720, avcC }), a = w.addAudio({ sampleRate: 48000, channels: 2, asc, delay: 1024 });
  await w.start();
  for (let k = 0; k < 60; k++) { await v.add(bytes(100 + k, k), k / 30, 1 / 30, k % 30 === 0); await a.add(bytes(20, 200), 1024 / 48000); }
  await w.finish();
  const m = await parseMp4(f.reader()), vt = m.tracks.find(t => t.type === 'video'), at = m.tracks.find(t => t.type === 'audio');
  assert.equal(vt.codec, 'avc1.640028'); assert.deepEqual([...vt.description], [...avcC]);
  assert.deepEqual([vt.width, vt.height, vt.count], [1280, 720, 60]);
  assert.ok(Math.abs(vt.pts[45] - 1.5) < 1e-4); assert.equal(vt.key[30], 1); assert.equal(vt.key[31], 0);
  assert.equal(at.codec, 'mp4a.40.2'); assert.deepEqual([at.sampleRate, at.channels, at.count], [48000, 2, 60]);
  assert.ok(Math.abs(at.pts[1]) < 1e-4, 'o atraso do codificador de som é descontado');
  const d = await f.reader().read(vt.off[45], vt.size[45]); assert.equal(d.length, 145); assert.ok(d.every(x => x === 45));
});

test('trecho pedido: começa no quadro-chave anterior', async () => {
  const f = mem(), w = createMp4Writer(f.write), v = w.addVideo({ width: 64, height: 64, avcC }); await w.start();
  for (let k = 0; k < 90; k++) await v.add(bytes(5, 1), k / 30, 1 / 30, k % 30 === 0);
  await w.finish();
  const t = (await parseMp4(f.reader())).tracks[0];
  assert.deepEqual(rangeOf(t, 1.5, 2), [30, 61]);
  assert.deepEqual(rangeOf(t, 0, 0.1), [0, 4]);
  assert.deepEqual(rangeOf(t, 50, 60), [60, 90]);
});

test('arquivo de outro formato: avisa que não dá (a exportação usa o modo comum)', async () => {
  await assert.rejects(parseMp4({ size: 40, read: async () => bytes(40, 7) }), /MP4/);
});
