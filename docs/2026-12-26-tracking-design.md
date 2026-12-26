# OzzySportsAnalysis — tracking (seguir jogador, gramado e medidas) — 26/12/2026

## Intenção
Aproximar a telestração do que o Metrica Sports faz: o desenho acompanha o jogador ou fica preso ao gramado
enquanto o vídeo anda, e as distâncias e velocidades saem em metros e km/h. Sem custo e sem internet.
Pedido do usuário: "adicione o tracking" (manual, semiautomático e campo calibrado, como proposto).

## Fora desta etapa
Tracking de todos os jogadores de uma vez, radar, linha de impedimento automática, marcação automática de lances,
chroma key e estilos salvos.

## Abordagens consideradas
1. **Rastreador próprio em JavaScript (escolhida).** Compara a imagem do jogador quadro a quadro e desconta o
   movimento da câmera. Nada para baixar, sem licença de terceiros, instalador do mesmo tamanho.
2. OpenCV (WebAssembly): mais recursos prontos, mas exige afrouxar a política de segurança da página e soma vários MB.
3. Rede neural (RF-DETR + ONNX Runtime): necessária para achar todos os jogadores sozinha; pesada para placas antigas.
   Fica para a etapa do tracking automático completo.

## Dados
- **Cada desenho leva o próprio rastreio.** Assim playlists, exportação, segundo monitor e desfazer funcionam sem
  consultar nada fora do desenho. Os tempos são relativos a `d.t`: deslocar o desenho desloca o rastreio.
  - `d.mov`: `auto` | `mao` | `campo` (ausente = parado).
  - `d.trk`: `{índice do ponto: [[dt, x, y, manual, escala, mx, my], …]}`; `mx,my` em metros, se houver calibração.
  - `d.cam`: `[[dt, h0…h8], …]`: movimento da câmera desde `d.t`; leva os pontos que não seguem um jogador.
  - `d.fld`: posição em metros dos pontos presos ao gramado. `d.meas`: mostrar medidas.
  - `d.off`: do ponto marcado aos pés do jogador (os metros saem dos pés). `d.chk`: momentos em que ele passou junto de alguém parecido.
  - `d.lost` (e `d.why`): segundo em que o jogador foi perdido; o desenho some ali em vez de ficar num lugar errado.
- **Calibração** fica na partida: `p.fieldCal = [{id, angle, t, fixed, L, W, pairs, keys: [[dt, h0…h8], …]}]`,
  `h` leva metros → imagem (0–1). Vale no trecho em que a câmera foi acompanhada, ou sempre com "câmera fixa".

## Comportamento
- Na barra de desenho, **Movimento**: Parado, Seguir jogador (automático), Seguir jogador (à mão), Preso ao gramado.
  Vale para o desenho selecionado; sem seleção, para os próximos.
- Em seta, linha, ligação, área e ângulo, cada ponto segue o seu jogador. Nos outros, o desenho inteiro segue um.
- Arrastar um desenho que segue alguém corrige a posição naquele quadro. **Seguir daqui** refaz dali em diante.
- Jogador perdido ou corte de câmera: o rastreio para, e o programa diz em que segundo.
- **Calibrar campo:** 4 ou mais pontos do campo, com as linhas projetadas sobre o vídeo para conferir.

## Decisões do construtor
- Trecho máximo de 30 s por desenho. Vídeos de 50/60 fps são analisados um quadro sim, um não.
- Velocidade medida numa janela de 0,8 s, rotulada como aproximada.
- Futebol calibrado em 105×68 m (a mesma área usada no resto do programa).
