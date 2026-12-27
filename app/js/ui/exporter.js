/* Exportação: vídeo (clipes, playlists, partida) com desenhos, títulos e narração; dados (CSV, Excel, XML);
 * importação XML; imagens; relatórios PDF da partida e do jogador. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, M = Ozzy.model, IO = Ozzy.io, B = Ozzy.bridge;
  const { h, $, $$, I } = UI;
  const QUAL = { alta: [1920, 1080, 8e6], media: [1280, 720, 4.5e6], baixa: [854, 480, 2e6] };

  function pickMime() {
    const c = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
    return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || 'video/webm';
  }

  /** nomes das câmeras disponíveis nos lances (até 4) */
  async function camerasOf(list) {
    let names = [];
    for (const it of list) {
      if (it.videoPath || it.type === 'title' || it.type === 'image' || it.type === 'section') continue;
      const p = it.projectId ? await S.loadProject(it.projectId) : S.project;
      if (p) p.videos.forEach((v, i) => { if (!names[i]) names[i] = v.name || (i ? 'Ângulo ' + (i + 1) : 'Principal'); });
    }
    return names;
  }
  /** há nota em algum destes lances? */
  async function anyNote(list) { for (const it of list) if (it.instanceId) { const r = await Ozzy.playlists.resolve(it); if (r.inst && r.inst.note) return true; } return false; }
  async function optionsDialog(title, count, canSeparate, cams, camDefault, notes) {
    const s = S.lib.settings;
    return UI.modal({ title, body:
      '<p class="muted small" style="margin:0">' + count + ' item(ns). Vídeos MP4 são exportados no modo rápido, em bem menos tempo que a duração deles. Outros formatos (WebM, MKV) são gravados em tempo real. Deixe a janela aberta até terminar.</p>' +
      (cams && cams.length > 1 ? '<label class="f"><span>Câmera</span><select class="input" name="cam">' + cams.map((n, i) => '<option value="' + i + '"' + (i === (camDefault || 0) ? ' selected' : '') + '>' + U.esc(n) + '</option>').join('') + '</select></label><p class="muted small" style="margin:-6px 0 0">Os desenhos feitos em outra câmera não entram neste vídeo (cada desenho pertence à câmera em que foi feito).</p>' : '') +
      (canSeparate ? '<label class="f"><span>Arquivos</span><select class="input" name="mode"><option value="one">Um único vídeo com tudo</option><option value="sep">Um arquivo por clipe</option><option value="pastas">Um arquivo por clipe, em pastas por tipo de lance</option></select></label>' : '') +
      '<label class="f"><span>Qualidade</span><select class="input" name="q"><option value="alta">Alta — 1080p</option><option value="media">Média — 720p</option><option value="baixa">Leve — 480p</option></select></label>' +
      '<label class="chk"><input type="checkbox" name="audio"' + (s.exportAudio ? ' checked' : '') + '> Incluir o áudio do jogo e a narração</label><label class="chk"><input type="checkbox" name="draw" checked> Incluir os desenhos</label><label class="chk"><input type="checkbox" name="cap" checked> Mostrar a legenda de cada clipe</label>' +
      (notes ? '<label class="chk"><input type="checkbox" name="note"' + (s.exportNote ? ' checked' : '') + '> Mostrar a nota de cada lance</label>' : ''),
      onOpen: b => { $('[name=q]', b).value = s.exportQuality || 'alta'; },
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Exportar', primary: true, onClick: b => ({ cam: $('[name=cam]', b) ? +$('[name=cam]', b).value : 0, mode: canSeparate ? $('[name=mode]', b).value : 'one', q: $('[name=q]', b).value, audio: $('[name=audio]', b).checked, draw: $('[name=draw]', b).checked, cap: $('[name=cap]', b).checked, note: notes ? $('[name=note]', b).checked : undefined }) }] });
  }

  /** item de render: {type:'clip', videos, start, end, drawings, label, narration} | {type:'title'|'image', ...} */
  async function toRenderItems(list, cam) {
    cam = cam || 0;
    const out = []; let skipped = 0;
    for (const it of list) {
      if (it.type === 'section') continue;
      if (it.type === 'title' || it.type === 'image') { out.push(it); continue; }
      let videos = [], drawings = (it.drawings || []).slice(), t0 = it.start, t1 = it.end, inst = null;
      if (it.videoPath) videos = [{ path: it.videoPath, offset: 0 }];
      else {
        if (it.instanceId && Ozzy.playlists && Ozzy.playlists.resolve) { const rs = await Ozzy.playlists.resolve(it); if (rs.missing) { skipped++; continue; } t0 = rs.start; t1 = rs.end; inst = rs.inst; }
        let p = null; try { p = it.projectId ? await S.loadProject(it.projectId) : S.project; } catch (e) { }
        if (p) { videos = p.videos; drawings = drawings.concat(p.drawings || []).map(d => { const i = d.untilRef && p.instances.find(x => x.id === d.untilRef); return i ? Object.assign({}, d, { until: i.end }) : d; }); }
      }
      if (!videos.length) { skipped++; continue; }
      const k = videos[cam] ? cam : 0, off = k ? videos[k].offset || 0 : 0; // tempo no ângulo = tempo principal + diferença
      drawings = drawings.filter(d => (d.angle || 0) === k).map(d => Object.assign({}, d, { t: d.t + off }, d.until != null ? { until: d.until + off } : {}));
      out.push({ type: 'clip', path: videos[k].path, start: t0 + off, end: t1 + off, drawings, label: it.label || '', sub: it.sub || '', note: inst ? inst.note || '' : '', code: inst ? inst.code : it.code || '', narration: it.narration || null });
    }
    if (skipped) UI.toast(skipped + (skipped > 1 ? ' clipes foram pulados' : ' clipe foi pulado') + ': a partida foi excluída ou não tem vídeo.', 'err');
    return out;
  }

  async function exportClips(clips, name) {
    const list = clips.map(c => Object.assign({ type: 'clip' }, c));
    const wp = Ozzy.workspace && Ozzy.workspace.player;
    const opts = await optionsDialog('Exportar vídeo', clips.length, clips.length > 1, await camerasOf(list), wp ? wp.active : 0, await anyNote(list)); if (!opts) return;
    const items = await toRenderItems(list, opts.cam);
    if (!items.length) return UI.toast('Esses lances não têm vídeo para exportar', 'err');
    run(items, opts, name || 'lances');
  }
  async function exportPlaylist(pl) {
    const opts = await optionsDialog('Exportar playlist "' + pl.name + '"', pl.items.filter(i => i.type !== 'section').length, true, await camerasOf(pl.items), 0, await anyNote(pl.items)); if (!opts) return;
    const items = await toRenderItems(pl.items, opts.cam);
    if (!items.length) return UI.toast('A playlist não tem clipes com vídeo', 'err');
    run(items, opts, pl.name);
  }
  async function run(items, opts, name) {
    S.lib.settings.exportQuality = opts.q; S.lib.settings.exportAudio = opts.audio; if (opts.note != null) S.lib.settings.exportNote = opts.note; S.saveLib();
    let folder = ''; const apart = opts.mode === 'sep' || opts.mode === 'pastas';
    if (apart && B.isDesktop) { folder = await B.pickFolder(); if (!folder) return; }
    if (folder) { const free = await Promise.resolve(B.freeSpace(folder)).catch(() => null), need = exportSize(items, opts); if (free != null && free < need * 1.1) return UI.toast('Falta espaço no disco: a exportação precisa de cerca de ' + U.fmtNum(need / 1e9, 1) + ' GB e há ' + U.fmtNum(free / 1e9, 1) + ' GB livres.', 'err'); }
    const prog = progressBox('Exportando vídeo');
    B.keepAwake('exportacao', true); // o PC não dorme no meio
    try {
      const ext = pickMime().includes('mp4') ? 'mp4' : 'webm';
      if (apart) {
        let n = 0; const dirs = new Map(); // tipo de lance → quantos arquivos já foram para a pasta dele
        for (const it of items) {
          if (prog.cancelled) break;
          const dir = opts.mode === 'pastas' ? it.code || 'Outros' : '', k = (dirs.get(dir) || 0) + 1; dirs.set(dir, k);
          n++; await render([it], opts, U.pad(k) + '-' + U.slug(it.label || it.title || 'clipe') + '.' + ext, folder, prog, n, items.length, dir);
        }
        UI.toast(prog.cancelled ? 'Exportação cancelada. O arquivo incompleto foi apagado.' : n + ' arquivos salvos' + (folder ? ' em ' + folder + (opts.mode === 'pastas' ? ' (' + dirs.size + (dirs.size > 1 ? ' pastas)' : ' pasta)') : '') : ''));
      } else {
        const out = await render(items, opts, U.slug(name) + '.' + ext, '', prog, 1, 1);
        if (prog.cancelled) UI.toast('Exportação cancelada. O arquivo incompleto foi apagado.'); else if (out) UI.toast('Vídeo salvo: ' + out);
      }
    } catch (e) { console.error(e); UI.toast('A exportação falhou: ' + e.message + '. O arquivo incompleto foi apagado.', 'err'); }
    B.keepAwake('exportacao', false);
    prog.close();
  }
  function progressBox(title) {
    const el = h('<div class="modal-back"><div class="modal"><header><h2>' + U.esc(title) + '</h2></header><div class="body"><div class="small" data-l>Preparando…</div><div class="progress"><i></i></div><canvas style="width:100%;background:#000;border-radius:4px;max-height:280px;object-fit:contain"></canvas></div><footer><button class="btn">Cancelar</button></footer></div></div>');
    document.body.appendChild(el);
    const o = { el, cancelled: false, preview: $('canvas', el), set(p, l) { $('.progress i', el).style.width = Math.round(p * 100) + '%'; if (l) $('[data-l]', el).textContent = l; }, close() { el.remove(); } };
    $('footer button', el).onclick = () => { o.cancelled = true; $('[data-l]', el).textContent = 'Cancelando…'; };
    return o;
  }
  function waitEv(el, ev, ms) { return new Promise(res => { let t; const f = () => { clearTimeout(t); el.removeEventListener(ev, f); res(true); }; el.addEventListener(ev, f); t = setTimeout(() => { el.removeEventListener(ev, f); res(false); }, ms || 15000); }); }

  const exportSize = (items, opts) => U.sum(items, it => it.type === 'clip' ? it.end - it.start : it.dur || 4) * ((QUAL[opts.q] || QUAL.alta)[2] + 160000) / 8;
  const left = s => s >= 90 ? 'cerca de ' + Math.round(s / 60) + ' min' : Math.max(1, Math.round(s)) + ' s';

  /** nota do lance no canto de baixo, à esquerda, terminando em bottom */
  function paintNote(ctx, note, W, H, bottom) {
    const fs = H / 32, x = H / 26 * 0.8, pad = fs * 0.7; ctx.save(); ctx.font = fs + 'px Segoe UI, sans-serif';
    const lines = U.wrapText(note, W * 0.55, s => ctx.measureText(s).width, 4), w = Math.max(0, ...lines.map(l => ctx.measureText(l).width)), hh = lines.length * fs * 1.35 + pad;
    if (lines.length) { ctx.fillStyle = 'rgba(16,22,30,.82)'; ctx.fillRect(x, bottom - hh, w + pad * 2, hh); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; lines.forEach((l, i) => ctx.fillText(l, x + pad, bottom - hh + pad / 2 + fs * 1.35 * (i + 0.5))); }
    ctx.restore();
  }
  /** exporta os itens num arquivo: modo rápido quando os vídeos permitem; senão, em tempo real. sub: pasta criada dentro de folder */
  async function render(items, opts, fileName, folder, prog, partN, partTot, sub) {
    const [W, H, bitrate] = QUAL[opts.q] || QUAL.alta;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const pv = prog.preview; pv.width = 480; pv.height = 270; const pctx = pv.getContext('2d');
    const nameOf = it => (partTot > 1 ? 'Arquivo ' + partN + ' de ' + partTot + ' — ' : '') + (it.label || it.title || 'Item');
    const video = document.createElement('video'); video.muted = !opts.audio; /* sem áudio: nada toca nas caixas durante a exportação */ video.preload = 'auto'; video.playsInline = true; video.crossOrigin = 'anonymous';
    let shownT = null; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(function cb(now, m) { shownT = m.mediaTime; video.requestVideoFrameCallback(cb); });
    const drawFrame = (it, t, video) => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (video && video.videoWidth) { const k = Math.min(W / video.videoWidth, H / video.videoHeight), w = video.videoWidth * k, hh = video.videoHeight * k, x = (W - w) / 2, y = (H - hh) / 2;
        ctx.drawImage(video, x, y, w, hh);
        const ft = video.timestamp != null ? video.timestamp / 1e6 : shownT != null && Math.abs(shownT - t) < 0.1 ? shownT : t; // tempo do quadro que aparece, para o desenho ficar colado no jogador
        if (opts.draw) { ctx.save(); ctx.translate(x, y); for (const d of it.drawings) if (Ozzy.draw.isVisible(d, t)) Ozzy.draw.render(ctx, d, w, hh, video, { t: ft, fine: true }); ctx.restore(); } }
      if (opts.cap && it.label) {
        ctx.save(); const fs = H / 26; ctx.font = '600 ' + fs + 'px Bahnschrift, Segoe UI, sans-serif'; const tw = ctx.measureText(it.label).width;
        ctx.fillStyle = 'rgba(16,22,30,.82)'; ctx.fillRect(fs * 0.8, H - fs * 2.6, tw + fs * 1.4, fs * 1.7); ctx.fillStyle = '#F2C230'; ctx.fillRect(fs * 0.8, H - fs * 2.6, fs * 0.22, fs * 1.7);
        ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(it.label, fs * 1.45, H - fs * 1.75); ctx.restore();
      }
      if (opts.note && it.note) paintNote(ctx, it.note, W, H, H - H / 26 * (opts.cap && it.label ? 2.9 : 0.9));
    };
    const drawCard = it => {
      ctx.fillStyle = '#10161E'; ctx.fillRect(0, 0, W, H);
      if (it.type === 'image') { const im = it._img; if (im && im.naturalWidth) { const k = Math.min(W / im.naturalWidth, H / im.naturalHeight); ctx.drawImage(im, (W - im.naturalWidth * k) / 2, (H - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); } return; }
      ctx.fillStyle = '#F2C230'; ctx.fillRect(W * 0.1, H * 0.42, W * 0.05, H * 0.008);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = '700 ' + H / 12 + 'px Bahnschrift, Segoe UI, sans-serif'; ctx.fillText(it.title || '', W * 0.1, H * 0.38, W * 0.8);
      ctx.fillStyle = '#B9C4CE'; ctx.font = H / 28 + 'px Segoe UI, sans-serif';
      String(it.text || '').split('\n').forEach((l, i) => ctx.fillText(l, W * 0.1, H * 0.52 + i * H / 20, W * 0.8));
    };
    // imagens (cartões, imagens nos desenhos, fotos de jogadores) carregadas e decodificadas antes de gravar
    const loadImg = src => new Promise(res => { if (!src) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => (im.decode ? im.decode().catch(() => { }) : Promise.resolve()).then(() => res(im)); im.onerror = () => res(null); im.src = src; });
    for (const it of items) {
      if (it.type === 'image') it._img = await loadImg(B.media(it.img));
      if (it.drawings) await Ozzy.draw.preload(it.drawings);
    }
    const fast = await Ozzy.fastExport.prepare(items, opts, W, H, bitrate);
    Ozzy.exporter.lastMode = fast ? 'rapido' : 'tempo real';
    const container = pickMime().includes('mp4') ? 'mp4' : 'webm';
    let handle = await B.streamOpen(fast ? fileName.replace(/\.webm$/i, '.mp4') : fileName, folder, sub);
    if (!handle) { if (fast) fast.close(); return null; }
    if (fast) {
      const t0 = performance.now(); let shown = 0;
      try {
        const ok = await Ozzy.fastExport.run(fast, {
          canvas, state: prog, write: (b, pos) => B.streamWrite(handle, b, pos),
          paint: (it, t, f) => { if (it.type === 'clip') drawFrame(it, t, f); else drawCard(it); },
          onProgress: (p, it) => { const el = (performance.now() - t0) / 1000; prog.set(p, nameOf(it) + (el > 3 && p < 1 ? ' · faltam ' + left(el / p * (1 - p)) : '')); if (el - shown > 0.1) { shown = el; pctx.drawImage(canvas, 0, 0, pv.width, pv.height); } }
        });
        if (ok) return await B.streamClose(handle, 'video/mp4');
        await B.streamAbort(handle); return null; // cancelado
      } catch (e) {
        if (e.gravacao || prog.cancelled) { await B.streamAbort(handle); if (prog.cancelled) return null; throw e; }
        console.warn('Modo rápido falhou, recomeçando em tempo real: ' + e.message); Ozzy.exporter.lastMode = 'tempo real'; prog.set(0, 'Recomeçando em tempo real…');
        if (container === 'mp4') await B.streamReset(handle); else { await B.streamAbort(handle); handle = await B.streamOpen(fileName, folder, sub); if (!handle) return null; }
      } finally { fast.close(); }
    }
    const ac = new AudioContext(); const dest = ac.createMediaStreamDestination();
    let vsrc = null;
    const stream = canvas.captureStream(30);
    if (opts.audio) { vsrc = ac.createMediaElementSource(video); vsrc.connect(dest); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
    const mime = pickMime();
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 160000 });
    const writes = [];
    let chain = Promise.resolve(); // escreve os blocos na ordem em que chegam
    rec.ondataavailable = e => { if (e.data && e.data.size) { const blob = e.data; chain = chain.then(() => blob.arrayBuffer()).then(buf => B.streamWrite(handle, new Uint8Array(buf))); writes.push(chain); } };
    let frameFn = () => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); };
    const loop = setInterval(() => { frameFn(); pctx.drawImage(canvas, 0, 0, pv.width, pv.height); }, 1000 / 30);
    const total = U.sum(items, it => it.type === 'clip' ? it.end - it.start : it.dur || 4) || 1;
    let done = 0;
    rec.start(1000); rec.pause();
    let failed = null;
    try {
      for (const it of items) {
        if (prog.cancelled) break;
        prog.set(done / total, nameOf(it));
        if (it.type !== 'clip') {
          frameFn = () => drawCard(it); drawCard(it);
          rec.resume(); await new Promise(r => setTimeout(r, (it.dur || 4) * 1000)); rec.pause();
          done += it.dur || 4; continue;
        }
        const url = B.fileUrl(it.path);
        if (video.src !== url) { video.src = url; if (!await waitEv(video, 'loadedmetadata')) throw new Error('não foi possível abrir ' + it.path); }
        if (Math.abs(video.currentTime - it.start) > 0.005 || video.seeking) { const sk = waitEv(video, 'seeked', 10000); video.currentTime = it.start; if (!await sk) throw new Error('o vídeo não chegou ao ponto ' + U.fmtTime(it.start) + ' de ' + it.path.split(/[\\/]/).pop()); }
        let narr = null, gain = null;
        if (opts.audio && it.narration) {
          narr = new Audio(); narr.crossOrigin = 'anonymous'; narr.src = B.media(it.narration); const ns = ac.createMediaElementSource(narr); ns.connect(dest);
          gain = ac.createGain(); gain.gain.value = 0.3; vsrc.disconnect(); vsrc.connect(gain); gain.connect(dest);
        }
        frameFn = () => drawFrame(it, video.currentTime, video);
        frameFn();
        const held = new Set();
        rec.resume(); await video.play(); if (narr) narr.play().catch(() => { });
        // um único laço: cada desenho com "congelar" segura a imagem pelo tempo dele (todos, não só o primeiro)
        await new Promise(res => {
          let holdUntil = 0;
          const chk = setInterval(() => {
            if (prog.cancelled) { clearInterval(chk); res(); return; }
            if (holdUntil) {
              if (performance.now() < holdUntil) return;
              holdUntil = 0; video.play().catch(() => { }); if (narr) narr.play().catch(() => { });
              return;
            }
            const t = video.currentTime;
            prog.set((done + Math.max(0, t - it.start)) / total);
            if (t >= it.end || video.ended) { clearInterval(chk); res(); return; }
            const d = opts.draw && it.drawings.find(x => x.pause > 0 && !held.has(x.id) && t >= x.t && t - x.t < 0.5);
            if (d) { held.add(d.id); video.pause(); if (narr) narr.pause(); holdUntil = performance.now() + d.pause * 1000; }
          }, 40);
        });
        video.pause(); rec.pause();
        if (narr) { narr.pause(); gain.disconnect(); vsrc.disconnect(); vsrc.connect(dest); }
        done += it.end - it.start;
      }
    } catch (e) { failed = e; }
    finally {
      clearInterval(loop);
      try { if (rec.state !== 'inactive') { rec.resume(); const stopped = waitEv(rec, 'stop', 5000); rec.stop(); await stopped; } } catch (e) { failed = failed || e; }
      await Promise.all(writes.map(w => w.catch(e => { failed = failed || e; })));
      video.removeAttribute('src'); video.load(); ac.close().catch(() => { });
    }
    if (failed || prog.cancelled) { await B.streamAbort(handle); if (failed) throw failed; return null; } // não deixa arquivo pela metade
    return B.streamClose(handle, mime);
  }

  /* ---------- dados ---------- */
  function instRows(p, insts) {
    const A0 = Ozzy.sports.area(S.sport(p), S.rules(p));
    const rows = [['Partida', 'Esporte', 'Timeline', 'Código', 'Início (s)', 'Fim (s)', 'Duração (s)', 'Início', 'Minuto', 'Período', 'Equipe', 'Jogador', 'Nº', 'Receptor', 'Labels', 'Nota', 'X (m)', 'Y (m)', 'X2 (m)', 'Y2 (m)', 'xG', 'Avaliação', 'Favorito']];
    for (const i of insts.slice().sort((a, b) => a.start - b.start)) {
      const pl = S.player(i.player), per = O.periodOf(O.moment(i), p.periods), tl = p.timelines.find(t => t.id === i.timeline);
      rows.push([p.title, Ozzy.sports.get(S.sport(p)).name, tl ? tl.name : '', i.code, i.start, i.end, i.end - i.start, U.fmtTime(i.start), S.clockLabel(O.moment(i), p), per ? per.name : '', i.team === 'home' ? S.teamName('home', p) : i.team === 'away' ? S.teamName('away', p) : '',
        pl ? pl.name : '', pl ? pl.number : '', S.playerLabel(i.player2), (i.labels || []).map(l => (l.group ? l.group + ': ' : '') + l.text).join(' | '), i.note || '',
        i.loc ? i.loc.x * A0.L : null, i.loc ? i.loc.y * A0.W : null, i.loc && i.loc.x2 != null ? i.loc.x2 * A0.L : null, i.loc && i.loc.y2 != null ? i.loc.y2 * A0.W : null, S.xg(i, p), i.rate === 'bom' ? 'Bom' : i.rate === 'ruim' ? 'Ruim' : '', i.fav ? 'Sim' : '']);
    }
    return rows;
  }
  async function dataDialog() {
    const p = S.project;
    const r = await UI.modal({ title: 'Exportar dados', body: '<div style="display:flex;flex-direction:column;gap:8px">' +
      [['xlsx', 'Planilha Excel (.xlsx)', 'Lances, totais por código, por jogador, por período e indicadores, em abas'], ['csv', 'CSV (Excel, Power BI, Python)', 'Um lance por linha, separado por ponto e vírgula'], ['xml', 'XML compatível com Sportscode/LongoMatch', 'Linhas, instâncias, tempos, labels e cores'], ['ozzy', 'Projeto OzzySportsAnalysis (.ozzy)', 'Para abrir em outro computador (o vídeo não vai junto)']]
        .map(([v, t, d]) => '<label class="card chk" style="padding:10px;align-items:flex-start"><input type="radio" name="k" value="' + v + '"' + (v === 'xlsx' ? ' checked' : '') + '><span><b>' + t + '</b><br><span class="small muted">' + d + '</span></span></label>').join('') +
      '<label class="chk small"><input type="checkbox" name="all"> Todas as timelines (não só a atual)</label></div>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Exportar', primary: true, onClick: b => ({ k: $('[name=k]:checked', b).value, all: $('[name=all]', b).checked }) }] });
    if (!r) return;
    const insts = r.all ? p.instances : S.activeInstances(p), base = U.slug(p.title);
    if (r.k === 'csv') UI.saveFile(base + '.csv', IO.toCSV(instRows(p, insts)));
    else if (r.k === 'xml') UI.saveFile(base + '.xml', IO.toSportscodeXML(p, { instances: insts, playerLabel: id => S.playerLabel(id), homeName: S.teamName('home'), awayName: S.teamName('away') }));
    else if (r.k === 'ozzy') Ozzy.home.exportProject(p.id);
    else exportXLSX(insts);
  }
  function exportXLSX(insts) {
    const p = S.project; insts = insts || S.activeInstances(p);
    const codes = [...new Set(insts.map(i => i.code))];
    const byCode = [['Código', 'Total', S.teamName('home'), S.teamName('away'), 'Duração total (s)']].concat(codes.map(c => { const a = insts.filter(i => i.code === c); return [c, a.length, a.filter(i => i.team === 'home').length, a.filter(i => i.team === 'away').length, U.sum(a, i => i.end - i.start)]; }));
    const players = [...new Set(insts.map(i => i.player).filter(Boolean))];
    const byPlayer = [['Jogador', 'Nº', 'Equipe', 'Total'].concat(codes)].concat(players.map(id => { const pl = S.player(id), a = insts.filter(i => i.player === id); return [pl ? pl.name : '', pl ? pl.number : '', pl ? (S.team(pl.teamId) || {}).name : '', a.length].concat(codes.map(c => a.filter(i => i.code === c).length)); }));
    const byPer = [['Código'].concat(p.periods.map(x => x.name))].concat(codes.map(c => [c].concat(p.periods.map((x, k) => insts.filter(i => i.code === c && O.periodIndex(O.moment(i), p.periods) === k).length))));
    const ctx = S.ctx(), A = Ozzy.analysis;
    const inds = [['Indicador', 'Fórmula', 'Total', S.teamName('home'), S.teamName('away')]].concat(A.indicators().map(ind => { try { return [ind.name, ind.formula].concat([insts, insts.filter(i => i.team === 'home'), insts.filter(i => i.team === 'away')].map(a => F().evalFormula(ind.formula, a, ctx))); } catch (e) { return [ind.name, ind.formula, 'erro']; } }));
    const bytes = IO.toXLSX([{ name: 'Lances', rows: instRows(p, insts) }, { name: 'Por código', rows: byCode }, { name: 'Por jogador', rows: byPlayer }, { name: 'Por período', rows: byPer }, { name: 'Indicadores', rows: inds }]);
    UI.saveFile(U.slug(p.title) + '.xlsx', new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
  const F = () => Ozzy.formula;
  function clipsCSV(clips, name) {
    const rows = [['Lance', 'Detalhes', 'Início (s)', 'Fim (s)', 'Início']].concat(clips.map(c => [c.label, c.sub || '', c.start, c.end, U.fmtTime(c.start)]));
    UI.saveFile(U.slug(name || 'lances') + '.csv', IO.toCSV(rows));
  }
  async function importXML() {
    const p = S.project; if (!p) return;
    const f = await B.openFile('xml'); if (!f.length) return;
    let res;
    try {
      const text = await B.readText(f[0].path);
      const all = [p.homeTeamId, p.awayTeamId].map(id => S.team(id)).filter(Boolean).flatMap(t => t.players);
      const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      res = IO.fromSportscodeXML(text, { homeName: S.teamName('home'), awayName: S.teamName('away'), resolvePlayer: t => {
        const m = String(t).match(/^\s*(\d+)\s*[-·.:]?\s*(.*)$/), num = m ? m[1] : '', nm = norm(m ? m[2] : t);
        const hit = all.find(x => nm && norm(x.name) === nm) || all.find(x => num && x.number === num && (!nm || norm(x.name).includes(nm.split(' ')[0])));
        return hit ? hit.id : '';
      } });
    } catch (e) { return UI.toast('Não foi possível ler o XML: ' + e.message, 'err'); }
    if (!res.instances.length) return UI.toast('O arquivo não tem instâncias (<instance>) reconhecíveis', 'err');
    const ok = await UI.modal({ title: 'Importar XML', body: '<p style="margin:0">Encontrados <b>' + res.instances.length + '</b> lances em <b>' + res.rows.length + '</b> linhas.</p><label class="chk"><input type="checkbox" name="tl" checked> Colocar numa nova timeline chamada "Importado"</label><label class="chk"><input type="checkbox" name="sc"> Somar os gols importados ao placar (deixe desmarcado se o placar já está certo)</label>', buttons: [{ label: 'Cancelar', value: null }, { label: 'Importar', primary: true, onClick: b => ({ score: $('[name=sc]', b).checked, newTl: $('[name=tl]', b).checked, _: $('input', b).checked }) }] });
    if (!ok) return;
    S.mutate('Importar XML', pr => {
      let tl = pr.activeTimeline;
      if (ok.newTl) { const t = { id: U.uid('tl'), name: 'Importado' }; pr.timelines.push(t); tl = t.id; pr.activeTimeline = tl; }
      for (const r of res.rows) M.ensureRow(pr, r.code, r.color || undefined);
      const keep = [pr.homeScore, pr.awayScore];
      for (const i of res.instances) {
        i.timeline = tl;
        if (!ok.score && (S.isGoal(i) || S.points(i, pr) > 0 || S.sport(pr) === 'volei')) i.noScore = true; // o placar já está certo: estes lances nunca mexem nele
        pr.instances.push(i);
      }
      if (!ok.score) { pr.homeScore = keep[0]; pr.awayScore = keep[1]; }
    });
    UI.toast(res.instances.length + ' lances importados');
  }
  function svgToPng(svg, name, bg) {
    if (!svg) return;
    const clone = svg.cloneNode(true), vb = svg.viewBox.baseVal, w = 1600, hgt = Math.round(w * vb.height / vb.width);
    clone.setAttribute('width', w); clone.setAttribute('height', hgt); clone.setAttribute('color', '#E6ECF1');
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = hgt; const x = c.getContext('2d'); x.fillStyle = bg || '#10161E'; x.fillRect(0, 0, w, hgt); x.drawImage(img, 0, 0, w, hgt); c.toBlob(b => UI.saveFile(name, b), 'image/png'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  }

  /* ---------- relatórios PDF ---------- */
  const CSS = 'body{font:12px/1.45 "Segoe UI",sans-serif;color:#16202A;margin:0}h1{font:700 24px Bahnschrift,sans-serif;margin:0}h2{font:600 15px Bahnschrift,sans-serif;margin:18px 0 8px;border-bottom:2px solid #F2C230;padding-bottom:3px}' +
    '.page{padding:24px 30px}.hdr{display:flex;align-items:center;gap:16px;border-bottom:1px solid #ccd;padding-bottom:12px}.sc{font:700 30px Bahnschrift;display:flex;gap:10px;align-items:center}.kit{width:10px;height:28px;border-radius:2px;display:inline-block}' +
    '.muted{color:#5B6676}.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:12px}.kpi{border:1px solid #D3DAE1;border-radius:6px;padding:8px}.kpi b{display:block;font:700 18px Bahnschrift}' +
    'table{width:100%;border-collapse:collapse}th{font:600 11px Bahnschrift;text-align:left;color:#566473;border-bottom:1px solid #BCC6D0;padding:4px}td{padding:3px 4px;border-bottom:1px solid #E4E9EE}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}' +
    '.duel{display:grid;grid-template-columns:1fr 150px 1fr;gap:4px 8px;align-items:center}.duel .lab{text-align:center;color:#566473}.duel .bh,.duel .ba{height:12px;border-radius:2px}.duel .row{display:flex;align-items:center;gap:6px}.duel .v{font:600 12px Bahnschrift}' +
    '.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}svg{max-width:100%;height:auto}.foot{margin-top:24px;font-size:10px;color:#8A97A4;border-top:1px solid #E4E9EE;padding-top:6px}.note{border-left:3px solid #F2C230;padding:2px 8px;margin:4px 0}@page{size:A4;margin:10mm}';
  /** groups: finalizações agrupadas (S.shots); posição girada pelo lado de ataque quando definido */
  function shotMap(groups, filterTeam) {
    const F2 = Ozzy.field, c = F2.cur(), D = F2.dims(c.sport, c.rules);
    let inner = F2.arrowDef + F2.court(c.sport, c.rules);
    for (const g of groups) {
      const loc = g.rep && g.rep.loc ? S.loc(g.rep, null, filterTeam ? 'right' : 'auto') : null;
      if (!loc || (filterTeam && g.team !== filterTeam)) continue;
      const v = g.xg || 0.05, col = g.team === 'away' ? S.teamColor('away') : S.teamColor('home');
      inner += '<circle cx="' + loc.x * 1050 + '" cy="' + loc.y * D.H + '" r="' + (9 + 30 * v) + '" fill="' + col + '" fill-opacity=".75" stroke="' + (g.goal ? '#F2C230' : '#fff') + '" stroke-width="' + (g.goal ? 5 : 2) + '"/>';
    }
    return F2.svgWrap(inner, '', D.H);
  }
  function actionMap(insts) {
    const F2 = Ozzy.field, p = S.project, cc = F2.cur(p), D = F2.dims(cc.sport, cc.rules), Hh = D.H;
    let inner = F2.arrowDef + F2.court(cc.sport, cc.rules);
    for (const i0 of insts) {
      if (!i0.loc) continue; const c = M.rowColor(p, i0.code, S.dash), L = S.loc(i0);
      if (L.x2 != null) inner += '<line x1="' + L.x * 1050 + '" y1="' + L.y * Hh + '" x2="' + L.x2 * 1050 + '" y2="' + L.y2 * Hh + '" stroke="' + c + '" stroke-width="5" marker-end="url(#ah)"/>';
      inner += '<circle cx="' + L.x * 1050 + '" cy="' + L.y * Hh + '" r="12" fill="' + c + '" stroke="#10161E" stroke-width="3"/>';
    }
    return F2.svgWrap(inner, '', Hh);
  }
  async function matchPDF() {
    const p = S.project; if (!p) return UI.toast('Abra uma partida primeiro');
    const players = [...new Set(S.activeInstances(p).map(i => i.player).filter(Boolean))];
    const r = await UI.modal({ title: 'Relatório PDF', body: '<label class="f"><span>Tipo</span><select class="input"><option value="">Relatório da partida</option>' + players.map(id => '<option value="' + id + '">Jogador: ' + U.esc(S.playerLabel(id)) + '</option>').join('') + '</select></label>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Gerar PDF', primary: true, onClick: b => ({ id: $('select', b).value }) }] });
    if (!r) return;
    const html = r.id ? playerHTML(r.id) : matchHTML();
    const out = await UI.printPDF(html, U.slug(p.title + (r.id ? '-' + S.playerLabel(r.id) : '')) + '.pdf');
    if (out) UI.toast('Relatório gerado' + (B.isDesktop ? ': ' + out : ''));
  }
  function header(p, sub) {
    const ht = S.team(p.homeTeamId), at = S.team(p.awayTeamId);
    return '<div class="hdr"><div style="flex:1"><h1>' + U.esc(sub || p.title) + '</h1><div class="muted">' + U.esc([p.competition, p.season, p.date ? new Date(p.date + 'T12:00').toLocaleDateString('pt-BR') : '', p.venue].filter(Boolean).join(' · ')) + '</div></div>' +
      '<div class="sc"><i class="kit" style="background:' + (ht ? ht.color : '#2FBF71') + '"></i>' + U.esc(ht ? ht.name : 'Casa') + ' ' + p.homeScore + ' × ' + p.awayScore + ' ' + U.esc(at ? at.name : 'Visitante') + '<i class="kit" style="background:' + (at ? at.color : '#3B82F6') + '"></i></div></div>' + (S.setsText(p) ? '<div class="muted" style="text-align:right;margin-top:4px">Sets: ' + U.esc(S.setsText(p)) + '</div>' : '');
  }
  function matchHTML() {
    const p = S.project, ins = S.activeInstances(p), A = Ozzy.analysis, set = S.lib.settings, ctx = S.ctx();
    const pc = S.possessionCodes(), shots = S.shots(ins), pos = O.possession(ins, pc.home, pc.away), sk = Ozzy.sportStats.kpis(p, ins);
    const xgH = U.sum(shots.filter(g => g.team === 'home'), g => g.xg), xgA = U.sum(shots.filter(g => g.team === 'away'), g => g.xg);
    const players = U.groupBy(ins.filter(i => i.player), i => i.player), codes = [...new Set(ins.filter(i => i.player).map(i => i.code))].slice(0, 9);
    const notes = ins.filter(i => i.note).sort((a, b) => a.start - b.start);
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>' + CSS + '</style></head><body><div class="page">' + header(p) +
      (sk ? '<div class="kpis"><div class="kpi"><b>' + ins.length + '</b>lances codificados</div>' + sk.slice(0, 4).map(([v, l]) => '<div class="kpi"><b>' + U.esc(v) + '</b>' + U.esc(l) + '</div>').join('') + '</div>'
        : '<div class="kpis"><div class="kpi"><b>' + ins.length + '</b>lances codificados</div><div class="kpi"><b>' + shots.filter(i => i.team === 'home').length + ' × ' + shots.filter(i => i.team === 'away').length + '</b>finalizações</div><div class="kpi"><b>' + U.fmtNum(xgH, 2) + ' × ' + U.fmtNum(xgA, 2) + '</b>xG estimado</div><div class="kpi"><b>' + (pos.home + pos.away ? pos.homePct + '% × ' + pos.awayPct + '%' : '–') + '</b>posse</div><div class="kpi"><b>' + p.periods.length + '</b>períodos</div></div>') +
      '<div class="two"><div><h2>Ações por equipe</h2>' + A.duelRows(ins) + '</div><div>' + (shots.length || !sk ? '<h2>Finalizações (tamanho = xG)</h2>' + shotMap(shots) : '<h2>Onde as ações aconteceram</h2>' + actionMap(ins)) + '</div></div>' +
      Ozzy.sportStats.reportSection(p, ins) +
      '<h2>Indicadores</h2><table><tr><th>Indicador</th><th class="n">Total</th><th class="n">' + U.esc(S.teamName('home')) + '</th><th class="n">' + U.esc(S.teamName('away')) + '</th></tr>' + A.indicators().map(ind => { let v; try { v = [ins, ins.filter(i => i.team === 'home'), ins.filter(i => i.team === 'away')].map(a => A.fmtVal(F().evalFormula(ind.formula, a, ctx), ind.fmt)); } catch (e) { v = ['–', '–', '–']; } return '<tr><td>' + U.esc(ind.name) + '</td>' + v.map(x => '<td class="n">' + x + '</td>').join('') + '</tr>'; }).join('') + '</table>' +
      '<h2>Por período</h2>' + A.periodTable() +
      '<h2>Jogadores</h2><table><tr><th>Jogador</th><th class="n">Total</th>' + codes.map(c => '<th class="n">' + U.esc(c) + '</th>').join('') + '</tr>' + [...players].sort((a, b) => b[1].length - a[1].length).map(([id, a]) => '<tr><td>' + U.esc(S.playerLabel(id)) + '</td><td class="n"><b>' + a.length + '</b></td>' + codes.map(c => '<td class="n">' + (a.filter(i => i.code === c).length || '') + '</td>').join('') + '</tr>').join('') + '</table>' +
      (notes.length ? '<h2>Observações</h2>' + notes.map(i => '<div class="note"><b>' + S.clockLabel(O.moment(i), p) + ' ' + U.esc(i.code) + '</b>' + (i.player ? ' — ' + U.esc(S.playerLabel(i.player)) : '') + ': ' + U.esc(i.note) + '</div>').join('') : '') +
      '<div class="foot">Gerado pelo OzzySportsAnalysis em ' + new Date().toLocaleString('pt-BR') + '. Números calculados a partir da codificação do analista.</div></div></body></html>';
  }
  function playerHTML(id) {
    const p = S.project, pl = S.player(id), all = S.activeInstances(p), ins = all.filter(i => i.player === id), recv = all.filter(i => i.player2 === id);
    const by = U.groupBy(ins, i => i.code);
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>' + CSS + '</style></head><body><div class="page">' + header(p, (pl && pl.number ? pl.number + ' · ' : '') + (pl ? pl.name : 'Jogador')) +
      '<div class="kpis"><div class="kpi"><b>' + ins.length + '</b>ações</div><div class="kpi"><b>' + recv.length + '</b>vezes como receptor</div><div class="kpi"><b>' + (S.sport(p) === 'basquete' || S.sport(p) === 'volei' ? U.esc(String(ins.filter(i => S.points(i, p) > 0 || Ozzy.sports.rallyPoint(i, {}) === i.team).length)) + '</b>' + (S.sport(p) === 'volei' ? 'pontos diretos' : 'cestas') : U.fmtNum(U.sum(S.shots(ins), g => g.xg), 2) + '</b>xG estimado') + '</div><div class="kpi"><b>' + ins.filter(i => (i.labels || []).some(l => S.lib.settings.okLabels.includes(l.text))).length + ' / ' + ins.filter(i => (i.labels || []).some(l => S.lib.settings.badLabels.includes(l.text))).length + '</b>certas / erradas</div><div class="kpi"><b>' + U.esc(pl ? pl.pos || '–' : '–') + '</b>posição</div></div>' +
      '<div class="two"><div><h2>Ações</h2><table><tr><th>Código</th><th class="n">Qtd</th><th>Labels mais comuns</th></tr>' + [...by].sort((a, b) => b[1].length - a[1].length).map(([c, a]) => { const lc = O.countBy(a, i => (i.labels || []).map(l => l.text)); return '<tr><td>' + U.esc(c) + '</td><td class="n">' + a.length + '</td><td class="muted">' + Object.entries(lc).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => U.esc(k) + ' (' + v + ')').join(', ') + '</td></tr>'; }).join('') + '</table></div><div><h2>Onde agiu</h2>' + actionMap(ins) + '</div></div>' +
      '<h2>Lances</h2><table><tr><th>Min.</th><th>Código</th><th>Labels</th><th>Nota</th></tr>' + ins.sort((a, b) => a.start - b.start).map(i => '<tr><td>' + S.clockLabel(O.moment(i), p) + '</td><td>' + U.esc(i.code) + (i.player2 ? ' → ' + U.esc(S.playerLabel(i.player2)) : '') + '</td><td>' + U.esc((i.labels || []).map(l => l.text).join(', ')) + '</td><td>' + U.esc(i.note || '') + '</td></tr>').join('') + '</table>' +
      '<div class="foot">Gerado pelo OzzySportsAnalysis em ' + new Date().toLocaleString('pt-BR') + '.</div></div></body></html>';
  }

  Ozzy.exporter = { exportClips, exportPlaylist, dataDialog, exportXLSX, clipsCSV, importXML, svgToPng, instRows, pickMime, toRenderItems, render };
  Ozzy.reports = { CSS, matchPDF, matchHTML, playerHTML };
})();
