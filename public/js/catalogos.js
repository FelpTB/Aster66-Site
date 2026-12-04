// Página Catálogos: cartas (galeria com filtros), raças e classes, e os catálogos simples (bestiário, itens, locais).
(() => {
// ---------- Catálogo de cartas ----------
  const $ = (id) => document.getElementById(id);
  const esc = window.escapeHTML;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const ORDEM_RARIDADE = ["Classe", "Raça", "Comum", "Notável", "Renomado", "Heróico", "Lendário", "Inigualável", "Antigo"];
  const classeRaridade = (r) => (r ? "rar-" + norm(r).replace(/[^a-z]/g, "") : "");

  // Faixas de custo em energia (como os cristais de mana).
  const FAIXAS = [
    ["0", "Sem custo"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["7", "7"], ["8+", "8 ou mais"], ["X", "Variável"],
  ];
  function faixasDaCarta(c) {
    if (!c.custos.length) return ["0"];
    return c.custos.map((v) => {
      const n = String(v).match(/^\d+/);
      if (!n) return "X";
      const x = +n[0];
      return x >= 8 ? "8+" : String(x);
    });
  }

  let CARTAS = [];
  // A galeria é paginada: 25 cartas por página (grade 5×5 no computador), com ou sem filtro.
  const POR_PAGINA = 25;
  let pagina = 0;
  let custoSel = null;

  const filtros = ["filtro-origem", "filtro-tipo", "filtro-raridade", "filtro-modo", "filtro-palavra", "filtro-ritmo"];
  const fill = (id, valores) => $(id).insertAdjacentHTML("beforeend", valores.map((v) => `<option>${esc(v)}</option>`).join(""));

  $("filtro-custo").insertAdjacentHTML("beforeend", FAIXAS.map(([k, label]) =>
    `<button class="custo-chip" type="button" aria-pressed="false" data-custo="${k}" title="${label}">${k === "0" ? "–" : k}</button>`).join(""));

  const cartaHTML = (c, i) => window.AsterCarta.html(c, { idx: i });

  // Estilo da carta (A, B, C): a escolha fica salva no navegador.
  const marcarEstilo = () => document.querySelectorAll("[data-estilo]").forEach((b) =>
    b.setAttribute("aria-checked", String(b.dataset.estilo === window.AsterCarta.estilo())));
  marcarEstilo();
  document.querySelector(".estilo-carta").addEventListener("click", (e) => {
    const b = e.target.closest("[data-estilo]"); if (!b) return;
    window.AsterCarta.definirEstilo(b.dataset.estilo);
    marcarEstilo();
    if (CARTAS.length) render();
  });
  // O texto encolhe até caber; recalcula quando as fontes carregam e quando a largura da galeria muda.
  const ajustar = () => window.AsterCarta.ajustar($("cartas-lista"));
  document.fonts?.ready.then(ajustar);
  let larguraGaleria = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w !== larguraGaleria) { larguraGaleria = w; requestAnimationFrame(ajustar); }
  }).observe($("cartas-lista"));

  // "Como ler a carta": legenda dos símbolos, com as cores do Notion.
  (() => {
    const I = window.AsterIcones, cor = window.corNotion;
    const item = (svg, nome, c) => `<span class="leg-item" style="--c:${c}">${svg}<span>${esc(nome)}</span></span>`;
    const grupo = (titulo, itens) => `<div class="leg-grupo"><h4>${titulo}</h4><div>${itens.join("")}</div></div>`;
    const de = (prop, mapa, chave) => Object.keys(window.ASTER_CORES.cartas[prop] || {}).filter((v) => v !== "Livre")
      .map((v) => item(I.px(chave(v)), v, cor(prop, v)));
    const FAM = { magia: "Magias", pacto: "Pactos", raca: "Raças", criatura: "Criaturas", livre: "Classes e outras" };
    $("como-ler-corpo").innerHTML = `<p class="dim">A <b>borda</b> da carta tem a cor do tipo. A <b>forma</b> no rodapé é a raridade. A <b>gema</b> é o custo em Exaustão e o <b>destaque amarelo</b> no topo do texto é o custo extra. A recarga mostra o número e a unidade (rod., h). Passe o mouse sobre um símbolo para ver o nome.</p>`
      + grupo("Raridade (forma)", ["Comum", "Notável", "Renomado", "Heróico", "Lendário", "Inigualável", "Antigo", "Raça", "Classe"].map((v) => item(window.AsterCarta.formaRaridade(v), v, cor("Raridade", v))))
      + grupo("Modo de uso", de("Modo de Uso", null, I.modo))
      + grupo("Alcance", de("Alcançe", null, I.alcance))
      + grupo("Recarga", [["Uso Livre", "Uso livre"], ["Uso único", "Uso único"], ["Imediato", "Imediato"], ["2 Rodadas", "Rodadas / horas"]]
          .map(([v, n]) => item(I.px(I.tempo(v)), n, cor("Cooldown", v))))
      + grupo("Tipo (e cor da borda)", de("Tipo", null, I.tipo))
      + grupo("Outros", [item(I.px("extra"), "Custo extra", "var(--ouro-l)")])
      + Object.entries(FAM).map(([f, titulo]) => grupo("Origens · " + titulo,
          I.ORIGENS.filter((o) => I.FAMILIA[o] === f).map((o) => item(I.origem(o), o, cor("Origem", o))))).join("");
  })();

  let LISTA = [];
  function render() {
    const q = norm($("busca-cartas").value.trim());
    const [o, t, r, m, p, ri] = filtros.map((id) => $(id).value);
    LISTA = CARTAS.filter((c) =>
      (!o || c.origens.includes(o)) && (!t || c.tipos.includes(t)) && (!r || c.raridade === r) &&
      (!m || c.modos.includes(m)) && (!p || c.palavras.includes(p)) && (!ri || c.ritmos.includes(ri)) &&
      (!custoSel || faixasDaCarta(c).includes(custoSel)) &&
      (!q || norm(c.nome + " " + c.texto + " " + c.palavras.join(" ")).includes(q)));
    const paginas = Math.max(1, Math.ceil(LISTA.length / POR_PAGINA));
    pagina = Math.min(pagina, paginas - 1);
    const inicio = pagina * POR_PAGINA;
    const fim = Math.min(inicio + POR_PAGINA, LISTA.length);
    const total = `${LISTA.length} carta${LISTA.length === 1 ? "" : "s"}`;
    $("cartas-contagem").textContent = LISTA.length > POR_PAGINA ? `${total} · mostrando ${inicio + 1}–${fim}` : total;
    $("cartas-lista").innerHTML = LISTA.slice(inicio, fim).map((c, i) => cartaHTML(c, inicio + i)).join("")
      || `<p class="empty">Nenhuma carta encontrada.</p>`;
    $("cartas-paginas").innerHTML = paginas > 1 ? paginadorHTML(pagina, paginas) : "";
    ajustar();
  }

  // Botões de página: ◀ 1 … 4 5 6 … 30 ▶ (sempre a primeira, a última e as vizinhas da atual).
  function paginadorHTML(atual, total) {
    const nums = [...new Set([0, total - 1, atual - 1, atual, atual + 1])].filter((n) => n >= 0 && n < total).sort((a, b) => a - b);
    let html = `<button class="pag-btn pag-seta" type="button" data-pag="${atual - 1}" ${atual === 0 ? "disabled" : ""} aria-label="Página anterior">◀</button>`;
    nums.forEach((n, k) => {
      if (k && n - nums[k - 1] > 1) html += `<span class="pag-reticencias" aria-hidden="true">…</span>`;
      html += `<button class="pag-btn" type="button" data-pag="${n}"${n === atual ? ' aria-current="page"' : ""} aria-label="Página ${n + 1}">${n + 1}</button>`;
    });
    html += `<button class="pag-btn pag-seta" type="button" data-pag="${atual + 1}" ${atual === total - 1 ? "disabled" : ""} aria-label="Próxima página">▶</button>`;
    return html + `<span class="pag-info">Página ${atual + 1} de ${total}</span>`;
  }
  const irPara = (n) => {
    pagina = n;
    render();
    const topo = $("cartas-contagem").getBoundingClientRect().top;
    if (topo < 0 || topo > innerHeight * .6) $("cartas-contagem").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  $("cartas-paginas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pag]");
    if (b && !b.disabled) irPara(+b.dataset.pag);
  });
  // Setas do teclado trocam de página (quando o foco não está num campo de texto/seleção)
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]") || e.target.closest("input, select, textarea")) return;
    const paginas = Math.ceil(LISTA.length / POR_PAGINA);
    const r = $("cartas-lista").getBoundingClientRect();
    if (paginas < 2 || r.bottom < 0 || r.top > innerHeight) return;   // só com a galeria na tela
    if (e.key === "ArrowRight" && pagina < paginas - 1) irPara(pagina + 1);
    if (e.key === "ArrowLeft" && pagina > 0) irPara(pagina - 1);
  });
  const resetar = () => { pagina = 0; render(); };

  $("busca-cartas").addEventListener("input", resetar);
  filtros.forEach((id) => $(id).addEventListener("change", resetar));
  $("filtro-custo").addEventListener("click", (e) => {
    const b = e.target.closest("[data-custo]"); if (!b) return;
    custoSel = custoSel === b.dataset.custo ? null : b.dataset.custo;
    $("filtro-custo").querySelectorAll("[data-custo]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.custo === custoSel)));
    resetar();
  });
  $("limpar-filtros").addEventListener("click", () => {
    $("busca-cartas").value = ""; filtros.forEach((id) => ($(id).value = "")); custoSel = null;
    $("filtro-custo").querySelectorAll("[data-custo]").forEach((x) => x.setAttribute("aria-pressed", "false"));
    resetar();
  });

  $("cartas-lista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-idx]"); if (!b) return;
    const c = LISTA[+b.dataset.idx];
    const I = window.AsterIcones, cor = window.corNotion;
    // Linha da ficha: símbolo na cor do Notion + rótulo + valores por extenso
    const linha = (rotulo, valores, prop, icone) => {
      const vs = (Array.isArray(valores) ? valores : String(valores || "").split(/,s*/)).filter(Boolean);
      if (!vs.length) return "";
      return `<dt>${rotulo}</dt><dd>${vs.map((v) => `<span class="ficha-val" style="--c:${prop ? cor(prop, v) : "var(--ouro-l)"}">${icone ? I.px(icone(v)) : ""}${window.linkarTermos(esc(v))}</span>`).join("")}</dd>`;
    };
    const k = window.AsterCarta.custo(c);
    window.abrirModal(`
      <div class="carta-detalhe carta-detalhe-u ${classeRaridade(c.raridade)}" style="--rar:${cor("Raridade", c.raridade)}">
        <div class="cd-carta">${window.AsterCarta.html(c, { tag: "div" })}</div>
        <div class="cd-ficha">
          <span class="eyebrow" style="color:var(--rar);margin-bottom:.3rem">${esc(c.raridade || "Carta")}</span>
          <h2 style="margin:0 0 .3em">${esc(c.nome)}</h2>
          <div class="md">${window.mdHTML(c.conteudo || c.texto, { termos: true }) || '<p class="dim">Sem descrição.</p>'}</div>
          <dl>
            ${linha("Tipo", c.tipos, "Tipo", I.tipo)}${linha("Modo de uso", c.modos, "Modo de Uso", I.modo)}
            ${linha("Alcance", c.alcance, "Alcançe", I.alcance)}${linha("Recarga", c.tempo, "Cooldown", I.tempo)}
            ${linha("Custo em Exaustão", k.texto, "Custo em Exaustão")}${linha("Custo extra", c.custoExtra ? [c.custoExtra] : [], null, () => "extra")}
          </dl>
          <span class="eyebrow" style="margin:.2rem 0 .4rem">Origens</span>
          <div class="attr-list">${c.origens.map((o) => `<button class="origem-link" style="--c:${cor("Origem", I.nomeOrigem(o))}" data-filtra-origem="${esc(o)}">${I.origem(o)}${esc(o)}</button>`).join("") || '<span class="dim">—</span>'}</div>
          ${c.palavras.length ? `<span class="eyebrow" style="margin:.6rem 0 .4rem">Palavras-chave</span>
          <div class="attr-list">${c.palavras.map((p) => `<span class="tag" style="color:${cor("Palavra Chave", p)}">${esc(p)}</span>`).join("")}</div>` : ""}
        </div>
      </div>`);
    const d = document.querySelector("dialog[open] .cd-carta");
    if (d) requestAnimationFrame(() => window.AsterCarta.ajustar(d));
  });
  // Clicar numa origem dentro da janela filtra o catálogo por ela.
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-filtra-origem]"); if (!b) return;
    e.preventDefault();
    $("filtro-origem").value = b.dataset.filtraOrigem;
    b.closest("dialog")?.close();
    resetar();
    $("cartas").scrollIntoView({ behavior: "smooth" });
  });

  window.AsterDB.cartas().then((lista) => {
    CARTAS = lista.map((c) => ({ ...c, ritmos: window.ritmosDoTexto(c.conteudo || c.texto) }));
    if (!lista.length) {
      $("cartas-lista").innerHTML = `<p class="empty">O catálogo de cartas vem do Supabase e não está disponível agora.</p>`;
      return;
    }
    const uniq = (f) => [...new Set(lista.flatMap(f))].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt"));
    fill("filtro-origem", uniq((c) => c.origens));
    fill("filtro-tipo", uniq((c) => c.tipos));
    fill("filtro-raridade", uniq((c) => [c.raridade]).sort((a, b) => ORDEM_RARIDADE.indexOf(a) - ORDEM_RARIDADE.indexOf(b)));
    fill("filtro-modo", uniq((c) => c.modos));
    fill("filtro-palavra", uniq((c) => c.palavras));
    fill("filtro-ritmo", Object.keys(window.RITMOS).filter((r) => CARTAS.some((c) => c.ritmos.includes(r))));
    const origemURL = new URLSearchParams(location.search).get("origem");
    if (origemURL) $("filtro-origem").value = origemURL;
    render();
  }).catch((err) => {
    $("cartas-lista").innerHTML = `<p class="empty">Não foi possível carregar as cartas: ${esc(err.message)}</p>`;
  });

  // Destaca a seção atual na sub-navegação
  const links = [...document.querySelectorAll(".subnav a")];
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) links.forEach((l) => l.classList.toggle("active", l.hash === "#" + en.target.id));
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll("section.anchor").forEach((s) => obs.observe(s));
})();

// ---------- Catálogos de raças e classes ----------
(() => {
  const esc = window.escapeHTML;
  const UI = window.AsterUI;
  const ATTRS = ["Corpo", "Mente", "Alma", "Destreza", "Foco", "Conhecimento"];
  let P = window.ASTER_PERSONAGENS || [];

  function montarCatalogo(tipo) {
    const raiz = document.querySelector(`[data-catalogo="${tipo}"]`);
    const secao = raiz.closest("section");
    const f = (nome) => secao.querySelector(`[data-f="${nome}"]`);
    let attrSel = null, visiveis = [];

    f("attrs").insertAdjacentHTML("beforeend", ATTRS.map((a) => `<button class="chip" type="button" aria-pressed="false" data-attr="${a}">${a}</button>`).join(""));

    function preencherOpcoes() {
      const itens = P.filter((x) => x.tipo === tipo);
      const opcoes = (sel, valores, rotulo) => {
        const atual = sel.value;
        sel.innerHTML = `<option value="">${rotulo}</option>` + valores.map((v) => `<option>${esc(v)}</option>`).join("");
        sel.value = atual;
      };
      const num = (a, b) => +a - +b;
      opcoes(f("origem"), [...new Set(itens.flatMap((x) => x.origens))].sort((a, b) => a.localeCompare(b, "pt")), "Todas as origens");
      opcoes(f("vida"), [...new Set(itens.map((x) => String(x.vida)))].sort(num), "Qualquer vida inicial");
      opcoes(f("energia"), [...new Set(itens.map((x) => String(x.energia)))].sort(num), "Qualquer energia inicial");
    }

    function render() {
      const q = f("busca").value.trim(), o = f("origem").value, v = f("vida").value, e = f("energia").value, ord = f("ordem").value;
      visiveis = P.filter((x) => x.tipo === tipo && UI.casaBusca(x, q) &&
        (!o || x.origens.includes(o)) && (!v || String(x.vida) === v) && (!e || String(x.energia) === e) &&
        (!attrSel || x.atributos[attrSel]));
      if (ord === "vida") visiveis.sort((a, b) => b.vida - a.vida || a.nome.localeCompare(b.nome, "pt"));
      else if (ord === "energia") visiveis.sort((a, b) => b.energia - a.energia || a.nome.localeCompare(b.nome, "pt"));
      else visiveis.sort((a, b) => UI.nomeExibido(a).localeCompare(UI.nomeExibido(b), "pt"));
      const total = P.filter((x) => x.tipo === tipo).length;
      f("contagem").textContent = `${visiveis.length} de ${total} ${tipo === "raca" ? "raças" : "classes"}`;
      f("lista").innerHTML = visiveis.map(UI.cardPersona).join("") || `<p class="empty">Nada encontrado com esses filtros.</p>`;
    }

    f("busca").addEventListener("input", render);
    ["origem", "vida", "energia", "ordem"].forEach((n) => f(n).addEventListener("change", render));
    f("attrs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-attr]"); if (!b) return;
      attrSel = attrSel === b.dataset.attr ? null : b.dataset.attr;
      f("attrs").querySelectorAll("[data-attr]").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.attr === attrSel)));
      render();
    });
    f("limpar").addEventListener("click", () => {
      f("busca").value = ""; ["origem", "vida", "energia"].forEach((n) => (f(n).value = "")); f("ordem").value = "nome"; attrSel = null;
      f("attrs").querySelectorAll("[data-attr]").forEach((c) => c.setAttribute("aria-pressed", "false"));
      render();
    });
    f("lista").addEventListener("click", (e) => {
      const b = e.target.closest("[data-idx]"); if (b) UI.abrirPersona(visiveis[+b.dataset.idx], { aberta: true });
    });
    return () => { preencherOpcoes(); render(); };
  }

  const atualizadores = ["raca", "classe"].map(montarCatalogo);
  const atualizar = () => atualizadores.forEach((fn) => fn());
  atualizar();
  window.AsterDB.catalogoPersonagens().then((lista) => { P = lista; atualizar(); });
})();

// ---------- Catálogos simples: Bestiário, Itens e Locais ----------
(() => {
  const DB = window.AsterDB;
  const montar = (id, opcoes) => { const el = document.getElementById(id); if (el) window.CatalogoSimples.montar(el, opcoes); };
  const juntar = (v) => (Array.isArray(v) ? v.join(", ") : v || "");

  montar("cat-bestiario", {
    rotulo: ["criatura", "criaturas"], termos: true,
    carregar: () => DB.tabela("criaturas"),
    sub: (x) => [juntar(x.tipo), x.raridade, x.nivel && `Nível ${x.nivel}`].filter(Boolean).join(" · "),
    filtros: [{ rotulo: "Tipo", valores: (x) => x.tipo }, { rotulo: "Raridade", valores: (x) => x.raridade }],
    ficha: (x) => [["Vida", x.vida], ["Ações", x.acoes], ["Reações", x.reacoes], ["Movimento", x.movimento],
      ["Atributos", x.atributos], ["Defesa", [x.tipo_de_defesa, x.atributo_de_defesa].filter(Boolean).join(" ")]],
  });

  montar("cat-itens", {
    rotulo: ["item", "itens"], termos: true,
    // Formato novo: corpo da página (conteudo) = efeito em jogo; descricao = aparência/narrativa.
    carregar: async () => (await DB.tabela("itens")).map((x) => ({
      ...x,
      conteudo: [x.descricao && `*${x.descricao.trim()}*`, (x.conteudo || "").trim() && `### Efeito\n\n${x.conteudo.trim()}`].filter(Boolean).join("\n\n"),
    })),
    sub: (x) => [juntar(x.tipo), x.raridade].filter(Boolean).join(" · "),
    filtros: [{ rotulo: "Tipo", valores: (x) => x.tipo }, { rotulo: "Raridade", valores: (x) => x.raridade },
      { rotulo: "Espaço de uso", valores: (x) => x.espaco_de_uso }, { rotulo: "Tempo de uso", valores: (x) => x.tempo_de_uso },
      { rotulo: "Consumo", valores: (x) => x.modo_de_consumo }],
    ficha: (x) => [["Espaço de uso", x.espaco_de_uso], ["Tempo de uso", x.tempo_de_uso], ["Consumo", x.modo_de_consumo],
      ["Preço unitário", x.preco_unitario], ["Espaço ocupado", x.qtd_por_espaco]],
  });

  // Locais: os Cenários do Notion; o "pertence a" vem das relações entre cenários.
  montar("cat-locais", {
    rotulo: ["local", "locais"],
    carregar: async () => {
      const dados = await DB.tabela("cenarios", "id,nome,abrangencia,cenarios_relacionados,conteudo,icone");
      const porId = new Map(dados.map((c) => [c.id, c]));
      return dados.map((c) => ({ ...c, ligados: (c.cenarios_relacionados || []).map((id) => porId.get(id)?.nome).filter(Boolean) }));
    },
    sub: (x) => [x.abrangencia, x.abrangencia !== "País" && x.ligados.length === 1 ? x.ligados[0] : ""].filter(Boolean).join(" · "),
    filtros: [{ rotulo: "Abrangência", valores: (x) => x.abrangencia }],
    ficha: (x) => [["Abrangência", x.abrangencia], [x.abrangencia === "País" ? "Locais" : "Ligado a", x.ligados]],
  });

  const ORDEM_EPOCAS = ["Era Primitiva", "Era Ediniana", "Período Pós-Queda", "Era Moderna", "Era Contemporânea"];
  montar("cat-eventos", {
    rotulo: ["evento", "eventos"], termos: true,
    carregar: async () => {
      const [evs, cens] = await Promise.all([DB.tabela("eventos"), DB.tabela("cenarios", "id,nome")]);
      const nome = new Map(cens.map((c) => [c.id, c.nome]));
      return evs.map((e) => ({ ...e, conteudo: e.descricao || e.conteudo || "", locais: (e.locais_relacionados || []).map((id) => nome.get(id)).filter(Boolean) }))
        .sort((a, b) => (ORDEM_EPOCAS.indexOf(a.epoca) - ORDEM_EPOCAS.indexOf(b.epoca)) || ((a.ordem ?? 999) - (b.ordem ?? 999)));
    },
    sub: (x) => [x.epoca, juntar(x.tipo)].filter(Boolean).join(" · "),
    filtros: [{ rotulo: "Época", valores: (x) => x.epoca }, { rotulo: "Tipo", valores: (x) => x.tipo }],
    ficha: (x) => [["Época", x.epoca], ["Tipo", x.tipo], ["Início", x.data_inicio], ["Fim", x.data_fim], ["Locais", x.locais]],
  });

  montar("cat-cenas", {
    rotulo: ["cena", "cenas"], termos: true,
    carregar: async () => (await DB.tabela("cenas")).map((c) => ({
      ...c, conteudo: [c.descricao_cenario && `### Cenário\n${c.descricao_cenario}`,
        c.descricao_mecanica && `### Mecânica\n${c.descricao_mecanica}`, c.conteudo].filter(Boolean).join("\n\n"),
    })),
    sub: (x) => x.tipo_de_cena || "",
    filtros: [{ rotulo: "Tipo de cena", valores: (x) => x.tipo_de_cena }],
    ficha: (x) => [["Tipo de cena", x.tipo_de_cena]],
  });
})();
