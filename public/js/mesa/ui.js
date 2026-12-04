/* Mesa do Mestre — interface (barra, ferramentas, painel lateral, atalhos, salvar).
   Liga MesaEstado ⇄ MesaMapa ⇄ DOM. */
(function () {
  "use strict";

  const R = window.MesaRegras, G = window.MesaGeo, C = window.MesaCombate, Mov = window.MesaMov, E = window.MesaEfeitos;
  const esc = window.escapeHTML || ((s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const $ = (id) => document.getElementById(id);

  const store = window.MesaEstado.criar();
  // Mesa online (Fase 7). Ao sair como jogador, a cena local guardada volta.
  const online = window.MesaOnline.criar(store, { aoSairComoJogador: () => { if (!store.carregarLocal()) store.carregar(window.MesaEstado.cenaVazia()); } });
  const carregou = store.carregarLocal();

  // Modelo usado pela ferramenta Token / Objeto (lembrado entre sessões).
  const PREF = "aster66.mesa.pref.v1";
  let pref = { tokenTipo: "inimigo", tokenNome: "", objetoTipo: "caixa" };
  try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF) || "{}")); } catch (e) { /* sem storage */ }
  const salvarPref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* ignora */ } };

  const DICAS = {
    selecionar: "Arraste tokens e objetos para mover (Shift = ignora obstáculos) · M mostra/esconde o alcance · roda do mouse = zoom",
    token: "Clique numa casa para colocar o token",
    objeto: "Arraste para cobrir a área do objeto",
    parede: "Arraste entre cantos da grade · Shift trava na reta",
    regua: "Arraste para medir distância e alcance",
    zona: "Arraste para cobrir a área da zona (névoa, fogo, gelo…) · depois edite gatilhos e duração",
    apagar: "Clique num token, objeto ou parede para apagar",
  };

  const mapa = window.MesaMapa.criar($("mesa-canvas"), store, {
    aoSelecionar: (sel) => { if (sel && (abaAtual !== "acao" || sel.col !== "tokens")) abrirAba("token"); renderSelecionado(); renderLista(); },
    remover: (lista) => removerItens(lista, "Apagar"),
    aoStatus: (t) => { $("mesa-coord").textContent = t; },
    aoSoltarToken: (d) => abrirEscolhaMovimento(d),
    // mesa online: jogador só arrasta os próprios tokens; espectador nada
    podeArrastar: (it) => !online.ativo || (it.col === "tokens" ? online.podeMexer(it.id) : online.papel === "mestre"),
    aoCancelarPendente: () => fecharEscolhaMovimento(),
    criarToken(c) {
      const tipo = R.tipoToken(pref.tokenTipo);
      const base = (pref.tokenNome || "").trim() || tipo.nome;
      const id = store.adicionar("tokens", { nome: proximoNome(base), tipo: tipo.id, x: c.x, y: c.y, tamanho: 1, ficha: C.fichaPadrao(tipo.id) }, "Colocar token");
      mapa.selecionar({ col: "tokens", id });
    },
    criarObjeto(r) {
      const tipo = R.tipoObjeto(pref.objetoTipo);
      const id = store.adicionar("objetos", Object.assign({ nome: tipo.nome, tipo: tipo.id, bloqueia: tipo.bloqueia, cobertura: tipo.cobertura, terreno: tipo.terreno || "normal" }, r), "Desenhar objeto");
      mapa.selecionar({ col: "objetos", id });
    },
    criarZona(r) {
      let id = null;
      store.lote("Desenhar zona", (tx) => { id = E.criarZona(tx, { nome: proximaZona(), celulas: G.celulasRet(r) }); });
      if (id) { definirFerramenta("selecionar"); mapa.selecionar({ col: "zonas", id }); }
    },
    criarParede(seg) {
      store.adicionar("paredes", Object.assign({ porta: false }, seg), "Desenhar parede");
    },
  });

  // ---------- custo do movimento (combate) ----------
  // Ao soltar um token no combate, a mesa propõe como pagar; nada é gasto sem o clique do mestre.
  let escolha = null; // { el, d }
  function abrirEscolhaMovimento(d) {
    const t = store.cena.tokens[d.id], f = t && C.ficha(t);
    if (!store.cena.combate.ativo || !f) return false;
    fecharEscolhaMovimento();
    const info = d.info, D = Mov.deslocamento(f).metros;
    const opcoes = info.custo != null ? Mov.opcoesCusto(f, info.custo) : [];
    opcoes.push({ rotulo: "Sem gastar", gasto: {}, sem: true });
    const avisos = [];
    if (info.custo == null) avisos.push("Não há caminho até aqui.");
    else if (!info.parar) avisos.push("Termina em cima de outro token ou obstáculo.");
    else if (D && !Mov.faixa(info.custo, D)) avisos.push("Fora do alcance de 1 Ação.");
    if (info.ignorou) avisos.push("Ignorando obstáculos (salto/teleporte).");
    const imp = C.impedimentos(f, "movimento");
    if (imp.length) avisos.push(`Não pode se mover (${imp.join(", ")}).`);
    const el = document.createElement("div");
    el.className = "mesa-mov";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Custo do movimento");
    el.innerHTML = `<div class="mesa-mov-cab"><b>${esc(t.nome)}</b> · ${info.custo != null ? info.custo + " m" : "sem caminho"}</div>
      ${avisos.map((a) => `<p class="mesa-mov-aviso">${esc(a)}</p>`).join("")}
      <div class="mesa-mov-ops">${opcoes.map((o, i) => `<button class="mesa-btn mesa-btn-texto${i === 0 ? " mesa-btn-primario" : ""}" data-i="${i}">${esc(o.rotulo)}</button>`).join("")}
      <button class="mesa-btn mesa-btn-texto" data-cancelar>Cancelar</button></div>`;
    const palco = document.querySelector(".mesa-palco");
    palco.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight, P = palco.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(P.width - w - 8, d.tela.x - w / 2)) + "px";
    el.style.top = Math.max(8, Math.min(P.height - h - 8, d.tela.y + 8)) + "px";
    el.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => confirmarMovimento(d, opcoes[+b.dataset.i], avisos)));
    el.querySelector("[data-cancelar]").addEventListener("click", () => fecharEscolhaMovimento());
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    escolha = { el, d };
    const primeiro = el.querySelector("[data-i]");
    if (primeiro) primeiro.focus({ preventScroll: true });
    return true;
  }
  function fecharEscolhaMovimento() {
    if (!escolha) return;
    escolha.el.remove();
    escolha = null;
    mapa.limparPendente();
  }
  function confirmarMovimento(d, op, avisos) {
    const t = store.cena.tokens[d.id];
    fecharEscolhaMovimento();
    if (!t) return;
    const g = op.gasto || {}, custo = d.info.custo != null ? d.info.custo : G.distancia(t, d.pos);
    const extra = [];
    if (d.info.ignorou) extra.push("ignorando obstáculos");
    if (avisos.some((a) => /Fora do alcance|caminho|Não pode/.test(a))) extra.push("fora da regra");
    store.lote(`Mover ${t.nome} (${custo} m)`, (tx) => {
      tx.editar("tokens", t.id, { x: d.pos.x, y: d.pos.y });
      if (g.acoes || g.reacoes || g.movLivre) C.mexer(tx, t.id, (f) => {
        f.acoes = Math.max(0, f.acoes - (g.acoes || 0));
        f.reacoes = Math.max(0, f.reacoes - (g.reacoes || 0));
        f.movLivre = Math.max(0, (f.movLivre || 0) - (g.movLivre || 0));
      });
      tx.log(`${t.nome} moveu ${custo} m · ${op.sem ? "sem gastar" : op.rotulo}${extra.length ? " (" + extra.join(", ") + ")" : ""}`, { tipo: "mov" });
    });
  }

  const App = { store, mapa, esc, render: () => {}, selecionar: (sel) => { mapa.selecionar(sel); if (sel) abrirAba("token"); } };
  const UC = window.MesaUICombate(App);
  const UA = window.MesaUIAcao(App);
  const UE = window.MesaUIEfeitos(App);
  const UF = window.MesaUIFichas(App);
  const UO = window.MesaUIOnline(App, online);
  App.abrirAba = (a) => abrirAba(a);
  App.carregarAcao = (id, acao, alvos) => { abrirAba("acao"); UA.carregar(id, acao, alvos); };
  function proximaZona() {
    const usados = new Set(Object.values(store.cena.zonas || {}).map((z) => z.nome));
    let n = 1; while (usados.has("Zona " + n)) n++;
    return "Zona " + n;
  }
  App.avisarNpcZerou = (id) => UC.avisarNpcZerou(id);
  App.definirFerramenta = (f) => definirFerramenta(f);
  App.abrirAcao = (id) => { abrirAba("acao"); UA.definirUsuario(id); };

  // "Inimigo" → "Inimigo 1", "Inimigo 2"… (sem repetir nomes da cena)
  function proximoNome(base) {
    const usados = new Set(Object.values(store.cena.tokens).map((t) => t.nome));
    if (/\d$/.test(base) && !usados.has(base)) return base;
    let n = 1;
    while (usados.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }

  // ---------- ferramentas ----------
  function definirFerramenta(f) {
    mapa.definirFerramenta(f);
    document.querySelectorAll(".mesa-ferr").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ferr === f)));
    $("mesa-dica").textContent = DICAS[f] || "";
    renderColocar();
  }
  document.querySelectorAll(".mesa-ferr").forEach((b) => b.addEventListener("click", () => definirFerramenta(b.dataset.ferr)));

  function renderColocar() {
    const sec = $("sec-colocar"), f = mapa.ferramenta;
    if (f === "token") {
      sec.innerHTML = `<h2>Novo token</h2><div class="mesa-form">
        <label>Tipo <select class="select" id="col-tipo">${R.TIPOS_TOKEN.map((t) => `<option value="${t.id}"${t.id === pref.tokenTipo ? " selected" : ""}>${t.nome}</option>`).join("")}</select></label>
        <label>Nome base <input class="input" id="col-nome" value="${esc(pref.tokenNome)}" placeholder="${esc(R.tipoToken(pref.tokenTipo).nome)}"></label>
        <p class="mesa-nota">Cada clique cria um token numerado, já com ficha de combate básica (edite Vida e atributos depois).</p></div>`;
      $("col-tipo").onchange = (e) => { pref.tokenTipo = e.target.value; salvarPref(); $("col-nome").placeholder = R.tipoToken(pref.tokenTipo).nome; };
      $("col-nome").oninput = (e) => { pref.tokenNome = e.target.value; salvarPref(); };
    } else if (f === "objeto") {
      sec.innerHTML = `<h2>Novo objeto</h2><div class="mesa-form">
        <label>Tipo <select class="select" id="col-otipo">${R.TIPOS_OBJETO.map((t) => `<option value="${t.id}"${t.id === pref.objetoTipo ? " selected" : ""}>${t.nome}</option>`).join("")}</select></label>
        <p class="mesa-nota">Arraste no mapa para definir o tamanho. Bloqueio e cobertura podem ser trocados depois.</p></div>`;
      $("col-otipo").onchange = (e) => { pref.objetoTipo = e.target.value; salvarPref(); };
    } else {
      sec.innerHTML = "";
    }
  }

  // ---------- item selecionado ----------
  const opcoes = (lista, atual) => lista.map((t) => `<option value="${t.id}"${t.id === atual ? " selected" : ""}>${esc(t.nome)}</option>`).join("");

  function renderSelecionado() {
    const sec = $("sec-selecionado"), sel = mapa.selecao;
    const item = sel && store.cena[sel.col][sel.id];
    mapa.definirPrevia(null); // a ficha do token recoloca, se o bloco Empurrar/puxar estiver aberto
    if (!item) { sec.innerHTML = ""; return; }

    const abertos = new Set([...sec.querySelectorAll("details[data-chave][open]")].map((d) => d.dataset.chave));
    if (sec.dataset.id !== sel.id) abertos.delete("forcado"); // trocou de token: a prévia de empurrar não segue junto
    sec.dataset.id = sel.id;
    if (sel.col === "tokens") {
      const tipo = R.tipoToken(item.tipo);
      sec.innerHTML = `<div class="ficha-cab"><span class="pino" style="background:${esc(item.cor || tipo.cor)}"></span><h2>${esc(item.nome)}</h2><span class="dim">${esc(tipo.nome)}</span></div>
        ${UC.renderFicha(sec, item)}
        ${UE.htmlFicha(item, C.ficha(item) || {})}
        ${UF.htmlToken(item)}
        <details class="ficha-bloco" data-chave="aparencia"${abertos.has("aparencia") ? " open" : ""}><summary>Token e notas</summary><div class="mesa-form">
        <label>Nome <input class="input" data-campo="nome" value="${esc(item.nome)}"></label>
        <div class="mesa-linha">
          <label>Tipo <select class="select" data-campo="tipo">${opcoes(R.TIPOS_TOKEN, item.tipo)}</select></label>
          <label>Sigla <input class="input" data-campo="sigla" maxlength="3" value="${esc(item.sigla || "")}" placeholder="auto"></label>
        </div>
        <div class="mesa-linha">
          <label>Cor <input type="color" data-campo="cor" value="${esc(item.cor || tipo.cor)}"></label>
          <label>Tamanho <select class="select" data-campo="tamanho" data-num>${[1, 2, 3, 4].map((n) => `<option value="${n}"${n === (item.tamanho || 1) ? " selected" : ""}>${n}×${n} m</option>`).join("")}</select></label>
        </div>
        <label class="mesa-check"><input type="checkbox" data-campo="oculto"${item.oculto ? " checked" : ""}> Oculto dos jogadores</label>
        <label>Dono (invocação) <select class="select" data-campo="dono"><option value="">—</option>${Object.values(store.cena.tokens).filter((t) => t.id !== item.id).map((t) => `<option value="${esc(t.id)}"${t.id === item.dono ? " selected" : ""}>${esc(t.nome)}</option>`).join("")}</select></label>
        ${item.dono ? `<label class="mesa-check"><input type="checkbox" data-campo="invocacao.someAoDano"${item.invocacao && item.invocacao.someAoDano ? " checked" : ""}> Some ao receber dano</label>
        <label class="mesa-check"><input type="checkbox" data-campo="invocacao.exaustaoNoDono"${item.invocacao && item.invocacao.exaustaoNoDono ? " checked" : ""}> Exaustão vai para o dono</label>` : ""}
        <label>Notas <textarea class="input" data-campo="notas" rows="3">${esc(item.notas || "")}</textarea></label>
        <div class="mesa-acoes">
          <button class="mesa-btn mesa-btn-texto" data-acao="centralizar">Centralizar</button>
          <button class="mesa-btn mesa-btn-texto" data-acao="duplicar">Duplicar</button>
          <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-acao="remover">Remover</button>
        </div></div></details>`;
      sec.querySelectorAll("details.ficha-bloco:not([data-chave])").forEach((d) => { d.dataset.chave = "atributos"; });
      sec.querySelectorAll("details[data-chave]").forEach((d) => { if (abertos.has(d.dataset.chave)) d.open = true; });
      UC.ligarFicha(sec, item);
      UE.ligarFicha(sec, item);
      UF.ligarToken(sec, item);
    } else if (sel.col === "objetos") {
      sec.innerHTML = `<h2>Objeto</h2><div class="mesa-form">
        <label>Nome <input class="input" data-campo="nome" value="${esc(item.nome || "")}"></label>
        <div class="mesa-linha">
          <label>Tipo <select class="select" data-campo="tipo">${opcoes(R.TIPOS_OBJETO, item.tipo)}</select></label>
          <label>Cor <input type="color" data-campo="cor" value="${esc(item.cor || R.tipoObjeto(item.tipo).cor)}"></label>
        </div>
        <div class="mesa-linha">
          <label>Largura (m) <input class="input" type="number" min="1" max="200" data-campo="w" data-num value="${item.w}"></label>
          <label>Altura (m) <input class="input" type="number" min="1" max="200" data-campo="h" data-num value="${item.h}"></label>
        </div>
        <label>Cobertura <select class="select" data-campo="cobertura">${opcoes(R.COBERTURAS, item.cobertura || "nenhuma")}</select></label>
        <label class="mesa-check"><input type="checkbox" data-campo="bloqueia"${item.bloqueia ? " checked" : ""}> Bloqueia a passagem</label>
        <label class="mesa-check"><input type="checkbox" data-campo="terreno"${R.terrenoDificil(item) ? " checked" : ""}> Terreno difícil (custa 2 m por casa)</label>
        ${UE.htmlObjeto(item)}
        <label>Notas <textarea class="input" data-campo="notas" rows="2">${esc(item.notas || "")}</textarea></label>
        <div class="mesa-acoes">
          <button class="mesa-btn mesa-btn-texto" data-acao="duplicar">Duplicar</button>
          <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-acao="remover">Remover</button>
        </div></div>`;
      UE.ligarObjeto(sec, item);
    } else if (sel.col === "zonas") {
      sec.innerHTML = UE.htmlZona(item);
      sec.querySelectorAll("details[data-chave]").forEach((d) => { if (abertos.has(d.dataset.chave)) d.open = true; });
      UE.ligarZona(sec, item);
    } else {
      sec.innerHTML = `<h2>Parede</h2><div class="mesa-form">
        <p class="mesa-nota">${G.comprimentoParede(item)} m de comprimento.</p>
        <label class="mesa-check"><input type="checkbox" data-campo="porta"${item.porta ? " checked" : ""}> É uma porta</label>
        <label class="mesa-check"><input type="checkbox" data-campo="aberta"${item.aberta ? " checked" : ""}> Porta aberta</label>
        <div class="mesa-acoes"><button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-acao="remover">Remover</button></div></div>`;
    }

    sec.querySelectorAll("[data-campo]").forEach((el) => {
      el.addEventListener("change", () => {
        const campo = el.dataset.campo;
        let v = el.type === "checkbox" ? el.checked : el.value;
        if (campo === "terreno") v = v ? "dificil" : "normal";
        if ("num" in el.dataset) v = Math.max(1, parseInt(v, 10) || 1);
        if ("num0" in el.dataset) v = Math.max(0, parseInt(v, 10) || 0);
        if (campo === "dono") v = v || null;
        let patch = { [campo]: v };
        if (campo.startsWith("invocacao.")) patch = { invocacao: Object.assign({}, item.invocacao, { [campo.slice(10)]: v }) };
        if (campo === "vidaMax") patch.vida = v ? Math.min(v, item.vidaMax ? Number(item.vida) || 0 : v) : 0;
        if (campo === "vida" && item.vidaMax) patch.vida = Math.min(v, item.vidaMax);
        if (campo === "tipo" && sel.col === "tokens") patch.cor = R.tipoToken(v).cor; // tipo novo → cor padrão do tipo
        if (campo === "tipo" && sel.col === "objetos") { const t = R.tipoObjeto(v); Object.assign(patch, { cor: t.cor, bloqueia: t.bloqueia, cobertura: t.cobertura, terreno: t.terreno || "normal" }); }
        if (campo === "sigla") patch.sigla = String(v).trim().toUpperCase();
        store.editar(sel.col, sel.id, patch, "Editar " + (item.nome || sel.col));
      });
    });
    sec.querySelectorAll("[data-acao]").forEach((b) => b.addEventListener("click", () => acao(b.dataset.acao)));
  }

  // Remove itens e tira tokens removidos da ordem de combate (mantendo a vez em quem estava).
  function removerItens(lista, rotulo) {
    store.lote(rotulo || "Remover", (tx) => {
      const c = tx.ler("combate"), atual = c.ordem[c.vez];
      lista.forEach(([col, id]) => { if (tx.ler(col, id)) tx.remover(col, id); });
      const ordem = c.ordem.filter((id) => tx.ler("tokens", id));
      if (ordem.length !== c.ordem.length) {
        let vez = ordem.indexOf(atual);
        if (vez < 0) vez = Math.min(c.vez, Math.max(0, ordem.length - 1));
        tx.editar("combate", null, { ordem, vez });
      }
    });
  }

  function acao(qual) {
    const sel = mapa.selecao;
    const item = sel && store.cena[sel.col][sel.id];
    if (!item) return;
    if (qual === "remover") removerItens([[sel.col, sel.id]], "Remover " + (item.nome || ""));
    if (qual === "centralizar") mapa.centralizarEm(sel.col === "zonas" ? item.celulas[0] : item);
    if (qual === "duplicar" && sel.col !== "zonas") {
      const copia = JSON.parse(JSON.stringify(item));
      delete copia.id;
      const m = store.cena.mapa, w = item.w || item.tamanho || 1;
      copia.x = Math.min(m.largura - w, item.x + 1);
      if (sel.col === "tokens") copia.nome = proximoNome(String(item.nome || "Token").replace(/\s+\d+$/, ""));
      const id = store.adicionar(sel.col, copia, "Duplicar");
      mapa.selecionar({ col: sel.col, id });
    }
  }

  // ---------- lista da cena ----------
  function renderLista() {
    const sec = $("sec-lista"), cena = store.cena, sel = mapa.selecao;
    const tokens = Object.values(cena.tokens), objetos = Object.values(cena.objetos), zonas = Object.values(cena.zonas || {});
    const atual = (col, id) => (sel && sel.col === col && sel.id === id ? ' aria-current="true"' : "");
    const grupo = (rotulo, itens, col) => !itens.length ? "" : `<p class="mesa-sub">${rotulo} · ${itens.length}</p><ul class="mesa-lista">${itens.map((i) => {
      const cor = i.cor || (col === "tokens" ? R.tipoToken(i.tipo).cor : col === "zonas" ? "#6b3fa0" : R.tipoObjeto(i.tipo).cor);
      const meta = col === "tokens" ? R.tipoToken(i.tipo).nome + (i.oculto ? " · oculto" : "") : col === "zonas" ? `${i.celulas.length} m²` : `${i.w}×${i.h} m` + (i.vidaMax ? ` · ${i.vida}/${i.vidaMax}` : "");
      return `<li><button data-col="${col}" data-id="${esc(i.id)}"${atual(col, i.id)}><span class="pino${col !== "tokens" ? " quad" : ""}" style="background:${esc(cor)}"></span>${esc(i.nome || "—")}<span class="meta">${esc(meta)}</span></button></li>`;
    }).join("")}</ul>`;
    const ordemTipo = (t) => R.TIPOS_TOKEN.findIndex((x) => x.id === t.tipo);
    tokens.sort((a, b) => ordemTipo(a) - ordemTipo(b) || String(a.nome).localeCompare(b.nome, "pt-BR", { numeric: true }));
    const nParedes = Object.keys(cena.paredes).length;
    sec.innerHTML = `<h2>Na cena</h2>` +
      (tokens.length || objetos.length || zonas.length ? grupo("Tokens", tokens, "tokens") + grupo("Objetos", objetos, "objetos") + grupo("Zonas", zonas, "zonas") : `<p class="mesa-vazio">Use as ferramentas Token e Objeto para montar a cena.</p>`) +
      (nParedes ? `<p class="mesa-nota" style="margin-top:10px">${nParedes} parede${nParedes > 1 ? "s" : ""}.</p>` : "");
    sec.querySelectorAll("button[data-id]").forEach((b) => b.addEventListener("click", () => {
      const item = store.cena[b.dataset.col][b.dataset.id];
      mapa.selecionar({ col: b.dataset.col, id: b.dataset.id });
      if (item) mapa.centralizarEm(b.dataset.col === "zonas" ? item.celulas[0] : item);
    }));
  }

  // ---------- mapa e fundo ----------
  function renderMapa() {
    const m = store.cena.mapa;
    if (document.activeElement !== $("mesa-nome")) $("mesa-nome").value = m.nome || "";
    $("mapa-largura").value = m.largura; $("mapa-altura").value = m.altura;
    const f = m.fundo;
    $("mapa-fundo-ajustes").hidden = !f;
    if (f) {
      $("fundo-celulas").value = f.celulas; $("fundo-opacidade").value = f.opacidade != null ? f.opacidade : 1;
      $("fundo-x").value = f.x || 0; $("fundo-y").value = f.y || 0;
    }
  }
  $("mesa-nome").addEventListener("change", (e) => store.editarMapa({ nome: e.target.value.trim() || "Nova cena" }, "Renomear cena"));
  const tamanho = (campo) => (e) => store.editarMapa({ [campo]: Math.max(5, Math.min(200, parseInt(e.target.value, 10) || 5)) }, "Tamanho do mapa");
  $("mapa-largura").addEventListener("change", tamanho("largura"));
  $("mapa-altura").addEventListener("change", tamanho("altura"));
  const ajusteFundo = (campo, conv) => (e) => {
    const f = store.cena.mapa.fundo; if (!f) return;
    store.editarMapa({ fundo: Object.assign({}, f, { [campo]: conv(e.target.value) }) }, "Ajustar fundo");
  };
  $("fundo-celulas").addEventListener("change", ajusteFundo("celulas", (v) => Math.max(1, parseFloat(v) || 1)));
  $("fundo-opacidade").addEventListener("change", ajusteFundo("opacidade", (v) => parseFloat(v)));
  $("fundo-x").addEventListener("change", ajusteFundo("x", (v) => parseFloat(v) || 0));
  $("fundo-y").addEventListener("change", ajusteFundo("y", (v) => parseFloat(v) || 0));
  $("fundo-remover").addEventListener("click", () => store.editarMapa({ fundo: null }, "Remover fundo"));
  $("mapa-fundo").addEventListener("change", (e) => {
    const arq = e.target.files[0];
    e.target.value = "";
    if (!arq) return;
    reduzirImagem(arq, 2400).then((src) => {
      store.editarMapa({ fundo: { src, celulas: store.cena.mapa.largura, x: 0, y: 0, opacidade: 1 } }, "Imagem de fundo");
    }).catch(() => alert("Não foi possível ler a imagem."));
  });

  // Reduz a imagem para caber no armazenamento do navegador (JPEG, lado maior ≤ max).
  function reduzirImagem(arq, max) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(arq), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", .82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(); };
      img.src = url;
    });
  }

  // ---------- desfazer, arquivo, salvar ----------
  function renderBarra() {
    const d = $("btn-desfazer"), r = $("btn-refazer");
    d.disabled = !store.podeDesfazer(); r.disabled = !store.podeRefazer();
    d.title = "Desfazer" + (store.rotuloDesfazer() ? ": " + store.rotuloDesfazer() : "") + " (Ctrl+Z)";
    r.title = "Refazer" + (store.rotuloRefazer() ? ": " + store.rotuloRefazer() : "") + " (Ctrl+Y)";
  }
  $("btn-desfazer").addEventListener("click", () => store.desfazer());
  $("btn-refazer").addEventListener("click", () => store.refazer());
  $("btn-zoom-mais").addEventListener("click", () => mapa.zoom(1.25));
  $("btn-zoom-menos").addEventListener("click", () => mapa.zoom(0.8));
  $("btn-enquadrar").addEventListener("click", () => mapa.enquadrar());

  $("btn-novo").addEventListener("click", () => {
    if (!confirm("Começar uma cena nova? A atual pode ser recuperada com Desfazer (ou salve o arquivo antes).")) return;
    store.substituir(window.MesaEstado.cenaVazia(), "Nova cena");
    mapa.selecionar(null); mapa.enquadrar();
  });
  $("btn-salvar").addEventListener("click", () => {
    const blob = new Blob([store.exportar()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (store.cena.mapa.nome || "cena").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "-").toLowerCase() + ".mesa.json";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("btn-abrir").addEventListener("click", () => $("arq-cena").click());
  $("arq-cena").addEventListener("change", (e) => {
    const arq = e.target.files[0];
    e.target.value = "";
    if (!arq) return;
    arq.text().then((txt) => { store.importar(txt); mapa.selecionar(null); mapa.enquadrar(); })
      .catch((err) => alert("Não foi possível abrir: " + err.message));
  });

  let timerSalvar = null;
  function agendarSalvar() {
    clearTimeout(timerSalvar);
    if (online.ativo && online.papel !== "mestre") { $("mesa-salvo").textContent = "Cena da mesa online"; return; } // a cena local do jogador fica guardada
    timerSalvar = setTimeout(() => {
      const ok = store.salvarLocal(), el = $("mesa-salvo");
      el.classList.toggle("is-erro", !ok);
      el.textContent = ok ? "Salvo neste navegador" : "Não coube no navegador (imagem de fundo grande?). Use Salvar arquivo.";
    }, 400);
  }

  // ---------- abas do painel ----------
  let abaAtual = "token";
  try { abaAtual = localStorage.getItem("aster66.mesa.aba") || "token"; } catch (e) { /* ignora */ }
  function abrirAba(qual) {
    abaAtual = qual;
    document.querySelectorAll(".mesa-abas [data-aba]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === qual)));
    document.querySelectorAll(".mesa-aba").forEach((p) => { p.hidden = p.dataset.aba !== qual; });
    try { localStorage.setItem("aster66.mesa.aba", qual); } catch (e) { /* ignora */ }
  }
  document.querySelectorAll(".mesa-abas [data-aba]").forEach((b) => b.addEventListener("click", () => abrirAba(b.dataset.aba)));

  // ---------- rolador ----------
  $("form-rolar").addEventListener("submit", (e) => {
    e.preventDefault();
    const expr = $("rolar-expr").value.trim() || "2d6";
    try { UC.rolarExpr(expr); } catch (err) { alert(err.message); }
  });
  document.querySelectorAll("[data-rolar]").forEach((b) => b.addEventListener("click", () => UC.rolarExpr(b.dataset.rolar)));

  function renderTudo() {
    renderBarra(); renderMapa(); renderSelecionado(); renderLista();
    UA.render();
    UC.renderTurno($("mesa-turno")); UC.renderOrdem($("sec-ordem")); UC.renderLembretes($("sec-lembretes")); UC.renderRegistro($("sec-registro"));
    UE.renderPendencias($("sec-pendencias")); UE.renderEfeitos($("sec-efeitos"));
    if (online.ativo && online.papel === "mestre") UO.render(); // tokens novos na lista de participantes
  }
  App.render = renderTudo;
  UF.iniciar();
  UO.iniciar();
  store.aoMudar(() => { fecharEscolhaMovimento(); renderTudo(); agendarSalvar(); });

  // Movimentos durante o combate entram no registro.
  store.posLote = E.posLote; // gatilhos "ao entrar" das zonas
  store.autoRegistro = (rotulo) => (store.cena.combate.ativo && /^Mover /.test(rotulo || "") ? rotulo : null);

  // ---------- atalhos ----------
  const ATALHOS = { v: "selecionar", t: "token", o: "objeto", p: "parede", z: "zona", r: "regua", e: "apagar" };
  const editando = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  document.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if (k === "escape" && escolha) { ev.preventDefault(); fecharEscolhaMovimento(); return; }
    if (k === "escape" && UA.mirando && !editando(ev.target)) { ev.preventDefault(); UA.pararMira(); return; }
    if (editando(ev.target)) return;
    if ((ev.ctrlKey || ev.metaKey) && k === "z" && !ev.shiftKey) { ev.preventDefault(); store.desfazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && (k === "y" || (k === "z" && ev.shiftKey))) { ev.preventDefault(); store.refazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === "d") { ev.preventDefault(); acao("duplicar"); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (k === " ") { ev.preventDefault(); mapa.definirEspaco(true); return; }
    if (ATALHOS[k]) { definirFerramenta(ATALHOS[k]); return; }
    if (k === "f") { mapa.enquadrar(); return; }
    if (k === "m") { const v = mapa.alternarAlcance(); $("mesa-coord").textContent = v ? "Alcance visível" : "Alcance oculto"; return; }
    if (k === "n" && store.cena.combate.ativo) { UC.acaoTurno("proximo"); return; }
    if (k === "+" || k === "=") { mapa.zoom(1.25); return; }
    if (k === "-") { mapa.zoom(0.8); return; }
    if (k === "delete" || k === "backspace") { if (mapa.selecao) { ev.preventDefault(); acao("remover"); } return; }
    if (k === "escape") { mapa.selecionar(null); mapa.limparRegua(); if (mapa.ferramenta !== "selecionar") definirFerramenta("selecionar"); return; }
    // setas: move o selecionado 1 casa
    const set = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    const sel = mapa.selecao;
    if (set && sel && sel.col !== "paredes" && sel.col !== "zonas") {
      ev.preventDefault();
      const it = store.cena[sel.col][sel.id], m = store.cena.mapa, w = it.w || it.tamanho || 1, h = it.h || it.tamanho || 1;
      const x = Math.max(0, Math.min(m.largura - w, it.x + set[0])), y = Math.max(0, Math.min(m.altura - h, it.y + set[1]));
      store.editar(sel.col, sel.id, { x, y }, "Mover " + (it.nome || ""));
    }
  });
  document.addEventListener("keyup", (ev) => { if (ev.key === " ") mapa.definirEspaco(false); });
  window.addEventListener("blur", () => mapa.definirEspaco(false));

  // ---------- início ----------
  function fichaExemplo(tipo, atrib, vida) {
    const f = C.fichaPadrao(tipo);
    Object.assign(f.atrib, atrib);
    f.vidaMax = f.vida = vida;
    f.reacoes = R.reacoes(f.atrib.destreza);
    return f;
  }
  if (!carregou) { // cena de exemplo para a primeira visita
    store.substituir({
      mapa: { nome: "Cena de exemplo", largura: 24, altura: 16 },
      tokens: {
        a: { nome: "Jogador 1", tipo: "jogador", x: 4, y: 8, tamanho: 1, ficha: fichaExemplo("jogador", { corpo: 1, destreza: 2, mente: 2, alma: 1 }, 14) },
        b: { nome: "Jogador 2", tipo: "jogador", x: 5, y: 10, tamanho: 1, ficha: fichaExemplo("jogador", { mente: 3, conhecimento: 2, alma: 2 }, 11) },
        c: { nome: "Inimigo 1", tipo: "inimigo", x: 16, y: 6, tamanho: 1, ficha: fichaExemplo("inimigo", { destreza: 1, mente: 1 }, 8) },
        d: { nome: "Bruto", tipo: "inimigo", x: 18, y: 9, tamanho: 2, ficha: fichaExemplo("inimigo", { corpo: 3 }, 20) },
      },
      objetos: {
        o1: { nome: "Caixas", tipo: "caixa", x: 10, y: 7, w: 2, h: 1, bloqueia: true, cobertura: "meia" },
        o2: { nome: "Rocha", tipo: "rocha", x: 12, y: 11, w: 2, h: 2, bloqueia: true, cobertura: "total" },
        o3: { nome: "Lama", tipo: "dificil", x: 7, y: 3, w: 4, h: 3, bloqueia: false, cobertura: "nenhuma" },
      },
      paredes: {
        p1: { x1: 20, y1: 2, x2: 20, y2: 6, porta: false },
        p2: { x1: 20, y1: 8, x2: 20, y2: 14, porta: false },
        p3: { x1: 20, y1: 6, x2: 20, y2: 8, porta: true },
      },
    }, "Cena de exemplo");
    store.limparHistorico();
  }
  definirFerramenta("selecionar");
  abrirAba(abaAtual);
  renderTudo();
  requestAnimationFrame(() => { mapa.redimensionar(); mapa.enquadrar(); });
})();
