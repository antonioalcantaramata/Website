/* io-redes.js · Diagramas de red con la estética del curso.
   IO.redTransporte(id, cfg): orígenes a la izquierda, destinos a la derecha.
   cfg: { origenes: [{nombre, dato}], destinos: [{nombre, dato}],
          arcos: "todos" | [[i, j], ...], flujos: [[i, j, cantidad], ...],
          etiquetaOrigen, etiquetaDestino, ancho, alto } */
(function () {
  "use strict";
  const IO = window.IO;
  IO.redTransporte = function (id, cfg) {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    el.innerHTML = "";
    const W = cfg.ancho || 560, H = cfg.alto || 360;
    const svg = IO.s("svg", { class: "io-plot", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": cfg.titulo || "Red de transporte" }, el);
    const m = cfg.origenes.length, n = cfg.destinos.length;
    const xo = 130, xd = W - 130, r = 22;
    const yo = (i) => 40 + (i + 0.5) * ((H - 60) / m);
    const yd = (j) => 40 + (j + 0.5) * ((H - 60) / n);
    IO.s("text", { class: "dato-nodo", x: xo, y: 20, "text-anchor": "middle", text: cfg.etiquetaOrigen || "Orígenes" }, svg);
    IO.s("text", { class: "dato-nodo", x: xd, y: 20, "text-anchor": "middle", text: cfg.etiquetaDestino || "Destinos" }, svg);
    const flujos = cfg.flujos || [];
    const esFlujo = (i, j) => flujos.find((f) => f[0] === i && f[1] === j);
    const arcos = cfg.arcos === "todos" || !cfg.arcos
      ? [].concat(...cfg.origenes.map((_, i) => cfg.destinos.map((_, j) => [i, j]))) : cfg.arcos;
    // Arcos sin flujo primero (debajo), luego los de flujo
    const dibuja = (i, j, conFlujo) => {
      const x1 = xo + r, y1 = yo(i), x2 = xd - r, y2 = yd(j);
      IO.s("line", { class: "arco" + (conFlujo ? " flujo" : ""), x1, y1, x2, y2 }, svg);
      if (conFlujo) {
        const t = 0.74;             // cerca del destino: allí los arcos ya están separados
        const px = x1 + t * (x2 - x1), py = y1 + t * (y2 - y1);
        IO.s("text", { class: "etiqueta-arco", x: px, y: py - 6, "text-anchor": "middle", text: IO.num(conFlujo[2]) }, svg);
      }
    };
    arcos.forEach(([i, j]) => { if (!esFlujo(i, j)) dibuja(i, j, null); });
    flujos.forEach((f) => dibuja(f[0], f[1], f));
    cfg.origenes.forEach((o, i) => {
      IO.s("circle", { class: "nodo", cx: xo, cy: yo(i), r }, svg);
      IO.s("text", { class: "etiqueta-nodo", x: xo, y: yo(i) + 6, "text-anchor": "middle", text: o.nombre }, svg);
      if (o.dato !== undefined) IO.s("text", { class: "dato-nodo", x: xo - r - 10, y: yo(i) + 5, "text-anchor": "end", text: o.dato }, svg);
    });
    cfg.destinos.forEach((d, j) => {
      IO.s("circle", { class: "nodo", cx: xd, cy: yd(j), r }, svg);
      IO.s("text", { class: "etiqueta-nodo", x: xd, y: yd(j) + 6, "text-anchor": "middle", text: d.nombre }, svg);
      if (d.dato !== undefined) IO.s("text", { class: "dato-nodo", x: xd + r + 10, y: yd(j) + 5, "text-anchor": "start", text: d.dato }, svg);
    });
    return svg;
  };
})();
