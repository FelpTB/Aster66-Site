/* Mesa do Mestre — dados (sem DOM).
   rolar("2d6+3"), teste(atributo, {vantagem, bonus}) e ruptura(). Exposto como window.MesaDados. */
(function () {
  "use strict";

  const R = window.MesaRegras;

  function d(lados) {
    const buf = new Uint32Array(1);
    // descarta o topo para não viciar o resultado
    const lim = Math.floor(0x100000000 / lados) * lados;
    do { crypto.getRandomValues(buf); } while (buf[0] >= lim);
    return (buf[0] % lados) + 1;
  }

  // Expressão simples: termos "NdM", números, separados por + ou −. Ex.: "2d6+3", "1d6 - 1", "3d8+1d4".
  function rolar(expr) {
    const limpo = String(expr || "").toLowerCase().replace(/\s+/g, "").replace(/−/g, "-");
    if (!limpo || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(limpo)) throw new Error("Expressão inválida. Use algo como 2d6+3.");
    let total = 0;
    const partes = [];
    for (const m of limpo.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
      if (m[3]) {
        const n = Math.min(100, parseInt(m[2] || "1", 10)), lados = Math.min(1000, parseInt(m[3], 10));
        const sinal = m[1] === "-" ? -1 : 1;
        const dados = Array.from({ length: n }, () => d(lados));
        const soma = dados.reduce((a, b) => a + b, 0) * sinal;
        total += soma;
        partes.push({ tipo: "dados", n, lados, dados, sinal, soma, maximo: dados.every((x) => x === lados) });
      } else {
        const v = parseInt(m[5], 10) * (m[4] === "-" ? -1 : 1);
        total += v;
        partes.push({ tipo: "fixo", valor: v });
      }
    }
    const texto = partes.map((p, i) => {
      const sinal = (p.sinal || Math.sign(p.valor)) < 0 ? " − " : i ? " + " : "";
      return p.tipo === "dados" ? `${sinal}${p.n}d${p.lados} [${p.dados.join(", ")}]` : `${sinal}${Math.abs(p.valor)}`;
    }).join("");
    return { expr: limpo, total, partes, texto };
  }

  // Teste: 2d6 + atributo (+ bônus). Vantagem: rola 3 e fica com os 2 maiores (o jogador pode trocar na mesa).
  function teste(atributo, op) {
    op = op || {};
    const n = op.vantagem ? 3 : 2;
    const dados = Array.from({ length: n }, () => d(6));
    const mantidos = [...dados].sort((a, b) => b - a).slice(0, 2);
    const base = mantidos[0] + mantidos[1];
    const total = base + (Number(atributo) || 0) + (Number(op.bonus) || 0);
    let excepcional = null;
    if (mantidos[0] === 1 && mantidos[1] === 1) excepcional = "desanimo";
    if (mantidos[0] === 6 && mantidos[1] === 6) excepcional = "motivacao";
    const resultado = op.dificuldade != null && op.dificuldade !== "" ? (total >= Number(op.dificuldade) ? "sucesso" : "fracasso") : null;
    return { dados, mantidos, base, atributo: Number(atributo) || 0, bonus: Number(op.bonus) || 0, total, excepcional, repetidos: mantidos[0] === mantidos[1], resultado };
  }

  function ruptura(n) {
    return Array.from({ length: Math.max(1, n || 1) }, () => { const v = d(6); return Object.assign({ valor: v }, R.RUPTURA[v]); });
  }

  window.MesaDados = { d, rolar, teste, ruptura };
})();
