const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createStore } = require('../electron/datastore.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ozzy-ds-'));

test('gravação guarda a versão anterior e lê de volta', async () => {
  const d = tmp(), s = createStore(d);
  await s.set('library', { v: 1 }); await s.set('library', { v: 2 });
  assert.deepEqual(s.get('library'), { v: 2 });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'library.json.bak'), 'utf8')), { v: 1 });
  assert.equal(s.get('nao-existe'), null);
});

test('arquivo danificado: recupera a versão anterior, guarda o danificado e avisa', async () => {
  const d = tmp(), s = createStore(d);
  await s.set('library', { teams: ['A'] }); await s.set('library', { teams: ['A', 'B'] });
  fs.writeFileSync(path.join(d, 'library.json'), '{"teams": [corromp');
  assert.deepEqual(s.get('library'), { teams: ['A'] });
  assert.deepEqual(s.recovered(), ['library']);
  assert.ok(fs.readdirSync(d).some(f => f.startsWith('library.danificado-')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'library.json'), 'utf8')), { teams: ['A'] }); // reparado
});

test('danificado e sem versão anterior: erro, nunca "não existe" (não recria vazia por cima)', async () => {
  const d = tmp(), s = createStore(d);
  fs.writeFileSync(path.join(d, 'library.json'), 'lixo');
  assert.throws(() => s.get('library'), /ARQUIVO_DANIFICADO/);
  assert.equal(fs.readFileSync(path.join(d, 'library.json'), 'utf8'), 'lixo'); // intacto
});

test('excluir remove também a cópia, e nomes não saem da pasta de dados', async () => {
  const d = tmp(), s = createStore(d);
  await s.set('project-a', { x: 1 }); await s.set('project-a', { x: 2 }); s.del('project-a');
  assert.equal(s.get('project-a'), null);
  await s.set('../../fora', { x: 1 });
  assert.ok(fs.existsSync(path.join(d, 'fora.json')));
  assert.deepEqual(s.list('../../'), []);
  await s.set('backups/prj_1-2026', { a: 1 }); await s.set('backups/prj_2-2026', { a: 1 });
  assert.deepEqual(s.list('backups/prj_1'), ['backups/prj_1-2026']);
});
