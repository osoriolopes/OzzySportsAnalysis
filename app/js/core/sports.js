/* OzzySportsAnalysis — perfis de esporte (futebol, futsal, basquete, vôlei): quadra, períodos, regras,
 * painéis prontos, placar e números próprios de cada esporte. Funções puras (testáveis em Node). */
(function (root, factory) {
  const m = factory(typeof module !== 'undefined' && module.exports ? require('./util.js') : root.Ozzy.util);
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.sports = m; }
})(typeof self !== 'undefined' ? self : this, function (U) {
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const moment = i => i.t != null ? i.t : i.start;
  const other = t => t === 'home' ? 'away' : t === 'away' ? 'home' : null;
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;

  /* ---------- perfis ---------- */
  const SPORTS = {
    futebol: {
      id: 'futebol', name: 'Futebol', fieldName: 'Campo', area: { L: 105, W: 68 }, clock: 'run', perMinutes: 90, dashboardId: 'dash_padrao',
      periods: ['1º Tempo', '2º Tempo', '1ª Prorrogação', '2ª Prorrogação', 'Pênaltis'], lens: [45, 45, 15, 15, 0],
      positions: ['GOL', 'LD', 'ZAG', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'CA'], roster: ['GOL', 'LD', 'ZAG', 'ZAG', 'LE', 'VOL', 'MC', 'MEI', 'PD', 'CA', 'PE', 'GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA', 'ATA'],
      starters: 11, receiver: 'receptor', scoreWord: 'Gol', geom: { L: 105, W: 68, goal: 7.32, penalty: 0.76, specials: [] }
    },
    futsal: {
      id: 'futsal', name: 'Futsal', fieldName: 'Quadra', area: { L: 40, W: 20 }, clock: 'stopped', perMinutes: 40, dashboardId: 'dash_futsal',
      periods: ['1º Tempo', '2º Tempo', '1ª Prorrogação', '2ª Prorrogação', 'Pênaltis'], lens: [20, 20, 5, 5, 0],
      positions: ['GOL', 'FIXO', 'ALA', 'PIVÔ'], roster: ['GOL', 'FIXO', 'ALA', 'ALA', 'PIVÔ', 'GOL', 'FIXO', 'ALA', 'ALA', 'PIVÔ', 'ALA', 'FIXO', 'PIVÔ', 'GOL'],
      starters: 5, receiver: 'receptor', scoreWord: 'Gol', teamFoulWarn: 5,
      geom: { L: 40, W: 20, goal: 3, penalty: 0.79, specials: [{ re: /tiro livre direto|10 ?m\b|2º p[êe]nalti|segundo p[êe]nalti/i, v: 0.35 }] }
    },
    basquete: {
      id: 'basquete', name: 'Basquete', fieldName: 'Quadra', area: { L: 28, W: 15 }, clock: 'stopped', perMinutes: 40, dashboardId: 'dash_basquete',
      periods: ['1º Quarto', '2º Quarto', '3º Quarto', '4º Quarto'], lens: [10, 10, 10, 10],
      positions: ['ARM', 'ALA-ARM', 'ALA', 'ALA-PIVÔ', 'PIVÔ'], roster: ['ARM', 'ALA-ARM', 'ALA', 'ALA-PIVÔ', 'PIVÔ', 'ARM', 'ALA-ARM', 'ALA', 'ALA-PIVÔ', 'PIVÔ', 'ALA', 'PIVÔ'],
      starters: 5, receiver: 'assistente', scoreWord: 'Cesta'
    },
    volei: {
      id: 'volei', name: 'Vôlei', fieldName: 'Quadra', area: { L: 24, W: 13 }, clock: 'none', perMinutes: 0, dashboardId: 'dash_volei',
      periods: ['1º Set', '2º Set', '3º Set', '4º Set', '5º Set'], lens: [0, 0, 0, 0, 0],
      positions: ['LEV', 'OPO', 'PON', 'CEN', 'LIB'], roster: ['LEV', 'OPO', 'PON', 'PON', 'CEN', 'CEN', 'LIB', 'LEV', 'OPO', 'PON', 'PON', 'CEN', 'CEN', 'LIB'],
      starters: 6, receiver: 'levantador', scoreWord: 'Ponto'
    }
  };
  const LIST = ['futebol', 'futsal', 'basquete', 'volei'];
  function get(id) { return SPORTS[id] || SPORTS.futebol; }
  function sportOf(x) { return x && SPORTS[x.sport] ? x.sport : 'futebol'; }

  const BASKET = {
    FIBA: { variant: 'FIBA', quarterLen: 10, otLen: 5, foulLimit: 5, teamFoulBonus: 5, three: 6.75, corner: 6.6, restricted: 1.25, keyW: 4.9, keyL: 5.8, hoop: 1.575, court: { L: 28, W: 15 } },
    NBA: { variant: 'NBA', quarterLen: 12, otLen: 5, foulLimit: 6, teamFoulBonus: 5, three: 7.24, corner: 6.71, restricted: 1.22, keyW: 4.88, keyL: 5.79, hoop: 1.6, court: { L: 28.65, W: 15.24 } }
  };
  /** regras da partida. Basquete: FIBA, NBA ou personalizada (parte de FIBA/NBA com limite de faltas e duração próprios) */
  function defaultRules(sport, variant) {
    if (sport === 'basquete') return U.deepClone(BASKET[variant === 'NBA' ? 'NBA' : 'FIBA']);
    if (sport === 'volei') return { setPoints: 25, tieBreak: 15, bestOf: 5 };
    if (sport === 'futsal') return { teamFoulWarn: 5 };
    return {};
  }
  function rulesOf(p) {
    const s = sportOf(p), base = defaultRules(s, p && p.rules && p.rules.variant);
    return Object.assign(base, p && p.rules || {});
  }
  function area(sport, rules) { return sport === 'basquete' ? (rules && rules.court) || BASKET.FIBA.court : get(sport).area; }
  function perMinutes(sport, rules) { if (sport === 'basquete') return ((rules && rules.quarterLen) || 10) * 4; return get(sport).perMinutes; }
  function geom(sport) { return get(sport).geom || null; }

  /** n-ésimo período (0 = primeiro) do esporte: nome, minuto de início (base, em s) e duração regulamentar (len, min) */
  function periodTemplate(sport, rules, n) {
    const s = get(sport);
    if (sport === 'basquete') {
      const q = (rules && rules.quarterLen) || 10, ot = (rules && rules.otLen) || 5;
      if (n < 4) return { name: (n + 1) + 'º Quarto', base: n * q * 60, len: q };
      return { name: (n - 3) + 'ª Prorrogação', base: (4 * q + (n - 4) * ot) * 60, len: ot };
    }
    if (sport === 'volei') return { name: (n + 1) + 'º Set', base: 0, len: 0 };
    const name = s.periods[n] || (n + 1) + 'º período', len = s.lens[n] != null ? s.lens[n] : 0;
    let base = 0; for (let k = 0; k < n; k++) base += (s.lens[k] || 0) * 60;
    return { name, base, len };
  }
  function initialPeriods(sport, rules) {
    const t = periodTemplate(sport, rules, 0), p = { name: t.name, start: 0, base: 0 };
    if (sport !== 'futebol' && t.len) p.len = t.len;
    return [p];
  }

  /* ---------- painéis prontos ---------- */
  function buildDash(id, sport, name, sections, labelGroups, keyed) {
    const buttons = [], SW = 8, BW = 4, colY = [0, 0, 0];
    const keys = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('').filter(k => !(keyed || []).includes(k));
    let k = 0;
    for (const [col, title, color, items] of sections) {
      const x0 = col * SW; let y = colY[col];
      buttons.push({ id: U.uid('btn'), type: 'header', name: title, color, x: x0, y, w: SW, h: 1 }); y += 1;
      items.forEach((it, i) => {
        const b = Object.assign({ id: U.uid('btn'), type: 'event', name: it.name || it, color, key: '', lead: 5, lag: 5, group: '', exclusive: false, activates: [], deactivates: [],
          askLocation: false, askPlayer: true, labelGroup: '', team: 'auto', x: x0 + (i % 2) * BW, y: y + Math.floor(i / 2) * 2, w: BW, h: 2 }, typeof it === 'string' ? {} : it);
        if (b.key == null || b.key === '') { b.key = b.noKey ? '' : (k < keys.length ? keys[k++] : ''); }
        delete b.noKey;
        buttons.push(b);
      });
      colY[col] = y + Math.ceil(items.length / 2) * 2 + 1;
    }
    let ly = Math.max(...colY);
    for (const [g, items, opts] of labelGroups) {
      buttons.push({ id: U.uid('btn'), type: 'header', name: g, color: '#64748B', x: 0, y: ly, w: 4, h: 1 });
      items.forEach((it, i) => buttons.push({ id: U.uid('btn'), type: 'label', name: it.name || it, labelGroup: g, exclusive: true, color: '#475569', key: it.key || '', x: 4 + i * ((opts && opts.w) || 4), y: ly, w: (opts && opts.w) || 4, h: 1 }));
      ly += 1;
    }
    return { id, sport, name, cols: 24, buttons };
  }
  const DASH = {
    futsal: () => buildDash('dash_futsal', 'futsal', 'Futsal — completo (padrão)', [
      [0, 'Ataque', '#2FBF71', ['Saída de bola', 'Passe', 'Passe progressivo', 'Condução', 'Drible', 'Paralela', 'Diagonal', 'Assistência', { name: 'Finalização', askLocation: true }, { name: 'Gol', type: 'score', askLocation: true }]],
      [1, 'Defesa', '#3B82F6', [{ name: 'Pressão', type: 'duration', lead: 1, lag: 1 }, { name: 'Recuperação', askLocation: true }, 'Desarme', 'Interceptação', 'Bloqueio', 'Defesa do goleiro', { name: 'Perda de posse', askLocation: true }, { name: 'Falta', color: '#DC2626', askLocation: true, lead: 3, lag: 3 }]],
      [2, 'Transições', '#F59E0B', [{ name: 'Transição ofensiva', type: 'duration', group: 'transicao', exclusive: true, lead: 2, lag: 1 }, { name: 'Transição defensiva', type: 'duration', group: 'transicao', exclusive: true, lead: 2, lag: 1 }, 'Contra-ataque', 'Reação à perda']],
      [0, 'Bolas paradas', '#A855F7', ['Escanteio', 'Tiro lateral', 'Tiro livre', 'Arremesso do goleiro', { name: 'Pênalti', askLocation: true }, { name: 'Tiro livre direto (10 m)', askLocation: true }]],
      [2, 'Fases, posse e goleiro-linha', '#14B8A6', [
        { name: 'Ataque organizado', type: 'duration', group: 'fase', exclusive: true, lead: 0, lag: 0, askPlayer: false },
        { name: 'Defesa organizada', type: 'duration', group: 'fase', exclusive: true, lead: 0, lag: 0, askPlayer: false },
        { name: 'Posse Casa', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'home' },
        { name: 'Posse Visitante', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'away' },
        { name: 'Goleiro-linha Casa', type: 'duration', group: 'gl_home', lead: 0, lag: 0, askPlayer: false, team: 'home', color: '#0EA5E9' },
        { name: 'Goleiro-linha Visitante', type: 'duration', group: 'gl_away', lead: 0, lag: 0, askPlayer: false, team: 'away', color: '#0EA5E9' },
        { name: 'Cartão amarelo', type: 'card', card: 'yellow', color: '#EAB308' }, { name: 'Cartão vermelho', type: 'card', card: 'red', color: '#E11D48' },
        { name: 'Substituição', color: '#64748B', lead: 0, lag: 3 }, { name: 'Tempo técnico', color: '#64748B', lead: 0, lag: 3, askPlayer: false }]]
    ], [
      ['Resultado', ['Certo', 'Errado']], ['Finalização', ['No gol', 'Defesa', 'Bloqueio', 'Para fora', 'Trave']], ['Parte do corpo', ['Pé direito', 'Pé esquerdo', 'Bico', 'Cabeça']],
      ['Contexto', ['Ataque posicional', 'Contra-ataque', 'Bola parada', 'Goleiro-linha']], ['Sistema', ['3-1', '4-0', '2-2', '3-2 (goleiro-linha)']], ['Marcação', ['Individual', 'Zona', 'Mista', 'Quadra toda']]
    ]),
    basquete: () => buildDash('dash_basquete', 'basquete', 'Basquete — completo (padrão)', [
      [0, 'Arremessos', '#F97316', [
        { name: 'Cesta de 2', type: 'score', points: 2, askLocation: true }, { name: 'Arremesso de 2 errado', askLocation: true, color: '#9A3412' },
        { name: 'Cesta de 3', type: 'score', points: 3, askLocation: true }, { name: 'Arremesso de 3 errado', askLocation: true, color: '#9A3412' },
        { name: 'Lance livre convertido', type: 'score', points: 1, lead: 2, lag: 2 }, { name: 'Lance livre errado', lead: 2, lag: 2, color: '#9A3412' }]],
      [1, 'Jogo', '#2FBF71', ['Rebote ofensivo', 'Rebote defensivo', 'Assistência', 'Roubo de bola', 'Toco', 'Erro (perda de bola)']],
      [2, 'Faltas e controle', '#DC2626', [{ name: 'Falta pessoal', lead: 3, lag: 3 }, { name: 'Falta técnica', lead: 3, lag: 3 }, { name: 'Falta antidesportiva', lead: 3, lag: 3 }, { name: 'Falta ofensiva', lead: 3, lag: 3 },
        { name: 'Tempo técnico', color: '#64748B', lead: 0, lag: 3, askPlayer: false }, { name: 'Substituição', color: '#64748B', lead: 0, lag: 3 }]],
      [1, 'Posse e fases', '#14B8A6', [
        { name: 'Posse Casa', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'home' },
        { name: 'Posse Visitante', type: 'timer', group: 'posse', exclusive: true, lead: 0, lag: 0, askPlayer: false, team: 'away' },
        { name: 'Ataque de meia quadra', type: 'duration', group: 'fase', exclusive: true, lead: 0, lag: 0, askPlayer: false },
        { name: 'Contra-ataque', type: 'duration', group: 'fase', exclusive: true, lead: 1, lag: 0, askPlayer: false }]]
    ], [
      ['Jogada', ['Pick and roll', 'Isolação', 'Post up', 'Corta-luz', 'Transição', 'Segunda chance']], ['Arremesso', ['Bandeja', 'Enterrada', 'Parado', 'Após drible', 'Gancho', 'Tapinha']],
      ['Marcação', ['Livre', 'Contestado']], ['Defesa', ['Individual', 'Zona', 'Pressão']]
    ]),
    volei: () => {
      const F = (name, key, color, o) => Object.assign({ name, key, color, lead: 2, lag: 2 }, o || {});
      const keyed = ['s', 'r', 'l', 'a', 'b', 'd', 'q', 'p', '1', '2', '3', '4', '5', '6'];
      return buildDash('dash_volei', 'volei', 'Vôlei — completo (padrão)', [
        [0, 'Fundamentos', '#2FBF71', [F('Saque', 's', '#F59E0B', { askLocation: true, lead: 1, lag: 5 }), F('Recepção', 'r', '#3B82F6'), F('Levantamento', 'l', '#A855F7'), F('Ataque', 'a', '#E11D48', { askLocation: true }), F('Bloqueio', 'b', '#14B8A6'), F('Defesa', 'd', '#0EA5E9', { askLocation: true })]],
        [1, 'Pontos', '#2FBF71', [{ name: 'Ponto Casa', key: 'q', type: 'score', team: 'home', askPlayer: false, lead: 3, lag: 1 }, { name: 'Ponto Visitante', key: 'p', type: 'score', team: 'away', askPlayer: false, lead: 3, lag: 1, color: '#3B82F6' }]],
        [2, 'Controle', '#64748B', [{ name: 'Tempo técnico', lead: 0, lag: 3, askPlayer: false, noKey: true }, { name: 'Substituição', lead: 0, lag: 3, noKey: true }, { name: 'Desafio (vídeo)', lead: 5, lag: 1, askPlayer: false, noKey: true },
          { name: 'Cartão amarelo', type: 'card', card: 'yellow', color: '#EAB308', noKey: true }, { name: 'Cartão vermelho', type: 'card', card: 'red', color: '#E11D48', noKey: true }]]
      ], [
        ['Avaliação', ['#', '+', '!', '-', '/', '='].map((n, i) => ({ name: n, key: String(i + 1) })), { w: 3 }],
        ['Tipo de saque', ['Viagem', 'Flutuante', 'Viagem flutuante', 'Por baixo']], ['Tipo de ataque', ['Forte', 'Largada', 'Explorada', 'Bola de segunda']],
        ['Bloqueio adversário', ['Sem bloqueio', 'Simples', 'Duplo', 'Triplo']]
      ], keyed);
    }
  };
  function dashboard(sport) { return DASH[sport] ? DASH[sport]() : null; }

  /* ---------- formações do quadro tático (equipe da casa, lado esquerdo) ---------- */
  const FORMATIONS = {
    futsal: { '3-1 (losango)': [[.04, .5], [.17, .5], [.28, .18], [.28, .82], [.43, .5]], '2-2 (quadrado)': [[.04, .5], [.2, .28], [.2, .72], [.4, .28], [.4, .72]],
      '4-0': [[.04, .5], [.3, .12], [.3, .88], [.38, .36], [.38, .64]], '3-2 (goleiro-linha)': [[.25, .5], [.33, .14], [.33, .86], [.44, .32], [.44, .68]] },
    basquete: { '5 abertos': [[.3, .5], [.22, .13], [.22, .87], [.04, .07], [.04, .93]], 'Horns': [[.3, .5], [.21, .38], [.21, .62], [.04, .07], [.04, .93]],
      '1-4 alto': [[.3, .5], [.21, .15], [.21, .37], [.21, .63], [.21, .85]], '1-3-1': [[.3, .5], [.2, .15], [.2, .5], [.2, .85], [.06, .5]],
      'Zona 2-3': [[.2, .35], [.2, .65], [.08, .15], [.06, .5], [.08, .85]] },
    volei: (() => { const P = [[.24, .73], [.43, .73], [.43, .5], [.43, .27], [.24, .27], [.24, .5]]; const roles = ['LEV', 'PON', 'CEN', 'OPO', 'PON', 'CEN']; const out = {};
      for (let r = 0; r < 6; r++) out['Rodízio ' + (r + 1) + ' (5-1)'] = P.map((pos, i) => pos.concat([roles[(i + 6 - r) % 6]])); return out; })()
  };

  /* ---------- placar ---------- */
  /** placar da partida pelo esporte. ctx: isGoal(i), points(i) (pontos do botão Placar), pointTeam(i) (vôlei) */
  function scoreOf(p, ctx) {
    const s = sportOf(p), c = { home: 0, away: 0 }, list = (p.instances || []).filter(i => !i.copyOf && !i.noScore); // noScore: importado com o placar já certo
    if (s === 'volei') { for (const st of rallies(list.length === (p.instances || []).length ? p : Object.assign({}, p, { instances: list }), ctx).sets) if (st.done && st.winner) c[st.winner]++; return c; }
    for (const i of list) {
      if (i.team !== 'home' && i.team !== 'away') continue;
      if (s === 'basquete') c[i.team] += (ctx && ctx.points ? ctx.points(i) : 0) || 0;
      else if (ctx && ctx.isGoal && ctx.isGoal(i)) c[i.team]++;
    }
    return c;
  }

  /* ---------- vôlei ---------- */
  const GRADES = ['#', '+', '!', '-', '/', '='];
  const FUND = [['Saque', /^saque/], ['Recepção', /^recep/], ['Levantamento', /^levant/], ['Ataque', /^ataque|^contra-?ataque/], ['Bloqueio', /^bloq/], ['Defesa', /^defesa/]];
  function fundamental(i) { const c = norm(i.code); for (const [n, re] of FUND) if (re.test(c)) return n; return null; }
  function gradeOf(i) {
    const ls = i.labels || [];
    const l = ls.find(l => norm(l.group) === 'avaliacao' && GRADES.includes(String(l.text).trim()[0])) || ls.find(l => GRADES.includes(String(l.text).trim()));
    return l ? String(l.text).trim()[0] : null;
  }
  /** equipe que ganha o ponto com este lance (ou null) */
  function rallyPoint(i, ctx) {
    const fixed = ctx && ctx.pointTeam ? ctx.pointTeam(i) : null;
    if (fixed) return fixed;
    const f = fundamental(i), g = gradeOf(i), t = i.team;
    if (!f || !g || (t !== 'home' && t !== 'away')) return null;
    if (g === '#' && (f === 'Saque' || f === 'Ataque' || f === 'Bloqueio')) return t;
    if (g === '=' || (g === '/' && f === 'Ataque')) return other(t);
    return null;
  }
  const rotate = a => a.length ? a.slice(1).concat(a[0]) : a;
  function rotNumber(lineup, count, ctx) {
    if (lineup && lineup.length === 6 && ctx && ctx.player) {
      const k = lineup.findIndex(id => { const pl = id && ctx.player(id); return pl && /lev/i.test(pl.pos || ''); });
      if (k >= 0) return k + 1;
    }
    return (count % 6) + 1;
  }
  /** ralis da partida: saque, vencedor, side-out, rodízio e formação de cada equipe antes do rali; placar por set */
  function rallies(p, ctx) {
    ctx = ctx || {};
    const periods = p.periods && p.periods.length ? p.periods : [{ name: '1º Set', start: 0 }];
    const rules = rulesOf(p), GAP = 4;
    const pIdx = t => { let k = 0; for (let j = 0; j < periods.length; j++) if (t >= periods[j].start) k = j; return k; };
    const evs = (p.instances || []).filter(i => !i.copyOf).slice().sort((a, b) => moment(a) - moment(b));
    const list = [], sets = periods.map((x, k) => ({ name: x.name, score: { home: 0, away: 0 }, done: false, winner: null, target: k === rules.bestOf - 1 ? rules.tieBreak : rules.setPoints }));
    let cur = null, set = -1, st = null;
    const startSet = k => {
      set = k; const v = periods[k].volley || {};
      st = { serving: v.serve || null, lineup: { home: (v.home || []).slice(), away: (v.away || []).slice() }, count: { home: 0, away: 0 } };
      cur = null;
    };
    const open = (t, serve) => {
      cur = { set, start: t, serve: serve || st.serving, winner: null, events: [], decidedAt: null, sideOut: null,
        lineup: { home: st.lineup.home.slice(), away: st.lineup.away.slice() },
        rot: { home: rotNumber(st.lineup.home, st.count.home, ctx), away: rotNumber(st.lineup.away, st.count.away, ctx) } };
      if (serve && !st.serving) st.serving = serve;
      list.push(cur);
    };
    const decide = (team, t) => {
      cur.winner = team; cur.decidedAt = t;
      if (!cur.serve) cur.serve = st.serving;
      cur.sideOut = cur.serve ? cur.serve !== team : null;
      const s = sets[set]; s.score[team]++; cur.score = { home: s.score.home, away: s.score.away };
      if (cur.serve && cur.serve !== team) { st.lineup[team] = rotate(st.lineup[team]); st.count[team]++; }
      st.serving = team;
    };
    for (const i of evs) {
      const t = moment(i), k = pIdx(t);
      if (k !== set) startSet(k);
      const f = fundamental(i), pt = rallyPoint(i, ctx);
      // rali já decidido: um lance que dá o ponto à mesma equipe logo depois repete o ponto (ex.: recepção = após saque #);
      // ponto da outra equipe, ou qualquer lance mais de 4 s depois, já é outro rali
      if (f === 'Saque') open(t, i.team === 'home' || i.team === 'away' ? i.team : null);
      else if (!cur || (cur.winner && (t - cur.decidedAt > GAP || (pt && pt !== cur.winner)))) open(t, null);
      cur.events.push(i);
      if (pt && !cur.winner) decide(pt, t);
    }
    // sets: terminam pela regra (25 com 2 de vantagem; tie-break 15) ou quando o set seguinte começou
    const used = new Set(list.map(r => r.set));
    sets.forEach((s, k) => {
      const h = s.score.home, a = s.score.away, lead = Math.abs(h - a), top = Math.max(h, a);
      const later = [...used].some(x => x > k);
      if ((top >= s.target && lead >= 2) || (later && h !== a)) { s.done = true; s.winner = h > a ? 'home' : 'away'; }
    });
    return { list: list.filter(r => r.events.length), sets };
  }
  /** placar do set no momento t (para o relógio do vôlei: "2º set 12–10") */
  function setScoreAt(r, t, set) {
    let sc = { home: 0, away: 0 };
    for (const x of r.list) { if (x.set !== set) continue; if (x.winner && x.decidedAt <= t) sc = x.score; }
    return sc;
  }
  /** contagem de avaliações por fundamento: players[id][fund][grade], team[home|away][fund][grade] */
  function volleyStats(insts) {
    const out = { players: {}, team: { home: {}, away: {} } };
    const add = (o, f, g) => { o[f] = o[f] || { tot: 0 }; o[f].tot++; if (g) o[f][g] = (o[f][g] || 0) + 1; };
    for (const i of insts) {
      const f = fundamental(i); if (!f) continue;
      const g = gradeOf(i);
      if (i.player) add(out.players[i.player] = out.players[i.player] || {}, f, g);
      if (i.team === 'home' || i.team === 'away') add(out.team[i.team], f, g);
    }
    return out;
  }
  /** indicadores de vôlei a partir das contagens (percentuais 0–100) */
  function volleyMetrics(c) {
    c = c || {};
    const g = (f, k) => (c[f] && c[f][k]) || 0, tot = f => (c[f] && c[f].tot) || 0;
    const att = { tot: tot('Ataque'), kill: g('Ataque', '#'), err: g('Ataque', '='), blk: g('Ataque', '/') };
    att.eff = att.tot ? Math.round((att.kill - att.err - att.blk) / att.tot * 1000) / 10 : null; att.pct = pct(att.kill, att.tot);
    const serve = { tot: tot('Saque'), ace: g('Saque', '#'), err: g('Saque', '=') }; serve.eff = serve.tot ? Math.round((serve.ace + g('Saque', '+') * 0.5 - serve.err) / serve.tot * 1000) / 10 : null;
    const rec = { tot: tot('Recepção'), perf: pct(g('Recepção', '#'), tot('Recepção')), pos: pct(g('Recepção', '#') + g('Recepção', '+'), tot('Recepção')), err: g('Recepção', '=') };
    const block = { tot: tot('Bloqueio'), pts: g('Bloqueio', '#'), err: g('Bloqueio', '=') };
    const dig = { tot: tot('Defesa'), pos: pct(g('Defesa', '#') + g('Defesa', '+'), tot('Defesa')), err: g('Defesa', '=') };
    const set = { tot: tot('Levantamento'), pos: pct(g('Levantamento', '#') + g('Levantamento', '+'), tot('Levantamento')) };
    return { att, serve, rec, block, dig, set, pts: att.kill + serve.ace + block.pts, errors: att.err + att.blk + serve.err + rec.err + block.err + dig.err };
  }
  /** side-out (rali recebido e vencido) e break-point (rali sacado e vencido), geral e por rodízio */
  function sideOut(r) {
    const mk = () => ({ recv: 0, so: 0, serve: 0, bp: 0 });
    const out = { home: Object.assign(mk(), { byRot: {} }), away: Object.assign(mk(), { byRot: {} }) };
    for (const x of r.list) {
      if (!x.serve || !x.winner) continue;
      const rc = other(x.serve), s = out[x.serve], v = out[rc];
      const rs = s.byRot[x.rot[x.serve]] = s.byRot[x.rot[x.serve]] || mk(), rv = v.byRot[x.rot[rc]] = v.byRot[x.rot[rc]] || mk();
      s.serve++; rs.serve++; v.recv++; rv.recv++;
      if (x.winner === x.serve) { s.bp++; rs.bp++; } else { v.so++; rv.so++; }
    }
    return out;
  }
  /** distribuição do levantador: ataques da equipe por zona de origem, por atacante e pela qualidade da recepção do rali */
  function distribution(r, team) {
    const zones = {}, players = {}, byRec = { boa: {}, ruim: {}, sem: {} };
    let tot = 0;
    const inc = (o, k, kill) => { o[k] = o[k] || { n: 0, kill: 0 }; o[k].n++; if (kill) o[k].kill++; };
    for (const x of r.list) {
      const rec = x.events.find(e => e.team === team && fundamental(e) === 'Recepção'), rg = rec ? gradeOf(rec) : null;
      const q = rg === '#' || rg === '+' ? 'boa' : rg ? 'ruim' : 'sem';
      for (const e of x.events) {
        if (e.team !== team || fundamental(e) !== 'Ataque') continue;
        const z = e.loc ? volleyZone(e.loc.x, e.loc.y).zone : '?', kill = gradeOf(e) === '#';
        tot++; inc(zones, z, kill); if (e.player) inc(players, e.player, kill); inc(byRec[q], z, kill);
      }
    }
    return { tot, zones, players, byRec };
  }
  /** zona 1–6 de um ponto (área 24×13 m; quadra 18×9 com a rede no meio), do ponto de vista da equipe daquele lado */
  function volleyZone(x, y) {
    const cx = x * 24 - 3, cy = y * 13 - 2, out = cx < 0 || cx > 18 || cy < 0 || cy > 9;
    const left = cx < 9, d = left ? 9 - cx : cx - 9, front = d <= 3;
    const c = Math.min(8.999, Math.max(0, cy)), third = c < 3 ? 0 : c < 6 ? 1 : 2; // 0 = em cima na tela
    const side = left ? third : 2 - third; // 0 = esquerda de quem olha para a rede
    const zone = front ? [4, 3, 2][side] : [5, 6, 1][side];
    return { zone, half: left ? 'left' : 'right', front, out };
  }

  /* ---------- basquete ---------- */
  const ZONE_NAMES = { restrito: 'Perto da cesta', garrafao: 'Garrafão', media: 'Meia distância', canto3: '3 de canto', frontal3: '3 frontal' };
  function basketZone(loc, rules) {
    rules = rules || BASKET.FIBA;
    const L = rules.court.L, W = rules.court.W, px = loc.x * L, py = loc.y * W;
    const fromBase = loc.x < 0.5 ? px : L - px, dx = Math.abs(fromBase - rules.hoop), dy = py - W / 2, dist = Math.hypot(dx, dy);
    const three = Math.abs(dy) >= rules.corner || dist >= rules.three;
    let zone;
    if (three) zone = Math.abs(dy) >= rules.corner ? 'canto3' : 'frontal3';
    else if (dist <= rules.restricted) zone = 'restrito';
    else if (fromBase <= rules.keyL && Math.abs(dy) <= rules.keyW / 2) zone = 'garrafao';
    else zone = 'media';
    return { zone, three, dist: Math.round(dist * 100) / 100 };
  }
  /** tipo de arremesso do lance: {kind: '2'|'3'|'ft', made} ou null */
  function shotOf(i, ctx) {
    const pts = ctx && ctx.points ? ctx.points(i) : 0, c = norm(i.code);
    if (pts) return { kind: pts === 1 ? 'ft' : String(pts), made: true };
    if (/lance livre/.test(c)) return /err|perd/.test(c) ? { kind: 'ft', made: false } : null;
    if (/arremesso|tentativa|chute/.test(c) && /err|perd/.test(c)) return { kind: /\b3\b|tres|3 pontos/.test(c) ? '3' : '2', made: false };
    return null;
  }
  const BOX0 = () => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, n: 0 });
  function boxScore(insts, ctx) {
    const out = { players: {}, team: { home: BOX0(), away: BOX0() } };
    const P = id => out.players[id] = out.players[id] || BOX0();
    for (const i of insts) {
      const targets = [i.team === 'home' || i.team === 'away' ? out.team[i.team] : null, i.player ? P(i.player) : null].filter(Boolean);
      const c = norm(i.code), sh = shotOf(i, ctx);
      const bump = k => targets.forEach(o => o[k]++);
      if (sh) {
        const pts = sh.made ? (sh.kind === 'ft' ? 1 : +sh.kind) : 0;
        targets.forEach(o => { o.pts += pts; });
        if (sh.kind === 'ft') { bump('fta'); if (sh.made) bump('ftm'); }
        else { bump('fga'); if (sh.made) bump('fgm'); if (sh.kind === '3') { bump('tpa'); if (sh.made) bump('tpm'); } }
        if (sh.made && sh.kind !== 'ft' && i.player2) { P(i.player2).ast++; if (i.team === 'home' || i.team === 'away') out.team[i.team].ast++; }
      } else if (/rebote of/.test(c)) bump('oreb');
      else if (/rebote/.test(c)) bump('dreb');
      else if (/^assist/.test(c)) bump('ast');
      else if (/roubo/.test(c)) bump('stl');
      else if (/^toco/.test(c)) bump('blk');
      else if (/^erro|perda|turnover/.test(c)) bump('tov');
      else if (/^falta/.test(c)) bump('pf');
    }
    return out;
  }
  /** indicadores derivados do box score (percentuais 0–100) */
  function boxMetrics(b) {
    const fga = b.fga, poss = b.fga - b.oreb + b.tov + 0.44 * b.fta;
    return { fgp: pct(b.fgm, b.fga), tpp: pct(b.tpm, b.tpa), ftp: pct(b.ftm, b.fta), reb: b.oreb + b.dreb,
      efg: fga ? Math.round((b.fgm + 0.5 * b.tpm) / fga * 1000) / 10 : null, ts: (fga + b.fta) ? Math.round(b.pts / (2 * (fga + 0.44 * b.fta)) * 1000) / 10 : null,
      poss: Math.round(poss * 10) / 10, ortg: poss > 0 ? Math.round(b.pts / poss * 1000) / 10 : null };
  }

  /* ---------- em quadra, +/-, minutos e faltas ---------- */
  const isRed = i => /vermelh/.test(norm(i.code)) || (i.labels || []).some(l => norm(l.text) === 'vermelho');
  /** momento em que o jogador saiu de vez: cartão vermelho ou, no basquete, limite de faltas; Infinity se não saiu */
  function outFor(p, id) {
    const mine = (p.instances || []).filter(i => i.player === id && !i.copyOf);
    let t = Math.min(Infinity, ...mine.filter(isRed).map(moment));
    if (sportOf(p) === 'basquete') { const f = mine.filter(isFoul).map(moment).sort((a, b) => a - b), n = rulesOf(p).foulLimit || 5; if (f.length >= n) t = Math.min(t, f[n - 1]); }
    return t;
  }
  /** intervalos (tempo do vídeo) em que o jogador esteve em quadra: titulares + substituições, com reentradas; termina na expulsão */
  function onCourt(p, id) {
    const lineup = [].concat((p.lineup && p.lineup.home) || [], (p.lineup && p.lineup.away) || []);
    const evs = (p.subs || []).filter(s => s.in === id || s.out === id).sort((a, b) => a.t - b.t);
    const t0 = (p.periods && p.periods[0] && p.periods[0].start) || 0, out = [];
    // quem aparece saindo estava em quadra desde o começo, mesmo sem escalação marcada
    let on = evs[0] ? evs[0].out === id : lineup.includes(id), from = on ? t0 : null;
    const gone = outFor(p, id);
    for (const s of evs) {
      if (s.in === id && !on) { on = true; from = s.t; }
      else if (s.out === id && on) { on = false; out.push([from, s.t]); }
    }
    if (on) out.push([from, Infinity]);
    return gone === Infinity ? out : out.filter(([a]) => a < gone).map(([a, b]) => [a, Math.min(b, gone)]);
  }
  function plusMinus(p, id, ctx) {
    const pl = ctx && ctx.player ? ctx.player(id) : null; if (!pl) return null;
    const side = pl.teamId === p.homeTeamId ? 'home' : pl.teamId === p.awayTeamId ? 'away' : null; if (!side) return null;
    const iv = onCourt(p, id); if (!iv.length) return null; // sem escalação nem substituição: não dá para saber
    let pm = 0;
    for (const i of p.instances || []) {
      if (i.copyOf || (i.team !== 'home' && i.team !== 'away')) continue;
      const pts = ctx.points ? ctx.points(i) : 0; if (!pts) continue;
      const t = moment(i); if (!iv.some(([a, b]) => t >= a && t < b)) continue;
      pm += i.team === side ? pts : -pts;
    }
    return pm;
  }
  /** fim de cada período no vídeo: o marcado, o início do seguinte ou o fim do vídeo */
  function periodEnd(p, k) { const P = p.periods || []; return P[k].end || (P[k + 1] ? P[k + 1].start : (p.duration || Infinity)); }
  /** minutos em quadra, proporcionais ao trecho de cada período no vídeo (relógio parado: basquete, futsal);
   *  null = não dá para saber (o jogador não está na escalação nem nas substituições) */
  function minutesOnCourt(p, id) {
    const P = p.periods || [], iv = onCourt(p, id), s = sportOf(p), rules = rulesOf(p);
    if (!P.length || !iv.length) return null;
    let m = 0;
    P.forEach((x, k) => {
      const len = x.len > 0 ? x.len : periodTemplate(s, rules, k).len;
      let a = x.start, b = periodEnd(p, k);
      if (b === Infinity) b = a + len * 60; // último período sem fim conhecido: tempo do vídeo = tempo de jogo
      if (!(b > a)) return;
      let on = 0; for (const [u, v] of iv) on += Math.max(0, Math.min(b, v) - Math.max(a, u));
      m += on / (b - a) * len;
    });
    return m;
  }
  const isFoul = i => /^falta/.test(norm(i.code));
  /** faltas da equipe que valem no período k. A prorrogação continua a contagem do último período regulamentar
   *  (basquete FIBA: 4º quarto; futsal: 2º tempo); na NBA cada prorrogação começa do zero. */
  function teamFouls(p, k) {
    const P = p.periods || [], c = { home: 0, away: 0 }, s = sportOf(p);
    const from = s === 'basquete' && k > 3 && rulesOf(p).variant !== 'NBA' ? 3 : s === 'futsal' && (k === 2 || k === 3) ? 1 : k;
    const idx = t => { let j = -1; for (let q = 0; q < P.length; q++) if (t >= P[q].start) j = q; return j; };
    for (const i of p.instances || []) if (!i.copyOf && isFoul(i) && (i.team === 'home' || i.team === 'away') && idx(moment(i)) >= from && idx(moment(i)) <= k) c[i.team]++;
    return c;
  }
  function personalFouls(p, id) { return (p.instances || []).filter(i => !i.copyOf && isFoul(i) && i.player === id).length; }

  return { SPORTS, LIST, BASKET, GRADES, ZONE_NAMES, FORMATIONS, get, sportOf, defaultRules, rulesOf, area, perMinutes, geom, periodTemplate, initialPeriods, dashboard,
    scoreOf, fundamental, gradeOf, rallyPoint, rallies, setScoreAt, volleyStats, volleyMetrics, sideOut, distribution, volleyZone,
    basketZone, shotOf, boxScore, boxMetrics, onCourt, plusMinus, minutesOnCourt, periodEnd, isFoul, teamFouls, personalFouls };
});
