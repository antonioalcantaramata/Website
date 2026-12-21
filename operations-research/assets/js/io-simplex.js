/* io-simplex.js · Método Símplex tabular con aritmética exacta.
   - IO.simplexPasos(c, A, b, regla): lista de pasos (tabla, entra, sale, óptimo).
     Problemas  max c·x,  A x <= b,  x >= 0,  con b >= 0 (base inicial de holguras).
     Convenio de la fila Z (Hillier y Lieberman): Z - c·x = 0, coeficientes -c_j;
     entra la variable con coeficiente más negativo (regla de Dantzig) o la primera
     negativa (regla «primer negativo»).
   - IO.tablaSimplexHTML(paso, nombres): tabla HTML con las marcas del paso.
   - IO.simplexPasoAPaso(id, cfg): interactivo con botones y camino en el gráfico. */
(function () {
  "use strict";
  const IO = window.IO;
  const F = (x) => IO.Frac.de(x);

  IO.simplexPasos = function (c, A, b, regla, maxIter) {
    regla = regla || "dantzig";
    maxIter = maxIter || 20;
    const m = A.length, n = c.length;
    let T = [c.map((v) => F(v).neg()).concat(Array(m).fill(F(0)), [F(0)])];
    for (let i = 0; i < m; i++) {
      T.push(A[i].map(F).concat(Array.from({ length: m }, (_, k) => F(k === i ? 1 : 0)), [F(b[i])]));
    }
    let base = Array.from({ length: m }, (_, i) => n + i);
    const pasos = [];
    const copia = (T) => T.map((f) => f.slice());
    let it = 0;
    while (it <= maxIter) {
      const negativos = [];
      for (let j = 0; j < n + m; j++) if (T[0][j].signo() < 0) negativos.push(j);
      if (negativos.length === 0) {
        pasos.push({ tipo: "optimo", T: copia(T), base: base.slice(), it });
        break;
      }
      pasos.push({ tipo: "tabla", T: copia(T), base: base.slice(), it });
      let e;
      if (regla === "primero") e = negativos[0];
      else e = negativos.reduce((mej, j) => (T[0][j].cmp(T[0][mej]) < 0 ? j : mej), negativos[0]);
      pasos.push({ tipo: "entra", T: copia(T), base: base.slice(), it, e });
      const coc = [];
      let r = -1;
      for (let i = 0; i < m; i++) {
        const a = T[i + 1][e];
        if (a.signo() > 0) {
          const q = T[i + 1][n + m].div(a);
          coc.push(q);
          if (r < 0 || q.cmp(coc[r]) < 0) r = i;
        } else coc.push(null);
      }
      if (r < 0) {
        pasos.push({ tipo: "noacotado", T: copia(T), base: base.slice(), it, e, coc });
        break;
      }
      pasos.push({ tipo: "sale", T: copia(T), base: base.slice(), it, e, r, coc });
      // Pivotar
      const piv = T[r + 1][e];
      T[r + 1] = T[r + 1].map((v) => v.div(piv));
      for (let i = 0; i <= m; i++) {
        if (i === r + 1) continue;
        const f = T[i][e];
        if (!f.esCero()) T[i] = T[i].map((v, j) => v.res(f.mul(T[r + 1][j])));
      }
      base[r] = e;
      it++;
    }
    return pasos;
  };

  // Valores de las variables en la solución básica de un paso.
  IO.simplexSolucion = function (paso, nVar) {
    const total = paso.T[0].length - 1;
    const x = Array(total).fill(0);
    paso.base.forEach((j, i) => { x[j] = paso.T[i + 1][total].valor(); });
    return { x: x.slice(0, nVar), todas: x, z: paso.T[0][total].valor() };
  };

  IO.tablaSimplexHTML = function (paso, nombres) {
    const total = nombres.length;
    const conCoc = paso.tipo === "sale" || paso.tipo === "noacotado";
    const e = paso.e, r = paso.r;
    let h = '<table class="io-tabla-simplex"><thead><tr><th>Básica</th>';
    nombres.forEach((nm, j) => {
      h += `<th class="${j === e ? "col-entra" : ""}">${IO.texHTML(nm)}</th>`;
    });
    h += '<th class="ld">LD</th>' + (conCoc ? '<th class="coc">Cociente</th>' : "") + "</tr></thead><tbody>";
    paso.T.forEach((fila, i) => {
      const esZ = i === 0;
      const sale = conCoc && paso.tipo === "sale" && i - 1 === r;
      h += `<tr class="${esZ ? "fila-z" : ""}${sale ? " fila-sale" : ""}">`;
      h += `<td class="nombre">${esZ ? IO.texHTML("Z") : IO.texHTML(nombres[paso.base[i - 1]])}</td>`;
      fila.forEach((v, j) => {
        const cls = [];
        if (j === e && e !== undefined) cls.push("col-entra");
        if (j === total) cls.push("ld");
        if (sale && j === e) cls.push("pivote");
        h += `<td class="${cls.join(" ")}">${IO.texHTML(v.tex())}</td>`;
      });
      if (conCoc) {
        if (esZ) h += '<td class="coc"></td>';
        else {
          const q = paso.coc[i - 1];
          const a = fila[e], ld = fila[total];
          h += `<td class="coc">${q ? IO.texHTML(ld.tex() + "/" + (a.d === 1 ? a.tex() : "(" + a.tex() + ")") + " = " + q.tex()) : "—"}</td>`;
        }
      }
      h += "</tr>";
    });
    h += "</tbody></table>";
    return h;
  };

  // ---------- Interactivo ----------
  // cfg: { c, A, b, nombres, xmax, ymax, etiquetas: [...], rangoC: [min, max, paso] }
  IO.simplexPasoAPaso = function (id, cfg) {
    const raiz = IO.contenedor(id);
    const n = cfg.c.length, m = cfg.A.length;
    const nombres = cfg.nombres || ["x_1", "x_2"].concat(cfg.A.map((_, i) => "s_" + (i + 1)));
    const estado = { c: cfg.c.slice(), regla: "dantzig", k: 0, pasos: [] };

    const controles = IO.h("div", { class: "io-controles" }, raiz);
    const rc = cfg.rangoC || [1, 8, 1];
    estado.c.forEach((v, j) => {
      IO.deslizador(controles, {
        tex: "c_" + (j + 1), min: rc[0], max: rc[1], paso: rc[2], valor: v,
        alCambiar: (x) => { estado.c[j] = x; recalcular(); },
      });
    });
    IO.selector(controles, "Regla de entrada", [
      ["dantzig", "más negativo"],
      ["primero", "primer negativo"],
    ], "dantzig", (v) => { estado.regla = v; recalcular(); });

    const fila = IO.h("div", { class: "io-fila" }, raiz);
    const izq = IO.h("div", { class: "io-columna-tabla" }, fila);
    const zonaTabla = IO.h("div", { class: "io-zona-tabla" }, izq);
    const explicacion = IO.h("div", { class: "io-salida" }, izq);
    const botones = IO.h("div", { class: "io-botones" }, izq);
    const zonaG = IO.h("div", { class: "io-grafico io-grafico-pequeno" }, fila);

    IO.boton(botones, "Reiniciar", () => { estado.k = 0; pintar(); });
    IO.boton(botones, "Anterior", () => { if (estado.k > 0) { estado.k--; pintar(); } });
    IO.boton(botones, "Siguiente", () => { if (estado.k < estado.pasos.length - 1) { estado.k++; pintar(); } }, "principal");
    const contador = IO.h("span", { class: "io-contador" }, botones);

    const restricciones = cfg.A.map((a, i) => ({ a, b: cfg.b[i], op: "<=", etiqueta: cfg.etiquetas ? cfg.etiquetas[i] : null, en: cfg.posEtiquetas ? cfg.posEtiquetas[i] : undefined, ancla: cfg.anclas ? cfg.anclas[i] : undefined }));
    const graf = new IO.LP2D(zonaG, {
      ancho: 420, alto: 400, xmax: cfg.xmax, ymax: cfg.ymax, restricciones, c: null,
      margen: { izq: 40, der: 34, arr: 30, aba: 38 },
    });

    function recalcular() {
      estado.pasos = IO.simplexPasos(estado.c, cfg.A, cfg.b, estado.regla);
      estado.k = 0;
      pintar();
    }

    function nombreTeX(j) { return IO.texHTML(nombres[j]); }

    function pintar() {
      const paso = estado.pasos[estado.k];
      zonaTabla.innerHTML = IO.tablaSimplexHTML(paso, nombres);
      const sol = IO.simplexSolucion(paso, n);
      let txt = "";
      const pt = IO.punto(sol.x[0], sol.x[1]);
      if (paso.tipo === "tabla") {
        txt = `<p>Tabla ${paso.it}. Vértice actual ${pt}, ${IO.texHTML("Z = " + IO.numTeX(sol.z))}.</p><p>Hay coeficientes negativos en la fila ${IO.texHTML("Z")}: todavía se puede mejorar.</p>`;
      } else if (paso.tipo === "entra") {
        const v = paso.T[0][paso.e];
        txt = `<p class="destacado">Entra ${nombreTeX(paso.e)}: su coeficiente en la fila ${IO.texHTML("Z")}, ${IO.texHTML(v.tex())}, es ${estado.regla === "primero" ? "el primero negativo" : "el más negativo"}.</p><p>Cada unidad de ${nombreTeX(paso.e)} sube ${IO.texHTML("Z")} en ${IO.texHTML(v.neg().tex())}.</p>`;
      } else if (paso.tipo === "sale") {
        const q = paso.coc[paso.r];
        txt = `<p class="destacado">Sale ${nombreTeX(paso.base[paso.r])}: cociente mínimo ${IO.texHTML(q.tex())}. Pivote ${IO.texHTML(paso.T[paso.r + 1][paso.e].tex())}.</p><p>${nombreTeX(paso.e)} puede subir hasta ${IO.texHTML(q.tex())} antes de que ${nombreTeX(paso.base[paso.r])} se haga negativa.</p>`;
      } else if (paso.tipo === "optimo") {
        txt = `<p class="destacado">Ningún coeficiente negativo en la fila ${IO.texHTML("Z")}: la solución es óptima.</p><p>${IO.texHTML("\\mathbf{x}^* = " + "(" + IO.numTeX(sol.x[0]) + ",\\ " + IO.numTeX(sol.x[1]) + ")")}, ${IO.texHTML("Z^* = " + IO.numTeX(sol.z))}, en ${paso.it} ${paso.it === 1 ? "iteración" : "iteraciones"}.</p>`;
      } else if (paso.tipo === "noacotado") {
        txt = `<p class="destacado">Ningún coeficiente positivo en la columna de ${nombreTeX(paso.e)}: ${IO.texHTML("Z")} no está acotada.</p>`;
      }
      explicacion.innerHTML = txt;
      contador.textContent = `Paso ${estado.k + 1} de ${estado.pasos.length}`;

      // Camino recorrido hasta este paso
      const camino = [];
      for (let k = 0; k <= estado.k; k++) {
        const p = estado.pasos[k];
        if (p.tipo === "tabla" || p.tipo === "optimo") {
          const s = IO.simplexSolucion(p, n);
          camino.push([s.x[0], s.x[1]]);
        }
      }
      graf.actualizar({ camino });
      const actual = camino[camino.length - 1];
      IO.s("circle", { class: "optimo", cx: graf.sx(actual[0]), cy: graf.sy(actual[1]), r: 7 }, graf.svg);
    }
    recalcular();
    return { estado, graf };
  };
})();
