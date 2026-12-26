/* Quadro tático animado: jogadores e bola sobre o campo, quadros de animação, setas de passe e corrida */
(function () {
  const U = Ozzy.util, UI = Ozzy.ui, S = Ozzy.store, Fd = Ozzy.field, SP = Ozzy.sports;
  const { h, $, $$, I } = UI;
  const FW = 1050;
  let FH = 680;
  const FORMS = {
    '4-3-3': [[.05, .5], [.22, .15], [.2, .38], [.2, .62], [.22, .85], [.34, .5], [.38, .3], [.38, .7], [.46, .15], [.48, .5], [.46, .85]],
    '4-4-2': [[.05, .5], [.22, .15], [.2, .38], [.2, .62], [.22, .85], [.36, .15], [.34, .4], [.34, .6], [.36, .85], [.47, .38], [.47, .62]],
    '4-2-3-1': [[.05, .5], [.22, .15], [.2, .38], [.2, .62], [.22, .85], [.31, .4], [.31, .6], [.4, .18], [.4, .5], [.4, .82], [.48, .5]],
    '3-5-2': [[.05, .5], [.2, .27], [.19, .5], [.2, .73], [.33, .1], [.32, .38], [.3, .5], [.32, .62], [.33, .9], [.46, .4], [.46, .6]],
    '5-3-2': [[.05, .5], [.25, .1], [.2, .3], [.19, .5], [.2, .7], [.25, .9], [.34, .3], [.33, .5], [.34, .7], [.45, .4], [.45, .6]]
  };
  let root, cur = null, frame = 0, tool = 'move', anim = null, drag = null, arrowStart = null;

  /** formações do esporte do quadro: futebol usa as de cima; os outros vêm do perfil do esporte */
  function forms(sport) { return sport && sport !== 'futebol' ? SP.FORMATIONS[sport] || {} : FORMS; }
  const sportOf = b => SP.sportOf(b);
  function newBoard(name, sport) {
    sport = SP.SPORTS[sport] ? sport : 'futebol';
    const ts = S.lib.teams.filter(t => t.sport === sport && !t.archived);
    const b = { id: U.uid('bd'), sport, name: name || 'Novo quadro', home: ts[0] ? ts[0].id : '', away: ts[1] ? ts[1].id : '', tokens: [], frames: [{ pos: {}, arrows: [] }] };
    const fk = Object.keys(forms(sport));
    setForm(b, 'home', sport === 'futebol' ? '4-3-3' : fk[0]); setForm(b, 'away', sport === 'futebol' ? '4-4-2' : fk[sport === 'volei' ? 3 : 1] || fk[0]);
    b.tokens.push({ id: 'ball', side: 'ball', label: '' }); b.frames[0].pos.ball = [.5, .5];
    S.lib.boards.unshift(b); S.saveLib(); return b;
  }
  function setForm(b, side, f) {
    b.tokens = b.tokens.filter(t => t.side !== side);
    const pts = forms(sportOf(b))[f]; if (!pts) return;
    const fut = sportOf(b) === 'futebol';
    pts.forEach((p, i) => {
      const id = side + i; b.tokens.push({ id, side, label: p[2] || String(i + 1) });
      const q = fut ? [0.02 + p[0] * 0.88, p[1]] : [p[0], p[1]], pos = side === 'home' ? q : [1 - q[0], 1 - q[1]];
      for (const fr of b.frames) fr.pos[id] = pos.slice();
    });
  }
  function colors(side) {
    if (side === 'ball') return ['#FFFFFF', '#10161E'];
    const t = S.team(side === 'home' ? cur.home : cur.away);
    return t ? [t.color, t.color2 || U.textOn(t.color)] : side === 'home' ? ['#2FBF71', '#0B1410'] : ['#3B82F6', '#FFFFFF'];
  }
  function posAt(id, f) { const fr = cur.frames[Math.floor(f)], nx = cur.frames[Math.min(cur.frames.length - 1, Math.floor(f) + 1)]; const a = fr.pos[id] || [.5, .5], b = nx.pos[id] || a, k = f - Math.floor(f); const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]; }
  function draw(f) {
    if (!cur) return;
    f = f == null ? frame : f;
    const svg = $('.bsvg', root);
    const fr = cur.frames[Math.floor(f)];
    FH = Fd.dims(sportOf(cur), SP.rulesOf(cur)).H;
    let inner = '<defs><marker id="bah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#F2C230"/></marker><marker id="baw" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#fff"/></marker></defs>' + Fd.court(sportOf(cur), SP.rulesOf(cur));
    for (const a of fr.arrows || []) inner += '<line x1="' + a.x1 * FW + '" y1="' + a.y1 * FH + '" x2="' + a.x2 * FW + '" y2="' + a.y2 * FH + '" stroke="' + (a.type === 'pass' ? '#F2C230' : '#fff') + '" stroke-width="5" ' + (a.type === 'pass' ? 'stroke-dasharray="16 10"' : '') + ' marker-end="url(#' + (a.type === 'pass' ? 'bah' : 'baw') + ')"/>';
    for (const t of cur.tokens) {
      const [x, y] = posAt(t.id, f), [c, c2] = colors(t.side);
      if (t.side === 'ball') inner += '<g data-t="' + t.id + '" style="cursor:grab"><circle cx="' + x * FW + '" cy="' + y * FH + '" r="11" fill="#fff" stroke="#10161E" stroke-width="3"/></g>';
      else inner += '<g data-t="' + t.id + '" style="cursor:grab"><circle cx="' + x * FW + '" cy="' + y * FH + '" r="21" fill="' + c + '" stroke="#10161E" stroke-width="3"/><text x="' + x * FW + '" y="' + (y * FH + 8) + '" text-anchor="middle" font-family="Bahnschrift" font-weight="700" font-size="' + (t.label.length > 2 ? 14 : 22) + '" fill="' + c2 + '" pointer-events="none">' + U.esc(t.label) + '</text></g>';
    }
    svg.setAttribute('viewBox', '-12 -12 1074 ' + (FH + 24)); svg.dataset.h = FH;
    svg.innerHTML = inner;
  }
  function renderPanel() {
    const list = $('.blist', root); list.innerHTML = '';
    for (const b of S.lib.boards) { const it = h('<div class="listitem' + (b === cur ? ' on' : '') + '"><span style="flex:1">' + U.esc(b.name) + ' <span class="small muted">' + SP.get(sportOf(b)).name + '</span></span><span class="small muted">' + b.frames.length + ' q</span></div>'); it.onclick = () => { cur = b; frame = 0; renderAll(); }; list.appendChild(it); }
    const ed = $('.bedit', root);
    if (!cur) { ed.innerHTML = '<p class="muted small">Crie um quadro.</p>'; return; }
    const teamOpts = sel => S.lib.teams.filter(t => (!t.archived && t.sport === sportOf(cur)) || t.id === sel).map(t => '<option value="' + t.id + '"' + (t.id === sel ? ' selected' : '') + '>' + U.esc(t.name) + '</option>').join('');
    ed.innerHTML = '<label class="f"><span>Nome</span><input class="input" name="n" value="' + U.esc(cur.name) + '"></label>' +
      '<div class="grid2"><label class="f"><span>Equipe A</span><select class="input" name="h">' + teamOpts(cur.home) + '</select></label><label class="f"><span>Equipe B</span><select class="input" name="a">' + teamOpts(cur.away) + '</select></label></div>' +
      '<div class="grid2"><label class="f"><span>Formação A</span><select class="input" name="fh"><option value="">—</option>' + Object.keys(forms(sportOf(cur))).map(k => '<option>' + k + '</option>').join('') + '</select></label><label class="f"><span>Formação B</span><select class="input" name="fa"><option value="">—</option>' + Object.keys(forms(sportOf(cur))).map(k => '<option>' + k + '</option>').join('') + '</select></label></div>' +
      '<div><h3>Ferramenta</h3><div class="seg" style="margin-top:6px"><button data-tool="move">Mover</button><button data-tool="pass">Passe</button><button data-tool="run">Corrida</button></div><button class="btn sm ghost" data-clr style="margin-left:6px">Limpar setas</button></div>' +
      '<div><h3>Quadros da animação</h3><div class="frames" style="margin:6px 0"></div><div class="row wrap"><button class="btn sm" data-addf>' + I.plus + 'Quadro</button><button class="btn sm" data-delf>' + I.trash + '</button><button class="btn sm primary" data-play>' + I.play + 'Animar</button></div><p class="muted small">Cada quadro guarda a posição de todos. "Animar" move os jogadores de um quadro para o outro.</p></div>' +
      '<div class="row wrap"><button class="btn sm" data-png>' + I.download + 'Imagem PNG</button><button class="btn sm" data-vid>' + I.film + 'Vídeo da animação</button></div><button class="btn sm danger" data-del>' + I.trash + 'Excluir quadro</button>';
    const g = n => $('[name=' + n + ']', ed);
    g('n').onchange = e => { cur.name = e.target.value; S.saveLib(); renderPanel(); };
    g('h').onchange = e => { cur.home = e.target.value; S.saveLib(); draw(); }; g('a').onchange = e => { cur.away = e.target.value; S.saveLib(); draw(); };
    g('fh').onchange = e => { if (e.target.value) { setForm(cur, 'home', e.target.value); S.saveLib(); draw(); } };
    g('fa').onchange = e => { if (e.target.value) { setForm(cur, 'away', e.target.value); S.saveLib(); draw(); } };
    $$('[data-tool]', ed).forEach(b => { b.setAttribute('aria-pressed', b.dataset.tool === tool); b.onclick = () => { tool = b.dataset.tool; renderPanel(); }; });
    $('[data-clr]', ed).onclick = () => { cur.frames[frame].arrows = []; S.saveLib(); draw(); };
    const fr = $('.frames', ed);
    cur.frames.forEach((x, i) => { const b = h('<button class="' + (i === frame ? 'on' : '') + '">' + (i + 1) + '</button>'); b.onclick = () => { frame = i; renderPanel(); draw(); }; fr.appendChild(b); });
    $('[data-addf]', ed).onclick = () => { const c = U.deepClone(cur.frames[frame]); c.arrows = []; cur.frames.splice(frame + 1, 0, c); frame++; S.saveLib(); renderPanel(); draw(); };
    $('[data-delf]', ed).onclick = () => { if (cur.frames.length < 2) return; cur.frames.splice(frame, 1); frame = Math.max(0, frame - 1); S.saveLib(); renderPanel(); draw(); };
    $('[data-play]', ed).onclick = () => animate();
    $('[data-png]', ed).onclick = () => Ozzy.exporter.svgToPng($('.bsvg', root), U.slug(cur.name) + '-q' + (frame + 1) + '.png');
    $('[data-vid]', ed).onclick = () => UI.attempt('O vídeo do quadro não foi gerado', exportVideo);
    $('[data-del]', ed).onclick = async () => { if (await UI.confirmBox('Excluir quadro', 'Excluir "' + cur.name + '"?', 'Excluir', true)) { S.lib.boards = S.lib.boards.filter(b => b !== cur); cur = S.lib.boards[0] || null; frame = 0; S.saveLib(); renderAll(); } };
  }
  function animate(onFrame) {
    if (cur.frames.length < 2) return UI.toast('Adicione pelo menos dois quadros');
    cancelAnimationFrame(anim);
    const t0 = performance.now(), dur = (cur.frames.length - 1) * 1200;
    return new Promise(res => {
      const step = now => { const k = Math.min(1, (now - t0) / dur); draw(k * (cur.frames.length - 1) - (k === 1 ? 1e-6 : 0)); if (onFrame) onFrame(); if (k < 1) anim = requestAnimationFrame(step); else { draw(); res(); } };
      anim = requestAnimationFrame(step);
    });
  }
  async function exportVideo() {
    if (cur.frames.length < 2) return UI.toast('Adicione pelo menos dois quadros');
    const svg = $('.bsvg', root), c = document.createElement('canvas'); c.width = 1280; c.height = Math.round(1280 * (FH + 24) / 1074);
    const x = c.getContext('2d'), mime = Ozzy.exporter.pickMime().replace(/,mp4a[^"]*|,opus/, '');
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: MediaRecorder.isTypeSupported(mime) ? mime : 'video/webm' }); const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const paint = () => new Promise(r => { const im = new Image(); im.onload = () => { x.fillStyle = '#10161E'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); r(); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); });
    await paint(); rec.start();
    let busy = false; await animate(() => { if (!busy) { busy = true; paint().then(() => busy = false); } });
    await new Promise(r => setTimeout(r, 800)); rec.stop(); await new Promise(r => rec.onstop = r);
    await UI.saveFile(U.slug(cur.name) + (rec.mimeType.includes('mp4') ? '.mp4' : '.webm'), new Blob(chunks, { type: rec.mimeType }));
  }
  function bindSvg() {
    const svg = $('.bsvg', root);
    const pt = e => Fd.toField(svg, e);
    svg.addEventListener('pointerdown', e => {
      if (!cur) return;
      const p = pt(e);
      if (tool === 'move') { const g = e.target.closest('[data-t]'); if (g) { drag = g.dataset.t; svg.setPointerCapture(e.pointerId); } }
      else { arrowStart = p; svg.setPointerCapture(e.pointerId); }
    });
    svg.addEventListener('pointermove', e => {
      if (drag) { cur.frames[frame].pos[drag] = [pt(e).x, pt(e).y].map(v => Math.round(v * 1000) / 1000); draw(); }
    });
    svg.addEventListener('pointerup', e => {
      if (drag) { drag = null; S.saveLib(); }
      if (arrowStart) { const p = pt(e); if (Math.hypot(p.x - arrowStart.x, p.y - arrowStart.y) > .02) { (cur.frames[frame].arrows = cur.frames[frame].arrows || []).push({ x1: arrowStart.x, y1: arrowStart.y, x2: p.x, y2: p.y, type: tool }); S.saveLib(); draw(); } arrowStart = null; }
    });
  }
  function renderAll() { if (!cur) cur = S.lib.boards[0] || null; renderPanel(); draw(); }
  UI.registerView('quadro', {
    init(el) {
      root = el;
      el.innerHTML = '<div class="board-l"><div class="area"><svg class="bsvg fieldsvg" viewBox="-12 -12 1074 704" xmlns="http://www.w3.org/2000/svg"></svg></div><div class="panel"><div class="row"><h2 style="flex:1">Quadro tático</h2><button class="btn sm" data-new>' + I.plus + 'Novo</button></div><div class="blist"></div><div class="bedit" style="display:flex;flex-direction:column;gap:12px"></div></div></div>';
      $('[data-new]', el).onclick = async () => {
        const r = await UI.modal({ title: 'Novo quadro', body: '<label class="f"><span>Nome</span><input class="input" name="n" value="Jogada ensaiada"></label><label class="f"><span>Esporte</span><select class="input" name="s">' + Ozzy.home.sportOpts(S.project ? S.sport() : (cur ? sportOf(cur) : 'futebol')) + '</select></label>',
          buttons: [{ label: 'Cancelar', value: null }, { label: 'Criar', primary: true, onClick: b => ({ n: $('[name=n]', b).value.trim() || 'Novo quadro', s: $('[name=s]', b).value }) }] });
        if (r) { cur = newBoard(r.n, r.s); frame = 0; renderAll(); }
      };
      bindSvg();
    },
    show() { if (!S.lib.boards.length) newBoard('Exemplo — saída de bola'); if (S.project && (!cur || sportOf(cur) !== S.sport())) { const b = S.lib.boards.find(x => sportOf(x) === S.sport()); if (b) { cur = b; frame = 0; } } renderAll(); }
  });
})();
