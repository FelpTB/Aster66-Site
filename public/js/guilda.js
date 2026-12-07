// Hall da Guilda — gestão da guilda da campanha "Líderes da Nova Era".
// Tudo fica no navegador (localStorage) e pode ser exportado/importado em JSON.
// Modo "Mestre" mostra segredos, marcos e configurações; "Jogadores" esconde o que não deve aparecer na mesa.
(() => {
  const D = window.GUILDA_DADOS;
  const esc = window.escapeHTML;
  const CHAVE = "aster66-guilda";
  const CHAVE_MODO = "aster66-guilda-modo";
  const uid = () => Math.random().toString(36).slice(2, 10);
  const hoje = () => new Date().toISOString().slice(0, 10);
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
  const numOuNulo = (v) => (String(v ?? "").trim() === "" ? null : num(v));
  const texto = (s) => esc(s || "").replace(/\n/g, "<br>");
  const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

  const STATUS = D.status;
  const CATEGORIAS = ["Missões", "Aventureiros", "Salários", "Melhorias", "Loja", "Eventos", "Outros"];
  const RESULTADOS = { sucesso: "Sucesso", parcial: "Sucesso parcial", falha: "Falha" };
  const ST_MISSAO = { disponivel: "Disponível", andamento: "Em andamento", concluida: "Concluída", falhou: "Falhou" };
  const ABAS = [
    ["hall", "Hall"], ["aventureiros", "Aventureiros"], ["missoes", "Missões"], ["cofre", "Cofre"],
    ["melhorias", "Melhorias"], ["lojas", "Lojas"], ["reputacao", "Reputação"], ["relatorios", "Relatórios"],
    ["funcionarios", "Funcionários"], ["sessao", "Sessão"],
  ];

  // ---------- Estado ----------
  const novoRelogio = () => ({ inicioHora: 8, minutos: 0, log: [] });

  function estadoInicial() {
    const cons = () => { const a = Array(7).fill(""); a[0] = D.reputacaoNeutra; return a; };
    return {
      versao: 1,
      nome: "Guilda dos Aventureiros",
      moeda: "po",
      semana: 1,
      cofre: { saldoInicial: 0, orcamentoSemana: 0, lancamentos: [] },
      aventureiros: D.aventureiros.map((a) => ({ id: uid(), poder: "", status: "disponivel", notas: "", ...a })),
      missoes: D.missoes.map((m) => ({
        id: uid(), ...m, status: "disponivel", equipe: [], lider: null, semana: null, resultado: "",
        relogio: m.relogio ? novoRelogio() : null,
      })),
      missaoSemana: null,
      melhorias: Object.fromEntries(D.melhorias.map((m) => [m.id, 0])),
      custosMelhorias: Object.fromEntries(D.melhorias.map((m) => [m.id, m.niveis.map(() => 0)])),
      treinos: [],
      lojas: { basica: [], magica: [] },
      armazem: [],
      reputacao: { pontosPorNivel: 3, eventos: [], consequencias: { prestigio: cons(), mafama: cons() } },
      relatorios: [],
      funcionarios: D.funcionarios.map((f) => ({ id: uid(), salario: 0, notas: "", ...f })),
      eventosAleatorios: [],
      sessao: { etapa: null, inicio: null },
    };
  }

  // Completa um estado salvo/importado com o que faltar (versões futuras acrescentam campos).
  function completar(s) {
    const base = estadoInicial();
    const out = { ...base, ...s };
    for (const k of ["cofre", "lojas", "reputacao", "sessao", "melhorias", "custosMelhorias"]) out[k] = { ...base[k], ...(s[k] || {}) };
    out.reputacao.consequencias = { ...base.reputacao.consequencias, ...(s.reputacao?.consequencias || {}) };
    return out;
  }

  function carregar() {
    try {
      const s = JSON.parse(localStorage.getItem(CHAVE) || "null");
      if (s && Array.isArray(s.aventureiros)) return completar(s);
    } catch (e) { /* estado corrompido: recomeça */ }
    return estadoInicial();
  }

  let E = carregar();
  let modo = localStorage.getItem(CHAVE_MODO) || "mestre";
  const ui = { grau: "", status: "", busca: "", categoria: "", relogioId: null, salvo: "" };
  const mestre = () => modo === "mestre";

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(E)); ui.salvo = "Salvo neste navegador"; }
    catch (e) { ui.salvo = "Não foi possível salvar neste navegador."; }
    renderResumo();
  }
  const mudar = (fn) => { fn(E); salvar(); render(); };

  // ---------- Contas ----------
  const fmt = (v) => `${Number(v || 0).toLocaleString("pt-BR")} ${esc(E.moeda)}`;
  const saldo = () => E.cofre.lancamentos.reduce((s, l) => s + (l.tipo === "entrada" ? 1 : -1) * num(l.valor), num(E.cofre.saldoInicial));
  const lancar = (tipo, valor, categoria, descricao) => {
    if (!num(valor)) return;
    E.cofre.lancamentos.unshift({ id: uid(), tipo, valor: Math.abs(num(valor)), categoria, descricao, semana: E.semana, data: hoje() });
  };
  const av = (id) => E.aventureiros.find((a) => a.id === id);
  const missao = (id) => E.missoes.find((m) => m.id === id);
  const nomeAv = (id) => av(id)?.nome || "—";
  const custoEquipe = (ids) => ids.reduce((s, id) => s + num(av(id)?.custo), 0);
  const nivel = (id) => E.melhorias[id] || 0;
  const salarios = () => E.funcionarios.reduce((s, f) => s + num(f.salario), 0);

  function rep(tipo) {
    const pts = Math.max(0, E.reputacao.eventos.reduce((s, e) => s + num(e[tipo]), 0));
    const ppn = Math.max(1, num(E.reputacao.pontosPorNivel) || 1);
    const n = Math.min(6, Math.floor(pts / ppn));
    return { pts, ppn, nivel: n, resto: n === 6 ? ppn : pts - n * ppn };
  }

  // O que os jogadores sabem da missão depende da Unidade de Inteligência.
  const veDetalhes = () => mestre() || nivel("inteligencia") >= 1;
  const veDificuldade = () => mestre() || nivel("inteligencia") >= 2;
  const ocultoTag = (minimo) => (mestre() && nivel("inteligencia") < minimo
    ? ` <span class="tag gd-tag-oculto" title="Os jogadores só veem com a Unidade de Inteligência nível ${minimo}">oculto aos jogadores</span>` : "");

  // ---------- Peças de interface ----------
  const stat = (rotulo, valor, extra = "") => `<div class="gd-stat ${extra}"><span>${rotulo}</span><b>${valor}</b></div>`;
  const vazio = (msg) => `<p class="empty">${msg}</p>`;
  const opcoes = (lista, atual) => lista.map(([v, r]) => `<option value="${esc(v)}"${String(v) === String(atual ?? "") ? " selected" : ""}>${esc(r)}</option>`).join("");
  const pill = (status) => `<span class="gd-pill st-${status}">${STATUS[status] || status}</span>`;
  // ---------- Pixel art ----------
  // Grade de pixels: cada célula recebe uma cor e vira <rect>s (sem antisserrilhado). Tudo desenhado à mão aqui.
  function grade(w, h) {
    const px = Array.from({ length: h }, () => Array(w).fill(null));
    const g = {
      w, h, px,
      set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y][x] = c; return g; },
      rect(x, y, rw, rh, c) { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) g.set(x + i, y + j, c); return g; },
      // Linha de Bresenham com pincel quadrado de "grossura" pixels.
      linha(x0, y0, x1, y1, c, grossura = 1) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx + dy;
        for (;;) {
          for (let a = 0; a < grossura; a++) for (let b = 0; b < grossura; b++) g.set(x0 + a, y0 + b, c);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
        return g;
      },
      desenho(linhas, paleta, ox = 0, oy = 0) {
        linhas.forEach((l, y) => [...l].forEach((ch, x) => { if (paleta[ch]) g.set(ox + x, oy + y, paleta[ch]); }));
        return g;
      },
      svg(cls = "", rotulo = "") {
        let r = "";
        px.forEach((linha, y) => {
          let x = 0;
          while (x < w) {
            const c = linha[x];
            if (!c) { x++; continue; }
            let x2 = x + 1;
            while (x2 < w && linha[x2] === c) x2++;
            r += `<rect x="${x}" y="${y}" width="${x2 - x}" height="1" fill="${c}"/>`;
            x = x2;
          }
        });
        const aria = rotulo ? `role="img" aria-label="${esc(rotulo)}"` : 'aria-hidden="true"';
        return `<svg class="px-art ${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" ${aria}>${r}</svg>`;
      },
    };
    return g;
  }
  const desenho = (linhas, paleta, cls, rotulo) =>
    grade(Math.max(...linhas.map((l) => l.length)), linhas.length).desenho(linhas, paleta).svg(cls, rotulo);

  // Ícones 12×12 (uma cor: a do texto).
  const ICONES = {
    hall: ["#.#......#.#", "###......###", "###......###", "####.##.####", "############", "#.########.#", "############",
      "#####..#####", "####....####", "####....####", "####....####", "####....####"],
    aventureiros: ["############", "#....##....#", "#....##....#", "#.########.#", "#.########.#", "#....##....#", "#....##....#",
      ".#...##...#.", ".#...##...#.", "..#..##..#..", "...#.##.#...", "....####...."],
    missoes: [".....##.....", ".##########.", ".#........#.", ".#.######.#.", ".#........#.", ".#.######.#.", ".#........#.",
      ".#.####...#.", ".#........#.", ".#.#####..#.", ".#........#.", ".##########."],
    cofre: ["............", "..########..", ".#........#.", "#..........#", "############", "#....##....#", "#...#..#...#",
      "#....##....#", "#..........#", "#..........#", "############", "............"],
    melhorias: [".#######....", "#########...", "#########...", ".#######....", "....##......", "....##......", "....##......",
      "....##......", "....##......", "....##......", "...####.....", "...####....."],
    lojas: ["...######...", "....####....", ".....##.....", "...######...", "..##....##..", ".##......##.", "#....##....#",
      "#...####...#", "#....##....#", "#..........#", ".##......##.", "..########.."],
    reputacao: [".....##.....", "############", ".#...##...#.", ".#...##...#.", "#.#..##..#.#", "#.#..##..#.#", "###..##..###",
      ".....##.....", ".....##.....", ".....##.....", "...######...", "..########.."],
    relatorios: ["..........##", ".........###", "........####", ".......####.", "......####..", ".....####...", "....####....",
      "...####.....", "...##.......", "..#.........", ".#....######", "#..........."],
    funcionarios: ["............", "............", ".####.......", "#....#......", "#.##.#######", "#.##.#######", "#....#...#.#",
      ".####....#.#", "............", "............", "............", "............"],
    sessao: ["############", ".#........#.", ".##########.", "..########..", "...#.##.#...", "....#..#....", "....#..#....",
      "...#.##.#...", "..#.####.#..", ".##########.", ".##########.", "############"],
    inteligencia: ["............", "............", "....####....", "..##....##..", ".#...##...#.", "#...####...#", "#...####...#",
      ".#...##...#.", "..##....##..", "....####....", "............", "............"],
    treinamento: ["#..........#", ".#........#.", "..#......#..", "...#....#...", "....#..#....", ".....##.....", ".....##.....",
      "....#..#....", "..###..###..", "..#......#..", ".#........#.", "##........##"],
    magia: [".....##.....", "....####....", "...##..##...", "..##....##..", ".##########.", ".#..#..#..#.", "..#.#..#.#..",
      "..#..##..#..", "...#.##.#...", "....#..#....", ".....##.....", "............"],
    estrela: [".....##.....", ".....##.....", "....####....", "############", ".##########.", "..########..", "...######...",
      "...######...", "..###..###..", "..##....##..", ".##......##.", "............"],
    caveira: ["...######...", "..########..", ".##########.", ".#..####..#.", ".#..####..#.", ".#####.####.", "..########..",
      "..#.#..#.#..", "...######...", "............", "............", "............"],
  };
  const icone = (n, cls = "") => desenho(ICONES[n] || ICONES.missoes, { "#": "currentColor" }, `gd-ico ${cls}`);

  const slug = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const iniciais = (nome) => String(nome || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const medalha = (a) => `<span class="gd-medalha g-${slug(a.grau)}" title="${esc(a.grau)}"><b>${esc(iniciais(a.nome))}</b></span>`;
  const carimbo = (status) => `<span class="gd-carimbo st-${status}">${STATUS[status] || status}</span>`;

  const CERA = { k: "#4a0907", R: "#b3261e", r: "#7a1510", L: "#ef6a5f" };
  const SELO = ["....kkkkkk....", "..kkRRRRRRkk..", ".kRLLRRRRRRRk.", ".kRLRRrrRRRRk.", "kRRRRRrrRRRRRk", "kRRrrrrrrrrRRk",
    "kRRrrrrrrrrRRk", "kRRRRRrrRRRRRk", "kRRRRRrrRRRRRk", ".kRRRRrrRRRRk.", ".kRRRRRRRRRRk.", "..kkRRRRRRkk..", "....kkkkkk...."];
  const selo = () => `<span class="gd-selo">${desenho(SELO, CERA, "", "Missão da semana")}</span>`;
  const prego = () => `<span class="gd-prego">${desenho([".kkk.", "kLRRk", "kRRrk", "kRrrk", ".kkk."], CERA)}</span>`;
  const CHAMA = { O: "#ff8a1f", Y: "#ffd27a", W: "#fffbe0" };
  const chama = () => `<span class="gd-chama">${desenho(["..O..", ".OO..", ".OYO.", "OYWYO", "OYWYO", ".OYO."], CHAMA, "f1")}${desenho(["...O.", "..OO.", ".OYO.", "OYWYO", "OYWYO", ".OYO."], CHAMA, "f2")}</span>`;

  // Brasão da guilda: espadas cruzadas atrás de um escudo carmim com estrela e coroa.
  function brasao() {
    const k = "#1a0f08", r = "#b3261e", rd = "#8a1a14", go = "#e5a93c", gl = "#ffd27a", gd = "#8a5c12", s = "#e6e6ee", br = "#5a3a22";
    const W = 32, g = grade(W, 34), esp = grade(W, 34);
    esp.linha(1, 2, 22, 23, k, 4).linha(2, 3, 23, 24, s, 2).linha(18, 27, 26, 19, k, 3).linha(19, 26, 26, 19, go, 2)
      .linha(24, 25, 27, 28, br, 2).rect(27, 28, 4, 4, k).rect(28, 29, 2, 2, go);
    esp.px.forEach((l, y) => l.forEach((c, x) => { if (c) { g.set(x, y, c); g.set(W - 1 - x, y, c); } }));
    const larg = (y) => (y <= 21 ? 10 : Math.max(1, Math.round(10 * Math.sqrt(Math.max(0, 1 - ((y - 21) / 11) ** 2)))));
    const dentro = (x, y) => y >= 6 && y <= 32 && x >= 16 - larg(y) && x <= 15 + larg(y);
    for (let y = 6; y <= 32; y++) for (let x = 0; x < W; x++) {
      if (!dentro(x, y)) continue;
      const borda = !dentro(x - 1, y) || !dentro(x + 1, y) || !dentro(x, y - 1) || !dentro(x, y + 1);
      const anel = !dentro(x - 2, y) || !dentro(x + 2, y) || !dentro(x, y - 2) || !dentro(x, y + 2);
      g.set(x, y, borda ? k : anel ? (x < 16 ? gl : go) : x < 16 ? r : rd);
    }
    g.desenho(["...G...", "..GgG..", "GGGgGGG", ".GgggG.", "..GgG..", ".GG.GG.", ".G...G."], { G: gl, g: go }, 12, 13);
    g.desenho(["G.....G.....G", "GG...GGG...GG", "GgG.GgRgG.GgG", "GgGGGgGgGGGgG", "ddddddddddddd"], { G: gl, g: go, d: gd, R: r }, 10, 1);
    return g.svg("gd-brasao-art");
  }

  // Relógio de latão em pixels: os ponteiros andam com a hora do dia de jogo.
  function mostrador(r) {
    const N = 33, c = 16, g = grade(N, N);
    const total = r.inicioHora * 60 + r.minutos, doDia = total % 1440;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - c, y - c);
      if (d > 16.4) continue;
      g.set(x, y, d > 15.4 ? "#3a2308" : d > 13.6 ? (x + y < 2 * c ? "#ffd27a" : "#c99a3b") : d > 12.6 ? "#6e4c1a" : (x + y) % 2 && d > 11 ? "#e8d6a6" : "#f3e5bf");
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, sx = Math.sin(a), cy = -Math.cos(a);
      g.set(c + sx * 11, c + cy * 11, "#2a1b0f");
      if (i % 3 === 0) g.set(c + sx * 10, c + cy * 10, "#2a1b0f");
    }
    const dia = doDia >= 360 && doDia < 1080;
    if (dia) g.desenho([".y.", "yYy", ".y."], { y: "#e5a93c", Y: "#ffd27a" }, c - 1, c + 5);
    else g.desenho(["bb.", "b..", "bb."], { b: "#6a7fa8" }, c - 1, c + 5);
    const aH = ((doDia / 60) % 12) * Math.PI / 6, aM = (doDia % 60) * Math.PI / 30;
    g.linha(c, c, c + Math.sin(aM) * 10, c - Math.cos(aM) * 10, "#a3241c");
    g.linha(c, c, c + Math.sin(aH) * 6, c - Math.cos(aH) * 6, "#2a1b0f");
    g.linha(c, c, c + Math.sin(aH) * 6 + 1, c - Math.cos(aH) * 6, "#2a1b0f");
    g.rect(c - 1, c - 1, 3, 3, "#c99a3b").set(c, c, "#3a2308");
    return g.svg("gd-mostrador", relogioTxt(r));
  }

  // Balança da reputação em pixels: o prato mais pesado desce.
  function balanca(p, f) {
    const W = 72, H = 40, cx = 36, cy = 9, L = 24, g = grade(W, H);
    const a = Math.max(-18, Math.min(18, (f.pts - p.pts) * 2.5)) * Math.PI / 180;
    const ouro = "#e5a93c", ouroE = "#8a5c12", ouroC = "#ffd27a", corda = "#c9b48a", k = "#1a0f08";
    g.rect(cx - 1, cy, 3, 28, ouroE).rect(cx - 1, cy, 1, 28, ouroC).rect(cx, cy, 1, 28, ouro);
    g.rect(cx - 6, 36, 13, 2, ouro).rect(cx - 10, 38, 21, 2, ouroE).rect(cx - 6, 36, 13, 1, ouroC);
    g.desenho(["..k..", ".kGk.", "kGGgk"], { k, G: ouroC, g: ouro }, cx - 2, cy - 4);
    const xe = cx - L * Math.cos(a), ye = cy - L * Math.sin(a), xd = cx + L * Math.cos(a), yd = cy + L * Math.sin(a);
    g.linha(xe, ye, xd, yd, ouroE, 2).linha(xe, ye, xd, yd, ouro, 1);
    const prato = (x, y, cor, corE) => {
      x = Math.round(x); y = Math.round(y);
      g.linha(x, y, x - 8, y + 13, corda).linha(x, y, x + 8, y + 13, corda);
      g.rect(x - 10, y + 14, 21, 1, k).rect(x - 9, y + 15, 19, 1, cor).rect(x - 8, y + 16, 17, 1, corE).rect(x - 6, y + 17, 13, 1, k);
      g.rect(x - 1, y - 1, 3, 2, ouroC);
    };
    prato(xe, ye, "#4f9a4a", "#2c5e29");
    prato(xd, yd, "#c8463a", "#7a1510");
    g.rect(cx - 1, cy - 1, 3, 3, ouroC).set(cx, cy, k);
    return g.svg("gd-balanca", `Prestígio ${p.nivel}, má fama ${f.nivel}`);
  }

  const pips = (n, max, cls = "") => `<span class="gd-pips ${cls}" aria-label="${n} de ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
  const estrelas = (d) => (d ? `<span class="gd-dif" title="Dificuldade ${d} de 5">${pips(d, 5, "dif")}</span>` : "");

  function cabeca(eyebrow, titulo, descricao = "", acoes = "") {
    return `<div class="gd-cabeca"><div><span class="eyebrow">${eyebrow}</span><h2>${titulo}</h2><div class="gd-fio" aria-hidden="true"><span></span></div>${descricao ? `<p class="dim">${descricao}</p>` : ""}</div>${acoes ? `<div class="gd-acoes">${acoes}</div>` : ""}</div>`;
  }

  // ---------- Barra e abas ----------
  const abaAtual = () => { const h = location.hash.slice(1); return ABAS.some(([id]) => id === h) ? h : "hall"; };

  function renderResumo() {
    const n = document.getElementById("gd-resumo");
    if (!n) return;
    const s = saldo();
    n.innerHTML = `<span>Semana <b>${E.semana}</b></span><span>Cofre <b class="${s < 0 ? "neg" : ""}">${fmt(s)}</b></span>
      <span class="gd-salvo">${esc(ui.salvo)}</span>`;
  }

  function renderAbas() {
    const atual = abaAtual();
    document.getElementById("gd-abas").innerHTML = `<div class="wrap">${ABAS.map(([id, r]) =>
      `<a href="#${id}"${id === atual ? ' class="active" aria-current="page"' : ""}>${icone(id)}<span>${r}</span></a>`).join("")}</div>`;
  }

  function render() {
    document.body.classList.toggle("gd-jogadores", !mestre());
    document.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === modo)));
    const nome = document.getElementById("gd-nome");
    if (document.activeElement !== nome) nome.value = E.nome;
    renderResumo();
    renderAbas();
    const aba = abaAtual();
    document.getElementById("gd-painel").innerHTML = (PAINEIS[aba] || PAINEIS.hall)();
    if (aba === "missoes" || aba === "hall") atualizarCronometro();
    if (aba === "sessao") atualizarEtapa();
  }

  // ---------- Hall (visão geral) ----------
  function painelHall() {
    const disp = E.aventureiros.filter((a) => a.status === "disponivel").length;
    const emMissao = E.aventureiros.filter((a) => a.status === "missao").length;
    const ms = missao(E.missaoSemana);
    const andamento = E.missoes.filter((m) => m.status === "andamento");
    const ultimo = E.relatorios[0];
    const p = rep("prestigio"), f = rep("mafama");
    return `
      ${cabeca("Visão geral", esc(E.nome), "O estado da guilda nesta semana.")}
      <div class="gd-stats">
        ${stat("Semana", E.semana)}
        ${stat("Cofre", fmt(saldo()), saldo() < 0 ? "neg" : "")}
        ${stat("Disponíveis", `${disp} / ${E.aventureiros.length}`)}
        ${stat("Em missão", emMissao)}
        ${stat("Prestígio", p.nivel, "pos")}
        ${stat("Má fama", f.nivel, "neg")}
      </div>
      <div class="gd-grid-2">
        <div class="card card-frame">
          <span class="eyebrow">Missão da semana</span>
          ${ms ? `<h3>${esc(ms.titulo)}</h3><p class="dim">${texto(ms.resumo)}</p>
            <button class="btn btn-ghost btn-small" data-acao="ver-missao" data-id="${ms.id}">Abrir missão</button>`
            : `<p class="dim">Nenhuma missão sorteada nesta semana.</p>
            <button class="btn btn-primary btn-small" data-acao="sortear-missao">Sortear missão da semana</button>`}
        </div>
        <div class="card card-frame">
          <span class="eyebrow">Em andamento</span>
          ${andamento.length ? andamento.map((m) => `<div class="gd-linha"><a href="#missoes" data-acao="ver-missao" data-id="${m.id}">${esc(m.titulo)}</a>
            <span class="dim">Líder: ${esc(nomeAv(m.lider))} · ${m.equipe.length} na equipe</span></div>`).join("") : `<p class="dim">Nenhuma equipe em campo.</p>`}
        </div>
        <div class="card card-frame">
          <span class="eyebrow">Reputação</span>
          ${medidorMini("Prestígio", p, "pos")}
          ${medidorMini("Má fama", f, "neg")}
        </div>
        <div class="card card-frame">
          <span class="eyebrow">Melhorias</span>
          ${D.melhorias.map((m) => `<div class="gd-linha"><span>${esc(m.nome)}</span>${pips(nivel(m.id), m.niveis.length)}</div>`).join("")}
          ${E.treinos.length ? `<p class="dim gd-mt">Treinando: ${E.treinos.map((t) => esc(nomeAv(t.aventureiroId))).join(", ")}</p>` : ""}
        </div>
      </div>
      <div class="card card-frame gd-mt">
        <span class="eyebrow">Último relatório</span>
        ${ultimo ? `<h3>${esc(ultimo.titulo)}</h3><p class="dim">${dataBR(ultimo.data)} · ${esc(ultimo.autor || "sem autor")}</p><p>${texto(ultimo.conclusao)}</p>`
          : `<p class="dim">Ainda não há relatórios. Ao concluir uma missão, o líder escreve o relatório.</p>`}
      </div>`;
  }

  const medidorMini = (rot, r, cls) => `<div class="gd-linha"><span>${rot}</span>${pips(r.nivel, 6, cls)}</div>`;

  // ---------- Aventureiros ----------
  function painelAventureiros() {
    const busca = ui.busca.trim().toLowerCase();
    const lista = E.aventureiros.filter((a) => (!ui.grau || a.grau === ui.grau) && (!ui.status || a.status === ui.status)
      && (!busca || `${a.nome} ${a.relato} ${a.notas}`.toLowerCase().includes(busca)));
    const graus = [...D.graus, ...new Set(E.aventureiros.map((a) => a.grau).filter((g) => !D.graus.includes(g)))];
    const grupos = graus.map((g) => [g, lista.filter((a) => a.grau === g)]).filter(([, l]) => l.length);
    return `
      ${cabeca("Hall da Guilda", "Aventureiros", "Cada aventureiro tem um grau e um custo para ser enviado em missão. O relato resume como ele trabalha em equipe.",
        `<button class="btn btn-primary btn-small" data-acao="novo-av">+ Aventureiro</button>`)}
      <div class="toolbar">
        <input class="input" type="search" placeholder="Buscar por nome ou relato" value="${esc(ui.busca)}" data-ui="busca" aria-label="Buscar aventureiro">
        <div class="chip-group">
          <button class="chip" aria-pressed="${!ui.grau}" data-acao="filtro-grau" data-v="">Todos</button>
          ${graus.map((g) => `<button class="chip" aria-pressed="${ui.grau === g}" data-acao="filtro-grau" data-v="${esc(g)}">${esc(g)}</button>`).join("")}
        </div>
        <select class="select" data-ui="status" aria-label="Filtrar por situação">
          <option value="">Qualquer situação</option>${opcoes(Object.entries(STATUS), ui.status)}
        </select>
      </div>
      ${grupos.length ? grupos.map(([g, l]) => `
        <div class="gd-grupo">
          <h3>${esc(g)} <span class="chip-n">${l.length}</span></h3>
          ${D.descricaoGraus[g] ? `<p class="dim">${esc(D.descricaoGraus[g])}</p>` : ""}
          <div class="gd-cards">${l.map(cardAv).join("")}</div>
        </div>`).join("") : vazio("Nenhum aventureiro com esses filtros.")}`;
  }

  function cardAv(a) {
    const treino = E.treinos.find((t) => t.aventureiroId === a.id);
    return `<button class="gd-av card" data-acao="editar-av" data-id="${a.id}">
      <span class="gd-av-cab">${medalha(a)}<span class="gd-av-nome"><b>${esc(a.nome)}</b><span class="gd-av-grau">${esc(a.grau)}</span></span></span>
      ${carimbo(a.status)}
      <span class="gd-av-meta"><span class="tag">${esc(a.grau)}</span>
        ${a.custo != null ? `<span class="tag tag-red">Custo ${esc(a.custo)}</span>` : `<span class="tag">Custo —</span>`}
        ${a.poder ? `<span class="tag tag-azul">Poder ${esc(a.poder)}</span>` : ""}</span>
      ${a.relato ? `<span class="gd-av-relato">${esc(a.relato)}</span>` : `<span class="gd-av-relato dim">Sem relato.</span>`}
      ${treino ? `<span class="gd-av-nota">Treinando: ${esc(treino.habilidade || "nova habilidade")}</span>` : ""}
    </button>`;
  }

  function formAv(a) {
    const novo = !a;
    a = a || { nome: "", grau: "Bronze", status: "disponivel", custo: null, poder: "", relato: "", notas: "" };
    const graus = [...new Set([...D.graus, a.grau])];
    window.abrirModal(`
      <span class="eyebrow">Aventureiro</span>
      <h2>${novo ? "Novo aventureiro" : esc(a.nome)}</h2>
      <form class="form" data-form="av" data-id="${novo ? "" : a.id}">
        <label>Nome <input class="input" name="nome" required value="${esc(a.nome)}"></label>
        <div class="gd-form-3">
          <label>Grau <select class="select" name="grau">${opcoes(graus.map((g) => [g, g]), a.grau)}</select></label>
          <label>Situação <select class="select" name="status">${opcoes(Object.entries(STATUS), a.status)}</select></label>
          <label>Custo <input class="input" name="custo" type="number" min="0" step="1" value="${a.custo ?? ""}"></label>
        </div>
        <label>Nível de poder <input class="input" name="poder" value="${esc(a.poder)}"></label>
        <label>Relato <textarea class="input" name="relato" rows="3">${esc(a.relato)}</textarea></label>
        <label>Anotações (habilidades aprendidas, itens, histórico) <textarea class="input" name="notas" rows="4">${esc(a.notas)}</textarea></label>
        <div class="gd-form-acoes">
          <button class="btn btn-primary" type="submit">Salvar</button>
          ${novo ? "" : `<button class="btn btn-ghost" type="button" data-acao="excluir-av" data-id="${a.id}">Remover da guilda</button>`}
        </div>
      </form>`);
  }

  // ---------- Missões ----------
  function painelMissoes() {
    const col = (st, titulo) => {
      const l = E.missoes.filter((m) => (Array.isArray(st) ? st.includes(m.status) : m.status === st));
      return `<div class="gd-coluna"><h3>${titulo} <span class="chip-n">${l.length}</span></h3>${l.length ? l.map(cardMissao).join("") : `<p class="empty">Nada aqui.</p>`}</div>`;
    };
    const ms = missao(E.missaoSemana);
    const comRelogio = E.missoes.filter((m) => m.relogio && m.status === "andamento");
    const rel = missao(ui.relogioId) || comRelogio[0];
    return `
      ${cabeca("Quadro de missões", "Missões", "A missão da semana é sorteada entre as disponíveis. Os jogadores escolhem o time e quem lidera.",
        `<button class="btn btn-ghost btn-small" data-acao="sortear-missao">Sortear missão da semana</button>
         <button class="btn btn-primary btn-small so-mestre" data-acao="nova-missao">+ Missão</button>`)}
      <div class="gd-grid-2">
        <div class="card card-frame gd-destaque">${selo()}
          <span class="eyebrow">Missão da semana ${E.semana}</span>
          ${ms ? `<h3>${esc(ms.titulo)}</h3><p>${texto(ms.resumo)}</p>
            <div class="gd-form-acoes">
              <button class="btn btn-ghost btn-small" data-acao="ver-missao" data-id="${ms.id}">Detalhes</button>
              ${ms.status === "disponivel" ? `<button class="btn btn-primary btn-small" data-acao="enviar-missao" data-id="${ms.id}">Montar equipe</button>` : ""}
            </div>` : `<p class="dim">Ainda não sorteada.</p>`}
        </div>
        ${rel ? painelRelogio(rel, comRelogio) : `<div class="card card-frame"><span class="eyebrow">Relógio da missão</span>
          <p class="dim">Missões com relógio (como "O sumiço de Vesúvio") contam o tempo de jogo: cada ação consome tempo e o mestre marca o que acontece a cada hora. O relógio aparece aqui quando uma delas está em andamento.</p></div>`}
      </div>
      <div class="gd-quadro">
        ${col("disponivel", "Disponíveis")}
        ${col("andamento", "Em andamento")}
        ${col(["concluida", "falhou"], "Encerradas")}
      </div>`;
  }

  function cardMissao(m) {
    return `<button class="gd-missao card${m.id === E.missaoSemana ? " semana" : ""}" data-acao="ver-missao" data-id="${m.id}">
      ${prego()}${m.id === E.missaoSemana ? selo() : ""}
      <span class="gd-av-topo"><b>${esc(m.titulo)}</b><span class="tag${m.tipo === "Secundária" ? " tag-roxo" : ""}">${esc(m.tipo)}</span></span>
      <span class="gd-av-relato">${esc(m.resumo)}</span>
      <span class="gd-av-meta">
        ${veDificuldade() && m.dificuldade ? estrelas(m.dificuldade) : ""}
        ${m.recompensa ? `<span class="tag tag-azul">${fmt(m.recompensa)}</span>` : ""}
        ${m.relogio ? `<span class="tag">Relógio</span>` : ""}
        ${m.status !== "disponivel" ? `<span class="tag ${m.status === "falhou" ? "tag-red" : ""}">${ST_MISSAO[m.status]}</span>` : ""}
        ${m.equipe.length ? `<span class="dim">${m.equipe.length} aventureiro${m.equipe.length > 1 ? "s" : ""}</span>` : ""}
      </span>
    </button>`;
  }

  function verMissao(id) {
    const m = missao(id);
    if (!m) return;
    const acoes = [];
    if (m.status === "disponivel") {
      if (E.missaoSemana !== m.id) acoes.push(`<button class="btn btn-ghost btn-small" data-acao="definir-semana" data-id="${m.id}">Tornar missão da semana</button>`);
      acoes.push(`<button class="btn btn-primary btn-small" data-acao="enviar-missao" data-id="${m.id}">Montar equipe e enviar</button>`);
    }
    if (m.status === "andamento") {
      acoes.push(`<button class="btn btn-primary btn-small" data-acao="concluir-missao" data-id="${m.id}">Encerrar missão</button>`);
      if (m.relogio) acoes.push(`<button class="btn btn-ghost btn-small" data-acao="abrir-relogio" data-id="${m.id}">Ver relógio</button>`);
    }
    if (m.status === "concluida" || m.status === "falhou") {
      const r = E.relatorios.find((x) => x.missaoId === m.id);
      acoes.push(r ? `<button class="btn btn-ghost btn-small" data-acao="ver-relatorio" data-id="${r.id}">Ver relatório</button>`
        : `<button class="btn btn-ghost btn-small" data-acao="novo-relatorio" data-missao="${m.id}">Escrever relatório</button>`);
      acoes.push(`<button class="btn btn-ghost btn-small so-mestre" data-acao="reabrir-missao" data-id="${m.id}">Reabrir</button>`);
    }
    acoes.push(`<button class="btn btn-ghost btn-small so-mestre" data-acao="editar-missao" data-id="${m.id}">Editar</button>`);
    window.abrirModal(`
      <span class="eyebrow">${esc(m.tipo)} · ${ST_MISSAO[m.status]}${m.semana ? ` · semana ${m.semana}` : ""}</span>
      <h2>${esc(m.titulo)}</h2>
      <p>${texto(m.resumo)}</p>
      ${veDetalhes() && m.detalhes ? `<div class="gd-bloco"><span class="md-rotulo">Relatório da inteligência${ocultoTag(1)}</span><p>${texto(m.detalhes)}</p></div>` : ""}
      ${!veDetalhes() && m.detalhes ? `<p class="dim gd-bloqueio">A Unidade de Inteligência traria mais detalhes sobre esta missão.</p>` : ""}
      <dl>
        ${veDificuldade() ? `<dt>Dificuldade${ocultoTag(2)}</dt><dd>${m.dificuldade ? estrelas(m.dificuldade) : "não definida"}</dd>` : ""}
        <dt>Recompensa</dt><dd>${m.recompensa ? fmt(m.recompensa) : "a combinar"}</dd>
        ${m.equipe.length ? `<dt>Equipe</dt><dd>${m.equipe.map((i) => esc(nomeAv(i)) + (i === m.lider ? " (líder)" : "")).join(", ")}</dd>
          <dt>Custo da equipe</dt><dd>${fmt(custoEquipe(m.equipe))}</dd>` : ""}
        ${m.resultado ? `<dt>Resultado</dt><dd>${RESULTADOS[m.resultado] || esc(m.resultado)}</dd>` : ""}
      </dl>
      ${mestre() && m.segredo ? `<div class="gd-bloco gd-segredo"><span class="md-rotulo">Só o mestre vê</span><p>${texto(m.segredo)}</p></div>` : ""}
      <div class="gd-form-acoes">${acoes.join("")}</div>`, { largo: true });
  }

  function formMissao(m) {
    const novo = !m;
    m = m || { titulo: "", tipo: "Secundária", resumo: "", detalhes: "", dificuldade: null, segredo: "", recompensa: null, relogio: null, marcos: [] };
    window.abrirModal(`
      <span class="eyebrow">Missão</span><h2>${novo ? "Nova missão" : "Editar missão"}</h2>
      <form class="form" data-form="missao" data-id="${novo ? "" : m.id}">
        <label>Título <input class="input" name="titulo" required value="${esc(m.titulo)}"></label>
        <div class="gd-form-3">
          <label>Tipo <select class="select" name="tipo">${opcoes([["Básica", "Básica"], ["Secundária", "Secundária"]], m.tipo)}</select></label>
          <label>Dificuldade <select class="select" name="dificuldade">${opcoes([["", "—"], ...[1, 2, 3, 4, 5].map((n) => [n, `${n} de 5`])], m.dificuldade)}</select></label>
          <label>Recompensa (${esc(E.moeda)}) <input class="input" name="recompensa" type="number" min="0" value="${m.recompensa ?? ""}"></label>
        </div>
        <label>O que chega à guilda (todos veem) <textarea class="input" name="resumo" rows="3">${esc(m.resumo)}</textarea></label>
        <label>Detalhes (liberados pela Unidade de Inteligência 1) <textarea class="input" name="detalhes" rows="3">${esc(m.detalhes)}</textarea></label>
        <label>Segredos do mestre <textarea class="input" name="segredo" rows="5">${esc(m.segredo)}</textarea></label>
        <label class="gd-check"><input type="checkbox" name="relogio"${m.relogio ? " checked" : ""}> Missão com relógio (cada ação consome tempo de jogo)</label>
        <label>Marcos do relógio — um por linha, "horas | o que acontece" (ex.: <code>6 | O dragão é levado para a caverna</code>)
          <textarea class="input" name="marcos" rows="3">${esc((m.marcos || []).map((k) => `${k.horas} | ${k.texto}`).join("\n"))}</textarea></label>
        <div class="gd-form-acoes">
          <button class="btn btn-primary" type="submit">Salvar</button>
          ${novo ? "" : `<button class="btn btn-ghost" type="button" data-acao="excluir-missao" data-id="${m.id}">Excluir missão</button>`}
        </div>
      </form>`, { largo: true });
  }

  function formEnviar(id) {
    const m = missao(id);
    const livres = E.aventureiros.filter((a) => a.status === "disponivel");
    window.abrirModal(`
      <span class="eyebrow">Montar equipe</span><h2>${esc(m.titulo)}</h2>
      <p class="dim">Escolha quem vai e quem lidera. Só aparecem aventureiros disponíveis${nivel("treinamento") ? "; quem ficar pode ir para a Sala de Treinamento (aba Melhorias)" : ""}.</p>
      <form class="form" data-form="enviar" data-id="${m.id}">
        ${livres.length ? `<div class="gd-escolha">${livres.map((a) => `
          <label class="gd-check"><input type="checkbox" name="equipe" value="${a.id}" data-custo="${num(a.custo)}">
            <span><b>${esc(a.nome)}</b> <span class="dim">${esc(a.grau)} · custo ${a.custo ?? "—"}</span></span></label>`).join("")}</div>`
          : `<p class="empty">Nenhum aventureiro disponível.</p>`}
        <label>Líder da missão <select class="select" name="lider" required><option value="">Escolha a equipe primeiro</option></select></label>
        <p class="gd-total">Custo da equipe: <b data-total>0</b> ${esc(E.moeda)}</p>
        <label class="gd-check"><input type="checkbox" name="debitar" checked> Debitar o custo da equipe do cofre</label>
        <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Enviar equipe</button></div>
      </form>`, { largo: true });
  }

  function atualizarEnvio(form) {
    const marcados = [...form.querySelectorAll('input[name="equipe"]:checked')];
    form.querySelector("[data-total]").textContent = marcados.reduce((s, c) => s + num(c.dataset.custo), 0).toLocaleString("pt-BR");
    const sel = form.querySelector('select[name="lider"]');
    const atual = sel.value;
    sel.innerHTML = marcados.length ? `<option value="">Escolha o líder</option>` + marcados.map((c) => `<option value="${c.value}"${c.value === atual ? " selected" : ""}>${esc(nomeAv(c.value))}</option>`).join("")
      : `<option value="">Escolha a equipe primeiro</option>`;
  }

  function formConcluir(id) {
    const m = missao(id);
    window.abrirModal(`
      <span class="eyebrow">Encerrar missão</span><h2>${esc(m.titulo)}</h2>
      <form class="form" data-form="concluir" data-id="${m.id}">
        <div class="chip-group">${Object.entries(RESULTADOS).map(([v, r], i) =>
          `<label class="chip-radio"><input type="radio" name="resultado" value="${v}"${i === 0 ? " checked" : ""}><span>${r}</span></label>`).join("")}</div>
        <div class="gd-form-3">
          <label>Recompensa recebida (${esc(E.moeda)}) <input class="input" name="recompensa" type="number" min="0" value="${m.recompensa ?? ""}"></label>
          <label>Prestígio (+/-) <input class="input" name="prestigio" type="number" value="0"></label>
          <label>Má fama (+/-) <input class="input" name="mafama" type="number" value="0"></label>
        </div>
        ${m.equipe.length ? `<fieldset class="gd-fieldset"><legend>Quem voltou ferido?</legend><div class="gd-escolha">${m.equipe.map((i) =>
          `<label class="gd-check"><input type="checkbox" name="feridos" value="${i}"> ${esc(nomeAv(i))}</label>`).join("")}</div></fieldset>` : ""}
        ${E.treinos.length ? `<label class="gd-check"><input type="checkbox" name="treinos" checked> Concluir os treinos da Sala de Treinamento (${E.treinos.length})</label>` : ""}
        <label class="gd-check"><input type="checkbox" name="relatorio" checked> Registrar o relatório, escrito pelo líder (${esc(nomeAv(m.lider))})</label>
        <label>Conclusão do relatório <textarea class="input" name="conclusao" rows="4" placeholder="O que aconteceu, o que foi descoberto, o que ficou pendente"></textarea></label>
        <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Encerrar</button></div>
      </form>`, { largo: true });
  }

  // ---------- Relógio da missão ----------
  const relogioTxt = (r) => {
    const total = r.inicioHora * 60 + r.minutos;
    const dia = Math.floor(total / 1440) + 1, min = total % 1440;
    return `Dia ${dia} · ${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  };
  const duracao = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`; };
  const crono = { rodando: false, inicio: 0, acumulado: 0, timer: null };

  function painelRelogio(m, todas) {
    const r = m.relogio;
    const horas = r.minutos / 60;
    const marcos = [...(m.marcos || [])].sort((a, b) => a.horas - b.horas);
    return `<div class="card card-frame gd-relogio">
      <span class="eyebrow">Relógio da missão</span>
      ${todas.length > 1 ? `<select class="select" data-ui="relogioId" aria-label="Missão do relógio">${opcoes(todas.map((x) => [x.id, x.titulo]), m.id)}</select>` : `<h3>${esc(m.titulo)}</h3>`}
      <div class="gd-relogio-face">${mostrador(r)}<div class="gd-hora">${relogioTxt(r)}</div></div>
      <p class="dim">Tempo decorrido: ${duracao(r.minutos)}</p>
      <div class="gd-form-acoes">
        ${[10, 30, 60, 240].map((x) => `<button class="btn btn-ghost btn-small" data-acao="relogio-mais" data-id="${m.id}" data-min="${x}">+${duracao(x)}</button>`).join("")}
        <button class="btn btn-ghost btn-small" data-acao="relogio-desfazer" data-id="${m.id}"${r.log.length ? "" : " disabled"}>Desfazer</button>
      </div>
      <form class="gd-inline" data-form="relogio-acao" data-id="${m.id}">
        <input class="input" name="descricao" placeholder="Ação (ex.: investigar as marcas de garra)" aria-label="Ação">
        <input class="input gd-curto" name="minutos" type="number" min="1" value="30" aria-label="Minutos">
        <button class="btn btn-primary btn-small" type="submit">Registrar</button>
      </form>
      <div class="gd-crono">
        <span>Combate cronometrado</span><b id="gd-crono">00:00</b>
        <button class="btn btn-ghost btn-small" data-acao="crono-alternar">${crono.rodando ? "Pausar" : "Iniciar"}</button>
        <button class="btn btn-ghost btn-small" data-acao="crono-zerar">Zerar</button>
        <button class="btn btn-ghost btn-small" data-acao="crono-lancar" data-id="${m.id}">Lançar no relógio</button>
      </div>
      ${marcos.length ? `<div class="so-mestre gd-marcos"><span class="md-rotulo">Marcos (só o mestre vê)</span>${marcos.map((k) =>
        `<div class="gd-marco${horas >= k.horas ? " ok" : ""}"><b>${k.horas} h</b> ${esc(k.texto)}</div>`).join("")}</div>` : ""}
      ${r.log.length ? `<ol class="gd-log" reversed>${[...r.log].reverse().slice(0, 12).map((l) =>
        `<li><b>+${duracao(l.min)}</b> ${esc(l.texto || "tempo passou")}</li>`).join("")}</ol>` : ""}
      <label class="so-mestre gd-mt">Hora de início <input class="input gd-curto" type="number" min="0" max="23" data-bind="missoes.${E.missoes.indexOf(m)}.relogio.inicioHora" data-num data-rerender value="${r.inicioHora}"></label>
    </div>`;
  }

  const cronoSeg = () => Math.floor((crono.acumulado + (crono.rodando ? Date.now() - crono.inicio : 0)) / 1000);
  function atualizarCronometro() {
    const el = document.getElementById("gd-crono");
    if (!el) return;
    const s = cronoSeg();
    el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }
  setInterval(atualizarCronometro, 500);

  function avancarRelogio(id, min, textoAcao) {
    mudar(() => {
      const m = missao(id);
      if (!m?.relogio || !min) return;
      m.relogio.minutos += min;
      m.relogio.log.push({ min, texto: textoAcao || "" });
    });
  }

  // ---------- Cofre ----------
  function painelCofre() {
    const ls = E.cofre.lancamentos;
    const filtrados = ui.categoria ? ls.filter((l) => l.categoria === ui.categoria) : ls;
    const entradas = ls.filter((l) => l.tipo === "entrada").reduce((s, l) => s + num(l.valor), 0);
    const saidas = ls.filter((l) => l.tipo === "saida").reduce((s, l) => s + num(l.valor), 0);
    const gastoSemana = ls.filter((l) => l.tipo === "saida" && l.semana === E.semana).reduce((s, l) => s + num(l.valor), 0);
    const orc = num(E.cofre.orcamentoSemana);
    const faixas = D.graus.map((g) => {
      const cs = E.aventureiros.filter((a) => a.grau === g && a.custo != null).map((a) => num(a.custo));
      return cs.length ? [g, Math.min(...cs), Math.max(...cs)] : null;
    }).filter(Boolean);
    return `
      ${cabeca("Hall da Guilda", "Cofre da Guilda", "Tabela de custos, orçamento e registro de tudo que entra e sai.")}
      <div class="gd-stats">
        ${stat("Saldo", fmt(saldo()), saldo() < 0 ? "neg" : "")}
        ${stat("Entradas", fmt(entradas), "pos")}
        ${stat("Saídas", fmt(saidas), "neg")}
        ${stat(`Gasto na semana ${E.semana}`, orc ? `${fmt(gastoSemana)} de ${fmt(orc)}` : fmt(gastoSemana), orc && gastoSemana > orc ? "neg" : "")}
      </div>
      <div class="gd-grid-cofre">
        <div>
          <form class="card card-frame form gd-lancar" data-form="lancamento">
            <span class="eyebrow">Novo lançamento</span>
            <div class="gd-form-4">
              <label>Tipo <select class="select" name="tipo"><option value="saida">Saída</option><option value="entrada">Entrada</option></select></label>
              <label>Valor <input class="input" name="valor" type="number" min="0" step="any" required></label>
              <label>Categoria <select class="select" name="categoria">${opcoes(CATEGORIAS.map((c) => [c, c]), "Outros")}</select></label>
              <label>Descrição <input class="input" name="descricao" required></label>
            </div>
            <div class="gd-form-acoes"><button class="btn btn-primary btn-small" type="submit">Lançar</button></div>
          </form>
          <div class="chip-group gd-mt">
            <button class="chip" aria-pressed="${!ui.categoria}" data-acao="filtro-cat" data-v="">Tudo</button>
            ${CATEGORIAS.map((c) => `<button class="chip" aria-pressed="${ui.categoria === c}" data-acao="filtro-cat" data-v="${c}">${c}</button>`).join("")}
          </div>
          ${filtrados.length ? `<div class="tabela-rolagem"><table class="tabela gd-tabela">
            <thead><tr><th>Semana</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th></th></tr></thead>
            <tbody>${filtrados.map((l) => `<tr>
              <td>${l.semana}</td><td>${esc(l.descricao)}<br><span class="dim">${dataBR(l.data)}</span></td><td>${esc(l.categoria)}</td>
              <td class="num ${l.tipo === "entrada" ? "pos" : "neg"}">${l.tipo === "entrada" ? "+" : "-"}${fmt(l.valor)}</td>
              <td><button class="gd-x" data-acao="excluir-lancamento" data-id="${l.id}" aria-label="Apagar lançamento" title="Apagar lançamento">×</button></td>
            </tr>`).join("")}</tbody></table></div>` : vazio("Nenhum lançamento ainda.")}
        </div>
        <aside class="card card-frame">
          <span class="eyebrow">Tabela de custos</span>
          <h3>Salários por semana</h3>
          ${E.funcionarios.some((f) => num(f.salario)) ? `<ul class="gd-lista">${E.funcionarios.filter((f) => num(f.salario)).map((f) =>
            `<li><span>${esc(f.nome || f.cargo)}</span><b>${fmt(f.salario)}</b></li>`).join("")}<li class="total"><span>Total</span><b>${fmt(salarios())}</b></li></ul>`
            : `<p class="dim">Defina os salários na aba Funcionários. Eles são pagos ao avançar a semana.</p>`}
          <h3>Custo dos aventureiros</h3>
          <ul class="gd-lista">${faixas.map(([g, a, b]) => `<li><span>${esc(g)}</span><b>${a === b ? a : `${a}–${b}`}</b></li>`).join("")}</ul>
          <h3>Próximas melhorias</h3>
          <ul class="gd-lista">${D.melhorias.map((m) => {
            const n = nivel(m.id);
            return `<li><span>${esc(m.nome)}</span><b>${n >= m.niveis.length ? "completa" : fmt(E.custosMelhorias[m.id]?.[n])}</b></li>`;
          }).join("")}</ul>
          <div class="so-mestre gd-ajustes">
            <span class="md-rotulo">Ajustes do mestre</span>
            <label>Saldo inicial <input class="input" type="number" data-bind="cofre.saldoInicial" data-num data-rerender value="${num(E.cofre.saldoInicial)}"></label>
            <label>Orçamento por semana <input class="input" type="number" min="0" data-bind="cofre.orcamentoSemana" data-num data-rerender value="${num(E.cofre.orcamentoSemana)}"></label>
            <label>Moeda <input class="input" data-bind="moeda" data-rerender value="${esc(E.moeda)}" maxlength="12"></label>
          </div>
        </aside>
      </div>`;
  }

  // ---------- Melhorias ----------
  function painelMelhorias() {
    return `
      ${cabeca("Hall da Guilda", "Melhorias", "Cada melhoria é construída nível a nível com dinheiro do cofre. O mestre define o custo de cada nível.")}
      <div class="gd-cards gd-cards-largos">${D.melhorias.map(cardMelhoria).join("")}</div>
      ${painelTreino()}`;
  }

  function cardMelhoria(m) {
    const n = nivel(m.id);
    const custos = E.custosMelhorias[m.id] || [];
    const prox = n < m.niveis.length ? num(custos[n]) : null;
    return `<div class="card card-frame gd-melhoria">
      <div class="gd-av-topo"><span class="gd-melhoria-ico">${icone(m.id)}</span><h3>${esc(m.nome)}</h3>${pips(n, m.niveis.length)}</div>
      <p class="dim">${esc(m.descricao)}</p>
      <ol class="gd-niveis">${m.niveis.map((t, i) => `<li class="${i < n ? "feito" : i === n ? "prox" : ""}">
        <span><b>Nível ${i + 1}</b> ${esc(t)}</span>
        <span class="gd-custo">${mestre()
          ? `<input class="input gd-curto" type="number" min="0" aria-label="Custo do nível ${i + 1}" data-bind="custosMelhorias.${m.id}.${i}" data-num data-rerender value="${num(custos[i])}">`
          : fmt(custos[i])}</span>
      </li>`).join("")}</ol>
      <div class="gd-form-acoes">
        ${prox != null ? `<button class="btn btn-primary btn-small" data-acao="construir" data-id="${m.id}">Construir nível ${n + 1} · ${fmt(prox)}</button>` : `<span class="tag tag-azul">Completa</span>`}
        ${n > 0 ? `<button class="btn btn-ghost btn-small so-mestre" data-acao="rebaixar" data-id="${m.id}">Remover nível</button>` : ""}
      </div>
    </div>`;
  }

  function painelTreino() {
    const vagas = nivel("treinamento");
    const livres = E.aventureiros.filter((a) => a.status === "disponivel");
    return `<div class="card card-frame gd-mt">
      <span class="eyebrow">Sala de Treinamento</span>
      <h3>Treinos em andamento <span class="chip-n">${E.treinos.length} / ${vagas}</span></h3>
      ${!vagas ? `<p class="dim">Construa a Sala de Treinamento para deixar aventureiros aprendendo uma nova habilidade enquanto a equipe está em missão.</p>` : `
        <p class="dim">Aventureiros deixados aqui durante a missão podem aprender uma nova habilidade. Os treinos terminam junto com a missão (ou à mão).</p>
        ${E.treinos.length ? `<ul class="gd-lista">${E.treinos.map((t) => `<li><span><b>${esc(nomeAv(t.aventureiroId))}</b> — ${esc(t.habilidade || "habilidade a definir")} <span class="dim">(desde a semana ${t.semana})</span></span>
          <span><button class="btn btn-ghost btn-small" data-acao="concluir-treino" data-id="${t.id}">Concluir</button>
          <button class="gd-x" data-acao="cancelar-treino" data-id="${t.id}" aria-label="Cancelar treino" title="Cancelar treino">×</button></span></li>`).join("")}</ul>` : ""}
        ${E.treinos.length < vagas ? `<form class="gd-inline" data-form="treino">
          <select class="select" name="aventureiro" required aria-label="Aventureiro"><option value="">Aventureiro disponível…</option>${opcoes(livres.map((a) => [a.id, `${a.nome} (${a.grau})`]))}</select>
          <input class="input" name="habilidade" placeholder="Habilidade que vai aprender" aria-label="Habilidade">
          <button class="btn btn-primary btn-small" type="submit">Começar treino</button>
        </form>` : `<p class="dim">Todas as vagas ocupadas.</p>`}`}
    </div>`;
  }

  function concluirTreino(t) {
    const a = av(t.aventureiroId);
    if (a) {
      a.notas = `${a.notas ? a.notas + "\n" : ""}Aprendeu: ${t.habilidade || "nova habilidade"} (semana ${E.semana})`;
      if (a.status === "treinando") a.status = "disponivel";
    }
    E.treinos = E.treinos.filter((x) => x.id !== t.id);
  }

  // ---------- Lojas ----------
  function painelLojas() {
    const magia = nivel("magia");
    const bloqueio = (msg) => `<p class="dim gd-bloqueio">${msg}</p>`;
    return `
      ${cabeca("Hall da Guilda", "Lojas e armazém", "As vendas entram no cofre; repor estoque sai dele.")}
      ${tabelaLoja("basica", "Loja de Itens Básicos", "Onde os aventureiros compram itens básicos por um preço acessível.")}
      ${magia >= 1 ? tabelaLoja("magica", "Loja de Itens Mágicos", "Aberta pela Sala de Magia (nível 1).")
        : `<div class="card card-frame gd-mt"><span class="eyebrow">Loja de Itens Mágicos</span>${bloqueio("Construa a Sala de Magia (nível 1) para abrir a loja de itens mágicos.")}</div>`}
      ${magia >= 2 ? painelArmazem()
        : `<div class="card card-frame gd-mt"><span class="eyebrow">Armazém de Itens Mágicos</span>${bloqueio("Construa a Sala de Magia (nível 2) para guardar itens mágicos da guilda.")}</div>`}`;
  }

  function tabelaLoja(tipo, titulo, desc) {
    const itens = E.lojas[tipo] || [];
    return `<div class="card card-frame gd-mt">
      <div class="gd-av-topo"><div><span class="eyebrow">${titulo}</span><p class="dim">${desc}</p></div>
        ${window.AsterDB?.ativo ? `<button class="btn btn-ghost btn-small" data-acao="catalogo-itens" data-destino="${tipo}">Adicionar do catálogo</button>` : ""}</div>
      ${itens.length ? `<div class="tabela-rolagem"><table class="tabela gd-tabela">
        <thead><tr><th>Item</th><th class="num">Preço</th><th class="num">Estoque</th><th></th></tr></thead>
        <tbody>${itens.map((it) => `<tr>
          <td><b>${esc(it.nome)}</b>${it.notas ? `<br><span class="dim">${esc(it.notas)}</span>` : ""}</td>
          <td class="num">${fmt(it.preco)}</td><td class="num${num(it.estoque) <= 0 ? " neg" : ""}">${num(it.estoque)}</td>
          <td class="gd-td-acoes"><button class="btn btn-ghost btn-small" data-acao="vender" data-loja="${tipo}" data-id="${it.id}"${num(it.estoque) > 0 ? "" : " disabled"}>Vender</button>
            <button class="btn btn-ghost btn-small" data-acao="repor" data-loja="${tipo}" data-id="${it.id}">Repor</button>
            <button class="gd-x" data-acao="excluir-item" data-loja="${tipo}" data-id="${it.id}" aria-label="Tirar da loja" title="Tirar da loja">×</button></td>
        </tr>`).join("")}</tbody></table></div>` : vazio("A loja ainda não tem itens.")}
      <form class="gd-inline" data-form="item-loja" data-loja="${tipo}">
        <input class="input" name="nome" placeholder="Nome do item" required aria-label="Nome do item">
        <input class="input gd-curto" name="preco" type="number" min="0" step="any" placeholder="Preço" aria-label="Preço">
        <input class="input gd-curto" name="estoque" type="number" min="0" placeholder="Estoque" aria-label="Estoque">
        <button class="btn btn-primary btn-small" type="submit">Adicionar</button>
      </form>
    </div>`;
  }

  function painelArmazem() {
    return `<div class="card card-frame gd-mt">
      <span class="eyebrow">Armazém de Itens Mágicos</span>
      <p class="dim">Itens mágicos que pertencem à guilda. Entregue a um aventureiro para que ele os leve à missão.</p>
      ${E.armazem.length ? `<div class="tabela-rolagem"><table class="tabela gd-tabela">
        <thead><tr><th>Item</th><th class="num">Qtd.</th><th></th></tr></thead>
        <tbody>${E.armazem.map((it) => `<tr>
          <td><b>${esc(it.nome)}</b>${it.notas ? `<br><span class="dim">${esc(it.notas)}</span>` : ""}</td><td class="num">${num(it.qtd)}</td>
          <td class="gd-td-acoes"><button class="btn btn-ghost btn-small" data-acao="entregar" data-id="${it.id}"${num(it.qtd) > 0 ? "" : " disabled"}>Entregar</button>
            <button class="btn btn-ghost btn-small" data-acao="armazem-mais" data-id="${it.id}">+1</button>
            <button class="gd-x" data-acao="excluir-armazem" data-id="${it.id}" aria-label="Tirar do armazém" title="Tirar do armazém">×</button></td>
        </tr>`).join("")}</tbody></table></div>` : vazio("O armazém está vazio.")}
      <form class="gd-inline" data-form="item-armazem">
        <input class="input" name="nome" placeholder="Item mágico" required aria-label="Item mágico">
        <input class="input gd-curto" name="qtd" type="number" min="1" value="1" aria-label="Quantidade">
        <input class="input" name="notas" placeholder="Origem / observações" aria-label="Observações">
        <button class="btn btn-primary btn-small" type="submit">Guardar</button>
      </form>
    </div>`;
  }

  const opcoesAv = (vazioTxt) => `<option value="">${vazioTxt}</option>${opcoes(E.aventureiros.map((a) => [a.id, a.nome]))}`;

  function formVender(loja, id) {
    const it = E.lojas[loja].find((x) => x.id === id);
    window.abrirModal(`<span class="eyebrow">Vender</span><h2>${esc(it.nome)}</h2>
      <form class="form" data-form="vender" data-loja="${loja}" data-id="${id}">
        <div class="gd-form-3">
          <label>Quantidade <input class="input" name="qtd" type="number" min="1" max="${num(it.estoque)}" value="1"></label>
          <label>Preço unitário <input class="input" name="preco" type="number" min="0" step="any" value="${num(it.preco)}"></label>
          <label>Comprador <select class="select" name="comprador">${opcoesAv("Cliente de fora")}</select></label>
        </div>
        <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Registrar venda</button></div>
      </form>`);
  }

  function formRepor(loja, id) {
    const it = E.lojas[loja].find((x) => x.id === id);
    window.abrirModal(`<span class="eyebrow">Repor estoque</span><h2>${esc(it.nome)}</h2>
      <form class="form" data-form="repor" data-loja="${loja}" data-id="${id}">
        <div class="gd-form-3">
          <label>Quantidade <input class="input" name="qtd" type="number" min="1" value="1"></label>
          <label>Custo total (${esc(E.moeda)}) <input class="input" name="custo" type="number" min="0" step="any" value="0"></label>
        </div>
        <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Repor</button></div>
      </form>`);
  }

  async function catalogoItens(destino) {
    const dlg = window.abrirModal(`<span class="eyebrow">Catálogo de itens</span><h2>Adicionar à loja</h2>
      <input class="input" type="search" placeholder="Buscar item" id="gd-cat-busca" aria-label="Buscar item">
      <div id="gd-cat-lista" class="gd-cat-lista"><p class="dim">Carregando o catálogo…</p></div>`, { largo: true });
    let itens = [];
    try { itens = await window.AsterDB.tabela("itens", "id,nome,raridade,preco_unitario,tipo"); }
    catch (e) { dlg.querySelector("#gd-cat-lista").innerHTML = `<p class="form-msg err">${esc(e.message)}</p>`; return; }
    const desenhar = () => {
      const q = dlg.querySelector("#gd-cat-busca").value.trim().toLowerCase();
      const l = itens.filter((i) => !q || i.nome.toLowerCase().includes(q)).slice(0, 80);
      dlg.querySelector("#gd-cat-lista").innerHTML = l.length ? l.map((i) => `
        <button class="gd-cat-item" data-acao="add-catalogo" data-destino="${destino}" data-nome="${esc(i.nome)}" data-preco="${num(String(i.preco_unitario || "").replace(/[^\d.,]/g, ""))}">
          <b>${esc(i.nome)}</b><span class="dim">${esc([i.raridade, (i.tipo || []).join(", "), i.preco_unitario].filter(Boolean).join(" · "))}</span></button>`).join("")
        : `<p class="empty">Nenhum item encontrado.</p>`;
    };
    dlg.querySelector("#gd-cat-busca").addEventListener("input", desenhar);
    desenhar();
  }

  // ---------- Reputação ----------
  function painelReputacao() {
    const medidor = (tipo, titulo, cls, icone) => {
      const r = rep(tipo);
      const cons = E.reputacao.consequencias[tipo];
      return `<div class="card card-frame gd-medidor ${cls}">
        <div class="gd-av-topo"><h3>${icone} ${titulo}</h3><span class="gd-nivel">${r.nivel}</span></div>
        ${pips(r.nivel, 6, cls)}
        <p class="dim">${r.pts} ponto${r.pts === 1 ? "" : "s"}${r.nivel < 6 ? ` · faltam ${r.ppn - r.resto} para o nível ${r.nivel + 1}` : " · nível máximo"}</p>
        <div class="gd-bloco"><span class="md-rotulo">Efeito atual</span><p>${texto(cons[r.nivel]) || `<span class="dim">Sem efeito definido para o nível ${r.nivel}.</span>`}</p></div>
        <details class="gd-consequencias">
          <summary>Consequências por nível</summary>
          <ol start="0">${cons.map((c, i) => `<li class="${i === r.nivel ? "atual" : ""}">${mestre()
            ? `<textarea class="input" rows="2" aria-label="Nível ${i}" data-bind="reputacao.consequencias.${tipo}.${i}" placeholder="Vantagem ou desvantagem do nível ${i}">${esc(c)}</textarea>`
            : texto(c) || `<span class="dim">—</span>`}</li>`).join("")}</ol>
        </details>
      </div>`;
    };
    const ev = E.reputacao.eventos;
    return `
      ${cabeca("Hall da Guilda", "Mapa de Reputação", "Medidor de prestígio e má fama. Registre os acontecimentos e quanto cada um mexeu na opinião do povo; subir ou descer de nível libera vantagens ou desvantagens.")}
      <div class="gd-balanca-wrap">${balanca(rep("prestigio"), rep("mafama"))}</div>
      <div class="gd-grid-2">${medidor("prestigio", "Prestígio", "pos", icone("estrela"))}${medidor("mafama", "Má fama", "neg", icone("caveira"))}</div>
      <form class="card card-frame form gd-mt" data-form="evento-rep">
        <span class="eyebrow">Novo acontecimento</span>
        <div class="gd-form-4">
          <label class="gd-largo">O que aconteceu <input class="input" name="descricao" required></label>
          <label>Prestígio (+/-) <input class="input" name="prestigio" type="number" value="0"></label>
          <label>Má fama (+/-) <input class="input" name="mafama" type="number" value="0"></label>
        </div>
        <div class="gd-form-acoes"><button class="btn btn-primary btn-small" type="submit">Registrar</button>
          <label class="so-mestre gd-inline-label">Pontos por nível <input class="input gd-curto" type="number" min="1" data-bind="reputacao.pontosPorNivel" data-num data-rerender value="${E.reputacao.pontosPorNivel}"></label></div>
      </form>
      ${ev.length ? `<div class="tabela-rolagem gd-mt"><table class="tabela gd-tabela">
        <thead><tr><th>Semana</th><th>Acontecimento</th><th class="num">Prestígio</th><th class="num">Má fama</th><th></th></tr></thead>
        <tbody>${ev.map((e) => `<tr><td>${e.semana}</td><td>${esc(e.descricao)}</td>
          <td class="num ${num(e.prestigio) > 0 ? "pos" : num(e.prestigio) < 0 ? "neg" : ""}">${sinal(e.prestigio)}</td>
          <td class="num ${num(e.mafama) > 0 ? "neg" : num(e.mafama) < 0 ? "pos" : ""}">${sinal(e.mafama)}</td>
          <td><button class="gd-x" data-acao="excluir-evento" data-id="${e.id}" aria-label="Apagar acontecimento" title="Apagar">×</button></td></tr>`).join("")}</tbody>
      </table></div>` : vazio("Nenhum acontecimento registrado.")}`;
  }
  const sinal = (v) => (num(v) > 0 ? `+${num(v)}` : num(v) < 0 ? `-${Math.abs(num(v))}` : "0");

  // ---------- Relatórios ----------
  function painelRelatorios() {
    return `
      ${cabeca("Hall da Guilda", "Relatórios das missões", "O líder de cada missão apresenta o relatório no começo da sessão seguinte.",
        `<button class="btn btn-primary btn-small" data-acao="novo-relatorio">+ Relatório</button>`)}
      ${E.relatorios.length ? `<div class="tabela-rolagem"><table class="tabela gd-tabela gd-clicavel">
        <thead><tr><th>Título</th><th>Data</th><th>Autor do relato</th><th>Conclusão</th></tr></thead>
        <tbody>${E.relatorios.map((r) => `<tr data-acao="ver-relatorio" data-id="${r.id}" tabindex="0">
          <th>${esc(r.titulo)}</th><td>${dataBR(r.data)}</td><td>${esc(r.autor)}</td><td class="gd-corta">${esc(r.conclusao)}</td></tr>`).join("")}</tbody>
      </table></div>` : vazio("Nenhum relatório ainda.")}`;
  }

  function formRelatorio(r, missaoId) {
    const novo = !r;
    const m = missao(missaoId);
    r = r || { titulo: m ? m.titulo : "", data: hoje(), autor: m ? nomeAv(m.lider) : "", conclusao: "", missaoId: missaoId || "" };
    window.abrirModal(`<span class="eyebrow">Relatório</span><h2>${novo ? "Novo relatório" : esc(r.titulo)}</h2>
      <form class="form" data-form="relatorio" data-id="${novo ? "" : r.id}">
        <label>Título <input class="input" name="titulo" required value="${esc(r.titulo)}"></label>
        <div class="gd-form-3">
          <label>Data do relatório <input class="input" name="data" type="date" value="${esc(r.data)}"></label>
          <label>Autor do relato <input class="input" name="autor" list="gd-nomes" value="${esc(r.autor)}"></label>
          <label>Missão <select class="select" name="missaoId">${opcoes([["", "—"], ...E.missoes.map((x) => [x.id, x.titulo])], r.missaoId)}</select></label>
        </div>
        <datalist id="gd-nomes">${E.aventureiros.map((a) => `<option value="${esc(a.nome)}">`).join("")}</datalist>
        <label>Conclusão <textarea class="input" name="conclusao" rows="6">${esc(r.conclusao)}</textarea></label>
        <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Salvar</button>
          ${novo ? "" : `<button class="btn btn-ghost" type="button" data-acao="excluir-relatorio" data-id="${r.id}">Apagar</button>`}</div>
      </form>`, { largo: true });
  }

  // ---------- Funcionários ----------
  function painelFuncionarios() {
    return `
      ${cabeca("Hall da Guilda", "Funcionários", `Quem mantém o prédio funcionando. Salários somados: ${fmt(salarios())} por semana, pagos ao avançar a semana.`,
        `<button class="btn btn-primary btn-small" data-acao="novo-funcionario">+ Funcionário</button>`)}
      <div class="tabela-rolagem"><table class="tabela gd-tabela gd-editavel">
        <thead><tr><th>Cargo</th><th>Nome</th><th class="num">Salário / semana</th><th>Observações</th><th></th></tr></thead>
        <tbody>${E.funcionarios.map((f, i) => `<tr>
          <td><input class="input" data-bind="funcionarios.${i}.cargo" value="${esc(f.cargo)}" aria-label="Cargo"></td>
          <td><input class="input" data-bind="funcionarios.${i}.nome" value="${esc(f.nome)}" placeholder="sem nome" aria-label="Nome"></td>
          <td><input class="input gd-curto" type="number" min="0" data-bind="funcionarios.${i}.salario" data-num value="${num(f.salario)}" aria-label="Salário"></td>
          <td><input class="input" data-bind="funcionarios.${i}.notas" value="${esc(f.notas)}" aria-label="Observações"></td>
          <td><button class="gd-x" data-acao="excluir-funcionario" data-id="${f.id}" aria-label="Dispensar" title="Dispensar">×</button></td>
        </tr>`).join("")}</tbody>
      </table></div>`;
  }

  // ---------- Sessão ----------
  function painelSessao() {
    const s = E.sessao;
    const ultimaMissao = E.missoes.filter((m) => m.status === "concluida" || m.status === "falhou").sort((a, b) => (b.semana || 0) - (a.semana || 0))[0];
    const ajuda = [
      ultimaMissao ? `Relatório de <b>${esc(ultimaMissao.titulo)}</b> — apresenta: <b>${esc(nomeAv(ultimaMissao.lider))}</b>. <a href="#relatorios">Relatórios</a>` : "Sem missão anterior para relatar.",
      `<button class="btn btn-ghost btn-small" data-acao="sortear-missao">Sortear missão da semana</button>`,
      `<a href="#missoes">Abrir o quadro de missões</a> para montar o time e escolher o líder.`,
      `<a href="#melhorias">Melhorias</a> · <a href="#lojas">Lojas</a> · <a href="#cofre">Cofre</a>`,
      `<a href="#missoes">Relógio da missão</a> e cronômetro de combate.`,
    ];
    return `
      ${cabeca("Formato da sessão", "Roteiro da sessão", "As cinco etapas de cada encontro, com o tempo planejado.",
        s.etapa == null ? `<button class="btn btn-primary btn-small" data-acao="sessao-iniciar">Começar sessão</button>`
          : `<button class="btn btn-ghost btn-small" data-acao="sessao-encerrar">Encerrar sessão</button>`)}
      <ol class="gd-etapas">${D.etapas.map((e, i) => `<li class="${s.etapa === i ? "atual" : s.etapa != null && i < s.etapa ? "feita" : ""}">
        <span class="gd-vela" aria-hidden="true"><i>${s.etapa === i ? chama() : ""}</i></span>
        <div class="gd-av-topo"><h3>${["I", "II", "III", "IV", "V"][i]}. ${esc(e.titulo)}</h3>
          ${e.minutos ? `<span class="tag">${e.minutos[0]}–${e.minutos[1]} min</span>` : ""}</div>
        <p class="dim">${esc(e.texto)}</p>
        <p class="gd-ajuda">${ajuda[i]}</p>
        ${s.etapa === i ? `<div class="gd-form-acoes"><b class="gd-tempo" id="gd-etapa-tempo" data-max="${e.minutos ? e.minutos[1] : ""}">00:00</b>
          ${i < D.etapas.length - 1 ? `<button class="btn btn-primary btn-small" data-acao="sessao-proxima">Próxima etapa</button>` : ""}</div>` : ""}
      </li>`).join("")}</ol>
      <div class="card card-frame gd-mt so-mestre">
        <span class="eyebrow">Só o mestre vê</span>
        <h3>Eventos aleatórios</h3>
        <p class="dim">Acontecimentos que podem surgir na recapitulação, trazendo decisões e missões secundárias. Sorteie um ou escolha.</p>
        ${E.eventosAleatorios.length ? `<ol class="gd-lista gd-eventos">${E.eventosAleatorios.map((t, i) => `<li><span>${esc(t)}</span>
          <button class="gd-x" data-acao="excluir-aleatorio" data-i="${i}" aria-label="Tirar da tabela" title="Tirar da tabela">×</button></li>`).join("")}</ol>` : vazio("A tabela está vazia.")}
        <form class="gd-inline" data-form="aleatorio">
          <input class="input" name="texto" placeholder="Novo evento (ex.: um nobre pede escolta até a capital)" required aria-label="Novo evento">
          <button class="btn btn-ghost btn-small" type="submit">Adicionar</button>
          <button class="btn btn-primary btn-small" type="button" data-acao="sortear-aleatorio"${E.eventosAleatorios.length ? "" : " disabled"}>Sortear evento</button>
        </form>
      </div>`;
  }

  function atualizarEtapa() {
    const el = document.getElementById("gd-etapa-tempo");
    if (!el || !E.sessao.inicio) return;
    const s = Math.floor((Date.now() - E.sessao.inicio) / 1000);
    el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    el.classList.toggle("neg", !!el.dataset.max && s / 60 > num(el.dataset.max));
  }
  setInterval(atualizarEtapa, 1000);

  function avancarSemana() {
    const sal = salarios();
    const andamento = E.missoes.filter((m) => m.status === "andamento");
    window.abrirModal(`<span class="eyebrow">Da semana ${E.semana} para a ${E.semana + 1}</span><h2>Avançar a semana</h2>
      <ul class="gd-lista">
        <li><span>Salários dos funcionários</span><b>${sal ? "-" + fmt(sal) : "nenhum"}</b></li>
        <li><span>Saldo depois</span><b>${fmt(saldo() - sal)}</b></li>
        <li><span>Missão da semana</span><b>volta a ser sorteada</b></li>
        ${andamento.length ? `<li><span>Missões em andamento</span><b>${andamento.length} continuam</b></li>` : ""}
        ${E.treinos.length ? `<li><span>Treinos</span><b>${E.treinos.length} continuam</b></li>` : ""}
      </ul>
      <div class="gd-form-acoes"><button class="btn btn-primary" data-acao="confirmar-semana" data-close>Avançar</button>
        <button class="btn btn-ghost" data-close>Cancelar</button></div>`);
  }

  // ---------- Ações ----------
  const ACOES = {
    "filtro-grau": (el) => { ui.grau = el.dataset.v; render(); },
    "filtro-cat": (el) => { ui.categoria = el.dataset.v; render(); },
    "novo-av": () => formAv(null),
    "editar-av": (el) => formAv(av(el.dataset.id)),
    "excluir-av": (el) => {
      if (!confirm("Remover este aventureiro da guilda?")) return;
      fecharModal();
      mudar(() => {
        E.aventureiros = E.aventureiros.filter((a) => a.id !== el.dataset.id);
        E.treinos = E.treinos.filter((t) => t.aventureiroId !== el.dataset.id);
      });
    },
    "sortear-missao": () => {
      const pool = E.missoes.filter((m) => m.status === "disponivel");
      if (!pool.length) { alert("Não há missões disponíveis no quadro."); return; }
      const basicas = pool.filter((m) => m.tipo === "Básica");
      const lista = basicas.length ? basicas : pool;
      const m = lista[Math.floor(Math.random() * lista.length)];
      mudar(() => { E.missaoSemana = m.id; });
      verMissao(m.id);
    },
    "definir-semana": (el) => { mudar(() => { E.missaoSemana = el.dataset.id; }); verMissao(el.dataset.id); },
    "ver-missao": (el) => verMissao(el.dataset.id),
    "nova-missao": () => formMissao(null),
    "editar-missao": (el) => formMissao(missao(el.dataset.id)),
    "excluir-missao": (el) => {
      if (!confirm("Excluir esta missão do quadro?")) return;
      fecharModal();
      mudar(() => {
        E.missoes = E.missoes.filter((m) => m.id !== el.dataset.id);
        if (E.missaoSemana === el.dataset.id) E.missaoSemana = null;
      });
    },
    "enviar-missao": (el) => formEnviar(el.dataset.id),
    "concluir-missao": (el) => formConcluir(el.dataset.id),
    "reabrir-missao": (el) => {
      fecharModal();
      mudar(() => { const m = missao(el.dataset.id); m.status = "disponivel"; m.resultado = ""; m.equipe = []; m.lider = null; });
    },
    "abrir-relogio": (el) => { ui.relogioId = el.dataset.id; fecharModal(); location.hash = "missoes"; render(); },
    "relogio-mais": (el) => avancarRelogio(el.dataset.id, num(el.dataset.min), ""),
    "relogio-desfazer": (el) => mudar(() => { const r = missao(el.dataset.id).relogio; const l = r.log.pop(); if (l) r.minutos = Math.max(0, r.minutos - l.min); }),
    "crono-alternar": () => {
      if (crono.rodando) { crono.acumulado += Date.now() - crono.inicio; crono.rodando = false; }
      else { crono.inicio = Date.now(); crono.rodando = true; }
      render();
    },
    "crono-zerar": () => { crono.rodando = false; crono.acumulado = 0; render(); },
    "crono-lancar": (el) => {
      const min = Math.max(1, Math.round(cronoSeg() / 60));
      crono.rodando = false; crono.acumulado = 0;
      avancarRelogio(el.dataset.id, min, "Combate");
    },
    "excluir-lancamento": (el) => { if (confirm("Apagar este lançamento?")) mudar(() => { E.cofre.lancamentos = E.cofre.lancamentos.filter((l) => l.id !== el.dataset.id); }); },
    "construir": (el) => {
      const m = D.melhorias.find((x) => x.id === el.dataset.id);
      const n = nivel(m.id), custo = num(E.custosMelhorias[m.id]?.[n]);
      if (custo > saldo() && !confirm(`O cofre tem ${saldo()} ${E.moeda} e a obra custa ${custo}. Construir mesmo assim (o saldo fica negativo)?`)) return;
      mudar(() => { E.melhorias[m.id] = n + 1; lancar("saida", custo, "Melhorias", `${m.nome} — nível ${n + 1}`); });
    },
    "rebaixar": (el) => { if (confirm("Remover o último nível desta melhoria? (o dinheiro não volta)")) mudar(() => { E.melhorias[el.dataset.id] = Math.max(0, nivel(el.dataset.id) - 1); }); },
    "concluir-treino": (el) => mudar(() => { const t = E.treinos.find((x) => x.id === el.dataset.id); if (t) concluirTreino(t); }),
    "cancelar-treino": (el) => mudar(() => {
      const t = E.treinos.find((x) => x.id === el.dataset.id);
      if (t && av(t.aventureiroId)?.status === "treinando") av(t.aventureiroId).status = "disponivel";
      E.treinos = E.treinos.filter((x) => x.id !== el.dataset.id);
    }),
    "vender": (el) => formVender(el.dataset.loja, el.dataset.id),
    "repor": (el) => formRepor(el.dataset.loja, el.dataset.id),
    "excluir-item": (el) => { if (confirm("Tirar este item da loja?")) mudar(() => { E.lojas[el.dataset.loja] = E.lojas[el.dataset.loja].filter((i) => i.id !== el.dataset.id); }); },
    "catalogo-itens": (el) => catalogoItens(el.dataset.destino),
    "add-catalogo": (el) => {
      mudar(() => { E.lojas[el.dataset.destino].push({ id: uid(), nome: el.dataset.nome, preco: num(el.dataset.preco), estoque: 0, notas: "" }); });
      el.disabled = true; el.classList.add("ok");
    },
    "entregar": (el) => {
      const it = E.armazem.find((x) => x.id === el.dataset.id);
      window.abrirModal(`<span class="eyebrow">Entregar item</span><h2>${esc(it.nome)}</h2>
        <form class="form" data-form="entregar" data-id="${it.id}">
          <label>Para quem <select class="select" name="aventureiro" required>${opcoesAv("Escolha o aventureiro")}</select></label>
          <div class="gd-form-acoes"><button class="btn btn-primary" type="submit">Entregar</button></div>
        </form>`);
    },
    "armazem-mais": (el) => mudar(() => { const it = E.armazem.find((x) => x.id === el.dataset.id); it.qtd = num(it.qtd) + 1; }),
    "excluir-armazem": (el) => { if (confirm("Tirar este item do armazém?")) mudar(() => { E.armazem = E.armazem.filter((i) => i.id !== el.dataset.id); }); },
    "excluir-evento": (el) => { if (confirm("Apagar este acontecimento?")) mudar(() => { E.reputacao.eventos = E.reputacao.eventos.filter((e) => e.id !== el.dataset.id); }); },
    "novo-relatorio": (el) => formRelatorio(null, el.dataset.missao),
    "ver-relatorio": (el) => formRelatorio(E.relatorios.find((r) => r.id === el.dataset.id)),
    "excluir-relatorio": (el) => {
      if (!confirm("Apagar este relatório?")) return;
      fecharModal();
      mudar(() => { E.relatorios = E.relatorios.filter((r) => r.id !== el.dataset.id); });
    },
    "novo-funcionario": () => mudar(() => { E.funcionarios.push({ id: uid(), nome: "", cargo: "Novo cargo", salario: 0, notas: "" }); }),
    "excluir-funcionario": (el) => { if (confirm("Dispensar este funcionário?")) mudar(() => { E.funcionarios = E.funcionarios.filter((f) => f.id !== el.dataset.id); }); },
    "sessao-iniciar": () => mudar(() => { E.sessao = { etapa: 0, inicio: Date.now() }; }),
    "sessao-proxima": () => mudar(() => { E.sessao = { etapa: Math.min(D.etapas.length - 1, E.sessao.etapa + 1), inicio: Date.now() }; }),
    "sessao-encerrar": () => mudar(() => { E.sessao = { etapa: null, inicio: null }; }),
    "excluir-aleatorio": (el) => mudar(() => { E.eventosAleatorios.splice(num(el.dataset.i), 1); }),
    "sortear-aleatorio": () => {
      const t = E.eventosAleatorios[Math.floor(Math.random() * E.eventosAleatorios.length)];
      window.abrirModal(`<span class="eyebrow">Evento aleatório</span><h2>${esc(t)}</h2>
        <div class="gd-form-acoes">
          <button class="btn btn-primary" data-acao="evento-vira-missao" data-texto="${esc(t)}">Criar missão secundária</button>
          <button class="btn btn-ghost" data-acao="evento-vira-rep" data-texto="${esc(t)}">Registrar na reputação</button>
        </div>`);
    },
    "evento-vira-missao": (el) => {
      const m = { id: uid(), titulo: el.dataset.texto.slice(0, 80), tipo: "Secundária", resumo: el.dataset.texto, detalhes: "", dificuldade: null, segredo: "",
        recompensa: null, relogio: null, marcos: [], status: "disponivel", equipe: [], lider: null, semana: null, resultado: "" };
      mudar(() => { E.missoes.push(m); });
      formMissao(m);
    },
    "evento-vira-rep": (el) => { fecharModal(); location.hash = "reputacao"; render(); const f = document.querySelector('[data-form="evento-rep"] [name="descricao"]'); if (f) { f.value = el.dataset.texto; f.focus(); } },
    "avancar-semana": () => avancarSemana(),
    "confirmar-semana": () => mudar(() => {
      lancar("saida", salarios(), "Salários", `Salários da semana ${E.semana}`);
      E.semana += 1;
      E.missaoSemana = null;
    }),
    "exportar": () => {
      const blob = new Blob([JSON.stringify(E, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${E.nome.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}-semana-${E.semana}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    "importar": () => document.getElementById("gd-arquivo").click(),
    "recomecar": () => {
      if (!confirm("Recomeçar a guilda do zero? Tudo o que está salvo neste navegador será substituído pelo estado inicial da campanha. Exporte antes se quiser guardar.")) return;
      E = estadoInicial(); salvar(); render();
    },
  };

  const fecharModal = () => document.querySelectorAll("dialog[open]").forEach((d) => d.close());

  // ---------- Formulários ----------
  const FORMS = {
    av: (f, d) => {
      const dados = { nome: d.get("nome").trim(), grau: d.get("grau"), status: d.get("status"), custo: numOuNulo(d.get("custo")),
        poder: d.get("poder").trim(), relato: d.get("relato").trim(), notas: d.get("notas").trim() };
      mudar(() => {
        const a = av(f.dataset.id);
        if (a) Object.assign(a, dados); else E.aventureiros.push({ id: uid(), ...dados });
      });
      fecharModal();
    },
    missao: (f, d) => {
      const marcos = d.get("marcos").split("\n").map((l) => l.split("|")).filter((p) => p.length >= 2 && p[1].trim())
        .map(([h, ...t]) => ({ horas: num(h), texto: t.join("|").trim() }));
      const dados = { titulo: d.get("titulo").trim(), tipo: d.get("tipo"), dificuldade: numOuNulo(d.get("dificuldade")), recompensa: numOuNulo(d.get("recompensa")),
        resumo: d.get("resumo").trim(), detalhes: d.get("detalhes").trim(), segredo: d.get("segredo").trim(), marcos };
      let id = f.dataset.id;
      mudar(() => {
        let m = missao(id);
        if (!m) { m = { id: uid(), status: "disponivel", equipe: [], lider: null, semana: null, resultado: "", relogio: null }; E.missoes.push(m); id = m.id; }
        Object.assign(m, dados);
        if (d.get("relogio")) m.relogio = m.relogio || novoRelogio(); else m.relogio = null;
      });
      verMissao(id);
    },
    enviar: (f, d) => {
      const equipe = d.getAll("equipe");
      if (!equipe.length) { alert("Escolha pelo menos um aventureiro."); return; }
      const lider = d.get("lider");
      if (!lider) { alert("Escolha o líder da missão."); return; }
      mudar(() => {
        const m = missao(f.dataset.id);
        Object.assign(m, { equipe, lider, status: "andamento", semana: E.semana });
        equipe.forEach((id) => { av(id).status = "missao"; });
        if (d.get("debitar")) lancar("saida", custoEquipe(equipe), "Aventureiros", `Equipe enviada: ${m.titulo}`);
        if (m.relogio) ui.relogioId = m.id;
      });
      fecharModal();
    },
    concluir: (f, d) => {
      const m = missao(f.dataset.id);
      const feridos = d.getAll("feridos");
      const resultado = d.get("resultado");
      mudar(() => {
        m.status = resultado === "falha" ? "falhou" : "concluida";
        m.resultado = resultado;
        m.equipe.forEach((id) => { const a = av(id); if (a) a.status = feridos.includes(id) ? "ferido" : "disponivel"; });
        lancar("entrada", num(d.get("recompensa")), "Missões", `Recompensa: ${m.titulo}`);
        const p = num(d.get("prestigio")), mf = num(d.get("mafama"));
        if (p || mf) E.reputacao.eventos.unshift({ id: uid(), semana: E.semana, descricao: `${m.titulo} — ${RESULTADOS[resultado]}`, prestigio: p, mafama: mf });
        if (d.get("treinos")) [...E.treinos].forEach(concluirTreino);
        if (d.get("relatorio")) E.relatorios.unshift({ id: uid(), titulo: m.titulo, data: hoje(), autor: nomeAv(m.lider), conclusao: d.get("conclusao").trim(), missaoId: m.id });
      });
      fecharModal();
    },
    "relogio-acao": (f, d) => avancarRelogio(f.dataset.id, Math.max(1, num(d.get("minutos"))), d.get("descricao").trim()),
    lancamento: (f, d) => {
      mudar(() => lancar(d.get("tipo"), num(d.get("valor")), d.get("categoria"), d.get("descricao").trim()));
    },
    treino: (f, d) => mudar(() => {
      const id = d.get("aventureiro");
      if (!id) return;
      E.treinos.push({ id: uid(), aventureiroId: id, habilidade: d.get("habilidade").trim(), semana: E.semana });
      av(id).status = "treinando";
    }),
    "item-loja": (f, d) => mudar(() => { E.lojas[f.dataset.loja].push({ id: uid(), nome: d.get("nome").trim(), preco: num(d.get("preco")), estoque: num(d.get("estoque")), notas: "" }); }),
    vender: (f, d) => {
      const it = E.lojas[f.dataset.loja].find((x) => x.id === f.dataset.id);
      const qtd = Math.min(num(it.estoque), Math.max(1, num(d.get("qtd"))));
      const a = av(d.get("comprador"));
      mudar(() => {
        it.estoque = num(it.estoque) - qtd;
        lancar("entrada", qtd * num(d.get("preco")), "Loja", `Venda: ${qtd}× ${it.nome}${a ? ` para ${a.nome}` : ""}`);
        if (a) a.notas = `${a.notas ? a.notas + "\n" : ""}Comprou ${qtd}× ${it.nome} (semana ${E.semana})`;
      });
      fecharModal();
    },
    repor: (f, d) => {
      const it = E.lojas[f.dataset.loja].find((x) => x.id === f.dataset.id);
      const qtd = Math.max(1, num(d.get("qtd")));
      mudar(() => { it.estoque = num(it.estoque) + qtd; lancar("saida", num(d.get("custo")), "Loja", `Reposição: ${qtd}× ${it.nome}`); });
      fecharModal();
    },
    "item-armazem": (f, d) => mudar(() => { E.armazem.push({ id: uid(), nome: d.get("nome").trim(), qtd: Math.max(1, num(d.get("qtd"))), notas: d.get("notas").trim() }); }),
    entregar: (f, d) => {
      const it = E.armazem.find((x) => x.id === f.dataset.id);
      const a = av(d.get("aventureiro"));
      if (!a) return;
      mudar(() => { it.qtd = Math.max(0, num(it.qtd) - 1); a.notas = `${a.notas ? a.notas + "\n" : ""}Recebeu do armazém: ${it.nome} (semana ${E.semana})`; });
      fecharModal();
    },
    "evento-rep": (f, d) => mudar(() => {
      E.reputacao.eventos.unshift({ id: uid(), semana: E.semana, descricao: d.get("descricao").trim(), prestigio: num(d.get("prestigio")), mafama: num(d.get("mafama")) });
    }),
    relatorio: (f, d) => {
      const dados = { titulo: d.get("titulo").trim(), data: d.get("data"), autor: d.get("autor").trim(), missaoId: d.get("missaoId"), conclusao: d.get("conclusao").trim() };
      mudar(() => {
        const r = E.relatorios.find((x) => x.id === f.dataset.id);
        if (r) Object.assign(r, dados); else E.relatorios.unshift({ id: uid(), ...dados });
      });
      fecharModal();
    },
    aleatorio: (f, d) => mudar(() => { E.eventosAleatorios.push(d.get("texto").trim()); }),
  };

  // Campos ligados direto ao estado: data-bind="caminho.no.estado" (data-num = número; data-rerender = redesenha).
  function gravarCaminho(caminho, valor) {
    const partes = caminho.split(".");
    let alvo = E;
    for (const p of partes.slice(0, -1)) alvo = alvo[p];
    alvo[partes.at(-1)] = valor;
  }

  // ---------- Eventos ----------
  const PAINEIS = {
    hall: painelHall, aventureiros: painelAventureiros, missoes: painelMissoes, cofre: painelCofre, melhorias: painelMelhorias,
    lojas: painelLojas, reputacao: painelReputacao, relatorios: painelRelatorios, funcionarios: painelFuncionarios, sessao: painelSessao,
  };

  document.addEventListener("click", (e) => {
    const modoBtn = e.target.closest("[data-modo]");
    if (modoBtn) { modo = modoBtn.dataset.modo; localStorage.setItem(CHAVE_MODO, modo); render(); return; }
    const el = e.target.closest("[data-acao]");
    if (!el || !ACOES[el.dataset.acao]) return;
    if (el.tagName === "A") e.preventDefault();
    ACOES[el.dataset.acao](el);
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.("tr[data-acao]");
    if (el && e.key === "Enter") ACOES[el.dataset.acao](el);
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("form[data-form]");
    if (!f || !FORMS[f.dataset.form]) return;
    e.preventDefault();
    FORMS[f.dataset.form](f, new FormData(f));
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.closest('form[data-form="enviar"]')) atualizarEnvio(el.closest("form"));
    if (el.dataset.bind) {
      gravarCaminho(el.dataset.bind, "num" in el.dataset ? num(el.value) : el.value);
      salvar();
      if ("rerender" in el.dataset) render();
    }
    if (el.dataset.ui) { ui[el.dataset.ui] = el.value; render(); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.dataset.ui === "busca") {
      ui.busca = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const n = document.querySelector('[data-ui="busca"]');
      n.focus(); n.setSelectionRange(pos, pos);
    }
  });

  document.getElementById("gd-nome").addEventListener("change", (e) => { E.nome = e.target.value.trim() || "Guilda dos Aventureiros"; salvar(); render(); });
  document.getElementById("gd-arquivo").addEventListener("change", async (e) => {
    const arq = e.target.files[0];
    e.target.value = "";
    if (!arq) return;
    try {
      const s = JSON.parse(await arq.text());
      if (!Array.isArray(s.aventureiros) || !Array.isArray(s.missoes)) throw new Error("O arquivo não é uma guilda exportada daqui.");
      if (!confirm(`Carregar "${s.nome || "guilda"}" (semana ${s.semana || "?"})? O que está salvo neste navegador será substituído.`)) return;
      E = completar(s); salvar(); render();
    } catch (err) { alert("Não foi possível abrir o arquivo: " + err.message); }
  });
  window.addEventListener("hashchange", () => { render(); window.scrollTo({ top: document.querySelector(".gd-barra").offsetTop, behavior: "smooth" }); });

  const lugarBrasao = document.getElementById("gd-brasao");
  if (lugarBrasao) lugarBrasao.innerHTML = brasao();
  render();
})();
