/* Mesa do Mestre — fichas (Fase 6, sem DOM).
   Converte a ficha do site (fichas_jogador.ficha_site / arquivo .json / ficha deste navegador) e as criaturas
   (aster.criaturas) em ficha de combate do token, e faz o caminho de volta (Vida e Cicatrizes) quando o mestre pede.
   A Energia da ficha do site é do sistema antigo: a mesa usa Exaustão (começa em 0, máx. 12 + Alma).
   Exposto como window.MesaFichas. */
(function () {
  "use strict";

  const R = window.MesaRegras, C = window.MesaCombate, A = window.MesaAcao;
  const num = (v) => { const x = parseInt(String(v == null ? "" : v).replace(",", "."), 10); return isNaN(x) ? null : x; };
  const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const clonar = (v) => JSON.parse(JSON.stringify(v));
  const N_CICATRIZ = 8;

  const attrPorNome = (nome) => (R.ATRIBUTOS.find((a) => sem(a.nome) === sem(nome)) || {}).id || null;
  const condicaoPorNome = (txt) => { const s = sem(txt).replace(/\s*[x×]?\s*\d+$/, ""); return R.condicoes().find((c) => sem(c.nome) === s) || null; };

  // "Perfurante", "Cortante", "de fogo"… → tipo de dano da mesa (ou null).
  const TIPO_DANO_PALAVRAS = [
    ["Corte", ["corte", "cortante"]], ["Perfuração", ["perfura", "perfurante"]], ["Impacto", ["impacto", "contundente"]],
    ["Queimadura", ["queimadura", "fogo", "chama"]], ["Congelamento", ["congela", "gelo", "frio"]],
    ["Elétrico", ["eletric", "raio"]], ["Verdadeiro", ["verdadeiro"]],
  ];
  function tipoDano(txt) {
    const s = sem(txt);
    for (const [tipo, ps] of TIPO_DANO_PALAVRAS) if (ps.some((p) => s.includes(p))) return tipo;
    return null;
  }

  // Jogada salva a partir de um texto de carta/ataque. Só preenche o que o texto diz com clareza; o resto fica para o mestre.
  function jogadaDeTexto(nome, texto, extra) {
    const a = A.acaoVazia();
    a.nome = nome; a.texto = texto || "";
    Object.assign(a, extra || {});
    const m = /(?<![-−\w])(\d*d\d+(?:\s*[+-]\s*\d+)?)\s+de\s+dano(?:\s+(?:de\s+)?([A-Za-zÀ-ú]+))?/i.exec(texto || "");
    if (m) { a.dano = { ativo: true, dados: m[1].replace(/\s+/g, ""), bonus: 0, tipo: tipoDano(m[2]) || "Impacto" }; a.ataque = true; }
    else { a.dano.ativo = false; a.ataque = false; }
    const cura = /cura\s+(\d*d\d+(?:\s*[+-]\s*\d+)?)/i.exec(texto || "");
    if (cura) { a.cura = { ativo: true, dados: cura[1].replace(/\s+/g, ""), bonus: 0, temporaria: false }; }
    return a;
  }

  // ---------- ficha do site → token ----------
  // dados: o JSON da ficha (campos do formulário: attr_corpo, vida_atual, cicatriz_1, carta_nome_1…)
  // origem: {fonte: "nuvem"|"navegador"|"arquivo", id?, arquivo?}
  function deFichaSite(dados, origem) {
    dados = dados || {};
    const f = C.fichaPadrao("jogador");
    for (const a of R.ATRIBUTOS) f.atrib[a.id] = num(dados["attr_" + a.id]) || 0;
    const vt = num(dados.vida_total), va = num(dados.vida_atual);
    if (vt) f.vidaMax = vt;
    f.vida = Math.max(0, Math.min(f.vidaMax, va != null ? va : f.vidaMax));
    const bl = num(dados.bloqueio); if (bl) f.mods.bloqueio = bl;
    const eq = num(dados.esquiva); if (eq != null && eq !== R.esquiva(f.atrib.destreza)) f.mods.esquiva = eq - R.esquiva(f.atrib.destreza);
    const de = num(dados.deslocamento); if (de != null && de !== R.DESLOCAMENTO_BASE) f.mods.deslocamento = de - R.DESLOCAMENTO_BASE;
    f.reacoes = C.derivados(f).reacoes; f.acoes = C.derivados(f).acoes;

    // Linhas de "Cicatrizes e condições": nome de condição vira condição; o resto conta como Cicatriz.
    const outras = [];
    for (let i = 1; i <= N_CICATRIZ; i++) {
      const s = String(dados["cicatriz_" + i] || "").trim();
      if (!s) continue;
      const c = condicaoPorNome(s);
      if (c) { const k = num((/(\d+)\s*$/.exec(s) || [])[1]) || 1; f.condicoes.push({ nome: c.nome, acumulos: k }); }
      else outras.push(s);
    }
    f.cicatrizes = outras.length;

    // Cartas da ficha viram jogadas salvas (nome, custo, texto); dano/cura só quando o texto é claro.
    const jogadas = [];
    for (let i = 1; i <= 30; i++) {
      const nome = String(dados["carta_nome_" + i] || "").trim();
      if (!nome) continue;
      const texto = String(dados["carta_efeito_" + i] || "").trim();
      const custo = num(dados["carta_custo_" + i]) || 0;
      jogadas.push(jogadaDeTexto(nome, texto, { custo, alcance: "cac" }));
    }

    const notas = [
      [dados.raca, dados.classe].filter(Boolean).join(" · "),
      outras.length ? "Cicatrizes: " + outras.join("; ") : "",
    ].filter(Boolean).join("\n");
    return {
      nome: String(dados.nome || "").trim() || "Personagem",
      tipo: "jogador",
      ficha: f,
      jogadas,
      notas,
      origem: Object.assign({ cicatrizesIni: f.cicatrizes, vidaIni: f.vida, em: new Date().toISOString() }, origem || {}),
    };
  }

  // Ficha do site atualizada com a Vida atual e as Cicatrizes novas da mesa (o resto fica como estava).
  function paraFichaSite(dados, token) {
    const out = clonar(dados || {});
    const f = C.ficha(token);
    if (!f) return out;
    out.vida_atual = String(Math.max(0, f.vida));
    const novas = Math.max(0, (f.cicatrizes || 0) - ((token.origem || {}).cicatrizesIni || 0));
    let faltou = 0;
    for (let k = 0; k < novas; k++) {
      let livre = 0;
      for (let i = 1; i <= N_CICATRIZ && !livre; i++) if (!String(out["cicatriz_" + i] || "").trim()) livre = i;
      if (livre) out["cicatriz_" + livre] = "Cicatriz (mesa)"; else faltou++;
    }
    return { dados: out, novas, faltou };
  }

  // Resumo do que "Gravar na ficha" vai mudar.
  function resumoVolta(token, dados) {
    const f = C.ficha(token), o = token.origem || {};
    if (!f) return "";
    const antes = num((dados || {}).vida_atual);
    const novas = Math.max(0, (f.cicatrizes || 0) - (o.cicatrizesIni || 0));
    return `Vida atual ${antes != null ? antes : "?"} → ${f.vida}${novas ? ` · +${novas} Cicatriz${novas > 1 ? "es" : ""}` : ""}`;
  }

  // ---------- criatura → token ----------
  // c: linha de aster.criaturas. cartasPorId: {uuid: {nome, texto, custo}} (opcional).
  function deCriatura(c, cartasPorId, tipoToken) {
    const tipo = tipoToken || "inimigo";
    const f = C.fichaPadrao(tipo);
    for (const s of c.atributos || []) {
      const m = /^\s*(-?\d+)\s+(.+?)\s*$/.exec(s) || /^\s*(.+?)\s+(-?\d+)\s*$/.exec(s);
      if (!m) continue;
      const [v, nome] = /^-?\d+$/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
      const id = attrPorNome(nome);
      if (id) f.atrib[id] = num(v) || 0;
    }
    const vida = num(c.vida);
    if (vida) { f.vidaMax = vida; f.vida = vida; }
    if (num(c.acoes) != null) f.mods.acoes = num(c.acoes) - R.ACOES_BASE;
    if (num(c.reacoes) != null) f.mods.reacoes = num(c.reacoes) - R.reacoes(f.atrib.destreza);
    if (num(c.movimento) != null) f.mods.deslocamento = num(c.movimento) - R.DESLOCAMENTO_BASE;
    // Tipo de defesa: "Bloqueio Perene 3", "Bloqueio 2", "Esquiva 9".
    const def = sem(c.tipo_de_defesa), vdef = num(c.atributo_de_defesa);
    if (vdef != null) {
      if (def.includes("perene")) f.mods.bloqueioPerene = vdef;
      else if (def.includes("bloqueio")) f.mods.bloqueio = vdef;
      else if (def.includes("esquiva")) f.mods.esquiva = vdef - R.esquiva(f.atrib.destreza);
    }
    const d = C.derivados(f);
    f.acoes = d.acoes; f.reacoes = d.reacoes;

    // Conteúdo: "Ação: Mordida: Causa 1d6 de dano Perfurante." → jogada; "Passivo: …" fica nas notas.
    const jogadas = [], passivos = [];
    const linhas = String(c.conteudo || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
    for (const l of linhas) {
      const m = /^(A[çc][ãa]o|Rea[çc][ãa]o|Passivo|Passiva|Livre)\s*:\s*([^:]{1,60}?)\s*:\s*(.+)$/i.exec(l);
      if (!m) continue;
      const k = sem(m[1]);
      if (k.startsWith("passiv")) { passivos.push(`${m[2]}: ${m[3]}`); continue; }
      jogadas.push(jogadaDeTexto(m[2], m[3], { tempo: k.startsWith("rea") ? "reacao" : k === "livre" ? "livre" : "acao" }));
    }
    for (const id of c.cartas || []) {
      const k = cartasPorId && cartasPorId[id];
      if (!k || jogadas.some((j) => sem(j.nome) === sem(k.nome)) || passivos.some((p) => sem(p).startsWith(sem(k.nome) + ":"))) continue;
      jogadas.push(jogadaDeTexto(k.nome, k.texto || "", { custo: num(k.custo) || 0 }));
    }
    const notas = [
      [(c.tipo || []).join(", "), c.nivel ? "Nível " + c.nivel : "", c.raridade || ""].filter(Boolean).join(" · "),
      c.tipo_de_defesa ? `Defesa: ${c.tipo_de_defesa} ${c.atributo_de_defesa || ""}`.trim() : "",
      passivos.length ? "Passivos:\n" + passivos.join("\n") : "",
    ].filter(Boolean).join("\n");
    return { nome: c.nome || "Criatura", tipo, ficha: f, jogadas, notas, origem: { fonte: "criatura", id: c.id, em: new Date().toISOString() } };
  }

  // Lê um arquivo .json salvo pela página Ficha ({versao, ficha}) ou o próprio objeto da ficha.
  function lerArquivo(texto) {
    const j = JSON.parse(texto);
    const dados = j && j.ficha && typeof j.ficha === "object" ? j.ficha : j;
    if (!dados || typeof dados !== "object" || !Object.keys(dados).some((k) => /^attr_|^vida_|^nome$/.test(k))) throw new Error("Este arquivo não parece uma ficha do site.");
    return dados;
  }

  window.MesaFichas = { deFichaSite, paraFichaSite, resumoVolta, deCriatura, lerArquivo, jogadaDeTexto, tipoDano, condicaoPorNome };
})();
