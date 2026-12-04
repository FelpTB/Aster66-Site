// Página "Qual estilo de carta você prefere?": as mesmas cartas nos três estilos (A, B, C).
// Cartas reais do catálogo; o custo em Exaustão é de exemplo (o banco só terá após a sincronização geral).
(() => {
  const CARTAS = [
    { nome: "Golpe Relâmpago", tipos: ["Golpe"], modos: ["Ação"], alcance: "Corpo a Corpo", tempo: "Uso Livre", custos: ["2"], custoExtra: "", raridade: "Heróico",
      origens: ["Magia de Raio"], palavras: ["Causar Dano", "Controle"],
      texto: "Fortalece o punho com raios e golpeia o alvo.\n\nCausa 1d6 de dano de impacto e 2d6 de dano elétrico, causa paralisia ao alvo. Se qualquer dos danos for crítico além de paralisar, atordoa o alvo." },
    { nome: "Armadilha Explosiva", tipos: ["Receita"], modos: ["Descanso"], alcance: "Médio", tempo: "1 Rodada", custos: ["1"], custoExtra: "1 Explosivo Improvisado.", raridade: "Notável",
      origens: ["Malandro"], palavras: ["Armadilha", "Efeito em Área", "Dano Elemental"],
      texto: "Cria uma armadilha explosiva, a armadilha deve ser plantado em um local ou item específico tendo seu gatilho decidido.\n\nAo ativar: \n• Causa 2d6 de Dano de Fogo e queimando x 3 ao alvo.\n• Destrói itens e objetos em uma área de 3x3." },
    { nome: "Acúmulo de Tensão", tipos: ["Habilidade"], modos: ["Passivo"], alcance: "Si Mesmo", tempo: "Uso Livre", custos: [], custoExtra: "", raridade: "Comum",
      origens: ["Magia de Raio"], palavras: ["Utilidade"], texto: "Ao receber dano elétrico, carga +1." },
    { nome: "Amaldiçoar Mortal", tipos: ["Ritual"], modos: ["Ação"], alcance: "Em Cena", tempo: "Uso único", custos: ["3"], custoExtra: "Ligação ≥ 7", raridade: "Renomado",
      origens: ["Necromancia", "Pacto da Forma da Morte"], palavras: ["Controle"],
      texto: "Infrinja Maldição de morte ao alvo. (Não é possível resistir ou evitar)\n\nO ritual permanece ativo enquanto a Condição permanecer ativa no alvo." },
    { nome: "Andar no céu", tipos: ["Magia"], modos: ["Reação"], alcance: "Si Mesmo", tempo: "Uso Livre", custos: ["1"], custoExtra: "", raridade: "Lendário",
      origens: ["Magia de Vento"], palavras: ["Utilidade"], texto: "Você pode entrar e sair da Condição “Voando” gastando uma Reação." },
    { nome: "Acorde Final", tipos: ["Habilidade"], modos: ["Ação"], alcance: "Em Cena", tempo: "3 Rodadas", custos: ["2 por turno ativo"], custoExtra: "", raridade: "Lendário",
      origens: ["Bardo"], palavras: ["Suporte", "Causar Dano", "Dano Verdadeiro", "Efeito em Área"],
      texto: "Interrompe todos os Ritmos ativos em campo, renovando seu tempo de Cooldown. Causa 2 de Dano Verdadeiro por ritmo afetado a todos os inimigos em cena.\n\nRitmos afetados por essa carta tem seu efeito cancelado imediatamente." },
    { nome: "Cântico de Zéfiro", tipos: ["Ritmo"], modos: ["Ação"], alcance: "Em Cena", tempo: "3 Rodadas", custos: ["X"], custoExtra: "", raridade: "Inigualável",
      origens: ["Bardo", "Magia de Vento"], palavras: ["Utilidade"],
      texto: "Enquanto estiver ativa na Fila de Cooldown, pode se comunicar livremente com qualquer personagem em cena.\n• Durante combate, essa comunicação é livre, podendo falar o quanto quiser enquanto a música tocar. (Tá liberado o metagame)\nRitmo: {Melancólico}" },
  ];

  document.querySelectorAll(".estilo-fila").forEach((f) => {
    f.innerHTML = CARTAS.map((c) => window.AsterCarta.html(c, { estilo: f.dataset.estilo, tag: "div" })).join("");
  });
  document.getElementById("lado-a-lado").innerHTML = ["a", "b", "c"].map((e) =>
    `<div><p>Estilo ${e.toUpperCase()}</p>${window.AsterCarta.html(CARTAS[1], { estilo: e, tag: "div" })}</div>`).join("");

  const ajustar = () => window.AsterCarta.ajustar(document);
  ajustar();
  document.fonts?.ready.then(ajustar);
  let larg = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== larg) { larg = innerWidth; requestAnimationFrame(ajustar); } });
})();
