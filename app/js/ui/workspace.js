/* Tela "Análise": placar, vídeo com desenhos, painel de codificação, inspetor/lista de lances e timeline */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, M = Ozzy.model, O = Ozzy.ops, B = Ozzy.bridge, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  let root, player, tl, panel, layer, drawTools, transportEl, sideTab = 'code', queue = null, listFilter = '';
  const listRates = [], picked = new Set(); let pickedOf = '', lastPick = null; // filtro por avaliação e lances marcados na lista

  const W = {
    get player() { return player; },
    get panel() { return panel; },
    get timeline() { return tl; },
    get layer() { return layer; }
  };

  function build(el) {
    root = el;
    el.innerHTML = '<div class="ws">' +
      '<div class="bug"><div class="title"><b data-title></b><span data-sub></span></div>' +
      '<div class="score"><div class="tn home" data-hn></div><button class="g" data-hs title="Editar placar"></button><div class="clock" title="Relógio de jogo (defina os tempos em Tempos)"><b data-clock>0\'</b><small data-per></small><small data-fouls class="fouls"></small></div><button class="g" data-as title="Editar placar"></button><div class="tn away" data-an></div></div>' +
      '<div class="tools"><button class="btn ghost icon" data-undo title="Desfazer (Ctrl+Z)">' + I.undo + '</button><button class="btn ghost icon" data-redo title="Refazer (Ctrl+Y)">' + I.redo + '</button>' +
      '<button class="btn sm" data-draw title="Desenhar sobre o vídeo (Ctrl+D)">' + I.edit + 'Desenhar</button><button class="btn sm" data-angles title="Vídeos e ângulos">' + I.camera + 'Vídeos</button>' +
      '<button class="btn sm" data-periods title="Início de cada período, para o relógio de jogo">' + I.clock + '<span data-perlbl>Tempos</span></button><button class="btn sm hidden" data-rot title="Formação inicial e saque de cada set">' + I.sync + 'Rodízios</button><button class="btn ghost icon" data-more title="Mais">' + I.more + '</button></div></div>' +
      '<div class="stage-wrap"><div class="pl" style="position:absolute;inset:0"></div><div class="qbar hidden" style="position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:7;background:rgba(16,22,30,.92);border:1px solid var(--line2);border-radius:6px;padding:4px 6px;display:flex;align-items:center;gap:6px"></div><div class="vmsg hidden" style="position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;background:rgba(6,9,12,.85);text-align:center;padding:20px"></div></div>' +
      '<div class="transport-host transport" style="grid-column:1;grid-row:3"></div><div class="vsplit" title="Arraste para redimensionar"></div>' +
      '<div class="side"><div class="side-tabs" role="tablist"><button data-tab="code" role="tab">Codificar</button><button data-tab="insp" role="tab">Lance</button><button data-tab="list" role="tab">Lista</button></div><div class="side-body"><div class="tab-code"></div><div class="tab-insp hidden"></div><div class="tab-list hidden"></div></div></div>' +
      '<div class="hsplit" title="Arraste para redimensionar"></div><div class="tlwrap"></div></div>';
    player = new Ozzy.Player($('.pl', el), { drawings: () => layer ? layer.visibleList() : [] });
    layer = new Ozzy.draw.Layer(player, {
      list: () => S.project ? S.project.drawings : [],
      onAdd: d => S.mutate('Desenho', p => p.drawings.push(d)),
      onBeforeEdit: () => S.checkpoint('Editar desenho'),
      onUpdate: () => S.touch('Editar desenho'),
      cals: () => S.project ? S.project.fieldCal || [] : [], canCalibrate: true,
      untilFor: t => { // lance que contém o momento do desenho (o selecionado, se contiver; senão o que termina por último)
        const sel = S.selected(); if (sel && t >= sel.start && t <= sel.end) return sel;
        const ins = S.activeInstances().filter(i => t >= i.start && t <= i.end);
        return ins.length ? ins.reduce((a, b) => b.end > a.end ? b : a) : null;
      },
      refEnd: id => { const i = S.instance(id); return i ? i.end : null; },
      onDelete: d => S.mutate('Apagar desenho', p => { p.drawings = p.drawings.filter(x => x.id !== d.id); })
    });
    drawTools = Ozzy.draw.toolbar(layer, $('.stage-wrap', el));
    transportEl = Ozzy.player.transport(player, { skipLong: () => S.lib.settings.skipLong, clock: t => S.project ? S.clockLabel(t, S.project) : '' });
    $('.transport-host', el).replaceWith(transportEl); transportEl.style.gridColumn = '1'; transportEl.style.gridRow = '3';
    transportEl.extra.innerHTML = '<button class="btn ghost icon" data-snap title="Salvar imagem do quadro (com desenhos)">' + I.camera + '</button><button class="btn ghost icon" data-layout title="Ângulos lado a lado">' + I.layout + '</button><select data-angle title="Ângulo"></select><button class="btn ghost icon" data-detach title="Abrir o vídeo em outra janela (segundo monitor)">' + I.detach + '</button><button class="btn ghost icon" data-full title="Tela cheia (F11)">' + I.full + '</button>';
    tl = new Ozzy.Timeline($('.tlwrap', el), player);
    panel = new Ozzy.CodingPanel($('.tab-code', el), player, tl);

    // eventos
    player.on('time', t => { updClock(t); if (sideTab === 'insp') updInspTime(); });
    player.on('error', e => showVideoError(e));
    player.on('fps', ({ index, fps }) => { const v = S.project && S.project.videos[index]; if (v && v.fpsAuto !== fps) { v.fpsAuto = fps; if (player.sources[index]) player.sources[index].fpsAuto = fps; S.scheduleSave(); } fpsHint(); });
    player.on('sources', fpsHint); player.on('angle', fpsHint);
    player.on('meta', () => { const p = S.project; if (p && player.duration() && !p.noVideo && Math.abs((p.duration || 0) - player.duration()) > 1) { p.duration = player.duration(); S.scheduleSave(); } marks(); });
    $('[data-undo]', el).onclick = () => undo(); $('[data-redo]', el).onclick = () => redo();
    $('[data-draw]', el).onclick = () => toggleDraw();
    $('[data-angles]', el).onclick = () => anglesDialog();
    $('[data-periods]', el).onclick = () => periodsDialog();
    $('[data-rot]', el).onclick = () => rotationsDialog();
    $('[data-more]', el).onclick = e => moreMenu(e);
    $('[data-hs]', el).onclick = () => editScore(); $('[data-as]', el).onclick = () => editScore();
    $('[data-snap]', transportEl).onclick = () => snapshot();
    $('[data-layout]', transportEl).onclick = () => { player.setLayout(player.layout === 'grid' ? 'single' : 'grid'); $('[data-layout]', transportEl).setAttribute('aria-pressed', player.layout === 'grid'); };
    $('[data-angle]', transportEl).onchange = e => player.setAngle(+e.target.value);
    $('[data-detach]', transportEl).onclick = () => detach();
    $('[data-full]', transportEl).onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else $('.stage-wrap', el).requestFullscreen(); };
    player.on('sources', () => {
      const sel = $('[data-angle]', transportEl);
      sel.innerHTML = player.sources.map((s, i) => '<option value="' + i + '">' + U.esc(s.name || 'Ângulo ' + (i + 1)) + '</option>').join('');
      sel.classList.toggle('hidden', player.sources.length < 2); $('[data-layout]', transportEl).classList.toggle('hidden', player.sources.length < 2);
      $('[data-detach]', transportEl).classList.toggle('hidden', !B.isDesktop || !player.hasVideo());
    });
    $$('.side-tabs button', el).forEach(b => b.onclick = () => setTab(b.dataset.tab));
    splitters();
    S.on('change', () => { if (UI.current() === 'analise') { header(); if (sideTab === 'insp') renderInsp(); if (sideTab === 'list') renderList(); marks(); layer.draw(); } });
    S.on('change', d => { if (!d || d.label !== 'undo' || !S.project || !player || player.isLive()) return; // desfazer/refazer uma troca de vídeo
      if (vidSig(S.project.videos) !== vidSig(player.sources)) loadProject({ keepTime: true }); else player.sources = S.project.videos.slice(0, 4); });
    S.on('select', () => { if (sideTab === 'insp') renderInsp(); if (sideTab === 'list') markList(); });
    S.on('project', p => { queue = null; renderQueue(); if (p) loadProject(); });
    player.on('state', saveClock); player.on('clockclick', adjustClock);
    S.addGuard(() => { saveClock(); return true; }); // antes de trocar de partida ou fechar
    let lastSig = '', beats = 0;
    setInterval(() => { if (!detached || !player) return; const vis = layer.visibleList(); const sig = vis.map(d => d.id + ':' + d.pts.join(';') + d.color + d.width + (d.text || '') + (d.until || '') + '/' + (d.rev || 0) + (d.mov || '') + !!d.meas + !!d.behind + (d.trk ? JSON.stringify(d.trk).length : '')).join('|'); const msg = { t: player.time() };
      if (sig !== lastSig || ++beats % 10 === 0) { lastSig = sig; msg.drawings = vis.map(d => d.tool === 'tag' && !d.text ? Object.assign({}, d, { text: S.playerLabel(d.player) || 'Jogador' }) : d); } // desenhos quando mudam e 1 vez por segundo (a outra janela pode ainda estar abrindo quando o primeiro sai)
      Object.assign(msg, { playing: player.playing(), rate: player.rate(), src: player.sources[player.active] ? B.fileUrl(player.sources[player.active].path) : '', offset: player.active ? (player.sources[player.active].offset || 0) : 0 }); B.send('player-sync', msg); }, 100);
  }

  function splitters() {
    const ws = $('.ws', root);
    const drag = (sel, fn) => $(sel, root).addEventListener('pointerdown', e => {
      e.preventDefault(); const el = e.currentTarget; el.setPointerCapture(e.pointerId);
      const mv = ev => fn(ev); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); S.lib.settings.layout = { side: ws.style.getPropertyValue('--side'), tl: ws.style.getPropertyValue('--tl') }; S.saveLib(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
    drag('.vsplit', ev => { const r = ws.getBoundingClientRect(); ws.style.setProperty('--side', U.clamp(r.right - ev.clientX, 300, r.width * 0.6) + 'px'); });
    drag('.hsplit', ev => { const r = ws.getBoundingClientRect(); ws.style.setProperty('--tl', U.clamp(r.bottom - ev.clientY, 110, r.height * 0.7) + 'px'); });
    const l = S.lib.settings.layout; if (l) { if (l.side) ws.style.setProperty('--side', l.side); if (l.tl) ws.style.setProperty('--tl', l.tl); }
  }

  const vidSig = l => JSON.stringify((l || []).slice(0, 4).map(v => [v.path, v.offset || 0]));
  async function loadProject(opts) {
    const p = S.project; if (!p || !player) return;
    $('.vmsg', root).classList.add('hidden');
    if (Ozzy.live && Ozzy.live.active()) return;
    await player.setSources(p.videos, { key: p.id, keepTime: !!(opts && opts.keepTime), force: !!(opts && opts.force), start: p.videos.length ? null : p.clockPos || 0, noVideo: !p.videos.length, duration: p.duration, noVideoMsg: p.noVideo ? 'Partida sem vídeo: os lances usam este cronômetro. Espaço inicia e pausa. Depois, em Vídeos, escolha o arquivo e sincronize.' : 'Esta partida ainda não tem vídeo.' });
    if (!p.videos.length && !p.noVideo) {
      const box = player.noVideoEl.querySelector('[data-acts]');
      box.innerHTML = '<button class="btn primary">' + I.film + 'Escolher vídeo</button><button class="btn">' + I.live + 'Captura ao vivo</button>';
      box.children[0].onclick = () => addVideo(true); box.children[1].onclick = () => Ozzy.live.start();
    } else player.noVideoEl.querySelector('[data-acts]').innerHTML = '';
    header(); panel.render(); tl.refresh(); setTab(sideTab); marks();
  }
  /** partida sem vídeo: guarda onde o cronômetro parou (continua dali ao reabrir) */
  function saveClock() {
    const p = S.project; if (!p || p.videos.length || !player || !player.virtual) return;
    const t = Math.round(player.time() * 10) / 10;
    if (p.clockPos !== t) { p.clockPos = t; S.scheduleSave(); }
  }
  async function adjustClock() {
    const v = await UI.promptBox('Ajustar cronômetro', 'Tempo (mm:ss)', U.fmtTime(player.time(), { noDec: true }), 'Ajustar');
    if (v == null) return; const t = U.parseTime(v); if (isNaN(t)) return UI.toast('Use o formato mm:ss', 'err');
    player.seek(t); saveClock();
  }
  function header() {
    const p = S.project; if (!p || !root) return;
    $('[data-title]', root).textContent = p.title;
    $('[data-sub]', root).textContent = [p.competition, p.season, p.date ? new Date(p.date + 'T12:00').toLocaleDateString('pt-BR') : '', p.venue].filter(Boolean).join(' · ');
    const side = (k, s) => { const el = $('[data-' + k + ']', root), c = S.teamColor(s), t = S.team(s === 'home' ? p.homeTeamId : p.awayTeamId); el.textContent = t ? (t.short || t.name.slice(0, 3).toUpperCase()) : (s === 'home' ? 'CASA' : 'VIS'); el.title = t ? t.name : ''; el.style.background = c; el.style.color = U.textOn(c); };
    side('hn', 'home'); side('an', 'away');
    $('[data-hs]', root).textContent = p.homeScore; $('[data-as]', root).textContent = p.awayScore;
    const sp = S.sport(p);
    $('[data-hs]', root).title = $('[data-as]', root).title = sp === 'volei' ? 'Sets vencidos (editar)' : 'Editar placar';
    $('[data-rot]', root).classList.toggle('hidden', sp !== 'volei');
    $('[data-perlbl]', root).textContent = sp === 'volei' ? 'Sets' : sp === 'basquete' ? 'Quartos' : 'Tempos';
    updClock(player.time());
  }
  let foulMemo = null;
  function updClock(t) {
    const p = S.project; if (!p) return;
    const sp = S.sport(p), k = O.periodIndex(t, p.periods), per = k >= 0 ? p.periods[k] : null;
    if (sp === 'volei') {
      const sc = k >= 0 ? SP.setScoreAt(S.rallies(p), t, k) : { home: 0, away: 0 };
      $('[data-clock]', root).textContent = sc.home + '–' + sc.away;
    } else $('[data-clock]', root).textContent = S.clockLabel(t, p);
    $('[data-per]', root).textContent = per ? per.name : 'Antes do jogo';
    const fe = $('[data-fouls]', root);
    if ((sp === 'futsal' || sp === 'basquete') && k >= 0) {
      const sig = S._ver + ':' + k + ':' + p.id;
      if (!foulMemo || foulMemo.sig !== sig) foulMemo = { sig, f: SP.teamFouls(p, k) };
      const f = foulMemo.f, lim = sp === 'futsal' ? (S.rules(p).teamFoulWarn || 5) : (S.rules(p).teamFoulBonus || 5);
      fe.innerHTML = 'Faltas <b' + (f.home >= lim ? ' class="warn"' : '') + '>' + f.home + '</b> × <b' + (f.away >= lim ? ' class="warn"' : '') + '>' + f.away + '</b>';
      fe.title = sp === 'futsal' ? 'Faltas acumuladas no tempo. A partir da 6ª: tiro livre direto sem barreira.' : 'Faltas de equipe no quarto. A partir da ' + lim + 'ª: lances livres (bônus).';
    } else fe.innerHTML = '';
  }
  function marks() { if (!S.project) return; const sp = S.sport(); transportEl.setMarks(S.activeInstances().filter(i => sp === 'volei' ? /cart|tempo t/i.test(i.code) : (S.points(i) > 0 && sp !== 'basquete') || /^gols?\b(?!-)|cart/i.test(i.code)).map(i => ({ t: i.start, color: M.rowColor(S.project, i.code, S.dash) }))); }

  async function editScore() {
    const p = S.project;
    const r = await UI.modal({ title: S.sport(p) === 'volei' ? 'Sets vencidos' : 'Placar', body: (S.sport(p) === 'volei' ? '<p class="muted small" style="margin:0">Os sets são contados pelos pontos codificados. Ajuste aqui só se faltar algo.' + (S.setsText(p) ? ' Parciais: ' + U.esc(S.setsText(p)) + '.' : '') + '</p>' : '') + '<div class="grid2"><label class="f"><span>' + U.esc(S.teamName('home')) + '</span><input class="input num" type="number" min="0" name="h" value="' + p.homeScore + '"></label><label class="f"><span>' + U.esc(S.teamName('away')) + '</span><input class="input num" type="number" min="0" name="a" value="' + p.awayScore + '"></label></div>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Salvar', primary: true, onClick: b => ({ h: +$('[name=h]', b).value, a: +$('[name=a]', b).value }) }] });
    if (r) S.mutate('Placar', pr => { pr.homeScore = r.h; pr.awayScore = r.a; });
  }

  function fpsHint() {
    const f = player.fpsOf(player.active), t = U.fmtNum(f, f % 1 ? 2 : 0) + ' fps';
    const b = $('[data-a=stepb]', transportEl), n = $('[data-a=stepf]', transportEl);
    if (b) b.title = 'Quadro anterior (←) — ' + t; if (n) n.title = 'Próximo quadro (→) — ' + t;
  }
  /* ---------- vídeos, ângulos, tempos ---------- */
  async function addVideo(primary) {
    const pid = S.project.id, f = await Ozzy.videos.pick(true); if (!f.length || !S.project || S.project.id !== pid) return;
    S.mutate('Vídeo', p => {
      if (primary && p.videos.length) p.videos[0] = { id: U.uid('v'), path: f[0].path, name: p.videos[0].name || 'Principal', offset: 0 };
      else for (const x of f) if (p.videos.length < 4) p.videos.push({ id: U.uid('v'), path: x.path, name: p.videos.length ? x.name.replace(/\.[^.]+$/, '') : 'Principal', offset: 0 });
      p.noVideo = false;
    });
    await loadProject();
    if (f.length > 1 || S.project.videos.length > 1) UI.toast('Ângulos adicionados. Ajuste a sincronização em Vídeos.');
  }
  async function anglesDialog() {
    const p = S.project;
    const body = h('<div style="display:flex;flex-direction:column;gap:10px"><p class="muted small" style="margin:0">Até 4 ângulos da mesma partida. O primeiro comanda o tempo; nos outros, a diferença em segundos alinha o mesmo lance (positivo = o ângulo começou a gravar antes). Use "Lado a lado" para conferir.</p><div class="angs"></div>' +
      '<div class="row wrap"><button class="btn sm" data-add>' + I.plus + 'Adicionar ângulo</button><button class="btn sm" data-shift>' + I.sync + 'Deslocar todos os lances…</button></div></div>');
    const draw = () => {
      const box = $('.angs', body); box.innerHTML = '';
      if (!p.videos.length) box.innerHTML = '<p class="muted small">Nenhum vídeo nesta partida.</p>';
      p.videos.forEach((v, i) => {
        const r = h('<div class="card" style="padding:10px;display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center"><div style="min-width:0"><input class="input" name="n" value="' + U.esc(v.name || '') + '" style="margin-bottom:4px"><div class="small muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + U.esc(v.path) + '">' + U.esc(v.path) + '</div></div>' +
          '<div class="row">' + (i ? '<button class="btn sm" data-o="-1">−1s</button><button class="btn sm" data-o="-0.1">−0,1</button><input class="input num" name="o" style="width:74px" value="' + (v.offset || 0) + '"><button class="btn sm" data-o="0.1">+0,1</button><button class="btn sm" data-o="1">+1s</button>' : '<span class="small muted">referência</span>') +
          '<select class="input" name="fps" style="width:auto" title="Quadros por segundo (para o quadro a quadro)"><option value="0">' + (v.fpsAuto ? 'Auto: ' + U.fmtNum(v.fpsAuto, v.fpsAuto % 1 ? 2 : 0) + ' fps' : 'Auto (detecta ao dar play)') + '</option>' + [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].map(f => '<option value="' + f + '"' + (v.fps === f ? ' selected' : '') + '>' + String(f).replace('.', ',') + ' fps</option>').join('') + '</select>' +
          '<button class="btn ghost icon sm" data-repl title="Trocar arquivo">' + I.folder + '</button><button class="btn ghost icon sm" data-rm title="Remover">' + I.trash + '</button></div></div>');
        $('[name=n]', r).onchange = e => S.mutate('Nome do ângulo', () => { v.name = e.target.value; });
        const setO = val => { S.mutate('Sincronizar ângulo', () => { v.offset = Math.round(val * 100) / 100; }); player.sources[i] && (player.sources[i].offset = v.offset); const inp = $('[name=o]', r); if (inp) inp.value = v.offset; player.seek(player.time()); };
        $$('[data-o]', r).forEach(b => b.onclick = () => setO((v.offset || 0) + parseFloat(b.dataset.o)));
        if ($('[name=o]', r)) $('[name=o]', r).onchange = e => setO(parseFloat(String(e.target.value).replace(',', '.')) || 0);
        $('[name=fps]', r).onchange = e => { const f = +e.target.value; S.mutate('FPS do vídeo', () => { v.fps = f; }); if (player.sources[i]) player.sources[i].fps = f; fpsHint(); };
        $('[data-rm]', r).onclick = () => { S.mutate('Remover ângulo', pr => pr.videos.splice(i, 1)); loadProject(); draw(); };
        $('[data-repl]', r).onclick = async () => { const f = await Ozzy.videos.pick(); if (!f.length || S.project !== p) return; S.mutate('Trocar vídeo', () => { v.path = f[0].path; }); await loadProject({ force: true, keepTime: true }); draw(); };
        box.appendChild(r);
      });
    };
    $('[data-add]', body).onclick = async () => { if (p.videos.length >= 4) return UI.toast('Use no máximo 4 ângulos'); await addVideo(false); draw(); };
    $('[data-shift]', body).onclick = () => shiftDialog();
    draw();
    await UI.modal({ title: 'Vídeos e ângulos', size: 'wide', body, buttons: [{ label: 'Fechar', primary: true }] });
    if (player.sources.length > 1 && player.layout !== 'grid') UI.toast('Dica: o botão de layout na barra do vídeo mostra os ângulos lado a lado.');
  }
  async function shiftDialog() {
    const r = await UI.modal({ title: 'Deslocar todos os lances', body: '<p class="muted small" style="margin:0">Útil depois de codificar sem vídeo ou quando o vídeo foi cortado. Ex.: se o apito inicial está em 02:10 no vídeo mas o cronômetro marcou 00:00, desloque +130 s (ou digite 2:10).</p><label class="f"><span>Segundos (negativo volta)</span><input class="input num" value="0"></label><label class="chk"><input type="checkbox" checked> Deslocar também os tempos e desenhos</label>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Deslocar', primary: true, onClick: b => { const raw = $('input.input', b).value.trim(); const neg = raw.startsWith('-'); const v = U.parseTime(raw.replace(/^[-+]/, '')); return isNaN(v) ? false : { v: neg ? -v : v, all: $('[type=checkbox]', b).checked }; } }] });
    if (!r || !r.v) return;
    S.mutate('Deslocar lances', p => {
      p.instances.forEach(i => { i.start = Math.max(0, i.start + r.v); i.end = Math.max(i.start + 0.1, i.end + r.v); if (i.t != null) i.t = Math.max(0, i.t + r.v); });
      if (r.all) { p.periods.forEach(x => { x.start = Math.max(0, x.start + r.v); if (x.end != null) x.end = Math.max(x.start, x.end + r.v); }); (p.drawings || []).forEach(d => { d.t = Math.max(0, d.t + r.v); if (d.until != null) d.until = Math.max(d.t, d.until + r.v); }); p.subs.forEach(s => s.t = Math.max(0, s.t + r.v)); (p.fieldCal || []).forEach(c => { c.t += r.v; }); }
    });
    UI.toast('Lances deslocados ' + U.fmtNum(r.v, 1) + ' s');
  }
  async function periodsDialog(atTime) {
    const p = S.project, list = U.deepClone(p.periods), sp = S.sport(p), rules = S.rules(p), stopped = SP.get(sp).clock === 'stopped', volley = sp === 'volei';
    const tpl = n => SP.periodTemplate(sp, rules, n);
    const word = volley ? 'set' : sp === 'basquete' ? 'quarto' : 'tempo';
    const mk = (n, t) => { const x = tpl(n), o = { name: x.name, start: t, base: x.base }; if (sp !== 'futebol' && x.len) o.len = x.len; return o; };
    if (atTime != null) list.push(mk(list.length, atTime));
    const help = volley ? 'Marque no vídeo onde cada set começa. O placar de cada set, os rodízios e os filtros por set usam isso.'
      : 'Marque no vídeo onde cada ' + word + ' começa. O relógio de jogo e os filtros por período usam isso.' + (stopped ? ' Como o relógio para, marque também o <b>fim</b> de cada ' + word + ': o tempo de jogo e os minutos em quadra são calculados em proporção ao trecho do vídeo.' : '');
    const body = h('<div style="display:flex;flex-direction:column;gap:8px"><p class="muted small" style="margin:0">' + help + '</p><div class="pers"></div><button class="btn sm" data-add style="align-self:flex-start">' + I.plus + 'Adicionar ' + word + ' no ponto atual</button>' +
      '<label class="f" style="margin-top:6px"><span>No 1º ' + word + ', ' + U.esc(S.teamName('home')) + ' ' + (volley ? 'fica do lado' : 'ataca para') + ' (como aparece no vídeo)</span><select class="input" name="atk" style="max-width:320px"><option value="">Não definido</option><option value="right">' + (volley ? 'esquerdo, atacando →' : 'a direita →') + '</option><option value="left">' + (volley ? '← direito, atacando para a esquerda' : '← a esquerda') + '</option></select></label>' +
      '<p class="muted small" style="margin:0">' + (sp === 'futebol' ? 'Com o lado definido, mapa de calor, rede de passes e finalizações mostram cada equipe atacando para a direita nos dois tempos (as equipes trocam de lado no intervalo). "Duração" é o tempo regulamentar do período: 45, 35 na base, 15 na prorrogação; o que passar vira acréscimo (45+2\').' : 'Com o lado definido, os mapas mostram cada equipe sempre do mesmo lado (as equipes trocam de lado ' + (sp === 'basquete' ? 'só no intervalo, depois do 2º quarto' : 'a cada ' + word) + ').' + (volley ? '' : ' "Duração" é o tempo regulamentar do ' + word + ' em minutos.')) + '</p></div>');
    $('[name=atk]', body).value = (p.attack && p.attack.home) || '';
    const draw = () => {
      const box = $('.pers', body); box.innerHTML = '';
      list.forEach((x, i) => {
        const lenNow = x.len > 0 ? x.len : sp === 'futebol' ? Math.round(O.periodLength(list, i) / 60) : tpl(i).len;
        const r = h('<div class="row"><input class="input" name="n" value="' + U.esc(x.name) + '" style="flex:2"><input class="input num" name="s" value="' + U.fmtTime(x.start) + '" style="flex:1" title="Início no vídeo"><button class="btn sm" data-now title="Usar o ponto atual do vídeo">Agora</button>' +
          (stopped ? '<input class="input num" name="e" value="' + (x.end ? U.fmtTime(x.end) : '') + '" placeholder="fim" style="flex:1" title="Fim no vídeo (vazio = início do próximo)"><button class="btn sm" data-nowe title="Fim no ponto atual do vídeo">Fim</button>' : '') +
          (volley ? '' : '<label class="small muted row" style="flex:1">Minuto <input class="input num" name="b" value="' + Math.round((x.base || 0) / 60) + '" style="width:56px"></label><label class="small muted row" style="flex:1">Duração <input class="input num" name="len" value="' + lenNow + '" style="width:56px"></label>') + '<button class="btn ghost icon sm" data-rm>' + I.trash + '</button></div>');
        if ($('[name=e]', r)) { $('[name=e]', r).onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v) && v > x.start) x.end = v; else delete x.end; }; $('[data-nowe]', r).onclick = () => { x.end = player.time(); $('[name=e]', r).value = U.fmtTime(x.end); }; }
        if ($('[name=len]', r)) $('[name=len]', r).onchange = e => { const v = +e.target.value; if (v > 0) x.len = v; else delete x.len; };
        $('[name=n]', r).onchange = e => x.name = e.target.value;
        $('[name=s]', r).onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v)) x.start = v; };
        if ($('[name=b]', r)) $('[name=b]', r).onchange = e => x.base = (+e.target.value || 0) * 60;
        $('[data-now]', r).onclick = () => { x.start = player.time(); $('[name=s]', r).value = U.fmtTime(x.start); };
        $('[data-rm]', r).onclick = () => { list.splice(i, 1); draw(); };
        box.appendChild(r);
      });
    };
    $('[data-add]', body).onclick = () => { const n = list.length; list.push(sp === 'futebol' ? { name: ['1º Tempo', '2º Tempo', '1ª Prorrogação', '2ª Prorrogação', 'Pênaltis'][n] || (n + 1) + 'º período', start: player.time(), base: [0, 2700, 5400, 6300, 7200][n] || 0 } : mk(n, player.time())); draw(); };
    draw();
    const ok = await UI.modal({ title: volley ? 'Sets da partida' : sp === 'basquete' ? 'Quartos da partida' : 'Tempos da partida', size: 'wide', body, buttons: [{ label: 'Cancelar', value: null }, { label: 'Salvar', primary: true }] });
    const atk = $('[name=atk]', body).value;
    if (ok) S.mutate('Tempos', pr => { pr.periods = list.sort((a, b) => a.start - b.start); if (atk) pr.attack = { home: atk }; else delete pr.attack; });
  }
  function showVideoError(e) {
    const box = $('.vmsg', root);
    box.innerHTML = '<div><h2 style="margin-bottom:8px">O vídeo não abriu</h2><p class="muted">"' + U.esc(e.name || e.path) + '" foi movido, apagado ou está num formato que o programa não lê (use ' + Ozzy.videos.FORMATS + ').</p><p class="small muted" style="word-break:break-all">' + U.esc(e.path) + '</p><div class="row" style="justify-content:center;margin-top:12px"><button class="btn primary">' + I.folder + 'Localizar vídeo…</button><button class="btn">Continuar sem vídeo</button></div></div>';
    box.classList.remove('hidden');
    const [loc, skip] = $$('button', box);
    loc.onclick = async () => { const pr = S.project, f = await Ozzy.videos.pick(); if (!f.length || S.project !== pr || !pr.videos[e.index]) return; S.mutate('Localizar vídeo', p => { p.videos[e.index].path = f[0].path; }); box.classList.add('hidden'); await loadProject({ force: true }); };
    skip.onclick = () => box.classList.add('hidden');
  }

  /* ---------- fila de reprodução ---------- */
  function playQueue(insts, title) {
    if (!insts.length) return;
    queue = { items: insts, idx: 0, title: title || 'Lances' };
    playQ(0);
  }
  function playQ(i) {
    if (!queue) return;
    queue.idx = U.clamp(i, 0, queue.items.length - 1);
    const it = queue.items[queue.idx];
    S.select(it.id);
    player.playRange(it.start, it.end, { onEnd: () => { if (queue && queue.idx < queue.items.length - 1) playQ(queue.idx + 1); else { queue = null; renderQueue(); } } });
    renderQueue();
  }
  function renderQueue() {
    const bar = $('.qbar', root); if (!bar) return;
    if (!queue) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    bar.innerHTML = '<span class="small">' + I.list.replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"') + ' ' + U.esc(queue.title) + ' <b class="num">' + (queue.idx + 1) + '/' + queue.items.length + '</b></span><button class="btn ghost icon sm" data-p>' + I.prev + '</button><button class="btn ghost icon sm" data-n>' + I.next + '</button><button class="btn ghost icon sm" data-x title="Parar a fila">' + I.close + '</button>';
    $('[data-p]', bar).onclick = () => playQ(queue.idx - 1); $('[data-n]', bar).onclick = () => playQ(queue.idx + 1);
    $('[data-x]', bar).onclick = () => { queue = null; player.clearRange(); renderQueue(); };
  }

  /* ---------- painel lateral: inspetor e lista ---------- */
  function setTab(t) {
    sideTab = t;
    $$('.side-tabs button', root).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    $('.tab-code', root).classList.toggle('hidden', t !== 'code'); $('.tab-insp', root).classList.toggle('hidden', t !== 'insp'); $('.tab-list', root).classList.toggle('hidden', t !== 'list');
    if (t === 'insp') renderInsp(); if (t === 'list') renderList();
  }
  function labelSuggestions() {
    const s = new Map();
    for (const b of (S.dash ? S.dash.buttons : [])) if (b.type === 'label') s.set((b.labelGroup || '') + '|' + b.name, { group: b.labelGroup || '', text: b.name });
    for (const i of S.project.instances) for (const l of i.labels || []) s.set((l.group || '') + '|' + l.text, l);
    return [...s.values()];
  }
  function renderInsp() {
    const box = $('.tab-insp', root), i = S.selected();
    if (!i) { box.innerHTML = '<div class="insp"><div class="empty"><h3>Nenhum lance selecionado</h3><p>Clique num lance na timeline ou na lista para ver e editar tudo dele aqui.</p></div></div>'; return; }
    const p = S.project, col = M.rowColor(p, i.code, S.dash);
    const players = side => { const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); return t ? '<optgroup label="' + U.esc(t.name) + '">' + t.players.map(pl => '<option value="' + pl.id + '">' + U.esc(pl.number + ' · ' + pl.name) + '</option>').join('') + '</optgroup>' : ''; };
    const xg = S.xg(i, p), recvW = SP.get(S.sport(p)).receiver, recvL = recvW.charAt(0).toUpperCase() + recvW.slice(1);
    let warnLoc = '';
    if (S.sport(p) === 'basquete' && i.loc) { const sh = SP.shotOf(i, S.ctx(p)); if (sh && sh.kind !== 'ft') { const z = SP.basketZone(i.loc, S.rules(p)); if (z.three !== (sh.kind === '3')) warnLoc = ' <b style="color:var(--danger)">o local indica ' + (z.three ? '3' : '2') + ' pontos</b>'; else warnLoc = ' · ' + SP.ZONE_NAMES[z.zone]; } }
    if (S.sport(p) === 'volei' && i.loc) { const z = SP.volleyZone(i.loc.x, i.loc.y); warnLoc = ' · zona ' + z.zone + (i.loc.x2 != null ? ' → ' + SP.volleyZone(i.loc.x2, i.loc.y2).zone : ''); }
    box.innerHTML = '<div class="insp"><h3><i class="swatch" style="background:' + col + '"></i><span style="flex:1">' + U.esc(i.code) + '</span><span class="num muted small">' + S.clockLabel(O.moment(i), p) + '</span></h3>' +
      '<div class="row rates">' + UI.rateButtons(k => k === 'fav' ? i.fav : i.rate === k) + '</div>' +
      '<div class="row"><button class="btn sm" data-play>' + I.play + 'Reproduzir</button><button class="btn sm" data-pl>' + I.list + 'Playlist</button><button class="btn sm" data-exp>' + I.film + 'Exportar</button><span class="spacer"></span><button class="btn ghost icon sm" data-dup title="Duplicar">' + I.copy + '</button><button class="btn ghost icon sm danger" data-del title="Excluir (Delete)">' + I.trash + '</button></div>' +
      '<label class="f"><span>Código (linha)</span><input class="input" name="code" list="dl-codes" value="' + U.esc(i.code) + '"><datalist id="dl-codes">' + p.rows.map(r => '<option value="' + U.esc(r.code) + '">').join('') + '</datalist></label>' +
      '<div class="times"><label class="f"><span>Início</span><input class="input" name="start" value="' + U.fmtTime(i.start) + '"></label><label class="f"><span>Fim</span><input class="input" name="end" value="' + U.fmtTime(i.end) + '"></label><label class="f"><span>Duração</span><input class="input" disabled value="' + U.fmtNum(i.end - i.start, 1) + ' s"></label></div>' +
      '<div class="row"><button class="btn sm" data-setstart title="Tecla [">Início aqui</button><button class="btn sm" data-setend title="Tecla ]">Fim aqui</button><span class="spacer"></span><span class="small muted" data-now></span></div>' +
      '<div class="grid2"><label class="f"><span>Equipe</span><select class="input" name="team"><option value="">—</option><option value="home">' + U.esc(S.teamName('home')) + '</option><option value="away">' + U.esc(S.teamName('away')) + '</option></select></label><label class="f"><span>Timeline</span><select class="input" name="timeline">' + p.timelines.map(t => '<option value="' + t.id + '">' + U.esc(t.name) + '</option>').join('') + '</select></label></div>' +
      '<div class="grid2"><label class="f"><span>Jogador</span><select class="input" name="player"><option value="">—</option>' + players('home') + players('away') + '</select></label><label class="f"><span>' + recvL + ' / 2º jogador</span><select class="input" name="player2"><option value="">—</option>' + players('home') + players('away') + '</select></label></div>' +
      '<div class="f"><span class="small muted">Labels</span><div class="row wrap lbls"></div><div class="row"><input class="input" name="newlabel" list="dl-labels" placeholder="Adicionar label (Grupo|Texto ou só texto)"><datalist id="dl-labels">' + labelSuggestions().map(l => '<option value="' + U.esc((l.group ? l.group + '|' : '') + l.text) + '">').join('') + '</datalist><button class="btn sm" data-addl>' + I.plus + '</button></div></div>' +
      '<label class="f"><span>Notas</span><textarea class="input" name="note" rows="3" placeholder="Ex.: Lateral não acompanhou a ultrapassagem">' + U.esc(i.note || '') + '</textarea></label>' +
      '<div class="f"><span class="small muted">Local' + (xg != null ? ' · xG ' + U.fmtNum(xg, 2) : '') + warnLoc + (i.loc ? ' <button class="btn ghost sm" data-clearloc>limpar</button>' : '') + '</span><div class="iloc"></div></div></div>';
    const g = n => $('[name=' + n + ']', box);
    g('team').value = i.team || ''; g('timeline').value = i.timeline; g('player').value = i.player || ''; g('player2').value = i.player2 || '';
    const upd = (label, fn) => S.mutate(label, () => { fn(); M.normInstance(i, player.duration()); });
    g('code').onchange = e => { const v = e.target.value.trim(); if (v) S.mutate('Código', pr => { i.code = v; M.ensureRow(pr, v); }); };
    g('start').onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v)) upd('Início', () => i.start = v); else renderInsp(); };
    g('end').onchange = e => { const v = U.parseTime(e.target.value); if (!isNaN(v)) upd('Fim', () => i.end = v); else renderInsp(); };
    g('team').onchange = e => upd('Equipe', () => i.team = e.target.value);
    g('timeline').onchange = e => upd('Timeline', () => i.timeline = e.target.value);
    g('player').onchange = e => upd('Jogador', () => i.player = e.target.value);
    g('player2').onchange = e => upd('Receptor', () => i.player2 = e.target.value);
    g('note').onchange = e => upd('Nota', () => i.note = e.target.value);
    const lb = $('.lbls', box);
    (i.labels || []).forEach((l, ix) => { const c = h('<span class="chip">' + (l.group ? '<span class="muted">' + U.esc(l.group) + ':</span> ' : '') + U.esc(l.text) + '<button aria-label="Remover">×</button></span>'); $('button', c).onclick = () => upd('Label', () => i.labels.splice(ix, 1)); lb.appendChild(c); });
    if (!(i.labels || []).length) lb.innerHTML = '<span class="small muted">Sem labels</span>';
    const addL = () => { const v = g('newlabel').value.trim(); if (!v) return; const [a, b2] = v.includes('|') ? v.split('|') : ['', v]; upd('Label', () => { i.labels = i.labels || []; if (!i.labels.find(l => l.text === b2.trim() && (l.group || '') === a.trim())) i.labels.push({ group: a.trim(), text: b2.trim() }); }); };
    $('[data-addl]', box).onclick = addL; g('newlabel').onkeydown = e => { if (e.key === 'Enter') addL(); };
    $$('[data-rate]', box).forEach(b => b.onclick = () => rate([i], b.dataset.rate));
    $('[data-play]', box).onclick = () => player.playRange(i.start, i.end);
    $('[data-pl]', box).onclick = () => Ozzy.playlists.addClips(Ozzy.player.clipsFrom([i]));
    $('[data-exp]', box).onclick = () => Ozzy.exporter.exportClips(Ozzy.player.clipsFrom([i]), i.code);
    $('[data-dup]', box).onclick = () => S.mutate('Duplicar', pr => { const c = Object.assign(U.deepClone(i), { copyOf: i.copyOf || i.id, id: U.uid('in') }); pr.instances.push(c); S.selectedId = c.id; });
    $('[data-del]', box).onclick = () => deleteInstances([i.id]);
    $('[data-setstart]', box).onclick = () => upd('Início', () => i.start = player.time());
    $('[data-setend]', box).onclick = () => upd('Fim', () => i.end = player.time());
    if ($('[data-clearloc]', box)) $('[data-clearloc]', box).onclick = () => upd('Local', () => i.loc = null);
    const mf = Ozzy.field.mini($('.iloc', box), loc => upd('Local do lance', () => i.loc = loc)); mf.show(i.loc, col);
    updInspTime();
  }
  function updInspTime() { const el = $('.tab-insp [data-now]', root); if (el) el.textContent = 'Vídeo em ' + U.fmtTime(player.time()); }
  function rate(insts, what) {
    S.mutate(insts.length > 1 ? 'Avaliar ' + insts.length + ' lances' : 'Avaliar lance', () => M.rate(insts, what));
  }
  function renderList() {
    const box = $('.tab-list', root), p = S.project;
    if (pickedOf !== p.id) { pickedOf = p.id; picked.clear(); lastPick = null; }
    box.innerHTML = '<div class="lhead"><div class="row"><input class="input" placeholder="Filtrar por código, jogador, label ou nota" value="' + U.esc(listFilter) + '"><button class="btn sm" data-q title="Reproduzir os filtrados">' + I.play + '</button></div>' +
      '<div class="row"><label class="chk small"><input type="checkbox" data-allsel> <span data-n></span></label><span class="spacer"></span><span class="small muted">Só</span>' + UI.rateButtons(k => listRates.includes(k), 'frate') + '</div>' +
      '<div class="lacts row wrap hidden"><b class="small" data-c></b><span class="spacer"></span>' + UI.rateButtons(() => false) + '<button class="btn sm" data-play>' + I.play + 'Tocar</button><button class="btn sm" data-pl>' + I.list + 'Playlist</button><button class="btn sm" data-exp>' + I.film + 'Exportar</button><button class="btn ghost icon sm" data-none title="Desmarcar todos" aria-label="Desmarcar todos">' + I.close + '</button></div></div>' +
      '<div class="ilist" style="padding:6px;display:flex;flex-direction:column;gap:2px"></div>';
    const inp = $('input', box), acts = $('.lacts', box), all = $('[data-allsel]', box);
    const items = () => O.query(S.activeInstances(p), { text: listFilter, rates: listRates }, S.ctx());
    const chosen = () => S.activeInstances(p).filter(i => picked.has(i.id)).sort((a, b) => a.start - b.start);
    /** atualiza as marcas e a barra de ações; marcados que o filtro esconde continuam valendo, e a barra diz quantos são */
    const sync = () => {
      const list = chosen(), arr = items(), seen = arr.filter(i => picked.has(i.id)).length, out = list.length - seen; picked.clear(); list.forEach(i => picked.add(i.id)); // excluído ou de outra timeline sai
      $$('.pli', box).forEach(e => { $('input', e).checked = picked.has(e.dataset.id); });
      all.checked = arr.length > 0 && seen === arr.length; all.indeterminate = seen > 0 && seen < arr.length; all.disabled = !arr.length; $('[data-n]', box).textContent = arr.length + (arr.length === 1 ? ' lance' : ' lances');
      acts.classList.toggle('hidden', !list.length); $('[data-c]', acts).textContent = list.length + (list.length === 1 ? ' marcado' : ' marcados') + (out ? ' (' + out + ' fora do filtro)' : '');
      $$('[data-rate]', acts).forEach(b => { const k = b.dataset.rate; b.setAttribute('aria-pressed', list.length > 0 && list.every(i => k === 'fav' ? i.fav : i.rate === k)); });
    };
    all.onclick = () => { const arr = items(), on = !arr.every(i => picked.has(i.id)); arr.forEach(i => on ? picked.add(i.id) : picked.delete(i.id)); sync(); };
    $$('[data-frate]', box).forEach(b => b.onclick = () => { const k = b.dataset.frate, n = listRates.indexOf(k); n < 0 ? listRates.push(k) : listRates.splice(n, 1); b.setAttribute('aria-pressed', n < 0); fill(); });
    $$('[data-rate]', acts).forEach(b => b.onclick = () => rate(chosen(), b.dataset.rate));
    $('[data-play]', acts).onclick = () => playQueue(chosen(), 'Lances marcados');
    $('[data-pl]', acts).onclick = () => Ozzy.playlists.addClips(Ozzy.player.clipsFrom(chosen()));
    $('[data-exp]', acts).onclick = () => { const l = chosen(); Ozzy.exporter.exportClips(Ozzy.player.clipsFrom(l), l.every(i => i.code === l[0].code) ? l[0].code : p.title); };
    $('[data-none]', acts).onclick = () => { picked.clear(); sync(); };
    const fill = () => {
      const l = $('.ilist', box), arr = items();
      l.innerHTML = arr.length ? '' : '<p class="muted small" style="padding:10px">Nenhum lance.</p>';
      for (const i of arr.slice(0, 600)) {
        const it = h('<div class="pli" data-id="' + i.id + '" style="grid-template-columns:16px 48px 4px 1fr auto"><input type="checkbox" aria-label="Marcar ' + U.esc(i.code) + '"><span class="num small">' + S.clockLabel(O.moment(i), p) + '</span><i class="swatch" style="background:' + M.rowColor(p, i.code, S.dash) + ';width:4px;height:26px"></i><div style="min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + U.esc(i.code) + (i.player ? ' <span class="muted">· ' + U.esc(S.playerLabel(i.player)) + '</span>' : '') + '</div><div class="sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + U.esc([(i.labels || []).map(x => x.text).join(', '), i.note].filter(Boolean).join(' — ')) + '</div></div><span class="small muted">' + UI.rateMarks(i) + (i.team === 'home' ? U.esc((S.team(p.homeTeamId) || {}).short || 'C') : i.team === 'away' ? U.esc((S.team(p.awayTeamId) || {}).short || 'V') : '') + '</span></div>');
        it.onclick = () => { S.select(i.id); player.seek(i.start); };
        it.ondblclick = () => player.playRange(i.start, i.end);
        const ck = $('input', it); ck.ondblclick = e => e.stopPropagation();
        ck.onclick = e => { // Shift marca (ou desmarca) do último clicado até aqui
          e.stopPropagation(); const on = !picked.has(i.id), a = e.shiftKey ? arr.findIndex(x => x.id === lastPick) : -1, b = arr.indexOf(i);
          for (const x of a < 0 ? [i] : arr.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? picked.add(x.id) : picked.delete(x.id);
          lastPick = i.id; sync();
        };
        l.appendChild(it);
      }
      sync(); markList();
    };
    inp.oninput = () => { listFilter = inp.value; fill(); };
    $('[data-q]', box).onclick = () => playQueue(items(), listFilter ? 'Filtro: ' + listFilter : listRates.length ? 'Lances filtrados' : 'Todos os lances');
    fill();
  }
  function markList() { $$('.tab-list .pli', root).forEach(e => e.classList.toggle('on', e.dataset.id === S.selectedId)); }

  function deleteInstances(ids) {
    if (!ids.length) return;
    const set = new Set(ids);
    const before = S.project.homeScore + ' × ' + S.project.awayScore;
    S.mutate(ids.length > 1 ? 'Excluir ' + ids.length + ' lances' : 'Excluir lance', p => { p.instances = p.instances.filter(i => !set.has(i.id)); });
    const goals = before !== S.project.homeScore + ' × ' + S.project.awayScore;
    if (set.has(S.selectedId)) S.select(null);
    tl.multi.clear();
    UI.toast((ids.length > 1 ? ids.length + ' lances excluídos' : 'Lance excluído') + (goals ? ' e placar corrigido (' + S.project.homeScore + ' × ' + S.project.awayScore + ')' : '') + ' — Ctrl+Z desfaz');
  }

  /* ---------- outros ---------- */
  function undo() { const l = S.undo(); if (l) UI.toast('Desfeito: ' + l); }
  function redo() { const l = S.redo(); if (l) UI.toast('Refeito: ' + l); }
  function toggleDraw(on) {
    const v = on == null ? !drawTools.visible() : on;
    drawTools.show(v); $('[data-draw]', root).setAttribute('aria-pressed', v);
    if (v) { player.pause(); UI.toast('Modo desenho: o vídeo pausa. Desenhos ficam visíveis por alguns segundos a partir deste ponto.'); }
  }
  function snapshot() {
    const c = player.snapshot((ctx, W2, H2, v) => { const t = layer.frameTime(); for (const d of layer.visibleList()) Ozzy.draw.render(ctx, d, W2, H2, v, { t, fine: true }); });
    c.toBlob(b => UI.saveFile(U.slug(S.project.title) + '-' + U.fmtTime(player.time(), { noDec: true }).replace(/:/g, '-') + '.png', b), 'image/png');
  }
  let detached = false;
  async function detach() { detached = await B.detachPlayer(); if (detached) UI.toast('Vídeo aberto em outra janela. Leve-a para o segundo monitor.'); }
  B.on('detached-closed', () => { detached = false; });

  function moreMenu(e) {
    const p = S.project;
    UI.ctxMenu(e.clientX, e.clientY, [
      { label: 'Dados da partida', icon: 'edit', onClick: () => Ozzy.home.editProject(p.id) },
      { label: 'Escalação e substituições', icon: 'team', onClick: () => UI.go('equipes') },
      { label: 'Registrar substituição agora', icon: 'sync', onClick: () => Ozzy.teams.addSub() },
      ...(S.sport(p) === 'volei' ? [{ label: 'Rodízios e saque de cada set', icon: 'sync', onClick: () => rotationsDialog() }] : []),
      { sep: 1 },
      { label: 'Captura ao vivo', icon: 'live', onClick: () => Ozzy.live.start() },
      { label: 'Calibrar campo…', icon: 'field', onClick: () => Ozzy.tracking.calibrate(player) },
      { label: 'Deslocar todos os lances…', icon: 'sync', onClick: () => shiftDialog() },
      { sep: 1 },
      { label: 'Importar XML (Sportscode/LongoMatch)', icon: 'upload', onClick: () => Ozzy.exporter.importXML() },
      { label: 'Exportar dados…', icon: 'download', onClick: () => Ozzy.exporter.dataDialog() },
      { label: 'Exportar vídeo da partida inteira com desenhos', icon: 'film', onClick: () => Ozzy.exporter.exportClips([{ projectId: p.id, start: 0, end: player.duration(), label: p.title }], p.title) },
      { label: 'Relatório da partida (PDF)', icon: 'pdf', onClick: () => Ozzy.reports.matchPDF() },
      { sep: 1 },
      { label: 'Ajude nosso trabalho', icon: 'heart', onClick: () => UI.donate() }
    ]);
  }

  function keydown(e) {
    if (UI.current() !== 'analise' || !S.project || document.querySelector('.modal-back')) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (/INPUT|SELECT|TEXTAREA/.test(tag) && !(tag === 'INPUT' && /checkbox|radio|range/.test(document.activeElement.type))) return;
    if (drawTools.visible() && layer.keydown(e)) { e.preventDefault(); return; }
    const ctrl = e.ctrlKey || e.metaKey, sel = S.selected();
    if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
    if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); return redo(); }
    if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); return toggleDraw(); }
    if (ctrl) return;
    switch (e.key) {
      case ' ': e.preventDefault(); player.toggle(); return;
      case 'ArrowLeft': e.preventDefault(); return e.shiftKey ? player.skip(-S.lib.settings.skipLong) : e.altKey ? player.skip(-S.lib.settings.skipShort) : player.step(-1);
      case 'ArrowRight': e.preventDefault(); return e.shiftKey ? player.skip(S.lib.settings.skipLong) : e.altKey ? player.skip(S.lib.settings.skipShort) : player.step(1);
      case 'ArrowUp': e.preventDefault(); return player.rate(Ozzy.player.nextRate(player.rate(), 1));
      case 'ArrowDown': e.preventDefault(); return player.rate(Ozzy.player.nextRate(player.rate(), -1));
      case 'Delete': { const all = tl.selection(); if (all.length) { e.preventDefault(); deleteInstances(all.map(i => i.id)); } return; } // a mesma seleção do menu "Excluir (n)"
      case 'Enter': if (sel) { e.preventDefault(); player.playRange(sel.start, sel.end); } return;
      case 'Escape': S.select(null); tl.multi.clear(); panel.lastId = null; panel.renderTarget(); return;
      case '[': if (sel) S.mutate('Início', () => { sel.start = player.time(); M.normInstance(sel, player.duration()); }); return;
      case ']': if (sel) S.mutate('Fim', () => { sel.end = player.time(); M.normInstance(sel, player.duration()); }); return;
    }
    if (panel.keydown(e)) e.preventDefault();
  }

  UI.registerView('analise', {
    init(el) { build(el); document.addEventListener('keydown', keydown); },
    async show() { if (!player) return; await loadProject(); tl.resize(); },
    hide() { if (player) { player.pause(); saveClock(); } }
  });
  /* ---------- vôlei: formação inicial (P1–P6) e saque de cada set ---------- */
  async function rotationsDialog() {
    const p = S.project; if (!p) return;
    const list = U.deepClone(p.periods);
    const opts = (side, sel) => { const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); const lu = p.lineup[side] || []; const pls = t ? t.players.filter(pl => !pl.out || pl.id === sel).filter(pl => !lu.length || lu.includes(pl.id) || pl.id === sel) : [];
      return '<option value="">—</option>' + pls.map(pl => '<option value="' + pl.id + '"' + (pl.id === sel ? ' selected' : '') + '>' + U.esc(pl.number + ' · ' + pl.name + (pl.pos ? ' (' + pl.pos + ')' : '')) + '</option>').join(''); };
    const body = h('<div style="display:flex;flex-direction:column;gap:12px"><p class="muted small" style="margin:0">Para cada set: quem saca primeiro e quem começa em cada posição (P1 = quem saca, P2 = à frente à direita, P3 = no meio da rede, P4 = à frente à esquerda, P5 = atrás à esquerda, P6 = atrás no meio). O programa gira o rodízio a cada side-out e mostra os números por rodízio. O rodízio é a posição do levantador (posição "LEV" no elenco).</p><div class="rots"></div></div>');
    const box = $('.rots', body);
    list.forEach((x, k) => {
      const v = x.volley = x.volley || (k && list[k - 1].volley ? U.deepClone(list[k - 1].volley) : { serve: '', home: [], away: [] });
      const card = h('<div class="card" style="padding:10px"><div class="row" style="margin-bottom:8px"><b style="flex:1">' + U.esc(x.name) + '</b><label class="small muted row">1º saque <select class="input" name="sv" style="width:auto"><option value="">Pelo 1º saque codificado</option><option value="home">' + U.esc(S.teamName('home')) + '</option><option value="away">' + U.esc(S.teamName('away')) + '</option></select></label></div>' +
        ['home', 'away'].map(side => '<div class="row wrap" style="gap:6px;margin-top:4px"><span class="small" style="width:110px">' + U.esc(S.teamName(side)) + '</span>' + [0, 1, 2, 3, 4, 5].map(i => '<label class="small muted row" style="gap:3px">P' + (i + 1) + ' <select class="input" data-s="' + side + '" data-i="' + i + '" style="width:120px">' + opts(side, v[side][i] || '') + '</select></label>').join('') + '</div>').join('') + '</div>');
      $('[name=sv]', card).value = v.serve || '';
      $('[name=sv]', card).onchange = e => { v.serve = e.target.value; };
      $$('select[data-s]', card).forEach(sel => sel.onchange = () => { v[sel.dataset.s][+sel.dataset.i] = sel.value; });
      box.appendChild(card);
    });
    const ok = await UI.modal({ title: 'Rodízios do vôlei', size: 'wide', body, buttons: [{ label: 'Cancelar', value: null }, { label: 'Salvar', primary: true }] });
    if (!ok) return;
    for (const x of list) { const v = x.volley; v.home = [0, 1, 2, 3, 4, 5].map(i => v.home[i] || ''); v.away = [0, 1, 2, 3, 4, 5].map(i => v.away[i] || ''); if (!v.serve) delete v.serve; if (!v.home.some(Boolean)) v.home = []; if (!v.away.some(Boolean)) v.away = []; }
    S.mutate('Rodízios', pr => { pr.periods = list; });
    UI.toast('Rodízios salvos');
  }

  Object.assign(W, { rotationsDialog, addVideo, anglesDialog, periodsDialog, shiftDialog, playQueue, deleteInstances, undo, redo, toggleDraw, snapshot, loadProject, header, editScore });
  Ozzy.workspace = W;
})();
