/* io-sensibilidad.js · Interactivos de dualidad y análisis de sensibilidad (PL con 2 variables).
   - IO.dualidadDebil(id, cfg): se eligen precios y_i y se ve si son factibles para el
     dual y dónde cae W frente a los valores alcanzables de Z.
   - IO.sensibilidad(id, cfg): se mueve un b_i o un c_j; se ve la región, la curva Z*(dato),
     el tramo en el que la base sigue siendo óptima y su pendiente. */
(function () {
  "use strict";
  const IO = window.IO;
  const EPS = 1e-7;

  // ---------- Gráfico de una función a trozos (Z* frente a un dato) ----------
  function grafFuncion(parent, cfg) {
    const W = cfg.ancho || 460, H = cfg.alto || 300;
    const m = { izq: 52, der: 18, arr: 22, aba: 46 };
    const svg = IO.s("svg", { class: "io-plot io-funcion", viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": cfg.titulo || "Función" }, parent);
    const xs = cfg.puntos.map((p) => p[0]);
    const ys = cfg.puntos.map((p) => p[1]).filter((v) => v !== null && isFinite(v));
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(0, ...ys), y1 = Math.max(...ys);
    if (y1 - y0 < 1e-9) y1 = y0 + 1;
    y1 = y1 + 0.08 * (y1 - y0);
    const sx = (x) => m.izq + ((x - x0) / (x1 - x0)) * (W - m.izq - m.der);
    const sy = (y) => H - m.aba - ((y - y0) / (y1 - y0)) * (H - m.arr - m.aba);
    const g = IO.s("g", { class: "ejes" }, svg);
    IO.s("line", { x1: sx(x0), y1: sy(y0), x2: sx(x1), y2: sy(y0) }, g);
    IO.s("line", { x1: sx(x0), y1: sy(y0), x2: sx(x0), y2: sy(y1) }, g);
    const paso = cfg.pasoX || 1;
    for (let v = Math.ceil(x0 / paso) * paso; v <= x1 + 1e-9; v += paso) {
      IO.s("line", { x1: sx(v), y1: sy(y0), x2: sx(v), y2: sy(y0) + 5 }, g);
      IO.s("text", { class: "num-eje", x: sx(v), y: sy(y0) + 22, "text-anchor": "middle", text: IO.num(v) }, g);
    }
    const pasoY = cfg.pasoY || 10;
    for (let v = Math.ceil(y0 / pasoY) * pasoY; v <= y1 + 1e-9; v += pasoY) {
      IO.s("line", { x1: sx(x0) - 5, y1: sy(v), x2: sx(x0), y2: sy(v) }, g);
      IO.s("text", { class: "num-eje", x: sx(x0) - 9, y: sy(v) + 5, "text-anchor": "end", text: IO.num(v) }, g);
    }
    IO.svgTexto(g, sx(x1) + 4, sy(y0) + 40, cfg.etiquetaX || "", { class: "etiqueta-eje", "text-anchor": "end" });
    IO.svgTexto(g, sx(x0), sy(y1) - 8, cfg.etiquetaY || "", { class: "etiqueta-eje", "text-anchor": "middle" });
    // Curva
    const tramo = (pts) => pts.filter((p) => p[1] !== null).map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
    IO.s("polyline", { class: "curva", points: tramo(cfg.puntos) }, svg);
    if (cfg.rango) {
      const [a, b] = cfg.rango;
      const dentro = cfg.puntos.filter((p) => p[0] >= a - 1e-9 && p[0] <= b + 1e-9);
      IO.s("polyline", { class: "curva-rango", points: tramo(dentro) }, svg);
      [a, b].forEach((v) => {
        if (v > x0 + 1e-9 && v < x1 - 1e-9) {
          IO.s("line", { class: "guia", x1: sx(v), y1: sy(y0), x2: sx(v), y2: sy(y1) }, svg);
        }
      });
    }
    if (cfg.actual) {
      IO.s("circle", { class: "optimo", cx: sx(cfg.actual[0]), cy: sy(cfg.actual[1]), r: 7 }, svg);
    }
    return svg;
  }

  // ---------- Dualidad débil ----------
  // cfg: { A, b, c, zOpt, nombres (recursos), rangoY: [min, max, paso], yInicial }
  IO.dualidadDebil = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const panel = IO.h("div", { class: "io-panel io-panel-izq" }, fila);
    const derecha = IO.h("div", { class: "io-columna-tabla" }, fila);
    const m = cfg.b.length, n = cfg.c.length;
    const y = (cfg.yInicial || Array(m).fill(2)).slice();
    const rg = cfg.rangoY || [0, 5, 0.5];

    IO.h("div", { class: "io-titulo-grupo", text: "Precios de los recursos (cientos de €)" }, panel);
    y.forEach((v, i) => {
      IO.deslizador(panel, {
        tex: "y_" + (i + 1), texto: cfg.nombres ? " " + cfg.nombres[i] : "",
        min: rg[0], max: rg[1], paso: rg[2], valor: v,
        alCambiar: (val) => { y[i] = val; pintar(); },
      });
    });
    const restr = IO.h("div", { class: "io-salida" }, panel);
    const zonaRecta = IO.h("div", { class: "io-recta-dual" }, derecha);
    const salida = IO.h("div", { class: "io-salida" }, derecha);

    function pintar() {
      // Restricciones del dual: sum_i a_ij y_i >= c_j
      let factible = true;
      let h = '<table class="io-tabla-dual"><tbody>';
      for (let j = 0; j < n; j++) {
        let suma = 0;
        const termTex = [];
        for (let i = 0; i < m; i++) {
          const a = cfg.A[i][j];
          if (a === 0) continue;
          suma += a * y[i];
          termTex.push((a === 1 ? "" : a) + "y_" + (i + 1));
        }
        const ok = suma >= cfg.c[j] - EPS;
        if (!ok) factible = false;
        h += `<tr class="${ok ? "" : "falla"}"><td>${IO.texHTML(termTex.join(" + ") + " = " + IO.numTeX(suma))}</td><td>${IO.texHTML((ok ? "\\ge " : "< ") + cfg.c[j])}</td><td>${ok ? "cumple" : "no cumple"}</td></tr>`;
      }
      h += "</tbody></table>";
      restr.innerHTML = `<p>Restricciones del dual (cada producto):</p>` + h;
      const Wv = cfg.b.reduce((s, bi, i) => s + bi * y[i], 0);

      // Recta numérica
      zonaRecta.innerHTML = "";
      const Wmax = Math.max(cfg.wMax || 60, Wv * 1.05);
      const ancho = 520, alto = 150, mi = 20, md = 24;
      const sx = (v) => mi + (v / Wmax) * (ancho - mi - md);
      const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${ancho} ${alto}`, role: "img", "aria-label": "Recta de valores de Z y W" }, zonaRecta);
      const yb = 82;
      IO.s("rect", { class: "region", x: sx(0), y: yb - 14, width: sx(cfg.zOpt) - sx(0), height: 14 }, svg);
      IO.s("text", { class: "etiqueta-vertice", x: sx(0), y: yb - 22, "text-anchor": "start", text: "Z de los planes factibles" }, svg);
      IO.s("line", { class: "eje-dual", x1: sx(0), y1: yb, x2: sx(Wmax), y2: yb }, svg);
      for (let v = 0; v <= Wmax + 1e-9; v += 10) {
        IO.s("line", { class: "eje-dual", x1: sx(v), y1: yb, x2: sx(v), y2: yb + 5 }, svg);
        IO.s("text", { class: "num-eje", x: sx(v), y: yb + 24, "text-anchor": "middle", text: IO.num(v) }, svg);
      }
      IO.s("line", { class: "guia", x1: sx(cfg.zOpt), y1: yb - 14, x2: sx(cfg.zOpt), y2: yb + 30 }, svg);
      IO.svgTexto(svg, sx(cfg.zOpt), yb + 48, "Z* = " + IO.num(cfg.zOpt), { class: "etiqueta-vertice", "text-anchor": "middle" });
      IO.s("circle", { class: factible ? "optimo" : "punto no-factible", cx: sx(Wv), cy: yb, r: 8 }, svg);
      IO.svgTexto(svg, sx(Wv), yb - 48, "W = " + IO.num(Wv), { class: factible ? "etiqueta-optimo" : "etiqueta-vertice", "text-anchor": "middle" });

      let txt = `<p>${IO.texHTML("W = " + cfg.b.map((bi, i) => bi + "y_" + (i + 1)).join(" + ") + " = " + IO.numTeX(Wv))}</p>`;
      if (!factible) {
        txt += `<p class="destacado">Estos precios no son factibles para el dual: a algún producto le compensa más producir que alquilar. No dan ninguna cota.</p>`;
      } else if (Math.abs(Wv - cfg.zOpt) < 1e-7) {
        txt += `<p class="destacado">${IO.texHTML("W = Z^*")}: estos precios son óptimos para el dual, y certifican que ${IO.texHTML("Z^* = " + IO.num(cfg.zOpt))} es el máximo.</p>`;
      } else {
        txt += `<p class="destacado">Precios factibles: ningún plan puede dar más de ${IO.texHTML("W = " + IO.numTeX(Wv))}. Es una cota superior de ${IO.texHTML("Z^*")}.</p>`;
      }
      salida.innerHTML = txt;
    }
    pintar();
  };

  // ---------- Sensibilidad de b_i y c_j ----------
  // cfg: { c, restricciones (con nombre), xmax, ymax, parametros: [{tipo:'b'|'c', i, min, max, paso, etiqueta}] }
  IO.sensibilidad = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const zonaG = IO.h("div", { class: "io-grafico io-grafico-medio" }, fila);
    const der = IO.h("div", { class: "io-columna-tabla" }, fila);
    const zonaF = IO.h("div", {}, der);
    const salida = IO.h("div", { class: "io-salida" }, der);

    const base = { c: cfg.c.slice(), b: cfg.restricciones.map((r) => r.b) };
    const estado = { k: 0, valor: null };
    const params = cfg.parametros;

    const resolverCon = (p, v) => {
      const c = base.c.slice();
      const R = cfg.restricciones.map((r, i) => Object.assign({}, r, { b: base.b[i] }));
      if (p.tipo === "b") R[p.i] = Object.assign({}, R[p.i], { b: v });
      else c[p.i] = v;
      const sol = IO.lp.resolver({ xmax: cfg.xmax, ymax: cfg.ymax, restricciones: R, c, sentido: "max" });
      return { sol, R, c };
    };
    // Conjunto de fronteras activas en un punto (restricciones y ejes)
    const activas = (sol, R, p) => {
      const s = new Set();
      R.forEach((r, i) => { if (Math.abs(r.a[0] * p[0] + r.a[1] * p[1] - r.b) < 1e-7) s.add("r" + i); });
      if (Math.abs(p[0]) < 1e-9) s.add("x1");
      if (Math.abs(p[1]) < 1e-9) s.add("x2");
      return s;
    };

    // Botones de parámetro
    const selParam = IO.h("div", { class: "io-selector-botones" }, controles);
    IO.h("span", { class: "io-etiqueta-texto", text: "Dato que se mueve:" }, selParam);
    const botones = params.map((p, k) => {
      const b = IO.boton(selParam, "", () => { estado.k = k; estado.valor = null; montarDeslizador(); pintar(); }, "io-boton-param");
      IO.tex(b, p.etiqueta);
      return b;
    });
    const zonaDesl = IO.h("div", { class: "io-zona-deslizador" }, controles);
    let desl = null;

    function valorBase(p) { return p.tipo === "b" ? base.b[p.i] : base.c[p.i]; }
    function montarDeslizador() {
      zonaDesl.innerHTML = "";
      const p = params[estado.k];
      estado.valor = valorBase(p);
      desl = IO.deslizador(zonaDesl, {
        tex: p.etiqueta, min: p.min, max: p.max, paso: p.paso, valor: estado.valor,
        alCambiar: (v) => { estado.valor = v; pintar(); },
      });
      botones.forEach((b, k) => b.classList.toggle("activo", k === estado.k));
    }

    const graf = new IO.LP2D(zonaG, {
      ancho: 470, alto: 420, xmax: cfg.xmax, ymax: cfg.ymax, restricciones: cfg.restricciones, c: base.c,
      margen: { izq: 40, der: 26, arr: 30, aba: 40 },
    });

    function pintar() {
      const p = params[estado.k];
      const v = estado.valor;
      const { sol, R, c } = resolverCon(p, v);
      // Gráfico de la región
      const resaltar = [];
      let xOpt = null, act = null;
      if (!sol.vacia && !sol.noAcotado) {
        xOpt = sol.vertices[sol.optimos[0]].p;
        act = activas(sol, R, xOpt);
        R.forEach((r, i) => { if (act.has("r" + i) && !sol.multiples) resaltar.push(i); });
      }
      graf.actualizar({ restricciones: R, c, optimo: true, isoOptima: true, resaltar, etiquetaIso: "Z", etiquetaOptimoZ: false });

      // Curva Z*(dato) y rango
      const N = Math.round((p.max - p.min) / p.paso);
      const datos = [];
      for (let k = 0; k <= N; k++) {
        const val = p.min + k * p.paso;
        const r = resolverCon(p, val);
        const ok = !r.sol.vacia && !r.sol.noAcotado;
        let enRango = false;
        if (ok && xOpt) {
          if (p.tipo === "b") {
            const pv = r.sol.vertices[r.sol.optimos[0]].p;
            const a2 = activas(r.sol, r.R, pv);
            // la base se mantiene si las fronteras activas actuales siguen activas en algún óptimo
            enRango = r.sol.optimos.some((io) => {
              const s2 = activas(r.sol, r.R, r.sol.vertices[io].p);
              return [...act].every((e) => s2.has(e));
            }) || [...act].every((e) => a2.has(e));
          } else {
            enRango = r.sol.optimos.some((io) => {
              const q = r.sol.vertices[io].p;
              return Math.abs(q[0] - xOpt[0]) < 1e-6 && Math.abs(q[1] - xOpt[1]) < 1e-6;
            });
          }
        }
        datos.push({ val, z: ok ? r.sol.zOpt : null, enRango });
      }
      // Intervalo conexo alrededor del valor actual
      const kAct = Math.round((v - p.min) / p.paso);
      let lo = kAct, hi = kAct;
      if (datos[kAct] && datos[kAct].enRango) {
        while (lo - 1 >= 0 && datos[lo - 1].enRango) lo--;
        while (hi + 1 <= N && datos[hi + 1].enRango) hi++;
      }
      const a = datos[lo].val, b = datos[hi].val;
      const pendiente = (hi > lo && datos[hi].z !== null && datos[lo].z !== null) ? (datos[hi].z - datos[lo].z) / (b - a) : null;

      zonaF.innerHTML = "";
      grafFuncion(zonaF, {
        ancho: 470, alto: 300,
        puntos: datos.map((d) => [d.val, d.z]),
        rango: xOpt ? [a, b] : null,
        actual: xOpt ? [v, sol.zOpt] : null,
        etiquetaX: p.etiquetaEje || p.etiqueta.replace(/\\/g, ""), etiquetaY: "Z*",
        pasoX: p.pasoEje || 1, pasoY: p.pasoY || 10,
      });

      // Texto
      const fmtR = (x, esMax) => (esMax && Math.abs(x - p.max) < 1e-9 ? "en adelante" : IO.num(x));
      let txt = "";
      if (sol.vacia) txt = `<p class="destacado">Con este valor el problema no es factible.</p>`;
      else if (!xOpt) txt = `<p class="destacado">Con este valor no hay óptimo.</p>`;
      else {
        txt += `<p>${IO.texHTML("\\mathbf{x}^* = (" + IO.numTeX(xOpt[0]) + ",\\ " + IO.numTeX(xOpt[1]) + "),\\quad Z^* = " + IO.numTeX(sol.zOpt))}</p>`;
        const hasta = Math.abs(b - p.max) < 1e-9 && p.tipo === "b" ? ` desde ${IO.texHTML(IO.numTeX(a))} en adelante` : ` entre ${IO.texHTML(IO.numTeX(a))} y ${IO.texHTML(IO.numTeX(b))}`;
        if (p.tipo === "b") {
          txt += `<p class="destacado">Rango de factibilidad: la misma base sirve${hasta}.</p>`;
          if (pendiente !== null) txt += `<p>Pendiente de ${IO.texHTML("Z^*")} en ese tramo: ${IO.texHTML("y_" + (p.i + 1) + "^* = " + IO.numTeX(pendiente))} (precio sombra).</p>`;
        } else {
          txt += `<p class="destacado">Rango de optimalidad: ${IO.texHTML("\\mathbf{x}^*")} no cambia${hasta}.</p>`;
          txt += `<p>Pendiente de ${IO.texHTML("Z^*")} en ese tramo: ${IO.texHTML("x_" + (p.i + 1) + "^* = " + IO.numTeX(xOpt[p.i]))}.</p>`;
        }
      }
      salida.innerHTML = txt;
    }
    montarDeslizador();
    pintar();
  };
})();
