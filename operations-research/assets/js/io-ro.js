/* io-ro.js · Optimización robusta (Tema 3, sección 3.7).

   IO.roRegion(id, cfg): PL con dos variables, max c·x, con una restricción de coeficientes inciertos
   ã_1 x_1 + ã_2 x_2 <= b (ã_j en [ā_j − ρ ā_j, ā_j + ρ ā_j]) y otras restricciones ciertas.
   Dibuja la región nominal y la región robusta con presupuesto de incertidumbre Γ (Bertsimas y Sim):
   con dos coeficientes y x >= 0, la protección es el máximo de ρ(ā_1 x_1 z_1 + ā_2 x_2 z_2) sobre
   {z_1 + z_2 <= Γ, 0 <= z <= 1}, así que la restricción robusta equivale a una restricción lineal por
   cada vértice de ese poliedro: (Γ, 0) y (0, Γ) si Γ <= 1; (1, Γ − 1) y (Γ − 1, 1) si Γ >= 1.
   Γ = 0 es el problema nominal y Γ = 2, el conjunto caja.
     cfg = {
       c: [3, 4], a: [5, 10], b: 1100,                  objetivo y restricción incierta (valores nominales)
       ciertas: [{ a: [1, 1], b: 130, nombre: "moldeo", et: 118 }],   (x >= 0 se añade solo)
       nombreIncierta: "leche", etIncierta: 12,         nombre y abscisa de la etiqueta de la recta
       rho: 0.10, gamma: 1,                             tamaño de la incertidumbre (fracción) y presupuesto
       xmax, ymax, ejes: ["x_1  fresco (kg)", "x_2  curado (kg)"],
       modo: "nominal" | "estatico" | "interactivo",
       etiquetas: { nominal: [dx, dy, "end"], robusto: [dx, dy, "start"] }   (desplazamiento de los rótulos)
     }
   Salida: plan nominal y robusto, beneficio, precio de la robustez y probabilidad de que no baste el
   recurso si cada coeficiente varía uniforme e independiente en su intervalo (área exacta).

   IO.roUmbral(id, { d: [60, 40, 30, 10], gamma: 2, z: 30, zmax: 70, unidad: "L" }): el truco del umbral.
   Una barra por desviación (de mayor a menor). Se reservan z unidades para cada una de las gamma mayores y
   se añade el exceso de toda desviación que pase de z; al lado, gamma·z, los excesos, el total y lo que
   hay que cubrir (la suma de las gamma mayores). */
(function () {
  "use strict";
  const IO = window.IO;
  const EPS = 1e-9;
  let nClip = 0;

  // ---------- Geometría ----------
  // Recorte de un polígono convexo por el semiplano a·x <= b (Sutherland–Hodgman).
  function recorta(poli, a, b) {
    const out = [];
    for (let i = 0; i < poli.length; i++) {
      const P = poli[i], Q = poli[(i + 1) % poli.length];
      const fp = a[0] * P[0] + a[1] * P[1] - b, fq = a[0] * Q[0] + a[1] * Q[1] - b;
      if (fp <= EPS) out.push(P);
      if ((fp <= EPS) !== (fq <= EPS)) {
        const t = fp / (fp - fq);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
      }
    }
    const limpio = [];
    for (const p of out) {
      const u = limpio[limpio.length - 1];
      if (!u || Math.hypot(u[0] - p[0], u[1] - p[1]) > 1e-9) limpio.push(p);
    }
    if (limpio.length > 1) {
      const f = limpio[0], u = limpio[limpio.length - 1];
      if (Math.hypot(u[0] - f[0], u[1] - f[1]) < 1e-9) limpio.pop();
    }
    return limpio;
  }
  function region(restr, X, Y) {
    let p = [[0, 0], [X, 0], [X, Y], [0, Y]];
    for (const r of restr) { p = recorta(p, r.a, r.b); if (!p.length) break; }
    return p;
  }
  function areaPoli(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; }
    return Math.abs(s) / 2;
  }
  const dot = (c, x) => c[0] * x[0] + c[1] * x[1];

  // Restricciones robustas (una por vértice del poliedro de z)
  function robustas(a, b, rho, G) {
    const zs = G <= 1 ? [[G, 0], [0, G]] : [[1, G - 1], [G - 1, 1]];
    return zs.map((z) => ({ a: [a[0] * (1 + rho * z[0]), a[1] * (1 + rho * z[1])], b }));
  }
  // Mejor vértice (máx c·x) de un polígono; ok = false si hay empate
  function mejor(P, c) {
    const v = P.map((p) => ({ p, z: dot(c, p) })).sort((u, w) => w.z - u.z);
    return { x: v[0].p, z: v[0].z, unico: v.length < 2 || v[0].z - v[1].z > 1e-7 };
  }
  // P(ã·x > b) con ã_j = ā_j (1 + ρ η_j), η_j ~ U(−1, 1) independientes: área de un recorte del cuadrado
  function probFalta(x, a, b, rho) {
    const d = [rho * a[0] * x[0], rho * a[1] * x[1]];
    const s = b - dot(a, x);
    if (d[0] + d[1] < 1e-12) return s < -1e-9 ? 1 : 0;
    // parte del cuadrado con d·η >= s  <=>  −d·η <= −s
    const P = recorta([[-1, -1], [1, -1], [1, 1], [-1, 1]], [-d[0], -d[1]], -s + 1e-9);
    return P.length >= 3 ? areaPoli(P) / 4 : 0;
  }

  // ---------- Ejes ----------
  function lienzo(parent, W, H, m, X, Y, etiquetas) {
    const svg = IO.s("svg", { class: "io-plot io-ro-plot", viewBox: `0 0 ${W} ${H}`, role: "img" }, parent);
    const sx = (x) => m.l + (x / X) * (W - m.l - m.r);
    const sy = (y) => H - m.b - (y / Y) * (H - m.t - m.b);
    const idClip = "io-ro-clip-" + (++nClip);
    const cp = IO.s("clipPath", { id: idClip }, IO.s("defs", {}, svg));
    IO.s("rect", { x: sx(0), y: sy(Y), width: sx(X) - sx(0), height: sy(0) - sy(Y) }, cp);
    const g = IO.s("g", { class: "ejes" }, svg);
    IO.s("line", { x1: sx(0), y1: sy(0), x2: sx(X), y2: sy(0) }, g);
    IO.s("line", { x1: sx(0), y1: sy(0), x2: sx(0), y2: sy(Y) }, g);
    const paso = (r) => { const s = r / 5, p = Math.pow(10, Math.floor(Math.log10(s))); const f = s / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; };
    const px = paso(X), py = paso(Y);
    for (let v = 0; v <= X + 1e-9; v += px) {
      IO.s("line", { x1: sx(v), y1: sy(0), x2: sx(v), y2: sy(0) + 5 }, g);
      IO.s("text", { class: "num-eje", x: sx(v), y: sy(0) + 22, "text-anchor": "middle", text: IO.num(v, 1) }, g);
    }
    for (let v = 0; v <= Y + 1e-9; v += py) {
      IO.s("line", { x1: sx(0) - 5, y1: sy(v), x2: sx(0), y2: sy(v) }, g);
      IO.s("text", { class: "num-eje", x: sx(0) - 9, y: sy(v) + 5, "text-anchor": "end", text: IO.num(v, 1) }, g);
    }
    escribe(IO.s("text", { class: "etiqueta-eje", x: W - m.r, y: H - 6, "text-anchor": "end" }, g), etiquetas[0]);
    escribe(IO.s("text", { class: "etiqueta-eje", x: m.l - 4, y: m.t - 14, "text-anchor": "start" }, g), etiquetas[1]);
    return { svg, sx, sy, clip: `url(#${idClip})` };
  }
  // Texto de SVG con subíndices sencillos: "x_1" -> x con 1 en subíndice.
  function escribe(el, t) {
    for (const p of String(t).split(/(_\d)/)) {
      if (/^_\d$/.test(p)) { IO.s("tspan", { dy: 6, "font-size": "0.75em", text: p[1] }, el); IO.s("tspan", { dy: -6, text: "" }, el); }
      else if (p) IO.s("tspan", { text: p }, el);
    }
  }
  const camino = (pts, sx, sy) => pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(" ") + " Z";
  // Segmento de a·x = b dentro de la ventana [0, X] x [0, Y]
  function segmento(a, b, X, Y) {
    const P = [];
    const add = (x, y) => { if (x >= -1e-9 && x <= X + 1e-9 && y >= -1e-9 && y <= Y + 1e-9) P.push([x, y]); };
    if (Math.abs(a[1]) > EPS) { add(0, b / a[1]); add(X, (b - a[0] * X) / a[1]); }
    if (Math.abs(a[0]) > EPS) { add(b / a[0], 0); add((b - a[1] * Y) / a[0], Y); }
    if (P.length < 2) return null;
    P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return [P[0], P[P.length - 1]];
  }

  // =====================================================================
  IO.roRegion = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const modo = cfg.modo || "interactivo";
    const X = cfg.xmax, Y = cfg.ymax;
    const ciertas = (cfg.ciertas || []).map((r) => ({ a: r.a, b: r.b, nombre: r.nombre, et: r.et }));
    const est = { rho: cfg.rho !== undefined ? cfg.rho : 0.1, G: cfg.gamma !== undefined ? cfg.gamma : 1 };
    const nominalR = [{ a: cfg.a, b: cfg.b }].concat(ciertas);
    const Rn = region(nominalR, X * 4, Y * 4);
    const nom = mejor(Rn, cfg.c);

    // ---------- Disposición ----------
    let controles = null, salida = null, zonaG;
    if (modo === "interactivo") {
      const fila = IO.h("div", { class: "io-fila io-fila-ro" }, raiz);
      zonaG = IO.h("div", { class: "io-ro-grafico" }, fila);
      const panel = IO.h("div", { class: "io-ro-panel" }, fila);
      controles = IO.h("div", { class: "io-ro-controles" }, panel);
      salida = IO.h("div", { class: "io-salida io-salida-ro" }, panel);
    } else {
      zonaG = IO.h("div", { class: "io-ro-grafico solo" }, raiz);
    }
    const W = 560, H = 470, M = { l: 62, r: 24, t: 44, b: 58 };
    const D = lienzo(zonaG, W, H, M, X, Y, cfg.ejes || ["x_1", "x_2"]);
    const capa = IO.s("g", { "clip-path": D.clip }, D.svg);
    const capaTexto = IO.s("g", {}, D.svg);

    function recta(a, b, cls) {
      const s = segmento(a, b, X, Y);
      if (s) IO.s("line", { class: cls, x1: D.sx(s[0][0]), y1: D.sy(s[0][1]), x2: D.sx(s[1][0]), y2: D.sy(s[1][1]) }, capa);
    }
    function rotulo(a, b, x1, texto, cls, dy, girar) {
      const y = (b - a[0] * x1) / a[1];
      const px = D.sx(x1) + 8, py = D.sy(y) + (dy || -10);
      const t = IO.s("text", { class: cls, x: px, y: py, text: texto }, capaTexto);
      if (girar) {   // paralelo a la recta, para que no la corte
        const ang = Math.atan2(D.sy((b - a[0] * (x1 + 10)) / a[1]) - D.sy(y), D.sx(x1 + 10) - D.sx(x1)) * 180 / Math.PI;
        t.setAttribute("transform", "rotate(" + ang.toFixed(2) + " " + px + " " + py + ")");
      }
    }
    function punto(x, cls, texto, off) {
      IO.s("circle", { class: cls, cx: D.sx(x[0]), cy: D.sy(x[1]), r: 7 }, capaTexto);
      if (texto) {
        const o = off || [12, -12, "start"];
        IO.s("text", { class: "etiqueta-" + cls, x: D.sx(x[0]) + o[0], y: D.sy(x[1]) + o[1], "text-anchor": o[2], text: texto }, capaTexto);
      }
    }
    const et = cfg.etiquetas || {};

    function pintar() {
      capa.innerHTML = ""; capaTexto.innerHTML = "";
      const rho = est.rho, G = est.G;
      const conRobusta = modo !== "nominal" && rho * G > 1e-12;
      const rob = robustas(cfg.a, cfg.b, rho, G);
      const Rr = conRobusta ? region(rob.concat(ciertas), X * 4, Y * 4) : Rn;
      const sol = mejor(Rr, cfg.c);
      // Regiones
      if (conRobusta) {
        IO.s("path", { class: "region-nominal", d: camino(Rn, D.sx, D.sy) }, capa);
        IO.s("path", { class: "region", d: camino(Rr, D.sx, D.sy) }, capa);
        IO.s("path", { class: "borde-nominal", d: camino(Rn, D.sx, D.sy) }, capa);
      } else {
        IO.s("path", { class: "region", d: camino(Rn, D.sx, D.sy) }, capa);
      }
      // Restricciones ciertas
      for (const r of ciertas) {
        recta(r.a, r.b, "restriccion");
        if (r.nombre && r.et !== undefined) rotulo(r.a, r.b, r.et, r.nombre, "etiqueta-restriccion", 4);
      }
      // Restricción incierta: nominal y robustas
      recta(cfg.a, cfg.b, conRobusta ? "restriccion nominal-ro" : "restriccion");
      if (conRobusta) {
        rob.forEach((r) => recta(r.a, r.b, "restriccion robusta-ro"));
      }
      if (cfg.etIncierta !== undefined) {
        rotulo(cfg.a, cfg.b, cfg.etIncierta, (cfg.nombreIncierta || "") + (conRobusta ? " (nominal)" : ""),
          conRobusta ? "etiqueta-restriccion nominal-ro" : "etiqueta-restriccion");
        if (conRobusta) {
          const xr = 0.03 * X, alto = (r) => (r.b - r.a[0] * xr) / r.a[1];
          const peor = rob.reduce((u, r) => (alto(r) < alto(u) ? r : u));   // la más baja a la izquierda, donde va el rótulo
          rotulo(peor.a, peor.b, xr, (cfg.nombreIncierta || "") + " (robusta)", "etiqueta-restriccion activa en-region", 27, true);
        }
      }
      // Recta de isobeneficio por el óptimo que se mira
      const zv = sol.z;
      const seg = segmento(cfg.c, zv, X, Y);
      if (seg) IO.s("line", { class: "iso acento", x1: D.sx(seg[0][0]), y1: D.sy(seg[0][1]), x2: D.sx(seg[1][0]), y2: D.sy(seg[1][1]) }, capa);
      // Rótulo de la recta de beneficio, si cabe entre ella y la restricción más baja (en px del dibujo)
      const xb = 0.75 * X, yb = (r) => (r.b - r.a[0] * xb) / r.a[1];
      const hueco = Math.min(...(conRobusta ? rob : [{ a: cfg.a, b: cfg.b }]).map(yb)) - yb({ a: cfg.c, b: zv });
      if (seg && D.sy(0) - D.sy(hueco) > 26) rotulo(cfg.c, zv, xb, "beneficio " + IO.num(zv, 2) + " €", "etiqueta-iso acento", -7, true);
      // Puntos
      if (conRobusta) {
        punto(nom.x, "optimo-nominal-ro", "nominal " + IO.punto(nom.x[0], nom.x[1], 2), et.nominal || [12, -16, "start"]);
        punto(sol.x, "optimo", "robusto " + IO.punto(sol.x[0], sol.x[1], 2), et.robusto || [14, -12, "start"]);
      } else {
        punto(nom.x, "optimo", IO.punto(nom.x[0], nom.x[1], 2), et.nominal || [14, -12, "start"]);
      }
      if (!salida) return;
      // ---------- Salida ----------
      const pn = probFalta(nom.x, cfg.a, cfg.b, rho), pr = probFalta(sol.x, cfg.a, cfg.b, rho);
      const pierde = nom.z - sol.z;
      const pc = (p) => IO.num(100 * p, 1) + " %";
      const filas = [
        ["", "nominal", "robusto"],
        ["plan " + IO.texHTML("(x_1, x_2)"), IO.punto(nom.x[0], nom.x[1], 2), IO.punto(sol.x[0], sol.x[1], 2)],
        ["beneficio", IO.num(nom.z, 2) + " €", IO.num(sol.z, 2) + " €"],
        ["falta " + (cfg.nombreIncierta || "recurso"), rho > 0 ? pc(pn) : "—", rho > 0 ? pc(pr) : "—"],
      ];
      let html = '<table class="io-tabla-ro"><thead><tr>' + filas[0].map((t) => `<th>${t}</th>`).join("") + "</tr></thead><tbody>";
      for (const f of filas.slice(1)) html += `<tr><td>${f[0]}</td><td>${f[1]}</td><td class="rob">${f[2]}</td></tr>`;
      html += "</tbody></table>";
      if (rho > 0 && G > 0) {
        html += `<p class="destacado">Precio de la robustez: ${IO.num(pierde, 2)} € (${IO.num((100 * pierde) / nom.z, 1)} % del beneficio nominal).</p>`;
      } else {
        html += `<p>Sin protección, el plan robusto es el nominal.</p>`;
      }
      html += `<p class="io-nota">Probabilidad de que falte ${cfg.nombreIncierta || "recurso"} si cada coeficiente varía al azar, uniforme e independiente, en su intervalo.</p>`;
      salida.innerHTML = html;
    }

    if (controles) {
      IO.deslizador(controles, {
        tex: "\\rho", texto: " desviación", min: 0, max: cfg.rhoMax || 0.25, paso: 0.01, valor: est.rho,
        formato: (v) => "±" + IO.num(100 * v, 0) + " %", aria: "tamaño de la incertidumbre",
        alCambiar: (v) => { est.rho = v; pintar(); },
      });
      IO.deslizador(controles, {
        tex: "\\Gamma", texto: " presupuesto", min: 0, max: 2, paso: 0.05, valor: est.G,
        formato: (v) => IO.num(v, 2), aria: "presupuesto de incertidumbre",
        alCambiar: (v) => { est.G = v; pintar(); },
      });
    }
    pintar();
    return { nominal: nom };
  };

  // =====================================================================
  // El truco del umbral
  IO.roUmbral = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const d = cfg.d.slice().sort((a, b) => b - a), G = cfg.gamma, n = d.length;
    const ud = cfg.unidad ? " " + cfg.unidad : "";
    const zmax = cfg.zmax || d[0] + 10;
    const suma = (v) => v.reduce((a, b) => a + b, 0);
    const cubrir = suma(d.slice(0, G));
    let z = cfg.z;

    const fila = IO.h("div", { class: "io-fila io-fila-umbral" }, raiz);
    const zonaG = IO.h("div", { class: "io-umbral-grafico" }, fila);
    const panel = IO.h("div", { class: "io-ro-panel" }, fila);
    const W = 640, H = 400, m = { l: 14, r: 88, t: 34, b: 74 };
    const svg = IO.s("svg", { class: "io-plot io-umbral-plot", viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": "Una barra por desviación, el umbral z como línea horizontal, la reserva y los excesos" }, zonaG);
    const paso = (W - m.l - m.r) / n, ancho = 0.8 * paso;
    const bx = (j) => m.l + j * paso + (paso - ancho) / 2;
    const sy = (v) => H - m.b - (v / zmax) * (H - m.t - m.b);
    const capa = IO.s("g", {}, svg);

    const deslizador = IO.deslizador(panel, {
      tex: "z", texto: " umbral", min: 0, max: zmax, paso: 5, valor: z,
      formato: (v) => IO.num(v, 0) + ud, aria: "umbral z",
      alCambiar: (v) => { z = v; pintar(); },
    });
    const salida = IO.h("div", { class: "io-salida io-salida-ro io-salida-umbral" }, panel);

    const rect = (cls, j, v0, v1) => { if (v1 > v0) IO.s("rect", { class: cls, x: bx(j), y: sy(v1), width: ancho, height: sy(v0) - sy(v1) }, capa); };
    const texto = (cls, x, y, t, ancla) => IO.s("text", { class: cls, x, y, "text-anchor": ancla || "middle", text: t }, capa);
    const centro = (j) => bx(j) + ancho / 2;

    function pintar() {
      capa.innerHTML = "";
      const p = d.map((v) => Math.max(v - z, 0));
      d.forEach((v, j) => {
        if (j < G) {
          rect("reserva", j, 0, Math.min(z, v));
          rect("sobra", j, v, z);                    // reserva que pasa de la desviación
        }
        rect("exceso", j, z, v);
        rect("barra", j, 0, v);
        if (j < G && Math.min(z, v) >= 10) texto("rotulo-barra", centro(j), (sy(0) + sy(Math.min(z, v))) / 2 + 8, "reserva");
        if (p[j] >= 10) texto("rotulo-barra claro", centro(j), (sy(z) + sy(v)) / 2 + 8, "exceso " + IO.num(p[j], 0));
        if (j < G && z - v >= 10) texto("rotulo-barra", centro(j), (sy(v) + sy(z)) / 2 + 8, "sobra");
        if (!(j < G && z > v)) texto("valor-barra", centro(j), sy(v) - 10, IO.num(v, 0) + ud);
      });
      // Eje y qué hay que cubrir
      IO.s("line", { class: "base", x1: m.l, y1: sy(0), x2: W - m.r, y2: sy(0) }, capa);
      d.forEach((v, j) => texto("num-eje", centro(j), sy(0) + 23, (j + 1) + ".ª"));
      const yb = sy(0) + 34;
      IO.s("line", { class: "llave", x1: bx(0), y1: yb, x2: bx(G - 1) + ancho, y2: yb }, capa);
      texto("etiqueta-llave", bx(0), yb + 28, "lo que hay que cubrir: " + d.slice(0, G).join(" + ") + " = " + IO.num(cubrir, 0) + ud, "start");
      // Umbral
      IO.s("line", { class: "umbral", x1: m.l, y1: sy(z), x2: W - m.r + 6, y2: sy(z) }, capa);
      texto("etiqueta-umbral", W - m.r + 12, sy(z) + 6, "z = " + IO.num(z, 0), "start");

      // Cuentas
      const ex = p.filter((v) => v > 0), sEx = suma(p), total = G * z + sEx, mas = total - cubrir;
      let msj;
      if (mas < 1e-9) msj = "Justo lo que hay que cubrir.";
      else if (z < d[G]) {
        const otras = d.map((v, j) => j).filter((j) => j >= G && p[j] > 0).map((j) => (j + 1) + ".ª");
        msj = `${IO.num(mas, 0)}${ud} de más: el exceso de la ${otras.join(" y la ")}, que no ${otras.length > 1 ? "están" : "está"} entre las ${G} mayores.`;
      } else msj = `${IO.num(mas, 0)}${ud} de más: la reserva pasa de la ${z > d[0] ? "1.ª y de la " : ""}${G}.ª desviación.`;
      salida.innerHTML = '<table class="io-tabla-ro"><tbody>'
        + `<tr><td>reserva ${IO.texHTML("\\Gamma z")}</td><td>${G} · ${IO.num(z, 0)}</td><td>${IO.num(G * z, 0)}${ud}</td></tr>`
        + `<tr><td>excesos ${IO.texHTML("p_j")}</td><td>${ex.length > 1 ? ex.join(" + ") : ""}</td><td class="rob">${IO.num(sEx, 0)}${ud}</td></tr>`
        + `<tr class="total"><td>total</td><td></td><td>${IO.num(total, 0)}${ud}</td></tr>`
        + `</tbody></table><p class="mensaje${mas < 1e-9 ? " destacado" : ""}">${msj}</p>`;
    }
    pintar();
    return { fijar(v) { deslizador.fijar(v); z = v; pintar(); } };
  };
})();
