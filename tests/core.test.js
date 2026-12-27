const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../app/js/core/util.js');
const M = require('../app/js/core/model.js');
const O = require('../app/js/core/ops.js');
const F = require('../app/js/core/formula.js');
const IO = require('../app/js/core/io.js');

const iv = (s, e) => ({ start: s, end: e });

test('tempo: formatar e interpretar', () => {
  assert.equal(U.fmtTime(83.45), '01:23.4');
  assert.equal(U.fmtTime(3723), '1:02:03.0');
  assert.equal(U.parseTime('1:23.5'), 83.5);
  assert.equal(U.parseTime('1:02:03'), 3723);
  assert.equal(U.parseTime('12,5'), 12.5);
  assert.ok(isNaN(U.parseTime('abc')));
});

test('conjuntos: união, interseção, inversão, subtração, mescla', () => {
  assert.deepEqual(O.setUnion([iv(0, 5)], [iv(3, 8)]), [iv(0, 8)]);
  assert.deepEqual(O.setIntersect([iv(0, 5)], [iv(3, 8)]), [iv(3, 5)]);
  assert.deepEqual(O.setInvert([iv(2, 4)], 10), [iv(0, 2), iv(4, 10)]);
  assert.deepEqual(O.setSubtract([iv(0, 10)], [iv(2, 4), iv(6, 7)]), [iv(0, 2), iv(4, 6), iv(7, 10)]);
  assert.deepEqual(O.mergeOverlaps([iv(5, 6), iv(0, 2), iv(1, 3)]), [iv(0, 3), iv(5, 6)]);
  assert.deepEqual(O.setIntersect([iv(0, 2)], [iv(3, 4)]), []);
});

test('relógio de jogo com 2º tempo', () => {
  const periods = [{ name: '1º Tempo', start: 30, base: 0 }, { name: '2º Tempo', start: 3600, base: 2700 }];
  assert.equal(O.gameClock(90, periods), 60);
  assert.equal(O.gameClock(3660, periods), 2760);
  assert.equal(O.gameClockLabel(30 + 2700 + 70, periods), "45+2'");
  assert.equal(O.gameClockLabel(3660, periods), "47'");
  assert.equal(O.periodIndex(10, periods), -1);
});

test('normInstance corrige início > fim e limites', () => {
  const i = M.normInstance({ start: 12, end: 4 }, 10);
  assert.equal(i.start, 4); assert.equal(i.end, 10);
  const j = M.normInstance({ start: 5, end: 5 }, 100);
  assert.ok(j.end - j.start >= 0.0999);
  const k = M.normInstance({ start: -3, end: 2 }, 0);
  assert.equal(k.start, 0);
});

const sample = () => [
  { id: 'a', code: 'Finalização', start: 10, end: 20, team: 'home', player: 'p9', labels: [{ group: 'Região', text: 'Dentro da área' }, { group: 'Finalização', text: 'No gol' }], loc: { x: 0.9, y: 0.5 } },
  { id: 'b', code: 'Finalização', start: 30, end: 40, team: 'home', player: 'p11', labels: [{ group: 'Região', text: 'Fora da área' }], loc: { x: 0.75, y: 0.4 } },
  { id: 'c', code: 'Finalização', start: 50, end: 60, team: 'away', player: 'p9', labels: [{ group: 'Região', text: 'Dentro da área' }] },
  { id: 'd', code: 'Passe progressivo', start: 70, end: 75, team: 'home', player: 'p9', player2: 'p11', labels: [{ group: 'Resultado', text: 'Certo' }], loc: { x: 0.4, y: 0.5, x2: 0.6, y2: 0.3 } },
  { id: 'e', code: 'Posse Casa', start: 0, end: 60, team: 'home', labels: [] },
  { id: 'f', code: 'Posse Visitante', start: 60, end: 100, team: 'away', labels: [] }
];
const players = { p9: { name: 'Pedro', number: 9 }, p11: { name: 'Bruno', number: 11 } };

test('busca com filtros', () => {
  const r = O.query(sample(), { codes: ['Finalização'], labelsAll: ['Dentro da área'], teams: ['home'] });
  assert.deepEqual(r.map(i => i.id), ['a']);
  assert.deepEqual(O.query(sample(), { labelsNone: ['Dentro da área'], codes: ['Finalização'] }).map(i => i.id), ['b']);
  assert.deepEqual(O.query(sample(), { players: ['p11'] }).map(i => i.id), ['b', 'd']);
  assert.deepEqual(O.query(sample(), { text: 'progressivo' }).map(i => i.id), ['d']);
});

test('Matrix: jogador × região', () => {
  const m = O.matrix(sample().filter(i => i.code === 'Finalização'), { kind: 'player' }, { kind: 'labelGroup', group: 'Região' });
  assert.deepEqual(m.cells.p9['Dentro da área'], ['a', 'c']);
  assert.deepEqual(m.cells.p11['Fora da área'], ['b']);
  assert.equal(m.rowTotals.p9, 2); assert.equal(m.total, 3);
});

test('posse de bola', () => {
  const p = O.possession(sample(), 'Posse Casa', 'Posse Visitante');
  assert.equal(p.home, 60); assert.equal(p.away, 40); assert.equal(p.homePct, 60);
});

test('xG: pênalti 0,76; perto do gol > longe', () => {
  assert.equal(O.xg({ code: 'Pênalti', labels: [] }), 0.76);
  const near = O.xg({ code: 'Finalização', loc: { x: 0.95, y: 0.5 }, labels: [] });
  const far = O.xg({ code: 'Finalização', loc: { x: 0.72, y: 0.5 }, labels: [] });
  const head = O.xg({ code: 'Finalização', loc: { x: 0.95, y: 0.5 }, labels: [{ text: 'Cabeça' }] });
  assert.ok(near > 0.4 && near < 0.8, 'near ' + near);
  assert.ok(far < 0.1, 'far ' + far);
  assert.ok(head < near);
  assert.equal(O.xg({ code: 'Finalização', labels: [] }), null);
  // gol da esquerda é simétrico
  assert.equal(O.xg({ code: 'F', loc: { x: 0.05, y: 0.5 }, labels: [] }), near);
});

test('rede de passes', () => {
  const n = O.passNetwork(sample(), ['Passe progressivo']);
  assert.deepEqual(n.edges, [{ from: 'p9', to: 'p11', count: 1 }]);
  assert.equal(n.nodes.find(x => x.player === 'p9').count, 1); // só os passes contam (não finalizações etc.)
});

test('fórmulas de indicadores', () => {
  const ctx = { player: id => players[id], periods: [] };
  const s = sample();
  assert.equal(F.evalFormula('COUNT(code = "Finalização")', s, ctx), 3);
  assert.equal(F.evalFormula('COUNT(code = "Finalização" AND label = "Dentro da área") / COUNT(code = "Finalização") * 100', s, ctx), 66.6667);
  assert.equal(F.evalFormula('COUNT(player = 9)', s, ctx), 3);
  assert.equal(F.evalFormula('COUNT(player = "pedro" AND NOT team = visitante)', s, ctx), 2);
  assert.equal(F.evalFormula('COUNT(code ~ "posse")', s, ctx), 2);
  assert.equal(F.evalFormula('DUR(code = "Posse Casa")', s, ctx), 60);
  assert.equal(F.evalFormula('COUNT(code = "x") / COUNT(code = "y")', s, ctx), 0);
  assert.equal(F.evalFormula('(1 + 2) * 3 - -1', s, ctx), 10);
  assert.throws(() => F.evalFormula('COUNT(cor = "azul")', s, ctx), /Campo desconhecido/);
  assert.throws(() => F.evalFormula('COUNT(code = "a"', s, ctx));
  assert.equal(F.sourceInstances('COUNT(team = casa AND code = "Finalização") * 2', s, ctx).length, 2);
});

test('XML Sportscode: ida e volta com caracteres especiais', () => {
  const project = { title: 'Jogo & Teste', date: '2026-11-24', rows: [{ code: 'Gol & Cia <1>', color: '#ff8000' }], instances: [
    { id: 'x', code: 'Gol & Cia <1>', start: 12.5, end: 22.5, team: 'home', player: 'p9', labels: [{ group: 'Parte do corpo', text: 'Pé "esquerdo"' }], note: 'Linha > alta & ação', loc: { x: 0.5, y: 0.25 } }
  ] };
  const xml = IO.toSportscodeXML(project, { playerLabel: id => '9 - Pedro', homeName: 'Flamengo' });
  assert.match(xml, /Gol &amp; Cia &lt;1&gt;/);
  const back = IO.fromSportscodeXML(xml, { homeName: 'Flamengo', resolvePlayer: t => t.startsWith('9') ? 'p9' : '' });
  assert.equal(back.instances.length, 1);
  const i = back.instances[0];
  assert.equal(i.code, 'Gol & Cia <1>'); assert.equal(i.start, 12.5); assert.equal(i.end, 22.5);
  assert.equal(i.team, 'home'); assert.equal(i.player, 'p9');
  assert.deepEqual(i.labels, [{ group: 'Parte do corpo', text: 'Pé "esquerdo"' }]);
  assert.equal(i.note, 'Linha > alta & ação');
  assert.ok(Math.abs(i.loc.x - 0.5) < 0.001 && Math.abs(i.loc.y - 0.25) < 0.001);
  assert.equal(back.rows[0].color, '#ff8000');
});

test('CSV pt-BR', () => {
  const csv = IO.toCSV([['Código', 'Início'], ['Passe; longo', 12.5]]);
  assert.equal(csv, '﻿Código;Início\r\n"Passe; longo";12,5\r\n');
});

test('XLSX gera zip válido', () => {
  const bytes = IO.toXLSX([{ name: 'Eventos', rows: [['Código', 'Qtd'], ['Finalização', 3]] }]);
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
  assert.equal(IO.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'ozzy-test.xlsx'), bytes);
});

test('painel padrão tem os módulos e atalhos únicos', () => {
  const d = M.defaultDashboard();
  const names = d.buttons.map(b => b.name);
  for (const n of ['Finalização', 'Pressão', 'Transição ofensiva', 'Escanteio', 'Posse Casa', 'Cartão amarelo', 'Dentro da área']) assert.ok(names.includes(n), n);
  const keys = d.buttons.filter(b => b.key).map(b => b.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('período usa o momento do lance, não o início do clipe', () => {
  const periods = [{ name: '1º Tempo', start: 10, base: 0 }, { name: '2º Tempo', start: 100, base: 2700 }];
  const i = { id: 'z', code: 'Gol', start: 7, end: 17, t: 12, labels: [] };
  assert.deepEqual(O.query([i], { periods: [0] }, { periods }).map(x => x.id), ['z']);
  assert.equal(F.evalFormula('COUNT(period = 1)', [i], { periods }), 1);
  const j = { id: 'y', code: 'Gol', start: 95, end: 105, t: 101, labels: [] };
  assert.deepEqual(O.matrix([i, j], { kind: 'period' }, { kind: 'code' }, { periods }).rows, ['1º Tempo', '2º Tempo']);
});

/* ---------- regressões da revisão (v1.0.1) ---------- */
test('mover lance leva junto o momento (t), mantendo a distância', () => {
  const i = { start: 30, end: 40, t: 35 };
  M.moveInstance(i, 10, 0);
  assert.deepEqual([i.start, i.end, i.t], [40, 50, 45]);
  M.moveInstance(i, -100, 0);
  assert.deepEqual([i.start, i.end, i.t], [0, 10, 5]);
  const j = { start: 90, end: 100, t: 95 }; M.moveInstance(j, 50, 105);
  assert.deepEqual([j.start, j.end, j.t], [95, 105, 100]);
});

test('ajustar borda não joga o momento para o meio: ele fica dentro do clipe', () => {
  const i = M.normInstance({ start: 10, end: 20, t: 12 }, 0);
  i.end = 11; M.normInstance(i, 0);
  assert.equal(i.t, 11);
  i.start = 0; i.end = 30; M.normInstance(i, 0);
  assert.equal(i.t, 11);
});

test('passo de quadro respeita o FPS do vídeo', () => {
  assert.ok(Math.abs(U.frameStep(1.0, 1, 25) - 1.06) < 1e-9);      // quadro 26 de 25 fps
  assert.ok(Math.abs(U.frameStep(1.0, 1, 50) - 1.03) < 1e-9);
  assert.ok(Math.abs(U.frameStep(1.0, -1, 60) - (59.5 / 60)) < 1e-9);
  assert.equal(U.frameStep(0, -1, 30), 0);
});

test('cores e imagens importadas são validadas (sem injeção de HTML)', () => {
  assert.equal(U.safeColor('#12abEF'), '#12abEF');
  assert.equal(U.safeColor('red"><img src=x onerror=alert(1)>', '#000000'), '#000000');
  assert.equal(U.safeImage('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.equal(U.safeImage('javascript:alert(1)'), '');
  assert.equal(U.safeImage('data:image/svg+xml;base64,AAAA'), '');
  const t = M.sanitizeTeam({ id: 'x', name: 'A', color: '"><script>', players: [{ id: 'p', name: 'B', photo: 'x" onerror="y', number: 9 }] });
  assert.equal(t.color, '#2FBF71'); assert.equal(t.players[0].photo, ''); assert.equal(t.players[0].number, '9');
  const d = M.sanitizeDashboard({ name: 'D', buttons: [{ type: 'event', name: 'Gol', color: 'url(javascript:1)' }, { type: 'evil' }] });
  assert.equal(d.buttons.length, 1); assert.equal(d.buttons[0].color, '#64748B');
  const p = M.sanitizeProject({ rows: [{ code: 'A', color: 'bad' }], instances: [{ code: 'A', start: 5, end: 1, labels: [{ text: 'x' }] }], drawings: [{ pts: [[2, -1]], color: 'bad' }] });
  assert.equal(p.rows[0].color, '#888888'); assert.equal(p.instances[0].start, 1); assert.deepEqual(p.drawings[0].pts, [[1, 0]]);
  assert.throws(() => M.sanitizeProject(null));
});

test('fórmulas: receptor e participante', () => {
  const ctx = { player: id => players[id], periods: [] };
  assert.equal(F.evalFormula('COUNT(receiver = 11)', sample(), ctx), 1);
  assert.equal(F.evalFormula('COUNT(participant = 11)', sample(), ctx), 2);
  assert.equal(F.evalFormula('COUNT(player = 11)', sample(), ctx), 1);
});

test('posse informa a cobertura do tempo de jogo', () => {
  const p = O.possession(sample(), 'Posse Casa', 'Posse Visitante', [0, 200]);
  assert.equal(p.coded, 100); assert.equal(p.coverage, 50);
});

/* ---------- regressões da análise 3 (v1.0.2) ---------- */
test('relógio: acréscimos em qualquer período e duração (2×35, prorrogação)', () => {
  const base = [{ name: '1º', start: 0, base: 0, len: 35 }, { name: '2º', start: 2400, base: 2100, len: 35 }, { name: 'P1', start: 5000, base: 4200, len: 15 }];
  assert.equal(O.gameClockLabel(2100 + 30, base), "35+1'");
  assert.equal(O.gameClockLabel(2400 + 2100 + 70, base), "70+2'");
  assert.equal(O.gameClockLabel(5000 + 900 + 10, base), "85+1'");
  assert.equal(O.gameClockLabel(5000 + 60, base), "72'");
  assert.equal(O.gameClockLabel(30 + 2700 + 70, [{ start: 30, base: 0 }, { start: 3600, base: 2700 }]), "45+2'");
});

test('lado de ataque: normaliza para "atacando à direita" e troca no intervalo', () => {
  const periods = [{ start: 0, base: 0 }, { start: 100, base: 2700 }], attack = { home: 'right' };
  const h1 = { team: 'home', t: 10, start: 5, end: 15, loc: { x: 0.8, y: 0.3 } };
  const h2 = { team: 'home', t: 110, start: 105, end: 115, loc: { x: 0.2, y: 0.7, x2: 0.1, y2: 0.6 } };
  const a1 = { team: 'away', t: 10, start: 5, end: 15, loc: { x: 0.1, y: 0.5 } };
  assert.deepEqual(O.normLoc(h1, periods, attack), { x: 0.8, y: 0.3 });
  const n2 = O.normLoc(h2, periods, attack);
  assert.ok(Math.abs(n2.x - 0.8) < 1e-9 && Math.abs(n2.x2 - 0.9) < 1e-9 && Math.abs(n2.y - 0.3) < 1e-9);
  assert.ok(Math.abs(O.normLoc(a1, periods, attack).x - 0.9) < 1e-9);
  assert.deepEqual(O.normLoc(h1, periods, null), h1.loc); // sem lado configurado: como está no vídeo
});

test('finalização + gol do mesmo lance contam uma vez (e o xG também)', () => {
  const isGoal = i => i.code === 'Gol';
  const shots = [
    { code: 'Finalização', team: 'home', t: 100, start: 95, end: 105, loc: { x: 0.92, y: 0.5 }, labels: [] },
    { code: 'Gol', team: 'home', t: 101.5, start: 96, end: 106, loc: { x: 0.92, y: 0.5 }, labels: [] },
    { code: 'Pênalti', team: 'away', t: 300, start: 295, end: 305, labels: [] },
    { code: 'Gol', team: 'away', t: 301, start: 296, end: 306, labels: [] },
    { code: 'Finalização', team: 'home', t: 500, start: 495, end: 505, loc: { x: 0.75, y: 0.5 }, labels: [] }
  ];
  const g = O.shotGroups(shots, isGoal);
  assert.equal(g.length, 3);
  assert.deepEqual(g.map(x => x.goal), [true, true, false]);
  assert.equal(g[1].xg, 0.76);
  const ctx = { isGoal, periods: [] };
  const sum = F.evalFormula('XG(code = "Finalização" OR code = "Gol" OR code = "Pênalti")', shots, ctx);
  assert.ok(Math.abs(sum - g.reduce((s, x) => s + x.xg, 0)) < 1e-3);
});

test('minutos jogados pela escalação e substituições', () => {
  const p = { periods: [{ start: 0, base: 0 }, { start: 3000, base: 2700 }], lineup: { home: ['a', 'b'], away: [] },
    subs: [{ t: 3000 + 1200, team: 'home', out: 'b', in: 'c' }] };
  assert.equal(O.minutesPlayed(p, 'a'), 90);
  assert.equal(O.minutesPlayed(p, 'b'), 65);
  assert.equal(O.minutesPlayed(p, 'c'), 25);
  assert.equal(O.minutesPlayed(p, 'x'), null);
});

test('placar: gols contam, cópias não', () => {
  const isGoal = i => i.code === 'Gol';
  const c = O.goalCount([{ code: 'Gol', team: 'home' }, { code: 'Gol', team: 'home', copyOf: 'g1' }, { code: 'Gol', team: 'away' }, { code: 'Gol', team: '' }, { code: 'Finalização', team: 'home' }], isGoal);
  assert.deepEqual(c, { home: 1, away: 1 });
});

test('colar elenco reaproveita jogadores (vínculo com partidas antigas não se perde)', () => {
  const old = [{ id: 'p9', name: 'Pedro', number: '9', pos: 'CA' }, { id: 'p10', name: 'Arrascaeta', number: '14', pos: 'MEI' }, { id: 'p3', name: 'Jogador 3', number: '3', pos: '' }, { id: 'px', name: 'Fulano', number: '20', pos: '' }];
  const res = M.mergeRoster(old.map(p => Object.assign({}, p)), [
    { name: 'Pedro Guilherme', number: '9', pos: 'CA' }, { name: 'Arrascaeta', number: '10', pos: 'MEI' }, { name: 'Léo Ortiz', number: '3', pos: 'ZAG' }, { name: 'Novato', number: '40', pos: '' }], true);
  const byId = Object.fromEntries(res.map(p => [p.id, p]));
  assert.equal(byId.p9.name, 'Pedro Guilherme');      // mesmo número e mesmo primeiro nome
  assert.equal(byId.p10.number, '10');                // mesmo nome, número trocado
  assert.equal(byId.p3.name, 'Léo Ortiz');            // placeholder "Jogador 3" assumido pelo nº 3
  assert.equal(byId.px.out, true);                    // não estava na lista: sai do elenco, mas fica guardado
  assert.equal(res.length, 5);
  assert.ok(res.some(p => p.name === 'Novato' && !p.out));
});

/* ---------- regressões da análise 4 (v1.0.3) ---------- */
test('rebotes são finalizações separadas; só o gol se junta ao chute', () => {
  const isGoal = i => i.code === 'Gol';
  const mk = (t, c, team) => ({ code: c || 'Finalização', team: team || 'home', t, start: t - 5, end: t + 5, loc: { x: 0.9, y: 0.5 }, labels: [] });
  assert.equal(O.shotGroups([mk(100), mk(102), mk(104.5), mk(106)], isGoal).length, 4);       // quatro chutes seguidos
  assert.equal(O.shotGroups([mk(100), mk(101, 'Gol')], isGoal).length, 1);                     // finalização + gol
  assert.equal(O.shotGroups([mk(100, 'Gol'), mk(100.5)], isGoal).length, 1);                   // gol codificado antes
  assert.equal(O.shotGroups([mk(100, 'Pênalti'), mk(101, 'Gol')], isGoal).length, 1);         // pênalti + gol
  const reb = O.shotGroups([mk(100), mk(102), mk(102.5, 'Gol')], isGoal);                      // chute, rebote e gol do rebote
  assert.equal(reb.length, 2); assert.deepEqual(reb.map(g => g.goal), [false, true]);
  assert.equal(O.shotGroups([mk(100), mk(101, 'Gol', 'away')], isGoal).length, 2);           // outra equipe não junta
  assert.equal(O.shotGroups([mk(100), mk(103.5, 'Gol')], isGoal).length, 2);                  // longe demais
});

test('mapa com as duas equipes: mandante à direita, visitante à esquerda', () => {
  const periods = [{ start: 0, base: 0 }, { start: 100, base: 2700 }], attack = { home: 'right' };
  const a1 = { team: 'away', t: 10, start: 5, end: 15, loc: { x: 0.1, y: 0.5 } };   // visitante atacando a esquerda no 1º tempo
  const a2 = { team: 'away', t: 110, start: 105, end: 115, loc: { x: 0.9, y: 0.5 } }; // e a direita no 2º
  assert.equal(O.normLoc(a1, periods, attack, 'auto').x, 0.1);
  assert.ok(Math.abs(O.normLoc(a2, periods, attack, 'auto').x - 0.1) < 1e-9);
  assert.ok(Math.abs(O.normLoc(a1, periods, attack).x - 0.9) < 1e-9);                 // só uma equipe: tudo à direita
  const semEquipe = { team: '', t: 10, start: 5, end: 15, loc: { x: 0.3, y: 0.2 } };
  assert.equal(O.normLoc(semEquipe, periods, attack, 'auto'), semEquipe.loc);
});

test('expulsão encerra os minutos jogados', () => {
  const p = { periods: [{ start: 0, base: 0 }, { start: 3000, base: 2700 }], lineup: { home: ['a'], away: [] }, subs: [],
    instances: [{ code: 'Cartão vermelho', player: 'a', t: 1800, start: 1800, end: 1805, labels: [{ group: 'Cartão', text: 'Vermelho' }] }] };
  assert.equal(O.minutesPlayed(p, 'a'), 30);
});

/* ---------- regressões da análise 5 (v1.1.1) ---------- */
test('pênalti marcado + cobrança codificados separados contam um chute (xG 0,76)', () => {
  const isGoal = i => i.code === 'Gol';
  const mk = (t, c, team) => ({ code: c, team: team || 'home', t, start: t - 5, end: t + 5, loc: c === 'Finalização' ? { x: 0.895, y: 0.5 } : null, labels: [] });
  const g1 = O.shotGroups([mk(100, 'Pênalti'), mk(160, 'Pênalti')], isGoal);
  assert.equal(g1.length, 1); assert.equal(g1[0].xg, 0.76);
  const g2 = O.shotGroups([mk(100, 'Pênalti'), mk(170, 'Finalização'), mk(171, 'Gol')], isGoal);
  assert.equal(g2.length, 1); assert.equal(g2[0].goal, true); assert.equal(g2[0].xg, 0.76);
  assert.equal(O.shotGroups([mk(100, 'Pênalti'), mk(400, 'Finalização')], isGoal).length, 2); // muito depois: outro chute
  assert.equal(O.shotGroups([mk(100, 'Finalização'), mk(102, 'Finalização')], isGoal).length, 2); // rebote continua separado
});

test('XML guarda o momento exato do lance e remove caracteres de controle', () => {
  const project = { title: 'x', rows: [], instances: [{ id: 'a', code: 'Gol', start: 10, end: 20, t: 12.5, team: '', labels: [], note: 'linha\u000bquebrada' }] };
  const xml = IO.toSportscodeXML(project, {});
  assert.ok(!/\u000b/.test(xml));
  const back = IO.fromSportscodeXML(xml, {});
  assert.equal(back.instances[0].t, 12.5);
  assert.equal(back.instances[0].note, 'linhaquebrada');
});

test('minutos: entrar nos acréscimos do 1º tempo conta o 2º tempo inteiro; sem escalação = desconhecido', () => {
  const periods = [{ start: 0, base: 0 }, { start: 3300, base: 2700 }];
  const p = { periods, lineup: { home: ['a', 'b'], away: [] }, subs: [{ t: 2700 + 120, team: 'home', out: 'b', in: 'c' }], instances: [] };
  assert.equal(O.minutesPlayed(p, 'c'), 45);   // entrou aos 45+2
  assert.equal(O.minutesPlayed(p, 'b'), 45);
  assert.equal(O.minutesPlayed({ periods, lineup: { home: [], away: [] }, subs: [], instances: [] }, 'a'), null);
});

test('rede de passes usa só os passes para posição e tamanho', () => {
  const ins = [
    { code: 'Passe', player: 'a', player2: 'b', loc: { x: 0.2, y: 0.5, x2: 0.4, y2: 0.5 } },
    { code: 'Finalização', player: 'a', loc: { x: 0.9, y: 0.5 } }
  ];
  const n = O.passNetwork(ins, ['Passe']);
  const a = n.nodes.find(x => x.player === 'a');
  assert.equal(a.count, 1); assert.equal(a.x, 0.2);
});

test('ids vindos de arquivo importado são limpos (não quebram seletores)', () => {
  const p = M.sanitizeProject({ id: 'p"x', instances: [{ id: 'a"]<b', code: 'A', start: 1, end: 2, player: 'pl"1', labels: [] }], timelines: [{ id: 't 1' }], activeTimeline: 't 1' });
  assert.equal(p.id, 'px'); assert.equal(p.instances[0].id, 'ab'); assert.equal(p.instances[0].player, 'pl1');
  assert.equal(p.timelines[0].id, 't1'); assert.equal(p.activeTimeline, 't1');
});

test('avaliação: bom e ruim se excluem, favorito é independente, clicar de novo tira', () => {
  const i = M.newInstance({ code: 'Gol' });
  M.rate(i, 'bom'); assert.equal(i.rate, 'bom');
  M.rate(i, 'fav'); assert.deepEqual([i.rate, i.fav], ['bom', true]);
  M.rate(i, 'ruim'); assert.deepEqual([i.rate, i.fav], ['ruim', true]);
  M.rate(i, 'ruim'); assert.deepEqual([i.rate, i.fav], [undefined, true]);
  M.rate(i, 'fav'); assert.equal(i.fav, undefined);
});
test('avaliação de vários lances: marca todos; só tira quando todos já têm', () => {
  const l = [M.newInstance({ rate: 'bom' }), M.newInstance({ rate: 'ruim' }), M.newInstance({})];
  M.rate(l, 'bom'); assert.deepEqual(l.map(i => i.rate), ['bom', 'bom', 'bom']);
  M.rate(l, 'bom'); assert.deepEqual(l.map(i => i.rate), [undefined, undefined, undefined]);
});
test('busca por avaliação', () => {
  const s = sample(); s[0].rate = 'bom'; s[1].rate = 'ruim'; s[1].fav = true; s[2].fav = true;
  const q = f => O.query(s, f).map(i => i.id);
  assert.deepEqual(q({ rates: ['bom'] }), ['a']); assert.deepEqual(q({ rates: ['bom', 'ruim'] }), ['a', 'b']);
  assert.deepEqual(q({ rates: ['fav'] }), ['b', 'c']); assert.deepEqual(q({ rates: ['ruim', 'fav'] }), ['b'], 'favorito soma com bom/ruim');
  assert.equal(q({ rates: [] }).length, 6);
});
test('avaliação vinda de arquivo é conferida; partida antiga continua sem avaliação', () => {
  const p = M.sanitizeProject({ id: 'p', instances: [{ id: 'a', code: 'X', start: 0, end: 1, rate: '<b>', fav: 'sim' }, { id: 'b', code: 'X', start: 0, end: 1, rate: 'ruim', fav: true }, { id: 'c', code: 'X', start: 0, end: 1 }] });
  assert.deepEqual(p.instances.map(i => [i.rate, i.fav]), [[undefined, true], ['ruim', true], [undefined, undefined]]);
  assert.ok(!('rate' in p.instances[2]) && !('fav' in p.instances[2]));
});

test('nota no vídeo: quebra em linhas que cabem e corta com reticências', () => {
  const m = s => s.length; // cada letra vale 1
  assert.deepEqual(U.wrapText('bola nas costas do lateral', 10, m, 4), ['bola nas', 'costas do', 'lateral']);
  assert.deepEqual(U.wrapText('um\ndois  três', 20, m, 4), ['um', 'dois três']);
  assert.deepEqual(U.wrapText('aa bb cc dd ee ff', 5, m, 2), ['aa bb', 'cc…']);
  assert.deepEqual(U.wrapText('palavracompridademais', 8, m, 4), ['palavrac', 'ompridad', 'emais']);
  assert.deepEqual(U.wrapText('  \n ', 8, m, 4), []);
});
