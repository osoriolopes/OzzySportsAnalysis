/* OzzySportsAnalysis — estado do programa: biblioteca, projeto aberto, desfazer/refazer, gravação automática */
(function () {
  const U = Ozzy.util, M = Ozzy.model, B = Ozzy.bridge, SP = Ozzy.sports, H = Ozzy.history;
  /* códigos de finalização e de passe de cada esporte (futebol usa os campos antigos de Ajustes) */
  const SPORT_DEFAULTS = {
    futsal: { xgCodes: ['Finalização', 'Gol', 'Pênalti', 'Tiro livre direto (10 m)'], passCodes: ['Passe', 'Passe progressivo', 'Paralela', 'Diagonal', 'Saída de bola', 'Assistência'] },
    basquete: { xgCodes: [], passCodes: ['Assistência'] },
    volei: { xgCodes: [], passCodes: ['Levantamento'] }
  };
  const listeners = {};
  const S = {
    lib: null, project: null, dash: null, selectedId: null, dirty: false,
    undoStack: [], redoStack: [], cache: new Map(),
    on(ev, cb) { (listeners[ev] = listeners[ev] || []).push(cb); },
    emit(ev, data) { (listeners[ev] || []).forEach(cb => { try { cb(data); } catch (e) { console.error(e); } }); },

    /** carrega a biblioteca. Se o arquivo estiver danificado e sem cópia anterior, NÃO cria uma vazia por cima:
     *  lança o erro para a tela de recuperação decidir (onCorrupt). */
    async init(onCorrupt) {
      let lib;
      try { lib = await B.dataGet('library'); }
      catch (e) {
        if (!onCorrupt || !(await onCorrupt(e))) throw e;
        lib = null; S.rebuilt = true;
      }
      if (!lib) {
        lib = { version: 1, teams: M.defaultTeams(), dashboards: [M.defaultDashboard()], settings: M.defaultSettings(), projects: [], playlists: [], boards: [] };
        if (S.rebuilt) lib.projects = await S.rebuildIndex();
        await B.dataSet('library', lib);
      }
      S.sanitizeLib(lib);
      S.lib = lib;
      S.indexPlayers();
      S.recovered = await B.dataRecovered();
      S.migrateMedia();
    },
    /** narrações e imagens de playlists antigas (dentro da biblioteca) passam para arquivos próprios */
    async migrateMedia() {
      if (!B.isDesktop) return;
      let n = 0;
      for (const pl of S.lib.playlists) for (const it of pl.items) for (const k of ['narration', 'img']) {
        const v = it[k]; if (!v || !/^data:/.test(v)) continue;
        try {
          const m = v.match(/^data:([\w\/+.-]+)[^,]*;base64,(.*)$/); if (!m) continue;
          const ext = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[m[1]] || (k === 'img' ? 'png' : 'webm');
          const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
          it[k] = await B.mediaSave((it.id || U.uid('it')) + '-' + k + '.' + ext, bytes); n++;
        } catch (e) { console.error(e); }
      }
      if (n) await S.saveLibNow();
      // arquivos de mídia que nenhuma playlist usa mais (narração regravada, item ou playlist apagada) são removidos
      // por segurança: não limpa se a biblioteca acabou de ser recuperada, e só apaga o que está sem uso há mais de 2 dias
      if (S.rebuilt || (S.recovered && S.recovered.includes('library'))) return;
      const used = new Set(S.mediaRefs()), old = Date.now() - 2 * 86400000;
      for (const f of await B.mediaList()) if (f && !used.has(f.ref) && f.mtime < old) B.mediaDelete(f.ref);
    },
    /** arquivos "midia/..." usados pelas playlists */
    mediaRefs() { const out = []; for (const pl of S.lib.playlists) for (const it of pl.items) for (const k of ['narration', 'img']) if (/^midia\//.test(it[k] || '')) out.push(it[k]); return out; },
    sanitizeLib(lib) {
      lib.settings = Object.assign(M.defaultSettings(), lib.settings || {});
      lib.teams = (Array.isArray(lib.teams) ? lib.teams : []).map(M.sanitizeTeam).filter(Boolean);
      lib.dashboards = (Array.isArray(lib.dashboards) ? lib.dashboards : []).map(M.sanitizeDashboard).filter(Boolean);
      if (!lib.dashboards.length) lib.dashboards = [M.defaultDashboard()];
      // painéis prontos dos outros esportes (bibliotecas antigas só tinham o de futebol)
      lib.builtins = lib.builtins || {};
      for (const s of SP.LIST) {
        const id = SP.get(s).dashboardId;
        if (!lib.builtins[id] && !lib.dashboards.find(d => d.id === id)) lib.dashboards.push(M.dashboardFor(s));
        lib.builtins[id] = 1; // excluído pelo usuário depois disso: não volta sozinho
      }
      lib.settings.bySport = lib.settings.bySport && typeof lib.settings.bySport === 'object' ? lib.settings.bySport : {};
      lib.playlists = (Array.isArray(lib.playlists) ? lib.playlists : []).map(M.sanitizePlaylist).filter(Boolean);
      lib.boards = Array.isArray(lib.boards) ? lib.boards : []; lib.projects = Array.isArray(lib.projects) ? lib.projects : [];
      return lib;
    },
    /** reencontra as partidas pelos arquivos (quando a biblioteca precisou ser recriada) */
    async rebuildIndex() {
      const out = [];
      for (const name of await B.dataList('project-')) {
        try { const p = await B.dataGet(name); if (p && p.id) out.push(S.indexEntry(S.upgrade(p))); } catch (e) { }
      }
      return out;
    },
    _libTimer: null, _libSaving: null,
    retryMs: 30000, // depois de uma falha ao gravar, tenta de novo sozinho neste intervalo
    saveLib(ms) { clearTimeout(S._libTimer); S._libTimer = setTimeout(() => S.saveLibNow().catch(() => { }), ms || 400); }, // a falha já foi avisada (save-error) e fica marcada para repetir
    /** uma cópia da biblioteca por dia (guarda as 10 últimas), além da versão anterior */
    async dailyLibBackup() {
      const d = new Date(), z = n => String(n).padStart(2, '0'), name = 'backups/library-' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
      if (S._libDay === name) return; S._libDay = name;
      const all = (await B.dataList('backups/library-')).sort();
      if (!all.includes(name)) await B.dataSet(name, S.lib);
      for (const old of all.concat(all.includes(name) ? [] : [name]).sort().slice(0, -10)) B.dataDelete(old);
    },
    saveLibNow() {
      S.dailyLibBackup().catch(() => { }); clearTimeout(S._libTimer); S._libTimer = null;
      return S._libSaving = B.dataSet('library', S.lib).catch(e => { if (!S._libTimer) S.saveLib(S.retryMs); S.emit('save-error', e); throw e; });
    },

    /* ---------- jogadores e equipes ---------- */
    _players: new Map(),
    indexPlayers() {
      S._players.clear();
      for (const t of S.lib.teams) for (const p of t.players) S._players.set(p.id, Object.assign({ teamId: t.id }, p));
    },
    team(id) { return S.lib.teams.find(t => t.id === id) || null; },
    player(id) { return S._players.get(id) || null; },
    playerLabel(id) { const p = S.player(id); return p ? (p.number !== '' ? p.number + ' · ' : '') + p.name : ''; },
    teamName(side, project) {
      project = project || S.project;
      if (!project) return side === 'home' ? 'Casa' : 'Visitante';
      const t = S.team(side === 'home' ? project.homeTeamId : project.awayTeamId);
      return t ? t.name : (side === 'home' ? 'Casa' : 'Visitante');
    },
    teamColor(side, project) {
      project = project || S.project;
      const t = project && S.team(side === 'home' ? project.homeTeamId : project.awayTeamId);
      return t ? t.color : (side === 'home' ? '#2FBF71' : '#3B82F6');
    },
    ctx(project) {
      project = project || S.project;
      return { periods: project ? project.periods : [], player: id => S.player(id), playerName: id => S.playerLabel(id),
        timelineName: id => { const t = project && project.timelines.find(t => t.id === id); return t ? t.name : ''; },
        isGoal: i => S.isGoal(i), points: i => S.points(i, project), pointTeam: i => S.pointTeam(i, project), geom: SP.geom(S.sport(project)) };
    },

    /* ---------- esporte ---------- */
    sport(p) { p = p === undefined ? S.project : p; return SP.sportOf(p); },
    profile(p) { return SP.get(S.sport(p)); },
    rules(p) { p = p === undefined ? S.project : p; return SP.rulesOf(p); },
    /** configurações de análise do esporte: códigos de xG e de passe, indicadores */
    sportSettings(sport) {
      sport = sport || S.sport();
      const st = S.lib.settings;
      if (sport === 'futebol') return st;
      const o = st.bySport[sport] = st.bySport[sport] || {};
      const d = SPORT_DEFAULTS[sport] || {};
      if (!Array.isArray(o.xgCodes)) o.xgCodes = (d.xgCodes || []).slice();
      if (!Array.isArray(o.passCodes)) o.passCodes = (d.passCodes || []).slice();
      return o;
    },
    /** botões "Placar" de todos os painéis (o painel da partida tem prioridade): nome → botão */
    scoreButtons(p) {
      p = p || S.project;
      const key = (p && p.dashboardId) || '';
      if (S._scoreBtns && S._scoreBtns.key === key) return S._scoreBtns.map;
      const map = new Map(), own = p ? S.dashboard(p.dashboardId) : null;
      for (const d of [own].concat(S.lib.dashboards)) if (d) for (const b of d.buttons) if (b.type === 'score' && !map.has(b.name)) map.set(b.name, b);
      S._scoreBtns = { key, map };
      return map;
    },
    /** pontos do lance no placar (basquete: 1, 2 ou 3; gol = 1) */
    points(i, p) { if (i && i.score != null) return +i.score || 0; const b = i && S.scoreButtons(p).get(i.code); return b ? (b.points || 1) : 0; },
    /** vôlei: equipe do ponto marcado por um botão "Placar" (Ponto Casa / Ponto Visitante) */
    pointTeam(i, p) { const b = i && S.scoreButtons(p).get(i.code); if (!b) return i && i.score > 0 && (i.team === 'home' || i.team === 'away') ? i.team : null; return b.team === 'home' || b.team === 'away' ? b.team : (i.team === 'home' || i.team === 'away' ? i.team : null); },
    /** ralis do vôlei (guardados até a próxima mudança da partida) */
    rallies(p) {
      p = p || S.project; if (!p) return { list: [], sets: [] };
      const sig = S._ver + ':' + p.id + ':' + p.instances.length + ':' + p.periods.length;
      if (S._rally && S._rally.p === p && S._rally.sig === sig) return S._rally.r;
      const r = SP.rallies(p, S.ctx(p)); S._rally = { p, sig, r }; return r;
    },
    /** relógio de jogo no momento t do vídeo: futebol "47'", futsal "12'", basquete "2ºQ 7:48", vôlei "S2 12–10" */
    clockLabel(t, p) {
      p = p || S.project; if (!p) return '';
      const s = S.sport(p), P = p.periods || [], O = Ozzy.ops;
      if (s === 'futebol' || !P.length) return O.gameClockLabel(t, P);
      const k = O.periodIndex(t, P);
      if (s === 'volei') {
        if (k < 0) return 'Antes';
        const sc = SP.setScoreAt(S.rallies(p), t, k); return 'S' + (k + 1) + ' ' + sc.home + '–' + sc.away;
      }
      if (k < 0) return "0'";
      const x = P[k], len = (x.len > 0 ? x.len : SP.periodTemplate(s, S.rules(p), k).len) * 60, end = SP.periodEnd(p, k);
      let el = t - x.start;
      if (end !== Infinity && end > x.start) el = (t - x.start) / (end - x.start) * len; // relógio parado: proporcional ao trecho do período no vídeo
      el = U.clamp(el, 0, len);
      if (s === 'basquete') { const left = Math.max(0, len - el); return (k < 4 ? (k + 1) + 'ºQ ' : 'P' + (k - 3) + ' ') + Math.floor(left / 60) + ':' + U.pad(Math.floor(left % 60)); }
      return Math.min(Math.floor(((x.base || 0) + el) / 60) + 1, Math.floor(((x.base || 0) + len) / 60)) + "'";
    },
    /** placar exibido: vôlei = sets e pontos de cada set */
    setsText(p) {
      p = p || S.project; if (!p || S.sport(p) !== 'volei') return '';
      return S.rallies(p).sets.filter(s => s.score.home + s.score.away).map(s => s.score.home + '–' + s.score.away).join(', ');
    },
    dashboard(id) { return S.lib.dashboards.find(d => d.id === id) || S.lib.dashboards[0]; },

    /* ---------- projetos ---------- */
    indexEntry(p) {
      return { id: p.id, sport: SP.sportOf(p), sets: S.setsText(p), title: p.title, competition: p.competition, season: p.season, date: p.date, homeTeamId: p.homeTeamId, awayTeamId: p.awayTeamId,
        homeScore: p.homeScore, awayScore: p.awayScore, count: p.instances.length, hasVideo: p.videos.length > 0, noVideo: p.noVideo, modified: p.modified };
    },
    async createProject(meta) {
      const p = M.newProject(meta);
      await B.dataSet('project-' + p.id, p);
      S.lib.projects.unshift(S.indexEntry(p)); await S.saveLibNow();
      return p;
    },
    async loadProject(id) {
      if (S.project && S.project.id === id) return S.project;
      if (S.cache.has(id)) return S.cache.get(id);
      const p = await B.dataGet('project-' + id); // lança erro se o arquivo estiver danificado e sem cópia
      if (p) { S.upgrade(p); S.cachePut(id, p); }
      return p;
    },
    upgrade(p) {
      M.sanitizeProject(p);
      p.rows = p.rows || []; p.instances = p.instances || []; p.playlists = p.playlists || []; p.periods = Array.isArray(p.periods) && p.periods.length ? p.periods : SP.initialPeriods(p.sport, SP.rulesOf(p));
      p.timelines = p.timelines && p.timelines.length ? p.timelines : [{ id: U.uid('tl'), name: 'Principal' }];
      if (!p.timelines.find(t => t.id === p.activeTimeline)) p.activeTimeline = p.timelines[0].id;
      for (const i of p.instances) { if (!i.timeline) i.timeline = p.timelines[0].id; i.labels = i.labels || []; }
      p.drawings = p.drawings || []; p.lineup = p.lineup || { home: [], away: [] }; p.subs = p.subs || [];
      p.videos = p.videos || [];
      return p;
    },
    /* guardas: funções chamadas antes de sair da partida aberta (cronômetros, captura ao vivo).
     * Uma guarda que devolve false cancela a troca. */
    guards: [],
    addGuard(fn) { S.guards.push(fn); },
    async canLeave(reason) { S.commitTyping(); for (const g of S.guards) if ((await g(reason)) === false) return false; return true; },
    /** nota ou campo que ainda está sendo digitado: confirma antes de salvar, trocar de partida ou fechar */
    commitTyping() { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); },
    async openProject(id) {
      if (S.project && S.project.id !== id && !(await S.canLeave('trocar'))) return null;
      await S.flush();
      const p = await S.loadProject(id);
      if (!p) throw new Error('Projeto não encontrado');
      S.project = p; S.cachePut(id, p);
      S.dash = S.dashboard(p.dashboardId);
      S.clearHistory(); S.selectedId = null;
      S.emit('project', p);
      B.setTitle(p.title + ' — OzzySportsAnalysis');
      return p;
    },
    async closeProject() {
      if (S.project && !(await S.canLeave('fechar'))) return false;
      await S.flush();
      S.project = null; S.selectedId = null; S.clearHistory();
      S.emit('project', null); B.setTitle('OzzySportsAnalysis');
      return true;
    },
    /** exclusão: encerra a partida sem salvar, espera gravações pendentes e só então apaga o arquivo */
    async deleteProject(id) {
      if (S.project && S.project.id === id) {
        if (!(await S.canLeave('excluir'))) return false;
        clearTimeout(S._autosave); S.dirty = false;
        S.project = null; S.selectedId = null; S.clearHistory();
        S.emit('project', null); B.setTitle('OzzySportsAnalysis');
      }
      S.deleted.add(id);
      await (S._saving[id] || Promise.resolve()).catch(() => { });
      await B.dataDelete('project-' + id);
      S.lib.projects = S.lib.projects.filter(p => p.id !== id); S.cache.delete(id);
      for (const b of await B.dataList('backups/' + id)) B.dataDelete(b); // cópias de segurança da partida excluída
      await S.saveLibNow();
      return true;
    },
    deleted: new Set(), _saving: {},
    /** partidas lidas ficam em memória, mas só as mais recentes (a aberta nunca sai) */
    cachePut(id, p) {
      S.cache.delete(id); S.cache.set(id, p);
      for (const k of S.cache.keys()) { if (S.cache.size <= 40) break; if (!S.project || k !== S.project.id) S.cache.delete(k); }
    },
    saveProject(p) {
      p = p || S.project; if (!p || S.deleted.has(p.id)) return Promise.resolve();
      const prev = S._saving[p.id] || Promise.resolve();
      const run = prev.catch(() => { }).then(() => S._doSave(p));
      S._saving[p.id] = run;
      return run;
    },
    async _doSave(p) {
      if (S.deleted.has(p.id)) return;
      const ver = S._ver;
      p.modified = Date.now();
      try { await B.dataSet('project-' + p.id, p); }
      catch (e) { S.emit('save-error', e); throw e; }
      const ix = S.lib.projects.findIndex(e => e.id === p.id), entry = S.indexEntry(p);
      // a biblioteca (com fotos dos elencos) só é regravada quando o resumo da partida muda, não a cada gravação automática
      const changed = ix < 0 || JSON.stringify(Object.assign({}, S.lib.projects[ix], { modified: 0 })) !== JSON.stringify(Object.assign({}, entry, { modified: 0 }));
      if (ix >= 0) S.lib.projects[ix] = entry; else S.lib.projects.unshift(entry);
      if (changed) S.saveLib();
      if (S.project === p && S._ver === ver) S.dirty = false; // alterações feitas durante a gravação continuam pendentes
      S.emit('saved', p);
      if (S.lib.settings.autoBackup) S.backup(p);
    },
    _lastBackup: {},
    async backup(p) {
      const now = Date.now();
      if (now - (S._lastBackup[p.id] || 0) < 10 * 60 * 1000) return; // a cada 10 min no máximo
      S._lastBackup[p.id] = now;
      const d = new Date(), z = n => String(n).padStart(2, '0'); // horário local (o do relógio do Windows)
      const name = 'backups/' + p.id + '-' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + '-' + z(d.getHours()) + '-' + z(d.getMinutes());
      await B.dataSet(name, p);
      const all = (await B.dataList('backups/' + p.id)).sort();
      for (const old of all.slice(0, Math.max(0, all.length - 10))) B.dataDelete(old);
    },
    _autosave: null,
    _ver: 0,
    scheduleSave() {
      S.dirty = true; S._ver++;
      S._later(S.project, S.lib.settings.autosaveMs || 1500);
    },
    /** grava daqui a pouco; se falhar (disco cheio, arquivo preso), a tela avisa e tenta de novo sozinho */
    _later(p, ms) {
      clearTimeout(S._autosave);
      S._autosave = setTimeout(() => S.saveProject(p).catch(() => { if (S.dirty && S.project === p) S._later(p, S.retryMs); }), ms);
    },
    async flush() { if (S.dirty && S.project) { clearTimeout(S._autosave); await S.saveProject(); } },
    /** grava tudo que estiver pendente (partida aberta e biblioteca) e espera terminar */
    async flushAll() {
      S.commitTyping();
      await S.flush();
      await Promise.all(Object.values(S._saving).map(x => x.catch(() => { })));
      if (S._libTimer) await S.saveLibNow(); else if (S._libSaving) await S._libSaving;
    },
    /** versões anteriores guardadas de uma partida (mais recente primeiro) */
    async backupsOf(id) { return (await B.dataList('backups/' + id)).sort().reverse(); },
    async restoreBackup(id, name) {
      const data = await B.dataGet(name); if (!data) throw new Error('cópia não encontrada');
      data.id = id; S.upgrade(data); S.deleted.delete(id);
      if (S.project && S.project.id === id) { S.replaceProject(data); await S.flush(); }
      else { S.cache.set(id, data); await S.saveProject(data); }
      return data;
    },

    /* ---------- alterações com desfazer ---------- */
    /** códigos de posse: botões "Cronômetro" com equipe fixa, de qualquer painel (não depende do nome) */
    possessionCodes() {
      const c = { home: [], away: [] };
      for (const d of S.lib.dashboards) for (const b of d.buttons) if (b.type === 'timer' && (b.team === 'home' || b.team === 'away') && !c[b.team].includes(b.name)) c[b.team].push(b.name);
      if (!c.home.length) c.home.push('Posse Casa'); if (!c.away.length) c.away.push('Posse Visitante');
      return c;
    },
    /** finalizações agrupadas: "Finalização" + "Gol" do mesmo lance contam uma vez */
    shots(insts, p) {
      p = p || S.project;
      const sp = S.sport(p), set = S.sportSettings(sp).xgCodes;
      if (sp === 'basquete' || sp === 'volei') return [];
      const ids = new Set(insts.map(i => i.id)); // cópia junto do original (linha criada por operação, lance duplicado) não é outro chute
      return Ozzy.ops.shotGroups(insts.filter(i => !(i.copyOf && ids.has(i.copyOf)) && (set.includes(i.code) || S.isGoal(i))), S.isGoal, null, SP.geom(sp));
    },
    xg(i, p) {
      const sp = S.sport(p); if (sp === 'basquete' || sp === 'volei') return null;
      if (!S.sportSettings(sp).xgCodes.includes(i.code) && !S.isGoal(i)) return null; // xG só em finalizações (um passe não tem xG)
      return Ozzy.ops.xg(i, SP.geom(sp));
    },
    /** local do lance para mapas: girado para "atacando à direita" quando o lado de ataque está definido em Tempos */
    loc(i, p, want) {
      p = p || S.project;
      return p && p.attack && p.attack.home && S.lib.settings.normalizeSides ? Ozzy.ops.normLoc(i, p.periods, p.attack, want, S.sport(p)) : i.loc;
    },
    /** lance de gol = lance de um botão "Gol" (tipo placar) de qualquer painel */
    isGoal(i) {
      if (!S._goalNames) { S._goalNames = new Set(); for (const d of S.lib.dashboards) for (const b of d.buttons) if (b.type === 'score') S._goalNames.add(b.name); }
      if (i && i.score != null) return i.score > 0; // marca gravada no lance (vale mesmo com o botão ou a linha renomeados)
      return !!i && S._goalNames.has(i.code);
    },
    mutate(label, fn, opts) {
      const p = S.project; if (!p) return;
      S._closeStep();
      const before = H.snapshot(p);
      S._goalNames = null; S._scoreBtns = null;
      const g0 = SP.scoreOf(p, S.ctx(p));
      const r = fn(p);
      // o placar acompanha qualquer mudança nos lances de placar (gol, cesta, ponto/set; novo, excluído, trocado de equipe, importado). Cópias não contam.
      S._ver++; S._scoreBtns = null;
      const g1 = SP.scoreOf(p, S.ctx(p));
      if (g1.home !== g0.home) p.homeScore = Math.max(0, (p.homeScore || 0) + g1.home - g0.home);
      if (g1.away !== g0.away) p.awayScore = Math.max(0, (p.awayScore || 0) + g1.away - g0.away);
      S._pushStep(label, before);
      S.emit('change', { label, silent: opts && opts.silent });
      S.scheduleSave();
      return r;
    },
    /** registra um passo de desfazer agora (antes de uma edição feita aos poucos, como arrastar um desenho) */
    checkpoint(label) {
      const p = S.project; if (!p) return;
      S._closeStep(); S._open = { label, before: H.snapshot(p) }; // o que mudou é calculado quando a edição terminar
    },
    _open: null,
    /** cada passo guarda só o que mudou na partida (e não uma cópia dela inteira) */
    _pushStep(label, before) {
      const d = H.diff(before, H.snapshot(S.project)); if (H.isEmpty(d)) return;
      S.undoStack.push({ label, d }); if (S.undoStack.length > 60) S.undoStack.shift();
      S.redoStack = [];
    },
    _closeStep() { const o = S._open; if (!o) return; S._open = null; S._pushStep(o.label, o.before); },
    clearHistory() { S.undoStack = []; S.redoStack = []; S._open = null; },
    /** avisa a mudança e agenda a gravação, sem criar outro passo de desfazer */
    touch(label) { if (!S.project) return; S.emit('change', { label }); S.scheduleSave(); },
    undo() {
      if (S.project) S._closeStep();
      const p = S.project, u = S.undoStack.pop(); if (!p || !u) return false;
      H.apply(p, u.d, 'undo'); S.redoStack.push(u); S._replaced(); return u.label;
    },
    redo() {
      if (S.project) S._closeStep();
      const p = S.project, r = S.redoStack.pop(); if (!p || !r) return false;
      H.apply(p, r.d, 'redo'); S.undoStack.push(r); S._replaced(); return r.label;
    },
    /** troca todo o conteúdo da partida aberta (restaurar uma cópia); também pode ser desfeito */
    replaceProject(np) {
      S._closeStep(); const before = H.snapshot(S.project);
      Object.keys(S.project).forEach(k => delete S.project[k]);
      Object.assign(S.project, np);
      S._pushStep('Restaurar cópia', before); S._replaced();
    },
    /** depois de desfazer/refazer/restaurar: esquece as contas guardadas (placar dos sets, botões) antes de avisar as telas */
    _replaced() {
      S._ver++; S._goalNames = S._scoreBtns = S._rally = null;
      if (S.selectedId && !S.project.instances.find(i => i.id === S.selectedId)) S.selectedId = null;
      S.emit('change', { label: 'undo' }); S.emit('select', S.selectedId); S.scheduleSave();
    },
    select(id) { S.selectedId = id; S.emit('select', id); },
    selected() { return S.project && S.selectedId ? S.project.instances.find(i => i.id === S.selectedId) || null : null; },
    instance(id, p) { p = p || S.project; return p ? p.instances.find(i => i.id === id) : null; },
    activeInstances(p) { p = p || S.project; return p ? p.instances.filter(i => i.timeline === p.activeTimeline) : []; },

    /* todos os projetos (para busca multi-partida) */
    async allProjects() {
      const out = [];
      for (const e of S.lib.projects) { const p = await S.tryLoad(e.id); if (p) out.push(p); }
      return out;
    },
    _badWarned: new Set(),
    /** como loadProject, mas uma partida danificada não derruba a tela: avisa qual foi (uma vez) e segue com as outras */
    async tryLoad(id) {
      try { return await S.loadProject(id); }
      catch (err) {
        console.warn(err);
        if (!S._badWarned.has(id)) { S._badWarned.add(id); const e = S.lib.projects.find(x => x.id === id); S.emit('load-error', { id, title: e ? e.title : id, error: err }); }
        return null;
      }
    }
  };
  Ozzy.store = S;
})();
