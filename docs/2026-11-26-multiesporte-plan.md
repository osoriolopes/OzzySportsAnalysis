# Vários esportes — Implementation Plan

> Execução: nativa, nesta sessão (o usuário pediu para iniciar a alteração).

**Goal:** Futsal, basquete e vôlei completos ao lado do futebol, mais a tela Competição.
**Architecture:** Perfil por esporte em `app/js/core/sports.js` (UMD, testável em Node); o resto do programa pergunta ao perfil
(quadra, períodos, placar, números). Dados antigos sem `sport` = futebol.
**Tech Stack:** o mesmo (HTML/CSS/JS sem build, Electron, `node --test`).
**Spec:** `docs/2026-11-26-multiesporte-design.md`

## Global Constraints
- Interface em pt-BR; nada de CDN; o futebol continua dando os mesmos números.
- Projeto/equipe/painel sem `sport` → `'futebol'`. IDs dos painéis prontos: `dash_padrao` (futebol), `dash_futsal`, `dash_basquete`, `dash_volei`.
- Regras do basquete: FIBA `{quarterLen:10, foulLimit:5, three:6.75, corner:6.6, teamFoulBonus:5}`; NBA `{quarterLen:12, foulLimit:6, three:7.24, corner:6.71, teamFoulBonus:5}`.
- Vôlei: `{setPoints:25, tieBreak:15, bestOf:5}`; avaliações `# + ! - / =` no grupo de label "Avaliação".

## Review Focus
1. Partida antiga (sem `sport`) abre igual, placar e números de futebol idênticos → teste de `scoreOf` futebol = gols.
2. Vôlei: saque # + recepção = no mesmo rali = 1 ponto → teste em `rallies`.
3. Vôlei sem nenhum Saque codificado, só "Ponto Casa/Visitante" → cada botão conta → teste.
4. Basquete: jogador que sai e volta várias vezes → +/- pelos intervalos certos → teste `onCourt`.
5. Trocar o esporte de uma partida já codificada → o placar é recalculado sem dobrar (diferença antes/depois em `S.mutate`).

## Tasks
1. **Núcleo `sports.js` + testes** — perfis, `scoreOf`, `basketZone`, `volleyZone`, `rallies`, `volleyStats`, `boxScore`,
   `teamFouls`, `onCourt`, `xg` por esporte. Testes em `tests/sports.test.js` (incluídos no `npm test`).
2. **Modelo e loja** — `newProject({sport, rules})`, períodos iniciais, `newTeam(…, sport)`, migração (painéis prontos que faltam),
   `S.sport()`, `S.clockLabel(t, p)`, placar pelo esporte em `S.mutate`, configurações por esporte (xG, passes, indicadores).
3. **Partidas e equipes** — formulário com esporte e regra, filtro e selo no cartão, equipes por esporte, equipes de exemplo.
4. **Quadras** — `Ozzy.field.court(sport, rules)` e dimensões por esporte no minicampo, Campo/Quadra, PDF e quadro tático
   (formações por esporte). Modos "Arremessos" e "Direções".
5. **Análise** — placar/relógio/faltas no cabeçalho, Tempos com nomes do esporte (e fim do período), diálogo Rodízios do vôlei,
   avisos de faltas, campo "Pontos" no editor de painéis.
6. **Números** — Box score, Fundamentos, Rodízios, Faltas e goleiro-linha; comparar jogadores por esporte; Excel/PDF.
7. **Competição** — nova tela: rankings de equipes e atletas, comparação de equipes, PDF.
8. **Verificação** — `npm test`; abrir no navegador (`ozzy-web`), criar uma partida de cada esporte, codificar e conferir telas; LEIAME.
