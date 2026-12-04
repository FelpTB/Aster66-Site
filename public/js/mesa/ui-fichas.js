/* Mesa do Mestre — interface das fichas (Fase 6).
   Aba Cena → "Trazer para a mesa": criaturas do catálogo, minhas fichas na nuvem, ficha deste navegador, arquivo .json.
   Ficha do token → origem + "Gravar na ficha" (botão explícito; nada volta sozinho).
   Chamado por ui.js: window.MesaUIFichas(App). */
(function () {
  "use strict";

  const CHAVE_FICHA_LOCAL = "aster66:ficha:v1"; // a mesma da página Ficha

  window.MesaUIFichas = function (App) {
    const { store, mapa, esc } = App;
    const R = window.MesaRegras, G = window.MesaGeo, F = window.MesaFichas, DB = window.AsterDB;
    const n = (v) => Number(v) || 0;
    const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    let criaturas = null, carregandoCriaturas = false, erroCriaturas = "";
    let minhas = null, usuario = undefined, erroMinhas = "";
    let busca = "", tipoCriatura = "inimigo", qtd = 1, aviso = "";
    let sec = null;

    function lerLocal() { try { return JSON.parse(localStorage.getItem(CHAVE_FICHA_LOCAL) || "null"); } catch (e) { return null; } }

    async function carregarCriaturas() {
      if (criaturas || carregandoCriaturas) return;
      carregandoCriaturas = true;
      try { criaturas = DB && DB.ativo ? await DB.tabela("criaturas") : []; }
      catch (e) { erroCriaturas = (DB.traduzErro ? DB.traduzErro(e) : e.message) || "Falha ao carregar."; criaturas = []; }
      carregandoCriaturas = false;
      render();
    }
    async function carregarMinhas() {
      try {
        usuario = DB && DB.ativo ? await DB.auth.usuario() : null;
        minhas = usuario ? await DB.fichas.listar() : [];
      } catch (e) { erroMinhas = (DB.traduzErro ? DB.traduzErro(e) : e.message) || "Falha ao carregar."; minhas = []; }
      render();
    }

    // ---------- colocar no mapa ----------
    function casasLivres(qtas) {
      const m = store.cena.mapa, ocupado = new Set();
      Object.values(store.cena.tokens).forEach((t) => G.celulasRet({ x: t.x, y: t.y, w: t.tamanho || 1, h: t.tamanho || 1 }).forEach((c) => ocupado.add(G.chave(c))));
      Object.values(store.cena.objetos).forEach((o) => { if (o.bloqueia) G.celulasRet(o).forEach((c) => ocupado.add(G.chave(c))); });
      const cv = mapa.centroVisivel(), out = [];
      const fora = cv.x < 0 || cv.y < 0 || cv.x >= m.largura || cv.y >= m.altura; // tela fora do mapa → meio do mapa
      const c0 = fora ? { x: Math.floor(m.largura / 2), y: Math.floor(m.altura / 2) } : cv;
      const dentro = (c) => c.x >= 0 && c.y >= 0 && c.x < m.largura && c.y < m.altura;
      for (let r = 0; r < 30 && out.length < qtas; r++) {
        for (const c of r ? G.raio(c0, r).filter((x) => G.distancia(x, c0) === r) : [c0]) {
          if (out.length >= qtas) break;
          if (dentro(c) && !ocupado.has(G.chave(c))) { out.push(c); ocupado.add(G.chave(c)); }
        }
      }
      while (out.length < qtas) out.push(c0);
      return out;
    }
    function nomeLivre(base, usados) {
      if (!usados.has(base)) return base;
      let k = 2; while (usados.has(`${base} ${k}`)) k++;
      return `${base} ${k}`;
    }
    // modelos: [{nome, tipo, ficha, jogadas, notas, origem}]
    function colocar(modelos, rotulo) {
      const casas = casasLivres(modelos.length), usados = new Set(Object.values(store.cena.tokens).map((t) => t.nome));
      const ids = [];
      store.lote(rotulo, (tx) => {
        modelos.forEach((md, i) => {
          const nome = nomeLivre(md.nome, usados); usados.add(nome);
          const id = tx.adicionar("tokens", Object.assign({}, md, { nome, x: casas[i].x, y: casas[i].y, tamanho: 1 }));
          ids.push(id);
        });
        const c = tx.ler("combate");
        if (c.ativo) tx.editar("combate", null, { ordem: c.ordem.concat(ids) }); // entra no fim da ordem; dá para reordenar
        tx.log(`Entrou na cena: ${ids.map((id) => tx.ler("tokens", id).nome).join(", ")}${c.ativo ? " (fim da ordem)" : ""}`);
      });
      if (ids.length) { mapa.selecionar({ col: "tokens", id: ids[0] }); mapa.centralizarEm(store.cena.tokens[ids[0]]); App.abrirAba("token"); }
    }

    async function colocarCriatura(id) {
      const c = (criaturas || []).find((x) => x.id === id);
      if (!c) return;
      let porId = null;
      if ((c.cartas || []).length && DB && DB.ativo) {
        try { const todas = await DB.cartas(); porId = {}; todas.forEach((k) => { if (c.cartas.includes(k.id)) porId[k.id] = k; }); } catch (e) { porId = null; }
      }
      const k = Math.max(1, Math.min(20, n(qtd) || 1));
      const modelos = Array.from({ length: k }, () => F.deCriatura(c, porId, tipoCriatura));
      if (k > 1) modelos.forEach((md, i) => { md.nome = `${c.nome} ${i + 1}`; });
      colocar(modelos, k > 1 ? `${k}× ${c.nome}` : `Colocar ${c.nome}`);
    }
    async function colocarNuvem(id) {
      try {
        const linha = await DB.fichas.obter(id);
        colocar([F.deFichaSite(linha.dados, { fonte: "nuvem", id: linha.id })], `Colocar ${linha.nome}`);
      } catch (e) { aviso = "Não deu para abrir a ficha: " + (DB.traduzErro ? DB.traduzErro(e) : e.message); render(); }
    }
    function colocarLocal() {
      const d = lerLocal();
      if (!d) return;
      colocar([F.deFichaSite(d, { fonte: "navegador" })], `Colocar ${d.nome || "ficha"}`);
    }
    function colocarArquivo(arq) {
      const leitor = new FileReader();
      leitor.onload = () => {
        try {
          const dados = F.lerArquivo(String(leitor.result));
          colocar([F.deFichaSite(dados, { fonte: "arquivo", arquivo: arq.name, dados })], `Colocar ${dados.nome || arq.name}`);
          aviso = "";
        } catch (e) { aviso = e.message || "Arquivo inválido."; render(); }
      };
      leitor.readAsText(arq);
    }

    // ---------- aba Cena ----------
    function render() {
      sec = sec || document.getElementById("sec-importar");
      if (!sec) return;
      const aberto = sec.open;
      if (aberto && criaturas == null) carregarCriaturas();
      if (aberto && minhas == null && usuario === undefined) { usuario = null; carregarMinhas(); }
      const local = lerLocal();
      const lista = (criaturas || []).filter((c) => !busca || sem(c.nome).includes(sem(busca)) || (c.tipo || []).some((t) => sem(t).includes(sem(busca))));
      const foco = document.activeElement && document.activeElement.id === "imp-busca";
      sec.innerHTML = `<summary>Trazer para a mesa</summary>
        <div class="mesa-form">
          ${aviso ? `<p class="mesa-mov-aviso">${esc(aviso)}</p>` : ""}
          <p class="mesa-sub">Criaturas do catálogo</p>
          <div class="mesa-linha3">
            <label>Buscar <input class="input" id="imp-busca" value="${esc(busca)}" placeholder="nome ou tipo"></label>
            <label>Como <select class="select" id="imp-tipo">${R.TIPOS_TOKEN.filter((t) => t.id !== "jogador").map((t) => `<option value="${t.id}"${t.id === tipoCriatura ? " selected" : ""}>${esc(t.nome)}</option>`).join("")}</select></label>
            <label>Quantas <input class="input" type="number" min="1" max="20" id="imp-qtd" value="${qtd}"></label>
          </div>
          ${criaturas == null ? `<p class="dim">Carregando…</p>` : erroCriaturas ? `<p class="mesa-mov-aviso">${esc(erroCriaturas)}</p>` :
            lista.length ? `<ul class="mesa-lista imp-lista">${lista.slice(0, 60).map((c) => `<li><button data-imp="criatura" data-id="${esc(c.id)}">
              <span class="pino quad" style="background:${esc(R.tipoToken(tipoCriatura).cor)}"></span>${esc(c.nome)}
              <span class="meta">${esc([c.vida ? "♥ " + c.vida : "", c.nivel ? "Nv " + c.nivel : ""].filter(Boolean).join(" · "))}</span></button></li>`).join("")}</ul>`
            : `<p class="dim">${criaturas.length ? "Nenhuma criatura com esse nome." : "Nenhuma criatura no catálogo."}</p>`}

          <p class="mesa-sub">Fichas de personagem</p>
          ${usuario ? (minhas && minhas.length ? `<ul class="mesa-lista imp-lista">${minhas.map((x) => `<li><button data-imp="nuvem" data-id="${esc(x.id)}">
              <span class="pino" style="background:${esc(R.tipoToken("jogador").cor)}"></span>${esc(x.nome)}<span class="meta">${esc([x.raca, x.classe].filter(Boolean).join(" · "))}</span></button></li>`).join("")}</ul>`
              : erroMinhas ? `<p class="mesa-mov-aviso">${esc(erroMinhas)}</p>` : `<p class="dim">${minhas == null ? "Carregando…" : "Nenhuma ficha salva na sua conta."}</p>`)
            : `<p class="mesa-nota">Entre na sua conta (menu do topo) para ver as fichas salvas na nuvem. Fichas de outros jogadores chegam por arquivo .json (botão "Baixar" na página Ficha) até a mesa online.</p>`}
          ${local ? `<button class="mesa-btn mesa-btn-texto" data-imp="local">Ficha deste navegador: ${esc(local.nome || "sem nome")}</button>` : ""}
          <label>Arquivo de ficha (.json) <input class="input" type="file" id="imp-arquivo" accept=".json,application/json"></label>
          <p class="mesa-nota">A mesa copia atributos, Vida, Bloqueio, Esquiva, Deslocamento, condições e as cartas (como jogadas salvas). A Exaustão começa em 0. Nada volta para a ficha sem você pedir.</p>
        </div>`;
      ligar(foco);
    }
    function ligar(foco) {
      const b = sec.querySelector("#imp-busca");
      b.addEventListener("input", () => { busca = b.value; render(); });
      if (foco) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
      sec.querySelector("#imp-tipo").addEventListener("change", (e) => { tipoCriatura = e.target.value; render(); });
      sec.querySelector("#imp-qtd").addEventListener("change", (e) => { qtd = Math.max(1, Math.min(20, n(e.target.value) || 1)); });
      sec.querySelectorAll("[data-imp]").forEach((x) => x.addEventListener("click", () => {
        aviso = "";
        if (x.dataset.imp === "criatura") colocarCriatura(x.dataset.id);
        if (x.dataset.imp === "nuvem") colocarNuvem(x.dataset.id);
        if (x.dataset.imp === "local") colocarLocal();
      }));
      const arq = sec.querySelector("#imp-arquivo");
      arq.addEventListener("change", () => { if (arq.files[0]) colocarArquivo(arq.files[0]); arq.value = ""; });
    }
    function iniciar() {
      sec = document.getElementById("sec-importar");
      if (!sec) return;
      sec.addEventListener("toggle", () => render());
      if (DB && DB.auth && DB.auth.aoMudar) DB.auth.aoMudar(() => { usuario = undefined; minhas = null; erroMinhas = ""; if (sec.open) render(); });
      render();
    }

    // ---------- ficha do token: origem e gravar de volta ----------
    const FONTES = { nuvem: "ficha na nuvem", navegador: "ficha deste navegador", arquivo: "arquivo", criatura: "catálogo de criaturas" };
    function htmlToken(t) {
      const o = t.origem;
      if (!o) return "";
      const volta = o.fonte === "nuvem" ? "Gravar na ficha" : o.fonte === "navegador" ? "Gravar na ficha deste navegador" : o.fonte === "arquivo" ? "Baixar ficha atualizada" : "";
      return `<div class="ficha-bloco">
        <div class="ficha-topo"><b>Origem</b><span class="dim">${esc(FONTES[o.fonte] || o.fonte)}${o.arquivo ? " · " + esc(o.arquivo) : ""}</span></div>
        ${volta ? `<p class="mesa-nota">Volta para a ficha: Vida atual e Cicatrizes novas. Exaustão e condições ficam só na mesa.</p>
          <button class="mesa-btn mesa-btn-texto" data-volta>${volta}</button>` : ""}
      </div>`;
    }
    function ligarToken(secT, t) {
      const b = secT.querySelector("[data-volta]");
      if (b) b.addEventListener("click", () => gravar(t.id, b));
    }
    // Depois de gravar, as Cicatrizes já gravadas não contam de novo.
    const marcarGravado = (id) => {
      const t = store.cena.tokens[id], f = window.MesaCombate.ficha(t);
      store.editar("tokens", id, { origem: Object.assign({}, t.origem, { cicatrizesIni: f.cicatrizes, gravadoEm: new Date().toISOString() }) }, "Gravar na ficha");
    };
    async function gravar(id, botao) {
      const t = store.cena.tokens[id], o = t && t.origem;
      if (!o) return;
      try {
        if (o.fonte === "nuvem") {
          const linha = await DB.fichas.obter(o.id);
          if (!confirm(`Gravar em "${linha.nome}"?\n${F.resumoVolta(t, linha.dados)}`)) return;
          botao.disabled = true;
          const r = F.paraFichaSite(linha.dados, t);
          await DB.fichas.salvar({ id: o.id, dados: r.dados });
          marcarGravado(id);
          alert(`Ficha atualizada.${r.faltou ? ` ${r.faltou} Cicatriz(es) não couberam nas 8 linhas.` : ""}`);
        } else if (o.fonte === "navegador") {
          const d = lerLocal();
          if (!d) { alert("Não há ficha salva neste navegador."); return; }
          if ((d.nome || "") !== t.nome && !confirm(`A ficha deste navegador agora é "${d.nome || "sem nome"}", não "${t.nome}". Gravar mesmo assim?`)) return;
          if (!confirm(`Gravar na ficha deste navegador?\n${F.resumoVolta(t, d)}`)) return;
          const r = F.paraFichaSite(d, t);
          localStorage.setItem(CHAVE_FICHA_LOCAL, JSON.stringify(r.dados));
          marcarGravado(id);
        } else if (o.fonte === "arquivo") {
          const r = F.paraFichaSite(o.dados || {}, t);
          const blob = new Blob([JSON.stringify({ versao: 1, ficha: r.dados }, null, 2)], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = (o.arquivo || `ficha-${t.nome}.json`).replace(/(\.json)?$/i, "") .replace(/-mesa$/, "") + "-mesa.json";
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
      } catch (e) {
        alert("Não deu para gravar: " + (DB && DB.traduzErro ? DB.traduzErro(e) : e.message));
      } finally { if (botao) botao.disabled = false; }
    }

    return { iniciar, render, htmlToken, ligarToken };
  };
})();
