/* Mesa do Mestre — interface dos efeitos persistentes (Fase 5).
   Pendências (lembretes com botão), lista de efeitos e zonas, novo efeito, marcos (Descanso / fim da cena),
   Fila de Cooldown e efeitos na ficha, painel da zona, vida de estruturas e invocações.
   Chamado por ui.js: window.MesaUIEfeitos(App). */
(function () {
  "use strict";

  window.MesaUIEfeitos = function (App) {
    const { store, esc } = App;
    const R = window.MesaRegras, C = window.MesaCombate, E = window.MesaEfeitos, G = window.MesaGeo;
    const n = (v) => Number(v) || 0;
    const opt = (lista, atual) => lista.map((o) => `<option value="${esc(o.id)}"${o.id === atual ? " selected" : ""}>${esc(o.nome)}</option>`).join("");
    const tok = (id) => store.cena.tokens[id];
    const nomeTok = (id) => (id && tok(id) ? tok(id).nome : "cena");
    const condOpts = (atual) => `<option value="">—</option>` + R.condicoes().map((c) => `<option${c.nome === atual ? " selected" : ""}>${esc(c.nome)}</option>`).join("");
    const tiposDano = (atual) => `<option value="">—</option>` + R.TIPOS_DANO.map((t) => `<option${t === atual ? " selected" : ""}>${esc(t)}</option>`).join("");

    // Formulário de carga (dano/condição/Exaustão/texto) reaproveitado em gatilhos.
    const htmlCarga = (pref) => `<div class="mesa-linha3">
        <label>Dano <input class="input" id="${pref}-dano" placeholder="1d6"></label>
        <label>Tipo <select class="select" id="${pref}-tipo">${tiposDano("")}</select></label>
        <label class="mesa-check"><input type="checkbox" id="${pref}-acum"> por acúmulo</label>
      </div>
      <div class="mesa-linha3">
        <label>Condição <select class="select" id="${pref}-cond">${condOpts("")}</select></label>
        <label>Acúmulos <input class="input" type="number" min="1" id="${pref}-cn" value="1"></label>
        <label>Exaustão <input class="input" type="number" id="${pref}-exa" value="0"></label>
      </div>
      <label>Lembrete <input class="input" id="${pref}-txt" placeholder="Texto livre (opcional)"></label>`;
    function lerCarga(sec, pref) {
      const v = (id) => (sec.querySelector(`#${pref}-${id}`) || {}).value || "";
      return { dano: v("dano").trim(), tipo: v("tipo"), porAcumulo: !!(sec.querySelector(`#${pref}-acum`) || {}).checked,
        condicao: v("cond"), acumulos: Math.max(1, n(v("cn"))), exaustao: n(v("exa")), texto: v("txt").trim() };
    }

    // ---------- pendências ----------
    function renderPendencias(el) {
      const ps = store.cena.combate.pendencias || [];
      if (!store.cena.combate.ativo || !ps.length) { el.innerHTML = ""; el.hidden = true; return; }
      el.hidden = false;
      el.innerHTML = `<h2>Pendências · ${ps.length}</h2>
        <ul class="pendencias">${ps.map((p) => `<li class="pend-${esc(p.tipo)}"><span>${esc(p.texto)}</span><span class="pend-bts">${botoes(p)}</span></li>`).join("")}</ul>
        <p class="mesa-nota">Nada aqui trava o jogo. Pendências não resolvidas somem na troca de Turno.</p>`;
      el.querySelectorAll("[data-pd]").forEach((b) => b.addEventListener("click", () => resolver(b.dataset.id, b.dataset.pd)));
    }
    function botoes(p) {
      const b = (q, txt, cls) => `<button class="mesa-btn mesa-btn-texto${cls ? " " + cls : ""}" data-pd="${q}" data-id="${esc(p.id)}">${txt}</button>`;
      if (p.tipo === "carga") return (E.cargaVazia(p.carga) ? "" : b("aplicar", "Aplicar", "mesa-btn-primario")) + b("dispensar", E.cargaVazia(p.carga) ? "Ok" : "Ignorar");
      if (p.tipo === "sustentado") return b("pagar", `Pagar ${p.custo}`, "mesa-btn-primario") + b("encerrar", "Encerrar efeito") + b("dispensar", "Depois");
      if (p.tipo === "atrasado") return (p.acao ? b("montar", "Montar ação", "mesa-btn-primario") : "") + b("dispensar", "Ok");
      return b("dispensar", "Ok");
    }
    function resolver(pid, q) {
      const p = (store.cena.combate.pendencias || []).find((x) => x.id === pid);
      if (!p) return;
      if (q === "dispensar") store.lote("Dispensar lembrete", (tx) => E.tirarPendencia(tx, pid));
      if (q === "aplicar") {
        const av = store.lote(`${p.origem || "Gatilho"} · ${nomeTok(p.alvo)}`, (tx) => { const r = E.aplicarCarga(tx, p.alvo, p.carga, p.acumulos, p.origem || "Gatilho"); E.tirarPendencia(tx, pid); return r; });
        if (av && av.npcZerou) App.avisarNpcZerou(p.alvo);
      }
      if (q === "pagar") store.lote("Manter efeito", (tx) => { C.exaustao(tx, p.dono, p.custo); const ef = tx.ler("efeitos", p.efeitoId); tx.log(`${nomeTok(p.dono)} pagou ${p.custo} para manter ${ef ? ef.nome : "o efeito"}`, { tipo: "efeito" }); E.tirarPendencia(tx, pid); });
      if (q === "encerrar") store.lote("Encerrar efeito", (tx) => { E.encerrarEfeito(tx, p.efeitoId, "não pagou"); E.tirarPendencia(tx, pid); });
      if (q === "montar") { store.lote("Montar ação atrasada", (tx) => E.tirarPendencia(tx, pid)); App.carregarAcao(p.dono, p.acao, p.alvos); }
    }

    // ---------- efeitos e zonas (aba Combate) ----------
    function renderEfeitos(el) {
      const efs = Object.values(store.cena.efeitos || {}), zs = Object.values(store.cena.zonas || {});
      const abertos = new Set([...el.querySelectorAll("details[data-chave][open]")].map((d) => d.dataset.chave));
      const tokens = Object.values(store.cena.tokens);
      el.innerHTML = `<h2>Efeitos e zonas</h2>
        ${efs.length ? `<ul class="efeitos">${efs.map((e) => `<li>
            <div><b>${esc(e.nome || "Efeito")}</b> <span class="dim">em ${esc(nomeTok(e.alvo))}${e.dono && e.dono !== e.alvo ? ` · de ${esc(nomeTok(e.dono))}` : ""}</span></div>
            <div class="dim">${esc(resumoEfeito(e))}</div>
            <div class="ef-bts">${e.marco === "rodadas" ? `<button class="mini" data-ef="menos" data-id="${esc(e.id)}" aria-label="Uma Rodada a menos">−</button><span>${e.rodadas}R</span><button class="mini" data-ef="mais" data-id="${esc(e.id)}" aria-label="Uma Rodada a mais">+</button>` : `<span class="dim">${esc(E.restante(e))}</span>`}
              <button class="link link-perigo" data-ef="fim" data-id="${esc(e.id)}">encerrar</button></div></li>`).join("")}</ul>` : `<p class="mesa-vazio">Nenhum efeito ativo.</p>`}
        ${zs.length ? `<p class="mesa-sub">Zonas</p><ul class="efeitos">${zs.map((z) => `<li>
            <div><span class="pino quad" style="background:${esc(z.cor || "#6b3fa0")}"></span> <b>${esc(z.nome)}</b> <span class="dim">${z.celulas.length} m² · ${esc(E.restante(z))}</span></div>
            <div class="ef-bts"><button class="link" data-zn="ver" data-id="${esc(z.id)}">editar</button><button class="link link-perigo" data-zn="fim" data-id="${esc(z.id)}">encerrar</button></div></li>`).join("")}</ul>` : ""}

        <details class="ficha-bloco" data-chave="novo-efeito"${abertos.has("novo-efeito") ? " open" : ""}>
          <summary>Novo efeito</summary>
          <div class="mesa-form">
            <label>Nome <input class="input" id="ne-nome" placeholder="Ex.: Pele de Árvore"></label>
            <div class="mesa-linha">
              <label>Em <select class="select" id="ne-alvo"><option value="">Cena (sem token)</option>${tokens.map((t) => `<option value="${esc(t.id)}">${esc(t.nome)}</option>`).join("")}</select></label>
              <label>De (dono) <select class="select" id="ne-dono"><option value="">—</option>${tokens.map((t) => `<option value="${esc(t.id)}">${esc(t.nome)}</option>`).join("")}</select></label>
            </div>
            <p class="mesa-sub">Modificadores (some no fim)</p>
            <div class="mesa-grade3">${E.MODS.map((m) => `<label>${esc(m.nome)}<input class="input" type="number" data-ne-mod="${m.id}" value=""></label>`).join("")}</div>
            <div class="mesa-linha">
              <label>Condição presa <select class="select" id="ne-cond">${condOpts("")}</select></label>
              <label>Acúmulos <input class="input" type="number" min="1" id="ne-cn" value="1"></label>
            </div>
            <div class="mesa-linha">
              <label>Dura até <select class="select" id="ne-marco">${opt(E.MARCOS, "rodadas")}</select></label>
              <label>Rodadas <input class="input" type="number" min="1" id="ne-rod" value="1"></label>
            </div>
            <label>Sustentado: Exaustão por Turno do dono <input class="input" type="number" min="0" id="ne-sus" value="0"></label>
            <label>Gatilho <select class="select" id="ne-quando"><option value="">Nenhum</option>${opt(E.QUANDO, "")}</select></label>
            ${htmlCarga("ne")}
            <button class="mesa-btn mesa-btn-texto mesa-btn-primario" data-ne="criar">Criar efeito</button>
          </div>
        </details>

        <div class="mesa-acoes">
          <button class="mesa-btn mesa-btn-texto" data-marco="descanso" title="Encerra efeitos com duração e limpa a Fila de Cooldown">Descanso</button>
          <button class="mesa-btn mesa-btn-texto" data-marco="fimCena" title="Encerra efeitos até o fim da cena/combate e usos por cena">Fim da cena</button>
        </div>`;

      el.querySelectorAll("[data-ef]").forEach((b) => b.addEventListener("click", () => {
        const id = b.dataset.id, e = store.cena.efeitos[id];
        if (!e) return;
        if (b.dataset.ef === "fim") store.lote("Encerrar efeito", (tx) => E.encerrarEfeito(tx, id, "pelo mestre"));
        else store.editar("efeitos", id, { rodadas: Math.max(1, e.rodadas + (b.dataset.ef === "mais" ? 1 : -1)) }, "Duração do efeito");
      }));
      el.querySelectorAll("[data-zn]").forEach((b) => b.addEventListener("click", () => {
        const id = b.dataset.id;
        if (b.dataset.zn === "fim") store.lote("Encerrar zona", (tx) => E.encerrarZona(tx, id, "pelo mestre"));
        else App.selecionar({ col: "zonas", id });
      }));
      el.querySelectorAll("[data-marco]").forEach((b) => b.addEventListener("click", () => {
        const ev = b.dataset.marco;
        if (!confirm(ev === "descanso" ? "Descanso: encerrar efeitos com duração e limpar a Fila de Cooldown?" : "Fim da cena: encerrar efeitos até o fim da cena/combate?")) return;
        store.lote(ev === "descanso" ? "Descanso" : "Fim da cena", (tx) => { tx.log(ev === "descanso" ? "☾ Descanso" : "Fim da cena", { tipo: "turno" }); E.marco(tx, ev); });
      }));
      const criar = el.querySelector('[data-ne="criar"]');
      if (criar) criar.addEventListener("click", () => {
        const v = (id) => el.querySelector("#" + id).value;
        const mods = {};
        el.querySelectorAll("[data-ne-mod]").forEach((i) => { if (n(i.value)) mods[i.dataset.neMod] = n(i.value); });
        const quando = v("ne-quando"), carga = lerCarga(el, "ne");
        const ef = { nome: v("ne-nome").trim() || "Efeito", alvo: v("ne-alvo") || null, dono: v("ne-dono") || v("ne-alvo") || null, mods,
          condicoes: v("ne-cond") ? [{ nome: v("ne-cond"), acumulos: Math.max(1, n(v("ne-cn"))) }] : [],
          marco: v("ne-marco"), rodadas: Math.max(1, n(v("ne-rod"))), sustentado: Math.max(0, n(v("ne-sus"))),
          gatilho: quando && !(E.cargaVazia(carga) && !carga.texto) ? { quando, carga } : null };
        store.lote(`Efeito ${ef.nome}`, (tx) => E.criarEfeito(tx, ef));
      });
    }
    function resumoEfeito(e) {
      const p = Object.entries(e.mods || {}).filter(([, v]) => n(v)).map(([k, v]) => `${E.nomeMod(k)} ${n(v) > 0 ? "+" : ""}${n(v)}`);
      E.condsDe(e).forEach((c) => p.push(c.nome + (c.acumulos > 1 ? " ×" + c.acumulos : "")));
      if (e.sustentado) p.push(`sustentado ${e.sustentado}/Turno`);
      if (e.gatilho) p.push(`${(E.QUANDO.find((q) => q.id === e.gatilho.quando) || {}).nome}: ${E.descreverCarga(e.gatilho.carga)}`);
      if (e.atrasado) p.push("dispara ao vencer");
      return p.join(" · ") || "sem modificadores";
    }

    // ---------- ficha: cooldown, efeitos, invocar ----------
    function htmlFicha(t, f) {
      const cds = f.cooldowns || [];
      const efs = Object.values(store.cena.efeitos || {}).filter((e) => e.alvo === t.id);
      return `<div class="ficha-bloco">
        <div class="ficha-topo"><b>Fila de Cooldown</b><span class="dim">anda no fim da Rodada</span></div>
        ${cds.length ? cds.map((x, i) => `<div class="contador">
            <span>${esc(x.nome)}${x.pausado ? " <span class='dim'>(pausado)</span>" : ""}</span>
            ${x.tipo === "rodadas" ? `<button class="mini" data-cd="menos" data-i="${i}" aria-label="Uma Rodada a menos">−</button><b>${x.rodadas}</b><button class="mini" data-cd="mais" data-i="${i}" aria-label="Uma Rodada a mais">+</button>
              <button class="mini" data-cd="pausa" data-i="${i}" title="${x.pausado ? "Voltar a andar" : "Não anda no fim da Rodada"}" aria-label="Pausar">${x.pausado ? "▶" : "Ⅱ"}</button>` : `<b class="dim">${x.tipo === "cena" ? "até o fim da cena" : "até o Descanso"}</b>`}
            <button class="mini" data-cd="tirar" data-i="${i}" aria-label="Tirar da fila">×</button></div>`).join("") : `<p class="dim">Vazia.</p>`}
        <div class="ficha-vida">
          <input class="input" id="cd-nome" placeholder="Carta" aria-label="Nome da carta">
          <select class="select" id="cd-tipo" aria-label="Tipo de cooldown"><option value="rodadas">Rodadas</option><option value="cena">Por cena</option><option value="descanso">Até Descanso</option></select>
          <input class="input input-curto" type="number" min="1" id="cd-rod" value="1" aria-label="Rodadas">
          <button class="mesa-btn mesa-btn-texto" data-cd="add">+</button>
        </div>
      </div>
      ${efs.length ? `<div class="ficha-bloco"><div class="ficha-topo"><b>Efeitos ativos</b></div>
        <ul class="efeitos">${efs.map((e) => `<li><div><b>${esc(e.nome)}</b> <span class="dim">${esc(E.restante(e))}</span></div><div class="dim">${esc(resumoEfeito(e))}</div>
          <div class="ef-bts"><button class="link link-perigo" data-efx="${esc(e.id)}">encerrar</button></div></li>`).join("")}</ul></div>` : ""}
      ${t.dono && tok(t.dono) ? `<p class="mesa-nota">Invocação de <b>${esc(tok(t.dono).nome)}</b>${t.invocacao && t.invocacao.someAoDano ? " · some ao receber dano" : ""}${t.invocacao && t.invocacao.exaustaoNoDono ? " · Exaustão vai para o dono" : ""}.</p>` : ""}
      <button class="mesa-btn mesa-btn-texto" data-invocar>Invocar (token ligado a ${esc(t.nome)})</button>`;
    }
    function ligarFicha(sec, t) {
      const id = t.id;
      sec.querySelectorAll("[data-cd]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.cd, i = +b.dataset.i;
        if (q === "add") {
          const nome = sec.querySelector("#cd-nome").value.trim();
          if (nome) store.lote("Fila de Cooldown", (tx) => E.entrarCooldown(tx, id, nome, sec.querySelector("#cd-tipo").value, n(sec.querySelector("#cd-rod").value)));
          return;
        }
        store.lote("Fila de Cooldown", (tx) => C.mexer(tx, id, (f) => {
          const x = f.cooldowns[i];
          if (!x) return;
          if (q === "menos") x.rodadas = Math.max(0, x.rodadas - 1);
          if (q === "mais") x.rodadas += 1;
          if (q === "pausa") x.pausado = !x.pausado;
          if (q === "tirar" || (q === "menos" && x.rodadas <= 0)) { f.cooldowns.splice(i, 1); tx.log(`⌛ ${t.nome}: ${x.nome} saiu da Fila de Cooldown`, { tipo: "efeito" }); }
        }));
      }));
      sec.querySelectorAll("[data-efx]").forEach((b) => b.addEventListener("click", () => store.lote("Encerrar efeito", (tx) => E.encerrarEfeito(tx, b.dataset.efx, "pelo mestre"))));
      const inv = sec.querySelector("[data-invocar]");
      if (inv) inv.addEventListener("click", () => invocar(t));
    }

    // Cria um token ligado ao dono, numa casa livre ao lado; em combate entra na ordem logo depois do dono.
    function invocar(dono) {
      const nome = (prompt("Nome da invocação:", "Invocação") || "").trim();
      if (!nome) return;
      const vida = Math.max(1, n(prompt("Vida da invocação:", "10")));
      const someAoDano = confirm("Some ao receber qualquer dano? (OK = sim)");
      const m = store.cena.mapa, ocupado = new Set();
      Object.values(store.cena.tokens).forEach((t) => G.celulasRet({ x: t.x, y: t.y, w: t.tamanho || 1, h: t.tamanho || 1 }).forEach((c) => ocupado.add(G.chave(c))));
      let pos = null;
      for (let r = 1; r < 6 && !pos; r++) for (const c of G.raio(dono, r)) if (c.x >= 0 && c.y >= 0 && c.x < m.largura && c.y < m.altura && !ocupado.has(G.chave(c))) { pos = c; break; }
      pos = pos || { x: dono.x, y: dono.y };
      const tipo = dono.tipo === "jogador" ? "aliado" : dono.tipo;
      const f = C.fichaPadrao(tipo); f.vidaMax = f.vida = vida;
      let novo = null;
      store.lote(`Invocar ${nome}`, (tx) => {
        novo = tx.adicionar("tokens", { nome, tipo, x: pos.x, y: pos.y, tamanho: 1, ficha: f, dono: dono.id, invocacao: { someAoDano, exaustaoNoDono: false } });
        const c = tx.ler("combate");
        if (c.ativo && c.ordem.includes(dono.id)) {
          const ordem = [...c.ordem]; ordem.splice(ordem.indexOf(dono.id) + 1, 0, novo);
          tx.editar("combate", null, { ordem, vez: c.vez + (ordem.indexOf(novo) <= c.vez ? 1 : 0) });
        }
        tx.log(`✧ ${dono.nome} invocou ${nome} (Vida ${vida}${someAoDano ? ", some ao receber dano" : ""})`, { tipo: "efeito" });
      });
      if (novo) App.selecionar({ col: "tokens", id: novo });
    }

    // ---------- painel da zona ----------
    function htmlZona(z) {
      return `<h2>Zona</h2><div class="mesa-form">
        <label>Nome <input class="input" data-campo="nome" value="${esc(z.nome || "")}"></label>
        <div class="mesa-linha">
          <label>Cor <input type="color" data-campo="cor" value="${esc(z.cor || "#6b3fa0")}"></label>
          <label>Terreno <select class="select" data-campo="terreno">${opt([{ id: "normal", nome: "Normal" }, { id: "dificil", nome: "Difícil (×2)" }, { id: "bloqueia", nome: "Bloqueia" }], z.terreno || "normal")}</select></label>
        </div>
        <div class="mesa-linha">
          <label>Dura até <select class="select" data-campo="marco">${opt(E.MARCOS, z.marco || "manual")}</select></label>
          ${z.marco === "rodadas" ? `<label>Rodadas <input class="input" type="number" min="1" data-campo="rodadas" data-num value="${z.rodadas}"></label>` : "<span></span>"}
        </div>
        <p class="mesa-nota">${z.celulas.length} m²${z.dono && tok(z.dono) ? ` · de ${esc(tok(z.dono).nome)}` : ""}.</p>
        <p class="mesa-sub">Gatilhos</p>
        ${(z.gatilhos || []).length ? `<ul class="efeitos">${z.gatilhos.map((g, i) => `<li><div><b>${esc((E.ZONA_QUANDO.find((q) => q.id === g.quando) || {}).nome || g.quando)}</b></div><div class="dim">${esc(E.descreverCarga(g.carga))}</div>
          <div class="ef-bts"><button class="link link-perigo" data-zg="tirar" data-i="${i}">tirar</button></div></li>`).join("")}</ul>` : `<p class="dim">Nenhum.</p>`}
        <details class="ficha-bloco" data-chave="zona-gatilho"><summary>Novo gatilho</summary><div class="mesa-form">
          <label>Quando <select class="select" id="zg-quando">${opt(E.ZONA_QUANDO, "entrar")}</select></label>
          ${htmlCarga("zg")}
          <button class="mesa-btn mesa-btn-texto" data-zg="add">Adicionar gatilho</button>
        </div></details>
        <div class="mesa-acoes"><button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-zg="fim">Encerrar zona</button></div>
      </div>`;
    }
    function ligarZona(sec, z) {
      sec.querySelectorAll("[data-zg]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.zg;
        if (q === "fim") { store.lote("Encerrar zona", (tx) => E.encerrarZona(tx, z.id, "pelo mestre")); return; }
        if (q === "tirar") { store.editar("zonas", z.id, { gatilhos: z.gatilhos.filter((_, i) => i !== +b.dataset.i) }, "Tirar gatilho"); return; }
        const carga = lerCarga(sec, "zg");
        if (E.cargaVazia(carga) && !carga.texto) { alert("Preencha dano, condição, Exaustão ou um lembrete."); return; }
        store.editar("zonas", z.id, { gatilhos: (z.gatilhos || []).concat([{ quando: sec.querySelector("#zg-quando").value, carga }]) }, "Gatilho de zona");
      }));
    }

    // ---------- estruturas ----------
    function htmlObjeto(o) {
      return `<p class="mesa-sub">Estrutura</p>
        <div class="mesa-linha3">
          <label>Material <select class="select" data-campo="material"><option value="">—</option>${R.MATERIAIS.map((m) => `<option${m === o.material ? " selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
          <label>Vida <input class="input" type="number" min="0" data-campo="vida" data-num0 value="${o.vidaMax ? n(o.vida) : ""}" placeholder="—"></label>
          <label>Vida máx. <input class="input" type="number" min="0" data-campo="vidaMax" data-num0 value="${o.vidaMax || ""}" placeholder="sem vida"></label>
        </div>
        ${o.vidaMax ? `<div class="ficha-vida"><input class="input" type="number" min="0" id="obj-dano" placeholder="dano" aria-label="Dano na estrutura">
          <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-obj="dano">Dano</button>
          ${n(o.vida) <= 0 ? `<span class="mesa-mov-aviso">Destruída.</span>` : ""}</div>` : ""}`;
    }
    function ligarObjeto(sec, o) {
      const b = sec.querySelector('[data-obj="dano"]');
      if (b) b.addEventListener("click", () => {
        const v = Math.max(0, n(sec.querySelector("#obj-dano").value));
        if (!v) return;
        store.lote(`Dano em ${o.nome || "estrutura"}`, (tx) => {
          const novo = Math.max(0, n(o.vida) - v);
          tx.editar("objetos", o.id, { vida: novo });
          tx.log(`${o.nome || "Estrutura"} sofreu ${v} de dano · ${n(o.vida)} → ${novo}${novo === 0 ? " · destruída" : ""}`, { tipo: novo === 0 ? "alerta" : "dano" });
        });
        if (n(o.vida) - v <= 0 && confirm(`${o.nome || "A estrutura"} foi destruída. Tirar do mapa?`)) store.remover([["objetos", o.id]], "Remover estrutura destruída");
      });
    }

    return { renderPendencias, renderEfeitos, htmlFicha, ligarFicha, htmlZona, ligarZona, htmlObjeto, ligarObjeto };
  };
})();
