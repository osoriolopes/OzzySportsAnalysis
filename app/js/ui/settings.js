/* Ajustes, atalhos e "sobre" */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, B = Ozzy.bridge, M = Ozzy.model;
  const { h, $, $$, I } = UI;
  let root, aSport = '';
  const SHORTCUTS = [
    ['Espaço', 'Reproduzir / pausar'], ['← / →', 'Quadro anterior / próximo'], ['Alt + ← / →', 'Voltar / avançar o salto curto'], ['Shift + ← / →', 'Voltar / avançar o salto longo'],
    ['↑ / ↓', 'Mais rápido / mais lento (0,1× a 4×)'], ['Teclas do painel', 'Codificar o botão (veja a letra no canto do botão)'], ['Tab', 'Trocar a equipe dos lances'],
    ['Enter', 'Reproduzir o lance selecionado'], ['[ e ]', 'Início / fim do lance selecionado no ponto atual'], ['Delete', 'Excluir o lance (ou o desenho) selecionado'], ['Esc', 'Soltar a seleção'],
    ['Ctrl + Z / Ctrl + Y', 'Desfazer / refazer'], ['Ctrl + D', 'Ligar/desligar o modo desenho'], ['Ctrl + roda na timeline', 'Zoom da timeline'], ['Shift + clique no número', 'Marcar o receptor do passe'],
    ['Ctrl/Shift + clique na timeline', 'Selecionar vários lances']
  ];
  function shortcuts() {
    UI.modal({ title: 'Atalhos do teclado', size: 'wide', body: '<table class="t">' + SHORTCUTS.map(([k, d]) => '<tr><td style="width:240px"><b class="num">' + U.esc(k) + '</b></td><td>' + U.esc(d) + '</td></tr>').join('') + '</table>' });
  }
  function about() {
    UI.modal({ title: 'OzzySportsAnalysis', size: 'wide', body: '<div class="row" style="gap:16px;align-items:flex-start"><img src="assets/logo.svg" style="width:72px" alt=""><div><p style="margin-top:0"><b>OzzySportsAnalysis</b> — análise de vídeo de futebol, futsal, basquete e vôlei: codificação de lances, timeline, Matrix, números, campo, playlists, desenhos e relatórios.</p><p class="muted">Versão ' + U.esc(B.version || '') + '. Funciona sem internet. Os dados ficam neste computador.</p><button class="btn primary">' + I.heart + 'Ajude nosso trabalho</button></div></div>',
      onOpen: (b, close) => { $('button.primary', b).onclick = () => { close(); UI.donate(); }; } });
  }
  function render() {
    const s = S.lib.settings, el = $('.set', root);
    if (!aSport) aSport = S.project ? S.sport() : 'futebol';
    el.innerHTML = '<div class="card" style="display:flex;flex-direction:column;gap:12px"><h2>Geral</h2>' +
      '<label class="f"><span>Aparência</span><select class="input" name="theme"><option value="dark">Escura (sala de análise)</option><option value="light">Clara</option></select></label>' +
      '<div class="grid2"><label class="f"><span>Salto curto (s) — Alt + setas</span><input class="input" type="number" min="1" name="skipShort"></label><label class="f"><span>Salto longo (s) — Shift + setas</span><input class="input" type="number" min="1" name="skipLong"></label></div>' +
      '<div class="grid2"><label class="f"><span>Botões novos: segundos antes do clique</span><input class="input" type="number" min="0" step="0.5" name="defaultLead"></label><label class="f"><span>Botões novos: segundos depois</span><input class="input" type="number" min="0" step="0.5" name="defaultLag"></label></div>' +
      '<label class="chk"><input type="checkbox" name="autoBackup"> Cópia de segurança automática das partidas (a cada 10 min, guarda as 10 últimas)</label></div>' +
      '<div class="card" style="display:flex;flex-direction:column;gap:12px"><div class="row"><h2 style="flex:1">Análise</h2><select class="input" name="asport" style="width:auto" title="Esporte destas opções">' + Ozzy.home.sportOpts(aSport) + '</select></div>' +
      '<label class="f"><span>Códigos que contam como finalização (xG), separados por vírgula</span><input class="input" name="xgCodes"></label>' +
      '<label class="f"><span>Códigos de passe (rede de passes)</span><input class="input" name="passCodes"></label>' +
      '<div class="grid2"><label class="f"><span>Labels de acerto (relatórios)</span><input class="input" name="okLabels"></label><label class="f"><span>Labels de erro</span><input class="input" name="badLabels"></label></div>' +
      '<p class="muted small" style="margin:0">A posse de bola soma os botões do tipo "Cronômetro" que têm equipe fixa (mandante ou visitante), com qualquer nome.</p>' +
      '<div class="grid2"><label class="f"><span>Mapa de calor — colunas</span><input class="input" type="number" min="2" max="20" name="gc"></label><label class="f"><span>Mapa de calor — linhas</span><input class="input" type="number" min="2" max="12" name="gr"></label></div></div>' +
      '<div class="card" style="display:flex;flex-direction:column;gap:10px"><h2>Ajuda</h2><div class="row wrap"><button class="btn" data-keys>' + I.keyboard + 'Atalhos do teclado</button><button class="btn" data-about>Sobre</button><button class="btn primary" data-donate>' + I.heart + 'Ajude nosso trabalho</button></div></div>' +
      '<div class="card" style="display:flex;flex-direction:column;gap:10px"><h2>Dados</h2><p class="muted small" style="margin:0">' + S.lib.projects.length + ' partidas, ' + S.lib.teams.length + ' equipes, ' + S.lib.dashboards.length + ' painéis, ' + S.lib.playlists.length + ' playlists.</p>' +
      '<div class="row wrap"><button class="btn" data-backup>' + I.download + 'Salvar cópia de toda a biblioteca</button><button class="btn" data-restore>' + I.upload + 'Restaurar cópia</button><button class="btn danger" data-resetdash>Restaurar o painel padrão</button></div></div>';
    const g = n => $('[name=' + n + ']', el);
    g('theme').value = s.theme; g('skipShort').value = s.skipShort; g('skipLong').value = s.skipLong; g('autoBackup').checked = s.autoBackup;
    g('defaultLead').value = s.defaultLead; g('defaultLag').value = s.defaultLag; g('okLabels').value = s.okLabels.join(', '); g('badLabels').value = s.badLabels.join(', ');
    g('defaultLead').onchange = e => { s.defaultLead = Math.max(0, +e.target.value || 0); S.saveLib(); };
    g('defaultLag').onchange = e => { s.defaultLag = Math.max(0, +e.target.value || 0); S.saveLib(); };
    g('okLabels').onchange = e => { s.okLabels = e.target.value.split(',').map(x => x.trim()).filter(Boolean); S.saveLib(); };
    g('badLabels').onchange = e => { s.badLabels = e.target.value.split(',').map(x => x.trim()).filter(Boolean); S.saveLib(); };
    const ss = S.sportSettings(aSport);
    g('asport').onchange = e => { aSport = e.target.value; render(); };
    g('xgCodes').value = ss.xgCodes.join(', '); g('passCodes').value = ss.passCodes.join(', '); g('gc').value = s.fieldGrid.cols; g('gr').value = s.fieldGrid.rows;
    const list = v => v.split(',').map(x => x.trim()).filter(Boolean);
    g('theme').onchange = e => { s.theme = e.target.value; document.documentElement.dataset.theme = s.theme; S.saveLib(); };
    g('skipShort').onchange = e => { s.skipShort = +e.target.value || 2; S.saveLib(); };
    g('skipLong').onchange = e => { s.skipLong = +e.target.value || 10; S.saveLib(); };
    g('autoBackup').onchange = e => { s.autoBackup = e.target.checked; S.saveLib(); };
    g('xgCodes').onchange = e => { ss.xgCodes = list(e.target.value); S.saveLib(); };
    g('passCodes').onchange = e => { ss.passCodes = list(e.target.value); S.saveLib(); };
    g('gc').onchange = e => { s.fieldGrid.cols = U.clamp(+e.target.value || 6, 2, 20); S.saveLib(); };
    g('gr').onchange = e => { s.fieldGrid.rows = U.clamp(+e.target.value || 4, 2, 12); S.saveLib(); };
    $('[data-keys]', el).onclick = shortcuts; $('[data-about]', el).onclick = about; $('[data-donate]', el).onclick = UI.donate;
    $('[data-backup]', el).onclick = () => UI.attempt('A cópia não foi feita', async () => {
      const projects = await S.allProjects();
      const media = {}; // narrações e imagens das playlists vão junto (ficam em arquivos próprios fora da biblioteca)
      for (const ref of new Set(S.mediaRefs())) { try { const b64 = await B.mediaRead(ref); if (b64) media[ref] = b64; } catch (e) { } }
      const lost = S.lib.projects.length - projects.length;
      const out = await B.saveFile('ozzysportsanalysis-biblioteca-' + U.today() + '.ozzylib', JSON.stringify({ kind: 'ozzy-library', lib: S.lib, projects, media }));
      if (out) UI.toast('Cópia salva com ' + projects.length + (projects.length === 1 ? ' partida' : ' partidas') + (lost ? '. ' + lost + (lost > 1 ? ' danificadas ficaram' : ' danificada ficou') + ' de fora.' : ''), lost ? 'err' : '');
    });
    $('[data-restore]', el).onclick = async () => {
      const f = await B.openFile('json'); if (!f.length) return;
      try {
        const d = JSON.parse(await B.readText(f[0].path)); if (d.kind !== 'ozzy-library') throw new Error('o arquivo não é uma cópia da biblioteca');
        if (!await UI.confirmBox('Restaurar cópia', 'Juntar as partidas, equipes, painéis e playlists da cópia com os atuais? Itens com o mesmo identificador serão substituídos pela versão da cópia.', 'Restaurar')) return;
        for (const [ref, b64] of Object.entries(d.media || {})) {
          try { if (/^midia\/[\w.\-]+$/.test(ref)) await B.mediaSave(ref.slice(6), Uint8Array.from(atob(b64), c => c.charCodeAt(0))); } catch (e) { }
        }
        S.sanitizeLib(d.lib); let bad = 0;
        for (const p of d.projects || []) {
          try {
            S.upgrade(p); S.deleted.delete(p.id);
            if (S.project && S.project.id === p.id) { S.replaceProject(p); await S.flush(); } // a partida aberta passa a ser a restaurada
            else { S.cache.delete(p.id); await S.saveProject(p); }
          } catch (e) { bad++; console.warn(e); }
        }
        for (const k of ['teams', 'dashboards', 'playlists', 'boards']) for (const x of d.lib[k] || []) { const i = S.lib[k].findIndex(y => y.id === x.id); if (i >= 0) S.lib[k][i] = x; else S.lib[k].push(x); }
        S.indexPlayers(); await S.saveLibNow(); UI.toast('Cópia restaurada: ' + ((d.projects || []).length - bad) + ' partidas' + (bad ? '. ' + bad + ' não puderam ser restauradas.' : ''), bad ? 'err' : ''); render();
      } catch (e) { UI.toast('Não foi possível restaurar: ' + e.message, 'err'); }
    };
    $('[data-resetdash]', el).onclick = async () => {
      const d = M.dashboardFor(aSport);
      if (!await UI.confirmBox('Restaurar o painel padrão', 'Recriar o painel "' + d.name + '" como veio no programa? Seus outros painéis não mudam. (O esporte é o escolhido em Análise, acima.)', 'Restaurar')) return;
      const i = S.lib.dashboards.findIndex(x => x.id === d.id);
      if (i >= 0) S.lib.dashboards[i] = d; else S.lib.dashboards.unshift(d);
      S.saveLib(); S.emit('dash'); UI.toast('Painel padrão restaurado');
    };
  }
  UI.registerView('ajustes', {
    init(el) { root = el; el.innerHTML = '<div class="page" style="max-width:820px"><div class="page-head"><div><h1>Ajustes</h1></div></div><div class="set" style="display:flex;flex-direction:column;gap:14px"></div></div>'; },
    show() { render(); }
  });
  Ozzy.settings = { shortcuts, about };
})();
