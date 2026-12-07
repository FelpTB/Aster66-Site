// Hall da Guilda — estado inicial da campanha "Líderes da Nova Era".
// Fonte: Notion › Campanhas › Líderes da Nova Era (Hall da Guilda, Missões, Formato da sessão).
// É só o ponto de partida: tudo isto pode ser editado na própria página e fica salvo no navegador.
window.GUILDA_DADOS = {
  graus: ["Líder", "Inigualável", "Ouro", "Prata", "Bronze", "Honorário"],
  descricaoGraus: {
    "Honorário": "Aventureiros que não são focados em cumprir missões: ajudam por trás dos panos, com trabalhos comuns e tarefas que não exigem habilidades muito específicas.",
  },
  status: {
    disponivel: "Disponível",
    missao: "Em missão",
    treinando: "Treinando",
    ferido: "Ferido",
    ausente: "Ausente",
  },

  aventureiros: [
    { nome: "Axion", grau: "Líder", custo: null, relato: "" },
    { nome: "Pedro Cascalho", grau: "Inigualável", custo: 7, relato: "Pedro é um aventureiro experiente e fácil de trabalhar, ele é bom em tomar a iniciativa nos combates e tem uma personalidade animada e motivadora, o que traz leveza até para as missões mais tensas." },
    { nome: "Ghilford Ahmadi", grau: "Ouro", custo: 6, relato: "Ghilford é um jovem talentoso e esforçado, suas habilidades são focadas em suporte e conhecimento, tornando-o um aventureiro versátil de grande utilidade para o grupo." },
    { nome: "Erza Maria", grau: "Ouro", custo: 7, relato: "Erza é uma diplomata enviada do Reino de Kalasar; seu objetivo na guilda é mais estabelecer uma relação entre a guilda e seu país natal do que cumprir missões. Não aceita todo tipo de missão, tendo forte preferência por missões de grande impacto." },
    { nome: "Zéfiro Mistwhisper", grau: "Ouro", custo: 6, relato: "Zéfiro é educado e calmo; mesmo que seja difícil se comunicar com ele normalmente, quando começa a tocar a flauta ele se torna um excelente líder." },
    { nome: "Kael", grau: "Ouro", custo: null, relato: "" },
    { nome: "Charlotte Argent", grau: "Prata", custo: 5, relato: "Charlotte é uma mulher forte e orgulhosa. Essas características podem dificultar a convivência, mas em geral ela é disciplinada e eficaz." },
    { nome: "Jack", grau: "Prata", custo: 3, relato: "Jack é cínico e imprevisível, não dá pra saber o que ele está pensando e ele nunca parece falar sério." },
    { nome: "Arthur Alves", grau: "Prata", custo: 4, relato: "Arthur possui pouca técnica, mas compensa suas fraquezas com um esforço extremo. Ele não é muito amigável, mas sabe trabalhar em equipe." },
    { nome: "Johan Braun", grau: "Prata", custo: 5, relato: "Johan é talentoso, mas de difícil convivência; sua personalidade arrogante torna difícil o trabalho em equipe." },
    { nome: "Lagertha Magnusdottir", grau: "Prata", custo: 4, relato: "Lagertha é uma garota de poucas palavras, desconfiada, e busca não criar laços. Apesar disso, trabalha muito bem em equipe quando precisa." },
    { nome: "Aquiles Priest", grau: "Bronze", custo: 2, relato: "Aquiles é amigável e se relaciona fácil com qualquer um; seu desejo de fazer parte de uma banda o torna muito empolgado para trabalhar em equipe." },
    { nome: "Catatau", grau: "Bronze", custo: 3, relato: "Catatau é tão selvagem que mal sabe falar. É difícil se comunicar com ele e ainda mais difícil fazê-lo obedecer ordens durante a missão." },
    { nome: "Oliver Abebe", grau: "Bronze", custo: 2, relato: "Oliver é um homem gentil e um aventureiro experiente, mas sua condição de alcoólatra o torna imprevisível quando há bebida envolvida." },
    { nome: "Joanna Smith", grau: "Bronze", custo: 2, relato: "Uma jovem tímida e esforçada; trabalha bem, mas não é muito boa em comunicação." },
    { nome: "Aramin", grau: "Bronze", custo: 1, relato: "Aramin é um cara legal, obedece bem a ordens, mas não demonstra ter iniciativa." },
    { nome: "Valen", grau: "Honorário", custo: null, relato: "" },
  ],

  // resumo: o que chega à guilda (todos veem) · detalhes: liberado pela Unidade de Inteligência 1
  // dificuldade: liberada pela Unidade de Inteligência 2 · segredo: só o mestre vê
  missoes: [
    {
      titulo: "O sumiço de Vesúvio",
      tipo: "Básica",
      resumo: "Um caçador que vigia um dragão manda um aviso para a guilda dizendo que o dragão sumiu. O trabalho do grupo é se juntar ao vigia e encontrar o dragão perdido.",
      detalhes: "O dragão é adulto — dragões adultos têm poder para aniquilar cidades inteiras —, mas este estava em estado pacífico e se mantinha apenas em seu habitat, uma área controlada pela guilda. O vigia vinha nutrindo uma relação de amizade com ele, o que talvez ajudasse a mantê-lo por ali: normalmente os dragões vigiados pela guilda são presos ou controlados de alguma maneira.",
      dificuldade: null,
      segredo: "O dragão foi capturado por um caçador de nível Inigualável.\n\nPistas falsas:\n- Marcas de vento: a figura liberta um grifo, que voa causando rajadas de vento.\n- Marcas de garras: a figura liberta um Ursoruja que usa as garras para marcar as árvores da floresta.\n- Marcas de fogo: a figura libera um draconiano menor que solta rajadas de fogo.\n\nOs jogadores podem andar por todo o monte e investigar diversos pontos de interesse. Dependendo do tempo até encontrar o dragão, eles o encontram em uma situação diferente.",
      recompensa: null,
      relogio: true,
      marcos: [],
    },
    {
      titulo: "Torneio do Submundo de Crimmor",
      tipo: "Básica",
      resumo: "A guilda recebe a informação de que um torneio de lutas do submundo de Crimmor está oferecendo um item mágico como prêmio. O objetivo é recuperar o prêmio.",
      detalhes: "O torneio vai incluir 8 lutadores, com até 3 podendo ser jogadores. As lutas funcionam no sistema de X1.",
      dificuldade: null,
      segredo: "O prêmio dado ao vencedor é uma falsificação.",
      recompensa: null,
      relogio: false,
      marcos: [],
    },
  ],

  melhorias: [
    {
      id: "inteligencia", nome: "Unidade de Inteligência",
      descricao: "Melhora o que a guilda sabe sobre as missões que recebe.",
      niveis: ["Melhora as descrições das missões recebidas.", "Adiciona a informação de um nível de dificuldade nas missões."],
    },
    {
      id: "treinamento", nome: "Sala de Treinamento",
      descricao: "Aventureiros deixados aqui durante a missão podem aprender uma nova habilidade.",
      niveis: ["Apenas um aventureiro.", "Até dois aventureiros.", "Até três aventureiros."],
    },
    {
      id: "magia", nome: "Sala de Magia",
      descricao: "Abre o comércio e a guarda de itens mágicos.",
      niveis: ["Loja de itens mágicos.", "Armazém de itens mágicos."],
    },
  ],

  funcionarios: [
    { nome: "Ariadne", cargo: "Líder" },
    { nome: "", cargo: "Estagiário" },
    { nome: "", cargo: "Chefe da Guarda" },
    { nome: "", cargo: "Guardas do prédio" },
    { nome: "", cargo: "Mago da Loja Mágica" },
    { nome: "", cargo: "Time de Inteligência" },
    { nome: "", cargo: "Contador" },
    { nome: "", cargo: "Vendedor da Loja Normal" },
  ],

  // Formato da sessão
  etapas: [
    { titulo: "Relatório e missões secundárias", minutos: [15, 20], texto: "Recapitulação da última sessão. O líder da última missão apresenta o relatório. Eventos aleatórios podem ocorrer aqui, trazendo decisões e possíveis missões secundárias." },
    { titulo: "Missão da semana", minutos: [5, 10], texto: "Após a recapitulação, a missão da semana é sorteada e apresentada." },
    { titulo: "Discussão", minutos: null, texto: "Com a missão apresentada, os jogadores discutem qual será a ação tomada. Aqui se decide o time que será mandado e quem vai liderá-lo." },
    { titulo: "Discussão adicional", minutos: null, texto: "Espaço para discutir as decisões tomadas e decidir implementar uma melhoria ou algo parecido." },
    { titulo: "Ação", minutos: null, texto: "Os jogadores partem para a ação, preparando os personagens e indo para a missão." },
  ],

  reputacaoNeutra: "Sua gestão se mantém neutra na opinião do povo.",
};
