// Aster66 — camada "jogo em pixel art".
// Fundo animado (nebulosa pontilhada + estrelas + brasas), partículas do cursor e do clique,
// cena do céu de Aster em pixel na home, inclinação das cartas, revelação ao rolar
// e transição de tela em blocos entre as páginas.
// Três modos (html[data-anim], escolhido no <head> de cada página e trocado pelo botão do rodapé):
//   completo  — tudo;
//   leve      — nebulosa parada, céu e cena a ~30 quadros/s, sem as linhas de CRT (PCs fracos);
//   desligado — sem movimento (padrão de quem pede "reduzir movimento" no sistema).
(() => {
  const raiz = document.documentElement;
  const MODOS = ["completo", "leve", "desligado"];
  if (!MODOS.includes(raiz.dataset.anim)) raiz.dataset.anim = matchMedia("(prefers-reduced-motion: reduce)").matches ? "desligado" : "completo";
  const calmo = raiz.dataset.anim === "desligado";
  let leve = raiz.dataset.anim === "leve";
  const PALETA = { nigredo: "#08080a", albedo: "#ffffff", rubedo: "#c91d2e", ouro: "#e5a93c" };
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  // Uint32 em little-endian: 0xAABBGGRR
  const rgba32 = (h, a = 255) => { const [r, g, b] = hex(h); return (a << 24 | b << 16 | g << 8 | r) >>> 0; };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);

  // ---------- Filtro SVG de mosaico (pixeliza ícones vetoriais) ----------
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  defs.setAttribute("aria-hidden", "true");
  defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  defs.innerHTML = `<filter id="px-mosaico" x="0" y="0" width="1" height="1">
      <feFlood x="1" y="1" width="1" height="1"/><feComposite width="3" height="3"/><feTile result="a"/>
      <feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="1.5"/></filter>`;
  document.body.append(defs);

  // ---------- Fundo: nebulosa pontilhada (Bayer) ----------
  // Resolução bem baixa, ampliada com image-rendering: pixelated.
  const NEB_ESCALA = 8;
  const NEB_CORES = ["#08080a", "#0d0a10", "#130c16", "#1b0e19", "#25101b", "#2f121c"].map((c) => rgba32(c));
  const neb = document.createElement("canvas");
  neb.className = "px-fundo";
  neb.setAttribute("aria-hidden", "true");
  const nctx = neb.getContext("2d");
  let nW = 0, nH = 0, nImg, nBuf;

  // ---------- Fundo: estrelas e brasas (resolução 1/3) ----------
  const CEU_ESCALA = 3;
  const ceu = document.createElement("canvas");
  ceu.className = "px-fundo";
  ceu.setAttribute("aria-hidden", "true");
  const cctx = ceu.getContext("2d");
  let cW = 0, cH = 0, estrelas = [], brasas = [];

  // ---------- Por cima: faíscas do cursor e explosões do clique ----------
  const fx = document.createElement("canvas");
  fx.className = "px-fundo px-particulas";
  fx.setAttribute("aria-hidden", "true");
  const fctx = fx.getContext("2d");
  let fW = 0, fH = 0, faiscas = [];

  document.body.prepend(neb, ceu);
  document.body.append(fx);

  function dimensionar() {
    const w = innerWidth, h = innerHeight;
    nW = neb.width = Math.ceil(w / NEB_ESCALA); nH = neb.height = Math.ceil(h / NEB_ESCALA);
    nImg = nctx.createImageData(nW, nH); nBuf = new Uint32Array(nImg.data.buffer);
    cW = ceu.width = Math.ceil(w / CEU_ESCALA); cH = ceu.height = Math.ceil(h / CEU_ESCALA);
    fW = fx.width = Math.ceil(w / CEU_ESCALA); fH = fx.height = Math.ceil(h / CEU_ESCALA);
    const n = Math.round((cW * cH) / 650);
    estrelas = Array.from({ length: n }, () => ({
      x: Math.random() * cW, y: Math.random() * cH * 1.6, prof: .2 + Math.random() * .8,
      fase: Math.random() * Math.PI * 2, vel: .6 + Math.random() * 1.8,
      cor: Math.random() < .14 ? PALETA.ouro : Math.random() < .06 ? "#ff6b78" : PALETA.albedo,
      grande: Math.random() < .07,
    }));
    if (!brasas.length) brasas = Array.from({ length: 34 }, () => novaBrasa(true));
    desenharNebulosa(performance.now() / 1000);
  }

  function novaBrasa(inicio) {
    return {
      x: Math.random() * cW, y: inicio ? Math.random() * cH : cH + 4,
      vy: .08 + Math.random() * .22, fase: Math.random() * 6.28, amp: .2 + Math.random() * .5,
      vida: 1, cor: Math.random() < .55 ? PALETA.ouro : Math.random() < .5 ? PALETA.rubedo : "#ff8a3d",
    };
  }

  // Entrelaçado: cada chamada redesenha só metade das linhas (pares ou ímpares), metade do custo.
  let nebParidade = 0;
  function desenharNebulosa(t, tudo = true) {
    const cx = nW * .62, cy = nH * .35;
    nebParidade ^= 1;
    for (let y = tudo ? 0 : nebParidade; y < nH; y += tudo ? 1 : 2) {
      for (let x = 0; x < nW; x++) {
        const dx = (x - cx) / nW, dy = (y - cy) / nW;
        const r = Math.sqrt(dx * dx + dy * dy);
        const ang = Math.atan2(dy, dx);
        // redemoinho lento, à la "fundo de menu"
        // o termo angular some perto do centro (evita o "cata-vento" visível no miolo)
        let v = Math.sin(ang * 3 + r * 14 - t * .35) * Math.min(1, r * 3.5)
          + Math.sin(x * .045 + t * .21) * .7
          + Math.sin(y * .06 - t * .17 + Math.sin(x * .02 + t * .1) * 2) * .7
          + Math.sin((x + y) * .03 + t * .13) * .5;
        v = (v + 2.9) / 5.8;                    // ~0..1
        v *= Math.max(0, 1.15 - r * 1.25);      // mais escuro longe do centro
        const nivel = Math.min(NEB_CORES.length - 1, Math.max(0, Math.floor(v * (NEB_CORES.length - 1) + BAYER[(y & 3) * 4 + (x & 3)] - .35)));
        nBuf[y * nW + x] = NEB_CORES[nivel];
      }
    }
    nctx.putImageData(nImg, 0, 0);
  }

  function desenharCeu(t) {
    cctx.clearRect(0, 0, cW, cH);
    const rol = scrollY / CEU_ESCALA;
    for (const e of estrelas) {
      const y = ((e.y - rol * e.prof * .25) % (cH * 1.6) + cH * 1.6) % (cH * 1.6);
      if (y > cH) continue;
      const b = .5 + .5 * Math.sin(t * e.vel + e.fase);
      const x = Math.round(e.x), yy = Math.round(y);
      cctx.globalAlpha = .25 + b * .75 * e.prof;
      cctx.fillStyle = e.cor;
      cctx.fillRect(x, yy, 1, 1);
      if (e.grande && b > .82) {               // brilho em cruz
        cctx.globalAlpha = (b - .82) * 4;
        cctx.fillRect(x - 1, yy, 3, 1); cctx.fillRect(x, yy - 1, 1, 3);
        if (b > .95) { cctx.fillRect(x - 2, yy, 5, 1); cctx.fillRect(x, yy - 2, 1, 5); }
      }
    }
    for (let i = 0; i < brasas.length; i++) {
      const b = brasas[i];
      b.y -= b.vy; b.fase += .02;
      const x = b.x + Math.sin(b.fase) * b.amp * 6;
      if (b.y < -4) { brasas[i] = novaBrasa(false); continue; }
      const alto = 1 - b.y / cH;               // apagam conforme sobem
      cctx.globalAlpha = Math.max(0, .9 - alto * .8) * (.6 + .4 * Math.sin(t * 6 + b.fase * 3));
      cctx.fillStyle = b.cor;
      cctx.fillRect(Math.round(x), Math.round(b.y), 1, 1);
    }
    cctx.globalAlpha = 1;
  }

  function soltarFaiscas(x, y, n, forca, cores) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = forca * (.4 + Math.random() * .8);
      faiscas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - forca * .4, vida: 1,
        decai: .018 + Math.random() * .025, cor: cores[(Math.random() * cores.length) | 0], tam: Math.random() < .3 ? 2 : 1 });
    }
    if (faiscas.length > 400) faiscas.splice(0, faiscas.length - 400);
  }

  function desenharFaiscas() {
    fctx.clearRect(0, 0, fW, fH);
    for (let i = faiscas.length - 1; i >= 0; i--) {
      const p = faiscas[i];
      p.x += p.vx; p.y += p.vy; p.vy += .045; p.vx *= .97; p.vida -= p.decai;
      if (p.vida <= 0) { faiscas.splice(i, 1); continue; }
      fctx.globalAlpha = Math.min(1, p.vida * 1.6);
      fctx.fillStyle = p.cor;
      const t = p.vida > .6 ? p.tam : 1;
      fctx.fillRect(Math.round(p.x), Math.round(p.y), t, t);
    }
    fctx.globalAlpha = 1;
  }

  // Faíscas só em interações pontuais: clique/toque em algo clicável (sem rastro contínuo do cursor).
  addEventListener("pointerdown", (e) => {
    if (calmo) return;
    const alvo = e.target.closest("a, button, .chip, summary, .carta-g, .entidade, .custo-chip, .chip-radio");
    if (!alvo) return;
    soltarFaiscas(e.clientX / CEU_ESCALA, e.clientY / CEU_ESCALA, 18, 1.4,
      alvo.matches(".btn-primary, .nav-cta") ? [PALETA.rubedo, "#ff4a5c", PALETA.ouro, PALETA.albedo] : [PALETA.ouro, "#ffd27a", PALETA.albedo, PALETA.rubedo]);
  }, { passive: true });

  dimensionar();
  let redim;
  addEventListener("resize", () => { clearTimeout(redim); redim = setTimeout(dimensionar, 120); });

  // Modo leve automático: se a nebulosa custar caro neste aparelho, ela para e o resto cai para ~30 quadros/s.
  // Só vale para esta visita (não é salvo), e não acontece se a pessoa já escolheu um modo no botão.
  let escolhido = null;
  try { escolhido = localStorage.getItem("px-animacoes"); } catch {}
  const amostras = [];
  function medir(custo) {
    if (leve || escolhido || amostras.length >= 24) return;
    amostras.push(custo);
    if (amostras.length < 24) return;
    amostras.sort((a, b) => a - b);
    if (amostras[12] > 6) {                       // mediana acima de 6 ms por meia tela
      leve = true;
      raiz.dataset.anim = "leve";
      desenharNebulosa(performance.now() / 1000);
      atualizarBotao();
    }
  }

  let ultimaNeb = 0, ultimoCeu = 0, faiscasLimpas = true;
  function quadro(ms) {
    const t = ms / 1000;
    if (!leve && ms - ultimaNeb > 60) {             // nebulosa lenta: meia tela a cada ~60 ms
      const t0 = performance.now();
      desenharNebulosa(t, false);
      medir(performance.now() - t0);
      ultimaNeb = ms;
    }
    if (!leve || ms - ultimoCeu >= 32) { desenharCeu(t); ultimoCeu = ms; }
    if (faiscas.length) { desenharFaiscas(); faiscasLimpas = false; }
    else if (!faiscasLimpas) { fctx.clearRect(0, 0, fW, fH); faiscasLimpas = true; }
    requestAnimationFrame(quadro);
  }
  if (calmo) desenharCeu(0); else requestAnimationFrame(quadro);

  // ---------- Home: o céu de Aster em pixel art ----------
  const arte = document.querySelector(".hero-art");
  if (arte) {
    const R = 128;
    const cv = document.createElement("canvas");
    cv.width = cv.height = R;
    cv.setAttribute("aria-hidden", "true");
    const x = cv.getContext("2d");
    arte.replaceChildren(cv);
    const px = (a, b, c) => { x.fillStyle = c; x.fillRect(a | 0, b | 0, 1, 1); };
    const disco = (cx, cy, r, cor) => {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + r * .8) px(cx + i, cy + j, typeof cor === "function" ? cor(i, j) : cor);
    };
    const anel = (cx, cy, r, cor, passo = 1, fase = 0) => {
      const n = Math.round(2 * Math.PI * r);
      for (let k = 0; k < n; k++) if ((k + fase) % passo === 0) {
        const a = (k / n) * Math.PI * 2; px(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), cor);
      }
    };
    const linha = (x0, y0, x1, y1, cor) => {            // Bresenham
      x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) { px(x0, y0, cor); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
    };
    const C = 64;
    const hexa = [0, 1, 2, 3, 4, 5].map((k) => { const a = -Math.PI / 2 + k * Math.PI / 3; return [C + Math.cos(a) * 38, C + Math.sin(a) * 38]; });
    const brilhos = Array.from({ length: 14 }, () => ({ x: Math.random() * R, y: Math.random() * R, f: Math.random() * 6 }));
    // Pausa quando a cena sai da tela; no modo leve, ~30 quadros/s
    let naTela = true, ultimaCena = -1e9;
    if ("IntersectionObserver" in window) new IntersectionObserver(([en]) => { naTela = en.isIntersecting; }).observe(cv);

    const cena = (ms) => {
      if (ultimaCena > 0 && (!naTela || (leve && ms - ultimaCena < 32))) { requestAnimationFrame(cena); return; }
      ultimaCena = ms;
      const t = ms / 1000;
      x.clearRect(0, 0, R, R);
      // brilhos de fundo
      for (const b of brilhos) { const v = Math.sin(t * 2 + b.f); if (v > .3) { px(b.x, b.y, v > .85 ? PALETA.albedo : "#6b4f1d"); if (v > .9) { px(b.x - 1, b.y, "#6b4f1d"); px(b.x + 1, b.y, "#6b4f1d"); px(b.x, b.y - 1, "#6b4f1d"); px(b.x, b.y + 1, "#6b4f1d"); } } }
      // órbitas
      anel(C, C, 59, "#2a2733", 1);
      anel(C, C, 52, "#6b4f1d", 3, Math.floor(t * 4) % 3);
      // hexagrama dos atributos
      linha(...hexa[0], ...hexa[2], "#3d2e12"); linha(...hexa[2], ...hexa[4], "#3d2e12"); linha(...hexa[4], ...hexa[0], "#3d2e12");
      linha(...hexa[1], ...hexa[3], "#3d2e12"); linha(...hexa[3], ...hexa[5], "#3d2e12"); linha(...hexa[5], ...hexa[1], "#3d2e12");
      anel(C, C, 38, "#3d2e12", 2);
      // Rubedo: sol carmesim pulsando com halo pontilhado
      const pulso = 1 + Math.sin(t * 2.2) * .5;
      for (let j = -26; j <= 26; j++) for (let i = -26; i <= 26; i++) {
        const d = Math.sqrt(i * i + j * j);
        if (d < 12 || d > 22 + pulso) continue;
        const k = 1 - (d - 12) / (10 + pulso);
        if (k > BAYER[((j + 32) & 3) * 4 + ((i + 32) & 3)] * 1.15) px(C + i, C + j, k > .6 ? "#7c101c" : "#3a0910");
      }
      disco(C, C, 12, (i, j) => {
        const d = Math.sqrt(i * i + j * j);
        if (d > 11.2) return PALETA.ouro;
        if (i + j < -8 && d > 6) return "#ff4a5c";
        if (d < 4 + pulso) return "#ff6b78";
        return d > 9 ? "#9a1422" : PALETA.rubedo;
      });
      px(C - 5, C - 6, "#ffd0d4"); px(C - 4, C - 6, "#ffd0d4"); px(C - 5, C - 5, "#ffd0d4");
      // nós dos atributos
      hexa.forEach(([hx, hy], k) => { disco(hx, hy, 2, PALETA.nigredo); anel(hx, hy, 2, Math.sin(t * 3 + k) > .6 ? "#ffd27a" : PALETA.ouro); });
      // Aster em órbita de Rubedo, com Albedo e Nigredo
      const a = t * (2 * Math.PI / 48) - Math.PI / 2;
      const ax = C + Math.cos(a) * 52, ay = C + Math.sin(a) * 52;
      const lx = (C - ax) / 52, ly = (C - ay) / 52;      // direção da luz (para o sol)
      anel(ax, ay, 11, "#2a2733", 2);
      disco(ax, ay, 6, PALETA.nigredo);
      disco(ax, ay, 5, (i, j) => {
        const luz = (i * lx + j * ly) / 5;
        if (luz > .45) return "#ffd27a";
        if (luz > -.15) return "#d9a441";
        return luz > -.55 ? "#8a5c12" : "#4a300a";
      });
      const ml = t * (2 * Math.PI / 9);
      const m1x = ax + Math.cos(ml) * 10, m1y = ay + Math.sin(ml) * 10;
      const m2x = ax + Math.cos(ml + Math.PI) * 10, m2y = ay + Math.sin(ml + Math.PI) * 10;
      disco(m1x, m1y, 2, (i, j) => (i * lx + j * ly > -.5 ? PALETA.albedo : "#9c98a8"));
      disco(m2x, m2y, 2, PALETA.ouro); disco(m2x, m2y, 1, PALETA.nigredo);
      if (!calmo) requestAnimationFrame(cena);
    };
    requestAnimationFrame(cena);
  }

  // ---------- Home: 2d6 de verdade (clique para rolar) ----------
  const formula = document.querySelector(".formula");
  const dados = formula ? [...formula.querySelectorAll(".dado")] : [];
  if (dados.length) {
    const saida = formula.querySelector(".dado-resultado");
    const d6 = () => 1 + Math.floor(Math.random() * 6);
    const mostrar = (el, face) => { el.dataset.face = face; el.setAttribute("aria-label", `Dado: ${face}. Clique para rolar 2d6`); };
    let rolando = false;
    const rolar = () => {
      if (rolando) return;
      rolando = true;
      formula.classList.remove("duplo-seis");
      const final = dados.map(d6);
      const terminar = () => {
        dados.forEach((d, k) => { mostrar(d, final[k]); d.classList.remove("rolando", "pousou"); void d.offsetWidth; d.classList.add("pousou"); });
        const soma = final[0] + final[1];
        const seis = final[0] === 6 && final[1] === 6;
        // Sem texto visível: o resultado só é anunciado para leitores de tela
        saida.textContent = `Resultado: ${final[0]} e ${final[1]}, total ${soma}${seis ? ". Duplo seis!" : ""}`;
        if (seis) {
          formula.classList.add("duplo-seis");
          if (!calmo) dados.forEach((d) => {
            const r = d.getBoundingClientRect();
            soltarFaiscas((r.left + r.width / 2) / CEU_ESCALA, (r.top + r.height / 2) / CEU_ESCALA, 30, 1.8, [PALETA.ouro, "#ffd27a", "#fff3cf", PALETA.albedo]);
          });
        }
        rolando = false;
      };
      if (calmo) { terminar(); return; }
      // Rolagem rápida: as faces trocam cada vez mais devagar até parar (~0,75 s)
      dados.forEach((d) => { d.classList.remove("pousou"); d.classList.add("rolando"); });
      let passo = 0;
      const girar = () => {
        dados.forEach((d) => mostrar(d, d6()));
        passo++;
        if (passo < 12) setTimeout(girar, 35 + passo * 6);
        else terminar();
      };
      girar();
    };
    dados.forEach((d) => d.addEventListener("click", rolar));
  }

  // ---------- Título com letras em onda ----------
  document.querySelectorAll(".hero h1 em, [data-px-onda]").forEach((el) => {
    if (calmo) return;
    const txt = el.textContent;
    el.setAttribute("aria-label", txt);
    el.innerHTML = [...txt].map((c, i) => `<span class="px-onda" aria-hidden="true" style="--i:${i}">${c === " " ? "&nbsp;" : c}</span>`).join("");
  });

  // ---------- Revelar ao rolar ----------
  const SELETOR_REVELA = ".section-head, .card, .entidade, .carta-g, .conceito, .condicao-card, .criacao-card, .deity, .news-item, .doc, .page-head .wrap > *, .hero .wrap > div:first-child > *";
  const vistos = new WeakSet();
  const io = "IntersectionObserver" in window && !calmo ? new IntersectionObserver((ents) => {
    let lote = 0;
    ents.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.style.setProperty("--atraso", `${Math.min(lote++, 10) * 55}ms`);
      en.target.classList.add("px-visivel");
      io.unobserve(en.target);
    });
  }, { rootMargin: "0px 0px -6% 0px" }) : null;
  const preparar = (raiz) => {
    if (!io) return;
    raiz.querySelectorAll?.(SELETOR_REVELA).forEach((el) => {
      if (vistos.has(el) || el.closest("dialog, .nav-menu, .mesa, .site-header, #gd-painel")) return;
      vistos.add(el);
      el.classList.add("px-revela");
      io.observe(el);
    });
  };
  preparar(document);
  // Catálogos montam os cards depois (dados do Supabase): observa o que chega.
  let pendente = false;
  new MutationObserver(() => {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => { pendente = false; preparar(document.getElementById("conteudo") || document.body); });
  }).observe(document.getElementById("conteudo") || document.body, { childList: true, subtree: true });

  // ---------- Inclinação 3D das cartas (segue o cursor) ----------
  if (!calmo && matchMedia("(hover: hover)").matches) {
    const SEL = ".card-link, .entidade, .carta-g, .criacao-card, .country";
    document.addEventListener("pointermove", (e) => {
      const el = e.target.closest(SEL);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - .5, ny = (e.clientY - r.top) / r.height - .5;
      const forca = el.classList.contains("carta-g") ? 16 : 7;
      el.classList.add("px-inclina");
      el.style.setProperty("--rx", `${(-ny * forca).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(nx * forca).toFixed(2)}deg`);
    }, { passive: true });
    document.addEventListener("pointerout", (e) => {
      const el = e.target.closest(SEL);
      if (!el || el.contains(e.relatedTarget)) return;
      el.classList.remove("px-inclina");
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  }

  // ---------- Botão "Animações" no rodapé ----------
  const NOMES = { completo: "completas", leve: "leves", desligado: "desligadas" };
  let botaoAnim = null;
  function atualizarBotao() {
    if (!botaoAnim) return;
    const m = raiz.dataset.anim;
    const auto = !escolhido && m !== "completo";
    botaoAnim.querySelector("b").textContent = NOMES[m] + (auto ? " (auto)" : "");
    botaoAnim.setAttribute("aria-label", `Animações: ${NOMES[m]}${auto ? ", escolhidas automaticamente" : ""}. Clique para trocar.`);
  }
  const rodape = document.querySelector(".site-footer .wrap");
  if (rodape) {
    botaoAnim = document.createElement("button");
    botaoAnim.type = "button";
    botaoAnim.className = "px-anim-botao";
    botaoAnim.title = "Trocar entre animações completas, leves (para computadores mais fracos) e desligadas";
    botaoAnim.innerHTML = '<span aria-hidden="true">✦</span> Animações: <b></b>';
    rodape.append(botaoAnim);
    atualizarBotao();
    botaoAnim.addEventListener("click", () => {
      const prox = MODOS[(MODOS.indexOf(raiz.dataset.anim) + 1) % MODOS.length];
      try { localStorage.setItem("px-animacoes", prox); } catch {}
      // Recarrega para ligar ou desligar tudo de uma vez (o navegador devolve a rolagem)
      sessionStorage.removeItem("px-transicao");
      location.reload();
    });
  }

  // ---------- Transição de tela em blocos ----------
  const BLOCO = 32;
  function transicao(entrando, aoFim) {
    const c = document.createElement("canvas");
    c.className = "px-transicao";
    const cols = Math.ceil(innerWidth / BLOCO), lins = Math.ceil(innerHeight / BLOCO);
    c.width = cols; c.height = lins;
    document.body.append(c);
    const g = c.getContext("2d");
    // ordem dos blocos: diagonal + ruído, como uma cortina de pixels
    const ordem = [];
    for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) ordem.push((i / cols) * .55 + (j / lins) * .2 + Math.random() * .25);
    const dur = entrando ? 380 : 300, t0 = performance.now();
    const passo = (ms) => {
      const p = Math.min(1, (ms - t0) / dur);
      g.clearRect(0, 0, cols, lins);
      for (let k = 0; k < ordem.length; k++) {
        const coberto = entrando ? ordem[k] >= p : ordem[k] < p;   // entrando: blocos somem; saindo: blocos cobrem
        if (!coberto) continue;
        const borda = Math.abs(ordem[k] - p) < .06;
        g.fillStyle = borda ? (k % 3 ? PALETA.rubedo : PALETA.ouro) : PALETA.nigredo;
        g.fillRect(k % cols, (k / cols) | 0, 1, 1);
      }
      if (p < 1) requestAnimationFrame(passo);
      else { if (entrando) c.remove(); aoFim && aoFim(); }
    };
    requestAnimationFrame(passo);
    return c;
  }

  if (document.documentElement.classList.contains("px-entrando")) {
    sessionStorage.removeItem("px-transicao");
    if (calmo) document.documentElement.classList.remove("px-entrando");
    else {
      const capa = transicao(true);
      capa.getContext("2d").fillRect(0, 0, capa.width, capa.height);
      document.documentElement.classList.remove("px-entrando");
    }
  }

  document.addEventListener("click", (e) => {
    if (calmo || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!a || a.target || a.hasAttribute("download") || a.dataset.termo) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.search === location.search) return;   // mesma página (âncoras)
    e.preventDefault();
    sessionStorage.setItem("px-transicao", "1");
    transicao(false, () => { location.href = url.href; });
  });
  // Voltar pelo histórico (bfcache): tira qualquer capa que tenha ficado
  addEventListener("pageshow", (e) => { if (e.persisted) document.querySelectorAll(".px-transicao").forEach((c) => c.remove()); });
})();
