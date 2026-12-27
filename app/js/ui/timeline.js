/* Timeline em canvas: uma linha por código, instâncias com arraste de bordas, zoom, operações de conjunto */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, O = Ozzy.ops, M = Ozzy.model;
  const { h, $, $$, I } = UI;
  const HEAD = 190, RULER = 24, ROWH = 24;

  class Timeline {
    constructor(host, player) {
      this.host = host; this.player = player;
      this.pps = 4; this.sx = 0; this.sy = 0; this.multi = new Set(); this.hover = null; this.follow = true;
      this.active = {}; // durações em andamento (fornecido pelo painel)
      host.innerHTML = '<div class="tl-tools"><select data-tl title="Timeline"></select><button class="btn ghost icon sm" data-tlmenu title="Timelines">' + I.more + '</button><span class="sep" style="width:1px;height:18px;background:var(--line)"></span>' +
        '<button class="btn sm" data-ops title="Criar linha a partir de outras (união, interseção…)">' + I.merge + 'Operações</button>' +
        '<select data-sort title="Ordenar linhas"><option value="">Ordenar linhas…</option><option value="name">Por nome</option><option value="count">Por quantidade</option><option value="color">Por cor</option><option value="time">Por primeiro lance</option></select>' +
        '<span class="spacer"></span><span class="muted small" data-info></span>' +
        '<label class="chk small" title="A timeline acompanha o vídeo"><input type="checkbox" data-follow checked> Acompanhar</label>' +
        '<button class="btn ghost icon sm" data-zo title="Afastar (Ctrl + roda)">−</button><button class="btn ghost sm" data-fit title="Ver partida inteira">Inteira</button><button class="btn ghost icon sm" data-zi title="Aproximar (Ctrl + roda)">+</button></div><div class="tl-canvas"><canvas></canvas></div>';
      this.cv = $('canvas', host); this.ctx = this.cv.getContext('2d');
      new ResizeObserver(() => this.resize()).observe($('.tl-canvas', host));
      player.on('time', () => { this.autoFollow(); this.dirty(); });
      player.on('meta', () => { this.fit(); });
      const cv = this.cv;
      cv.addEventListener('wheel', e => this.wheel(e), { passive: false });
      cv.addEventListener('pointerdown', e => this.down(e));
      cv.addEventListener('pointermove', e => this.move(e));
      cv.addEventListener('pointerup', e => this.up(e));
      cv.addEventListener('dblclick', e => this.dbl(e));
      cv.addEventListener('contextmenu', e => { e.preventDefault(); this.context(e); });
      $('[data-zi]', host).onclick = () => this.zoom(1.5, this.timeX(this.player.time()));
      $('[data-zo]', host).onclick = () => this.zoom(1 / 1.5, this.timeX(this.player.time()));
      $('[data-fit]', host).onclick = () => this.fit();
      $('[data-follow]', host).onchange = e => { this.follow = e.target.checked; };
      $('[data-tl]', host).onchange = e => { S.mutate('Trocar timeline', p => { p.activeTimeline = e.target.value; }, { silent: true }); };
      $('[data-tlmenu]', host).onclick = e => this.tlMenu(e);
      $('[data-ops]', host).onclick = () => this.opsDialog();
      $('[data-sort]', host).onchange = e => { const v = e.target.value; e.target.value = ''; if (v) this.sortRows(v); };
      S.on('change', () => this.refresh()); S.on('select', () => this.dirty()); S.on('project', () => { this.multi.clear(); this.refresh(); this.fit(); });
    }
    refresh() {
      const p = S.project; if (!p) return;
      const sel = $('[data-tl]', this.host);
      sel.innerHTML = p.timelines.map(t => '<option value="' + t.id + '"' + (t.id === p.activeTimeline ? ' selected' : '') + '>' + U.esc(t.name) + '</option>').join('');
      $('[data-info]', this.host).textContent = S.activeInstances(p).length + ' lances';
      this.dirty();
    }
    rows() {
      const p = S.project; if (!p) return [];
      const insts = S.activeInstances(p);
      const byCode = U.groupBy(insts, i => i.code);
      for (const a of Object.values(this.active)) if (a.code && !byCode.has(a.code)) byCode.set(a.code, []);
      const order = p.rows.map(r => r.code);
      const codes = [...byCode.keys()].sort((a, b) => { const ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
      return codes.map(c => ({ code: c, color: M.rowColor(p, c, S.dash), items: byCode.get(c) }));
    }
    resize() { const r = this.cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; this.W = r.width; this.H = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.dirty(); }
    dirty() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = null; this.draw(); }); }
    dur() { return Math.max(this.player.duration() || 0, 60); }
    timeX(t) { return HEAD + (t - this.sx) * this.pps; }
    xTime(x) { return this.sx + (x - HEAD) / this.pps; }
    fit() { if (!this.W) return; this.pps = Math.max(0.02, (this.W - HEAD - 20) / this.dur()); this.sx = 0; this.dirty(); }
    zoom(k, anchorX) { const t = this.xTime(anchorX); this.pps = U.clamp(this.pps * k, 0.02, 400); this.sx = Math.max(0, t - (anchorX - HEAD) / this.pps); this.dirty(); }
    autoFollow() {
      if (!this.follow || !this.player.playing()) return;
      const x = this.timeX(this.player.time());
      if (x > this.W - 40 || x < HEAD) { this.sx = Math.max(0, this.player.time() - (this.W - HEAD) * 0.15 / this.pps); }
    }
    wheel(e) {
      e.preventDefault();
      if (e.ctrlKey) this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, Math.max(HEAD, e.offsetX));
      else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.sx = Math.max(0, this.sx + (e.deltaX || e.deltaY) / this.pps); }
      else { const max = Math.max(0, this.rows().length * ROWH - (this.H - RULER) + 10); this.sy = U.clamp(this.sy + e.deltaY * 0.5, 0, max); }
      this.dirty();
    }
    draw() {
      const c = this.ctx, W = this.W, H = this.H; if (!W) return;
      const css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
      const p = S.project;
      c.clearRect(0, 0, W, H); c.fillStyle = col('--panel'); c.fillRect(0, 0, W, H);
      if (!p) return;
      const rows = this.rows(), now = this.player.time();
      // ruler
      c.fillStyle = col('--panel2'); c.fillRect(0, 0, W, RULER);
      const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];
      const step = steps.find(s => s * this.pps >= 70) || 3600;
      c.font = '11px Bahnschrift, Segoe UI'; c.textBaseline = 'middle'; c.fillStyle = col('--muted'); c.strokeStyle = col('--line');
      for (let t = Math.floor(this.sx / step) * step; t < this.xTime(W); t += step) {
        const x = this.timeX(t); if (x < HEAD) continue;
        c.beginPath(); c.moveTo(x + .5, RULER - 7); c.lineTo(x + .5, H); c.globalAlpha = .5; c.stroke(); c.globalAlpha = 1;
        c.fillText(U.fmtTime(t, { noDec: true }), x + 4, RULER / 2);
      }
      // períodos
      for (const per of p.periods) { const x = this.timeX(per.start); if (x >= HEAD && x <= W) { c.fillStyle = col('--accent'); c.fillRect(x, 0, 2, RULER); c.fillText(per.name, x + 5, RULER / 2 + 0.5); } }
      // desenhos (marcas)
      c.fillStyle = '#A855F7';
      for (const d of p.drawings || []) { const x = this.timeX(d.t); if (x >= HEAD && x <= W) { c.beginPath(); c.moveTo(x - 4, RULER - 1); c.lineTo(x + 4, RULER - 1); c.lineTo(x, RULER - 7); c.fill(); } }
      // linhas
      c.save(); c.beginPath(); c.rect(0, RULER, W, H - RULER); c.clip();
      rows.forEach((r, ri) => {
        const y = RULER + ri * ROWH - this.sy; if (y + ROWH < RULER || y > H) return;
        c.fillStyle = ri % 2 ? col('--panel') : col('--panel2'); c.fillRect(HEAD, y, W - HEAD, ROWH);
        c.save(); c.beginPath(); c.rect(HEAD, y, W - HEAD, ROWH); c.clip();
        for (const i of r.items) {
          const x1 = this.timeX(i.start), x2 = Math.max(x1 + 3, this.timeX(i.end)); if (x2 < HEAD || x1 > W) continue;
          const sel = S.selectedId === i.id || this.multi.has(i.id);
          c.fillStyle = r.color; c.globalAlpha = sel ? 1 : .82; c.fillRect(x1, y + 3, x2 - x1, ROWH - 6); c.globalAlpha = 1;
          if (i.team === 'away') { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x1, y + ROWH - 6, x2 - x1, 3); }
          if (sel) { c.strokeStyle = col('--accent'); c.lineWidth = 2; c.strokeRect(x1 + 1, y + 2, x2 - x1 - 2, ROWH - 4); c.lineWidth = 1; }
          if (x2 - x1 > 30) {
            const lab = [S.player(i.player) ? S.player(i.player).number : '', (i.labels || []).map(l => l.text).join(' · ')].filter(Boolean).join(' ');
            if (lab) { c.fillStyle = U.textOn(r.color); c.font = '10.5px Segoe UI'; c.fillText(lab, x1 + 4, y + ROWH / 2, x2 - x1 - 8); }
          }
          if (i.note) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x2 - 4, y + 6, 2.2, 0, 7); c.fill(); }
        }
        // duração em andamento
        for (const a of Object.values(this.active)) if (a.code === r.code) {
          const x1 = this.timeX(a.start), x2 = this.timeX(now); c.fillStyle = r.color; c.globalAlpha = .5; c.fillRect(x1, y + 3, Math.max(2, x2 - x1), ROWH - 6); c.globalAlpha = 1;
          c.setLineDash([4, 3]); c.strokeStyle = col('--accent'); c.strokeRect(x1, y + 3, Math.max(2, x2 - x1), ROWH - 6); c.setLineDash([]);
        }
        c.restore();
        // cabeçalho da linha
        c.fillStyle = col('--panel'); c.fillRect(0, y, HEAD, ROWH);
        c.fillStyle = r.color; c.fillRect(8, y + 6, 4, ROWH - 12);
        c.fillStyle = col('--fg'); c.font = '12.5px Segoe UI'; c.fillText(r.code, 18, y + ROWH / 2, HEAD - 60);
        c.fillStyle = col('--muted'); c.font = '11.5px Bahnschrift'; c.textAlign = 'right'; c.fillText(String(r.items.length), HEAD - 10, y + ROWH / 2); c.textAlign = 'left';
        c.strokeStyle = col('--line'); c.beginPath(); c.moveTo(0, y + ROWH - .5); c.lineTo(W, y + ROWH - .5); c.stroke();
      });
      c.restore();
      c.strokeStyle = col('--line'); c.beginPath(); c.moveTo(HEAD - .5, 0); c.lineTo(HEAD - .5, H); c.stroke();
      if (!rows.length) { c.fillStyle = col('--muted'); c.font = '13px Segoe UI'; c.fillText('Os lances codificados aparecem aqui, uma linha por código. Use os botões do painel ou os atalhos do teclado.', HEAD + 16, RULER + 30); }
      // cursor de reprodução
      const px = this.timeX(now);
      if (px >= HEAD) { c.fillStyle = col('--accent'); c.fillRect(px - 1, 0, 2, H); c.beginPath(); c.moveTo(px - 6, 0); c.lineTo(px + 6, 0); c.lineTo(px, 8); c.fill(); }
      c.fillStyle = col('--panel2'); c.fillRect(0, 0, HEAD, RULER); c.fillStyle = col('--muted'); c.font = '11px Segoe UI'; c.fillText('Linhas', 12, RULER / 2);
    }
    at(x, y) {
      const rows = this.rows();
      if (y < RULER) return { zone: 'ruler' };
      const ri = Math.floor((y - RULER + this.sy) / ROWH), r = rows[ri];
      if (!r) return { zone: 'empty' };
      if (x < HEAD) return { zone: 'head', row: r };
      const t = this.xTime(x);
      let best = null;
      for (const i of r.items) {
        const x1 = this.timeX(i.start), x2 = Math.max(x1 + 3, this.timeX(i.end));
        if (x >= x1 - 4 && x <= x2 + 4) {
          let edge = null; if (Math.abs(x - x1) <= 5) edge = 'start'; else if (Math.abs(x - x2) <= 5) edge = 'end';
          best = { zone: 'inst', row: r, inst: i, edge, t };
          if (x >= x1 && x <= x2) break;
        }
      }
      return best || { zone: 'row', row: r, t };
    }
    down(e) {
      const hit = this.at(e.offsetX, e.offsetY);
      this.cv.setPointerCapture(e.pointerId);
      if (e.button !== 0) return;
      if (hit.zone === 'ruler' || hit.zone === 'row') { this.drag = { kind: 'seek' }; this.player.seek(Math.max(0, this.xTime(e.offsetX))); if (hit.zone === 'row') { S.select(null); this.multi.clear(); } return; }
      if (hit.zone === 'inst') {
        if (e.ctrlKey || e.shiftKey) { if (this.multi.has(hit.inst.id)) this.multi.delete(hit.inst.id); else this.multi.add(hit.inst.id); if (S.selectedId && !this.multi.size) this.multi.add(S.selectedId); this.dirty(); return; }
        this.multi.clear();
        S.select(hit.inst.id);
        this.drag = { kind: hit.edge || 'move', id: hit.inst.id, x0: e.offsetX, s0: hit.inst.start, e0: hit.inst.end, t0: hit.inst.t, moved: false };
        if (!hit.edge) this.player.seek(hit.inst.start);
      }
    }
    move(e) {
      const d = this.drag;
      if (!d) {
        const hit = this.at(e.offsetX, e.offsetY);
        this.cv.style.cursor = hit.zone === 'inst' ? (hit.edge ? 'ew-resize' : 'grab') : hit.zone === 'head' ? 'context-menu' : 'default';
        return;
      }
      if (d.kind === 'seek') { this.player.seek(Math.max(0, this.xTime(e.offsetX))); return; }
      const inst = S.instance(d.id); if (!inst) return;
      const dt = (e.offsetX - d.x0) / this.pps; if (Math.abs(e.offsetX - d.x0) > 2) d.moved = true;
      if (!d.moved) return;
      if (d.kind === 'start') { inst.start = Math.max(0, d.s0 + dt); this.player.seek(inst.start); }
      else if (d.kind === 'end') { inst.end = Math.max(0, d.e0 + dt); this.player.seek(inst.end); }
      else { inst.start = d.s0; inst.end = d.e0; inst.t = d.t0; M.moveInstance(inst, dt, this.player.duration()); }
      this.dirty();
    }
    up(e) {
      const d = this.drag; this.drag = null;
      if (!d || !d.moved || !d.id) return;
      const inst = S.instance(d.id); if (!inst) return;
      const ns = inst.start, ne = inst.end, nt = inst.t;
      inst.start = d.s0; inst.end = d.e0; inst.t = d.t0; // restaura para registrar o desfazer
      S.mutate(d.kind === 'move' ? 'Mover lance' : 'Ajustar lance', () => { inst.start = ns; inst.end = ne; inst.t = nt; M.normInstance(inst, this.player.duration()); });
    }
    dbl(e) {
      const hit = this.at(e.offsetX, e.offsetY);
      if (hit.zone === 'inst') this.player.playRange(hit.inst.start, hit.inst.end);
      else if (hit.zone === 'head') this.playRow(hit.row);
    }
    playRow(row) { Ozzy.workspace.playQueue(row.items.slice().sort((a, b) => a.start - b.start), row.code); }
    selection() { const ids = new Set(this.multi); if (S.selectedId) ids.add(S.selectedId); return S.project.instances.filter(i => ids.has(i.id)); }
    context(e) {
      const hit = this.at(e.offsetX, e.offsetY), p = S.project;
      if (hit.zone === 'inst') {
        if (!this.multi.has(hit.inst.id)) { this.multi.clear(); S.select(hit.inst.id); }
        const sel = this.selection();
        const many = sel.length > 1;
        UI.ctxMenu(e.clientX, e.clientY, [
          { label: 'Reproduzir', icon: 'play', onClick: () => many ? Ozzy.workspace.playQueue(sel, 'Seleção') : this.player.playRange(hit.inst.start, hit.inst.end) },
          { label: 'Enviar para playlist' + (many ? ' (' + sel.length + ')' : ''), icon: 'list', onClick: () => Ozzy.playlists.addClips(Ozzy.player.clipsFrom(sel)) },
          { label: 'Exportar vídeo' + (many ? ' (' + sel.length + ')' : ''), icon: 'film', onClick: () => Ozzy.exporter.exportClips(Ozzy.player.clipsFrom(sel), hit.inst.code) },
          { sep: 1 },
          { label: 'Duplicar', icon: 'copy', onClick: () => S.mutate('Duplicar', pr => sel.forEach(i => pr.instances.push(Object.assign(U.deepClone(i), { copyOf: i.copyOf || i.id, id: U.uid('in') })))) },
          { label: 'Copiar para outra linha…', icon: 'copy', onClick: () => this.copyTo(sel) },
          p.timelines.length > 1 ? { label: 'Copiar para outra timeline…', icon: 'copy', onClick: () => this.copyToTimeline(sel) } : null,
          { label: 'Mesclar os selecionados', icon: 'merge', onClick: () => this.mergeList(sel), },
          { sep: 1 },
          { label: 'Excluir' + (many ? ' (' + sel.length + ')' : ''), icon: 'trash', danger: true, key: 'Del', onClick: () => Ozzy.workspace.deleteInstances(sel.map(i => i.id)) }
        ].filter(Boolean));
      } else if (hit.zone === 'head' || hit.zone === 'row') {
        const r = hit.row;
        UI.ctxMenu(e.clientX, e.clientY, [
          { label: 'Reproduzir a linha', icon: 'play', onClick: () => this.playRow(r) },
          { label: 'Enviar linha para playlist', icon: 'list', onClick: () => Ozzy.playlists.addClips(Ozzy.player.clipsFrom(r.items.slice().sort((a, b) => a.start - b.start)), r.code) },
          { label: 'Selecionar todos da linha', icon: 'select', onClick: () => { this.multi = new Set(r.items.map(i => i.id)); this.dirty(); } },
          { sep: 1 },
          { label: 'Renomear linha', icon: 'edit', onClick: async () => { const n = await UI.promptBox('Renomear linha', 'Nome', r.code); if (n && n !== r.code) this.renameRow(r.code, n, r.color); } },
          { label: 'Mudar cor', icon: 'edit', onClick: () => this.pickColor(r) },
          { label: 'Duplicar linha', icon: 'copy', onClick: async () => { const n = await UI.promptBox('Duplicar linha', 'Nome da nova linha', r.code + ' (cópia)'); if (n) S.mutate('Duplicar linha', pr => { M.ensureRow(pr, n, r.color); r.items.forEach(i => pr.instances.push(Object.assign(U.deepClone(i), { copyOf: i.copyOf || i.id, id: U.uid('in'), code: n }))); }); } },
          { label: 'Mesclar lances sobrepostos', icon: 'merge', onClick: () => this.mergeList(r.items) },
          { label: 'Mover para cima', icon: 'upload', onClick: () => this.moveRow(r.code, -1) },
          { label: 'Mover para baixo', icon: 'download', onClick: () => this.moveRow(r.code, 1) },
          { sep: 1 },
          { label: 'Excluir a linha (' + r.items.length + ' lances)', icon: 'trash', danger: true, onClick: async () => { if (await UI.confirmBox('Excluir linha', 'Excluir os ' + r.items.length + ' lances de "' + r.code + '" nesta timeline?', 'Excluir', true)) Ozzy.workspace.deleteInstances(r.items.map(i => i.id)); } }
        ]);
      } else if (hit.zone === 'ruler') {
        const t = Math.max(0, this.xTime(e.offsetX));
        UI.ctxMenu(e.clientX, e.clientY, [{ label: 'Ir para ' + U.fmtTime(t), icon: 'clock', onClick: () => this.player.seek(t) }, { label: 'Iniciar período aqui…', icon: 'flag', onClick: () => Ozzy.workspace.periodsDialog(t) }]);
      }
    }
    /** renomeia a linha; se já existir outra com o nome novo, as duas viram uma só */
    renameRow(code, n, color) {
      S.mutate('Renomear linha', pr => {
        pr.instances.forEach(i => { if (i.code === code) { if (i.score == null && S.points(i, pr)) i.score = S.points(i, pr); i.code = n; } });
        const from = pr.rows.findIndex(x => x.code === code), to = pr.rows.findIndex(x => x.code === n);
        if (to >= 0) { if (from >= 0) pr.rows.splice(from, 1); } else if (from >= 0) pr.rows[from].code = n; else pr.rows.push({ code: n, color });
      });
    }
    async pickColor(r) {
      const c = await UI.modal({ title: 'Cor da linha', body: '<div class="row wrap">' + M.PALETTE.map(c => '<button class="btn icon" data-c="' + c + '" style="background:' + c + ';width:30px;height:30px"></button>').join('') + '</div><label class="f"><span>Outra cor</span><input type="color" value="' + r.color + '"></label>',
        onOpen: (b, close) => { $$('[data-c]', b).forEach(x => x.onclick = () => close(x.dataset.c)); }, buttons: [{ label: 'Usar cor escolhida', primary: true, onClick: b => $('input', b).value }] });
      if (c) S.mutate('Cor da linha', pr => { const row = pr.rows.find(x => x.code === r.code); if (row) row.color = c; else pr.rows.push({ code: r.code, color: c }); });
    }
    moveRow(code, dir) {
      S.mutate('Ordem das linhas', pr => {
        for (const r of this.rows()) M.ensureRow(pr, r.code, r.color);
        const visible = this.rows().map(r => r.code), i = visible.indexOf(code), j = i + dir; if (j < 0 || j >= visible.length) return;
        const a = pr.rows.findIndex(x => x.code === code), b = pr.rows.findIndex(x => x.code === visible[j]);
        const tmp = pr.rows[a]; pr.rows[a] = pr.rows[b]; pr.rows[b] = tmp;
      });
    }
    sortRows(by) {
      const rows = this.rows();
      const key = { name: r => r.code.toLowerCase(), count: r => -r.items.length, color: r => r.color, time: r => Math.min(...r.items.map(i => i.start), 1e9) }[by];
      rows.sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
      S.mutate('Ordenar linhas', pr => { const others = pr.rows.filter(r => !rows.find(x => x.code === r.code)); pr.rows = rows.map(r => ({ code: r.code, color: r.color })).concat(others); });
    }
    async copyTo(sel) {
      const n = await UI.promptBox('Copiar para outra linha', 'Nome da linha (existente ou nova)', '', 'Copiar'); if (!n) return;
      S.mutate('Copiar lances', pr => { M.ensureRow(pr, n); sel.forEach(i => pr.instances.push(Object.assign(U.deepClone(i), { copyOf: i.copyOf || i.id, id: U.uid('in'), code: n }))); });
    }
    async copyToTimeline(sel) {
      const p = S.project;
      const id = await UI.modal({ title: 'Copiar para timeline', body: '<select class="input">' + p.timelines.filter(t => t.id !== p.activeTimeline).map(t => '<option value="' + t.id + '">' + U.esc(t.name) + '</option>').join('') + '</select>', buttons: [{ label: 'Cancelar', value: null }, { label: 'Copiar', primary: true, onClick: b => $('select', b).value }] });
      if (id) S.mutate('Copiar para timeline', pr => sel.forEach(i => pr.instances.push(Object.assign(U.deepClone(i), { copyOf: i.copyOf || i.id, id: U.uid('in'), timeline: id }))));
    }
    mergeList(list) {
      const sorted = list.slice().sort((a, b) => a.start - b.start); if (sorted.length < 2) return;
      S.mutate('Mesclar lances', pr => {
        const byCode = U.groupBy(sorted, i => i.code);
        for (const arr of byCode.values()) {
          let cur = null;
          for (const i of arr) {
            const real = pr.instances.find(x => x.id === i.id);
            if (cur && real.start <= cur.end) {
              cur.end = Math.max(cur.end, real.end);
              for (const l of real.labels || []) if (!cur.labels.find(x => x.text === l.text && x.group === l.group)) cur.labels.push(l);
              if (real.note) cur.note = [cur.note, real.note].filter(Boolean).join(' / ');
              if (!cur.rate && real.rate) cur.rate = real.rate; if (real.fav) cur.fav = true;
              pr.instances = pr.instances.filter(x => x.id !== real.id);
            } else cur = real;
          }
        }
      });
      this.multi.clear();
    }
    async opsDialog() {
      const rows = this.rows(); if (!rows.length) return UI.toast('Codifique alguns lances primeiro');
      const opt = rows.map(r => '<option>' + U.esc(r.code) + '</option>').join('');
      const r = await UI.modal({ title: 'Criar linha por operação', body:
        '<p class="muted small" style="margin:0">Cria uma nova linha a partir dos lances de outras. Ex.: a interseção de "Pressão" e "Recuperação" mostra as recuperações que aconteceram durante a pressão.</p>' +
        '<div class="grid3" style="grid-template-columns:1fr 1fr 1fr"><label class="f"><span>Linha A</span><select class="input" name="a">' + opt + '</select></label>' +
        '<label class="f"><span>Operação</span><select class="input" name="op"><option value="and">Interseção (A e B ao mesmo tempo)</option><option value="or">União (A ou B)</option><option value="sub">A menos B</option><option value="touch">Lances de A que tocam B</option><option value="not">Inverso de A</option></select></label>' +
        '<label class="f"><span>Linha B</span><select class="input" name="b">' + opt + '</select></label></div><label class="f"><span>Nome da nova linha</span><input class="input" name="n" placeholder="Ex.: Recuperação na pressão"></label>',
        buttons: [{ label: 'Cancelar', value: null }, { label: 'Criar linha', primary: true, onClick: b => { const g = n => $('[name=' + n + ']', b).value; return { a: g('a'), b: g('b'), op: g('op'), n: g('n').trim() }; } }] });
      if (!r) return;
      const A = rows.find(x => x.code === r.a).items, Bi = rows.find(x => x.code === r.b).items;
      let out;
      if (r.op === 'and') out = O.setIntersect(A, Bi); else if (r.op === 'or') out = O.setUnion(A, Bi); else if (r.op === 'sub') out = O.setSubtract(A, Bi);
      else if (r.op === 'not') out = O.setInvert(A, this.player.duration() || Math.max(...A.map(i => i.end)));
      else out = O.overlapping(A, Bi).map(i => ({ start: i.start, end: i.end, src: i }));
      const name = r.n || ({ and: r.a + ' ∩ ' + r.b, or: r.a + ' ∪ ' + r.b, sub: r.a + ' − ' + r.b, not: 'Não ' + r.a, touch: r.a + ' com ' + r.b }[r.op]);
      if (!out.length) return UI.toast('A operação não gerou nenhum lance');
      S.mutate('Operação entre linhas', pr => {
        M.ensureRow(pr, name);
        out.forEach(iv => { const base = iv.src ? Object.assign(U.deepClone(iv.src), { copyOf: iv.src.copyOf || iv.src.id }) : {}; /* cópia: não conta outra vez no placar nem nas estatísticas */ pr.instances.push(M.normInstance(M.newInstance(Object.assign(base, { id: U.uid('in'), code: name, start: iv.start, end: iv.end, t: null, timeline: pr.activeTimeline })), 0)); });
      });
      UI.toast('Linha "' + name + '" criada com ' + out.length + ' lances');
    }
    tlMenu(e) {
      const p = S.project, cur = p.timelines.find(t => t.id === p.activeTimeline);
      UI.ctxMenu(e.clientX, e.clientY, [
        { label: 'Nova timeline', icon: 'plus', onClick: async () => { const n = await UI.promptBox('Nova timeline', 'Nome (ex.: Adversário, Bolas paradas)', ''); if (n) S.mutate('Nova timeline', pr => { const t = { id: U.uid('tl'), name: n }; pr.timelines.push(t); pr.activeTimeline = t.id; }); } },
        { label: 'Renomear "' + cur.name + '"', icon: 'edit', onClick: async () => { const n = await UI.promptBox('Renomear timeline', 'Nome', cur.name); if (n) S.mutate('Renomear timeline', pr => { pr.timelines.find(t => t.id === cur.id).name = n; }); } },
        { label: 'Excluir "' + cur.name + '"', icon: 'trash', danger: true, onClick: async () => {
          if (p.timelines.length < 2) return UI.toast('A partida precisa de pelo menos uma timeline');
          if (await UI.confirmBox('Excluir timeline', 'Excluir "' + cur.name + '" e os lances dela?', 'Excluir', true)) S.mutate('Excluir timeline', pr => { pr.instances = pr.instances.filter(i => i.timeline !== cur.id); pr.timelines = pr.timelines.filter(t => t.id !== cur.id); pr.activeTimeline = pr.timelines[0].id; });
        } }
      ]);
    }
  }
  Ozzy.Timeline = Timeline;
})();
