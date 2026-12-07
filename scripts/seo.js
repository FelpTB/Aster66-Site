// SEO das páginas de public/: título, descrição, canonical, Open Graph/Twitter, ícones e sitemap.xml.
// Uso: npm run seo   (edite a tabela P abaixo para mudar títulos e descrições; rodar de novo é seguro)
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
const BASE = "https://felptb.github.io/Aster66-Site/";
const OG = BASE + "img/og-aster66.png";

const P = {
  "index.html": ["Aster66 — RPG de mesa por cartas no mundo de Aster",
    "Aster66 é um RPG de mesa por cartas: monte o baralho do seu personagem, explore o mundo de Aster e crie fichas online com catálogos de raças, classes e cartas.", ""],
  "mundo.html": ["Mundo de Aster: mapa e linha do tempo — Aster66",
    "Mapa interativo de Maresia com a linha do tempo de Aster: eras, eventos, o Panteão de Édin, países, raças e classes do RPG Aster66."],
  "ceu.html": ["Geologia e o Céu de Aster — Aster66",
    "A magia, o planeta vivo, a geologia e os astros de Aster, com um modelo interativo do céu, das luas e do calendário do RPG Aster66."],
  "personagens.html": ["Personagens do mundo de Aster — Aster66",
    "Catálogo dos personagens do mundo de Aster: nível, locais e organizações de cada figura do RPG Aster66, com busca e filtros."],
  "ficha.html": ["Montador de fichas de personagem — Aster66",
    "Monte sua ficha do Aster66 no navegador: escolha raça e classe, a ficha se preenche sozinha, salve na nuvem e exporte para o PDF editável."],
  "catalogos.html": ["Catálogos de raças, classes e cartas — Aster66",
    "Catálogos do RPG Aster66 com busca e filtros: raças, classes, centenas de cartas, bestiário, itens, locais, eventos e cenas do mundo de Aster."],
  "sumario.html": ["Sumário de regras e condições — Aster66",
    "Sumário de regras do Aster66: conceitos, termos e a lista completa de condições, com busca e explicações ligadas entre si."],
  "ferramentas.html": ["Ferramentas para jogar — Aster66",
    "Ferramentas para jogar Aster66: montador de fichas com exportação para PDF, catálogos de cartas, raças e classes e o sumário de regras."],
  "documentos.html": ["Documentos e ficha em PDF — Aster66",
    "Baixe a ficha de personagem editável do Aster66 e conheça os próximos materiais de mesa: livro de regras, catálogo de cartas e guia de criação."],
  "documento.html": ["Documento — Aster66",
    "Detalhes de um documento do RPG Aster66: o que ele contém, em que situação está e onde baixar."],
  "comunidade.html": ["Comunidade e contato — Aster66",
    "Deixe seu comentário, sugestão ou relato de mesa, leia o que outros jogadores dizem e fale com a equipe do Aster66."],
  "criacoes.html": ["Criações da comunidade — Aster66",
    "Cartas, locais, itens, criaturas e aventuras criados pelos jogadores do Aster66 — conteúdo não oficial da comunidade."],
  "apoie.html": ["Apoie o projeto — Aster66",
    "Formas de apoiar o Aster66: teste o sistema na mesa, divulgue para o seu grupo e contribua com arte, revisão, cartas ou apoio financeiro."],
  "mesa.html": ["Mesa do Mestre: mapa de combate online — Aster66",
    "Mapa quadriculado para conduzir cenas de combate e exploração do Aster66: tokens, paredes, régua, fichas, combate e mesa online com os jogadores."],
  "guilda.html": ["Hall da Guilda: gestão da guilda — Aster66",
    "Gestão da guilda para a campanha Líderes da Nova Era do Aster66: aventureiros, missões com relógio, cofre, melhorias, lojas, reputação e relatórios."],
  "noticias.html": ["Notícias — Aster66",
    "Novidades do desenvolvimento do Aster66: atualizações do sistema de regras, do site, das ferramentas e do mundo de Aster."],
};

const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": BASE + "#site", "url": BASE, "name": "Aster66", "inLanguage": "pt-BR",
      "description": P["index.html"][1], "publisher": { "@id": BASE + "#org" } },
    { "@type": "Organization", "@id": BASE + "#org", "name": "Aster66", "url": BASE,
      "logo": BASE + "img/icon-512.png", "email": "rpgaster66@gmail.com" },
    { "@type": "Game", "@id": BASE + "#jogo", "name": "Aster66", "url": BASE, "inLanguage": "pt-BR",
      "genre": ["RPG de mesa", "Jogo de cartas"], "image": OG,
      "description": "Sistema de RPG de mesa em que cada personagem é um baralho único de cartas, ambientado no mundo de Aster.",
      "publisher": { "@id": BASE + "#org" } },
  ],
};

for (const [arq, [titulo, desc, caminho = arq]] of Object.entries(P)) {
  const f = path.join(PUB, arq);
  let s = fs.readFileSync(f, "utf8");
  const url = BASE + caminho;
  s = s.replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`);
  s = s.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`);
  // remove o que uma execução anterior tenha inserido
  s = s.replace(/\s*<!-- seo:inicio -->[\s\S]*?<!-- seo:fim -->/, "");
  s = s.replace(/\s*<link rel="icon" href="favicon.svg" type="image\/svg\+xml">/, "");
  const linhas = [
    "<!-- seo:inicio -->",
    `<link rel="canonical" href="${url}">`,
    `<meta name="theme-color" content="#08080a">`,
    `<meta name="color-scheme" content="dark">`,
    `<link rel="icon" href="favicon.svg" type="image/svg+xml">`,
    `<link rel="apple-touch-icon" href="img/apple-touch-icon.png">`,
    `<link rel="manifest" href="site.webmanifest">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Aster66">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta property="og:title" content="${attr(titulo)}">`,
    `<meta property="og:description" content="${attr(desc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${OG}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="Aster66 — RPG de mesa por cartas. Um mundo vivo, tocado pela magia.">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${attr(titulo)}">`,
    `<meta name="twitter:description" content="${attr(desc)}">`,
    `<meta name="twitter:image" content="${OG}">`,
  ];
  if (arq === "index.html") linhas.push(`<script type="application/ld+json">${JSON.stringify(JSONLD)}</script>`);
  linhas.push("<!-- seo:fim -->");
  s = s.replace(/(\s*)(<meta name="description" content="[^"]*">)/, (_, sp, tag) => sp + tag + linhas.map((l) => sp + l).join(""));
  fs.writeFileSync(f, s);
  console.log("ok", arq);
}

// sitemap.xml — páginas públicas (documento.html?id=… vem de ASTER_DOCUMENTOS em js/common.js)
const docs = [...fs.readFileSync(path.join(PUB, "js", "common.js"), "utf8").matchAll(/\{ id: "([\w-]+)", titulo:/g)].map((m) => m[1]);
const SITEMAP = [
  ["", "1.0", "weekly"], ["mundo.html", "0.9", "weekly"], ["ficha.html", "0.9", "monthly"], ["catalogos.html", "0.9", "weekly"],
  ["sumario.html", "0.8", "weekly"], ["ceu.html", "0.7", "monthly"], ["personagens.html", "0.7", "weekly"],
  ["ferramentas.html", "0.6", "monthly"], ["mesa.html", "0.6", "monthly"], ["guilda.html", "0.5", "monthly"], ["documentos.html", "0.6", "monthly"],
  ...docs.map((id) => [`documento.html?id=${id}`, id === "ficha" ? "0.6" : "0.4", "monthly"]),
  ["comunidade.html", "0.5", "daily"], ["criacoes.html", "0.5", "weekly"], ["noticias.html", "0.5", "weekly"], ["apoie.html", "0.4", "monthly"],
];
const hoje = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(PUB, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAP.map(([p, pr, c]) => `  <url><loc>${BASE}${p.replace(/&/g, "&amp;")}</loc><lastmod>${hoje}</lastmod><changefreq>${c}</changefreq><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`);
console.log("sitemap.xml:", SITEMAP.length, "URLs");
