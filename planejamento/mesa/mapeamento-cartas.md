# Mapeamento das Cartas — base para a Mesa (ferramenta do mestre)

Levantamento feito em 21/11/2026 lendo **todas as 734 cartas** do banco *Cartas* do Notion
(export via `npm run sync:notion -- --dry-run`, que só lê o Notion e salva em `data/notion-export/`).

Arquivo complementar: [`cartas-mecanicas.csv`](cartas-mecanicas.csv) — uma linha por carta com as propriedades do Notion,
os dados de dano encontrados, tipos de dano, condições citadas, mecânicas detectadas e recursos de classe.
**É uma pré-classificação automática (por palavras do texto) — serve para filtrar e revisar, não é verdade absoluta.**
Abre no Excel/Sheets (separador `;`).

Os números abaixo marcados com `~` vêm dessa classificação automática e são aproximados.

---

## 1. Visão geral

| | Cartas |
|---|---|
| Total | 734 |
| Usáveis em combate (Modo de Uso Ação, Reação, Livre ou Morrendo) | 345 |
| Passivas | 259 |
| Evoluções (modificam outra carta) | 107 |
| Só Descanso | 66 |
| Marcadas "(Incompleto)" | 5 |

**Tipo:** Habilidade 376 · Magia 190 · Golpe 35 · Receita 32 · Ritual 24 · Hab. Característica 23 · Treinamento 20 · Hab. Inata 12 · Ritmo 10 · Compania 9 · Língua 7 · Disparo 5

**Conclusão principal:** metade das cartas (passivas, evoluções, descanso, línguas, receitas) **não precisa de mecânica na mesa** —
basta a ferramenta exibir o texto da carta na ficha. O esforço deve ir para as ~345 cartas ativas em combate e para as
passivas que alteram números (Bloqueio, Esquiva, dano, Reações).

---

## 2. O que já está estruturado no Notion (pronto para usar)

| Propriedade | Valores | Uso na mesa | Nível |
|---|---|---|---|
| **Modo de Uso** | Ação 216 · Passivo 259 · Evolução 107 · Reação 76 · Descanso 68 · Livre 47 · Morrendo 16 · Aprender 4 (+ Movimento, Turno no schema) | Definir quando a carta pode ser usada e qual recurso gasta (Hierarquia de Tempo: Descanso → Ação → Reação → Ação Livre) | Automático |
| **Alcance** | Si Mesmo 416 · Em Cena 113 · Corpo a Corpo 94 · Médio 78 · Longo 26 · Movimento 4 · Universal 4 | Desenhar o alcance no mapa (CaC = 1 m adjacente, Médio = 6 m, Longo = 12 m, Movimento = alcance de deslocamento do usuário) | Automático |
| **Custo em Exaustão** | Fixo (1–12, 15, 30) em ~240 cartas; variáveis abaixo | Somar à Exaustão do usuário ao usar | Automático (fixo) / Sugerido (variável) |
| **Cooldown** | Uso Livre 559 · 1–5 Rodadas ~79 · Horas/Minutos/6 meses ~77 · Uso único 17 · Imediato 7 | Colocar na Fila de Cooldown (rodadas) ou bloquear até Descanso/fim de cena | Automático |
| **Custo Extra** | Texto livre: Vida (10 cartas), Ligação ≥ N, Cargas do Kit, PPs, Pontos de Prestígio/Vitória, Dados de Falácia, componentes, Almas | Mostrar como pré-requisito/custo; os de Vida e recursos de classe podem ser descontados com 1 clique | Sugerido |
| **Palavra Chave** | Utilidade 311 · Causar Dano 199 · Suporte 120 · Controle 105 · Redução de Dano 63 · … | Filtros e ícones; **não confiável** para mecânica (ex.: só 12 cartas marcadas "Efeito em Área", mas ~76 têm área) | Exibição |
| **Tipo** | Magia, Golpe, Ritmo, Ritual… | Magia → aciona o teste de Magia/Ruptura; Golpe/Disparo → ataque com arma; Ritmo → fila de ritmo do Bardo | Automático |

### Custos de Exaustão variáveis (precisam de tratamento especial)
- **"N por turno ativo"** (28 cartas) — carta **sustentada**: cobra a cada Turno enquanto estiver ativa (Invisibilidade, Tornado, Zona Temporal, Armadura de Sangue…).
- **"A/B por turno ativo"** (ex.: Corrente Relâmpago `3/1`, Raio Bola `4/2`, Tsunami `8/2`) — custo inicial + custo de manutenção.
- **"X"** (Até a Falha, Sepultura de Cristal, Ritmo Versátil) — o jogador escolhe o valor.
- **Por unidade**: "4 por Cadáver Invocado", "3 por Explosão", "1 Por Armadilha", "1 por cada ponto de Vida convertido".
- **Por tempo**: "1 Exaustão por hora" (Processo Alquímico, Mestre Cósmico).
- **Fórmula**: "Exaustão = Nível da Criatura Transformada".
- **Em etapas**: "2 ao marcar + 3 ao retroceder" (Retroceder).

---

## 3. Mecânicas encontradas no texto das cartas

Legenda de nível — **Auto**: a ferramenta faz sozinha · **Sugerido**: calcula/mostra e espera "Aplicar" · **Manual**: só exibe o texto/lembrete.

### 3.1 Dano (~205 cartas)

| Forma | Exemplos | Nível |
|---|---|---|
| Dados fixos: `1d6` (151 ocorrências), `2d6` (42), `3d6` (8), `1d4` (4), `2d4` (1) | Mordida, Raio, Bola de Fogo, Golpe Redemoinho | Sugerido (rola e propõe) |
| Dano fixo | Jab (1), Acorde Final (2 Verdadeiro por ritmo) | Sugerido |
| Dano + atributo | Lâmina de Chi `1d6+Foco`, Rajada de Chi `2d6+Foco`, Elbow Drop `1d6+2×Corpo`, Evocar Natureza `2d6+Alma` | Sugerido |
| Dano = outro valor | Capacetada / Pancada Corporal (= Bloqueio), Despedida Escarlate (= Vida máx.), Hemorragia (= Sangramento), Execução Extravagante (+ Prestígio) | Sugerido |
| Dano por acúmulo/recurso | Execução Celeste (1d6 por Cristal de Mana), Descarga Elétrica (1d6 por Carga), Liberar Superaquecimento, Corrente Cortante, Até a Falha (1d6 por 5 de Exaustão), Explosão Espectral (2d6 por alma) | Sugerido |
| Vários ataques separados | Serpente Flamejante (3 raios, alvos escolhidos), Descarregar Pente, JackPot (saca até errar o naipe) | Sugerido (um por alvo) |
| Em cadeia | Corrente Relâmpago (+1 Exaustão para pular a outro alvo a ≤3 m), Hidra Flamejante, Tiro Perfurante, Execução Celeste (sobra passa para outro alvo) | Sugerido |
| Dano por baralho de cartas | Ataque de Cartas (valor da carta = dano, naipe = tipo), Mão Quente | Manual (Apostador usa baralho físico) |
| Dano de arma | "Golpeia com a arma em mãos", Executar, Corte Giratório — o dano vem do **item** equipado | Sugerido (exige item na ficha) |
| Dano de zona/contínuo | Espinhos de Pedra, Tornado (por Rodada), Nevasca, Sol de Bolso, Raio Bola | Sugerido (lembrete no gatilho) |
| Execução instantânea | Abater Presa, Túmulo de Gelo (se Morrendo), Metalmorfose, Sepultura de Cristal, Uma Alma Por Outra | Sugerido (pede confirmação) |

**Bônus de dano condicionais** (passivas que a ferramenta pode lembrar ao rolar): +1d6 contra alvo Agarrado/Derrubado/Imóvel/molhado/presa/não humanoide, Furtivo, arma de 2 mãos, montaria, após movimento (Voadora), Modo Berserker, Rock Pesado, etc. — **Sugerido**: mostrar "possíveis bônus" como checkboxes.

### 3.2 Tipos de dano

Página *Tipos de Dano*: Corte, Perfuração, Impacto (Físico) · Queimadura, Congelamento, Elétrico (Elemental) · Verdadeiro (Especial).

Ocorrências nas cartas (~): Queimadura/Fogo 26 · Impacto 24 · Verdadeiro 23 · Perfuração 20 · Corte 17 · Elétrico 14 · Congelamento/Gelo 11 · Luz 2.
Também aparecem categorias amplas: **"dano físico"**, **"dano não físico"/"mágico"**, **"dano elemental"**, **"dano de Sangramento"**.
Tipo escolhido na hora: Disparo de Sangue, Lâmina de Chi, Clone das Sombras; tipo por clima: Evocar Natureza; tipo por origem: Sopro de Dragão.

### 3.3 Modificadores do ataque (~54)

| Mecânica | Exemplos | Nível |
|---|---|---|
| **Não pode ser esquivado** | Raio, Raio Congelante, Corte a Laser, Feixe Laser, Grave Pesado, Execução Celeste | Auto (desabilita Esquiva na resolução) |
| **Não pode ser evitado/resistido** | Onda de Calor, Ataque de Radiação, Ampliar Gravidade, Uma Alma Por Outra | Auto |
| **Golpe Limpo** (ignora Bloqueio, Esquiva e Reações de defesa) | Disparo Anti-Bunker, Disparo de Sangue em alvo Sangrando, Iaidô, Raio de Prata, Posicionar e Mirar, Puxar o pé, Invisibilidade | Auto quando incondicional; Sugerido quando depende de condição |
| **Golpe Crítico garantido / ampliado** | Caça Letal, Executar (Furtivo), Pisar (alvo Derrubado), Lâmina de Chi (Focado); críticos ao tirar valor máximo (Probabilidade Mortal, Precisão Pesada) | Sugerido |
| **Efeito do crítico por tipo** | Corte → Sangramento, Impacto → Atordoamento (citado em Ataques Letais) | Conferir a página *Golpe Crítico* no Notion antes de automatizar |
| Reação de defesa custa +1 | Estilo Imprevisível | Auto |

### 3.4 Cura e Vida (~50)

| Forma | Exemplos | Nível |
|---|---|---|
| Cura em dados | Sopro de Vida 2d6, Cura Magnética 1d6, Renascer das Cinzas 3d6, Ventos Revigorantes (área 5x5) | Sugerido |
| Cura fixa / por atributo | Emoção de Copas 2, Chi Regenerativo (= Foco), Armadura Quebrada (2× Bloqueio) | Sugerido |
| Cura no início do Turno (regeneração) | Regeneração, Vocal Suave, Hospedeiro Semeado, Acúmulo de Vigor, Descanso Protegido, Salada de Ervas | Sugerido (lembrete no gatilho) |
| Vida temporária | Refresco 1d6, Esteroides 2d6 | Sugerido (campo separado na ficha) |
| Vida máxima | Orgulho das Marcas (+2 por Cicatriz), Poder Ancestral, Relíquias das Caças, Ritual Antropofágico, Treino de Durabilidade | Auto (recalcular ficha) |
| Reviver / sair de Morrendo | Reanimar, Primeiros Socorros, Canção de Reavivamento, cartas de Morrendo (Fúria imortal, Passageiro do Destino, Espírito Inquebrável…) | Sugerido |
| Impedir cura / inverter | Anti Vida, Favorecer Morte, Espírito Inquebrável | Manual (Reação de terceiro) |
| **Vida como custo** | Hemomancia: Romper Veia, Corte de Sangue, Reconstruir Carne (4 por 1d6), Construto, Armadura de Sangue (por turno) | Auto (desconta) |
| Converter Vida ↔ Exaustão | Criar Sangue, Transfusão de mana, Receptáculo Vivente | Sugerido |

### 3.5 Exaustão (o "rework")

| Forma | Exemplos | Nível |
|---|---|---|
| Custo da carta | Propriedade *Custo em Exaustão* | Auto |
| **Reduzir Exaustão** (~31) | Concentrar Mana (1d6+Foco), Compartilhar Chi (aliado), Melodia Lenta (início do turno), Obelisco de Cristal (aura 2 m), Absorver Energia/Calor (ao receber dano), Acerto Motivador, Ar Puro, Esforço de Paus | Sugerido |
| **Aumentar Exaustão como efeito** | Até a Falha (eleva ao máximo), Hospedeiro Semeado, Hospedeiro Enraizado, Impacto na Alma (metade do dano vira Exaustão no alvo), Clone das Sombras (+5 temporário) | Sugerido |
| **Exaustão máxima** (~13) | Pacto das Sombras +5, Poder Ancestral +6, Relíquias +3, Consumir Almas +1d6, Treino de Resistência, Receptáculo Vivente | Auto (ficha) |
| **Pagar com outra coisa** | Prestígio (Movido pela Glória), Cooldown do Modo Berserker (Mana Furiosa), Cristal de Mana, Carga (Conversor Elétrico), Alma (Ritual Forçado), PP | Sugerido (escolher a fonte) |
| Custo zerado/reduzido | Feiticeiro Supremo (magias da origem não geram Exaustão), Personificação da Natureza, Musicista (−1 no 1º ritmo), Condensar Humidade | Auto se a passiva estiver na ficha |
| Exaustão no máximo → Ruptura | Regra do rework (Notes) | Auto (aviso + rolar Ruptura) |

### 3.6 Condições (31 no banco *Lista de Condições*)

Citações nas cartas (~): Cicatriz 25 · Derrubado 21 · Atordoamento 20 · Sangramento 20 · Molhado 16 · Morrendo 14 · Voando 13 · Tontura 12 · Furtivo 12 · Carga 12 · Resfriado 11 · Cegueira 10 · Congelado 9 · Conectado 8 · Queimando 8 · Agarrado 7 · Cristal de Mana 6 · Submerso 6 · Superaquecer 5 · Imobilizado 5 · Sufocando 4 · Envenenamento 3 · Motivação 2 · Corrente de Vento 2 · Paralisia, Chamas Sombrias, Amputado, Selamento, Ferimento Grave, Maldição de Morte 1 cada.

**Como as cartas aplicam condições:**

| Padrão | Exemplos | Nível |
|---|---|---|
| Aplica direto | Raio Congelante (+Resfriado), Fluxo Cortante (Molhado), Acorde Agudo (Tontura) | Sugerido |
| Com acúmulos | "Sangramento 2", "Queimadura x3", "Superaquecer +1", "Resfriamento +3", "Carga +2" | Sugerido (contador) |
| Teste de resistência → condição | Coronhada (falha: Atordoado / sucesso: Tonto), Ataque Debilitante, Túmulo de Gelo | Sugerido (botão de teste) |
| Condicional ao bloquear | Martelar o Ferro (não bloqueou: Tontura; bloqueou: Atordoamento) | Sugerido |
| Em área / todos em cena | Névoa Gélida, Raio Relâmpago e Trovão, Canção Viciante, Flash Bang | Sugerido |
| Em si mesmo (custo/efeito colateral) | Capacetada (Tontura), Sarcófago de Gelo (Congelado), Liquefação (Sangramento 2) | Sugerido |
| Remover (~23) | Cauterizar (todas não complexas → Queimadura por cada), Limpeza Completa, Luz Purificadora, Tratar Condição, Avante!!! (as que impedem agir) | Sugerido (escolher qual) |
| Imunidade | Olhos de Águia (Cegueira), Corpo Frio, Foco Imparável (Simples), Sangue Incontrolável, Guiado pelo Ódio (1ª por turno) | Auto (bloqueia/avisa) |
| Transferir / compartilhar / substituir | Corrente de Transferência, Infectar Sangue, Ritual de Ligação, Refresco (troca uma por Resfriado), Fogo Sombrio (Queimadura → Chamas Sombrias), 0 Absoluto (Resfriado → Congelamento) | Sugerido / Auto (substituições) |
| Gatilho a partir da condição | Alvo Vulnerável (Disparo livre quando alguém recebe condição negativa), Punição Gélida, Vantagem Elemental (dobro em Voando/Molhado) | Sugerido (lembrete) |

**Cadeias de condição** (precisam de aviso): Resfriado 3 acúmulos ou Molhado → Congelado; Resfriamento × Superaquecer se cancelam; Dano de Queimadura consome Resfriamento; Congelado sai ao receber dano não-Congelamento.

**Cicatriz** funciona como contador permanente (marcar/remover), não como condição de combate.

### 3.7 Testes (~56)

| Forma | Exemplos |
|---|---|
| Atributo + dificuldade fixa | Coronhada Corpo 8, Chão Congelado Destreza 8, Túmulo de Gelo 10, Raio Relâmpago e Trovão Destreza 10 |
| Dificuldade **N + atributo do usuário** | Romper Veia 8+Corpo, Controle da Mente 7+Mente, Chute Frontal 8+Corpo, Capacetada 6+Bloqueio |
| Dificuldade escalável | Corrente Circular 5+acúmulos, Vontade das Sombras = Ligação |
| Disputa (teste × teste) | Chute de Impulso (perdedor é empurrado 1+diferença), Mão Leve, Aparar (tem que igualar o valor do atacante) |
| Teste do usuário | Magia Rápida (Conhecimento 9), Vasculhar Memória, Desencarnar |
| Teste de acerto vs Esquiva | Regra geral da Esquiva; Invisibilidade |

Nível **Sugerido**: a ferramenta monta o teste (atributo, dificuldade já calculada) e mostra o resultado; quem decide é a mesa.

### 3.8 Alcance e Área (~76 com área)

Alcances do Notion: Corpo a Corpo 1 m · Médio 6 m · Longo 12 m · Em Cena · Universal · Si Mesmo · Movimento.

**Formatos de área encontrados no texto:**

| Formato | Como aparece | Exemplos |
|---|---|---|
| Quadrado NxN | `3x3` (11), `5x5` (8), `4x4`, `1x1` | Arremesso de Pedregulho, Poça de Sangue, Tornado, Golpe na Aterrizada |
| Área em m² | `25m2`, `16m2`, `4m2` (= 5x5, 4x4, 2x2) | Bola de Fogo, Erupção (centro 4 m² dano dobrado), Explosão |
| Raio ao redor do usuário | "em até 3 metros", "até 2m", "adjacentes a você", "em volta" | Terremoto, Liberar Superaquecimento, Descarga Elétrica, Corte Giratório, Domínio do Espadachim (3x3 com você no meio) |
| Raio ao redor do alvo/objeto | "a no máximo 6 m do alvo", "até 2 m do obelisco" | Hidra Flamejante, Obelisco de Cristal, Raio Bola, Crepitar Gelado |
| Linha (com largura) | "linha reta por até 6 m, largura 2 m", "linha de 2 m de largura", feixe até o fim da cena | Parede de Gelo, Foice de Vento, Feixe Laser / Emissão Amplificada (3 m) |
| Cone | "área em cone à sua frente" | Baforada do Dragão |
| Direção / leque | "alvos em até 4 m na direção escolhida", "tudo em uma direção" | Extinção Glacial, Lufada de Vento |
| Forma livre | "parede de até 12 m com o formato que decidir" | Parede de Fogo |
| N alvos | "os 2 inimigos mais próximos", "até 3 alvos à escolha", "até 3 personagens" | Grave Pesado, Descarga Direcionada, Mão Quente |
| Filtro por estado | "todos os inimigos molhados", "todo inimigo Queimando", "espíritos sem corpo" | Espinhos de Água, Punição Flamejante, Dispersar Espírito |
| Toda a cena | "todos em cena", "inimigos em cena" | Urro Furioso, Acorde Final, Música Ácida |

Área + alcance seguem a regra de *Níveis de Alcance*: a área pode ser posicionada em qualquer ponto dentro do alcance.
Ataque em área: Esquiva = sair da área com Reações de movimento.

### 3.9 Movimento (~47 próprio, ~16 forçado)

| Tipo | Exemplos | Nível |
|---|---|---|
| Ação de movimento extra/livre | Footwork, Movido pelo Ódio, Estilo Hoplomachus, Bater e Correr, Passo de Dança, Ordem de Marcha (aliados), Rolamento Tático (até cobertura) | Sugerido (concede "movimento livre") |
| Movimento dobrado / especial | Salto Potente (dobro, por cima de tudo), Passo da Ventania (dobro, ignora terreno), Propulsão, Impulso de Chi | Sugerido |
| Linha reta atravessando | Atropelar (dobro, empurra), Rolamento de Rocha (9 m), Avanço Cortante, Surf no Gelo | Sugerido (desenha a linha, lista quem é atravessado) |
| Teleporte / troca | Teletransporte (qualquer lugar da cena), Trocar Coordenadas, Troca Sombria, Mergulhar nas Sombras | Sugerido (clique no destino) |
| Interceptar | Deixa que eu te defendo, Não Vai Passar, Estilo Secutor | Manual + régua de alcance |
| Movimento imediato | Passo Luz | Manual |
| **Empurrar/puxar** | Chute Frontal (3), Empurrar e Puxar (3), Explosão (4, metade no sucesso), Empurrão Gravitacional (5 + colisão), Lufada (5), Tornado (puxa 1), Pilares (1), Sopro Potente (até o limite) | Sugerido (seta de direção + casas) |
| Colisão | Empurrão Gravitacional (2d6+Corpo a todos da colisão), Arremessar (1d6 ao bater) | Sugerido |
| Modificar deslocamento | Areia Movediça (metade), Poça de Sangue (metade), Peso da Água (metade), Chão Congelado (dobro, só linha reta), Imobilizado/Enraizar (zero) | Auto (recalcula as casas alcançáveis) |
| Voar/submergir | Voando: Asas de Dragão, Andar no Céu, Salto Potente; Submerso: Mergulhar na Terra | Auto (condição altera regras) |

### 3.10 Terreno, estruturas e zonas (~73)

| Tipo | Exemplos | O que a mesa precisa |
|---|---|---|
| Estruturas com "vida" | Muralha de Cristal (30), Muro de Pedra (30), Prisão de Cristal/Pedra (10 por parede), Prisão do Afogamento (10 não físico), Bolha de Restauração (15) | Objeto no mapa com HP e regra (bloqueia movimento/visão, reflete dano não físico) |
| Estruturas sem HP | Pilares de Pedra, Obelisco, Parede de Gelo, Muro, "estrutura de cristal/gelo/pedra" | Objeto no mapa com material (outras cartas interagem pelo material: Reciclagem de Cristais, Destruir Rocha, Moldador de Rochas, Crepitar Gelado) |
| Zonas persistentes | Poça de Sangue (fim do turno na área), Espinhos de Pedra (iniciar/terminar movimento), Chão Congelado (mover na área), Areia Movediça (turnos parado), Cortina de Fumaça (cego dentro), Tornado, Parede de Fogo (atravessar) | Área pintada no mapa + gatilho (ver 3.13) |
| Efeito em toda a cena | Criar Chuva, Névoa Gélida, Dimensão de Cristal, Dimensão de Sombras, Florescer de Paz, Zona Temporal, Sol de Bolso | "Clima/estado da cena" no topo |
| Armadilhas | Armadilhas Cortante/Perfurante/Concussão/Explosiva/Inflamável, Implantação Rápida, Implantar Armadilha | Objeto oculto (só mestre vê) com gatilho e dificuldade para perceber |
| Cobertura / posição | Tomar a Frente, Rolamento Tático, Descanso Protegido, Disparo Anti-Bunker (ignora cobertura) | Manual (o mestre julga) |

### 3.11 Invocações, clones e companheiros (~27)

Reflexo de Cristal (cópia, 10 de vida), Reflexo Gélido (some com qualquer dano), Reflexos Vivos (3 clones de luz), Clone das Sombras,
Evocar Sombra, Evocar Espírito, Evocar Espírito Animal, Levantar Cadáver, Construto de Sangue, Fúria Astral (forma astral),
Companheiro Animal / Mestre de Matilha, Familiar, Montaria, Quimera.

O que a mesa precisa: **criar token vinculado ao dono** (ações próprias limitadas — ex. "mover 3 m e atacar 1d6"), vida simples ou
"some ao receber dano", e Exaustão que **soma no dono** (Marionete de Cristal, Mago Mestre de Familiares).

### 3.12 Economia de Ações e Reações (~39)

| Forma | Exemplos |
|---|---|
| +Ação | Estilo Dimachaerus (1º golpe), Gerador de Pedras, Massacre (após matar), Apostar no Destino, Surto de Adrenalina |
| +Reação | Estilo Tharex, Não Posso Perder (+2), Recuperar Fôlego (recupera 2), Ordem Rápida (dá Reação a aliado), Caminho da Honra |
| Turno extra | Surto de Combate, Acelerar Tempo (outro alvo), Zona Temporal |
| Converter | Otimizar Tempo (1 Ação → 2 Reações) |
| Atacar com Reação | Sequência, Sequência Mortal, Contra Golpe, Estilo Javali, Aparar e Cortar, Domínio do Espadachim |
| Ações Livres | Fire in the Hole, Saque Rápido, Substituição Veloz, Pente Rápido, Golpe de Ar |
| Perder Ação/Turno | Provocação Sonora (perde a próxima Ação), Enrolar (perde turnos), Primeiros Socorros (usuário sem Reações) |
| −Reação | Estilo Murmillio (−1), Resfriado (condição) |

Nível: **Auto** para os contadores (+1/−1 no recurso), **Sugerido** para conceder o efeito quando o gatilho acontece.

### 3.13 Defesa (~83)

Bloqueio +N (Vocal Potente +3, Corpo de Pedra +5 no próximo ataque, Resistência Vitoriosa, Plot Armor, Armadura de Cristal), **Bloqueio Perene**
(Pelagem de Urso +3; Armadura de Músculos, Armadura de Chi, Escamas Eternas, Armadura de Sangue aplicam atributo sem Reação),
Esquiva +N (Melodia Acelerada, Pé de Valsa, Música Dançante), esquiva garantida (Armadura de Vento, Esquiva Vitoriosa),
anular dano (Sacrificar Escudo, Dor Ignorada, Indestrutível 1 em 6, Sarcófago de Gelo), refletir (Espelho de Cristal/Diamante, Muralha),
redução fixa/em dados (Absorver Energia −2, Pele de Cristal −1d6, Caçador Resistente −1d6), redução 50% (Escamas de Dragão, Descensão Parcial, Aterramento),
imunidade a tipo (Corpo de Fogo, Corpo de Vento, Congelamento Temporal), redirecionar (Escudo Humano, Deixa que eu te defendo, Ritual de Ligação, Memórias de Dor),
reação de defesa nova (Aparar).

Nível: **Auto** para valores permanentes na ficha; **Sugerido** para "próximo ataque" e reações.

### 3.14 Duração e sustentação

| Forma | Exemplos |
|---|---|
| Sustentada por custo a cada Turno ("por turno ativo") | Invisibilidade, Tornado, Raio Bola, Zona Temporal, Florescer de Paz, Brain Net |
| Até o fim da cena / combate / próximo Descanso / dia | Pele de Árvore, Incendiar Arma, Discurso na Fogueira, Banquete |
| "Pelo próximo ataque" / "próximos 2 ataques" | Corpo de Fogo, Corpo de Pedra, Mão de Pedra, Armadura de Vento |
| N Rodadas / 1 Turno | Ataque Debilitante (1 Rodada), Chutar Areia, Relâmpago (cego 1 Turno), Atrasar Impacto (3 Turnos) |
| Enquanto estiver na Fila de Cooldown | Vocal Suave, Ritual de Limpeza, ritmos do Bardo |
| **Cooldown como cronômetro/recurso** | Modo Berserker (sobe e desce com ações), Estado de Foco (só anda ao sofrer dano/falhar) |
| Efeito atrasado | Rajada de Chi (dispara no próximo Turno), Tsunami (3 Rodadas para formar), Atrasar Impacto |
| Uso único / por cena | Fúria Inacabável, Manter Prestígio, Vitória Mantida |

### 3.15 Gatilhos (o que deve gerar lembrete)

- **Início do Turno**: Regeneração, Melodia Lenta, Vocal Suave, Chi Regenerativo, Presença Pura, Footwork, Mão Quente (dano), Passageiro do Destino, Congelado (teste).
- **Fim do Turno**: Calma Gradual, Fúria Ociosa, Poça de Sangue (quem termina na área), Apostar no Destino.
- **Início da Rodada**: Deus do Sangue (Sangramento em todos), Criar Chuva (Molhado), Dimensões de Sombra.
- **Fim da Rodada**: Fila de Cooldown, reset de Ações/Reações (regra geral).
- **Ao receber dano**: Absorver Energia, Acúmulo de Tensão, Memórias de Dor, Guerreiro Empático (aliado), Estado de Foco.
- **Ao acertar / crítico / matar**: Acerto de Rastreio, Acerto Motivador, Acerto Revigorante, Sequência Mortal, Massacre, Caça Revigorante, Bater e Correr.
- **Ao mover**: Caitar (Disparo livre), Eletricidade Estática, Estilo da Espada Dançante, Ordem de Marcha.
- **Ao usar carta de certo tipo**: Cristalizar (qualquer Magia em cena), Marca da Fênix, Alma Musical, Dança das Lâminas (ritmo).
- **Ao entrar em Morrendo / chegar a 0**: 16 cartas de modo Morrendo.
- **Quando outro age**: Alvo Vulnerável, Anti Vida, Não Vai Passar, Estilo Secutor, Domínio do Espadachim.

### 3.16 Recursos próprios de classe (contadores na ficha)

| Recurso | Classe/origem | Cartas que citam (~) |
|---|---|---|
| Ligação | Cultista / Pactos | 43 |
| Almas (livres / no recipiente / absorvidas) | Necromancia | ~10 (o filtro automático mistura com o atributo Alma) |
| Ritmos ativos / Músicas | Bardo | 26 |
| Cooldown do Modo Berserker | Berserker | 17 |
| Estado Focado | Monge | 16 |
| Cargas do Kit (Médico, Forja) | Médico / Forjador | 15 |
| Pontos de Prestígio | Gladiador | 10 |
| Pontos de Vitória | Combatente | 9 |
| Presa marcada | Caçador | 9 |
| Dados de Falácia | Diplomata | 7 |
| PP (Pontos de Prática) | Enfeitiçado | 6 |
| Postura ativa | Lutador | 6 |
| Carga / Cristal de Mana / Superaquecer / Resfriamento | magias elementais (são condições com acúmulo) | — |
| Blood Pool | Hemomancia | 2 |
| Absorção | Infernal | 2 |
| Baralho de Apostador (cartas fora/na mão) | Apostador | ~24 |

A ficha da mesa precisa de **"contadores livres"** (nome + valor + máximo) para não ter que programar cada classe.

### 3.17 Fora de combate (só exibir)

Receitas e criação (32), Línguas (7), sentidos (Visão Infra-vermelho, Raio-x, Sentido Magnético…), Descanso (66), Aprender (4),
evoluções de criação de personagem, Treinamentos (alteram a ficha, não a mesa).

---

## 4. Inconsistências encontradas (vale corrigir no Notion antes de estruturar)

1. **Site não lê o custo das cartas.** O Notion renomeou *Custo em Energia* → *Custo em Exaustão*, mas `scripts/sync-notion.js`
   ainda mapeia `"Custo em Energia": "custo_em_energia"`. Hoje o custo cai em `extras` e o catálogo do site (`public/js/db.js`) mostra custo vazio.
2. ~~**"Exaustão" virou nome de atributo e de condição ao mesmo tempo.**~~ Resolvido em 21/11: as condições *Exaustão* e *Exaustão Avançada* foram excluídas (Lixeira do Notion). Ainda citam elas: a carta "Até a Falha" ("Entra em Exaustão") e a condição Envenenamento (toxina Metais Pesados).
3. **Nomes de condição variam no texto:** Queimadura (dano) × Queimando (condição) × "Queimadura x3"; Imóvel × Imobilizado; Congelamento × Congelado; Resfriado × Resfriamento; Sangrando × Sangramento; Cegos × Cegueira; Tonto × Tontura; Atordoado × Atordoamento. "Condição Simples" no texto × Nível "Normal" no banco.
4. **Tipos de dano fora da lista oficial:** "Fogo", "Gelo", "Luz", "dano mágico", "não físico"; Cortante/Corte e Perfurante/Perfuração alternam.
5. **Unidades de área misturadas:** `NxN`, `m²` (25 m², 16 m², 4 m²), "metros", "espaços" e "casas".
6. **Atributos que não existem:** "Técnica" (Terremoto, Euforia Flamejante, Corpo de Pedra) e "Habilidade" (Poder Ancestral) — provavelmente nomes antigos de Destreza.
7. **Alcance "Si Mesmo" em cartas que afetam outros** (10 de Ação/Reação): Armadura de Vento ("em volta do alvo"), Avante!!!, Executar, Espelho de Cristal…
8. **Magias de Ação/Reação sem custo de Exaustão** (8): Execução Celeste, Descarga Elétrica, Consumir Almas, Ar Puro, Andar no Céu, Absorver Corrente, Manipulação de Almas, Construto de Sangue — conferir se é intencional.
9. **Modo de Uso não bate com o texto:** Corpo de Pedra (Magia/Reação, mas a 1ª parte é passiva), Mão Parceira (Evolução com alcance Médio), Ar Puro (Reação, mas o texto é passivo).
10. **Cooldown com valores múltiplos** (Trabalho na Forja `2h/4h/8h`, Atrasar Impacto `Uso Livre/3 Rodadas`) — o campo precisaria indicar qual vale em combate.
11. **Termos alternativos:** "Acerto Limpo" (Posicionar e Mirar) × Golpe Limpo; "acerto crítico" × Golpe Crítico.
12. **5 cartas "(Incompleto)"**: Criar Quimera, Quimerismo Avançado, Lealdade ao Criador, Mestre de Feras, Construto de Sangue.

---

## 5. O que o mapeamento sugere para o desenho (para discutir)

- Uma carta ativa na mesa = **lista de efeitos**. Os blocos que cobrem a grande maioria dos casos:
  `alcance` · `área (formato + tamanho)` · `alvos (quantidade / filtro)` · `teste (atributo + dificuldade)` ·
  `dano (dados + bônus + tipo)` · `cura` · `exaustão (±)` · `condição (± acúmulos)` · `movimento (próprio/forçado, distância, direção)` ·
  `criar (estrutura/zona/invocação)` · `defesa (bloqueio/esquiva/anular, duração)` · `recurso de classe (±)` · `duração/sustentação`.
- **Formatos de área a suportar:** quadrado NxN, raio a partir do usuário, raio a partir de um ponto/alvo, linha com largura, cone, forma livre, "todos em cena" e "N alvos".
- **Gatilhos a suportar:** início/fim de Turno, início/fim de Rodada, ao receber dano, ao acertar/critar/matar, ao mover, ao entrar em Morrendo, entrar/sair/terminar o turno em zona.
- Passivas que mudam números (Bloqueio, Esquiva, Reações, Vida/Exaustão máx., atributos) entram como **modificadores da ficha**; as condicionais viram **lembretes** na hora de rolar.
- Tudo que envolve julgamento (cobertura, ilusões, interceptar, "feito simples", Apostador com baralho físico) fica **Manual**: a ferramenta só exibe o texto e oferece régua/área livre.
