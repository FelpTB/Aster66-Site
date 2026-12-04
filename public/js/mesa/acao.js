/* Mesa do Mestre — ações (sem DOM).
   Modelo de uma Ação montada no Construtor (o mesmo formato que as cartas vão usar na Fase 8), formas de área,
   rolagem de dano/cura, teste de Magia e a conta do dano: Bloqueio → Bloqueio Perene → resistências (decisão 21/11).
   Exposto como window.MesaAcao. */
(function () {
  "use strict";

  const R = window.MesaRegras, G = window.MesaGeo, D = window.MesaDados;
  const clonar = (v) => JSON.parse(JSON.stringify(v));
  const n = (v) => Number(v) || 0;

  // ---------- modelo ----------
  function acaoVazia() {
    return {
      nome: "",
      tempo: "acao",                    // acao | reacao | livre | nenhum
      custo: 0,                         // Exaustão
      magia: false, attrMagia: "mente", // Magia: teste contra a Exaustão atual
      alcance: "cac",
      area: { forma: "alvo", tamanho: 3, largura: 1 }, // alvo | alvos | raioUsuario | raioPonto | quadrado | linha | cone | cena
      incluiUsuario: false,
      ataque: true, attrAcerto: "destreza", naoEsquivavel: false, golpeLimpo: false, criticoForcado: false,
      dano: { ativo: true, dados: "1d6", bonus: 0, tipo: "Corte" },
      cura: { ativo: false, dados: "1d6", bonus: 0, temporaria: false },
      condicoes: [],                    // [{nome, acumulos}]
      exaustaoAlvo: 0,
      forcado: { ativo: false, modo: "empurrar", casas: 1 },
      resistencia: { ativo: false, atributo: "corpo", dificuldade: 8, sucesso: "anula" }, // anula | metade
      // Persistência (Fase 5)
      cooldown: { tipo: "", rodadas: 1 },                  // "" | rodadas | cena | descanso
      duracao: { ativo: false, emQuem: "alvos", mods: {}, marco: "rodadas", rodadas: 1, sustentado: 0, condicaoNoEfeito: false }, // emQuem: alvos | usuario
      zona: { ativo: false, nome: "", cor: "#6b3fa0", terreno: "normal", marco: "rodadas", rodadas: 1, quando: "", carga: { dano: "", tipo: "", porAcumulo: false, condicao: "", acumulos: 1, exaustao: 0, texto: "" } },
      atrasado: { ativo: false, marco: "rodadas", rodadas: 1 },
      texto: "",
    };
  }

  // Completa ações salvas com campos que surgiram depois.
  function normalizar(a) {
    const base = acaoVazia();
    if (!a) return base;
    const out = Object.assign(base, clonar(a));
    for (const k of ["area", "dano", "cura", "forcado", "resistencia", "cooldown", "duracao", "zona", "atrasado"]) out[k] = Object.assign(acaoVazia()[k], a[k] || {});
    out.condicoes = Array.isArray(a.condicoes) ? clonar(a.condicoes) : [];
    return out;
  }

  // Ações básicas do Notion (§6.1) + um molde de Magia.
  const PRESETS = {
    golpear: { nome: "Golpear", tempo: "acao", alcance: "cac", ataque: true, attrAcerto: "corpo", dano: { ativo: true, dados: "1d6", bonus: 0, tipo: "Impacto" } },
    disparar: { nome: "Disparar", tempo: "acao", alcance: "longo", ataque: true, attrAcerto: "destreza", dano: { ativo: true, dados: "1d6", bonus: 0, tipo: "Perfuração" } },
    agarrar: { nome: "Agarrar", tempo: "acao", alcance: "cac", ataque: true, attrAcerto: "corpo", dano: { ativo: false, dados: "", bonus: 0, tipo: "Impacto" }, condicoes: [{ nome: "Agarrado", acumulos: 1 }] },
    magia: { nome: "Magia", tempo: "acao", custo: 3, magia: true, alcance: "medio", area: { forma: "raioPonto", tamanho: 1, largura: 1 }, ataque: true, attrAcerto: "mente", dano: { ativo: true, dados: "1d6", bonus: 0, tipo: "Queimadura" } },
  };
  const preset = (id) => normalizar(Object.assign(acaoVazia(), clonar(PRESETS[id] || {})));

  const FORMAS = [
    { id: "alvo", nome: "Um alvo" },
    { id: "alvos", nome: "Vários alvos" },
    { id: "raioUsuario", nome: "Raio ao redor do usuário" },
    { id: "raioPonto", nome: "Raio num ponto" },
    { id: "quadrado", nome: "Quadrado N×N" },
    { id: "linha", nome: "Linha" },
    { id: "cone", nome: "Cone" },
    { id: "cena", nome: "Cena inteira" },
  ];
  const ehArea = (a) => !["alvo", "alvos"].includes(a.area.forma);
  const precisaPonto = (a) => ["raioPonto", "quadrado", "linha", "cone"].includes(a.area.forma);
  const metrosAlcance = (a) => (R.ALCANCES_ACAO.find((x) => x.id === a.alcance) || R.ALCANCES_ACAO[1]).metros;

  // ---------- áreas ----------
  const retTok = (t) => ({ x: t.x, y: t.y, w: t.tamanho || 1, h: t.tamanho || 1 });

  // Células da área. u = token que usa; ponto = célula clicada (quando a forma precisa).
  function celulasArea(cena, u, area, ponto) {
    const W = cena.mapa.largura, H = cena.mapa.altura;
    const ur = retTok(u), tam = ur.w;
    const N = Math.max(0, Math.round(n(area.tamanho)));
    let cels = [];
    switch (area.forma) {
      case "raioUsuario":
        for (let y = ur.y - N; y < ur.y + tam + N; y++) for (let x = ur.x - N; x < ur.x + tam + N; x++) cels.push({ x, y });
        break;
      case "raioPonto":
        if (ponto) cels = G.raio(ponto, N);
        break;
      case "quadrado": {
        if (!ponto) break;
        const lado = Math.max(1, N), off = Math.floor((lado - 1) / 2);
        cels = G.celulasRet({ x: ponto.x - off, y: ponto.y - off, w: lado, h: lado });
        break;
      }
      case "linha": case "cone": {
        if (!ponto) break;
        const ox = ur.x + tam / 2, oy = ur.y + tam / 2;
        const vx = ponto.x + .5 - ox, vy = ponto.y + .5 - oy, len = Math.hypot(vx, vy);
        if (!len) break;
        const dx = vx / len, dy = vy / len, larg = Math.max(1, n(area.largura));
        for (let y = ur.y - N - larg; y <= ur.y + tam + N + larg; y++) for (let x = ur.x - N - larg; x <= ur.x + tam + N + larg; x++) {
          const c = { x, y, w: 1, h: 1 };
          const dist = G.distanciaRet(c, ur);
          if (dist === 0 || dist > N) continue;
          const cx = x + .5 - ox, cy = y + .5 - oy;
          const t = cx * dx + cy * dy, perp = Math.abs(cx * dy - cy * dx);
          if (t <= 0) continue;
          if (area.forma === "linha" ? perp <= larg / 2 + .2 : perp <= t - tam / 2 + .5) cels.push({ x, y });
        }
        break;
      }
      case "cena":
        cels = G.celulasRet({ x: 0, y: 0, w: W, h: H });
        break;
    }
    return cels.filter((c) => c.x >= 0 && c.y >= 0 && c.x < W && c.y < H);
  }

  // Tokens com alguma casa dentro das células.
  function tokensNaArea(cena, cels, excluir) {
    const set = new Set(cels.map(G.chave));
    return Object.values(cena.tokens).filter((t) => t.id !== excluir && G.celulasRet(retTok(t)).some((c) => set.has(G.chave(c)))).map((t) => t.id);
  }

  // Distância (m) entre o usuário e um token ou célula.
  const distancia = (u, alvo) => G.distanciaRet(retTok(u), alvo.id ? retTok(alvo) : { x: alvo.x, y: alvo.y, w: 1, h: 1 }) * R.METROS_POR_CELULA;

  // ---------- rolagens ----------
  function expressao(dados, bonus) {
    let e = String(dados || "").trim();
    const b = n(bonus);
    if (b) e += (e ? (b > 0 ? "+" : "-") : (b < 0 ? "-" : "")) + Math.abs(b);
    return e || "0";
  }
  function maximo(expr) {
    const r = D.rolar(expr);
    return r.partes.reduce((s, p) => s + (p.tipo === "dados" ? p.n * p.lados * p.sinal : p.valor), 0);
  }
  // Dano: crítico quando todos os dados saem no máximo; "crítico forçado" = dano máximo sem rolar.
  function rolarDano(dados, bonus, forcado) {
    const expr = expressao(dados, bonus);
    if (forcado) { const m = maximo(expr); return { expr, total: m, texto: `máximo (${m})`, critico: true, maximo: m }; }
    const r = D.rolar(expr);
    const dadosP = r.partes.filter((p) => p.tipo === "dados");
    return { expr, total: Math.max(0, r.total), texto: r.texto, critico: dadosP.length > 0 && dadosP.every((p) => p.maximo), maximo: maximo(expr) };
  }

  // Teste de Magia: 2d6 + atributo contra a Exaustão atual (empate = sucesso).
  function testeMagia(f, attr) {
    const r = D.teste(f.atrib[attr], { dificuldade: f.exaustao });
    let tipo = r.resultado;
    if (r.excepcional === "motivacao") tipo = "sucessoExtremo";
    if (r.excepcional === "desanimo") tipo = "fracassoExtremo";
    return { r, tipo, dificuldade: n(f.exaustao) };
  }
  const MAGIA = {
    sucesso: { nome: "Sucesso", texto: "A carta funciona; o custo soma na Exaustão." },
    fracasso: { nome: "Fracasso", texto: "A carta funciona; o custo soma na Exaustão e rola 1 dado de Ruptura." },
    sucessoExtremo: { nome: "Sucesso Extremo (6+6)", texto: "A carta funciona; o custo é subtraído da Exaustão." },
    fracassoExtremo: { nome: "Fracasso Extremo (1+1)", texto: "A carta falha; o custo soma na Exaustão e rola 1 dado de Ruptura." },
  };

  // ---------- conta do dano ----------
  // op: {base, tipo, bloqueou, bloqueio, perene, golpeLimpoForcado, reducao, metade, imune}
  // Ordem (decisão 21/11): Bloqueio da Reação → Bloqueio Perene → resistências. Verdadeiro pula tudo isso.
  function calcularDano(op) {
    const passos = [`${op.base}`];
    let v = Math.max(0, n(op.base));
    const verdadeiro = op.tipo === "Verdadeiro";
    if (verdadeiro) passos.push("Verdadeiro: ignora reduções");
    if (op.bloqueou && !verdadeiro && n(op.bloqueio)) { v -= n(op.bloqueio); passos.push(`− ${n(op.bloqueio)} Bloqueio`); }
    if (!verdadeiro && !op.golpeLimpoForcado && n(op.perene)) { v -= n(op.perene); passos.push(`− ${n(op.perene)} Perene`); }
    v = Math.max(0, v);
    if (!verdadeiro) {
      if (op.imune) { v = 0; passos.push("imune"); }
      else {
        if (op.metade) { v = Math.floor(v / 2); passos.push("÷ 2 resistência"); }
        if (n(op.reducao)) { v = Math.max(0, v - n(op.reducao)); passos.push(`− ${n(op.reducao)} resistência`); }
      }
    }
    return { final: Math.max(0, v), passos: passos.join(" ") + ` = ${Math.max(0, v)}` };
  }

  window.MesaAcao = { acaoVazia, normalizar, preset, PRESETS, FORMAS, ehArea, precisaPonto, metrosAlcance, celulasArea, tokensNaArea, distancia, retTok, expressao, maximo, rolarDano, testeMagia, MAGIA, calcularDano, clonar };
})();
