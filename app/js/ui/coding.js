/* Painel de codificação (Code Window / Dashboard) e editor de painéis */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, M = Ozzy.model, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  const RU = 17; // altura de uma unidade da grade (px)
  const TYPE_NAMES = { event: 'Evento', duration: 'Duração (início/fim)', timer: 'Cronômetro (posse)', label: 'Label', card: 'Cartão', score: 'Placar (gol, cesta, ponto)', header: 'Título de seção' };

  function layoutButtons(host, dash, opts) {
    opts = opts || {};
    const W = host.clientWidth || 400, unit = opts.unit || W / dash.cols;
    let maxY = 0;
    host.innerHTML = '';
    for (const b of dash.buttons) {
      const cls = b.type === 'label' ? 'cbtn lbl' : b.type === 'header' ? 'cbtn hdr' : 'cbtn';
      const el = h('<button class="' + cls + '" data-id="' + b.id + '" title="' + U.esc(b.name + (b.key ? ' — tecla ' + b.key.toUpperCase() : '') + (b.type !== 'event' && b.type !== 'label' && b.type !== 'header' ? ' (' + TYPE_NAMES[b.type] + ')' : '')) + '"><span class="t">' + U.esc(b.name) + '</span>' + (b.key ? '<span class="key">' + U.esc(b.key.toUpperCase()) + '</span>' : '') + '</button>');
      Object.assign(el.style, { left: b.x * unit + 1.5 + 'px', top: b.y * RU + 1.5 + 'px', width: b.w * unit - 3 + 'px', height: b.h * RU - 3 + 'px' });
      if (b.type !== 'label' && b.type !== 'header') { el.style.background = b.color; el.style.color = U.textOn(b.color); }
      // palavras longas: diminui a fonte em vez de quebrar a palavra no meio
      const longest = Math.max(...String(b.name).split(/\s+/).map(w => w.length)), avail = b.w * unit - 20;
      const base = b.type === 'label' ? 11.5 : 12;
      if (longest * base * 0.56 > avail) el.style.fontSize = Math.max(8.5, avail / (longest * 0.56)) + 'px';
      if (b.type === 'header') el.tabIndex = -1;
      host.appendChild(el);
      maxY = Math.max(maxY, b.y + b.h);
    }
    host.style.height = maxY * RU + 4 + 'px';
    return unit;
  }

  /* ---------- painel em uso ---------- */
  class CodingPanel {
    constructor(host, player, timeline) {
      this.host = host; this.player = player; this.tl = timeline;
      this.team = 'home'; this.active = {}; this.lastId = null; this.askLoc = false;
      timeline.active = this.active;
      host.innerHTML = '<div class="code-top"><select class="input" data-dash style="width:auto" title="Painel"></select><span class="seg" data-team role="group" aria-label="Equipe dos lances (Tab troca)"><button data-s="home"></button><button data-s="away"></button></span><span class="spacer"></span><button class="btn ghost icon sm" data-edit title="Editar painéis">' + I.edit + '</button></div>' +
        '<div class="target"></div><div class="dash"></div><div class="roster"></div><div class="minifield"><div class="small muted" style="margin-bottom:4px">Local do lance: clique para ponto, arraste para trajetória</div><div class="mf"></div></div>';
      this.dashEl = $('.dash', host);
      this.mini = Ozzy.field.mini($('.mf', host), loc => this.setLoc(loc));
      $('[data-dash]', host).onchange = e => {
        const n = Object.keys(this.active).length;
        if (n) { this.stopAll(); UI.toast(n + (n > 1 ? ' cronômetros foram encerrados' : ' cronômetro foi encerrado') + ' antes de trocar o painel'); }
        S.mutate('Trocar painel', p => { p.dashboardId = e.target.value; }, { silent: true }); S.dash = S.dashboard(e.target.value); this.render(); };
      $('[data-edit]', host).onclick = () => UI.go('paineis', S.dash.id);
      $$('[data-team] button', host).forEach(b => b.onclick = () => this.setTeam(b.dataset.s));
      this.dashEl.addEventListener('click', e => { const b = e.target.closest('.cbtn'); if (b) { this.trigger(S.dash.buttons.find(x => x.id === b.dataset.id)); b.blur(); } });
      new ResizeObserver(() => this.layout()).observe(this.dashEl);
      S.on('select', () => this.renderTarget()); S.on('change', () => { this.renderTarget(); }); S.on('teams', () => this.renderRoster()); S.on('dash', () => this.render());
      // antes de sair da partida, os cronômetros em andamento são fechados nela mesma (nunca gravam em outra partida)
      S.addGuard(() => { if (Object.keys(this.active).length) { const n = Object.keys(this.active).length; this.stopAll(); UI.toast(n + (n > 1 ? ' cronômetros foram encerrados' : ' cronômetro foi encerrado') + ' antes de sair da partida'); } return true; });
      S.on('project', () => { for (const k of Object.keys(this.active)) delete this.active[k]; this.lastId = null; this.ask(null); this.markActive(); });
      player.on('time', () => { if (Object.keys(this.active).length) this.tl.dirty(); });
    }
    render() {
      if (!S.project) return;
      S.dash = S.dashboard(S.project.dashboardId);
      const sp = S.sport();
      $('[data-dash]', this.host).innerHTML = S.lib.dashboards.filter(d => d.sport === sp || d.id === S.dash.id).map(d => '<option value="' + d.id + '"' + (d.id === S.dash.id ? ' selected' : '') + '>' + U.esc(d.name) + '</option>').join('');
      this.layout(); this.setTeam(this.team); this.renderRoster(); this.renderTarget();
    }
    layout() { if (S.dash) { layoutButtons(this.dashEl, S.dash); this.markActive(); } }
    setTeam(s) {
      this.team = s;
      $$('[data-team] button', this.host).forEach(b => {
        b.textContent = S.teamName(b.dataset.s); b.setAttribute('aria-pressed', b.dataset.s === s);
        b.style.cssText = b.dataset.s === s ? 'background:' + S.teamColor(s) + ';color:' + U.textOn(S.teamColor(s)) : '';
      });
      this.renderRoster();
    }
    target() { return S.selected() || (this.lastId && S.instance(this.lastId)) || null; }
    renderTarget() {
      const t = this.target(), el = $('.target', this.host);
      if (!t) { el.innerHTML = '<span class="muted">Labels, jogadores e local vão para o lance selecionado ou o último codificado.</span>'; this.mini.show(null); $$('.cbtn.lbl', this.dashEl).forEach(b => b.classList.remove('on')); this.markRoster(null); return; }
      el.innerHTML = 'Aplicando em <b>' + U.esc(t.code) + '</b> <span class="num muted">' + U.fmtTime(t.start, { noDec: true }) + '</span>' + (t.player ? ' · ' + U.esc(S.playerLabel(t.player)) : '') + (t.player2 ? ' → ' + U.esc(S.playerLabel(t.player2)) : '') + '<span class="spacer"></span><button class="btn ghost icon sm" title="Soltar">' + I.close + '</button>';
      $('button', el).onclick = () => { this.lastId = null; S.select(null); this.renderTarget(); };
      this.mini.show(t.loc, M.rowColor(S.project, t.code, S.dash));
      $$('.cbtn.lbl', this.dashEl).forEach(b => { const btn = S.dash.buttons.find(x => x.id === b.dataset.id); b.classList.toggle('on', !!btn && (t.labels || []).some(l => l.text === btn.name && (!btn.labelGroup || l.group === btn.labelGroup))); });
      this.markRoster(t);
    }
    renderRoster() {
      const p = S.project, el = $('.roster', this.host); if (!p) return;
      el.innerHTML = '';
      for (const side of [this.team, this.team === 'home' ? 'away' : 'home']) {
        const t = S.team(side === 'home' ? p.homeTeamId : p.awayTeamId); if (!t) continue;
        const lineup = p.lineup[side] || [];
        const players = lineup.length ? t.players.filter(pl => lineup.includes(pl.id)) : t.players.filter(pl => !pl.out);
        const row = h('<div class="team"><span class="nm"><i class="kit" style="height:10px;background:' + t.color + '"></i>' + U.esc(t.name) + (side === this.team ? '' : ' (adversário)') + '<span class="spacer"></span>' + (side === this.team ? '<span class="small muted" style="font-weight:400">Shift + clique = ' + SP.get(S.sport()).receiver + '</span>' : '') + '</span></div>');
        for (const pl of players) {
          const b = h('<button class="pchip" data-p="' + pl.id + '" title="' + U.esc(pl.name + (pl.pos ? ' — ' + pl.pos : '')) + '">' + U.esc(pl.number || pl.name.slice(0, 3)) + '</button>');
          b.onclick = e => this.setPlayer(pl.id, e.shiftKey);
          row.appendChild(b);
        }
        el.appendChild(row);
      }
      this.markRoster(this.target());
    }
    markRoster(t) { $$('.pchip', this.host).forEach(b => { b.classList.toggle('on', !!t && t.player === b.dataset.p); b.classList.toggle('on2', !!t && t.player2 === b.dataset.p); }); }
    markActive() { $$('.cbtn', this.dashEl).forEach(b => b.classList.toggle('active', !!this.active[b.dataset.id])); }

    teamFor(btn) { return btn.team === 'home' || btn.team === 'away' ? btn.team : this.team; }
    now() { return this.player.time(); }
    dur() { return this.player.isLive() || this.player.virtual ? 0 : this.player.duration(); }

    trigger(btn, fromLink) {
      if (!btn || btn.type === 'header' || !S.project) return;
      const el = $('.cbtn[data-id="' + btn.id + '"]', this.dashEl);
      if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      const t = this.now(), last = this.lastId;
      if (btn.type === 'label') return this.toggleLabel(btn);
      if (btn.type === 'duration' || btn.type === 'timer') {
        if (this.active[btn.id]) this.stopDuration(btn, t);
        else {
          if (btn.group && btn.exclusive) for (const b of S.dash.buttons) if (b.id !== btn.id && b.group === btn.group && this.active[b.id]) this.stopDuration(b, t);
          this.active[btn.id] = { code: btn.name, color: btn.color, lag: btn.lag || 0, start: Math.max(0, t - (btn.lead || 0)), team: this.teamFor(btn), projectId: S.project.id };
          this.markActive(); this.tl.dirty();
        }
      } else {
        const inst = M.newInstance({ code: btn.name, start: t - (btn.lead == null ? 5 : btn.lead), end: t + (btn.lag == null ? 5 : btn.lag), t, team: this.teamFor(btn), timeline: S.project.activeTimeline });
        if (btn.type === 'card') inst.labels.push({ group: 'Cartão', text: btn.card === 'red' ? 'Vermelho' : 'Amarelo' });
        if (btn.type === 'score') inst.score = btn.points || 1; // o lance guarda que é de placar: renomear o botão ou a linha não muda o placar
        M.normInstance(inst, this.dur()); inst.t = t;
        S.mutate(btn.name, p => {
          M.ensureRow(p, btn.name, btn.color); p.instances.push(inst);
        });
        this.lastId = inst.id; S.select(inst.id);
        this.ask(btn);
        if (btn.type === 'score') {
          const sp = S.sport(), p = S.project;
          if (sp === 'basquete') UI.toast('+' + (btn.points || 1) + ' · ' + p.homeScore + ' × ' + p.awayScore);
          else if (sp === 'volei') { const k = Ozzy.ops.periodIndex(t, p.periods), sc = SP.setScoreAt(S.rallies(p), t + 0.001, Math.max(0, k)); UI.toast('Ponto ' + S.teamName(inst.team) + ' · ' + sc.home + '–' + sc.away); }
          else UI.toast('Gol! ' + p.homeScore + ' × ' + p.awayScore);
        }
        if (SP.isFoul(inst)) Ozzy.sportStats.foulAlert(inst);
      }
      if (!fromLink) {
        const own = this.lastId !== last ? this.lastId : null; // o lance deste botão, não o dos botões que ele aciona
        for (const id of btn.activates || []) { const b = S.dash.buttons.find(x => x.id === id); if (b && !this.active[b.id]) this.trigger(b, true); }
        for (const id of btn.deactivates || []) { const b = S.dash.buttons.find(x => x.id === id); if (b && this.active[b.id]) this.stopDuration(b, t); }
        if (own && this.lastId !== own) { this.lastId = own; S.select(own); this.ask(btn); this.renderTarget(); }
      }
    }
    /** destaca o que o botão pede depois do clique: local no campo e/ou jogador */
    ask(btn) {
      this.askLoc = !!(btn && btn.askLocation); this.askPl = !!(btn && btn.askPlayer && btn.type !== 'duration' && btn.type !== 'timer');
      $('.minifield', this.host).classList.toggle('ask', this.askLoc);
      $('.roster', this.host).classList.toggle('ask', this.askPl);
    }
    /** encerra um cronômetro com os dados guardados nele (funciona mesmo se o painel tiver sido trocado) */
    stopDuration(btn, t) {
      const a = this.active[btn.id]; if (!a) return;
      delete this.active[btn.id];
      if (!S.project || a.projectId !== S.project.id) { this.markActive(); return; } // segurança: nunca grava em outra partida
      const code = a.code || btn.name, lag = a.lag != null ? a.lag : (btn.lag || 0), color = a.color || btn.color;
      const inst = M.newInstance({ code, start: a.start, end: t + lag, team: a.team, timeline: S.project.activeTimeline });
      M.normInstance(inst, this.dur());
      S.mutate(code, p => { M.ensureRow(p, code, color); p.instances.push(inst); });
      this.lastId = inst.id; this.markActive(); this.tl.dirty();
    }
    stopAll() { const t = this.now(); for (const id of Object.keys(this.active)) this.stopDuration({ id, name: this.active[id].code }, t); }
    toggleLabel(btn) {
      const target = this.target(); if (!target) return UI.toast('Codifique ou selecione um lance para aplicar o label');
      S.mutate('Label ' + btn.name, () => {
        const ls = target.labels = target.labels || [];
        const ix = ls.findIndex(l => l.text === btn.name && (l.group || '') === (btn.labelGroup || ''));
        if (ix >= 0) ls.splice(ix, 1);
        else {
          if (btn.exclusive && btn.labelGroup) for (let i = ls.length - 1; i >= 0; i--) if (ls[i].group === btn.labelGroup) ls.splice(i, 1);
          ls.push({ group: btn.labelGroup || '', text: btn.name });
        }
      });
    }
    setPlayer(id, receiver) {
      const target = this.target(); if (!target) return UI.toast('Codifique ou selecione um lance para associar o jogador');
      S.mutate('Jogador', () => {
        if (receiver) target.player2 = target.player2 === id ? '' : id;
        else (() => {
          target.player = target.player === id ? '' : id;
          const pl = S.player(id), p = S.project;
          const side = pl && target.player ? (pl.teamId === p.homeTeamId ? 'home' : pl.teamId === p.awayTeamId ? 'away' : '') : '';
          const isOwnGoal = side && S.isGoal(target) && (target.team === 'home' || target.team === 'away') && side !== target.team && S.sport() !== 'basquete' && S.sport() !== 'volei';
          if (isOwnGoal) { // gol contra: o gol continua valendo para quem foi beneficiado
            target.labels = target.labels || [];
            if (!target.labels.some(l => l.text === 'Gol contra')) target.labels.push({ group: 'Gol', text: 'Gol contra' });
            UI.toast('Gol contra de ' + S.playerLabel(id) + ': o gol continua para ' + S.teamName(target.team));
          } else if (side) target.team = side;
        })();
      });
      if (!receiver) { this.askPl = false; $('.roster', this.host).classList.remove('ask'); if (SP.isFoul(target) && target.player) Ozzy.sportStats.foulAlert(target, true); }
    }
    setLoc(loc) {
      const target = this.target(); if (!target) return UI.toast('Codifique ou selecione um lance para marcar o local');
      S.mutate('Local do lance', () => { target.loc = loc; });
      this.askLoc = false; $('.minifield', this.host).classList.remove('ask');
    }
    keydown(e) {
      if (!S.dash || e.ctrlKey || e.altKey || e.metaKey) return false;
      const k = e.key.toLowerCase();
      const btn = S.dash.buttons.find(b => b.key && b.key.toLowerCase() === k);
      if (btn) { if (!e.repeat) this.trigger(btn); return true; } // tecla segurada não cria vários lances
      if (e.key === 'Tab') { this.setTeam(this.team === 'home' ? 'away' : 'home'); return true; }
      return false;
    }
  }

  /* ---------- editor de painéis ---------- */
  let root, cur = null, sel = null, unit = 30;
  function save() { S._scoreBtns = null; S._goalNames = null; S.saveLib(); S.emit('dash'); }
  function renderEditor() {
    if (!cur || !S.lib.dashboards.includes(cur)) cur = S.lib.dashboards[0];
    const list = $('.dl', root); list.innerHTML = '';
    for (const d of S.lib.dashboards) {
      const it = h('<div class="listitem' + (d === cur ? ' on' : '') + '">' + I.dashboard.replace('<svg', '<svg style="width:16px;height:16px"') + '<span style="flex:1">' + U.esc(d.name) + ' <span class="small muted">' + SP.get(d.sport).name + '</span></span><span class="small muted">' + d.buttons.filter(b => b.type !== 'header').length + '</span></div>');
      it.onclick = () => { cur = d; sel = null; renderEditor(); };
      list.appendChild(it);
    }
    $('[name=dname]', root).value = cur.name;
    $('[name=dsport]', root).innerHTML = Ozzy.home.sportOpts(cur.sport || 'futebol');
    $('[name=cols]', root).value = cur.cols;
    const grid = $('.gridbg', root);
    grid.style.width = cur.cols * unit + 'px';
    grid.style.backgroundSize = unit + 'px ' + RU + 'px';
    layoutButtons(grid, cur, { unit });
    const maxY = Math.max(20, ...cur.buttons.map(b => b.y + b.h + 4));
    grid.style.height = maxY * RU + 'px';
    $$('.cbtn', grid).forEach(el => {
      const b = cur.buttons.find(x => x.id === el.dataset.id);
      if (b === sel) el.classList.add('sel');
      el.appendChild(h('<span class="rs"></span>'));
      el.addEventListener('pointerdown', e => startDrag(e, b, e.target.classList.contains('rs')));
    });
    renderProps();
  }
  function startDrag(e, b, resize) {
    e.preventDefault(); sel = b;
    const x0 = e.clientX, y0 = e.clientY, ox = b.x, oy = b.y, ow = b.w, oh = b.h;
    const el = e.currentTarget; el.setPointerCapture(e.pointerId);
    $$('.gridbg .cbtn', root).forEach(x => x.classList.toggle('sel', x === el));
    renderProps();
    const mv = ev => {
      const dx = Math.round((ev.clientX - x0) / unit), dy = Math.round((ev.clientY - y0) / RU);
      if (resize) { b.w = Math.max(1, ow + dx); b.h = Math.max(1, oh + dy); } else { b.x = U.clamp(ox + dx, 0, cur.cols - b.w); b.y = Math.max(0, oy + dy); }
      Object.assign(el.style, { left: b.x * unit + 1.5 + 'px', top: b.y * RU + 1.5 + 'px', width: b.w * unit - 3 + 'px', height: b.h * RU - 3 + 'px' });
    };
    const upf = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', upf); save(); renderEditor(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', upf);
  }
  function renderProps() {
    const box = $('.props', root);
    if (!sel) { box.innerHTML = '<div class="card"><h3>Botão</h3><p class="muted small">Clique num botão para editar. Arraste para mover; puxe o canto inferior direito para redimensionar. Delete apaga o selecionado.</p></div>'; return; }
    const b = sel, others = cur.buttons.filter(x => x !== b && x.type !== 'header' && x.type !== 'label');
    const linkSel = (name, arr) => '<select class="input" name="' + name + '" multiple size="5">' + others.map(o => '<option value="' + o.id + '"' + ((arr || []).includes(o.id) ? ' selected' : '') + '>' + U.esc(o.name) + '</option>').join('') + '</select>';
    const groups = [...new Set(cur.buttons.filter(x => x.type === 'label').map(x => x.labelGroup).filter(Boolean))];
    box.innerHTML = '<div class="card" style="display:flex;flex-direction:column;gap:10px"><h3>' + U.esc(TYPE_NAMES[b.type] || 'Botão') + '</h3>' +
      '<label class="f"><span>Nome (vira o nome da linha na timeline)</span><input class="input" name="name" value="' + U.esc(b.name) + '"></label>' +
      '<label class="f"><span>Tipo</span><select class="input" name="type">' + Object.entries(TYPE_NAMES).map(([k, v]) => '<option value="' + k + '"' + (k === b.type ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<div class="grid2"><label class="f"><span>Cor</span><input type="color" name="color" value="' + (b.color || '#2FBF71') + '" style="width:100%;height:32px;border:0;background:none"></label>' +
      (b.type !== 'header' ? '<label class="f"><span>Tecla de atalho</span><input class="input" name="key" value="' + U.esc((b.key || '').toUpperCase()) + '" placeholder="Aperte uma tecla" readonly></label>' : '<span></span>') + '</div>' +
      (['event', 'card', 'score', 'duration', 'timer'].includes(b.type) ? '<div class="grid2"><label class="f"><span>Segundos antes (lead)</span><input class="input" type="number" step="0.5" min="0" name="lead" value="' + (b.lead == null ? 5 : b.lead) + '"></label><label class="f"><span>Segundos depois (lag)</span><input class="input" type="number" step="0.5" min="0" name="lag" value="' + (b.lag == null ? 5 : b.lag) + '"></label></div>' +
        '<label class="f"><span>Equipe</span><select class="input" name="team"><option value="auto">A selecionada no painel</option><option value="home">Sempre mandante</option><option value="away">Sempre visitante</option></select></label>' +
        '<label class="chk"><input type="checkbox" name="askLocation"' + (b.askLocation ? ' checked' : '') + '> Pedir o local no campo/quadra</label>' +
        (['event', 'card', 'score'].includes(b.type) ? '<label class="chk"><input type="checkbox" name="askPlayer"' + (b.askPlayer ? ' checked' : '') + '> Pedir o jogador (destaca os números)</label>' : '') : '') +
      (['duration', 'timer'].includes(b.type) ? '<div class="grid2" style="align-items:end"><label class="f"><span>Grupo</span><input class="input" name="group" value="' + U.esc(b.group || '') + '" placeholder="Ex.: fase"></label><label class="chk"><input type="checkbox" name="exclusive"' + (b.exclusive ? ' checked' : '') + '> Exclusivo no grupo</label></div><p class="muted small" style="margin:0">Exclusivo: iniciar este botão encerra os outros do mesmo grupo (ex.: Ataque organizado × Defesa organizada).</p>' : '') +
      (b.type === 'label' ? '<label class="f"><span>Grupo do label</span><input class="input" name="labelGroup" list="lgroups" value="' + U.esc(b.labelGroup || '') + '"><datalist id="lgroups">' + groups.map(g => '<option value="' + U.esc(g) + '">').join('') + '</datalist></label><label class="chk"><input type="checkbox" name="exclusive"' + (b.exclusive ? ' checked' : '') + '> Só um label deste grupo por lance</label>' : '') +
      (b.type === 'score' ? '<label class="f"><span>Pontos no placar</span><select class="input" name="points"><option value="1">1 (gol, ponto, lance livre)</option><option value="2">2 (cesta de 2)</option><option value="3">3 (cesta de 3)</option></select></label>' : '') +
      (b.type === 'card' ? '<label class="f"><span>Cartão</span><select class="input" name="card"><option value="yellow">Amarelo</option><option value="red"' + (b.card === 'red' ? ' selected' : '') + '>Vermelho</option></select></label>' : '') +
      (['event', 'duration', 'timer', 'card', 'score'].includes(b.type) ? '<label class="f"><span>Ao clicar, também ativa (Ctrl+clique para vários)</span>' + linkSel('activates', b.activates) + '</label><label class="f"><span>Ao clicar, encerra</span>' + linkSel('deactivates', b.deactivates) + '</label>' : '') +
      '<div class="row"><button class="btn sm" data-dup>' + I.copy + 'Duplicar</button><span class="spacer"></span><button class="btn sm danger" data-del>' + I.trash + 'Excluir</button></div></div>';
    const g = n => $('[name=' + n + ']', box);
    if (g('team')) g('team').value = b.team || 'auto';
    const bindV = (n, f) => { const el = g(n); if (el) el.onchange = () => { f(el); save(); renderEditor(); }; };
    bindV('name', el => b.name = el.value.trim() || b.name);
    bindV('type', el => { b.type = el.value; if (b.type === 'header') b.h = 1; });
    bindV('color', el => b.color = el.value);
    bindV('lead', el => b.lead = +el.value); bindV('lag', el => b.lag = +el.value);
    bindV('team', el => b.team = el.value); bindV('group', el => b.group = el.value.trim()); bindV('labelGroup', el => b.labelGroup = el.value.trim());
    bindV('card', el => b.card = el.value);
    if (g('points')) g('points').value = String(b.points || 1);
    bindV('points', el => b.points = +el.value);
    ['askLocation', 'askPlayer', 'exclusive'].forEach(n => bindV(n, el => b[n] = el.checked));
    bindV('activates', el => b.activates = [...el.selectedOptions].map(o => o.value));
    bindV('deactivates', el => b.deactivates = [...el.selectedOptions].map(o => o.value));
    if (g('key')) g('key').onkeydown = e => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Backspace' || e.key === 'Delete') { b.key = ''; }
      else if (e.key.length === 1 && e.key !== ' ') {
        const k = e.key.toLowerCase(), dupe = cur.buttons.find(x => x !== b && x.key === k);
        if (dupe) { UI.toast('A tecla ' + k.toUpperCase() + ' já é de "' + dupe.name + '". Ela foi passada para este botão.'); dupe.key = ''; }
        b.key = k;
      } else return;
      save(); renderEditor();
    };
    $('[data-dup]', box).onclick = () => { const c = Object.assign(U.deepClone(b), { id: U.uid('btn'), key: '', y: b.y + b.h }); cur.buttons.push(c); sel = c; save(); renderEditor(); };
    $('[data-del]', box).onclick = () => delSel();
  }
  function delSel() { if (!sel) return; cur.buttons = cur.buttons.filter(x => x !== sel); for (const b of cur.buttons) { b.activates = (b.activates || []).filter(i => i !== sel.id); b.deactivates = (b.deactivates || []).filter(i => i !== sel.id); } sel = null; save(); renderEditor(); }
  function addButton(type) {
    const maxY = Math.max(0, ...cur.buttons.map(b => b.y + b.h));
    const b = { id: U.uid('btn'), type, name: type === 'header' ? 'Nova seção' : type === 'label' ? 'Novo label' : 'Novo botão', color: type === 'label' ? '#475569' : M.PALETTE[cur.buttons.length % M.PALETTE.length], key: '', lead: type === 'timer' ? 0 : S.lib.settings.defaultLead, lag: type === 'timer' ? 0 : S.lib.settings.defaultLag,
      group: '', exclusive: type === 'label', activates: [], deactivates: [], askLocation: false, askPlayer: true, labelGroup: type === 'label' ? 'Novo grupo' : '', team: 'auto', x: 0, y: maxY, w: 4, h: type === 'header' || type === 'label' ? 1 : 2 };
    if (type === 'card') { b.card = 'yellow'; b.color = '#EAB308'; b.name = 'Cartão'; }
    cur.buttons.push(b); sel = b; save(); renderEditor();
  }
  UI.registerView('paineis', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="page" style="max-width:none"><div class="page-head"><div><h1>Painéis de codificação</h1><p>Monte os botões do seu método. O nome do botão vira a linha da timeline.</p></div>' +
        '<button class="btn" data-imp>' + I.upload + 'Importar</button><button class="btn" data-exp>' + I.download + 'Exportar</button></div>' +
        '<div class="dash-ed"><div class="list card" style="padding:8px;display:flex;flex-direction:column;gap:8px"><div class="dl"></div><div class="row wrap"><button class="btn sm" data-new>' + I.plus + 'Novo</button><button class="btn sm" data-copy>' + I.copy + 'Duplicar</button><button class="btn sm danger" data-del>' + I.trash + '</button></div></div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;min-height:0"><div class="row wrap"><input class="input" name="dname" style="max-width:280px"><select class="input" name="dsport" style="width:auto" title="Esporte do painel"></select><label class="small muted row">Colunas <input class="input" type="number" name="cols" min="8" max="60" style="width:70px"></label><span class="spacer"></span>' +
        Object.entries(TYPE_NAMES).map(([k, v]) => '<button class="btn sm" data-add="' + k + '">' + I.plus + v.split(' (')[0] + '</button>').join('') + '</div><div class="canvas"><div class="gridbg"></div></div></div><div class="props"></div></div></div>';
      $('[name=dname]', el).onchange = e => { cur.name = e.target.value.trim() || cur.name; save(); renderEditor(); };
      $('[name=dsport]', el).onchange = e => { cur.sport = e.target.value; save(); renderEditor(); };
      $('[name=cols]', el).onchange = e => { cur.cols = U.clamp(+e.target.value || 28, 8, 60); save(); renderEditor(); };
      $$('[data-add]', el).forEach(b => b.onclick = () => addButton(b.dataset.add));
      $('[data-new]', el).onclick = async () => { const n = await UI.promptBox('Novo painel', 'Nome', 'Meu painel'); if (!n) return; cur = { id: U.uid('dash'), sport: S.project ? S.sport() : 'futebol', name: n, cols: 24, buttons: [] }; S.lib.dashboards.push(cur); sel = null; save(); renderEditor(); };
      $('[data-copy]', el).onclick = () => { const c = U.deepClone(cur); c.id = U.uid('dash'); c.name = cur.name + ' (cópia)'; const map = {}; c.buttons.forEach(b => { const n = U.uid('btn'); map[b.id] = n; b.id = n; }); c.buttons.forEach(b => { b.activates = (b.activates || []).map(i => map[i]); b.deactivates = (b.deactivates || []).map(i => map[i]); }); S.lib.dashboards.push(c); cur = c; save(); renderEditor(); };
      $('[data-del]', el).onclick = async () => { if (S.lib.dashboards.length < 2) return UI.toast('Mantenha pelo menos um painel'); if (await UI.confirmBox('Excluir painel', 'Excluir o painel "' + cur.name + '"? Os lances já codificados não mudam.', 'Excluir', true)) { S.lib.dashboards = S.lib.dashboards.filter(d => d !== cur); cur = null; save(); renderEditor(); } };
      $('[data-exp]', el).onclick = () => UI.saveFile(U.slug(cur.name) + '.ozzydash', JSON.stringify({ kind: 'ozzy-dashboard', dashboard: cur }, null, 1));
      $('[data-imp]', el).onclick = async () => { const f = await Ozzy.bridge.openFile('json'); if (!f.length) return; try { const d = JSON.parse(await Ozzy.bridge.readText(f[0].path)); if (d.kind !== 'ozzy-dashboard') throw new Error('arquivo não é um painel'); const dash = M.sanitizeDashboard(d.dashboard); if (!dash) throw new Error('painel sem botões válidos'); dash.id = U.uid('dash'); S.lib.dashboards.push(dash); cur = dash; save(); renderEditor(); UI.toast('Painel importado'); } catch (e) { UI.toast('Não foi possível importar: ' + e.message, 'err'); } };
      document.addEventListener('keydown', e => { if (UI.current() !== 'paineis' || document.querySelector('.modal-back') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; if (e.key === 'Delete' && sel) delSel(); });
    },
    show(id) { if (id) cur = S.lib.dashboards.find(d => d.id === id) || cur; renderEditor(); }
  });

  Ozzy.CodingPanel = CodingPanel;
  /** gol/placar: lances de botões do tipo "Gol" de qualquer painel */
  Ozzy.coding = { layoutButtons, TYPE_NAMES, isGoal: i => S.isGoal(i) };
})();
