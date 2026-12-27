// Telas: análise, vídeo e apresentação. O programa de verdade, num navegador escondido.
const { ui, assert, GOL } = require('./helpers/ui.js')({ a: 6, b: 4 });

/* ---------- análise ---------- */
ui('botão que aciona outro: jogador e labels continuam indo para o lance do botão clicado', async pg => {
  await pg.match({});
  const r = await pg.eval(() => { const S = Ozzy.store, b = S.dash.buttons.filter(x => x.type === 'event'); b[0].activates = [b[1].id]; Ozzy.workspace.panel.trigger(b[0]); return [S.project.instances.length, S.selected().code === b[0].name, S.project.instances.find(i => i.id === Ozzy.workspace.panel.lastId).code === b[0].name]; });
  assert.deepEqual(r, [2, true, true]);
});
ui('substituição sem escalação marcada: o painel continua mostrando o elenco inteiro', async pg => {
  await pg.match({}); const n = () => pg.eval(() => { Ozzy.workspace.panel.render(); return document.querySelectorAll('.pchip').length; });
  const antes = await n(); await pg.eval(() => { Ozzy.teams.addSub(); });
  const [a, b] = await pg.eval(() => { const S = Ozzy.store, t = S.team(S.project.homeTeamId); return [t.players[2].id, t.players[13].id]; });
  await pg.dialog('Registrar', { out: a, in: b }); await pg.wait(() => Ozzy.store.project.subs.length === 1);
  assert.equal(await n(), antes); assert.deepEqual(await pg.eval(() => Ozzy.store.project.lineup.home), []);
});
ui('deslocar os lances desloca também o fim dos tempos e dos desenhos', async pg => {
  await pg.match({ sport: 'futsal', insts: [GOL], set: { periods: [{ name: '1º', start: 0, end: 100, len: 20 }], drawings: [{ id: 'd', tool: 'line', pts: [[0, 0], [1, 1]], t: 5, until: 8, color: '#ffffff' }] } });
  await pg.eval(() => { Ozzy.workspace.shiftDialog(); }); await pg.dialog('Deslocar', { '*': '10' });
  assert.deepEqual(await pg.wait(() => { const p = Ozzy.store.project; return p.periods[0].start === 10 && [p.periods[0].end, p.drawings[0].t, p.drawings[0].until]; }), [110, 15, 18]);
});
ui('renomear uma linha para um nome que já existe junta as duas', async pg => {
  await pg.match({ insts: [{ code: 'A', start: 1, end: 2 }, { code: 'B', start: 3, end: 4 }] });
  assert.deepEqual(await pg.eval(() => { Ozzy.workspace.timeline.renameRow('A', 'B'); const p = Ozzy.store.project; return [p.rows.map(r => r.code), p.instances.map(i => i.code)]; }), [['B'], ['B', 'B']]);
});
ui('quadro tático: excluir enquanto mostra o 2º quadro da animação não dá erro', async pg => {
  await pg.eval(() => Ozzy.ui.go('quadro'));
  await pg.eval(() => { const S = Ozzy.store; if (S.lib.boards.length < 2) { const b = JSON.parse(JSON.stringify(S.lib.boards[0])); b.id = 'b2'; b.name = 'Outro'; b.frames = b.frames.slice(0, 1); S.lib.boards.push(b); S.lib.boards.reverse(); } return Ozzy.ui.go('quadro'); });
  await pg.click('#v-quadro [data-addf]'); await pg.click('#v-quadro [data-del]'); await pg.dialog('Excluir');
  await pg.eval(() => new Promise(r => setTimeout(r, 200))); assert.equal(await pg.eval(() => document.querySelectorAll('#v-quadro .frames .on').length), 1);
});

/* ---------- vídeo ---------- */
ui('velocidade escolhida continua valendo ao trocar o vídeo', async pg => {
  await pg.match({ videos: ['a.mp4'] });
  const r = await pg.eval(async u => { const P = Ozzy.workspace.player; P.rate(2); await P.setSources([{ path: u + '/media/b.mp4', name: 'b' }]); await new Promise(r => P.master.addEventListener('loadeddata', r)); return [P.rate(), P.master.playbackRate]; }, pg.url);
  assert.deepEqual(r, [2, 2]);
});
ui('desfazer a troca do vídeo volta a mostrar o vídeo anterior', async pg => {
  await pg.match({ videos: ['a.mp4'] });
  const r = await pg.eval(async u => { const S = Ozzy.store, P = Ozzy.workspace.player; S.mutate('Trocar', p => { p.videos[0].path = u + '/media/b.mp4'; }); await P.setSources(S.project.videos, { force: true }); S.undo(); await new Promise(r => setTimeout(r, 100)); return P.master.src.split('/').pop(); }, pg.url);
  assert.equal(r, 'a.mp4');
});
ui('desfazer outra coisa não recarrega o vídeo nem muda o ponto em que ele está', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [GOL] });
  assert.deepEqual(await pg.eval(async () => { const S = Ozzy.store, P = Ozzy.workspace.player, m = P.master; P.seek(2.5); S.mutate('t', p => { p.title = 'z'; }); S.undo(); await new Promise(r => setTimeout(r, 100)); return [P.master === m, Math.abs(P.time() - 2.5) < 0.05]; }), [true, true]);
});
ui('fila de lances: um lance que vai até o fim do vídeo passa para o próximo', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [{ id: 'f', code: 'Fim', start: 5.3, end: 6 }, { id: 'p', code: 'Próximo', start: 1, end: 3 }] });
  await pg.eval(() => { const S = Ozzy.store, d = Ozzy.workspace.player.duration(); S.instance('f').end = d + 0.02; Ozzy.workspace.playQueue([S.instance('f'), S.instance('p')], 'x'); });
  await pg.wait(() => Ozzy.store.selectedId === 'p', 5000);
});
ui('vídeo que só abre sem a permissão de leitura: abre assim mesmo; se falhar de novo, avisa', async pg => {
  await pg.match({ videos: ['a.mp4'] }); assert.equal(await pg.eval(() => Ozzy.workspace.player.master.crossOrigin), 'anonymous');
  await pg.eval(async () => { const v = Ozzy.workspace.player.master; window.__err = 0; Ozzy.workspace.player.on('error', () => { __err++; }); const ok = new Promise(r => v.addEventListener('loadeddata', r, { once: true })); v.dispatchEvent(new Event('error')); await ok; });
  assert.deepEqual(await pg.eval(() => [Ozzy.workspace.player.master.crossOrigin, __err]), [null, 0]); assert.equal(await pg.eval(() => { Ozzy.workspace.player.master.dispatchEvent(new Event('error')); return __err; }), 1);
});
ui('visualizador de lances diz quando o vídeo não abre', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [GOL] });
  await pg.eval(u => { const S = Ozzy.store; S.project.videos[0].path = u + '/media/sumiu.mp4'; Ozzy.player.clipViewer(Ozzy.player.clipsFrom(S.project.instances), 'x'); }, pg.url);
  await pg.wait(() => /não abriu/.test(document.querySelector('.modal .pv').textContent), 4000);
});
ui('apresentação: a janela de texto do desenho aparece na frente e aceita espaço', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [GOL] });
  await pg.eval(async () => { const S = Ozzy.store; S.lib.playlists.unshift({ id: 'pl', name: 'P', items: Ozzy.player.clipsFrom(S.project.instances).map((c, k) => Object.assign({ id: 'it' + k, type: 'clip', drawings: [] }, c)) }); await Ozzy.ui.go('playlists'); document.querySelector('.pll .listitem, .pll > *').click(); Ozzy.playlists.present(); });
  await pg.wait(() => document.querySelector('.present')); await pg.eval(() => { Ozzy.ui.promptBox('Texto', 'Texto do desenho', '').then(v => { window.__r = v; }); });
  await pg.click('.modal input'); await pg.type('pressão'); await pg.key(' ', 'Space'); await pg.type('alta');
  assert.equal(await pg.eval(() => { const i = document.querySelector('.modal input'), r = i.getBoundingClientRect(); return document.elementFromPoint(r.x + 5, r.y + 5) === i && i.value; }), 'pressão alta');
  await pg.key('Enter'); await pg.wait(() => window.__r === 'pressão alta'); assert.ok(await pg.eval(() => !!document.querySelector('.present')));
});
