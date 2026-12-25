# sinuca-club
# SINUCA CLUB

Protótipo local de 8 Ball com mesa Three.js, simulação física no navegador e contingência 2D. O modo 2D mantém a página acessível quando WebGL ou o módulo 3D não inicia, mas não implementa as regras completas da partida.

## Desenvolvimento

Requer Node.js 22 ou superior.

```sh
npm ci
npm run dev
```

O Three.js é empacotado localmente; a mesa não depende de um CDN em tempo de execução.

## Regras e controles

- Uma tacada legal exige primeiro contato válido e, quando nenhuma bola é encaçapada, ao menos uma bola tocar uma tabela depois do contato.
- Na saída, encaçapar a bola 8 reposiciona-a e mantém a mesa aberta; uma saída sem encaçapar exige quatro bolas objetivas nas tabelas.
- A bola 8 só vence quando o grupo do jogador já estava limpo antes da tacada. Encaçapar a 8 junto com a última bola do grupo perde a partida.
- Faltas dão bola na mão ao adversário. Posicione a branca num ponto livre da mesa antes da próxima tacada.
- Arraste para ajustar mira e força, depois use **Dar tacada**. **Efeito lateral** curva a trajetória; **Avanço / retrocesso** altera o seguimento da branca após o contato.
- No celular, dois dedos giram e aproximam/afastam a câmera; arrastar com o botão direito ou Shift faz a órbita no computador.
- A renderização seleciona um perfil de qualidade pela capacidade do dispositivo: reduz resolução de texturas, sombras e limite de quadros em aparelhos modestos, mantendo a simulação física em passo fixo.

## Verificação

```sh
npm test
npm run build
npm run test:e2e
```

Playwright usa Chromium com WebGL/SwiftShader e verifica também larguras móveis, tablet e desktop. O workflow de CI instala esse navegador, roda testes unitários e de navegador e valida o build. O GitHub Pages publica o conteúdo compilado de `dist/`.