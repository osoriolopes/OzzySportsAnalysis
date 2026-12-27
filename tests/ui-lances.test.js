// Telas: avaliação, seleção de vários lances, nota no vídeo e exportação em pastas. O programa de verdade, num navegador escondido.
const { ui, assert } = require('./helpers/ui.js')({ a: 6 });
const L = [{ id: 'a', code: 'Gol', start: 1, end: 2, note: 'Bola nas costas do lateral' }, { id: 'b', code: 'Finalização', start: 2, end: 3 }, { id: 'c', code: 'Gol', start: 3, end: 4 }, { id: 'd', code: 'Escanteio: curto?', start: 4, end: 5 }];
const tab = (pg, k) => pg.eval(k => { document.querySelector('.side-tabs [data-tab=' + k + ']').click(); }, k);
const rated = pg => pg.eval(() => Ozzy.store.project.instances.map(i => (i.rate || '-') + (i.fav ? '*' : '')));
const shown = pg => pg.eval(() => [...document.querySelectorAll('.tab-list .pli')].map(e => e.dataset.id).join(''));
const pick = (pg, id, shift) => pg.eval((id, shift) => { document.querySelector('.tab-list .pli[data-id=' + id + '] input').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: !!shift })); }, id, shift);

/* ---------- avaliação ---------- */
ui('aba Lance: 👍, 👎 e ★ avaliam o lance e Ctrl+Z desfaz', async pg => {
  await pg.match({ insts: L }); await pg.eval(() => Ozzy.store.select('a')); await tab(pg, 'insp');
  await pg.click('.tab-insp [data-rate=bom]'); await pg.click('.tab-insp [data-rate=fav]'); assert.deepEqual(await rated(pg), ['bom*', '-', '-', '-']);
  assert.deepEqual(await pg.eval(() => [...document.querySelectorAll('.tab-insp [data-rate]')].map(b => b.dataset.rate + b.getAttribute('aria-pressed'))), ['bomtrue', 'ruimfalse', 'favtrue']);
  await pg.click('.tab-insp [data-rate=ruim]'); assert.deepEqual(await rated(pg), ['ruim*', '-', '-', '-']);
  await pg.eval(() => { Ozzy.workspace.undo(); }); assert.deepEqual(await rated(pg), ['bom*', '-', '-', '-']);
});
ui('lista: mostra e filtra pela avaliação', async pg => {
  const l = L.map(x => Object.assign({}, x)); l[0].rate = 'bom'; l[1].rate = 'ruim'; l[2].rate = 'bom'; l[2].fav = true; await pg.match({ insts: l }); await tab(pg, 'list'); assert.equal(await shown(pg), 'abcd');
  await pg.click('.tab-list [data-frate=bom]'); assert.equal(await shown(pg), 'ac'); await pg.click('.tab-list [data-frate=fav]'); assert.equal(await shown(pg), 'c');
  assert.ok(await pg.eval(() => document.querySelectorAll('.tab-list .pli .rt-bom').length === 1 && document.querySelectorAll('.tab-list .pli .rt-fav').length === 1));
  await pg.click('.tab-list [data-frate=bom]'); await pg.click('.tab-list [data-frate=fav]'); assert.equal(await shown(pg), 'abcd');
});
ui('Busca: filtra por avaliação, mostra na tabela e "Limpar filtros" tira', async pg => {
  const l = L.map(x => Object.assign({}, x)); l[0].rate = 'bom'; l[1].fav = true; await pg.match({ insts: l }); await pg.eval(() => Ozzy.ui.go('busca')); await pg.wait(() => /^4 lances/.test(document.querySelector('.fcount').textContent));
  await pg.click('#v-busca [data-frate=bom]'); await pg.wait(() => /^1 lance/.test(document.querySelector('.fcount').textContent)); assert.equal(await pg.eval(() => document.querySelectorAll('.fres .rt-bom').length), 1);
  await pg.click('#v-busca [data-clear]'); await pg.wait(() => /^4 lances/.test(document.querySelector('.fcount').textContent)); assert.equal(await pg.eval(() => document.querySelector('#v-busca [data-frate=bom]').getAttribute('aria-pressed')), 'false');
});
ui('mesclar lances mantém a avaliação', async pg => {
  await pg.match({ insts: [{ id: 'a', code: 'X', start: 1, end: 3 }, { id: 'b', code: 'X', start: 2, end: 4, rate: 'bom', fav: true }] });
  assert.deepEqual(await pg.eval(() => { const T = Ozzy.workspace.timeline, s = Ozzy.store; T.mergeList(s.project.instances.slice()); return s.project.instances.map(i => [i.end, i.rate, i.fav]); }), [[4, 'bom', true]]);
});
ui('planilha: avaliação e favorito saem em colunas próprias', async pg => {
  const l = L.map(x => Object.assign({}, x)); l[0].rate = 'bom'; l[1].rate = 'ruim'; l[1].fav = true; await pg.match({ insts: l });
  assert.deepEqual(await pg.eval(() => { const r = Ozzy.exporter.instRows(Ozzy.store.project, Ozzy.store.project.instances), a = r[0].indexOf('Avaliação'), f = r[0].indexOf('Favorito'); return r.map(x => [x[a], x[f]]); }), [['Avaliação', 'Favorito'], ['Bom', ''], ['Ruim', 'Sim'], ['', ''], ['', '']]);
});

/* ---------- seleção de vários ---------- */
ui('lista: marcar lances mostra as ações e elas valem para os marcados', async pg => {
  await pg.match({ insts: L }); await tab(pg, 'list'); assert.ok(await pg.eval(() => document.querySelector('.tab-list .lacts').classList.contains('hidden')));
  await pick(pg, 'a'); await pick(pg, 'c'); assert.match(await pg.eval(() => document.querySelector('.tab-list .lacts').textContent), /2 marcados/);
  await pg.click('.tab-list .lacts [data-rate=bom]'); assert.deepEqual(await rated(pg), ['bom', '-', 'bom', '-']);
  assert.match(await pg.eval(() => document.querySelector('.tab-list .lacts').textContent), /2 marcados/, 'continuam marcados depois de avaliar');
  const r = await pg.eval(() => { const E = Ozzy.exporter, P = Ozzy.playlists, W = Ozzy.workspace, out = {}, q = k => { document.querySelector('.tab-list .lacts [data-' + k + ']').click(); }; const o = [E.exportClips, P.addClips]; E.exportClips = c => { out.exp = c.map(x => x.instanceId); }; P.addClips = c => { out.pl = c.map(x => x.instanceId); }; q('exp'); q('pl'); [E.exportClips, P.addClips] = o; q('play'); out.sel = Ozzy.store.selectedId; return out; });
  assert.deepEqual(r, { exp: ['a', 'c'], pl: ['a', 'c'], sel: 'a' });
  await pg.click('.tab-list .lacts [data-none]'); assert.ok(await pg.eval(() => document.querySelector('.tab-list .lacts').classList.contains('hidden') && !document.querySelector('.tab-list .pli input:checked')));
});
ui('lista: marcar todos vale para os filtrados; Shift marca o intervalo; marcados fora do filtro são contados', async pg => {
  await pg.match({ insts: L }); await tab(pg, 'list'); await pick(pg, 'b'); await pick(pg, 'd', true);
  assert.equal(await pg.eval(() => [...document.querySelectorAll('.tab-list .pli')].filter(e => e.querySelector('input').checked).map(e => e.dataset.id).join('')), 'bcd');
  await pg.click('.tab-list .lacts [data-none]'); await pg.click('.tab-list input[type=text],.tab-list input:not([type=checkbox])'); await pg.type('gol'); await pg.wait(() => document.querySelectorAll('.tab-list .pli').length === 2);
  await pg.click('.tab-list [data-allsel]'); assert.match(await pg.eval(() => document.querySelector('.tab-list .lacts').textContent), /2 marcados/);
  await pg.eval(() => { const i = document.querySelector('.tab-list input:not([type=checkbox])'); i.value = 'escanteio'; i.dispatchEvent(new Event('input')); });
  assert.match(await pg.eval(() => document.querySelector('.tab-list .lacts').textContent), /2 marcados.*2 fora do filtro/);
});
ui('lista: marcar não muda o lance aberto nem o ponto do vídeo; lance excluído e outra partida saem da seleção', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: L }); await tab(pg, 'list'); const t = await pg.eval(() => Ozzy.workspace.player.time()); await pick(pg, 'c'); await pick(pg, 'a');
  assert.deepEqual(await pg.eval(() => [Ozzy.store.selectedId || null, Ozzy.workspace.player.time()]), [null, t]);
  await pg.eval(() => { Ozzy.workspace.deleteInstances(['c']); }); assert.equal(await pg.eval(() => document.querySelector('.tab-list .lacts [data-c]').textContent), '1 marcado');
  await pg.match({ title: 'Outra', insts: L }); await tab(pg, 'list'); assert.ok(await pg.eval(() => document.querySelector('.tab-list .lacts').classList.contains('hidden')));
});

/* ---------- nota no vídeo ---------- */
const NOTE = 'Lateral não acompanhou a ultrapassagem e a zaga ficou exposta no segundo pau durante toda a jogada até a finalização';
ui('exportar: com a opção ligada, a nota do lance entra no vídeo; desligada, não', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: [Object.assign({}, L[0], { note: NOTE })] });
  const r = await pg.eval(async () => {
    const B = Ozzy.bridge, E = Ozzy.exporter; let blob; B.saveFile = async (n, b) => { blob = b; return n; }; B.keepAwake = async () => { }; const prog = { cancelled: false, preview: document.createElement('canvas'), set() { }, close() { } }, out = [];
    const items = await E.toRenderItems(Ozzy.player.clipsFrom(Ozzy.store.project.instances).map(c => Object.assign({ type: 'clip' }, c)), 0);
    for (const o of [{ note: false, cap: false }, { note: true, cap: false }, { note: true, cap: true }]) {
      await E.render(items, Object.assign({ q: 'baixa', audio: false, draw: true }, o), 'x.mp4', '', prog, 1, 1); const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob); await new Promise(r => { v.onloadeddata = r; }); const s = new Promise(r => { v.onseeked = r; }); v.currentTime = 0.5; await s; await new Promise(r => setTimeout(r, 100));
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const x = c.getContext('2d'); x.drawImage(v, 0, 0); const q = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height; let n = 0, top = H, right = 0, bot = 0; // letras brancas
      for (let i = 0; i < q.length; i += 4) if (q[i] > 215 && q[i + 1] > 215 && q[i + 2] > 215) { const X = i / 4 % W, Y = Math.floor(i / 4 / W); n++; top = Math.min(top, Y); bot = Math.max(bot, Y); right = Math.max(right, X); } out.push({ n, top: top / H, bot: bot / H, right: right / W });
    } return { out, note: items[0].note };
  });
  assert.equal(r.note, NOTE); assert.ok(r.out[0].n < 20, 'sem nota: ' + r.out[0].n); assert.ok(r.out[1].n > 300, 'com nota: ' + r.out[1].n);
  assert.ok(r.out[1].top > 0.6 && r.out[1].right < 0.85, 'cabe no canto de baixo ' + JSON.stringify(r.out[1])); assert.ok(r.out[2].top < r.out[1].top - 0.03, 'com legenda, a nota sobe');
});
ui('janela de exportar: opção da nota só aparece quando há nota', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: L }); const open = ids => pg.eval(ids => { const S = Ozzy.store; Ozzy.exporter.exportClips(Ozzy.player.clipsFrom(S.project.instances.filter(i => ids.includes(i.id))), 'x'); }, ids);
  await open(['b']); await pg.wait(() => document.querySelector('.modal [name=cap]')); assert.equal(await pg.eval(() => !!document.querySelector('.modal [name=note]')), false); await pg.dialog('Cancelar');
  await open(['a', 'b']); await pg.wait(() => document.querySelector('.modal [name=note]')); assert.equal(await pg.eval(() => document.querySelector('.modal [name=note]').checked), false);
});
ui('apresentação: o botão Nota mostra a nota do lance e continua ligado no próximo item', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: L });
  await pg.eval(async () => { const S = Ozzy.store; await S.saveProject(); S.lib.settings.presentNote = false; S.lib.playlists.unshift({ id: 'pl', name: 'P', items: Ozzy.player.clipsFrom(S.project.instances.slice(0, 2)).map((c, k) => Object.assign({ id: 'it' + k, type: 'clip', drawings: [] }, c)) }); await Ozzy.ui.go('playlists'); document.querySelector('.pll .listitem').click(); Ozzy.playlists.present(); });
  await pg.wait(() => document.querySelector('.present [data-note]')); assert.equal(await pg.eval(() => document.querySelector('.present .pnote').getClientRects().length), 0);
  await pg.click('.present [data-note]'); await pg.wait(() => { const n = document.querySelector('.present .pnote'); return n.getClientRects().length && n.textContent === 'Bola nas costas do lateral'; });
  await pg.key('ArrowRight'); await pg.wait(() => document.querySelector('.present .pnote').getClientRects().length === 0); /* este lance não tem nota */ await pg.key('ArrowLeft'); await pg.wait(() => document.querySelector('.present .pnote').getClientRects().length > 0);
  assert.equal(await pg.eval(() => Ozzy.store.lib.settings.presentNote), true);
});

/* ---------- pastas por tipo de lance ---------- */
ui('exportar em pastas: um arquivo por clipe, separado pelo código do lance e numerado em cada pasta', async pg => {
  await pg.match({ videos: ['a.mp4'], insts: L });
  await pg.eval(() => { const B = Ozzy.bridge, log = window.__log = []; B.isDesktop = true; B.pickFolder = async () => 'C:/saida'; B.freeSpace = async () => 1e12; B.keepAwake = async () => { }; B.streamOpen = async (n, f, sub) => { log.push([sub || '', n, f]); return { name: n, chunks: [] }; }; B.streamWrite = async () => { }; B.streamClose = async h => h.name; Ozzy.exporter.exportClips(Ozzy.player.clipsFrom(Ozzy.store.project.instances), 'x'); });
  await pg.dialog('Exportar', { mode: 'pastas', q: 'baixa', note: true }); await pg.wait(() => /4 arquivos salvos/.test(document.querySelector('#toasts').textContent), 20000);
  assert.deepEqual(await pg.eval(() => window.__log), [['Gol', '01-gol.mp4', 'C:/saida'], ['Finalização', '01-finalizacao.mp4', 'C:/saida'], ['Gol', '02-gol.mp4', 'C:/saida'], ['Escanteio: curto?', '01-escanteio-curto.mp4', 'C:/saida']]);
  assert.match(await pg.eval(() => document.querySelector('#toasts').textContent), /3 pastas/); assert.equal(await pg.eval(() => Ozzy.store.lib.settings.exportNote), true, 'a escolha da nota é lembrada');
});
