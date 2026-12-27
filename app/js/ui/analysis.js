/* Busca (Find), Matrix e Números (estatísticas, indicadores próprios, comparação de jogadores) */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, M = Ozzy.model, F = Ozzy.formula, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;

  /* ========== BUSCA ========== */
  const find = { root: null, scope: 'atual', projects: [], f: { codes: [], labelsAll: [], labelsAny: [], labelsNone: [], players: [], teams: [], periods: [], rates: [], text: '' }, labelMode: 'all', inc: [], results: [] };
  async function scopeProjects() {
    if (find.scope === 'atual') return S.project ? [S.project] : [];
    if (find.scope === 'todas') return S.allProjects();
    const out = []; for (const id of find.projects) { const p = await S.tryLoad(id); if (p) out.push(p); } return out;
  }
  function chipGroup(host, items, arr, empty) {
    host.innerHTML = '';
    if (!items.length) { host.innerHTML = '<span class="muted small">' + U.esc(empty) + '</span>'; return; }
    for (const [v, t] of items) {
      const c = h('<button class="chip sel' + (arr.includes(v) ? ' on' : '') + '">' + U.esc(t) + '</button>');
      c.onclick = () => { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); c.classList.toggle('on'); runFind(); };
      host.appendChild(c);
    }
  }
  async function renderFind() {
    const r = find.root, ps = await scopeProjects();
    const all = ps.flatMap(p => p.instances);
    const codes = [...new Set(all.map(i => i.code))].sort();
    chipGroup($('.fcodes', r), codes.map(c => [c, c]), find.f.codes, 'Nenhum lance nas partidas escolhidas');
    const labels = new Map(); all.forEach(i => (i.labels || []).forEach(l => labels.set(O.labelKey(l), l)));
    const lb = $('.flabels', r); lb.innerHTML = '';
    for (const [k, l] of [...labels].sort((a, b) => a[0].localeCompare(b[0]))) {
      const state = find.inc.includes(k) ? 'inc' : find.f.labelsNone.includes(k) ? 'exc' : '';
      const c = h('<button class="chip sel' + (state === 'inc' ? ' on' : '') + '" title="' + U.esc(l.group ? l.group + ': ' + l.text : l.text) + ' — clique para incluir, de novo para excluir"' + (state === 'exc' ? ' style="text-decoration:line-through;border-color:var(--danger);color:var(--danger)"' : '') + '>' + (state === 'exc' ? 'sem ' : '') + U.esc(l.text) + '</button>');
      c.onclick = () => {
        if (state === '') find.inc.push(k);
        else if (state === 'inc') { find.inc = find.inc.filter(x => x !== k); find.f.labelsNone.push(k); }
        else find.f.labelsNone = find.f.labelsNone.filter(x => x !== k);
        renderFind();
      };
      lb.appendChild(c);
    }
    if (!labels.size) lb.innerHTML = '<span class="muted small">Sem labels</span>';
    const pls = [...new Set(all.flatMap(i => [i.player, i.player2]).filter(Boolean))].sort((a, b) => S.playerLabel(a).localeCompare(S.playerLabel(b), 'pt-BR', { numeric: true }));
    chipGroup($('.fplayers', r), pls.map(id => [id, S.playerLabel(id) || '?']), find.f.players, 'Sem jogadores associados');
    chipGroup($('.fteams', r), [['home', 'Mandante'], ['away', 'Visitante']], find.f.teams, '');
    const perN = S.project ? S.project.periods.map(x => x.name) : [];
    chipGroup($('.fper', r), [0, 1, 2, 3, 4].map(k => [k, perN[k] || (k + 1) + 'º período']).slice(0, Math.max(4, perN.length)), find.f.periods, '');
    const pl = $('.fprojs', r);
    pl.classList.toggle('hidden', find.scope !== 'escolher');
    if (find.scope === 'escolher') {
      pl.innerHTML = S.lib.projects.map(e => '<label class="chk small"><input type="checkbox" value="' + e.id + '"' + (find.projects.includes(e.id) ? ' checked' : '') + '> ' + U.esc(e.title) + ' <span class="muted">' + U.esc(e.date || '') + '</span></label>').join('');
      $$('input', pl).forEach(x => x.onchange = () => { find.projects = $$('input:checked', pl).map(y => y.value); renderFind(); });
    }
    runFind(ps); // usa as partidas já lidas (não relê do disco)
  }
  async function runFind(given) {
    const r = find.root, ps = given || await scopeProjects();
    find.f.labelsAll = find.labelMode === 'all' ? find.inc.slice() : [];
    find.f.labelsAny = find.labelMode === 'any' ? find.inc.slice() : [];
    find.results = [];
    for (const p of ps) for (const i of O.query(p.instances, find.f, S.ctx(p))) find.results.push({ p, i });
    const box = $('.fres', r);
    $('.fcount', r).textContent = find.results.length + (find.results.length === 1 ? ' lance' : ' lances') + (ps.length > 1 ? ' em ' + ps.length + ' partidas' : '');
    if (!find.results.length) { box.innerHTML = '<div class="empty">Nenhum lance com esses filtros. Tire algum filtro ou mude as partidas.</div>'; return; }
    const multi = ps.length > 1;
    box.innerHTML = '<table class="t"><thead><tr>' + (multi ? '<th>Partida</th>' : '') + '<th>Tempo</th><th>Código</th><th>Jogador</th><th>Labels</th><th>Nota</th></tr></thead><tbody></tbody></table>';
    const tb = $('tbody', box);
    find.results.slice(0, 1000).forEach(({ p, i }, n) => {
      const tr = h('<tr class="click">' + (multi ? '<td class="small">' + U.esc(p.title) + '</td>' : '') + '<td class="num">' + S.clockLabel(O.moment(i), p) + '</td><td><i class="swatch" style="background:' + M.rowColor(p, i.code) + '"></i> ' + U.esc(i.code) + ' ' + UI.rateMarks(i) + '</td><td>' + U.esc(S.playerLabel(i.player)) + (i.player2 ? ' → ' + U.esc(S.playerLabel(i.player2)) : '') + '</td><td class="small">' + U.esc((i.labels || []).map(l => l.text).join(', ')) + '</td><td class="small muted">' + U.esc(i.note || '') + '</td></tr>');
      tr.onclick = () => Ozzy.player.clipViewer(findClips().slice(n).concat(findClips().slice(0, n)), 'Busca');
      tb.appendChild(tr);
    });
  }
  function findClips() { return find.results.map(({ p, i }) => Ozzy.player.clipsFrom([i], p)[0]); }
  UI.registerView('busca', {
    init(el) {
      find.root = el;
      el.innerHTML = '<div class="page" style="max-width:1400px"><div class="page-head"><div><h1>Busca</h1><p>Encontre lances por código, labels, jogadores e período, numa partida ou em várias.</p></div>' +
        '<button class="btn" data-csv>' + I.download + 'CSV</button><button class="btn" data-pl>' + I.list + 'Enviar para playlist</button><button class="btn primary" data-play>' + I.play + 'Ver todos</button></div>' +
        '<div class="find-l"><div class="card filter-box"><div><h3>Partidas</h3><div class="seg" style="margin-top:6px"><button data-sc="atual">Atual</button><button data-sc="todas">Todas</button><button data-sc="escolher">Escolher</button></div><div class="fprojs hidden" style="display:flex;flex-direction:column;gap:3px;margin-top:8px;max-height:160px;overflow:auto"></div></div>' +
        '<input class="input" data-text placeholder="Texto em notas, códigos, labels"><div><h3>Códigos</h3><div class="grp fcodes"></div></div>' +
        '<div><div class="row"><h3 style="flex:1">Labels</h3><span class="seg"><button data-lm="all" title="O lance precisa ter todos os labels incluídos">todos</button><button data-lm="any" title="Basta ter um dos labels incluídos">qualquer</button></span></div><div class="grp flabels" style="margin-top:6px"></div></div>' +
        '<div><h3>Jogadores</h3><div class="grp fplayers"></div></div><div class="grid2"><div><h3>Equipe</h3><div class="grp fteams"></div></div><div><h3>Período</h3><div class="grp fper"></div></div></div>' +
        '<div><h3>Avaliação</h3><div class="row" style="margin-top:6px">' + UI.rateButtons(() => false, 'frate') + '</div></div><button class="btn sm" data-clear>Limpar filtros</button></div><div><div class="row" style="margin-bottom:8px"><b class="fcount"></b></div><div class="fres card" style="padding:0;overflow:auto;max-height:calc(100vh - 200px)"></div></div></div></div>';
      $$('[data-sc]', el).forEach(b => b.onclick = () => { find.scope = b.dataset.sc; $$('[data-sc]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); renderFind(); });
      $$('[data-lm]', el).forEach(b => b.onclick = () => { find.labelMode = b.dataset.lm; $$('[data-lm]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); runFind(); });
      $$('[data-frate]', el).forEach(b => b.onclick = () => { const l = find.f.rates, k = l.indexOf(b.dataset.frate); k < 0 ? l.push(b.dataset.frate) : l.splice(k, 1); b.setAttribute('aria-pressed', k < 0); runFind(); });
      $('[data-text]', el).oninput = U.debounce(e => { find.f.text = e.target.value; runFind(); }, 200);
      $('[data-clear]', el).onclick = () => { find.f = { codes: [], labelsAll: [], labelsAny: [], labelsNone: [], players: [], teams: [], periods: [], rates: [], text: '' }; $$('[data-frate]', el).forEach(b => b.setAttribute('aria-pressed', false)); find.inc = []; $('[data-text]', el).value = ''; renderFind(); };
      $('[data-play]', el).onclick = () => Ozzy.player.clipViewer(findClips(), 'Busca');
      $('[data-pl]', el).onclick = () => Ozzy.playlists.addClips(findClips(), 'Busca');
      $('[data-csv]', el).onclick = () => Ozzy.exporter.clipsCSV(findClips(), 'busca');
    },
    show() {
      if (!S.project && find.scope === 'atual') find.scope = 'todas';
      $$('[data-sc]', find.root).forEach(x => x.setAttribute('aria-pressed', x.dataset.sc === find.scope));
      $$('[data-lm]', find.root).forEach(x => x.setAttribute('aria-pressed', x.dataset.lm === find.labelMode));
      renderFind();
    }
  });

  /* ========== MATRIX ========== */
  const mx = { root: null, row: 'player', col: 'code', rowGroup: '', colGroup: '', pct: '', useFind: false, team: '' };
  function dimOptions(sel, grp) {
    const groups = [...new Set((S.project ? S.project.instances : []).flatMap(i => (i.labels || []).map(l => l.group)).filter(Boolean))];
    return '<option value="code"' + (sel === 'code' ? ' selected' : '') + '>Códigos</option><option value="player"' + (sel === 'player' ? ' selected' : '') + '>Jogadores</option><option value="team"' + (sel === 'team' ? ' selected' : '') + '>Equipes</option><option value="period"' + (sel === 'period' ? ' selected' : '') + '>Períodos</option>' +
      groups.map(g => '<option value="lg:' + U.esc(g) + '"' + (sel === 'labelGroup' && grp === g ? ' selected' : '') + '>Labels — ' + U.esc(g) + '</option>').join('') + '<option value="label"' + (sel === 'label' ? ' selected' : '') + '>Todos os labels</option>';
  }
  function dim(v, grp) { return v === 'labelGroup' ? { kind: 'labelGroup', group: grp } : { kind: v }; }
  function keyName(kind, k) { if (kind === 'player') return S.playerLabel(k) || '—'; if (kind === 'team') return k === 'home' ? S.teamName('home') : k === 'away' ? S.teamName('away') : 'Sem equipe'; return k; }
  function matrixBase() {
    let insts = mx.useFind && find.results ? find.results.filter(r => r.p === S.project).map(r => r.i) : S.activeInstances();
    if (mx.team) insts = insts.filter(i => i.team === mx.team);
    return insts;
  }
  function renderMatrix() {
    const r = mx.root; if (!S.project) return;
    $('[data-row]', r).innerHTML = dimOptions(mx.row, mx.rowGroup); $('[data-col]', r).innerHTML = dimOptions(mx.col, mx.colGroup);
    const insts = matrixBase();
    const m = O.matrix(insts, dim(mx.row, mx.rowGroup), dim(mx.col, mx.colGroup), S.ctx());
    const rows = m.rows.sort((a, b) => (m.rowTotals[b] || 0) - (m.rowTotals[a] || 0)), cols = m.cols.sort((a, b) => (m.colTotals[b] || 0) - (m.colTotals[a] || 0));
    const out = $('.mout', r);
    mx.last = m;
    if (!rows.length || !cols.length) { out.innerHTML = '<div class="empty">Nada para cruzar. Codifique lances com jogadores e labels, ou escolha outras dimensões.</div>'; return; }
    const max = Math.max(1, ...rows.flatMap(a => cols.map(b => ((m.cells[a] || {})[b] || []).length)));
    const fmt = (n, a, b) => { if (!mx.pct) return n; const base = mx.pct === 'row' ? m.rowTotals[a] : mx.pct === 'col' ? m.colTotals[b] : m.total; return base ? U.fmtNum(n / base * 100, 0) + '%' : '–'; };
    let html = '<table class="t matrix"><thead><tr><th></th>' + cols.map(c => '<th class="n">' + U.esc(keyName(mx.col === 'labelGroup' ? 'x' : mx.col, c)) + '</th>').join('') + '<th class="n">Total</th></tr></thead><tbody>';
    for (const a of rows) {
      html += '<tr><th style="position:static;text-align:left">' + U.esc(keyName(mx.row === 'labelGroup' ? 'x' : mx.row, a)) + '</th>';
      for (const b of cols) {
        const ids = (m.cells[a] || {})[b] || [];
        html += ids.length ? '<td class="cell" data-r="' + U.esc(a) + '" data-c="' + U.esc(b) + '" style="background:rgba(242,194,48,' + (0.08 + 0.55 * ids.length / max) + ')">' + fmt(ids.length, a, b) + '</td>' : '<td class="cell zero">·</td>';
      }
      html += '<td class="n"><b>' + (m.rowTotals[a] || 0) + '</b></td></tr>';
    }
    html += '<tr><th style="position:static;text-align:left">Total</th>' + cols.map(c => '<td class="n"><b>' + (m.colTotals[c] || 0) + '</b></td>').join('') + '<td class="n"><b>' + m.total + '</b></td></tr></tbody></table>';
    out.innerHTML = html;
    $$('td.cell:not(.zero)', out).forEach(td => td.onclick = () => {
      const ids = new Set(m.cells[td.dataset.r][td.dataset.c]);
      Ozzy.player.clipViewer(Ozzy.player.clipsFrom(S.project.instances.filter(i => ids.has(i.id)).sort((x, y) => x.start - y.start)), keyName(mx.row, td.dataset.r) + ' × ' + keyName(mx.col, td.dataset.c));
    });
  }
  UI.registerView('matrix', {
    init(el) {
      mx.root = el;
      el.innerHTML = '<div class="page" style="max-width:1500px"><div class="page-head"><div><h1>Matrix</h1><p>Cruze códigos, labels, jogadores e períodos. Clique numa célula para ver os lances daquela combinação.</p></div><button class="btn" data-csv>' + I.download + 'CSV</button></div>' +
        '<div class="row wrap" style="margin-bottom:14px"><label class="f" style="width:220px"><span>Linhas</span><select class="input" data-row></select></label><label class="f" style="width:220px"><span>Colunas</span><select class="input" data-col></select></label>' +
        '<label class="f" style="width:170px"><span>Equipe</span><select class="input" data-team><option value="">Ambas</option><option value="home">Mandante</option><option value="away">Visitante</option></select></label>' +
        '<label class="f" style="width:170px"><span>Mostrar</span><select class="input" data-pct><option value="">Quantidade</option><option value="row">% da linha</option><option value="col">% da coluna</option><option value="tot">% do total</option></select></label>' +
        '<label class="chk small" style="margin-top:18px"><input type="checkbox" data-find> Só os lances da Busca</label></div><div class="mout card" style="overflow:auto;padding:0"></div></div>';
      const parse = v => v.startsWith('lg:') ? ['labelGroup', v.slice(3)] : [v, ''];
      $('[data-row]', el).onchange = e => { [mx.row, mx.rowGroup] = parse(e.target.value); renderMatrix(); };
      $('[data-col]', el).onchange = e => { [mx.col, mx.colGroup] = parse(e.target.value); renderMatrix(); };
      $('[data-team]', el).onchange = e => { mx.team = e.target.value; renderMatrix(); };
      $('[data-pct]', el).onchange = e => { mx.pct = e.target.value; renderMatrix(); };
      $('[data-find]', el).onchange = e => { mx.useFind = e.target.checked; renderMatrix(); };
      $('[data-csv]', el).onclick = () => {
        const m = mx.last; if (!m) return;
        const rows = [[''].concat(m.cols.map(c => keyName(mx.col, c)), ['Total'])];
        for (const a of m.rows) rows.push([keyName(mx.row, a)].concat(m.cols.map(c => ((m.cells[a] || {})[c] || []).length), [m.rowTotals[a] || 0]));
        UI.saveFile('matrix.csv', Ozzy.io.toCSV(rows));
      };
    },
    show() { renderMatrix(); }
  });

  /* ========== NÚMEROS ========== */
  const st = { root: null, tab: 'resumo', period: -1, cmp: [], cmpCodes: null };
  const DEFAULT_IND = [
    { name: 'Aproveitamento de passes', formula: 'COUNT(code ~ "passe" AND label = "Certo") / COUNT(code ~ "passe" AND (label = "Certo" OR label = "Errado")) * 100', fmt: 'pct' },
    { name: 'Finalizações no gol', formula: 'COUNT(code = "Finalização" AND label = "No gol") / COUNT(code = "Finalização") * 100', fmt: 'pct' },
    { name: 'Finalizações dentro da área', formula: 'COUNT(code = "Finalização" AND label = "Dentro da área")', fmt: 'num' },
    { name: 'xG total', formula: 'XG(code = "Finalização" OR code = "Gol" OR code = "Pênalti")', fmt: 'dec' },
    { name: 'Passes progressivos certos', formula: 'COUNT(code = "Passe progressivo" AND label = "Certo")', fmt: 'num' },
    { name: 'Tempo médio de pressão (s)', formula: 'AVGDUR(code = "Pressão")', fmt: 'dec' }
  ];
  const DEFAULT_IND_BY = {
    futsal: [
      { name: 'Aproveitamento de passes', formula: 'COUNT(code ~ "passe" AND label = "Certo") / COUNT(code ~ "passe" AND (label = "Certo" OR label = "Errado")) * 100', fmt: 'pct' },
      { name: 'Finalizações no gol', formula: 'COUNT(code = "Finalização" AND label = "No gol") / COUNT(code = "Finalização") * 100', fmt: 'pct' },
      { name: 'xG total', formula: 'XG(code = "Finalização" OR code = "Gol" OR code = "Pênalti" OR code ~ "tiro livre direto")', fmt: 'dec' },
      { name: 'Faltas', formula: 'COUNT(code ~ "falta")', fmt: 'num' },
      { name: 'Recuperações', formula: 'COUNT(code = "Recuperação" OR code = "Desarme" OR code = "Interceptação")', fmt: 'num' },
      { name: 'Tempo com goleiro-linha (min)', formula: 'DUR(code ~ "goleiro-linha")', fmt: 'min' }
    ],
    basquete: [
      { name: 'Pontos', formula: 'COUNT(code = "Cesta de 2") * 2 + COUNT(code = "Cesta de 3") * 3 + COUNT(code = "Lance livre convertido")', fmt: 'num' },
      { name: 'Aproveitamento de 2', formula: 'COUNT(code = "Cesta de 2") / (COUNT(code = "Cesta de 2") + COUNT(code = "Arremesso de 2 errado")) * 100', fmt: 'pct' },
      { name: 'Aproveitamento de 3', formula: 'COUNT(code = "Cesta de 3") / (COUNT(code = "Cesta de 3") + COUNT(code = "Arremesso de 3 errado")) * 100', fmt: 'pct' },
      { name: 'Lances livres', formula: 'COUNT(code = "Lance livre convertido") / (COUNT(code = "Lance livre convertido") + COUNT(code = "Lance livre errado")) * 100', fmt: 'pct' },
      { name: 'Pontos de pick and roll', formula: 'COUNT(code = "Cesta de 2" AND label = "Pick and roll") * 2 + COUNT(code = "Cesta de 3" AND label = "Pick and roll") * 3', fmt: 'num' },
      { name: 'Rebotes ofensivos', formula: 'COUNT(code = "Rebote ofensivo")', fmt: 'num' }
    ],
    volei: [
      { name: 'Eficiência de ataque', formula: '(COUNT(code = "Ataque" AND label = "#") - COUNT(code = "Ataque" AND (label = "=" OR label = "/"))) / COUNT(code = "Ataque") * 100', fmt: 'pct' },
      { name: 'Aproveitamento de ataque', formula: 'COUNT(code = "Ataque" AND label = "#") / COUNT(code = "Ataque") * 100', fmt: 'pct' },
      { name: 'Recepção positiva', formula: 'COUNT(code = "Recepção" AND (label = "#" OR label = "+")) / COUNT(code = "Recepção") * 100', fmt: 'pct' },
      { name: 'Aces', formula: 'COUNT(code = "Saque" AND label = "#")', fmt: 'num' },
      { name: 'Erros de saque', formula: 'COUNT(code = "Saque" AND label = "=")', fmt: 'num' },
      { name: 'Pontos de bloqueio', formula: 'COUNT(code = "Bloqueio" AND label = "#")', fmt: 'num' }
    ]
  };
  function indicators() {
    const sp = S.sport();
    if (sp !== 'futebol') { const o = S.sportSettings(sp); if (!o.indicators) o.indicators = U.deepClone(DEFAULT_IND_BY[sp] || []); return o.indicators; }
    if (!S.lib.settings.indicators) S.lib.settings.indicators = U.deepClone(DEFAULT_IND);
    // o exemplo antigo usava um label que não existe no painel padrão (sempre dava 0)
    const old = S.lib.settings.indicators.find(x => x.formula === 'COUNT(code = "Recuperação" AND label = "Campo de ataque")');
    if (old) { Object.assign(old, DEFAULT_IND.find(x => x.name === 'Passes progressivos certos')); S.saveLib(); }
    return S.lib.settings.indicators;
  }
  function fmtVal(v, f) { return f === 'pct' ? U.fmtNum(v, 1) + '%' : f === 'dec' ? U.fmtNum(v, 2) : f === 'min' ? U.fmtNum(v / 60, 1) + ' min' : U.fmtNum(v, 0); }
  function statInsts() {
    const p = S.project; let ins = S.activeInstances(p);
    if (st.period >= 0) ins = ins.filter(i => O.periodIndex(O.moment(i), p.periods) === st.period);
    return ins;
  }
  function duelRows(ins) {
    const hc = S.teamColor('home'), ac = S.teamColor('away');
    const by = U.groupBy(ins.filter(i => i.team), i => i.code);
    const rows = [...by].map(([c, a]) => ({ c, h: a.filter(i => i.team === 'home').length, a: a.filter(i => i.team === 'away').length })).sort((x, y) => (y.h + y.a) - (x.h + x.a));
    const max = Math.max(1, ...rows.map(r => Math.max(r.h, r.a)));
    return '<div class="duel">' + rows.map(r => '<div class="row" style="justify-content:flex-end"><span class="v">' + r.h + '</span><div class="bh" style="width:' + (r.h / max * 100) + '%;max-width:calc(100% - 30px);background:' + hc + '"></div></div><div class="lab">' + U.esc(r.c) + '</div><div class="row"><div class="ba" style="width:' + (r.a / max * 100) + '%;max-width:calc(100% - 30px);background:' + ac + '"></div><span class="v">' + r.a + '</span></div>').join('') + '</div>';
  }
  function donut(a, b, ca, cb) {
    const t = a + b || 1, ang = a / t * Math.PI * 2, r = 60, cx = 70, cy = 70;
    const x = cx + r * Math.sin(ang), y = cy - r * Math.cos(ang), large = ang > Math.PI ? 1 : 0;
    const arc = a && b ? '<path d="M' + cx + ' ' + (cy - r) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x + ' ' + y + '" stroke="' + ca + '" stroke-width="22" fill="none"/><path d="M' + x + ' ' + y + ' A' + r + ' ' + r + ' 0 ' + (1 - large) + ' 1 ' + cx + ' ' + (cy - r) + '" stroke="' + cb + '" stroke-width="22" fill="none"/>' : '<circle cx="70" cy="70" r="60" stroke="' + (a ? ca : b ? cb : '#555') + '" stroke-width="22" fill="none"/>';
    return '<svg viewBox="0 0 140 140" width="140" height="140">' + arc + '<text x="70" y="66" text-anchor="middle" font-family="Bahnschrift" font-size="20" font-weight="700" fill="currentColor">' + Math.round(a / t * 100) + '%</text><text x="70" y="86" text-anchor="middle" font-family="Bahnschrift" font-size="12" fill="currentColor" opacity=".7">' + Math.round(b / t * 100) + '%</text></svg>';
  }
  function renderResumo(box) {
    const p = S.project, ins = statInsts(), set = S.lib.settings;
    const shots = S.shots(ins); // o mesmo chute (Finalização + Gol) conta uma vez
    const xgH = U.sum(shots.filter(g => g.team === 'home'), g => g.xg), xgA = U.sum(shots.filter(g => g.team === 'away'), g => g.xg);
    const span = [(p.periods[0] && p.periods[0].start) || 0, p.duration || (Ozzy.workspace.player && Ozzy.workspace.player.duration()) || 0];
    const pc = S.possessionCodes(), pos = O.possession(ins, pc.home, pc.away, span[1] > span[0] && st.period < 0 ? span : null);
    const sk = Ozzy.sportStats.kpis(p, ins);
    box.innerHTML = '<div class="kpis"><div class="kpi"><b>' + ins.length + '</b><span>lances codificados</span></div><div class="kpi"><b>' + p.homeScore + ' × ' + p.awayScore + '</b><span>' + (S.sport(p) === 'volei' ? 'sets' : 'placar') + '</span></div>' +
      (sk ? sk.map(([v, l]) => '<div class="kpi"><b>' + U.esc(v) + '</b><span>' + U.esc(l) + '</span></div>').join('') :
      '<div class="kpi"><b>' + shots.filter(i => i.team === 'home').length + ' × ' + shots.filter(i => i.team === 'away').length + '</b><span>finalizações</span></div><div class="kpi"><b>' + U.fmtNum(xgH, 2) + ' × ' + U.fmtNum(xgA, 2) + '</b><span>xG estimado (modelo simples)</span></div>' +
      '<div class="kpi"><b>' + (pos.home + pos.away ? pos.homePct + '%' : '–') + '</b><span>posse do mandante (cronômetro)</span></div>') + '</div>' +
      '<div class="stats-cols"><div class="card"><div class="row" style="margin-bottom:12px"><b style="flex:1;color:' + S.teamColor('home') + '">' + U.esc(S.teamName('home')) + '</b><b style="color:' + S.teamColor('away') + '">' + U.esc(S.teamName('away')) + '</b></div>' + (ins.some(i => i.team) ? duelRows(ins) : '<p class="muted">Nenhum lance com equipe.</p>') + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:14px"><div class="card"><h3 style="margin-bottom:8px">Posse de bola</h3>' + (pos.home + pos.away ? '<div class="row" style="gap:20px">' + donut(pos.home, pos.away, S.teamColor('home'), S.teamColor('away')) + '<div class="small"><p><b>' + U.esc(S.teamName('home')) + '</b>: ' + U.fmtTime(pos.home, { noDec: true }) + '</p><p><b>' + U.esc(S.teamName('away')) + '</b>: ' + U.fmtTime(pos.away, { noDec: true }) + '</p>' + (pos.coverage != null ? '<p class="muted">Posse codificada em ' + U.fmtNum(pos.coverage, 0) + '% do tempo desde o início do jogo (' + U.fmtTime(pos.coded, { noDec: true }) + '). O restante é bola parada, bola fora ou trecho não codificado.</p>' : '') + '</div></div>' : '<p class="muted small">Use os botões "Posse Casa" e "Posse Visitante" (cronômetros exclusivos) durante a partida.</p>') + '</div>' +
      '<div class="card"><h3 style="margin-bottom:8px">Por período</h3>' + periodTable() + '</div></div></div>';
  }
  function periodTable() {
    const p = S.project, ins = S.activeInstances(p);
    const codes = [...new Set(ins.map(i => i.code))];
    const per = p.periods.map((x, i) => ({ name: x.name, i }));
    const cnt = (c, i, team) => ins.filter(x => x.code === c && O.periodIndex(O.moment(x), p.periods) === i && (!team || x.team === team)).length;
    return '<table class="t"><tr><th>Código</th>' + per.map(x => '<th class="n">' + U.esc(x.name) + '</th>').join('') + '</tr>' + codes.map(c => '<tr><td>' + U.esc(c) + '</td>' + per.map(x => '<td class="n">' + cnt(c, x.i) + '</td>').join('') + '</tr>').join('') + '</table>';
  }
  function renderJogadores(box) {
    const p = S.project, ins = statInsts().filter(i => i.player);
    const codes = [...new Set(ins.map(i => i.code))].sort((a, b) => ins.filter(i => i.code === b).length - ins.filter(i => i.code === a).length);
    const by = U.groupBy(ins, i => i.player);
    const players = [...by.keys()].sort((a, b) => by.get(b).length - by.get(a).length);
    if (!players.length) { box.innerHTML = '<div class="empty">Nenhum lance com jogador. No painel, depois de codificar, clique no número do jogador.</div>'; return; }
    box.innerHTML = '<div class="card" style="padding:0;overflow:auto"><table class="t"><thead><tr><th>Jogador</th><th class="n">Total</th>' + codes.map(c => '<th class="n">' + U.esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
      players.map(id => { const a = by.get(id), pl = S.player(id); return '<tr><td><i class="kit" style="height:12px;background:' + (pl ? (S.team(pl.teamId) || {}).color : '#888') + '"></i> ' + U.esc(S.playerLabel(id)) + '</td><td class="n"><b>' + a.length + '</b></td>' + codes.map(c => { const n = a.filter(i => i.code === c).length; return '<td class="n' + (n ? ' cell' : '') + '" data-p="' + id + '" data-c="' + U.esc(c) + '" style="' + (n ? 'cursor:pointer' : 'color:var(--faint)') + '">' + (n || '·') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    $$('td.cell', box).forEach(td => td.onclick = () => Ozzy.player.clipViewer(Ozzy.player.clipsFrom(ins.filter(i => i.player === td.dataset.p && i.code === td.dataset.c)), S.playerLabel(td.dataset.p) + ' — ' + td.dataset.c));
  }
  function renderIndicadores(box) {
    const p = S.project, ins = statInsts(), ctx = S.ctx(), list = indicators();
    box.innerHTML = '<p class="muted" style="margin-top:0">Indicadores calculados a partir do que foi codificado. Exemplo: <code>COUNT(code = "Finalização" AND label = "No gol") / COUNT(code = "Finalização") * 100</code>. Campos: code, label, player (autor), receiver (receptor), participant (autor ou receptor), team, period, note. Funções: COUNT, DUR (segundos), AVGDUR, XG. Operadores: = != ~ (contém), AND OR NOT.</p>' +
      '<div class="card" style="padding:0"><table class="t"><thead><tr><th>Indicador</th><th class="n">Total</th><th class="n">' + U.esc(S.teamName('home')) + '</th><th class="n">' + U.esc(S.teamName('away')) + '</th><th></th></tr></thead><tbody></tbody></table></div><div class="row" style="margin-top:10px"><button class="btn" data-add>' + I.plus + 'Novo indicador</button><button class="btn ghost sm" data-reset>Restaurar os exemplos</button></div>';
    const tb = $('tbody', box);
    list.forEach((ind, ix) => {
      let vals; try { vals = [ins, ins.filter(i => i.team === 'home'), ins.filter(i => i.team === 'away')].map(a => fmtVal(F.evalFormula(ind.formula, a, ctx), ind.fmt)); } catch (e) { vals = ['erro', '', '']; }
      const tr = h('<tr><td><b>' + U.esc(ind.name) + '</b><div class="small muted" style="font-family:Consolas,monospace">' + U.esc(ind.formula) + '</div></td>' + vals.map(v => '<td class="n" style="font-size:16px">' + v + '</td>').join('') + '<td style="white-space:nowrap"><button class="btn ghost icon sm" data-v title="Ver os lances">' + I.eye + '</button><button class="btn ghost icon sm" data-e title="Editar">' + I.edit + '</button><button class="btn ghost icon sm" data-d title="Excluir">' + I.trash + '</button></td></tr>');
      $('[data-v]', tr).onclick = () => { try { Ozzy.player.clipViewer(Ozzy.player.clipsFrom(F.sourceInstances(ind.formula, ins, ctx)), ind.name); } catch (e) { UI.toast(e.message, 'err'); } };
      $('[data-e]', tr).onclick = () => editInd(ind);
      $('[data-d]', tr).onclick = () => { list.splice(ix, 1); S.saveLib(); renderStats(); };
      tb.appendChild(tr);
    });
    $('[data-add]', box).onclick = () => editInd(null);
    $('[data-reset]', box).onclick = () => { const sp = S.sport(); if (sp === 'futebol') S.lib.settings.indicators = U.deepClone(DEFAULT_IND); else S.sportSettings(sp).indicators = U.deepClone(DEFAULT_IND_BY[sp] || []); S.saveLib(); renderStats(); };
  }
  async function editInd(ind) {
    const body = h('<div style="display:flex;flex-direction:column;gap:10px"><label class="f"><span>Nome</span><input class="input" name="n" value="' + U.esc(ind ? ind.name : '') + '"></label><label class="f"><span>Fórmula</span><textarea class="input" name="f" rows="3" style="font-family:Consolas,monospace">' + U.esc(ind ? ind.formula : 'COUNT(code = "")') + '</textarea></label>' +
      '<label class="f"><span>Mostrar como</span><select class="input" name="t"><option value="num">Número inteiro</option><option value="dec">Número com decimais</option><option value="pct">Porcentagem</option><option value="min">Minutos (para DUR)</option></select></label><div class="small" data-prev></div></div>');
    $('[name=t]', body).value = ind ? ind.fmt : 'num';
    const prev = () => { try { const v = F.evalFormula($('[name=f]', body).value, statInsts(), S.ctx()); $('[data-prev]', body).innerHTML = 'Resultado nesta partida: <b>' + fmtVal(v, $('[name=t]', body).value) + '</b>'; } catch (e) { $('[data-prev]', body).innerHTML = '<span style="color:var(--danger)">' + U.esc(e.message) + '</span>'; } };
    $('[name=f]', body).oninput = prev; $('[name=t]', body).onchange = prev; prev();
    const r = await UI.modal({ title: ind ? 'Editar indicador' : 'Novo indicador', body, enter: false, buttons: [{ label: 'Cancelar', value: null }, { label: 'Salvar', primary: true, onClick: b => { try { F.compile($('[name=f]', b).value); } catch (e) { UI.toast(e.message, 'err'); return false; } return { name: $('[name=n]', b).value.trim() || 'Indicador', formula: $('[name=f]', b).value.trim(), fmt: $('[name=t]', b).value }; } }] });
    if (!r) return;
    if (ind) Object.assign(ind, r); else indicators().push(r);
    S.saveLib(); renderStats();
  }
  async function renderComparar(box) {
    const sp = S.sport(), prof = SP.get(sp), perMin = SP.perMinutes(sp, S.rules());
    const ps = (await S.allProjects()).filter(p => SP.sportOf(p) === sp); // só partidas do mesmo esporte
    if (st.tab !== 'comparar' || S.sport() !== sp) return; // a aba mudou enquanto as partidas carregavam
    // cópias nunca contam; por padrão só a timeline principal de cada partida (a "Importado" e outras não inflam os números)
    if (st.cmpAllTl == null) st.cmpAllTl = false;
    const all = ps.flatMap(p => p.instances.filter(i => !i.copyOf && (st.cmpAllTl || !p.timelines.length || i.timeline === p.timelines[0].id)).map(i => ({ p, i })));
    const allCodes = [...new Set(all.map(x => x.i.code))];
    const DEF = { futebol: ['Finalização', 'Passe progressivo', 'Recuperação', 'Desarme', 'Cruzamento', 'Perda de posse', 'Condução', 'Interceptação'], futsal: ['Finalização', 'Passe', 'Recuperação', 'Desarme', 'Drible', 'Perda de posse', 'Falta', 'Interceptação'],
      basquete: ['Cesta de 2', 'Cesta de 3', 'Lance livre convertido', 'Rebote defensivo', 'Rebote ofensivo', 'Assistência', 'Roubo de bola', 'Erro (perda de bola)'], volei: ['Saque', 'Recepção', 'Ataque', 'Bloqueio', 'Defesa', 'Levantamento'] };
    if (!st.cmpCodes || st.cmpSport !== sp) { st.cmpCodes = allCodes.filter(c => DEF[sp].includes(c)).slice(0, 8); st.cmpSport = sp; st.cmp = []; }
    const unit = sp === 'volei' ? 'set' : perMin + ' minutos';
    const players = [...new Set(all.map(x => x.i.player).filter(Boolean))].sort((a, b) => S.playerLabel(a).localeCompare(S.playerLabel(b), 'pt-BR', { numeric: true }));
    const colors = ['#F2C230', '#3B82F6', '#EC4899', '#14B8A6'];
    const data = st.cmp.map(id => {
      const pids = [...new Set(all.filter(x => x.i.player === id || x.i.player2 === id).map(x => x.p.id))];
      const games = pids.length || 1;
      // por N min (90 futebol, 40 futsal/FIBA, 48 NBA): minutos jogados pela escalação e substituições (partida sem esses dados conta o jogo inteiro)
      // vôlei: por set disputado na partida
      // por N minutos: só partidas em que os minutos são conhecidos (escalação/substituições); as outras ficam de fora da média
      let assumed = 0;
      const full = sp === 'volei' ? 1 : perMin, known = new Set();
      const mins = pids.reduce((s, pid) => {
        const pr = ps.find(p => p.id === pid);
        if (sp === 'volei') { known.add(pid); return s + Math.max(1, S.rallies(pr).sets.filter(x => x.score.home + x.score.away).length); }
        const m = prof.clock === 'stopped' ? SP.minutesOnCourt(pr, id) : O.minutesPlayed(pr, id);
        if (m == null) { assumed++; return s; }
        known.add(pid); return s + m;
      }, 0);
      const use = st.per90 ? all.filter(x => known.has(x.p.id)) : all;
      const few = st.per90 && sp !== 'volei' && mins < full;
      const div = st.per90 ? mins / full : games;
      return { id, games, mins, few, assumed, vals: st.cmpCodes.map(c => div > 0 ? use.filter(x => x.i.player === id && x.i.code === c).length / div : NaN) };
    });
    const max = st.cmpCodes.map((c, k) => Math.max(0.0001, ...data.filter(d => !d.few && !isNaN(d.vals[k])).map(d => d.vals[k]))); // quem jogou pouco não define a escala
    const n = st.cmpCodes.length, R = 150, cx = 200, cy = 190;
    const pt = (k, v) => { const a = -Math.PI / 2 + k / n * Math.PI * 2; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
    let svg = '<svg viewBox="0 0 400 390" style="max-width:520px;width:100%">';
    if (n >= 3) {
      for (const lv of [0.25, 0.5, 0.75, 1]) svg += '<polygon points="' + st.cmpCodes.map((c, k) => pt(k, lv).join(',')).join(' ') + '" fill="none" stroke="currentColor" stroke-opacity=".15"/>';
      st.cmpCodes.forEach((c, k) => { const [x, y] = pt(k, 1.12); svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + pt(k, 1)[0] + '" y2="' + pt(k, 1)[1] + '" stroke="currentColor" stroke-opacity=".15"/><text x="' + x + '" y="' + y + '" text-anchor="middle" font-size="11" fill="currentColor" opacity=".8">' + U.esc(c) + '</text>'; });
      data.forEach((d, j) => { svg += '<polygon points="' + d.vals.map((v, k) => pt(k, v / max[k]).join(',')).join(' ') + '" fill="' + colors[j] + '" fill-opacity=".18" stroke="' + colors[j] + '" stroke-width="2.5"/>'; });
    } else svg += '<text x="200" y="190" text-anchor="middle" fill="currentColor" opacity=".6">Escolha pelo menos 3 códigos</text>';
    svg += '</svg>';
    box.innerHTML = '<div class="row" style="margin-bottom:8px"><span class="seg"><button data-pm="0" aria-pressed="' + !st.per90 + '">Por jogo</button><button data-pm="1" aria-pressed="' + !!st.per90 + '">Por ' + unit + '</button></span><span class="muted small">' + (st.per90 ? (sp === 'volei' ? 'Sets disputados em cada partida.' : 'Minutos jogados vêm da escalação e das substituições de cada partida.') : '') + '</span></div><p class="muted" style="margin-top:0">' + (st.per90 ? 'Média por ' + (sp === 'volei' ? 'set' : perMin + ' minutos jogados') : 'Média por partida') + ' de cada ação, somando todas as partidas de ' + U.esc(prof.name.toLowerCase()) + ' da biblioteca. Cada eixo vai de 0 até o maior valor entre os escolhidos.</p><div class="stats-cols"><div class="card"><h3>Jogadores (até 4)</h3><div class="grp cplayers" style="display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 14px;max-height:180px;overflow:auto"></div><h3>Ações</h3><div class="grp ccodes" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px"></div></div>' +
      '<div class="card" style="display:flex;flex-direction:column;align-items:center" data-radar>' + svg + '<div class="legend">' + data.map((d, j) => '<span><i class="swatch" style="background:' + colors[j] + '"></i> ' + U.esc(S.playerLabel(d.id)) + ' (' + d.games + ' jogos' + (st.per90 ? ', ' + Math.round(d.mins) + (sp === 'volei' ? ' sets' : ' min') + (d.assumed ? ', ' + d.assumed + ' sem escalação, fora da média' : '') : '') + ')' + (d.few ? ' <b style="color:var(--danger)">poucos minutos</b>' : '') + '</span>').join('') + '</div>' +
      (data.length ? '<table class="t" style="margin-top:12px"><tr><th>' + (st.per90 ? 'Por ' + (sp === 'volei' ? 'set' : perMin + ' min') : 'Por jogo') + '</th>' + data.map(d => '<th class="n">' + U.esc((S.player(d.id) || {}).number || '') + '</th>').join('') + '</tr>' + st.cmpCodes.map((c, k) => '<tr><td>' + U.esc(c) + '</td>' + data.map(d => '<td class="n"' + (d.few ? ' style="color:var(--faint)" title="Poucos minutos jogados: valor pouco confiável"' : '') + '>' + U.fmtNum(d.vals[k], 1) + '</td>').join('') + '</tr>').join('') + '</table>' : '') + '<button class="btn sm" data-png style="margin-top:10px">' + I.download + 'Salvar imagem</button></div></div>';
    $$('[data-pm]', box).forEach(b => b.onclick = () => { st.per90 = b.dataset.pm === '1'; renderStats(); });
    const cp = $('.cplayers', box);
    for (const id of players) { const c = h('<button class="chip sel' + (st.cmp.includes(id) ? ' on' : '') + '">' + U.esc(S.playerLabel(id)) + '</button>'); c.onclick = () => { const i = st.cmp.indexOf(id); if (i >= 0) st.cmp.splice(i, 1); else if (st.cmp.length < 4) st.cmp.push(id); else UI.toast('Compare até 4 jogadores'); renderStats(); }; cp.appendChild(c); }
    if (!players.length) cp.innerHTML = '<span class="muted small">Nenhum lance com jogador nas partidas.</span>';
    const cc = $('.ccodes', box);
    for (const c of allCodes) { const b = h('<button class="chip sel' + (st.cmpCodes.includes(c) ? ' on' : '') + '">' + U.esc(c) + '</button>'); b.onclick = () => { const i = st.cmpCodes.indexOf(c); i >= 0 ? st.cmpCodes.splice(i, 1) : st.cmpCodes.push(c); renderStats(); }; cc.appendChild(b); }
    $('[data-png]', box).onclick = () => Ozzy.exporter.svgToPng($('[data-radar] svg', box), 'comparacao-jogadores.png', '#17202A');
  }
  function renderStats() {
    const r = st.root; if (!S.project) return;
    const extra = Ozzy.sportStats.tabs(S.sport());
    const base = [['resumo', 'Resumo']].concat(extra.map(x => [x[0], x[1]]), [['jogadores', 'Jogadores'], ['indicadores', 'Indicadores'], ['comparar', 'Comparar jogadores']]);
    if (!base.find(b => b[0] === st.tab)) st.tab = 'resumo';
    $('.tabs', r).innerHTML = base.map(([k, t]) => '<button data-t="' + k + '">' + t + '</button>').join('');
    $$('.tabs button', r).forEach(b => { b.onclick = () => { st.tab = b.dataset.t; renderStats(); }; b.setAttribute('aria-selected', b.dataset.t === st.tab); });
    $('[data-per]', r).innerHTML = '<option value="-1">Partida inteira</option>' + S.project.periods.map((x, i) => '<option value="' + i + '"' + (st.period === i ? ' selected' : '') + '>' + U.esc(x.name) + '</option>').join('');
    $('[data-per]', r).classList.toggle('hidden', st.tab === 'comparar');
    const box = $('.sout', r);
    const ex = extra.find(x => x[0] === st.tab);
    if (ex) ex[2](box, statInsts(), st.period);
    else ({ resumo: renderResumo, jogadores: renderJogadores, indicadores: renderIndicadores, comparar: renderComparar })[st.tab](box);
  }
  UI.registerView('estatisticas', {
    init(el) {
      st.root = el;
      el.innerHTML = '<div class="page" style="max-width:1400px"><div class="page-head"><div><h1>Números da partida</h1><p>Tudo calculado a partir dos lances codificados. Clique nos números para ver os vídeos.</p></div><select class="input" data-per style="width:auto"></select><button class="btn" data-xlsx>' + I.download + 'Excel</button><button class="btn primary" data-pdf>' + I.pdf + 'Relatório PDF</button></div>' +
        '<div class="tabs"></div><div class="sout"></div></div>';
      $('[data-per]', el).onchange = e => { st.period = +e.target.value; renderStats(); };
      $('[data-pdf]', el).onclick = () => Ozzy.reports.matchPDF();
      $('[data-xlsx]', el).onclick = () => Ozzy.exporter.exportXLSX();
    },
    show() { renderStats(); }
  });

  Ozzy.analysis = { indicators, fmtVal, duelRows, periodTable, donut, statInsts, findState: find };
})();
