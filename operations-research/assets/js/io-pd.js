/* io-pd.js · Programación dinámica: red por etapas y recursión hacia atrás.
   IO.pdRed(id, cfg) dibuja una red por etapas y, paso a paso, rellena la tabla de cada
   etapa (de la última a la primera), anota f_n*(s) sobre cada nodo, marca la decisión
   óptima de cada estado y, al final, recorre la ruta óptima hacia delante.

   cfg = {
     etapas: [["A"], ["B", "C", "D"], ..., ["J"]],   estados de cada etapa (la última, el destino)
     arcos:  { AB: 6, AC: 2, ... },                   contribución de cada tramo (clave origen+destino)
     sentido: "min" | "max",
     soloRed: true                                   solo la red, sin controles (para presentar el problema)
     paso: k                                         con soloRed, la red del paso k (1 = última etapa, …, N = primera):
                                                     f_n* sobre los nodos ya resueltos y la mejor decisión desde cada uno
     fragmento: j                                    con paso, lo que se resuelve en ese paso sale en el fragmento j
     fragmentoRuta: r                                con paso, la ruta óptima se marca en el fragmento r
   }
   Notación de Hillier y Lieberman (cap. 10): f_n(s, x_n) = c_{s x_n} + f_{n+1}^*(x_n). */
(function () {
  "use strict";
  const IO = (window.IO = window.IO || {});

  // Recursión hacia atrás completa: fs[n][s] = { f: {x: valor}, opt, xs: [x*] }
  IO.pdResolver = function (cfg) {
    const E = cfg.etapas, N = E.length - 1;
    const mejor = cfg.sentido === "max" ? Math.max : Math.min;
    const fs = {};
    fs[N + 1] = {};
    E[N].forEach((s) => { fs[N + 1][s] = { f: {}, opt: 0, xs: [] }; });
    for (let n = N; n >= 1; n--) {
      fs[n] = {};
      E[n - 1].forEach((s) => {
        const f = {};
        E[n].forEach((x) => {
          const c = cfg.arcos[s + x];
          if (c === undefined || !fs[n + 1][x]) return;
          f[x] = c + fs[n + 1][x].opt;
        });
        const vals = Object.values(f);
        if (!vals.length) return;
        const opt = mejor(...vals);
        fs[n][s] = { f, opt, xs: Object.keys(f).filter((x) => f[x] === opt) };
      });
    }
    const ruta = [E[0][0]];
    for (let n = 1; n <= N; n++) ruta.push(fs[n][ruta[n - 1]].xs[0]);
    return { fs, ruta, N };
  };

  IO.pdRed = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const E = cfg.etapas, N = E.length - 1;
    const sol = IO.pdResolver(cfg);
    // Pasos: 0 = solo la red; 1..N = etapas N, N-1, ..., 1; N+1 = ruta óptima
    const fijo = cfg.soloRed && cfg.paso ? cfg.paso : 0;      // red estática en un paso dado
    const conValores = !cfg.soloRed || fijo > 0;
    const estado = { k: fijo };
    const total = N + 2;

    let contador = null;
    if (!cfg.soloRed) {
      const controles = IO.h("div", { class: "io-controles" }, raiz);
      const botones = IO.h("div", { class: "io-botones" }, controles);
      IO.boton(botones, "Reiniciar", () => { estado.k = 0; pintar(); });
      IO.boton(botones, "Anterior", () => { if (estado.k > 0) { estado.k--; pintar(); } });
      IO.boton(botones, "Siguiente", () => { if (estado.k < total - 1) { estado.k++; pintar(); } }, "principal");
      contador = IO.h("span", { class: "io-contador" }, botones);
    }
    const fila = IO.h("div", { class: "io-fila io-fila-pd" }, raiz);
    const zonaRed = IO.h("div", { class: cfg.soloRed ? "io-red-pd sola" : "io-red-pd" }, fila);
    let zonaTabla = null, salida = null;
    if (!cfg.soloRed) {
      const der = IO.h("div", { class: "io-columna-tabla io-columna-pd" }, fila);
      zonaTabla = IO.h("div", {}, der);
      salida = IO.h("div", { class: "io-salida" }, der);
    }

    // ---------- Red ----------
    const W = 640, H = 330, mx = 50;
    const px = (n) => mx + (n * (W - 2 * mx)) / N;            // n = 0..N (columna)
    const py = (n, i) => {
      const k = E[n].length, paso = Math.min(105, (H - 90) / Math.max(1, k - 1));
      return H / 2 + 12 + (i - (k - 1) / 2) * paso;
    };
    const pos = {};
    E.forEach((col, n) => col.forEach((s, i) => { pos[s] = { x: px(n), y: py(n, i), n }; }));

    // Grupo del SVG que aparece en un fragmento de la slide (o siempre, si no se da índice)
    function capa(svg, indice) {
      const g = IO.s("g", {}, svg);
      if (indice) { g.classList.add("fragment"); g.setAttribute("data-fragment-index", indice); }
      return g;
    }

    function dibujaRed(k) {
      zonaRed.innerHTML = "";
      const svg = IO.s("svg", { class: "io-plot io-red-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Red por etapas" }, zonaRed);
      // etapas resueltas en este paso: n >= nResuelta
      const nResuelta = k === 0 ? N + 1 : k <= N ? N + 1 - k : 1;
      const rutaVisible = k === N + 1;
      const esNueva = (n) => fijo > 0 && n === nResuelta;     // etapa que se resuelve en esta slide
      const enRuta = (a, b) => rutaVisible && sol.ruta.indexOf(a) >= 0 && sol.ruta[sol.ruta.indexOf(a) + 1] === b;
      // Etiquetas de etapa
      for (let n = 0; n < N; n++) {
        IO.s("text", { class: "etiqueta-etapa", x: (px(n) + px(n + 1)) / 2, y: 22, "text-anchor": "middle", text: "etapa " + (n + 1) }, svg);
      }
      // Arcos
      Object.keys(cfg.arcos).forEach((ab) => {
        const a = ab[0], b = ab[1], pa = pos[a], pb = pos[b];
        const n = pa.n + 1; // etapa del tramo
        const politica = conValores && n >= nResuelta && sol.fs[n][a] && sol.fs[n][a].xs.indexOf(b) >= 0;
        const linea = { x1: pa.x + 17, y1: pa.y, x2: pb.x - 17, y2: pb.y };
        const cls = enRuta(a, b) ? "arco-pd ruta" : politica && !esNueva(n) ? "arco-pd politica" : "arco-pd";
        IO.s("line", Object.assign({ class: cls }, linea), svg);
        if (politica && esNueva(n)) IO.s("line", Object.assign({ class: "arco-pd politica" }, linea), capa(svg, cfg.fragmento));
        const r = sol.ruta.indexOf(a);
        if (fijo && cfg.fragmentoRuta && r >= 0 && sol.ruta[r + 1] === b) {
          IO.s("line", Object.assign({ class: "arco-pd ruta" }, linea), capa(svg, cfg.fragmentoRuta));
        }
        const t = 0.25, lx = pa.x + 17 + t * (pb.x - pa.x - 34), ly = pa.y + t * (pb.y - pa.y);
        IO.s("text", { class: "peso-arco" + (enRuta(a, b) ? " ruta" : ""), x: lx, y: ly - 5, "text-anchor": "middle", text: IO.num(cfg.arcos[ab], 0) }, svg);
      });
      // Nodos
      E.forEach((col, n) => col.forEach((s) => {
        const p = pos[s];
        const resuelto = conValores && (n + 1 >= nResuelta || (n === N && k > 0));
        const cls = "nodo-pd" + (rutaVisible && sol.ruta.indexOf(s) >= 0 ? " ruta" : "") + (k >= 1 && k <= N && n + 1 === nResuelta ? " actual" : "");
        IO.s("circle", { class: cls, cx: p.x, cy: p.y, r: 17 }, svg);
        IO.s("text", { class: "nombre-nodo-pd", x: p.x, y: p.y + 6, "text-anchor": "middle", text: s }, svg);
        if (resuelto) {
          const v = n === N ? 0 : sol.fs[n + 1][s] ? sol.fs[n + 1][s].opt : null;
          const donde = esNueva(n + 1) ? capa(svg, cfg.fragmento) : svg;
          if (v !== null) IO.s("text", { class: "valor-nodo-pd", x: p.x, y: p.y - 25, "text-anchor": "middle", text: IO.num(v, 0) }, donde);
        }
      }));
    }

    // ---------- Tabla de la etapa n ----------
    function dibujaTabla(n) {
      zonaTabla.innerHTML = "";
      if (n === null) return;
      const destinos = E[n];
      const t = IO.h("table", { class: "io-tabla-pd" }, zonaTabla);
      const cab = IO.h("tr", {}, IO.h("thead", {}, t));
      const th0 = IO.h("th", {}, cab); IO.tex(th0, "s");
      destinos.forEach((x) => { const th = IO.h("th", {}, cab); IO.tex(th, `x_${n} = \\text{${x}}`); });
      const thf = IO.h("th", { class: "col-opt" }, cab); IO.tex(thf, `f_${n}^*(s)`);
      const thx = IO.h("th", { class: "col-opt" }, cab); IO.tex(thx, `x_${n}^*`);
      const cuerpo = IO.h("tbody", {}, t);
      E[n - 1].forEach((s) => {
        const fila = sol.fs[n][s];
        const tr = IO.h("tr", {}, cuerpo);
        IO.h("th", { text: s }, tr);
        destinos.forEach((x) => {
          const v = fila && fila.f[x] !== undefined ? fila.f[x] : null;
          IO.h("td", { class: v !== null && fila.xs.indexOf(x) >= 0 ? "opt" : "", text: v === null ? "–" : IO.num(v, 0) }, tr);
        });
        IO.h("td", { class: "col-opt", text: fila ? IO.num(fila.opt, 0) : "–" }, tr);
        IO.h("td", { class: "col-opt", text: fila ? fila.xs.join(", ") : "–" }, tr);
      });
    }

    function pintar() {
      const k = estado.k;
      dibujaRed(k);
      if (cfg.soloRed) return;
      contador.textContent = `Paso ${k + 1} de ${total}`;
      let t = "";
      if (k === 0) {
        dibujaTabla(null);
        t = `<p>Se empieza por el final: desde el destino ${E[N][0]} ya no queda nada por recorrer, ${IO.texHTML(`f_{${N + 1}}^*(\\text{${E[N][0]}}) = 0`)}.</p><p>Cada paso resuelve una etapa, de la última a la primera.</p>`;
      } else if (k <= N) {
        const n = N + 1 - k;
        dibujaTabla(n);
        const quedan = N - n + 1;
        t = `<p>Etapa ${n}: ${quedan === 1 ? "queda un tramo" : `quedan ${["", "", "dos", "tres", "cuatro", "cinco", "seis"][quedan] || quedan} tramos`}. Para cada estado ${IO.texHTML("s")}, ${IO.texHTML(`f_${n}(s, x_${n}) = c_{s x_${n}} + f_{${n + 1}}^*(x_${n})`)}, y se queda el ${cfg.sentido === "max" ? "mayor" : "menor"}.</p>`;
        t += `<p class="destacado">Sobre cada nodo, su coste mínimo hasta el destino; en color, la mejor decisión desde cada estado.</p>`;
      } else {
        dibujaTabla(1);
        const r = sol.ruta.join(" → ");
        t = `<p class="destacado">Ruta óptima: ${r}, con coste ${IO.num(sol.fs[1][E[0][0]].opt, 0)}.</p><p>Se lee hacia delante: la decisión óptima en la etapa 1 lleva a un estado, y la tabla de la etapa 2 dice qué hacer desde él, y así hasta el destino.</p>`;
      }
      salida.innerHTML = t;
    }
    pintar();
    return { sol };
  };
})();
