/* Mesa do Mestre — mesa online (Fase 7, sem DOM).
   O mestre é a fonte da verdade: cada lote vira um evento {c, i, v} publicado em mesa.evento; os jogadores aplicam
   os eventos na ordem do id. A cada tanto o mestre grava um snapshot público em mesa.sessao.estado.
   Itens ocultos e notas do mestre nunca vão nos eventos: ficam em mesa.segredo, que só o mestre lê.
   Jogador: publica direto o que é dele; o resto depende do modo (direto / aprovação) — ver pode_publicar no SQL 007.
   Transportes: "supabase" (de verdade) e "local" (duas abas do mesmo navegador, para testar e para segunda tela).
   Exposto como window.MesaOnline. */
(function () {
  "use strict";

  const clonar = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const COLECOES = ["tokens", "objetos", "paredes", "registro", "efeitos", "zonas"];
  const PRIVADOS = ["notas"];       // campos que só o mestre vê (em qualquer item)
  const LIMITE_FUNDO = 150000;      // imagem de fundo maior que isso vai só no snapshot
  const SNAPSHOT_A_CADA = 20;       // eventos
  const SNAPSHOT_MS = 60000;

  // ---------- o que é público ----------
  function publico(col, item) {
    if (item == null) return null;
    if (COLECOES.includes(col) && col !== "registro" && item.oculto) return null;
    let out = item, copiou = false;
    const copia = () => { if (!copiou) { out = clonar(item); copiou = true; } };
    for (const k of PRIVADOS) if (out[k] != null && out[k] !== "") { copia(); delete out[k]; }
    if (out.origem && out.origem.dados) { copia(); delete out.origem.dados; }
    return out;
  }
  function cenaPublica(cena) {
    const c = clonar(cena);
    for (const col of COLECOES) for (const id of Object.keys(c[col] || {})) {
      const p = publico(col, c[col][id]);
      if (p == null) delete c[col][id]; else c[col][id] = p;
    }
    c.combate = combatePublico(c.combate, (id) => !!c.tokens[id]);
    return c;
  }
  // Tokens ocultos não aparecem na ordem dos jogadores (a vez continua no mesmo token, ou no próximo visível).
  function combatePublico(v, visivel) {
    if (!v || !(v.ordem || []).length) return v;
    const vis = v.ordem.filter(visivel);
    if (vis.length === v.ordem.length) return v;
    let vez = vis.indexOf(v.ordem[v.vez]);
    if (vez < 0) vez = vis.findIndex((id) => v.ordem.indexOf(id) > v.vez);
    return Object.assign({}, v, { ordem: vis, vez: Math.max(0, vez) });
  }
  // Devolve ao item que veio de fora os campos privados que o mestre já tinha.
  function mesclarPrivado(local, remoto) {
    if (!local || !remoto) return remoto;
    const out = Object.assign({}, remoto);
    for (const k of PRIVADOS) if (local[k] != null && out[k] == null) out[k] = local[k];
    if (local.origem && local.origem.dados && out.origem && !out.origem.dados) out.origem = Object.assign({}, out.origem, { dados: local.origem.dados });
    return out;
  }

  // Mesma regra do SQL (mesa.pode_publicar), para avisar antes de mandar.
  function podePublicar(ctx, muds, pendente) {
    if (ctx.papel === "mestre") return !pendente;
    if (ctx.papel !== "jogador") return false;
    if (pendente) return ctx.modo === "aprovacao";
    return muds.every((m) => m.c === "registro" || (m.c === "tokens" && ctx.meusTokens.includes(m.i)) ||
      (ctx.modo === "direto" && ["tokens", "efeitos", "zonas"].includes(m.c)));
  }

  const novoCliente = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // =====================================================================
  // Transporte Supabase
  // =====================================================================
  function transporteSupabase() {
    const DB = window.AsterDB;
    const q = () => DB.mesa.esquema();
    const ok = ({ data, error }) => { if (error) throw new Error(DB.traduzErro(error)); return data; };
    return {
      tipo: "supabase",
      async usuario() { const u = await DB.auth.usuario(); return u ? { id: u.id, nome: DB.auth.nome(u) } : null; },
      async criarSessao(d) { return ok(await (await q()).from("sessao").insert(d).select("*").single()); },
      async minhasSessoes(uid) { return ok(await (await q()).from("sessao").select("id,nome,codigo,modo,aberta,atualizado_em").eq("mestre", uid).order("atualizado_em", { ascending: false }).limit(20)); },
      async lerSessao(id) { return ok(await (await q()).from("sessao").select("*").eq("id", id).single()); },
      async atualizarSessao(id, patch) { ok(await (await q()).from("sessao").update(patch).eq("id", id)); },
      async apagarSessao(id) { ok(await (await q()).from("sessao").delete().eq("id", id)); },
      async entrar(codigo, nome) { return ok(await (await q()).rpc("entrar", { p_codigo: codigo, p_nome: nome })); },
      async eventosDepois(id, seq) {
        const out = [];
        for (let de = seq; ;) { // em páginas de 500
          const lote = ok(await (await q()).from("evento").select("*").eq("sessao_id", id).gt("id", de).order("id").limit(500));
          out.push(...lote);
          if (lote.length < 500) return out;
          de = lote[lote.length - 1].id;
        }
      },
      async publicar(ev) { return ok(await (await q()).from("evento").insert(ev).select("id").single()).id; },
      async decidir(id, situacao) { ok(await (await q()).from("evento").update({ situacao }).eq("id", id)); },
      async segredos(id) { return ok(await (await q()).from("segredo").select("col,item_id,dados").eq("sessao_id", id)); },
      async gravarSegredos(id, upserts, apagar) {
        if (upserts.length) ok(await (await q()).from("segredo").upsert(upserts.map((s) => ({ sessao_id: id, col: s.col, item_id: s.id, dados: s.dados }))));
        for (const s of apagar) ok(await (await q()).from("segredo").delete().eq("sessao_id", id).eq("col", s.col).eq("item_id", s.id));
      },
      async participantes(id) { return ok(await (await q()).from("participante").select("*").eq("sessao_id", id).order("entrou_em")); },
      async atualizarParticipante(sid, uid, patch) { ok(await (await q()).from("participante").update(patch).eq("sessao_id", sid).eq("usuario_id", uid)); },
      async removerParticipante(sid, uid) { ok(await (await q()).from("participante").delete().eq("sessao_id", sid).eq("usuario_id", uid)); },
      async ouvir(id, h) {
        const cli = await DB.mesa.cliente();
        const canal = cli.channel("mesa-" + id)
          .on("postgres_changes", { event: "INSERT", schema: "mesa", table: "evento", filter: "sessao_id=eq." + id }, (p) => h.evento(p.new))
          .on("postgres_changes", { event: "UPDATE", schema: "mesa", table: "evento", filter: "sessao_id=eq." + id }, (p) => h.eventoAtualizado(p.new))
          .on("postgres_changes", { event: "*", schema: "mesa", table: "participante", filter: "sessao_id=eq." + id }, () => h.participantes())
          .on("postgres_changes", { event: "UPDATE", schema: "mesa", table: "sessao", filter: "id=eq." + id }, (p) => h.sessao(p.new))
          .subscribe((status) => h.status(status));
        return () => cli.removeChannel(canal);
      },
    };
  }

  // =====================================================================
  // Transporte local: abas do mesmo navegador (localStorage + BroadcastChannel). Sem servidor, sem RLS de verdade:
  // as mesmas regras rodam aqui no JS. Serve para testar e para uma segunda tela na mesa presencial.
  // =====================================================================
  function transporteLocal() {
    const CHAVE = "aster66.mesa.online.local";
    const canal = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("aster66-mesa-local") : null;
    let eu = null;
    try { eu = JSON.parse(sessionStorage.getItem("aster66.mesa.local.eu") || "null"); } catch (e) { /* */ }
    if (!eu) { eu = { id: "u" + Math.random().toString(36).slice(2, 10), nome: "" }; try { sessionStorage.setItem("aster66.mesa.local.eu", JSON.stringify(eu)); } catch (e) { /* */ } }
    const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || "null") || { sessoes: {}, eventos: [], participantes: [], segredos: {}, ultimo: 0 }; } catch (e) { return { sessoes: {}, eventos: [], participantes: [], segredos: {}, ultimo: 0 }; } };
    const gravar = (d) => localStorage.setItem(CHAVE, JSON.stringify(d));
    const avisarOutros = (msg) => { if (canal) canal.postMessage(msg); };
    const ouvintes = new Set();
    if (canal) canal.onmessage = (e) => ouvintes.forEach((fn) => fn(e.data));
    const ctxDe = (d, sid) => {
      const s = d.sessoes[sid], p = d.participantes.find((x) => x.sessao_id === sid && x.usuario_id === eu.id);
      return { papel: s && s.mestre === eu.id ? "mestre" : p ? p.papel : "nenhum", modo: s ? s.modo : "direto", meusTokens: p ? p.tokens : [] };
    };
    const t = {
      tipo: "local",
      async usuario() { return eu; },
      definirNome(n) { eu.nome = n; try { sessionStorage.setItem("aster66.mesa.local.eu", JSON.stringify(eu)); } catch (e) { /* */ } },
      async criarSessao(dd) {
        const d = ler(), id = "s" + Date.now().toString(36);
        const alf = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const codigo = Array.from({ length: 6 }, () => alf[Math.floor(Math.random() * alf.length)]).join("");
        d.sessoes[id] = Object.assign({ id, mestre: eu.id, nome: "Mesa", codigo, modo: "direto", aberta: true, estado: {}, seq: 0, atualizado_em: new Date().toISOString() }, dd);
        gravar(d); return clonar(d.sessoes[id]);
      },
      async minhasSessoes(uid) { return Object.values(ler().sessoes).filter((s) => s.mestre === uid).map((s) => Object.assign({}, s, { estado: undefined })); },
      async lerSessao(id) { const s = ler().sessoes[id]; if (!s) throw new Error("Mesa não encontrada."); return clonar(s); },
      async atualizarSessao(id, patch) { const d = ler(); Object.assign(d.sessoes[id], patch, { atualizado_em: new Date().toISOString() }); gravar(d); avisarOutros({ tipo: "sessao", id, linha: Object.assign({}, d.sessoes[id], { estado: undefined }) }); },
      async apagarSessao(id) { const d = ler(); delete d.sessoes[id]; d.eventos = d.eventos.filter((e) => e.sessao_id !== id); gravar(d); },
      async entrar(codigo, nome) {
        const d = ler(), s = Object.values(d.sessoes).find((x) => x.codigo === String(codigo).trim().toUpperCase());
        if (!s) throw new Error("Código de mesa não encontrado.");
        if (!s.aberta) throw new Error("Esta mesa está fechada.");
        if (s.mestre === eu.id) return s.id;
        const p = d.participantes.find((x) => x.sessao_id === s.id && x.usuario_id === eu.id);
        if (p) p.nome = nome || p.nome; else d.participantes.push({ sessao_id: s.id, usuario_id: eu.id, nome: nome || "Jogador", papel: "jogador", tokens: [], entrou_em: new Date().toISOString() });
        gravar(d); avisarOutros({ tipo: "participantes", id: s.id });
        return s.id;
      },
      async eventosDepois(id, seq) { return ler().eventos.filter((e) => e.sessao_id === id && e.id > seq); },
      async publicar(ev) {
        const d = ler();
        if (!podePublicar(ctxDe(d, ev.sessao_id), ev.muds, ev.pendente)) throw new Error("Sem permissão para esta mudança (regras da mesa).");
        const linha = Object.assign({ id: ++d.ultimo, autor: eu.id, situacao: null, criado_em: new Date().toISOString() }, ev);
        d.eventos.push(linha); gravar(d);
        avisarOutros({ tipo: "evento", id: ev.sessao_id, linha });
        return linha.id;
      },
      async decidir(id, situacao) {
        const d = ler(), e = d.eventos.find((x) => x.id === id);
        if (!e) return;
        e.situacao = situacao; e.pendente = false; gravar(d);
        avisarOutros({ tipo: "eventoAtualizado", id: e.sessao_id, linha: e });
      },
      async segredos(id) { const d = ler(); return Object.entries(d.segredos[id] || {}).map(([k, dados]) => { const [col, item_id] = k.split("\u0000"); return { col, item_id, dados }; }); },
      async gravarSegredos(id, upserts, apagar) {
        const d = ler(); d.segredos[id] = d.segredos[id] || {};
        upserts.forEach((s) => { d.segredos[id][s.col + "\u0000" + s.id] = s.dados; });
        apagar.forEach((s) => { delete d.segredos[id][s.col + "\u0000" + s.id]; });
        gravar(d);
      },
      async participantes(id) { return ler().participantes.filter((p) => p.sessao_id === id); },
      async atualizarParticipante(sid, uid, patch) { const d = ler(), p = d.participantes.find((x) => x.sessao_id === sid && x.usuario_id === uid); if (p) Object.assign(p, patch); gravar(d); avisarOutros({ tipo: "participantes", id: sid }); },
      async removerParticipante(sid, uid) { const d = ler(); d.participantes = d.participantes.filter((x) => !(x.sessao_id === sid && x.usuario_id === uid)); gravar(d); avisarOutros({ tipo: "participantes", id: sid }); },
      async ouvir(id, h) {
        const fn = (m) => {
          if (m.id !== id) return;
          if (m.tipo === "evento") h.evento(m.linha);
          if (m.tipo === "eventoAtualizado") h.eventoAtualizado(m.linha);
          if (m.tipo === "participantes") h.participantes();
          if (m.tipo === "sessao") h.sessao(m.linha);
        };
        ouvintes.add(fn);
        setTimeout(() => h.status("SUBSCRIBED"), 0);
        return () => ouvintes.delete(fn);
      },
    };
    return t;
  }

  // =====================================================================
  // Controlador
  // =====================================================================
  function criar(store, opcoes) {
    opcoes = opcoes || {};
    const cliente = novoCliente();
    let T = null;               // transporte
    let eu = null;              // {id, nome}
    let sessao = null;          // linha de mesa.sessao (sem estado)
    let papel = null;           // mestre | jogador | espectador
    let participantes = [];
    let pendentes = [];         // mestre: eventos esperando aprovação; jogador: os meus
    let ultimoSeq = 0;
    let vistos = new Set();
    let visiveis = new Set();   // tokens que os jogadores veem (para refazer a ordem quando muda)     // ids de eventos já tratados (a ordem de chegada pode variar)
    let carregando = false, buffer = [];
    let fila = Promise.resolve();
    let desdeSnapshot = 0, sujo = false, timerSnap = null;
    let segredosConhecidos = new Set(); // "col\0id" com versão em mesa.segredo
    let pararOuvir = null;
    let conexao = "desligado";  // desligado | conectando | conectado | erro
    let avisos = [];            // [{texto, t}]
    let aplicandoRemoto = false;
    const ouvintes = new Set();

    const avisar = () => ouvintes.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    const aviso = (texto) => { avisos.push({ texto, t: Date.now() }); avisos = avisos.slice(-4); avisar(); };
    const ctx = () => ({ papel, modo: sessao ? sessao.modo : "direto", meusTokens: meusTokens() });
    const meusTokens = () => { if (!eu) return []; const p = participantes.find((x) => x.usuario_id === eu.id); return p ? p.tokens || [] : []; };
    const ativo = () => !!sessao;

    // ---------- publicar o que mudou aqui ----------
    store.aoPublicar = (muds, rotulo, tipo) => {
      if (!ativo() || aplicandoRemoto) return;
      if (papel === "mestre") return publicarMestre(muds, rotulo);
      if (papel === "espectador") { store.descartarUltimo(); aviso("Espectadores só assistem."); return; }
      // jogador
      if (tipo === "substituir") { store.descartarUltimo(); aviso("Só o mestre troca a cena."); return; }
      const proprios = muds.filter((m) => m.c !== "combate" && m.c !== "_cena"); // lembretes de turno ficam com o mestre
      if (!proprios.length) { store.descartarUltimo(); aviso("Turnos, mapa e cena ficam com o mestre."); return; }
      if (podePublicar(ctx(), proprios, false)) { enfileirar(rotulo, proprios, false); return; }
      if (podePublicar(ctx(), proprios, true)) {
        store.descartarUltimo();
        enfileirar(rotulo, proprios, true, (id) => { pendentes.push({ id, rotulo, muds: proprios, autor: eu.id }); avisar(); });
        aviso(`"${rotulo || "Jogada"}" foi para o mestre aprovar.`);
        return;
      }
      store.descartarUltimo();
      aviso(sessao.modo === "aprovacao" ? "Só o mestre pode mudar isso." : "Isso não é seu: só o mestre pode mudar.");
    };

    const visivelAgora = (id) => publico("tokens", store.cena.tokens[id]) != null;
    function publicarMestre(muds, rotulo) {
      const pub = [], segUp = [], segDel = [];
      let mudouVisibilidade = false;
      for (const m of muds) {
        if (m.c === "_cena") {
          const full = normalizarCena(m.v);
          pub.push({ c: "_cena", i: null, v: cenaPublica(full) });
          segredosDaCena(full, segUp, segDel, true);
          sujo = true; desdeSnapshot = SNAPSHOT_A_CADA; // grava snapshot logo
          continue;
        }
        if (!COLECOES.includes(m.c)) { // mapa / combate
          let v = m.v;
          if (m.c === "mapa" && v && v.fundo && v.fundo.src && v.fundo.src.length > LIMITE_FUNDO) {
            v = clonar(v); v.fundo.src = "@estado"; desdeSnapshot = SNAPSHOT_A_CADA; // jogadores buscam no snapshot
          }
          if (m.c === "combate") v = combatePublico(v, visivelAgora);
          pub.push({ c: m.c, i: null, v });
          continue;
        }
        const p = publico(m.c, m.v), k = m.c + "\u0000" + m.i;
        pub.push({ c: m.c, i: m.i, v: p });
        if (m.c === "tokens") { const agora = p != null; if (visiveis.has(m.i) !== agora) mudouVisibilidade = true; if (agora) visiveis.add(m.i); else visiveis.delete(m.i); }
        if (m.v != null && !igual(p, m.v)) { segUp.push({ col: m.c, id: m.i, dados: m.v }); segredosConhecidos.add(k); }
        else if (segredosConhecidos.has(k)) { segDel.push({ col: m.c, id: m.i }); segredosConhecidos.delete(k); }
      }
      // token apareceu/sumiu durante o combate: a ordem dos jogadores precisa ser refeita
      if (mudouVisibilidade && store.cena.combate.ativo && !pub.some((m) => m.c === "combate")) pub.push({ c: "combate", i: null, v: combatePublico(store.cena.combate, visivelAgora) });
      if (segUp.length || segDel.length) { const sid = sessao.id; fila = fila.then(() => T.gravarSegredos(sid, segUp, segDel)).catch((e) => aviso("Segredos não gravados: " + e.message)); }
      enfileirar(rotulo, pub, false);
    }
    function segredosDaCena(full, segUp, segDel, trocaTudo) {
      const novos = new Set();
      for (const col of COLECOES) for (const [id, item] of Object.entries(full[col] || {})) {
        const p = publico(col, item);
        if (!igual(p, item)) { segUp.push({ col, id, dados: item }); novos.add(col + "\u0000" + id); }
      }
      if (trocaTudo) segredosConhecidos.forEach((k) => { if (!novos.has(k)) { const [col, id] = k.split("\u0000"); segDel.push({ col, id }); } });
      segredosConhecidos = novos;
    }
    const normalizarCena = (c) => window.MesaEstado.normalizar(c);

    function enfileirar(rotulo, muds, pendente, depois) {
      const sid = sessao.id;
      fila = fila.then(async () => {
        const id = await T.publicar({ sessao_id: sid, cliente, rotulo: String(rotulo || "").slice(0, 200), muds, pendente });
        ultimoSeq = Math.max(ultimoSeq, id); vistos.add(id);
        if (depois) depois(id);
        if (papel === "mestre") { desdeSnapshot++; sujo = true; agendarSnapshot(); }
      }).catch((e) => {
        aviso("Não foi para a mesa online: " + e.message);
        if (papel !== "mestre") ressincronizar(); // volta ao que a mesa tem
      });
      return fila;
    }

    // ---------- snapshot (mestre) ----------
    function agendarSnapshot() {
      if (desdeSnapshot >= SNAPSHOT_A_CADA) { gravarSnapshot(); return; }
      clearTimeout(timerSnap);
      timerSnap = setTimeout(gravarSnapshot, SNAPSHOT_MS);
    }
    function gravarSnapshot() {
      if (papel !== "mestre" || !sessao || !sujo) return fila;
      clearTimeout(timerSnap);
      const sid = sessao.id;
      fila = fila.then(() => {
        const seq = ultimoSeq, estado = cenaPublica(store.cena);
        return T.atualizarSessao(sid, { estado, seq, nome: store.cena.mapa.nome || "Mesa" }).then(() => { sujo = false; desdeSnapshot = 0; });
      }).catch((e) => aviso("Snapshot não gravado: " + e.message));
      return fila;
    }

    // ---------- receber ----------
    async function aplicarEvento(ev) {
      if (vistos.has(ev.id)) return;
      vistos.add(ev.id);
      ultimoSeq = Math.max(ultimoSeq, ev.id);
      if (ev.cliente === cliente) return;                       // eco do que eu mesmo publiquei
      if (ev.pendente || ev.situacao) {                         // jogada para aprovar (a versão aprovada vem como evento do mestre)
        if (papel === "mestre" && !ev.situacao && !pendentes.some((p) => p.id === ev.id)) { pendentes.push(ev); avisar(); }
        return;
      }
      let muds = ev.muds || [];
      const fundo = muds.find((m) => m.c === "mapa" && m.v && m.v.fundo && m.v.fundo.src === "@estado");
      if (fundo) { try { const s = await T.lerSessao(sessao.id); fundo.v = Object.assign({}, fundo.v, { fundo: (s.estado.mapa || {}).fundo || null }); } catch (e) { fundo.v.fundo = null; } }
      if (papel === "mestre") muds = muds.map((m) => (COLECOES.includes(m.c) ? Object.assign({}, m, { v: mesclarPrivado(store.cena[m.c][m.i], m.v) }) : m));
      aplicandoRemoto = true;
      let feitas = [];
      try { feitas = store.aplicarRemoto(muds, "remoto"); } finally { aplicandoRemoto = false; }
      if (papel === "mestre" && feitas.length && window.MesaEfeitos) {
        // gatilhos "ao entrar" de zona para tokens movidos pelos jogadores
        store.lote("Gatilhos de zona", (tx) => window.MesaEfeitos.posLote(tx, feitas.filter((f) => f.col === "tokens")));
      }
      if (papel === "mestre") { sujo = true; desdeSnapshot++; agendarSnapshot(); }
      if (opcoes.aoRemoto) opcoes.aoRemoto(ev, feitas);
    }
    function receber(ev) {
      if (carregando) { buffer.push(ev); return; }
      fila = fila.then(() => aplicarEvento(ev)).catch((e) => console.error(e));
    }
    function eventoAtualizado(ev) {
      const p = pendentes.find((x) => x.id === ev.id);
      if (!p) return;
      pendentes = pendentes.filter((x) => x.id !== ev.id);
      if (papel !== "mestre") aviso(`"${p.rotulo || "Jogada"}" foi ${ev.situacao === "aprovado" ? "aprovada" : "recusada"} pelo mestre.`);
      avisar();
    }
    async function lerParticipantes() {
      try { participantes = await T.participantes(sessao.id); } catch (e) { /* mantém a lista */ }
      if (papel !== "mestre" && eu) {
        const p = participantes.find((x) => x.usuario_id === eu.id);
        if (!p) { aviso("Você saiu desta mesa."); desligar(false); return; }
        papel = p.papel;
      }
      avisar();
    }

    async function conectar(sid, comoMestre) {
      sessao = await T.lerSessao(sid);
      papel = comoMestre ? "mestre" : "jogador";
      carregando = true; buffer = [];
      conexao = "conectando"; avisar();
      if (pararOuvir) pararOuvir();
      pararOuvir = await T.ouvir(sid, {
        evento: receber, eventoAtualizado, participantes: lerParticipantes,
        sessao: (linha) => { const mudouModo = sessao && linha.modo !== sessao.modo; sessao = Object.assign({}, sessao, linha, { estado: undefined }); if (!linha.aberta && papel !== "mestre") { aviso("O mestre fechou a mesa."); desligar(false); } else if (mudouModo) aviso(`Modo da mesa: ${linha.modo === "aprovacao" ? "aprovação" : "direto"}.`); avisar(); },
        status: (st) => { const antes = conexao; conexao = st === "SUBSCRIBED" ? "conectado" : /CLOSED|ERROR|TIMED/.test(st) ? "erro" : conexao; if (antes === "erro" && conexao === "conectado") ressincronizar(); avisar(); },
      });
      await lerParticipantes();
      // estado inicial
      let cena = sessao.estado && sessao.estado.mapa ? sessao.estado : null;
      ultimoSeq = sessao.seq || 0; vistos = new Set();
      if (comoMestre) {
        const segs = await T.segredos(sid);
        cena = normalizarCena(cena || store.cena);
        segredosConhecidos = new Set();
        for (const s of segs) {
          segredosConhecidos.add(s.col + "\u0000" + s.item_id);
          if (cena[s.col]) cena[s.col][s.item_id] = Object.assign({}, s.dados, { id: s.item_id });
        }
      }
      const eventos = await T.eventosDepois(sid, ultimoSeq);
      store.carregar(cena || window.MesaEstado.cenaVazia());
      pendentes = [];
      for (const ev of eventos) await aplicarEvento(ev);
      sessao = Object.assign({}, sessao, { estado: undefined });
      carregando = false;
      const pend = buffer.sort((a, b) => a.id - b.id); buffer = [];
      for (const ev of pend) await aplicarEvento(ev);
      if (comoMestre) visiveis = new Set(Object.keys(store.cena.tokens).filter(visivelAgora));
      avisar();
    }
    async function ressincronizar() {
      if (!sessao) return;
      // volta um pouco: ids podem ter chegado fora de ordem (os já vistos são ignorados)
      try { const evs = await T.eventosDepois(sessao.id, Math.max(0, ultimoSeq - 200)); for (const ev of evs) await aplicarEvento(ev); }
      catch (e) { aviso("Falha ao ressincronizar: " + e.message); }
    }

    // ---------- ações públicas ----------
    async function prepararTransporte(tipo) {
      T = tipo === "local" ? transporteLocal() : transporteSupabase();
      eu = await T.usuario();
      if (!eu) throw new Error("Entre na sua conta para usar a mesa online.");
      return eu;
    }
    const api = {
      publico, cenaPublica, podePublicar,
      get ativo() { return ativo(); },
      get papel() { return papel; },
      get sessao() { return sessao; },
      get participantes() { return participantes; },
      get pendentes() { return pendentes; },
      get conexao() { return conexao; },
      get avisos() { return avisos; },
      get transporte() { return T ? T.tipo : null; },
      get eu() { return eu; },
      meusTokens,
      podeMexer(tokenId) { return !ativo() || papel === "mestre" || (papel === "jogador" && meusTokens().includes(tokenId)); },
      aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
      limparAvisos() { avisos = []; avisar(); },

      async usuario(tipo) { try { return await prepararTransporte(tipo); } catch (e) { return null; } },
      async minhasMesas(tipo) { await prepararTransporte(tipo); return T.minhasSessoes(eu.id); },
      // Mestre: abre uma mesa nova com a cena atual.
      async abrir(tipo, modo) {
        await prepararTransporte(tipo);
        const full = clonar(store.cena);
        const s = await T.criarSessao({ nome: full.mapa.nome || "Mesa", modo: modo || "direto", estado: cenaPublica(full), seq: 0 });
        const segUp = [], segDel = [];
        segredosDaCena(full, segUp, segDel, false);
        if (segUp.length) await T.gravarSegredos(s.id, segUp, []);
        await conectar(s.id, true);
        store.carregar(full); // a cena do mestre continua inteira (com segredos)
        return s;
      },
      // Mestre: continua uma mesa que já existia (a cena dela substitui a daqui).
      async continuar(tipo, sid) { await prepararTransporte(tipo); await conectar(sid, true); },
      async entrar(tipo, codigo, nome) {
        await prepararTransporte(tipo);
        if (T.definirNome) T.definirNome(nome);
        const sid = await T.entrar(codigo, nome || eu.nome);
        const s = await T.lerSessao(sid);
        await conectar(sid, s.mestre === eu.id);
      },
      async definirModo(modo) { if (papel !== "mestre") return; await T.atualizarSessao(sessao.id, { modo }); sessao = Object.assign({}, sessao, { modo }); avisar(); },
      async definirParticipante(uid, patch) { if (papel !== "mestre") return; await T.atualizarParticipante(sessao.id, uid, patch); await lerParticipantes(); },
      async removerParticipante(uid) { if (papel !== "mestre") return; await T.removerParticipante(sessao.id, uid); await lerParticipantes(); },
      // Aprovar: o mestre aplica as mudanças como dele (entram no desfazer dele e vão para todos).
      async decidir(evId, aprovar) {
        const ev = pendentes.find((p) => p.id === evId);
        if (!ev || papel !== "mestre") return;
        pendentes = pendentes.filter((p) => p.id !== evId);
        if (aprovar) {
          const ops = (ev.muds || []).filter((m) => COLECOES.includes(m.c)).map((m) => {
            const antes = clonar(store.cena[m.c][m.i] || null);
            const depois = m.v == null ? null : Object.assign({}, mesclarPrivado(antes, m.v), { id: m.i });
            return { col: m.c, id: m.i, antes, depois };
          });
          store.aplicar(ops, `Aprovado: ${ev.rotulo || "jogada"}`);
        }
        await T.decidir(evId, aprovar ? "aprovado" : "recusado");
        avisar();
      },
      gravarAgora() { sujo = true; return gravarSnapshot(); },
      async fechar() {
        if (papel === "mestre" && sessao) { sujo = true; await gravarSnapshot(); await T.atualizarSessao(sessao.id, { aberta: false }); }
        desligar(true);
      },
      async reabrir() { if (papel === "mestre" && sessao) { await T.atualizarSessao(sessao.id, { aberta: true }); sessao.aberta = true; avisar(); } },
      async sair() {
        if (papel !== "mestre" && sessao && eu) { try { await T.removerParticipante(sessao.id, eu.id); } catch (e) { /* */ } }
        desligar(true);
      },
      async apagarMesa(tipo, sid) { await prepararTransporte(tipo); await T.apagarSessao(sid); },
    };
    function desligar(limpar) {
      if (pararOuvir) { try { pararOuvir(); } catch (e) { /* */ } }
      pararOuvir = null; clearTimeout(timerSnap);
      const eraJogador = papel && papel !== "mestre";
      sessao = null; papel = null; participantes = []; pendentes = []; conexao = "desligado";
      if (eraJogador && opcoes.aoSairComoJogador) opcoes.aoSairComoJogador();
      if (limpar) avisos = [];
      avisar();
    }
    return api;
  }

  window.MesaOnline = { criar, publico, cenaPublica, mesclarPrivado, podePublicar };
})();
