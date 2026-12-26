/* Tela "Competição": junta as partidas de um campeonato (mesmo esporte): ranking de equipes e de atletas,
 * comparação lado a lado de equipes e relatório PDF. Pensada para federações e para quem acompanha a liga inteira. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, SP = Ozzy.sports, B = Ozzy.bridge;
  const { h, $, $$, I } = UI;
  const st = { root: null, sport: '', comp: '', season: '', tab: 'equipes', sortT: null, sortP: null, cmp: [], data: null };

  const per = (v, g) => g ? (v || 0) / g : 0;
  const rk = v => v == null || isNaN(v) ? -1e9 : v; // valor para ordenar: vazio fica no fim
  const pct = (a, b) => b ? a / b * 100 : null;
  const add = (o, k, v) => { o[k] = (o[k] || 0) + (v || 0); };
  const isRed = i => /vermelh/i.test(i.code) || (i.labels || []).some(l => /^vermelho$/i.test(l.text));
  const isYel = i => /amarel/i.test(i.code) || (i.labels || []).some(l => /^amarelo$/i.test(l.text));

  /* ---------- linhas por equipe e por atleta numa partida ---------- */
  function lines(p) {
    const sp = SP.sportOf(p), ctx = S.ctx(p), ins = p.instances.filter(i => !i.copyOf), out = { teams: {}, players: {} };
    const sides = { home: p.homeTeamId, away: p.awayTeamId };
    const T = side => { const id = sides[side]; if (!id) return null; return out.teams[id] = out.teams[id] || { games: 0 }; };
    const P = id => out.players[id] = out.players[id] || { games: 0 };
    const sf = { home: p.homeScore || 0, away: p.awayScore || 0 };
    for (const side of ['home', 'away']) {
      const t = T(side); if (!t) continue;
      const o = side === 'home' ? 'away' : 'home';
      t.games = 1; t.for = sf[side]; t.against = sf[o];
      t.win = sf[side] > sf[o] ? 1 : 0; t.draw = sf[side] === sf[o] ? 1 : 0; t.loss = sf[side] < sf[o] ? 1 : 0;
    }
    const mine = side => ins.filter(i => i.team === side);
    if (sp === 'futebol' || sp === 'futsal') {
      const shots = S.shots(ins, p), pc = S.possessionCodes(), pos = O.possession(ins, pc.home, pc.away);
      for (const side of ['home', 'away']) {
        const t = T(side); if (!t) continue;
        const o = side === 'home' ? 'away' : 'home', a = mine(side);
        t.shots = shots.filter(g => g.team === side).length; t.xg = U.sum(shots.filter(g => g.team === side), g => g.xg); t.xga = U.sum(shots.filter(g => g.team === o), g => g.xg);
        t.fouls = a.filter(SP.isFoul).length; t.yel = a.filter(isYel).length; t.red = a.filter(isRed).length;
        if (pos.home + pos.away) { t.posN = 1; t.pos = side === 'home' ? pos.homePct : pos.awayPct; }
      }
      for (const g of shots) { const pl = g.rep && g.rep.player; if (pl) { add(P(pl), 'shots', 1); add(P(pl), 'xg', g.xg); } }
      for (const i of ins) {
        if (i.player) { add(P(i.player), 'actions', 1); if (S.isGoal(i)) add(P(i.player), 'goals', 1); if (/recupera|desarme|intercepta/i.test(i.code)) add(P(i.player), 'rec', 1); if (SP.isFoul(i)) add(P(i.player), 'fouls', 1); }
        if (i.player2 && S.isGoal(i)) add(P(i.player2), 'ast', 1);
      }
    } else if (sp === 'basquete') {
      const b = SP.boxScore(ins, ctx);
      for (const side of ['home', 'away']) { const t = T(side); if (t) Object.assign(t, b.team[side]); }
      for (const [id, x] of Object.entries(b.players)) { Object.assign(P(id), x); const pm = SP.plusMinus(p, id, ctx); if (pm != null) P(id).pm = pm; }
    } else if (sp === 'volei') {
      const vs = SP.volleyStats(ins), r = S.rallies(p), so = SP.sideOut(r);
      const flat = c => { const o = {}; for (const [f, g] of Object.entries(c || {})) for (const [k, v] of Object.entries(g)) o[f + k] = v; return o; };
      for (const side of ['home', 'away']) {
        const t = T(side); if (!t) continue;
        Object.assign(t, flat(vs.team[side]), { recv: so[side].recv, so: so[side].so, serve: so[side].serve, bp: so[side].bp,
          ptsFor: U.sum(r.sets, s => s.score[side]), ptsAg: U.sum(r.sets, s => s.score[side === 'home' ? 'away' : 'home']) });
      }
      for (const [id, c] of Object.entries(vs.players)) Object.assign(P(id), flat(c));
    }
    for (const id of new Set(ins.flatMap(i => [i.player, i.player2]).filter(Boolean))) P(id).games = 1;
    return out;
  }
  function merge(into, l) { for (const [k, v] of Object.entries(l)) if (typeof v === 'number') into[k] = (into[k] || 0) + v; return into; }

  /* ---------- indicadores de cada esporte ---------- */
  const N = (k, name, f, fmt) => ({ k, name, f, fmt: fmt || 'num' });
  const vm = x => { const c = {}; for (const [k, v] of Object.entries(x)) { const m = k.match(/^(Saque|Recepção|Levantamento|Ataque|Bloqueio|Defesa)(.*)$/); if (m) { c[m[1]] = c[m[1]] || {}; c[m[1]][m[2]] = v; } } return SP.volleyMetrics(c); };
  function teamKpis(sp) {
    const base = [N('games', 'J', x => x.games), N('win', 'V', x => x.win)];
    if (sp === 'basquete') return base.concat([N('pf', 'Pts/jogo', x => per(x.for, x.games), 'dec'), N('pa', 'Sofridos/jogo', x => per(x.against, x.games), 'dec'), N('sd', 'Saldo/jogo', x => per(x.for - x.against, x.games), 'dec'),
      N('fgp', 'AR%', x => pct(x.fgm, x.fga), 'pct'), N('tpp', '3P%', x => pct(x.tpm, x.tpa), 'pct'), N('ftp', 'LL%', x => pct(x.ftm, x.fta), 'pct'), N('efg', 'eFG%', x => x.fga ? (x.fgm + 0.5 * x.tpm) / x.fga * 100 : null, 'pct'),
      N('reb', 'REB/jogo', x => per((x.oreb || 0) + (x.dreb || 0), x.games), 'dec'), N('ast', 'AST/jogo', x => per(x.ast, x.games), 'dec'), N('tov', 'ERR/jogo', x => per(x.tov, x.games), 'dec'), N('stl', 'ROU/jogo', x => per(x.stl, x.games), 'dec'), N('blk', 'TOC/jogo', x => per(x.blk, x.games), 'dec')]);
    if (sp === 'volei') return base.concat([N('sf', 'Sets pró', x => x.for), N('sa', 'Sets contra', x => x.against), N('pts', 'Pontos/jogo', x => per(x.ptsFor, x.games), 'dec'),
      N('so', 'Side-out %', x => pct(x.so, x.recv), 'pct'), N('bp', 'Break-point %', x => pct(x.bp, x.serve), 'pct'), N('ae', 'Efic. ataque', x => vm(x).att.eff, 'pct'), N('rp', 'Recepção pos.', x => vm(x).rec.pos, 'pct'),
      N('ace', 'Aces/jogo', x => per(vm(x).serve.ace, x.games), 'dec'), N('se', 'Erros saque/jogo', x => per(vm(x).serve.err, x.games), 'dec'), N('blk', 'Bloqueios/jogo', x => per(vm(x).block.pts, x.games), 'dec')]);
    return base.concat([N('draw', 'E', x => x.draw), N('loss', 'D', x => x.loss), N('gf', 'Gols pró', x => x.for), N('ga', 'Gols contra', x => x.against), N('gd', 'Saldo', x => x.for - x.against),
      N('sh', 'Finaliz./jogo', x => per(x.shots, x.games), 'dec'), N('xg', 'xG/jogo', x => per(x.xg, x.games), 'dec'), N('xga', 'xG contra/jogo', x => per(x.xga, x.games), 'dec'),
      N('pos', 'Posse %', x => x.posN ? x.pos / x.posN : null, 'pct'), N('fo', 'Faltas/jogo', x => per(x.fouls, x.games), 'dec'), N('yel', 'Amarelos', x => x.yel), N('red', 'Vermelhos', x => x.red)]);
  }
  function playerKpis(sp) {
    const base = [N('games', 'J', x => x.games)];
    if (sp === 'basquete') return base.concat([N('pts', 'Pts/jogo', x => per(x.pts, x.games), 'dec'), N('reb', 'REB/jogo', x => per((x.oreb || 0) + (x.dreb || 0), x.games), 'dec'), N('ast', 'AST/jogo', x => per(x.ast, x.games), 'dec'),
      N('stl', 'ROU/jogo', x => per(x.stl, x.games), 'dec'), N('blk', 'TOC/jogo', x => per(x.blk, x.games), 'dec'), N('fgp', 'AR%', x => pct(x.fgm, x.fga), 'pct'), N('tpp', '3P%', x => pct(x.tpm, x.tpa), 'pct'), N('ftp', 'LL%', x => pct(x.ftm, x.fta), 'pct'),
      N('pm', '+/-', x => x.pm == null ? null : x.pm), N('pf', 'Faltas/jogo', x => per(x.pf, x.games), 'dec')]);
    if (sp === 'volei') return base.concat([N('pts', 'Pontos', x => vm(x).pts), N('ppg', 'Pontos/jogo', x => per(vm(x).pts, x.games), 'dec'), N('ae', 'Efic. ataque', x => vm(x).att.eff, 'pct'), N('ak', 'Apr. ataque', x => vm(x).att.pct, 'pct'),
      N('ace', 'Aces', x => vm(x).serve.ace), N('rp', 'Recepção pos.', x => vm(x).rec.pos, 'pct'), N('rt', 'Recepções', x => vm(x).rec.tot), N('blk', 'Bloqueios', x => vm(x).block.pts)]);
    return base.concat([N('goals', 'Gols', x => x.goals || 0), N('gpg', 'Gols/jogo', x => per(x.goals, x.games), 'dec'), N('ast', 'Assist.', x => x.ast || 0), N('shots', 'Finaliz.', x => x.shots || 0), N('xg', 'xG', x => x.xg || 0, 'dec'),
      N('rec', 'Recuperações', x => x.rec || 0), N('apg', 'Ações/jogo', x => per(x.actions, x.games), 'dec'), N('fo', 'Faltas', x => x.fouls || 0)]);
  }
  const fmt = (v, f) => v == null || isNaN(v) ? '–' : f === 'pct' ? U.fmtNum(v, 1) + '%' : f === 'dec' ? U.fmtNum(v, 1) : U.fmtNum(v, 0);

  /* ---------- dados ---------- */
  async function load() {
    const sp = st.sport;
    const entries = S.lib.projects.filter(e => (e.sport || 'futebol') === sp && (!st.comp || e.competition === st.comp) && (!st.season || e.season === st.season));
    const ps = []; let empty = 0;
    // partida criada mas ainda não codificada não é um 0 × 0: contaria como empate de verdade
    for (const e of entries) { const p = await S.tryLoad(e.id); if (!p) continue; if (p.instances.length || p.homeScore || p.awayScore) ps.push(p); else empty++; }
    const teams = {}, players = {};
    for (const p of ps) { const l = lines(p); for (const [id, x] of Object.entries(l.teams)) merge(teams[id] = teams[id] || {}, x); for (const [id, x] of Object.entries(l.players)) merge(players[id] = players[id] || {}, x); }
    st.data = { ps, teams, players, empty };
  }
  function table(rows, kpis, sortK, onSort, nameCol, minGames) {
    const k = kpis.find(x => x.k === sortK) || kpis[Math.min(2, kpis.length - 1)];
    const list = rows.filter(r => r.x.games >= (minGames || 0)).map(r => Object.assign(r, { v: kpis.map(q => q.f(r.x)) }));
    const ix = kpis.indexOf(k);
    list.sort((a, b) => rk(b.v[ix]) - rk(a.v[ix]));
    const tbl = h('<table class="t"><thead><tr><th>#</th><th>' + nameCol + '</th>' + kpis.map(q => '<th class="n click" data-k="' + q.k + '"' + (q === k ? ' style="color:var(--accent)"' : '') + ' title="Ordenar">' + U.esc(q.name) + (q === k ? ' ▾' : '') + '</th>').join('') + '</tr></thead><tbody>' +
      list.map((r, n) => '<tr><td class="n">' + (n + 1) + '</td><td>' + r.label + '</td>' + r.v.map((v, j) => '<td class="n">' + fmt(v, kpis[j].fmt) + '</td>').join('') + '</tr>').join('') + '</tbody></table>');
    $$('th[data-k]', tbl).forEach(th => th.onclick = () => onSort(th.dataset.k));
    return { el: tbl, list };
  }
  const teamLabel = id => { const t = S.team(id); return '<i class="kit" style="height:12px;background:' + (t ? t.color : '#888') + '"></i> ' + U.esc(t ? t.name : '?'); };
  const playerLabel = id => { const pl = S.player(id), t = pl && S.team(pl.teamId); return U.esc(S.playerLabel(id) || '?') + (t ? ' <span class="muted small">' + U.esc(t.short || t.name) + '</span>' : ''); };

  function render() {
    const r = st.root, d = st.data, sp = st.sport, out = $('.cout', r);
    $$('.tabs button', r).forEach(b => b.setAttribute('aria-selected', b.dataset.t === st.tab));
    const left = d.empty ? '<p class="muted small">' + d.empty + (d.empty === 1 ? ' partida ficou' : ' partidas ficaram') + ' de fora: ainda sem lances e com placar 0 × 0.</p>' : '';
    if (!d.ps.length) { out.innerHTML = '<div class="empty"><h3>Nenhuma partida</h3><p>Não há partidas de ' + U.esc(SP.get(sp).name.toLowerCase()) + ' com esses filtros. Em Partidas › Dados da partida, preencha a competição e a temporada.</p>' + left + '</div>'; return; }
    const head = '<p class="muted" style="margin-top:0">' + d.ps.length + (d.ps.length === 1 ? ' partida' : ' partidas') + ' de ' + U.esc(SP.get(sp).name.toLowerCase()) + (st.comp ? ' · ' + U.esc(st.comp) : '') + (st.season ? ' · ' + U.esc(st.season) : '') + '. Clique no título de uma coluna para ordenar. Números calculados a partir da codificação de cada partida.</p>';
    out.innerHTML = head + left;
    if (st.tab === 'equipes') {
      const t = table(Object.entries(d.teams).map(([id, x]) => ({ id, x, label: teamLabel(id) })), teamKpis(sp), st.sortT, k => { st.sortT = k; render(); }, 'Equipe');
      const c = h('<div class="card" style="padding:0;overflow:auto"></div>'); c.appendChild(t.el); out.appendChild(c);
    } else if (st.tab === 'atletas') {
      const minG = +($('[name=ming]', r) || { value: 0 }).value || 0;
      const t = table(Object.entries(d.players).map(([id, x]) => ({ id, x, label: playerLabel(id) })), playerKpis(sp), st.sortP, k => { st.sortP = k; render(); }, 'Atleta', minG);
      const bar = h('<div class="row" style="margin-bottom:8px"><label class="small muted row">Mínimo de jogos <input class="input num" type="number" min="0" name="ming" value="' + minG + '" style="width:64px"></label><span class="muted small">' + t.list.length + ' atletas</span></div>');
      $('input', bar).onchange = () => render();
      out.appendChild(bar);
      const c = h('<div class="card" style="padding:0;overflow:auto;max-height:calc(100vh - 290px)"></div>'); c.appendChild(t.el); out.appendChild(c);
    } else {
      const ids = Object.keys(d.teams);
      st.cmp = st.cmp.filter(id => ids.includes(id));
      const chips = h('<div class="row wrap" style="gap:4px;margin-bottom:10px"></div>');
      for (const id of ids) { const b = h('<button class="chip sel' + (st.cmp.includes(id) ? ' on' : '') + '">' + teamLabel(id) + '</button>'); b.onclick = () => { const i = st.cmp.indexOf(id); if (i >= 0) st.cmp.splice(i, 1); else if (st.cmp.length < 4) st.cmp.push(id); else UI.toast('Compare até 4 equipes'); render(); }; chips.appendChild(b); }
      out.appendChild(h('<p class="small muted" style="margin:0 0 6px">Escolha de 2 a 4 equipes. Em verde, o melhor valor de cada linha.</p>')); out.appendChild(chips);
      if (st.cmp.length >= 2) out.appendChild(h('<div class="card" style="padding:0;overflow:auto">' + cmpTable(sp, st.cmp, d) + '</div>'));
    }
  }
  const LOWER_BETTER = new Set(['pa', 'ga', 'xga', 'tov', 'fo', 'yel', 'red', 'loss', 'sa', 'se']);
  function cmpTable(sp, ids, d) {
    const ks = teamKpis(sp);
    return '<table class="t"><tr><th></th>' + ids.map(id => '<th class="n">' + teamLabel(id) + '</th>').join('') + '</tr>' + ks.map(q => {
      const vals = ids.map(id => q.f(d.teams[id])), ok = vals.filter(v => v != null);
      const best = ok.length ? (LOWER_BETTER.has(q.k) ? Math.min(...ok) : Math.max(...ok)) : null;
      return '<tr><td>' + U.esc(q.name) + '</td>' + vals.map(v => '<td class="n"' + (v != null && v === best && ok.length > 1 ? ' style="color:var(--accent);font-weight:700"' : '') + '>' + fmt(v, q.fmt) + '</td>').join('') + '</tr>';
    }).join('') + '</table>';
  }
  async function pdf() {
    const d = st.data, sp = st.sport; if (!d || !d.ps.length) return UI.toast('Nenhuma partida para o relatório');
    const tk = teamKpis(sp), pk = playerKpis(sp);
    const tt = table(Object.entries(d.teams).map(([id, x]) => ({ id, x, label: U.esc((S.team(id) || {}).name || '?') })), tk, st.sortT, () => { }, 'Equipe');
    const tops = pk.filter(q => q.k !== 'games').slice(0, 6).map(q => {
      const list = Object.entries(d.players).map(([id, x]) => ({ id, v: q.f(x), g: x.games })).filter(x => x.v != null && !isNaN(x.v) && x.g > 0).sort((a, b) => b.v - a.v).slice(0, 10);
      return '<div><h2>' + U.esc(q.name) + '</h2><table>' + list.map((x, n) => '<tr><td>' + (n + 1) + '</td><td>' + U.esc(S.playerLabel(x.id) || '?') + '</td><td class="n">' + fmt(x.v, q.fmt) + '</td></tr>').join('') + '</table></div>';
    });
    const title = 'Competição' + (st.comp ? ' — ' + st.comp : '') + (st.season ? ' ' + st.season : '');
    const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>' + Ozzy.reports.CSS + '</style></head><body><div class="page"><div class="hdr"><div style="flex:1"><h1>' + U.esc(title) + '</h1><div class="muted">' + U.esc(SP.get(sp).name) + ' · ' + d.ps.length + ' partidas</div></div></div>' +
      '<h2>Equipes</h2>' + tt.el.outerHTML.replace(/ class="n click"/g, ' class="n"').replace(/ ▾/g, '') +
      (st.cmp.length >= 2 ? '<h2>Comparação</h2>' + cmpTable(sp, st.cmp, d).replace(/<i class="kit"[^>]*><\/i>/g, '') : '') +
      '<div class="two">' + tops.join('') + '</div><div class="foot">Gerado pelo OzzySportsAnalysis em ' + new Date().toLocaleString('pt-BR') + '. Números calculados a partir da codificação das partidas.</div></div></body></html>';
    const out = await UI.printPDF(html, U.slug(title) + '.pdf');
    if (out) UI.toast('Relatório gerado' + (B.isDesktop ? ': ' + out : ''));
  }
  async function refresh() {
    const r = st.root;
    $('[name=sp]', r).innerHTML = Ozzy.home.sportOpts(st.sport);
    const ents = S.lib.projects.filter(e => (e.sport || 'futebol') === st.sport);
    const comps = [...new Set(ents.map(e => e.competition).filter(Boolean))].sort(), seas = [...new Set(ents.filter(e => !st.comp || e.competition === st.comp).map(e => e.season).filter(Boolean))].sort().reverse();
    if (st.comp && !comps.includes(st.comp)) st.comp = '';
    if (st.season && !seas.includes(st.season)) st.season = '';
    $('[name=comp]', r).innerHTML = '<option value="">Todas as competições</option>' + comps.map(c => '<option' + (c === st.comp ? ' selected' : '') + '>' + U.esc(c) + '</option>').join('');
    $('[name=season]', r).innerHTML = '<option value="">Todas as temporadas</option>' + seas.map(c => '<option' + (c === st.season ? ' selected' : '') + '>' + U.esc(c) + '</option>').join('');
    $('.cout', r).innerHTML = '<p class="muted">Carregando partidas…</p>';
    await load(); render();
  }
  UI.registerView('competicao', {
    init(el) {
      st.root = el;
      el.innerHTML = '<div class="page" style="max-width:1500px"><div class="page-head"><div><h1>Competição</h1><p>O campeonato inteiro: ranking de equipes e de atletas e comparação entre equipes, a partir de todas as partidas codificadas.</p></div><button class="btn primary" data-pdf>' + I.pdf + 'Relatório PDF</button></div>' +
        '<div class="row wrap" style="margin-bottom:12px"><select class="input" name="sp" style="width:auto"></select><select class="input" name="comp" style="width:auto"></select><select class="input" name="season" style="width:auto"></select></div>' +
        '<div class="tabs"><button data-t="equipes">Equipes</button><button data-t="atletas">Atletas</button><button data-t="comparar">Comparar equipes</button></div><div class="cout"></div></div>';
      $('[name=sp]', el).onchange = e => { st.sport = e.target.value; st.comp = ''; st.season = ''; st.sortT = st.sortP = null; st.cmp = []; refresh(); };
      $('[name=comp]', el).onchange = e => { st.comp = e.target.value; refresh(); };
      $('[name=season]', el).onchange = e => { st.season = e.target.value; refresh(); };
      $$('.tabs button', el).forEach(b => b.onclick = () => { st.tab = b.dataset.t; render(); });
      $('[data-pdf]', el).onclick = pdf;
    },
    show() {
      if (!st.sport) { st.sport = S.project ? S.sport() : 'futebol'; if (S.project && S.project.competition) st.comp = S.project.competition; }
      refresh();
    }
  });
  Ozzy.competition = { lines, teamKpis, playerKpis };
})();
