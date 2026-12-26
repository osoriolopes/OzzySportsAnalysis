const test = require('node:test');
const assert = require('node:assert/strict');
const SP = require('../app/js/core/sports.js');
const M = require('../app/js/core/model.js');
const O = require('../app/js/core/ops.js');

const ins = (o) => Object.assign({ id: Math.random().toString(36).slice(2), code: '', start: 0, end: 1, t: null, team: '', player: '', player2: '', labels: [], note: '', loc: null }, o);
const grade = g => [{ group: 'Avaliação', text: g }];

test('perfis: esporte padrão e regras do basquete', () => {
  assert.equal(SP.sportOf({}), 'futebol');
  assert.equal(SP.get('xyz').id, 'futebol');
  assert.deepEqual(['futebol', 'futsal', 'basquete', 'volei'].map(s => SP.get(s).name), ['Futebol', 'Futsal', 'Basquete', 'Vôlei']);
  const fiba = SP.defaultRules('basquete', 'FIBA'), nba = SP.defaultRules('basquete', 'NBA');
  assert.equal(fiba.quarterLen, 10); assert.equal(fiba.foulLimit, 5); assert.equal(fiba.three, 6.75);
  assert.equal(nba.quarterLen, 12); assert.equal(nba.foulLimit, 6); assert.equal(nba.three, 7.24);
  assert.equal(SP.perMinutes('basquete', nba), 48); assert.equal(SP.perMinutes('basquete', fiba), 40); assert.equal(SP.perMinutes('futsal'), 40);
});

test('períodos iniciais e seguintes por esporte', () => {
  assert.equal(SP.initialPeriods('futebol')[0].name, '1º Tempo');
  const fs = SP.periodTemplate('futsal', null, 1); assert.equal(fs.name, '2º Tempo'); assert.equal(fs.base, 1200); assert.equal(fs.len, 20);
  const bk = SP.periodTemplate('basquete', SP.defaultRules('basquete', 'NBA'), 3); assert.equal(bk.name, '4º Quarto'); assert.equal(bk.base, 36 * 60);
  const ot = SP.periodTemplate('basquete', SP.defaultRules('basquete', 'FIBA'), 4); assert.equal(ot.name, '1ª Prorrogação'); assert.equal(ot.len, 5);
  assert.equal(SP.periodTemplate('volei', null, 2).name, '3º Set');
});

test('newProject recebe esporte, regras e períodos do esporte', () => {
  const p = M.newProject({ sport: 'basquete', rulesVariant: 'NBA' });
  assert.equal(p.sport, 'basquete'); assert.equal(p.rules.foulLimit, 6); assert.equal(p.periods[0].name, '1º Quarto'); assert.equal(p.periods[0].len, 12);
  assert.equal(p.dashboardId, 'dash_basquete');
  const v = M.newProject({ sport: 'volei' }); assert.equal(v.periods[0].name, '1º Set'); assert.equal(v.dashboardId, 'dash_volei');
  const f = M.newProject({}); assert.equal(f.sport, 'futebol'); assert.equal(f.dashboardId, 'dash_padrao');
});

test('painéis prontos de cada esporte', () => {
  for (const s of ['futsal', 'basquete', 'volei']) {
    const d = SP.dashboard(s);
    assert.equal(d.id, 'dash_' + s); assert.equal(d.sport, s);
    const keys = d.buttons.map(b => b.key).filter(Boolean);
    assert.equal(new Set(keys).size, keys.length, 'teclas repetidas em ' + s);
  }
  const bk = SP.dashboard('basquete').buttons;
  assert.equal(bk.find(b => b.name === 'Cesta de 3').points, 3);
  assert.equal(bk.find(b => b.name === 'Lance livre convertido').points, 1);
  assert.ok(bk.find(b => b.name === 'Toco'));
  const vo = SP.dashboard('volei').buttons;
  assert.deepEqual(vo.filter(b => b.labelGroup === 'Avaliação').map(b => b.name), ['#', '+', '!', '-', '/', '=']);
});

test('placar: futebol conta gols; basquete soma pontos; cópias não contam', () => {
  const ctx = { isGoal: i => i.code === 'Gol', points: i => ({ 'Cesta de 2': 2, 'Cesta de 3': 3, 'Lance livre convertido': 1 })[i.code] || 0 };
  const fut = { sport: 'futebol', instances: [ins({ code: 'Gol', team: 'home' }), ins({ code: 'Gol', team: 'away' }), ins({ code: 'Gol', team: 'home', copyOf: 'x' })] };
  assert.deepEqual(SP.scoreOf(fut, ctx), { home: 1, away: 1 });
  const bk = { sport: 'basquete', instances: [ins({ code: 'Cesta de 3', team: 'home' }), ins({ code: 'Cesta de 2', team: 'away' }), ins({ code: 'Lance livre convertido', team: 'home' }), ins({ code: 'Arremesso de 2 errado', team: 'home' })] };
  assert.deepEqual(SP.scoreOf(bk, ctx), { home: 4, away: 2 });
});

test('vôlei: saque # e recepção = do mesmo rali valem 1 ponto', () => {
  const p = { sport: 'volei', periods: [{ name: '1º Set', start: 0 }], instances: [
    ins({ code: 'Saque', team: 'home', t: 10, labels: grade('#') }),
    ins({ code: 'Recepção', team: 'away', t: 10.8, labels: grade('=') }),
    ins({ code: 'Saque', team: 'home', t: 30, labels: grade('+') }),
    ins({ code: 'Ataque', team: 'away', t: 34, labels: grade('#') })
  ] };
  const r = SP.rallies(p, {});
  assert.equal(r.list.length, 2);
  assert.deepEqual(r.sets[0].score, { home: 1, away: 1 });
  assert.equal(r.list[1].serve, 'home'); assert.equal(r.list[1].winner, 'away'); assert.equal(r.list[1].sideOut, true);
});

test('vôlei: sem saque codificado, cada "Ponto" conta; ataque bloqueado (/) é ponto do adversário', () => {
  const ctx = { pointTeam: i => i.code === 'Ponto Casa' ? 'home' : i.code === 'Ponto Visitante' ? 'away' : null };
  const p = { sport: 'volei', periods: [{ name: '1º Set', start: 0 }], instances: [
    ins({ code: 'Ponto Casa', team: 'home', t: 5 }), ins({ code: 'Ponto Casa', team: 'home', t: 20 }), ins({ code: 'Ponto Visitante', team: 'away', t: 21 }),
    ins({ code: 'Ataque', team: 'home', t: 40, labels: grade('/') })
  ] };
  assert.deepEqual(SP.rallies(p, ctx).sets[0].score, { home: 2, away: 2 });
});

test('vôlei: sets terminam em 25 com 2 de vantagem; placar = sets vencidos', () => {
  const list = [];
  let t = 0;
  for (let k = 0; k < 25; k++) list.push(ins({ code: 'Ponto Casa', team: 'home', t: t += 10 }));
  for (let k = 0; k < 3; k++) list.push(ins({ code: 'Ponto Visitante', team: 'away', t: t += 10 }));
  const p = { sport: 'volei', periods: [{ name: '1º Set', start: 0 }, { name: '2º Set', start: t - 15 }], instances: list };
  const ctx = { pointTeam: i => i.code === 'Ponto Casa' ? 'home' : 'away' };
  const r = SP.rallies(p, ctx);
  assert.equal(r.sets[0].done, true); assert.equal(r.sets[0].winner, 'home');
  assert.deepEqual(SP.scoreOf(p, ctx), { home: 1, away: 0 });
});

test('vôlei: rodízio gira quem recebe e ganha (P2 → P1) e o rodízio segue o levantador', () => {
  const H = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'], A = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
  const p = { sport: 'volei', periods: [{ name: '1º Set', start: 0, volley: { serve: 'home', home: H, away: A } }], instances: [
    ins({ code: 'Saque', team: 'home', t: 5, labels: grade('-') }), ins({ code: 'Ataque', team: 'away', t: 9, labels: grade('#') }),
    ins({ code: 'Saque', team: 'away', t: 20, labels: grade('+') })
  ] };
  const ctx = { player: id => ({ pos: id === 'a2' ? 'LEV' : '' }) };
  const r = SP.rallies(p, ctx);
  assert.deepEqual(r.list[0].lineup.away, A); assert.equal(r.list[0].rot.away, 2);
  assert.deepEqual(r.list[1].lineup.away, ['a2', 'a3', 'a4', 'a5', 'a6', 'a1']); assert.equal(r.list[1].rot.away, 1);
  assert.equal(r.list[1].serve, 'away');
});

test('vôlei: zonas 1–6 dos dois lados da rede', () => {
  // área 24×13 m: quadra de x 3–21, y 2–11; rede em x = 12
  const at = (cx, cy) => SP.volleyZone((cx + 3) / 24, (cy + 2) / 13);
  assert.equal(at(8, 1).zone, 4); assert.equal(at(8, 4.5).zone, 3); assert.equal(at(8, 8).zone, 2);
  assert.equal(at(1, 1).zone, 5); assert.equal(at(1, 4.5).zone, 6); assert.equal(at(1, 8).zone, 1);
  assert.equal(at(10, 8).zone, 4); assert.equal(at(17, 1).zone, 1); assert.equal(at(17, 8).zone, 5);
  assert.equal(at(-2, 4).out, true);
});

test('basquete: zonas de arremesso FIBA e NBA', () => {
  const f = SP.defaultRules('basquete', 'FIBA'), n = SP.defaultRules('basquete', 'NBA');
  const at = (r, px, py) => SP.basketZone({ x: px / r.court.L, y: py / r.court.W }, r);
  assert.equal(at(f, 1.575 + 7, 7.5).three, true);   // 7 m da cesta
  assert.equal(at(n, 1.6 + 7, 7.62).three, false);   // 7 m na NBA ainda é 2
  assert.equal(at(f, 1.0, 0.5).zone, 'canto3');
  assert.equal(at(f, 1.575 + 0.8, 7.5).zone, 'restrito');
  assert.equal(at(f, 4.5, 6.5).zone, 'garrafao');
  assert.equal(at(f, 6.5, 3.5).zone, 'media');
});

test('basquete: box score com assistência pelo 2º jogador', () => {
  const ctx = { points: i => ({ 'Cesta de 2': 2, 'Cesta de 3': 3, 'Lance livre convertido': 1 })[i.code] || 0 };
  const list = [
    ins({ code: 'Cesta de 3', team: 'home', player: 'p1', player2: 'p2' }), ins({ code: 'Arremesso de 3 errado', team: 'home', player: 'p1' }),
    ins({ code: 'Lance livre convertido', team: 'home', player: 'p1' }), ins({ code: 'Lance livre errado', team: 'home', player: 'p1' }),
    ins({ code: 'Rebote ofensivo', team: 'home', player: 'p2' }), ins({ code: 'Toco', team: 'home', player: 'p2' }), ins({ code: 'Falta pessoal', team: 'home', player: 'p2' })
  ];
  const b = SP.boxScore(list, ctx);
  assert.deepEqual([b.players.p1.pts, b.players.p1.fgm, b.players.p1.fga, b.players.p1.tpm, b.players.p1.tpa, b.players.p1.ftm, b.players.p1.fta], [4, 1, 2, 1, 2, 1, 2]);
  assert.deepEqual([b.players.p2.ast, b.players.p2.oreb, b.players.p2.blk, b.players.p2.pf], [1, 1, 1, 1]);
  assert.equal(b.team.home.pts, 4);
});

test('em quadra: várias entradas e saídas; +/- pelos intervalos', () => {
  const p = { periods: [{ name: '1º Quarto', start: 0 }], lineup: { home: ['p1', 'p2'], away: [] }, subs: [
    { t: 100, team: 'home', out: 'p1', in: 'p2' }, { t: 200, team: 'home', out: 'p3', in: 'p1' }] };
  assert.deepEqual(SP.onCourt(p, 'p1'), [[0, 100], [200, Infinity]]);
  assert.deepEqual(SP.onCourt(p, 'p9'), []);
  p.homeTeamId = 'H'; p.instances = [ins({ code: 'Cesta de 2', team: 'home', t: 50 }), ins({ code: 'Cesta de 3', team: 'away', t: 150 }), ins({ code: 'Cesta de 2', team: 'away', t: 250 })];
  const ctx = { points: i => ({ 'Cesta de 2': 2, 'Cesta de 3': 3 })[i.code] || 0, player: () => ({ teamId: 'H' }) };
  assert.equal(SP.plusMinus(p, 'p1', ctx), 0);
});

test('faltas de equipe por período e pessoais', () => {
  const p = { sport: 'futsal', periods: [{ name: '1º Tempo', start: 0 }, { name: '2º Tempo', start: 1000 }], instances: [
    ins({ code: 'Falta', team: 'home', t: 10, player: 'a' }), ins({ code: 'Falta', team: 'home', t: 20, player: 'a' }), ins({ code: 'Falta', team: 'away', t: 1100 })] };
  assert.deepEqual(SP.teamFouls(p, 0), { home: 2, away: 0 });
  assert.deepEqual(SP.teamFouls(p, 1), { home: 0, away: 1 });
  assert.equal(SP.personalFouls(p, 'a'), 2);
});

test('xG por esporte: futsal usa gol de 3 m e pênalti de 0,79', () => {
  const g = SP.geom('futsal');
  assert.equal(O.xg({ code: 'Pênalti', labels: [] }, g), 0.79);
  assert.equal(O.xg({ code: 'Tiro livre direto (10 m)', labels: [] }, g), 0.35);
  const near = O.xg({ code: 'Finalização', labels: [], loc: { x: 36 / 40, y: 0.5 } }, g), far = O.xg({ code: 'Finalização', labels: [], loc: { x: 25 / 40, y: 0.5 } }, g);
  assert.ok(near > far);
  assert.equal(O.xg({ code: 'Pênalti', labels: [] }), 0.76); // futebol continua igual
});

test('vôlei: estatísticas por fundamento e eficiência de ataque', () => {
  const list = [ins({ code: 'Ataque', team: 'home', player: 'x', labels: grade('#') }), ins({ code: 'Ataque', team: 'home', player: 'x', labels: grade('=') }), ins({ code: 'Ataque', team: 'home', player: 'x', labels: grade('+') }), ins({ code: 'Ataque', team: 'home', player: 'x', labels: grade('#') }),
    ins({ code: 'Recepção', team: 'home', player: 'y', labels: grade('+') }), ins({ code: 'Recepção', team: 'home', player: 'y', labels: grade('-') })];
  const s = SP.volleyStats(list);
  const m = SP.volleyMetrics(s.players.x);
  assert.equal(m.att.tot, 4); assert.equal(m.att.kill, 2); assert.equal(m.att.eff, 25);
  assert.equal(SP.volleyMetrics(s.players.y).rec.pos, 50);
});
