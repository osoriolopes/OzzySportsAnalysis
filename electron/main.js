// OzzySportsAnalysis — processo principal (janela, menus, arquivos, PDF, janela destacada do vídeo)
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const { createStreams, freeSpace, friendlyError, subfolder } = require('./streams');
const { createConverter, needsConversion } = require('./convert');

app.setName('OzzySportsAnalysis');
app.setAppUserModelId('OzzySportsAnalysis');
const VERSION = require('./package.json').version;
// a interface fica em app/ (instalado) ou em ../app (rodando direto da pasta electron/ do código-fonte)
const APP_DIR = fs.existsSync(path.join(__dirname, 'app', 'index.html')) ? path.join(__dirname, 'app') : path.join(__dirname, '..', 'app');
const DEV = !!process.env.OZZY_DEV;
const checkArg = process.argv.find(a => a.startsWith('--ozzy-check='));
const shotArg = process.argv.find(a => a.startsWith('--ozzy-shot='));
const videoArg = process.argv.find(a => a.startsWith('--ozzy-video='));
// testes (instalador e desenvolvedor) usam dados vazios numa pasta temporária
if (checkArg || shotArg) app.setPath('userData', path.join(app.getPath('temp'), 'ozzy-teste-' + process.pid));
const DATA = path.join(app.getPath('userData'), 'dados');
const CAPTURES = path.join(app.getPath('videos'), 'OzzySportsAnalysis');

let win = null, detached = null;
if (!checkArg && !shotArg && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/* ---------- só a página do programa pode pedir operações ao sistema ---------- */
const APP_URL = require('url').pathToFileURL(APP_DIR).href.toLowerCase();
function trusted(e) { const u = e && e.senderFrame && e.senderFrame.url; return !!u && decodeURI(u).toLowerCase().startsWith(decodeURI(APP_URL).replace(/\/?$/, '/')); } // a barra final impede que "…/app2" passe
function handle(ch, fn) { ipcMain.handle(ch, (e, ...a) => { if (!trusted(e)) throw new Error('Origem não autorizada'); return fn(e, ...a); }); }

/* ---------- dados (JSON em %APPDATA%\OzzySportsAnalysis\dados) ----------
 * Gravação atômica (arquivo temporário + troca) e cópia da versão anterior (.bak).
 * Arquivo danificado: é guardado à parte e a versão anterior é usada; se não houver, a página recebe um erro
 * (nunca um "não existe", que faria a biblioteca ser recriada vazia por cima dos dados). */
const store = require('./datastore').createStore(DATA);
handle('data-get', (e, name) => store.get(name));
handle('data-recovered', () => store.recovered());
handle('data-set', (e, name, obj) => store.set(name, obj));
handle('data-delete', (e, name) => store.del(name));
handle('data-list', (e, prefix) => store.list(prefix));

/* ---------- arquivos ---------- */
const FILTERS = {
  video: [{ name: 'Vídeos (MP4, WebM, MKV, AVI)', extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi'] }],
  image: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
  xml: [{ name: 'XML (Sportscode, LongoMatch)', extensions: ['xml'] }],
  json: [{ name: 'Arquivos do OzzySportsAnalysis', extensions: ['ozzy', 'ozzydash', 'ozzylib', 'json'] }],
  audio: [{ name: 'Áudio', extensions: ['mp3', 'wav', 'm4a', 'ogg', 'webm'] }]
};
const allowedRead = new Set(); // só lê arquivos que o usuário escolheu nesta sessão
const allowedFolders = new Set(); // só grava em pastas escolhidas pelo usuário (ou na de capturas)
handle('open-file', async (e, kind, multi) => {
  const r = await dialog.showOpenDialog(win, { properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters: (FILTERS[kind] || []).concat([{ name: 'Todos os arquivos', extensions: ['*'] }]) });
  if (r.canceled) return [];
  r.filePaths.forEach(p => allowedRead.add(p));
  return r.filePaths.map(p => ({ path: p, name: path.basename(p) }));
});
handle('read-text', (e, p) => { if (!allowedRead.has(p)) throw new Error('Arquivo não autorizado'); return fs.readFileSync(p, 'utf8'); });
handle('read-dataurl', (e, p) => {
  if (!allowedRead.has(p)) throw new Error('Arquivo não autorizado');
  const ext = path.extname(p).slice(1).toLowerCase(), mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[ext];
  if (!mime) throw new Error('Formato de imagem não suportado');
  return 'data:' + mime + ';base64,' + fs.readFileSync(p).toString('base64');
});
handle('exists', (e, p) => { try { return fs.statSync(String(p)).isFile(); } catch (err) { return false; } });
const lastDir = { value: app.getPath('documents') };
handle('save-file', async (e, name, bytes) => {
  name = path.basename(String(name));
  const ext = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(lastDir.value, name), filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
  if (r.canceled || !r.filePath) return null;
  try { await fs.promises.writeFile(r.filePath, Buffer.from(bytes)); } catch (err) { throw friendlyError(err, r.filePath); }
  lastDir.value = path.dirname(r.filePath);
  return r.filePath;
});
handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: lastDir.value });
  if (r.canceled) return null; lastDir.value = r.filePaths[0]; allowedFolders.add(path.resolve(r.filePaths[0])); return r.filePaths[0];
});
/* gravação em partes (exportação de vídeo e captura ao vivo): ver streams.js */
const streams = createStreams();
handle('stream-open', async (e, name, folder, sub) => {
  name = path.basename(String(name));
  let file;
  if (folder) {
    let dir = path.resolve(String(folder));
    if (dir !== path.resolve(CAPTURES) && !allowedFolders.has(dir)) throw new Error('Pasta não autorizada');
    if (sub) dir = subfolder(dir, sub);
    fs.mkdirSync(dir, { recursive: true }); file = path.join(dir, name);
  } else {
    const ext = path.extname(name).slice(1);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(lastDir.value, name), filters: [{ name: 'Vídeo', extensions: [ext] }] });
    if (r.canceled || !r.filePath) return null;
    file = r.filePath; lastDir.value = path.dirname(file);
  }
  try { return await streams.open(file, { unique: !!folder }); } catch (err) { throw friendlyError(err, file); }
});
handle('stream-write', (e, id, bytes, pos) => streams.write(id, bytes, pos == null ? null : +pos).catch(err => { throw friendlyError(err); }));
handle('stream-close', async (e, id) => { const f = await streams.close(id); if (f) allowedRead.add(f); return f; });
handle('stream-abort', (e, id) => streams.abort(id));
handle('stream-reset', (e, id) => streams.reset(id));
/** espaço livre em bytes: na pasta das capturas ou numa pasta escolhida pelo usuário */
handle('free-space', (e, folder) => freeSpace(folder && allowedFolders.has(path.resolve(String(folder))) ? folder : CAPTURES));

/* leitura do vídeo por partes (exportação rápida): só arquivos de vídeo */
const readers = new Map(), VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi)$/i; let rid = 0;
handle('video-open', async (e, p) => {
  p = path.resolve(String(p)); if (!VIDEO_EXT.test(p)) throw new Error('Não é um arquivo de vídeo');
  const fh = await fs.promises.open(p, 'r'), id = ++rid; readers.set(id, fh); return { id, size: (await fh.stat()).size };
});
handle('video-read', async (e, id, pos, len) => {
  const fh = readers.get(id); if (!fh) throw new Error('Leitura encerrada');
  const buf = Buffer.alloc(Math.min(Math.max(0, +len || 0), 64 * 1048576)), r = await fh.read(buf, 0, buf.length, Math.max(0, +pos || 0));
  return buf.subarray(0, r.bytesRead);
});
handle('video-close', async (e, id) => { const fh = readers.get(id); readers.delete(id); if (fh) await fh.close().catch(() => { }); return true; });

/* AVI e MKV: conversão para MP4 com o conversor do Windows. O MP4 fica em Vídeos\OzzySportsAnalysis\Convertidos */
const CONVERTED = path.join(CAPTURES, 'Convertidos'), converter = createConverter(); let job = null;
handle('convert-video', async (e, p) => {
  p = path.resolve(String(p)); if (!needsConversion(p)) throw new Error('Este arquivo não precisa ser convertido');
  if (job) throw new Error('Já há uma conversão em andamento');
  job = converter.convert(p, CONVERTED, v => { if (win && !win.isDestroyed()) win.webContents.send('convert-progress', v); });
  try { return await job.promise; } catch (err) { throw friendlyError(err, p); } finally { job = null; }
});
handle('convert-cancel', () => { if (job) job.cancel(); return true; });
app.on('will-quit', () => { if (job) job.cancel(); });

/* o PC não dorme enquanto houver captura, exportação ou conversão (cada uma avisa quando começa e quando termina) */
const awake = new Set(); let blocker = null;
function keepAwake(reason, on) {
  if (on) awake.add(reason); else awake.delete(reason);
  if (awake.size && blocker == null) blocker = powerSaveBlocker.start('prevent-display-sleep'); // só impedir a suspensão não basta: em muitos notebooks, a tela apagar já faz o PC dormir
  else if (!awake.size && blocker != null) { powerSaveBlocker.stop(blocker); blocker = null; }
  return blocker != null;
}
handle('keep-awake', (e, reason, on) => keepAwake(String(reason), !!on));
handle('captures-dir', () => CAPTURES);
/* mídia das playlists (narrações, imagens) em arquivos próprios, fora da biblioteca */
const MEDIA = path.join(DATA, 'midia');
handle('media-dir', () => MEDIA);
const mediaFile = name => { const n = path.basename(String(name).replace(/^midia\//, '')); if (!/^[\w.\-]+$/.test(n)) throw new Error('Nome de mídia inválido'); return path.join(MEDIA, n); };
handle('media-read', async (e, name) => (await fs.promises.readFile(mediaFile(name))).toString('base64'));
handle('media-list', async () => { try { const out = []; for (const n of await fs.promises.readdir(MEDIA)) { const st = await fs.promises.stat(path.join(MEDIA, n)); out.push({ ref: 'midia/' + n, mtime: st.mtimeMs }); } return out; } catch (err) { return []; } });
handle('media-delete', async (e, name) => { try { await fs.promises.unlink(mediaFile(name)); } catch (err) { } return true; });
handle('media-save', async (e, name, bytes) => {
  name = path.basename(String(name)).replace(/[^\w.\-]/g, '_');
  if (!/^[\w.\-]+\.(webm|ogg|m4a|mp3|wav|png|jpe?g|webp|gif)$/i.test(name)) throw new Error('Tipo de mídia não permitido');
  await fs.promises.mkdir(MEDIA, { recursive: true });
  await fs.promises.writeFile(path.join(MEDIA, name), Buffer.from(bytes));
  return 'midia/' + name;
});

/* ---------- PDF ---------- */
handle('print-pdf', async (e, html, name) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(lastDir.value, name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  const tmp = path.join(app.getPath('temp'), 'ozzy-relatorio-' + Date.now() + '.html');
  fs.writeFileSync(tmp, html, 'utf8');
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } });
    try { fs.writeFileSync(r.filePath, pdf); } catch (err) { throw friendlyError(err, r.filePath); }
    lastDir.value = path.dirname(r.filePath);
    shell.openPath(r.filePath);
    return r.filePath;
  } finally { w.destroy(); fs.unlink(tmp, () => { }); }
});

/* ---------- diversos ---------- */
handle('show-in-folder', (e, p) => { if (p) shell.showItemInFolder(p); });
handle('open-external', (e, u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); });
handle('set-title', (e, t) => { if (win) win.setTitle(String(t)); });
handle('detach-player', () => {
  if (detached && !detached.isDestroyed()) { detached.focus(); return true; }
  detached = new BrowserWindow({ width: 960, height: 560, title: 'Vídeo — OzzySportsAnalysis', backgroundColor: '#000000', icon: path.join(__dirname, 'ozzy.ico'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: ['--ozzy-version=' + VERSION], backgroundThrottling: false } });
  detached.setMenu(null);
  detached.loadFile(path.join(APP_DIR, 'player.html'));
  detached.on('closed', () => { detached = null; if (win && !win.isDestroyed()) win.webContents.send('detached-closed'); });
  return true;
});
ipcMain.on('player-sync', (e, msg) => { if (!win || e.sender !== win.webContents) return; if (detached && !detached.isDestroyed()) detached.webContents.send('player-sync', msg); });

/* ---------- menu ---------- */
function menu() {
  const cmd = c => () => win && win.webContents.send('menu', c);
  const donate = [{ type: 'separator' }, { label: '❤  Ajude nosso trabalho…', click: cmd('ajude') }];
  const hint = k => ({ accelerator: k, registerAccelerator: false });
  const tpl = [
    { label: 'Arquivo', submenu: [
      { label: 'Nova partida…', accelerator: 'CmdOrCtrl+N', click: cmd('novo-projeto') },
      { label: 'Partidas', accelerator: 'CmdOrCtrl+O', click: cmd('abrir-projetos') },
      { label: 'Salvar', accelerator: 'CmdOrCtrl+S', click: cmd('salvar') },
      { type: 'separator' },
      { label: 'Adicionar vídeo ou ângulo…', click: cmd('adicionar-video') },
      { label: 'Captura ao vivo…', click: cmd('captura-ao-vivo') },
      { type: 'separator' },
      { label: 'Importar projeto (.ozzy)…', click: cmd('importar-projeto') },
      { label: 'Exportar projeto (.ozzy)…', click: cmd('exportar-projeto') },
      { label: 'Importar XML (Sportscode/LongoMatch)…', click: cmd('importar-xml') },
      { label: 'Exportar dados (Excel, CSV, XML)…', click: cmd('exportar-dados') },
      { label: 'Relatório PDF…', accelerator: 'CmdOrCtrl+P', click: cmd('relatorio-pdf') },
      { type: 'separator' },
      { label: 'Sair', role: 'quit' },
      ...donate] },
    { label: 'Editar', submenu: [
      { label: 'Desfazer', ...hint('CmdOrCtrl+Z'), click: cmd('desfazer') },
      { label: 'Refazer', ...hint('CmdOrCtrl+Y'), click: cmd('refazer') },
      { type: 'separator' },
      { label: 'Recortar', role: 'cut' }, { label: 'Copiar', role: 'copy' }, { label: 'Colar', role: 'paste' }, { label: 'Selecionar tudo', role: 'selectAll' },
      ...donate] },
    { label: 'Análise', submenu: [
      { label: 'Análise e codificação', accelerator: 'F2', click: cmd('ir-analise') },
      { label: 'Desenhar sobre o vídeo', ...hint('CmdOrCtrl+D'), click: cmd('desenhar') },
      { label: 'Tempos da partida…', click: cmd('tempos') },
      { label: 'Vídeos e ângulos…', click: cmd('angulos') },
      { label: 'Deslocar todos os lances…', click: cmd('deslocar') },
      { label: 'Registrar substituição…', click: cmd('substituicao') },
      { type: 'separator' },
      { label: 'Busca', accelerator: 'F3', click: cmd('ir-busca') },
      { label: 'Matrix', accelerator: 'F4', click: cmd('ir-matrix') },
      { label: 'Números', accelerator: 'F5', click: cmd('ir-estatisticas') },
      { label: 'Campo', accelerator: 'F6', click: cmd('ir-campo') },
      { label: 'Playlists', accelerator: 'F7', click: cmd('ir-playlists') },
      { label: 'Modo apresentação', accelerator: 'F8', click: cmd('apresentacao') },
      ...donate] },
    { label: 'Ferramentas', submenu: [
      { label: 'Equipes e elencos', click: cmd('ir-equipes') },
      { label: 'Painéis de codificação', click: cmd('ir-paineis') },
      { label: 'Quadro tático', click: cmd('quadro') },
      { label: 'Ajustes', click: cmd('ir-ajustes') },
      ...donate] },
    { label: 'Exibir', submenu: [
      { label: 'Tela cheia', role: 'togglefullscreen' },
      { label: 'Aumentar', role: 'zoomIn' }, { label: 'Diminuir', role: 'zoomOut' }, { label: 'Tamanho normal', role: 'resetZoom' },
      // recarregar e ferramentas do desenvolvedor só no modo de desenvolvimento (OZZY_DEV=1): Ctrl+R derrubaria captura e exportação
      ...(DEV ? [{ type: 'separator' }, { label: 'Recarregar', role: 'reload' }, { label: 'Ferramentas do desenvolvedor', role: 'toggleDevTools' }] : []),
      ...donate] },
    { label: 'Ajuda', submenu: [
      { label: 'Atalhos do teclado', click: cmd('atalhos') },
      { label: 'Pasta dos dados', click: () => shell.openPath(app.getPath('userData')) },
      { label: 'Pasta das capturas', click: () => { fs.mkdirSync(CAPTURES, { recursive: true }); shell.openPath(CAPTURES); } },
      { label: 'Sobre o OzzySportsAnalysis', click: cmd('sobre') },
      ...donate] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680, show: false, backgroundColor: '#10161E', title: 'OzzySportsAnalysis',
    icon: path.join(__dirname, 'ozzy.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: ['--ozzy-version=' + VERSION], backgroundThrottling: false, spellcheck: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // a página nunca é trocada (nem por arquivo arrastado para a janela, nem por link)
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-redirect', e => e.preventDefault());
  if (!DEV) win.webContents.on('before-input-event', (e, inp) => { const k = (inp.key || '').toLowerCase(); if ((inp.control || inp.meta) && (k === 'r' || (inp.shift && k === 'i'))) e.preventDefault(); });
  win.once('ready-to-show', () => { if (!checkArg && !shotArg) { win.maximize(); win.show(); } });
  win.webContents.on('render-process-gone', () => { for (const r of [...awake]) keepAwake(r, false); });
  win.loadFile(path.join(APP_DIR, 'index.html'));
  // fechamento seguro: a página termina de salvar (e encerra captura/gravações) antes de a janela fechar
  // A página responde na hora ("close-ack"): enquanto ela responde, espera o tempo que for preciso (aviso da captura,
  // gravação). Só fecha à força se a página estiver travada e não responder em 8 s.
  let closeOk = false, closing = false, forceTimer = null;
  const clearForce = () => { clearTimeout(forceTimer); forceTimer = null; };
  win.on('close', e => {
    if (closeOk || checkArg || shotArg) return;
    e.preventDefault();
    if (closing) { // segundo clique no X enquanto fecha: oferece fechar à força (algo pode ter travado)
      const r = dialog.showMessageBoxSync(win, { type: 'warning', title: 'OzzySportsAnalysis', buttons: ['Continuar esperando', 'Forçar o fechamento'], defaultId: 0, cancelId: 0,
        message: 'O programa ainda está terminando de salvar.', detail: 'Forçar o fechamento pode perder as últimas alterações ou o final de uma captura em andamento.' });
      if (r === 1) { clearForce(); closeOk = true; win.close(); }
      return;
    }
    closing = true;
    win.webContents.send('app-closing');
    forceTimer = setTimeout(() => { if (win && !closeOk) { closeOk = true; win.close(); } }, 8000);
  });
  ipcMain.removeAllListeners('close-ok'); ipcMain.removeAllListeners('close-cancel'); ipcMain.removeAllListeners('close-ack');
  ipcMain.on('close-ack', e => { if (win && e.sender === win.webContents) clearForce(); });
  ipcMain.on('close-ok', e => { if (win && e.sender === win.webContents) { clearForce(); closeOk = true; win.close(); } });
  ipcMain.on('close-cancel', e => { if (win && e.sender === win.webContents) { clearForce(); closing = false; } });
  win.on('closed', () => { win = null; if (detached && !detached.isDestroyed()) detached.close(); });
  if (checkArg) runCheck(checkArg.split('=').slice(1).join('='));
  if (shotArg) runShot(shotArg.split('=').slice(1).join('='));
}

/* modo de teste do desenvolvedor: --ozzy-shot=<png> [--ozzy-video=<mp4>] abre um vídeo, codifica lances e salva a tela */
function runShot(out) {
  win.setSize(1440, 900); win.show();
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    const video = videoArg ? videoArg.split('=').slice(1).join('=') : '';
    const log = [];
    try {
      const r = await win.webContents.executeJavaScript(`(async () => {
        const S = Ozzy.store, w = ms => new Promise(r => setTimeout(r, ms));
        const p = await S.createProject({ title: 'Teste de abertura', homeTeamId: S.lib.teams[0].id, awayTeamId: S.lib.teams[1].id, competition: 'Teste' });
        await S.openProject(p.id);
        if (${JSON.stringify(video)}) S.mutate('v', pr => { pr.videos.push({ id: 'v1', path: ${JSON.stringify(video)}, name: 'Principal', offset: 0 }); });
        await Ozzy.ui.go('analise'); await w(2500);
        const P = Ozzy.workspace.player, pan = Ozzy.workspace.panel, b = n => S.dash.buttons.find(x => x.name === n);
        for (const [t, n] of [[2, 'Passe progressivo'], [4, 'Finalização'], [6, 'Recuperação']]) { P.seek(t); await w(300); pan.trigger(b(n)); }
        S.mutate('d', pr => pr.drawings.push({ id: 'd1', tool: 'arrow', pts: [[.2, .7], [.55, .35]], t: 5, dur: 4, color: '#F2C230', width: 5 }));
        P.seek(5.5); await w(1200);
        await S.saveProject();
        const back = await Ozzy.bridge.dataGet('project-' + p.id);
        // o áudio de um vídeo local chega à mixagem usada na exportação? (mede o volume por 1,5 s)
        let audioPeak = null;
        try {
          const v = document.createElement('video'); v.src = P.master.src; v.currentTime = 30; await new Promise(r => v.onseeked = r);
          const ac = new AudioContext(), src = ac.createMediaElementSource(v), an = ac.createAnalyser(); src.connect(an);
          const buf = new Float32Array(an.fftSize); await v.play(); audioPeak = 0;
          for (let k = 0; k < 15; k++) { await w(100); an.getFloatTimeDomainData(buf); for (const x of buf) audioPeak = Math.max(audioPeak, Math.abs(x)); }
          v.pause(); ac.close();
        } catch (e) { audioPeak = 'erro ' + e.message; }
        return JSON.stringify({ versao: Ozzy.bridge.version, pathForFile: typeof window.ozzyNative.pathForFile, dur: P.duration(), w: P.master && P.master.videoWidth, n: S.project.instances.length, saved: back && back.instances.length, audioPeak });
      })()`);
      log.push(r);
    } catch (e) { log.push('erro ' + e.message); }
    try { log.push('midia: ' + await win.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, 'selftest-media.js'), 'utf8'))); } catch (e) { log.push('midia: erro ' + e.message); }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(out, img.toPNG());
    fs.writeFileSync(out + '.txt', log.join('\n'));
    app.exit(0);
  }, 2000));
}

/* teste de abertura usado pelo instalador: confere se a interface carregou e responde "ok <versão>" */
function runCheck(out) {
  const done = msg => { try { fs.writeFileSync(out.replace(/^"|"$/g, ''), msg); } catch (e) { } app.exit(0); };
  setTimeout(() => done('tempo esgotado'), 60000);
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    try {
      const r = await win.webContents.executeJavaScript('(function(){return !!(window.Ozzy && Ozzy.store && Ozzy.store.lib && document.querySelectorAll("#rail .nav button").length > 8 && document.querySelector(".donate-card"))})()');
      done(r ? 'ok ' + VERSION : 'interface incompleta');
    } catch (e) { done('erro ' + e.message); }
  }, 2500));
}

app.whenReady().then(() => {
  fs.mkdirSync(DATA, { recursive: true });
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['media', 'fullscreen', 'clipboard-sanitized-write'].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ['media', 'fullscreen', 'clipboard-sanitized-write'].includes(perm));
  menu();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
