/* OzzySportsAnalysis — modelo de dados e modelos prontos */
(function (root, factory) {
  const node = typeof module !== 'undefined' && module.exports;
  const m = factory(node ? require('./util.js') : root.Ozzy.util, node ? require('./sports.js') : root.Ozzy.sports, node ? require('./track.js') : root.Ozzy.track);
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.model = m; }
})(typeof self !== 'undefined' ? self : this, function (U, SP, K) {
  const PALETTE = ['#2FBF71', '#3B82F6', '#F59E0B', '#EF4444', '#A855F7', '#14B8A6', '#EC4899', '#84CC16', '#F97316', '#06B6D4', '#EAB308', '#8B5CF6', '#64748B', '#22C55E', '#E11D48'];

  function newProject(meta) {
    meta = meta || {};
    const tl = { id: U.uid('tl'), name: 'Principal' };
    const sport = SP.SPORTS[meta.sport] ? meta.sport : 'futebol';
    const rules = Object.assign(SP.defaultRules(sport, meta.rulesVariant), meta.rules || {});
    return {
      id: U.uid('prj'), version: 1, sport, rules,
      title: meta.title || 'Nova partida',
      competition: meta.competition || '', season: meta.season || String(new Date().getFullYear()),
      date: meta.date || U.today(), venue: meta.venue || '',
      homeTeamId: meta.homeTeamId || '', awayTeamId: meta.awayTeamId || '',
      homeScore: 0, awayScore: 0,
      videos: [], duration: 0, noVideo: !!meta.noVideo,
      periods: SP.initialPeriods(sport, rules),
      timelines: [tl], activeTimeline: tl.id,
      rows: [], instances: [], playlists: [], boards: [],
      dashboardId: meta.dashboardId || SP.get(sport).dashboardId,
      lineup: { home: [], away: [] }, subs: [],
      notes: '', created: Date.now(), modified: Date.now()
    };
  }

  function newTeam(name, color, sport) {
    return { id: U.uid('team'), sport: SP.SPORTS[sport] ? sport : 'futebol', name: name || 'Equipe', short: (name || 'EQP').slice(0, 3).toUpperCase(), color: color || '#2FBF71', color2: '#FFFFFF', players: [] };
  }
  function newPlayer(name, number, pos) { return { id: U.uid('pl'), name: name || 'Jogador', number: number == null ? '' : String(number), pos: pos || '', photo: '' }; }

  /** duas equipes de exemplo do esporte (elenco com as posições do esporte) */
  function defaultTeams(sport) {
    sport = SP.SPORTS[sport] ? sport : 'futebol';
    const pos = SP.get(sport).roster, suf = sport === 'futebol' ? '' : ' (' + SP.get(sport).name + ')';
    const mk = (name, color, color2, short) => {
      const t = newTeam(name + suf, color, sport); t.color2 = color2; t.short = short;
      for (let i = 0; i < pos.length; i++) t.players.push(newPlayer('Jogador ' + (i + 1), i + 1, pos[i]));
      return t;
    };
    return [mk('Equipe Casa', '#2FBF71', '#0B1410', 'CAS'), mk('Equipe Visitante', '#3B82F6', '#FFFFFF', 'VIS')];
  }
  /** painel pronto do esporte */
  function dashboardFor(sport) { return (sport && sport !== 'futebol' && SP.dashboard(sport)) || defaultDashboard(); }

  /* Painel padrão: os cinco módulos do guia + fases, posse, cartões e labels */
  function defaultDashboard() {
    const buttons = [];
    const SW = 8, BW = 4; // seção = 8 unidades (3 seções lado a lado em 24); botão = 4 (2 por linha)
    const colY = [0, 0, 0];
    const keys = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('');
    let k = 0;
    function section(col, title, color, items) {
      const x0 = col * SW;
      let y = colY[col];
      buttons.push({ id: U.uid('btn'), type: 'header', name: title, color, x: x0, y, w: SW, h: 1 });
      y += 1;
      items.forEach((it, i) => {
        const b = Object.assign({
          id: U.uid('btn'), type: 'event', name: it.name || it, color, key: '', lead: 5, lag: 5,
          group: '', exclusive: false, activates: [], deactivates: [], askLocation: false, askPlayer: true,
          labelGroup: '', team: 'auto', x: x0 + (i % 2) * BW, y: y + Math.floor(i / 2) * 2, w: BW, h: 2
        }, typeof it === 'string' ? {} : it);
        if (!b.key && k < keys.length) b.key = keys[k++];
        buttons.push(b);
      });
      colY[col] = y + Math.ceil(items.length / 2) * 2 + 1;
    }
    section(0, 'Organização ofensiva', '#2FBF71', ['Saída curta', 'Saída longa', 'Passe progressivo', 'Passe entrelinhas', 'Condução', 'Inversão', 'Passe decisivo', 'Cruzamento', { name: 'Finalização', askLocation: true }, { name: 'Gol', type: 'score', askLocation: true }]);
    section(1, 'Organização defensiva', '#3B82F6', [{ name: 'Pressão', type: 'duration', lead: 1, lag: 1 }, { name: 'Recuperação', askLocation: true }, 'Desarme', 'Interceptação', 'Duelo aéreo', 'Duelo terrestre', 'Bloqueio', 'Cobertura', { name: 'Perda de posse', askLocation: true }]);
    section(2, 'Transições', '#F59E0B', [{ name: 'Transição ofensiva', type: 'duration', group: 'transicao', exclusive: true, lead: 2, lag: 1 }, { name: 'Transição defensiva', type: 'duration', group: 'transicao', exclusive: true, lead: 2, lag: 1 }, 'Contra-ataque', 'Contrapressão', 'Reação à perda']);
    section(0, 'Bolas paradas', '#A855F7', ['Escanteio', 'Falta', 'Lateral', { name: 'Pênalti', askLocation: true }, 'Tiro de meta', 'Impedimento']);
    section(2, 'Fases e posse', '#14B8A6', [
      { name: 'Ataque organizado', type: 'duration', group: 'fase', exclusive: true, lead: 0, lag: 0, askPlayer: false },
      { name: 'Defesa organizada', type: 'duration', group: 'fase', exclusive: true, lead: 0, lag: 0, askPlayer: false },
      { name: 'Posse Casa', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'home' },
      { name: 'Posse Visitante', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'away' },
      { name: 'Cartão amarelo', type: 'card', card: 'yellow', color: '#EAB308' },
      { name: 'Cartão vermelho', type: 'card', card: 'red', color: '#E11D48' },
      { name: 'Substituição', type: 'event', color: '#64748B', lead: 0, lag: 3 }
    ]);
    const labelGroups = [
      ['Resultado', ['Certo', 'Errado']],
      ['Finalização', ['No gol', 'Defesa', 'Bloqueio', 'Para fora', 'Trave']],
      ['Parte do corpo', ['Pé direito', 'Pé esquerdo', 'Cabeça']],
      ['Região', ['Dentro da área', 'Fora da área']],
      ['Contexto', ['Ataque posicional', 'Contra-ataque', 'Bola parada']],
      ['Pressão', ['Sem pressão', 'Moderada', 'Intensa']],
      ['Corredor', ['Esquerdo', 'Central', 'Direito']],
      ['Origem', ['Cruzamento', 'Passe vertical', 'Rebote', 'Jogada individual']]
    ];
    // labels: um grupo por linha, abaixo das seções
    let ly = Math.max(...colY);
    for (const [g, items] of labelGroups) {
      buttons.push({ id: U.uid('btn'), type: 'header', name: g, color: '#64748B', x: 0, y: ly, w: 4, h: 1 });
      items.forEach((name, i) => buttons.push({ id: U.uid('btn'), type: 'label', name, labelGroup: g, exclusive: true, color: '#475569', key: '', x: 4 + i * 4, y: ly, w: 4, h: 1 }));
      ly += 1;
    }
    return { id: 'dash_padrao', sport: 'futebol', name: 'Futebol — completo (padrão)', cols: 24, buttons };
  }

  function defaultSettings() {
    return {
      theme: 'dark', skipShort: 2, skipLong: 10, defaultLead: 5, defaultLag: 5,
      autoBackup: true, autosaveMs: 1500, exportQuality: 'alta', exportAudio: true, exportNote: false, presentNote: false,
      okLabels: ['Certo'], badLabels: ['Errado'], normalizeSides: true,
      xgCodes: ['Finalização', 'Gol', 'Pênalti'], passCodes: ['Passe progressivo', 'Passe entrelinhas', 'Passe decisivo', 'Saída curta', 'Inversão', 'Cruzamento'],
      fieldGrid: { cols: 6, rows: 4 }
    };
  }

  /** garante início ≤ fim, duração mínima de 0,1 s e limites [0, dur] */
  function normInstance(inst, dur) {
    let a = Number(inst.start) || 0, b = Number(inst.end) || 0;
    if (a > b) { const t = a; a = b; b = t; }
    a = Math.max(0, a);
    if (dur > 0) b = Math.min(dur, b);
    if (b - a < 0.1) { b = a + 0.1; if (dur > 0 && b > dur) { b = dur; a = Math.max(0, dur - 0.1); } }
    inst.start = Math.round(a * 1000) / 1000; inst.end = Math.round(b * 1000) / 1000;
    if (inst.t == null || isNaN(inst.t)) inst.t = inst.start + (inst.end - inst.start) / 2;
    else inst.t = Math.min(inst.end, Math.max(inst.start, inst.t)); // o momento do lance fica dentro do clipe
    return inst;
  }

  function newInstance(o) {
    return Object.assign({ id: U.uid('in'), code: '', start: 0, end: 1, t: null, team: '', player: '', player2: '', labels: [], note: '', loc: null, timeline: '', drawings: [], created: Date.now() }, o || {});
  }

  /** avaliação do lance (ou de vários): 'bom' e 'ruim' se excluem, 'fav' é à parte; se todos já têm, tira. Lance sem avaliação não guarda o campo */
  function rate(insts, what) {
    const l = [].concat(insts), all = l.length > 0 && l.every(i => what === 'fav' ? i.fav : i.rate === what);
    for (const i of l) { if (what === 'fav') { if (all) delete i.fav; else i.fav = true; } else if (all) delete i.rate; else i.rate = what; }
  }
  function rowColor(project, code, dash) {
    const r = (project.rows || []).find(r => r.code === code);
    if (r) return r.color;
    if (dash) { const b = dash.buttons.find(b => b.name === code && b.type !== 'label' && b.type !== 'header'); if (b) return b.color; }
    let h = 0; for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }

  function ensureRow(project, code, color) {
    if (!project.rows.find(r => r.code === code)) project.rows.push({ code, color: color || rowColor(project, code) });
  }

  /** move o lance inteiro (início, fim e momento) mantendo as distâncias */
  function moveInstance(inst, dt, dur) {
    const len = inst.end - inst.start, off = (inst.t != null ? inst.t : inst.start + len / 2) - inst.start;
    let s = Math.max(0, inst.start + dt); if (dur > 0) s = Math.min(s, Math.max(0, dur - len));
    inst.start = s; inst.end = s + len; inst.t = s + off;
    return normInstance(inst, dur);
  }

  /* ---------- limpeza de dados vindos de arquivos (importação, biblioteca) ---------- */
  const clean = (o, k, fb) => { if (o && k in o) o[k] = U.safeColor(o[k], fb); };
  function sanitizeTeam(t) {
    if (!t || typeof t !== 'object') return null;
    t.id = U.safeId(t.id, 'team'); t.sport = SP.sportOf(t); t.name = String(t.name || 'Equipe'); t.short = String(t.short || '').slice(0, 4);
    clean(t, 'color', '#2FBF71'); clean(t, 'color2', '#FFFFFF'); t.archived = !!t.archived;
    t.players = (Array.isArray(t.players) ? t.players : []).filter(p => p && typeof p === 'object').map(p => ({ id: U.safeId(p.id, 'pl'), name: String(p.name || ''), number: String(p.number == null ? '' : p.number).slice(0, 4), pos: String(p.pos || ''), photo: U.safeImage(p.photo), out: !!p.out }));
    return t;
  }
  function sanitizeDashboard(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.buttons)) return null;
    d.id = U.safeId(d.id, 'dash'); d.sport = SP.sportOf(d); d.name = String(d.name || 'Painel'); d.cols = Math.min(60, Math.max(8, +d.cols || 24));
    const types = ['event', 'duration', 'timer', 'label', 'card', 'score', 'header'];
    d.buttons = d.buttons.filter(b => b && typeof b === 'object' && types.includes(b.type)).map(b => Object.assign(b, {
      id: U.safeId(b.id, 'btn'), name: String(b.name || ''), color: U.safeColor(b.color, '#64748B'), key: String(b.key || '').slice(0, 1),
      x: Math.max(0, +b.x || 0), y: Math.max(0, +b.y || 0), w: Math.max(1, +b.w || 4), h: Math.max(1, +b.h || 2),
      lead: Math.max(0, +b.lead || 0), lag: Math.max(0, +b.lag || 0), points: b.type === 'score' ? Math.min(3, Math.max(1, Math.round(+b.points || 1))) : undefined,
      activates: Array.isArray(b.activates) ? b.activates.map(U.safeRef) : [], deactivates: Array.isArray(b.deactivates) ? b.deactivates.map(U.safeRef) : []
    }));
    return d;
  }
  function sanitizeDrawing(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.pts)) return null;
    d.id = U.safeId(d.id, 'dr'); d.color = U.safeColor(d.color, '#F2C230'); if (d.player) d.player = U.safeRef(d.player); if (d.img) d.img = U.safeImage(d.img);
    d.pts = d.pts.filter(p => Array.isArray(p)).map(p => [Math.min(1, Math.max(0, +p[0] || 0)), Math.min(1, Math.max(0, +p[1] || 0))]);
    d.t = +d.t || 0; d.text = d.text == null ? '' : String(d.text);
    return K.cleanDrawing(d);
  }
  /** regras vindas de arquivo: só números, a variante FIBA/NBA e as medidas da quadra */
  function sanitizeRules(r, sport) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return SP.defaultRules(sport);
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      if (typeof v === 'number' && isFinite(v)) out[k] = v;
      else if (k === 'variant' && (v === 'FIBA' || v === 'NBA')) out[k] = v;
      else if (k === 'court' && v && typeof v === 'object') out[k] = { L: Math.max(10, +v.L || 28), W: Math.max(5, +v.W || 15) };
    }
    return out;
  }
  function sanitizeProject(p) {
    if (!p || typeof p !== 'object') throw new Error('projeto inválido');
    p.id = U.safeId(p.id, 'prj'); p.title = String(p.title || 'Partida');
    p.homeTeamId = U.safeRef(p.homeTeamId); p.awayTeamId = U.safeRef(p.awayTeamId);
    if (Array.isArray(p.timelines)) p.timelines.forEach(t => { if (t) t.id = U.safeId(t.id, 'tl'); });
    if (p.activeTimeline) p.activeTimeline = U.safeRef(p.activeTimeline);
    if (p.lineup) for (const k of ['home', 'away']) if (Array.isArray(p.lineup[k])) p.lineup[k] = p.lineup[k].map(U.safeRef);
    if (Array.isArray(p.subs)) p.subs.forEach(s => { if (s) { s.in = U.safeRef(s.in); s.out = U.safeRef(s.out); } });
    p.sport = SP.sportOf(p);
    p.rules = sanitizeRules(p.rules, p.sport);
    p.rows = (Array.isArray(p.rows) ? p.rows : []).filter(r => r && r.code != null).map(r => ({ code: String(r.code), color: U.safeColor(r.color, '#888888') }));
    p.instances = (Array.isArray(p.instances) ? p.instances : []).filter(i => i && typeof i === 'object').map(i => {
      i.id = U.safeId(i.id, 'in'); i.timeline = U.safeRef(i.timeline); i.player = U.safeRef(i.player); i.player2 = U.safeRef(i.player2);
      if (i.copyOf) i.copyOf = U.safeRef(i.copyOf); if (i.score != null && isNaN(+i.score)) delete i.score;
      i.code = String(i.code || 'Sem código'); i.start = +i.start || 0; i.end = +i.end || 0;
      i.labels = (Array.isArray(i.labels) ? i.labels : []).filter(l => l && l.text != null).map(l => ({ group: String(l.group || ''), text: String(l.text) }));
      i.note = i.note == null ? '' : String(i.note);
      if (i.rate !== 'bom' && i.rate !== 'ruim') delete i.rate; if (i.fav) i.fav = true; else delete i.fav;
      i.drawings = (Array.isArray(i.drawings) ? i.drawings : []).map(sanitizeDrawing).filter(Boolean);
      if (i.loc && typeof i.loc === 'object') { for (const k of ['x', 'y', 'x2', 'y2']) if (k in i.loc) i.loc[k] = Math.min(1, Math.max(0, +i.loc[k] || 0)); } else i.loc = null;
      return normInstance(i, 0);
    });
    p.drawings = (Array.isArray(p.drawings) ? p.drawings : []).map(sanitizeDrawing).filter(Boolean);
    p.videos = (Array.isArray(p.videos) ? p.videos : []).filter(v => v && v.path).map(v => ({ id: U.safeId(v.id, 'v'), path: String(v.path), name: String(v.name || ''), offset: +v.offset || 0, fps: +v.fps || 0, fpsAuto: +v.fpsAuto || 0 }));
    if (p.fieldCal != null) p.fieldCal = K.cleanCals(p.fieldCal);
    p.homeScore = Math.max(0, +p.homeScore || 0); p.awayScore = Math.max(0, +p.awayScore || 0);
    return p;
  }
  function sanitizePlaylist(pl) {
    if (!pl || typeof pl !== 'object') return null;
    pl.id = U.safeId(pl.id, 'pl'); pl.name = String(pl.name || 'Playlist');
    pl.items = (Array.isArray(pl.items) ? pl.items : []).filter(i => i && typeof i === 'object').map(i => {
      i.id = U.safeId(i.id, 'it'); if (i.projectId) i.projectId = U.safeRef(i.projectId); if (i.instanceId) i.instanceId = U.safeRef(i.instanceId);
      i.color = U.safeColor(i.color, '#64748B');
      const mediaFile = s => /^midia\/[\w.\-]+$/.test(String(s || ''));
      if (i.img && !mediaFile(i.img)) i.img = U.safeImage(i.img);
      if (i.narration && !mediaFile(i.narration) && !/^data:audio\/[\w.+-]+(;codecs=[\w.,]+)?;base64,/.test(i.narration)) delete i.narration;
      i.drawings = (Array.isArray(i.drawings) ? i.drawings : []).map(sanitizeDrawing).filter(Boolean);
      return i;
    });
    return pl;
  }

  /** elenco colado: reaproveita o jogador já cadastrado (mesmo número e nome parecido, ou mesmo nome) para não
   *  perder o vínculo com as partidas antigas. "replace": quem não está na lista sai do elenco (fica guardado, não é apagado). */
  function mergeRoster(existing, parsed, replace) {
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const first = s => norm(s).split(' ')[0];
    const used = new Set(), out = existing.slice();
    for (const np of parsed) {
      const hit = existing.find(p => !used.has(p.id) && norm(p.name) === norm(np.name) && norm(np.name)) ||
        existing.find(p => !used.has(p.id) && np.number !== '' && String(p.number) === String(np.number) && (!np.name || !p.name || first(p.name) === first(np.name))) ||
        existing.find(p => !used.has(p.id) && np.number !== '' && String(p.number) === String(np.number) && /^jogador \d+$/.test(norm(p.name)));
      if (hit) { used.add(hit.id); hit.name = np.name || hit.name; hit.number = np.number !== '' ? np.number : hit.number; if (np.pos) hit.pos = np.pos; hit.out = false; }
      else { const p = newPlayer(np.name, np.number, np.pos); used.add(p.id); out.push(p); }
    }
    if (replace) for (const p of out) if (!used.has(p.id)) p.out = true;
    return out;
  }

  return { dashboardFor, sanitizeRules, mergeRoster, moveInstance, sanitizeTeam, sanitizeDashboard, sanitizeDrawing, sanitizeProject, sanitizePlaylist, PALETTE, newProject, newTeam, newPlayer, defaultTeams, defaultDashboard, defaultSettings, normInstance, newInstance, rate, rowColor, ensureRow };
});
