// Carta universal (63×88), derivada do estilo A (moldura clássica), em três variantes:
//   a1 — Clássica: arte em cima, símbolos numa coluna sobre a borda da arte, faixa com nome e tipo.
//   a2 — Faixa central: símbolos em linha logo abaixo do nome; tipo num selo no canto da arte.
//   a3 — Placa: nome numa placa no topo; símbolos como medalhões na base da arte.
// Regras comuns:
//   · a cor da moldura é o Tipo (cor do Notion);
//   · a raridade é a forma do marcador no rodapé (círculo, triângulo, losango, pentágono, hexágono, estrela);
//   · modo de uso e alcance são só o símbolo; a recarga mostra número e unidade (2 rod., 4 h, 1×);
//   · origens só pelo símbolo; sem palavras-chave; custo extra em destaque no topo do texto.
// Depende de js/icones-carta.js, js/data-cores-notion.js e de window.escapeHTML / window.marcarRitmos (common.js).
(() => {
  const I = window.AsterIcones;
  const cor = (prop, v) => (window.corNotion ? window.corNotion(prop, v) : "currentColor");
  const esc = (s) => window.escapeHTML(String(s ?? ""));
  const ESTILOS = ["a1", "a2", "a3"];
  const CHAVE = "aster-estilo-carta";

  const lista = (a) => (Array.isArray(a) ? a : String(a || "").split(/,\s*/)).filter(Boolean);

  // Custo em Exaustão (antes: Custo em Energia). "2 por turno ativo" → { valor: "2", porTurno: true }.
  function custo(c) {
    const v = String((c.custos || [])[0] || "").trim();
    if (!v) return { valor: "0", porTurno: false, texto: "" };
    const n = v.match(/^\d+/);
    return { valor: n ? n[0] : v === "X" ? "X" : "?", porTurno: /por turno/i.test(v), texto: (c.custos || []).join(" / ") };
  }

  // Recarga: símbolo + número + unidade.  "2 Rodadas" → 2 rod. · "4 horas" → 4 h · "Uso único" → 1× · "Uso Livre" → ∞
  function tempoInfo(v) {
    if (!v) return { ic: "generico", n: "", u: "" };
    if (v === "Uso Livre") return { ic: "livreuso", n: "", u: "" };
    if (/^uso [úu]nico$/i.test(v)) return { ic: "unico", n: "1", u: "×" };
    if (v === "Imediato") return { ic: "imediato", n: "", u: "" };
    const m = v.match(/^(\d+)?\s*(\S+)/) || [];
    const un = (m[2] || "").toLowerCase();
    const u = /^rodada/.test(un) ? "rod." : /^hora/.test(un) ? "h" : /^min/.test(un) ? "min" : /^m[eê]s/.test(un) ? "meses" : un.slice(0, 4);
    return { ic: "recarga", n: m[1] || "", u };
  }

  // Raridade pela forma do marcador
  const FORMA = {
    "Comum": `<circle cx="6" cy="6" r="4.6"/>`,
    "Notável": `<path d="M6 1.2 10.9 10H1.1z"/>`,
    "Renomado": `<path d="M6 .8 11.2 6 6 11.2.8 6z"/>`,
    "Heróico": `<path d="M6 .9 11 4.5 9.1 10.6H2.9L1 4.5z"/>`,
    "Lendário": `<path d="M3.3 1.3h5.4L11.4 6l-2.7 4.7H3.3L.6 6z"/>`,
    "Inigualável": `<path d="M6 .5l1.6 3.6 3.9.4-2.9 2.6.8 3.9L6 9 2.6 11l.8-3.9L.5 4.5l3.9-.4z"/>`,
    "Antigo": `<path d="M4 .9h4L11.1 4v4L8 11.1H4L.9 8V4z"/>`,
    "Raça": `<rect x="1.5" y="1.5" width="9" height="9"/>`,
    "Classe": `<rect x="1.5" y="1.5" width="9" height="9"/>`,
  };
  const formaRaridade = (r) => `<svg class="cu-forma" viewBox="0 0 12 12" aria-hidden="true"><g fill="${cor("Raridade", r)}" stroke="#000" stroke-width="1.1" stroke-linejoin="round">${FORMA[r] || FORMA.Comum}</g></svg>`;

  // ---------- Peças ----------
  const tipoDe = (c) => (c.tipos || [])[0] || c.tipo || "";
  const gema = (c) => {
    const k = custo(c);
    const titulo = k.texto ? `Custo em Exaustão: ${k.texto}` : "Sem custo em Exaustão";
    return `<span class="cu-gema" title="${esc(titulo)}"><b>${esc(k.valor)}</b>${k.porTurno ? "<i>/turno</i>" : ""}</span>`;
  };
  const tipo = (c, comNome = true) => {
    const t = tipoDe(c);
    return `<span class="cu-tipo" title="Tipo: ${esc((c.tipos || [t]).join(", "))}">${I.px(I.tipo(t))}${comNome ? `<span>${esc(t)}</span>` : ""}</span>`;
  };
  const simbolo = (k, chaveIc, prop, valores, rotulo) => {
    const vs = lista(valores);
    return `<span class="cu-ic cu-ic-${k}" style="--c:${cor(prop, vs[0])}" title="${rotulo}: ${esc(vs.join(", ") || "—")}">${I.px(chaveIc(vs[0]))}</span>`;
  };
  const tempo = (c) => {
    const vs = lista(c.tempo), t = tempoInfo(vs[0]);
    return `<span class="cu-ic cu-ic-tempo" style="--c:${cor("Cooldown", vs[0])}" title="Recarga: ${esc(vs.join(", ") || "—")}">${I.px(t.ic)}${t.n || t.u ? `<span class="cu-tempo-txt"><b>${esc(t.n)}</b>${esc(t.u)}</span>` : ""}</span>`;
  };
  const simbolos = (c) => `<div class="cu-ics">${simbolo("modo", I.modo, "Modo de Uso", c.modos, "Modo de uso")}${simbolo("alcance", I.alcance, "Alcançe", c.alcance, "Alcance")}${tempo(c)}</div>`;

  const arte = (c) => `<div class="cu-arte" aria-hidden="true"><span>${esc(c.nome)}</span></div>`;
  const texto = (c) => {
    const t = c.texto || "";
    const html = window.marcarRitmos ? window.marcarRitmos(esc(t)) : esc(t);
    const extra = c.custoExtra ? `<span class="cu-extra" title="Custo extra">${I.px("extra")}<span>${esc(c.custoExtra)}</span></span>` : "";
    return `<div class="cu-texto"><div class="cu-texto-in">${extra}${html || '<span class="cu-vazio">Sem descrição.</span>'}</div></div>`;
  };
  const origens = (c) => `<span class="cu-origens">${(c.origens || []).map((o) =>
    `<span class="cu-orig" style="--c:${cor("Origem", I.nomeOrigem(o))}" title="Origem: ${esc(o)}">${I.origem(o)}</span>`).join("")}</span>`;
  const raridade = (c) => `<span class="cu-rar" title="Raridade: ${esc(c.raridade || "—")}">${formaRaridade(c.raridade)}</span>`;
  const nome = (c) => `<h3 class="cu-nome">${esc(c.nome)}</h3>`;

  // ---------- Variantes ----------
  const LAYOUT = {
    a1: (c) => `
      <div class="cu-topo">${arte(c)}${gema(c)}${simbolos(c)}</div>
      <div class="cu-faixa">${nome(c)}${tipo(c)}</div>
      ${texto(c)}
      <div class="cu-rodape">${raridade(c)}${origens(c)}</div>`,
    a2: (c) => `
      <div class="cu-topo">${arte(c)}${gema(c)}<span class="cu-selo">${tipo(c, false)}</span></div>
      <div class="cu-faixa">${nome(c)}<span class="cu-tipo-nome">${esc(tipoDe(c))}</span>${simbolos(c)}</div>
      ${texto(c)}
      <div class="cu-rodape">${origens(c)}${raridade(c)}<span></span></div>`,
    a3: (c) => `
      <div class="cu-placa">${gema(c)}${nome(c)}</div>
      <div class="cu-topo">${arte(c)}<span class="cu-aba">${tipo(c)}</span>${simbolos(c)}</div>
      ${texto(c)}
      <div class="cu-rodape">${origens(c)}${raridade(c)}</div>`,
  };

  const classeRaridade = (r) => (r ? "rar-" + String(r).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "") : "");

  function html(c, { estilo = estiloAtual(), idx = "", tag = "button" } = {}) {
    const e = ESTILOS.includes(estilo) ? estilo : ESTILOS[0];
    const attrs = tag === "button" ? ` type="button" data-idx="${idx}" aria-haspopup="dialog" aria-label="${esc(c.nome)}"` : "";
    return `<${tag} class="carta-u est-${e} ${classeRaridade(c.raridade)}" style="--moldura:${cor("Tipo", tipoDe(c))};--rar:${cor("Raridade", c.raridade)}"${attrs}>
      <div class="cu">${LAYOUT[e](c)}</div></${tag}>`;
  }

  // Encolhe o texto de cada carta até caber; se ainda não couber, corta com "…" (o texto inteiro fica no detalhe).
  function ajustar(raiz = document) {
    raiz.querySelectorAll(".cu-texto").forEach((box) => {
      const inn = box.firstElementChild;
      box.classList.remove("cortado");
      let f = 1;
      inn.style.fontSize = "";
      while (inn.scrollHeight > box.clientHeight + 1 && f > 0.76) {
        f = Math.round((f - 0.04) * 100) / 100;
        inn.style.fontSize = f + "em";
      }
      if (inn.scrollHeight > box.clientHeight + 1) box.classList.add("cortado");
    });
  }

  function estiloAtual() {
    try { const e = localStorage.getItem(CHAVE); if (ESTILOS.includes(e)) return e; } catch { /* sem localStorage */ }
    return ESTILOS[0];
  }
  function definirEstilo(e) {
    if (!ESTILOS.includes(e)) return;
    try { localStorage.setItem(CHAVE, e); } catch { /* sem localStorage */ }
  }

  window.AsterCarta = { html, ajustar, custo, tempoInfo, formaRaridade, estilo: estiloAtual, definirEstilo, ESTILOS, classeRaridade };
})();
