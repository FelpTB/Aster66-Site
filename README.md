# Aster66 — site (versão local)

Site do RPG Aster66. O menu (montado em `public/js/common.js`, constante `NAV`) tem dropdowns:

| Área | Páginas |
|---|---|
| Início | `index.html` — introdução ao sistema |
| Mundo de Aster | `mundo.html` (mapa — em construção —, linha do tempo, panteão, países e locais, raças e classes) · `ceu.html` (magia, planeta, geologia — em construção — e astros) · `personagens.html` (catálogo) |
| Ferramentas | `ferramentas.html` (visão geral) · `ficha.html` (montador) · `guilda.html` (Hall da Guilda) · `catalogos.html` (raças, classes, cartas, bestiário, itens, locais) · `sumario.html` (regras, termos e condições) |
| Documentos | `documentos.html` (lista) · `documento.html?id=…` (uma página por documento; lista em `ASTER_DOCUMENTOS`, `common.js`) |
| Comunidade | `comunidade.html` (comentários e contato) · `apoie.html` (formulário que abre o e-mail) · `criacoes.html` (catálogo de criações, só com conta) |

`noticias.html` fica no rodapé. Links antigos continuam funcionando: `explorar.html#…` e `ferramentas.html#…`
redirecionam para as páginas novas. Bestiário, itens, locais e personagens usam o catálogo genérico
`public/js/catalogo-simples.js` (busca, filtros e janela de detalhes sobre uma tabela do esquema `aster`).

## Rodar

```bash
npm install
npm start
```

Abra http://localhost:5173

## Onde editar

| O quê | Arquivo |
|---|---|
| E-mail de contato | `public/js/common.js` (`ASTER_CONFIG.email`) |
| Notícias, países, panteão, astros | `public/js/data-mundo.js` |
| Raças e classes | `public/js/data-personagens.js` (gerado do `racas-classes.csv` do Sheet-Maker) |
| Paleta / visual | `public/css/style.css` (tokens no `:root`) |
| Layout do PDF da ficha | `scripts/gerar-ficha-pdf.js` → `npm run ficha` regenera `public/docs/ficha-aster66.pdf` |
| Comentários salvos | `data/comments.json` (criado ao primeiro comentário) |

Novos PDFs para a página de Documentos: coloque em `public/docs/` e troque o botão "Em breve" em `documentos.html` por um link.

Todas as ilustrações são SVG desenhado à mão no código — nenhuma arte gerada por IA.

## Hall da Guilda (`guilda.html`)

Ferramenta da campanha **Líderes da Nova Era** (Notion › Campanhas). Abas: Hall (visão geral), Aventureiros (por grau,
com custo e situação), Missões (quadro, sorteio da missão da semana, envio de equipe com líder, relógio da missão e
cronômetro de combate), Cofre (lançamentos, orçamento e tabela de custos), Melhorias (Unidade de Inteligência, Sala de
Treinamento, Sala de Magia), Lojas (itens básicos, itens mágicos e armazém), Reputação (prestígio e má fama, 0–6),
Relatórios, Funcionários e Sessão (as cinco etapas do Formato da sessão e a tabela de eventos aleatórios).

O estado inicial (aventureiros, missões, melhorias, funcionários, etapas) fica em `public/js/data-guilda.js`; a lógica em
`public/js/guilda.js`. Tudo é salvo no navegador e pode ser exportado/importado em JSON. O modo **Jogadores** esconde os
segredos do mestre, e os detalhes/dificuldade das missões só aparecem conforme o nível da Unidade de Inteligência.

## Supabase

Projeto: `https://ocwwzbpsciytclqpkfxv.supabase.co` (o mesmo do Sheet-Maker, schema `fichas_jogador`).

O que vem do banco:
- **Raças e classes** (Explorar e ficha online) — `fichas_jogador.raca` / `classe`
- **Catálogo de cartas** (Explorar → Cartas) — `fichas_jogador.carta` e origens
- **Comentários** (Comunidade) — `public.comentario`
- **Criações da comunidade** (`criacoes.html`, só com conta, conteúdo não oficial) — esquema `comunidade`
- **Login e fichas na nuvem** (ficha online) — Supabase Auth + `fichas_jogador.ficha_site`

Sem a chave configurada o site continua funcionando com os dados locais (sem cartas, sem login).

### Configurar (uma vez)
1. **SQL:** Dashboard → SQL Editor → cole `supabase/migracao-site.sql` → Run.
2. **Chave pública:** Dashboard → Project Settings → API Keys → copie a chave **anon / publishable**
   e cole em `.env` na linha `SUPABASE_ANON_KEY=`. Reinicie com `npm start`.
   O servidor recusa enviar ao navegador uma chave `service_role`/secret.
3. **Authentication → URL Configuration** (senão os e-mails de confirmação e de nova senha
   mandam para `localhost:3000`):
   - *Site URL:* `https://felptb.github.io/Aster66-Site/`
   - *Redirect URLs:* `https://felptb.github.io/Aster66-Site/**` e `http://localhost:5173/**`

   O link de nova senha volta para a página inicial, que abre a janela “Defina sua nova senha”.

Moderação de comentários: no Table Editor, marque `oculto = true` na linha do comentário.

### Migrações (`npm run migrar`)
Com `DATABASE_URL` no `.env` (Dashboard → Connect → Session pooler), `npm run migrar` lista as migrações de
`supabase/migracoes/` que faltam e `npm run migrar -- --aplicar` roda cada uma numa transação. As aplicadas ficam
registradas em `public.migracoes_aplicadas`; uma rodada à mão no SQL Editor pode ser marcada com `--registrar=010`.

### Eventos, Cenas e o mapa (migração 005)
SQL Editor → cole `supabase/migracoes/005-eventos-cenas.sql` → Run. Ela cria `aster.eventos` e `aster.cenas`,
acrescenta `mapa_x`/`mapa_y` em `aster.cenarios` e as categorias "evento" e "cena" nas criações da comunidade.
Depois: `npm run sync:notion -- --full --only=cenarios,eventos,cenas`.

No Notion: **Databases › Eventos › Lista de Eventos** (Época, Tipo, Ordem e Mapa X/Y posicionam o evento no mapa)
e **Databases › Cenas › Lista de Cenas**. Em **Cenários**, preencha *Mapa X* / *Mapa Y* para o local aparecer no mapa
(coordenadas do `img/mapa-maresia.svg`, viewBox 0 0 1280 920). O mapa mostra sempre os locais e os eventos da época.

As épocas seguem a **Linha do Tempo** do Notion (Sumário › Linha do Tempo): Era Primitiva, Era Ediniana,
Período Pós-Queda, Era Moderna e Era Contemporânea. Os nomes no campo *Época* precisam ser exatamente esses;
o estado do mapa em cada era (países que ainda não existem, É-Dingirra) fica em `public/js/data-mapa.js`.
A migração `006-eras-linha-do-tempo.sql` troca as opções de *Época* no formulário de criações da comunidade.
Em **Cenários**, o campo *Período* (múltipla escolha com as mesmas eras) diz em que eras o local aparece no mapa;
vazio = todas. Ele precisa da migração `007-periodo-locais.sql`.

### Mesa do Mestre online (esquema `mesa`)
1. SQL Editor → cole `supabase/migracoes/007-mesa-online.sql` → Run.
2. Project Settings → API (Data API) → *Exposed schemas* → adicione `mesa` → Save.
3. Database → Publications → confirme que `supabase_realtime` inclui `mesa.evento`, `mesa.participante` e `mesa.sessao`
   (a migração já adiciona).

Tabelas: `mesa.sessao` (mesa aberta, código de convite, modo, snapshot público), `mesa.participante` (papel e tokens
de cada jogador), `mesa.evento` (cada mudança da cena, em ordem; `pendente` no modo aprovação) e `mesa.segredo`
(tokens ocultos e notas, só o mestre lê). Sem a migração, a opção "Só este navegador" da mesa continua funcionando
entre abas do mesmo navegador.

### Criações da comunidade (esquema `comunidade`)
1. SQL Editor → cole `supabase/migracoes/004-comunidade.sql` → Run.
2. Project Settings → API (Data API) → *Exposed schemas* → adicione `comunidade` → Save.

Tabelas:
- `comunidade.categoria` — tipos de objeto (carta, item, local, criatura, personagem, organização,
  raça, classe, condição, aventura, outro) e os **campos** de cada um (JSON lido pelo formulário).
  Para criar uma categoria nova basta inserir uma linha; o site monta o formulário sozinho.
- `comunidade.criacao` — qualquer objeto: colunas comuns (nome, resumo, conteúdo em Markdown, tags,
  autor) + `atributos` (JSONB) com os campos da categoria.

Qualquer visitante lê; só usuários logados publicam, e cada um edita/apaga só o que é seu
(limite de 10 criações a cada 10 min). Moderação: no Table Editor, mude `status` para `oculto`.

### Conteúdo do Notion → Supabase (esquema `aster`)

O Notion é a fonte da verdade. O esquema `aster` tem uma tabela por base de dados do Notion, com os mesmos campos
(`cartas`, `racas`, `classes`, `itens`, `criaturas`, `personagens`, `organizacoes`, `cenarios`, `condicoes`) e o corpo de cada página
em Markdown na coluna `conteudo`. O site lê raças, classes e cartas daí; se o esquema não estiver disponível, volta
sozinho para `fichas_jogador`.

Configurar (uma vez):
1. **SQL:** SQL Editor → cole `supabase/schema-aster.sql` → Run.
2. **API:** Project Settings → API → *Exposed schemas* → adicione `aster`.
3. **Integração do Notion:** em notion.so/profile/integrations crie uma integração interna (só leitura de conteúdo),
   copie o token e, no Notion, abra a página **Databases** → ••• → Conexões → adicione a integração.
4. **`.env`:** preencha `NOTION_TOKEN` e `SUPABASE_SERVICE_ROLE_KEY` (chave service_role / secret).
   Essas duas ficam só na sua máquina — o build e o servidor só enviam a `SUPABASE_ANON_KEY` ao navegador.

Sincronizar (sempre que o Notion mudar):

```bash
npm run sync:notion            # só o que mudou
npm run sync:notion -- --full  # relê tudo (depois de mudar colunas)
npm run sync:notion -- --dry-run  # só lê o Notion e salva JSON em data/notion-export/
```

Também traz a **Lore** de cada raça e classe (páginas em Sumário › Raças e Classes, com subpáginas) para a coluna
`lore` de `racas`/`classes` (`--only=lore` atualiza só ela). Bancos criados antes dessa coluna: rode uma vez
`supabase/migracoes/002-lore-racas-classes.sql`.

**Condições** (Databases › Condições › Lista de Condições): vão para `aster.condicoes` e também para o sumário do site,
uma entrada por condição, com nível, subtipo, máximo de acúmulos e remoção. Elas formam o **catálogo de condições**
(Ferramentas › Condições), e nos textos das cartas cada condição citada vira link direto para ela
("Atordoado" → Atordoamento, "Tonto" → Tontura). As formas aceitas de cada condição ficam em `CONDICOES_TERMOS`
(`scripts/glossario.js`). Bancos criados antes da tabela: rode uma vez `supabase/migracoes/003-condicoes.sql`.

O mesmo comando exporta o **Sumário** do site (Conceitos + páginas de regras: combate, entreato, cartas, modos de uso,
cooldown, alcance, raridade, origens, inventário, itens, condições, tipos de defesa) para `public/js/data-conceitos.js`,
usado na aba Ferramentas. As páginas e o recorte de cada uma ficam em `scripts/glossario.js`, junto com a lista de
**termos**: nos textos das cartas, raças e classes, cada termo escrito como nome próprio ("Golpe Crítico",
"Fila de Cooldown") vira link para a explicação (`sumario.html#conceito-<slug>`), que abre numa janela por cima.
Quando esse arquivo mudar, faça commit para publicar (`npm run sync:notion -- --only=conceitos` atualiza só ele).

Para os termos seguirem o padrão no Notion, `node scripts/padronizar-termos.js` gera `data/padronizacao.md`
(antes → depois, sem mudar nada); depois de revisar, `--aplicar` grava no Notion (`--sem="Vida,Origens"` deixa
termos de fora) e então `npm run sync:notion -- --full`.

Páginas apagadas no Notion também são apagadas no Supabase. Propriedades novas no Notion sem coluna correspondente
vão para a coluna `extras` (JSON) e aparecem como aviso — para virarem coluna, acrescente-as em
`supabase/schema-aster.sql` e no mapa `BASES` de `scripts/sync-notion.js`.

## Publicação (GitHub Pages)

Site: https://felptb.github.io/Aster66-Site/

O GitHub Pages só serve arquivos estáticos. O workflow `.github/workflows/pages.yml` roda a cada push na branch `main`:
copia `public/` para `dist/`, **pré-renderiza** as páginas de conteúdo e publica `dist/`.

### Pré-renderização (buscadores e prévias de link)

`npm run prerender` abre cada página num Chrome sem interface (`--dump-dom`), espera os dados do Supabase e grava no HTML
o conteúdo dos elementos marcados com `data-prerender` (listas de cartas, conceitos, personagens, países…). No navegador o JS
substitui esse conteúdo ao carregar, então **só marque contêineres que o JS preenche por inteiro (`innerHTML`)** — nunca um que
recebe `insertAdjacentHTML`/`append`. Páginas na lista `PAGINAS` de `scripts/prerender.js`. Se o Chrome faltar ou uma página
falhar, ela sai sem pré-renderização e o deploy continua. Para testar localmente a versão gerada:
`npm run prerender` e depois `SITE_DIR=dist PORT=5174 node server.js` (ou a configuração `aster-dist` do preview).

### SEO

Títulos, descrições, canonical, Open Graph/Twitter e o `sitemap.xml` vêm de `scripts/seo.js` (tabela `P`).
Depois de mudar um título ou criar uma página, rode `npm run seo` (pode rodar quantas vezes quiser). A imagem de
compartilhamento é `public/img/og-aster66.png` (1200×630).

Antes de commitar mudanças de biblioteca ou de chave, rode:

```bash
npm run build
```

Isso copia `supabase-js` e `pdf-lib` para `public/vendor/` e gera `public/js/config.js` a partir do `.env`
(só aceita a chave **pública** anon/publishable — é seguro ela ficar no repositório; quem protege os dados são as regras RLS).

No GitHub Pages os comentários e fichas usam só o Supabase (o `server.js` é apenas para desenvolvimento local).
