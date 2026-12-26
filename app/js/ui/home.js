/* Tela "Partidas": biblioteca de projetos por temporada/competição */
(function () {
  const U = Ozzy.util, S = Ozzy.store, UI = Ozzy.ui, B = Ozzy.bridge, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  let root, q = '', comp = '', sportF = '';

  function teamOpts(sel, sport) {
    const list = S.lib.teams.filter(t => (!t.archived || t.id === sel) && (!sport || t.sport === sport || t.id === sel));
    return '<option value="">' + (list.length ? '—' : '— (equipes de exemplo serão criadas)') + '</option>' + list.map(t => '<option value="' + t.id + '"' + (t.id === sel ? ' selected' : '') + '>' + U.esc(t.name) + '</option>').join('');
  }
  function dashOpts(sel, sport) { const list = S.lib.dashboards.filter(d => !sport || d.sport === sport || d.id === sel); return (list.length ? list : S.lib.dashboards).map(d => '<option value="' + d.id + '"' + (d.id === sel ? ' selected' : '') + '>' + U.esc(d.name) + '</option>').join(''); }
  function sportOpts(sel) { return SP.LIST.map(s => '<option value="' + s + '"' + (s === sel ? ' selected' : '') + '>' + SP.get(s).name + '</option>').join(''); }
  /** selo do esporte (cartões, listas) */
  function badge(sport) { return '<span class="sport-badge s-' + sport + '">' + U.esc(SP.get(sport).name) + '</span>'; }

  /** formulário de dados da partida (novo ou editar) */
  async function projectForm(p, isNew) {
    p = p || {};
    let sport = SP.sportOf(p);
    const rules = SP.rulesOf(p);
    const ruleV = sport === 'basquete' ? (p.rules && p.rules.custom ? 'custom' : rules.variant || 'FIBA') : 'FIBA';
    const body = h('<div style="display:flex;flex-direction:column;gap:12px">' +
      '<div class="grid2"><label class="f"><span>Esporte</span><select class="input" name="sport">' + sportOpts(sport) + '</select></label>' +
      '<label class="f basq-only"><span>Regra do basquete</span><select class="input" name="rule"><option value="FIBA">FIBA (4×10, 5 faltas)</option><option value="NBA">NBA (4×12, 6 faltas)</option><option value="custom">Personalizada</option></select></label></div>' +
      '<div class="grid2 basq-custom"><label class="f"><span>Duração do quarto (min)</span><input class="input num" type="number" min="4" max="20" name="qlen" value="' + (rules.quarterLen || 10) + '"></label><label class="f"><span>Faltas para exclusão</span><input class="input num" type="number" min="3" max="8" name="flim" value="' + (rules.foulLimit || 5) + '"></label></div>' +
      '<label class="f"><span>Título da partida</span><input class="input" name="title" value="' + U.esc(p.title || '') + '" placeholder="Ex.: Flamengo x Palmeiras — 12ª rodada"></label>' +
      '<div class="grid2"><label class="f"><span>Mandante</span><select class="input" name="home">' + teamOpts(p.homeTeamId, sport) + '</select></label>' +
      '<label class="f"><span>Visitante</span><select class="input" name="away">' + teamOpts(p.awayTeamId, sport) + '</select></label></div>' +
      '<div class="grid3"><label class="f"><span>Competição</span><input class="input" name="competition" list="dl-comp" value="' + U.esc(p.competition || '') + '" placeholder="Brasileirão"></label>' +
      '<label class="f"><span>Temporada</span><input class="input" name="season" value="' + U.esc(p.season || String(new Date().getFullYear())) + '"></label>' +
      '<label class="f"><span>Data</span><input class="input" type="date" name="date" value="' + U.esc(p.date || U.today()) + '"></label></div>' +
      '<div class="grid2"><label class="f"><span>Local</span><input class="input" name="venue" value="' + U.esc(p.venue || '') + '"></label>' +
      '<label class="f"><span>Painel de codificação</span><select class="input" name="dash">' + dashOpts(p.dashboardId, sport) + '</select></label></div>' +
      (isNew ? '<fieldset style="border:1px solid var(--line);border-radius:6px;padding:10px 12px"><legend class="small muted">Como vai começar</legend>' +
        '<label class="chk"><input type="radio" name="mode" value="video" checked> Com arquivo de vídeo (' + Ozzy.videos.FORMATS + ')</label>' +
        '<label class="chk"><input type="radio" name="mode" value="live"> Ao vivo, por câmera ou placa de captura</label>' +
        '<label class="chk"><input type="radio" name="mode" value="novideo"> Sem vídeo agora: codificar pelo cronômetro e sincronizar depois</label></fieldset>' : '') +
      '<datalist id="dl-comp">' + [...new Set(S.lib.projects.map(x => x.competition).filter(Boolean))].map(c => '<option value="' + U.esc(c) + '">').join('') + '</datalist></div>');
    const g0 = n => $('[name=' + n + ']', body);
    g0('rule').value = ruleV;
    const sync = () => {
      $('.basq-only', body).style.visibility = sport === 'basquete' ? '' : 'hidden';
      $('.basq-custom', body).classList.toggle('hidden', !(sport === 'basquete' && g0('rule').value === 'custom'));
    };
    g0('sport').onchange = e => {
      sport = e.target.value;
      g0('home').innerHTML = teamOpts('', sport); g0('away').innerHTML = teamOpts('', sport);
      const hs = S.lib.teams.filter(t => t.sport === sport && !t.archived);
      if (hs[0]) g0('home').value = hs[0].id; if (hs[1]) g0('away').value = hs[1].id;
      g0('dash').innerHTML = dashOpts(SP.get(sport).dashboardId, sport);
      sync();
    };
    g0('rule').onchange = () => { const r0 = SP.defaultRules('basquete', g0('rule').value); if (g0('rule').value !== 'custom') { g0('qlen').value = r0.quarterLen; g0('flim').value = r0.foulLimit; } sync(); };
    sync();
    const r = await UI.modal({ title: isNew ? 'Nova partida' : 'Dados da partida', body, buttons: [{ label: 'Cancelar', value: null }, { label: isNew ? 'Criar partida' : 'Salvar', primary: true, onClick: b => {
      const g = n => $('[name=' + n + ']', b).value.trim();
      let rulesOut = null;
      if (sport === 'basquete') {
        const v = g('rule'), base = SP.defaultRules('basquete', v === 'NBA' ? 'NBA' : 'FIBA');
        if (v === 'custom') Object.assign(base, { custom: 1, quarterLen: U.clamp(+g('qlen') || 10, 4, 20), foulLimit: U.clamp(+g('flim') || 5, 3, 8) });
        rulesOut = base;
      } else if (sport !== SP.sportOf(p)) rulesOut = SP.defaultRules(sport);
      let homeId = g('home'), awayId = g('away');
      if (!homeId && !awayId && !S.lib.teams.some(t => t.sport === sport && !t.archived)) { // ainda não há equipes deste esporte: cria duas de exemplo
        const ex = Ozzy.model.defaultTeams(sport); S.lib.teams.push(...ex); S.indexPlayers(); S.saveLib(); homeId = ex[0].id; awayId = ex[1].id;
      }
      const home = S.team(homeId), away = S.team(awayId);
      return { sport, rules: rulesOut, title: g('title') || ((home ? home.name : 'Casa') + ' x ' + (away ? away.name : 'Visitante')), homeTeamId: homeId, awayTeamId: awayId, competition: g('competition'), season: g('season'), date: g('date'), venue: g('venue'), dashboardId: g('dash'), mode: isNew ? $('[name=mode]:checked', b).value : '' };
    } }] });
    return r;
  }

  async function newProject() {
    const sport = sportF || (S.project ? S.sport() : 'futebol');
    const ts = S.lib.teams.filter(t => t.sport === sport && !t.archived);
    const r = await projectForm({ sport, homeTeamId: ts[0] && ts[0].id, awayTeamId: ts[1] && ts[1].id, dashboardId: SP.get(sport).dashboardId }, true);
    if (!r) return;
    if (S.project && !(await S.canLeave('trocar'))) return;
    const p = await S.createProject(Object.assign({}, r, { rules: r.rules || undefined, noVideo: r.mode === 'novideo' }));
    if (!(await openSafe(p.id))) return;
    await UI.go('analise');
    if (r.mode === 'video') Ozzy.workspace.addVideo(true);
    else if (r.mode === 'live') Ozzy.live.start();
  }
  async function editProject(id) {
    const p = await S.loadProject(id); if (!p) return;
    const r = await projectForm(p, false); if (!r) return;
    const apply = x => {
      Object.assign(x, { sport: r.sport, title: r.title, homeTeamId: r.homeTeamId, awayTeamId: r.awayTeamId, competition: r.competition, season: r.season, date: r.date, venue: r.venue, dashboardId: r.dashboardId });
      if (r.rules) x.rules = r.rules;
    };
    if (S.project && S.project.id === id) { S.mutate('Dados da partida', apply); S.dash = S.dashboard(r.dashboardId); S.emit('dash'); }
    else { apply(p); await S.saveProject(p); }
    render();
  }

  /** abre uma partida; se o arquivo estiver danificado, oferece as versões anteriores */
  async function openSafe(id) {
    try { return await S.openProject(id); }
    catch (e) {
      const bks = await S.backupsOf(id);
      if (!bks.length) { UI.toast('Não foi possível abrir a partida: ' + e.message, 'err'); return null; }
      if (await UI.confirmBox('Partida danificada', 'O arquivo desta partida não pôde ser lido. Restaurar a cópia de segurança mais recente (' + backupDate(bks[0]) + ')?', 'Restaurar')) {
        await S.restoreBackup(id, bks[0]); return S.openProject(id);
      }
      return null;
    }
  }
  function backupDate(name) { const m = String(name).match(/(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5] : name; }
  async function restoreDialog(id) {
    const bks = await S.backupsOf(id);
    if (!bks.length) return UI.toast('Ainda não há versões anteriores desta partida (são guardadas a cada 10 minutos de trabalho).');
    const r = await UI.modal({ title: 'Restaurar versão anterior', body: '<p class="muted small" style="margin:0">A versão atual é substituída pela escolhida. Use Ctrl+Z na análise se mudar de ideia logo em seguida.</p><select class="input" size="8">' + bks.map((b, i) => '<option value="' + U.esc(b) + '"' + (i ? '' : ' selected') + '>' + U.esc(backupDate(b)) + '</option>').join('') + '</select>',
      buttons: [{ label: 'Cancelar', value: null }, { label: 'Restaurar', primary: true, onClick: b => $('select', b).value || false }] });
    if (!r) return;
    try { await S.restoreBackup(id, r); UI.toast('Versão de ' + backupDate(r) + ' restaurada'); render(); } catch (e) { UI.toast('Não foi possível restaurar: ' + e.message, 'err'); }
  }

  async function exportProject(id) {
    const p = await S.loadProject(id); if (!p) return;
    const teams = [p.homeTeamId, p.awayTeamId].map(t => S.team(t)).filter(Boolean);
    const out = { kind: 'ozzy-project', project: p, teams, dashboard: S.dashboard(p.dashboardId) };
    await UI.saveFile(U.slug(p.title) + '.ozzy', JSON.stringify(out));
  }
  async function importProject() {
    const f = await B.openFile('json'); if (!f.length) return;
    try {
      const data = JSON.parse(await B.readText(f[0].path));
      if (!data || data.kind !== 'ozzy-project' || !data.project || typeof data.project !== 'object') throw new Error('Este arquivo não é um projeto do OzzySportsAnalysis');
      const p = S.upgrade(data.project); // valida e limpa tudo que vem do arquivo (cores, imagens, tempos)
      for (const t of (Array.isArray(data.teams) ? data.teams : []).map(Ozzy.model.sanitizeTeam).filter(Boolean)) if (!S.team(t.id)) S.lib.teams.push(t);
      const dash = data.dashboard && Ozzy.model.sanitizeDashboard(data.dashboard);
      if (dash && !S.lib.dashboards.find(d => d.id === dash.id)) S.lib.dashboards.push(dash);
      S.indexPlayers();
      if (S.lib.projects.find(e => e.id === p.id)) p.id = U.uid('prj');
      S.deleted.delete(p.id); await S.saveProject(p); await S.saveLibNow();
      UI.toast('Partida importada: ' + p.title); render();
    } catch (e) { UI.toast('Não foi possível importar: ' + e.message, 'err'); }
  }

  function card(e) {
    const ht = S.team(e.homeTeamId), at = S.team(e.awayTeamId);
    const el = h('<div class="match" tabindex="0" role="button">' +
      '<div class="sb"><div class="tm"><i class="kit" style="background:' + (ht ? ht.color : '#2FBF71') + '"></i><b>' + U.esc(ht ? ht.name : 'Casa') + '</b></div>' +
      '<div class="sc num">' + (e.homeScore || 0) + ' × ' + (e.awayScore || 0) + '</div>' +
      '<div class="tm"><b>' + U.esc(at ? at.name : 'Visitante') + '</b><i class="kit" style="background:' + (at ? at.color : '#3B82F6') + '"></i></div></div>' +
      '<div class="meta">' + badge(SP.SPORTS[e.sport] ? e.sport : 'futebol') + '<span>' + U.esc(e.title) + '</span></div>' +
      (e.sets ? '<div class="meta"><span class="num">Sets: ' + U.esc(e.sets) + '</span></div>' : '') +
      '<div class="meta"><span>' + (e.date ? new Date(e.date + 'T12:00').toLocaleDateString('pt-BR') : '') + '</span><span>' + (e.count || 0) + ' lances</span>' +
      '<span>' + (e.hasVideo ? 'com vídeo' : e.noVideo ? 'sem vídeo' : 'falta o vídeo') + '</span></div>' +
      '<button class="btn ghost icon more" aria-label="Mais opções">' + I.more + '</button></div>');
    el.onclick = async ev => {
      if (ev.target.closest('.more')) return;
      if (await openSafe(e.id)) UI.go('analise');
    };
    el.onkeydown = ev => { if (ev.key === 'Enter') el.click(); };
    $('.more', el).onclick = ev => {
      ev.stopPropagation();
      UI.ctxMenu(ev.clientX, ev.clientY, [
        { label: 'Abrir', icon: 'analysis', onClick: () => el.click() },
        { label: 'Dados da partida', icon: 'edit', onClick: () => editProject(e.id) },
        { label: 'Exportar projeto (.ozzy)', icon: 'download', onClick: () => exportProject(e.id) },
        { label: 'Restaurar versão anterior…', icon: 'undo', onClick: () => restoreDialog(e.id) },
        { sep: 1 },
        { label: 'Excluir partida', icon: 'trash', danger: true, onClick: async () => {
          if (await UI.confirmBox('Excluir partida', 'Excluir "' + e.title + '" e todos os lances codificados? O arquivo de vídeo não é apagado.', 'Excluir', true) && await S.deleteProject(e.id)) { render(); UI.updateRail(); }
        } }
      ]);
    };
    return el;
  }

  function render() {
    const list = $('.lib-list', root);
    const comps = [...new Set(S.lib.projects.map(p => p.competition).filter(Boolean))].sort();
    const sel = $('[name=comp]', root);
    sel.innerHTML = '<option value="">Todas as competições</option>' + comps.map(c => '<option' + (c === comp ? ' selected' : '') + '>' + U.esc(c) + '</option>').join('');
    let items = S.lib.projects.slice();
    const ss = $('[name=sport]', root);
    ss.innerHTML = '<option value="">Todos os esportes</option>' + SP.LIST.map(s => '<option value="' + s + '"' + (s === sportF ? ' selected' : '') + '>' + SP.get(s).name + '</option>').join('');
    if (sportF) items = items.filter(p => (p.sport || 'futebol') === sportF);
    if (comp) items = items.filter(p => p.competition === comp);
    if (q) { const qq = q.toLowerCase(); items = items.filter(p => [p.title, p.competition, p.season, (S.team(p.homeTeamId) || {}).name, (S.team(p.awayTeamId) || {}).name].join(' ').toLowerCase().includes(qq)); }
    list.innerHTML = '';
    if (!S.lib.projects.length) {
      list.appendChild(h('<div class="empty"><h3>Nenhuma partida ainda</h3><p>Crie uma partida de futebol, futsal, basquete ou vôlei, escolha o vídeo e comece a codificar com o painel pronto do esporte.</p><button class="btn primary">' + I.plus + 'Nova partida</button></div>'));
      $('.empty .btn', list).onclick = newProject; return;
    }
    if (!items.length) { list.appendChild(h('<div class="empty">Nenhuma partida corresponde à busca.</div>')); return; }
    const groups = U.groupBy(items.sort((a, b) => (b.date || '').localeCompare(a.date || '')), p => (p.season || 'Sem temporada') + (p.competition ? ' · ' + p.competition : ''));
    for (const [g, arr] of groups) {
      const sec = h('<section class="season"><h2>' + U.esc(g) + '</h2><div class="matches"></div></section>');
      arr.forEach(e => $('.matches', sec).appendChild(card(e)));
      list.appendChild(sec);
    }
  }

  UI.registerView('inicio', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="page"><div class="page-head"><div><h1>Partidas</h1><p>Cada partida guarda o vídeo, os lances codificados, as escalações e os desenhos.</p></div>' +
        '<button class="btn" data-imp>' + I.upload + 'Importar projeto</button><button class="btn primary" data-new>' + I.plus + 'Nova partida</button></div>' +
        '<div class="lib-toolbar"><input class="input" name="q" placeholder="Buscar por equipe, competição ou título"><select class="input" name="sport" style="width:auto"></select><select class="input" name="comp" style="width:auto"></select></div>' +
        '<div class="lib-list"></div></div>';
      $('[data-new]', el).onclick = newProject;
      $('[name=sport]', el).onchange = e => { sportF = e.target.value; render(); };
      $('[data-imp]', el).onclick = importProject;
      $('[name=q]', el).oninput = e => { q = e.target.value; render(); };
      $('[name=comp]', el).onchange = e => { comp = e.target.value; render(); };
    },
    show() { render(); }
  });
  Ozzy.home = { badge, sportOpts, openSafe, restoreDialog, newProject, editProject, exportProject, importProject, render };
})();
