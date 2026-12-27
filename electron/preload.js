// Ponte segura entre a página e o sistema (só as funções que o programa usa)
const { contextBridge, ipcRenderer, webUtils } = require('electron');
// o Electron põe um prefixo em inglês nas mensagens de erro; aqui ele sai, para o usuário ler só o motivo
const inv = (ch, ...a) => ipcRenderer.invoke(ch, ...a).catch(e => { throw new Error(String(e && e.message || e).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')); });
const ON = ['detached-closed', 'player-sync', 'app-closing', 'convert-progress'];
contextBridge.exposeInMainWorld('ozzyNative', {
  // com o sandbox ligado o preload não lê arquivos: a versão chega como argumento
  version: (process.argv.find(a => a.startsWith('--ozzy-version=')) || '').slice(15),
  dataGet: n => inv('data-get', n), dataRecovered: () => inv('data-recovered'), dataSet: (n, o) => inv('data-set', n, o), dataDelete: n => inv('data-delete', n), dataList: p => inv('data-list', p),
  openFile: (kind, multi) => inv('open-file', kind, multi), readText: p => inv('read-text', p), readDataURL: p => inv('read-dataurl', p), exists: p => inv('exists', p),
  saveFile: (name, bytes) => inv('save-file', name, bytes), pickFolder: () => inv('pick-folder'),
  streamOpen: (name, folder, sub) => inv('stream-open', name, folder, sub), streamWrite: (id, bytes, pos) => inv('stream-write', id, bytes, pos), streamClose: id => inv('stream-close', id), streamAbort: id => inv('stream-abort', id), streamReset: id => inv('stream-reset', id),
  freeSpace: folder => inv('free-space', folder), keepAwake: (reason, on) => inv('keep-awake', reason, on),
  videoOpen: p => inv('video-open', p), videoRead: (id, pos, len) => inv('video-read', id, pos, len), videoClose: id => inv('video-close', id),
  convertVideo: p => inv('convert-video', p), convertCancel: () => inv('convert-cancel'),
  capturesDir: () => inv('captures-dir'), mediaDir: () => inv('media-dir'), mediaSave: (name, bytes) => inv('media-save', name, bytes), mediaRead: n => inv('media-read', n), mediaList: () => inv('media-list'), mediaDelete: n => inv('media-delete', n),
  pathForFile: f => { try { return webUtils.getPathForFile(f); } catch (e) { return ''; } },
  printPDF: (html, name) => inv('print-pdf', html, name),
  showInFolder: p => inv('show-in-folder', p), openExternal: u => inv('open-external', u), setTitle: t => inv('set-title', t),
  detachPlayer: () => inv('detach-player'),
  onMenu: cb => ipcRenderer.on('menu', (e, c) => cb(c)),
  send: (ch, msg) => { if (['player-sync', 'close-ok', 'close-cancel', 'close-ack'].includes(ch)) ipcRenderer.send(ch, msg); },
  on: (ch, cb) => { if (ON.includes(ch)) ipcRenderer.on(ch, (e, m) => cb(m)); }
});
