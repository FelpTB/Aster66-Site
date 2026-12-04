# Mesa Aster66 — Desenho do Sistema

Versão 0.1 · 21/11/2026 · base: regras do Notion (Sumário › Conceitos, Funcionamento, Condições, rework da Exaustão em *Notes*)
e o [mapeamento das 734 cartas](mapeamento-cartas.md).

> **Ideia central:** a mesa implementa as **mecânicas** do sistema (mover, alcance, área, teste, dano, defesa, cura, Exaustão,
> condições, duração…). Uma carta é só uma **receita pronta** que combina essas mecânicas. Enquanto as cartas não forem
> cadastradas, qualquer jogada é montada na hora pelo **Construtor de Ação**, com os mesmos blocos. Quando as cartas
> estiverem prontas, elas apenas preenchem o Construtor automaticamente.

---

## 1. Princípios

1. **Mostra, sugere, não decide.** Toda jogada vira uma **Proposta** (alcance desenhado, alvos marcados, dados rolados,
   condições sugeridas). Nada muda na ficha até alguém clicar **Aplicar**. Qualquer número da proposta pode ser editado.
2. **Três níveis de automação**
   - **Automático** — contabilidade sem julgamento: reset de Ações/Reações, Fila de Cooldown, derivados da ficha
     (Reações, Esquiva, Exaustão máx.), custo fixo de Exaustão, recursos gastos.
   - **Sugerido** — regra com espaço para o mestre: movimento, área, alvos, testes, dano, defesa, condições, gatilhos.
   - **Manual** — interpretação: "Realizar um Feito", cobertura, ilusões, interceptação. A mesa só oferece régua, área livre e texto.
3. **Tudo tem desfazer.** O estado é uma sequência de eventos; desfazer remove o último grupo aplicado.
4. **Regras em um lugar só.** Valores do Notion (alcances, tabelas, fórmulas) ficam num único arquivo de regras.
   Mudou no Notion → muda em um lugar.
5. **Funciona sem as cartas.** O núcleo não conhece nenhuma carta; cartas são dados.

---

## 2. Regras do Notion que o núcleo implementa

| Regra | Valor usado | Fonte |
|---|---|---|
| Escala da grade | **1 quadrado = 1 m** | Níveis de Alcance |
| Distância | **Chebyshev** (diagonal conta 1). Confirmado por "Corpo a Corpo = 1 m (adjacente)" e Domínio do Espadachim ("3x3 com você no meio") | Níveis de Alcance / cartas |
| Alcances | Si Mesmo 0 · Corpo a Corpo 1 · Médio 6 · Longo 12 · Em Cena ∞ (na cena) · Universal ∞ · Movimento = deslocamento do usuário | Níveis de Alcance |
| Área | Posicionada em qualquer ponto dentro do alcance da carta | Níveis de Alcance |
| Iniciativa | Maior **Mente** primeiro; empate decidido pelos jogadores (arrastar na lista) | Funcionamento |
| Ações | Base 1 por Turno; Turno termina quando as Ações acabam | Ação |
| Reações | Tabela por Destreza: 0→2, 1→3, 2→3, 3→4, 4→4, 5→5 (= 2 + ⌈Destreza/2⌉) | Reação |
| Reset | Fim da Rodada: Ações e Reações voltam ao total; Fila de Cooldown anda 1 | Funcionamento |
| Ordem de Reações simultâneas | Maior Destreza primeiro; empate no d6; Reação invalidada é perdida | Reação |
| Deslocamento | 3 m base. Ação de movimento com Reação = 1× deslocamento; com Ação = 2× | Deslocamento / Ação |
| Hierarquia de tempo | Descanso → Ação → Reação → Ação Livre (pode pagar com um tempo maior) | Hierarquia de Tempo |
| Teste | 2d6 + atributo contra dificuldade. **Vantagem:** rola 3, escolhe 2 | Vantagem |
| Resultados excepcionais | 1+1 → condição Desânimo · 6+6 → Motivação (em qualquer teste) | Resultados Excepcionais |
| Esquiva | 6 + Destreza (+ itens/cartas). Atacante faz teste de acerto; precisa **superar** a Esquiva. Em área: sair da área com Reações de movimento | Esquiva |
| Bloqueio | Reação Bloquear reduz o dano pelo Bloqueio. **Bloqueio Perene** reduz sempre, sem Reação | Bloqueio |
| Golpe Limpo | Ignora Bloqueio, Esquiva e Reações de defesa. Ocorre se o alvo não tem Reações (o Perene ainda vale) ou se um efeito o força (o Perene não vale) | Golpe Limpo / Bloqueio |
| Golpe Crítico | Dano rolado no máximo; efeito que força (dano = máximo, sem rolar); dados repetidos no teste de acerto contra Esquiva/Aparar. Aplica o **efeito crítico do tipo de dano** | Golpe Crítico |
| Dano Verdadeiro | Ignora Bloqueio e reduções (a Esquiva ainda anula). Crítico: −1d6 de Vida máxima | Dano Verdadeiro |
| Vida 0 | Jogador: condição **Morrendo** (marca 1 Cicatriz; dano vira Cicatriz, 2 no crítico; não age nem reage; sai ao terminar o Turno com Vida > 0). NPC: abatido (decisão do mestre) | Vida / Morrendo |
| Exaustão | Começa em 0, máximo **12 + Alma**. Custo de carta soma. No máximo, cada ponto excedente vira 1 dado de Ruptura | Rework (Notes) |
| Carta de Magia | 2d6 + atributo escolhido; **dificuldade = Exaustão atual**. Sucesso / Fracasso (+Ruptura) / 6+6 (custo subtrai) / 1+1 (falha a carta, +Ruptura). Empate = sucesso | Rework (Notes) + decisão 21/11 |
| Teste de acerto | 2d6 + **atributo à escolha do jogador**, justificado pelo RP (a mesa pergunta qual; sem padrão fixo) | Decisão 21/11 |
| Vida temporária | Aumenta **ao mesmo tempo a Vida atual e a Vida máxima** enquanto durar. Ao acabar, a máxima volta e a atual fica limitada à nova máxima | Decisão 21/11 |
| Dado de Ruptura (1d6) | 1 Cicatriz · 2 Atordoamento · 3 −1 atributo permanente · 4 destrói item · 5 2d6 Dano Verdadeiro · 6 −1d6 Vida máxima | Rework (Notes) |
| Efeito crítico por tipo | Corte → Sangramento ×2 · Queimadura → Queimando ×2 · Verdadeiro → −1d6 Vida máx. · (Perfuração, Impacto, Congelamento, Elétrico: ler as páginas) | Tipos de Dano |

Todas essas constantes ficam em `regras.js` (§4).

---

## 3. Conceitos do modelo

```
Sessão ──┬── Cena (mapa, modo, rodada, ordem de turnos, estado da cena)
         │     ├── Combatentes (tokens com ficha de combate)
         │     ├── Objetos/Estruturas (paredes, pilares, armadilhas…)
         │     ├── Zonas (áreas persistentes com gatilhos)
         │     └── Efeitos Ativos (sustentados, atrasados, com duração)
         └── Registro de Eventos (tudo que aconteceu; base do desfazer e da sincronização)
```

### 3.1 Combatente (token)

| Campo | Descrição |
|---|---|
| `id`, `nome`, `imagem`, `cor` | Identidade visual |
| `tipo` | `jogador` · `npc` · `invocacao` · `objeto-vivo` |
| `lado` | `aliado` · `inimigo` · `neutro` (filtros "todos os inimigos", "aliados") |
| `dono` | usuário que controla (jogador) ou mestre; invocações apontam para o combatente criador |
| `origem` | referência à ficha (`fichas_jogador.ficha_site`) ou criatura (`aster.criaturas`), ou nenhuma (token rápido) |
| `pos`, `tamanho` | célula ocupada (x,y) e tamanho em células (1 = 1×1, 2 = 2×2…) |
| `atributos` | Corpo, Mente, Alma, Destreza, Conhecimento, Foco (base, copiados da ficha) |
| `derivados` | calculados: Vida máx., Exaustão máx., Reações, Ações, Esquiva, Bloqueio, Bloqueio Perene, Deslocamento |
| `recursos` | Vida atual, Exaustão, Ações restantes, Reações restantes, Cicatrizes. Vida temporária entra como **modificador** de Vida máxima com duração + o mesmo valor somado à Vida atual |
| `condicoes[]` | `{ nome, acumulos, fonte, duracao }` |
| `modificadores[]` | `{ alvo: "Bloqueio", valor: +3, duracao, fonte }` — de cartas, itens, condições, buffs |
| `cartas[]` | `{ ref, estado: pronta / cooldown N / ativa / bloqueada-ate-descanso / usada-na-cena }` |
| `contadores[]` | contadores livres: `{ nome: "Ligação", valor, max }` — cobre todos os recursos de classe |
| `notas` | texto livre do mestre |

**Derivados** são recalculados sempre (nunca editados direto): `valor = base + Σ modificadores ativos`. Assim um "+3 Bloqueio
até o fim da cena" some sozinho quando a duração acaba.

### 3.2 Objeto / Estrutura

`{ id, nome, celulas[], material (pedra/gelo/cristal/madeira/sangue/…), vida?, bloqueiaMovimento, bloqueiaVisao,
refleteNaoFisico, oculto (só mestre vê — armadilhas), dono, duracao }`

O material importa: várias cartas interagem com "estrutura de gelo/cristal/pedra".

### 3.3 Zona

`{ id, nome, celulas[], gatilhos[], visual (cor/padrão), dono, duracao }`

Gatilhos possíveis: `ao entrar`, `ao sair`, `ao iniciar/terminar movimento dentro`, `ao terminar o Turno dentro`,
`ao atravessar`, `início da Rodada`. Cada gatilho carrega **efeitos** (os mesmos blocos do §5) ou um lembrete.
Exemplos: Poça de Sangue, Espinhos de Pedra, Chão Congelado, Cortina de Fumaça, Tornado.

Modificadores de terreno ficam na zona: `custoMovimento ×2`, `metade do deslocamento`, `só linha reta`, `bloqueia`.

### 3.4 Efeito Ativo

Qualquer coisa que continua depois da jogada:

| Tipo | Exemplo | Comportamento |
|---|---|---|
| Sustentado | Invisibilidade, Tornado ("N por turno ativo") | No início do Turno do dono: **"Pagar N de Exaustão para manter?"** Sim/Encerrar |
| Com duração | +1 Esquiva até o fim da cena; Atordoado 1 Rodada | Expira sozinho no marco definido |
| Atrasado | Rajada de Chi (próximo Turno), Tsunami (3 Rodadas) | Dispara a Proposta no marco definido |
| Por uso | "pelo próximo ataque", "próximos 2 ataques" | Consome 1 carga quando o evento acontece |

**Marcos de duração:** `fim do Turno do dono` · `início do próximo Turno do dono` · `N Rodadas` · `fim da Rodada` ·
`fim do combate` · `fim da cena` · `próximo Descanso` · `enquanto na Fila de Cooldown` · `enquanto pagar` · `N usos`.

---

## 4. Arquitetura

Segue o padrão do site: **JS puro, sem build**, scripts com IIFE, dados do Supabase. Nova página `public/mesa.html`.

```
public/js/mesa/
  regras.js        Constantes e fórmulas do Notion (§2). Sem DOM.
  dados.js         Rolagem: "2d6+3", vantagem (3 escolhe 2), máx/mín, detecção de pares (1+1, 6+6, repetidos).
  geometria.js     Grade, distância Chebyshev, linha (Bresenham), células alcançáveis (BFS com custo), formas de área.
  estado.js        Modelo (§3) + aplicarEvento(estado, evento) + derivados. Sem DOM.
  efeitos.js       Os blocos de mecânica (§5): cada um sabe PROPOR e gerar EVENTOS.
  resolucao.js     O fluxo de uma jogada (§6): custo → alvos → teste → defesa → dano → condições → gatilhos.
  turnos.js        Combate: iniciativa, Turno, Rodada, gatilhos de marco, Fila de Cooldown, durações (§7).
  gatilhos.js      Lembretes e efeitos disparados por marcos e eventos (§8).
  mapa.js          Desenho em <canvas>: grade, tokens, objetos, zonas, sobreposições (alcance, área, caminho). Zoom/arrastar.
  ui-*.js          Painéis: iniciativa, ficha do token, barra de ações, Construtor de Ação, proposta, registro.
  sync.js          Salvar/carregar (local e Supabase) e tempo real (§10).
```

Os módulos `regras`, `dados`, `geometria`, `estado`, `efeitos`, `resolucao` e `turnos` **não tocam no DOM**. Isso permite testar as regras
isoladamente (dá para rodar em Node com um teste simples) e trocar a interface sem mexer nas regras.

### Registro de eventos (o coração do desfazer e do multiplayer)

Toda mudança é um **evento** pequeno e explícito:

```js
{ seq: 42, grupo: "g17", autor: "mestre", tipo: "vida", alvo: "tok3", de: 18, para: 11, motivo: "Raio (1d6=4) + crítico" }
{ seq: 43, grupo: "g17", tipo: "condicao", alvo: "tok3", nome: "Sangramento", acumulos: +2, motivo: "crítico de Corte" }
{ seq: 44, grupo: "g17", tipo: "recurso", alvo: "tok1", campo: "exaustao", de: 4, para: 6 }
```

- **Aplicar** uma Proposta gera um **grupo** de eventos.
- **Desfazer** reverte o último grupo (cada evento guarda `de` e `para`).
- O **Registro** que os jogadores leem é gerado dos eventos (`motivo`).
- Na sincronização, só os eventos trafegam.

Tipos de evento (fechados, ~15): `mover`, `vida`, `vidaExtra`, `recurso` (exaustão, ações, reações, cicatrizes, contadores),
`condicao`, `modificador`, `carta` (estado/cooldown), `efeitoAtivo` (criar/encerrar), `objeto`, `zona`, `token` (criar/remover/editar),
`turno` (iniciar combate, próximo turno, nova rodada, ordem), `rolagem` (só registro), `nota`.

---

## 5. Os blocos de mecânica (vocabulário)

Uma **Ação** (montada na hora ou vinda de uma carta) tem este formato:

```js
{
  nome: "Raio Congelante",
  tempo: "Acao",                 // Acao | Reacao | Livre | Movimento | Descanso | Morrendo
  custo: { exaustao: 4, vida: 0, contadores: { "Ligação": 0 }, extra: "texto livre" },
  tipoCarta: "Magia",            // Magia aciona o teste de Magia/Ruptura
  cooldown: { rodadas: 0 } ,     // ou { usoUnico: true } | { ateDescanso: true } | { porCena: 1 }
  alvo:  { alcance: "Medio", area: null, quem: "um", filtro: "qualquer" },
  efeitos: [
    { bloco: "ataque", defesa: ["bloquear"], naoEsquivavel: true,
      acerto: [ { bloco: "dano", dados: "1d6", tipo: "Congelamento" },
                { bloco: "condicao", nome: "Resfriado", acumulos: 1 } ] }
  ],
  sustentado: null,              // ou { custoPorTurno: 3 }
  texto: "texto original da carta (sempre exibido)"
}
```

### 5.1 Lista de blocos

| Bloco | Parâmetros | O que propõe | Cobre (mapeamento) |
|---|---|---|---|
| **alvo** | `alcance` · `area` (§5.2) · `quem`: um / N / todos na área / todos em cena / N mais próximos · `filtro`: aliado, inimigo, qualquer, com condição X, sem corpo… · `incluiUsuario` | Desenha alcance e área; marca alvos válidos; o usuário confirma/ajusta | 3.8 |
| **teste** | `quem`: alvo / usuário / disputa · `atributo` (ou "à escolha") · `dificuldade`: número ou expressão (`8 + usuario.Corpo`, `5 + acumulos("Corrente de Vento")`) · `vantagem` · `sucesso: [blocos]` · `falha: [blocos]` | Botão "Rolar teste" com a dificuldade calculada; mostra resultado e ramo | 3.7 |
| **ataque** | `acertoAtributo` · `defesa` permitida (esquivar/bloquear/aparar) · `naoEsquivavel` · `golpeLimpo` · `critico: "forcado"` · `acerto: [blocos]` · `erro: [blocos]` | Fluxo de defesa por alvo (§6.3) | 3.3 |
| **dano** | `dados` · `bonus` (expressão) · `tipo` · `porAcumulo` · `multiplicador` | Rola, detecta crítico, aplica reduções, mostra conta | 3.1 / 3.2 |
| **cura** | `dados` · `bonus` · `temporaria: { duracao }` (soma na Vida atual e na máxima até expirar) · `maxima: ±N` (permanente) | Rola e propõe | 3.4 |
| **exaustao** | `delta` (expressão, ± ) · `maxima: ±N` | Propõe; avisa estouro → Ruptura | 3.5 |
| **condicao** | `nome` · `acumulos` (±) · `duracao` | Propõe; avisa imunidades e cadeias (§9) | 3.6 |
| **removerCondicao** | `quantas` · `nivel`: simples/complexa/qualquer · `quais` | Lista as condições do alvo para escolher | 3.6 |
| **mover** | `quem`: usuário / alvo · `modo`: livre / linha / salto / teleporte / trocar / empurrar / puxar / direção · `distancia` · `atravessa` · `ignoraTerreno` · `colisao: [blocos]` | Desenha destinos possíveis ou a trajetória; para em obstáculos e propõe colisão | 3.9 |
| **modificador** | `atributo` (Bloqueio, Esquiva, Reações, Deslocamento, Dano, atributo base…) · `valor` · `duracao` | Mostra antes/depois | 3.12 / 3.13 |
| **recurso** | `campo`: ações / reações / cicatrizes / contador · `delta` | Propõe | 3.12 / 3.16 |
| **criar** | `estrutura` (§3.2) / `zona` (§3.3) / `invocacao` (token com ficha mínima e dono) · forma · propriedades | Prévia no mapa para posicionar | 3.10 / 3.11 |
| **efeitoAtivo** | `duracao` / `custoPorTurno` / `atraso` · `blocos` | Registra; cobra/dispara nos marcos | 3.14 |
| **execucao** | condição (`vida <= X`, `Morrendo`) | Pede confirmação explícita | 3.1 |
| **lembrete** | `texto` · `quando` | Só mostra na hora certa | o resto |

**Expressões** (para dificuldade, bônus, delta): mini-linguagem segura, sem `eval`, com números, `+ - * /`, `metade()`,
dados (`1d6`) e referências: `usuario.Corpo`, `alvo.Bloqueio`, `usuario.Vida`, `acumulos("Cristal de Mana")`,
`contador("Prestígio")`, `X` (valor escolhido na hora).

### 5.2 Formas de área

Todas viram uma lista de células na grade (Chebyshev):

| Forma | Parâmetros | Exemplos |
|---|---|---|
| `quadrado` | lado N (N×N). Ímpar: centro na célula; par: canto escolhido | 3x3, 5x5, 4x4 (16 m²), 25 m² = 5x5 |
| `raio` | r a partir do **usuário** ou de um **ponto/alvo** (= quadrado 2r+1) | "todos em até 3 m", "adjacentes", "até 2 m do obelisco" |
| `linha` | comprimento, largura, a partir do usuário numa direção (8 direções ou livre com Bresenham) | Parede de Gelo 6×2, Foice de Vento, Feixe Laser até o fim do mapa |
| `cone` | comprimento (células à frente com desvio lateral ≤ distância) | Baforada do Dragão |
| `livre` | pintar células até um máximo | Parede de Fogo (12 m, formato livre) |
| `cena` | todas as células | Nevasca, Névoa Gélida |
| `nAlvos` | N alvos escolhidos ou os N mais próximos | Grave Pesado, Descarga Direcionada |

Uma área com "núcleo" (Erupção: centro 2x2 recebe o dobro) é uma área com **sub-área** que aplica um multiplicador.

---

## 6. Fluxo de uma jogada (resolução)

```
 1. Escolher a jogada ──► carta, ação básica (Mover, Golpear, Agarrar, Feito) ou Construtor de Ação
 2. Verificar tempo   ──► tem Ação/Reação? é o Turno dele? (Hierarquia de Tempo) — aviso, não bloqueio
 3. Custo             ──► Exaustão (+ estouro → Ruptura), Vida, contadores, Cooldown
 4. Teste de Magia    ──► só Tipo = Magia: 4 resultados do rework
 5. Alvo e área       ──► desenha alcance; posiciona área; marca alvos
 6. Por alvo:
      6a. Teste de resistência (se houver) → ramo sucesso/falha
      6b. Defesa (se for ataque) → §6.3
      6c. Dano → §6.4      6d. Cura / Exaustão / condições / modificadores / movimento
 7. Gatilhos          ──► "ao receber dano", "ao acertar crítico", "ao matar"… viram lembretes ou novas propostas
 8. PROPOSTA          ──► painel com tudo calculado e editável, por alvo
 9. Aplicar           ──► gera o grupo de eventos; registra; atualiza Fila de Cooldown
```

Os passos 2 a 7 **não alteram nada**: só montam a Proposta.

### 6.1 Ações básicas (sem carta)

| Ação | Tempo | O que a mesa faz |
|---|---|---|
| **Mover** | Reação (1× desloc.) ou Ação (2×) | §6.2 |
| **Golpear** | Ação | Ataque com a arma em mãos (dano do item ou digitado) |
| **Disparar** | Ação | Igual a Golpear, à distância (alcance da arma) |
| **Agarrar** | Ação | Alvo Corpo a Corpo recebe Agarrado |
| **Usar item** | Ação/Reação | Lembrete com texto do item; Construtor se tiver efeito |
| **Bloquear / Esquivar** | Reação | Só dentro do fluxo de defesa |
| **Realizar um Feito** | Ação ou Reação | Campo de texto + teste opcional + qualquer bloco. **Manual** |
| **Encerrar Turno** | — | Avança o Turno |

### 6.2 Movimento

- Ao selecionar o próprio token: **verde** = alcançável com 1 Reação (desloc.), **amarelo** = com 1 Ação (2× desloc.).
  Com mais Reações, dá para mostrar até onde chega somando-as (útil para a Esquiva em área).
- Caminho por **BFS com custo**: paredes bloqueiam; zonas com custo ×2; Imobilizado/Congelado = 0; Voando ignora chão;
  "só linha reta" restringe as direções.
- O jogador arrasta; a mesa mostra **custo** ("−1 Reação"). Soltar fora do alcance é permitido (fica marcado no registro).
- **Movimento livre** concedido por carta/efeito é um "vale" no token: o próximo movimento não gasta recurso.
- **Forçado** (empurrar/puxar): direção = afastando/aproximando da origem, ou escolhida; anda célula por célula; ao bater
  em objeto/token, para e propõe a **colisão**.
- Entrar/sair/atravessar zonas dispara os gatilhos delas.

### 6.3 Defesa (por alvo atingido)

```
Alvo tem Reação e o ataque não é Golpe Limpo forçado?
 ├─ não → Golpe Limpo (sem Reações: o Bloqueio Perene ainda vale)
 └─ sim → alvo/mestre escolhe:
        • Esquivar  → atacante rola acerto (2d6 + atributo que ELE escolhe, justificado no RP);
                      precisa SUPERAR a Esquiva; dados repetidos = Golpe Crítico
                      (ataque em área: em vez do teste, mostra as casas de fuga com as Reações restantes)
        • Bloquear  → reduz pelo Bloqueio
        • Aparar / outra Reação de carta → bloco definido pela carta
        • Nada
```

Várias Reações ao mesmo tempo → fila ordenada por Destreza (empate: d6).

### 6.4 Dano — ordem de cálculo

```
dano rolado (crítico se máximo, ou máximo direto se forçado)
 → bônus (expressões, modificadores "dano +N", lembretes de passivas como checkboxes)
 → Bloqueio da Reação                                                  [Golpe Limpo e Verdadeiro pulam]
 → Bloqueio Perene                                                     [Golpe Limpo forçado e Verdadeiro pulam]
 → resistências/imunidades do alvo (−50%, −1d6, imune a tipo)          [Dano Verdadeiro pula]
 → Vida atual (a Vida temporária já está somada nela)
 → crítico? aplica o efeito do tipo de dano
 → Vida chegou a 0? jogador: Morrendo (+1 Cicatriz) · NPC: "Abater?"
 → já em Morrendo? dano vira Cicatriz (2 se crítico)
```

Decisão 21/11: **resistências entram depois do Bloqueio**.

---

## 7. Turnos e Rodadas

**Modos da cena**

- **Exploração**: sem turnos, movimento livre, nada é gasto. Fichas, condições e cartas continuam editáveis.
- **Combate**: o mestre clica "Iniciar combate" → ordem por Mente (arrastável) → Rodada 1.

**Ciclo**

```
INÍCIO DA RODADA  → gatilhos de rodada (zonas, Chuva, Deus do Sangue…)
  para cada combatente na ordem:
    INÍCIO DO TURNO → efeitos "início do turno" · sustentados: pagar ou encerrar · atrasados que vencem · Congelado: teste
    … jogadas …      (Reações de qualquer um podem acontecer a qualquer momento)
    FIM DO TURNO    → efeitos "fim do turno" · zonas "terminar o turno dentro" · Morrendo: sair se Vida > 0
FIM DA RODADA     → Fila de Cooldown −1 · Ações/Reações ao total · durações em Rodadas −1 · gatilhos de rodada
```

- **Turno extra** (Surto de Combate, Acelerar Tempo, Zona Temporal) = inserir um Turno avulso do combatente na fila.
- **Nova Ação no Turno** (Massacre, Apostar no Destino) = recurso +1.
- **Fila de Cooldown** por combatente: cartas com "N Rodadas" entram com N e saem em 0. Horas/Minutos → `bloqueada até
  Descanso` (o mestre libera). "Uso único" / "1 vez por cena" → marcadas até o fim da cena.
- Cartas que usam a Fila como cronômetro (Modo Berserker, Estado de Foco) só precisam de **editar o valor na fila**
  (+/−) e de "não anda no fim da rodada" — ambos são opções do item na fila.

---

## 8. Gatilhos e lembretes

Marcos e eventos que a mesa observa:
`início/fim da Rodada` · `início/fim do Turno (de quem)` · `ao mover / entrar / sair / atravessar zona` ·
`ao receber dano (tipo)` · `ao causar dano / acertar / errar / crítico` · `ao matar / abater` · `ao chegar a 0 / Morrendo` ·
`ao usar carta (de tipo/origem X)` · `ao receber condição` · `ao bloquear / esquivar / aparar com sucesso`.

Cada condição, efeito ativo, zona e (no futuro) carta passiva pode registrar um gatilho com:
- **lembrete** (padrão) — um aviso no painel: "Mão Quente: Fulano começa o Turno com uma carta → 1d6 de fogo. [Propor]".
- **proposta** — abre a Proposta pronta (ex.: dano da zona).
- **automático** — só para contabilidade (ex.: "Calma Gradual: −2 na fila do Modo Berserker"), e configurável.

Os lembretes aparecem numa faixa do turno atual e **nunca travam o jogo**: podem ser ignorados.

---

## 9. Condições

Catálogo vindo de `aster.condicoes` (31): nome, nível (Normal/Complexa), descrição, remoção, máximo de acúmulos.
O núcleo acrescenta a cada condição um pequeno **perfil mecânico** opcional (preenchido aos poucos):

| Campo | Exemplos |
|---|---|
| `impede` | `acao`, `reacao`, `movimento` (Congelado: ação+reação; Imobilizado: movimento) |
| `modificadores` | Resfriado: Reações −1; Peso da Água: deslocamento ×0,5 |
| `gatilhos` | Sangramento: dano no início do turno; Congelado: teste de Corpo 8 no início do turno, sai ao receber dano não-Congelamento |
| `cadeias` | Resfriado ≥ 3 ou Molhado → Congelado; Resfriamento × Superaquecer se cancelam |
| `especial` | Voando (ignora chão, imune a CaC de quem não voa), Submerso, Furtivo, Morrendo |

Sem perfil, a condição funciona como **etiqueta com contador** + texto do Notion ao passar o mouse.
Imunidades vêm de modificadores (`imune: "Cegueira"`), e a mesa avisa ao propor.

---

## 10. Persistência, multiplayer e permissões

**Fase local primeiro:** o estado fica no navegador (e exporta/importa JSON). Permite jogar presencialmente com uma tela.

**Fase online (Supabase, esquema `mesa`):**

| Tabela | Conteúdo |
|---|---|
| `mesa.sessao` | id, mestre, nome, código de convite, `estado` (snapshot JSONB), `seq` atual |
| `mesa.participante` | sessão, usuário, papel (mestre/jogador/espectador), combatente que controla |
| `mesa.evento` | sessão, seq, grupo, autor, tipo, dados JSONB, `pendente` (modo aprovação), `desfeito` |
| `mesa.segredo` | objetos/zonas/notas que só o mestre vê (armadilhas, tokens ocultos) — tabela separada para a RLS conseguir esconder |

- **Tempo real:** Supabase Realtime em `mesa.evento`. Cada cliente aplica os eventos na ordem de `seq`.
  A cada N eventos, o mestre grava um snapshot em `sessao.estado` (carregamento rápido).
- **Permissões (RLS):** jogador só cria eventos sobre o próprio combatente e só lê o que não é segredo.
- **Modo de confiança** (escolha do mestre): `direto` — o jogador aplica as próprias propostas; `aprovação` — a proposta
  do jogador vira evento `pendente` e o mestre clica Aprovar/Editar/Recusar.

**Fichas:** ao colocar um jogador na cena, a mesa copia os dados de `ficha_site` para o combatente (snapshot).
NPCs vêm de `aster.criaturas` ou de um "token rápido" (nome, vida, atributos). Ao fim, o mestre pode gravar Vida/Exaustão/Cicatrizes
de volta na ficha (opcional, botão explícito).

---

## 11. Interface

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Cena: Ruínas de Hief ▾   [Exploração | Combate]   Rodada 3 · Turno: Kael   ↶ Desfazer │
├────┬───────────────────────────────────────────────────────┬─────────────────────────┤
│ ⬚  │                                                       │ ORDEM (Mente)           │
│ ✋ │                                                       │ ▶ Kael        ♥ 18/24   │
│ 📏 │                 MAPA (grade 1 m)                      │   Goblin A    ♥  6/9    │
│ ▦  │   tokens · objetos · zonas                            │   Lyra        ♥ 20/20   │
│ 🧱 │   sobreposições: alcance, área, caminho               │   Goblin B    ♥  9/9    │
│ ☁  │                                                       ├─────────────────────────┤
│ ＋ │                                                       │ FICHA: Kael             │
│    │                                                       │ ♥ 18/24  ⚡Exaustão 6/15 │
│    │                                                       │ Ações ● Reações ●●○     │
│    │                                                       │ Esq 8 · Bloq 2 · Desl 3 │
│    │                                                       │ [Resfriado 2] [Molhado] │
│    │                                                       │ Fila: Mordida(1)        │
│    │                                                       │ Contadores: Ligação 7   │
├────┴───────────────────────────────────────────────────────┴─────────────────────────┤
│ Lembretes: Regeneração (início do turno) [Propor]  · Invisibilidade: manter por 3? [S/N]│
│ [Mover] [Golpear] [Disparar] [Agarrar] [Carta ▾] [Construtor de Ação] [Feito] [Encerrar]│
├───────────────────────────────────────────────────────────────────────────────────────┤
│ Registro: Kael usou Raio em Goblin A — 1d6=4 Elétrico, sem esquiva → Goblin A 10→6 ♥    │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

- **Ferramentas do mapa** (esquerda): selecionar · mover a câmera · régua · área livre · desenhar parede/objeto · zona · adicionar token.
- **Construtor de Ação**: um formulário com os blocos do §5 — escolher tempo, custo, alcance, área, alvos, e adicionar
  blocos (Dano, Teste, Condição…). Pode ser **salvo como "jogada favorita"** do personagem: é exatamente o formato que as cartas
  vão usar depois.
- **Painel de Proposta**: abre ao lado do mapa, um cartão por alvo com os números editáveis e as escolhas de defesa;
  botão **Aplicar** no fim.
- Celular: o mapa ocupa a tela; ficha, ordem e registro viram abas embaixo.

---

## 12. Decisões em aberto (regras que o Notion não fecha)

**Decididas em 21/11/2026**

| # | Pergunta | Decisão |
|---|---|---|
| 1 | Dificuldade do teste de Magia | **Exaustão atual** (2d6 + atributo escolhido; empate = sucesso) |
| 2 | Ordem entre resistências e Bloqueio | **Bloqueio → Bloqueio Perene → resistências** |
| 3 | Atributo do teste de acerto | **Livre, à escolha do jogador**, apoiado no RP |
| 6 | Vida Temporária | **Aumenta a Vida atual e a máxima** enquanto durar |
| 10 | Condição "Exaustão" × atributo Exaustão | **Condições Exaustão e Exaustão Avançada excluídas** do Notion (estão na Lixeira) |

**Ainda abertas** (a mesa usa o padrão até decidir)

| # | Pergunta | Padrão |
|---|---|---|
| 4 | Deslocamento "pela distância exata" | Tratar como "até" a distância |
| 5 | Reações: texto diz "base 1", tabela dá 2 com Destreza 0 | Usar a tabela |
| 7 | Vantagem: "rola 3 escolhe 2" × cartas que dizem "+1d6 de vantagem (somado)" | Seguir a página Vantagem; o resto vira bônus editável |
| 8 | Teste de esquiva com dados repetidos = crítico, mas 1+1 também é Desânimo | Aplicar os dois (crítico ao defensor, Desânimo ao atacante) |
| 9 | NPC a 0 de Vida | Mesa pergunta "Abater / Morrendo" (padrão: Abater) |
| 11 | Vida temporária ao expirar, se o personagem tomou dano | Máxima volta ao normal; a atual fica limitada à nova máxima (não perde mais nada) |
| 12 | Referências às condições excluídas | Envenenamento (toxina Metais Pesados: "Exaustão / Exaustão Avançada") e a carta Até a Falha ("Entra em Exaustão") precisam de novo efeito |

---

## 13. Fases de implementação

| Fase | Entrega | Mecânicas |
|---|---|---|
| **1. Mapa** | `mesa.html` com grade, zoom/arrastar, tokens (rápidos), objetos e paredes, régua, salvar local/JSON | geometria, mapa |
| **2. Combate núcleo** | Iniciativa, Turno/Rodada, Ações/Reações, Vida/Exaustão, condições (etiquetas), contadores, Registro + Desfazer | estado, eventos, turnos |
| **3. Movimento** | Alcance verde/amarelo, caminho com obstáculos, custo, movimento livre, empurrar/puxar, colisão | geometria (BFS), mover |
| **4. Construtor de Ação** | Alcance + áreas (todas as formas), alvos, teste, ataque/defesa, dano/cura, condição, Exaustão, Magia + Ruptura, Proposta/Aplicar | efeitos, resolução, dados |
| **5. Persistência de efeitos** | Fila de Cooldown, efeitos ativos (sustentado/duração/atrasado), zonas com gatilhos, estruturas com vida, invocações, lembretes | turnos, gatilhos |
| **6. Fichas** | Importar `ficha_site` e `aster.criaturas`; derivados; gravar de volta (opcional) | estado, sync |
| **7. Online** | Supabase (sessão, eventos, segredos), Realtime, convites, permissões, modo aprovação | sync |
| **8. Cartas** | Campo estruturado das cartas (JSON de efeitos) → botão "Usar carta" preenche o Construtor | só dados |

As fases 1–4 já tornam a mesa útil numa sessão presencial, sem nenhuma carta cadastrada.

**Andamento:** Fase 1 ✔ (21/11) · Fase 2 ✔ (21/11): ficha de combate no token (atributos, derivados, Vida + temporária,
Exaustão → Ruptura, Ações/Reações, Cicatrizes, condições do sync, contadores), iniciativa por Mente, Turno/Rodada com
Morrendo e abatidos, testes 2d6 (Vantagem, Magia contra a Exaustão, 1+1 / 6+6), rolador e registro com desfazer.
Ficou para a Fase 4: Bloqueio, resistências e defesa no dano (hoje o dano é direto na Vida).
Fase 3 ✔ (21/11): alcance verde (1 Reação) / amarelo (1 Ação) com caminho mais curto (paredes e objetos bloqueiam,
sem cortar quina; terreno difícil ×2; inimigos não deixam passar, aliados sim; ninguém para em cima de outro);
ao soltar no combate a mesa propõe o pagamento (Reação, Ação, várias Reações, Ação + Reações, movimento livre, sem gastar);
Shift = ignora obstáculos; condições Imobilizado/Derrubado/Paralisia/Congelado/Atordoamento/Morrendo zeram o
deslocamento, Submerso corta pela metade, Voando ignora terreno; empurrar/puxar casa a casa com prévia e colisão.
Ficou para depois: zonas com gatilhos e "só linha reta" (Fase 5), dano de colisão automático (Fase 4/8),
Agarrado arrastando junto (hoje só lembrete).
Fase 4 ✔ (21/11): aba Ação com Construtor (tempo, custo em Exaustão, Magia, alcance, formas um alvo / vários / raio no
usuário / raio num ponto / quadrado / linha / cone / cena, ataque, dano, cura, condições, Exaustão no alvo,
empurrar/puxar, teste de resistência), presets Golpear/Disparar/Agarrar/Magia, jogadas salvas no token, mira no mapa e
Proposta por alvo: defesa (Golpe Limpo, Esquiva com acerto e crítico em dados repetidos, Bloqueio), dano
Bloqueio → Perene → resistências (−N, metade, imune, ajuste final), efeito crítico por tipo, Magia com os 4 resultados.
Tudo vira um passo só de desfazer. Ficou para depois: linha de visão, dano por acúmulo/expressões (§5),
"N mais próximos", sub-área com núcleo, Aparar e Reações de carta, efeitos críticos de Perfuração/Congelamento/Elétrico
(texto do Notion ainda não lido), dano de colisão automático.

Fase 5 ✔ (21/11): efeitos persistentes. Coleções `efeitos` e `zonas` e `combate.pendencias` no estado.
Efeito ativo com modificadores e condições presas, que somem no marco (N Rodadas, fim/início do Turno de quem criou, fim da
Rodada / combate / cena, Descanso, manual). Sustentado vira pendência "Pagar N" no início do Turno do dono. Atrasado guarda a
ação e os alvos e, ao vencer, vira pendência "Montar ação". Gatilhos de condição (Sangramento, Queimando, Superaquecer,
Chamas Sombrias, Ferimento Grave, Submerso → Sufocando) e de zona (ao entrar / início / fim do Turno dentro / início da
Rodada) viram pendências com botão Aplicar, sem aplicar sozinhos. Ferramenta Zona (Z) com terreno difícil ou bloqueio no
cálculo de movimento. Fila de Cooldown na ficha (Rodadas / por cena / até Descanso, ±, pausa), que anda no fim da Rodada.
Estruturas com material e Vida (barra no mapa, dano, oferta de remover). Invocação: token ligado ao dono, entra na ordem
logo depois dele, "some ao receber dano" e "Exaustão vai para o dono". Construtor ganhou cooldown / duração / zona /
atrasado. Botões Descanso e Fim da cena. Ficou para depois: gatilho "ao sair" de zona, várias invocações ligadas a uma
mesma carta, estruturas que bloqueiam linha de visão.

Fase 6 ✔ (22/11): aba Cena → "Trazer para a mesa". Criaturas de `aster.criaturas` (busca, "como" Inimigo/NPC/Aliado,
quantidade numerada): atributos "5 Corpo", Vida, Ações/Reações/Movimento viram modificadores, Tipo de Defesa vira
Bloqueio / Bloqueio Perene / Esquiva, linhas "Ação: Nome: texto" do conteúdo e as cartas ligadas viram jogadas salvas
(dano só quando o texto diz "NdM de dano Tipo"), Passivos vão para as notas. Fichas do site: da nuvem (só as da conta
logada, pela RLS), da ficha deste navegador ou de arquivo .json da página Ficha. Copia atributos, Vida, Bloqueio, Esquiva,
Deslocamento; linhas de Cicatriz com nome de condição viram condição, o resto conta Cicatriz; cartas viram jogadas.
A Energia da ficha é do sistema antigo e não entra (Exaustão começa em 0). Em combate, quem entra vai para o fim da ordem.
Volta para a ficha só por botão: Vida atual + Cicatrizes novas (nuvem, navegador, ou baixar .json atualizado).
Ficou para a Fase 7: fichas de outros jogadores direto da nuvem (precisa da sessão online e permissão).

Fase 7 ✔ (22/11): migração `supabase/migracoes/007-mesa-online.sql` (esquema `mesa`: sessao, participante, evento,
segredo; RLS com `mesa.pode_publicar`; entrar por `mesa.entrar(codigo, nome)`; Realtime). `online.js`: cada lote vira
evento `{c, i, v}`; jogadores aplicam na ordem do id e carregam o snapshot público + eventos depois dele. Tokens
ocultos e notas não saem do mestre (vão para `mesa.segredo`); a ordem do combate dos jogadores esconde os ocultos.
Imagens de fundo grandes vão só no snapshot. Papéis: mestre, jogador (arrasta só os próprios tokens; o resto é
recusado localmente e no banco), espectador. Modos: direto (o jogador aplica a própria jogada em outros tokens, efeitos
e zonas) e aprovação (vira pendente; o mestre aprova, e a mudança entra no desfazer dele, ou recusa). Aba Cena → "Mesa
online": abrir / continuar / apagar mesas, código e link `mesa.html?mesa=CÓDIGO`, participantes com papel e tokens,
lista para aprovar; selo de status na barra. Transporte "Só este navegador" (abas + BroadcastChannel) para testar
e para segunda tela. Testado no navegador só com esse transporte; o Supabase depende de rodar a migração.
Ficou para depois: "Editar" antes de aprovar, fichas dos jogadores puxadas da conta deles, registro filtrando
menções a tokens ocultos, conflito de duas edições simultâneas no mesmo item (hoje vale a última).

### Como as cartas entram depois (fase 8)

- Cada carta ganha um campo **"Mecânica"** (JSON no formato do §5) — no Notion como texto, ou numa tabela própria no Supabase.
- Carta sem Mecânica continua funcionando: o botão abre o Construtor vazio com o texto da carta ao lado.
- O preenchimento pode ser feito aos poucos, começando pelas ~345 cartas de combate; o [CSV do mapeamento](cartas-mecanicas.csv)
  já indica quais blocos cada carta provavelmente usa.
