/* io-bb.js · Branch and bound paso a paso para PLE de máximo con dos variables enteras.
   Mismas reglas que scripts/tema1/bb.py:
   - ramifica la variable más fraccionaria (empate: menor índice);
   - «profundidad»: el último nodo creado (primero la rama <=); «mejor cota»: el abierto
     con mayor Z_LP (empate: el más antiguo).
   IO.arbolBB(id, cfg): cfg = { c, restricciones, xmax, ymax, nombres } */
(function () {
  "use strict";
  const IO = window.IO;
  const EPS = 1e-7;

  function resolverNodo(cfg, extra) {
    const R = cfg.restricciones.concat(extra);
    const sol = IO.lp.resolver({ xmax: cfg.xmax, ymax: cfg.ymax, restricciones: R, c: cfg.c, sentido: "max" });
    if (sol.vacia) return { x: null, z: null };
    const v = sol.vertices[sol.optimos[0]];
    return { x: v.p, z: sol.zOpt };
  }

  // Ejecuta el algoritmo y guarda una «foto» después de procesar cada nodo.
  IO.bbPasos = function (cfg, regla) {
    const nodos = [];
    const crea = (padre, extra, rama) => {
      const r = resolverNodo(cfg, extra);
      const nd = { id: nodos.length, padre, extra, rama, x: r.x, z: r.z, estado: "abierto", hijos: [], prof: padre === null ? 0 : nodos[padre].prof + 1 };
      nodos.push(nd);
      if (padre !== null) nodos[padre].hijos.push(nd.id);
      return nd;
    };
    const copia = () => nodos.map((n) => Object.assign({}, n, { hijos: n.hijos.slice() }));
    let mejor = { z: -Infinity, x: null, nodo: null };
    const abiertos = [crea(null, [], "").id];
    const pasos = [{ nodos: copia(), actual: null, mejor: Object.assign({}, mejor), texto: "raiz" }];
    while (abiertos.length && nodos.length < 60) {
      let k;
      if (regla === "profundidad") k = abiertos.pop();
      else {
        k = abiertos.reduce((a, b) => {
          const za = nodos[a].z === null ? -Infinity : nodos[a].z, zb = nodos[b].z === null ? -Infinity : nodos[b].z;
          return zb > za + EPS ? b : a;
        });
        abiertos.splice(abiertos.indexOf(k), 1);
      }
      const nd = nodos[k];
      let info = {};
      if (nd.x === null) nd.estado = "infactible";
      else if (nd.z <= mejor.z + EPS) nd.estado = "cota";
      else {
        const frac = [0, 1].filter((j) => Math.abs(nd.x[j] - Math.round(nd.x[j])) > 1e-6);
        if (!frac.length) {
          nd.estado = "entera";
          info.mejoraAnterior = mejor.z;
          mejor = { z: nd.z, x: nd.x.slice(), nodo: k };
        } else {
          const j = frac.reduce((a, b) => {
            const fa = Math.abs((nd.x[a] % 1) - 0.5), fb = Math.abs((nd.x[b] % 1) - 0.5);
            return fb < fa - 1e-9 ? b : a;
          });
          nd.estado = "ramifica";
          nd.variable = j;
          const v = nd.x[j], lo = Math.floor(v + 1e-9), hi = lo + 1;
          const a = j === 0 ? [1, 0] : [0, 1];
          const nom = cfg.nombres ? cfg.nombres[j] : "x_" + (j + 1);
          const h1 = crea(k, nd.extra.concat([{ a, b: lo, op: "<=", etiqueta: nom + " ≤ " + lo }]), nom + " ≤ " + lo);
          const h2 = crea(k, nd.extra.concat([{ a, b: hi, op: ">=", etiqueta: nom + " ≥ " + hi }]), nom + " ≥ " + hi);
          if (regla === "profundidad") abiertos.push(h2.id, h1.id);
          else abiertos.push(h1.id, h2.id);
        }
      }
      const cotaGlobal = Math.max(mejor.z, ...abiertos.map((i) => (nodos[i].z === null ? -Infinity : nodos[i].z)));
      pasos.push({ nodos: copia(), actual: k, mejor: Object.assign({}, mejor), info, cotaGlobal, abiertos: abiertos.slice() });
    }
    return pasos;
  };

  IO.arbolBB = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const estado = { regla: cfg.regla || "profundidad", k: 0, pasos: [] };
    const controles = IO.h("div", { class: "io-controles" }, raiz);
    IO.selector(controles, "Elegir el siguiente nodo por", [["profundidad", "profundidad (último creado)"], ["mejor", "mejor cota"]],
      estado.regla, (v) => { estado.regla = v; recalcular(); });
    const botones = IO.h("div", { class: "io-botones" }, controles);
    IO.boton(botones, "Reiniciar", () => { estado.k = 0; pintar(); });
    IO.boton(botones, "Anterior", () => { if (estado.k > 0) { estado.k--; pintar(); } });
    IO.boton(botones, "Siguiente", () => { if (estado.k < estado.pasos.length - 1) { estado.k++; pintar(); } }, "principal");
    const contador = IO.h("span", { class: "io-contador" }, botones);

    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const izq = IO.h("div", { class: "io-columna-tabla" }, fila);
    const zonaArbol = IO.h("div", { class: "io-arbol" }, izq);
    const der = IO.h("div", { class: "io-grafico io-columna-bb" }, fila);
    const zonaG = IO.h("div", {}, der);
    const salida = IO.h("div", { class: "io-salida io-salida-bb" }, der);
    const graf = new IO.LP2D(zonaG, {
      ancho: 420, alto: 300, xmax: cfg.xmax, ymax: cfg.ymax, restricciones: cfg.restricciones, c: cfg.c,
      margen: { izq: 40, der: 30, arr: 30, aba: 38 },
    });

    function recalcular() { estado.pasos = IO.bbPasos(cfg, estado.regla); estado.k = 0; pintar(); }

    function dibujaArbol(paso) {
      zonaArbol.innerHTML = "";
      const nodos = paso.nodos;
      // Posiciones: hojas en orden de recorrido en profundidad; el padre, en medio de sus hijos.
      let hoja = 0;
      const pos = {};
      const coloca = (i) => {
        const n = nodos[i];
        if (!n.hijos.length) { pos[i] = hoja++; return pos[i]; }
        const xs = n.hijos.map(coloca);
        pos[i] = (xs[0] + xs[xs.length - 1]) / 2;
        return pos[i];
      };
      coloca(0);
      const prof = Math.max(...nodos.map((n) => n.prof));
      const W = 560, H = Math.max(240, 78 * prof + 100);
      const sx = (p) => 40 + (hoja > 1 ? (p / (hoja - 1)) * (W - 80) : (W - 80) / 2);
      const sy = (d) => 28 + d * 78;
      const svg = IO.s("svg", { class: "io-plot io-arbol-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Árbol de branch and bound" }, zonaArbol);
      nodos.forEach((n) => {
        if (n.padre === null) return;
        const p = nodos[n.padre];
        IO.s("line", { class: "arista-arbol", x1: sx(pos[p.id]), y1: sy(p.prof) + 16, x2: sx(pos[n.id]), y2: sy(n.prof) - 16 }, svg);
        const mx = (sx(pos[p.id]) + sx(pos[n.id])) / 2, my = (sy(p.prof) + sy(n.prof)) / 2;
        IO.svgTexto(svg, mx + (pos[n.id] < pos[p.id] ? -6 : 6), my, n.rama, { class: "etiqueta-rama", "text-anchor": pos[n.id] < pos[p.id] ? "end" : "start" });
      });
      nodos.forEach((n) => {
        const cls = ["nodo-bb", n.estado];
        if (n.id === paso.actual) cls.push("actual");
        if (paso.mejor.nodo === n.id) cls.push("incumbente");
        IO.s("circle", { class: cls.join(" "), cx: sx(pos[n.id]), cy: sy(n.prof), r: 16 }, svg);
        IO.s("text", { class: "num-nodo", x: sx(pos[n.id]), y: sy(n.prof) + 6, "text-anchor": "middle", text: n.id }, svg);
        const z = n.z === null ? "no factible" : "Z = " + IO.num(n.z, 2);
        IO.svgTexto(svg, sx(pos[n.id]), sy(n.prof) + 34, z, { class: "dato-nodo-bb", "text-anchor": "middle" });
        const etiqueta = { entera: "entera", cota: "poda por cota", infactible: "", ramifica: "", abierto: "" }[n.estado];
        if (etiqueta) IO.s("text", { class: "estado-nodo-bb", x: sx(pos[n.id]), y: sy(n.prof) + 52, "text-anchor": "middle", text: etiqueta }, svg);
      });
    }

    function dibujaRegion(paso) {
      const nd = paso.actual === null ? paso.nodos[0] : paso.nodos[paso.actual];
      const R = cfg.restricciones.concat(nd.extra.map((e) => Object.assign({}, e, { etiqueta: e.etiqueta })));
      graf.actualizar({ restricciones: R, c: cfg.c, optimo: false, vertices: false });
      // Puntos enteros
      const g = IO.s("g", { class: "capa-enteros" }, graf.svg);
      for (let a = 0; a <= cfg.xmax; a++) {
        for (let b = 0; b <= cfg.ymax; b++) {
          const fact = cfg.restricciones.every((r) => {
            const v = r.a[0] * a + r.a[1] * b;
            return r.op === ">=" ? v >= r.b - EPS : v <= r.b + EPS;
          });
          IO.s("circle", { class: "entero" + (fact ? " factible" : ""), cx: graf.sx(a), cy: graf.sy(b), r: fact ? 3.6 : 2.2 }, g);
        }
      }
      if (paso.mejor.x) {
        IO.s("circle", { class: "incumbente-punto", cx: graf.sx(paso.mejor.x[0]), cy: graf.sy(paso.mejor.x[1]), r: 9 }, graf.svg);
      }
      if (nd.x) IO.s("circle", { class: "optimo", cx: graf.sx(nd.x[0]), cy: graf.sy(nd.x[1]), r: 6.5 }, graf.svg);
    }

    function pintar() {
      const paso = estado.pasos[estado.k];
      dibujaArbol(paso);
      dibujaRegion(paso);
      contador.textContent = `Paso ${estado.k + 1} de ${estado.pasos.length}`;
      const pt = (x) => IO.punto(x[0], x[1], 3);
      let t = "";
      if (paso.actual === null) {
        const r = paso.nodos[0];
        t = `<p>Nodo 0: la relajación lineal da ${pt(r.x)}, con ${IO.texHTML("Z_{\\mathrm{LP}} = " + IO.numTeX(r.z, 3))}. Es una cota superior del óptimo entero.</p>`;
      } else {
        const n = paso.nodos[paso.actual];
        const zTxt = n.z === null ? "" : `relajación ${pt(n.x)}, ${IO.texHTML("Z_{\\mathrm{LP}} = " + IO.numTeX(n.z, 3))}. `;
        if (n.estado === "infactible") t = `<p class="destacado">Nodo ${n.id}: la relajación no tiene solución. Se poda (infactible).</p>`;
        else if (n.estado === "cota") t = `<p class="destacado">Nodo ${n.id}: ${zTxt}No mejora la incumbente (${IO.texHTML("Z^{\\mathrm{inc}} = " + IO.numTeX(paso.mejor.z, 3))}). Se poda por cota.</p>`;
        else if (n.estado === "entera") t = `<p class="destacado">Nodo ${n.id}: ${zTxt}Es entera: nueva incumbente.</p>`;
        else if (n.estado === "ramifica") {
          const nom = cfg.nombres ? cfg.nombres[n.variable] : "x_" + (n.variable + 1);
          t = `<p class="destacado">Nodo ${n.id}: ${zTxt}${IO.texHTML(nom)} es fraccionaria: se ramifica en dos subproblemas.</p>`;
        }
        const inc = paso.mejor.x ? `${pt(paso.mejor.x)}, ${IO.texHTML("Z^{\\mathrm{inc}} = " + IO.numTeX(paso.mejor.z, 3))}` : "ninguna todavía";
        t += `<p>Mejor solución entera: ${inc}. Cota superior: ${IO.texHTML(IO.numTeX(paso.cotaGlobal, 3))}.</p>`;
        if (estado.k === estado.pasos.length - 1) t += `<p>No quedan nodos abiertos: la incumbente es óptima.</p>`;
      }
      salida.innerHTML = t;
    }
    recalcular();
  };
})();
