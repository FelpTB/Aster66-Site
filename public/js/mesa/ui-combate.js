/* Mesa do Mestre — interface do combate: barra de Turno, ficha de combate do token, ordem, lembretes e registro.
   Chamado por ui.js: window.MesaUICombate(App) → { renderTurno, renderFicha, renderOrdem, renderLembretes, renderRegistro, rolarExpr }. */
(function () {
  "use strict";

  window.MesaUICombate = function (App) {
    const { store, mapa, esc } = App;
    const R = window.MesaRegras, C = window.MesaCombate, D = window.MesaDados, Mov = window.MesaMov;
    const nomeAttr = (id) => (R.ATRIBUTOS.find((a) => a.id === id) || { nome: id }).nome;

    // Resultados recentes mostrados na ficha (não fazem parte da cena).
    let ultimoTeste = null;   // { id, r, attr }
    let ultimaRuptura = null; // { id, itens: [{valor, texto, efeito, aplicado}] }
    const npcZerou = new Set(); // NPCs que chegaram a 0 (pergunta "Abater?")
    let valorVida = "";       // campo compartilhado Dano/Cura/Temp
    let attrTeste = "corpo";
    // Empurrar/puxar: escolhas lembradas entre renders.
    const forc = { modo: "empurrar", casas: 3, origem: null, dir: [1, 0] };
    let ultimaColisao = null; // { id, texto }
    const SETAS = [[-1, -1, "↖"], [0, -1, "↑"], [1, -1, "↗"], [-1, 0, "←"], null, [1, 0, "→"], [-1, 1, "↙"], [0, 1, "↓"], [1, 1, "↘"]];

    const tokenAtual = () => { const c = store.cena.combate; return c.ativo ? store.cena.tokens[c.ordem[c.vez]] : null; };
    const pips = (total, cheios, recurso) => Array.from({ length: Math.max(total, cheios) }, (_, i) =>
      `<button class="pip${i < cheios ? " cheio" : ""}${i >= total ? " extra" : ""}" data-pip="${recurso}" data-i="${i}" title="${i < cheios ? "Gastar" : "Recuperar"}"></button>`).join("");
    const barra = (atual, max, cls) => `<div class="mesa-barra-val ${cls}"><span style="width:${max ? Math.max(0, Math.min(100, atual / max * 100)) : 0}%"></span></div>`;

    // ---------- barra de Turno (topo) ----------
    function renderTurno(el) {
      const c = store.cena.combate;
      if (!c.ativo) {
        const n = Object.keys(store.cena.tokens).length;
        el.innerHTML = `<span class="turno-modo">Exploração</span>
          <button class="mesa-btn mesa-btn-texto mesa-btn-primario so-mestre" data-turno="iniciar"${n ? "" : " disabled"}>Iniciar combate</button>
          <span class="turno-dica">${n ? `${n} token${n > 1 ? "s" : ""} entram na ordem por Mente` : "Coloque tokens para começar"}</span>`;
      } else {
        const t = tokenAtual(), f = t && C.ficha(t);
        const d = f && C.derivados(f);
        el.innerHTML = `<span class="turno-modo is-combate">Rodada ${c.rodada}</span>
          <span class="turno-vez">Turno de <button class="turno-nome" data-turno="focar">${esc(t ? t.nome : "—")}</button></span>
          ${f ? `<span class="turno-recursos"><span title="Ações">Ações ${f.acoes}/${d.acoes}</span><span title="Reações">Reações ${f.reacoes}/${d.reacoes}</span></span>` : ""}
          ${(c.pendencias || []).length ? `<button class="mesa-btn mesa-btn-texto" data-turno="pendencias" title="Lembretes com botão (aba Combate)">Pendências <span class="pend-badge">${c.pendencias.length}</span></button>` : ""}
          <button class="mesa-btn mesa-btn-texto" data-turno="agir" title="Montar uma ação para quem está na vez">Agir</button>
          <button class="mesa-btn mesa-btn-texto mesa-btn-primario so-mestre" data-turno="proximo" title="Próximo turno (N)">Próximo turno ▸</button>
          <button class="mesa-btn mesa-btn-texto so-mestre" data-turno="encerrar">Encerrar combate</button>`;
      }
      el.querySelectorAll("[data-turno]").forEach((b) => b.addEventListener("click", () => acaoTurno(b.dataset.turno)));
    }

    function acaoTurno(qual) {
      if (qual === "iniciar") store.lote("Iniciar combate", (tx) => C.iniciarCombate(tx, Object.keys(store.cena.tokens)));
      if (qual === "proximo") store.lote("Próximo turno", (tx) => C.proximoTurno(tx));
      if (qual === "encerrar" && confirm("Encerrar o combate? (Dá para desfazer.)")) store.lote("Encerrar combate", (tx) => C.encerrarCombate(tx));
      if (qual === "pendencias") App.abrirAba("combate");
      if (qual === "agir") { const t = tokenAtual(); if (t) App.abrirAcao(t.id); }
      if (qual === "focar") { const t = tokenAtual(); if (t) { App.selecionar({ col: "tokens", id: t.id }); mapa.centralizarEm(t); } }
    }

    // ---------- ficha de combate do token selecionado ----------
    function renderFicha(sec, t) {
      const id = t.id;
      const f = C.ficha(t);
      if (!f) {
        return `<div class="mesa-form"><p class="mesa-nota">Token rápido, sem ficha de combate.</p>
          <button class="mesa-btn mesa-btn-texto" data-f="criar-ficha">Criar ficha de combate</button></div>`;
      }
      const d = C.derivados(f), dm = Mov.deslocamento(f);
      const c = store.cena.combate;
      const naOrdem = c.ativo && c.ordem.includes(id);
      const teste = ultimoTeste && ultimoTeste.id === id ? ultimoTeste : null;
      const rup = ultimaRuptura && ultimaRuptura.id === id ? ultimaRuptura : null;
      const avisos = [];
      const imp = [["Ações", C.impedimentos(f, "acao")], ["Reações", C.impedimentos(f, "reacao")], ["movimento", C.impedimentos(f, "movimento")]].filter(([, l]) => l.length);
      if (imp.length) avisos.push("Sem " + imp.map(([o, l]) => `${o} (${esc(l.join(", "))})`).join(" · sem ") + ".");
      if (c.ativo && !naOrdem) avisos.push(`Fora da ordem de combate. <button class="link" data-f="entrar">Entrar na ordem</button>`);

      return `
      ${npcZerou.has(id) ? `<div class="mesa-aviso">Chegou a 0 de Vida. <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-f="abater">Abater</button> <button class="mesa-btn mesa-btn-texto" data-f="nao-abater">Manter</button></div>` : ""}
      ${avisos.map((a) => `<p class="mesa-aviso">${a}</p>`).join("")}

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Vida</b><span class="ficha-num">${f.vida} / ${d.vidaMax}${f.vidaTemp ? ` <small>(${f.vidaTemp} temp.)</small>` : ""}</span></div>
        ${barra(f.vida, d.vidaMax, "vida")}
        <div class="ficha-vida">
          <input class="input" type="number" min="0" id="f-valor" value="${esc(valorVida)}" placeholder="valor" aria-label="Valor">
          <button class="mesa-btn mesa-btn-texto mesa-btn-perigo" data-f="dano">Dano</button>
          <button class="mesa-btn mesa-btn-texto" data-f="cura">Cura</button>
          <button class="mesa-btn mesa-btn-texto" data-f="temp" title="Vida temporária: soma na atual e na máxima">+Temp</button>
        </div>
        <div class="ficha-linha-peq">
          <label class="mesa-check"><input type="checkbox" id="f-critico"> Crítico (em Morrendo vira 2 Cicatrizes)</label>
          ${f.vidaTemp ? `<button class="link" data-f="fim-temp">Encerrar Vida temporária</button>` : ""}
          ${f.abatido ? `<button class="link" data-f="nao-abater">Desfazer abate</button>` : ""}
        </div>
      </div>

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Exaustão</b><span class="ficha-num">${f.exaustao} / ${d.exaustaoMax}</span></div>
        ${barra(f.exaustao, d.exaustaoMax, "exaustao")}
        <div class="ficha-vida">
          <button class="mesa-btn" data-f="exa" data-v="-1" aria-label="Reduzir Exaustão">−1</button>
          <button class="mesa-btn" data-f="exa" data-v="1" aria-label="Aumentar Exaustão">+1</button>
          <input class="input" type="number" id="f-exa" placeholder="custo" aria-label="Somar Exaustão">
          <button class="mesa-btn mesa-btn-texto" data-f="exa-somar">Somar</button>
        </div>
        ${f.ruptura ? `<p class="mesa-aviso">${f.ruptura} dado${f.ruptura > 1 ? "s" : ""} de Ruptura pendente${f.ruptura > 1 ? "s" : ""}. <button class="mesa-btn mesa-btn-texto" data-f="rolar-ruptura">Rolar</button> <button class="link" data-f="descartar-ruptura">descartar</button></p>` : ""}
        ${rup ? `<ul class="ruptura-lista">${rup.itens.map((r, i) => `<li><b>${r.valor}</b> ${esc(r.texto)} ${r.aplicado ? `<span class="ok">aplicado</span>` : r.efeito === "manual" ? `<span class="dim">(resolver na mesa)</span>` : `<button class="link" data-f="aplicar-ruptura" data-i="${i}">aplicar</button>`}</li>`).join("")}</ul>` : ""}
      </div>

      <div class="ficha-bloco ficha-recursos">
        <div><b>Ações</b><span class="pips">${pips(d.acoes, f.acoes, "acoes")}<button class="pip-mais" data-f="extra" data-r="acoes" title="Ação extra neste Turno">+</button></span></div>
        <div><b>Reações</b><span class="pips">${pips(d.reacoes, f.reacoes, "reacoes")}<button class="pip-mais" data-f="extra" data-r="reacoes" title="Reação extra">+</button></span></div>
        <p class="ficha-deriv">Esquiva <b>${d.esquiva}</b> · Bloqueio <b>${d.bloqueio}</b> · Perene <b>${d.bloqueioPerene}</b> · Desloc. <b${dm.motivos.length ? ` title="${esc(dm.motivos.join(", "))}"` : ""}>${dm.metros} m</b>${dm.metros !== dm.base ? ` <span class="dim">(base ${dm.base})</span>` : ""}${dm.voando ? " · voando" : ""}</p>
        <p class="ficha-deriv">Movimento livre <b>${f.movLivre}</b>
          <button class="mini" data-f="livre" data-v="-1" aria-label="Usar um movimento livre">−</button><button class="mini" data-f="livre" data-v="1" aria-label="Ganhar um movimento livre">+</button>
          <span class="dim">· 1 Reação = ${dm.metros} m · 1 Ação = ${dm.metros * 2} m</span></p>
        <p class="ficha-deriv">Cicatrizes <b>${f.cicatrizes}</b>
          <button class="mini" data-f="cic" data-v="-1" aria-label="Menos uma Cicatriz">−</button><button class="mini" data-f="cic" data-v="1" aria-label="Mais uma Cicatriz">+</button></p>
      </div>

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Condições</b></div>
        <div class="cond-chips">${f.condicoes.length ? f.condicoes.map((x) => {
          const info = R.condicao(x.nome);
          return `<span class="cond-chip" title="${esc([info.descricao, info.remocao && "Remoção: " + info.remocao].filter(Boolean).join("\n\n"))}">
            ${info.icone ? `<span aria-hidden="true">${esc(info.icone)}</span>` : ""}${esc(x.nome)}${x.acumulos > 1 ? ` <b>×${x.acumulos}</b>` : ""}
            <button class="mini" data-f="cond" data-nome="${esc(x.nome)}" data-v="-1" aria-label="Reduzir ${esc(x.nome)}">−</button>${info.maximo === 1 ? "" : `<button class="mini" data-f="cond" data-nome="${esc(x.nome)}" data-v="1" aria-label="Acumular ${esc(x.nome)}">+</button>`}
          </span>`;
        }).join("") : `<span class="dim">Nenhuma.</span>`}</div>
        <div class="ficha-vida">
          <select class="select" id="f-cond" aria-label="Condição"><option value="">Adicionar condição…</option>${R.condicoes().map((x) => `<option>${esc(x.nome)}</option>`).join("")}<option value="__outra">Outra…</option></select>
          <button class="mesa-btn mesa-btn-texto" data-f="cond-add">Adicionar</button>
        </div>
      </div>

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Contadores</b><span class="dim">recursos de classe, cargas…</span></div>
        ${f.contadores.map((k, i) => `<div class="contador">
            <span>${esc(k.nome)}</span>
            <button class="mini" data-f="cont" data-i="${i}" data-v="-1" aria-label="Menos">−</button>
            <b>${k.valor}${k.max ? " / " + k.max : ""}</b>
            <button class="mini" data-f="cont" data-i="${i}" data-v="1" aria-label="Mais">+</button>
            <button class="mini" data-f="cont-del" data-i="${i}" aria-label="Remover contador">×</button></div>`).join("")}
        <div class="ficha-vida">
          <input class="input" id="f-cont-nome" placeholder="Nome (ex.: Ligação)" aria-label="Nome do contador">
          <input class="input input-curto" type="number" id="f-cont-max" placeholder="máx." aria-label="Máximo">
          <button class="mesa-btn mesa-btn-texto" data-f="cont-add">Criar</button>
        </div>
      </div>

      ${blocoForcado(t)}

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Teste</b><span class="dim">2d6 + atributo</span></div>
        <div class="ficha-vida">
          <select class="select" id="f-attr" aria-label="Atributo">${R.ATRIBUTOS.map((a) => `<option value="${a.id}"${a.id === attrTeste ? " selected" : ""}>${a.nome} (${f.atrib[a.id] >= 0 ? "+" : ""}${f.atrib[a.id]})</option>`).join("")}</select>
          <input class="input input-curto" type="number" id="f-bonus" placeholder="±" aria-label="Bônus">
          <input class="input input-curto" type="number" id="f-dif" placeholder="dif." aria-label="Dificuldade" title="Dificuldade (opcional)">
        </div>
        <div class="ficha-vida">
          <label class="mesa-check"><input type="checkbox" id="f-vant"> Vantagem</label>
          <button class="mesa-btn mesa-btn-texto" data-f="testar">Rolar teste</button>
          <button class="mesa-btn mesa-btn-texto" data-f="magia" title="Teste de Magia: dificuldade = Exaustão atual">Teste de Magia</button>
        </div>
        ${teste ? resultadoTeste(teste) : ""}
      </div>

      <details class="ficha-bloco">
        <summary>Atributos e modificadores</summary>
        <div class="mesa-form">
          <div class="mesa-grade3">${R.ATRIBUTOS.map((a) => `<label>${a.nome}<input class="input" type="number" data-fc="atrib.${a.id}" value="${f.atrib[a.id]}"></label>`).join("")}</div>
          <div class="mesa-grade3">
            <label>Vida máx.<input class="input" type="number" min="0" data-fc="vidaMax" value="${f.vidaMax}"></label>
            <label>Vida atual<input class="input" type="number" min="0" data-fc="vida" value="${f.vida}"></label>
            <label>Exaustão<input class="input" type="number" min="0" data-fc="exaustao" value="${f.exaustao}"></label>
          </div>
          <p class="mesa-sub">Modificadores (somam aos valores base)</p>
          <div class="mesa-grade3">
            <label>Ações<input class="input" type="number" data-fc="mods.acoes" value="${f.mods.acoes}"></label>
            <label>Reações<input class="input" type="number" data-fc="mods.reacoes" value="${f.mods.reacoes}"></label>
            <label>Esquiva<input class="input" type="number" data-fc="mods.esquiva" value="${f.mods.esquiva}"></label>
            <label>Bloqueio<input class="input" type="number" data-fc="mods.bloqueio" value="${f.mods.bloqueio}"></label>
            <label>Bloq. Perene<input class="input" type="number" data-fc="mods.bloqueioPerene" value="${f.mods.bloqueioPerene}"></label>
            <label>Desloc. (m)<input class="input" type="number" data-fc="mods.deslocamento" value="${f.mods.deslocamento}"></label>
            <label>Exaustão máx.<input class="input" type="number" data-fc="mods.exaustaoMax" value="${f.mods.exaustaoMax}"></label>
          </div>
          <p class="mesa-nota">Reações = 2 + ⌈Destreza/2⌉ · Esquiva = 6 + Destreza · Exaustão máx. = 12 + Alma · Deslocamento 3 m.</p>
          <button class="link link-perigo" data-f="remover-ficha">Remover ficha de combate</button>
        </div>
      </details>`;
    }

    // ---------- empurrar / puxar ----------
    function blocoForcado(t) {
      const outros = Object.values(store.cena.tokens).filter((o) => o.id !== t.id);
      if (forc.origem && (!store.cena.tokens[forc.origem] || forc.origem === t.id)) forc.origem = null;
      const col = ultimaColisao && ultimaColisao.id === t.id ? ultimaColisao : null;
      return `<details class="ficha-bloco" data-chave="forcado">
        <summary>Empurrar / puxar</summary>
        <div class="mesa-form">
          <div class="ficha-vida">
            <select class="select" id="fz-modo" aria-label="Tipo de movimento forçado">
              <option value="empurrar"${forc.modo === "empurrar" ? " selected" : ""}>Empurrar</option>
              <option value="puxar"${forc.modo === "puxar" ? " selected" : ""}>Puxar</option>
            </select>
            <input class="input input-curto" type="number" min="1" max="50" id="fz-casas" value="${forc.casas}" aria-label="Distância em metros"><span class="dim">m</span>
          </div>
          <label>A partir de
            <select class="select" id="fz-origem">
              <option value="">Direção escolhida</option>
              ${outros.map((o) => `<option value="${esc(o.id)}"${o.id === forc.origem ? " selected" : ""}>${esc(o.nome)}</option>`).join("")}
            </select></label>
          ${forc.origem ? "" : `<div class="fz-dirs" role="group" aria-label="Direção">${SETAS.map((d) => d
            ? `<button class="mini${d[0] === forc.dir[0] && d[1] === forc.dir[1] ? " ativo" : ""}" data-fz-dir="${d[0]},${d[1]}" aria-label="Direção ${d[2]}">${d[2]}</button>`
            : `<span></span>`).join("")}</div>`}
          <p class="mesa-nota" id="fz-res"></p>
          <button class="mesa-btn mesa-btn-texto" data-f="forcar">Aplicar</button>
          ${col ? `<p class="mesa-aviso">${esc(col.texto)}</p>` : ""}
        </div>
      </details>`;
    }

    function calcForcado(t) {
      const origem = forc.origem && store.cena.tokens[forc.origem];
      return Mov.forcado(store.cena, t, Math.max(1, forc.casas), { origem: origem || null, dir: origem ? null : forc.dir, modo: forc.modo });
    }

    function atualizarPrevia(sec, t) {
      const det = sec.querySelector('details[data-chave="forcado"]');
      if (!det || !det.open) { mapa.definirPrevia(null); return; }
      const r = calcForcado(t);
      mapa.definirPrevia(r.dir ? { id: t.id, passos: r.passos, destino: r.destino, colisao: r.colisao, dir: r.dir } : null);
      const el = sec.querySelector("#fz-res");
      if (!el) return;
      if (r.motivo) { el.textContent = r.motivo; return; }
      el.textContent = `Anda ${r.andou} m` + (r.colisao ? ` e colide com ${Mov.descreverColisao(r.colisao)}` : r.andou < forc.casas && forc.modo === "puxar" ? " (chega junto da origem)" : "") + ".";
    }

    function aplicarForcado(t) {
      const r = calcForcado(t);
      if (!r.dir) return;
      const origem = forc.origem && store.cena.tokens[forc.origem];
      const verbo = forc.modo === "empurrar" ? "empurrado" : "puxado";
      const bateu = r.colisao ? Mov.descreverColisao(r.colisao) : "";
      ultimaColisao = r.colisao ? { id: t.id, texto: `Colidiu com ${bateu} depois de ${r.andou} m (faltaram ${forc.casas - r.andou} m). Aplique o efeito de colisão da carta, se houver.` } : null;
      store.lote(`${forc.modo === "empurrar" ? "Empurrar" : "Puxar"} ${t.nome}`, (tx) => {
        if (r.passos.length) tx.editar("tokens", t.id, { x: r.destino.x, y: r.destino.y });
        tx.log(`${t.nome} foi ${verbo} ${r.andou} m${origem ? " por " + origem.nome : ""}${bateu ? " · colidiu com " + bateu : ""}`, { tipo: r.colisao ? "alerta" : "mov" });
      });
    }

    function resultadoTeste(x) {
      const r = x.r;
      const dados = r.dados.map((v) => `<span class="dado${r.mantidos.includes(v) ? "" : " fora"}">${v}</span>`).join("");
      const exc = r.excepcional ? R.EXCEPCIONAIS[r.excepcional] : null;
      return `<div class="teste-res ${r.resultado || ""}">
        <div class="teste-dados">${dados}<span class="teste-total">= ${r.total}</span></div>
        <div class="dim">${esc(x.rotulo)}${r.resultado ? ` · <b>${r.resultado === "sucesso" ? "Sucesso" : "Fracasso"}</b>` : ""}${r.repetidos && !exc ? " · dados repetidos (crítico no acerto contra Esquiva)" : ""}</div>
        ${exc ? `<div class="mesa-aviso">${r.excepcional === "desanimo" ? "1+1" : "6+6"} → ${exc}. <button class="link" data-f="excepcional" data-nome="${exc}">aplicar ${exc}</button></div>` : ""}
      </div>`;
    }

    function ligarFicha(sec, t) {
      const id = t.id;
      const lote = (rot, fn) => store.lote(rot + " · " + t.nome, fn);
      const val = () => parseInt((sec.querySelector("#f-valor") || {}).value, 10) || 0;
      const vInput = sec.querySelector("#f-valor");
      if (vInput) vInput.addEventListener("input", () => { valorVida = vInput.value; });

      sec.querySelectorAll("[data-pip]").forEach((b) => b.addEventListener("click", () => {
        const r = b.dataset.pip, i = +b.dataset.i;
        const f = C.ficha(store.cena.tokens[id]);
        const novo = i < f[r] ? i : i + 1;
        lote(`${r === "acoes" ? "Ações" : "Reações"} ${f[r]} → ${novo}`, (tx) => C.mexer(tx, id, (ff) => { ff[r] = novo; }));
      }));

      const det = sec.querySelector('details[data-chave="forcado"]');
      if (det) {
        det.addEventListener("toggle", () => atualizarPrevia(sec, store.cena.tokens[id] || t));
        const ler = () => {
          forc.modo = sec.querySelector("#fz-modo").value;
          forc.casas = Math.max(1, parseInt(sec.querySelector("#fz-casas").value, 10) || 1);
        };
        sec.querySelector("#fz-modo").addEventListener("change", () => { ler(); atualizarPrevia(sec, t); });
        sec.querySelector("#fz-casas").addEventListener("input", () => { ler(); atualizarPrevia(sec, t); });
        sec.querySelector("#fz-origem").addEventListener("change", (e) => { forc.origem = e.target.value || null; App.render(); });
        sec.querySelectorAll("[data-fz-dir]").forEach((b) => b.addEventListener("click", () => { forc.dir = b.dataset.fzDir.split(",").map(Number); App.render(); }));
        atualizarPrevia(sec, t);
      }

      sec.querySelectorAll("[data-fc]").forEach((inp) => inp.addEventListener("change", () => {
        const [a, b] = inp.dataset.fc.split(".");
        const v = parseInt(inp.value, 10) || 0;
        lote("Editar ficha", (tx) => C.mexer(tx, id, (f) => { if (b) f[a][b] = v; else f[a] = Math.max(0, v); }));
      }));

      sec.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.f;
        switch (q) {
          case "criar-ficha": lote("Criar ficha", (tx) => tx.editar("tokens", id, { ficha: C.fichaPadrao(t.tipo) })); break;
          case "remover-ficha": if (confirm("Remover a ficha de combate deste token?")) lote("Remover ficha", (tx) => tx.editar("tokens", id, { ficha: null })); break;
          case "entrar": lote("Entrar na ordem", (tx) => { const c = tx.ler("combate"); tx.editar("combate", null, { ordem: [...c.ordem, id] }); C.resetarRecursos(tx, id); tx.log(`${t.nome} entrou no combate`, { tipo: "turno" }); }); break;
          case "dano": {
            const critico = sec.querySelector("#f-critico").checked;
            const av = store.lote("Dano · " + t.nome, (tx) => C.dano(tx, id, val(), { critico }));
            if (av && av.npcZerou) npcZerou.add(id);
            valorVida = ""; App.render();
            break;
          }
          case "cura": lote("Cura", (tx) => C.cura(tx, id, val())); valorVida = ""; break;
          case "temp": lote("Vida temporária", (tx) => C.vidaTemporaria(tx, id, val())); valorVida = ""; break;
          case "fim-temp": lote("Fim da Vida temporária", (tx) => C.encerrarVidaTemporaria(tx, id)); break;
          case "abater": npcZerou.delete(id); lote("Abater", (tx) => C.abater(tx, id, true)); break;
          case "nao-abater": npcZerou.delete(id); if (C.ficha(store.cena.tokens[id]).abatido) lote("Desfazer abate", (tx) => C.abater(tx, id, false)); else App.render(); break;
          case "exa": lote("Exaustão", (tx) => C.exaustao(tx, id, +b.dataset.v)); break;
          case "exa-somar": { const v = parseInt(sec.querySelector("#f-exa").value, 10); if (v) lote("Exaustão", (tx) => C.exaustao(tx, id, v)); break; }
          case "rolar-ruptura": {
            const f = C.ficha(store.cena.tokens[id]);
            const itens = D.ruptura(f.ruptura);
            ultimaRuptura = { id, itens };
            lote("Rolar Ruptura", (tx) => { C.mexer(tx, id, (ff) => { ff.ruptura = 0; }); tx.log(`${t.nome} rolou ${itens.length} Ruptura: ${itens.map((r) => `${r.valor} (${r.texto})`).join(", ")}`, { tipo: "alerta" }); });
            break;
          }
          case "descartar-ruptura": lote("Descartar Ruptura", (tx) => C.mexer(tx, id, (ff) => { ff.ruptura = 0; })); break;
          case "aplicar-ruptura": aplicarRuptura(t, +b.dataset.i); break;
          case "extra": lote(b.dataset.r === "acoes" ? "Ação extra" : "Reação extra", (tx) => C.mexer(tx, id, (ff) => { ff[b.dataset.r] += 1; tx.log(`${t.nome} ganhou ${b.dataset.r === "acoes" ? "uma Ação" : "uma Reação"} extra`); })); break;
          case "livre": lote("Movimento livre", (tx) => C.mexer(tx, id, (ff) => { ff.movLivre = Math.max(0, (ff.movLivre || 0) + +b.dataset.v); if (+b.dataset.v > 0) tx.log(`${t.nome} ganhou um movimento livre`); })); break;
          case "forcar": aplicarForcado(store.cena.tokens[id] || t); break;
          case "cic": lote("Cicatrizes", (tx) => C.mexer(tx, id, (ff) => { ff.cicatrizes = Math.max(0, ff.cicatrizes + +b.dataset.v); tx.log(`${t.nome}: Cicatrizes ${ff.cicatrizes}`); })); break;
          case "cond": lote("Condição", (tx) => C.condicao(tx, id, b.dataset.nome, +b.dataset.v)); break;
          case "cond-add": {
            let nome = sec.querySelector("#f-cond").value;
            if (nome === "__outra") nome = (prompt("Nome da condição:") || "").trim();
            if (nome) lote("Condição", (tx) => C.condicao(tx, id, nome, 1));
            break;
          }
          case "excepcional": lote(b.dataset.nome, (tx) => C.condicao(tx, id, b.dataset.nome, 1)); break;
          case "cont": lote("Contador", (tx) => C.mexer(tx, id, (ff) => { const k = ff.contadores[+b.dataset.i]; k.valor = Math.max(0, k.max ? Math.min(k.max, k.valor + +b.dataset.v) : k.valor + +b.dataset.v); })); break;
          case "cont-del": lote("Remover contador", (tx) => C.mexer(tx, id, (ff) => { ff.contadores.splice(+b.dataset.i, 1); })); break;
          case "cont-add": {
            const nome = sec.querySelector("#f-cont-nome").value.trim();
            const max = parseInt(sec.querySelector("#f-cont-max").value, 10) || null;
            if (nome) lote("Criar contador", (tx) => C.mexer(tx, id, (ff) => { ff.contadores.push({ nome, valor: 0, max }); }));
            break;
          }
          case "testar": case "magia": {
            const f = C.ficha(store.cena.tokens[id]);
            attrTeste = sec.querySelector("#f-attr").value;
            const bonus = parseInt(sec.querySelector("#f-bonus").value, 10) || 0;
            let dif = sec.querySelector("#f-dif").value;
            if (q === "magia") dif = f.exaustao; // decisão 21/11: dificuldade = Exaustão atual (empate = sucesso)
            const r = D.teste(f.atrib[attrTeste], { vantagem: sec.querySelector("#f-vant").checked, bonus, dificuldade: dif });
            const rotulo = `${q === "magia" ? "Teste de Magia" : "Teste"} de ${nomeAttr(attrTeste)}${dif !== "" && dif != null ? ` contra ${dif}` : ""}${r.dados.length > 2 ? " com Vantagem" : ""}`;
            ultimoTeste = { id, r, rotulo };
            const partes = `[${r.dados.join(", ")}]${r.dados.length > 2 ? ` mantém ${r.mantidos.join("+")}` : ""} ${r.atributo >= 0 ? "+" : "−"} ${Math.abs(r.atributo)}${r.bonus ? ` ${r.bonus > 0 ? "+" : "−"} ${Math.abs(r.bonus)}` : ""}`;
            const fim = (r.resultado ? ` · ${r.resultado === "sucesso" ? "Sucesso" : "Fracasso"}` : "") + (r.excepcional ? ` · ${R.EXCEPCIONAIS[r.excepcional]}!` : "");
            store.registrar(`🎲 ${t.nome}: ${rotulo} — ${partes} = ${r.total}${fim}`, { tipo: "rolagem" });
            break;
          }
        }
      }));
    }

    function aplicarRuptura(t, i) {
      const item = ultimaRuptura && ultimaRuptura.itens[i];
      if (!item || item.aplicado) return;
      const id = t.id;
      if (item.efeito === "cicatriz") store.lote("Ruptura: Cicatriz", (tx) => C.mexer(tx, id, (f) => { f.cicatrizes += 1; tx.log(`${t.nome}: Ruptura → +1 Cicatriz`, { tipo: "alerta" }); }));
      if (item.efeito === "atordoamento") store.lote("Ruptura: Atordoamento", (tx) => C.condicao(tx, id, "Atordoamento", 1));
      if (item.efeito === "danoVerdadeiro") {
        const r = D.rolar("2d6");
        const av = store.lote("Ruptura: Dano Verdadeiro", (tx) => C.dano(tx, id, r.total, { tipo: `Verdadeiro (Ruptura ${r.texto})` }));
        if (av && av.npcZerou) npcZerou.add(id);
      }
      if (item.efeito === "vidaMaxima") {
        const r = D.rolar("1d6");
        store.lote("Ruptura: Vida máxima", (tx) => C.mexer(tx, id, (f) => {
          f.vidaMax = Math.max(1, f.vidaMax - r.total); f.vida = Math.min(f.vida, f.vidaMax + f.vidaTemp);
          tx.log(`${t.nome}: Ruptura → −${r.total} de Vida máxima (${r.texto}) · agora ${f.vidaMax}`, { tipo: "alerta" });
        }));
      }
      item.aplicado = true;
      App.render();
    }

    // ---------- ordem de combate ----------
    function renderOrdem(sec) {
      const c = store.cena.combate, tokens = store.cena.tokens;
      if (!c.ativo) {
        sec.innerHTML = `<h2>Combate</h2><p class="mesa-vazio">Fora de combate (modo exploração). Ao iniciar, todos os tokens entram na ordem por <b>Mente</b>; tokens sem ficha ganham uma ficha básica.</p>`;
        return;
      }
      const ordem = c.ordem.filter((id) => tokens[id]);
      const fora = Object.values(tokens).filter((t) => !c.ordem.includes(t.id));
      sec.innerHTML = `<h2>Ordem · Rodada ${c.rodada}</h2>
        <ol class="mesa-ordem">${ordem.map((id) => {
          const t = tokens[id], f = C.ficha(t), d = f && C.derivados(f), i = c.ordem.indexOf(id);
          return `<li class="${i === c.vez ? "vez" : ""}${f && f.abatido ? " abatido" : ""}">
            <button class="ordem-nome" data-o="sel" data-id="${esc(id)}"><span class="pino" style="background:${esc(t.cor || R.tipoToken(t.tipo).cor)}"></span>${esc(t.nome)}</button>
            <span class="ordem-info">${f ? `♥ ${f.vida}/${d.vidaMax} · Mente ${f.atrib.mente}${f.condicoes.length ? ` · ${f.condicoes.length} cond.` : ""}` : ""}</span>
            <span class="ordem-bts">
              <button class="mini" data-o="sobe" data-id="${esc(id)}" aria-label="Subir"${i === 0 ? " disabled" : ""}>↑</button>
              <button class="mini" data-o="desce" data-id="${esc(id)}" aria-label="Descer"${i === c.ordem.length - 1 ? " disabled" : ""}>↓</button>
              <button class="mini" data-o="vez" data-id="${esc(id)}" aria-label="Passar a vez para ${esc(t.nome)}" title="Passar a vez para este">▸</button>
              <button class="mini" data-o="tirar" data-id="${esc(id)}" aria-label="Tirar da ordem">×</button>
            </span></li>`;
        }).join("")}</ol>
        <div class="mesa-acoes" style="margin-top:10px">
          <button class="mesa-btn mesa-btn-texto" data-o="mente">Reordenar por Mente</button>
        </div>
        ${fora.length ? `<p class="mesa-sub">Fora da ordem</p><ul class="mesa-lista">${fora.map((t) => `<li><button data-o="entrar" data-id="${esc(t.id)}"><span class="pino" style="background:${esc(t.cor || R.tipoToken(t.tipo).cor)}"></span>${esc(t.nome)}<span class="meta">+ entrar</span></button></li>`).join("")}</ul>` : ""}`;

      sec.querySelectorAll("[data-o]").forEach((b) => b.addEventListener("click", () => {
        const id = b.dataset.id, q = b.dataset.o;
        if (q === "sel") { App.selecionar({ col: "tokens", id }); mapa.centralizarEm(tokens[id]); return; }
        store.lote("Ordem de combate", (tx) => {
          const cc = tx.ler("combate"), ordem = [...cc.ordem], atual = ordem[cc.vez];
          const i = ordem.indexOf(id);
          if (q === "sobe" && i > 0) [ordem[i - 1], ordem[i]] = [ordem[i], ordem[i - 1]];
          if (q === "desce" && i < ordem.length - 1) [ordem[i + 1], ordem[i]] = [ordem[i], ordem[i + 1]];
          if (q === "tirar") ordem.splice(i, 1);
          if (q === "entrar") { ordem.push(id); if (!tx.ler("tokens", id).ficha) tx.editar("tokens", id, { ficha: C.fichaPadrao(tx.ler("tokens", id).tipo) }); C.resetarRecursos(tx, id); tx.log(`${tx.ler("tokens", id).nome} entrou no combate`, { tipo: "turno" }); }
          if (q === "mente") { const nova = C.ordenarPorMente(tx, ordem); ordem.splice(0, ordem.length, ...nova); }
          let vez = ordem.indexOf(atual);
          if (q === "vez") { vez = ordem.indexOf(id); tx.log(`Turno de ${tx.ler("tokens", id).nome}`, { tipo: "turno" }); }
          if (vez < 0) vez = Math.min(cc.vez, Math.max(0, ordem.length - 1));
          tx.editar("combate", null, { ordem, vez });
        });
      }));
    }

    // ---------- lembretes do Turno atual ----------
    function renderLembretes(sec) {
      const t = tokenAtual();
      if (!t) { sec.innerHTML = ""; return; }
      const ls = C.lembretes(t);
      sec.innerHTML = `<h2>Turno de ${esc(t.nome)}</h2>` + (ls.length
        ? `<ul class="lembretes">${ls.map((l) => `<li class="lem-${l.tipo}">${esc(l.texto)}${l.acao === "ruptura" ? ` <button class="link" data-l="ruptura">abrir ficha</button>` : ""}</li>`).join("")}</ul>`
        : `<p class="mesa-vazio">Nada pendente.</p>`) + `<p class="mesa-nota" style="margin-top:8px">Lembretes não travam nada: só ajudam a lembrar do que acontece neste Turno.</p>`;
      sec.querySelectorAll("[data-l]").forEach((b) => b.addEventListener("click", () => App.selecionar({ col: "tokens", id: t.id }, true)));
    }

    // ---------- registro ----------
    function renderRegistro(sec) {
      const itens = Object.values(store.cena.registro).sort((a, b) => b.t - a.t || (b.id > a.id ? 1 : -1)).slice(0, 150);
      const hora = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      sec.innerHTML = `<h2>Registro</h2>` + (itens.length
        ? `<ol class="registro">${itens.map((r) => `<li class="reg-${esc(r.tipo || "info")}">${r.rodada ? `<span class="reg-r">R${r.rodada}</span>` : ""}<span class="reg-t">${esc(r.texto)}</span><time>${hora(r.t)}</time></li>`).join("")}</ol>
           <p class="mesa-nota" style="margin-top:8px">Desfazer (Ctrl+Z) também apaga a linha correspondente.</p>`
        : `<p class="mesa-vazio">Dano, curas, condições, turnos e rolagens aparecem aqui.</p>`);
    }

    function rolarExpr(expr) {
      if (expr === "vantagem") {
        const r = D.teste(0, { vantagem: true });
        store.registrar(`🎲 2d6 com Vantagem — [${r.dados.join(", ")}] mantém ${r.mantidos.join("+")} = ${r.base}${r.excepcional ? " · " + R.EXCEPCIONAIS[r.excepcional] + "!" : ""}`, { tipo: "rolagem" });
        return;
      }
      if (expr === "ruptura") {
        const [r] = D.ruptura(1);
        store.registrar(`🎲 Ruptura — ${r.valor}: ${r.texto}`, { tipo: "rolagem" });
        return;
      }
      const r = D.rolar(expr);
      store.registrar(`🎲 ${r.expr} — ${r.texto} = ${r.total}`, { tipo: "rolagem" });
    }

    return { renderTurno, renderFicha, ligarFicha, renderOrdem, renderLembretes, renderRegistro, rolarExpr, acaoTurno, avisarNpcZerou: (id) => { npcZerou.add(id); } };
  };
})();
