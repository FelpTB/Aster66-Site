// Gera public/js/data-cores-notion.js com a cor de cada opção das propriedades da base Cartas no Notion.
// Não toca no Supabase. Rode de novo sempre que mudar uma cor no Notion:  npm run cores
const fs = require("fs");
const path = require("path");

try { process.loadEnvFile(path.join(__dirname, "..", ".env")); } catch { /* sem .env: usa as variáveis do ambiente */ }
const TOKEN = process.env.NOTION_TOKEN;
if (!TOKEN) { console.error("Falta NOTION_TOKEN no .env"); process.exit(1); }

const CARTAS = "339f5867e96082c4932d01ad0aa7e8d8";
const SAIDA = path.join(__dirname, "..", "public", "js", "data-cores-notion.js");

// Paleta do Notion, clareada para ler bem sobre o fundo escuro do site.
const PALETA = {
  default: "#cfcfd6", gray: "#9b9a97", brown: "#b98b6e", orange: "#e08a3c", yellow: "#e5c04a",
  green: "#5fb87d", blue: "#4a9fe8", purple: "#a77ee0", pink: "#e06aa5", red: "#e5555a",
};

(async () => {
  const r = await fetch(`https://api.notion.com/v1/databases/${CARTAS}`, {
    headers: { Authorization: "Bearer " + TOKEN, "Notion-Version": "2022-06-28" },
  });
  const db = await r.json();
  if (!db.properties) { console.error("Erro do Notion:", db.message || db); process.exit(1); }

  const cartas = {};
  for (const [nome, p] of Object.entries(db.properties)) {
    const opcoes = p[p.type]?.options;
    if (!opcoes) continue;
    cartas[nome] = Object.fromEntries(opcoes.map((o) => [o.name, o.color.replace(/_background$/, "")]));
  }

  const js = `// Gerado por scripts/cores-notion.js (npm run cores) a partir de Notion › Databases › Cartas. Não edite à mão.
window.ASTER_CORES = ${JSON.stringify({ paleta: PALETA, cartas }, null, 1)};
// Cor (hex) de um valor de uma propriedade; valor desconhecido usa a cor "default".
window.corNotion = (prop, valor) => {
  const c = window.ASTER_CORES;
  return c.paleta[(c.cartas[prop] || {})[valor]] || c.paleta.default;
};
`;
  fs.writeFileSync(SAIDA, js);
  for (const [n, o] of Object.entries(cartas)) console.log(`✔ ${n}: ${Object.keys(o).length} opções`);
  console.log("→", path.relative(process.cwd(), SAIDA));
})();
