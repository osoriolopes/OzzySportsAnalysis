/* Ponte com o sistema. No programa instalado vem do preload (window.ozzyNative).
 * Sem ela (teste no navegador) usa localStorage e diálogos do navegador. */
(function () {
  const N = window.ozzyNative;
  const blobs = new Map(); // caminho falso -> File (modo navegador)

  function pickWeb(accept, multi) {
    return new Promise(res => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept || ''; inp.multiple = !!multi;
      inp.onchange = () => {
        const out = [...inp.files].map(f => { const p = URL.createObjectURL(f); blobs.set(p, f); return { path: p, name: f.name }; });
        res(out);
      };
      inp.click();
      setTimeout(() => { window.addEventListener('focus', function h() { window.removeEventListener('focus', h); setTimeout(() => { if (!inp.files || !inp.files.length) res([]); }, 400); }); }, 0);
    });
  }
  const ACCEPT = { video: 'video/*,.mp4,.webm,.mov,.m4v,.mkv', image: 'image/*', xml: '.xml', json: '.json,.ozzy,.ozzydash', audio: 'audio/*' };

  const web = {
    isDesktop: false,
    async dataGet(name) { const v = localStorage.getItem('ozzy:' + name); if (!v) return null; try { return JSON.parse(v); } catch (e) { throw new Error('ARQUIVO_DANIFICADO: ' + name); } },
    async dataRecovered() { return []; },
    async dataSet(name, obj) { localStorage.setItem('ozzy:' + name, JSON.stringify(obj)); return true; },
    async dataDelete(name) { localStorage.removeItem('ozzy:' + name); return true; },
    async dataList(prefix) { return Object.keys(localStorage).filter(k => k.startsWith('ozzy:' + prefix)).map(k => k.slice(5)); },
    async openFile(kind, multi) { return pickWeb(ACCEPT[kind] || '', multi); },
    async readText(path) { const f = blobs.get(path); return f ? f.text() : (await fetch(path)).text(); },
    async readDataURL(path) { const f = blobs.get(path); if (!f) return ''; return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); },
    fileUrl(path) { return path; },
    async exists(path) { return blobs.has(path) || /^(blob:|data:|https?:)/.test(path); },
    async saveFile(defaultName, data) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = defaultName; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return defaultName;
    },
    async pickFolder() { return 'downloads'; },
    async streamOpen(defaultName) { return { id: 'w' + Date.now(), name: defaultName, chunks: [] }; },
    async streamWrite(h, bytes, pos) { if (pos == null) { h.chunks.push(bytes); return; } for (const c of h.chunks) { if (pos < c.length) { c.set(bytes, pos); return; } pos -= c.length; } }, // posição: regrava dentro de um bloco já entregue
    async streamClose(h, mime) { await web.saveFile(h.name, new Blob(h.chunks, { type: mime || '' })); return h.name; },
    async streamAbort(h) { h.chunks = []; return true; }, async streamReset(h) { h.chunks = []; return true; },
    async freeSpace() { return null; }, async keepAwake() { return false; },
    async openVideo(path) { const f = blobs.get(path) || await (await fetch(path)).blob(); return { size: f.size, read: async (o, l) => new Uint8Array(await f.slice(o, o + l).arrayBuffer()), close() { } }; },
    async convertVideo() { throw new Error('a conversão só existe no programa instalado'); }, async convertCancel() { },
    async mediaDir() { return ''; },
    async mediaSave(name, bytes, mime) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(new Blob([bytes], { type: mime || '' })); }); },
    media(src) { return src || ''; },
    async mediaRead() { return null; }, async mediaList() { return []; }, async mediaDelete() { return true; },
    pathForFile(f) { const p = URL.createObjectURL(f); blobs.set(p, f); return p; },
    async printPDF(html, name) {
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0';
      document.body.appendChild(f); f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
      setTimeout(() => { f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 400);
      return name;
    },
    showInFolder() { }, openExternal(u) { window.open(u, '_blank'); },
    onMenu() { }, send() { }, on() { }, setTitle(t) { document.title = t; },
    async detachPlayer() { return false; },
    capturesDir() { return ''; },
    version: 'web'
  };

  const desk = N ? {
    isDesktop: true,
    dataGet: n => N.dataGet(n), dataRecovered: () => N.dataRecovered(), dataSet: (n, o) => N.dataSet(n, o), dataDelete: n => N.dataDelete(n), dataList: p => N.dataList(p),
    openFile: (kind, multi) => N.openFile(kind, !!multi),
    readText: p => N.readText(p), readDataURL: p => N.readDataURL(p),
    fileUrl(path) { if (/^(blob:|data:|https?:|file:)/.test(path)) return path; return 'file:///' + String(path).replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:'); },
    exists: p => /^(blob:|data:)/.test(p) ? Promise.resolve(true) : N.exists(p),
    async saveFile(defaultName, data) {
      let bytes = data;
      if (data instanceof Blob) bytes = new Uint8Array(await data.arrayBuffer());
      else if (typeof data === 'string') bytes = new TextEncoder().encode(data);
      return N.saveFile(defaultName, bytes);
    },
    pickFolder: () => N.pickFolder(),
    streamOpen: (name, folder, sub) => N.streamOpen(name, folder || '', sub || ''), // sub: pasta criada dentro de folder
    streamWrite: (h, bytes, pos) => N.streamWrite(h, bytes, pos),
    /** bytes livres na pasta escolhida (sem pasta: a das capturas); null se o sistema não informar */
    freeSpace: folder => N.freeSpace(folder || ''), keepAwake: (reason, on) => N.keepAwake(reason, on),
    async openVideo(path) { const { id, size } = await N.videoOpen(path); return { size, read: (o, l) => N.videoRead(id, o, l), close: () => N.videoClose(id) }; },
    convertVideo: p => N.convertVideo(p), convertCancel: () => N.convertCancel(),
    streamClose: (h) => N.streamClose(h), streamAbort: (h) => N.streamAbort(h),
    /** esvazia o arquivo aberto para recomeçar (sem perguntar de novo onde salvar) */
    streamReset: h => N.streamReset(h),
    printPDF: (html, name) => N.printPDF(html, name),
    showInFolder: p => N.showInFolder(p), openExternal: u => N.openExternal(u),
    onMenu: cb => N.onMenu(cb), send: (ch, msg) => N.send(ch, msg), on: (ch, cb) => N.on(ch, cb),
    setTitle: t => N.setTitle(t), detachPlayer: () => N.detachPlayer(),
    capturesDir: () => N.capturesDir(),
    mediaDir: () => N.mediaDir(), mediaSave: (name, bytes) => N.mediaSave(name, bytes),
    mediaRead: n => N.mediaRead(n), mediaList: () => N.mediaList(), mediaDelete: n => N.mediaDelete(n),
    /** "midia/arquivo" (narração, imagem de playlist) -> endereço para tocar/mostrar; data: e outros passam direto */
    media(src) { if (!src) return ''; if (/^midia\/[\w.\-]+$/.test(src) && this.mediaBase) return this.fileUrl(this.mediaBase + '\\' + src.slice(6)); return src; },
    pathForFile: f => N.pathForFile(f),
    version: N.version
  } : null;

  window.Ozzy = window.Ozzy || {};
  window.Ozzy.bridge = desk || web;
})();
