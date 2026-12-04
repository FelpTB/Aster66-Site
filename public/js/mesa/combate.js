/* Mesa do Mestre — núcleo de combate (sem DOM).
   Ficha de combate do token, derivados, iniciativa, Turnos/Rodadas, Vida, Exaustão, condições e contadores.
   Todas as operações recebem um `tx` de store.lote(...) — ou seja, nada aqui grava direto.
   Exposto como window.MesaCombate. */
(function () {
  "use strict";

  const R = window.MesaRegras;
  const clonar = (v) => JSON.parse(JSON.stringify(v));
  const n = (v) => Number(v) || 0;

  // ---------- ficha ----------
  function fichaPadrao(tipo) {
    const npc = tipo === "inimigo" || tipo === "npc";
    return {
      atrib: { corpo: 0, destreza: 0, mente: 0, conhecimento: 0, alma: 0, foco: 0 },
      vidaMax: npc ? 8 : 12, vida: npc ? 8 : 12, vidaTemp: 0,
      exaustao: 0, ruptura: 0, cicatrizes: 0,
      acoes: R.ACOES_BASE, reacoes: R.reacoes(0),
      mods: { acoes: 0, reacoes: 0, esquiva: 0, bloqueio: 0, bloqueioPerene: 0, deslocamento: 0, exaustaoMax: 0 },
      condicoes: [], contadores: [], abatido: false, movLivre: 0, cooldowns: [],
    };
  }

  // Completa fichas antigas/incompletas.
  function ficha(t) {
    if (!t || !t.ficha) return null;
    const base = fichaPadrao(t.tipo), f = t.ficha;
    return Object.assign(base, f, { atrib: Object.assign(base.atrib, f.atrib), mods: Object.assign(base.mods, f.mods) });
  }

  // Valores calculados (nunca editados direto): base + modificadores.
  function derivados(f) {
    const a = f.atrib, m = f.mods;
    return {
      vidaMax: n(f.vidaMax) + n(f.vidaTemp),
      exaustaoMax: R.exaustaoMaxima(a.alma) + n(m.exaustaoMax),
      acoes: R.ACOES_BASE + n(m.acoes),
      reacoes: R.reacoes(a.destreza) + n(m.reacoes),
      esquiva: R.esquiva(a.destreza) + n(m.esquiva),
      bloqueio: n(m.bloqueio),
      bloqueioPerene: n(m.bloqueioPerene),
      deslocamento: R.DESLOCAMENTO_BASE + n(m.deslocamento),
    };
  }

  const temCondicao = (f, nome) => f.condicoes.some((c) => c.nome === nome);
  const morrendo = (f) => temCondicao(f, "Morrendo");
  const impedimentos = (f, oque) => f.condicoes.filter((c) => ((R.PERFIL_CONDICAO[c.nome] || {}).impede || []).includes(oque)).map((c) => c.nome);
  const impede = (f, oque) => impedimentos(f, oque).length > 0;

  // Edita a ficha de um token dentro da transação. fn(f) muta a cópia.
  function mexer(tx, id, fn) {
    const t = tx.ler("tokens", id);
    if (!t) return null;
    const f = ficha(t) || fichaPadrao(t.tipo);
    const ret = fn(f, t);
    tx.editar("tokens", id, { ficha: f });
    return ret;
  }

  const nome = (tx, id) => (tx.ler("tokens", id) || {}).nome || "?";
  const Ef = () => window.MesaEfeitos;

  // ---------- recursos ----------
  function resetarRecursos(tx, id) {
    mexer(tx, id, (f) => { const d = derivados(f); f.acoes = d.acoes; f.reacoes = d.reacoes; });
  }

  function gastar(tx, id, recurso, qtd) {
    return mexer(tx, id, (f) => {
      f[recurso] = Math.max(0, n(f[recurso]) - qtd);
      return f[recurso];
    });
  }

  // ---------- vida ----------
  // Dano direto na Vida (a ordem completa de Bloqueio/resistências entra na Fase 4).
  // Retorna avisos para a interface: { npcZerou } quando um NPC chega a 0 (o mestre decide se abate).
  function dano(tx, id, valor, op) {
    op = op || {};
    valor = Math.max(0, Math.round(n(valor)));
    const avisos = {};
    const tk = tx.ler("tokens", id);
    if (tk && tk.invocacao && tk.invocacao.someAoDano && valor > 0) {
      mexer(tx, id, (f) => { f.abatido = true; });
      tx.log(`${tk.nome} se desfez ao receber dano`, { tipo: "alerta" });
      return avisos;
    }
    mexer(tx, id, (f, t) => {
      if (morrendo(f)) { // em Morrendo, dano vira Cicatriz
        const c = op.critico ? 2 : 1;
        f.cicatrizes += c;
        tx.log(`${t.nome}: dano em Morrendo → +${c} Cicatriz (total ${f.cicatrizes})`, { tipo: "dano" });
        return;
      }
      const antes = f.vida;
      f.vida = Math.max(0, f.vida - valor);
      tx.log(`${t.nome} sofreu ${valor} de dano${op.tipo ? " " + op.tipo : ""}${op.critico ? " (crítico)" : ""} · Vida ${antes} → ${f.vida}`, { tipo: "dano" });
      if (f.vida === 0 && antes > 0) {
        if (t.tipo === "jogador") {
          f.condicoes.push({ nome: "Morrendo", acumulos: 1 });
          f.cicatrizes += 1;
          tx.log(`${t.nome} está Morrendo (+1 Cicatriz)`, { tipo: "alerta" });
        } else {
          avisos.npcZerou = true;
        }
      }
    });
    return avisos;
  }

  function cura(tx, id, valor) {
    valor = Math.max(0, Math.round(n(valor)));
    mexer(tx, id, (f, t) => {
      const max = derivados(f).vidaMax, antes = f.vida;
      f.vida = Math.min(max, f.vida + valor);
      if (f.abatido && f.vida > 0) f.abatido = false;
      tx.log(`${t.nome} recuperou ${f.vida - antes} de Vida · ${antes} → ${f.vida}`, { tipo: "cura" });
    });
  }

  // Vida temporária: soma na atual E na máxima enquanto durar (decisão 21/11).
  function vidaTemporaria(tx, id, valor) {
    valor = Math.max(0, Math.round(n(valor)));
    mexer(tx, id, (f, t) => {
      f.vidaTemp += valor; f.vida += valor;
      tx.log(`${t.nome} ganhou ${valor} de Vida temporária`, { tipo: "cura" });
    });
  }
  function encerrarVidaTemporaria(tx, id) {
    mexer(tx, id, (f, t) => {
      if (!f.vidaTemp) return;
      f.vidaTemp = 0;
      f.vida = Math.min(f.vida, n(f.vidaMax));
      tx.log(`${t.nome}: Vida temporária acabou · Vida ${f.vida}/${f.vidaMax}`);
    });
  }

  function abater(tx, id, sim) {
    mexer(tx, id, (f, t) => { f.abatido = sim !== false; tx.log(f.abatido ? `${t.nome} foi abatido` : `${t.nome} voltou ao combate`, { tipo: "alerta" }); });
  }

  // ---------- Exaustão ----------
  // Soma (ou reduz) Exaustão. O que passar do máximo vira dados de Ruptura pendentes.
  function exaustao(tx, id, delta) {
    delta = Math.round(n(delta));
    const tk = tx.ler("tokens", id);
    if (tk && tk.invocacao && tk.invocacao.exaustaoNoDono && tk.dono && tx.ler("tokens", tk.dono) && tk.dono !== id) {
      tx.log(`${tk.nome}: a Exaustão vai para ${nome(tx, tk.dono)}`);
      return exaustao(tx, tk.dono, delta);
    }
    return mexer(tx, id, (f, t) => {
      const max = derivados(f).exaustaoMax, antes = f.exaustao;
      let novo = f.exaustao + delta, excesso = 0;
      if (novo > max) { excesso = novo - max; novo = max; }
      f.exaustao = Math.max(0, novo);
      f.ruptura += excesso;
      tx.log(`${t.nome}: Exaustão ${antes} → ${f.exaustao}/${max}` + (excesso ? ` · ${excesso} dado${excesso > 1 ? "s" : ""} de Ruptura` : ""), { tipo: excesso ? "alerta" : "exaustao" });
      return excesso;
    });
  }

  // ---------- condições ----------
  function condicao(tx, id, nomeCond, delta) {
    mexer(tx, id, (f, t) => {
      const info = R.condicao(nomeCond);
      const c = f.condicoes.find((x) => x.nome === nomeCond);
      const atual = c ? c.acumulos : 0;
      let novo = Math.max(0, atual + delta);
      if (info.maximo) novo = Math.min(info.maximo, novo);
      if (novo === atual) return;
      if (!novo) f.condicoes = f.condicoes.filter((x) => x.nome !== nomeCond);
      else if (c) c.acumulos = novo;
      else f.condicoes.push({ nome: nomeCond, acumulos: novo });
      const acum = novo > 1 ? ` ×${novo}` : "";
      const txt = !novo ? `${t.nome} perdeu ${nomeCond}` : novo > atual ? `${t.nome} recebeu ${nomeCond}${acum}` : `${t.nome}: ${nomeCond}${acum}`;
      tx.log(txt, { tipo: "condicao" });
    });
  }

  // ---------- turnos ----------
  // Ordem por Mente (maior primeiro). Empate: mantém a ordem atual da lista (o mestre ajusta depois).
  function ordenarPorMente(tx, ids) {
    return [...ids].sort((a, b) => {
      const fa = ficha(tx.ler("tokens", a)), fb = ficha(tx.ler("tokens", b));
      return (fb ? n(fb.atrib.mente) : -99) - (fa ? n(fa.atrib.mente) : -99);
    });
  }

  function iniciarCombate(tx, ids) {
    ids = ids.filter((id) => tx.ler("tokens", id));
    ids.forEach((id) => { if (!tx.ler("tokens", id).ficha) tx.editar("tokens", id, { ficha: fichaPadrao(tx.ler("tokens", id).tipo) }); resetarRecursos(tx, id); });
    const ordem = ordenarPorMente(tx, ids);
    tx.editar("combate", null, { ativo: true, rodada: 1, vez: 0, ordem });
    tx.log(`Combate iniciado · Rodada 1 · ordem: ${ordem.map((id) => nome(tx, id)).join(", ")}`, { tipo: "turno" });
    if (ordem.length) tx.log(`Turno de ${nome(tx, ordem[0])}`, { tipo: "turno" });
    if (Ef()) { Ef().limparPendencias(tx); Ef().marco(tx, "inicioRodada"); if (ordem.length) Ef().marco(tx, "inicioTurno", ordem[0]); }
  }

  function encerrarCombate(tx) {
    const c = tx.ler("combate");
    tx.log(`Combate encerrado após ${c.rodada} Rodada${c.rodada > 1 ? "s" : ""}`, { tipo: "turno" });
    if (Ef()) { Ef().marco(tx, "fimCombate"); Ef().limparPendencias(tx); }
    tx.editar("combate", null, { ativo: false, vez: 0 });
  }

  const podeAgir = (tx, id) => { const t = tx.ler("tokens", id); const f = ficha(t); return t && !(f && f.abatido); };

  // Fim do Turno do atual → próximo da ordem (pulando abatidos). Passar do último fecha a Rodada.
  function proximoTurno(tx) {
    const c = tx.ler("combate");
    if (!c.ativo || !c.ordem.length) return;
    const atual = c.ordem[c.vez];
    if (Ef()) Ef().limparPendencias(tx);
    if (atual) fimDoTurno(tx, atual);
    if (atual && Ef()) Ef().marco(tx, "fimTurno", atual);

    let vez = c.vez, rodada = c.rodada, voltas = 0;
    do {
      vez++;
      if (vez >= c.ordem.length) {
        vez = 0; rodada++;
        if (Ef()) Ef().marco(tx, "fimRodada");
        fimDaRodada(tx, c.ordem, rodada);
        tx.editar("combate", null, { rodada });
        if (Ef()) Ef().marco(tx, "inicioRodada");
      }
      voltas++;
    } while (!podeAgir(tx, c.ordem[vez]) && voltas <= c.ordem.length);
    tx.editar("combate", null, { vez, rodada });
    tx.log(`Turno de ${nome(tx, c.ordem[vez])}`, { tipo: "turno" });
    if (Ef()) Ef().marco(tx, "inicioTurno", c.ordem[vez]);
  }

  function fimDoTurno(tx, id) {
    mexer(tx, id, (f, t) => {
      if (morrendo(f) && f.vida > 0) { // Morrendo: sai ao terminar o Turno com Vida > 0
        f.condicoes = f.condicoes.filter((x) => x.nome !== "Morrendo");
        tx.log(`${t.nome} saiu de Morrendo (Vida ${f.vida})`, { tipo: "condicao" });
      }
    });
  }

  // Fim da Rodada: Ações e Reações voltam ao total. (Fila de Cooldown e durações entram na Fase 5.)
  function fimDaRodada(tx, ordem, novaRodada) {
    ordem.forEach((id) => resetarRecursos(tx, id));
    tx.log(`Rodada ${novaRodada} · Ações e Reações restauradas`, { tipo: "rodada", rodada: novaRodada });
  }

  // Lembretes do início do Turno (não travam nada; a interface só mostra).
  function lembretes(t) {
    const f = ficha(t);
    if (!f) return [];
    const out = [];
    if (f.abatido) out.push({ tipo: "alerta", texto: "Abatido." });
    if (f.ruptura) out.push({ tipo: "alerta", texto: `${f.ruptura} dado${f.ruptura > 1 ? "s" : ""} de Ruptura pendente${f.ruptura > 1 ? "s" : ""}.`, acao: "ruptura" });
    for (const c of f.condicoes) {
      const info = R.condicao(c.nome), perfil = R.PERFIL_CONDICAO[c.nome];
      out.push({ tipo: "condicao", texto: `${info.icone ? info.icone + " " : ""}${c.nome}${c.acumulos > 1 ? " ×" + c.acumulos : ""}: ${(perfil && perfil.nota) || info.descricao || "ver Sumário"}` });
    }
    if (f.movLivre) out.push({ tipo: "info", texto: `${f.movLivre} movimento${f.movLivre > 1 ? "s" : ""} livre${f.movLivre > 1 ? "s" : ""} guardado${f.movLivre > 1 ? "s" : ""}.` });
    if (f.vidaTemp) out.push({ tipo: "info", texto: `${f.vidaTemp} de Vida temporária ativa.` });
    return out;
  }

  window.MesaCombate = {
    fichaPadrao, ficha, derivados, morrendo, impede, impedimentos, temCondicao,
    mexer, resetarRecursos, gastar, dano, cura, vidaTemporaria, encerrarVidaTemporaria, abater,
    exaustao, condicao, iniciarCombate, encerrarCombate, proximoTurno, ordenarPorMente, lembretes, clonar,
  };
})();
