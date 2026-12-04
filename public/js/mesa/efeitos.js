/* Mesa do Mestre — efeitos persistentes (sem DOM).
   Efeitos ativos (duração, sustentado, atrasado, gatilho), zonas com gatilhos, Fila de Cooldown e os marcos do tempo
   (início/fim do Turno, fim/início da Rodada, fim do combate, fim da cena, Descanso).
   Nada aqui trava o jogo: o que precisa de decisão vira uma PENDÊNCIA (lembrete com botões) em combate.pendencias.
   Tudo recebe o `tx` de store.lote(...). Exposto como window.MesaEfeitos. */
(function () {
  "use strict";

  const R = window.MesaRegras, D = window.MesaDados, G = window.MesaGeo;
  const C = () => window.MesaCombate;
  const n = (v) => Number(v) || 0;
  const novoId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const MARCOS = [
    { id: "rodadas", nome: "N Rodadas" },
    { id: "fimTurnoDono", nome: "Fim do Turno de quem criou" },
    { id: "inicioTurnoDono", nome: "Início do próximo Turno de quem criou" },
    { id: "fimRodada", nome: "Fim da Rodada" },
    { id: "fimCombate", nome: "Fim do combate" },
    { id: "fimCena", nome: "Fim da cena" },
    { id: "descanso", nome: "Próximo Descanso" },
    { id: "manual", nome: "Até encerrar" },
  ];
  const QUANDO = [
    { id: "inicioTurno", nome: "Início do Turno do alvo" },
    { id: "fimTurno", nome: "Fim do Turno do alvo" },
    { id: "inicioRodada", nome: "Início da Rodada" },
  ];
  const ZONA_QUANDO = [
    { id: "entrar", nome: "Ao entrar" },
    { id: "inicioTurno", nome: "Início do Turno dentro" },
    { id: "fimTurno", nome: "Fim do Turno dentro" },
    { id: "inicioRodada", nome: "Início da Rodada (quem estiver dentro)" },
  ];
  const MODS = [
    { id: "esquiva", nome: "Esquiva" }, { id: "bloqueio", nome: "Bloqueio" }, { id: "bloqueioPerene", nome: "Bloqueio Perene" },
    { id: "deslocamento", nome: "Deslocamento" }, { id: "reacoes", nome: "Reações" }, { id: "acoes", nome: "Ações" }, { id: "exaustaoMax", nome: "Exaustão máx." },
  ];
  const nomeMod = (id) => (MODS.find((m) => m.id === id) || { nome: id }).nome;
  const nomeMarco = (id) => (MARCOS.find((m) => m.id === id) || { nome: id }).nome;

  const nomeTok = (tx, id) => ((id && tx.ler("tokens", id)) || {}).nome || "cena";

  // Restante legível de um efeito/zona.
  function restante(e) {
    if (e.marco === "rodadas") return `${e.rodadas} Rodada${e.rodadas === 1 ? "" : "s"}`;
    return nomeMarco(e.marco || "manual");
  }

  // ---------- carga: o efeito simples de um gatilho ----------
  // {dano: "1d6", tipo, porAcumulo, cura, condicao, acumulos, exaustao, texto}
  function descreverCarga(c) {
    if (!c) return "";
    const p = [];
    if (c.dano) p.push(`${c.dano}${c.porAcumulo ? " por acúmulo" : ""} de dano${c.tipo ? " " + c.tipo : ""}`);
    if (c.cura) p.push(`cura ${c.cura}`);
    if (c.condicao) p.push(`${c.condicao}${n(c.acumulos) > 1 ? " ×" + c.acumulos : ""}`);
    if (n(c.exaustao)) p.push(`Exaustão ${n(c.exaustao) > 0 ? "+" : ""}${n(c.exaustao)}${c.porAcumulo ? " por acúmulo" : ""}`);
    if (c.texto) p.push(c.texto);
    return p.join(" · ");
  }
  const cargaVazia = (c) => !c || !(c.dano || c.cura || c.condicao || n(c.exaustao));

  // Aplica a carga num token. Dano de gatilho não tem defesa; o Perene vale (menos no Verdadeiro).
  function aplicarCarga(tx, id, carga, acumulos, origem) {
    const t = tx.ler("tokens", id);
    if (!t || cargaVazia(carga)) return {};
    const k = carga.porAcumulo ? Math.max(1, n(acumulos) || 1) : 1;
    let avisos = {};
    if (carga.dano) {
      const r = D.rolar(Array(k).fill(carga.dano).join("+"));
      const f = C().ficha(t);
      const per = f && carga.tipo !== "Verdadeiro" ? C().derivados(f).bloqueioPerene : 0;
      const v = Math.max(0, r.total - per);
      tx.log(`${origem}: ${t.nome} — ${r.texto}${per ? ` − ${per} Perene` : ""} = ${v}`, { tipo: "rolagem" });
      avisos = C().dano(tx, id, v, { tipo: carga.tipo || "" }) || {};
    }
    if (carga.cura) { const r = D.rolar(carga.cura); C().cura(tx, id, r.total); }
    if (carga.condicao) C().condicao(tx, id, carga.condicao, Math.max(1, n(carga.acumulos) || 1));
    if (n(carga.exaustao)) C().exaustao(tx, id, n(carga.exaustao) * k);
    return avisos;
  }

  // ---------- pendências ----------
  function pendencia(tx, p) {
    p = Object.assign({ id: novoId("p") }, p);
    tx.editar("combate", null, (c) => ({ pendencias: (c.pendencias || []).concat([p]) }));
    return p.id;
  }
  function tirarPendencia(tx, pid) {
    tx.editar("combate", null, (c) => ({ pendencias: (c.pendencias || []).filter((p) => p.id !== pid) }));
  }
  function limparPendencias(tx) { tx.editar("combate", null, { pendencias: [] }); }

  // ---------- efeitos ativos ----------
  // Condições presas ao efeito (somem quando ele termina): ef.condicao (uma) ou ef.condicoes (várias).
  const condsDe = (ef) => [].concat(ef.condicao || [], ef.condicoes || []).filter((c) => c && c.nome);
  // ef: {nome, dono, alvo, mods:{}, condicao:{nome,acumulos}, marco, rodadas, sustentado, gatilho:{quando, carga}, atrasado:{acao, alvos}, texto}
  function criarEfeito(tx, ef) {
    const c = tx.ler("combate");
    ef = Object.assign({ mods: {}, condicao: null, marco: "manual", rodadas: 1, sustentado: 0, gatilho: null, atrasado: null, texto: "" }, ef, { rodada: c.ativo ? c.rodada : 0 });
    const id = tx.adicionar("efeitos", ef);
    const mods = Object.entries(ef.mods || {}).filter(([, v]) => n(v));
    if (ef.alvo && mods.length) C().mexer(tx, ef.alvo, (f) => { for (const [k, v] of mods) f.mods[k] = n(f.mods[k]) + n(v); });
    if (ef.alvo) for (const cd of condsDe(ef)) C().condicao(tx, ef.alvo, cd.nome, Math.max(1, n(cd.acumulos) || 1));
    const det = [mods.map(([k, v]) => `${nomeMod(k)} ${n(v) > 0 ? "+" : ""}${n(v)}`).concat(condsDe(ef).map((c) => c.nome)).join(", "), ef.sustentado ? `sustentado (${ef.sustentado}/Turno)` : "", ef.atrasado ? "atrasado" : "", ef.gatilho ? `${(QUANDO.find((q) => q.id === ef.gatilho.quando) || {}).nome}: ${descreverCarga(ef.gatilho.carga)}` : ""].filter(Boolean).join(" · ");
    tx.log(`✦ ${ef.nome || "Efeito"} em ${nomeTok(tx, ef.alvo)}${det ? " — " + det : ""} · até: ${restante(ef)}`, { tipo: "efeito" });
    return id;
  }

  function encerrarEfeito(tx, id, motivo) {
    const ef = tx.ler("efeitos", id);
    if (!ef) return;
    const mods = Object.entries(ef.mods || {}).filter(([, v]) => n(v));
    if (ef.alvo && tx.ler("tokens", ef.alvo)) {
      if (mods.length) C().mexer(tx, ef.alvo, (f) => { for (const [k, v] of mods) f.mods[k] = n(f.mods[k]) - n(v); });
      for (const cd of condsDe(ef)) C().condicao(tx, ef.alvo, cd.nome, -Math.max(1, n(cd.acumulos) || 1));
    }
    tx.remover("efeitos", id);
    tx.log(`✦ ${ef.nome || "Efeito"} terminou em ${nomeTok(tx, ef.alvo)}${motivo ? " (" + motivo + ")" : ""}`, { tipo: "efeito" });
  }

  // Marco atingido: atrasado dispara (vira pendência), os outros terminam.
  function vencer(tx, ef, motivo) {
    if (ef.atrasado) {
      pendencia(tx, { tipo: "atrasado", texto: `${ef.nome || "Efeito atrasado"} dispara agora${ef.texto ? ": " + ef.texto : ""}`, efeitoId: null, dono: ef.dono, acao: ef.atrasado.acao || null, alvos: ef.atrasado.alvos || [] });
      tx.remover("efeitos", ef.id);
      tx.log(`⏱ ${ef.nome || "Efeito atrasado"} disparou`, { tipo: "efeito" });
      return;
    }
    encerrarEfeito(tx, ef.id, motivo);
  }

  // ---------- zonas ----------
  // z: {nome, celulas:[{x,y}], cor, dono, terreno: normal|dificil|bloqueia, marco, rodadas, gatilhos:[{quando, carga}]}
  function criarZona(tx, z) {
    const c = tx.ler("combate");
    z = Object.assign({ nome: "Zona", cor: "#6b3fa0", terreno: "normal", marco: "manual", rodadas: 1, gatilhos: [] }, z, { rodada: c.ativo ? c.rodada : 0 });
    const id = tx.adicionar("zonas", z);
    tx.log(`▦ Zona ${z.nome} criada (${z.celulas.length} m²) · até: ${restante(z)}`, { tipo: "efeito" });
    return id;
  }
  function encerrarZona(tx, id, motivo) {
    const z = tx.ler("zonas", id);
    if (!z) return;
    tx.remover("zonas", id);
    tx.log(`▦ Zona ${z.nome} sumiu${motivo ? " (" + motivo + ")" : ""}`, { tipo: "efeito" });
  }
  const celulasTok = (t) => G.celulasRet({ x: t.x, y: t.y, w: t.tamanho || 1, h: t.tamanho || 1 });
  function tokenNaZona(z, t) {
    const set = new Set((z.celulas || []).map(G.chave));
    return celulasTok(t).some((c) => set.has(G.chave(c)));
  }

  // ---------- Fila de Cooldown ----------
  // ficha.cooldowns: [{nome, rodadas, tipo: rodadas|cena|descanso, pausado}]
  function entrarCooldown(tx, id, nome, tipo, rodadas) {
    C().mexer(tx, id, (f, t) => {
      f.cooldowns = (f.cooldowns || []).filter((x) => x.nome !== nome);
      f.cooldowns.push({ nome, tipo, rodadas: tipo === "rodadas" ? Math.max(1, n(rodadas)) : 0, pausado: false });
      tx.log(`⌛ ${nome} entrou na Fila de Cooldown de ${t.nome} (${tipo === "rodadas" ? rodadas + " Rodada" + (n(rodadas) > 1 ? "s" : "") : tipo === "cena" ? "até o fim da cena" : "até o Descanso"})`, { tipo: "efeito" });
    });
  }
  function andarCooldowns(tx) {
    for (const t of tx.listar("tokens")) {
      const f = C().ficha(t);
      if (!f || !(f.cooldowns || []).some((x) => x.tipo === "rodadas" && !x.pausado)) continue;
      C().mexer(tx, t.id, (ff) => {
        const sairam = [];
        ff.cooldowns = ff.cooldowns.map((x) => (x.tipo === "rodadas" && !x.pausado ? Object.assign({}, x, { rodadas: x.rodadas - 1 }) : x))
          .filter((x) => { if (x.tipo === "rodadas" && x.rodadas <= 0) { sairam.push(x.nome); return false; } return true; });
        if (sairam.length) tx.log(`⌛ ${t.nome}: ${sairam.join(", ")} saiu da Fila de Cooldown`, { tipo: "efeito" });
      });
    }
  }
  function limparCooldowns(tx, tipos) {
    for (const t of tx.listar("tokens")) {
      const f = C().ficha(t);
      if (!f || !(f.cooldowns || []).some((x) => tipos.includes(x.tipo))) continue;
      C().mexer(tx, t.id, (ff) => { ff.cooldowns = ff.cooldowns.filter((x) => !tipos.includes(x.tipo)); });
    }
  }
  const emCooldown = (f, nome) => !!(f && nome && (f.cooldowns || []).find((x) => x.nome === nome));

  // ---------- marcos ----------
  function gatilhosDeCondicao(tx, t, quando) {
    const f = C().ficha(t);
    if (!f) return;
    for (const c of f.condicoes) {
      const g = (R.PERFIL_CONDICAO[c.nome] || {}).gatilho;
      if (!g || g.quando !== quando) continue;
      pendencia(tx, { tipo: "carga", alvo: t.id, origem: c.nome, acumulos: c.acumulos, carga: g.carga,
        texto: `${t.nome} · ${c.nome}${c.acumulos > 1 ? " ×" + c.acumulos : ""}: ${descreverCarga(g.carga)}` });
    }
  }
  function gatilhosDeZona(tx, t, quando) {
    for (const z of tx.listar("zonas")) {
      if (!tokenNaZona(z, t)) continue;
      for (const g of z.gatilhos || []) {
        if (g.quando !== quando) continue;
        pendencia(tx, { tipo: "carga", alvo: t.id, origem: z.nome, carga: g.carga, texto: `${t.nome} · zona ${z.nome}: ${descreverCarga(g.carga)}` });
      }
    }
  }

  // ev: inicioTurno | fimTurno (com id) · inicioRodada | fimRodada | fimCombate | fimCena | descanso
  function marco(tx, ev, id) {
    const efeitos = tx.listar("efeitos"), zonas = tx.listar("zonas");
    const t = id && tx.ler("tokens", id);
    if (ev === "inicioTurno" && t) {
      for (const e of efeitos) {
        if (e.marco === "inicioTurnoDono" && e.dono === id) { vencer(tx, e, "início do Turno"); continue; }
        if (n(e.sustentado) && e.dono === id) pendencia(tx, { tipo: "sustentado", efeitoId: e.id, dono: id, custo: n(e.sustentado), texto: `${t.nome}: pagar ${e.sustentado} de Exaustão para manter ${e.nome}?` });
        if (e.gatilho && e.gatilho.quando === "inicioTurno" && e.alvo === id) pendencia(tx, { tipo: "carga", alvo: id, origem: e.nome, carga: e.gatilho.carga, texto: `${t.nome} · ${e.nome}: ${descreverCarga(e.gatilho.carga)}` });
      }
      gatilhosDeCondicao(tx, t, "inicioTurno");
      gatilhosDeZona(tx, t, "inicioTurno");
    }
    if (ev === "fimTurno" && t) {
      for (const e of efeitos) {
        if (e.marco === "fimTurnoDono" && e.dono === id) { vencer(tx, e, "fim do Turno"); continue; }
        if (e.gatilho && e.gatilho.quando === "fimTurno" && e.alvo === id) pendencia(tx, { tipo: "carga", alvo: id, origem: e.nome, carga: e.gatilho.carga, texto: `${t.nome} · ${e.nome}: ${descreverCarga(e.gatilho.carga)}` });
      }
      gatilhosDeCondicao(tx, t, "fimTurno");
      gatilhosDeZona(tx, t, "fimTurno");
    }
    if (ev === "fimRodada") {
      andarCooldowns(tx);
      for (const e of efeitos) {
        if (e.marco === "fimRodada") vencer(tx, e, "fim da Rodada");
        else if (e.marco === "rodadas") {
          if (e.rodadas <= 1) vencer(tx, e, "acabaram as Rodadas");
          else tx.editar("efeitos", e.id, { rodadas: e.rodadas - 1 });
        }
      }
      for (const z of zonas) {
        if (z.marco === "fimRodada") encerrarZona(tx, z.id, "fim da Rodada");
        else if (z.marco === "rodadas") { if (z.rodadas <= 1) encerrarZona(tx, z.id, "acabaram as Rodadas"); else tx.editar("zonas", z.id, { rodadas: z.rodadas - 1 }); }
      }
    }
    if (ev === "inicioRodada") {
      for (const e of efeitos) if (e.gatilho && e.gatilho.quando === "inicioRodada") {
        const alvoT = e.alvo && tx.ler("tokens", e.alvo);
        pendencia(tx, alvoT ? { tipo: "carga", alvo: e.alvo, origem: e.nome, carga: e.gatilho.carga, texto: `${alvoT.nome} · ${e.nome}: ${descreverCarga(e.gatilho.carga)}` }
          : { tipo: "lembrete", texto: `${e.nome} (início da Rodada): ${descreverCarga(e.gatilho.carga)}` });
      }
      for (const tk of tx.listar("tokens")) gatilhosDeZona(tx, tk, "inicioRodada");
    }
    if (ev === "fimCombate" || ev === "fimCena" || ev === "descanso") {
      // Fim do combate leva junto o que conta em Turnos/Rodadas; fim da cena leva também o "até o fim do combate";
      // o Descanso leva tudo menos o "até encerrar".
      const DE_COMBATE = ["fimTurnoDono", "inicioTurnoDono", "fimRodada", "rodadas", "fimCombate"];
      const vale = (m) => (ev === "fimCombate" ? DE_COMBATE.includes(m) : ev === "fimCena" ? DE_COMBATE.includes(m) || m === "fimCena" : m !== "manual");
      const motivo = ev === "descanso" ? "Descanso" : ev === "fimCena" ? "fim da cena" : "fim do combate";
      for (const e of efeitos) if (vale(e.marco)) encerrarEfeito(tx, e.id, motivo);
      for (const z of zonas) if (vale(z.marco)) encerrarZona(tx, z.id, motivo);
      if (ev === "fimCena") limparCooldowns(tx, ["cena"]);
      if (ev === "descanso") limparCooldowns(tx, ["descanso", "cena", "rodadas"]);
    }
  }

  // Depois de cada lote: quem entrou numa zona com gatilho "ao entrar" (só em combate).
  function posLote(tx, trabalhos) {
    const c = tx.ler("combate");
    if (!c || !c.ativo) return;
    const zonas = tx.listar("zonas").filter((z) => (z.gatilhos || []).some((g) => g.quando === "entrar"));
    if (!zonas.length) return;
    for (const w of trabalhos) {
      if (w.col !== "tokens" || !w.antes || !w.depois) continue;
      if (w.antes.x === w.depois.x && w.antes.y === w.depois.y) continue;
      for (const z of zonas) {
        if (tokenNaZona(z, w.antes) || !tokenNaZona(z, w.depois)) continue;
        for (const g of z.gatilhos) if (g.quando === "entrar") pendencia(tx, { tipo: "carga", alvo: w.id, origem: z.nome, carga: g.carga, texto: `${w.depois.nome} entrou na zona ${z.nome}: ${descreverCarga(g.carga)}` });
      }
    }
  }

  window.MesaEfeitos = {
    condsDe, MARCOS, QUANDO, ZONA_QUANDO, MODS, nomeMod, nomeMarco, restante, descreverCarga, cargaVazia, aplicarCarga,
    pendencia, tirarPendencia, limparPendencias, criarEfeito, encerrarEfeito, criarZona, encerrarZona, tokenNaZona,
    entrarCooldown, andarCooldowns, limparCooldowns, emCooldown, marco, posLote,
  };
})();
