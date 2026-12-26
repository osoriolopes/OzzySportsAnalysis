/* Campo/quadra: desenho do campo de cada esporte, minicampo para marcar o local dos lances e a tela "Campo"
 * (pontos e trajetórias, mapa de calor, rede de passes, finalizações com xG, arremessos do basquete, direções do vôlei). */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, M = Ozzy.model, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  const FW = 1050, FH = 680;

  /** medidas do desenho: largura fixa 1050, altura pela proporção da área do esporte */
  function dims(sport, rules) { const a = SP.area(sport || 'futebol', rules); return { W: FW, H: Math.round(FW * a.W / a.L * 100) / 100, L: a.L, M: a.W, k: FW / a.L }; }
  /** esporte e regras da partida aberta (ou do argumento) */
  function cur(p) { p = p === undefined ? S.project : p; return { sport: SP.sportOf(p), rules: SP.rulesOf(p) }; }

  function pitch(opts) {
    opts = opts || {};
    const L = 'stroke="rgba(244,247,242,.8)" stroke-width="' + (opts.lw || 3) + '" fill="none"';
    let s = '<rect width="1050" height="680" fill="#1F5A3C"/>';
    for (let i = 0; i < 10; i += 2) s += '<rect x="' + (i * 105) + '" width="105" height="680" fill="#23663F"/>';
    s += '<g ' + L + '><rect x="2" y="2" width="1046" height="676"/><path d="M525 2v676"/><circle cx="525" cy="340" r="91.5"/>' +
      '<rect x="2" y="138.4" width="165" height="403.2"/><rect x="883" y="138.4" width="165" height="403.2"/>' +
      '<rect x="2" y="248.4" width="55" height="183.2"/><rect x="993" y="248.4" width="55" height="183.2"/>' +
      '<path d="M167 266.9a91.5 91.5 0 0 1 0 146.2M883 266.9a91.5 91.5 0 0 0 0 146.2"/></g>' +
      '<g fill="rgba(244,247,242,.8)"><circle cx="525" cy="340" r="4"/><circle cx="110" cy="340" r="4"/><circle cx="940" cy="340" r="4"/></g>' +
      '<g stroke="rgba(244,247,242,.6)" stroke-width="2" fill="rgba(0,0,0,.25)"><rect x="-8" y="303.4" width="10" height="73.2"/><rect x="1048" y="303.4" width="10" height="73.2"/></g>';
    return s;
  }
  const f2 = v => Math.round(v * 100) / 100;
  /** os dois lados: desenha o lado esquerdo e espelha para o direito */
  function mirror(left, W) { return '<g>' + left + '</g><g transform="translate(' + W + ' 0) scale(-1 1)">' + left + '</g>'; }
  function futsalCourt(opts) {
    const d = dims('futsal'), k = d.k, H = d.H, lw = (opts && opts.lw) || 3, cy = H / 2;
    const L = 'stroke="rgba(255,255,255,.85)" stroke-width="' + lw + '" fill="none"';
    const r6 = 6 * k, post = 1.5 * k;
    const side = '<path ' + L + ' d="M0 ' + f2(cy - post - r6) + 'A' + r6 + ' ' + r6 + ' 0 0 1 ' + r6 + ' ' + f2(cy - post) + 'V' + f2(cy + post) + 'A' + r6 + ' ' + r6 + ' 0 0 1 0 ' + f2(cy + post + r6) + '"/>' +
      '<circle cx="' + 6 * k + '" cy="' + cy + '" r="4" fill="rgba(255,255,255,.85)"/><circle cx="' + 10 * k + '" cy="' + cy + '" r="4" fill="rgba(255,255,255,.85)"/>' +
      '<rect x="-' + k + '" y="' + f2(cy - post) + '" width="' + k + '" height="' + f2(2 * post) + '" fill="rgba(0,0,0,.25)" stroke="rgba(255,255,255,.6)" stroke-width="2"/>';
    return '<rect width="' + FW + '" height="' + H + '" fill="#245E8F"/>' +
      '<g ' + L + '><rect x="2" y="2" width="' + (FW - 4) + '" height="' + (H - 4) + '"/><path d="M' + FW / 2 + ' 2V' + (H - 2) + '"/><circle cx="' + FW / 2 + '" cy="' + cy + '" r="' + 3 * k + '"/></g>' +
      '<circle cx="' + FW / 2 + '" cy="' + cy + '" r="4" fill="rgba(255,255,255,.85)"/>' + mirror(side, FW);
  }
  function basketCourt(rules, opts) {
    const d = dims('basquete', rules), k = d.k, H = d.H, cy = H / 2, lw = (opts && opts.lw) || 3, R = rules || SP.BASKET.FIBA;
    const L = 'stroke="rgba(255,246,230,.9)" stroke-width="' + lw + '" fill="none"';
    const hx = R.hoop * k, kw = R.keyW * k, kl = R.keyL * k, c = R.corner * k, t3 = R.three * k, xa = (R.hoop + Math.sqrt(R.three * R.three - R.corner * R.corner)) * k;
    const side = '<rect x="0" y="' + f2(cy - kw / 2) + '" width="' + f2(kl) + '" height="' + f2(kw) + '" fill="#8A4B2A" ' + L + '/>' +
      '<circle cx="' + f2(kl) + '" cy="' + cy + '" r="' + f2(1.8 * k) + '" ' + L + '/>' +
      '<path ' + L + ' d="M0 ' + f2(cy - c) + 'H' + f2(xa) + 'A' + f2(t3) + ' ' + f2(t3) + ' 0 0 1 ' + f2(xa) + ' ' + f2(cy + c) + 'H0"/>' +
      '<path ' + L + ' d="M' + f2(hx) + ' ' + f2(cy - R.restricted * k) + 'A' + f2(R.restricted * k) + ' ' + f2(R.restricted * k) + ' 0 0 1 ' + f2(hx) + ' ' + f2(cy + R.restricted * k) + '"/>' +
      '<path stroke="rgba(255,246,230,.95)" stroke-width="' + (lw + 2) + '" d="M' + f2(1.2 * k) + ' ' + f2(cy - 0.9 * k) + 'V' + f2(cy + 0.9 * k) + '"/>' +
      '<circle cx="' + f2(hx) + '" cy="' + cy + '" r="' + f2(0.25 * k) + '" stroke="#F97316" stroke-width="3" fill="none"/>';
    let s = '<rect width="' + FW + '" height="' + H + '" fill="#B9824F"/>';
    for (let i = 0; i < 14; i += 2) s += '<rect y="' + f2(i * H / 14) + '" width="' + FW + '" height="' + f2(H / 14) + '" fill="#C08A57"/>';
    return s + '<g ' + L + '><rect x="2" y="2" width="' + (FW - 4) + '" height="' + (H - 4) + '"/><path d="M' + FW / 2 + ' 2V' + (H - 2) + '"/><circle cx="' + FW / 2 + '" cy="' + cy + '" r="' + f2(1.8 * k) + '"/></g>' + mirror(side, FW);
  }
  function volleyCourt(opts) {
    const d = dims('volei'), k = d.k, H = d.H, lw = (opts && opts.lw) || 3;
    const x0 = 3 * k, y0 = 2 * k, cw = 18 * k, ch = 9 * k, net = 12 * k;
    const L = 'stroke="rgba(255,255,255,.9)" stroke-width="' + lw + '" fill="none"';
    let s = '<rect width="' + FW + '" height="' + H + '" fill="#2F6DA6"/><rect x="' + x0 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '" fill="#D9773A"/>' +
      '<g ' + L + '><rect x="' + x0 + '" y="' + y0 + '" width="' + cw + '" height="' + ch + '"/><path d="M' + 9 * k + ' ' + y0 + 'v' + ch + 'M' + 15 * k + ' ' + y0 + 'v' + ch + '"/></g>' +
      '<path stroke="rgba(255,255,255,.5)" stroke-width="2" stroke-dasharray="8 8" d="M' + 9 * k + ' ' + (y0 - 1.75 * k) + 'v' + 1.75 * k + 'M' + 9 * k + ' ' + (y0 + ch) + 'v' + 1.75 * k + 'M' + 15 * k + ' ' + (y0 - 1.75 * k) + 'v' + 1.75 * k + 'M' + 15 * k + ' ' + (y0 + ch) + 'v' + 1.75 * k + '"/>' +
      '<path stroke="#F4F4F5" stroke-width="' + (lw + 4) + '" d="M' + net + ' ' + (y0 - 0.6 * k) + 'V' + (y0 + ch + 0.6 * k) + '"/><g fill="#F4F4F5"><circle cx="' + net + '" cy="' + (y0 - 0.9 * k) + '" r="7"/><circle cx="' + net + '" cy="' + (y0 + ch + 0.9 * k) + '" r="7"/></g>';
    if (!opts || opts.zones !== false) {
      // números das zonas, de cada lado, do ponto de vista de quem olha para a rede
      const pos = (cx, cy) => [((cx + 3) / 24) * FW, ((cy + 2) / 13) * H];
      s += '<g font-family="Bahnschrift" font-size="34" font-weight="700" fill="rgba(255,255,255,.22)" text-anchor="middle">';
      for (const cx of [1.5, 7.5, 10.5, 16.5]) for (const cy of [1.5, 4.5, 7.5]) { const [x, y] = pos(cx, cy); s += '<text x="' + f2(x) + '" y="' + f2(y + 12) + '">' + SP.volleyZone(x / FW, y / H).zone + '</text>'; }
      s += '</g>';
    }
    return s;
  }
  /** desenho do campo/quadra do esporte */
  function court(sport, rules, opts) {
    if (sport === 'futsal') return futsalCourt(opts);
    if (sport === 'basquete') return basketCourt(rules, opts);
    if (sport === 'volei') return volleyCourt(opts);
    return pitch(opts);
  }
  function svgWrap(inner, cls, H) { H = H || FH; return '<svg class="fieldsvg ' + (cls || '') + '" viewBox="-12 -12 1074 ' + (H + 24) + '" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>'; }
  function toField(svg, e, H) {
    H = H || +svg.dataset.h || FH;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: U.clamp(p.x / FW, 0, 1), y: U.clamp(p.y / H, 0, 1) };
  }
  const arrowDef = '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>';

  /** minicampo do painel: clique = ponto; arraste = trajetória. onLoc(loc). Redesenha quando o esporte da partida muda. */
  function mini(host, onLoc) {
    let svg, drag, a = null, key = '', D = dims('futebol');
    const build = () => {
      const c = cur(); key = c.sport + ':' + (c.rules.variant || ''); D = dims(c.sport, c.rules);
      host.innerHTML = svgWrap(arrowDef + court(c.sport, c.rules, { lw: 4, dir: true, zones: false }) + '<g class="marks"></g><line class="drag" stroke="#F2C230" stroke-width="6" marker-end="url(#ah)" visibility="hidden"/>', '', D.H);
      svg = $('svg', host); drag = $('.drag', svg); svg.dataset.h = D.H;
      svg.addEventListener('pointerdown', e => { a = toField(svg, e); svg.setPointerCapture(e.pointerId); drag.setAttribute('x1', a.x * FW); drag.setAttribute('y1', a.y * D.H); drag.setAttribute('x2', a.x * FW); drag.setAttribute('y2', a.y * D.H); drag.setAttribute('visibility', 'visible'); });
      svg.addEventListener('pointermove', e => { if (!a) return; const b = toField(svg, e); drag.setAttribute('x2', b.x * FW); drag.setAttribute('y2', b.y * D.H); });
      svg.addEventListener('pointerup', e => {
        if (!a) return; const b = toField(svg, e); drag.setAttribute('visibility', 'hidden');
        const moved = Math.hypot((b.x - a.x) * FW, (b.y - a.y) * D.H) > 25;
        onLoc(moved ? { x: r4(a.x), y: r4(a.y), x2: r4(b.x), y2: r4(b.y) } : { x: r4(a.x), y: r4(a.y) }); a = null;
      });
    };
    build();
    return {
      show(loc, color) {
        const c = cur(); if (c.sport + ':' + (c.rules.variant || '') !== key) build();
        const g = $('.marks', svg); g.innerHTML = '';
        if (!loc) return;
        g.innerHTML = (loc.x2 != null ? '<line x1="' + loc.x * FW + '" y1="' + loc.y * D.H + '" x2="' + loc.x2 * FW + '" y2="' + loc.y2 * D.H + '" stroke="' + (color || '#F2C230') + '" stroke-width="6" marker-end="url(#ah)"/>' : '') +
          '<circle cx="' + loc.x * FW + '" cy="' + loc.y * D.H + '" r="13" fill="' + (color || '#F2C230') + '" stroke="#10161E" stroke-width="3"/>';
      }
    };
  }
  const r4 = v => Math.round(v * 10000) / 10000;
  const GRADE_COLORS = { '#': '#22C55E', '+': '#84CC16', '!': '#EAB308', '-': '#F97316', '/': '#A855F7', '=': '#EF4444' };

  /* ---------- tela Campo ---------- */
  let root, mode = 'pontos', f = { codes: [], teams: [], players: [], periods: [] }, useEnd = false;
  function modes(sport) {
    if (sport === 'basquete') return [['pontos', 'Pontos e trajetórias'], ['calor', 'Mapa de calor'], ['arremessos', 'Arremessos'], ['rede', 'Rede de assistências']];
    if (sport === 'volei') return [['pontos', 'Pontos e trajetórias'], ['calor', 'Mapa de calor'], ['direcoes', 'Direções (zonas 1–6)']];
    return [['pontos', 'Pontos e trajetórias'], ['calor', 'Mapa de calor'], ['rede', 'Rede de passes'], ['xg', 'Finalizações e xG']];
  }
  function filtered() {
    const p = S.project; if (!p) return [];
    return O.query(S.activeInstances(p), Object.assign({ located: mode !== 'rede' }, f), S.ctx(p));
  }
  function chips(container, items, arr, label) {
    container.innerHTML = '';
    for (const [val, txt] of items) {
      const c = h('<button class="chip sel' + (arr.includes(val) ? ' on' : '') + '">' + U.esc(txt) + '</button>');
      c.onclick = () => { const i = arr.indexOf(val); if (i >= 0) arr.splice(i, 1); else arr.push(val); render(); };
      container.appendChild(c);
    }
    if (!items.length) container.innerHTML = '<span class="muted small">' + U.esc(label || 'Nada aqui') + '</span>';
  }
  function render() {
    const p = S.project; if (!p || !root) return;
    const c = cur(p), D = dims(c.sport, c.rules), FHs = D.H, prof = SP.get(c.sport), ms = modes(c.sport);
    if (!ms.find(m => m[0] === mode)) mode = 'pontos';
    $('.tabs', root).innerHTML = ms.map(([k, t]) => '<button data-m="' + k + '">' + t + '</button>').join('');
    $$('.tabs button', root).forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
    $('[data-ttl]', root).textContent = prof.fieldName;
    const all = S.activeInstances(p);
    const codes = [...new Set(all.filter(i => mode === 'rede' || i.loc).map(i => i.code))];
    chips($('.fc', root), codes.map(c => [c, c]), f.codes, 'Nenhum lance com local marcado. Marque o local no mini' + prof.fieldName.toLowerCase() + ' do painel de codificação.');
    chips($('.ft', root), [['home', S.teamName('home')], ['away', S.teamName('away')]], f.teams);
    const pls = [...new Set(all.map(i => i.player).filter(Boolean))];
    chips($('.fp', root), pls.map(id => [id, S.playerLabel(id)]), f.players, 'Sem jogadores associados');
    chips($('.fper', root), p.periods.map((x, i) => [i, x.name]), f.periods);
    $$('.tabs button', root).forEach(b => b.setAttribute('aria-selected', b.dataset.m === mode));
    $('.endopt', root).classList.toggle('hidden', mode !== 'calor');
    // com o lado de ataque definido (Tempos), cada equipe aparece atacando para a direita em todos os períodos
    const norm = !!(p.attack && p.attack.home && S.lib.settings.normalizeSides);
    const want = f.teams.length === 1 ? 'right' : 'auto';
    const list = filtered().map(i => i.loc ? Object.assign({}, i, { loc: S.loc(i, p, want) }) : i), out = $('.fout', root), info = $('.finfo', root);
    const perW = c.sport === 'volei' ? 'set' : c.sport === 'basquete' ? 'quarto' : 'tempo';
    $('.normopt', root).innerHTML = p.attack && p.attack.home ? '<label class="chk small"><input type="checkbox" data-norm' + (norm ? ' checked' : '') + '> Corrigir a troca de lado (' + (f.teams.length === 1 ? 'a equipe filtrada ataca para a direita' : U.esc(S.teamName('home')) + ' → direita, ' + U.esc(S.teamName('away')) + ' ← esquerda') + '; lances sem equipe ficam como no vídeo)</label>' : '<p class="muted small" style="margin:0">Para comparar os períodos, defina em <b>' + (c.sport === 'volei' ? 'Sets' : c.sport === 'basquete' ? 'Quartos' : 'Tempos') + '</b> para que lado o mandante ataca no 1º ' + perW + '.</p>';
    if ($('[data-norm]', root)) $('[data-norm]', root).onchange = e => { S.lib.settings.normalizeSides = e.target.checked; S.saveLib(); render(); };
    let inner = arrowDef + court(c.sport, c.rules);
    const X = v => v * FW, Y = v => v * FHs;
    if (mode === 'pontos') {
      for (const i of list) {
        const col = M.rowColor(p, i.code, S.dash);
        if (i.loc.x2 != null) inner += '<line x1="' + X(i.loc.x) + '" y1="' + Y(i.loc.y) + '" x2="' + X(i.loc.x2) + '" y2="' + Y(i.loc.y2) + '" stroke="' + col + '" stroke-width="4" marker-end="url(#ah)" opacity=".9"/>';
        inner += '<circle data-id="' + i.id + '" cx="' + X(i.loc.x) + '" cy="' + Y(i.loc.y) + '" r="11" fill="' + col + '" stroke="' + (i.team === 'away' ? '#fff' : '#10161E') + '" stroke-width="3" style="cursor:pointer"><title>' + U.esc(i.code + ' ' + U.fmtTime(i.start) + ' ' + S.playerLabel(i.player)) + '</title></circle>';
      }
      const byCode = U.groupBy(list, i => i.code);
      info.innerHTML = '<div class="legend">' + [...byCode].map(([cc, a]) => '<span><i class="swatch" style="background:' + M.rowColor(p, cc, S.dash) + '"></i> ' + U.esc(cc) + ' (' + a.length + ')</span>').join('') + '<span>borda branca = ' + U.esc(S.teamName('away')) + '</span></div>';
    } else if (mode === 'calor') {
      const g = S.lib.settings.fieldGrid, grid = O.heatGrid(list, g.cols, g.rows, useEnd);
      const max = Math.max(1, ...grid.flat()), cw = FW / g.cols, ch = FHs / g.rows;
      grid.forEach((row, r) => row.forEach((v, cc) => {
        if (!v) return;
        const al = 0.15 + 0.7 * v / max;
        inner += '<g data-cell="' + r + ',' + cc + '" style="cursor:pointer"><rect x="' + cc * cw + '" y="' + r * ch + '" width="' + cw + '" height="' + ch + '" fill="rgba(242,194,48,' + al + ')" stroke="rgba(16,22,30,.4)"/>' +
          '<text x="' + (cc * cw + cw / 2) + '" y="' + (r * ch + ch / 2 + 10) + '" text-anchor="middle" font-family="Bahnschrift" font-size="30" font-weight="700" fill="#10161E">' + v + '</text></g>';
      }));
      info.innerHTML = '<p class="muted small">' + list.length + ' lances em uma grade de ' + g.cols + ' × ' + g.rows + ' zonas. Clique numa zona para ver os lances. A grade muda em Ajustes.</p>';
    } else if (mode === 'rede') {
      const passCodes = S.sportSettings(c.sport).passCodes;
      // uma equipe por vez (a do filtro; sem filtro, a mandante): as duas juntas se sobrepõem no mesmo campo
      const tSel = f.teams.length === 1 ? f.teams[0] : 'home', listT = list.filter(i => (i.team || 'home') === tSel);
      const net = c.sport === 'basquete' ? O.passNetwork(listT.filter(i => S.points(i, p) > 1 || /^assist/i.test(i.code)), null) : O.passNetwork(listT, passCodes);
      const nodes = net.nodes.filter(n => n.x != null), byId = Object.fromEntries(nodes.map(n => [n.player, n]));
      const maxE = Math.max(1, ...net.edges.map(e => e.count)), maxN = Math.max(1, ...nodes.map(n => n.count));
      for (const e of net.edges) { const a = byId[e.from], b = byId[e.to]; if (!a || !b) continue; inner += '<line x1="' + X(a.x) + '" y1="' + Y(a.y) + '" x2="' + X(b.x) + '" y2="' + Y(b.y) + '" stroke="#F2C230" stroke-opacity=".75" stroke-width="' + (2 + 12 * e.count / maxE) + '" stroke-linecap="round"><title>' + U.esc(S.playerLabel(e.from) + ' → ' + S.playerLabel(e.to) + ': ' + e.count) + '</title></line>'; }
      for (const n of nodes) { const pl = S.player(n.player); const r = 16 + 18 * n.count / maxN; inner += '<circle cx="' + X(n.x) + '" cy="' + Y(n.y) + '" r="' + r + '" fill="' + (pl ? (S.team(pl.teamId) || {}).color || '#fff' : '#fff') + '" stroke="#10161E" stroke-width="3"/><text x="' + X(n.x) + '" y="' + (Y(n.y) + 9) + '" text-anchor="middle" font-family="Bahnschrift" font-size="26" font-weight="700" fill="#10161E">' + U.esc(pl ? pl.number : '?') + '</text>'; }
      info.innerHTML = '<p class="muted small"><b>' + U.esc(S.teamName(tSel)) + '</b>' + (f.teams.length === 1 ? '' : ' (para ver a outra equipe, escolha-a em Equipe)') + '. ' + (c.sport === 'basquete' ? 'Quem deu assistência para quem: cestas de 2 e 3 com o 2º jogador marcado (Shift + clique no número do assistente).' : 'Posição média de cada jogador e passes entre eles. Para entrar na rede, o lance precisa de jogador e receptor (Shift + clique no número do receptor) e ser um destes códigos: ' + U.esc(passCodes.join(', ')) + '.') + '</p>' +
        '<table class="t"><tr><th>' + (c.sport === 'basquete' ? 'Assistência' : 'Passe') + '</th><th class="n">Qtd</th></tr>' + net.edges.sort((a, b) => b.count - a.count).slice(0, 12).map(e => '<tr><td>' + U.esc(S.playerLabel(e.from) + ' → ' + S.playerLabel(e.to)) + '</td><td class="n">' + e.count + '</td></tr>').join('') + '</table>';
    } else if (mode === 'xg') {
      const groups = S.shots(list).filter(g => g.loc);
      let tot = { home: 0, away: 0, '': 0 }, n = { home: 0, away: 0, '': 0 };
      for (const g of groups) {
        const i = g.rep, v = g.xg, goal = g.goal; tot[i.team || ''] += v; n[i.team || '']++;
        const col = i.team === 'away' ? S.teamColor('away') : S.teamColor('home');
        inner += '<circle data-id="' + i.id + '" cx="' + X(i.loc.x) + '" cy="' + Y(i.loc.y) + '" r="' + (8 + 30 * v) + '" fill="' + col + '" fill-opacity="' + (goal ? .95 : .45) + '" stroke="' + (goal ? '#F2C230' : '#fff') + '" stroke-width="' + (goal ? 5 : 2) + '" style="cursor:pointer"><title>' + U.esc(i.code + ' · xG ' + U.fmtNum(v, 2) + ' · ' + S.playerLabel(i.player)) + '</title></circle>';
      }
      const geo = SP.geom(c.sport) || {};
      info.innerHTML = '<div class="duel" style="margin-top:6px"><div class="v" style="text-align:right">' + U.fmtNum(tot.home, 2) + '</div><div class="lab">xG estimado (' + n.home + ' × ' + n.away + ' finalizações)</div><div class="v">' + U.fmtNum(tot.away, 2) + '</div></div>' +
        '<p class="muted small">Modelo simples por distância e ângulo do chute (cabeceio reduz; pênalti = ' + U.fmtNum(geo.penalty || 0.76, 2) + (c.sport === 'futsal' ? '; tiro livre direto de 10 m = 0,35' : '') + '). Círculo maior = chance maior; borda amarela = gol. Códigos considerados: ' + U.esc(S.sportSettings(c.sport).xgCodes.join(', ')) + '.</p>';
    } else if (mode === 'arremessos') {
      const z = {}, ctx = S.ctx(p); let ft = { home: [0, 0], away: [0, 0] };
      for (const i of O.query(S.activeInstances(p), f, S.ctx(p))) { const sh = SP.shotOf(i, ctx); if (sh && sh.kind === 'ft' && ft[i.team]) { ft[i.team][1]++; if (sh.made) ft[i.team][0]++; } }
      for (const i of list) {
        const sh = SP.shotOf(i, ctx); if (!sh || sh.kind === 'ft') continue;
        const zz = SP.basketZone(i.loc, c.rules), key = (i.team || '') + '|' + zz.zone;
        const e = z[key] = z[key] || [0, 0]; e[1]++; if (sh.made) e[0]++;
        const col = i.team === 'away' ? S.teamColor('away') : S.teamColor('home'), x = X(i.loc.x), y = Y(i.loc.y);
        const bad = zz.three !== (sh.kind === '3');
        inner += sh.made ? '<circle data-id="' + i.id + '" cx="' + x + '" cy="' + y + '" r="12" fill="' + col + '" stroke="' + (bad ? '#EF4444' : '#10161E') + '" stroke-width="3" style="cursor:pointer"><title>' + U.esc(i.code + ' · ' + SP.ZONE_NAMES[zz.zone] + ' · ' + S.playerLabel(i.player) + (bad ? ' · o local não bate com o tipo de cesta' : '')) + '</title></circle>'
          : '<g data-id="' + i.id + '" style="cursor:pointer" stroke="' + col + '" stroke-width="5"><path d="M' + (x - 9) + ' ' + (y - 9) + 'l18 18M' + (x + 9) + ' ' + (y - 9) + 'l-18 18"/><title>' + U.esc(i.code + ' · ' + SP.ZONE_NAMES[zz.zone] + ' · ' + S.playerLabel(i.player)) + '</title></g>';
      }
      const row = (side, zk) => { const e = z[side + '|' + zk] || [0, 0]; return '<td class="n">' + e[0] + '/' + e[1] + '</td><td class="n">' + (e[1] ? U.fmtNum(e[0] / e[1] * 100, 0) + '%' : '–') + '</td>'; };
      info.innerHTML = '<table class="t" style="margin-top:8px"><tr><th>Zona</th><th class="n" colspan="2">' + U.esc(S.teamName('home')) + '</th><th class="n" colspan="2">' + U.esc(S.teamName('away')) + '</th></tr>' +
        Object.keys(SP.ZONE_NAMES).map(zk => '<tr><td>' + SP.ZONE_NAMES[zk] + '</td>' + row('home', zk) + row('away', zk) + '</tr>').join('') +
        '<tr><td>Lance livre</td>' + ['home', 'away'].map(s => '<td class="n">' + ft[s][0] + '/' + ft[s][1] + '</td><td class="n">' + (ft[s][1] ? U.fmtNum(ft[s][0] / ft[s][1] * 100, 0) + '%' : '–') + '</td>').join('') + '</tr></table>' +
        '<p class="muted small">Círculo = cesta, X = erro. Zonas pela regra ' + U.esc(c.rules.variant || 'FIBA') + ' (3 pontos a ' + U.fmtNum(c.rules.three, 2) + ' m). Borda vermelha: o local marcado não bate com o tipo de cesta do botão.</p>';
    } else if (mode === 'direcoes') {
      const zc = {};
      for (const i of list) {
        const g = SP.gradeOf(i), col = GRADE_COLORS[g] || M.rowColor(p, i.code, S.dash), fund = SP.fundamental(i) || i.code;
        const end = i.loc.x2 != null ? [i.loc.x2, i.loc.y2] : [i.loc.x, i.loc.y], zz = SP.volleyZone(end[0], end[1]);
        const k = fund + '|' + (zz.out ? 'fora' : zz.zone); zc[k] = (zc[k] || 0) + 1;
        if (i.loc.x2 != null) inner += '<line data-id="' + i.id + '" x1="' + X(i.loc.x) + '" y1="' + Y(i.loc.y) + '" x2="' + X(i.loc.x2) + '" y2="' + Y(i.loc.y2) + '" stroke="' + col + '" stroke-width="5" marker-end="url(#ah)" style="cursor:pointer"><title>' + U.esc(i.code + (g ? ' ' + g : '') + ' · ' + S.playerLabel(i.player)) + '</title></line>';
        inner += '<circle data-id="' + i.id + '" cx="' + X(i.loc.x) + '" cy="' + Y(i.loc.y) + '" r="9" fill="' + col + '" stroke="#10161E" stroke-width="2" style="cursor:pointer"/>';
      }
      const funds = [...new Set(Object.keys(zc).map(k => k.split('|')[0]))], zs = [1, 2, 3, 4, 5, 6, 'fora'];
      info.innerHTML = '<div class="legend">' + Object.entries(GRADE_COLORS).map(([g, col]) => '<span><i class="swatch" style="background:' + col + '"></i> ' + U.esc(g) + '</span>').join('') + '</div>' +
        (funds.length ? '<table class="t"><tr><th>Destino</th>' + zs.map(z => '<th class="n">' + (z === 'fora' ? 'Fora' : 'Z' + z) + '</th>').join('') + '</tr>' + funds.map(fu => '<tr><td>' + U.esc(fu) + '</td>' + zs.map(z => '<td class="n">' + (zc[fu + '|' + z] || '·') + '</td>').join('') + '</tr>').join('') + '</table>' : '') +
        '<p class="muted small">Arraste no minicampo do painel de onde saiu até onde a bola caiu (saque e ataque). A zona de destino é contada do lado de quem recebe. Cores = avaliação.</p>';
    }
    out.innerHTML = svgWrap(inner, '', FHs);
    const svg = $('svg', out);
    svg.addEventListener('click', e => {
      const cl = e.target.closest('[data-id]'); const cell = e.target.closest('[data-cell]');
      if (cl) { const inst = S.instance(cl.dataset.id); if (inst) Ozzy.player.clipViewer(Ozzy.player.clipsFrom([inst]), inst.code); }
      else if (cell) {
        const [r, cc] = cell.dataset.cell.split(',').map(Number), g = S.lib.settings.fieldGrid;
        const sel = list.filter(i => { const x = useEnd && i.loc.x2 != null ? i.loc.x2 : i.loc.x, y = useEnd && i.loc.y2 != null ? i.loc.y2 : i.loc.y; return Math.min(g.cols - 1, Math.floor(x * g.cols)) === cc && Math.min(g.rows - 1, Math.floor(y * g.rows)) === r; });
        Ozzy.player.clipViewer(Ozzy.player.clipsFrom(sel), 'Zona ' + (r + 1) + '/' + (cc + 1));
      }
    });
  }
  UI.registerView('campo', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="page"><div class="page-head"><div><h1 data-ttl>Campo</h1><p>Onde as ações aconteceram. Clique numa marca para ver o lance.</p></div><button class="btn" data-png>' + I.download + 'Salvar imagem</button></div>' +
        '<div class="tabs"></div>' +
        '<div class="field-l"><div class="filter-box card"><div><h3>Códigos</h3><div class="grp fc"></div></div><div><h3>Equipe</h3><div class="grp ft"></div></div><div><h3>Jogadores</h3><div class="grp fp"></div></div><div><h3>Período</h3><div class="grp fper"></div></div>' +
        '<div class="normopt"></div><label class="chk small endopt hidden"><input type="checkbox" data-end> Usar o ponto final das trajetórias</label><button class="btn sm" data-clear>Limpar filtros</button></div>' +
        '<div><div class="fout card" style="padding:8px"></div><div class="finfo"></div></div></div></div>';
      $('[data-clear]', el).onclick = () => { f = { codes: [], teams: [], players: [], periods: [] }; render(); };
      $('[data-end]', el).onchange = e => { useEnd = e.target.checked; render(); };
      $('[data-png]', el).onclick = () => Ozzy.exporter.svgToPng($('.fout svg', el), 'campo-' + mode + '.png');
      S.on('project', () => { f = { codes: [], teams: [], players: [], periods: [] }; });
    },
    show() { render(); }
  });
  Ozzy.field = { pitch, court, dims, cur, svgWrap, mini, toField, arrowDef, FW, FH, GRADE_COLORS };
})();
