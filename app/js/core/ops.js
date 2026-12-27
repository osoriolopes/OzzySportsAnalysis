/* OzzySportsAnalysis — operações de análise (puras, testáveis) */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.ops = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  const r3 = v => Math.round(v * 1000) / 1000;

  /* ---------- operações de conjunto em intervalos ---------- */
  function mergeOverlaps(list) {
    const s = list.map(i => ({ start: +i.start, end: +i.end })).filter(i => i.end > i.start).sort((a, b) => a.start - b.start);
    const out = [];
    for (const i of s) {
      const last = out[out.length - 1];
      if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
      else out.push({ start: i.start, end: i.end });
    }
    return out.map(i => ({ start: r3(i.start), end: r3(i.end) }));
  }
  function setUnion(a, b) { return mergeOverlaps(a.concat(b)); }
  function setIntersect(a, b) {
    const A = mergeOverlaps(a), B = mergeOverlaps(b), out = [];
    let i = 0, j = 0;
    while (i < A.length && j < B.length) {
      const s = Math.max(A[i].start, B[j].start), e = Math.min(A[i].end, B[j].end);
      if (e > s) out.push({ start: r3(s), end: r3(e) });
      if (A[i].end < B[j].end) i++; else j++;
    }
    return out;
  }
  function setInvert(a, dur) {
    const A = mergeOverlaps(a), out = [];
    let cur = 0;
    for (const i of A) { if (i.start > cur) out.push({ start: r3(cur), end: r3(Math.min(i.start, dur)) }); cur = Math.max(cur, i.end); }
    if (cur < dur) out.push({ start: r3(cur), end: r3(dur) });
    return out.filter(i => i.end > i.start);
  }
  function setSubtract(a, b) {
    const B = mergeOverlaps(b);
    const maxEnd = Math.max(0, ...a.map(i => +i.end), ...B.map(i => i.end));
    return setIntersect(a, setInvert(B, maxEnd));
  }
  /** instâncias que se sobrepõem a algum intervalo de B (mantém as instâncias inteiras) */
  function overlapping(a, b) { return a.filter(x => b.some(y => x.start < y.end && y.start < x.end)); }

  /* ---------- relógio de jogo e períodos ---------- */
  function periodIndex(t, periods) {
    if (!periods || !periods.length) return -1;
    let idx = -1;
    for (let i = 0; i < periods.length; i++) if (t >= periods[i].start) idx = i;
    return idx;
  }
  /** momento do lance (o clique), não o início do clipe com antecedência */
  function moment(i) { return i.t != null ? i.t : i.start; }
  function periodOf(t, periods) { const i = periodIndex(t, periods); return i < 0 ? null : periods[i]; }
  /** tempo do jogo (segundos) a partir do tempo do vídeo */
  function gameClock(t, periods) {
    const p = periodOf(t, periods);
    if (!p) return t;
    return (p.base || 0) + (t - p.start);
  }
  /** duração regulamentar (s) do período i: a configurada (p.len, em minutos) ou 45 min nos dois primeiros e 15 nas prorrogações */
  function periodLength(periods, i, fallback) {
    const p = periods && periods[i];
    if (p && p.len > 0) return p.len * 60;
    return fallback || (i < 2 ? 2700 : 900);
  }
  /** "45+2'" quando passa do tempo regulamentar do período (vale para qualquer período e duração: 2×35, prorrogação…) */
  function gameClockLabel(t, periods, periodLen) {
    const i = periodIndex(t, periods);
    if (i < 0) return Math.floor(t / 60) + "'";
    const p = periods[i], el = t - p.start, base = p.base || 0, len = periodLength(periods, i, periodLen);
    if (el >= len) return Math.floor((base + len) / 60) + '+' + (Math.floor((el - len) / 60) + 1) + "'";
    return (Math.floor((base + el) / 60) + 1) + "'";
  }

  /* ---------- lado de ataque ----------
   * attack.home = 'right' | 'left': para onde o mandante ataca no 1º período (como aparece no vídeo).
   * As equipes trocam de lado a cada período; no basquete, só no intervalo (1º e 2º quartos de um lado; 3º, 4º e
   * prorrogações do outro). normLoc gira o local para "atacando para a direita". */
  const flip = d => d === 'right' ? 'left' : 'right';
  function attackDir(team, pIdx, attack, sport) {
    if (!attack || !attack.home || (team !== 'home' && team !== 'away')) return null;
    let d = attack.home;
    if (sport === 'basquete' ? pIdx >= 2 : pIdx % 2 === 1) d = flip(d);
    if (team === 'away') d = flip(d);
    return d;
  }
  /** want: para onde a equipe do lance deve atacar no mapa. Padrão: 'right'. Com as duas equipes no mesmo mapa,
   *  use want = 'auto': mandante → direita, visitante ← esquerda (cada uma no seu gol, como numa transmissão). */
  function normLoc(inst, periods, attack, want, sport) {
    const l = inst.loc; if (!l) return null;
    const d = attackDir(inst.team, Math.max(0, periodIndex(moment(inst), periods)), attack, sport);
    if (!d) return l; // sem equipe: fica como no vídeo
    const target = want === 'auto' ? (inst.team === 'away' ? 'left' : 'right') : (want || 'right');
    if (d === target) return l;
    const o = { x: 1 - l.x, y: 1 - l.y };
    if (l.x2 != null) { o.x2 = 1 - l.x2; o.y2 = 1 - l.y2; }
    return o;
  }

  /* ---------- labels ---------- */
  function labelKey(l) { return l.group ? l.group + '|' + l.text : l.text; }
  function hasLabel(inst, token) {
    const ls = inst.labels || [];
    if (token.indexOf('|') >= 0) return ls.some(l => labelKey(l) === token);
    return ls.some(l => l.text === token);
  }

  /* ---------- busca ---------- */
  /** filter: {codes, labelsAll, labelsAny, labelsNone, players, teams, periods, rates, text, timeline, located}
   *  rates: 'bom', 'ruim' (basta um) e 'fav' (soma com os outros) */
  function query(instances, filter, ctx) {
    const f = filter || {}; ctx = ctx || {};
    const txt = (f.text || '').trim().toLowerCase();
    return instances.filter(i => {
      if (f.timeline && i.timeline && i.timeline !== f.timeline) return false;
      if (f.codes && f.codes.length && f.codes.indexOf(i.code) < 0) return false;
      if (f.labelsAll && f.labelsAll.length && !f.labelsAll.every(t => hasLabel(i, t))) return false;
      if (f.labelsAny && f.labelsAny.length && !f.labelsAny.some(t => hasLabel(i, t))) return false;
      if (f.labelsNone && f.labelsNone.length && f.labelsNone.some(t => hasLabel(i, t))) return false;
      if (f.players && f.players.length && f.players.indexOf(i.player) < 0 && f.players.indexOf(i.player2) < 0) return false;
      if (f.teams && f.teams.length && f.teams.indexOf(i.team || '') < 0) return false;
      if (f.periods && f.periods.length && f.periods.indexOf(periodIndex(moment(i), ctx.periods)) < 0) return false;
      if (f.located && !i.loc) return false;
      if (f.rates && f.rates.length) { const r = f.rates.filter(x => x !== 'fav'); if (r.length && r.indexOf(i.rate) < 0) return false; if (r.length < f.rates.length && !i.fav) return false; }
      if (txt) {
        const hay = [i.code, i.note, ...(i.labels || []).map(l => l.text), ctx.playerName ? ctx.playerName(i.player) : ''].join(' ').toLowerCase();
        if (hay.indexOf(txt) < 0) return false;
      }
      return true;
    }).sort((a, b) => a.start - b.start);
  }

  /* ---------- Matrix ---------- */
  /** dim: {kind:'code'|'labelGroup'|'player'|'team'|'period', group?, keys?} */
  function keysOf(inst, dim, ctx) {
    switch (dim.kind) {
      case 'code': return [inst.code];
      case 'labelGroup': return (inst.labels || []).filter(l => l.group === dim.group).map(l => l.text);
      case 'label': return (inst.labels || []).map(l => l.text);
      case 'player': return [inst.player, inst.player2].filter(Boolean).slice(0, dim.includeReceiver ? 2 : 1);
      case 'team': return [inst.team || ''];
      case 'period': { const p = periodOf(moment(inst), ctx && ctx.periods); return [p ? p.name : '—']; }
      case 'all': return ['Total'];
      default: return [];
    }
  }
  function matrix(instances, rowDim, colDim, ctx) {
    const cells = {}, rowSet = new Set(rowDim.keys || []), colSet = new Set(colDim.keys || []);
    const rowT = {}, colT = {}; let total = 0;
    for (const inst of instances) {
      let rk = keysOf(inst, rowDim, ctx), ck = keysOf(inst, colDim, ctx);
      if (rowDim.keys) rk = rk.filter(k => rowDim.keys.indexOf(k) >= 0);
      if (colDim.keys) ck = ck.filter(k => colDim.keys.indexOf(k) >= 0);
      if (!rk.length || !ck.length) continue;
      total++;
      for (const r of rk) {
        rowSet.add(r);
        for (const c of ck) {
          colSet.add(c);
          cells[r] = cells[r] || {}; (cells[r][c] = cells[r][c] || []).push(inst.id);
        }
      }
      for (const r of rk) rowT[r] = (rowT[r] || 0) + 1;
      for (const c of ck) colT[c] = (colT[c] || 0) + 1;
    }
    return { rows: [...rowSet], cols: [...colSet], cells, rowTotals: rowT, colTotals: colT, total };
  }

  /* ---------- posse ---------- */
  function possession(instances, homeCode, awayCode, range) {
    const clip = i => range ? Math.max(0, Math.min(i.end, range[1]) - Math.max(i.start, range[0])) : (i.end - i.start);
    let home = 0, away = 0;
    const has = (c, x) => Array.isArray(c) ? c.includes(x) : c === x; // aceita um código ou uma lista de códigos
    for (const i of instances) { if (has(homeCode, i.code)) home += clip(i); else if (has(awayCode, i.code)) away += clip(i); }
    const t = home + away, span = range ? range[1] - range[0] : 0;
    return { home: r3(home), away: r3(away), homePct: t ? Math.round(home / t * 1000) / 10 : 0, awayPct: t ? Math.round(away / t * 1000) / 10 : 0,
      coded: r3(t), coverage: span > 0 ? Math.min(100, Math.round(t / span * 1000) / 10) : null };
  }

  /* ---------- xG simples (distância + ângulo do chute) ---------- */
  const FIELD = { L: 105, W: 68, goal: 7.32, penalty: 0.76, specials: [] };
  /** geom: medidas do esporte {L, W, goal, penalty, specials:[{re, v}]} (padrão: futebol) */
  function shotGeometry(x, y, geom) {
    const G = geom || FIELD;
    const gx = x < 0.5 ? 0 : G.L;
    const px = x * G.L, py = y * G.W, cy = G.W / 2;
    const dx = Math.abs(gx - px), dy = py - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const a1 = Math.atan2(dy - G.goal / 2, dx), a2 = Math.atan2(dy + G.goal / 2, dx);
    let angle = Math.abs(a2 - a1);
    if (dx === 0) angle = Math.abs(dy) <= G.goal / 2 ? Math.PI : 0;
    return { dist, angle };
  }
  function xg(inst, geom) {
    const labels = (inst.labels || []).map(l => l.text.toLowerCase());
    for (const s of (geom && geom.specials) || []) if (s.re.test(inst.code || '') || labels.some(l => s.re.test(l))) return s.v;
    if (inst.code && /p[êe]nalti/i.test(inst.code) || labels.some(l => /p[êe]nalti/.test(l))) return (geom && geom.penalty) || 0.76;
    if (!inst.loc) return null;
    const g = shotGeometry(inst.loc.x, inst.loc.y, geom);
    let logit = 0.478 - 0.158 * g.dist + 1.0 * g.angle;
    if (labels.indexOf('cabeça') >= 0 || labels.indexOf('cabeca') >= 0) logit -= 0.9;
    const v = 1 / (1 + Math.exp(-logit));
    return Math.round(v * 1000) / 1000;
  }

  /** agrupa lances do mesmo chute (ex.: "Finalização" + "Gol", "Pênalti" + "Gol"): mesma equipe, até "gap" s de diferença.
   *  Cada grupo conta como uma finalização; xG = o maior do grupo; gol = algum lance do grupo é gol. */
  function shotGroups(insts, isGoal, gap, geom) {
    gap = gap == null ? 3 : gap;
    const isG = m => isGoal ? isGoal(m) : /^gol\b/i.test(m.code) || (m.labels || []).some(l => /^gol$/i.test(l.text));
    const list = insts.slice().sort((a, b) => moment(a) - moment(b)), groups = [];
    // só junta o GOL ao chute que o originou (ou o chute ao gol marcado antes dele). Dois chutes nunca se juntam
    // (rebote = outra finalização). A distância é medida a partir do lance de referência do grupo, sem encadear.
    // Pênalti: a marcação e a cobrança (mesmo que codificadas separadas, até 2,5 min depois) são um chute só.
    const PEN = /p[êe]nalti/i, PW = 150;
    const isPen = m => PEN.test(m.code || '') || (m.labels || []).some(l => PEN.test(String(l.text || '')));
    const find = (t, team, ok) => { for (let k = groups.length - 1; k >= 0; k--) { const g = groups[k]; if (t - g.first > PW) break; if (g.team === team && ok(g)) return g; } return null; };
    for (const i of list) {
      const t = moment(i), team = i.team || '', goal = isG(i), pen = !goal && isPen(i);
      const g = goal ? find(t, team, g => !g.hasGoal && t - g.ref <= (g.pen && !g.hasShot ? PW : gap))
        : find(t, team, g => !g.hasShot && t - g.ref <= (g.pen ? PW : gap));
      if (g) { g.members.push(i); if (goal) g.hasGoal = true; else { g.hasShot = true; g.ref = t; } if (pen) g.pen = true; }
      else groups.push({ team, members: [i], first: t, ref: t, hasGoal: goal, hasShot: !goal && !pen, pen });
    }
    for (const g of groups) {
      g.goal = g.members.some(isG);
      g.xg = Math.max(0, ...g.members.map(m => xg(m, geom) || 0));
      g.rep = g.members.find(m => m.loc && !(isGoal && isGoal(m))) || g.members.find(m => m.loc) || g.members[0];
      g.loc = g.rep.loc;
    }
    return groups;
  }

  /** minutos jogados por um jogador (escalação + substituições); null se não for possível saber */
  function minutesPlayed(project, playerId) {
    const P = project.periods || [], subs = project.subs || [];
    if (!P.length) return null;
    const played = i => /p[êe]nalt/i.test(P[i].name || '') ? 0 : periodLength(P, i); // a disputa de pênaltis não é tempo de jogo
    let end = 0;
    P.forEach((p, i) => { if (played(i)) end = Math.max(end, (p.base || 0) + played(i)); });
    const inS = subs.find(s => s.in === playerId), outS = subs.find(s => s.out === playerId);
    const lineup = [].concat(project.lineup && project.lineup.home || [], project.lineup && project.lineup.away || []);
    // momento no relógio do jogo sem contar acréscimos: entrar aos 45+2 do 1º tempo = entrar aos 45
    const clk = t => { const k = periodIndex(t, P); if (k < 0) return 0; const p = P[k]; return (p.base || 0) + Math.min(Math.max(0, t - p.start), played(k)); };
    if (!lineup.length && !inS && !outS) return null; // sem escalação nem substituição: não dá para saber
    let from;
    if (inS) from = clk(inS.t);
    else if (lineup.includes(playerId) || outS) from = 0; // quem saiu estava em campo, mesmo sem escalação marcada
    else return null;
    let to = outS ? clk(outS.t) : end;
    // expulsão (cartão vermelho do jogador) encerra os minutos dele
    const red = (project.instances || []).filter(i => i.player === playerId && (/vermelh/i.test(i.code) || (i.labels || []).some(l => /^vermelho$/i.test(l.text))));
    for (const r of red) to = Math.min(to, clk(moment(r)));
    return Math.max(0, (to - from) / 60);
  }

  /* ---------- rede de passes ---------- */
  function passNetwork(instances, passCodes) {
    const nodes = {}, edges = {};
    for (const i of instances) {
      if (!i.player) continue;
      if (passCodes && passCodes.indexOf(i.code) < 0) continue; // só passes contam para a rede
      const n = nodes[i.player] = nodes[i.player] || { player: i.player, sx: 0, sy: 0, n: 0, count: 0 };
      n.count++;
      if (i.loc) { n.sx += i.loc.x; n.sy += i.loc.y; n.n++; }
      if (i.player2 && (!passCodes || passCodes.indexOf(i.code) >= 0)) {
        const k = i.player + '>' + i.player2;
        edges[k] = edges[k] || { from: i.player, to: i.player2, count: 0 };
        edges[k].count++;
        const n2 = nodes[i.player2] = nodes[i.player2] || { player: i.player2, sx: 0, sy: 0, n: 0, count: 0 };
        if (i.loc && i.loc.x2 != null) { n2.sx += i.loc.x2; n2.sy += i.loc.y2; n2.n++; }
      }
    }
    return {
      nodes: Object.values(nodes).map(n => ({ player: n.player, count: n.count, x: n.n ? n.sx / n.n : null, y: n.n ? n.sy / n.n : null })),
      edges: Object.values(edges)
    };
  }

  /* ---------- contagens ---------- */
  function countBy(instances, fn) {
    const out = {};
    for (const i of instances) { const ks = [].concat(fn(i)); for (const k of ks) if (k != null && k !== '') out[k] = (out[k] || 0) + 1; }
    return out;
  }
  /** grade de mapa de calor: retorna matriz rows×cols de contagens */
  function heatGrid(instances, cols, rows, useEnd) {
    const g = Array.from({ length: rows }, () => new Array(cols).fill(0));
    for (const i of instances) {
      if (!i.loc) continue;
      const x = useEnd && i.loc.x2 != null ? i.loc.x2 : i.loc.x, y = useEnd && i.loc.y2 != null ? i.loc.y2 : i.loc.y;
      const c = Math.min(cols - 1, Math.max(0, Math.floor(x * cols))), r = Math.min(rows - 1, Math.max(0, Math.floor(y * rows)));
      g[r][c]++;
    }
    return g;
  }

  /** gols por equipe para o placar: lances de gol com equipe; cópias (copyOf) não contam */
  function goalCount(insts, isGoal) {
    const c = { home: 0, away: 0 };
    for (const i of insts) if (!i.copyOf && (i.team === 'home' || i.team === 'away') && isGoal(i)) c[i.team]++;
    return c;
  }
  return { goalCount, periodLength, attackDir, normLoc, shotGroups, minutesPlayed, moment, mergeOverlaps, setUnion, setIntersect, setInvert, setSubtract, overlapping, periodIndex, periodOf, gameClock, gameClockLabel,
    labelKey, hasLabel, query, keysOf, matrix, possession, shotGeometry, xg, passNetwork, countBy, heatGrid, FIELD };
});
