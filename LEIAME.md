# OzzySportsAnalysis

Programa de análise de vídeo de futebol, futsal, basquete e vôlei para Windows 10/11 (64 bits). Reúne as funções do Hudl Sportscode e do LongoMatch e acrescenta algumas que faltam neles. Funciona sem internet e guarda tudo neste computador.

## Instalar

Baixe o `OzzySportsAnalysis-Setup-1.4.0.exe` em [Releases](https://github.com/osoriolopes/OzzySportsAnalysis/releases) e abra. A instalação é por usuário (não pede administrador) e cria atalhos na Área de Trabalho e no Menu Iniciar. O programa aparece em **Configurações › Aplicativos** e pode ser desinstalado de lá.

O instalador não é assinado digitalmente. Por isso, o Windows SmartScreen pode avisar "O Windows protegeu o computador": clique em **Mais informações › Executar assim mesmo**.

- Programa: `%LOCALAPPDATA%\Programs\OzzySportsAnalysis`
- Partidas, equipes, painéis e playlists: `%APPDATA%\OzzySportsAnalysis\dados` (com cópias de segurança automáticas em `backups`)
- Capturas ao vivo: `Vídeos\OzzySportsAnalysis`

Para atualizar, basta instalar a versão nova por cima: suas partidas e configurações são mantidas.

## Novidades da 1.4.0 — avaliação de lances e desenho atrás do jogador

- **Avaliar lances:** 👍, 👎 e ★ na aba Lance e na Lista. 👍 e 👎 se excluem; ★ é independente. Dá para filtrar por eles na Lista e na Busca, e eles saem na planilha em duas colunas novas, no fim.
- **Vários lances de uma vez:** na Lista, marque as caixas (Shift marca o intervalo) para tocar, avaliar, exportar ou enviar à playlist.
- **Nota no vídeo:** a nota do lance pode aparecer no vídeo exportado (**Mostrar a nota de cada lance**) e na apresentação (botão **Nota**). No vídeo cabem 4 linhas; o resto é cortado com reticências.
- **Exportar em pastas:** em **Arquivos**, escolha **Um arquivo por clipe, em pastas por tipo de lance**. Cada código vira uma pasta.
- **Desenho atrás do jogador:** na barra de desenho, marque **Atrás do jogador** e o desenho passa por baixo de quem está em cima dele. Vale na tela, no 2º monitor, na imagem salva e na exportação. As medidas continuam por cima.

Limites do desenho atrás do jogador:

- O programa separa o jogador pela cor. Se a camisa, o calção ou a meia tiver a cor do piso, essa parte fica coberta pelo desenho.
- Meia branca encostada numa linha branca pode ficar coberta.
- Fora do piso (arquibancada, placas de publicidade), o desenho pode sumir.
- Texto, lupa, spotlight e identificação do jogador ficam sempre na frente.

## Novidades da 1.3.0 — tracking

Os desenhos agora acompanham o jogo. Na Análise, clique em **Desenhar** e escolha em **Movimento**:

- **Seguir jogador (automático):** desenhe em cima do jogador e o programa o segue. Em ligações, setas, linhas, áreas e ângulos, cada ponto segue o seu jogador; um ponto marcado no gramado fica no gramado.
- **Seguir jogador (à mão):** avance o vídeo e arraste o desenho até o jogador em alguns momentos; o programa completa o caminho entre eles.
- **Preso ao gramado:** o desenho fica no mesmo lugar do campo enquanto a câmera gira ou dá zoom.

Para corrigir, pare no quadro errado, arraste o desenho até o jogador e clique em **Seguir daqui**. Se o programa perder o jogador, o desenho some naquele ponto e o botão **Perdido em…** leva até lá. Se o jogador passar junto de alguém parecido, o botão **Conferir cruzamento em…** mostra onde olhar.

**Calibrar campo:** pare num quadro com as linhas do campo visíveis, clique em pelo menos 4 pontos no desenho do campo e nos mesmos pontos do vídeo, e confira se as linhas amarelas caem sobre as do vídeo. Com **Medidas** marcado, aparecem a distância em metros, a área em m² e a velocidade em km/h. Vale para futebol, futsal, basquete e vôlei.

Limites:

- Cada desenho segue por até 30 s e para quando a câmera corta para outra imagem.
- Com muitos jogadores juntos e de mesma camisa, o desenho pode trocar de jogador, às vezes sem aviso. Confira antes de apresentar.
- A velocidade é aproximada: depende da calibração e da qualidade da imagem.
- MP4 (H.264) é analisado mais rápido que o tempo do vídeo. Outros formatos levam alguns segundos por segundo de desenho.

Também mudou:

- Setas, linhas, ligações, áreas e ângulos selecionados mostram alças: arraste um ponto só.
- Com o vídeo em tamanho pequeno, a barra de desenho usa duas colunas e não cobre mais os botões de reprodução.
- O 2º monitor passa a mostrar os desenhos que já estavam na tela quando a janela é aberta.

## Novidades da 1.2.0

- **Exportação rápida:** vídeos MP4 (H.264) são exportados sem esperar o tempo do vídeo passar. Se o arquivo ou o computador não servir para o modo rápido, o programa usa sozinho o modo em tempo real.
- **AVI e MKV:** são abertos direto. O AVI (e o MKV que não toca) é convertido para MP4 com o conversor do próprio Windows, e o MP4 fica em `Vídeos\OzzySportsAnalysis\Convertidos`. O arquivo original não é alterado.
- **Captura ao vivo:** confere o espaço em disco antes e durante a gravação e avisa na hora se a gravação falhar.
- **PC acordado:** o computador não dorme durante captura, exportação e conversão.
- **Desfazer mais leve:** guarda só o que mudou, em vez de uma cópia da partida a cada passo.
- **Salvar:** se uma gravação falhar, o programa avisa e tenta de novo.
- **Correções** em placar com prorrogação e pênaltis, minutos jogados, lado de ataque, faltas, finalizações copiadas, exportações, desenhos e quadro tático.

## Novidades da 1.1.1 (correções)

- **Teclado:**
  - F5 volta a abrir Números.
  - Com uma janela sobre outra, Enter e Esc agem só na de cima.
  - O Espaço funciona no visualizador de lances.
  - Depois de escolher numa lista (velocidade, painel, timeline), Espaço e setas voltam a controlar o vídeo.
- **Partida sem vídeo:** cada partida tem o seu cronômetro, que continua de onde parou. Clique no tempo para ajustar.
- **Placar:**
  - Gol contra continua valendo para quem foi beneficiado (com o label "Gol contra").
  - O lance guarda que é de placar: renomear o botão ou a linha não muda o placar.
- **Finalizações:**
  - xG só em finalizações.
  - Pênalti marcado e a cobrança, codificados separados, contam um chute.
- **Dados:**
  - "Restaurar cópia" vale também para a partida aberta.
  - Uma cópia da biblioteca por dia (guarda 10).
  - Cópias de partidas excluídas são apagadas.
  - A biblioteca só é regravada quando muda.
  - As gravações não travam mais o programa.
- **Captura ao vivo:**
  - Numa partida que já tem vídeo, a captura vai para uma partida nova.
  - Os blocos são gravados sempre em ordem.
- **Exportação:** notas com caracteres de controle (colados do Word) não quebram mais o Excel e o XML. O XML guarda o momento exato do lance.
- **Comparar jogadores:**
  - Sem cópias e só a timeline principal.
  - Minutos sem acréscimos (entrar aos 45+2 = 45 min).
  - Partidas sem escalação ficam fora da média por minutos.
  - Quem jogou pouco não define a escala.
- **Rede de passes:** só passes contam, uma equipe por vez.
- **Outros:**
  - Pausar durante um "congelar" segura a imagem.
  - Soltar um arquivo sobre a playlist não muda a ordem.
  - Os saltos da barra seguem os Ajustes.
  - O desinstalador pede para fechar o programa.
  - Segurança reforçada: sandbox, CSP mais restrita, ids importados limpos.

## Novidades da 1.1.0 — futsal, basquete e vôlei

Partidas, equipes e painéis antigos continuam como futebol, sem mudar nada.

- **Esporte da partida:** escolhido em Nova partida. O painel pronto, a quadra, os períodos, o placar, os números, o quadro tático e o PDF seguem o esporte. Equipes e painéis também têm esporte.
- **Futsal:**
  - 2×20 e quadra de 40×20 m.
  - Faltas acumuladas por tempo no placar, com aviso na 5ª e tiro livre sem barreira da 6ª em diante.
  - Goleiro-linha: tempo e gols marcados e sofridos.
  - xG com o gol de 3 m (pênalti 0,79; tiro livre de 10 m 0,35).
  - Médias por 40 minutos.
- **Basquete:**
  - Regra FIBA (4×10, 5 faltas, 3 pontos a 6,75 m), NBA (4×12, 6 faltas, 7,24 m) ou personalizada.
  - Placar por cestas de 1, 2 e 3.
  - Mapa de arremessos por zona, com lance livre à parte.
  - Box score com rebotes, assistências (Shift + clique no assistente), tocos, roubos, erros, faltas (excluído no limite) e +/-.
  - Bônus de faltas de equipe por quarto.
- **Vôlei:**
  - Placar por pontos e sets (25 e tie-break de 15).
  - Fundamentos avaliados com # + ! - / =.
  - Rodízios: formação P1–P6 e 1º saque de cada set.
  - Side-out e break-point, por rodízio.
  - Direções de saque e ataque pelas zonas 1–6.
  - Distribuição do levantador por zona, atacante e qualidade da recepção.
- **Competição:** nova tela com ranking de equipes e de atletas, comparação de 2 a 4 equipes e relatório PDF do campeonato.

## Novidades da 1.0.3

- **Playlists:**
  - Arrastar para reordenar voltou a funcionar.
  - Avisa quando o lance de um clipe foi excluído.
- **Finalizações:** rebotes contam como finalizações separadas. Só o Gol (ou o Pênalti convertido) se junta ao chute que o originou.
- **Campo:** com as duas equipes no mapa, o mandante ataca para a direita e o visitante para a esquerda. Lances sem equipe ficam como no vídeo.
- **Cópia da biblioteca:**
  - Leva junto as narrações e imagens das playlists.
  - Arquivos de mídia sem uso são limpos (só os parados há mais de 2 dias).
- **Fechar:** um segundo clique no X durante o fechamento oferece "Forçar o fechamento".
- **Comparação por 90 minutos:**
  - Cabeçalho certo.
  - Aviso de poucos minutos e de partidas sem escalação.
  - A expulsão encerra os minutos.
- **Equipes:**
  - "Arquivar equipe" no lugar de excluir: os nomes continuam nas partidas antigas.
  - "Subir" ignora os jogadores escondidos.
- **Desenhos:**
  - Duração 0 acompanha se o fim do lance for ajustado.
  - O 2º monitor redesenha a cada quadro e só recebe os desenhos quando mudam.
- **Importar XML:** pergunta se os gols devem ser somados ao placar (por padrão, não somam).
- **Arrastar vídeo:** se o vídeo principal da partida sumiu, o vídeo solto passa a ser o principal.

## Novidades da 1.0.2

- **Fechar e atualizar com segurança:**
  - Cancelar ao fechar funciona.
  - O programa só fecha à força se travar.
  - Ctrl+R, F5 e arrastar arquivos não trocam mais a tela.
  - O instalador pede para você fechar o programa em vez de encerrá-lo.
- **Arraste um vídeo** para a janela: ele entra na partida aberta.
- **Elenco:**
  - Colar elenco atualiza os jogadores já cadastrados, sem perder os lances das partidas antigas.
  - "Tirar do elenco" guarda o jogador e permite voltar.
- **Codificação:**
  - Tecla segurada cria um lance só.
  - Trocar de painel encerra os cronômetros.
  - Delete apaga todos os lances selecionados.
- **Placar:** acompanha qualquer gol criado, excluído ou trocado de equipe. Cópias de um gol não contam.
- **Desenhos:**
  - Desfazer pega mover e editar, um passo por gesto.
  - Duração 0 vai até o fim do lance.
  - O 2º monitor mostra os desenhos e acompanha o quadro a quadro.
- **Números:**
  - Lado de ataque em **Tempos**: mapas e rede de passes com cada equipe atacando para a direita nos dois tempos.
  - Duração de cada período (2×35, prorrogação).
  - Finalização + Gol do mesmo lance contam uma vez (xG também).
  - Posse lida dos botões de cronômetro de cada equipe.
  - Comparação "por 90 minutos".
- **Exportação:**
  - Todos os congelamentos funcionam.
  - Sem som nas caixas quando o áudio está desmarcado.
- **Playlists:**
  - O clipe acompanha ajustes do lance (a não ser que tenha sido recortado na playlist).
  - Partida excluída aparece marcada.
  - Narrações e imagens ficam em arquivos próprios, deixando a biblioteca leve.

## Novidades da 1.0.1 (correções da revisão)

- **Dados:**
  - Cada arquivo guarda a versão anterior. Um arquivo danificado é recuperado sozinho e nunca é trocado por um vazio.
  - Fechar o programa espera tudo ser salvo.
  - Excluir uma partida aberta não a recria mais.
  - Nova opção **Restaurar versão anterior…** no menu de cada partida.
- **Captura ao vivo:**
  - O último trecho da gravação não se perde mais.
  - Se o dispositivo for desconectado, o que já foi gravado é salvo.
  - Não dá para trocar de partida nem fechar o programa com a captura ligada sem encerrá-la.
- **Cronômetros** (posse, pressão): são encerrados na própria partida antes de trocar de partida.
- **Precisão:**
  - Quadro a quadro pelo FPS real do vídeo, detectado ao dar play ou escolhido em Vídeos.
  - Ângulos alinhados exatamente com o vídeo pausado.
  - Arrastar um lance leva junto o momento do lance.
  - Os minutos são mostrados pelo momento do lance.
  - Excluir um gol corrige o placar.
  - A ferramenta Ângulo agora é salva.
- **Exportação:**
  - Escolha da câmera.
  - Imagens carregadas antes de gravar.
  - Conferência do ponto de início de cada clipe.
  - Exportação cancelada ou com erro não deixa arquivo pela metade.
- **Segurança:** projetos, painéis e cópias importados são validados (cores, imagens, tempos). A página não executa scripts embutidos.
- **Outros:**
  - Fórmulas com `receiver` (receptor) e `participant` (autor ou receptor).
  - "Pedir jogador" nos botões.
  - Cobertura da posse de bola.
  - "xG estimado" deixa claro que é um modelo simples.
  - A narração para de gravar ao sair da tela.

## O que ele faz

| Área | Funções |
|---|---|
| Partidas | Biblioteca por temporada e competição; dados da partida; importação e exportação de projetos (.ozzy) |
| Equipes | Elencos com foto, número e posição; colar elenco; escalação e substituições |
| Painéis | Editor visual. Botões de evento, duração, cronômetro (posse), label, cartão e gol. Cada botão tem cor, atalho, tempo antes e depois, botões exclusivos e botões que ativam ou encerram outros. Vem um painel de futebol pronto com os 5 módulos |
| Análise | Player com câmera lenta (0,1× a 4×), quadro a quadro e até 4 ângulos sincronizados; janela destacável para o 2º monitor; relógio de jogo; placar estilo TV |
| Timeline | Uma linha por código; arraste para ajustar início e fim; zoom; várias timelines; mesclar; união, interseção, subtração e inverso entre linhas |
| Lances | Labels, jogador e receptor, notas, local no campo (ponto ou trajetória), lista filtrável e desfazer/refazer |
| Desenhos | Seta, seta curva, linha, tracejado, bloqueio (T), traço livre, círculo, retângulo, spotlight, ligação entre jogadores, área, ângulo, medição, lupa, texto, identificação do jogador com foto, imagem. Cada desenho tem duração e congelamento; também há o modo temporário. O desenho pode seguir um jogador ou ficar preso ao gramado, com medidas em metros e km/h depois de calibrar o campo |
| Busca | Filtros por código, labels (todos, qualquer um, sem), jogadores, equipe e período, numa partida ou em várias |
| Matrix | Cruza códigos, labels, jogadores, equipes e períodos; clicar na célula toca os lances |
| Números | Resumo por equipe, posse, períodos, tabela de jogadores, indicadores por fórmula (COUNT, DUR, AVGDUR, XG com AND, OR e NOT) e comparação de jogadores em radar |
| Campo | Pontos e trajetórias, mapa de calor, rede de passes, finalizações com xG |
| Playlists | Clipes de várias partidas, seções, cartões de título, imagens, vídeo externo, desenhos por clipe, narração pelo microfone e modo apresentação |
| Exportar | Vídeo MP4 com desenhos, legenda e narração (um arquivo ou um por clipe); imagem do quadro; Excel (.xlsx); CSV; XML na estrutura usada pelo Sportscode (ainda não testado com arquivos reais do Sportscode e do LongoMatch); relatório PDF da partida e de cada jogador |
| Ao vivo | Grava a câmera ou a placa de captura enquanto você codifica; também dá para codificar sem vídeo e sincronizar depois |
| Quadro tático | Formações, jogadores arrastáveis, setas de passe e corrida, animação por quadros e exportação em PNG ou vídeo |

## Atalhos principais

| Tecla | Ação |
|---|---|
| Espaço | Reproduzir ou pausar |
| ← / → | Quadro anterior ou próximo |
| Shift + ← / → | Saltar 10 s |
| ↑ / ↓ | Mais rápido ou mais lento |
| Letra ou número do botão | Codificar |
| Tab | Trocar a equipe |
| [ e ] | Início e fim do lance no ponto atual |
| Ctrl + Z / Ctrl + Y | Desfazer e refazer |
| Ctrl + D | Modo desenho |

A lista completa está em **Ajuda › Atalhos do teclado**.

## Formatos de vídeo

O programa abre MP4 (H.264), WebM, MKV e AVI. O AVI, e o MKV que não toca direto, é convertido para MP4 na hora de abrir (o original não muda). Alguns MOV precisam ser convertidos antes, por exemplo com o HandBrake.

A exportação rápida vale para vídeos MP4 (H.264). WebM e MKV são exportados em tempo real.

## Para desenvolvedores

- Interface: `app/` (HTML, CSS e JavaScript sem etapa de build).
- Motor (Electron): `electron/`.
- Instalador: `installer/`.
- Testes: `npm test`. Os `tests/ui-*.test.js` usam as telas de verdade num Edge ou Chrome escondido (variável `OZZY_BROWSER` para indicar outro); o resto testa cálculos e arquivos.
- Gerar o instalador: `powershell -File installer\build-installer.ps1`. O script procura o Electron 45.2.1 (conferido por SHA-256) e o rcedit na pasta `vendor` do projeto, na variável `OZZY_VENDOR` ou no parâmetro `-Vendor`. No GitHub, `.github/workflows/instalador.yml` baixa essas ferramentas e gera o instalador sozinho.
