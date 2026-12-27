const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createStreams, freeSpace, friendlyError } = require('../electron/streams.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ozzy-st-'));
/** disco que aceita só "limit" bytes: a gravação seguinte falha como num disco cheio */
const fullDisk = limit => ({ open: async (f, flags) => {
  const fh = await fs.promises.open(f, flags); let n = 0;
  return { write: async (b, o, len, pos) => { if (n + len > limit) { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; throw e; } n += len; return fh.write(b, o, len, pos); }, truncate: l => fh.truncate(l), close: () => fh.close() };
} });

test('disco cheio no meio da captura: o que já foi gravado continua no arquivo', async () => {
  const f = path.join(tmp(), 'jogo.mp4'), s = createStreams(fullDisk(5000));
  const id = await s.open(f, { unique: true });
  for (let k = 0; k < 5; k++) await s.write(id, new Uint8Array(1000).fill(k + 1));
  await assert.rejects(s.write(id, new Uint8Array(1000)), /ENOSPC/);
  await assert.rejects(s.write(id, new Uint8Array(10)), /ENOSPC/, 'depois da falha nada mais entra (evita buraco no vídeo)');
  assert.equal(await s.close(id), f);
  assert.equal(fs.statSync(f).size, 5000);
});

test('nome repetido na pasta não apaga o clipe que já existia, nem ao cancelar', async () => {
  const d = tmp(), f = path.join(d, 'gol.mp4'); fs.writeFileSync(f, 'antigo');
  const s = createStreams();
  const a = await s.open(f, { unique: true }); await s.write(a, Buffer.from('novo'));
  assert.equal(await s.close(a), path.join(d, 'gol (2).mp4'));
  const b = await s.open(f, { unique: true }); await s.write(b, Buffer.from('x')); await s.abort(b);
  assert.deepEqual(fs.readdirSync(d).sort(), ['gol (2).mp4', 'gol.mp4']);
  assert.equal(fs.readFileSync(f, 'utf8'), 'antigo');
});

test('substituir um arquivo escolhido: só troca no fim, e cancelar mantém o antigo', async () => {
  const d = tmp(), f = path.join(d, 'video.mp4'); fs.writeFileSync(f, 'antigo');
  const s = createStreams();
  const a = await s.open(f, {}); await s.write(a, Buffer.from('meio')); await s.abort(a);
  assert.equal(fs.readFileSync(f, 'utf8'), 'antigo');
  const b = await s.open(f, {}); await s.write(b, Buffer.from('novo')); assert.equal(await s.close(b), f);
  assert.equal(fs.readFileSync(f, 'utf8'), 'novo');
  assert.deepEqual(fs.readdirSync(d), ['video.mp4']);
});

test('gravação vazia não deixa arquivo; ordem dos blocos é mantida', async () => {
  const d = tmp(), s = createStreams();
  const a = await s.open(path.join(d, 'a.mp4'), { unique: true }); assert.equal(await s.close(a), null);
  assert.deepEqual(fs.readdirSync(d), []);
  const b = await s.open(path.join(d, 'b.mp4'), { unique: true });
  await Promise.all(['1', '2', '3', '4'].map(x => s.write(b, Buffer.from(x))));
  assert.equal(fs.readFileSync(await s.close(b), 'utf8'), '1234');
});

test('bloco com posição (cabeçalho regravado no fim do vídeo)', async () => {
  const d = tmp(), s = createStreams(), a = await s.open(path.join(d, 'a.mp4'), { unique: true });
  await s.write(a, Buffer.from('0000dados')); await s.write(a, Buffer.from('1234'), 0); await s.write(a, Buffer.from('!'));
  assert.equal(fs.readFileSync(await s.close(a), 'utf8'), '1234dados!');
});

test('espaço livre: pasta que ainda não existe usa a pasta acima', async () => {
  const n = await freeSpace(path.join(tmp(), 'nao', 'existe'));
  assert.ok(n > 0);
});

test('erros do Windows viram frases que dizem o que fazer', () => {
  assert.match(friendlyError({ code: 'EBUSY' }, 'C:\\x\\dados.csv').message, /dados\.csv.*aberto em outro programa/);
  assert.match(friendlyError({ code: 'EPERM' }, 'C:\\x\\dados.csv').message, /aberto em outro programa|permissão/);
  assert.match(friendlyError({ code: 'ENOSPC' }, 'a').message, /disco está cheio/);
  assert.equal(friendlyError(new Error('outro'), 'a').message, 'outro');
});

test('recomeçar: o arquivo aberto fica vazio e recebe a gravação nova desde o começo', async () => {
  const f = path.join(tmp(), 'v.mp4'), s = createStreams(), id = await s.open(f, { unique: true });
  await s.write(id, new Uint8Array(500).fill(1)); await s.reset(id); await s.write(id, new Uint8Array(200).fill(2)); await s.write(id, Uint8Array.of(9), 3);
  assert.equal(await s.close(id), f); const b = fs.readFileSync(f); assert.equal(b.length, 200); assert.deepEqual([...b.subarray(0, 5)], [2, 2, 2, 9, 2]);
});

test('pasta por tipo de lance: nome válido no Windows e sempre dentro da pasta escolhida', () => {
  const { subfolder } = require('../electron/streams.js'), root = path.join(os.tmpdir(), 'saida'), n = s => path.basename(subfolder(root, s));
  assert.equal(n('Finalização'), 'Finalização'); assert.equal(n('Escanteio: curto?'), 'Escanteio curto'); assert.equal(n('Gol. '), 'Gol'); assert.equal(n('CON'), 'CON_'); assert.equal(n('aux.x'), 'aux.x_');
  for (const s of ['..', '../../fora', '..\\..\\fora', 'C:\\Windows', '/etc', 'a/b', '', '   ', '.', '\u0000x', 'x'.repeat(300)]) { const d = subfolder(root, s); assert.equal(path.dirname(d), root, JSON.stringify(s)); assert.ok(n(s).length > 0 && n(s).length <= 80); }
});
