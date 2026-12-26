/* Captura ao vivo: grava a câmera/placa de captura em disco enquanto o analista codifica */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, B = Ozzy.bridge;
  const { h, $, $$, I } = UI;
  const RATE = q => q >= 1080 ? 8e6 : q >= 720 ? 4.5e6 : 2e6; // bits por segundo de cada resolução
  const MIN_FREE = 1e9, STOP_FREE = 3e8; // com menos de 1 GB livre não começa; com menos de 300 MB encerra
  const gb = b => U.fmtNum(b / 1e9, 1) + ' GB', secs = (b, q) => Math.max(0, b - STOP_FREE) * 8 / (RATE(q) + 160000);
  const howLong = s => s >= 5400 ? U.fmtNum(s / 3600, 1) + ' h' : Math.floor(s / 60) + ' min';
  let state = null; // {stream, rec, handle, t0, pausedAcc, chunks, banner, mime}

  async function start() {
    if (!S.project) return UI.toast('Abra ou crie uma partida primeiro');
    if (state) return UI.toast('A captura já está em andamento');
    if (S.project.videos.length) {
      const old = S.project;
      if (!await UI.confirmBox('Captura ao vivo', '"' + old.title + '" já tem vídeo. A captura será feita numa partida nova, com as mesmas equipes, para não desalinhar os lances que já existem.', 'Criar partida e capturar')) return;
      const np = await S.createProject({ title: old.title + ' — captura', homeTeamId: old.homeTeamId, awayTeamId: old.awayTeamId, competition: old.competition, season: old.season, dashboardId: old.dashboardId, sport: old.sport });
      if (!(await S.openProject(np.id))) return;
    }
    if (UI.current() !== 'analise') await UI.go('analise');
    let devices = [];
    try { const tmp = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }).catch(() => navigator.mediaDevices.getUserMedia({ video: true })); tmp.getTracks().forEach(t => t.stop()); devices = await navigator.mediaDevices.enumerateDevices(); }
    catch (e) { return UI.toast('Nenhuma câmera ou placa de captura disponível (' + e.message + ')', 'err'); }
    const vids = devices.filter(d => d.kind === 'videoinput'), auds = devices.filter(d => d.kind === 'audioinput');
    const dir = await B.capturesDir(), free = await Promise.resolve(B.freeSpace(dir)).catch(() => null);
    const r = await UI.modal({ title: 'Captura ao vivo', body:
      '<p class="muted small" style="margin:0">O vídeo é gravado no computador enquanto você codifica. Ao encerrar, ele vira o vídeo desta partida.' + (S.project.instances.length ? ' Os lances já codificados continuam.' : '') + '</p>' +
      '<label class="f"><span>Vídeo</span><select class="input" name="v">' + vids.map(d => '<option value="' + d.deviceId + '">' + U.esc(d.label || 'Câmera') + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Áudio</span><select class="input" name="a"><option value="">Sem áudio</option>' + auds.map(d => '<option value="' + d.deviceId + '">' + U.esc(d.label || 'Microfone') + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Resolução</span><select class="input" name="q"><option value="1080">1080p</option><option value="720" selected>720p</option><option value="480">480p</option></select></label><p class="small muted" style="margin:0" data-free></p>',
      onOpen: b => { const q = $('[name=q]', b), upd = () => { if (free == null) return; const s = secs(free, +q.value), el = $('[data-free]', b); el.textContent = 'Espaço livre no disco: ' + gb(free) + ', cerca de ' + howLong(s) + ' de gravação' + (s < 9000 ? '. Pode não dar para a partida inteira.' : '.'); el.style.color = s < 9000 ? 'var(--danger)' : ''; }; q.addEventListener('change', upd); upd(); },
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Começar a gravar', primary: true, onClick: b => ({ v: $('[name=v]', b).value, a: $('[name=a]', b).value, q: +$('[name=q]', b).value }) }] });
    if (!r) return;
    if (free != null && free < MIN_FREE) return UI.toast('O disco está quase cheio (' + gb(free) + ' livres). Libere espaço antes de gravar.', 'err');
    const H = r.q, W = Math.round(H * 16 / 9);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: r.v ? { exact: r.v } : undefined, width: { ideal: W }, height: { ideal: H } }, audio: r.a ? { deviceId: { exact: r.a } } : false }); }
    catch (e) { return UI.toast('Não foi possível abrir o dispositivo: ' + e.message, 'err'); }
    const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const name = U.slug(S.project.title) + '-' + stamp() + '.' + ext;
    const handle = await UI.attempt('Não foi possível criar o arquivo da gravação', () => B.streamOpen(name, dir));
    if (!handle) { stream.getTracks().forEach(t => t.stop()); return; }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: RATE(H) });
    // "st" é desta gravação: os blocos que chegam depois de pedir o fim (o último pedaço) continuam indo para o arquivo certo
    const st = { stream, rec, handle, t0: performance.now(), chunks: [], writes: [], mime, projectId: S.project.id, failed: null };
    state = st;
    rec.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      if (!B.isDesktop) st.chunks.push(e.data);
      else { const blob = e.data; st.chain = (st.chain || Promise.resolve()).then(() => blob.arrayBuffer()).then(b => B.streamWrite(handle, new Uint8Array(b)))
        .catch(err => { // disco cheio, pendrive retirado…: não adianta continuar achando que está gravando
          if (st.failed) return;
          st.failed = err; stop('A gravação parou: ' + err.message + '. O que foi gravado até aqui foi guardado.');
        }); st.writes.push(st.chain); }
    };
    rec.onerror = ev => { st.failed = ev.error || new Error('erro do gravador'); stop('O gravador parou com erro: ' + st.failed.message); };
    stream.getVideoTracks().forEach(t => t.addEventListener('ended', () => stop('O dispositivo de vídeo foi desconectado. A gravação até aqui foi salva.')));
    rec.start(1000); B.keepAwake('captura', true);
    const t0 = st.t0, clock = () => (performance.now() - t0) / 1000;
    Ozzy.workspace.player.setLive(stream, clock);
    st.banner = h('<div style="position:absolute;top:8px;right:10px;z-index:9;display:flex;gap:8px;align-items:center;background:rgba(16,22,30,.92);border:1px solid #E5484D;border-radius:6px;padding:5px 8px"><span style="color:#E5484D">●</span><b class="num" data-t>00:00</b><span class="small muted">gravando</span><button class="btn sm danger">Encerrar captura</button></div>');
    $('.stage-wrap', $('#v-analise')).appendChild(st.banner);
    st.iv = setInterval(() => { $('[data-t]', st.banner).textContent = U.fmtTime(clock(), { noDec: true }); }, 500);
    $('button', st.banner).onclick = () => stop();
    let warned = false;
    st.disk = setInterval(async () => {
      const f = await Promise.resolve(B.freeSpace(dir)).catch(() => null); if (f == null || state !== st) return;
      if (f < STOP_FREE) stop('A captura foi encerrada porque o espaço no disco acabou. O que foi gravado até aqui foi guardado.');
      else if (!warned && f < MIN_FREE) { warned = true; UI.toast('Pouco espaço no disco: cabem mais ' + howLong(secs(f, H)) + ' de gravação.', 'err'); }
    }, Ozzy.live.checkMs);
    UI.toast('Gravando. Codifique normalmente: os lances usam o tempo da gravação.');
  }
  function stamp() { const d = new Date(); return U.today(d) + '-' + U.pad(d.getHours()) + '-' + U.pad(d.getMinutes()); }
  let stopping = null;
  function stop(reason) { if (!stopping) stopping = doStop(reason).finally(() => { stopping = null; }); return stopping; }
  async function doStop(reason) {
    const st = state; if (!st) return;
    clearInterval(st.iv); clearInterval(st.disk); st.banner.remove();
    if (reason) UI.toast(reason, 'err'); // antes de qualquer espera: quem está codificando precisa saber já
    if (S.project && S.project.id === st.projectId) Ozzy.workspace.panel.stopAll(); // cronômetros fecham no tempo da gravação
    if (st.rec.state !== 'inactive') { const stopped = new Promise(r => st.rec.addEventListener('stop', r, { once: true })); st.rec.stop(); await stopped; }
    st.stream.getTracks().forEach(t => t.stop());
    await Promise.all(st.writes);   // inclui o último bloco, entregue junto com o fim
    state = null;
    let path = null;
    if (B.isDesktop) path = await UI.attempt('A gravação não pôde ser finalizada', () => B.streamClose(st.handle));
    else if (st.chunks.length) { const blob = new Blob(st.chunks, { type: st.mime }); path = URL.createObjectURL(blob); UI.saveFile(st.handle.name, blob); }
    B.keepAwake('captura', false);
    const p = await S.loadProject(st.projectId);
    if (p && path) {
      const apply = pr => { pr.videos = [{ id: U.uid('v'), path, name: 'Captura', offset: 0 }].concat(pr.videos.slice(1)); pr.noVideo = false; };
      if (S.project && S.project.id === p.id) S.mutate('Captura ao vivo', apply); else { apply(p); await S.saveProject(p); }
    }
    if (!path) UI.toast('Nenhum vídeo foi gravado. Os lances codificados continuam na partida.', 'err');
    else UI.toast((reason ? 'Vídeo guardado' : 'Captura encerrada. O vídeo foi salvo') + (B.isDesktop ? ' em ' + path : ''));
    if (S.project) Ozzy.workspace.loadProject();
  }
  // não deixa trocar de partida, excluir ou fechar o programa com a captura ligada sem encerrá-la antes
  S.addGuard(async reason => {
    if (!state) return true;
    const what = { trocar: 'trocar de partida', fechar: 'fechar a partida', excluir: 'excluir a partida', sair: 'fechar o programa' }[reason] || 'continuar';
    const ok = await UI.confirmBox('Captura ao vivo em andamento', 'Para ' + what + ', a captura precisa ser encerrada. O vídeo gravado até agora é salvo nesta partida.', 'Encerrar captura e continuar');
    if (!ok) return false;
    await stop();
    return true;
  });
  Ozzy.live = { start, stop, active: () => !!state, checkMs: 10000 };
})();
