/* Mesa do Mestre — movimento (sem DOM).
   Caminho mais curto com custo (Dijkstra na grade): paredes e objetos que bloqueiam impedem a passagem,
   terreno difícil custa 2 por casa, inimigos não deixam passar (aliados e neutros sim) e ninguém termina
   em cima de outro token. Também calcula deslocamento efetivo, opções de custo e movimento forçado.
   Exposto como window.MesaMov. */
(function () {
  "use strict";

  const R = window.MesaRegras, G = window.MesaGeo;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const INF = 1e9;

  // ---------- paredes ----------
  const orient = (ax, ay, bx, by, cx, cy) => { const v = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); return Math.abs(v) < 1e-9 ? 0 : v > 0 ? 1 : -1; };
  const naCaixa = (ax, ay, bx, by, px, py) => px >= Math.min(ax, bx) - 1e-9 && px <= Math.max(ax, bx) + 1e-9 && py >= Math.min(ay, by) - 1e-9 && py <= Math.max(ay, by) + 1e-9;
  // Segmento p→q encosta na parede s? (inclusivo: tocar a ponta da parede também conta — não se corta quina.)
  function cruza(px, py, qx, qy, s) {
    const o1 = orient(px, py, qx, qy, s.x1, s.y1), o2 = orient(px, py, qx, qy, s.x2, s.y2);
    const o3 = orient(s.x1, s.y1, s.x2, s.y2, px, py), o4 = orient(s.x1, s.y1, s.x2, s.y2, qx, qy);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && naCaixa(px, py, qx, qy, s.x1, s.y1)) return true;
    if (o2 === 0 && naCaixa(px, py, qx, qy, s.x2, s.y2)) return true;
    if (o3 === 0 && naCaixa(s.x1, s.y1, s.x2, s.y2, px, py)) return true;
    if (o4 === 0 && naCaixa(s.x1, s.y1, s.x2, s.y2, qx, qy)) return true;
    return false;
  }

  // Lado de cada tipo de token: inimigos bloqueiam jogadores/aliados e vice-versa; neutros não bloqueiam ninguém.
  const lado = (tipo) => (tipo === "jogador" || tipo === "aliado" ? "a" : tipo === "inimigo" ? "i" : "n");
  const opostos = (a, b) => (a === "a" && b === "i") || (a === "i" && b === "a");

  // Prepara grades da cena (terreno, ocupação, paredes por casa) para um token que vai se mover.
  function contexto(cena, token, op) {
    op = op || {};
    const W = cena.mapa.largura, H = cena.mapa.altura, N = W * H;
    const terreno = new Int8Array(N);         // 0 normal · 1 difícil · -1 bloqueado
    const nomeObj = new Array(N);             // objeto que bloqueia (para a colisão)
    for (const o of Object.values(cena.objetos)) {
      const dif = R.terrenoDificil(o);
      if (!o.bloqueia && !dif) continue;
      for (let y = Math.max(0, o.y); y < Math.min(H, o.y + o.h); y++) for (let x = Math.max(0, o.x); x < Math.min(W, o.x + o.w); x++) {
        const i = y * W + x;
        if (o.bloqueia) { terreno[i] = -1; nomeObj[i] = o; } else if (terreno[i] === 0) terreno[i] = 1;
      }
    }
    for (const z of Object.values(cena.zonas || {})) { // zonas: terreno difícil ou bloqueio
      if (!z.terreno || z.terreno === "normal") continue;
      for (const c of z.celulas || []) {
        if (c.x < 0 || c.y < 0 || c.x >= W || c.y >= H) continue;
        const i = c.y * W + c.x;
        if (z.terreno === "bloqueia") { terreno[i] = -1; nomeObj[i] = z; } else if (terreno[i] === 0) terreno[i] = 1;
      }
    }
    const ocupa = new Array(N);               // token que ocupa a casa
    const C = window.MesaCombate;
    for (const t of Object.values(cena.tokens)) {
      if (!token || t.id === token.id) continue;
      const f = C && C.ficha(t);
      const tam = t.tamanho || 1;
      for (let y = t.y; y < t.y + tam; y++) for (let x = t.x; x < t.x + tam; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        ocupa[y * W + x] = { t, abatido: !!(f && f.abatido) };
      }
    }
    const paredes = new Array(N);             // paredes perto de cada casa (índice espacial)
    for (const p of Object.values(cena.paredes)) {
      if (p.porta && p.aberta) continue;
      const x0 = Math.min(p.x1, p.x2), x1 = Math.max(p.x1, p.x2), y0 = Math.min(p.y1, p.y2), y1 = Math.max(p.y1, p.y2);
      for (let y = Math.max(0, y0 - 1); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1); x++) {
        (paredes[y * W + x] || (paredes[y * W + x] = [])).push(p);
      }
    }
    return { W, H, terreno, nomeObj, ocupa, paredes, tam: (token && token.tamanho) || 1, lado: lado(token && token.tipo), op };
  }

  // Uma casa (célula da pegada) bate em parede indo de (x,y) para (x+dx,y+dy)?
  function paredeEntre(ctx, x, y, dx, dy) {
    const lista = ctx.paredes[y * ctx.W + x];
    if (!lista) return null;
    for (const p of lista) if (cruza(x + .5, y + .5, x + dx + .5, y + dy + .5, p)) return p;
    return null;
  }

  // Testa o passo da âncora (x,y) na direção (dx,dy). Devolve {ok, custo} ou {ok:false, motivo, alvo}.
  function passo(ctx, x, y, dx, dy, forcado) {
    const nx = x + dx, ny = y + dy, tam = ctx.tam;
    if (nx < 0 || ny < 0 || nx + tam > ctx.W || ny + tam > ctx.H) return { ok: false, motivo: "borda" };
    let custo = 1, passaPorToken = false;
    for (let j = 0; j < tam; j++) for (let i = 0; i < tam; i++) {
      const p = paredeEntre(ctx, x + i, y + j, dx, dy);
      if (p && !ctx.op.ignorarObstaculos) return { ok: false, motivo: "parede", alvo: p };
      const k = (ny + j) * ctx.W + nx + i;
      const ter = ctx.terreno[k];
      if (ter === -1 && !ctx.op.ignorarObstaculos) return { ok: false, motivo: "objeto", alvo: ctx.nomeObj[k] };
      if (ter === 1 && !forcado && !ctx.op.ignorarTerreno) custo = 2;
      const oc = ctx.ocupa[k];
      if (oc && !oc.abatido) {
        if (forcado) return { ok: false, motivo: "token", alvo: oc.t };
        if (opostos(ctx.lado, lado(oc.t.tipo)) && !ctx.op.ignorarObstaculos) return { ok: false, motivo: "token", alvo: oc.t };
        passaPorToken = true;
      }
    }
    // Diagonal espremida entre dois bloqueios (objetos) não passa.
    if (dx && dy && !ctx.op.ignorarObstaculos) {
      const a = passoSimples(ctx, x, y, dx, 0), b = passoSimples(ctx, x, y, 0, dy);
      if (!a && !b) return { ok: false, motivo: "objeto" };
    }
    return { ok: true, custo, passaPorToken };
  }
  function passoSimples(ctx, x, y, dx, dy) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx + ctx.tam > ctx.W || ny + ctx.tam > ctx.H) return false;
    for (let j = 0; j < ctx.tam; j++) for (let i = 0; i < ctx.tam; i++) if (ctx.terreno[(ny + j) * ctx.W + nx + i] === -1) return false;
    return true;
  }

  // Pode terminar o movimento aqui? (não fica em cima de outro token)
  function podeParar(ctx, x, y) {
    for (let j = 0; j < ctx.tam; j++) for (let i = 0; i < ctx.tam; i++) {
      const oc = ctx.ocupa[(y + j) * ctx.W + x + i];
      if (oc && !oc.abatido) return false;
      if (ctx.terreno[(y + j) * ctx.W + x + i] === -1 && !ctx.op.ignorarObstaculos) return false;
    }
    return true;
  }

  // Custo mínimo do token até todas as casas (âncora = canto superior esquerdo). op: {ignorarTerreno, ignorarObstaculos, limite}
  function calcular(cena, token, op) {
    const ctx = contexto(cena, token, op);
    const N = ctx.W * ctx.H, dist = new Int32Array(N).fill(INF), ant = new Int32Array(N).fill(-1);
    const limite = (op && op.limite) || INF;
    const ini = token.y * ctx.W + token.x;
    if (token.x < 0 || token.y < 0 || token.x >= ctx.W || token.y >= ctx.H) return { ctx, dist, ant, ini };
    dist[ini] = 0;
    // Fila por baldes (custos inteiros pequenos).
    const baldes = [[ini]];
    for (let c = 0; c < baldes.length; c++) {
      const b = baldes[c];
      if (!b) continue;
      for (let q = 0; q < b.length; q++) {
        const k = b[q];
        if (dist[k] !== c) continue;
        const x = k % ctx.W, y = (k - x) / ctx.W;
        for (const [dx, dy] of DIRS) {
          const r = passo(ctx, x, y, dx, dy, false);
          if (!r.ok) continue;
          const nk = (y + dy) * ctx.W + x + dx, nc = c + r.custo;
          if (nc > limite || nc >= dist[nk]) continue;
          dist[nk] = nc; ant[nk] = k;
          (baldes[nc] || (baldes[nc] = [])).push(nk);
        }
      }
    }
    return { ctx, dist, ant, ini };
  }

  // Custo e caminho até uma casa (âncora). {custo, caminho:[{x,y}], parar} ou {custo:null} se não há caminho.
  function ate(res, x, y) {
    const { ctx, dist, ant } = res;
    if (x < 0 || y < 0 || x >= ctx.W || y >= ctx.H) return { custo: null, caminho: [] };
    const k = y * ctx.W + x;
    if (dist[k] >= INF) return { custo: null, caminho: [], parar: false };
    const caminho = [];
    for (let i = k; i !== -1; i = ant[i]) caminho.push({ x: i % ctx.W, y: Math.floor(i / ctx.W) });
    caminho.reverse();
    return { custo: dist[k] * R.METROS_POR_CELULA, caminho, parar: podeParar(ctx, x, y) };
  }

  // ---------- regras do token ----------
  // Deslocamento efetivo (m) considerando condições. {metros, base, motivos[], voando}
  function deslocamento(f) {
    const C = window.MesaCombate;
    const base = C.derivados(f).deslocamento;
    const motivos = [];
    let metros = base, voando = false;
    for (const c of f.condicoes) {
      const p = R.PERFIL_CONDICAO[c.nome];
      if (!p) continue;
      if ((p.impede || []).includes("movimento")) { metros = 0; motivos.push(c.nome); }
      if (p.deslocamento && metros) { metros = Math.floor(metros * p.deslocamento); motivos.push(c.nome + " (metade)"); }
      if (p.voando) voando = true;
    }
    return { metros: Math.max(0, metros), base, motivos, voando };
  }

  // Formas de pagar um movimento de `custo` metros. A primeira é a sugestão.
  // Cada opção: {rotulo, gasto: {acoes, reacoes, movLivre}}
  function opcoesCusto(f, custo) {
    const C = window.MesaCombate;
    const D = deslocamento(f).metros;
    const op = [];
    if (custo == null) return op;
    if (custo === 0) return [{ rotulo: "Sem custo", gasto: {} }];
    if (D > 0) {
      const podeReagir = !C.impede(f, "reacao"), podeAgir = !C.impede(f, "acao");
      const r = (k) => `${k} Reaç${k > 1 ? "ões" : "ão"}`;
      if (n(f.movLivre) > 0 && custo <= D) op.push({ rotulo: "Movimento livre", gasto: { movLivre: 1 } });
      if (podeReagir && custo <= D && f.reacoes >= 1) op.push({ rotulo: r(1), gasto: { reacoes: 1 } });
      if (podeAgir && custo <= 2 * D && f.acoes >= 1) op.push({ rotulo: "1 Ação", gasto: { acoes: 1 } });
      const k = Math.ceil(custo / D);
      if (podeReagir && k > 1 && k <= f.reacoes) op.push({ rotulo: r(k), gasto: { reacoes: k } });
      if (podeAgir && podeReagir && custo > 2 * D && f.acoes >= 1) {
        const k2 = Math.ceil((custo - 2 * D) / D);
        if (k2 <= f.reacoes) op.push({ rotulo: `1 Ação + ${r(k2)}`, gasto: { acoes: 1, reacoes: k2 } });
      }
    }
    return op;
  }
  const n = (v) => Number(v) || 0;

  // Faixa de cor de um custo: 1 = verde (1 Reação), 2 = amarelo (1 Ação), 0 = fora.
  const faixa = (custo, D) => (custo == null || !D ? 0 : custo <= D ? 1 : custo <= 2 * D ? 2 : 0);

  // ---------- movimento forçado ----------
  // Direção (8 vizinhos) de a para b, pelos centros.
  function direcao(a, b) {
    const ta = a.tamanho || a.w || 1, tb = b.tamanho || b.w || 1;
    const vx = (b.x + tb / 2) - (a.x + ta / 2), vy = (b.y + tb / 2) - (a.y + ta / 2);
    if (!vx && !vy) return null;
    const ax = Math.abs(vx), ay = Math.abs(vy);
    if (ax > 2 * ay) return [Math.sign(vx), 0];
    if (ay > 2 * ax) return [0, Math.sign(vy)];
    return [Math.sign(vx), Math.sign(vy)];
  }

  // Empurrar/puxar `token` por `casas`, casa a casa. op: {origem: token|null, dir: [dx,dy]|null, modo: "empurrar"|"puxar"}
  // Devolve {dir, passos:[{x,y}], destino, andou, colisao: {motivo, alvo}|null, motivo?}
  function forcado(cena, token, casas, op) {
    let dir = op.dir;
    if (op.origem) {
      dir = direcao(op.origem, token);
      if (dir && op.modo === "puxar") dir = [-dir[0], -dir[1]];
    }
    if (!dir) return { dir: null, passos: [], destino: { x: token.x, y: token.y }, andou: 0, colisao: null, motivo: "Escolha uma direção (o alvo está na mesma casa da origem)." };
    const ctx = contexto(cena, token, {});
    const passos = [];
    let x = token.x, y = token.y, colisao = null;
    const tam = token.tamanho || 1;
    const rOrig = op.origem && { x: op.origem.x, y: op.origem.y, w: op.origem.tamanho || 1, h: op.origem.tamanho || 1 };
    for (let i = 0; i < casas; i++) {
      if (op.modo === "puxar" && rOrig && G.distanciaRet({ x, y, w: tam, h: tam }, rOrig) <= 1) break; // já está junto da origem
      const r = passo(ctx, x, y, dir[0], dir[1], true);
      if (!r.ok) { colisao = { motivo: r.motivo, alvo: r.alvo || null }; break; }
      x += dir[0]; y += dir[1];
      passos.push({ x, y });
    }
    return { dir, passos, destino: { x, y }, andou: passos.length * R.METROS_POR_CELULA, colisao };
  }

  const NOME_COLISAO = { borda: "a borda do mapa", parede: "uma parede", objeto: "um objeto", token: "um token" };
  const descreverColisao = (c) => !c ? "" : c.alvo && c.alvo.nome ? c.alvo.nome : NOME_COLISAO[c.motivo] || "um obstáculo";

  window.MesaMov = { calcular, ate, deslocamento, opcoesCusto, faixa, forcado, direcao, descreverColisao, podeParar, contexto };
})();
