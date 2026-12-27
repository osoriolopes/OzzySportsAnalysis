# OzzySportsAnalysis — avaliação, seleção, nota no vídeo, pastas e desenho atrás do jogador — 26/12/2026

## Intenção
Trazer do Once Video Analyser o que faltava aqui e dava retorno rápido. Pedido do usuário: "pode ir com todos os
ganhos rápidos, mas pode adicionar o desenho atrás do jogador".

## Fora desta etapa
Discos e feixes de luz, área listrada, mover jogador, cone de visão, juntar vídeos, rever durante a captura ao vivo,
relatório de várias partidas, busca por região do campo.

## Dados
- Lance: `i.rate` (`bom` | `ruim`) e `i.fav` (`true`). Ausentes = sem avaliação; partidas antigas não mudam.
- Desenho: `d.behind` (`true`; ausente = na frente).
- Ajustes: `exportNote` e `presentNote` lembram a última escolha.

## Decisões
- **Filtro por avaliação:** 👍 e 👎 somam lances (basta um); ★ restringe. "👍 + ★" mostra os bons favoritos.
- **Marcados na Lista** são separados da seleção múltipla da timeline: Delete não apaga os lances marcados na Lista. A marca
  continua ao mudar o filtro, e a barra diz quantos ficaram fora dele.
- **Pastas:** o nome vem do código do lance e é limpo no processo principal (`subfolder`, em `electron/streams.js`), que
  nunca grava fora da pasta escolhida. A numeração recomeça em cada pasta. Itens sem lance vão para `Outros`.
- **Planilha:** Avaliação e Favorito entram no fim, para não deslocar colunas que alguém já use.

## Desenho atrás do jogador (`core/keying.js` e `ui/draw.js`)
1. Lê o pedaço do quadro em volta do desenho e aprende nele as cores do piso: a mais comum, os tons dela (faixas, sombra)
   e outras cores que ocupam mais de 16% (garrafão, área pintada).
2. O que está longe dessas cores é alguém em cima do piso. O que é fino e comprido é linha do campo, e volta a ser piso.
3. O desenho é feito numa folha à parte, apaga-se dela onde há alguém, e o resto vai para a tela. Rótulos e a marca de
   seleção ficam por cima.

- É refeito a cada quadro novo, sem guardar nada na partida. Na tela usa menos detalhe que na imagem salva e na exportação.
- Se a imagem do vídeo não puder ser lida, o desenho aparece na frente.
- Para ler a imagem, o vídeo abre com `crossOrigin = 'anonymous'`. Se ele não abrir assim, abre sem isso.
- Escolhido em vez de uma rede neural de segmentação pelo mesmo motivo do tracking: nada para baixar e leve em placas antigas.

## Testes
`npm test` roda no máximo 6 arquivos ao mesmo tempo: com mais, os navegadores e o conversor do Windows disputam o
codificador da placa de vídeo e a conversão falha.
