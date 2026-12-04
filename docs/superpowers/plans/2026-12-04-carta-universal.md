# Carta universal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um componente de carta único (63×88), em três estilos (A, B, C), com símbolos e cores do Notion, aplicado à galeria e à janela do catálogo de cartas.

**Architecture:** Componente HTML/CSS sem build, no padrão do site: scripts que definem `window.*` e são carregados por `<script>` em `catalogos.html`. As cores vêm de um arquivo gerado a partir do esquema do Notion. Os ícones são grades de pixel em ASCII, convertidas em SVG.

**Tech Stack:** HTML/CSS/JS puro, Node 24 (scripts), API do Notion 2022-06-28.

**Spec:** `docs/superpowers/specs/2026-12-04-carta-universal-design.md`

## Global Constraints
- A carta mede 63×88 mm. No CSS ela é desenhada em função de `--carta-l` (altura = `--carta-l * 88 / 63`).
- Borda da carta = cor da Raridade no Notion. Cada ícone de atributo = cor da opção no Notion. Cada origem tem um símbolo próprio, na cor da origem.
- Não rodar `sync:notion` nem `migrar`. A migração nova só é escrita.
- Fontes: Pixelify Sans e Silkscreen. Cantos retos, sombras duras (pixel.css).
- O projeto não tem framework de testes. A verificação é feita no preview (`aster`, porta 5173) com `javascript_tool` e capturas de tela.

## Review Focus
- Carta com valor que não está nos mapas (tipo, modo ou origem novos no Notion): aparece um ícone genérico e a cor default, sem quebrar.
- Carta sem custo, sem alcance ou sem cooldown: o espaço fica neutro ("0" ou "—"), sem "undefined".
- Texto de 1.300 caracteres: a fonte encolhe até o mínimo, depois o texto corta com "…", e a janela mostra o texto inteiro.
- Carta com 3 origens e 4 ou mais palavras-chave: o rodapé não estoura.
- Banco ainda sem a coluna `custo_em_exaustao`: o catálogo carrega normalmente (select `*`).

---

### Task 1: Cores do Notion
**Files:** Create `scripts/cores-notion.js`, `public/js/data-cores-notion.js`. Modify `package.json` (adiciona o script `"cores": "node scripts/cores-notion.js"`).
**Produces:** `window.ASTER_CORES = { paleta: {default:"#cfcfd6", gray:"#9b9a97", brown:"#b98b6e", orange:"#e08a3c", yellow:"#e5c04a", green:"#5fb87d", blue:"#4a9fe8", purple:"#a77ee0", pink:"#e06aa5", red:"#e5555a"}, cartas: { "Raridade": {nome: cor}, "Tipo": {...}, "Modo de Uso": {...}, "Cooldown": {...}, "Alcançe": {...}, "Palavra Chave": {...}, "Origem": {...}, "Custo em Exaustão": {...} } }` e `window.corNotion(prop, valor) -> hex` (valor desconhecido → default).
- [ ] O script lê o `.env` com `process.loadEnvFile`, faz `GET /databases/339f5867e96082c4932d01ad0aa7e8d8` e grava o arquivo.
- [ ] Rodar `npm run cores`. O arquivo gerado deve ter 9 raridades e 61 origens.
- [ ] Commit.

### Task 2: Ícones e símbolos de origem
**Files:** Create `public/js/icones-carta.js`.
**Produces:** `window.AsterIcones`:
- `px(chave, cor) -> string` (svg);
- `modo(v)`, `alcance(v)`, `tempo(v)`, `tipo(v)`, `extra()`: devolvem a chave do ícone; para valor desconhecido, `"generico"`;
- `origem(nome, cor) -> string`: glifo 7×7 dentro da moldura da família, numa grade 11×11.
- `FAMILIA[nome]`, com os valores "magia", "pacto", "raca", "criatura" ou "livre".
- `ORIGENS`: a lista das 61 origens.
- Mapeia todos os valores do Notion: Modo de Uso (10, mais "Livre" antigo), Alcance (7), Tipo (12), os 4 grupos de Cooldown (livre, único, imediato, recarga) e as 61 origens, mais "Pacto da Morte" como apelido de "Pacto da Forma da Morte".
- [ ] Verificar no preview: `ORIGENS.every(o => AsterIcones.origem(o))`, sem nenhum glifo repetido.
- [ ] Commit.

### Task 3: Componente da carta (3 estilos)
**Files:** Create `public/js/carta.js`, `public/css/carta.css`.
**Consumes:** Tasks 1 e 2. Recebe o objeto de carta de `AsterDB.cartas()`: `{nome, tipos, modos, alcance, tempo, custos, custoExtra, raridade, origens, palavras, texto, conteudo}`.
**Produces:**
- `window.AsterCarta.html(c, {estilo: "a"|"b"|"c", idx}) -> string`: um `<button class="carta-u est-X rar-Y" data-idx>`.
- `AsterCarta.ajustar(raiz)`: encolhe o texto de cada `.cu-texto` que transborda, de 1em até 0.76em; se ainda transbordar, adiciona a classe `.cortado`.
- `AsterCarta.custo(c) -> {valor, porTurno}`.
- `AsterCarta.estilo()` e `AsterCarta.definirEstilo(e)`, com a escolha salva em `localStorage["aster-estilo-carta"]`, padrão "c".
- [ ] Layouts A, B e C conforme a spec. Os efeitos de raridade de pixel.css são portados para `.carta-u`.
- [ ] `@media print`: `.carta-u { --carta-l: 63mm }`.
- [ ] Commit.

### Task 4: Catálogo e janela
**Files:** Modify `public/catalogos.html` (scripts, CSS, seletor de estilo, painel "Como ler a carta"), `public/js/catalogos.js` (galeria com `AsterCarta.html`, janela com a carta grande e a ficha, filtro de custo por Exaustão), `public/js/db.js:171-178` (select `*`; `custos = custo_em_exaustao || custo_em_energia`, `custoExtra`).
- [ ] Verificar no preview, nos 3 estilos: 25 cartas por página, troca de estilo sem recarregar, janela abre, nenhum erro no console, e o Review Focus.
- [ ] Commit.

### Task 5: Sincronização (sem rodar)
**Files:** Modify `scripts/sync-notion.js` ("Custo em Exaustão" → `custo_em_exaustao`, em COLUNAS_ARRAY) e `supabase/schema-aster.sql`. Create `supabase/migracoes/010-custo-exaustao.sql`.
- [ ] `node --check scripts/sync-notion.js`.
- [ ] Commit.
