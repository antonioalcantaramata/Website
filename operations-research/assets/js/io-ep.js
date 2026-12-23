/* io-ep.js · Programación estocástica (Tema 3).

   IO.epPanaderia(id, cfg): decidir cuánto producir antes de conocer la demanda.
     cfg = { precio, coste, rescate, demandas: [50, 100, 150], probs: [0.3, 0.4, 0.3],
             xmax, x, mostrarWS, mostrarPlanes, unidad }
     Dibuja el beneficio de cada escenario (rectas finas) y el beneficio esperado (en color)
     en función de x; marca el plan del valor medio (lo que promete y lo que da) y el mejor plan.

   IO.epAgricultor(id, cfg): el agricultor de Birge y Louveaux (§1.1) con tres escenarios.
     Deslizadores para el trigo y el maíz (la remolacha ocupa el resto de la tierra);
     tabla de la segunda etapa en cada escenario y beneficio esperado; botones con planes. */
(function () {
  "use strict";
  const IO = window.IO;

  function ejes(svg, W, H, m, dom, etq, opc) {
    opc = opc || {};
    const sx = (x) => m.l + ((x - dom[0][0]) / (dom[0][1] - dom[0][0])) * (W - m.l - m.r);
    const sy = (y) => H - m.b - ((y - dom[1][0]) / (dom[1][1] - dom[1][0])) * (H - m.t - m.b);
    const g = IO.s("g", { class: "ejes" }, svg);
    const y0 = opc.base !== undefined ? opc.base : 0;   // altura del eje horizontal
    IO.s("line", { x1: sx(dom[0][0]), y1: sy(y0), x2: sx(dom[0][1]), y2: sy(y0) }, g);
    IO.s("line", { x1: sx(dom[0][0]), y1: sy(dom[1][0]), x2: sx(dom[0][0]), y2: sy(dom[1][1]) }, g);
    const paso = (r) => { const s = r / 5, p = Math.pow(10, Math.floor(Math.log10(s))), f = s / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; };
    const px = paso(dom[0][1] - dom[0][0]), py = paso(dom[1][1] - dom[1][0]);
    const dec = (st) => (st >= 1 ? 0 : st >= 0.1 ? 1 : 2);
    const miles = (v, d) => (d === 0 && Math.abs(v) >= 10000 ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : IO.num(v, d));
    if (!opc.sinX) for (let v = Math.ceil(dom[0][0] / px) * px; v <= dom[0][1] + 1e-9; v += px) {
      IO.s("line", { x1: sx(v), y1: sy(y0), x2: sx(v), y2: sy(y0) + 5 }, g);
      IO.s("text", { class: "num-eje", x: sx(v), y: sy(y0) + 22, "text-anchor": "middle", text: miles(v, dec(px)) }, g);
    }
    for (let v = Math.ceil(dom[1][0] / py) * py; v <= dom[1][1] + 1e-9; v += py) {
      IO.s("line", { x1: sx(dom[0][0]) - 5, y1: sy(v), x2: sx(dom[0][0]), y2: sy(v) }, g);
      IO.s("text", { class: "num-eje", x: sx(dom[0][0]) - 9, y: sy(v) + 5, "text-anchor": "end", text: miles(v, dec(py)) }, g);
    }
    IO.s("text", { class: "etiqueta-eje", x: W - m.r, y: H - 6, "text-anchor": "end", text: etq[0] }, g);
    IO.s("text", { class: "etiqueta-eje", x: m.l - 4, y: m.t - 14, "text-anchor": "start", text: etq[1] }, g);
    return { sx, sy };
  }

  // =====================================================================
  IO.epPanaderia = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const q = cfg.precio, c = cfg.coste, r = cfg.rescate, D = cfg.demandas, P = cfg.probs;
    const ben = (x, d) => q * Math.min(d, x) + r * Math.max(x - d, 0) - c * x;
    const E = (x) => D.reduce((a, d, i) => a + P[i] * ben(x, d), 0);
    const media = D.reduce((a, d, i) => a + P[i] * d, 0);
    const xmax = cfg.xmax || 200;
    let mejor = 0, vmejor = -Infinity;
    for (let x = 0; x <= xmax; x++) { const v = E(x); if (v > vmejor + 1e-9) { vmejor = v; mejor = x; } }
    const ws = D.reduce((a, d, i) => a + P[i] * ben(d, d), 0);
    const u = cfg.unidad || "barras";

    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-ep" }, raiz);
    const zG = IO.h("div", { class: "io-ep-grafico" }, fila);
    const salida = IO.h("div", { class: "io-salida io-salida-ep" }, fila);
    const W = 620, H = 400, M = { l: 52, r: 70, t: 40, b: 50 };
    const ymax = Math.ceil(Math.max(...D.map((d) => ben(d, d))) / 20) * 20 + 10;
    const ymin = Math.min(0, Math.floor(Math.min(...D.map((d) => ben(xmax, d))) / 20) * 20);
    const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Beneficio según la producción" }, zG);
    const { sx, sy } = ejes(svg, W, H, M, [[0, xmax], [ymin, ymax]], [`${u} horneadas, x`, "beneficio (€)"]);
    // Un escenario por recta fina
    D.forEach((d, i) => {
      const pts = [0, d, xmax].map((x) => `${sx(x).toFixed(1)},${sy(ben(x, d)).toFixed(1)}`).join(" ");
      IO.s("polyline", { class: "curva-escenario", points: pts }, svg);
      IO.s("text", { class: "etiqueta-escenario", x: sx(xmax) + 6, y: sy(ben(xmax, d)) + 5, text: `d = ${d}` }, svg);
    });
    // Beneficio esperado
    const quiebros = [0, ...D, xmax];
    IO.s("polyline", { class: "curva-esperada", points: quiebros.map((x) => `${sx(x).toFixed(1)},${sy(E(x)).toFixed(1)}`).join(" ") }, svg);
    IO.s("text", { class: "etiqueta-esperada", x: sx(xmax) + 6, y: sy(E(xmax)) + 5, text: "media" }, svg);
    if (cfg.mostrarWS) {
      IO.s("line", { class: "linea-ws", x1: sx(0), y1: sy(ws), x2: sx(xmax), y2: sy(ws) }, svg);
      IO.s("text", { class: "etiqueta-ws", x: sx(4), y: sy(ws) - 7, text: "con información perfecta" }, svg);
    }
    if (cfg.mostrarPlanes !== false) {
      // Plan del valor medio: lo que promete (media en el modelo) y lo que da
      IO.s("line", { class: "guia", x1: sx(media), y1: sy(ben(media, media)), x2: sx(media), y2: sy(E(media)) }, svg);
      IO.s("circle", { class: "punto-promete", cx: sx(media), cy: sy(ben(media, media)), r: 6 }, svg);
      IO.s("text", { class: "etiqueta-plan", x: sx(media) - 8, y: sy(ben(media, media)) - (cfg.mostrarWS ? 30 : 10), "text-anchor": "end", text: `promete ${IO.num(ben(media, media), 1)}` }, svg);
      IO.s("circle", { class: "punto-da", cx: sx(media), cy: sy(E(media)), r: 6 }, svg);
      IO.s("text", { class: "etiqueta-plan", x: sx(media) + 10, y: sy(E(media)) + 20, text: `da ${IO.num(E(media), 1)}` }, svg);
      IO.s("circle", { class: "punto-mejor", cx: sx(mejor), cy: sy(vmejor), r: 6 }, svg);
      IO.s("text", { class: "etiqueta-mejor", x: sx(mejor), y: sy(vmejor) - 12, "text-anchor": "middle", text: `mejor: ${IO.num(vmejor, 1)}` }, svg);
    }
    const capa = IO.s("g", {}, svg);
    const est = { x: cfg.x !== undefined ? cfg.x : media };
    const pintar = () => {
      capa.innerHTML = "";
      const x = est.x;
      IO.s("line", { class: "linea-x", x1: sx(x), y1: sy(ymin), x2: sx(x), y2: sy(ymax) }, capa);
      D.forEach((d) => IO.s("circle", { class: "punto-escenario", cx: sx(x), cy: sy(ben(x, d)), r: 4.5 }, capa));
      IO.s("circle", { class: "punto-x", cx: sx(x), cy: sy(E(x)), r: 7 }, capa);
      let t = `<table class="io-tabla-ep"><thead><tr><th>Demanda</th><th>Prob.</th><th>Vende</th><th>Sobran</th><th>Beneficio</th></tr></thead><tbody>`;
      D.forEach((d, i) => {
        t += `<tr><td>${d}</td><td>${IO.num(P[i], 2)}</td><td>${IO.num(Math.min(d, x), 0)}</td><td>${IO.num(Math.max(x - d, 0), 0)}</td><td>${IO.num(ben(x, d), 2)} €</td></tr>`;
      });
      t += `</tbody></table><p class="destacado">Con ${IO.num(x, 0)} ${u}: beneficio esperado ${IO.num(E(x), 2)} €.</p>`;
      salida.innerHTML = t;
    };
    IO.deslizador(controles, { tex: "x", texto: "", min: 0, max: xmax, paso: 5, valor: est.x, formato: (v) => IO.num(v, 0), alCambiar: (v) => { est.x = v; pintar(); } });
    pintar();
    return { mejor, vmejor, ws };
  };

  // =====================================================================
  IO.epAgricultor = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const tierra = 500, rend = [2.5, 3, 20], coste = [150, 230, 260];
    const esc = [{ n: "Año bueno (+20 %)", f: 1.2 }, { n: "Año medio", f: 1 }, { n: "Año malo (−20 %)", f: 0.8 }];
    const segunda = (x, f) => {
      const prod = x.map((v, i) => v * rend[i] * f);
      const vt = Math.max(prod[0] - 200, 0), ct = Math.max(200 - prod[0], 0);
      const vm = Math.max(prod[1] - 240, 0), cm = Math.max(240 - prod[1], 0);
      const r36 = Math.min(prod[2], 6000), r10 = Math.max(prod[2] - 6000, 0);
      const b = 170 * vt - 238 * ct + 150 * vm - 210 * cm + 36 * r36 + 10 * r10 - x.reduce((a, v, i) => a + v * coste[i], 0);
      return { prod, vt, ct, vm, cm, r36, r10, b };
    };
    const est = { x1: cfg.x ? cfg.x[0] : 120, x2: cfg.x ? cfg.x[1] : 80 };
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const botones = IO.h("div", { class: "io-botones" }, raiz);
    const salida = IO.h("div", { class: "io-salida io-salida-agricultor" }, raiz);
    let d1, d2;
    const pintar = () => {
      const x = [est.x1, est.x2, tierra - est.x1 - est.x2];
      if (x[2] < -1e-9) { salida.innerHTML = `<p>Trigo y maíz no pueden pasar de ${tierra} ha.</p>`; return; }
      const filas = esc.map((e) => ({ e, r: segunda(x, e.f) }));
      const media = filas.reduce((a, f) => a + f.r.b / 3, 0);
      const miles = (v) => { const r = Math.round(v); const t = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); return (r < 0 ? "−" : "") + t; };
      const fmt = (v) => (v > 1e-9 ? miles(v) : "–");
      let t = `<p>Primera etapa: trigo ${IO.num(x[0], 0)} ha, maíz ${IO.num(x[1], 0)} ha, remolacha ${IO.num(x[2], 0)} ha.</p>`;
      t += `<table class="io-tabla-ep"><thead><tr><th>Escenario</th><th>Vende trigo</th><th>Compra trigo</th><th>Vende maíz</th><th>Compra maíz</th><th>Remolacha a 36 €</th><th>a 10 €</th><th>Beneficio</th></tr></thead><tbody>`;
      filas.forEach(({ e, r }) => {
        t += `<tr><td>${e.n}</td><td>${fmt(r.vt)}</td><td>${fmt(r.ct)}</td><td>${fmt(r.vm)}</td><td>${fmt(r.cm)}</td><td>${fmt(r.r36)}</td><td>${fmt(r.r10)}</td><td>${miles(r.b)} €</td></tr>`;
      });
      t += `</tbody></table><p class="destacado">Beneficio esperado (cada año con probabilidad 1/3): ${miles(media)} €.</p>`;
      salida.innerHTML = t;
    };
    d1 = IO.deslizador(controles, { tex: "x_1", min: 0, max: tierra, paso: 5, valor: est.x1, formato: (v) => IO.num(v, 0), alCambiar: (v) => { est.x1 = v; pintar(); } });
    d2 = IO.deslizador(controles, { tex: "x_2", min: 0, max: tierra, paso: 5, valor: est.x2, formato: (v) => IO.num(v, 0), alCambiar: (v) => { est.x2 = v; pintar(); } });
    const fija = (a, b) => { est.x1 = a; est.x2 = b; d1.fijar(a); d2.fijar(b); pintar(); };
    (cfg.planes || [["Plan con rendimientos medios", 120, 80], ["Plan del modelo por escenarios", 170, 80]]).forEach(([n, a, b]) => IO.boton(botones, n, () => fija(a, b)));
    pintar();
    return {};
  };

  // =====================================================================
  // IO.epRecurso(id, cfg): la función de recurso de un problema con una variable de primera etapa
  // (panadería): Q(x, ξ^s) de cada escenario (coste de la segunda etapa; negativo = ingreso),
  // su media 𝒬(x) y el coste total c·x + 𝒬(x). cfg = { precio, coste, rescate, demandas, probs, xmax, x }
  IO.epRecurso = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const q = cfg.precio, c = cfg.coste, r = cfg.rescate, D = cfg.demandas, P = cfg.probs;
    const xmax = cfg.xmax || 200;
    const Qs = (x, d) => -(q * Math.min(d, x) + r * Math.max(x - d, 0));
    const Qm = (x) => D.reduce((a, d, i) => a + P[i] * Qs(x, d), 0);
    const tot = (x) => c * x + Qm(x);
    let mejor = 0, vm = Infinity;
    for (let x = 0; x <= xmax; x++) { const v = tot(x); if (v < vm - 1e-9) { vm = v; mejor = x; } }
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-ep" }, raiz);
    const zG = IO.h("div", { class: "io-ep-grafico" }, fila);
    const salida = IO.h("div", { class: "io-salida io-salida-ep" }, fila);
    const W = 640, H = 360, M = { l: 62, r: 96, t: 34, b: 46 };
    const ymin = Math.floor(Math.min(...D.map((d) => Qs(xmax, d))) / 20) * 20 - 10, ymax = 20;
    const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Función de recurso" }, zG);
    const { sx, sy } = ejes(svg, W, H, M, [[0, xmax], [ymin, ymax]], ["barras horneadas, x", "coste (€; negativo = ingreso)"]);
    const quiebros = [0, ...D, xmax];
    D.forEach((d) => {
      IO.s("polyline", { class: "curva-escenario", points: [0, d, xmax].map((x) => `${sx(x).toFixed(1)},${sy(Qs(x, d)).toFixed(1)}`).join(" ") }, svg);
      IO.s("text", { class: "etiqueta-escenario", x: sx(xmax) + 6, y: sy(Qs(xmax, d)) + 5, text: `Q(x, ${d})` }, svg);
    });
    IO.s("polyline", { class: "curva-esperada", points: quiebros.map((x) => `${sx(x).toFixed(1)},${sy(Qm(x)).toFixed(1)}`).join(" ") }, svg);
    IO.s("text", { class: "etiqueta-esperada", x: sx(xmax) + 6, y: sy(Qm(xmax)) - 9, text: "𝒬(x)" }, svg);
    IO.s("polyline", { class: "curva-total", points: quiebros.map((x) => `${sx(x).toFixed(1)},${sy(tot(x)).toFixed(1)}`).join(" ") }, svg);
    IO.s("text", { class: "etiqueta-total", x: sx(xmax) + 6, y: sy(tot(xmax)) + 5, text: `${IO.num(c, 2)}x + 𝒬(x)` }, svg);
    D.forEach((d) => IO.s("line", { class: "guia", x1: sx(d), y1: sy(ymin), x2: sx(d), y2: sy(Qm(d)) }, svg));
    IO.s("circle", { class: "punto-mejor", cx: sx(mejor), cy: sy(vm), r: 6 }, svg);
    IO.s("text", { class: "etiqueta-mejor", x: sx(mejor) - 8, y: sy(vm) + 24, "text-anchor": "end", text: `mínimo: ${IO.num(vm, 1)}` }, svg);
    const capa = IO.s("g", {}, svg);
    const est = { x: cfg.x !== undefined ? cfg.x : 100 };
    const pintar = () => {
      capa.innerHTML = "";
      const x = est.x;
      IO.s("line", { class: "linea-x", x1: sx(x), y1: sy(ymin), x2: sx(x), y2: sy(ymax) }, capa);
      IO.s("circle", { class: "punto-x", cx: sx(x), cy: sy(Qm(x)), r: 6 }, capa);
      let t = `<table class="io-tabla-ep"><thead><tr><th>Escenario</th><th>Prob.</th><th>Q(x, ξ<sup>s</sup>)</th></tr></thead><tbody>`;
      D.forEach((d, i) => { t += `<tr><td>ξ = ${d}</td><td>${IO.num(P[i], 2)}</td><td>${IO.num(Qs(x, d), 2)}</td></tr>`; });
      t += `</tbody></table><p>𝒬(${IO.num(x, 0)}) = ${IO.num(Qm(x), 2)} €</p><p class="destacado">Coste total: ${IO.num(c, 2)} · ${IO.num(x, 0)} + 𝒬 = ${IO.num(tot(x), 2)} €</p>`;
      salida.innerHTML = t;
    };
    IO.deslizador(controles, { tex: "x", min: 0, max: xmax, paso: 5, valor: est.x, formato: (v) => IO.num(v, 0), alCambiar: (v) => { est.x = v; pintar(); } });
    pintar();
    return { mejor, vm };
  };

  // =====================================================================
  // IO.epNewsvendor(id, cfg): la regla del cociente crítico.
  //   cfg = { precio, coste, rescate, dist: { tipo: "uniforme", a, b } | { tipo: "discreta", valores, probs },
  //           unidad, xmax }
  // Dibuja la función de distribución F de la demanda, la recta horizontal α = (q − c)/(q − r)
  // y el pedido óptimo x* = F⁻¹(α); deslizadores para el coste y el rescate.
  IO.epNewsvendor = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const q = cfg.precio, d = cfg.dist;
    const est = { c: cfg.coste, r: cfg.rescate };
    const xmax = cfg.xmax || (d.tipo === "uniforme" ? d.b * 1.15 : Math.max(...d.valores) * 1.2);
    const Fx = (x) => {
      if (d.tipo === "uniforme") return x <= d.a ? 0 : x >= d.b ? 1 : (x - d.a) / (d.b - d.a);
      return d.valores.reduce((s, v, i) => s + (v <= x + 1e-9 ? d.probs[i] : 0), 0);
    };
    const Finv = (al) => {
      if (d.tipo === "uniforme") return d.a + al * (d.b - d.a);
      let acc = 0;
      for (let i = 0; i < d.valores.length; i++) { acc += d.probs[i]; if (acc >= al - 1e-9) return d.valores[i]; }
      return d.valores[d.valores.length - 1];
    };
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-ep" }, raiz);
    const zG = IO.h("div", { class: "io-ep-grafico" }, fila);
    const salida = IO.h("div", { class: "io-salida io-salida-ep" }, fila);
    const W = 620, H = 400, M = { l: 60, r: 30, t: 40, b: 50 };
    const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Regla del cociente crítico" }, zG);
    const { sx, sy } = ejes(svg, W, H, M, [[0, xmax], [0, 1.05]], [`demanda (${cfg.unidad || "unidades"})`, "F(x) = P(demanda ≤ x)"]);
    // F de la demanda
    let pts;
    if (d.tipo === "uniforme") pts = [[0, 0], [d.a, 0], [d.b, 1], [xmax, 1]];
    else {
      pts = [[0, 0]]; let acc = 0;
      d.valores.forEach((v, i) => { pts.push([v, acc]); acc += d.probs[i]; pts.push([v, acc]); });
      pts.push([xmax, acc]);
    }
    IO.s("polyline", { class: "curva-esperada", points: pts.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(" ") }, svg);
    const capa = IO.s("g", {}, svg);
    const pintar = () => {
      capa.innerHTML = "";
      const { c, r } = est;
      if (!(r < c && c < q)) { salida.innerHTML = "<p>Tiene que cumplirse rescate &lt; coste &lt; precio.</p>"; return; }
      const al = (q - c) / (q - r), xs = Finv(al);
      IO.s("line", { class: "linea-ws", x1: sx(0), y1: sy(al), x2: sx(xmax), y2: sy(al) }, capa);
      IO.s("text", { class: "etiqueta-ws", x: sx(4), y: sy(al) - 7, text: `α = ${IO.num(al, 3)}` }, capa);
      IO.s("line", { class: "guia", x1: sx(xs), y1: sy(0), x2: sx(xs), y2: sy(al) }, capa);
      IO.s("circle", { class: "punto-mejor", cx: sx(xs), cy: sy(al), r: 6 }, capa);
      IO.s("text", { class: "etiqueta-mejor", x: sx(xs) + 8, y: sy(0) - 10, text: `x* = ${IO.num(xs, 1)}` }, capa);
      salida.innerHTML =
        `<p>Quedarse corto: ${IO.texHTML("c_u = q - c")} = ${IO.num(q - c, 2)} € por unidad.</p>` +
        `<p>Pasarse: ${IO.texHTML("c_o = c - r")} = ${IO.num(c - r, 2)} € por unidad.</p>` +
        `<p>${IO.texHTML("\\alpha = \\dfrac{c_u}{c_u + c_o}")} = ${IO.num(al, 3)}</p>` +
        `<p class="destacado">Pedido óptimo: ${IO.texHTML("x^* = F^{-1}(\\alpha)")} = ${IO.num(xs, 1)}.</p>`;
    };
    IO.deslizador(controles, { tex: "c", min: Math.max(0.01, cfg.rescate + 0.01), max: q - 0.01, paso: 0.01, valor: est.c, formato: (v) => IO.num(v, 2) + " €", alCambiar: (v) => { est.c = v; pintar(); } });
    IO.deslizador(controles, { tex: "r", min: 0, max: cfg.coste - 0.01, paso: 0.01, valor: est.r, formato: (v) => IO.num(v, 2) + " €", alCambiar: (v) => { est.r = v; pintar(); } });
    pintar();
    return {};
  };

  // =====================================================================
  // IO.epFrontera(id, cfg): planes en el plano (peor año, media), con la frontera de los mejores
  // compromisos. cfg = { dom, frontera: [[peor, media], …], planes: [{ p, texto, off, clase, fragmento }],
  //   fragmentoFrontera }. En miles de €. Más arriba y más a la derecha es mejor.
  IO.epFrontera = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const W = 680, H = 470, M = { l: 62, r: 26, t: 44, b: 62 };
    const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Beneficio medio frente a beneficio del peor año de cada plan" }, raiz);
    const { sx, sy } = ejes(svg, W, H, M, cfg.dom, ["beneficio del peor año (miles de €)", "beneficio medio (miles de €)"], { base: cfg.dom[1][0] });
    const capa = (f) => IO.s("g", f === undefined ? {} : { class: "fragment", "data-fragment-index": f }, svg);
    const gF = capa(cfg.fragmentoFrontera);
    IO.s("path", { class: "curva-esperada", d: "M" + cfg.frontera.map((q) => sx(q[0]).toFixed(1) + "," + sy(q[1]).toFixed(1)).join("L") }, gF);
    cfg.planes.forEach((q) => {
      const g = capa(q.fragmento), o = q.off || [12, 6, "start"];
      IO.s("circle", { class: q.clase || "punto-da", cx: sx(q.p[0]), cy: sy(q.p[1]), r: 8 }, g);
      q.texto.forEach((t, i) => IO.s("text", { class: q.clase === "punto-x" ? "etiqueta-esperada" : "etiqueta-punto", x: sx(q.p[0]) + o[0], y: sy(q.p[1]) + o[1] + 20 * i, "text-anchor": o[2], text: t }, g));
    });
    return svg;
  };

  // =====================================================================
  // IO.epValorInfo(id, cfg): RP, EEV y WS del agricultor de B&L en vivo, según la variación v de
  // los rendimientos (escenarios +v, medio, −v, probabilidad 1/3 cada uno). RP y WS por búsqueda
  // en rejilla con refinamiento (la siembra óptima, con precisión de 0,01 ha).
  IO.epValorInfo = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const rend = [2.5, 3, 20], coste = [150, 230, 260];
    const ben = (x, f) => {
      const p0 = x[0] * rend[0] * f, p1 = x[1] * rend[1] * f, p2 = x[2] * rend[2] * f;
      return 170 * Math.max(p0 - 200, 0) - 238 * Math.max(200 - p0, 0) + 150 * Math.max(p1 - 240, 0) - 210 * Math.max(240 - p1, 0)
        + 36 * Math.min(p2, 6000) + 10 * Math.max(p2 - 6000, 0) - coste[0] * x[0] - coste[1] * x[1] - coste[2] * x[2];
    };
    const mejor = (fs) => {   // max sobre x1 + x2 + x3 = 500 de la media de ben en los factores fs
      const val = (a, b) => fs.reduce((s, f) => s + ben([a, b, 500 - a - b], f), 0) / fs.length;
      let bx = [0, 0], bv = -Infinity;
      for (let a = 0; a <= 500; a += 5) for (let b = 0; a + b <= 500; b += 5) { const v = val(a, b); if (v > bv) { bv = v; bx = [a, b]; } }
      for (const h of [1, 0.1, 0.01, 0.001, 0.0001]) {
        const [a0, b0] = bx;
        for (let a = Math.max(0, a0 - 10 * h); a <= a0 + 10 * h + 1e-9; a += h)
          for (let b = Math.max(0, b0 - 10 * h); b <= b0 + 10 * h + 1e-9 && a + b <= 500 + 1e-9; b += h) {
            const v = val(a, b); if (v > bv) { bv = v; bx = [a, b]; }
          }
      }
      return { x: [bx[0], bx[1], 500 - bx[0] - bx[1]], v: bv };
    };
    const miles = (v) => { const r = Math.round(v); return (r < 0 ? "−" : "") + String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-ep" }, raiz);
    const zG = IO.h("div", { class: "io-ep-grafico" }, fila);
    const salida = IO.h("div", { class: "io-salida io-salida-ep" }, fila);
    // Una fila por medida (WS, RP, EEV), con un punto sobre el eje de beneficio; entre filas, los
    // tramos EVPI (de RP a WS) y VSS (de EEV a RP). El eje no empieza en 0: no son barras.
    const W = 660, H = 380, M = { l: 196, r: 92, t: 20, b: 66 };
    const e0 = 80000, e1 = 120000;
    const sx = (z) => M.l + ((z - e0) / (e1 - e0)) * (W - M.l - M.r);
    const yFila = [48, 158, 268], yEje = H - M.b;
    const pintar = (v) => {
      const fs = [1 + v, 1, 1 - v];
      const rp = mejor(fs), ws = fs.reduce((s, f) => s + mejor([f]).v, 0) / 3;
      const eev = fs.reduce((s, f) => s + ben([120, 80, 300], f), 0) / 3;
      zG.innerHTML = "";
      const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "WS, RP y EEV sobre un eje de beneficio, con los tramos EVPI y VSS" }, zG);
      const g = IO.s("g", { class: "ejes" }, svg);
      IO.s("line", { x1: sx(e0), y1: yEje, x2: sx(e1), y2: yEje }, g);
      for (let z = e0; z <= e1; z += 10000) {
        IO.s("line", { x1: sx(z), y1: yEje, x2: sx(z), y2: yEje + 5 }, g);
        IO.s("text", { class: "num-eje", x: sx(z), y: yEje + 23, "text-anchor": "middle", text: miles(z) }, g);
      }
      IO.s("text", { class: "etiqueta-eje", x: sx(e1), y: H - 10, "text-anchor": "end", text: "beneficio esperado (€)" }, g);
      const filas = [["Información perfecta", "WS", ws, "barra-ws"], ["Estocástico", "RP", rp.v, "barra-rp"], ["Valor medio", "EEV", eev, "barra-eev"]];
      // Tramos entre filas: del valor menor al mayor
      [["EVPI", rp.v, ws, 0], ["VSS", eev, rp.v, 1]].forEach(([n, z0, z1, i]) => {
        const y = (yFila[i] + yFila[i + 1]) / 2;
        IO.s("line", { class: "guia", x1: sx(z1), y1: yFila[i], x2: sx(z1), y2: y }, svg);
        IO.s("line", { class: "guia", x1: sx(z0), y1: y, x2: sx(z0), y2: yFila[i + 1] }, svg);
        IO.s("line", { x1: sx(z0), y1: y, x2: sx(z1), y2: y, style: "stroke: var(--io-acento); stroke-width: 5" }, svg);
        IO.s("text", { class: "etiqueta-esperada", x: sx(z0) - 9, y: y + 6, "text-anchor": "end", text: `${n} ${miles(z1 - z0)} €` }, svg);
      });
      filas.forEach(([n, sig, z, cl], i) => {
        IO.s("text", { class: "num-eje", x: 0, y: yFila[i] + 6, text: `${n} (${sig})` }, svg);
        IO.s("circle", { class: cl, cx: sx(z), cy: yFila[i], r: 9, style: "fill-opacity: 1" }, svg);
        IO.s("text", { class: "etiqueta-barra", x: sx(z) + 15, y: yFila[i] + 6, text: miles(z) }, svg);
      });
      salida.innerHTML =
        `<p>Rendimientos: ${IO.num(100 * (1 - v), 0)} %, 100 % y ${IO.num(100 * (1 + v), 0)} % de la media.</p>` +
        `<p>Siembra estocástica: ${IO.num(rp.x[0], 2)} / ${IO.num(rp.x[1], 2)} / ${IO.num(rp.x[2], 2)} ha.</p>` +
        `<p class="destacado">EVPI = WS − RP = ${miles(ws - rp.v)} €</p><p class="destacado">VSS = RP − EEV = ${miles(rp.v - eev)} €</p>` +
        `<p class="io-nota">Máximo de beneficio: las diferencias, al revés que en un mínimo.</p>`;
    };
    const d = IO.deslizador(controles, { tex: "v", texto: "", min: 0, max: 0.4, paso: 0.01, valor: cfg.v !== undefined ? cfg.v : 0.2, formato: (x) => IO.num(100 * x, 0) + "\u00a0%", alCambiar: (x) => pintar(x) });
    pintar(d.valor);
    return {};
  };
})();
