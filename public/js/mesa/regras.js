/* Mesa do Mestre — regras (sem DOM).
   Valores tirados do Notion (Regras > Combate / Movimento / Alcance). Quando o Notion mudar, é aqui que se ajusta.
   Exposto como window.MesaRegras. */
(function () {
  "use strict";

  const R = {
    // 1 quadrado da grade = 1 metro. Distância = Chebyshev (diagonal conta 1).
    METROS_POR_CELULA: 1,

    // Alcances das cartas, em metros.
    ALCANCES: [
      { id: "cac", nome: "Corpo a Corpo", metros: 1 },
      { id: "medio", nome: "Médio", metros: 6 },
      { id: "longo", nome: "Longo", metros: 12 },
    ],

    // Deslocamento base: 3 m. Mover com uma Reação = 1×, com uma Ação = 2×.
    DESLOCAMENTO_BASE: 3,
    MULT_MOVIMENTO: { reacao: 1, acao: 2 },

    // Fórmulas da ficha (usadas a partir da Fase 2, já centralizadas aqui).
    reacoes: (destreza) => 2 + Math.ceil((Number(destreza) || 0) / 2),
    esquiva: (destreza) => 6 + (Number(destreza) || 0),
    exaustaoMaxima: (alma) => 12 + (Number(alma) || 0),

    // Tipos de token e cores padrão.
    TIPOS_TOKEN: [
      { id: "jogador", nome: "Jogador", cor: "#3d8bd9" },
      { id: "aliado", nome: "Aliado", cor: "#3fa66b" },
      { id: "npc", nome: "NPC", cor: "#b4b4bf" },
      { id: "inimigo", nome: "Inimigo", cor: "#c91d2e" },
    ],

    // Objetos de cenário: ocupam células. bloqueia = impede passagem; cobertura = "nenhuma" | "meia" | "total".
    TIPOS_OBJETO: [
      { id: "caixa", nome: "Caixa", cor: "#8a6a3d", bloqueia: true, cobertura: "meia" },
      { id: "rocha", nome: "Rocha", cor: "#6e6e78", bloqueia: true, cobertura: "total" },
      { id: "arvore", nome: "Árvore", cor: "#2f6b3a", bloqueia: true, cobertura: "meia" },
      { id: "mesa", nome: "Mesa", cor: "#7a5530", bloqueia: false, cobertura: "meia" },
      { id: "agua", nome: "Água", cor: "#24557f", bloqueia: false, cobertura: "nenhuma", terreno: "dificil" },
      { id: "dificil", nome: "Terreno difícil", cor: "#6b5a2e", bloqueia: false, cobertura: "nenhuma", terreno: "dificil" },
      { id: "fogo", nome: "Fogo", cor: "#c2521d", bloqueia: false, cobertura: "nenhuma" },
      { id: "outro", nome: "Outro", cor: "#e5a93c", bloqueia: false, cobertura: "nenhuma" },
    ],
    COBERTURAS: [
      { id: "nenhuma", nome: "Sem cobertura" },
      { id: "meia", nome: "Meia cobertura" },
      { id: "total", nome: "Cobertura total" },
    ],
    // Alcances que uma ação pode ter (metros; Infinity = qualquer ponto da cena).
    ALCANCES_ACAO: [
      { id: "si", nome: "Si Mesmo", metros: 0 },
      { id: "cac", nome: "Corpo a Corpo", metros: 1 },
      { id: "medio", nome: "Médio", metros: 6 },
      { id: "longo", nome: "Longo", metros: 12 },
      { id: "cena", nome: "Em Cena", metros: Infinity },
    ],
    // Tipos de Dano (Notion). Verdadeiro ignora Bloqueio, Perene e resistências (a Esquiva ainda anula).
    TIPOS_DANO: ["Corte", "Perfuração", "Impacto", "Queimadura", "Congelamento", "Elétrico", "Verdadeiro"],
    // Efeito do Golpe Crítico por tipo. certo=false: sugestão a conferir (vem desmarcada).
    CRITICO_TIPO: {
      "Corte": { condicao: "Sangramento", acumulos: 2, texto: "Sangramento ×2", certo: true },
      "Queimadura": { condicao: "Queimando", acumulos: 2, texto: "Queimando ×2", certo: true },
      "Verdadeiro": { vidaMax: "1d6", texto: "−1d6 de Vida máxima", certo: true },
      "Impacto": { condicao: "Atordoamento", acumulos: 1, texto: "Atordoamento (conferir Tipos de Dano)", certo: false },
    },
    // Materiais de estruturas (várias cartas interagem pelo material).
    MATERIAIS: ["pedra", "gelo", "cristal", "madeira", "metal", "sangue", "terra", "outro"],
    // Atributos (mesma ordem/chaves da ficha do site).
    ATRIBUTOS: [
      { id: "corpo", nome: "Corpo" }, { id: "destreza", nome: "Destreza" }, { id: "mente", nome: "Mente" },
      { id: "conhecimento", nome: "Conhecimento" }, { id: "alma", nome: "Alma" }, { id: "foco", nome: "Foco" },
    ],
    ACOES_BASE: 1,

    // Dado de Ruptura (1d6) — Notion > Rework da Exaustão.
    RUPTURA: {
      1: { texto: "1 Cicatriz", efeito: "cicatriz" },
      2: { texto: "Atordoamento", efeito: "atordoamento" },
      3: { texto: "−1 em um atributo (permanente)", efeito: "manual" },
      4: { texto: "Destrói um item", efeito: "manual" },
      5: { texto: "2d6 de Dano Verdadeiro", efeito: "danoVerdadeiro" },
      6: { texto: "−1d6 de Vida máxima", efeito: "vidaMaxima" },
    },
    // Resultados excepcionais em qualquer teste de 2d6.
    EXCEPCIONAIS: { desanimo: "Desânimo", motivacao: "Motivação" },

    // Perfil mecânico mínimo das condições (o resto é etiqueta + texto do Notion).
    // impede: "acao" | "reacao" | "movimento" · deslocamento: multiplicador · voando: ignora terreno do chão.
    PERFIL_CONDICAO: {
      "Morrendo": { impede: ["acao", "reacao", "movimento"], nota: "Não age nem reage. Dano vira Cicatriz (2 no crítico). Sai ao terminar o Turno com Vida > 0." },
      "Atordoamento": { impede: ["acao", "reacao", "movimento"] },
      "Congelado": { impede: ["acao", "reacao", "movimento"], gatilho: { quando: "inicioTurno", carga: { texto: "teste de Corpo 8 para se soltar; sai ao receber dano que não seja de Congelamento" } } },
      "Imobilizado": { impede: ["movimento", "reacao"] },
      "Derrubado": { impede: ["movimento"] },
      "Paralisia": { impede: ["movimento"] },
      "Tontura": { impede: ["reacao"] },
      "Submerso": { deslocamento: 0.5, gatilho: { quando: "fimTurno", carga: { condicao: "Sufocando", acumulos: 1 } } },
      // Gatilhos (viram pendência com botão Aplicar). Texto do Notion > Condições.
      "Sangramento": { gatilho: { quando: "fimTurno", carga: { dano: "1", porAcumulo: true, tipo: "Verdadeiro" } } },
      "Queimando": { gatilho: { quando: "fimTurno", carga: { dano: "1", porAcumulo: true, tipo: "Queimadura" } } },
      "Superaquecer": { gatilho: { quando: "fimTurno", carga: { dano: "1d6", porAcumulo: true, tipo: "Queimadura" } } },
      "Chamas Sombrias": { gatilho: { quando: "inicioTurno", carga: { dano: "1", porAcumulo: true, exaustao: 1, tipo: "Queimadura" } } },
      "Ferimento Grave": { gatilho: { quando: "fimTurno", carga: { dano: "5", tipo: "Verdadeiro" } } },
      "Corrente de Vento": { gatilho: { quando: "inicioTurno", carga: { texto: "teste de Corpo (5 + acúmulos): sucesso +1 acúmulo; fracasso Atordoado e perde todos" } } },
      "Sufocando": { gatilho: { quando: "fimTurno", carga: { texto: "sem respirar: +1 acúmulo (4–6 desmaia, 7 morte)" } } },
      "Voando": { voando: true },
    },
    // Condições excluídas do Notion que ainda podem aparecer no arquivo sincronizado.
    CONDICOES_EXCLUIDAS: ["Exaustão", "Exaustão Avançada"],
  };

  // Catálogo de condições: vem do sync (window.ASTER_CONCEITOS, gerado do Notion).
  R.condicoes = () => {
    if (R._cond) return R._cond;
    const lista = (window.ASTER_CONCEITOS || []).filter((c) => c.condicao && !R.CONDICOES_EXCLUIDAS.includes(c.nome))
      .map((c) => ({ nome: c.nome, slug: c.slug, nivel: c.condicao.nivel, descricao: c.condicao.descricao || "", remocao: c.condicao.remocao || "",
        maximo: parseInt(c.condicao.maximo, 10) || null, icone: c.condicao.icone || "" }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    if (!lista.some((c) => c.nome === "Morrendo")) lista.push({ nome: "Morrendo", descricao: R.PERFIL_CONDICAO.Morrendo.nota, remocao: "", maximo: 1, icone: "💀" });
    return (R._cond = lista);
  };
  R.condicao = (nome) => R.condicoes().find((c) => c.nome === nome) || { nome, descricao: "", remocao: "", maximo: null, icone: "" };

  R.tipoToken = (id) => R.TIPOS_TOKEN.find((t) => t.id === id) || R.TIPOS_TOKEN[2];
  // Terreno difícil: custo 2 por casa. O objeto pode sobrescrever o padrão do tipo.
  R.terrenoDificil = (o) => (o.terreno ? o.terreno === "dificil" : R.tipoObjeto(o.tipo).terreno === "dificil");
  R.tipoObjeto = (id) => R.TIPOS_OBJETO.find((t) => t.id === id) || R.TIPOS_OBJETO[R.TIPOS_OBJETO.length - 1];

  // Rótulo de alcance para uma distância em metros: o menor alcance que a cobre.
  R.alcanceDe = (metros) => {
    const a = R.ALCANCES.find((x) => metros <= x.metros);
    return a ? a.nome : "Além do Longo";
  };

  window.MesaRegras = R;
})();
