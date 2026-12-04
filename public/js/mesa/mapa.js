/* Mesa do Mestre — mapa em canvas: grade, câmera (zoom/arrastar), desenho e ferramentas.
   Não altera o estado direto: chama os ganchos (opts.*) ou store.editar, e redesenha quando o estado muda.
   Exposto como window.MesaMapa. */
(function () {
  "use strict";

  const R = window.MesaRegras, G = window.MesaGeo;

  const COR = {
    fundo: "#08080a", mapa: "#111116", grade: "rgba(255,255,255,.07)", grade5: "rgba(255,255,255,.16)",
    borda: "rgba(229,169,60,.45)", ouro: "#e5a93c", rubedo: "#c91d2e", texto: "#ffffff", dim: "#b4b4bf",
    parede: "#e9e3d2", hover: "rgba(229,169,60,.14)", regua: "#e5a93c",
    verde: "rgba(63,166,107,.24)", verdeBorda: "rgba(95,205,140,.85)", amarelo: "rgba(209,161,51,.2)", amareloBorda: "rgba(229,185,80,.8)",
  };
  const ZOOM_MIN = 8, ZOOM_MAX = 160;

  function criar(canvas, store, opts) {
    opts = opts || {};
    const ctx = canvas.getContext("2d");
    const cam = { x: 0, y: 0, z: 40 }; // tela = mundo(células) * z + (x, y)
    let ferramenta = "selecionar";
    let selecao = null;          // {col, id}
    let hover = null;            // célula sob o cursor
    let arrasto = null;          // operação em andamento
    let regua = null;            // {a, b} em células, fica visível até a próxima ação
    let espaco = false;          // barra de espaço segurada = arrastar mapa
    let pedido = false;
    const ponteiros = new Map(); // para pinça no toque
    const imagens = new Map();   // cache de imagens de fundo
    let versao = 0;              // muda a cada alteração da cena (invalida o cache de alcance)
    let cacheAlc = null;
    let verAlcance = true;       // mostrar verde/amarelo do token selecionado no combate (tecla M)
    let pendente = null;         // movimento solto esperando a escolha do custo
    let previa = null;           // prévia de movimento forçado {id, passos, destino, colisao, dir}
    // Mira do Construtor de Ação: {usuarioId, metros, area(): células fixas, preview(celula): células, alvos: [ids], aoClicar(celula, tokenId)}
    let mira = null;
    const Mov = window.MesaMov;

    // ---------- coordenadas ----------
    const telaParaMundo = (sx, sy) => ({ x: (sx - cam.x) / cam.z, y: (sy - cam.y) / cam.z });
    const celulaEm = (sx, sy) => { const m = telaParaMundo(sx, sy); return { x: Math.floor(m.x), y: Math.floor(m.y) }; };
    const verticeEm = (sx, sy) => { const m = telaParaMundo(sx, sy); return { x: Math.round(m.x), y: Math.round(m.y) }; };
    const posEvento = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    const dentroMapa = (c) => { const m = store.cena.mapa; return c.x >= 0 && c.y >= 0 && c.x < m.largura && c.y < m.altura; };

    // ---------- tamanho ----------
    let L = 0, A = 0;
    function redimensionar() {
      const r = canvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      L = Math.max(100, r.width); A = Math.max(100, r.height);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(A * dpr);
      canvas.style.width = L + "px"; canvas.style.height = A + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redesenhar();
    }

    function enquadrar() {
      const m = store.cena.mapa;
      const z = Math.min((L - 40) / m.largura, (A - 40) / m.altura);
      cam.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
      cam.x = (L - m.largura * cam.z) / 2;
      cam.y = (A - m.altura * cam.z) / 2;
      redesenhar();
    }

    function zoomEm(sx, sy, fator) {
      const antes = telaParaMundo(sx, sy);
      cam.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cam.z * fator));
      cam.x = sx - antes.x * cam.z;
      cam.y = sy - antes.y * cam.z;
      redesenhar();
    }

    // ---------- busca de itens ----------
    const tokensOrdenados = () => Object.values(store.cena.tokens);
    const retToken = (t) => ({ x: t.x, y: t.y, w: t.tamanho || 1, h: t.tamanho || 1 });
    const contem = (r, c) => c.x >= r.x && c.y >= r.y && c.x < r.x + r.w && c.y < r.y + r.h;

    function itemEm(sx, sy) {
      const c = celulaEm(sx, sy), m = telaParaMundo(sx, sy);
      const ts = tokensOrdenados();
      for (let i = ts.length - 1; i >= 0; i--) if (contem(retToken(ts[i]), c)) return { col: "tokens", id: ts[i].id };
      const tol = Math.max(0.15, 6 / cam.z);
      for (const p of Object.values(store.cena.paredes)) if (G.pontoNaParede(m, p, tol)) return { col: "paredes", id: p.id };
      const os = Object.values(store.cena.objetos);
      for (let i = os.length - 1; i >= 0; i--) if (contem(os[i], c)) return { col: "objetos", id: os[i].id };
      const k = G.chave(c);
      const zs = Object.values(store.cena.zonas || {});
      for (let i = zs.length - 1; i >= 0; i--) if ((zs[i].celulas || []).some((x) => G.chave(x) === k)) return { col: "zonas", id: zs[i].id };
      return null;
    }

    function selecionar(sel) {
      if (sel && !store.cena[sel.col][sel.id]) sel = null;
      const mudou = JSON.stringify(sel) !== JSON.stringify(selecao);
      selecao = sel;
      if (mudou && opts.aoSelecionar) opts.aoSelecionar(selecao);
      redesenhar();
    }

    // ---------- movimento ----------
    const fichaDe = (t) => window.MesaCombate && window.MesaCombate.ficha(t);
    function deslocDe(t) {
      const f = fichaDe(t);
      return f ? Mov.deslocamento(f) : { metros: R.DESLOCAMENTO_BASE, voando: false, motivos: [] };
    }
    function calcAlcance(t) {
      const d = deslocDe(t);
      const chave = `${t.id}|${versao}|${d.voando}`;
      if (!cacheAlc || cacheAlc.chave !== chave) cacheAlc = { chave, res: Mov.calcular(store.cena, t, { ignorarTerreno: d.voando }) };
      return cacheAlc.res;
    }
    // Custo e caminho do token até pos. livre=true (Shift): ignora obstáculos, conta em linha reta (salto/teleporte).
    function infoMovimento(t, pos, livre) {
      if (livre) return { custo: G.distancia(t, pos) * R.METROS_POR_CELULA, caminho: [{ x: t.x, y: t.y }, { x: pos.x, y: pos.y }], parar: true, ignorou: true };
      return Object.assign(Mov.ate(calcAlcance(t), pos.x, pos.y), { ignorou: false });
    }
    // Token cujo alcance aparece agora.
    function tokenDoAlcance() {
      const mv = (arrasto && arrasto.tipo === "mover" && arrasto.col === "tokens") ? arrasto : pendente;
      if (mv) return store.cena.tokens[mv.id] || null;
      if (!verAlcance || !store.cena.combate.ativo || !selecao || selecao.col !== "tokens") return null;
      const t = store.cena.tokens[selecao.id];
      return t && fichaDe(t) ? t : null;
    }
    function desenharAlcance(t) {
      const D = deslocDe(t).metros / R.METROS_POR_CELULA;
      if (!D) return;
      const res = calcAlcance(t), cx = res.ctx, W = cx.W, H = cx.H, tam = t.tamanho || 1, z = cam.z;
      const faixa = new Int8Array(W * H); // 0 nada · 1 verde · 2 amarelo
      for (let k = 0; k < W * H; k++) {
        const c = res.dist[k];
        if (c > 2 * D || k === res.ini) continue;
        const x = k % W, y = (k - x) / W;
        if (!Mov.podeParar(cx, x, y)) continue;
        const b = c <= D ? 1 : 2;
        for (let j = 0; j < tam; j++) for (let i = 0; i < tam; i++) {
          const q = (y + j) * W + x + i;
          if (!faixa[q] || faixa[q] > b) faixa[q] = b;
        }
      }
      for (let k = 0; k < W * H; k++) if (faixa[k]) {
        const x = k % W, y = (k - x) / W;
        ctx.fillStyle = faixa[k] === 1 ? COR.verde : COR.amarelo;
        ctx.fillRect(x * z, y * z, z, z);
      }
      // contorno de cada faixa
      ctx.lineWidth = 1.5;
      for (const b of [2, 1]) {
        ctx.strokeStyle = b === 1 ? COR.verdeBorda : COR.amareloBorda;
        ctx.beginPath();
        const dentro = (x, y) => x >= 0 && y >= 0 && x < W && y < H && faixa[y * W + x] && faixa[y * W + x] <= b;
        for (let k = 0; k < W * H; k++) {
          const x = k % W, y = (k - x) / W;
          if (!dentro(x, y)) continue;
          if (!dentro(x, y - 1)) { ctx.moveTo(x * z, y * z); ctx.lineTo((x + 1) * z, y * z); }
          if (!dentro(x, y + 1)) { ctx.moveTo(x * z, (y + 1) * z); ctx.lineTo((x + 1) * z, (y + 1) * z); }
          if (!dentro(x - 1, y)) { ctx.moveTo(x * z, y * z); ctx.lineTo(x * z, (y + 1) * z); }
          if (!dentro(x + 1, y)) { ctx.moveTo((x + 1) * z, y * z); ctx.lineTo((x + 1) * z, (y + 1) * z); }
        }
        ctx.stroke();
      }
    }
    // Pinta células com contorno externo.
    function pintarCelulas(cels, fill, stroke) {
      if (!cels || !cels.length) return;
      const z = cam.z, set = new Set(cels.map((c) => c.x + "," + c.y));
      ctx.fillStyle = fill;
      for (const c of cels) ctx.fillRect(c.x * z, c.y * z, z, z);
      if (!stroke) return;
      ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.beginPath();
      for (const c of cels) {
        const x = c.x, y = c.y;
        if (!set.has(x + "," + (y - 1))) { ctx.moveTo(x * z, y * z); ctx.lineTo((x + 1) * z, y * z); }
        if (!set.has(x + "," + (y + 1))) { ctx.moveTo(x * z, (y + 1) * z); ctx.lineTo((x + 1) * z, (y + 1) * z); }
        if (!set.has((x - 1) + "," + y)) { ctx.moveTo(x * z, y * z); ctx.lineTo(x * z, (y + 1) * z); }
        if (!set.has((x + 1) + "," + y)) { ctx.moveTo((x + 1) * z, y * z); ctx.lineTo((x + 1) * z, (y + 1) * z); }
      }
      ctx.stroke();
    }
    function desenharMira() {
      const u = store.cena.tokens[mira.usuarioId];
      if (!u) return;
      const m = store.cena.mapa, tam = u.tamanho || 1, met = mira.metros;
      if (met > 0 && isFinite(met)) { // alcance da ação
        const r = Math.round(met / R.METROS_POR_CELULA), cels = [];
        for (let y = Math.max(0, u.y - r); y < Math.min(m.altura, u.y + tam + r); y++)
          for (let x = Math.max(0, u.x - r); x < Math.min(m.largura, u.x + tam + r); x++) cels.push({ x, y });
        pintarCelulas(cels, "rgba(61,139,217,.10)", "rgba(110,170,240,.7)");
      }
      const fixa = mira.area ? mira.area() : null;
      if (fixa && fixa.length) pintarCelulas(fixa, "rgba(201,29,46,.22)", "rgba(255,110,125,.9)");
      if (mira.preview && hover && dentroMapa(hover)) pintarCelulas(mira.preview(hover), "rgba(160,90,230,.18)", "rgba(190,140,255,.8)");
    }
    function desenharAlvosMira() {
      const z = cam.z;
      for (const id of mira.alvos || []) {
        const t = store.cena.tokens[id];
        if (!t) continue;
        const tam = t.tamanho || 1, cx = (t.x + tam / 2) * z, cy = (t.y + tam / 2) * z, r = tam * z * .42 + 7;
        ctx.strokeStyle = COR.rubedo; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { ctx.moveTo(cx + a * (r - 4), cy + b * (r - 4)); ctx.lineTo(cx + a * (r + 5), cy + b * (r + 5)); }
        ctx.stroke();
      }
    }

    function desenharCaminho(caminho, tam, cor) {
      if (!caminho || caminho.length < 2) return;
      const z = cam.z;
      ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.lineJoin = "round";
      ctx.beginPath();
      caminho.forEach((c, i) => { const px = (c.x + tam / 2) * z, py = (c.y + tam / 2) * z; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke();
      ctx.fillStyle = cor;
      for (const c of caminho.slice(1, -1)) { ctx.beginPath(); ctx.arc((c.x + tam / 2) * z, (c.y + tam / 2) * z, Math.max(2, z * .07), 0, Math.PI * 2); ctx.fill(); }
    }
    function rotuloCusto(t, info) {
      if (info.custo == null) return "sem caminho";
      const f = fichaDe(t), D = deslocDe(t).metros;
      let txt = `${info.custo} m`;
      if (info.ignorou) txt += " · ignora obstáculos";
      if (!info.parar) return txt + " · ocupado";
      if (f && store.cena.combate.ativo) {
        const fx = Mov.faixa(info.custo, D);
        txt += !D ? " · não pode se mover" : fx === 1 ? " · 1 Reação" : fx === 2 ? " · 1 Ação" : " · fora do alcance";
      }
      return txt;
    }

    // ---------- desenho ----------
    function redesenhar() {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(() => { pedido = false; desenhar(); });
    }

    function imagemFundo(src) {
      if (!src) return null;
      let img = imagens.get(src);
      if (!img) { img = new Image(); img.onload = redesenhar; img.src = src; imagens.set(src, img); }
      return img.complete && img.naturalWidth ? img : null;
    }

    function rotuloCurto(nome) {
      const p = String(nome || "?").trim().split(/\s+/);
      return (p.length > 1 ? p[0][0] + p[1][0] : p[0].slice(0, 2)).toUpperCase();
    }

    function etiqueta(texto, x, y, cor) {
      ctx.font = "600 12px 'Pixelify Sans', monospace";
      const w = ctx.measureText(texto).width + 10;
      ctx.fillStyle = "rgba(8,8,10,.85)";
      ctx.fillRect(x - w / 2, y - 9, w, 18);
      ctx.strokeStyle = cor || COR.borda; ctx.lineWidth = 1;
      ctx.strokeRect(x - w / 2 + .5, y - 8.5, w - 1, 17);
      ctx.fillStyle = COR.texto; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(texto, x, y + 1);
    }

    function desenhar() {
      const cena = store.cena, m = cena.mapa, z = cam.z;
      ctx.fillStyle = COR.fundo; ctx.fillRect(0, 0, L, A);
      ctx.save();
      ctx.translate(cam.x, cam.y);

      // área do mapa + imagem de fundo
      ctx.fillStyle = COR.mapa; ctx.fillRect(0, 0, m.largura * z, m.altura * z);
      const f = m.fundo, img = f && imagemFundo(f.src);
      if (img) {
        const w = (f.celulas || m.largura) * z, h = w * img.naturalHeight / img.naturalWidth;
        ctx.globalAlpha = f.opacidade != null ? f.opacidade : 1;
        ctx.drawImage(img, (f.x || 0) * z, (f.y || 0) * z, w, h);
        ctx.globalAlpha = 1;
      }

      // zonas (por baixo de tudo)
      for (const zn of Object.values(cena.zonas || {})) {
        const sel = selecao && selecao.col === "zonas" && selecao.id === zn.id;
        const cor = zn.cor || "#6b3fa0";
        ctx.globalAlpha = .28;
        pintarCelulas(zn.celulas, cor, null);
        ctx.globalAlpha = 1;
        ctx.setLineDash([6, 4]);
        pintarCelulas(zn.celulas, "rgba(0,0,0,0)", sel ? COR.ouro : cor);
        ctx.setLineDash([]);
        if (z >= 18 && zn.celulas && zn.celulas.length) {
          const c0 = zn.celulas.reduce((a, b) => (b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a));
          ctx.font = `600 ${Math.min(12, z * .3)}px 'Pixelify Sans', monospace`;
          ctx.fillStyle = COR.texto; ctx.textAlign = "left"; ctx.textBaseline = "top";
          const marca = zn.terreno === "dificil" ? " ≈" : zn.terreno === "bloqueia" ? " ⛔" : "";
          ctx.fillText(`${zn.nome || "Zona"}${marca}${zn.marco === "rodadas" ? ` · ${zn.rodadas}R` : ""}`, c0.x * z + 3, c0.y * z + 2);
        }
      }

      // objetos (debaixo da grade, para a grade continuar legível)
      for (const o of Object.values(cena.objetos)) {
        const tipo = R.tipoObjeto(o.tipo), cor = o.cor || tipo.cor;
        ctx.globalAlpha = .55; ctx.fillStyle = cor;
        ctx.fillRect(o.x * z, o.y * z, o.w * z, o.h * z);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = cor; ctx.lineWidth = o.bloqueia ? 2.5 : 1;
        ctx.setLineDash(o.bloqueia ? [] : [5, 4]);
        ctx.strokeRect(o.x * z + 1, o.y * z + 1, o.w * z - 2, o.h * z - 2);
        ctx.setLineDash([]);
        if (z >= 22) {
          ctx.font = `600 ${Math.min(13, z * .32)}px 'Pixelify Sans', monospace`;
          ctx.fillStyle = COR.texto; ctx.textAlign = "left"; ctx.textBaseline = "top";
          const cob = o.cobertura === "total" ? " ■" : o.cobertura === "meia" ? " ◧" : "";
          ctx.fillText((o.nome || tipo.nome) + cob, o.x * z + 4, o.y * z + 3, o.w * z - 8);
        }
        if (o.vidaMax) { // estrutura com vida
          const fr = Math.max(0, Math.min(1, (o.vida || 0) / o.vidaMax)), w = o.w * z - 8, h = Math.max(3, Math.min(5, z * .1));
          const by = (o.y + o.h) * z - h - 4;
          ctx.fillStyle = "rgba(8,8,10,.85)"; ctx.fillRect(o.x * z + 3, by - 1, w + 2, h + 2);
          ctx.fillStyle = fr > .5 ? "#3fa66b" : fr > .25 ? "#d1a133" : COR.rubedo; ctx.fillRect(o.x * z + 4, by, w * fr, h);
        }
      }

      // grade
      ctx.lineWidth = 1;
      for (let i = 0; i <= m.largura; i++) {
        ctx.strokeStyle = i % 5 === 0 ? COR.grade5 : COR.grade;
        ctx.beginPath(); ctx.moveTo(i * z + .5, 0); ctx.lineTo(i * z + .5, m.altura * z); ctx.stroke();
      }
      for (let j = 0; j <= m.altura; j++) {
        ctx.strokeStyle = j % 5 === 0 ? COR.grade5 : COR.grade;
        ctx.beginPath(); ctx.moveTo(0, j * z + .5); ctx.lineTo(m.largura * z, j * z + .5); ctx.stroke();
      }
      ctx.strokeStyle = COR.borda; ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, m.largura * z, m.altura * z);

      // alcance de movimento (verde = 1 Reação, amarelo = 1 Ação)
      const tAlc = tokenDoAlcance();
      if (tAlc) desenharAlcance(tAlc);
      if (mira) desenharMira();

      // célula sob o cursor
      if (hover && dentroMapa(hover) && !arrasto && ferramenta !== "parede") {
        ctx.fillStyle = COR.hover; ctx.fillRect(hover.x * z, hover.y * z, z, z);
      }

      // régua
      const rg = (arrasto && arrasto.tipo === "regua") ? arrasto : regua;
      if (rg) {
        ctx.fillStyle = "rgba(229,169,60,.16)";
        for (const c of G.linha(rg.a, rg.b)) ctx.fillRect(c.x * z, c.y * z, z, z);
        ctx.strokeStyle = COR.regua; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo((rg.a.x + .5) * z, (rg.a.y + .5) * z); ctx.lineTo((rg.b.x + .5) * z, (rg.b.y + .5) * z); ctx.stroke();
        ctx.setLineDash([]);
      }

      // paredes
      ctx.lineCap = "round";
      for (const p of Object.values(cena.paredes)) {
        const sel = selecao && selecao.col === "paredes" && selecao.id === p.id;
        ctx.strokeStyle = sel ? COR.ouro : (p.cor || COR.parede);
        ctx.lineWidth = Math.max(3, z * .14);
        ctx.globalAlpha = p.porta && p.aberta ? .35 : 1; // porta aberta: apagada
        ctx.beginPath(); ctx.moveTo(p.x1 * z, p.y1 * z); ctx.lineTo(p.x2 * z, p.y2 * z); ctx.stroke();
        ctx.globalAlpha = 1;
        if (p.porta) { // porta: marca no meio
          const mx = (p.x1 + p.x2) / 2 * z, my = (p.y1 + p.y2) / 2 * z;
          ctx.fillStyle = COR.fundo; ctx.strokeStyle = sel ? COR.ouro : COR.parede; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(mx, my, Math.max(4, z * .16), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      ctx.lineCap = "butt";

      // pré-visualização de parede/objeto sendo criados
      if (arrasto && arrasto.tipo === "parede") {
        ctx.strokeStyle = COR.ouro; ctx.lineWidth = Math.max(3, z * .14); ctx.globalAlpha = .7; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(arrasto.a.x * z, arrasto.a.y * z); ctx.lineTo(arrasto.b.x * z, arrasto.b.y * z); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineCap = "butt";
      }
      if (arrasto && arrasto.tipo === "objeto") {
        const r = G.retEntre(arrasto.a, arrasto.b);
        ctx.fillStyle = "rgba(229,169,60,.2)"; ctx.fillRect(r.x * z, r.y * z, r.w * z, r.h * z);
        ctx.strokeStyle = COR.ouro; ctx.lineWidth = 2; ctx.strokeRect(r.x * z + 1, r.y * z + 1, r.w * z - 2, r.h * z - 2);
      }

      // seleção de objeto
      if (selecao && selecao.col === "objetos") {
        const o = cena.objetos[selecao.id];
        const pos = (arrasto && arrasto.tipo === "mover" && arrasto.id === o.id) ? arrasto.pos : o;
        ctx.strokeStyle = COR.ouro; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        ctx.strokeRect(pos.x * z - 2, pos.y * z - 2, o.w * z + 4, o.h * z + 4); ctx.setLineDash([]);
      }

      // tokens
      const mv = (arrasto && arrasto.tipo === "mover") ? arrasto : pendente;
      for (const t of tokensOrdenados()) {
        const movendo = mv && mv.col === "tokens" && mv.id === t.id;
        if (movendo) { // fantasma na origem
          ctx.globalAlpha = .3; desenharToken(t, t.x, t.y, false); ctx.globalAlpha = 1;
          continue;
        }
        desenharToken(t, t.x, t.y, selecao && selecao.col === "tokens" && selecao.id === t.id);
      }
      let infoMv = null;
      if (mv) {
        const item = store.cena[mv.col][mv.id];
        if (item) {
          const tam = mv.col === "tokens" ? (item.tamanho || 1) : 1;
          const reta = (cor) => {
            ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.moveTo((item.x + tam / 2) * z, (item.y + tam / 2) * z); ctx.lineTo((mv.pos.x + tam / 2) * z, (mv.pos.y + tam / 2) * z); ctx.stroke(); ctx.setLineDash([]);
          };
          if (mv.col === "tokens") {
            infoMv = mv === pendente ? pendente.info : infoMovimento(item, mv.pos, mv.shift);
            const fx = infoMv.custo == null || !infoMv.parar ? 0 : store.cena.combate.ativo && fichaDe(item) ? Mov.faixa(infoMv.custo, deslocDe(item).metros) : 1;
            const cor = fx === 1 ? "#5fcd8c" : fx === 2 ? "#e5b950" : COR.rubedo;
            if (infoMv.caminho.length > 1 && !infoMv.ignorou) desenharCaminho(infoMv.caminho, tam, cor); else reta(cor);
            desenharToken(item, mv.pos.x, mv.pos.y, true);
          } else {
            reta(COR.ouro);
            ctx.globalAlpha = .6; ctx.fillStyle = item.cor || R.tipoObjeto(item.tipo).cor;
            ctx.fillRect(mv.pos.x * z, mv.pos.y * z, item.w * z, item.h * z); ctx.globalAlpha = 1;
          }
        }
      }

      if (mira) desenharAlvosMira();

      // prévia de empurrar/puxar
      const pv = previa && store.cena.tokens[previa.id];
      if (pv) {
        const tam = pv.tamanho || 1;
        ctx.setLineDash([7, 5]);
        desenharCaminho([{ x: pv.x, y: pv.y }].concat(previa.passos), tam, COR.rubedo);
        ctx.setLineDash([]);
        if (previa.passos.length) { ctx.globalAlpha = .5; desenharToken(pv, previa.destino.x, previa.destino.y, false); ctx.globalAlpha = 1; }
        if (previa.colisao && previa.dir) { // X onde bateu
          const bx = (previa.destino.x + previa.dir[0] + tam / 2) * z, by = (previa.destino.y + previa.dir[1] + tam / 2) * z, k = z * .28;
          ctx.strokeStyle = COR.rubedo; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(bx - k, by - k); ctx.lineTo(bx + k, by + k); ctx.moveTo(bx + k, by - k); ctx.lineTo(bx - k, by + k); ctx.stroke();
        }
      }
      ctx.restore();

      // rótulos em coordenadas de tela (tamanho fixo)
      if (rg) {
        const d = G.distancia(rg.a, rg.b) * R.METROS_POR_CELULA;
        etiqueta(`${d} m · ${R.alcanceDe(d)}`, (rg.b.x + .5) * z + cam.x, (rg.b.y + .5) * z + cam.y - z * .5 - 12);
      }
      if (mv && mv !== pendente) {
        const item = store.cena[mv.col][mv.id];
        if (item) {
          const tam = mv.col === "tokens" ? (item.tamanho || 1) : 1;
          const txt = infoMv ? rotuloCusto(item, infoMv) : `${G.distancia(item, mv.pos) * R.METROS_POR_CELULA} m`;
          etiqueta(txt, (mv.pos.x + tam / 2) * z + cam.x, mv.pos.y * z + cam.y - 14);
        }
      }
      if (arrasto && arrasto.tipo === "parede") {
        const d = G.comprimentoParede({ x1: arrasto.a.x, y1: arrasto.a.y, x2: arrasto.b.x, y2: arrasto.b.y });
        etiqueta(`${d} m`, arrasto.b.x * z + cam.x, arrasto.b.y * z + cam.y - 16);
      }
      if (arrasto && arrasto.tipo === "objeto") {
        const r = G.retEntre(arrasto.a, arrasto.b);
        etiqueta(`${r.w} × ${r.h} m`, (r.x + r.w / 2) * z + cam.x, r.y * z + cam.y - 14);
      }
    }

    function desenharToken(t, x, y, selecionado) {
      const z = cam.z, tam = t.tamanho || 1;
      const cx = (x + tam / 2) * z, cy = (y + tam / 2) * z, raio = tam * z * .42;
      const tipo = R.tipoToken(t.tipo), cor = t.cor || tipo.cor;
      const C = window.MesaCombate, f = C && C.ficha(t);
      const comb = store.cena.combate;
      const daVez = comb.ativo && comb.ordem[comb.vez] === t.id;
      const abatido = f && f.abatido, morrendo = f && C.morrendo(f);

      if (daVez) { // marcador do Turno atual
        ctx.strokeStyle = COR.rubedo; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(cx, cy, raio + (selecionado ? 9 : 5), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      if (selecionado) {
        ctx.strokeStyle = COR.ouro; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, raio + 4, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = abatido ? "#3a3a42" : cor;
      ctx.beginPath(); ctx.arc(cx, cy, raio, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = morrendo ? COR.rubedo : t.tipo === "inimigo" ? "#ff8a95" : "rgba(8,8,10,.8)"; ctx.lineWidth = morrendo ? 3 : 2; ctx.stroke();
      if (t.oculto) { // só o mestre vê: hachura
        ctx.strokeStyle = "rgba(8,8,10,.7)"; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.arc(cx, cy, raio - 3, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = abatido ? "#8a8a94" : "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `700 ${Math.max(9, raio * .8)}px 'Pixelify Sans', monospace`;
      ctx.fillText(t.sigla || rotuloCurto(t.nome), cx, cy + 1);
      if (abatido) { // X
        ctx.strokeStyle = COR.rubedo; ctx.lineWidth = 2.5; const k = raio * .7;
        ctx.beginPath(); ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k); ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k); ctx.stroke();
      }

      let base = cy + raio + 2;
      if (f && z * tam >= 18) { // barra de Vida (com a temporária em ouro)
        const d = C.derivados(f), w = Math.max(16, tam * z * .8), h = Math.max(3, Math.min(6, z * .1));
        const frac = d.vidaMax ? Math.max(0, Math.min(1, f.vida / d.vidaMax)) : 0;
        const fracTemp = d.vidaMax ? Math.min(frac, f.vidaTemp / d.vidaMax) : 0;
        ctx.fillStyle = "rgba(8,8,10,.85)"; ctx.fillRect(cx - w / 2 - 1, base - 1, w + 2, h + 2);
        ctx.fillStyle = frac > .5 ? "#3fa66b" : frac > .25 ? "#d1a133" : COR.rubedo;
        ctx.fillRect(cx - w / 2, base, w * (frac - fracTemp), h);
        if (fracTemp) { ctx.fillStyle = COR.ouro; ctx.fillRect(cx - w / 2 + w * (frac - fracTemp), base, w * fracTemp, h); }
        base += h + 3;
      }
      if (f && f.condicoes.length && z * tam >= 22) { // quantas condições
        const bx = cx + raio * .75, by = cy - raio * .75, br = Math.max(6, z * .14);
        ctx.fillStyle = "#6b3fa0"; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = COR.fundo; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = `700 ${br * 1.2}px 'Pixelify Sans', monospace`;
        ctx.fillText(String(f.condicoes.length), bx, by + 1);
      }
      if (z * tam >= 30 && t.nome) {
        ctx.font = "600 11px 'Pixelify Sans', monospace";
        const w = ctx.measureText(t.nome).width + 8;
        ctx.fillStyle = "rgba(8,8,10,.8)"; ctx.fillRect(cx - w / 2, base, w, 15);
        ctx.fillStyle = daVez ? COR.texto : COR.dim; ctx.fillText(t.nome, cx, base + 8);
      }
    }

    // ---------- interação ----------
    function aoPressionar(ev) {
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ponteiro já solto */ }
      if (ev.pointerType === "mouse") ponteiros.clear(); // mouse não faz pinça: descarta toques perdidos
      const p = posEvento(ev);
      ponteiros.set(ev.pointerId, p);
      if (ponteiros.size === 2) { // pinça: cancela o que estiver em andamento
        const [a, b] = [...ponteiros.values()];
        arrasto = { tipo: "pinca", dist: Math.hypot(a.x - b.x, a.y - b.y), meio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        redesenhar(); return;
      }
      if (ponteiros.size > 2) return;

      if (ev.button === 1 || ev.button === 2 || espaco) {
        arrasto = { tipo: "pan", ini: p, cam: { x: cam.x, y: cam.y } }; return;
      }
      const c = celulaEm(p.x, p.y);
      regua = null;
      if (pendente && opts.aoCancelarPendente) opts.aoCancelarPendente();

      switch (ferramenta) {
        case "selecionar": {
          const it = itemEm(p.x, p.y);
          if (mira && ev.button === 0) { // escolhendo alvos/área do Construtor de Ação
            mira.aoClicar(c, it && it.col === "tokens" ? it.id : null);
            break;
          }
          if (it && it.col === "zonas") { // zona: seleciona, mas arrastar continua navegando
            selecionar(it);
            arrasto = { tipo: "pan", ini: p, cam: { x: cam.x, y: cam.y }, limpar: false };
          } else if (it && it.col !== "paredes" && (!opts.podeArrastar || opts.podeArrastar(it))) {
            selecionar(it);
            const item = store.cena[it.col][it.id];
            arrasto = { tipo: "mover", col: it.col, id: it.id, pega: { x: c.x - item.x, y: c.y - item.y }, pos: { x: item.x, y: item.y }, ini: p, moveu: false };
          } else if (it) {
            selecionar(it);
          } else {
            arrasto = { tipo: "pan", ini: p, cam: { x: cam.x, y: cam.y }, limpar: true };
          }
          break;
        }
        case "token":
          if (dentroMapa(c) && opts.criarToken) opts.criarToken(c);
          break;
        case "objeto":
          if (dentroMapa(c)) arrasto = { tipo: "objeto", a: c, b: c };
          break;
        case "zona":
          if (dentroMapa(c)) arrasto = { tipo: "objeto", a: c, b: c, zona: true };
          break;
        case "parede": {
          const v = verticeEm(p.x, p.y);
          arrasto = { tipo: "parede", a: v, b: v };
          break;
        }
        case "regua":
          arrasto = { tipo: "regua", a: c, b: c };
          break;
        case "apagar": {
          const it = itemEm(p.x, p.y);
          if (it) {
            if (opts.remover) opts.remover([[it.col, it.id]]); else store.remover([[it.col, it.id]], "Apagar");
            if (selecao && selecao.id === it.id) selecionar(null);
          }
          break;
        }
      }
      redesenhar();
    }

    function aoMover(ev) {
      const p = posEvento(ev);
      if (ponteiros.has(ev.pointerId)) ponteiros.set(ev.pointerId, p);
      const c = celulaEm(p.x, p.y);
      if (!hover || hover.x !== c.x || hover.y !== c.y) {
        hover = c;
        if (opts.aoStatus) opts.aoStatus(dentroMapa(c) ? `${c.x + 1}, ${c.y + 1}` : "");
        if (!arrasto) redesenhar();
      }
      if (!arrasto) return;

      switch (arrasto.tipo) {
        case "pinca": {
          if (ponteiros.size < 2) return;
          const [a, b] = [...ponteiros.values()];
          const dist = Math.hypot(a.x - b.x, a.y - b.y), meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          cam.x += meio.x - arrasto.meio.x; cam.y += meio.y - arrasto.meio.y;
          zoomEm(meio.x, meio.y, dist / arrasto.dist);
          arrasto.dist = dist; arrasto.meio = meio;
          return;
        }
        case "pan":
          cam.x = arrasto.cam.x + p.x - arrasto.ini.x; cam.y = arrasto.cam.y + p.y - arrasto.ini.y;
          if (Math.hypot(p.x - arrasto.ini.x, p.y - arrasto.ini.y) > 4) arrasto.limpar = false;
          break;
        case "mover": {
          const item = store.cena[arrasto.col][arrasto.id];
          const tam = arrasto.col === "tokens" ? (item.tamanho || 1) : 1;
          const w = arrasto.col === "tokens" ? tam : item.w, h = arrasto.col === "tokens" ? tam : item.h;
          const m = store.cena.mapa;
          arrasto.pos = {
            x: Math.max(0, Math.min(m.largura - w, c.x - arrasto.pega.x)),
            y: Math.max(0, Math.min(m.altura - h, c.y - arrasto.pega.y)),
          };
          if (Math.hypot(p.x - arrasto.ini.x, p.y - arrasto.ini.y) > 4) arrasto.moveu = true;
          arrasto.shift = ev.shiftKey;
          break;
        }
        case "objeto": {
          const m = store.cena.mapa;
          arrasto.b = { x: Math.max(0, Math.min(m.largura - 1, c.x)), y: Math.max(0, Math.min(m.altura - 1, c.y)) };
          break;
        }
        case "parede": {
          let v = verticeEm(p.x, p.y);
          if (ev.shiftKey) { // trava em horizontal/vertical
            if (Math.abs(v.x - arrasto.a.x) > Math.abs(v.y - arrasto.a.y)) v.y = arrasto.a.y; else v.x = arrasto.a.x;
          }
          arrasto.b = v;
          break;
        }
        case "regua":
          arrasto.b = c;
          break;
      }
      redesenhar();
    }

    function aoSoltar(ev) {
      ponteiros.delete(ev.pointerId);
      if (!arrasto) return;
      if (arrasto.tipo === "pinca") { if (ponteiros.size === 0) arrasto = null; return; }
      const a = arrasto;
      arrasto = null;
      switch (a.tipo) {
        case "pan":
          if (a.limpar) selecionar(null);
          break;
        case "mover": {
          const item = store.cena[a.col][a.id];
          if (item && a.moveu && (item.x !== a.pos.x || item.y !== a.pos.y)) {
            if (a.col === "tokens" && opts.aoSoltarToken) {
              const info = infoMovimento(item, a.pos, ev.shiftKey || a.shift);
              const tam = item.tamanho || 1;
              const tela = { x: (a.pos.x + tam / 2) * cam.z + cam.x, y: (a.pos.y + tam) * cam.z + cam.y };
              if (opts.aoSoltarToken({ id: a.id, pos: a.pos, info, tela })) { pendente = Object.assign({}, a, { info }); break; }
            }
            const d = G.distancia(item, a.pos);
            store.editar(a.col, a.id, { x: a.pos.x, y: a.pos.y }, `Mover ${item.nome || ""} (${d} m)`.replace("  ", " "));
          }
          break;
        }
        case "objeto":
          if (a.zona) { if (opts.criarZona) opts.criarZona(G.retEntre(a.a, a.b)); }
          else if (opts.criarObjeto) opts.criarObjeto(G.retEntre(a.a, a.b));
          break;
        case "parede":
          if ((a.a.x !== a.b.x || a.a.y !== a.b.y) && opts.criarParede) opts.criarParede({ x1: a.a.x, y1: a.a.y, x2: a.b.x, y2: a.b.y });
          break;
        case "regua":
          regua = { a: a.a, b: a.b };
          break;
      }
      redesenhar();
    }

    canvas.addEventListener("pointerdown", aoPressionar);
    canvas.addEventListener("pointermove", aoMover);
    canvas.addEventListener("pointerup", aoSoltar);
    canvas.addEventListener("pointercancel", aoSoltar);
    canvas.addEventListener("pointerleave", () => { hover = null; if (opts.aoStatus) opts.aoStatus(""); redesenhar(); });
    canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
    canvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const p = posEvento(ev);
      if (ev.ctrlKey || Math.abs(ev.deltaY) >= Math.abs(ev.deltaX)) zoomEm(p.x, p.y, Math.exp(-ev.deltaY * (ev.ctrlKey ? .01 : .0015)));
      else { cam.x -= ev.deltaX; redesenhar(); }
    }, { passive: false });

    new ResizeObserver(redimensionar).observe(canvas.parentElement);
    store.aoMudar(() => { versao++; if (selecao && !store.cena[selecao.col][selecao.id]) selecionar(null); redesenhar(); });

    return {
      redesenhar, enquadrar, selecionar, redimensionar,
      get selecao() { return selecao; },
      get ferramenta() { return ferramenta; },
      definirFerramenta(f) {
        ferramenta = f; arrasto = null;
        if (f !== "regua") regua = null;
        canvas.dataset.ferramenta = f;
        redesenhar();
      },
      definirEspaco(v) { espaco = v; canvas.classList.toggle("is-pan", v); },
      limparRegua() { regua = null; redesenhar(); },
      get pendente() { return pendente; },
      limparPendente() { pendente = null; redesenhar(); },
      definirPrevia(p) { previa = p; redesenhar(); },
      definirMira(m) { mira = m; canvas.classList.toggle("is-mira", !!m); redesenhar(); },
      get mira() { return mira; },
      get verAlcance() { return verAlcance; },
      alternarAlcance() { verAlcance = !verAlcance; redesenhar(); return verAlcance; },
      zoom(fator) { zoomEm(L / 2, A / 2, fator); },
      centroVisivel() { return celulaEm(L / 2, A / 2); },
      centralizarEm(item) {
        const tam = item.tamanho || item.w || 1;
        cam.x = L / 2 - (item.x + tam / 2) * cam.z; cam.y = A / 2 - (item.y + tam / 2) * cam.z; redesenhar();
      },
    };
  }

  window.MesaMapa = { criar };
})();
