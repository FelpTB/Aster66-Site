// Carta universal (63×88): um componente, três estilos.
//   A — Moldura clássica: arte em cima, ícones na borda da arte, faixa com o nome, texto.
//   B — Arte cheia: a arte ocupa a carta; coluna de atributos à esquerda; texto num painel embaixo.
//   C — Faixa de atributos: nome e custo no topo, arte menor, faixa de ícone + palavra, texto.
// Cores: borda = Raridade; cada ícone = cor da opção no Notion (js/data-cores-notion.js).
// Depende de js/icones-carta.js e de window.escapeHTML / window.marcarRitmos (common.js).
(() => {
  const I = window.AsterIcones;
  const cor = (prop, v) => (window.corNotion ? window.corNotion(prop, v) : "currentColor");
  const esc = (s) => window.escapeHTML(String(s ?? ""));
  const ESTILOS = ["a", "b", "c"];
  const CHAVE = "aster-estilo-carta";

  const CURTO = {
    "Corpo a Corpo": "Corpo", "Si Mesmo": "Si mesmo", "Em Cena": "Em cena", "Universal": "Univ.", "Movimento": "Mov.",
    "Descanso": "Desc.", "Evolução": "Evol.", "Aprender": "Aprend.", "Morrendo": "Morr.", "Ação Livre": "Livre", "Livre": "Livre",
  };
  const curto = (v) => CURTO[v] || v;
  const tempoCurto = (v) => {
    if (!v) return "—";
    if (v === "Uso Livre") return "Livre";
    if (/^uso [úu]nico$/i.test(v)) return "1×";
    if (v === "Imediato") return "Imed.";
    if (v === "Minutos") return "min";
    return v.replace(/\s*Rodadas?/i, " rod.").replace(/\s*[Hh]oras?/, " h").replace(/\s*meses/, " meses");
  };

  // Custo em Exaustão (antes: Custo em Energia). "2 por turno ativo" → { valor: "2", porTurno: true }.
  function custo(c) {
    const v = String((c.custos || [])[0] || "").trim();
    if (!v) return { valor: "0", porTurno: false, texto: "" };
    const n = v.match(/^\d+/);
    return { valor: n ? n[0] : v === "X" ? "X" : "?", porTurno: /por turno/i.test(v), texto: (c.custos || []).join(" / ") };
  }

  const lista = (a) => (Array.isArray(a) ? a : String(a || "").split(/,\s*/)).filter(Boolean);
  const mais = (a) => (a.length > 1 ? `<small>+${a.length - 1}</small>` : "");

  // ---------- Peças ----------
  const gema = (c) => {
    const k = custo(c);
    const titulo = k.texto ? `Custo em Exaustão: ${k.texto}` : "Sem custo em Exaustão";
    return `<span class="cu-gema" title="${esc(titulo)}"><b>${esc(k.valor)}</b>${k.porTurno ? "<i>/turno</i>" : ""}</span>`;
  };
  const tipo = (c) => {
    const t = (c.tipos || [])[0] || c.tipo || "";
    return `<span class="cu-tipo" style="--c:${cor("Tipo", t)}" title="Tipo: ${esc((c.tipos || [t]).join(", "))}">${I.px(I.tipo(t))}<span>${esc(t)}</span></span>`;
  };
  // Modo, alcance e recarga: [ícone, rótulo curto, rótulo completo, título, cor]
  function atributos(c) {
    const modos = lista(c.modos), alc = lista(c.alcance), tempos = lista(c.tempo);
    return [
      { k: "modo", ic: I.modo(modos[0]), cor: cor("Modo de Uso", modos[0]), curto: curto(modos[0] || "—"), longo: modos[0] || "—", mais: mais(modos), titulo: `Modo de uso: ${modos.join(", ") || "—"}` },
      { k: "alcance", ic: I.alcance(alc[0]), cor: cor("Alcançe", alc[0]), curto: curto(alc[0] || "—"), longo: alc[0] || "—", mais: mais(alc), titulo: `Alcance: ${alc.join(", ") || "—"}` },
      { k: "tempo", ic: I.tempo(tempos[0]), cor: cor("Cooldown", tempos[0]), curto: tempoCurto(tempos[0]), longo: tempoCurto(tempos[0]), mais: mais(tempos), titulo: `Recarga: ${tempos.join(", ") || "—"}` },
    ];
  }
  const atrHTML = (a, longo) =>
    `<span class="cu-at cu-at-${a.k}" style="--c:${a.cor}" title="${esc(a.titulo)}">${I.px(a.ic)}<span>${esc(longo ? a.longo : a.curto)}${a.mais}</span></span>`;
  const ats = (c, longo) => `<div class="cu-ats">${atributos(c).map((a) => atrHTML(a, longo)).join("")}</div>`;

  const arte = (c) => `<div class="cu-arte" aria-hidden="true"><span>${esc(c.nome)}</span></div>`;
  const texto = (c) => {
    const t = c.texto || "";
    const html = window.marcarRitmos ? window.marcarRitmos(esc(t)) : esc(t);
    return `<div class="cu-texto"><div class="cu-texto-in">${html || '<span class="cu-vazio">Sem descrição.</span>'}</div></div>`;
  };
  const extra = (c) => (c.custoExtra
    ? `<div class="cu-extra" title="Custo extra">${I.px("extra")}<span>${esc(c.custoExtra)}</span></div>` : "");
  const origens = (c) => (c.origens || []).map((o) =>
    `<span class="cu-orig" style="--c:${cor("Origem", I.nomeOrigem(o))}" title="Origem: ${esc(o)}">${I.origem(o)}${c.origens.length === 1 ? `<span>${esc(o)}</span>` : ""}</span>`).join("");
  const palavras = (c, n = 2) => (c.palavras || []).slice(0, n).map((p) =>
    `<span class="cu-tag" style="--c:${cor("Palavra Chave", p)}">${esc(p)}</span>`).join("")
    + ((c.palavras || []).length > n ? `<span class="cu-tag cu-tag-mais" title="${esc(c.palavras.slice(n).join(", "))}">+${c.palavras.length - n}</span>` : "");
  const pip = (c) => `<span class="cu-pip" title="Raridade: ${esc(c.raridade || "—")}"></span>`;
  const rodape = (c, comPip = true) =>
    `<div class="cu-rodape">${comPip ? pip(c) : ""}<span class="cu-origens">${origens(c)}</span><span class="cu-tags">${palavras(c)}</span></div>`;
  const nome = (c) => `<h3 class="cu-nome">${esc(c.nome)}</h3>`;

  // ---------- Estilos ----------
  const LAYOUT = {
    a: (c) => `
      <div class="cu-topo">${arte(c)}${gema(c)}${ats(c, false)}</div>
      <div class="cu-faixa">${nome(c)}${tipo(c)}</div>
      ${texto(c)}${extra(c)}${rodape(c)}`,
    b: (c) => `
      ${arte(c)}
      <div class="cu-coluna">${gema(c)}<span class="cu-sep"></span>${ats(c, false)}${pip(c)}</div>
      <div class="cu-titulo">${nome(c)}${tipo(c)}</div>
      <div class="cu-painel">${extra(c)}${texto(c)}${rodape(c, false)}</div>`,
    c: (c) => `
      <div class="cu-cabeca">${nome(c)}${gema(c)}</div>
      <div class="cu-linha-tipo">${tipo(c)}</div>
      ${arte(c)}${ats(c, true)}
      ${texto(c)}${extra(c)}${rodape(c)}`,
  };

  const classeRaridade = (r) => (r ? "rar-" + String(r).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "") : "");

  function html(c, { estilo = estiloAtual(), idx = "", tag = "button" } = {}) {
    const e = ESTILOS.includes(estilo) ? estilo : "c";
    const attrs = tag === "button" ? ` type="button" data-idx="${idx}" aria-haspopup="dialog" aria-label="${esc(c.nome)}"` : "";
    return `<${tag} class="carta-u est-${e} ${classeRaridade(c.raridade)}" style="--rar:${cor("Raridade", c.raridade)}"${attrs}>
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
    return "c";
  }
  function definirEstilo(e) {
    if (!ESTILOS.includes(e)) return;
    try { localStorage.setItem(CHAVE, e); } catch { /* sem localStorage */ }
  }

  window.AsterCarta = { html, ajustar, custo, estilo: estiloAtual, definirEstilo, atributos, ESTILOS, classeRaridade };
})();
