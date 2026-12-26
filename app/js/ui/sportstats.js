/* Números próprios de cada esporte: box score do basquete, fundamentos e rodízios do vôlei, faltas e goleiro-linha
 * do futsal; avisos de faltas durante a codificação; seções do relatório PDF. */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, SP = Ozzy.sports;
  const { $$ } = UI;
  const pc = v => v == null ? '–' : U.fmtNum(v, 1) + '%';
  const ma = (m, a) => m + '/' + a;
  const nm = id => U.esc(S.playerLabel(id) || '?');

  /* ---------- avisos de faltas ---------- */
  function foulAlert(inst, personal) {
    const p = S.project; if (!p || !inst) return;
    const sp = S.sport(p), R = S.rules(p), t = O.moment(inst), k = O.periodIndex(t, p.periods);
    if (!personal && (inst.team === 'home' || inst.team === 'away') && k >= 0) {
      const n = SP.teamFouls(p, k)[inst.team], tn = S.teamName(inst.team);
      if (sp === 'futsal') {
        const w = R.teamFoulWarn || 5;
        if (n === w) UI.toast(w + 'ª falta acumulada de ' + tn + ' no tempo: a próxima é tiro livre direto sem barreira');
        else if (n > w) UI.toast(n + 'ª falta de ' + tn + ': tiro livre direto sem barreira (10 m)', 'err');
      } else if (sp === 'basquete') {
        const b = R.teamFoulBonus || 5;
        if (n === b - 1) UI.toast((b - 1) + 'ª falta de equipe de ' + tn + ' no quarto: a próxima dá lances livres');
        else if (n >= b) UI.toast(tn + ' no bônus: ' + n + ' faltas de equipe no quarto', 'err');
      }
    }
    if (sp === 'basquete' && inst.player) {
      const lim = R.foulLimit || 5, n = SP.personalFouls(p, inst.player), who = S.playerLabel(inst.player);
      if (n === lim - 1) UI.toast(who + ' está com ' + n + ' faltas (excluído na ' + lim + 'ª)');
      else if (n >= lim) UI.toast(who + ' excluído: ' + n + ' faltas', 'err');
    }
  }

  /* ---------- basquete ---------- */
  function teamPlayers(p, side, ids) {
    const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); if (!t) return [];
    const lu = p.lineup[side] || [];
    return t.players.filter(pl => ids.has(pl.id) || lu.includes(pl.id)).map(pl => pl.id);
  }
  function boxTable(p, side, box, opts) {
    const ctx = S.ctx(p), R = S.rules(p), ids = teamPlayers(p, side, new Set(Object.keys(box.players)));
    const row = (label, b, id) => {
      const m = SP.boxMetrics(b), mins = id ? SP.minutesOnCourt(p, id) : null, pm = id ? SP.plusMinus(p, id, ctx) : null, out = id && b.pf >= (R.foulLimit || 5);
      return '<tr' + (id ? ' class="click" data-p="' + id + '"' : '') + '><td>' + label + (out ? ' <b style="color:var(--danger)" title="Excluído por faltas">EXC</b>' : '') + '</td>' + (opts && opts.noMin ? '' : '<td class="n">' + (mins == null ? '–' : U.fmtNum(mins, 0)) + '</td>') + '<td class="n"><b>' + b.pts + '</b></td><td class="n">' + ma(b.fgm, b.fga) + '</td><td class="n">' + pc(m.fgp) + '</td><td class="n">' + ma(b.tpm, b.tpa) + '</td><td class="n">' + pc(m.tpp) + '</td><td class="n">' + ma(b.ftm, b.fta) + '</td><td class="n">' + pc(m.ftp) + '</td>' +
        '<td class="n">' + b.oreb + '</td><td class="n">' + b.dreb + '</td><td class="n">' + m.reb + '</td><td class="n">' + b.ast + '</td><td class="n">' + b.stl + '</td><td class="n">' + b.blk + '</td><td class="n">' + b.tov + '</td><td class="n">' + b.pf + '</td>' + (opts && opts.noMin ? '' : '<td class="n">' + (pm == null ? '–' : (pm > 0 ? '+' : '') + pm) + '</td>') + '</tr>';
    };
    const zero = { pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
    return '<table class="t"><thead><tr><th>' + U.esc(S.teamName(side, p)) + '</th>' + (opts && opts.noMin ? '' : '<th class="n" title="Minutos em quadra (escalação e substituições)">MIN</th>') + '<th class="n">PTS</th><th class="n">AR</th><th class="n">AR%</th><th class="n">3P</th><th class="n">3P%</th><th class="n">LL</th><th class="n">LL%</th><th class="n" title="Rebotes ofensivos">RO</th><th class="n" title="Rebotes defensivos">RD</th><th class="n">REB</th><th class="n" title="Assistências">AST</th><th class="n" title="Roubos de bola">ROU</th><th class="n" title="Tocos">TOC</th><th class="n" title="Erros (perdas de bola)">ERR</th><th class="n" title="Faltas">FAL</th>' + (opts && opts.noMin ? '' : '<th class="n">+/-</th>') + '</tr></thead><tbody>' +
      ids.map(id => row(nm(id), box.players[id] || zero, id)).join('') + row('<b>Equipe</b>', box.team[side], null) + '</tbody></table>';
  }
  function basketTeamCmp(p, box) {
    const H = box.team.home, A = box.team.away, mh = SP.boxMetrics(H), maw = SP.boxMetrics(A), ctx = S.ctx(p);
    const perQ = p.periods.map((x, k) => { const sc = { home: 0, away: 0 }; for (const i of p.instances) if (!i.copyOf && O.periodIndex(O.moment(i), p.periods) === k && (i.team === 'home' || i.team === 'away')) sc[i.team] += S.points(i, p); return [x.name, sc]; });
    const line = (lab, a, b) => '<tr><td>' + lab + '</td><td class="n">' + a + '</td><td class="n">' + b + '</td></tr>';
    void ctx;
    return '<table class="t"><tr><th></th><th class="n">' + U.esc(S.teamName('home', p)) + '</th><th class="n">' + U.esc(S.teamName('away', p)) + '</th></tr>' +
      perQ.map(([n, sc]) => line(U.esc(n), sc.home, sc.away)).join('') +
      line('Aproveitamento efetivo (eFG%)', pc(mh.efg), pc(maw.efg)) + line('Arremesso verdadeiro (TS%)', pc(mh.ts), pc(maw.ts)) +
      line('Posses (estimativa)', U.fmtNum(mh.poss, 0), U.fmtNum(maw.poss, 0)) + line('Pontos por 100 posses', mh.ortg == null ? '–' : U.fmtNum(mh.ortg, 1), maw.ortg == null ? '–' : U.fmtNum(maw.ortg, 1)) +
      line('Pontos de 2 / 3 / LL', (H.fgm - H.tpm) * 2 + ' / ' + H.tpm * 3 + ' / ' + H.ftm, (A.fgm - A.tpm) * 2 + ' / ' + A.tpm * 3 + ' / ' + A.ftm) + '</table>' +
      '<p class="muted small">Posses = arremessos − rebotes ofensivos + erros + 0,44 × lances livres. MIN e +/- usam a escalação (titulares) e as substituições registradas, com o início e o fim de cada quarto em Quartos.</p>';
  }
  function renderBox(box, ins) {
    const p = S.project, b = SP.boxScore(ins, S.ctx(p));
    box.innerHTML = '<div class="card" style="padding:0;overflow:auto;margin-bottom:14px">' + boxTable(p, 'home', b) + '</div><div class="card" style="padding:0;overflow:auto;margin-bottom:14px">' + boxTable(p, 'away', b) + '</div><div class="card"><h3 style="margin-bottom:8px">Equipes</h3>' + basketTeamCmp(p, b) + '</div>';
    clickPlayers(box, ins);
  }
  function clickPlayers(box, ins) {
    $$('tr[data-p]', box).forEach(tr => tr.onclick = () => { const id = tr.dataset.p, a = ins.filter(i => i.player === id || i.player2 === id); if (a.length) Ozzy.player.clipViewer(Ozzy.player.clipsFrom(a), S.playerLabel(id)); });
  }

  /* ---------- vôlei ---------- */
  function volleyTable(p, side, vs) {
    const ids = teamPlayers(p, side, new Set(Object.keys(vs.players)));
    const row = (label, c, id) => {
      const m = SP.volleyMetrics(c);
      return '<tr' + (id ? ' class="click" data-p="' + id + '"' : '') + '><td>' + label + '</td><td class="n"><b>' + m.pts + '</b></td>' +
        '<td class="n">' + m.serve.tot + '</td><td class="n">' + m.serve.ace + '</td><td class="n">' + m.serve.err + '</td><td class="n">' + pc(m.serve.eff) + '</td>' +
        '<td class="n">' + m.rec.tot + '</td><td class="n">' + pc(m.rec.pos) + '</td><td class="n">' + pc(m.rec.perf) + '</td><td class="n">' + m.rec.err + '</td>' +
        '<td class="n">' + m.att.tot + '</td><td class="n">' + m.att.kill + '</td><td class="n">' + m.att.err + '</td><td class="n">' + m.att.blk + '</td><td class="n">' + pc(m.att.pct) + '</td><td class="n">' + pc(m.att.eff) + '</td>' +
        '<td class="n">' + m.block.pts + '</td><td class="n">' + m.dig.tot + '</td><td class="n">' + pc(m.dig.pos) + '</td></tr>';
    };
    return '<table class="t"><thead><tr><th rowspan="2">' + U.esc(S.teamName(side, p)) + '</th><th class="n" rowspan="2" title="Aces + ataques # + bloqueios #">Pts</th><th colspan="4" class="n">Saque</th><th colspan="4" class="n">Recepção</th><th colspan="6" class="n">Ataque</th><th class="n">Bloq.</th><th colspan="2" class="n">Defesa</th></tr>' +
      '<tr><th class="n">Tot</th><th class="n" title="Aces">#</th><th class="n" title="Erros">=</th><th class="n" title="(# + ½ de + − =) / total">Efic.</th><th class="n">Tot</th><th class="n" title="# e +">Pos.</th><th class="n" title="#">Perf.</th><th class="n">=</th><th class="n">Tot</th><th class="n">#</th><th class="n">=</th><th class="n" title="Bloqueados">/</th><th class="n" title="# / total">Apr.</th><th class="n" title="(# − = − /) / total">Efic.</th><th class="n">#</th><th class="n">Tot</th><th class="n">Pos.</th></tr></thead><tbody>' +
      ids.map(id => row(nm(id), vs.players[id], id)).join('') + row('<b>Equipe</b>', vs.team[side], null) + '</tbody></table>';
  }
  function setsLine(p) {
    const r = S.rallies(p);
    const sets = r.sets.filter(s => s.score.home + s.score.away);
    return '<table class="t"><tr><th></th>' + sets.map(s => '<th class="n">' + U.esc(s.name) + '</th>').join('') + '<th class="n">Sets</th></tr>' +
      ['home', 'away'].map(side => '<tr><td><b>' + U.esc(S.teamName(side, p)) + '</b></td>' + sets.map(s => '<td class="n"' + (s.winner === side ? ' style="font-weight:700"' : '') + '>' + s.score[side] + '</td>').join('') + '<td class="n"><b>' + sets.filter(s => s.done && s.winner === side).length + '</b></td></tr>').join('') + '</table>';
  }
  function rallyFilter(r, set) { return set >= 0 ? { list: r.list.filter(x => x.set === set), sets: r.sets } : r; }
  function renderFund(box, ins, set) {
    const p = S.project, vs = SP.volleyStats(ins), so = SP.sideOut(rallyFilter(S.rallies(p), set));
    const k = side => { const s = so[side]; return '<div class="kpi"><b>' + pc(s.recv ? s.so / s.recv * 100 : null) + '</b><span>side-out ' + U.esc(S.teamName(side)) + ' (' + s.so + '/' + s.recv + ')</span></div><div class="kpi"><b>' + pc(s.serve ? s.bp / s.serve * 100 : null) + '</b><span>break-point ' + U.esc(S.teamName(side)) + ' (' + s.bp + '/' + s.serve + ')</span></div>'; };
    box.innerHTML = '<div class="card" style="margin-bottom:14px;overflow:auto">' + setsLine(p) + '</div><div class="kpis">' + k('home') + k('away') + '</div>' +
      '<div class="card" style="padding:0;overflow:auto;margin-bottom:14px">' + volleyTable(p, 'home', vs) + '</div><div class="card" style="padding:0;overflow:auto">' + volleyTable(p, 'away', vs) + '</div>' +
      '<p class="muted small">Avaliações: # perfeito/ponto, + positivo, ! regular, - negativo, / ruim (no ataque: bloqueado), = erro. Pontos do placar: # no saque, ataque e bloqueio; = (e / no ataque) dá o ponto ao adversário; no mesmo rali conta só uma vez.</p>';
    clickPlayers(box, ins);
  }
  function renderRot(box, ins, set) {
    const p = S.project, r = rallyFilter(S.rallies(p), set), so = SP.sideOut(r);
    const hasRot = p.periods.some(x => x.volley && ((x.volley.home || []).length || (x.volley.away || []).length));
    const rotT = side => {
      const s = so[side];
      return '<table class="t"><tr><th>' + U.esc(S.teamName(side)) + '</th><th class="n">Recebidos</th><th class="n">Side-out</th><th class="n">%</th><th class="n">Sacados</th><th class="n">Break</th><th class="n">%</th></tr>' +
        [1, 2, 3, 4, 5, 6].map(n => { const x = s.byRot[n] || { recv: 0, so: 0, serve: 0, bp: 0 }; return '<tr><td>Rodízio ' + n + '</td><td class="n">' + x.recv + '</td><td class="n">' + x.so + '</td><td class="n">' + pc(x.recv ? x.so / x.recv * 100 : null) + '</td><td class="n">' + x.serve + '</td><td class="n">' + x.bp + '</td><td class="n">' + pc(x.serve ? x.bp / x.serve * 100 : null) + '</td></tr>'; }).join('') +
        '<tr><td><b>Total</b></td><td class="n">' + s.recv + '</td><td class="n">' + s.so + '</td><td class="n"><b>' + pc(s.recv ? s.so / s.recv * 100 : null) + '</b></td><td class="n">' + s.serve + '</td><td class="n">' + s.bp + '</td><td class="n"><b>' + pc(s.serve ? s.bp / s.serve * 100 : null) + '</b></td></tr></table>';
    };
    const distT = side => {
      const d = SP.distribution(r, side), Z = ['4', '3', '2', '6', '1', '5', '?'];
      const zrow = (lab, o) => '<tr><td>' + lab + '</td>' + Z.map(z => { const e = o[z]; const tot = Object.values(o).reduce((s, v) => s + v.n, 0); return '<td class="n">' + (e ? U.fmtNum(e.n / tot * 100, 0) + '% <span class="muted small">(' + e.kill + '/' + e.n + ')</span>' : '·') + '</td>'; }).join('') + '</tr>';
      return '<table class="t"><tr><th>Distribuição ' + U.esc(S.teamName(side)) + ' (' + d.tot + ' ataques)</th>' + Z.map(z => '<th class="n">' + (z === '?' ? 'Sem local' : 'Zona ' + z) + '</th>').join('') + '</tr>' +
        zrow('Todos', d.zones) + zrow('Após recepção boa (# +)', d.byRec.boa) + zrow('Após recepção ruim (! - /)', d.byRec.ruim) + zrow('Contra-ataque (sem recepção)', d.byRec.sem) + '</table>' +
        '<table class="t" style="margin-top:6px"><tr><th>Atacante</th><th class="n">Bolas</th><th class="n">%</th><th class="n">Pontos</th></tr>' + Object.entries(d.players).sort((a, b) => b[1].n - a[1].n).map(([id, e]) => '<tr><td>' + nm(id) + '</td><td class="n">' + e.n + '</td><td class="n">' + U.fmtNum(e.n / Math.max(1, d.tot) * 100, 0) + '%</td><td class="n">' + e.kill + '</td></tr>').join('') + '</table>';
    };
    box.innerHTML = (hasRot ? '' : '<div class="card" style="margin-bottom:12px"><p class="muted" style="margin:0">Sem formação inicial, o rodízio é contado a partir do 1º rali de cada set (1 a 6). Para ver o rodízio pela posição do levantador, use <b>Rodízios</b> na Análise e marque P1–P6 de cada set.</p></div>') +
      '<div class="stats-cols"><div class="card" style="overflow:auto">' + rotT('home') + '</div><div class="card" style="overflow:auto">' + rotT('away') + '</div></div>' +
      '<div class="card" style="margin-top:14px;overflow:auto">' + distT('home') + '</div><div class="card" style="margin-top:14px;overflow:auto">' + distT('away') + '</div>' +
      '<p class="muted small">Zona de origem do ataque pelo local marcado (Z4 = entrada, Z3 = meio, Z2 = saída, Z6 = fundo/pipe, Z1 = fundo pela saída). Entre parênteses: pontos / bolas. O levantador é o 2º jogador (Shift + clique) do ataque.</p>';
  }

  /* ---------- futsal ---------- */
  function glIntervals(p, side) { return p.instances.filter(i => !i.copyOf && /goleiro-linha/i.test(i.code) && i.team === side).map(i => [i.start, i.end]); }
  function renderFutsal(box) {
    const p = S.project, w = S.rules(p).teamFoulWarn || 5;
    const per = p.periods.map((x, k) => [x.name, SP.teamFouls(p, k)]);
    const fcell = n => '<td class="n"' + (n >= w ? ' style="color:var(--danger);font-weight:700"' : '') + '>' + n + (n > w ? ' <span class="small">(' + (n - w) + ' TL sem barreira)</span>' : '') + '</td>';
    const goals = p.instances.filter(i => !i.copyOf && S.isGoal(i));
    const gl = side => {
      const iv = glIntervals(p, side), dur = U.sum(iv, ([a, b]) => b - a), inside = i => iv.some(([a, b]) => O.moment(i) >= a && O.moment(i) <= b);
      return { n: iv.length, dur, gf: goals.filter(i => i.team === side && inside(i)).length, ga: goals.filter(i => i.team !== side && inside(i)).length };
    };
    const g = { home: gl('home'), away: gl('away') };
    box.innerHTML = '<div class="stats-cols"><div class="card"><h3 style="margin-bottom:8px">Faltas acumuladas</h3><table class="t"><tr><th></th><th class="n">' + U.esc(S.teamName('home')) + '</th><th class="n">' + U.esc(S.teamName('away')) + '</th></tr>' +
      per.map(([n, f]) => '<tr><td>' + U.esc(n) + '</td>' + fcell(f.home) + fcell(f.away) + '</tr>').join('') + '</table><p class="muted small">A partir da ' + (w + 1) + 'ª falta no tempo, cada falta dá tiro livre direto sem barreira (10 m). Faltas = lances com código começando por "Falta".</p></div>' +
      '<div class="card"><h3 style="margin-bottom:8px">Goleiro-linha</h3><table class="t"><tr><th></th><th class="n">' + U.esc(S.teamName('home')) + '</th><th class="n">' + U.esc(S.teamName('away')) + '</th></tr>' +
      '<tr><td>Vezes</td><td class="n">' + g.home.n + '</td><td class="n">' + g.away.n + '</td></tr><tr><td>Tempo total</td><td class="n">' + U.fmtTime(g.home.dur, { noDec: true }) + '</td><td class="n">' + U.fmtTime(g.away.dur, { noDec: true }) + '</td></tr>' +
      '<tr><td>Gols marcados com goleiro-linha</td><td class="n">' + g.home.gf + '</td><td class="n">' + g.away.gf + '</td></tr><tr><td>Gols sofridos com goleiro-linha</td><td class="n">' + g.home.ga + '</td><td class="n">' + g.away.ga + '</td></tr></table>' +
      '<p class="muted small">Use os botões "Goleiro-linha Casa/Visitante" (início e fim) no painel de futsal.</p></div></div>';
  }

  /** abas extras da tela Números para o esporte: [chave, título, render(box, insts, período)] */
  function tabs(sport) {
    if (sport === 'basquete') return [['box', 'Box score', renderBox]];
    if (sport === 'volei') return [['fund', 'Fundamentos', renderFund], ['rot', 'Rodízios e distribuição', renderRot]];
    if (sport === 'futsal') return [['futsal', 'Faltas e goleiro-linha', b => renderFutsal(b)]];
    return [];
  }
  /** resumo (KPIs) do esporte para a tela Números e o PDF: [[valor, legenda]] */
  function kpis(p, ins) {
    const sp = S.sport(p);
    if (sp === 'basquete') {
      const b = SP.boxScore(ins, S.ctx(p)), H = SP.boxMetrics(b.team.home), A = SP.boxMetrics(b.team.away);
      return [[pc(H.fgp) + ' × ' + pc(A.fgp), 'aproveitamento de arremessos'], [pc(H.tpp) + ' × ' + pc(A.tpp), 'bolas de 3'], [pc(H.ftp) + ' × ' + pc(A.ftp), 'lances livres'], [H.reb + ' × ' + A.reb, 'rebotes'], [b.team.home.tov + ' × ' + b.team.away.tov, 'erros']];
    }
    if (sp === 'volei') {
      const vs = SP.volleyStats(ins), H = SP.volleyMetrics(vs.team.home), A = SP.volleyMetrics(vs.team.away), so = SP.sideOut(S.rallies(p));
      const sop = s => pc(s.recv ? s.so / s.recv * 100 : null);
      return [[S.setsText(p) || '–', 'parciais'], [sop(so.home) + ' × ' + sop(so.away), 'side-out'], [pc(H.att.eff) + ' × ' + pc(A.att.eff), 'eficiência de ataque'], [pc(H.rec.pos) + ' × ' + pc(A.rec.pos), 'recepção positiva'], [H.serve.ace + ' × ' + A.serve.ace, 'aces']];
    }
    return null;
  }
  /** seção do esporte no relatório PDF da partida */
  function reportSection(p, ins) {
    const sp = S.sport(p);
    if (sp === 'basquete') { const b = SP.boxScore(ins, S.ctx(p)); return '<h2>Box score</h2>' + boxTable(p, 'home', b, { noMin: true }) + '<div style="height:8px"></div>' + boxTable(p, 'away', b, { noMin: true }) + '<h2>Equipes</h2>' + basketTeamCmp(p, b); }
    if (sp === 'volei') { const vs = SP.volleyStats(ins); return '<h2>Sets</h2>' + setsLine(p) + '<h2>Fundamentos</h2>' + volleyTable(p, 'home', vs) + '<div style="height:8px"></div>' + volleyTable(p, 'away', vs); }
    if (sp === 'futsal') { const per = p.periods.map((x, k) => [x.name, SP.teamFouls(p, k)]); return '<h2>Faltas acumuladas</h2><table><tr><th></th><th class="n">' + U.esc(S.teamName('home', p)) + '</th><th class="n">' + U.esc(S.teamName('away', p)) + '</th></tr>' + per.map(([n, f]) => '<tr><td>' + U.esc(n) + '</td><td class="n">' + f.home + '</td><td class="n">' + f.away + '</td></tr>').join('') + '</table>'; }
    return '';
  }
  Ozzy.sportStats = { foulAlert, tabs, kpis, reportSection, boxTable, volleyTable, setsLine };
})();
