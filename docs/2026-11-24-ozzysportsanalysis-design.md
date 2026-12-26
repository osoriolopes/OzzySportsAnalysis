# OzzySportsAnalysis — design (aprovado em 24/11/2026)

## Intenção
Programa de análise de vídeo de futebol para Windows, instalável por .exe, que reúne as funcionalidades
do Hudl Sportscode e do LongoMatch (conforme os guias do usuário) e acrescenta extras que faltam a eles.
Interface em português. Funciona offline. Todo menu termina com "Ajude nosso trabalho" + QR code do Pix.

## Não-objetivos (por enquanto)
Captura por câmera IP, colaboração/nuvem, importadores Opta/Wyscout, rastreamento automático, conversão
de MKV/AVI (exigiria ffmpeg embutido — fica para depois).

## Abordagens consideradas
1. **Electron + página única (escolhida)** — mesmo caminho de outro programa do usuário: Electron 45.2.1 já baixado e
   conferido por SHA-256, rcedit, instalador IExpress, bibliotecas mp4-muxer/webm-muxer já presentes.
   Reprodução H.264/WebM nativa, canvas para desenhos, WebCodecs para exportar MP4.
2. Python + PySide6 — exigiria instalar Qt e PyInstaller; desenho/exportação mais trabalhosos.
3. .NET WPF — MediaElement limitado em codecs e quadro a quadro.

## Arquitetura
- `app/index.html` + `app/css/*.css` + `app/js/*.js` (módulos simples, sem build), `app/assets/`.
- `electron/main.js` (janela, menu nativo, diálogos de arquivo, gravação de projetos em disco, janela destacada do player),
  `electron/preload.js` (ponte segura `window.ozzy`).
- Dados: biblioteca em `%APPDATA%/OzzySportsAnalysis/` — `library.json` (projetos, equipes, painéis) e
  um `.ozzy.json` por projeto. Vídeos referenciados pelo caminho (não copiados).
- Instalador: `installer/build-installer.ps1` → `OzzySportsAnalysis-Setup-<versão>.exe` (instala em
  `%LOCALAPPDATA%\Programs\OzzySportsAnalysis`, atalho no Iniciar/Área de Trabalho, desinstalador).

## Modelo de dados (resumo)
- Projeto: id, título, competição, temporada, data, mandante/visitante, placar, vídeos[{path, nome, offset}],
  períodos (início de cada tempo → relógio de jogo), timelines[{id, nome, linhas}], instâncias, playlists, desenhos.
- Instância: id, código, início, fim, labels[], jogador, equipe, nota, local {x,y,x2,y2}, desenhos[].
- Painel: botões {tipo: evento|label|duração|cartão|placar, nome, cor, atalho, lead, lag, grupo, exclusivo,
  ativa[], desativa[], pedeLocal, pedeJogador, x, y, w, h}.

## Módulos (ordem de entrega)
1. Núcleo: biblioteca de projetos, equipes/elencos, player (velocidade, quadro a quadro, saltos, multiângulo,
   relógio de jogo), painel de codificação + editor, timeline (arrastar bordas, zoom, operações de conjunto).
2. Análise: labels/notas, campo (ponto/trajetória, mapa de calor), busca multi-partida, Matrix, estatísticas,
   indicadores personalizados, posse por cronômetro.
3. Produção: playlists/apresentações (títulos, imagens, reordenar, duração), telestration completa,
   exportação MP4/PNG/CSV/Excel/XML (Sportscode), importação XML.
4. Extras: quadro tático animado, relatório PDF, radar de jogadores, rede de passes, xG simples, narração,
   desfazer/refazer, backup automático, modo apresentação, captura ao vivo (webcam/placa) e codificação sem vídeo.
5. Doação: último item de cada menu nativo "Ajude nosso trabalho…" abre janela com QR + botão "Copiar código Pix";
   barra lateral termina com cartão "Ajude nosso trabalho" com o QR.

## Decisões do construtor (minhas)
Visual escuro de analista (com tema claro opcional), xG por modelo logístico simples de distância/ângulo,
PDF via `webContents.printToPDF`, Excel exportado como .xlsx gerado em JS (SpreadsheetML/zip simples) ou CSV.
