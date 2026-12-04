# Carta universal — catálogo de cartas

## Intenção
Um layout único de carta, no qual todas as 726 cartas se baseiam, para que qualquer pessoa leia os atributos de relance por símbolos. Começa pelo catálogo de cartas; depois o mesmo modelo vai para os outros catálogos. A carta precisa servir também para impressão física e, mais tarde, para a Mesa do Mestre.

## Metas
- Mostrar **todos** os atributos da carta: nome, tipo, modo de uso, alcance, cooldown, custo, custo extra, raridade, origens, palavras-chave e o texto.
- Cada atributo com símbolo próprio em pixel art, na **cor da opção no Notion**.
- **Borda da carta = cor da Raridade** no Notion.
- **Um símbolo por origem** (61), na cor da origem no Notion.
- Espaço reservado para a arte, que entra depois.
- Proporção de carta física: **63×88 mm**.

## Fora do escopo agora
- Outros catálogos (raças, classes, itens…): vêm depois, reaproveitando o mesmo componente.
- A arte das cartas.
- Rodar a sincronização Notion → Supabase. Fica para a sincronização geral, como combinado.

## Restrições
- Identidade pixel art atual do site: fontes Pixelify Sans e Silkscreen, cantos retos, sombras duras.
- O texto vai de 100 a 1.300 caracteres. A maioria cabe, mas algumas dezenas não cabem em 63×88.
- Hoje o banco não tem custo: o Notion trocou "Custo em Energia" por **"Custo em Exaustão"**. O Modo de Uso ganhou "Ação Livre", "Movimento" e "Turno", e "Pacto da Morte" virou "Pacto da Forma da Morte". Tudo isso só chega ao site depois da sincronização geral.

## Abordagens
**Layout** (mostrado nos modelos):
- **A — Moldura clássica**, estilo Lorcana: arte em cima, faixa com o nome, texto embaixo, ícones numa coluna sobre a arte.
- **B — Arte cheia com coluna lateral**, estilo Unmatched: a mais bonita com arte, mas vazia sem ela, e o texto fica sobre a arte.
- **C — Faixa de atributos**: nome e custo no topo, arte menor, uma faixa de ícone + palavra curta e depois o texto.
- **Decisão do usuário: os três estilos (A, B e C) são implementados** sobre o mesmo componente e a mesma padronização (símbolos, cores, dados). Um seletor acima da galeria troca o estilo, e a escolha fica salva no navegador. Começa em C (minha escolha), porque a palavra ao lado do ícone ensina os símbolos.

**Construção:**
- (1) Componente HTML/CSS reutilizável.
- (2) Carta desenhada em canvas/SVG.
- (3) Imagens pré-geradas.
- **Escolhida: (1)**. O texto continua selecionável e indexável, o componente se adapta a qualquer tamanho e é o mesmo para a galeria, a janela de detalhe e, depois, a impressão (CSS de impressão em mm). Canvas e imagens perdem texto e busca, e precisam ser refeitos a cada mudança no Notion.

## Decisões
1. **Arquivos.**
   - `public/js/carta.js`: `window.AsterCarta.html(carta, opções)` devolve a carta.
   - `public/css/carta.css`: o layout, em unidades relativas a `--carta-l` (largura). A mesma carta escala de miniatura a impressão.
   - `public/js/icones-carta.js`: grades de pixel dos ícones e os mapas de valor → ícone.
2. **Cores do Notion sem tocar no banco.**
   - O script `scripts/cores-notion.js` (`npm run cores`) lê o esquema da base Cartas no Notion e gera `public/js/data-cores-notion.js`, com a cor de cada opção de cada propriedade.
   - Mudou uma cor no Notion? Basta rodar o script de novo.
   - A paleta do Notion foi clareada para o fundo escuro: default, gray, brown, orange, yellow, green, blue, purple, pink, red.
3. **Estrutura da carta.** Os três estilos usam as mesmas peças (gema, tipo, arte, modo/alcance/cooldown, texto, custo extra, rodapé com raridade, origens e palavras-chave), só muda a disposição:
   - **A:** arte no topo com a gema no canto e os três ícones numa coluna sobre a borda direita, faixa com nome e tipo, texto, rodapé.
   - **B:** arte ocupando a carta inteira, coluna à esquerda com gema, modo, alcance, cooldown e raridade, nome e tipo sobre a arte, texto num painel na metade de baixo.
   - **C** (detalhada abaixo):
   - Topo: nome e gema de custo.
   - Linha de tipo: ícone + nome, na cor do tipo.
   - Arte: cerca de 34% da altura.
   - Faixa: modo, alcance e cooldown, cada um com ícone + palavra.
   - Texto.
   - Custo extra: linha com ícone, quando existir.
   - Rodapé: losango da raridade, símbolos das origens e até 2 palavras-chave como etiquetas. As outras aparecem no detalhe.
4. **Custo.**
   - A gema mostra a Exaustão: número, "X", ou número + marca "/turno" para os casos "por turno ativo". O texto completo fica no detalhe.
   - Sem custo, a gema mostra "0".
   - A sincronização passa a ler "Custo em Exaustão", com migração nova. Os dois só rodam na sincronização geral.
5. **Valores múltiplos.**
   - A faixa mostra o primeiro modo e o primeiro alcance, mais um "+1" se houver mais.
   - Tudo aparece no detalhe.
6. **Texto que não cabe.**
   - A fonte encolhe sozinha (de cerca de 12,5 px para no mínimo 9,5 px na escala da galeria).
   - Se ainda assim não couber, o texto termina em degradê com "…" e o texto completo fica na janela de detalhe.
7. **Origens.**
   - 61 símbolos em pixel, cada um com um glifo próprio de 7×7, dentro de uma moldura que indica a família:
     - magias: círculo rúnico;
     - pactos: selo;
     - raças: escudo;
     - criaturas: pegada;
     - classes, treinamentos e exclusivas: sem moldura.
   - Ao passar o mouse, aparece o nome da origem.
   - Na janela de detalhe, o símbolo aparece com o nome e continua filtrando o catálogo ao clicar, como hoje.
8. **Raridade.** Os efeitos atuais (névoa no Renomado, chamas no Heróico, aura no Lendário, estrelas no Inigualável) são mantidos, adaptados à nova moldura.
9. **Galeria.**
   - Grade de cartas inteiras, 5 colunas no computador e menos em telas menores; a carta escala.
   - Paginação, busca e filtros como hoje. O filtro de custo passa a ser de Exaustão.
10. **Detalhe.** A janela abre a carta grande, à esquerda, e a ficha completa à direita: todos os atributos por extenso, o texto inteiro e as origens clicáveis.
11. **Como ler a carta.** Um painel recolhível acima da galeria com a legenda dos símbolos.
12. **Impressão.** O CSS de impressão fixa a carta em 63×88 mm. A página de impressão em si fica para depois.

## Fica a critério de quem constrói
- O desenho exato de cada ícone e de cada símbolo de origem.
- O tamanho fino das fontes e dos espaçamentos.
- O texto curto exibido na faixa para cada valor (ex.: "Corpo a Corpo" → "Corpo a corpo" ou "C. a C.").
