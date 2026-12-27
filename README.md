# OzzySportsAnalysis

Programa gratuito de análise de vídeo de futebol, futsal, basquete e vôlei para Windows 10/11 (64 bits). Funciona sem internet e guarda tudo no seu computador.

- Codificação de lances com painéis, timeline, até 4 ângulos e captura ao vivo
- Desenhos sobre o vídeo que seguem o jogador ou ficam presos ao gramado, passam por trás dele e mostram medidas em metros e km/h
- Busca, matrix, números, mapas de campo, finalizações com xG e quadro tático
- Playlists com narração e exportação em MP4, Excel, CSV, XML e PDF

## Baixar e testar

1. Abra a página de [**Releases**](https://github.com/osoriolopes/OzzySportsAnalysis/releases/latest) e baixe o `OzzySportsAnalysis-Setup-….exe`.
2. Execute. Não precisa de administrador. O instalador não tem assinatura digital, então o Windows pode avisar "O Windows protegeu o computador": clique em **Mais informações › Executar assim mesmo**.

O manual completo, com as novidades, os limites e os atalhos, está no [LEIAME.md](LEIAME.md).

## Modificar o programa

São arquivos comuns de HTML, CSS e JavaScript, sem etapa de compilação. Faça um **Fork** (botão no alto da página) ou baixe em **Code › Download ZIP**.

Para abrir o programa a partir do código, com o [Node.js](https://nodejs.org) 22 ou mais novo instalado:

```powershell
npx electron@45.2.1 electron
```

Ele usa a mesma pasta de dados do programa instalado (`%APPDATA%\OzzySportsAnalysis`).

Para rodar os testes (não precisa instalar nada além do Node.js; os de tela usam o Edge ou o Chrome):

```powershell
npm test
```

**Usando uma IA:** peça para ela ler primeiro o [AGENTS.md](AGENTS.md), que explica a organização do código e os cuidados ao mexer.

**Gerar o seu instalador:** no seu fork, habilite a aba **Actions**, abra **Instalador** e clique em **Run workflow**. O arquivo fica disponível no fim da página da execução.

## Licença

[MIT](LICENSE): você pode usar, modificar e distribuir, inclusive comercialmente, desde que mantenha o aviso de autoria e a licença.
