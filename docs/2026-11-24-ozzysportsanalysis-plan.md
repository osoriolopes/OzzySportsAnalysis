# OzzySportsAnalysis Implementation Plan

> Execução: nativa, nesta sessão (o usuário já autorizou seguir).

**Goal:** Programa desktop Windows (instalador .exe) de análise de vídeo de futebol com as funções de Sportscode/LongoMatch + extras.
**Architecture:** Electron 45.2.1 (pacote já conferido em `vendor/`) carregando uma página
(`app/index.html`) com scripts clássicos. Lógica pura em `app/js/core/*.js` no formato UMD (testável em Node com `node --test`).
Interface em `app/js/ui/*.js`. Ponte `window.ozzy` (preload) com alternativa web (localStorage) para testes no navegador.
**Tech Stack:** Electron, HTML/CSS/JS sem build, Canvas/SVG, MediaRecorder (MP4), WebCodecs não exigido, IExpress.
**Spec:** `docs/2026-11-24-ozzysportsanalysis-design.md`

## Global Constraints
- Nome exato: `OzzySportsAnalysis`. Interface toda em pt-BR.
- Todo menu nativo termina com separador + `Ajude nosso trabalho…`; barra lateral termina com cartão "Ajude nosso trabalho" + `assets/pix-qr.png`.
- Funciona offline: nenhuma fonte/CDN externa. Fontes do Windows: Bahnschrift (títulos/números), Segoe UI (texto), Consolas (tempos).
- Vídeos referenciados por caminho; dados em `%APPDATA%/OzzySportsAnalysis`.
- CSV com `;` e BOM UTF-8, decimal com vírgula (Excel pt-BR).

## Review Focus
1. Projeto sem vídeo (codificação sem vídeo) — tudo deve abrir sem erro; tempos vêm do cronômetro.
2. Instância com início > fim após arraste — normalizar (start ≤ end, mínimo 0,1 s, dentro de [0, duração]).
3. XML Sportscode com caracteres especiais (&, <, acentos) — exportar escapado e reimportar igual.
4. Linha/código renomeado ou excluído com instâncias em playlists — playlist não quebra (item marcado como ausente).
5. Arquivo de vídeo movido/apagado — aviso claro com opção "Localizar vídeo…", sem travar.

## File map
- `app/js/core/util.js` — `uid()`, `fmtTime(s)`, `parseTime(str)`, `clamp`, `esc`, `deepClone`.
- `app/js/core/model.js` — `newProject(meta)`, `defaultDashboard()`, `defaultTeams()`, `normInstance(inst, dur)`.
- `app/js/core/ops.js` — `setUnion(a,b)`, `setIntersect(a,b)`, `setSubtract(a,b)`, `setInvert(a,dur)`, `mergeOverlaps(list)`,
  `gameClock(t, periods)`, `periodOf(t, periods)`, `query(instances, filter)`, `matrix(instances, rowDim, colDim)`,
  `possession(instances, homeCode, awayCode)`, `xg(inst)`, `passNetwork(instances)`.
- `app/js/core/formula.js` — `evalFormula(src, instances) -> number` (COUNT, DUR, AVG? não; AND/OR/NOT, + - * /, parênteses).
- `app/js/core/io.js` — `toCSV(rows)`, `toSportscodeXML(project)`, `fromSportscodeXML(text)`, `toXLSX(sheets) -> Uint8Array`.
- `app/js/core/store.js` — biblioteca, salvar/abrir, autosave, backup, desfazer/refazer.
- `app/js/ui/*.js` — shell, home, teams, workspace (player, dashboard, timeline, inspector), draw, field, find, matrix, stats,
  playlists, board, reports, export, live, donate.
- `electron/main.js`, `electron/preload.js`, `installer/*`.
- `tests/*.test.js` — testes Node da lógica pura.

## Tasks
1. **Core + testes** — util/model/ops/formula/io com testes `node --test tests` (valores: união [0-5]+[3-8]→[0-8]; interseção →[3-5];
   inverso em dur 10 de [2-4] → [0-2],[4-10]; gameClock com 2º tempo base 2700; XML ida-e-volta com "Gol & Cia <1>"; xG do pênalti 0,76).
2. **Shell + biblioteca + equipes** — layout, navegação, cartão de doação, projetos (criar/abrir/excluir/temporada), elencos com foto.
3. **Workspace** — player (velocidades 0,1–4x, quadro a quadro, saltos, multiângulo com offset, relógio de jogo), painel de codificação
   e editor, barra de jogadores, minicampo, timeline em canvas, inspetor.
4. **Análise** — busca multi-partida, Matrix, estatísticas + gráficos + indicadores, campo/mapa de calor/rede de passes/xG, radar.
5. **Produção** — telestration, playlists/apresentações, modo apresentação, exportação MP4/PNG/CSV/XLSX/XML, importação XML, relatório PDF.
6. **Extras** — quadro tático animado, narração, captura ao vivo, codificação sem vídeo.
7. **Electron + instalador** — main/preload/menus com "Ajude nosso trabalho…", build-installer.ps1, gerar `.exe`, teste de fumaça (`--selftest`).
