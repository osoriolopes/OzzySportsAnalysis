/* Estrutura da janela: navegação, modais, menus de contexto, avisos, ícones e doação */
(function () {
  const U = Ozzy.util;
  const P = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + d + '</svg>';
  const I = {
    home: P('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    analysis: P('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M10 8l4 2-4 2z" fill="currentColor"/><path d="M3 20h18"/><path d="M7 18v4M12 18v4M17 18v4"/>'),
    team: P('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.9.3 5.5 2.6 5.5 5.8"/>'),
    dashboard: P('<rect x="3" y="3" width="7" height="5" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="3" y="11" width="7" height="5" rx="1"/><rect x="14" y="11" width="7" height="5" rx="1"/><path d="M3 20h18"/>'),
    search: P('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    matrix: P('<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>'),
    chart: P('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),
    field: P('<rect x="2.5" y="5" width="19" height="14" rx="1"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/><path d="M2.5 9h3v6h-3M21.5 9h-3v6h3"/>'),
    list: P('<path d="M9 6h12M9 12h12M9 18h12"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" stroke-width="3"/>'),
    board: P('<rect x="3" y="4" width="18" height="14" rx="1.5"/><circle cx="8" cy="9" r="1.4"/><circle cx="15" cy="13" r="1.4"/><path d="M9.5 10l4 2"/><path d="M8 21h8M12 18v3"/>'),
    settings: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    heart: P('<path d="M12 20s-7-4.4-9.2-9A4.8 4.8 0 0 1 12 6.5 4.8 4.8 0 0 1 21.2 11C19 15.6 12 20 12 20z"/>'),
    plus: P('<path d="M12 5v14M5 12h14"/>'), close: P('<path d="M6 6l12 12M18 6L6 18"/>'),
    trash: P('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    copy: P('<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    edit: P('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    download: P('<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>'), upload: P('<path d="M12 16V5M7 10l5-5 5 5M4 20h16"/>'),
    undo: P('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'), redo: P('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
    play: P('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'), pause: P('<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" fill="currentColor" stroke="none"/>'),
    prev: P('<path d="M6 5v14M19 5l-10 7 10 7z"/>'), next: P('<path d="M18 5v14M5 5l10 7-10 7z"/>'),
    stepb: P('<path d="M15 6l-6 6 6 6"/>'), stepf: P('<path d="M9 6l6 6-6 6"/>'),
    back: P('<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/>'), fwd: P('<path d="M13 17l5-5-5-5M6 17l5-5-5-5"/>'),
    film: P('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 4v16M17 4v16M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4"/>'),
    camera: P('<path d="M3 8h3l2-3h8l2 3h3v12H3z"/><circle cx="12" cy="13" r="3.5"/>'),
    mic: P('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    rec: P('<circle cx="12" cy="12" r="6" fill="currentColor"/>'),
    select: P('<path d="M5 3l14 8-6 1.5L10 19z"/>'),
    arrow: P('<path d="M4 20L19 5M11 5h8v8"/>'), curve: P('<path d="M4 19c2-9 8-13 15-13"/><path d="M14 3.5l5 2.5-2.5 5"/>'),
    line: P('<path d="M4 20L20 4"/>'), dashed: P('<path d="M4 20l3-3M10 14l3-3M16 8l4-4"/>'),
    circle: P('<ellipse cx="12" cy="14" rx="8" ry="4"/>'), rect: P('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
    tee: P('<path d="M4 20L16 8M12 4l8 8"/>'), free: P('<path d="M3 17c3-6 5 2 8-3s4-8 7-6 2 7 3 8"/>'),
    text: P('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'), spot: P('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'),
    link: P('<circle cx="5" cy="17" r="2"/><circle cx="12" cy="7" r="2"/><circle cx="19" cy="16" r="2"/><path d="M6.2 15.4l4.6-6.8M13.3 8.6l4.5 5.8"/>'),
    area: P('<path d="M4 7l7-3 9 5-3 10-11-2z" fill="currentColor" fill-opacity=".25"/>'),
    angle: P('<path d="M4 19h16M4 19L15 6"/><path d="M10 19a6 6 0 0 0-2-4.5"/>'), ruler: P('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),
    zoom: P('<circle cx="10" cy="10" r="6"/><path d="M20 20l-5.5-5.5M10 7v6M7 10h6"/>'), image: P('<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5L5 20"/>'),
    tag: P('<circle cx="12" cy="7" r="3.5"/><path d="M12 10.5V14"/><rect x="6" y="14" width="12" height="6" rx="1.5"/>'),
    eraser: P('<path d="M16 3l5 5-11 11H5l-2-2z"/><path d="M9 8l7 7M5 19h16"/>'),
    more: P('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
    folder: P('<path d="M3 6h6l2 2h10v11H3z"/>'), pdf: P('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17h4"/>'),
    up: P('<path d="M7 11l4-8a2.5 2.5 0 0 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7z"/><path d="M3 11h4v9H3z"/>'), down: P('<path d="M17 13l-4 8a2.5 2.5 0 0 1-2.5-2.5V15H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 4H17z"/><path d="M17 4h4v9h-4z"/>'),
    star: P('<path d="M12 3.5l2.6 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/>'),
    clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>'), layout: P('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16M3 12h18"/>'),
    detach: P('<rect x="3" y="7" width="13" height="13" rx="1"/><path d="M10 3h11v11M21 3l-8 8"/>'), full: P('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    merge: P('<path d="M6 4v5a6 6 0 0 0 6 6h0a6 6 0 0 1 6 6M18 4v5"/>'), flag: P('<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>'),
    live: P('<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>'),
    eye: P('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), radar: P('<path d="M12 3l8.5 6.2-3.2 10H6.7L3.5 9.2z"/><path d="M12 8l4 3-1.5 5h-5L8 11z" fill="currentColor" fill-opacity=".3"/>'),
    save: P('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'), sync: P('<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>'),
    scissors: P('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6L20 18M8.6 16.4L20 6"/>'),
    keyboard: P('<rect x="2" y="6" width="20" height="12" rx="1.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>')
  };

  /* ---------- helpers de DOM ---------- */
  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return [...(root || document).querySelectorAll(sel)]; }

  let toastBox = null;
  /** em tela cheia só aparece o que está dentro do elemento em tela cheia */
  const host = () => document.fullscreenElement || document.body;
  function toast(msg, kind) {
    const el = h('<div class="toast ' + (kind || '') + '">' + U.esc(msg) + '</div>');
    toastBox = toastBox || $('#toasts'); if (toastBox.parentNode !== host()) host().appendChild(toastBox);
    toastBox.appendChild(el); setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3200);
  }

  /** roda uma ação que pode falhar (gravar arquivo, gerar PDF): se falhar, diz o motivo em vez de não fazer nada */
  async function attempt(what, fn) { try { return await fn(); } catch (e) { console.warn(e); toast(what + ': ' + ((e && e.message) || e), 'err'); return null; } }
  const saveFile = (name, data) => attempt('Não foi possível salvar o arquivo', () => { if (data == null) throw new Error('a imagem não pôde ser gerada'); return Ozzy.bridge.saveFile(name, data); });
  const printPDF = (html, name) => attempt('Não foi possível gerar o PDF', () => Ozzy.bridge.printPDF(html, name));

  const STACK = []; // janelas abertas, a última é a de cima
  /** modal: {title, body (html|Element), size:'wide'|'xl', buttons:[{label, primary, danger, value, onClick}], onClose} -> Promise(valor) */
  function modal(o) {
    return new Promise(resolve => {
      const back = h('<div class="modal-back"><div class="modal ' + (o.size || '') + '" role="dialog" aria-modal="true"><header><h2>' + U.esc(o.title || '') + '</h2><button class="btn ghost icon" data-x aria-label="Fechar">' + I.close + '</button></header><div class="body"></div>' + (o.buttons && o.buttons.length ? '<footer></footer>' : '') + '</div></div>');
      const body = $('.body', back);
      if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
      let done = false;
      const close = v => { if (done) return; done = true; back.remove(); document.removeEventListener('keydown', onKey, true); const k = STACK.indexOf(back); if (k >= 0) STACK.splice(k, 1); if (o.onClose) o.onClose(v); resolve(v); };
      const onKey = e => {
        if (STACK[STACK.length - 1] !== back) return; // só a janela de cima responde
        if (e.key === 'Escape') { e.stopImmediatePropagation(); close(null); }
        else if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA' && o.enter !== false) { const pb = $('footer .primary', back); if (pb) { e.preventDefault(); e.stopImmediatePropagation(); pb.click(); } }
        // as demais teclas seguem: os atalhos das telas já se desligam com uma janela aberta, e o visualizador de lances usa o Espaço
      };
      STACK.push(back);
      document.addEventListener('keydown', onKey, true);
      $('[data-x]', back).onclick = () => close(null);
      back.addEventListener('mousedown', e => { if (e.target === back && o.dismiss !== false) close(null); });
      for (const b of o.buttons || []) {
        const el = h('<button class="btn ' + (b.primary ? 'primary' : '') + (b.danger ? ' danger' : '') + '">' + U.esc(b.label) + '</button>');
        el.onclick = async () => {
          if (b.onClick) { const r = await b.onClick(body, close); if (r === false) return; if (r !== undefined) return close(r); }
          close(b.value !== undefined ? b.value : true);
        };
        $('footer', back).appendChild(el);
      }
      host().appendChild(back);
      const first = $('input,select,textarea', body); if (first && o.focus !== false) setTimeout(() => first.focus(), 30);
      if (o.onOpen) o.onOpen(body, close);
    });
  }
  async function confirmBox(title, text, okLabel, danger) {
    return modal({ title, body: '<p style="margin:0">' + U.esc(text) + '</p>', buttons: [{ label: 'Cancelar', value: false }, { label: okLabel || 'Confirmar', primary: !danger, danger, value: true }] });
  }
  async function promptBox(title, label, value, okLabel) {
    return modal({ title, body: '<label class="f"><span>' + U.esc(label) + '</span><input class="input" value="' + U.esc(value || '') + '"></label>',
      buttons: [{ label: 'Cancelar', value: null }, { label: okLabel || 'Salvar', primary: true, onClick: b => $('input', b).value.trim() || false }] });
  }

  /** menu de contexto: items [{label, icon, onClick, danger, key, sep}] */
  function ctxMenu(x, y, items) {
    $$('.ctx').forEach(e => e.remove());
    const el = h('<div class="ctx" role="menu"></div>');
    for (const it of items) {
      if (!it) continue;
      if (it.sep) { el.appendChild(h('<hr>')); continue; }
      const b = h('<button role="menuitem" class="' + (it.danger ? 'danger' : '') + '">' + (it.icon ? '<span style="width:16px;display:inline-flex">' + I[it.icon] + '</span>' : '<span style="width:16px"></span>') + '<span>' + U.esc(it.label) + '</span>' + (it.key ? '<span class="k">' + U.esc(it.key) + '</span>' : '') + '</button>');
      $$('svg', b).forEach(s => { s.style.width = '16px'; s.style.height = '16px'; });
      b.onclick = () => { el.remove(); it.onClick && it.onClick(); };
      el.appendChild(b);
    }
    host().appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = Math.min(x, innerWidth - r.width - 6) + 'px';
    el.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
    setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!el.contains(e.target)) { el.remove(); document.removeEventListener('mousedown', off); } }), 0);
  }

  /* ---------- doação ---------- */
  const PIX = '00020126580014BR.GOV.BCB.PIX01362c20f9f8-d517-4cb0-952f-a544ff2750435204000053039865802BR5924Osorio Lopes Feijo Filho6009SAO PAULO62140510L6iN9201SS6304C25B';
  function donate() {
    modal({ title: 'Ajude nosso trabalho', size: 'wide', body:
      '<div class="donate"><img src="assets/pix-qr.png" alt="QR code do Pix para doação"><div>' +
      '<p>O OzzySportsAnalysis é gratuito. Se ele ajuda nas suas análises, uma contribuição pelo Pix mantém o desenvolvimento de novas funções.</p>' +
      '<p class="muted">Abra o app do seu banco, escolha Pix › Ler QR code e aponte para a imagem. Ou copie o código abaixo e use Pix copia e cola.</p>' +
      '<div class="pixcode">' + PIX + '</div><div class="row" style="margin-top:10px"><button class="btn primary" data-copy>' + I.copy + 'Copiar código Pix</button></div></div></div>',
      onOpen: b => { $('[data-copy]', b).onclick = () => { navigator.clipboard.writeText(PIX).then(() => toast('Código Pix copiado')); }; } });
  }

  /* ---------- navegação ---------- */
  const NAV = [
    ['inicio', 'Partidas', 'home'], ['analise', 'Análise', 'analysis'], ['playlists', 'Playlists', 'list'], null,
    ['busca', 'Busca', 'search'], ['matrix', 'Matrix', 'matrix'], ['estatisticas', 'Números', 'chart'], ['campo', 'Campo', 'field'], ['competicao', 'Competição', 'matrix'], null,
    ['equipes', 'Equipes', 'team'], ['paineis', 'Painéis', 'dashboard'], ['quadro', 'Quadro tático', 'board'], ['ajustes', 'Ajustes', 'settings']
  ];
  const NEEDS_PROJECT = { analise: 1, matrix: 1, estatisticas: 1, campo: 1 };
  const views = {};
  let current = null;
  function registerView(name, v) { views[name] = v; }
  function buildRail() {
    const rail = $('#rail');
    rail.innerHTML = '<div class="brand"><img src="assets/logo.svg" alt=""><b>Ozzy<br>Sports Analysis</b></div><nav class="nav"></nav>' +
      '<button class="donate-card" title="Ajude nosso trabalho"><span>Ajude nosso trabalho</span><img src="assets/pix-qr.png" alt="QR code Pix"></button>';
    const nav = $('.nav', rail);
    for (const n of NAV) {
      if (!n) { nav.appendChild(h('<hr>')); continue; }
      const b = h('<button data-view="' + n[0] + '">' + I[n[2]] + '<span>' + n[1] + '</span></button>');
      b.onclick = () => go(n[0]);
      nav.appendChild(b);
    }
    $('.donate-card', rail).onclick = donate;
    updateRail();
  }
  function updateRail() {
    const has = !!Ozzy.store.project;
    $$('#rail .nav button').forEach(b => { b.disabled = !!NEEDS_PROJECT[b.dataset.view] && !has; b.title = b.disabled ? 'Abra uma partida primeiro' : ''; });
    const fb = $('#rail .nav button[data-view=campo] span'); if (fb) fb.textContent = has ? Ozzy.store.profile().fieldName : 'Campo';
  }
  async function go(name, arg) {
    if (NEEDS_PROJECT[name] && !Ozzy.store.project) { toast('Abra uma partida primeiro'); name = 'inicio'; }
    const v = views[name]; if (!v) return;
    if (current && current !== name && views[current].hide) views[current].hide();
    $$('.view').forEach(e => e.classList.toggle('active', e.id === 'v-' + name));
    $$('#rail .nav button').forEach(b => b.setAttribute('aria-current', b.dataset.view === name ? 'page' : 'false'));
    current = name;
    if (!v._inited && v.init) { v.init($('#v-' + name)); v._inited = true; }
    if (v.show) await v.show(arg);
  }

  /* avaliação do lance: os mesmos três botões na aba Lance, na lista e na Busca */
  const RATES = [['bom', 'up', 'Bom'], ['ruim', 'down', 'Ruim'], ['fav', 'star', 'Favorito']];
  /** on(chave) diz se está ligado; attr: data-rate (avalia) ou data-frate (filtra) */
  const rateButtons = (on, attr) => RATES.map(([k, ic, t]) => '<button class="btn ghost icon sm rt-' + k + '" data-' + (attr || 'rate') + '="' + k + '" title="' + (attr ? 'Mostrar só: ' + t.toLowerCase() : t) + '" aria-label="' + (attr ? 'Mostrar só: ' + t.toLowerCase() : t) + '" aria-pressed="' + !!on(k) + '">' + I[ic] + '</button>').join('');
  const rateMarks = i => RATES.filter(([k]) => k === 'fav' ? i.fav : i.rate === k).map(([k, ic, t]) => '<span class="rtm rt-' + k + '" title="' + t + '">' + I[ic] + '</span>').join('');

  Ozzy.ui = { I, h, $, $$, rateButtons, rateMarks, toast, attempt, saveFile, printPDF, modal, confirmBox, promptBox, ctxMenu, donate, registerView, go, buildRail, updateRail, current: () => current, views, PIX };
})();
