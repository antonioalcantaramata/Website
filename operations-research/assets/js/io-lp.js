/* io-lp.js · Programación lineal con dos variables: geometría y dibujo.
   - IO.LP2D: gráfico SVG estático o actualizable (región factible, restricciones,
     rectas de isobeneficio, vértices, óptimo, camino del Símplex).
     Las capas pueden marcarse como fragmentos de reveal.js.
   - IO.graficoInteractivo: método gráfico con deslizadores.
   - IO.solucionesBasicas: clic en una intersección -> solución básica asociada. */
(function () {
  "use strict";
  const IO = window.IO;
  const EPS = 1e-9;
  let contador = 0;

  // ---------- Geometría ----------
  // Restricción normalizada a la forma a·x <= b.
  function normaliza(r) {
    if (r.op === ">=") return { a: [-r.a[0], -r.a[1]], b: -r.b };
    return { a: [r.a[0], r.a[1]], b: r.b };
  }

  // Recorte de un polígono convexo por el semiplano a·x <= b (Sutherland–Hodgman).
  function recorta(poli, a, b) {
    const out = [];
    const n = poli.length;
    for (let i = 0; i < n; i++) {
      const P = poli[i], Q = poli[(i + 1) % n];
      const fp = a[0] * P[0] + a[1] * P[1] - b;
      const fq = a[0] * Q[0] + a[1] * Q[1] - b;
      const pDentro = fp <= EPS, qDentro = fq <= EPS;
      if (pDentro) out.push(P);
      if (pDentro !== qDentro) {
        const t = fp / (fp - fq);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
      }
    }
    // Quita puntos repetidos.
    const limpio = [];
    for (const p of out) {
      const u = limpio[limpio.length - 1];
      if (!u || Math.hypot(u[0] - p[0], u[1] - p[1]) > 1e-7) limpio.push(p);
    }
    if (limpio.length > 1) {
      const f = limpio[0], u = limpio[limpio.length - 1];
      if (Math.hypot(u[0] - f[0], u[1] - f[1]) < 1e-7) limpio.pop();
    }
    return limpio;
  }

  // Polígono factible dentro de la ventana [0, X] x [0, Y].
  function poligonoFactible(restr, X, Y) {
    let poli = [[0, 0], [X, 0], [X, Y], [0, Y]];
    for (const r of restr) {
      const n = normaliza(r);
      poli = recorta(poli, n.a, n.b);
      if (poli.length === 0) break;
    }
    return poli.length >= 3 ? poli : poli.length > 0 ? poli : [];
  }

  // Segmento de la recta a·x = b dentro de la ventana.
  function segmentoEnCaja(a, b, X, Y) {
    const pts = [];
    const add = (x, y) => {
      if (x >= -EPS && x <= X + EPS && y >= -EPS && y <= Y + EPS) {
        if (!pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-7)) pts.push([x, y]);
      }
    };
    if (Math.abs(a[1]) > EPS) { add(0, b / a[1]); add(X, (b - a[0] * X) / a[1]); }
    if (Math.abs(a[0]) > EPS) { add(b / a[0], 0); add((b - a[1] * Y) / a[0], Y); }
    if (pts.length < 2) return null;
    pts.sort((p, q) => p[0] - q[0] || q[1] - p[1]);
    return [pts[0], pts[pts.length - 1]];
  }

  // Corte de la recta a·x = z con un polígono convexo.
  function segmentoEnPoligono(a, z, poli) {
    const pts = [];
    const n = poli.length;
    for (let i = 0; i < n; i++) {
      const P = poli[i], Q = poli[(i + 1) % n];
      const fp = a[0] * P[0] + a[1] * P[1] - z;
      const fq = a[0] * Q[0] + a[1] * Q[1] - z;
      if (Math.abs(fp) < 1e-9) pts.push(P);
      if ((fp < -1e-9 && fq > 1e-9) || (fp > 1e-9 && fq < -1e-9)) {
        const t = fp / (fp - fq);
        pts.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
      }
    }
    if (pts.length === 0) return null;
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    return [pts[0], pts[pts.length - 1]];
  }

  // Resuelve el PL en la ventana: vértices, óptimo, casos especiales.
  function resolver(cfg) {
    const X = cfg.xmax, Y = cfg.ymax;
    // regionDe: índices de las restricciones que definen la región dibujada (por defecto, todas)
    const R = cfg.regionDe ? cfg.regionDe.map((i) => cfg.restricciones[i]) : cfg.restricciones;
    const poli = poligonoFactible(R, X, Y);
    const res = { poligono: poli, vacia: poli.length === 0, vertices: [], optimos: [], zOpt: null, noAcotado: false };
    if (res.vacia) return res;
    const c = cfg.c || [0, 0];
    const signo = cfg.sentido === "min" ? -1 : 1;
    res.vertices = poli.map((p) => {
      const activas = [];
      cfg.restricciones.forEach((r, i) => {
        if (Math.abs(r.a[0] * p[0] + r.a[1] * p[1] - r.b) < 1e-7) activas.push(i);
      });
      const artificial = Math.abs(p[0] - X) < 1e-7 || Math.abs(p[1] - Y) < 1e-7;
      return { p, activas, artificial, z: c[0] * p[0] + c[1] * p[1] };
    });
    let mejor = -Infinity;
    res.vertices.forEach((v) => { mejor = Math.max(mejor, signo * v.z); });
    res.vertices.forEach((v, i) => { if (Math.abs(signo * v.z - mejor) < 1e-7) res.optimos.push(i); });
    res.zOpt = signo * mejor;
    res.noAcotado = res.optimos.some((i) => res.vertices[i].artificial);
    // Óptimos múltiples: dos vértices óptimos consecutivos (una arista entera).
    res.multiples = !res.noAcotado && res.optimos.length >= 2;
    return res;
  }

  IO.lp = { recorta, poligonoFactible, segmentoEnCaja, segmentoEnPoligono, resolver, normaliza };

  // ---------- Texto con subíndices en SVG ----------
  // "2x_1 + x_2 ≤ 10" -> letras sueltas en cursiva y subíndices con tspan.
  IO.svgTexto = function (parent, x, y, cadena, attrs) {
    const t = IO.s("text", Object.assign({ x, y }, attrs || {}), parent);
    const re = /(^|[^A-Za-zÁÉÍÓÚáéíóúñÑ])([A-Za-z])(?:_(\d+|\*))?(?![A-Za-zÁÉÍÓÚáéíóúñÑ])/g;
    let ultimo = 0, m;
    while ((m = re.exec(cadena)) !== null) {
      const ini = m.index + m[1].length;
      if (ini > ultimo) IO.s("tspan", { text: cadena.slice(ultimo, ini) }, t);
      IO.s("tspan", { "font-style": "italic", text: m[2] }, t);
      if (m[3]) {
        IO.s("tspan", { dy: "0.3em", "font-size": "72%", text: m[3] }, t);
        IO.s("tspan", { dy: "-0.3em", text: "\u200b" }, t);
      }
      ultimo = ini + 1 + (m[3] ? m[3].length + 1 : 0);
    }
    if (ultimo < cadena.length) IO.s("tspan", { text: cadena.slice(ultimo) }, t);
    return t;
  };

  // ---------- Gráfico ----------
  class LP2D {
    constructor(el, cfg) {
      this.el = typeof el === "string" ? document.getElementById(el) : el;
      this.id = "lp" + ++contador;
      this.cfg = Object.assign(
        {
          ancho: 560, alto: 480, xmax: 8, ymax: 8, paso: 1, sentido: "max",
          margen: { izq: 46, der: 20, arr: 34, aba: 44 },
          restricciones: [], c: null,
          region: true, vertices: false, etiquetasVertices: false, optimo: false,
          iso: [], isoOptima: false, camino: null, puntos: [], semiplanos: [],
          resaltar: [], fragmentos: {}, ejes: ["x_1", "x_2"], titulo: "",
        },
        cfg
      );
      this.dibujar();
    }

    actualizar(cambios) {
      Object.assign(this.cfg, cambios);
      this.dibujar();
    }

    sx(x) { const m = this.cfg.margen; return m.izq + (x / this.cfg.xmax) * (this.cfg.ancho - m.izq - m.der); }
    sy(y) { const m = this.cfg.margen; return this.cfg.alto - m.aba - (y / this.cfg.ymax) * (this.cfg.alto - m.arr - m.aba); }

    // Grupo SVG, opcionalmente como fragmento de reveal.js.
    capa(nombre, parent, indice) {
      const idx = indice !== undefined ? indice : this.cfg.fragmentos[nombre];
      const attrs = { class: "capa-" + nombre };
      if (idx !== undefined && idx !== null) {
        attrs.class += " fragment";
        attrs["data-fragment-index"] = idx;
      }
      return IO.s("g", attrs, parent);
    }

    dibujar() {
      const cfg = this.cfg;
      const X = cfg.xmax, Y = cfg.ymax;
      this.el.innerHTML = "";
      const svg = IO.s("svg", {
        class: "io-plot", viewBox: `0 0 ${cfg.ancho} ${cfg.alto}`, role: "img",
        "aria-label": cfg.titulo || "Gráfico de programación lineal",
        preserveAspectRatio: "xMinYMin meet",
      }, this.el);
      this.svg = svg;
      const defs = IO.s("defs", {}, svg);
      const mk = IO.s("marker", {
        id: this.id + "-flecha", viewBox: "0 0 10 10", refX: 9, refY: 5,
        markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse",
      }, defs);
      IO.s("path", { d: "M0,1 L9,5 L0,9 z", class: "punta" }, mk);
      const clip = IO.s("clipPath", { id: this.id + "-clip" }, defs);
      IO.s("rect", { x: this.sx(0), y: this.sy(Y), width: this.sx(X) - this.sx(0), height: this.sy(0) - this.sy(Y) }, clip);

      const sol = resolver(cfg);
      this.solucion = sol;

      // Semiplanos adicionales sombreados (p. ej. una restricción >= en el caso infactible)
      cfg.semiplanos.forEach((sp, k) => {
        const g = this.capa("semiplano" + k, svg, sp.fragmento);
        const pol = poligonoFactible([sp], X, Y);
        if (pol.length >= 3) {
          IO.s("polygon", { class: "semiplano", points: pol.map((p) => this.sx(p[0]) + "," + this.sy(p[1])).join(" ") }, g);
        }
      });

      // Región factible
      if (cfg.region && !sol.vacia) {
        const g = this.capa("region", svg);
        IO.s("polygon", {
          class: "region",
          points: sol.poligono.map((p) => this.sx(p[0]) + "," + this.sy(p[1])).join(" "),
        }, g);
      }

      // Ejes
      const ge = IO.s("g", { class: "ejes" }, svg);
      IO.s("line", { x1: this.sx(0), y1: this.sy(0), x2: this.sx(X), y2: this.sy(0) }, ge);
      IO.s("line", { x1: this.sx(0), y1: this.sy(0), x2: this.sx(0), y2: this.sy(Y) }, ge);
      for (let v = 0; v <= X + 1e-9; v += cfg.paso) {
        IO.s("line", { x1: this.sx(v), y1: this.sy(0), x2: this.sx(v), y2: this.sy(0) + 5 }, ge);
        if (v > 0) IO.s("text", { class: "num-eje", x: this.sx(v), y: this.sy(0) + 23, "text-anchor": "middle", text: IO.num(v) }, ge);
      }
      for (let v = 0; v <= Y + 1e-9; v += cfg.paso) {
        IO.s("line", { x1: this.sx(0) - 5, y1: this.sy(v), x2: this.sx(0), y2: this.sy(v) }, ge);
        if (v > 0) IO.s("text", { class: "num-eje", x: this.sx(0) - 9, y: this.sy(v) + 5, "text-anchor": "end", text: IO.num(v) }, ge);
      }
      IO.s("text", { class: "num-eje", x: this.sx(0) - 9, y: this.sy(0) + 23, "text-anchor": "end", text: "0" }, ge);
      IO.svgTexto(ge, this.sx(X) + 6, this.sy(0) + 6, cfg.ejes[0], { class: "etiqueta-eje", "text-anchor": "start" });
      IO.svgTexto(ge, this.sx(0), this.sy(Y) - 10, cfg.ejes[1], { class: "etiqueta-eje", "text-anchor": "middle" });

      // Restricciones
      cfg.restricciones.forEach((r, i) => {
        if (r.oculta) return;
        const fi = cfg.fragmentos.restricciones ? cfg.fragmentos.restricciones[i] : undefined;
        const g = this.capa("restriccion", svg, fi);
        const seg = segmentoEnCaja(r.a, r.b, X, Y);
        if (!seg) return;
        const activa = cfg.resaltar.includes(i);
        IO.s("line", {
          class: "restriccion" + (activa ? " activa" : "") + (r.op === ">=" ? " mayor" : ""),
          x1: this.sx(seg[0][0]), y1: this.sy(seg[0][1]), x2: this.sx(seg[1][0]), y2: this.sy(seg[1][1]),
        }, g);
        if (r.etiqueta) {
          let px, py;
          if (r.en) { px = this.sx(r.en[0]); py = this.sy(r.en[1]); }
          else {
            const t = r.t !== undefined ? r.t : 0.9;
            px = this.sx(seg[0][0] + t * (seg[1][0] - seg[0][0])) + 6;
            py = this.sy(seg[0][1] + t * (seg[1][1] - seg[0][1])) - 6;
          }
          IO.svgTexto(g, px, py, r.etiqueta, {
            class: "etiqueta-restriccion" + (activa ? " activa" : ""), "text-anchor": r.ancla || "start",
          });
        }
      });

      // Rectas de isobeneficio estáticas
      if (cfg.c) {
        (cfg.iso || []).forEach((z, k) => {
          const fi = cfg.fragmentos.iso ? cfg.fragmentos.iso[k] : undefined;
          const g = this.capa("iso", svg, fi);
          this.dibujaIso(g, z, k === cfg.iso.length - 1 && cfg.isoUltimaAcento);
        });
      }

      // Óptimos múltiples: la arista entera en acento
      if (cfg.optimo && sol.multiples) {
        const g = this.capa("optimo", svg);
        const ps = sol.optimos.map((i) => sol.vertices[i].p);
        ps.sort((p, q) => p[0] - q[0]);
        IO.s("line", {
          class: "arista-optima",
          x1: this.sx(ps[0][0]), y1: this.sy(ps[0][1]), x2: this.sx(ps[ps.length - 1][0]), y2: this.sy(ps[ps.length - 1][1]),
        }, g);
      }

      // Camino del Símplex
      if (cfg.camino && cfg.camino.length) {
        const g = this.capa("camino", svg);
        const cam = cfg.camino;
        for (let k = 1; k < cam.length; k++) {
          const gi = cfg.fragmentos.pasos ? this.capa("paso", g, cfg.fragmentos.pasos[k - 1]) : g;
          const a = cam[k - 1], b = cam[k];
          // Se acorta un poco para que la flecha no tape el punto
          const dx = this.sx(b[0]) - this.sx(a[0]), dy = this.sy(b[1]) - this.sy(a[1]);
          const L = Math.hypot(dx, dy) || 1;
          IO.s("line", {
            class: "camino", "marker-end": `url(#${this.id}-flecha)`,
            x1: this.sx(a[0]) + (dx / L) * 8, y1: this.sy(a[1]) + (dy / L) * 8,
            x2: this.sx(b[0]) - (dx / L) * 10, y2: this.sy(b[1]) - (dy / L) * 10,
          }, gi);
          IO.s("circle", { class: "punto-camino", cx: this.sx(b[0]), cy: this.sy(b[1]), r: 5.5 }, gi);
        }
        IO.s("circle", { class: "punto-camino", cx: this.sx(cam[0][0]), cy: this.sy(cam[0][1]), r: 5.5 }, g);
      }

      // Vértices
      if (cfg.vertices && !sol.vacia) {
        const g = this.capa("vertices", svg);
        sol.vertices.forEach((v) => {
          if (v.artificial) return;
          IO.s("circle", { class: "vertice", cx: this.sx(v.p[0]), cy: this.sy(v.p[1]), r: 4.5 }, g);
          if (cfg.etiquetasVertices) {
            const off = (cfg.offsetVertices && cfg.offsetVertices[IO.punto(v.p[0], v.p[1])]) || [8, -8, "start"];
            IO.s("text", {
              class: "etiqueta-vertice", x: this.sx(v.p[0]) + off[0], y: this.sy(v.p[1]) + off[1],
              "text-anchor": off[2] || "start", text: IO.punto(v.p[0], v.p[1]),
            }, g);
          }
        });
      }

      // Puntos enteros (programación entera): factibles en tinta, el resto muy tenues
      if (cfg.enteros) {
        const g = this.capa("enteros", svg);
        const R = cfg.regionDe ? cfg.regionDe.map((i) => cfg.restricciones[i]) : cfg.restricciones;
        for (let a = 0; a <= X + 1e-9; a++) {
          for (let b = 0; b <= Y + 1e-9; b++) {
            const fact = R.every((r) => {
              const v = r.a[0] * a + r.a[1] * b;
              return r.op === ">=" ? v >= r.b - EPS : v <= r.b + EPS;
            });
            IO.s("circle", { class: "entero" + (fact ? " factible" : ""), cx: this.sx(a), cy: this.sy(b), r: fact ? 3.6 : 2.2 }, g);
          }
        }
      }

      // Puntos sueltos (soluciones de ejemplo)
      cfg.puntos.forEach((pt) => {
        const g = this.capa("punto", svg, pt.fragmento);
        IO.s("circle", {
          class: "punto " + (pt.factible ? "factible" : "no-factible"),
          cx: this.sx(pt.p[0]), cy: this.sy(pt.p[1]), r: 6,
        }, g);
        if (pt.etiqueta) {
          const off = pt.offset || [10, -10, "start"];
          IO.svgTexto(g, this.sx(pt.p[0]) + off[0], this.sy(pt.p[1]) + off[1], pt.etiqueta, {
            class: "etiqueta-punto", "text-anchor": off[2] || "start",
          });
        }
      });

      // Óptimo
      if (cfg.optimo && !sol.vacia && !sol.noAcotado) {
        const g = this.capa("optimo", svg);
        if (cfg.isoOptima) this.dibujaIso(g, sol.zOpt, true);
        sol.optimos.forEach((i, k) => {
          const v = sol.vertices[i];
          IO.s("circle", { class: "optimo", cx: this.sx(v.p[0]), cy: this.sy(v.p[1]), r: 7 }, g);
          if (cfg.etiquetaOptimo !== false && (k === 0 || sol.multiples)) {
            const off = cfg.offsetOptimo || [12, -12, "start"];
            const txt = IO.punto(v.p[0], v.p[1]) + (k === 0 && !sol.multiples && cfg.etiquetaOptimoZ !== false ? "   Z = " + IO.num(v.z) : "");
            IO.svgTexto(g, this.sx(v.p[0]) + off[0], this.sy(v.p[1]) + off[1], txt, {
              class: "etiqueta-optimo", "text-anchor": off[2] || "start",
            });
          }
        });
      }
      return this;
    }

    // Recta c·x = z; si toca la región, el tramo factible se marca.
    dibujaIso(g, z, acento) {
      const cfg = this.cfg;
      const seg = segmentoEnCaja(cfg.c, z, cfg.xmax, cfg.ymax);
      if (!seg) return null;
      IO.s("line", {
        class: "iso" + (acento ? " acento" : ""),
        x1: this.sx(seg[0][0]), y1: this.sy(seg[0][1]), x2: this.sx(seg[1][0]), y2: this.sy(seg[1][1]),
        "clip-path": `url(#${this.id}-clip)`,
      }, g);
      const etiqueta = cfg.etiquetaIso || "Z";
      // Etiqueta escrita a lo largo de la recta, cerca de su extremo superior,
      // desplazada hacia el lado en que Z crece (fuera del tramo ya dibujado).
      const [A, B] = seg[0][1] >= seg[1][1] ? [seg[0], seg[1]] : [seg[1], seg[0]];
      let ax = this.sx(A[0]), ay = this.sy(A[1]), bx = this.sx(B[0]), by = this.sy(B[1]);
      if (bx < ax) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; }
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
      const t = cfg.posIso !== undefined ? cfg.posIso : 0.1;
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const sube = dy > 0; // recta descendente: la etiqueta va al principio, por encima
      const tt = sube ? t : 1 - t - 0.12;
      const px = ax + tt * dx + (dy / L) * 7, py = ay + tt * dy - (dx / L) * 7;
      IO.svgTexto(g, px, py, etiqueta + " = " + IO.num(z), {
        class: "etiqueta-iso" + (acento ? " acento" : ""),
        transform: `rotate(${ang.toFixed(2)} ${px.toFixed(1)} ${py.toFixed(1)})`,
      });
      return seg;
    }
  }
  IO.LP2D = LP2D;

  // ---------- Interactivo: método gráfico ----------
  // cfg: { c, restricciones (con nombre), xmax, ymax, rangosB: [[min,max,paso],...], rangoC: [min,max,paso] }
  IO.graficoInteractivo = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const zonaG = IO.h("div", { class: "io-grafico" }, fila);
    const panel = IO.h("div", { class: "io-panel" }, fila);

    const estado = {
      c: cfg.c.slice(),
      b: cfg.restricciones.map((r) => r.b),
      z: cfg.zInicial !== undefined ? cfg.zInicial : 12,
      verOptimo: false,
    };
    const restr = () => cfg.restricciones.map((r, i) => Object.assign({}, r, { b: estado.b[i] }));

    const graf = new IO.LP2D(zonaG, {
      ancho: cfg.ancho || 560, alto: cfg.alto || 500, xmax: cfg.xmax, ymax: cfg.ymax,
      restricciones: restr(), c: estado.c, vertices: true,
    });

    IO.h("div", { class: "io-titulo-grupo", text: "Beneficio por lote (cientos de €)" }, panel);
    const rc = cfg.rangoC || [0, 8, 0.5];
    cfg.c.forEach((v, j) => {
      IO.deslizador(panel, {
        tex: "c_" + (j + 1), texto: cfg.nombresVariables ? " " + cfg.nombresVariables[j] : "",
        min: rc[0], max: rc[1], paso: rc[2], valor: v,
        alCambiar: (x) => { estado.c[j] = x; pintar(); },
      });
    });
    IO.h("div", { class: "io-titulo-grupo", text: "Recursos disponibles" }, panel);
    cfg.restricciones.forEach((r, i) => {
      const rg = (cfg.rangosB && cfg.rangosB[i]) || [0, 2 * r.b, 0.5];
      IO.deslizador(panel, {
        tex: "b_" + (i + 1), texto: r.nombre ? " " + r.nombre : "",
        min: rg[0], max: rg[1], paso: rg[2], valor: r.b,
        alCambiar: (x) => { estado.b[i] = x; pintar(); },
      });
    });
    IO.h("div", { class: "io-titulo-grupo", text: "Recta de isobeneficio" }, panel);
    const dz = IO.deslizador(panel, {
      tex: "Z", min: 0, max: cfg.zMax || 40, paso: 0.5, valor: estado.z,
      alCambiar: (x) => { estado.z = x; pintar(); },
    });
    IO.casilla(panel, "Mostrar el óptimo", false, (v) => { estado.verOptimo = v; pintar(); });
    const salida = IO.h("div", { class: "io-salida" }, panel);

    function pintar() {
      graf.actualizar({ restricciones: restr(), c: estado.c.slice(), optimo: estado.verOptimo, iso: [], isoOptima: false });
      const sol = graf.solucion;
      // Recta de isobeneficio movible
      const g = IO.s("g", { class: "capa-iso-movil" }, graf.svg);
      if (estado.c[0] > 0 || estado.c[1] > 0) {
        graf.dibujaIso(g, estado.z, false);
        const tramo = sol.vacia ? null : segmentoEnPoligono(estado.c, estado.z, sol.poligono);
        if (tramo) {
          IO.s("line", {
            class: "iso-tramo",
            x1: graf.sx(tramo[0][0]), y1: graf.sy(tramo[0][1]), x2: graf.sx(tramo[1][0]), y2: graf.sy(tramo[1][1]),
          }, g);
        }
        // El óptimo, siempre por encima
        graf.svg.querySelectorAll(".capa-optimo").forEach((n) => graf.svg.appendChild(n));
        let html = "";
        if (tramo) html += `<p>Con ${IO.texHTML("Z = " + IO.numTeX(estado.z))} hay producciones factibles (tramo marcado).</p>`;
        else html += `<p>Ninguna producción factible da ${IO.texHTML("Z = " + IO.numTeX(estado.z))}.</p>`;
        if (estado.verOptimo && !sol.vacia) {
          if (sol.multiples) {
            const ps = sol.optimos.map((i) => sol.vertices[i].p);
            html += `<p class="destacado">Óptimos múltiples: toda la arista entre ${IO.punto(ps[0][0], ps[0][1])} y ${IO.punto(ps[1][0], ps[1][1])}, con ${IO.texHTML("Z^* = " + IO.numTeX(sol.zOpt))}.</p>`;
          } else {
            const v = sol.vertices[sol.optimos[0]];
            const act = v.activas.map((i) => cfg.restricciones[i].nombre || "R" + (i + 1));
            if (v.p[0] < 1e-9) act.push("x₁ ≥ 0");
            if (v.p[1] < 1e-9) act.push("x₂ ≥ 0");
            html += `<p class="destacado">Óptimo: ${IO.texHTML("\\mathbf{x}^* = " + "(" + IO.numTeX(v.p[0]) + ",\\ " + IO.numTeX(v.p[1]) + ")")}, ${IO.texHTML("Z^* = " + IO.numTeX(v.z))}.</p>`;
            html += `<p>Restricciones activas: ${act.join(", ")}.</p>`;
          }
        }
        salida.innerHTML = html;
      } else {
        salida.innerHTML = "<p>Con los dos beneficios a cero, cualquier punto da Z = 0.</p>";
      }
      // Rango del deslizador de Z acorde con los beneficios
      const zmax = Math.max(10, Math.ceil((estado.c[0] * cfg.xmax + estado.c[1] * cfg.ymax) / 2));
      dz.fijarRango(0, zmax);
    }
    pintar();
    return graf;
  };

  // ---------- Interactivo: soluciones básicas ----------
  // Cada recta es "una variable vale 0": x1 = 0, x2 = 0, s_i = 0.
  IO.solucionesBasicas = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const zonaG = IO.h("div", { class: "io-grafico" }, fila);
    const panel = IO.h("div", { class: "io-panel" }, fila);
    const R = cfg.restricciones;
    const m = R.length;
    const nombres = ["x_1", "x_2"].concat(R.map((r, i) => "s_" + (i + 1)));
    // rectas: [a, b] con a·x = b
    const rectas = [[[1, 0], 0], [[0, 1], 0]].concat(R.map((r) => [r.a, r.b]));

    const puntos = [];
    for (let j = 0; j < rectas.length; j++) {
      for (let k = j + 1; k < rectas.length; k++) {
        const [a1, b1] = rectas[j], [a2, b2] = rectas[k];
        const det = a1[0] * a2[1] - a1[1] * a2[0];
        if (Math.abs(det) < 1e-12) { puntos.push({ nb: [j, k], paralelas: true }); continue; }
        const x = (b1 * a2[1] - a1[1] * b2) / det;
        const y = (a1[0] * b2 - b1 * a2[0]) / det;
        const vals = [x, y].concat(R.map((r) => r.b - r.a[0] * x - r.a[1] * y));
        const factible = vals.every((v) => v >= -1e-9);
        puntos.push({ nb: [j, k], p: [x, y], vals, factible });
      }
    }

    const graf = new IO.LP2D(zonaG, Object.assign({
      ancho: cfg.ancho || 520, alto: cfg.alto || 540, xmax: cfg.xmax, ymax: cfg.ymax,
      restricciones: R, c: null,
    }, cfg.grafico || {}));

    const gp = IO.s("g", { class: "capa-basicas" }, graf.svg);
    let seleccion = null;
    const marcas = [];
    puntos.forEach((pt, idx) => {
      if (pt.paralelas) return;
      if (pt.p[0] > cfg.xmax + 1e-9 || pt.p[1] > cfg.ymax + 1e-9 || pt.p[0] < -1e-9 || pt.p[1] < -1e-9) return;
      const g = IO.s("g", { class: "basica" + (pt.factible ? " factible" : " no-factible"), tabindex: 0, role: "button",
        "aria-label": "Solución básica " + IO.punto(pt.p[0], pt.p[1]) }, gp);
      IO.s("circle", { class: "objetivo-clic", cx: graf.sx(pt.p[0]), cy: graf.sy(pt.p[1]), r: 15 }, g);
      IO.s("circle", { class: "marca", cx: graf.sx(pt.p[0]), cy: graf.sy(pt.p[1]), r: 6.5 }, g);
      const elegir = (e) => { if (e) e.stopPropagation(); seleccion = idx; pintar(); };
      g.addEventListener("click", elegir);
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(e); } });
      marcas.push({ g, idx });
    });
    const fuera = puntos.filter((pt) => !pt.paralelas && (pt.p[0] > cfg.xmax || pt.p[1] > cfg.ymax || pt.p[0] < 0 || pt.p[1] < 0));
    const paralelas = puntos.filter((pt) => pt.paralelas);

    const info = IO.h("div", { class: "io-salida" }, panel);
    const tabla = IO.h("div", { class: "io-tabla-basica" }, panel);
    const notaPie = IO.h("p", { class: "io-nota" }, panel);
    const total = puntos.length;
    let nota = `Hay ${total} parejas posibles de variables no básicas.`;
    if (paralelas.length === 1) nota += " En una de ellas las rectas son paralelas y no se cortan.";
    else if (paralelas.length > 1) nota += ` En ${paralelas.length} de ellas las rectas son paralelas y no se cortan.`;
    if (fuera.length === 1) nota += " Una intersección queda fuera del dibujo.";
    else if (fuera.length > 1) nota += ` ${fuera.length} intersecciones quedan fuera del dibujo.`;
    notaPie.textContent = nota;

    function pintar() {
      marcas.forEach((mk) => mk.g.classList.toggle("elegida", mk.idx === seleccion));
      if (seleccion === null) {
        info.innerHTML = "<p>Haz clic en una intersección de dos rectas.</p>";
        tabla.innerHTML = "";
        return;
      }
      const pt = puntos[seleccion];
      const nb = pt.nb.map((j) => nombres[j]);
      info.innerHTML =
        `<p>No básicas (valen 0): ${IO.texHTML(nb[0] + ",\\ " + nb[1])}.</p>` +
        (pt.factible
          ? `<p class="destacado">Solución básica factible: es un vértice de la región.</p>`
          : `<p class="destacado">Solución básica no factible: alguna variable es negativa.</p>`);
      let h = "<table><tbody>";
      nombres.forEach((nmb, j) => {
        const v = pt.vals[j];
        const esNB = pt.nb.includes(j);
        const neg = v < -1e-9;
        h += `<tr class="${esNB ? "no-basica" : "basica"}${neg ? " negativa" : ""}"><td>${IO.texHTML(nmb)}</td><td>${IO.texHTML(IO.numTeX(v, 2))}</td><td>${esNB ? "no básica" : "básica"}</td></tr>`;
      });
      h += "</tbody></table>";
      if (cfg.c) {
        const z = cfg.c[0] * pt.p[0] + cfg.c[1] * pt.p[1];
        h += `<p>${IO.texHTML("Z = " + IO.numTeX(z, 2))}${pt.factible ? "" : " (no alcanzable)"}</p>`;
      }
      tabla.innerHTML = h;
    }
    seleccion = puntos.findIndex((pt) => !pt.paralelas && pt.nb[0] === 0 && pt.nb[1] === 1);
    pintar();
    return graf;
  };
})();
