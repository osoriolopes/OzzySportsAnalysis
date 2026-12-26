// Abre o programa num navegador escondido (Edge ou Chrome, já instalados) e o controla como um usuário: clica, digita, lê a tela.
// Sem dependências: usa o protocolo de depuração do navegador pelo WebSocket do próprio Node.
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const APP = path.resolve(process.env.OZZY_APP_DIR || path.join(__dirname, '..', '..', 'app'));
const EXES = [process.env.OZZY_BROWSER, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.woff2': 'font/woff2' };

function serve(media) {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), base = u.startsWith('/media/') ? media : APP, f = path.join(base, u.startsWith('/media/') ? u.slice(7) : u === '/' ? 'index.html' : u);
    if (!f.startsWith(base) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    const size = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), h = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    const a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (m) h['Content-Range'] = 'bytes ' + a + '-' + b + '/' + size; h['Content-Length'] = b - a + 1;
    r.writeHead(m ? 206 : 200, h); fs.createReadStream(f, { start: a, end: b }).on('error', () => r.destroy()).pipe(r);
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res(srv)));
}

async function launch(media) {
  const exe = EXES.find(f => fs.existsSync(f)); if (!exe) throw new Error('Edge ou Chrome não encontrado');
  const srv = await serve(media || os.tmpdir()), url = 'http://127.0.0.1:' + srv.address().port, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ozzy-nav-'));
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-extensions', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  // o Edge passa o trabalho para outro processo e o primeiro termina: o endereço vem do arquivo que ele grava no perfil
  const wsUrl = await (async () => { const f = path.join(dir, 'DevToolsActivePort'); for (let k = 0; k < 200; k++) { try { const [port, where] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/); if (where) return 'ws://127.0.0.1:' + port + where; } catch (e) { } await new Promise(r => setTimeout(r, 100)); } srv.close(); p.kill(); throw new Error('o navegador não respondeu'); })();
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const waiting = new Map(), sessions = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.j(new Error(m.error.message)); else w.r(m.result); } else if (sessions.has(m.sessionId)) sessions.get(m.sessionId)(m); };
  const send = (method, params, sessionId) => new Promise((r, j) => { waiting.set(++id, { r, j }); ws.send(JSON.stringify({ id, method, params: params || {}, sessionId })); });

  /** página nova, com dados vazios */
  async function page(size) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width: (size || [1440])[0], height: (size || [0, 900])[1] });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, a) => send(m, a, sessionId), errors = [];
    sessions.set(sessionId, m => { if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); } });
    await s('Page.enable'); await s('Runtime.enable'); await s('Page.navigate', { url: url + '/index.html' });
    const pg = {
      errors, url,
      async eval(fn, ...args) {
        const r = await s('Runtime.evaluate', { expression: '(' + fn + ')(' + args.map(a => JSON.stringify(a) ?? 'undefined').join(',') + ')', awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
        return r.result.value;
      },
      /** espera a condição ficar verdadeira na tela */
      async wait(fn, ms, ...args) { const t = Date.now() + (ms || 8000); for (;;) { const v = await pg.eval(fn, ...args).catch(() => false); if (v) return v; if (Date.now() > t) throw new Error('não aconteceu a tempo: ' + String(fn).slice(0, 160)); await new Promise(r => setTimeout(r, 40)); } },
      async click(sel) {
        const b = await pg.wait(q => { const e = [...document.querySelectorAll(q)].find(x => x.offsetParent !== null || x.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, 5000, sel);
        for (const type of ['mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
      },
      /** aperta em [x, y] (pixels da tela), passa pelos outros pontos e solta */
      async drag(...pts) { const m = (type, p, buttons) => s('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons, clickCount: 1 }); await m('mousePressed', pts[0], 1); for (const p of pts.slice(1)) await m('mouseMoved', p, 1); await m('mouseReleased', pts[pts.length - 1], 0); },
      type: text => s('Input.insertText', { text }),
      async key(key, code) { const vk = { ' ': 32, Escape: 27, Enter: 13, ArrowRight: 39, ArrowLeft: 37, Delete: 46 }[key] || key.toUpperCase().charCodeAt(0); const t = key.length === 1 ? { text: key } : {}; await s('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown', key, code: code || key, windowsVirtualKeyCode: vk }, t)); await s('Input.dispatchKeyEvent', { type: 'keyUp', key, code: code || key, windowsVirtualKeyCode: vk }); },
      /** janela de cima: preenche campos e aperta o botão */
      dialog: (label, vals) => pg.wait((label, vals) => {
        const m = [...document.querySelectorAll('.modal-back')].pop(), b = m && [...m.querySelectorAll('footer button')].find(x => x.textContent.trim() === label); if (!b) return false;
        for (const [k, v] of Object.entries(vals || {})) { const e = m.querySelector(k === '*' ? 'input,select,textarea' : '[name="' + k + '"]'); if (typeof v === 'boolean') e.checked = v; else e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }
        b.click(); return true;
      }, 5000, label, vals || {}),
      toasts: () => pg.eval(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ')),
      async shot(file) { fs.writeFileSync(file, Buffer.from((await s('Page.captureScreenshot')).data, 'base64')); },
      close: () => { sessions.delete(sessionId); return send('Target.disposeBrowserContext', { browserContextId }); }
    };
    await pg.wait(() => window.Ozzy && Ozzy.ui && Ozzy.ui.current() === 'inicio');
    /** cria e abre uma partida; videos = nomes dos arquivos de teste */
    pg.match = (o) => pg.eval(async (o, base) => {
      const S = Ozzy.store, sp = o.sport || 'futebol'; let ts = S.lib.teams.filter(t => t.sport === sp);
      if (ts.length < 2) { ts = Ozzy.model.defaultTeams(sp); S.lib.teams.push(...ts); S.indexPlayers(); }
      const p = await S.createProject({ title: o.title || 'Teste', sport: sp, homeTeamId: ts[0].id, awayTeamId: ts[1].id, noVideo: !(o.videos || []).length, dashboardId: Ozzy.sports.get(sp).dashboardId });
      await S.openProject(p.id); const pr = S.project;
      pr.videos = (o.videos || []).map((v, k) => ({ id: 'v' + k, path: base + '/media/' + v, name: 'Câmera ' + (k + 1), offset: 0 }));
      for (const i of o.insts || []) { const x = Ozzy.model.newInstance(Object.assign({ timeline: pr.activeTimeline }, i)); if (i.id) x.id = i.id; Ozzy.model.normInstance(x, 0); if (i.t != null) x.t = i.t; pr.instances.push(x); Ozzy.model.ensureRow(pr, x.code); }
      Object.assign(pr, o.set || {});
      await Ozzy.ui.go('analise'); const P = Ozzy.workspace.player;
      if ((o.videos || []).length) await new Promise((r, j) => { const t0 = performance.now(), iv = setInterval(() => { if (P.duration() > 0 && P.master.readyState >= 2) { clearInterval(iv); r(); } else if (performance.now() - t0 > 8000) { clearInterval(iv); j(new Error('vídeo não carregou')); } }, 30); });
      S.dirty = true; await S.saveProject(); return p.id;
    }, o || {}, url);
    return pg;
  }
  const main = (await send('SystemInfo.getProcessInfo')).processInfo.find(x => x.type === 'browser').id;
  async function close() {
    const gone = new Promise(r => { ws.onclose = r; setTimeout(r, 4000); });
    send('Browser.close').catch(() => { }); srv.close(); srv.closeAllConnections(); await gone;
    try { process.kill(main, 0); await new Promise(r => setTimeout(r, 500)); process.kill(main); } catch (e) { /* já terminou */ }
    for (let k = 0; k < 10; k++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  }
  return { page, close, url };
}
/** vídeos de teste em MP4 (feitos pelo conversor do Windows): {pasta, nome: segundos} */
async function fixtures(list) {
  const { makeAvi } = require('./media.js'), { createConverter } = require('../../electron/convert.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ozzy-vid-'));
  await Promise.all(Object.entries(list).map(async ([n, sec]) => { const a = path.join(dir, n + '.avi'); makeAvi(a, sec); await createConverter().convert(a, dir).promise; fs.unlinkSync(a); }));
  return { dir, remove: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
module.exports = { launch, fixtures };
