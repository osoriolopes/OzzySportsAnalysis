/* Escolha de vídeos: MP4, MOV e WebM entram direto; AVI (e MKV que o programa não toca) são convertidos para MP4 pelo Windows */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, B = Ozzy.bridge;
  const { h, $ } = UI;
  const RE = /\.(mp4|m4v|mov|webm|mkv|avi)$/i, FORMATS = 'MP4, MOV, WebM, MKV ou AVI';

  /** o player consegue tocar este arquivo? (MKV com H.264 toca; com MPEG-4 antigo, não) */
  function plays(path) {
    return new Promise(res => {
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto';
      const end = ok => { clearTimeout(t); v.onloadeddata = v.onerror = null; v.removeAttribute('src'); v.load(); res(ok); }, t = setTimeout(() => end(false), 10000);
      v.onloadeddata = () => end(v.videoWidth > 0); v.onerror = () => end(false); v.src = B.fileUrl(path);
    });
  }
  /** converte com janela de progresso; null = cancelado */
  async function convert(f) {
    const el = h('<div class="modal-back"><div class="modal"><header><h2>Convertendo o vídeo</h2></header><div class="body"><div class="small" data-l>Preparando "' + U.esc(f.name) + '"…</div><div class="progress"><i></i></div><p class="muted small" style="margin:0">O programa não toca este formato direto, então faz uma cópia em MP4 (o arquivo original não muda). A cópia fica em Vídeos › OzzySportsAnalysis › Convertidos.</p></div><footer><button class="btn">Cancelar</button></footer></div></div>');
    document.body.appendChild(el);
    listener = p => { $('.progress i', el).style.width = Math.round(p * 100) + '%'; $('[data-l]', el).textContent = f.name + ' — ' + Math.round(p * 100) + '%'; };
    $('footer button', el).onclick = () => { $('[data-l]', el).textContent = 'Cancelando…'; B.convertCancel(); };
    B.keepAwake('conversao', true);
    try { return await B.convertVideo(f.path); }
    finally { listener = null; el.remove(); B.keepAwake('conversao', false); }
  }
  let listener = null;
  B.on('convert-progress', p => { if (listener) listener(+p || 0); });

  /** [{path, name}] escolhidos → os que podem ser usados, já convertidos quando preciso */
  async function prepare(files) {
    const out = [];
    for (const f of files) {
      const avi = /\.avi$/i.test(f.name), mkv = /\.mkv$/i.test(f.name);
      if (!avi && !(mkv && !(await plays(f.path)))) { out.push({ path: f.path, name: f.name }); continue; }
      if (!B.isDesktop) { UI.toast('"' + f.name + '" só pode ser aberto no programa instalado, que converte este formato.', 'err'); continue; }
      const path = await UI.attempt('"' + f.name + '" não pôde ser convertido', () => convert(f));
      if (!path) break; // cancelado ou com erro: não insiste nos seguintes
      out.push({ path, name: f.name }); UI.toast('Vídeo convertido para MP4: ' + path);
    }
    return out;
  }
  async function pick(multi) { const f = await B.openFile('video', !!multi); return f.length ? prepare(f) : []; }
  Ozzy.videos = { pick, prepare, plays, RE, FORMATS };
})();
