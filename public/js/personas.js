// Componentes compartilhados: cards com símbolo, cabeçalho de janela e raças/classes
// (usados em Explorar e Ferramentas). Depende de common.js.
(() => {
  const esc = window.escapeHTML;
  const md = (s) => window.mdHTML(s);
  const mdRegras = (s) => window.mdHTML(s, { termos: true }); // texto de regra: termos viram link para o sumário
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  const cardEntidade = ({ idx, simbolo, nome, sub, texto, rubro, extra = "" }) => `
    <button class="entidade${rubro ? " rubro" : ""}" data-idx="${idx}" aria-haspopup="dialog">
      <span class="simbolo" aria-hidden="true">${simbolo}</span>
      <h3>${esc(nome)}</h3>
      ${sub ? `<span class="sub">${esc(sub)}</span>` : ""}
      <p>${esc(texto)}</p>
      ${extra}
      <span class="mais">Ler mais →</span>
    </button>`;

  const cabecaModal = (simbolo, nome, sub, rubro) => `
    <div class="modal-cabeca">
      <span class="simbolo-g${rubro ? " rubro" : ""}" aria-hidden="true">${simbolo}</span>
      <div>${sub ? `<span class="eyebrow" style="margin-bottom:.3rem">${esc(sub)}</span>` : ""}<h2>${esc(nome)}</h2></div>
    </div>`;

  // ---------- Raças e classes ----------
  const nomeExibido = (x) => (x.nome.includes(":") ? x.nome.split(":").map((s) => s.trim())[1] : x.nome);
  const grupo = (x) => (x.nome.includes(":") ? x.nome.split(":")[0].trim() : "");
  const subtitulo = (x) => (grupo(x) ? grupo(x) + " · " : "") + (x.origens.length ? "Origens: " + x.origens.join(", ") : "");

  const cardPersona = (x, i) => cardEntidade({
    idx: i, simbolo: window.monograma(nomeExibido(x)), nome: nomeExibido(x), sub: subtitulo(x), texto: x.resumo,
    rubro: x.tipo === "classe",
    extra: `<span class="mini-stats"><span class="stat vida">Vida<b>${x.vida}</b></span><span class="stat energia">Energia<b>${x.energia}</b></span></span>`,
  });

  function fichaTecnica(x, { aberta = false } = {}) {
    const attrs = Object.entries(x.atributos).map(([k, v]) => `<span class="attr">+${v} ${k}</span>`);
    if (x.livres) attrs.push(`<span class="attr">+${x.livres} pontos livres</span>`);
    const rotuloHab = x.tipo === "raca" ? "Habilidade Inata" : "Habilidade Característica";
    return `
      <details class="tecnica"${aberta ? " open" : ""}>
        <summary>Ficha técnica</summary>
        <div class="tecnica-corpo">
          <div class="stats">
            <span class="stat vida">Vida inicial<b>${x.vida}</b></span>
            <span class="stat energia">Energia inicial<b>${x.energia}</b></span>
          </div>
          <span class="eyebrow" style="margin:.4rem 0 .4rem">Atributos iniciais</span>
          <div class="attr-list">${attrs.join("") || '<span class="dim">—</span>'}</div>
          <span class="eyebrow" style="margin:.4rem 0 .4rem">Origens</span>
          <div class="attr-list">${x.origens.map((o) => `<a class="origem-link" href="catalogos.html?origem=${encodeURIComponent(o)}#cartas" data-filtra-origem="${esc(o)}">${esc(o)}</a>`).join("") || '<span class="dim">—</span>'}</div>
          ${x.habilidade.nome ? `
          <div class="skill" style="margin-top:6px">
            <span class="eyebrow" style="margin:.2rem 0 .3rem;font-size:.66rem">${rotuloHab}</span>
            <b>${esc(x.habilidade.nome)}</b>
            <div class="md" style="font-size:.93rem">${mdRegras(x.habilidade.conteudo || x.habilidade.texto)}</div>
          </div>` : ""}
        </div>
      </details>`;
  }

  // ---------- Origens próprias de uma classe (ex.: os Pactos do Cultista) ----------
  // Cada sub-origem vira uma lista de habilidades (cartas daquela origem) dentro da página da classe.
  // As sub-origens são descobertas nas cartas, então novos pactos aparecem sozinhos.
  const SUBORIGENS = {
    Cultista: { titulo: "Pactos", casa: (o) => /^pacto\s+d/i.test(o) },
  };
  const subOrigensDe = (x) => x.tipo === "classe" && x.origens.map((o) => SUBORIGENS[o]).find(Boolean);

  const itemHabilidade = (c) => {
    const meta = [c.tipo, c.modo, c.custo && `Custo ${c.custo}`, c.raridade].filter(Boolean).join(" · ");
    return `
      <details class="hab-item">
        <summary><span>${esc(c.nome)}</span>${meta ? `<span class="hab-meta">${esc(meta)}</span>` : ""}</summary>
        <div class="md">${mdRegras(c.conteudo || c.texto) || '<p class="dim">Sem descrição.</p>'}</div>
      </details>`;
  };

  function htmlSubOrigens(cfg, cartas) {
    const origens = [...new Set(cartas.flatMap((c) => c.origens))].filter(cfg.casa).sort((a, b) => a.localeCompare(b, "pt"));
    if (!origens.length) return `<p class="dim">Nenhuma habilidade de ${esc(cfg.titulo.toLowerCase())} encontrada.</p>`;
    return `<div class="locais">${origens.map((o) => {
      const daOrigem = cartas.filter((c) => c.origens.includes(o));
      // A carta com o mesmo nome da origem é a descrição do próprio pacto.
      const intro = daOrigem.find((c) => norm(c.nome) === norm(o));
      const habs = daOrigem.filter((c) => c !== intro).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
      return `
        <details class="suborigem">
          <summary><span>${esc(o)}</span><span class="tag">${habs.length} ${habs.length === 1 ? "habilidade" : "habilidades"}</span></summary>
          <div class="suborigem-corpo">
            ${intro ? `<div class="md">${mdRegras(intro.conteudo || intro.texto)}</div>` : ""}
            <div class="hab-lista">${habs.map(itemHabilidade).join("") || '<p class="dim">Nenhuma habilidade.</p>'}</div>
            <a class="origem-link" href="catalogos.html?origem=${encodeURIComponent(o)}#cartas" data-filtra-origem="${esc(o)}">Ver no catálogo de cartas →</a>
          </div>
        </details>`;
    }).join("")}</div>`;
  }

  function preencherSubOrigens(dlg, cfg) {
    const alvo = dlg.querySelector("[data-suborigens]");
    if (!alvo) return;
    const pronto = window.AsterDB?.cartas ? window.AsterDB.cartas() : Promise.resolve([]);
    pronto.then((cartas) => {
      if (!alvo.isConnected) return; // outra janela foi aberta nesse meio tempo
      alvo.innerHTML = cartas.length ? htmlSubOrigens(cfg, cartas)
        : '<p class="dim">O catálogo de cartas não está disponível agora.</p>';
    }).catch(() => { if (alvo.isConnected) alvo.innerHTML = '<p class="dim">Não foi possível carregar as habilidades.</p>'; });
  }

  const abrirPersona = (x, opcoes) => {
    const sub = subOrigensDe(x);
    const dlg = window.abrirModal(`
    ${cabecaModal(window.monograma(nomeExibido(x)), nomeExibido(x), x.tipo === "raca" ? "Raça" : "Classe", x.tipo === "classe")}
    <div class="md">${mdRegras(x.conteudo || x.resumo)}</div>
    ${fichaTecnica(x, opcoes)}
    ${sub ? `<section class="suborigens">
      <span class="eyebrow">${esc(sub.titulo)} · Origens da classe</span>
      <div data-suborigens><p class="dim">Carregando habilidades…</p></div>
    </section>` : ""}
    ${x.lore ? `<div class="lore"><span class="eyebrow">Do livro · Lore</span><div class="md">${md(x.lore)}</div></div>` : ""}`, { largo: true });
    if (sub) preencherSubOrigens(dlg, sub);
    return dlg;
  };

  const casaBusca = (x, q) => !q ||
    norm([x.nome, x.resumo, x.origens.join(" "), x.habilidade.nome, x.habilidade.texto, x.lore || ""].join(" ")).includes(norm(q));

  window.AsterUI = { cardEntidade, cabecaModal, cardPersona, fichaTecnica, abrirPersona, casaBusca, nomeExibido, grupo, norm };
})();
