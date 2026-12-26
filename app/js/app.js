/* Inicialização e comandos do menu do programa */
(async function () {
  const S = Ozzy.store, UI = Ozzy.ui, B = Ozzy.bridge;
  if (B.isDesktop) B.mediaBase = await B.mediaDir();
  try {
    await S.init(async err => !!(await UI.modal({ title: 'A biblioteca do programa está danificada', dismiss: false, body:
      '<p style="margin:0">O arquivo com equipes, painéis e playlists não pôde ser lido e não havia uma versão anterior para recuperar.</p>' +
      '<p class="small muted" style="margin:0">' + Ozzy.util.esc(err.message) + '</p>' +
      '<p style="margin:0">Se você recriar a biblioteca, as <b>partidas continuam salvas</b> (cada uma fica em um arquivo próprio) e serão reencontradas. Equipes, painéis e playlists voltam ao padrão. O arquivo danificado fica guardado na pasta de dados.</p>',
      buttons: [{ label: 'Fechar sem mudar nada', value: false }, { label: 'Recriar a biblioteca', primary: true, value: true }] })));
  } catch (e) {
    document.body.innerHTML = '<div style="padding:40px;max-width:640px;font:15px Segoe UI,sans-serif;color:#E6ECF1"><h2>Não foi possível abrir os dados do programa</h2><p>' + Ozzy.util.esc(e.message) + '</p><p>Nada foi apagado nem substituído. Os arquivos ficam em %APPDATA%\\OzzySportsAnalysis\\dados. Feche e abra o programa de novo, ou restaure uma cópia dessa pasta.</p></div>';
    return;
  }
  document.documentElement.dataset.theme = S.lib.settings.theme || 'dark';
  UI.buildRail();
  S.on('project', () => UI.updateRail());

  const need = fn => () => { if (!S.project) return UI.toast('Abra uma partida primeiro'); fn(); };
  const W = () => Ozzy.workspace;
  const commands = {
    'novo-projeto': () => Ozzy.home.newProject(),
    'abrir-projetos': () => UI.go('inicio'),
    'importar-projeto': () => Ozzy.home.importProject(),
    'exportar-projeto': need(() => Ozzy.home.exportProject(S.project.id)),
    'importar-xml': need(() => Ozzy.exporter.importXML()),
    'exportar-dados': need(() => Ozzy.exporter.dataDialog()),
    'exportar-playlist': () => UI.go('playlists'),
    'relatorio-pdf': need(() => Ozzy.reports.matchPDF()),
    'adicionar-video': need(() => { UI.go('analise'); W().addVideo(false); }),
    'captura-ao-vivo': need(() => { UI.go('analise'); Ozzy.live.start(); }),
    'salvar': need(async () => { S.commitTyping(); try { await S.saveProject(); UI.toast('Partida salva'); } catch (e) { /* já avisado por save-error */ } }),
    'desfazer': need(() => W().undo()), 'refazer': need(() => W().redo()),
    'desenhar': need(() => { UI.go('analise'); W().toggleDraw(); }),
    'tempos': need(() => { UI.go('analise'); W().periodsDialog(); }),
    'angulos': need(() => { UI.go('analise'); W().anglesDialog(); }),
    'deslocar': need(() => W().shiftDialog()),
    'substituicao': need(() => Ozzy.teams.addSub()),
    'quadro': () => UI.go('quadro'),
    'apresentacao': () => { UI.go('playlists'); Ozzy.playlists.present(); },
    'ajude': () => UI.donate(),
    'atalhos': () => Ozzy.settings.shortcuts(),
    'sobre': () => Ozzy.settings.about()
  };
  for (const v of ['inicio', 'analise', 'playlists', 'busca', 'matrix', 'estatisticas', 'campo', 'competicao', 'equipes', 'paineis', 'quadro', 'ajustes']) commands['ir-' + v] = () => UI.go(v);
  B.onMenu(cmd => { const f = commands[cmd]; if (f) f(); });
  Ozzy.commands = commands;

  if (S.recovered && S.recovered.length) UI.toast('Arquivos danificados foram recuperados da versão anterior: ' + S.recovered.join(', '), 'err');
  if (S.rebuilt) { const n = S.lib.projects.length; UI.toast('Biblioteca recriada: ' + n + (n === 1 ? ' partida reencontrada.' : ' partidas reencontradas.')); }
  S.on('save-error', e => UI.toast('Não foi possível salvar: ' + e.message + '. O programa vai tentar de novo sozinho.', 'err'));
  S.on('load-error', x => UI.toast('A partida "' + x.title + '" está danificada e ficou de fora. Em Partidas, no menu dela, use "Restaurar versão anterior".', 'err'));
  // rede de segurança: nenhum erro passa em silêncio
  window.addEventListener('unhandledrejection', e => { const r = e.reason || {}; if (!/AbortError|NotAllowedError/.test(r.name || '')) UI.toast('Algo não funcionou: ' + (r.message || r), 'err'); });

  // fechamento seguro: termina captura/cronômetros/gravações e espera tudo ser salvo antes de a janela fechar
  B.on('app-closing', async () => {
    B.send('close-ack'); // "estou respondendo": o programa espera o tempo que for preciso
    try {
      if (!(await S.canLeave('sair'))) { B.send('close-cancel'); return; }
      await S.flushAll();
    } catch (e) {
      if (!(await UI.confirmBox('Erro ao salvar', 'Não foi possível salvar as últimas alterações (' + e.message + '). Fechar mesmo assim?', 'Fechar sem salvar', true))) { B.send('close-cancel'); return; }
    }
    B.send('close-ok');
  });
  window.addEventListener('beforeunload', () => { S.flushAll().catch(() => { }); });
  // depois de escolher numa lista (velocidade, painel, timeline…), o foco sai dela: Espaço e setas voltam a controlar o vídeo
  document.addEventListener('change', e => { const t = e.target; if (t && t.tagName === 'SELECT' && !t.multiple && !t.closest('.modal-back')) t.blur(); }, true);

  // arrastar arquivos para a janela: vídeos entram na partida aberta; nada troca a página
  // só arquivos vindos de fora: o arrastar interno (reordenar a playlist) continua como "mover"
  const fromOutside = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  document.addEventListener('dragover', e => { if (!fromOutside(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = S.project ? 'copy' : 'none'; });
  document.addEventListener('drop', async e => {
    if (!fromOutside(e)) return; // reordenar playlist e outros arrastes internos
    e.preventDefault();
    const files = [...(e.dataTransfer.files || [])];
    if (!files.length) return;
    if (!S.project) return UI.toast('Abra uma partida e solte o vídeo de novo para adicioná-lo');
    const known = files.filter(f => Ozzy.videos.RE.test(f.name));
    if (!known.length) return UI.toast('Solte arquivos de vídeo: ' + Ozzy.videos.FORMATS + '.');
    if (S.project.videos.length >= 4 && await B.exists(S.project.videos[0].path)) return UI.toast('A partida já tem 4 ângulos. Remova um em Vídeos para trocar.');
    const pid = S.project.id, vids = await Ozzy.videos.prepare(known.slice(0, 4).map(f => ({ path: B.pathForFile(f), name: f.name })).filter(x => x.path));
    if (!vids.length || !S.project || S.project.id !== pid) return;
    // vídeo principal sumiu (projeto vindo de outro PC, arquivo movido): o primeiro vídeo solto passa a ser o principal
    if (S.project.videos.length && !(await B.exists(S.project.videos[0].path))) {
      S.mutate('Trocar vídeo principal', p => { p.videos[0].path = vids[0].path; }); vids.shift(); UI.toast('Vídeo principal substituído');
      if (!vids.length) { UI.go('analise').then(() => Ozzy.workspace.loadProject()); return; }
    }
    const room = 4 - S.project.videos.length;
    if (room <= 0) return UI.toast('A partida já tem 4 ângulos. Remova um em Vídeos para trocar.');
    S.mutate('Vídeo arrastado', p => { for (const f of vids.slice(0, room)) p.videos.push({ id: Ozzy.util.uid('v'), path: f.path, name: p.videos.length ? f.name.replace(/\.[^.]+$/, '') : 'Principal', offset: 0, fps: 0, fpsAuto: 0 }); p.noVideo = false; });
    UI.toast(vids.length > 1 ? 'Vídeos adicionados como ângulos. Ajuste a sincronização em Vídeos.' : 'Vídeo adicionado à partida');
    UI.go('analise').then(() => Ozzy.workspace.loadProject());
  });
  await UI.go('inicio');
})();
