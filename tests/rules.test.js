// Regras de placar, minutos, faltas e lados de cada esporte.
const test = require('node:test');
const assert = require('node:assert/strict');
const CORE = process.env.OZZY_CORE || '../app/js/core/';
const SP = require(CORE + 'sports.js'), O = require(CORE + 'ops.js'), M = require(CORE + 'model.js'), IO = require(CORE + 'io.js');
const inst = o => Object.assign({ id: 'i' + Math.random(), code: 'Falta', start: 0, end: 1, t: 0, team: 'home', player: '', labels: [] }, o);

test('futebol: a disputa de pênaltis não soma minutos (120, não 135)', () => {
  const periods = [0, 2700, 5400, 6300, 7200].map((b, k) => ({ name: SP.SPORTS.futebol.periods[k], start: b * 1.1, base: b }));
  const p = { periods, lineup: { home: ['a', 'c'], away: [] }, subs: [{ t: periods[4].start + 30, team: 'home', out: 'c', in: 'g' }], instances: [] };
  assert.equal(O.minutesPlayed(p, 'a'), 120); assert.equal(O.minutesPlayed(p, 'c'), 120); assert.equal(O.minutesPlayed(p, 'g'), 0);
});
test('futebol: substituição registrada sem escalação — quem saiu jogou desde o começo', () => {
  const p = { periods: [{ start: 0, base: 0 }, { start: 3000, base: 2700 }], lineup: { home: [], away: [] }, subs: [{ t: 1800, out: 'a', in: 'b' }], instances: [] };
  assert.equal(O.minutesPlayed(p, 'a'), 30); assert.equal(O.minutesPlayed(p, 'b'), 60); assert.equal(O.minutesPlayed(p, 'x'), null);
});
test('basquete: troca de lado só no intervalo; futebol e vôlei, a cada período', () => {
  const at = { home: 'right' }, dirs = s => [0, 1, 2, 3, 4].map(k => O.attackDir('home', k, at, s));
  assert.deepEqual(dirs('basquete'), ['right', 'right', 'left', 'left', 'left']);
  assert.deepEqual(dirs('futebol'), ['right', 'left', 'right', 'left', 'right']);
  const per = [0, 100, 200, 300].map(s => ({ start: s })), i = { team: 'home', start: 110, end: 112, t: 111, loc: { x: .8, y: .3 } };
  assert.deepEqual(O.normLoc(i, per, at, 'right', 'basquete'), i.loc);
});
test('faltas de equipe: a prorrogação continua o último período (FIBA e futsal); na NBA, conta do zero', () => {
  const per = n => Array.from({ length: n }, (_, k) => ({ start: k * 100 })), f = [310, 320, 330, 340, 410].map(t => inst({ t, start: t, end: t + 1 }));
  const b = { sport: 'basquete', rules: SP.defaultRules('basquete', 'FIBA'), periods: per(5), instances: f };
  assert.equal(SP.teamFouls(b, 3).home, 4); assert.equal(SP.teamFouls(b, 4).home, 5);
  assert.equal(SP.teamFouls(Object.assign({}, b, { rules: SP.defaultRules('basquete', 'NBA') }), 4).home, 1);
  const s = { sport: 'futsal', periods: per(5), instances: [10, 110, 120, 210, 310, 410].map(t => inst({ t, start: t, end: t + 1 })) };
  assert.deepEqual([0, 1, 2, 3, 4].map(k => SP.teamFouls(s, k).home), [1, 2, 3, 4, 1]);
});
test('minutos em quadra: sem escalação não dá para saber (null, não zero)', () => {
  const p = { sport: 'futsal', periods: [{ start: 0, end: 1000, len: 20 }, { start: 1000, end: 2000, len: 20 }], lineup: { home: [], away: [] }, subs: [], instances: [] };
  assert.equal(SP.minutesOnCourt(p, 'a'), null);
  p.lineup.home = ['a']; assert.equal(SP.minutesOnCourt(p, 'a'), 40); assert.equal(SP.minutesOnCourt(p, 'visitante'), null);
  p.lineup.home = []; p.subs = [{ t: 500, out: 'a', in: 'b' }]; assert.equal(SP.minutesOnCourt(p, 'a'), 10); assert.equal(SP.minutesOnCourt(p, 'b'), 30);
});
test('expulsão no futsal e exclusão por faltas no basquete encerram os minutos', () => {
  const periods = [{ start: 0, end: 1000, len: 20 }, { start: 1000, end: 2000, len: 20 }];
  const f = { sport: 'futsal', periods, lineup: { home: ['a'], away: [] }, subs: [], instances: [inst({ code: 'Cartão', t: 1000, player: 'a', labels: [{ text: 'Vermelho' }] })] };
  assert.equal(SP.minutesOnCourt(f, 'a'), 20);
  const b = { sport: 'basquete', rules: SP.defaultRules('basquete', 'FIBA'), periods: [0, 1, 2, 3].map(k => ({ start: k * 100, end: k * 100 + 100, len: 10 })), lineup: { home: ['a'], away: [] }, subs: [], instances: [10, 20, 30, 40, 250].map(t => inst({ t, player: 'a' })) };
  assert.equal(SP.minutesOnCourt(b, 'a'), 25);
});
test('gols importados sem somar ao placar nunca mexem nele, mas continuam sendo gols', () => {
  const ctx = { isGoal: i => i.code === 'Gol', points: () => 1 };
  const g = [inst({ code: 'Gol', noScore: true }), inst({ code: 'Gol' })];
  assert.deepEqual(SP.scoreOf({ sport: 'futebol', instances: g }, ctx), { home: 1, away: 0 });
  assert.deepEqual(SP.scoreOf({ sport: 'basquete', instances: g }, ctx), { home: 1, away: 0 });
});
test('nomes da prorrogação e data no horário local', () => {
  assert.deepEqual(SP.SPORTS.futebol.periods.slice(2, 4), ['1ª Prorrogação', '2ª Prorrogação']);
  assert.deepEqual(SP.SPORTS.futsal.periods.slice(2, 4), ['1ª Prorrogação', '2ª Prorrogação']);
  const RD = Date; global.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [2026, 11, 21, 23, 30])); } };
  try { assert.equal(M.newProject({}).date, '2026-12-21'); } finally { global.Date = RD; }
});
test('planilhas: números sem restos de conta (12.300000000000001)', () => {
  assert.match(IO.toCSV([[0.1 + 0.2, 12.300000000000001, 5]]), /0,3;12,3;5\r\n/);
  const x = Buffer.from(IO.toXLSX([{ name: 'a', rows: [['h'], [0.1 + 0.2]] }])).toString('latin1'); assert.match(x, /<v>0\.3<\/v>/);
});
