# Guia para quem for modificar o código (pessoas e IAs)

Programa de análise de vídeo esportivo: Electron 45.2.1 com JavaScript puro. Não há framework, compilação nem dependências do npm. A interface, os comentários e as mensagens são em português do Brasil.

## Organização

| Pasta | Conteúdo |
|---|---|
| `app/js/core/` | Regras e cálculos, sem tela. Módulos UMD: rodam no navegador (`Ozzy.<nome>`) e no Node (testes) |
| `app/js/ui/` | Telas. Cada arquivo é uma função imediata que registra a sua parte em `Ozzy` |
| `app/js/bridge.js` | Única ligação com o Electron (arquivos, vídeos, janelas). No navegador comum, usa substitutos |
| `electron/` | Processo principal, `preload.js`, gravação dos dados e conversão de vídeo |
| `installer/` | Gera e executa o instalador do Windows |
| `tests/` | `node --test`. Os `ui-*.test.js` abrem as telas de verdade num navegador escondido |
| `docs/` | Decisões de cada etapa |

Arquivos principais: `core/model.js` (formato da partida e limpeza de dados), `core/store.js` (estado, gravação, desfazer), `core/sports.js` (regras por esporte), `core/track.js` (cálculos do tracking), `core/keying.js` (separa jogador e piso, para o desenho passar por trás), `ui/workspace.js` (tela Análise), `ui/draw.js` (desenhos), `ui/tracking.js` (seguir jogador e calibrar campo), `ui/exporter.js` e `ui/fastexport.js` (exportação).

## Cuidados

- Arquivo novo em `app/js` precisa entrar em `app/index.html`, na ordem certa. Se for usado pelos desenhos, também em `app/player.html` (janela do segundo monitor).
- Mude a partida com `S.mutate('rótulo', p => { … })`. É isso que grava, atualiza as telas e permite desfazer.
- Campo novo na partida ou no desenho precisa ser validado em `core/model.js` (ou em `cleanDrawing`, no `core/track.js`): os dados podem vir de um arquivo importado.
- Texto digitado pelo usuário vai para o HTML sempre com `U.esc(…)`.
- A política de segurança da página não permite `eval`, scripts de fora nem scripts dentro do HTML. Mantenha assim.
- Desenhos usam coordenadas de 0 a 1 do quadro do vídeo. O tempo é o do vídeo principal; os outros ângulos somam `offset`.
- Partidas salvas por versões antigas precisam continuar abrindo.

## Conferir

```powershell
npm test
```

Para rodar só um arquivo: `node --test tests/track.test.js`. Para abrir o programa pelo código: `npx electron@45.2.1 electron`.

A versão fica em `electron/package.json`. As novidades vão no `LEIAME.md`.
