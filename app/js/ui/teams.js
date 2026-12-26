/* Tela "Equipes": elencos com foto, número e posição; escalação e substituições da partida aberta */
(function () {
  const U = Ozzy.util, S = Ozzy.store, UI = Ozzy.ui, B = Ozzy.bridge, M = Ozzy.model, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  let root, selId = null, showOut = false, showArchived = false, sportF = '';

  function photoStyle(p) { const s = U.safeImage(p.photo); return s ? 'background-image:url(' + s + ')' : ''; }

  function render() {
    if (!selId || !S.team(selId) || (sportF && S.team(selId).sport !== sportF)) { const f = S.lib.teams.find(t => !sportF || t.sport === sportF); selId = f && f.id; }
    const list = $('.tlist', root);
    list.innerHTML = '';
    const nArch = S.lib.teams.filter(t => t.archived).length;
    const fs = h('<select class="input" style="margin:4px 4px 8px;width:calc(100% - 8px)"><option value="">Todos os esportes</option>' + SP.LIST.map(s => '<option value="' + s + '"' + (s === sportF ? ' selected' : '') + '>' + SP.get(s).name + '</option>').join('') + '</select>');
    fs.onchange = e => { sportF = e.target.value; selId = null; render(); }; list.appendChild(fs);
    let lastSport = null;
    for (const t of S.lib.teams.slice().sort((a, b) => SP.LIST.indexOf(a.sport) - SP.LIST.indexOf(b.sport))) {
      if (t.archived && !showArchived && t.id !== selId) continue;
      if (sportF && t.sport !== sportF) continue;
      if (!sportF && t.sport !== lastSport) { lastSport = t.sport; list.appendChild(h('<div class="small muted" style="padding:8px 10px 2px;font-weight:600">' + SP.get(t.sport).name + '</div>')); }
      const it = h('<div class="listitem' + (t.id === selId ? ' on' : '') + '"><i class="kit" style="background:' + t.color + '"></i><span style="flex:1">' + U.esc(t.name) + '</span><span class="muted small">' + t.players.length + '</span></div>');
      it.onclick = () => { selId = t.id; render(); };
      list.appendChild(it);
    }
    if (nArch) { const tg = h('<label class="chk small" style="padding:6px 10px"><input type="checkbox"' + (showArchived ? ' checked' : '') + '> Mostrar equipes arquivadas (' + nArch + ')</label>'); tg.querySelector('input').onchange = e => { showArchived = e.target.checked; render(); }; list.appendChild(tg); }
    const t = S.team(selId), ed = $('.tedit', root);
    if (!t) { ed.innerHTML = '<div class="empty">Crie uma equipe para cadastrar o elenco.</div>'; return; }
    ed.innerHTML = '<div class="card" style="margin-bottom:12px"><div class="grid3" style="grid-template-columns:1fr 2fr 1fr auto auto;align-items:end">' +
      '<label class="f"><span>Esporte</span><select class="input" name="sport">' + SP.LIST.map(s => '<option value="' + s + '"' + (s === t.sport ? ' selected' : '') + '>' + SP.get(s).name + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Nome da equipe</span><input class="input" name="name" value="' + U.esc(t.name) + '"></label>' +
      '<label class="f"><span>Sigla</span><input class="input" name="short" maxlength="4" value="' + U.esc(t.short || '') + '"></label>' +
      '<label class="f"><span>Cor</span><input type="color" name="color" value="' + t.color + '" style="width:46px;height:34px;border:0;background:none"></label>' +
      '<label class="f"><span>Número</span><input type="color" name="color2" value="' + (t.color2 || '#ffffff') + '" style="width:46px;height:34px;border:0;background:none"></label></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn" data-add>' + I.plus + 'Jogador</button><button class="btn" data-bulk>' + I.list + 'Colar elenco</button><span class="spacer"></span>' +
      '<button class="btn' + (t.archived ? '' : ' danger') + '" data-del>' + (t.archived ? 'Desarquivar equipe' : I.trash + 'Arquivar equipe') + '</button></div></div><div class="players"></div>';
    const bind = (n, k) => { $('[name=' + n + ']', ed).onchange = e => { t[k] = e.target.value; S.indexPlayers(); S.saveLib(); render(); S.emit('teams'); }; };
    bind('name', 'name'); bind('sport', 'sport'); bind('short', 'short'); bind('color', 'color'); bind('color2', 'color2');
    $('[data-add]', ed).onclick = () => { t.players.push(M.newPlayer('Novo jogador', '', '')); S.indexPlayers(); S.saveLib(); render(); S.emit('teams'); };
    $('[data-bulk]', ed).onclick = async () => {
      const r = await UI.modal({ title: 'Colar elenco', body: '<p class="muted small" style="margin:0">Um jogador por linha: número, nome e posição (separados por ponto e vírgula, tabulação ou traço). Ex.: <b>9; Pedro; ' + U.esc(SP.get(t.sport).positions[SP.get(t.sport).positions.length - 1]) + '</b></p><textarea class="input" rows="12"></textarea><label class="chk"><input type="checkbox"> Quem não estiver na lista sai do elenco</label><p class="muted small" style="margin:0">Jogadores já cadastrados (mesmo nome, ou mesmo número e nome parecido) são atualizados, sem perder os lances das partidas antigas. Quem sai do elenco fica guardado e pode voltar.</p>',
        buttons: [{ label: 'Cancelar', value: null }, { label: 'Adicionar', primary: true, onClick: b => ({ text: $('textarea', b).value, replace: $('input', b).checked }) }] });
      if (!r) return;
      const ps = r.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
        const parts = l.split(/\s*[;\t]\s*|\s+-\s+/);
        if (parts.length === 1) { const m = l.match(/^(\d+)\s+(.*)$/); return m ? { name: m[2], number: m[1], pos: '' } : { name: l, number: '', pos: '' }; }
        return /^\d+$/.test(parts[0]) ? { name: parts[1] || '', number: parts[0], pos: parts[2] || '' } : { name: parts[0], number: parts[1] || '', pos: parts[2] || '' };
      });
      const before = new Set(t.players.map(p => p.id));
      t.players = M.mergeRoster(t.players, ps, r.replace);
      const novos = t.players.filter(p => !before.has(p.id)).length, saiu = t.players.filter(p => p.out).length;
      S.indexPlayers(); S.saveLib(); render(); S.emit('teams');
      UI.toast((ps.length - novos) + ' atualizados, ' + novos + ' novos' + (r.replace ? ', ' + saiu + ' fora do elenco' : ''));
    };
    $('[data-del]', ed).onclick = async () => {
      if (t.archived) { t.archived = false; S.saveLib(); render(); S.emit('teams'); UI.toast('"' + t.name + '" voltou para a lista de equipes'); return; }
      if (S.lib.teams.filter(x => !x.archived).length <= 1) return UI.toast('Mantenha pelo menos uma equipe');
      if (!await UI.confirmBox('Arquivar equipe', 'Arquivar "' + t.name + '"? Ela sai das listas, mas os nomes dos jogadores continuam nas partidas antigas. Dá para trazer de volta em "Mostrar equipes arquivadas".', 'Arquivar')) return;
      t.archived = true; selId = null; S.saveLib(); render(); S.emit('teams');
    };
    const grid = $('.players', ed);
    ed.appendChild(h('<datalist id="dl-pos">' + SP.get(t.sport).positions.map(x => '<option value="' + U.esc(x) + '">').join('') + '</datalist>'));
    const outN = t.players.filter(p => p.out).length;
    if (outN) { const tg = h('<label class="chk small" style="grid-column:1/-1"><input type="checkbox"' + (showOut ? ' checked' : '') + '> Mostrar quem saiu do elenco (' + outN + ')</label>'); $('input', tg).onchange = e => { showOut = e.target.checked; render(); }; grid.appendChild(tg); }
    t.players.forEach((p, ix) => {
      if (p.out && !showOut) return;
      const c = h('<div class="pcard"' + (p.out ? ' style="opacity:.55"' : '') + '><div class="ph" title="Trocar foto" style="' + photoStyle(p) + '">' + (p.photo ? '' : U.esc(p.number || '?')) + '</div>' +
        '<div class="fields"><input class="input num" name="number" value="' + U.esc(p.number) + '" aria-label="Número"><input class="input" name="name" value="' + U.esc(p.name) + '" aria-label="Nome">' +
        '<span></span><input class="input" name="pos" list="dl-pos" value="' + U.esc(p.pos || '') + '" placeholder="Posição" aria-label="Posição"></div>' +
        '<div style="display:flex;flex-direction:column"><button class="btn ghost icon" data-up title="Subir">' + I.stepb.replace('M15 6l-6 6 6 6', 'M6 15l6-6 6 6') + '</button>' + (p.out ? '<button class="btn ghost sm" data-back title="Voltar ao elenco">Voltar</button>' : '<button class="btn ghost icon" data-rm title="Tirar do elenco">' + I.trash + '</button>') + '</div></div>');
      ['number', 'name', 'pos'].forEach(k => { $('[name=' + k + ']', c).onchange = e => { p[k] = e.target.value; S.indexPlayers(); S.saveLib(); S.emit('teams'); }; });
      $('.ph', c).onclick = async () => {
        const f = await B.openFile('image'); if (!f.length) return;
        p.photo = await shrinkPhoto(await B.readDataURL(f[0].path)); S.indexPlayers(); S.saveLib(); render();
      };
      if ($('[data-rm]', c)) $('[data-rm]', c).onclick = async () => {
        if (!await UI.confirmBox('Tirar do elenco', 'Tirar ' + (p.number ? p.number + ' · ' : '') + p.name + ' do elenco? Os lances dele nas partidas continuam com o nome. Ele fica guardado em "Mostrar quem saiu do elenco" e pode voltar.', 'Tirar do elenco')) return;
        p.out = true; S.indexPlayers(); S.saveLib(); render(); S.emit('teams');
      };
      if ($('[data-back]', c)) $('[data-back]', c).onclick = () => { p.out = false; S.indexPlayers(); S.saveLib(); render(); S.emit('teams'); };
      $('[data-up]', c).onclick = () => { // troca com o jogador visível de cima (ignora quem saiu do elenco, se escondido)
        let j = ix - 1; while (j >= 0 && t.players[j].out && !showOut) j--;
        if (j < 0) return;
        const tmp = t.players[j]; t.players[j] = t.players[ix]; t.players[ix] = tmp; S.saveLib(); render(); S.emit('teams');
      };
      grid.appendChild(c);
    });
    renderLineup();
  }

  function shrinkPhoto(dataURL) {
    return new Promise(res => {
      const img = new Image(); img.onload = () => {
        const s = 160, c = document.createElement('canvas'); c.width = c.height = s;
        const k = Math.max(s / img.width, s / img.height), w = img.width * k, hh = img.height * k;
        c.getContext('2d').drawImage(img, (s - w) / 2, (s - hh) / 2, w, hh); res(c.toDataURL('image/jpeg', 0.85));
      }; img.onerror = () => res(''); img.src = dataURL;
    });
  }

  /* escalação da partida aberta */
  function renderLineup() {
    const box = $('.lineup', root);
    const p = S.project;
    if (!p) { box.innerHTML = '<p class="muted small">Abra uma partida para definir a escalação e as substituições.</p>'; return; }
    box.innerHTML = '<h3 style="margin-bottom:8px">Escalação — ' + U.esc(p.title) + '</h3><p class="muted small" style="margin:0 0 8px">Marque quem jogou. No painel de codificação aparecem só os relacionados (ou o elenco inteiro, se ninguém estiver marcado).</p><div class="grid2"></div>' +
      '<h3 style="margin:14px 0 6px">Substituições</h3><div class="subs"></div><button class="btn sm" data-sub>' + I.plus + 'Registrar substituição no tempo atual</button>';
    const g = $('.grid2', box);
    for (const side of ['home', 'away']) {
      const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId);
      const col = h('<div><b class="small">' + U.esc(t ? t.name : side) + '</b><div style="display:flex;flex-direction:column;gap:2px;margin-top:6px;max-height:300px;overflow:auto"></div></div>');
      if (t) for (const pl of t.players.filter(x => !x.out || p.lineup[side].includes(x.id))) {
        const on = p.lineup[side].includes(pl.id);
        const r = h('<label class="chk small"><input type="checkbox"' + (on ? ' checked' : '') + '> <span class="num" style="width:22px;text-align:right">' + U.esc(pl.number) + '</span> ' + U.esc(pl.name) + '</label>');
        $('input', r).onchange = e => S.mutate('Escalação', pr => { const l = pr.lineup[side]; if (e.target.checked) { if (!l.includes(pl.id)) l.push(pl.id); } else pr.lineup[side] = l.filter(x => x !== pl.id); });
        $('div', col).appendChild(r);
      }
      g.appendChild(col);
    }
    const subs = $('.subs', box);
    subs.innerHTML = p.subs.length ? '' : '<p class="muted small" style="margin:0 0 6px">Nenhuma substituição registrada.</p>';
    p.subs.forEach((s, ix) => {
      const r = h('<div class="row small" style="margin-bottom:4px"><span class="num">' + U.fmtTime(s.t) + '</span><span>' + (s.team === 'home' ? 'Casa' : 'Visitante') + ': sai <b>' + U.esc(S.playerLabel(s.out)) + '</b>, entra <b>' + U.esc(S.playerLabel(s.in)) + '</b></span><button class="btn ghost icon sm">' + I.trash + '</button></div>');
      $('button', r).onclick = () => { S.mutate('Substituição', pr => pr.subs.splice(ix, 1)); renderLineup(); };
      subs.appendChild(r);
    });
    $('[data-sub]', box).onclick = () => Ozzy.teams.addSub();
  }

  async function addSub() {
    const p = S.project; if (!p) return;
    const opts = side => { const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); return t ? t.players.filter(pl => !pl.out).map(pl => '<option value="' + pl.id + '">' + U.esc(pl.number + ' · ' + pl.name) + '</option>').join('') : ''; };
    const body = h('<div style="display:flex;flex-direction:column;gap:10px"><div class="seg" role="group"><button aria-pressed="true" data-s="home">' + U.esc(S.teamName('home')) + '</button><button aria-pressed="false" data-s="away">' + U.esc(S.teamName('away')) + '</button></div><div class="grid2"><label class="f"><span>Sai</span><select class="input" name="out"></select></label><label class="f"><span>Entra</span><select class="input" name="in"></select></label></div></div>');
    let side = 'home';
    const fill = () => { $('[name=out]', body).innerHTML = opts(side); $('[name=in]', body).innerHTML = opts(side); $$('.seg button', body).forEach(b => b.setAttribute('aria-pressed', b.dataset.s === side)); };
    $$('.seg button', body).forEach(b => b.onclick = () => { side = b.dataset.s; fill(); }); fill();
    const r = await UI.modal({ title: 'Substituição', body, buttons: [{ label: 'Cancelar', value: null }, { label: 'Registrar', primary: true, onClick: b => ({ out: $('[name=out]', b).value, in: $('[name=in]', b).value }) }] });
    if (!r) return;
    const t = Ozzy.workspace && Ozzy.workspace.player ? Ozzy.workspace.player.time() : 0;
    S.mutate('Substituição', pr => {
      pr.subs.push({ t, team: side, out: r.out, in: r.in });
      const l = pr.lineup[side]; if (l.length && !l.includes(r.in)) l.push(r.in); // sem escalação marcada, vale o elenco inteiro
      const M2 = Ozzy.model; const inst = M2.newInstance({ code: 'Substituição', start: Math.max(0, t - 1), end: t + 3, t, team: side, player: r.in, player2: r.out, timeline: pr.activeTimeline, note: 'Sai ' + S.playerLabel(r.out) + ', entra ' + S.playerLabel(r.in) });
      M2.ensureRow(pr, 'Substituição', '#64748B'); pr.instances.push(inst);
    });
    UI.toast('Substituição registrada'); if (root) renderLineup();
  }

  UI.registerView('equipes', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="page"><div class="page-head"><div><h1>Equipes</h1><p>Elencos usados nas partidas. Os jogadores aparecem no painel para associar cada lance a quem participou.</p></div>' +
        '<button class="btn primary" data-new>' + I.plus + 'Nova equipe</button></div><div class="teams-l"><div><div class="card" style="padding:6px"><div class="tlist"></div></div><div class="card lineup" style="margin-top:12px"></div></div><div class="tedit"></div></div></div>';
      $('[data-new]', el).onclick = () => { const t = M.newTeam('Nova equipe', M.PALETTE[S.lib.teams.length % M.PALETTE.length], sportF || (S.project ? S.sport() : 'futebol')); S.lib.teams.push(t); selId = t.id; S.indexPlayers(); S.saveLib(); render(); };
      S.on('project', () => { if (UI.current() === 'equipes') renderLineup(); });
    },
    show() { render(); }
  });
  Ozzy.teams = { addSub, shrinkPhoto };
})();
