// Usa o conversor de verdade do Windows. O vídeo de teste (AVI com Motion JPEG) é montado aqui mesmo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createConverter, needsConversion } = require('../electron/convert.js');
const { makeAvi } = require('./helpers/media.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ozzy cv ção-')); // espaço e acento, como em pastas reais
const win = process.platform === 'win32';

test('AVI vira MP4 com o mesmo tamanho; o original fica intacto; nome repetido não sobrescreve', { skip: !win }, async () => {
  const d = tmp(), avi = path.join(d, "jogo d'água & 50%.avi"), out = path.join(d, 'saida'); makeAvi(avi, 2);
  const before = fs.readFileSync(avi), c = createConverter(), seen = [];
  const a = await c.convert(avi, out, p => seen.push(p)).promise;
  assert.equal(path.basename(a), "jogo d'água & 50%.mp4");
  assert.ok(fs.statSync(a).size > 2000);
  const { parseMp4, fileReader } = require('../app/js/core/mp4.js');
  const info = await parseMp4(fileReader(a)), v = info.tracks.find(t => t.type === 'video');
  assert.deepEqual([v.width, v.height, v.count], [320, 240, 50]);
  assert.deepEqual(fs.readFileSync(avi), before);
  assert.equal(seen.at(-1), 1);
  const b = await c.convert(avi, out).promise; assert.notEqual(a, b);
  assert.equal(fs.readdirSync(out).filter(f => !f.endsWith('.mp4')).length, 0, 'sem sobras');
});

test('arquivo que não é vídeo: erro claro e nenhum arquivo deixado para trás', { skip: !win }, async () => {
  const d = tmp(), f = path.join(d, 'falso.avi'), out = path.join(d, 'saida'); fs.writeFileSync(f, 'isto não é vídeo');
  await assert.rejects(createConverter().convert(f, out).promise, /não conseguiu converter/);
  assert.deepEqual(fs.readdirSync(out), []);
});

test('cancelar para o conversor e apaga o arquivo incompleto', { skip: !win }, async () => {
  const d = tmp(), avi = path.join(d, 'a.avi'), out = path.join(d, 'saida'); makeAvi(avi, 20);
  const j = createConverter().convert(avi, out); setTimeout(j.cancel, 700);
  assert.equal(await j.promise, null);
  assert.deepEqual(fs.readdirSync(out), []);
});

test('quais arquivos precisam de conversão', () => {
  assert.equal(needsConversion('C:\\a\\jogo.AVI'), true); assert.equal(needsConversion('jogo.mkv'), true);
  assert.equal(needsConversion('jogo.mp4'), false); assert.equal(needsConversion('jogo.exe'), false);
});
