// Telas: dados, placar e números. O programa de verdade, num navegador escondido.
const { ui, assert, GOL } = require('./helpers/ui.js')();

/* ---------- dados que se perdiam ---------- */
ui('uma partida danificada não impede as outras de carregar, e o programa avisa qual foi', async pg => {
  const bad = await pg.match({ title: 'Estragada' }); await pg.match({ title: 'Boa' });
  const r = await pg.eval(async id => { const S = Ozzy.store; localStorage.setItem('ozzy:project-' + id, '{lixo'); S.cache.delete(id); return (await S.allProjects()).map(p => p.title); }, bad);
  assert.deepEqual(r, ['Boa']); assert.match(await pg.toasts(), /Estragada/);
});
ui('nota que está sendo digitada é salva ao fechar o programa', async pg => {
  const id = await pg.match({ insts: [{ id: 'x', code: 'Passe', start: 1, end: 4 }] });
  await pg.eval(() => { Ozzy.store.select('x'); [...document.querySelectorAll('.side-tabs button')][1].click(); });
  await pg.click('.tab-insp [name=note]'); await pg.type('chegou atrasado');
  await pg.eval(async () => { const S = Ozzy.store; await S.canLeave('sair'); await S.flushAll(); });
  assert.equal(await pg.eval(id => JSON.parse(localStorage.getItem('ozzy:project-' + id)).instances[0].note, id), 'chegou atrasado');
});
ui('falha ao salvar a biblioteca: avisa, tenta de novo sozinho e o fechamento também percebe', async pg => {
  await pg.match({});
  const r = await pg.eval(async () => {
    const S = Ozzy.store, B = Ozzy.bridge, set = B.dataSet; S.retryMs = 300; await S.flushAll();
    B.dataSet = async (n, o) => { if (n === 'library') throw new Error('disco cheio'); return set.call(B, n, o); };
    S.lib.settings.skipLong = 77; S.saveLib(); await new Promise(r => setTimeout(r, 600));
    const warned = [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '); let closing = 'ok'; try { await S.flushAll(); } catch (e) { closing = e.message; }
    B.dataSet = set; await new Promise(r => setTimeout(r, 900));
    return { warned, closing, saved: JSON.parse(localStorage.getItem('ozzy:library')).settings.skipLong };
  });
  assert.match(r.warned, /disco cheio/); assert.equal(r.closing, 'disco cheio'); assert.equal(r.saved, 77);
}, { errors: true });
ui('falha ao salvar a partida: tenta de novo sem precisar de outra alteração', async pg => {
  const id = await pg.match({});
  await pg.eval(async () => { const S = Ozzy.store, B = Ozzy.bridge, set = B.dataSet; S.retryMs = 200; S.lib.settings.autosaveMs = 50; let n = 0; B.dataSet = async (k, o) => { if (/^project-/.test(k) && n++ < 1) throw new Error('falhou'); return set.call(B, k, o); }; S.mutate('t', p => { p.title = 'Mudou'; }); });
  await pg.wait(id => JSON.parse(localStorage.getItem('ozzy:project-' + id)).title === 'Mudou', 3000, id);
}, { errors: true });
ui('arquivo aberto no Excel: a exportação diz o que aconteceu, em vez de não fazer nada', async pg => {
  await pg.match({ insts: [GOL] });
  await pg.eval(() => { Ozzy.bridge.saveFile = async () => { throw new Error('"x.csv" está aberto em outro programa'); }; Ozzy.bridge.printPDF = Ozzy.bridge.saveFile; Ozzy.exporter.dataDialog(); });
  await pg.dialog('Exportar'); await pg.wait(() => /aberto em outro programa/.test(document.querySelector('#toasts').textContent), 3000);
  await pg.eval(() => { document.querySelectorAll('.toast').forEach(x => x.remove()); Ozzy.reports.matchPDF(); }); await pg.dialog('Gerar PDF');
  await pg.wait(() => /aberto em outro programa/.test(document.querySelector('#toasts').textContent), 3000);
});

/* ---------- placar e números ---------- */
ui('operação "lances de A que tocam B" não conta o gol duas vezes', async pg => {
  await pg.match({ insts: [GOL, { code: 'Pressão', start: 0, end: 5 }], set: { homeScore: 1 } });
  await pg.eval(() => { Ozzy.workspace.timeline.opsDialog(); }); await pg.dialog('Criar linha', { a: 'Gol', b: 'Pressão', op: 'touch', n: 'Gol na pressão' });
  const r = await pg.wait(() => { const S = Ozzy.store, p = S.project; return p.instances.length === 3 && [p.homeScore, S.shots(p.instances).filter(g => g.goal).length]; });
  assert.deepEqual(r, [1, 1]);
});
ui('XML importado sem somar os gols: excluir os gols importados depois não desconta do placar', async pg => {
  await pg.match({ insts: [GOL], set: { homeScore: 1 } });
  await pg.eval(() => { const S = Ozzy.store, xml = Ozzy.io.toSportscodeXML(S.project, { instances: S.project.instances, playerLabel: () => '', homeName: S.teamName('home'), awayName: S.teamName('away') }); Ozzy.bridge.openFile = async () => [{ path: 'x', name: 'x.xml' }]; Ozzy.bridge.readText = async () => xml; Ozzy.exporter.importXML(); });
  await pg.dialog('Importar');
  const r = await pg.wait(() => { const S = Ozzy.store, p = S.project; if (p.instances.length < 2) return false; const a = p.homeScore; Ozzy.workspace.deleteInstances([p.instances[1].id]); return [a, p.homeScore, p.instances.length]; });
  assert.deepEqual(r, [1, 1, 1]);
});
ui('vôlei: desfazer um ponto atualiza o placar do set na hora', async pg => {
  await pg.match({ sport: 'volei' });
  const r = await pg.eval(() => {
    const S = Ozzy.store, add = (t, team) => S.mutate('p', p => { const i = Ozzy.model.newInstance({ code: 'Ataque', start: t, end: t + 1, t, team, labels: [{ group: 'Avaliação', text: '#' }], timeline: p.activeTimeline }); p.instances.push(i); });
    add(1, 'home'); add(20, 'home'); S.mutate('Equipe', p => { p.instances[1].team = 'away'; }); const seen = []; S.on('change', () => seen.push(S.setsText())); const antes = S.setsText(); S.undo(); return [antes, seen];
  });
  assert.deepEqual(r, ['1–1', ['2–0']]);
});
ui('competição: partida ainda não codificada não conta como empate, e a tela diz que ficou de fora', async pg => {
  await pg.match({ title: 'Vazia' }); await pg.match({ title: 'Real', insts: [GOL], set: { homeScore: 1 } });
  await pg.eval(() => Ozzy.ui.go('competicao'));
  const r = await pg.wait(() => { const t = document.querySelector('.cout table'); return t && { txt: document.querySelector('.cout').textContent, row: [...t.rows[1].cells].slice(2, 6).map(c => c.textContent) }; });
  assert.deepEqual(r.row, ['1', '1', '0', '0']); assert.match(r.txt, /1 partida.*sem lances/);
});
ui('competição, basquete: quem faz mais pontos por jogo é destacado como o melhor', async pg => {
  await pg.match({ sport: 'basquete', insts: [{ code: 'Falta', start: 1, end: 2, team: 'home' }], set: { homeScore: 90, awayScore: 60 } });
  await pg.eval(() => Ozzy.ui.go('competicao')); await pg.wait(() => document.querySelector('#v-competicao .tabs'));
  await pg.eval(() => { const s = [...document.querySelectorAll('#v-competicao select')].find(x => [...x.options].some(o => o.value === 'basquete')); if (s && s.value !== 'basquete') { s.value = 'basquete'; s.dispatchEvent(new Event('change')); } });
  await pg.wait(() => { [...document.querySelectorAll('#v-competicao .tabs button')].find(b => b.dataset.t !== 'equipes' && b.dataset.t !== 'atletas').click(); return document.querySelectorAll('.cout .chip').length === 2; });
  await pg.eval(() => { document.querySelectorAll('.cout .chip')[0].click(); document.querySelectorAll('.cout .chip')[1].click(); });
  const best = await pg.wait(() => { const tr = [...document.querySelectorAll('.cout tr')].find(r => /^Pts\/jogo/.test(r.textContent)); return tr && [...tr.cells].filter(c => /700/.test(c.style.fontWeight)).map(c => c.textContent); });
  assert.deepEqual(best, ['90,0']);
});
ui('Matrix com "Só os lances da Busca" e busca sem resultado mostra vazio, não a partida toda', async pg => {
  await pg.match({ insts: [Object.assign({ player: 'x' }, GOL)] }); await pg.eval(() => Ozzy.ui.go('busca'));
  await pg.click('#v-busca [data-text]'); await pg.type('nada disso existe'); await pg.wait(() => /^0 lances/.test(document.querySelector('.fcount').textContent));
  const r = await pg.eval(async () => { await Ozzy.ui.go('matrix'); document.querySelector('[data-find]').click(); return document.querySelector('.mout table') ? 'tabela' : 'vazio'; });
  assert.equal(r, 'vazio');
});
ui('"Goleiro-linha" não é marcado como gol na barra do vídeo', async pg => {
  await pg.match({ sport: 'futsal', insts: [{ code: 'Goleiro-linha', start: 1, end: 9, team: 'home' }], set: { duration: 60 } });
  assert.equal(await pg.eval(() => { Ozzy.store.emit('change', {}); return document.querySelectorAll('#v-analise .marks .mk').length; }), 0);
});

/* ---------- desfazer ---------- */
ui('desfazer e refazer, passo a passo e com desenho arrastado, devolvem exatamente o que havia', async pg => {
  await pg.match({ insts: [GOL, { id: 'p', code: 'Passe', start: 5, end: 7 }], set: { homeScore: 1 } });
  const r = await pg.eval(() => {
    const S = Ozzy.store, look = () => { const p = JSON.parse(JSON.stringify(S.project)); delete p.modified; return JSON.stringify(p); }, st = [look()];
    S.mutate('nota', p => { p.instances[1].note = 'x'; }); st.push(look());
    S.checkpoint('arrastar'); S.project.instances[1].start = 5.5; S.touch('arrastar'); S.project.instances[1].start = 6; S.touch('arrastar'); st.push(look());
    S.mutate('excluir gol', p => { p.instances.shift(); }); st.push(look());
    const back = [], fwd = []; for (let k = 2; k >= 0; k--) { S.undo(); back.push(look() === st[k]); } const fim = S.undo(); for (let k = 1; k < 4; k++) { S.redo(); fwd.push(look() === st[k]); }
    return [back, fim, fwd, S.redo()];
  });
  assert.deepEqual(r, [[true, true, true], false, [true, true, true], false]);
});
ui('60 passos de desfazer numa partida grande ocupam pouca memória', async pg => {
  await pg.match({});
  const n = await pg.eval(() => { const S = Ozzy.store, p = S.project; for (let k = 0; k < 2000; k++) p.instances.push(Ozzy.model.newInstance({ code: 'Passe', start: k, end: k + 5, timeline: p.activeTimeline, note: 'observação ' + k })); for (let k = 0; k < 70; k++) S.mutate('n' + k, q => { q.instances[k].note = 'z' + k; }); return [S.undoStack.length, JSON.stringify(S.undoStack).length < JSON.stringify(p).length]; });
  assert.deepEqual(n, [60, true]);
});
ui('restaurar uma cópia pode ser desfeito', async pg => {
  await pg.match({ insts: [GOL] });
  assert.deepEqual(await pg.eval(() => { const S = Ozzy.store, np = JSON.parse(JSON.stringify(S.project)); np.instances = []; S.replaceProject(np); const a = S.project.instances.length; S.undo(); return [a, S.project.instances.length]; }), [0, 1]);
});
