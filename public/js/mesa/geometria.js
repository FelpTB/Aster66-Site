/* Mesa do Mestre — geometria da grade (sem DOM).
   Células são {x, y} inteiros. Paredes ficam nas arestas da grade, entre vértices (coordenadas inteiras).
   Exposto como window.MesaGeo. */
(function () {
  "use strict";

  const G = {};

  // Distância de Chebyshev em células (diagonal = 1).
  G.distancia = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

  // Distância entre duas áreas retangulares (tokens grandes, objetos): 0 se se tocam/sobrepõem.
  G.distanciaRet = (a, b) => {
    const dx = Math.max(0, a.x - (b.x + b.w - 1), b.x - (a.x + a.w - 1));
    const dy = Math.max(0, a.y - (b.y + b.h - 1), b.y - (a.y + a.h - 1));
    return Math.max(dx, dy);
  };

  G.chave = (c) => c.x + "," + c.y;

  // Células de um retângulo {x, y, w, h}.
  G.celulasRet = (r) => {
    const out = [];
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) out.push({ x: r.x + i, y: r.y + j });
    return out;
  };

  // Retângulo normalizado entre duas células (inclusivo).
  G.retEntre = (a, b) => ({
    x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1,
  });

  // Quadrado/raio: todas as células a até n de um centro (área "3x3 com você no meio" = raio 1).
  G.raio = (c, n) => G.celulasRet({ x: c.x - n, y: c.y - n, w: 2 * n + 1, h: 2 * n + 1 });

  // Linha de células entre a e b (Bresenham).
  G.linha = (a, b) => {
    const out = [];
    let x = a.x, y = a.y;
    const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y);
    const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      out.push({ x, y });
      if (x === b.x && y === b.y) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    return out;
  };

  // Paredes: segmento {x1, y1, x2, y2} sobre vértices da grade. Normaliza para horizontal/vertical/diagonal.
  G.pontoNaParede = (p, s, tol) => {
    const vx = s.x2 - s.x1, vy = s.y2 - s.y1;
    const len2 = vx * vx + vy * vy;
    let t = len2 ? ((p.x - s.x1) * vx + (p.y - s.y1) * vy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = s.x1 + t * vx, qy = s.y1 + t * vy;
    return Math.hypot(p.x - qx, p.y - qy) <= tol;
  };

  // Comprimento de uma parede em metros (Chebyshev entre os vértices).
  G.comprimentoParede = (s) => Math.max(Math.abs(s.x2 - s.x1), Math.abs(s.y2 - s.y1));

  window.MesaGeo = G;
})();
