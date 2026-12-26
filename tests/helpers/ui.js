// Base dos testes de tela: abre o navegador escondido uma vez por arquivo e dá uma página limpa a cada teste.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, fixtures } = require('./browser.js');
module.exports = videos => {
  let nav, vid;
  before(async () => { if (videos) vid = await fixtures(videos); nav = await launch(vid && vid.dir); }, { timeout: 40000 });
  after(async () => { if (nav) await nav.close(); if (vid) vid.remove(); });
  /** teste com uma página nova; no fim confere que nenhum erro ficou escondido (opt.errors: o teste provoca erros) */
  const ui = (name, fn, opt) => test(name, { timeout: (opt && opt.timeout) || 40000 }, async () => { const pg = await nav.page(); try { await fn(pg); if (!(opt && opt.errors)) assert.deepEqual(pg.errors, []); } finally { await pg.close(); } });
  return { ui, assert, GOL: { id: 'g1', code: 'Gol', start: 1, end: 3, t: 2, team: 'home', score: 1 } };
};
