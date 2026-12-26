// Telas: captura ao vivo e formatos de vídeo. O programa de verdade, num navegador escondido.
const { ui, assert, GOL } = require('./helpers/ui.js')({ a: 6 });

/* ---------- captura ao vivo ---------- */
/** finge o programa instalado: gravação em arquivo controlada pelo teste */
const desk = (pg, o) => pg.eval(o => {
  const B = Ozzy.bridge; window.__log = []; B.isDesktop = true; B.media = s => s; B.capturesDir = async () => 'C:/x';
  B.streamOpen = async n => { __log.push('abriu ' + n); return { id: 1 }; };
  B.streamWrite = async () => { if (o.fail) throw new Error('disco cheio'); };
  B.streamClose = async () => { __log.push('fechou'); return 'C:/x/parte.mp4'; }; B.streamAbort = async () => { __log.push('apagou'); };
  B.freeSpace = async () => window.__free; window.__free = o.free; B.keepAwake = async (r, on) => { __log.push((on ? 'acordado ' : 'pode dormir ') + r); };
}, o);
const capture = async pg => { await pg.eval(() => { Ozzy.live.start(); }); await pg.dialog('Começar a gravar'); };
ui('captura: se o disco falhar, avisa na hora, encerra e guarda o que já foi gravado', async pg => {
  await pg.match({}); await desk(pg, { fail: true, free: 5e11 }); await capture(pg);
  await pg.wait(() => !Ozzy.live.active() && __log.includes('fechou'), 6000);
  assert.match(await pg.toasts(), /disco cheio/); assert.equal(await pg.eval(() => Ozzy.store.project.videos[0].path), 'C:/x/parte.mp4');
});
ui('captura: mantém o PC acordado enquanto grava e usa a data local no nome do arquivo', async pg => {
  await pg.match({}); await desk(pg, { free: 5e11 }); await capture(pg); await pg.wait(() => Ozzy.live.active());
  await pg.eval(() => Ozzy.live.stop()); const log = await pg.eval(() => __log), d = new Date(), z = n => String(n).padStart(2, '0');
  assert.ok(log.includes('acordado captura') && log[log.length - 1] === 'pode dormir captura', log.join());
  assert.match(log.find(x => /abriu/.test(x)), new RegExp(d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate())));
});
ui('captura: não começa com o disco quase cheio e mostra quanto tempo cabe', async pg => {
  await pg.match({}); await desk(pg, { free: 2e8 }); await pg.eval(() => { Ozzy.live.start(); });
  await pg.wait(() => /min de gravação/.test((document.querySelector('.modal [data-free]') || {}).textContent)); await pg.dialog('Começar a gravar');
  await pg.wait(() => /[Ll]ibere espaço/.test(document.querySelector('#toasts').textContent)); assert.equal(await pg.eval(() => Ozzy.live.active()), false);
});
ui('captura: disco enchendo no meio da gravação encerra antes de acabar o espaço', async pg => {
  await pg.match({}); await desk(pg, { free: 5e11 }); await pg.eval(() => { Ozzy.live.checkMs = 200; }); await capture(pg); await pg.wait(() => Ozzy.live.active());
  await pg.eval(() => { window.__free = 1e8; }); await pg.wait(() => !Ozzy.live.active(), 4000); assert.match(await pg.toasts(), /espaço/);
});

/* ---------- formatos de vídeo ---------- */
ui('AVI escolhido é convertido para MP4 com o PC acordado e entra na partida', async pg => {
  await pg.match({}); await desk(pg, { free: 5e11 });
  await pg.eval(u => { const B = Ozzy.bridge; B.openFile = async () => [{ path: 'C:/jogo.avi', name: 'jogo.avi' }]; B.convertVideo = async p => { __log.push('converteu ' + p); return u + '/media/a.mp4'; }; Ozzy.workspace.addVideo(true); }, pg.url);
  await pg.wait(() => Ozzy.store.project.videos.length === 1 && Ozzy.workspace.player.duration() > 5);
  assert.deepEqual(await pg.eval(() => __log), ['acordado conversao', 'converteu C:/jogo.avi', 'pode dormir conversao']);
  assert.match(await pg.eval(() => Ozzy.store.project.videos[0].path), /a\.mp4$/);
});
ui('conversão cancelada ou com erro não mexe na partida', async pg => {
  await pg.match({}); await desk(pg, { free: 5e11 });
  await pg.eval(() => { const B = Ozzy.bridge; B.openFile = async () => [{ path: 'C:/jogo.avi', name: 'jogo.avi' }]; let end; B.convertVideo = () => new Promise(r => { end = r; }); B.convertCancel = async () => end(null); Ozzy.workspace.addVideo(true); });
  await pg.dialog('Cancelar'); await pg.wait(() => !document.querySelector('.modal-back')); assert.equal(await pg.eval(() => Ozzy.store.project.videos.length), 0);
  await pg.eval(() => { Ozzy.bridge.convertVideo = async () => { throw new Error('formato desconhecido'); }; Ozzy.workspace.addVideo(true); });
  await pg.wait(() => /formato desconhecido/.test(document.querySelector('#toasts').textContent)); assert.equal(await pg.eval(() => Ozzy.store.project.videos.length), 0);
});
