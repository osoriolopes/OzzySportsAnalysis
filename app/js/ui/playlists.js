/* Playlists e apresentações (Organizer/Sorter): clipes de várias partidas, seções, títulos, imagens,
 * desenhos próprios de cada clipe, narração gravada e modo apresentação em tela cheia. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, B = Ozzy.bridge;
  const { h, $, $$, I } = UI;
  let root, cur = null, selIx = -1, player, layer, tools, transportEl, auto = true, overlay, narr = null, rec = null, recStop = null;

  function save() { S.saveLib(); }
  function pls() { return S.lib.playlists; }
  function newPlaylist(name) { const p = { id: U.uid('pl'), name: name || 'Nova playlist', items: [], created: Date.now() }; pls().unshift(p); save(); return p; }
  function clipItem(c) { return { id: U.uid('it'), type: 'clip', projectId: c.projectId, instanceId: c.instanceId || '', start: c.start, end: c.end, label: c.label, sub: c.sub || '', color: c.color || '#888', drawings: [] }; }

  /** envia clipes para uma playlist (escolhida ou nova) */
  async function addClips(clips, suggested) {
    if (!clips.length) return UI.toast('Nenhum lance para enviar');
    const opts = pls().map(p => '<option value="' + p.id + '">' + U.esc(p.name) + ' (' + p.items.length + ')</option>').join('');
    const r = await UI.modal({ title: 'Enviar ' + clips.length + (clips.length > 1 ? ' lances' : ' lance') + ' para playlist', body:
      '<label class="f"><span>Playlist</span><select class="input" name="p"><option value="__new">+ Nova playlist</option>' + opts + '</select></label><label class="f"><span>Nome da nova playlist</span><input class="input" name="n" value="' + U.esc(suggested || (S.project ? S.project.title : 'Playlist')) + '"></label>' +
      '<label class="f"><span>Seção (opcional, agrupa os clipes)</span><input class="input" name="s" placeholder="Ex.: Pressão alta"></label>',
      onOpen: b => { const sel = $('[name=p]', b); if (cur) sel.value = cur.id; const tog = () => $('[name=n]', b).closest('label').classList.toggle('hidden', sel.value !== '__new'); sel.onchange = tog; tog(); },
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Enviar', primary: true, onClick: b => ({ p: $('[name=p]', b).value, n: $('[name=n]', b).value.trim(), s: $('[name=s]', b).value.trim() }) }] });
    if (!r) return;
    const pl = r.p === '__new' ? newPlaylist(r.n || 'Playlist') : pls().find(p => p.id === r.p);
    if (r.s) pl.items.push({ id: U.uid('it'), type: 'section', title: r.s });
    for (const c of clips) pl.items.push(clipItem(c));
    save(); cur = pl;
    UI.toast(clips.length + ' lance(s) em "' + pl.name + '"');
    if (UI.current() === 'playlists') render();
  }

  /* ---------- tela ---------- */
  function render() {
    if (!root) return;
    if (cur && !pls().includes(cur)) cur = null;
    if (!cur) cur = pls()[0] || null;
    const list = $('.pll', root); list.innerHTML = '';
    for (const p of pls()) {
      const it = h('<div class="listitem' + (p === cur ? ' on' : '') + '">' + I.list.replace('<svg', '<svg style="width:16px;height:16px;flex:none"') + '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + U.esc(p.name) + '</span><span class="small muted">' + p.items.filter(i => i.type !== 'section').length + '</span></div>');
      it.onclick = () => { cur = p; selIx = -1; render(); };
      it.oncontextmenu = e => { e.preventDefault(); plMenu(e, p); };
      list.appendChild(it);
    }
    if (!pls().length) list.innerHTML = '<p class="muted small" style="padding:8px">Nenhuma playlist. Na timeline, na Busca ou na Matrix, use "Enviar para playlist".</p>';
    renderItems();
  }
  function plMenu(e, p) {
    UI.ctxMenu(e.clientX, e.clientY, [
      { label: 'Renomear', icon: 'edit', onClick: async () => { const n = await UI.promptBox('Renomear playlist', 'Nome', p.name); if (n) { p.name = n; save(); render(); } } },
      { label: 'Duplicar', icon: 'copy', onClick: () => { const c = U.deepClone(p); c.id = U.uid('pl'); c.name += ' (cópia)'; c.items.forEach(i => i.id = U.uid('it')); pls().unshift(c); save(); render(); } },
      { label: 'Exportar vídeo', icon: 'film', onClick: () => Ozzy.exporter.exportPlaylist(p) },
      { sep: 1 },
      { label: 'Excluir playlist', icon: 'trash', danger: true, onClick: async () => { if (await UI.confirmBox('Excluir playlist', 'Excluir "' + p.name + '"? Os lances das partidas não são apagados.', 'Excluir', true)) { S.lib.playlists = pls().filter(x => x !== p); save(); render(); } } }
    ]);
  }
  function renderItems() {
    const box = $('.pli-box', root), head = $('.pl-head', root);
    if (!cur) { head.innerHTML = ''; box.innerHTML = '<div class="empty" style="margin:10px">Crie uma playlist ou envie lances para cá.</div>'; return; }
    const total = U.sum(cur.items, i => i.type === 'clip' ? i.end - i.start : i.type === 'title' || i.type === 'image' ? i.dur || 4 : 0);
    head.innerHTML = '<div class="row" style="padding:10px 10px 6px"><b style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">' + U.esc(cur.name) + '</b><span class="small muted num">' + U.fmtTime(total, { noDec: true }) + '</span></div>' +
      '<div class="row wrap" style="padding:0 10px 8px"><button class="btn sm" data-sec>' + I.plus + 'Seção</button><button class="btn sm" data-title>' + I.text + 'Título</button><button class="btn sm" data-img>' + I.image + 'Imagem</button><button class="btn sm" data-vid title="Trecho de um vídeo externo">' + I.film + 'Vídeo</button><button class="btn ghost icon sm" data-menu>' + I.more + '</button></div>';
    $('[data-sec]', head).onclick = async () => { const n = await UI.promptBox('Nova seção', 'Título da seção', ''); if (n) { cur.items.splice(selIx >= 0 ? selIx + 1 : cur.items.length, 0, { id: U.uid('it'), type: 'section', title: n }); save(); renderItems(); } };
    $('[data-title]', head).onclick = () => editTitle(null);
    $('[data-img]', head).onclick = async () => { const f = await B.openFile('image'); if (!f.length) return; const id = U.uid('it'), ext = (f[0].name.match(/\.(png|jpe?g|webp|gif)$/i) || [, 'png'])[1].toLowerCase(); const img = await storeMedia(id + '-imagem.' + ext, await (await fetch(await B.readDataURL(f[0].path))).blob()); cur.items.splice(selIx >= 0 ? selIx + 1 : cur.items.length, 0, { id, type: 'image', img, dur: 5, title: f[0].name.replace(/\.[^.]+$/, '') }); save(); renderItems(); };
    $('[data-vid]', head).onclick = async () => { const pl = cur, f = await Ozzy.videos.pick(); if (!f.length || cur !== pl) return; cur.items.splice(selIx >= 0 ? selIx + 1 : cur.items.length, 0, { id: U.uid('it'), type: 'clip', projectId: '', videoPath: f[0].path, start: 0, end: 10, label: f[0].name, sub: 'Vídeo externo — ajuste início e fim', color: '#64748B', drawings: [] }); save(); renderItems(); };
    $('[data-menu]', head).onclick = e => plMenu(e, cur);
    box.innerHTML = '';
    if (!cur.items.length) box.innerHTML = '<p class="muted small" style="padding:10px">Playlist vazia.</p>';
    cur.items.forEach((it, i) => {
      let el;
      if (it.type === 'section') el = h('<div class="pli section" draggable="true" data-i="' + i + '"><span class="grip">⋮⋮</span><span>' + U.esc(it.title) + '</span><button class="btn ghost icon sm" data-x>' + I.close + '</button></div>');
      else {
        const dur = it.type === 'clip' ? it.end - it.start : it.dur || 4;
        const icon = it.type === 'title' ? 'Título' : it.type === 'image' ? 'Imagem' : '';
        el = h('<div class="pli' + (i === selIx ? ' on' : '') + '" draggable="true" data-i="' + i + '"><span class="grip">⋮⋮</span><i class="swatch" style="background:' + (it.color || '#64748B') + ';height:30px;width:5px"></i><div style="min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (icon ? '<span class="muted">' + icon + ':</span> ' : '') + U.esc(it.label || it.title || '') + '</div><div class="sub">' + (isMissing(it) ? '<span style="color:var(--danger)">Partida excluída — este clipe não tem mais vídeo</span>' : U.esc(it.sub || it.text || '')) + (it.narration ? ' · 🎙 narração' : '') + ((it.drawings || []).length ? ' · ' + it.drawings.length + ' desenho(s)' : '') + '</div></div><span class="num small">' + U.fmtTime(dur, { noDec: true }) + '</span></div>');
      }
      el.onclick = e => { if (e.target.closest('[data-x]')) { cur.items.splice(i, 1); save(); renderItems(); return; } selIx = i; playItem(i, false); renderItems(); };
      el.ondblclick = () => { selIx = i; playItem(i, true); };
      el.oncontextmenu = e => { e.preventDefault(); selIx = i; itemMenu(e, it, i); };
      el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; });
      el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drag-over'); });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drag-over'); const raw = e.dataTransfer.getData('text/plain'); if (raw === '') return; const from = +raw; /* arquivo de fora: não é reordenação */ if (isNaN(from) || from === i) return; const [m] = cur.items.splice(from, 1); cur.items.splice(from < i ? i - 1 : i, 0, m); selIx = cur.items.indexOf(m); save(); renderItems(); });
      box.appendChild(el);
    });
    renderEditor();
  }
  function itemMenu(e, it, i) {
    UI.ctxMenu(e.clientX, e.clientY, [
      { label: 'Reproduzir daqui em diante', icon: 'play', onClick: () => playItem(i, true) },
      it.type === 'title' ? { label: 'Editar título', icon: 'edit', onClick: () => editTitle(it) } : null,
      { label: 'Duplicar', icon: 'copy', onClick: () => { const c = U.deepClone(it); c.id = U.uid('it'); cur.items.splice(i + 1, 0, c); save(); renderItems(); } },
      { label: 'Mover para cima', icon: 'upload', onClick: () => { if (i > 0) { cur.items.splice(i - 1, 0, cur.items.splice(i, 1)[0]); selIx = i - 1; save(); renderItems(); } } },
      { label: 'Mover para baixo', icon: 'download', onClick: () => { if (i < cur.items.length - 1) { cur.items.splice(i + 1, 0, cur.items.splice(i, 1)[0]); selIx = i + 1; save(); renderItems(); } } },
      { sep: 1 },
      { label: 'Remover da playlist', icon: 'trash', danger: true, onClick: () => { cur.items.splice(i, 1); selIx = -1; save(); renderItems(); } }
    ].filter(Boolean));
  }
  async function editTitle(it) {
    const r = await UI.modal({ title: it ? 'Editar título' : 'Cartão de título', body: '<label class="f"><span>Título</span><input class="input" name="t" value="' + U.esc(it ? it.title : '') + '" placeholder="Ex.: Problemas na recomposição"></label><label class="f"><span>Texto de apoio</span><textarea class="input" name="x" rows="3">' + U.esc(it ? it.text || '' : '') + '</textarea></label><label class="f"><span>Duração (s)</span><input class="input" type="number" min="1" name="d" value="' + (it ? it.dur : 4) + '"></label>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Salvar', primary: true, onClick: b => ({ title: $('[name=t]', b).value.trim() || 'Título', text: $('[name=x]', b).value.trim(), dur: +$('[name=d]', b).value || 4 }) }] });
    if (!r) return;
    if (it) Object.assign(it, r); else cur.items.splice(selIx >= 0 ? selIx + 1 : cur.items.length, 0, Object.assign({ id: U.uid('it'), type: 'title', color: '#F2C230' }, r));
    save(); renderItems();
  }
  function renderEditor() {
    const box = $('.pl-ed', root), it = cur && cur.items[selIx];
    if (!it || it.type === 'section') { box.innerHTML = '<p class="muted small" style="padding:10px;margin:0">Clique num item para editar; duplo clique reproduz a partir dele. Arraste para reordenar.</p>'; return; }
    if (it.type !== 'clip') { box.innerHTML = '<div style="padding:10px" class="row"><label class="small muted row">Duração (s) <input class="input num" type="number" min="1" value="' + (it.dur || 4) + '" style="width:70px"></label>' + (it.type === 'title' ? '<button class="btn sm" data-e>Editar texto</button>' : '') + '</div>'; $('input', box).onchange = e => { it.dur = +e.target.value || 4; save(); }; if ($('[data-e]', box)) $('[data-e]', box).onclick = () => editTitle(it); return; }
    box.innerHTML = '<div style="padding:10px;display:flex;flex-direction:column;gap:8px"><label class="f"><span>Legenda do clipe</span><input class="input" name="l" value="' + U.esc(it.label) + '"></label>' +
      '<div class="grid2"><label class="f"><span>Início</span><input class="input num" name="s" value="' + U.fmtTime(it.start) + '"></label><label class="f"><span>Fim</span><input class="input num" name="e" value="' + U.fmtTime(it.end) + '"></label></div>' +
      '<div class="row wrap"><button class="btn sm" data-ss>Início aqui</button><button class="btn sm" data-se>Fim aqui</button><span class="spacer"></span><button class="btn sm" data-draw>' + I.edit + 'Desenhar</button></div>' +
      '<div class="row wrap"><button class="btn sm" data-rec>' + I.mic + (it.narration ? 'Regravar narração' : 'Gravar narração') + '</button>' + (it.narration ? '<button class="btn sm danger" data-rmn>Remover narração</button>' : '') + '</div><p class="muted small" style="margin:0">A narração grava pelo microfone enquanto o clipe toca e entra no vídeo exportado (o som do jogo fica mais baixo).</p></div>';
    const g = n => $('[name=' + n + ']', box);
    g('l').onchange = e => { it.label = e.target.value; save(); renderItems(); };
    // recortar aqui separa o clipe do lance original (ele deixa de acompanhar ajustes feitos na timeline)
    g('s').onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v)) { it.start = Math.min(v, it.end - 0.1); it.trimmed = true; save(); renderItems(); } };
    g('e').onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v)) { it.end = Math.max(v, it.start + 0.1); it.trimmed = true; save(); renderItems(); } };
    $('[data-ss]', box).onclick = () => { it.start = Math.min(player.time(), it.end - 0.1); it.trimmed = true; save(); renderItems(); };
    $('[data-se]', box).onclick = () => { it.end = Math.max(player.time(), it.start + 0.1); it.trimmed = true; save(); renderItems(); };
    $('[data-draw]', box).onclick = () => { const on = !tools.visible(); tools.show(on); if (on) { player.clearRange(); player.seek(it.start); } };
    $('[data-rec]', box).onclick = () => recordNarration(it);
    if ($('[data-rmn]', box)) $('[data-rmn]', box).onclick = () => { const old = it.narration; delete it.narration; save(); renderItems(); dropMedia(old); };
  }

  /* ---------- reprodução ---------- */
  async function sourcesFor(it) {
    if (it.videoPath) return { videos: [{ path: it.videoPath, name: it.label, offset: 0 }], project: null };
    let p = null; try { p = it.projectId ? await S.loadProject(it.projectId) : null; } catch (e) { }
    return { videos: p ? p.videos : [], project: p };
  }
  /** partida do clipe foi excluída? (sem ler o arquivo) */
  function isMissing(it) { return it.type === 'clip' && !it.videoPath && !!it.projectId && !S.lib.projects.some(e => e.id === it.projectId); }
  /** tempos atuais do clipe: acompanha os ajustes feitos no lance, a não ser que o clipe tenha sido recortado na playlist */
  async function resolve(it) {
    if (it.type !== 'clip' || it.videoPath) return { start: it.start, end: it.end };
    if (isMissing(it)) return { missing: true, start: it.start, end: it.end };
    let p = null; try { p = await S.loadProject(it.projectId); } catch (e) { }
    if (!p) return { missing: true, start: it.start, end: it.end };
    const inst = it.instanceId ? p.instances.find(x => x.id === it.instanceId) : null;
    if (inst && !it.trimmed && (inst.start !== it.start || inst.end !== it.end)) { it.start = inst.start; it.end = inst.end; save(); }
    return { project: p, inst, start: it.start, end: it.end, gone: !!it.instanceId && !inst };
  }
  /** apaga um arquivo de mídia se nenhuma playlist o usa mais */
  function dropMedia(ref) { if (/^midia\//.test(ref || '') && !S.mediaRefs().includes(ref)) B.mediaDelete(ref); }
  /** guarda imagem/áudio num arquivo próprio (no navegador de teste, fica embutido) */
  async function storeMedia(name, blob) { return B.mediaSave(name, new Uint8Array(await blob.arrayBuffer()), blob.type); }
  function showOverlay(it, host) {
    hideOverlay();
    overlay = h('<div class="titlecard">' + (it.type === 'image' ? '<img src="' + U.esc(B.media(it.img)) + '" alt="">' : '<h1>' + U.esc(it.title) + '</h1>' + (it.text ? '<p>' + U.esc(it.text).replace(/\n/g, '<br>') + '</p>' : '')) + '</div>');
    host.appendChild(overlay);
  }
  function hideOverlay() { if (overlay) { overlay.remove(); overlay = null; } }
  let timer = null;
  async function playItem(i, go, ctx) {
    ctx = ctx || { player, host: $('.stagebox', root), onIndex: ix => { selIx = ix; $$('.pli', root).forEach(e => e.classList.toggle('on', +e.dataset.i === ix)); renderEditor(); } };
    clearTimeout(timer); stopNarr();
    const items = cur.items;
    while (i < items.length && items[i].type === 'section') i++;
    if (i >= items.length) { hideOverlay(); return; }
    const it = items[i]; ctx.onIndex(i);
    const next = () => { if ((ctx.auto != null ? ctx.auto : auto) && go) playItem(i + 1, true, ctx); };
    if (it.type === 'title' || it.type === 'image') {
      ctx.player.pause(); showOverlay(it, ctx.host);
      if (go) timer = setTimeout(() => { hideOverlay(); next(); }, (it.dur || 4) * 1000);
      return;
    }
    hideOverlay();
    const rs = await resolve(it);
    if (rs.gone) UI.toast('Clipe ' + (i + 1) + ': o lance foi excluído da partida; tocando o trecho guardado na playlist.');
    if (rs.missing) { UI.toast('Clipe ' + (i + 1) + ': a partida foi excluída. Pulando.', 'err'); if (go) return playItem(i + 1, true, ctx); return; }
    const src = await sourcesFor(it);
    ctx.layerRef.item = it; ctx.layerRef.project = src.project;
    await ctx.player.setSources(src.videos, { noVideo: !src.videos.length });
    const start = () => {
      ctx.player.playRange(rs.start, rs.end, { autoplay: !!go, onEnd: () => { stopNarr(); next(); } });
      if (go && it.narration) startNarr(it, ctx.player);
    };
    const m = ctx.player.master;
    if (m && m.readyState < 1) m.addEventListener('loadedmetadata', start, { once: true }); else start();
  }
  function startNarr(it, pl) { stopNarr(); narr = new Audio(B.media(it.narration)); narr.play().catch(() => { }); pl.volume(0.3); narr.onended = () => pl.volume(1); }
  function stopNarr() { if (narr) { narr.pause(); narr = null; } if (player) player.volume(1); }
  async function recordNarration(it) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return UI.toast('Microfone indisponível: ' + e.message, 'err'); }
    const mr = new MediaRecorder(stream), chunks = [];
    mr.ondataavailable = e => chunks.push(e.data);
    let saved; const savedP = new Promise(r => saved = r);
    mr.onstop = async () => { // a narração vai para um arquivo próprio (não pesa a biblioteca)
      stream.getTracks().forEach(t => t.stop());
      try {
        const blob = new Blob(chunks, { type: mr.mimeType }), ext = /ogg/.test(mr.mimeType) ? 'ogg' : /mp4/.test(mr.mimeType) ? 'm4a' : 'webm';
        const old = it.narration;
        it.narration = await storeMedia(it.id + '-narracao-' + Date.now() + '.' + ext, blob);
        dropMedia(old);
        save(); renderItems(); UI.toast('Narração gravada');
      } catch (e) { UI.toast('Não foi possível guardar a narração: ' + e.message, 'err'); }
      saved();
    };
    const src = await sourcesFor(it); await player.setSources(src.videos);
    player.volume(0.3);
    mr.start(); rec = mr;
    const stopper = h('<div class="toast" style="pointer-events:auto;display:flex;gap:10px;align-items:center"><span style="color:#E5484D">●</span> Gravando narração… <button class="btn sm">Parar</button></div>');
    $('#toasts').appendChild(stopper);
    const stop = () => { if (mr.state !== 'inactive') mr.stop(); else { stream.getTracks().forEach(t => t.stop()); saved(); } stopper.remove(); player.volume(1); rec = null; recStop = null; return savedP; };
    recStop = stop;
    $('button', stopper).onclick = () => { player.pause(); stop(); };
    player.playRange(it.start, it.end, { onEnd: stop });
  }

  /* ---------- modo apresentação ---------- */
  function present() {
    if (!cur || !cur.items.length) return UI.toast('Escolha uma playlist com itens');
    const el = h('<div class="present"><div class="stagebox"></div><div class="cap"><div style="flex:1;min-width:0"><p class="pnote hidden"></p><b></b><div class="small" data-sub style="opacity:.8"></div></div><span class="num small" data-n></span><button class="btn sm" data-note title="Mostrar a nota de cada lance">' + I.text + 'Nota</button><button class="btn sm" data-draw>' + I.edit + 'Desenhar</button><button class="btn sm" data-x>Sair (Esc)</button></div></div>');
    document.body.appendChild(el);
    if (el.requestFullscreen) el.requestFullscreen().catch(() => { });
    const pp = new Ozzy.Player($('.stagebox', el), { drawings: () => lay.visibleList() });
    const ref = {};
    const lay = new Ozzy.draw.Layer(pp, { list: () => (ref.item && ref.item.drawings || []).concat(ref.project ? ref.project.drawings || [] : []), cals: () => ref.project ? ref.project.fieldCal || [] : [], owns: () => false });
    lay.temporary = true;
    const tl2 = Ozzy.draw.toolbar(lay, $('.stagebox', el));
    let ix = 0, noteOn = !!S.lib.settings.presentNote;
    /** nota do lance deste item, se a opção estiver ligada */
    const showNote = async () => { const it = cur.items[ix], i = ix, box = $('.pnote', el); $('[data-note]', el).setAttribute('aria-pressed', noteOn); const r = noteOn && it && it.instanceId ? await resolve(it) : null; if (i !== ix) return; const t = noteOn && r && r.inst && r.inst.note || ''; box.textContent = t; box.classList.toggle('hidden', !t); };
    $('[data-note]', el).onclick = e => { e.currentTarget.blur(); noteOn = S.lib.settings.presentNote = !noteOn; save(); showNote(); };
    const ctx = { player: pp, host: $('.stagebox', el), layerRef: ref, auto: true, onIndex: i => { ix = i; const it = cur.items[i]; $('.cap b', el).textContent = it.label || it.title || ''; $('[data-sub]', el).textContent = it.sub || ''; $('[data-n]', el).textContent = (i + 1) + ' / ' + cur.items.length; showNote(); } };
    const close = () => { document.removeEventListener('keydown', key, true); pp.destroy(); stopNarr(); clearTimeout(timer); hideOverlay(); el.remove(); if (document.fullscreenElement) document.exitFullscreen(); };
    const key = e => {
      // com uma janela aberta (texto do desenho…) ou digitando num campo, as teclas são deles
      if (document.querySelector('.modal-back') || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) return;
      if (lay.tool && lay.keydown(e)) { e.preventDefault(); return; }
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === ' ') { e.preventDefault(); pp.toggle(); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); playItem(ix + 1, true, ctx); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); let j = ix - 1; while (j > 0 && cur.items[j].type === 'section') j--; playItem(Math.max(0, j), true, ctx); }
      e.stopPropagation();
    };
    document.addEventListener('keydown', key, true);
    $('[data-x]', el).onclick = close;
    $('[data-draw]', el).onclick = () => tl2.show(!tl2.visible());
    playItem(selIx >= 0 ? selIx : 0, true, ctx);
  }

  UI.registerView('playlists', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="pl-l"><div class="col"><div class="row" style="padding:12px 10px 8px"><h2 style="flex:1">Playlists</h2><button class="btn sm" data-new>' + I.plus + 'Nova</button></div><div class="pll" style="padding:0 6px"></div></div>' +
        '<div class="pl-player"><div class="stagebox"></div><div class="tp"></div></div>' +
        '<div class="col" style="display:flex;flex-direction:column"><div class="pl-head"></div><div class="pli-box pl-items" style="flex:1;overflow:auto"></div><div class="pl-ed" style="border-top:1px solid var(--line)"></div></div></div>';
      player = new Ozzy.Player($('.stagebox', el), { drawings: () => layer.visibleList() });
      const ref = {};
      layer = new Ozzy.draw.Layer(player, {
        list: () => (ref.item && ref.item.drawings || []).concat(ref.project ? ref.project.drawings || [] : []),
        onAdd: d => { if (ref.item) { ref.item.drawings = ref.item.drawings || []; ref.item.drawings.push(d); save(); } },
        onUpdate: () => save(),
        cals: () => ref.project ? ref.project.fieldCal || [] : [], owns: d => !!(ref.item && (ref.item.drawings || []).some(x => x.id === d.id)),
        onDelete: d => { if (ref.item) { ref.item.drawings = (ref.item.drawings || []).filter(x => x.id !== d.id); save(); } else UI.toast('Este desenho pertence à partida; apague-o na tela Análise'); }
      });
      tools = Ozzy.draw.toolbar(layer, $('.stagebox', el));
      transportEl = Ozzy.player.transport(player, {});
      $('.tp', el).appendChild(transportEl);
      transportEl.extra.innerHTML = '<button class="btn ghost icon" data-prev title="Item anterior">' + I.prev + '</button><button class="btn ghost icon" data-next title="Próximo item">' + I.next + '</button><label class="chk small"><input type="checkbox" checked data-auto> Seguir</label><button class="btn sm" data-all>' + I.play + 'Tudo</button><button class="btn sm" data-present>' + I.full + 'Apresentar</button><button class="btn sm primary" data-export>' + I.film + 'Exportar</button>';
      const ctx = () => ({ player, host: $('.stagebox', el), layerRef: ref, onIndex: ix => { selIx = ix; $$('.pli', el).forEach(e => e.classList.toggle('on', +e.dataset.i === ix)); renderEditor(); } });
      Ozzy.playlists._ctx = ctx;
      const origPlay = playItem;
      playItem = (i, go, c) => origPlay(i, go, c || ctx());
      $('[data-prev]', transportEl).onclick = () => playItem(Math.max(0, selIx - 1), true);
      $('[data-next]', transportEl).onclick = () => playItem(selIx + 1, true);
      $('[data-auto]', transportEl).onchange = e => { auto = e.target.checked; };
      $('[data-all]', transportEl).onclick = () => playItem(0, true);
      $('[data-present]', transportEl).onclick = () => present();
      $('[data-export]', transportEl).onclick = () => cur && Ozzy.exporter.exportPlaylist(cur);
      $('[data-new]', el).onclick = async () => { const n = await UI.promptBox('Nova playlist', 'Nome', 'Nova playlist'); if (n) { cur = newPlaylist(n); render(); } };
      document.addEventListener('keydown', e => {
        if (UI.current() !== 'playlists' || document.querySelector('.modal-back,.present') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (tools.visible() && layer.keydown(e)) { e.preventDefault(); return; }
        if (e.key === ' ') { e.preventDefault(); player.toggle(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); player.step(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); player.step(1); }
      });
    },
    show() { render(); },
    hide() { if (recStop) { recStop(); UI.toast('Gravação da narração encerrada ao sair da tela'); } if (player) player.pause(); stopNarr(); clearTimeout(timer); }
  });
  S.addGuard(async () => { if (recStop) await recStop(); return true; }); // fechar o programa encerra o microfone e guarda a narração
  Ozzy.playlists = { resolve, isMissing, addClips, present: () => present(), newPlaylist, render, sourcesFor };
})();
