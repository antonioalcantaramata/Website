/* io-mo.js · Optimización multiobjetivo con dos objetivos.

   IO.moBiobjetivo(id, cfg): PL con dos variables y dos objetivos lineales. Dibuja el espacio de
   decisiones (región factible) y el de objetivos (su imagen), con la frontera de Pareto.
     cfg = {
       restricciones: [{ a: [1, 1], b: 10, op: "<=" }, ...]   (x >= 0 se añade solo)
       objetivos: [{ nombre, c: [5, 4], sentido: "max" }, { nombre, c: [3, 1], sentido: "min" }]
       eje: [i, j]           objetivo del eje horizontal (i) y del vertical (j) del espacio de objetivos
       xmax, ymax            límites del espacio de decisiones; fmax: [máx. horizontal, máx. vertical]
       modo: "estatico" | "punto" | "ponderacion" | "epsilon"
       fragmentos: { frontera: k, ideal: k, nadir: k }   (solo en modo estático; el nadir solo se dibuja si se pide)
       mostrarFrontera: false, mostrarIdeal: false       no dibujar la frontera o el punto ideal
       soloObjetivos: true                               solo el espacio de objetivos
       wmax: límite del deslizador de ponderación (precio del objetivo horizontal en unidades del vertical)
     }
   En «ponderacion», se maximiza f_vertical − w·f_horizontal (objetivo vertical a maximizar y
   horizontal a minimizar): w es el precio interno del objetivo horizontal.
   En «epsilon», se optimiza el objetivo vertical con el horizontal acotado por ε.

   IO.moPuntos(id, cfg): conjunto finito de alternativas con dos objetivos a minimizar.
     cfg = { puntos: [{ n: "A", x: 2, y: 10 }, ...], ejes: [texto x, texto y], xmax, ymax,
             modo: "estatico" | "ponderacion" | "epsilon", fragmentos: { dominadas, eficientes, ideal, envolvente } }
   En «ponderacion», se minimiza (1 − λ)·x + λ·y: λ pesa el segundo objetivo (eje vertical), como en la hoja de notación. */
(function () {
  "use strict";
  const IO = window.IO;
  const EPS = 1e-7;
  let nRecorte = 0;

  // ---------- Geometría ----------
  function normaliza(r) {
    if (r.op === ">=") return { a: [-r.a[0], -r.a[1]], b: -r.b };
    return { a: [r.a[0], r.a[1]], b: r.b };
  }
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
    if (limpio.length > 1 && Math.hypot(limpio[0][0] - limpio[limpio.length - 1][0], limpio[0][1] - limpio[limpio.length - 1][1]) < 1e-9) limpio.pop();
    return limpio;
  }
  function region(restr, X, Y) {
    let p = [[0, 0], [X, 0], [X, Y], [0, Y]];
    for (const r of restr) { const n = normaliza(r); p = recorta(p, n.a, n.b); if (!p.length) break; }
    return p;
  }
  const dot = (c, x) => c[0] * x[0] + c[1] * x[1];

  // ---------- Ejes y escalas ----------
  function lienzo(parent, W, H, m, dom, etiquetas, cls) {
    const svg = IO.s("svg", { class: "io-plot " + (cls || ""), viewBox: `0 0 ${W} ${H}`, role: "img" }, parent);
    const sx = (x) => m.l + ((x - dom[0][0]) / (dom[0][1] - dom[0][0])) * (W - m.l - m.r);
    const sy = (y) => H - m.b - ((y - dom[1][0]) / (dom[1][1] - dom[1][0])) * (H - m.t - m.b);
    const idClip = "io-mo-clip-" + (++nRecorte);
    const cp = IO.s("clipPath", { id: idClip }, IO.s("defs", {}, svg));
    IO.s("rect", { x: sx(dom[0][0]), y: sy(dom[1][1]), width: sx(dom[0][1]) - sx(dom[0][0]), height: sy(dom[1][0]) - sy(dom[1][1]) }, cp);
    const g = IO.s("g", { class: "ejes" }, svg);
    IO.s("line", { x1: sx(dom[0][0]), y1: sy(dom[1][0]), x2: sx(dom[0][1]), y2: sy(dom[1][0]) }, g);
    IO.s("line", { x1: sx(dom[0][0]), y1: sy(dom[1][0]), x2: sx(dom[0][0]), y2: sy(dom[1][1]) }, g);
    const paso = (r) => { const s = r / 5, p = Math.pow(10, Math.floor(Math.log10(s))); const f = s / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; };
    const px = paso(dom[0][1] - dom[0][0]), py = paso(dom[1][1] - dom[1][0]);
    for (let v = dom[0][0]; v <= dom[0][1] + 1e-9; v += px) {
      IO.s("line", { x1: sx(v), y1: sy(dom[1][0]), x2: sx(v), y2: sy(dom[1][0]) + 5 }, g);
      IO.s("text", { class: "num-eje", x: sx(v), y: sy(dom[1][0]) + 22, "text-anchor": "middle", text: IO.num(v, 1) }, g);
    }
    for (let v = dom[1][0]; v <= dom[1][1] + 1e-9; v += py) {
      IO.s("line", { x1: sx(dom[0][0]) - 5, y1: sy(v), x2: sx(dom[0][0]), y2: sy(v) }, g);
      IO.s("text", { class: "num-eje", x: sx(dom[0][0]) - 9, y: sy(v) + 5, "text-anchor": "end", text: IO.num(v, 1) }, g);
    }
    const ex = IO.s("text", { class: "etiqueta-eje", x: W - m.r, y: H - 6, "text-anchor": "end" }, g);
    const ey = IO.s("text", { class: "etiqueta-eje", x: m.l - 4, y: m.t - 14, "text-anchor": "start" }, g);
    escribe(ex, etiquetas[0]); escribe(ey, etiquetas[1]);
    return { svg, sx, sy, clip: `url(#${idClip})` };
  }
  // Texto de SVG con subíndices sencillos: "x_1" -> x con 1 en subíndice.
  function escribe(el, t) {
    const partes = String(t).split(/(_\d)/);
    for (const p of partes) {
      if (/^_\d$/.test(p)) IO.s("tspan", { class: "sub", dy: 6, "font-size": "0.75em", text: p[1] }, el), IO.s("tspan", { dy: -6, text: "" }, el);
      else if (p) IO.s("tspan", { text: p }, el);
    }
  }
  const camino = (pts, sx, sy, cerrar) => pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(" ") + (cerrar ? " Z" : "");
  function fragmento(el, k) { if (k !== undefined && k !== null) { el.classList.add("fragment"); el.setAttribute("data-fragment-index", k); } return el; }

  // =====================================================================
  IO.moBiobjetivo = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const [ih, iv] = cfg.eje || [1, 0];
    const oh = cfg.objetivos[ih], ov = cfg.objetivos[iv];
    const sh = oh.sentido === "min" ? 1 : -1, sv = ov.sentido === "min" ? 1 : -1;   // g = s·f se minimiza
    const R = region(cfg.restricciones, cfg.xmax * 4, cfg.ymax * 4);
    const fh = (x) => dot(oh.c, x), fv = (x) => dot(ov.c, x);
    const img = (x) => [fh(x), fv(x)];

    // Mejor valor del objetivo vertical con el horizontal acotado: f_h <= e (si se minimiza) o >= e.
    function optEps(e) {
      const P = recorta(R, [sh * oh.c[0], sh * oh.c[1]], sh * e);
      if (!P.length) return null;
      let mejor = null;
      for (const p of P) { const g = sv * fv(p); if (!mejor || g < mejor.g - EPS) mejor = { g, x: p }; }
      return { valor: fv(mejor.x), x: mejor.x };
    }
    function optEpsH(e) {   // lo mismo con los papeles cambiados (para comprobar dominancia)
      const P = recorta(R, [sv * ov.c[0], sv * ov.c[1]], sv * e);
      if (!P.length) return null;
      let mejor = null;
      for (const p of P) { const g = sh * fh(p); if (!mejor || g < mejor.g - EPS) mejor = { g, x: p }; }
      return { valor: fh(mejor.x), x: mejor.x };
    }
    function dominador(x) {
      const a = optEps(fh(x));
      if (a && sv * a.valor < sv * fv(x) - 1e-6) return a.x;
      const b = optEpsH(fv(x));
      if (b && sh * b.valor < sh * fh(x) - 1e-6) return b.x;
      return null;
    }
    const eficiente = (x) => dominador(x) === null;
    const efV = R.map(eficiente);
    // Frontera: vértices eficientes ordenados por el objetivo horizontal
    const frontV = R.filter((p, i) => efV[i]).sort((p, q) => fh(p) - fh(q));
    const frontI = frontV.map(img);
    const hs = frontI.map((p) => p[0]), vs = frontI.map((p) => p[1]);
    const ideal = [sh > 0 ? Math.min(...hs) : Math.max(...hs), sv > 0 ? Math.min(...vs) : Math.max(...vs)];

    // ---------- Disposición ----------
    let controles = null;
    if (cfg.modo && cfg.modo !== "estatico") controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-mo" }, raiz);
    const zD = IO.h("div", { class: "io-mo-panel" }, fila);
    const zO = IO.h("div", { class: "io-mo-panel" }, fila);
    const salida = cfg.modo && cfg.modo !== "estatico" ? IO.h("div", { class: "io-salida io-salida-mo" }, raiz) : null;
    const W = 520, H = 405, M = { l: 58, r: 22, t: 40, b: 58 };
    const D = lienzo(zD, W, H, M, [[0, cfg.xmax], [0, cfg.ymax]], cfg.ejesDecision || ["x_1", "x_2"], "io-mo-decision");
    if (cfg.soloObjetivos) { zD.style.display = "none"; zO.classList.add("unico"); }
    const O = lienzo(zO, W, H, M, [[0, cfg.fmax[0]], [0, cfg.fmax[1]]], [oh.nombre, ov.nombre], "io-mo-objetivos");
    IO.s("path", { class: "region", d: camino(R, D.sx, D.sy, true) }, D.svg);
    IO.s("path", { class: "region", d: camino(R.map(img), O.sx, O.sy, true) }, O.svg);
    IO.s("text", { class: "titulo-panel", x: W - M.r, y: 24, "text-anchor": "end", text: "espacio de decisiones" }, D.svg);
    IO.s("text", { class: "titulo-panel", x: W - M.r, y: 24, "text-anchor": "end", text: "espacio de objetivos" }, O.svg);
    // Aristas eficientes (en los dos espacios)
    const gF = fragmento(IO.s("g", { class: "capa-frontera" }, D.svg), cfg.modo === "estatico" && cfg.fragmentos ? cfg.fragmentos.frontera : null);
    const gFO = fragmento(IO.s("g", { class: "capa-frontera" }, O.svg), cfg.modo === "estatico" && cfg.fragmentos ? cfg.fragmentos.frontera : null);
    if (cfg.mostrarFrontera === false) { gF.style.display = "none"; gFO.style.display = "none"; }
    for (let i = 0; i < R.length; i++) {
      const p = R[i], q = R[(i + 1) % R.length];
      if (efV[i] && efV[(i + 1) % R.length] && eficiente([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])) {
        IO.s("line", { class: "frontera", x1: D.sx(p[0]), y1: D.sy(p[1]), x2: D.sx(q[0]), y2: D.sy(q[1]) }, gF);
      }
    }
    if (frontI.length > 1) IO.s("path", { class: "frontera", d: camino(frontI, O.sx, O.sy, false) }, gFO);
    for (const p of frontI) IO.s("circle", { class: "vertice-frontera", cx: O.sx(p[0]), cy: O.sy(p[1]), r: 4.5 }, gFO);
    for (const p of frontV) IO.s("circle", { class: "vertice-frontera", cx: D.sx(p[0]), cy: D.sy(p[1]), r: 4.5 }, gF);
    if (frontI.length === 1) IO.s("circle", { class: "vertice-frontera", cx: O.sx(frontI[0][0]), cy: O.sy(frontI[0][1]), r: 6 }, gFO);
    // Punto ideal
    if (cfg.mostrarIdeal !== false) {
      const gI = fragmento(IO.s("g", {}, O.svg), cfg.modo === "estatico" && cfg.fragmentos ? cfg.fragmentos.ideal : null);
      IO.s("circle", { class: "ideal", cx: O.sx(ideal[0]), cy: O.sy(ideal[1]), r: 7 }, gI);
      IO.s("text", { class: "etiqueta-ideal", x: O.sx(ideal[0]) + 12, y: O.sy(ideal[1]) + 6, text: "ideal" }, gI);
    }
    // Punto nadir: el peor valor de cada objetivo en la frontera
    if (cfg.fragmentos && cfg.fragmentos.nadir !== undefined) {
      const nadir = [sh > 0 ? Math.max(...hs) : Math.min(...hs), sv > 0 ? Math.max(...vs) : Math.min(...vs)];
      const gN = fragmento(IO.s("g", {}, O.svg), cfg.fragmentos.nadir);
      IO.s("circle", { class: "ideal", cx: O.sx(nadir[0]), cy: O.sy(nadir[1]), r: 7 }, gN);
      IO.s("text", { class: "etiqueta-ideal", x: O.sx(nadir[0]) - 12, y: O.sy(nadir[1]) + 6, "text-anchor": "end", text: "nadir" }, gN);
    }
    const capaD = IO.s("g", { "clip-path": D.clip }, D.svg), capaO = IO.s("g", { "clip-path": O.clip }, O.svg);
    if (!cfg.modo || cfg.modo === "estatico") return { frontera: frontV };

    const num = (v) => IO.num(v, 2);
    const pnt = (x) => IO.punto(x[0], x[1], 2);
    function marca(x, cls) {
      IO.s("circle", { class: "punto-mo " + (cls || ""), cx: D.sx(x[0]), cy: D.sy(x[1]), r: 7 }, capaD);
      const f = img(x);
      IO.s("circle", { class: "punto-mo " + (cls || ""), cx: O.sx(f[0]), cy: O.sy(f[1]), r: 7 }, capaO);
    }
    const txt = (x) => `${ov.nombre.toLowerCase()} ${num(fv(x))}, ${oh.nombre.toLowerCase()} ${num(fh(x))}`;

    // ---------- Modo punto: ¿está dominado? ----------
    if (cfg.modo === "punto") {
      const est = { x1: cfg.punto ? cfg.punto[0] : 4, x2: cfg.punto ? cfg.punto[1] : 2 };
      const pintar = () => {
        capaD.innerHTML = ""; capaO.innerHTML = "";
        const x = [est.x1, est.x2];
        const fact = cfg.restricciones.every((r) => { const n = normaliza(r); return dot(n.a, x) <= n.b + 1e-9; });
        if (!fact) { marca(x, "no-factible"); salida.innerHTML = `<p>El plan ${pnt(x)} no es factible.</p>`; return; }
        const f = img(x);
        // Zona de los puntos que lo dominarían: mejores o iguales en los dos objetivos
        const x0 = sh > 0 ? 0 : f[0], x1 = sh > 0 ? f[0] : cfg.fmax[0];
        const y0 = sv > 0 ? 0 : f[1], y1 = sv > 0 ? f[1] : cfg.fmax[1];
        IO.s("rect", { class: "cono-dominancia", x: O.sx(x0), y: O.sy(y1), width: O.sx(x1) - O.sx(x0), height: O.sy(y0) - O.sy(y1) }, capaO);
        const d = dominador(x);
        if (d) {
          const fd = img(d);
          IO.s("line", { class: "flecha-dominancia", x1: O.sx(f[0]), y1: O.sy(f[1]), x2: O.sx(fd[0]), y2: O.sy(fd[1]) }, capaO);
          IO.s("circle", { class: "punto-mo dominador", cx: O.sx(fd[0]), cy: O.sy(fd[1]), r: 6 }, capaO);
          IO.s("circle", { class: "punto-mo dominador", cx: D.sx(d[0]), cy: D.sy(d[1]), r: 6 }, capaD);
          marca(x, "dominado");
          salida.innerHTML = `<p>Plan ${pnt(x)}: ${txt(x)}.</p><p class="destacado">Dominado: el plan ${pnt(d)} da ${txt(d)}.</p>`;
        } else {
          marca(x, "eficiente");
          salida.innerHTML = `<p>Plan ${pnt(x)}: ${txt(x)}.</p><p class="destacado">Eficiente: ningún plan factible mejora un objetivo sin empeorar el otro.</p>`;
        }
      };
      IO.deslizador(controles, { tex: "x_1", min: 0, max: cfg.xmax, paso: 0.25, valor: est.x1, formato: (v) => IO.num(v, 2), alCambiar: (v) => { est.x1 = v; pintar(); } });
      IO.deslizador(controles, { tex: "x_2", min: 0, max: cfg.ymax, paso: 0.25, valor: est.x2, formato: (v) => IO.num(v, 2), alCambiar: (v) => { est.x2 = v; pintar(); } });
      pintar();
      return {};
    }

    // ---------- Modo ponderación: max f_v − w·f_h ----------
    if (cfg.modo === "ponderacion") {
      const est = { w: cfg.w !== undefined ? cfg.w : 1 };
      const pintar = () => {
        capaD.innerHTML = ""; capaO.innerHTML = "";
        const w = est.w;
        const val = (x) => fv(x) - w * fh(x);
        const best = Math.max(...R.map(val));
        const opt = R.filter((x) => Math.abs(val(x) - best) < 1e-6);
        // Recta de isovalor en el espacio de objetivos: f_v = best + w·f_h
        const a = 0, b = cfg.fmax[0];
        IO.s("line", { class: "iso acento", x1: O.sx(a), y1: O.sy(best + w * a), x2: O.sx(b), y2: O.sy(best + w * b) }, capaO);
        if (opt.length > 1) {
          const io = opt.map(img);
          IO.s("line", { class: "iso-tramo", x1: O.sx(io[0][0]), y1: O.sy(io[0][1]), x2: O.sx(io[1][0]), y2: O.sy(io[1][1]) }, capaO);
          IO.s("line", { class: "iso-tramo", x1: D.sx(opt[0][0]), y1: D.sy(opt[0][1]), x2: D.sx(opt[1][0]), y2: D.sy(opt[1][1]) }, capaD);
          salida.innerHTML = `<p>Con ${IO.texHTML("w = " + IO.numTeX(w, 3))}, empatan ${opt.map(pnt).join(" y ")}: todo el tramo entre ellos es óptimo.</p>`;
        } else {
          marca(opt[0], "optimo-mo");
          salida.innerHTML = `<p>Con ${IO.texHTML("w = " + IO.numTeX(w, 3))}: plan ${pnt(opt[0])}, ${txt(opt[0])}.</p><p class="destacado">Al mover el peso, la solución salta de vértice en vértice de la frontera.</p>`;
        }
      };
      IO.deslizador(controles, { tex: "w", texto: cfg.textoW || "", min: 0, max: cfg.wmax || 6, paso: cfg.pasoW || 0.025, valor: est.w, formato: (v) => IO.num(v, 3), alCambiar: (v) => { est.w = v; pintar(); } });
      pintar();
      return {};
    }

    // ---------- Modo ε-restricción ----------
    if (cfg.modo === "epsilon") {
      const emin = frontI[0][0], emax = frontI[frontI.length - 1][0];
      const est = { e: cfg.e !== undefined ? cfg.e : (emin + emax) / 2 };
      const pintar = () => {
        capaD.innerHTML = ""; capaO.innerHTML = "";
        const e = est.e;
        // Parte de la región que respeta la cota
        const P = recorta(R, [sh * oh.c[0], sh * oh.c[1]], sh * e);
        if (P.length) {
          IO.s("path", { class: "region-eps", d: camino(P, D.sx, D.sy, true) }, capaD);
          IO.s("path", { class: "region-eps", d: camino(P.map(img), O.sx, O.sy, true) }, capaO);
        }
        IO.s("line", { class: "linea-eps", x1: O.sx(e), y1: O.sy(0), x2: O.sx(e), y2: O.sy(cfg.fmax[1]) }, capaO);
        IO.s("text", { class: "etiqueta-eps", x: O.sx(e) + 6, y: O.sy(cfg.fmax[1]) + 16, text: "ε" }, capaO);
        // Recta de la cota en el espacio de decisiones: c_h·x = e
        const c = oh.c, pts = [];
        if (Math.abs(c[1]) > 1e-12) { pts.push([0, e / c[1]], [cfg.xmax, (e - c[0] * cfg.xmax) / c[1]]); }
        else pts.push([e / c[0], 0], [e / c[0], cfg.ymax]);
        IO.s("line", { class: "linea-eps", x1: D.sx(pts[0][0]), y1: D.sy(pts[0][1]), x2: D.sx(pts[1][0]), y2: D.sy(pts[1][1]) }, capaD);
        const r = optEps(e);
        if (!r) { salida.innerHTML = `<p>Con ${IO.texHTML("\\varepsilon = " + IO.numTeX(e, 2))} no hay planes factibles.</p>`; return; }
        marca(r.x, "optimo-mo");
        const h = 1e-3;
        const dcha = optEps(e + h), izda = optEps(e - h);
        const pd = dcha ? (dcha.valor - r.valor) / h : NaN, pi = izda ? (r.valor - izda.valor) / h : NaN;
        let ps;
        if (!isNaN(pi) && !isNaN(pd) && Math.abs(pi - pd) > 1e-3) ps = `cambia: ${IO.num(pi, 3)} a la izquierda y ${IO.num(pd, 3)} a la derecha`;
        else ps = IO.num(isNaN(pd) ? pi : pd, 3);
        salida.innerHTML = `<p>${IO.texHTML("\\varepsilon = " + IO.numTeX(e, 2))}: plan ${pnt(r.x)}, ${txt(r.x)}.</p>` +
          `<p class="destacado">Precio sombra de la cota: ${ps} (${ov.nombre.toLowerCase()} por unidad más de ${IO.texHTML("\\varepsilon")}).</p>`;
      };
      IO.deslizador(controles, { tex: "\\varepsilon", texto: cfg.textoE || "", min: emin, max: cfg.fmax[0], paso: 0.25, valor: est.e, formato: (v) => IO.num(v, 2), alCambiar: (v) => { est.e = v; pintar(); } });
      pintar();
      return {};
    }
    return {};
  };

  // =====================================================================
  IO.moPuntos = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const P = cfg.puntos;
    const dom = P.map((p) => P.filter((q) => q !== p && q.x <= p.x && q.y <= p.y && (q.x < p.x || q.y < p.y)));
    const efic = P.filter((p, i) => !dom[i].length);
    let controles = null;
    if (cfg.modo && cfg.modo !== "estatico") controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila io-fila-mo" }, raiz);
    const zP = IO.h("div", { class: "io-mo-panel unico" }, fila);
    const salida = cfg.modo && cfg.modo !== "estatico" ? IO.h("div", { class: "io-salida io-salida-mo" }, raiz) : null;
    const W = 500, H = 400, M = { l: 52, r: 24, t: 46, b: 66 };
    const L = lienzo(zP, W, H, M, [[0, cfg.xmax], [0, cfg.ymax]], cfg.ejes, "io-mo-puntos");
    const fr = cfg.fragmentos || {};
    const capa = IO.s("g", { "clip-path": L.clip }, L.svg);

    // Envolvente: recta que une las alternativas soportadas (las que encuentra la ponderación)
    if (cfg.envolvente) {
      const ord = efic.slice().sort((a, b) => a.x - b.x);
      const casco = [];
      for (const p of ord) {
        while (casco.length >= 2) {
          const a = casco[casco.length - 2], b = casco[casco.length - 1];
          if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0) casco.pop(); else break;
        }
        casco.push(p);
      }
      const g = fragmento(IO.s("g", {}, L.svg), fr.envolvente);
      IO.s("path", { class: "envolvente", d: camino(casco.map((p) => [p.x, p.y]), L.sx, L.sy, false) }, g);
    }
    // Ideal
    if (fr.ideal !== undefined || cfg.mostrarIdeal) {
      const g = fragmento(IO.s("g", {}, L.svg), fr.ideal);
      const id0 = [Math.min(...P.map((p) => p.x)), Math.min(...P.map((p) => p.y))];
      IO.s("circle", { class: "ideal", cx: L.sx(id0[0]), cy: L.sy(id0[1]), r: 7 }, g);
      IO.s("text", { class: "etiqueta-ideal", x: L.sx(id0[0]) + 12, y: L.sy(id0[1]) + 6, text: "ideal" }, g);
    }
    // Puntos
    const gP = IO.s("g", {}, L.svg);
    P.forEach((p) => {
      IO.s("circle", { class: "punto-alt", cx: L.sx(p.x), cy: L.sy(p.y), r: 7 }, gP);
      IO.s("text", { class: "etiqueta-alt", x: L.sx(p.x) + 11, y: L.sy(p.y) - 9, text: p.n }, gP);
    });
    // Dominadas: se atenúan y se señala quién las domina
    if (fr.dominadas !== undefined) {
      const g = fragmento(IO.s("g", {}, L.svg), fr.dominadas);
      P.forEach((p, i) => {
        if (!dom[i].length) return;
        const q = dom[i][0];
        IO.s("line", { class: "flecha-dominancia", x1: L.sx(p.x), y1: L.sy(p.y), x2: L.sx(q.x), y2: L.sy(q.y) }, g);
        IO.s("circle", { class: "punto-alt dominada", cx: L.sx(p.x), cy: L.sy(p.y), r: 7 }, g);
      });
    }
    if (fr.eficientes !== undefined) {
      const g = fragmento(IO.s("g", {}, L.svg), fr.eficientes);
      efic.forEach((p) => IO.s("circle", { class: "punto-alt eficiente", cx: L.sx(p.x), cy: L.sy(p.y), r: 7 }, g));
    }
    if (!cfg.modo || cfg.modo === "estatico") return { eficientes: efic.map((p) => p.n) };
    const capaSup = IO.s("g", { "clip-path": L.clip }, L.svg);   // alternativa elegida, por encima de los puntos

    if (cfg.modo === "ponderacion") {
      const est = { l: cfg.lambda !== undefined ? cfg.lambda : 0.5 };
      const elegidas = new Set();
      const pintar = () => {
        capa.innerHTML = "";
        const l = est.l;
        // Convención del curso: λ pesa el segundo objetivo (eje vertical), 1 − λ el primero
        const v = (p) => (1 - l) * p.x + l * p.y;
        const best = Math.min(...P.map(v));
        const opt = P.filter((p) => Math.abs(v(p) - best) < 1e-9);
        opt.forEach((p) => elegidas.add(p.n));
        // Recta (1 − l)·x + l·y = best
        const pts = [];
        if (l > 1e-9) { pts.push([0, best / l], [cfg.xmax, (best - (1 - l) * cfg.xmax) / l]); }
        else pts.push([best / (1 - l), 0], [best / (1 - l), cfg.ymax]);
        IO.s("line", { class: "iso acento", x1: L.sx(pts[0][0]), y1: L.sy(pts[0][1]), x2: L.sx(pts[1][0]), y2: L.sy(pts[1][1]) }, capa);
        capaSup.innerHTML = "";
        opt.forEach((p) => IO.s("circle", { class: "punto-alt optima", cx: L.sx(p.x), cy: L.sy(p.y), r: 8 }, capaSup));
        const nunca = efic.filter((p) => !elegidas.has(p.n)).map((p) => p.n);
        salida.innerHTML = `<p>${IO.texHTML("\\lambda = " + IO.numTeX(l, 2))}: mejor ${opt.map((p) => p.n).join(" y ")}. Elegidas hasta ahora: ${[...elegidas].sort().join(", ")}.</p>` +
          (nunca.length ? `<p class="destacado">Eficientes que aún no han salido: ${nunca.join(", ")}.</p>` : "");
      };
      IO.deslizador(controles, { tex: "\\lambda", texto: cfg.textoLambda || "", min: 0, max: 1, paso: 0.01, valor: est.l, formato: (v) => IO.num(v, 2), alCambiar: (v) => { est.l = v; pintar(); } });
      pintar();
      return {};
    }

    if (cfg.modo === "epsilon") {
      const est = { e: cfg.e !== undefined ? cfg.e : cfg.ymax / 2 };
      const pintar = () => {
        capa.innerHTML = ""; capaSup.innerHTML = "";
        const e = est.e;
        IO.s("rect", { class: "excluida", x: L.sx(0), y: L.sy(cfg.ymax), width: L.sx(cfg.xmax) - L.sx(0), height: L.sy(e) - L.sy(cfg.ymax) }, capa);
        IO.s("line", { class: "linea-eps", x1: L.sx(0), y1: L.sy(e), x2: L.sx(cfg.xmax), y2: L.sy(e) }, capa);
        const val = P.filter((p) => p.y <= e + 1e-9);
        if (!val.length) { salida.innerHTML = `<p>Con ${IO.texHTML("\\varepsilon = " + IO.numTeX(e, 1))} ninguna alternativa cumple la cota.</p>`; return; }
        const m = Math.min(...val.map((p) => p.x));
        const opt = val.filter((p) => p.x === m);
        opt.forEach((p) => IO.s("circle", { class: "punto-alt optima", cx: L.sx(p.x), cy: L.sy(p.y), r: 8 }, capaSup));
        salida.innerHTML = `<p>${cfg.textoEpsilon || ""} ${IO.texHTML("\\le " + IO.numTeX(e, 1))}: la de menor ${cfg.ejes[0].toLowerCase().replace(/ \(.*/, "")} es ${opt.map((p) => p.n).join(" y ")}.</p>`;
      };
      IO.deslizador(controles, { tex: "\\varepsilon", min: 0, max: cfg.ymax, paso: 0.5, valor: est.e, formato: (v) => IO.num(v, 1), alCambiar: (v) => { est.e = v; pintar(); } });
      pintar();
      return {};
    }
    return {};
  };
})();
