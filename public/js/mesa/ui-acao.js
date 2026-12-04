/* Mesa do Mestre — Construtor de Ação e Proposta (aba "Ação").
   Monta a jogada (tempo, custo, Magia, alcance, área, ataque, dano, cura, condições, empurrar, teste de resistência),
   escolhe alvos no mapa e mostra uma Proposta por alvo — defesa, conta do dano e efeitos — que só muda a cena no "Aplicar".
   Chamado por ui.js: window.MesaUIAcao(App) → { render, definirUsuario, pararMira, get mirando }. */
(function () {
  "use strict";

  window.MesaUIAcao = function (App) {
    const { store, mapa, esc } = App;
    const R = window.MesaRegras, C = window.MesaCombate, D = window.MesaDados, A = window.MesaAcao, Mov = window.MesaMov, E = window.MesaEfeitos;
    const n = (v) => Number(v) || 0;
    const nomeAttr = (id) => (R.ATRIBUTOS.find((a) => a.id === id) || { nome: id }).nome;
    const sinal = (v) => (v >= 0 ? "+" : "−") + Math.abs(v);

    let acao = A.acaoVazia();
    let usuarioId = null;
    let alvos = [];       // tokens escolhidos (formas "alvo" e "alvos") ou dentro da área
    let ponto = null;     // célula onde a área foi colocada
    let mirando = false;
    let proposta = null;
    let resultado = null; // resumo da última ação aplicada
    let sec = null;

    const tok = (id) => store.cena.tokens[id];
    const usuario = () => tok(usuarioId);

    function usuarioPadrao() {
      if (usuarioId && tok(usuarioId)) return;
      const c = store.cena.combate, sel = mapa.selecao;
      usuarioId = (c.ativo && c.ordem[c.vez]) || (sel && sel.col === "tokens" && sel.id) || Object.keys(store.cena.tokens)[0] || null;
    }
    function definirUsuario(id) {
      if (id && id !== usuarioId) { usuarioId = id; alvos = []; ponto = null; proposta = null; }
      render();
    }

    // ---------- área e alvos ----------
    const soUsuario = () => acao.alcance === "si" && acao.area.forma === "alvo";
    function areaAtual() {
      const u = usuario();
      if (!u || !A.ehArea(acao) || (A.precisaPonto(acao) && !ponto)) return [];
      return A.celulasArea(store.cena, u, acao.area, ponto);
    }
    function recalcularArea() {
      const u = usuario();
      if (!u || !A.ehArea(acao)) return;
      alvos = A.tokensNaArea(store.cena, areaAtual(), acao.incluiUsuario ? null : u.id);
    }
    const alvosAtuais = () => (soUsuario() && usuario() ? [usuarioId] : alvos.filter((id) => tok(id)));

    function atualizarMira() {
      const u = usuario();
      if (!u || (!mirando && !proposta)) { mapa.definirMira(null); return; }
      const linhaOuCone = ["linha", "cone"].includes(acao.area.forma);
      const metros = A.ehArea(acao) && !A.precisaPonto(acao) ? 0 : linhaOuCone ? 0 : A.metrosAlcance(acao);
      mapa.definirMira({
        usuarioId: u.id, metros,
        area: () => areaAtual(),
        preview: mirando && A.precisaPonto(acao) ? (c) => A.celulasArea(store.cena, u, acao.area, c) : null,
        alvos: proposta ? proposta.alvos.filter((a) => a.incluir).map((a) => a.id) : alvosAtuais(),
        aoClicar: mirando ? clicarMapa : () => {},
      });
    }
    function clicarMapa(c, tokenId) {
      if (A.precisaPonto(acao)) { ponto = c; recalcularArea(); }
      else if (!A.ehArea(acao) && tokenId) {
        if (acao.area.forma === "alvo") alvos = [tokenId];
        else alvos = alvos.includes(tokenId) ? alvos.filter((x) => x !== tokenId) : [...alvos, tokenId];
      }
      render();
    }
    function iniciarMira() { mirando = true; if (mapa.ferramenta !== "selecionar") App.definirFerramenta("selecionar"); render(); }
    function pararMira() { mirando = false; render(); }

    // Avisos de alcance (não bloqueiam).
    function avisosAlcance() {
      const u = usuario(), out = [];
      if (!u) return out;
      const met = A.metrosAlcance(acao);
      if (!A.ehArea(acao) && isFinite(met)) {
        for (const id of alvosAtuais()) { const t = tok(id), d = A.distancia(u, t); if (d > met) out.push(`${t.nome} está a ${d} m (alcance ${met} m).`); }
      }
      if (A.precisaPonto(acao) && ponto && !["linha", "cone"].includes(acao.area.forma) && isFinite(met)) {
        const d = A.distancia(u, ponto);
        if (d > met) out.push(`A área está a ${d} m (alcance ${met} m).`);
      }
      return out;
    }

    // ---------- formulário ----------
    const opt = (lista, atual) => lista.map((o) => `<option value="${esc(o.id)}"${o.id === atual ? " selected" : ""}>${esc(o.nome)}</option>`).join("");
    const attrs = (atual) => opt(R.ATRIBUTOS, atual);
    const chk = (campo, v, texto) => `<label class="mesa-check"><input type="checkbox" data-a="${campo}"${v ? " checked" : ""}> ${texto}</label>`;

    function htmlForm() {
      const u = usuario();
      const tokens = Object.values(store.cena.tokens);
      const salvas = (u && u.jogadas) || [];
      const a = acao;
      const area = A.ehArea(a), alv = alvosAtuais();
      return `
      <div class="mesa-form">
        <label>Quem age <select class="select" id="acao-usuario">${tokens.map((t) => `<option value="${esc(t.id)}"${t.id === usuarioId ? " selected" : ""}>${esc(t.nome)}</option>`).join("")}</select></label>
        <div class="acao-presets">
          ${Object.keys(A.PRESETS).map((k) => `<button class="mesa-btn mesa-btn-texto" data-preset="${k}">${esc(A.PRESETS[k].nome)}</button>`).join("")}
          <button class="mesa-btn mesa-btn-texto" data-preset="">Limpar</button>
        </div>
        ${salvas.length ? `<div class="ficha-vida"><select class="select" id="acao-salvas" aria-label="Jogadas salvas">${salvas.map((j, i) => `<option value="${i}">${esc(j.nome || "Sem nome")}</option>`).join("")}</select>
          <button class="mesa-btn mesa-btn-texto" data-cmd="carregar">Usar</button><button class="mini" data-cmd="excluir" aria-label="Excluir jogada salva">×</button></div>` : ""}
      </div>

      <div class="ficha-bloco">
        <div class="mesa-form">
          <label>Nome <input class="input" data-a="nome" value="${esc(a.nome)}" placeholder="Ex.: Raio Congelante"></label>
          <div class="mesa-linha">
            <label>Tempo <select class="select" data-a="tempo">${opt([{ id: "acao", nome: "Ação" }, { id: "reacao", nome: "Reação" }, { id: "livre", nome: "Livre" }, { id: "nenhum", nome: "Não gasta" }], a.tempo)}</select></label>
            <label>Exaustão <input class="input" type="number" min="0" data-a="custo" data-num value="${a.custo}"></label>
          </div>
          ${chk("magia", a.magia, "Magia (teste contra a Exaustão atual)")}
          ${a.magia ? `<label>Atributo do teste de Magia <select class="select" data-a="attrMagia">${attrs(a.attrMagia)}</select></label>` : ""}
        </div>
      </div>

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Alvo e área</b></div>
        <div class="mesa-form">
          <div class="mesa-linha">
            <label>Alcance <select class="select" data-a="alcance">${opt(R.ALCANCES_ACAO.map((x) => ({ id: x.id, nome: x.nome + (isFinite(x.metros) && x.metros ? ` (${x.metros} m)` : "") })), a.alcance)}</select></label>
            <label>Forma <select class="select" data-a="area.forma">${opt(A.FORMAS, a.area.forma)}</select></label>
          </div>
          ${area && a.area.forma !== "cena" ? `<div class="mesa-linha">
            <label>${a.area.forma === "quadrado" ? "Lado (m)" : ["linha", "cone"].includes(a.area.forma) ? "Comprimento (m)" : "Raio (m)"} <input class="input" type="number" min="0" max="60" data-a="area.tamanho" data-num value="${a.area.tamanho}"></label>
            ${a.area.forma === "linha" ? `<label>Largura (m) <input class="input" type="number" min="1" max="10" data-a="area.largura" data-num value="${a.area.largura}"></label>` : "<span></span>"}
          </div>` : ""}
          ${area ? chk("incluiUsuario", a.incluiUsuario, "A área também pega quem usa") : ""}
          <div id="acao-alvos">${htmlAlvos(alv)}</div>
          ${soUsuario() ? "" : `<button class="mesa-btn mesa-btn-texto${mirando ? " mesa-btn-primario" : ""}" data-cmd="mira">${mirando ? "Pronto" : A.precisaPonto(a) ? "Posicionar no mapa" : area ? "Ver no mapa" : "Escolher no mapa"}</button>`}
          ${mirando ? `<p class="mesa-nota">${A.precisaPonto(a) ? (["linha", "cone"].includes(a.area.forma) ? "Clique para onde a área aponta." : "Clique onde a área fica.") : area ? "A área acompanha quem usa." : a.area.forma === "alvo" ? "Clique no alvo." : "Clique nos alvos (de novo para tirar)."} Esc encerra.</p>` : ""}
        </div>
      </div>

      <div class="ficha-bloco">
        <div class="mesa-form">
          ${chk("ataque", a.ataque, "Ataque (o alvo pode se defender)")}
          ${a.ataque ? `<label>Atributo do acerto (contra Esquiva) <select class="select" data-a="attrAcerto">${attrs(a.attrAcerto)}</select></label>
            <div class="acao-checks">${chk("naoEsquivavel", a.naoEsquivavel, "Não pode ser esquivado")}${chk("golpeLimpo", a.golpeLimpo, "Golpe Limpo (forçado)")}${chk("criticoForcado", a.criticoForcado, "Crítico (forçado)")}</div>` : ""}
          ${chk("dano.ativo", a.dano.ativo, "Dano")}
          ${a.dano.ativo ? `<div class="mesa-linha3">
            <label>Dados <input class="input" data-a="dano.dados" value="${esc(a.dano.dados)}" placeholder="1d6"></label>
            <label>Bônus <input class="input" type="number" data-a="dano.bonus" data-num value="${a.dano.bonus}"></label>
            <label>Tipo <select class="select" data-a="dano.tipo">${opt(R.TIPOS_DANO.map((t) => ({ id: t, nome: t })), a.dano.tipo)}</select></label>
          </div>` : ""}
          ${chk("cura.ativo", a.cura.ativo, "Cura")}
          ${a.cura.ativo ? `<div class="mesa-linha3">
            <label>Dados <input class="input" data-a="cura.dados" value="${esc(a.cura.dados)}"></label>
            <label>Bônus <input class="input" type="number" data-a="cura.bonus" data-num value="${a.cura.bonus}"></label>
            ${chk("cura.temporaria", a.cura.temporaria, "Temporária")}
          </div>` : ""}
        </div>
      </div>

      <div class="ficha-bloco">
        <div class="ficha-topo"><b>Outros efeitos</b></div>
        <div class="mesa-form">
          <div class="cond-chips">${a.condicoes.map((c, i) => `<span class="cond-chip">${esc(c.nome)}${c.acumulos > 1 ? ` <b>×${c.acumulos}</b>` : ""}<button class="mini" data-cmd="cond-del" data-i="${i}" aria-label="Tirar ${esc(c.nome)}">×</button></span>`).join("")}</div>
          <div class="ficha-vida">
            <select class="select" id="acao-cond" aria-label="Condição"><option value="">Condição…</option>${R.condicoes().map((x) => `<option>${esc(x.nome)}</option>`).join("")}<option value="__outra">Outra…</option></select>
            <input class="input input-curto" type="number" min="1" id="acao-cond-n" value="1" aria-label="Acúmulos">
            <button class="mesa-btn mesa-btn-texto" data-cmd="cond-add">+</button>
          </div>
          <label>Exaustão no alvo (±) <input class="input" type="number" data-a="exaustaoAlvo" data-num value="${a.exaustaoAlvo}"></label>
          ${chk("forcado.ativo", a.forcado.ativo, "Empurrar / puxar o alvo")}
          ${a.forcado.ativo ? `<div class="mesa-linha">
            <label>Tipo <select class="select" data-a="forcado.modo">${opt([{ id: "empurrar", nome: "Empurrar" }, { id: "puxar", nome: "Puxar" }], a.forcado.modo)}</select></label>
            <label>Metros <input class="input" type="number" min="1" data-a="forcado.casas" data-num value="${a.forcado.casas}"></label></div>` : ""}
          ${chk("resistencia.ativo", a.resistencia.ativo, "Teste de resistência do alvo")}
          ${a.resistencia.ativo ? `<div class="mesa-linha3">
            <label>Atributo <select class="select" data-a="resistencia.atributo">${attrs(a.resistencia.atributo)}</select></label>
            <label>Dificuldade <input class="input" type="number" data-a="resistencia.dificuldade" data-num value="${a.resistencia.dificuldade}"></label>
            <label>No sucesso <select class="select" data-a="resistencia.sucesso">${opt([{ id: "anula", nome: "anula tudo" }, { id: "metade", nome: "metade do dano" }], a.resistencia.sucesso)}</select></label>
          </div>` : ""}
          <label>Texto / notas <textarea class="input" rows="2" data-a="texto" placeholder="Texto da carta, lembretes…">${esc(a.texto)}</textarea></label>
        </div>
      </div>

      ${htmlPersistencia(a, area)}

      <div class="mesa-acoes">
        <button class="mesa-btn mesa-btn-texto mesa-btn-primario" data-cmd="propor">Montar proposta</button>
        <button class="mesa-btn mesa-btn-texto" data-cmd="salvar" title="Guarda esta jogada no token de quem age">Salvar jogada</button>
      </div>`;
    }

    // Cooldown, efeito com duração, zona e efeito atrasado (Fase 5).
    function htmlPersistencia(a, area) {
      const marcos = (campo, atual, rod) => `<div class="mesa-linha">
          <label>Dura até <select class="select" data-a="${campo}.marco">${opt(E.MARCOS, atual)}</select></label>
          ${atual === "rodadas" ? `<label>Rodadas <input class="input" type="number" min="1" data-a="${campo}.rodadas" data-num value="${rod}"></label>` : "<span></span>"}</div>`;
      const usa = a.cooldown.tipo || a.duracao.ativo || a.zona.ativo || a.atrasado.ativo;
      const z = a.zona, cg = z.carga;
      return `<details class="ficha-bloco" data-chave="persist"${usa ? " open" : ""}>
        <summary>Duração, zona e cooldown${usa ? " ·" : ""}</summary>
        <div class="mesa-form">
          <div class="mesa-linha">
            <label>Fila de Cooldown <select class="select" data-a="cooldown.tipo">${opt([{ id: "", nome: "Não entra" }, { id: "rodadas", nome: "N Rodadas" }, { id: "cena", nome: "Uma vez por cena" }, { id: "descanso", nome: "Até o Descanso" }], a.cooldown.tipo)}</select></label>
            ${a.cooldown.tipo === "rodadas" ? `<label>Rodadas <input class="input" type="number" min="1" data-a="cooldown.rodadas" data-num value="${a.cooldown.rodadas}"></label>` : "<span></span>"}
          </div>

          ${chk("duracao.ativo", a.duracao.ativo, "Efeito com duração (some sozinho no fim)")}
          ${a.duracao.ativo ? `<div class="acao-sub">
            <label>Em quem <select class="select" data-a="duracao.emQuem">${opt([{ id: "alvos", nome: "Nos alvos" }, { id: "usuario", nome: "Em quem usa" }], a.duracao.emQuem)}</select></label>
            <div class="mesa-grade3">${E.MODS.map((m) => `<label>${esc(m.nome)}<input class="input" type="number" data-a="duracao.mods.${m.id}" data-num value="${n(a.duracao.mods[m.id]) || ""}"></label>`).join("")}</div>
            ${a.condicoes.length ? chk("duracao.condicaoNoEfeito", a.duracao.condicaoNoEfeito, "As condições da ação somem junto com o efeito") : ""}
            ${marcos("duracao", a.duracao.marco, a.duracao.rodadas)}
            <label>Sustentado: Exaustão por Turno <input class="input" type="number" min="0" data-a="duracao.sustentado" data-num value="${a.duracao.sustentado}"></label>
          </div>` : ""}

          ${area || a.zona.ativo ? chk("zona.ativo", a.zona.ativo, "Deixa uma zona na área") : ""}
          ${a.zona.ativo ? `<div class="acao-sub">
            <div class="mesa-linha">
              <label>Nome <input class="input" data-a="zona.nome" value="${esc(z.nome)}" placeholder="${esc(a.nome || "Zona")}"></label>
              <label>Cor <input type="color" data-a="zona.cor" value="${esc(z.cor)}"></label>
            </div>
            <label>Terreno <select class="select" data-a="zona.terreno">${opt([{ id: "normal", nome: "Normal" }, { id: "dificil", nome: "Difícil (×2)" }, { id: "bloqueia", nome: "Bloqueia" }], z.terreno)}</select></label>
            ${marcos("zona", z.marco, z.rodadas)}
            <label>Gatilho <select class="select" data-a="zona.quando"><option value="">Nenhum</option>${opt(E.ZONA_QUANDO, z.quando)}</select></label>
            ${z.quando ? `<div class="mesa-linha3">
              <label>Dano <input class="input" data-a="zona.carga.dano" value="${esc(cg.dano)}" placeholder="1d6"></label>
              <label>Tipo <select class="select" data-a="zona.carga.tipo"><option value="">—</option>${opt(R.TIPOS_DANO.map((t) => ({ id: t, nome: t })), cg.tipo)}</select></label>
              <label>Exaustão <input class="input" type="number" data-a="zona.carga.exaustao" data-num value="${cg.exaustao}"></label>
            </div>
            <div class="mesa-linha">
              <label>Condição <select class="select" data-a="zona.carga.condicao"><option value="">—</option>${R.condicoes().map((c) => `<option${c.nome === cg.condicao ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
              <label>Acúmulos <input class="input" type="number" min="1" data-a="zona.carga.acumulos" data-num value="${cg.acumulos}"></label>
            </div>
            <label>Lembrete <input class="input" data-a="zona.carga.texto" value="${esc(cg.texto)}" placeholder="Texto livre (opcional)"></label>` : ""}
          </div>` : ""}

          ${chk("atrasado.ativo", a.atrasado.ativo, "Efeito atrasado (o resto da ação só acontece depois)")}
          ${a.atrasado.ativo ? `<div class="acao-sub">${marcos("atrasado", a.atrasado.marco, a.atrasado.rodadas)}
            <p class="mesa-nota">Agora só gasta o custo. No marco, vira uma pendência com botão para montar a ação nos mesmos alvos.</p></div>` : ""}
        </div>
      </details>`;
    }

    function htmlAlvos(lista) {
      const av = avisosAlcance();
      if (soUsuario()) return `<p class="mesa-nota">Alvo: ${esc((usuario() || {}).nome || "—")} (Si Mesmo).</p>`;
      return `<div class="cond-chips">${lista.length ? lista.map((id) => `<span class="cond-chip">${esc(tok(id).nome)}<button class="mini" data-cmd="alvo-del" data-id="${esc(id)}" aria-label="Tirar ${esc(tok(id).nome)}">×</button></span>`).join("") : `<span class="dim">Nenhum alvo.</span>`}</div>
        ${av.map((x) => `<p class="mesa-mov-aviso">${esc(x)}</p>`).join("")}`;
    }

    // ---------- proposta ----------
    function rolarResist(id) {
      const t = tok(id), f = t && C.ficha(t), r = acao.resistencia;
      return D.teste(f ? f.atrib[r.atributo] : 0, { dificuldade: n(r.dificuldade) });
    }
    function rolarAcerto() {
      const f = C.ficha(usuario());
      return D.teste(f ? f.atrib[proposta.acao.attrAcerto] : 0);
    }

    function montarProposta() {
      const u = usuario();
      if (!u) return;
      if (!C.ficha(u)) { alert("Quem age precisa de ficha de combate (aba Token → Criar ficha)."); return; }
      const ids = alvosAtuais();
      const semAlvoOk = n(acao.custo) || acao.magia || acao.zona.ativo || acao.atrasado.ativo || acao.cooldown.tipo || (acao.duracao.ativo && acao.duracao.emQuem === "usuario");
      if (!ids.length && !semAlvoOk) { alert("Escolha pelo menos um alvo."); return; }
      const ac = A.clonar(acao), f = C.ficha(u);
      proposta = {
        usuarioId: u.id, acao: ac, celulas: areaAtual(),
        magia: ac.magia ? A.testeMagia(f, ac.attrMagia) : null,
        dano: !ac.atrasado.ativo && ac.dano.ativo && (String(ac.dano.dados || "").trim() || n(ac.dano.bonus)) ? A.rolarDano(ac.dano.dados, ac.dano.bonus, ac.criticoForcado) : null,
        cura: !ac.atrasado.ativo && ac.cura.ativo ? D.rolar(A.expressao(ac.cura.dados, ac.cura.bonus)) : null,
        alvos: ids.map((id) => ({ id, incluir: true, defesa: "nada", acerto: null, resist: ac.resistencia.ativo && !ac.atrasado.ativo ? rolarResist(id) : null, reducao: 0, metade: false, imune: false, ajuste: "", critEfeito: null, conds: ac.condicoes.map(() => true), forcado: true })),
      };
      mirando = false;
      resultado = null;
      render();
    }

    // Resultado de um alvo (nada aqui muda a cena).
    function avaliar(p, a) {
      const t = tok(a.id), f = t && C.ficha(t), ac = p.acao;
      const o = { t, f, notas: [], anulado: false, critico: false, dano: null, passos: "", reacao: false, golpeLimpo: false, defesa: "nada", semCondicoes: false, critInfo: null };
      if (!t) { o.anulado = true; o.notas.push("token removido"); return o; }
      if (p.magia && p.magia.tipo === "fracassoExtremo") { o.anulado = true; o.notas.push("a carta falhou (1+1)"); return o; }
      const semReacao = !f || f.reacoes < 1 || C.impede(f, "reacao");
      if (ac.ataque) {
        if (ac.golpeLimpo) { o.golpeLimpo = true; o.notas.push("Golpe Limpo forçado: sem defesa e sem Perene"); }
        else if (semReacao) { o.golpeLimpo = true; o.notas.push("Golpe Limpo: sem Reações (o Perene vale)"); }
        o.defesa = o.golpeLimpo ? "nada" : (ac.naoEsquivavel && a.defesa === "esquivar" ? "nada" : a.defesa);
        if (o.defesa === "esquivar") {
          o.reacao = true;
          if (A.ehArea(ac)) { o.anulado = true; o.notas.push("esquivou saindo da área (mova o token)"); }
          else if (a.acerto) {
            const esq = C.derivados(f).esquiva;
            if (a.acerto.total > esq) {
              o.notas.push(`acerto ${a.acerto.total} supera a Esquiva ${esq}`);
              if (a.acerto.repetidos) { o.critico = true; o.notas.push("dados repetidos: Golpe Crítico"); }
            } else { o.anulado = true; o.notas.push(`acerto ${a.acerto.total} não supera a Esquiva ${esq}: esquivou`); }
          }
        }
        if (o.defesa === "bloquear") o.reacao = true;
      }
      let metadeTeste = false;
      if (a.resist) {
        const r = ac.resistencia;
        if (a.resist.resultado === "sucesso") {
          if (r.sucesso === "anula") { o.anulado = true; o.notas.push("passou no teste: efeito anulado"); }
          else { metadeTeste = true; o.semCondicoes = true; o.notas.push("passou no teste: metade do dano, sem condições"); }
        } else o.notas.push("falhou no teste de resistência");
      }
      if (o.anulado) return o;
      if (p.dano) {
        o.critico = o.critico || p.dano.critico;
        const base = o.critico && !p.dano.critico ? p.dano.maximo : p.dano.total;
        const d = f ? C.derivados(f) : { bloqueio: 0, bloqueioPerene: 0 };
        const conta = A.calcularDano({ base, tipo: ac.dano.tipo, bloqueou: o.defesa === "bloquear", bloqueio: d.bloqueio, perene: d.bloqueioPerene, golpeLimpoForcado: ac.golpeLimpo, reducao: a.reducao, metade: a.metade || metadeTeste, imune: a.imune });
        const ajustado = a.ajuste !== "" && a.ajuste != null;
        o.dano = ajustado ? Math.max(0, Math.round(n(a.ajuste))) : conta.final;
        o.passos = conta.passos + (ajustado ? ` → ajustado para ${o.dano}` : "");
        if (o.critico) o.critInfo = R.CRITICO_TIPO[ac.dano.tipo] || { texto: `efeito crítico de ${ac.dano.tipo}: ver Tipos de Dano`, lembrete: true };
      }
      return o;
    }

    function htmlDados(r) { return r.dados.map((v) => `<span class="dado${r.mantidos.includes(v) ? "" : " fora"}">${v}</span>`).join(""); }

    function htmlProposta() {
      const p = proposta, u = tok(p.usuarioId), ac = p.acao;
      if (!u) return `<p class="mesa-aviso">Quem age saiu da cena.</p>`;
      const f = C.ficha(u);
      const avisos = [];
      if (ac.tempo === "acao" && f.acoes < 1) avisos.push(`${u.nome} não tem Ações sobrando.`);
      if (ac.tempo === "reacao" && f.reacoes < 1) avisos.push(`${u.nome} não tem Reações sobrando.`);
      if (ac.tempo === "acao" && C.impede(f, "acao")) avisos.push(`${u.nome} não pode agir (${C.impedimentos(f, "acao").join(", ")}).`);
      const c = store.cena.combate;
      if (c.ativo && ac.tempo === "acao" && c.ordem[c.vez] !== u.id) avisos.push(`Não é o Turno de ${u.nome}.`);
      avisos.push(...avisosAlcance());
      if (ac.cooldown.tipo && E.emCooldown(f, ac.nome || "Ação")) avisos.push(`${ac.nome || "Esta ação"} está na Fila de Cooldown de ${u.nome}.`);
      if (ac.zona.ativo && !p.celulas.length) avisos.push("A zona precisa de uma área no mapa.");
      const custo = n(ac.custo);
      const gasto = [ac.tempo === "acao" ? "1 Ação" : ac.tempo === "reacao" ? "1 Reação" : "", custo ? (p.magia && p.magia.tipo === "sucessoExtremo" ? `Exaustão −${custo}` : `Exaustão +${custo}`) : "", p.magia && /fracasso/i.test(p.magia.tipo) ? "+1 Ruptura" : ""].filter(Boolean).join(" · ") || "nada";
      const m = p.magia;

      return `<div class="prop">
        <div class="ficha-topo"><b>${esc(ac.nome || "Ação")}</b><span class="dim">${esc(u.nome)}</span></div>
        ${avisos.map((x) => `<p class="mesa-mov-aviso">${esc(x)}</p>`).join("")}
        <p class="ficha-deriv">Gasta: <b>${esc(gasto)}</b>${custo ? ` <span class="dim">(Exaustão ${f.exaustao} → ${Math.max(0, f.exaustao + (m && m.tipo === "sucessoExtremo" ? -custo : custo))}/${C.derivados(f).exaustaoMax})</span>` : ""}</p>
        ${m ? `<div class="teste-res ${/sucesso/i.test(m.tipo) ? "sucesso" : "fracasso"}">
          <div class="teste-dados">${htmlDados(m.r)}<span class="teste-total">= ${m.r.total}</span><button class="link" data-pr="magia">rolar de novo</button></div>
          <div class="dim">Teste de Magia (${esc(nomeAttr(ac.attrMagia))} ${sinal(m.r.atributo)}) contra Exaustão ${m.dificuldade} · <b>${esc(A.MAGIA[m.tipo].nome)}</b></div>
          <div class="dim">${esc(A.MAGIA[m.tipo].texto)}</div></div>` : ""}
        ${p.dano ? `<p class="ficha-deriv">Dano ${esc(p.dano.expr)} ${esc(ac.dano.tipo)}: <b>${esc(p.dano.texto)}</b> = <b>${p.dano.total}</b>${p.dano.critico ? ` <span class="tag-crit">crítico</span>` : ""}
          ${ac.criticoForcado ? "" : `<button class="link" data-pr="dano">rolar de novo</button>`}</p>` : ""}
        ${p.cura ? `<p class="ficha-deriv">${ac.cura.temporaria ? "Vida temporária" : "Cura"}: <b>${esc(p.cura.texto)}</b> = <b>${p.cura.total}</b> <button class="link" data-pr="cura">rolar de novo</button></p>` : ""}
        ${htmlResumoPersist(ac, p)}
        ${ac.atrasado.ativo ? `<p class="mesa-nota">Efeito atrasado: os alvos abaixo ficam guardados; nada acontece com eles agora.</p>` : ""}
        ${p.alvos.length ? p.alvos.map((a, i) => htmlAlvo(p, a, i)).join("") : `<p class="mesa-nota">Sem alvos: só o custo de quem usa.</p>`}
        <div class="mesa-acoes">
          <button class="mesa-btn mesa-btn-texto mesa-btn-primario" data-pr="aplicar">Aplicar</button>
          <button class="mesa-btn mesa-btn-texto" data-pr="voltar">Voltar e editar</button>
        </div>
      </div>`;
    }

    function htmlResumoPersist(ac, p) {
      const L = [];
      if (ac.cooldown.tipo) L.push(`Fila de Cooldown: ${ac.cooldown.tipo === "rodadas" ? ac.cooldown.rodadas + " Rodada(s)" : ac.cooldown.tipo === "cena" ? "até o fim da cena" : "até o Descanso"}`);
      if (ac.duracao.ativo) {
        const d = ac.duracao, mods = Object.entries(d.mods).filter(([, v]) => n(v)).map(([k, v]) => `${E.nomeMod(k)} ${sinal(n(v))}`);
        L.push(`Efeito ${d.emQuem === "usuario" ? "em quem usa" : "nos alvos"}${mods.length ? ": " + mods.join(", ") : ""}${d.condicaoNoEfeito && ac.condicoes.length ? " + condições" : ""} · até ${E.restante(d)}${n(d.sustentado) ? ` · sustentado ${d.sustentado}/Turno` : ""}`);
      }
      if (ac.zona.ativo) L.push(`Zona ${ac.zona.nome || ac.nome || ""} (${p.celulas.length} m²) · até ${E.restante(ac.zona)}${ac.zona.quando ? " · " + (E.ZONA_QUANDO.find((q) => q.id === ac.zona.quando) || {}).nome + ": " + E.descreverCarga(ac.zona.carga) : ""}`);
      if (ac.atrasado.ativo) L.push(`Atrasado: dispara em ${E.restante(ac.atrasado)}`);
      return L.length ? `<ul class="prop-notas">${L.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
    }

    function htmlAlvo(p, a, i) {
      const o = avaliar(p, a), ac = p.acao, t = o.t;
      if (!t) return "";
      if (ac.atrasado.ativo) return `<div class="prop-alvo${a.incluir ? "" : " fora"}"><label class="mesa-check"><input type="checkbox" data-p="incluir" data-i="${i}"${a.incluir ? " checked" : ""}> <b>${esc(t.nome)}</b> <span class="dim">(guardado para depois)</span></label></div>`;
      const f = o.f, d = f && C.derivados(f);
      const resumo = f ? `Vida ${f.vida}/${d.vidaMax} · Esq ${d.esquiva} · Bloq ${d.bloqueio} · Perene ${d.bloqueioPerene} · Reações ${f.reacoes}` : "sem ficha";
      const defesas = [{ id: "nada", nome: "Não reage" }];
      if (!ac.naoEsquivavel) defesas.push({ id: "esquivar", nome: A.ehArea(ac) ? "Esquivar (sair da área)" : "Esquivar" });
      defesas.push({ id: "bloquear", nome: `Bloquear (−${d ? d.bloqueio : 0})` });
      const efeitoCrit = o.critInfo && !o.critInfo.lembrete;
      const critMarcado = a.critEfeito == null ? !!(o.critInfo && o.critInfo.certo) : a.critEfeito;
      let prevForcado = "";
      if (ac.forcado.ativo && !o.anulado) {
        const r = Mov.forcado(store.cena, t, n(ac.forcado.casas), { origem: usuario(), modo: ac.forcado.modo });
        prevForcado = r.motivo || `${ac.forcado.modo === "empurrar" ? "Empurrado" : "Puxado"} ${r.andou} m${r.colisao ? ", colide com " + Mov.descreverColisao(r.colisao) : ""}`;
      }
      return `<div class="prop-alvo${a.incluir ? "" : " fora"}${o.anulado ? " anulado" : ""}">
        <div class="prop-cab"><label class="mesa-check"><input type="checkbox" data-p="incluir" data-i="${i}"${a.incluir ? " checked" : ""}> <b>${esc(t.nome)}</b></label></div>
        <div class="dim prop-resumo">${esc(resumo)}</div>
        ${a.resist ? `<div class="prop-linha">Teste de ${esc(nomeAttr(ac.resistencia.atributo))}: ${htmlDados(a.resist)} = <b>${a.resist.total}</b> contra ${ac.resistencia.dificuldade} · <b>${a.resist.resultado === "sucesso" ? "Sucesso" : "Fracasso"}</b> <button class="link" data-p="resist" data-i="${i}">rolar de novo</button></div>` : ""}
        ${ac.ataque && !o.golpeLimpo ? `<div class="prop-linha"><label>Defesa <select class="select" data-p="defesa" data-i="${i}">${opt(defesas, a.defesa)}</select></label></div>` : ""}
        ${ac.ataque && o.defesa === "esquivar" && !A.ehArea(ac) && a.acerto ? `<div class="prop-linha">Acerto (${esc(nomeAttr(ac.attrAcerto))} ${sinal(a.acerto.atributo)}): ${htmlDados(a.acerto)} = <b>${a.acerto.total}</b> <button class="link" data-p="acerto" data-i="${i}">rolar de novo</button></div>` : ""}
        ${o.notas.length ? `<ul class="prop-notas">${o.notas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${o.anulado ? "" : `
          ${o.dano != null ? `<div class="prop-linha prop-dano">Dano: <span class="dim">${esc(o.passos)}</span> → <b>${o.dano}</b>${o.critico ? ` <span class="tag-crit">crítico</span>` : ""}</div>
            <div class="prop-red">
              <label title="Resistência fixa (−N)">−<input class="input input-curto" type="number" min="0" data-p="reducao" data-i="${i}" value="${a.reducao || ""}" placeholder="0"></label>
              <label class="mesa-check"><input type="checkbox" data-p="metade" data-i="${i}"${a.metade ? " checked" : ""}> metade</label>
              <label class="mesa-check"><input type="checkbox" data-p="imune" data-i="${i}"${a.imune ? " checked" : ""}> imune</label>
              <label title="Troca o resultado da conta">final <input class="input input-curto" type="number" min="0" data-p="ajuste" data-i="${i}" value="${esc(a.ajuste)}" placeholder="${o.dano}"></label>
            </div>` : ""}
          ${o.critInfo ? (efeitoCrit ? `<label class="mesa-check"><input type="checkbox" data-p="critEfeito" data-i="${i}"${critMarcado ? " checked" : ""}> Efeito crítico: ${esc(o.critInfo.texto)}</label>` : `<p class="mesa-nota">${esc(o.critInfo.texto)}</p>`) : ""}
          ${p.cura ? `<div class="prop-linha">${ac.cura.temporaria ? "Vida temporária" : "Cura"} <b>${p.cura.total}</b></div>` : ""}
          ${ac.condicoes.length && !o.semCondicoes ? `<div class="acao-checks">${ac.condicoes.map((c, k) => `<label class="mesa-check"><input type="checkbox" data-p="cond" data-i="${i}" data-k="${k}"${a.conds[k] ? " checked" : ""}> ${esc(c.nome)}${c.acumulos > 1 ? " ×" + c.acumulos : ""}</label>`).join("")}</div>` : ""}
          ${n(ac.exaustaoAlvo) ? `<div class="prop-linha">Exaustão ${sinal(n(ac.exaustaoAlvo))}</div>` : ""}
          ${prevForcado ? `<label class="mesa-check"><input type="checkbox" data-p="forcado" data-i="${i}"${a.forcado ? " checked" : ""}> ${esc(prevForcado)}</label>` : ""}
        `}
      </div>`;
    }

    // ---------- aplicar ----------
    function aplicar() {
      const p = proposta, u = tok(p.usuarioId);
      if (!u) return;
      const ac = p.acao, lista = p.alvos.map((a) => ({ a, o: avaliar(p, a) }));
      const zerados = [];
      const cenaTmp = Object.assign({}, store.cena, { tokens: A.clonar(store.cena.tokens) }); // posições durante os empurrões
      const nome = ac.nome || "uma ação";
      store.lote(`${ac.nome || "Ação"} · ${u.nome}`, (tx) => {
        const nomes = lista.filter((x) => x.a.incluir && x.o.t).map((x) => x.o.t.nome);
        tx.log(`⚔ ${u.nome} usou ${nome}${nomes.length ? " em " + nomes.join(", ") : ""}`, { tipo: "acao" });
        C.mexer(tx, u.id, (f) => {
          if (ac.tempo === "acao") f.acoes = Math.max(0, f.acoes - 1);
          if (ac.tempo === "reacao") f.reacoes = Math.max(0, f.reacoes - 1);
        });
        if (p.magia) tx.log(`🎲 ${u.nome}: Teste de Magia [${p.magia.r.dados.join(", ")}] ${sinal(p.magia.r.atributo)} = ${p.magia.r.total} contra Exaustão ${p.magia.dificuldade} · ${A.MAGIA[p.magia.tipo].nome}`, { tipo: "rolagem" });
        const custo = n(ac.custo);
        if (custo) C.exaustao(tx, u.id, p.magia && p.magia.tipo === "sucessoExtremo" ? -custo : custo);
        if (p.magia && /fracasso/i.test(p.magia.tipo)) C.mexer(tx, u.id, (f) => { f.ruptura += 1; tx.log(`${u.nome}: +1 dado de Ruptura (Magia)`, { tipo: "alerta" }); });
        if (ac.cooldown.tipo) E.entrarCooldown(tx, u.id, ac.nome || "Ação", ac.cooldown.tipo, ac.cooldown.rodadas);
        const falhou = p.magia && p.magia.tipo === "fracassoExtremo";
        if (ac.atrasado.ativo) { // guarda o resto da ação; nada acontece nos alvos agora
          if (falhou) return;
          const resto = A.clonar(ac);
          Object.assign(resto, { tempo: "nenhum", custo: 0, magia: false });
          resto.atrasado.ativo = false; resto.cooldown.tipo = "";
          E.criarEfeito(tx, { nome: `${ac.nome || "Ação"} (atrasado)`, dono: u.id, alvo: u.id, marco: ac.atrasado.marco, rodadas: ac.atrasado.rodadas,
            atrasado: { acao: resto, alvos: lista.filter((x) => x.a.incluir && x.o.t).map((x) => x.a.id) } });
          return;
        }
        const dur = ac.duracao.ativo ? ac.duracao : null;
        let sustentoUsado = false;
        const efeitoEm = (alvoId, conds) => {
          E.criarEfeito(tx, { nome: ac.nome || "Efeito", dono: u.id, alvo: alvoId, mods: A.clonar(dur.mods), condicoes: conds, marco: dur.marco, rodadas: dur.rodadas, sustentado: sustentoUsado ? 0 : n(dur.sustentado) });
          sustentoUsado = true;
        };
        if (p.dano && lista.some((x) => x.a.incluir && !x.o.anulado)) tx.log(`🎲 Dano ${p.dano.expr}: ${p.dano.texto} = ${p.dano.total}${p.dano.critico ? " (crítico)" : ""}`, { tipo: "rolagem" });

        for (const { a, o } of lista) {
          if (!a.incluir || !o.t) continue;
          const alvo = o.t.nome;
          if (o.reacao) C.mexer(tx, a.id, (f) => { f.reacoes = Math.max(0, f.reacoes - 1); });
          if (o.reacao || o.notas.length) tx.log(`${alvo}: ${[o.reacao ? (o.defesa === "bloquear" ? "bloqueou (−1 Reação)" : "tentou esquivar (−1 Reação)") : ""].concat(o.notas).filter(Boolean).join(" · ")}`, { tipo: o.anulado ? "info" : "acao" });
          if (o.anulado) continue;
          if (o.dano != null) {
            tx.log(`${alvo}: dano ${o.passos}`, { tipo: "dano" });
            const av = C.dano(tx, a.id, o.dano, { critico: o.critico, tipo: ac.dano.tipo });
            if (av && av.npcZerou) zerados.push(a.id);
          }
          const crit = o.critInfo && !o.critInfo.lembrete && (a.critEfeito == null ? o.critInfo.certo : a.critEfeito);
          if (crit && o.critInfo.condicao) C.condicao(tx, a.id, o.critInfo.condicao, o.critInfo.acumulos);
          if (crit && o.critInfo.vidaMax) {
            const r = D.rolar(o.critInfo.vidaMax);
            C.mexer(tx, a.id, (f) => { f.vidaMax = Math.max(1, f.vidaMax - r.total); f.vida = Math.min(f.vida, f.vidaMax + f.vidaTemp); tx.log(`${alvo}: crítico Verdadeiro → −${r.total} de Vida máxima (${r.texto})`, { tipo: "alerta" }); });
          }
          if (p.cura) { if (ac.cura.temporaria) C.vidaTemporaria(tx, a.id, p.cura.total); else C.cura(tx, a.id, p.cura.total); }
          const condsAlvo = o.semCondicoes ? [] : ac.condicoes.filter((c, k) => a.conds[k]);
          const condsNoEfeito = dur && dur.emQuem === "alvos" && dur.condicaoNoEfeito;
          if (!condsNoEfeito) condsAlvo.forEach((c) => C.condicao(tx, a.id, c.nome, c.acumulos));
          if (dur && dur.emQuem === "alvos") efeitoEm(a.id, condsNoEfeito ? A.clonar(condsAlvo) : []);
          if (n(ac.exaustaoAlvo)) C.exaustao(tx, a.id, n(ac.exaustaoAlvo));
          if (ac.forcado.ativo && a.forcado) {
            const tt = cenaTmp.tokens[a.id];
            const r = Mov.forcado(cenaTmp, tt, n(ac.forcado.casas), { origem: cenaTmp.tokens[u.id], modo: ac.forcado.modo });
            if (r.passos.length) { tx.editar("tokens", a.id, { x: r.destino.x, y: r.destino.y }); tt.x = r.destino.x; tt.y = r.destino.y; }
            if (r.dir) tx.log(`${alvo} foi ${ac.forcado.modo === "empurrar" ? "empurrado" : "puxado"} ${r.andou} m${r.colisao ? " · colidiu com " + Mov.descreverColisao(r.colisao) : ""}`, { tipo: r.colisao ? "alerta" : "mov" });
          }
        }
        if (falhou) return;
        if (dur && dur.emQuem === "usuario") efeitoEm(u.id, dur.condicaoNoEfeito ? A.clonar(ac.condicoes) : []);
        if (ac.zona.ativo && p.celulas.length) {
          const z = ac.zona;
          E.criarZona(tx, { nome: z.nome || ac.nome || "Zona", cor: z.cor, terreno: z.terreno, marco: z.marco, rodadas: z.rodadas, dono: u.id,
            celulas: A.clonar(p.celulas), gatilhos: z.quando ? [{ quando: z.quando, carga: A.clonar(z.carga) }] : [] });
        }
      });
      zerados.forEach((id) => App.avisarNpcZerou(id));
      resultado = { texto: `${ac.nome || "Ação"} aplicada.`, zerados: zerados.map((id) => (tok(id) || {}).nome).filter(Boolean) };
      proposta = null; alvos = []; ponto = null; mirando = false;
      render();
    }

    // ---------- render e eventos ----------
    function setCampo(obj, caminho, v) {
      const partes = caminho.split(".");
      let o = obj;
      while (partes.length > 1) o = o[partes.shift()];
      o[partes[0]] = v;
    }

    function render() {
      sec = sec || document.getElementById("sec-acao");
      if (!sec) return;
      usuarioPadrao();
      if (!usuario()) { sec.innerHTML = `<h2>Ação</h2><p class="mesa-vazio">Coloque um token no mapa para montar uma ação.</p>`; mapa.definirMira(null); return; }
      if (!proposta && A.ehArea(acao)) recalcularArea();
      const abertos = new Set([...sec.querySelectorAll("details[data-chave][open]")].map((d) => d.dataset.chave));
      sec.innerHTML = `<h2>Ação</h2>
        ${resultado ? `<div class="mesa-aviso">${esc(resultado.texto)} ${resultado.zerados.length ? `${esc(resultado.zerados.join(", "))} chegou a 0 de Vida: decida o abate na aba Token.` : ""} <button class="link" data-cmd="ok">ok</button></div>` : ""}
        ${proposta ? htmlProposta() : htmlForm()}`;
      sec.querySelectorAll("details[data-chave]").forEach((d) => { if (abertos.has(d.dataset.chave)) d.open = true; });
      ligar();
      atualizarMira();
    }

    function ligar() {
      const u = usuario();
      const sel = sec.querySelector("#acao-usuario");
      if (sel) sel.addEventListener("change", () => definirUsuario(sel.value));

      sec.querySelectorAll("[data-a]").forEach((el) => {
        const tipoEv = el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(tipoEv, () => {
          const campo = el.dataset.a;
          let v = el.type === "checkbox" ? el.checked : el.value;
          if ("num" in el.dataset) v = n(v);
          setCampo(acao, campo, v);
          if (campo === "area.forma" || campo === "alcance") { ponto = null; alvos = []; }
          if (campo.startsWith("area") || campo === "incluiUsuario" || campo === "alcance") {
            recalcularArea();
            const box = sec.querySelector("#acao-alvos");
            if (box) box.innerHTML = htmlAlvos(alvosAtuais());
            ligarAlvos();
            atualizarMira();
          }
          if (tipoEv === "change") render();
        });
      });
      ligarAlvos();

      sec.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => {
        acao = b.dataset.preset ? A.preset(b.dataset.preset) : A.acaoVazia();
        ponto = null; alvos = [];
        render();
      }));

      sec.querySelectorAll("[data-cmd]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.cmd;
        if (q === "mira") { if (mirando) pararMira(); else iniciarMira(); }
        if (q === "propor") montarProposta();
        if (q === "ok") { resultado = null; render(); }
        if (q === "cond-add") {
          let nome = sec.querySelector("#acao-cond").value;
          if (nome === "__outra") nome = (prompt("Nome da condição:") || "").trim();
          if (nome) { acao.condicoes.push({ nome, acumulos: Math.max(1, n(sec.querySelector("#acao-cond-n").value)) }); render(); }
        }
        if (q === "cond-del") { acao.condicoes.splice(+b.dataset.i, 1); render(); }
        if (q === "salvar") {
          const nome = (acao.nome || "").trim() || (prompt("Nome da jogada:") || "").trim();
          if (!nome) return;
          acao.nome = nome;
          const lista = ((u.jogadas || []).filter((j) => j.nome !== nome)).concat([A.clonar(acao)]);
          store.editar("tokens", u.id, { jogadas: lista }, `Salvar jogada ${nome}`);
        }
        if (q === "carregar") { const j = (u.jogadas || [])[+sec.querySelector("#acao-salvas").value]; if (j) { acao = A.normalizar(j); ponto = null; alvos = []; render(); } }
        if (q === "excluir") {
          const i = +sec.querySelector("#acao-salvas").value, j = (u.jogadas || [])[i];
          if (j && confirm(`Excluir a jogada "${j.nome}"?`)) store.editar("tokens", u.id, { jogadas: u.jogadas.filter((_, k) => k !== i) }, "Excluir jogada");
        }
      }));

      // proposta
      if (!proposta) return;
      const p = proposta;
      sec.querySelectorAll("[data-pr]").forEach((b) => b.addEventListener("click", () => {
        const q = b.dataset.pr, f = C.ficha(usuario());
        if (q === "magia" && f) p.magia = A.testeMagia(f, p.acao.attrMagia);
        if (q === "dano") p.dano = A.rolarDano(p.acao.dano.dados, p.acao.dano.bonus, p.acao.criticoForcado);
        if (q === "cura") p.cura = D.rolar(A.expressao(p.acao.cura.dados, p.acao.cura.bonus));
        if (q === "voltar") { proposta = null; }
        if (q === "aplicar") { aplicar(); return; }
        render();
      }));
      sec.querySelectorAll("[data-p]").forEach((el) => {
        const a = p.alvos[+el.dataset.i], q = el.dataset.p;
        if (el.tagName === "BUTTON") {
          el.addEventListener("click", () => {
            if (q === "resist") a.resist = rolarResist(a.id);
            if (q === "acerto") a.acerto = rolarAcerto();
            render();
          });
          return;
        }
        el.addEventListener("change", () => {
          const v = el.type === "checkbox" ? el.checked : el.value;
          if (q === "cond") a.conds[+el.dataset.k] = v;
          else if (q === "reducao") a.reducao = n(v);
          else a[q] = v;
          if (q === "defesa" && v === "esquivar" && !A.ehArea(p.acao) && !a.acerto) a.acerto = rolarAcerto();
          render();
        });
      });
    }

    function ligarAlvos() {
      sec.querySelectorAll("[data-cmd='alvo-del']").forEach((b) => b.addEventListener("click", () => {
        alvos = alvos.filter((x) => x !== b.dataset.id);
        render();
      }));
    }

    // Usado pela pendência de efeito atrasado: monta a ação guardada, já com os alvos.
    function carregar(id, ac, ids) {
      if (id && tok(id)) usuarioId = id;
      acao = A.normalizar(ac);
      if (A.ehArea(acao)) { acao.area.forma = "alvos"; acao.zona.ativo = false; } // os alvos já foram decididos
      if (acao.area.forma === "alvo" && (ids || []).length > 1) acao.area.forma = "alvos";
      alvos = (ids || []).filter((x) => tok(x));
      ponto = null; proposta = null; mirando = false; resultado = null;
      render();
    }

    return {
      render, definirUsuario, pararMira, carregar,
      get mirando() { return mirando; },
      get ocupado() { return mirando || !!proposta; },
    };
  };
})();
