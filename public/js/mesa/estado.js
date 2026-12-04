/* Mesa do Mestre — estado da cena + registro de eventos (sem DOM).
   Toda mudança passa por aplicar(ops): cada op guarda o "antes" e o "depois" do item, o que dá
   desfazer/refazer de graça e, na Fase 7, vira o evento sincronizado com os jogadores.
   Para mudanças em vários itens de uma vez use lote(rotulo, tx => …): vira um único passo de desfazer.
   Exposto como window.MesaEstado. */
(function () {
  "use strict";

  const VERSAO = 2;
  const CHAVE_LOCAL = "aster66.mesa.cena.v1";
  const LIMITE_HISTORICO = 300;
  const LIMITE_REGISTRO = 250;
  const COLECOES = ["tokens", "objetos", "paredes", "registro", "efeitos", "zonas"];
  const SINGULARES = ["mapa", "combate"]; // objetos únicos da cena (op com id null)

  const clonar = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function cenaVazia() {
    return {
      versao: VERSAO,
      mapa: { nome: "Nova cena", largura: 30, altura: 20, fundo: null },
      combate: { ativo: false, rodada: 0, ordem: [], vez: 0, pendencias: [] },
      tokens: {},
      objetos: {},
      paredes: {},
      registro: {},
      efeitos: {},
      zonas: {},
    };
  }

  // Aceita JSON de versões anteriores/incompletas e devolve uma cena válida.
  function normalizar(c) {
    const base = cenaVazia();
    if (!c || typeof c !== "object") return base;
    base.mapa = Object.assign(base.mapa, c.mapa || {});
    base.mapa.largura = Math.max(5, Math.min(200, parseInt(base.mapa.largura, 10) || 30));
    base.mapa.altura = Math.max(5, Math.min(200, parseInt(base.mapa.altura, 10) || 20));
    base.combate = Object.assign(base.combate, c.combate || {});
    for (const col of COLECOES) {
      const src = c[col] || {};
      for (const [id, item] of Object.entries(src)) if (item && typeof item === "object") base[col][id] = Object.assign({}, item, { id });
    }
    base.combate.ordem = (base.combate.ordem || []).filter((id) => base.tokens[id]);
    return base;
  }

  function criar() {
    let cena = cenaVazia();
    let feitos = [];   // pilha de lotes aplicados (desfazer)
    let desfeitos = []; // pilha de lotes desfeitos (refazer)
    const ouvintes = new Set();
    let seq = 0;

    // Mudanças no formato da mesa online: {c: coleção, i: id, v: valor (null = remover)}.
    const mudsDe = (ops, lado) => ops.map((o) => ({ c: o.col, i: o.id == null ? null : o.id, v: clonar(o[lado]) }));
    const emitir = (ops, lado, rotulo, tipo) => { if (api.aoPublicar) try { api.aoPublicar(mudsDe(ops, lado), rotulo, tipo); } catch (e) { console.error(e); } };
    const avisar = (motivo) => ouvintes.forEach((fn) => { try { fn(motivo); } catch (e) { console.error(e); } });
    const novoId = (prefixo) => prefixo + Date.now().toString(36) + (seq++).toString(36).padStart(3, "0") + Math.random().toString(36).slice(2, 5);
    const ler = (col, id) => (SINGULARES.includes(col) ? cena[col] : cena[col][id]);

    function escrever(op, lado) {
      const valor = clonar(op[lado]);
      if (op.col === "_cena") { cena = valor; return; } // op especial de substituir()
      if (SINGULARES.includes(op.col)) { cena[op.col] = valor; return; }
      if (valor == null) delete cena[op.col][op.id];
      else cena[op.col][op.id] = valor;
    }

    // Entrada no registro visível (vai junto no mesmo passo de desfazer).
    function opRegistro(texto, extra) {
      const id = novoId("r");
      return { col: "registro", id, antes: null, depois: Object.assign({ id, t: Date.now(), rodada: cena.combate.ativo ? cena.combate.rodada : 0, texto }, extra || {}) };
      // (dentro de lote(), tx.log já manda a rodada do momento em extra.rodada)
    }
    function podarRegistro(ops) {
      const novos = ops.filter((o) => o.col === "registro" && !o.antes).length;
      const ids = Object.keys(cena.registro);
      const excesso = ids.length + novos - LIMITE_REGISTRO;
      if (excesso <= 0) return [];
      return ids.sort((a, b) => cena.registro[a].t - cena.registro[b].t).slice(0, excesso)
        .map((id) => ({ col: "registro", id, antes: clonar(cena.registro[id]), depois: null }));
    }

    // ops: [{col, id, antes, depois}]. antes=null → criação; depois=null → remoção.
    function aplicar(ops, rotulo) {
      ops = ops.filter((o) => !igual(o.antes, o.depois));
      if (!ops.length) return;
      const auto = api.autoRegistro && api.autoRegistro(rotulo, ops);
      if (auto && !ops.some((o) => o.col === "registro")) ops.push(opRegistro(auto));
      ops = podarRegistro(ops).concat(ops);
      ops.forEach((o) => escrever(o, "depois"));
      feitos.push({ rotulo: rotulo || "", ops, t: Date.now() });
      if (feitos.length > LIMITE_HISTORICO) feitos.shift();
      desfeitos = [];
      emitir(ops, "depois", rotulo, "aplicar");
      avisar("aplicar");
    }

    function desfazer() {
      const lote = feitos.pop();
      if (!lote) return null;
      [...lote.ops].reverse().forEach((o) => escrever(o, "antes"));
      desfeitos.push(lote);
      emitir([...lote.ops].reverse(), "antes", "Desfazer: " + lote.rotulo, "desfazer");
      avisar("desfazer");
      return lote.rotulo;
    }

    function refazer() {
      const lote = desfeitos.pop();
      if (!lote) return null;
      lote.ops.forEach((o) => escrever(o, "depois"));
      feitos.push(lote);
      emitir(lote.ops, "depois", "Refazer: " + lote.rotulo, "refazer");
      avisar("refazer");
      return lote.rotulo;
    }

    // Transação: várias mudanças (inclusive no mesmo item) viram um passo só.
    // fn(tx) com tx.ler, tx.editar, tx.adicionar, tx.remover, tx.log. Retorna o valor de fn.
    function lote(rotulo, fn) {
      const trabalho = new Map(); // chave → {col, id, antes, depois}
      const chave = (col, id) => col + "\u0000" + (id == null ? "" : id);
      const pegar = (col, id) => {
        const k = chave(col, id);
        if (!trabalho.has(k)) { const atual = clonar(ler(col, id)); trabalho.set(k, { col, id: id == null ? null : id, antes: atual, depois: clonar(atual) }); }
        return trabalho.get(k);
      };
      const logs = [];
      const tx = {
        ler: (col, id) => { const k = chave(col, id); return trabalho.has(k) ? trabalho.get(k).depois : ler(col, id); },
        // Itens atuais de uma coleção, já com as mudanças desta transação.
        listar(col) {
          const ids = new Set(Object.keys(cena[col] || {}));
          for (const w of trabalho.values()) if (w.col === col) ids.add(w.id);
          return [...ids].map((id) => tx.ler(col, id)).filter(Boolean);
        },
        editar(col, id, patch) {
          const w = pegar(col, id);
          if (w.depois == null) return;
          Object.assign(w.depois, typeof patch === "function" ? patch(clonar(w.depois)) : patch);
        },
        adicionar(col, item) {
          const id = item.id || novoId(col[0]);
          const w = pegar(col, id);
          w.depois = Object.assign(clonar(item), { id });
          return id;
        },
        remover(col, id) { pegar(col, id).depois = null; },
        log(texto, extra) {
          const c = tx.ler("combate");
          logs.push([texto, Object.assign({ rodada: c.ativo ? c.rodada : 0 }, extra)]);
        },
      };
      const ret = fn(tx);
      if (api.posLote) api.posLote(tx, [...trabalho.values()].map((w) => ({ col: w.col, id: w.id, antes: w.antes, depois: w.depois })));
      const ops = [...trabalho.values()];
      logs.forEach(([t, e]) => ops.push(opRegistro(t, e)));
      aplicar(ops, rotulo);
      return ret;
    }

    const api = {
      get cena() { return cena; },
      aplicar, desfazer, refazer, novoId, lote,
      autoRegistro: null, // (rotulo, ops) → texto | null; a interface decide o que entra no registro
      posLote: null,      // (tx, mudanças) → chamado no fim de cada lote, dentro dele (gatilhos "ao entrar" de zona)
      limparHistorico() { feitos = []; desfeitos = []; avisar("historico"); },
      podeDesfazer: () => feitos.length > 0,
      podeRefazer: () => desfeitos.length > 0,
      rotuloDesfazer: () => (feitos.length ? feitos[feitos.length - 1].rotulo : ""),
      rotuloRefazer: () => (desfeitos.length ? desfeitos[desfeitos.length - 1].rotulo : ""),
      aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },

      adicionar(col, item, rotulo) { return lote(rotulo || "Adicionar", (tx) => tx.adicionar(col, item)); },
      editar(col, id, patch, rotulo) { if (ler(col, id)) lote(rotulo || "Editar", (tx) => tx.editar(col, id, patch)); },
      // Várias edições num só passo de desfazer: [[col, id, patch], ...]
      editarVarios(lista, rotulo) { lote(rotulo || "Editar", (tx) => lista.forEach(([col, id, patch]) => { if (ler(col, id)) tx.editar(col, id, patch); })); },
      remover(lista, rotulo) { lote(rotulo || "Remover", (tx) => lista.forEach(([col, id]) => { if (ler(col, id)) tx.remover(col, id); })); },
      editarMapa(patch, rotulo) { lote(rotulo || "Editar mapa", (tx) => tx.editar("mapa", null, patch)); },
      registrar(texto, extra) { lote(texto, (tx) => tx.log(texto, extra)); },

      // Substitui a cena inteira (novo, importar). Pode ser desfeito como um único passo.
      substituir(nova, rotulo) {
        const antes = clonar(cena);
        cena = normalizar(nova);
        const depois = clonar(cena);
        feitos.push({ rotulo: rotulo || "Trocar cena", ops: [{ col: "_cena", antes, depois }], t: Date.now() });
        desfeitos = [];
        emitir([{ col: "_cena", id: null, depois }], "depois", rotulo || "Trocar cena", "substituir");
        avisar("substituir");
      },

      // Mudanças vindas de outra pessoa (mesa online): entram sem passar pelo desfazer e sem publicar de novo.
      // Devolve [{col, id, antes, depois}] do que mudou.
      aplicarRemoto(muds, motivo) {
        const feitas = [];
        for (const m of muds || []) {
          if (m.c === "_cena") { const antes = clonar(cena); cena = normalizar(m.v); feitas.push({ col: "_cena", id: null, antes, depois: m.v }); continue; }
          if (!SINGULARES.includes(m.c) && !COLECOES.includes(m.c)) continue;
          const antes = clonar(ler(m.c, m.i));
          const depois = m.v == null ? null : (SINGULARES.includes(m.c) ? m.v : Object.assign({}, m.v, { id: m.i }));
          if (igual(antes, depois)) continue;
          escrever({ col: m.c, id: m.i, depois }, "depois");
          feitas.push({ col: m.c, id: m.i, antes, depois });
        }
        if (feitas.length) avisar(motivo || "remoto");
        return feitas;
      },
      // Volta o último passo sem publicar e sem deixar "refazer" (jogada recusada pela mesa online).
      descartarUltimo() {
        const lote = feitos.pop();
        if (!lote) return;
        [...lote.ops].reverse().forEach((o) => escrever(o, "antes"));
        avisar("descartar");
      },
      // Troca a cena sem desfazer e sem publicar (entrar numa mesa online).
      carregar(nova) { cena = normalizar(nova); feitos = []; desfeitos = []; avisar("carregar"); },
      aoPublicar: null, // (muds, rotulo, tipo) → mesa online publica o que mudou aqui

      exportar: () => JSON.stringify(Object.assign({ formato: "aster66-mesa" }, cena), null, 2),
      importar(texto) {
        const dados = JSON.parse(texto);
        if (dados.formato && dados.formato !== "aster66-mesa") throw new Error("Arquivo não é uma cena da Mesa.");
        api.substituir(dados, "Importar cena");
      },

      salvarLocal() {
        try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(cena)); return true; }
        catch (e) { console.warn("Mesa: não foi possível salvar no navegador", e); return false; }
      },
      carregarLocal() {
        try {
          const txt = localStorage.getItem(CHAVE_LOCAL);
          if (!txt) return false;
          cena = normalizar(JSON.parse(txt));
          feitos = []; desfeitos = [];
          avisar("carregar");
          return true;
        } catch (e) { console.warn("Mesa: cena salva ilegível", e); return false; }
      },
    };

    return api;
  }

  window.MesaEstado = { criar, cenaVazia, normalizar };
})();
