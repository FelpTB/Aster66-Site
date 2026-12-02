// Pré-renderização para buscadores e prévias de link (sem dependências).
// Copia public/ para dist/ e, em cada página listada, abre o site num Chrome sem interface
// (--dump-dom), espera os dados (Supabase ou reserva) e grava no HTML o conteúdo dos
// elementos marcados com `data-prerender`. No navegador, o JS substitui esse conteúdo
// (innerHTML) ao carregar — por isso só marque contêineres que o JS preenche por inteiro.
//
// Uso: npm run prerender            (CHROME=/caminho/do/chrome para escolher o navegador)
// Se o navegador não for encontrado ou falhar, a página fica como está (o deploy segue).
const fs = require("fs");
const path = require("path");
const http = require("http");
const { execFile } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PUB = path.join(ROOT, "public");
const DIST = path.join(ROOT, "dist");
const PAGINAS = ["mundo.html", "catalogos.html", "sumario.html", "personagens.html", "ceu.html", "noticias.html", "documentos.html"];
const ESPERA_MS = Number(process.env.PRERENDER_ESPERA) || 12000; // tempo virtual para os dados chegarem

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".pdf": "application/pdf", ".xml": "application/xml" };

function acharChrome() {
  const candidatos = [
    process.env.CHROME,
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].filter(Boolean);
  return candidatos.find((c) => fs.existsSync(c));
}

// Servidor estático mínimo sobre dist/ (usa o js/config.js publicado, igual ao GitHub Pages).
function servir() {
  return new Promise((res) => {
    const srv = http.createServer((req, resp) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const arq = path.normalize(path.join(DIST, p));
      if (!arq.startsWith(DIST)) { resp.writeHead(403); return resp.end(); }
      fs.readFile(arq, (err, buf) => {
        if (err) { resp.writeHead(404); return resp.end(); }
        resp.writeHead(200, { "Content-Type": TIPOS[path.extname(arq)] || "application/octet-stream" });
        resp.end(buf);
      });
    }).listen(0, "127.0.0.1", () => res(srv));
  });
}

function dumpDom(chrome, url) {
  const args = ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--hide-scrollbars",
    "--window-size=1440,900", `--virtual-time-budget=${ESPERA_MS}`, "--dump-dom", url];
  return new Promise((res, rej) => execFile(chrome, args, { maxBuffer: 64 * 1024 * 1024, timeout: 90000 },
    (err, stdout) => (err && !stdout ? rej(err) : res(stdout))));
}

// Acha os elementos com data-prerender (na ordem) e devolve [início do conteúdo, fim do conteúdo].
function marcados(html) {
  const out = [];
  const re = /<([a-z][a-z0-9-]*)\b[^>]*\sdata-prerender(?:=""|\b)[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[1].toLowerCase();
    const ini = m.index + m[0].length;
    const abre = new RegExp(`<${tag}\\b[^>]*>|</${tag}\\s*>`, "gi");
    abre.lastIndex = ini;
    let nivel = 1, t;
    while (nivel && (t = abre.exec(html))) nivel += t[0][1] === "/" ? -1 : 1;
    if (nivel) break; // HTML mal formado: para por aqui
    out.push([ini, t.index]);
  }
  return out;
}

async function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.cpSync(PUB, DIST, { recursive: true });
  console.log("public/ → dist/");

  const chrome = acharChrome();
  if (!chrome) { console.warn("⚠ Chrome não encontrado: páginas publicadas sem pré-renderização."); return; }
  const srv = await servir();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  try {
    for (const pag of PAGINAS) {
      const arq = path.join(DIST, pag);
      try {
        const fonte = fs.readFileSync(arq, "utf8");
        const vivo = await dumpDom(chrome, base + pag);
        const alvo = marcados(fonte), pronto = marcados(vivo);
        if (!alvo.length || alvo.length !== pronto.length) throw new Error(`marcadores: fonte ${alvo.length}, renderizado ${pronto.length}`);
        let html = fonte, total = 0;
        // de trás para frente, para os índices da fonte continuarem válidos
        for (let i = alvo.length - 1; i >= 0; i--) {
          const conteudo = vivo.slice(pronto[i][0], pronto[i][1]).replace(/https?:\/\/127\.0\.0\.1:\d+\//g, "");
          total += conteudo.length;
          html = html.slice(0, alvo[i][0]) + conteudo + html.slice(alvo[i][1]);
        }
        fs.writeFileSync(arq, html);
        console.log(`✓ ${pag}: ${alvo.length} blocos, ${(total / 1024).toFixed(0)} KB de conteúdo`);
      } catch (e) {
        console.warn(`⚠ ${pag}: mantida sem pré-renderização (${e.message})`);
      }
    }
  } finally {
    srv.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
