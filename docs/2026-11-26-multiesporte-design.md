# OzzySportsAnalysis — vários esportes (futsal, basquete, vôlei) — design (aprovado em 26/11/2026)

## Intenção
Oferecer o programa a analistas e federações de futsal, basquete e vôlei, além do futebol. "Completo": cada esporte
se comporta como um programa feito para ele (quadra, regras, placar, números e relatórios próprios), não como
futebol adaptado. Federações ganham uma tela **Competição** com o campeonato inteiro.

## Objetivos
- O esporte é escolhido na partida; painel pronto, quadra, períodos, placar, números, quadro tático e PDF seguem o esporte.
- Equipes e painéis têm esporte (elencos com as posições do esporte).
- **Futsal:** 2×20 cronometrado, 5 jogadores, quadra 40×20, faltas acumuladas por tempo (aviso a partir da 5ª;
  da 6ª em diante = tiro livre direto sem barreira), goleiro-linha, substituições ilimitadas, xG na quadra e gol de 3 m,
  médias por 40 min.
- **Basquete:** regra FIBA (4×10, 5 faltas, 3 pts a 6,75 m) ou NBA (4×12, 6 faltas, 3 pts a 7,24 m), ou personalizada
  (limite de faltas e duração editáveis). Placar por cestas de 1, 2 e 3; mapa de arremessos por zona (garrafão,
  meia distância, 3 de canto, 3 frontal) com aproveitamento, e lance livre com aproveitamento próprio; rebotes de
  ataque e defesa, assistências, tocos, roubos, erros; faltas por jogador (excluído no limite) e por equipe (bônus);
  +/- pelos cinco em quadra; médias por 40 (FIBA) ou 48 (NBA) min.
- **Vôlei:** sem relógio; placar por pontos e sets (25, tie-break 15, melhor de 5); rodízio e posição de cada jogador a
  cada ponto; fundamentos com avaliação # + ! - / = (saque, recepção, levantamento, ataque, bloqueio, defesa);
  side-out e break-point (geral e por rodízio); eficiência por jogador; direção de saque e ataque pelas zonas 1–6;
  distribuição do levantador (por zona, atacante e qualidade da recepção). Médias por set.
- **Futebol:** continua igual. Partidas, equipes e painéis antigos viram futebol sem perder nada.
- **Competição:** junta as partidas de uma competição (e temporada) do mesmo esporte: ranking de equipes e de atletas
  nos indicadores do esporte, comparação lado a lado de equipes (2 a 4) e PDF da competição.

## Não-objetivos
Análise de arbitragem, acompanhamento de atletas de seleção, rastreamento automático, importação de DataVolley/FIBA LiveStats.

## Anti-objetivos
- Quebrar partidas antigas ou mudar números de futebol já calculados.
- Contar o mesmo ponto duas vezes (ex.: saque # e recepção = do mesmo rali).

## Abordagens consideradas
1. **Perfil de esporte em `core/sports.js` (escolhida).** Um objeto por esporte com quadra (medidas e desenho),
   períodos, regras, posições, painel pronto, regras de placar e indicadores. O resto do programa pergunta ao perfil.
   Mantém um só programa e um só código de timeline/player/playlists, e é testável em Node.
2. Um "modo" por esporte com telas separadas: muito código repetido; corrigir algo exige mexer em 4 lugares.
3. Só painéis e quadras prontos, sem números próprios: não atende "completo".

## Desenho
### Núcleo
- `core/sports.js` (UMD): `SPORTS.{futebol,futsal,basquete,volei}` com `area {L,W}` (metros da área desenhada),
  `periodNames`, `periodLen`, `clock` (`run` | `stopped` | `none`), `perMinutes`, `positions`, `roster` (tamanho do
  elenco de exemplo), `starters`, `dashboard()`, `defaultRules()`, `kpis` (indicadores para Competição/Números).
  Funções puras: `scoreOf(project, ctx)`, `basketZone(loc, rules)`, `volleyZone(x, y)`, `rallies(project, ctx)`,
  `boxScore(...)`, `volleyStats(...)`, `teamFouls(...)`, `onCourt(project, playerId)`.
- `model.js`: `newProject` recebe `sport` e `rules`; períodos iniciais do esporte. `newTeam(name,color,sport)`.
  Projetos/equipes/painéis sem esporte = `futebol`.
- `ops.js`: `xg(inst, sport)` usa o gol e as medidas do esporte (futsal: gol 3 m, pênalti 0,79, tiro livre de 10 m 0,35);
  `onCourtIntervals` aceita várias entradas e saídas do mesmo jogador.
- Placar: `S.mutate` já compara o placar antes e depois da mudança; passa a usar `scoreOf` do esporte:
  futebol/futsal = gols; basquete = soma dos pontos dos botões "Placar" (`points` 1/2/3); vôlei = sets vencidos,
  calculados dos pontos de cada set.
- **Vôlei — pontos:** um rali começa num Saque. Dá ponto: avaliação # em Saque/Ataque/Bloqueio (para a equipe do lance),
  = em qualquer fundamento ou / no Ataque (para a adversária), e botões "Ponto Casa/Visitante". No mesmo rali só o
  primeiro conta; sem Saque entre dois lances que dão ponto, o segundo só conta se vier mais de 4 s depois.
  Saque da 1ª jogada de cada set: o marcado no set, senão a equipe do 1º Saque. Quem recebe e ganha o rali roda
  (P2→P1). Formação inicial P1–P6 de cada equipe por set (diálogo "Rodízios"); rodízio = posição do levantador
  (posição contendo "LEV"), ou nº de rodadas + 1 sem levantador marcado.
- **Basquete — faltas e +/-:** faltas pessoais por jogador; faltas de equipe por quarto (bônus a partir da 5ª, editável).
  +/- usa os intervalos em quadra (titulares + substituições, com reentradas).

### Interface
- Nova partida: esporte primeiro; mandante/visitante e painel filtrados pelo esporte; basquete mostra regra (FIBA/NBA/
  personalizada). Se não houver equipe do esporte, cria duas de exemplo.
- Partidas: selo do esporte no cartão; vôlei mostra sets; filtro por esporte.
- Equipes: esporte de cada equipe (agrupadas), posições sugeridas do esporte.
- Análise: placar com faltas de equipe do período (futsal/basquete); vôlei mostra sets e pontos do set; relógio:
  vôlei = "2º set 12–10"; futsal/basquete aproximam o tempo de jogo pelo início e fim do período no vídeo.
  Avisos de faltas (5ª de equipe, limite pessoal). Botão "Rodízios" no vôlei.
- Minicampo, Campo (vira "Quadra" fora do futebol), PDF e quadro tático desenham a quadra do esporte.
  Campo ganha "Arremessos" (basquete) e "Direções" (vôlei, zonas 1–6).
- Números: abas do esporte — basquete "Box score"; vôlei "Fundamentos" e "Rodízios"; futsal "Faltas e goleiro-linha".
  "Comparar jogadores" usa só partidas do mesmo esporte e médias por 40/48 min ou por set.
- Indicadores personalizados e códigos de xG/passe passam a ser por esporte (os de futebol continuam onde estavam).
- Painel: tipo "Placar" com campo "Pontos" (1, 2 ou 3).
- Competição (nova tela no menu): escolher esporte, competição e temporada.

## Decisões do construtor (minhas)
- Quadras: vôlei desenhado com zona livre (24×13 m, quadra 18×9); basquete FIBA 28×15, NBA 28,65×15,24.
- Assistência no basquete = Shift + clique (2º jogador) na cesta, ou o botão "Assistência". No vôlei o 2º jogador do
  ataque é o levantador (para a distribuição).
- xG do futsal reaproveita o modelo do futebol com as medidas do futsal; está rotulado "modelo simples".
- Tempo de jogo no basquete/futsal é proporcional ao trecho do período no vídeo (relógio parado não é medido).
