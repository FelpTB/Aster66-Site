/* Mesa do Mestre — interface da mesa online (Fase 7).
   Aba Cena → "Mesa online": abrir / continuar / entrar, código de convite, modo de confiança, participantes
   (papel e tokens de cada um), jogadas para aprovar. Selo de status na barra do topo.
   Chamado por ui.js: window.MesaUIOnline(App, online). */
(function () {
  "use strict";

  window.MesaUIOnline = function (App, online) {
    const { store, esc } = App;
    const R = window.MesaRegras;
    const $ = (id) => document.getElementById(id);
    const PREF = "aster66.mesa.online.pref";
    let pref = { transporte: "supabase", nome: "", codigo: "" };
    try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF) || "{}")); } catch (e) { /* */ }
    const salvarPref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* */ } };
    const codigoUrl = (new URLSearchParams(location.search).get("mesa") || "").toUpperCase();
    if (codigoUrl) pref.codigo = codigoUrl;

    let ocupado = "", erro = "", mesas = null, logado = null;
    let sec = null;

    async function tentar(rotulo, fn) {
      ocupado = rotulo; erro = ""; render();
      try { await fn(); } catch (e) { erro = e.message || String(e); }
      ocupado = ""; render();
    }
    async function carregarMesas() {
      mesas = null; logado = null; render();
      const u = await online.usuario(pref.transporte);
      logado = !!u;
      try { mesas = u ? await online.minhasMesas(pref.transporte) : []; } catch (e) { mesas = []; erro = e.message; }
      render();
    }
    const linkConvite = (codigo) => { const u = new URL(location.href); u.search = "?mesa=" + codigo; u.hash = ""; return u.href; };
    const nomeTok = (id) => (store.cena.tokens[id] || {}).nome || "(token removido)";

    // ---------- seção da aba Cena ----------
    function render() {
      sec = sec || $("sec-online");
      if (!sec) return;
      const aberto = sec.open;
      const foco = document.activeElement && sec.contains(document.activeElement) && document.activeElement.id;
      const titulo = online.ativo ? `Mesa online · ${online.sessao.codigo}` : "Mesa online";
      sec.innerHTML = `<summary>${esc(titulo)}</summary><div class="mesa-form">
        ${online.avisos.length ? `<div class="mesa-aviso">${online.avisos.map((a) => esc(a.texto)).join("<br>")} <button class="link" data-on="ok">ok</button></div>` : ""}
        ${erro ? `<p class="mesa-mov-aviso">${esc(erro)}</p>` : ""}
        ${ocupado ? `<p class="dim">${esc(ocupado)}…</p>` : ""}
        ${!online.ativo ? htmlDesligado() : online.papel === "mestre" ? htmlMestre() : htmlJogador()}
      </div>`;
      sec.open = aberto;
      ligar();
      if (foco && $(foco)) $(foco).focus();
      renderSelo();
    }

    function htmlDesligado() {
      const local = pref.transporte === "local";
      return `<label>Conexão <select class="select" id="on-transp">
          <option value="supabase"${!local ? " selected" : ""}>Internet (conta do site)</option>
          <option value="local"${local ? " selected" : ""}>Só este navegador (outra aba ou segunda tela)</option></select></label>
        ${!local && logado === false ? `<p class="mesa-nota">Entre na sua conta (menu do topo) para abrir ou entrar numa mesa online.</p>` : ""}

        <p class="mesa-sub">Mestre</p>
        <div class="mesa-linha">
          <label>Modo <select class="select" id="on-modo"><option value="direto">Direto: jogadores aplicam as próprias jogadas</option><option value="aprovacao">Aprovação: o mestre aprova cada jogada</option></select></label>
        </div>
        <button class="mesa-btn mesa-btn-texto mesa-btn-primario" data-on="abrir"${ocupado ? " disabled" : ""}>Abrir mesa com esta cena</button>
        ${mesas && mesas.length ? `<ul class="efeitos">${mesas.map((m) => `<li><div><b>${esc(m.nome)}</b> <span class="dim">${esc(m.codigo)}${m.aberta ? "" : " · fechada"}</span></div>
            <div class="ef-bts"><button class="link" data-on="continuar" data-id="${esc(m.id)}">continuar</button><button class="link link-perigo" data-on="apagar" data-id="${esc(m.id)}">apagar</button></div></li>`).join("")}</ul>` : ""}

        <p class="mesa-sub">Jogador</p>
        <div class="mesa-linha">
          <label>Código <input class="input" id="on-codigo" maxlength="6" value="${esc(pref.codigo)}" placeholder="ABC123" autocapitalize="characters"></label>
          <label>Seu nome <input class="input" id="on-nome" maxlength="60" value="${esc(pref.nome)}" placeholder="como aparece para o mestre"></label>
        </div>
        <button class="mesa-btn mesa-btn-texto" data-on="entrar"${ocupado ? " disabled" : ""}>Entrar na mesa</button>
        <p class="mesa-nota">Ao entrar como jogador, a cena desta tela vira a da mesa. A sua cena local fica guardada e volta quando você sair.</p>`;
    }

    function htmlMestre() {
      const s = online.sessao, ps = online.participantes, pend = online.pendentes;
      const tokens = Object.values(store.cena.tokens).filter((t) => !t.oculto);
      const ordemTipo = (t) => R.TIPOS_TOKEN.findIndex((x) => x.id === t.tipo);
      tokens.sort((a, b) => ordemTipo(a) - ordemTipo(b) || String(a.nome).localeCompare(b.nome, "pt-BR", { numeric: true }));
      return `<div class="on-codigo"><span class="dim">Código</span><b>${esc(s.codigo)}</b>
          <button class="mesa-btn mesa-btn-texto" data-on="copiar">Copiar convite</button></div>
        <p class="dim">${online.transporte === "local" ? "Só este navegador" : "Internet"} · ${esc(statusTexto())}</p>
        <label>Modo <select class="select" id="on-modo-ativo">
          <option value="direto"${s.modo === "direto" ? " selected" : ""}>Direto: jogadores aplicam as próprias jogadas</option>
          <option value="aprovacao"${s.modo === "aprovacao" ? " selected" : ""}>Aprovação: o mestre aprova cada jogada</option></select></label>

        ${pend.length ? `<p class="mesa-sub">Para aprovar · ${pend.length}</p><ul class="pendencias">${pend.map((p) => `<li>
            <span><b>${esc(nomeParticipante(p.autor))}</b>: ${esc(p.rotulo || "jogada")} <span class="dim">(${resumoMuds(p.muds)})</span></span>
            <span class="pend-bts"><button class="mesa-btn mesa-btn-texto mesa-btn-primario" data-on="aprovar" data-id="${p.id}">Aprovar</button>
            <button class="mesa-btn mesa-btn-texto" data-on="recusar" data-id="${p.id}">Recusar</button></span></li>`).join("")}</ul>
            <p class="mesa-nota">Aprovar aplica do jeito que o jogador mandou; para mudar algo, aprove e ajuste (ou desfaça).</p>` : ""}

        <p class="mesa-sub">Participantes · ${ps.length}</p>
        ${ps.length ? ps.map((p) => `<div class="ficha-bloco on-part">
            <div class="ficha-topo"><b>${esc(p.nome)}</b>
              <select class="select input-curto" data-papel="${esc(p.usuario_id)}" aria-label="Papel de ${esc(p.nome)}">
                <option value="jogador"${p.papel === "jogador" ? " selected" : ""}>Jogador</option><option value="espectador"${p.papel === "espectador" ? " selected" : ""}>Espectador</option></select>
              <button class="mini" data-on="tirar" data-id="${esc(p.usuario_id)}" aria-label="Tirar ${esc(p.nome)} da mesa">×</button></div>
            ${p.papel === "jogador" ? `<div class="acao-checks">${tokens.map((t) => `<label class="mesa-check"><input type="checkbox" data-dono="${esc(p.usuario_id)}" data-tok="${esc(t.id)}"${(p.tokens || []).includes(t.id) ? " checked" : ""}> ${esc(t.nome)}</label>`).join("") || `<span class="dim">Sem tokens visíveis.</span>`}</div>` : ""}
          </div>`).join("") : `<p class="dim">Ninguém entrou ainda. Mande o convite.</p>`}

        <p class="mesa-nota">Tokens marcados como "Oculto dos jogadores" e as notas ficam só com você.</p>
        <div class="mesa-acoes">
          <button class="mesa-btn mesa-btn-texto" data-on="gravar" title="Grava agora a foto da cena que os jogadores carregam ao entrar">Gravar agora</button>
          <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-on="fechar">Fechar mesa</button>
        </div>`;
    }

    function htmlJogador() {
      const s = online.sessao, meus = online.meusTokens(), pend = online.pendentes;
      return `<p><b>${esc(s.nome || "Mesa")}</b> <span class="dim">· ${esc(s.codigo)} · ${online.papel === "espectador" ? "espectador" : "jogador"}</span></p>
        <p class="dim">${esc(statusTexto())} · modo ${s.modo === "aprovacao" ? "aprovação (o mestre aprova suas jogadas)" : "direto"}</p>
        ${online.papel === "jogador" ? `<p>Seus tokens: ${meus.length ? meus.map((id) => `<b>${esc(nomeTok(id))}</b>`).join(", ") : `<span class="dim">o mestre ainda não te deu um token</span>`}</p>` : ""}
        ${pend.length ? `<p class="mesa-sub">Esperando o mestre</p><ul class="prop-notas">${pend.map((p) => `<li>${esc(p.rotulo || "jogada")}</li>`).join("")}</ul>` : ""}
        <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-on="sair">Sair da mesa</button>`;
    }

    const nomeParticipante = (uid) => ((online.participantes.find((p) => p.usuario_id === uid) || {}).nome) || "Jogador";
    function resumoMuds(muds) {
      const nomes = new Set();
      (muds || []).forEach((m) => { if (m.c === "tokens") nomes.add((m.v && m.v.nome) || nomeTok(m.i)); });
      const n = (muds || []).filter((m) => m.c !== "registro").length;
      return `${n} mudança${n === 1 ? "" : "s"}${nomes.size ? " em " + [...nomes].join(", ") : ""}`;
    }
    function statusTexto() {
      return { conectado: "conectado", conectando: "conectando…", erro: "conexão caiu (tentando voltar)", desligado: "desligado" }[online.conexao] || online.conexao;
    }

    function ligar() {
      const on = (sel, ev, fn) => { const el = sec.querySelector(sel); if (el) el.addEventListener(ev, fn); };
      on("#on-transp", "change", (e) => { pref.transporte = e.target.value; salvarPref(); carregarMesas(); });
      on("#on-codigo", "input", (e) => { pref.codigo = e.target.value.toUpperCase(); salvarPref(); });
      on("#on-nome", "input", (e) => { pref.nome = e.target.value; salvarPref(); });
      on("#on-modo-ativo", "change", (e) => tentar("Trocando o modo", () => online.definirModo(e.target.value)));
      sec.querySelectorAll("[data-papel]").forEach((el) => el.addEventListener("change", () => tentar("Salvando", () => online.definirParticipante(el.dataset.papel, { papel: el.value }))));
      sec.querySelectorAll("[data-dono]").forEach((el) => el.addEventListener("change", () => {
        const p = online.participantes.find((x) => x.usuario_id === el.dataset.dono);
        if (!p) return;
        const set = new Set(p.tokens || []);
        if (el.checked) set.add(el.dataset.tok); else set.delete(el.dataset.tok);
        tentar("Salvando", () => online.definirParticipante(p.usuario_id, { tokens: [...set] }));
      }));
      sec.querySelectorAll("[data-on]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.on, id = b.dataset.id;
        if (q === "ok") online.limparAvisos();
        if (q === "abrir") tentar("Abrindo a mesa", () => online.abrir(pref.transporte, sec.querySelector("#on-modo").value));
        if (q === "continuar" && confirm("Continuar esta mesa? A cena dela substitui a desta tela (salve um arquivo antes, se quiser guardar a atual).")) tentar("Carregando a mesa", () => online.continuar(pref.transporte, id));
        if (q === "apagar" && confirm("Apagar esta mesa online para sempre? Os jogadores perdem o acesso.")) tentar("Apagando", async () => { await online.apagarMesa(pref.transporte, id); await carregarMesas(); });
        if (q === "entrar") {
          const cod = (pref.codigo || "").trim().toUpperCase();
          if (!/^[A-Z0-9]{6}$/.test(cod)) { erro = "O código tem 6 letras/números."; render(); return; }
          tentar("Entrando", () => online.entrar(pref.transporte, cod, (pref.nome || "").trim()));
        }
        if (q === "copiar") {
          const txt = linkConvite(online.sessao.codigo);
          (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = "Copiado"; setTimeout(render, 1500); }, () => prompt("Convite:", txt));
        }
        if (q === "aprovar" || q === "recusar") tentar(q === "aprovar" ? "Aprovando" : "Recusando", () => online.decidir(+id, q === "aprovar"));
        if (q === "tirar" && confirm("Tirar esta pessoa da mesa?")) tentar("Tirando", () => online.removerParticipante(id));
        if (q === "gravar") tentar("Gravando", () => online.gravarAgora());
        if (q === "fechar" && confirm("Fechar a mesa? Os jogadores são desconectados; você pode continuar depois.")) tentar("Fechando", async () => { await online.fechar(); await carregarMesas(); });
        if (q === "sair" && confirm("Sair da mesa? Sua cena local volta para esta tela.")) tentar("Saindo", () => online.sair());
      }));
    }

    // ---------- selo na barra ----------
    function renderSelo() {
      const el = $("mesa-online");
      if (!el) return;
      document.body.dataset.papel = online.ativo ? online.papel : "";
      if (!online.ativo) { el.hidden = true; el.innerHTML = ""; return; }
      const pend = online.papel === "mestre" ? online.pendentes.length : 0;
      const ult = online.avisos[online.avisos.length - 1];
      el.hidden = false;
      el.className = "mesa-online is-" + online.conexao;
      el.innerHTML = `<button class="mesa-btn mesa-btn-texto" title="${esc(ult ? ult.texto : statusTexto())}"><span class="on-ponto" aria-hidden="true"></span>
        ${esc(online.sessao.codigo)} · ${online.papel === "mestre" ? `mestre · ${online.participantes.length}` : online.papel}
        ${pend ? `<span class="pend-badge">${pend}</span>` : ""}</button>`;
      el.querySelector("button").onclick = () => { App.abrirAba("cena"); sec.open = true; render(); sec.scrollIntoView({ block: "nearest" }); };
    }

    function iniciar() {
      sec = $("sec-online");
      if (!sec) return;
      sec.addEventListener("toggle", () => { if (sec.open && mesas == null && !online.ativo) carregarMesas(); });
      online.aoMudar(() => { render(); App.render(); });
      if (window.AsterDB && window.AsterDB.auth && window.AsterDB.auth.aoMudar) window.AsterDB.auth.aoMudar(() => { if (sec.open && !online.ativo) carregarMesas(); });
      if (codigoUrl) { App.abrirAba("cena"); sec.open = true; carregarMesas(); }
      render();
    }

    return { iniciar, render };
  };
})();
