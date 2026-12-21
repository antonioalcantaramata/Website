/* io-core.js · Utilidades comunes de los interactivos del curso.
   Sin dependencias externas (solo KaTeX, que Quarto carga en local).
   Todo cuelga del objeto global IO. */
(function () {
  "use strict";
  const IO = (window.IO = window.IO || {});

  // ---------- Paleta (la misma que en fuentes.css / io-slides.scss) ----------
  IO.col = {
    tinta: "#1f1d1a",
    papel: "#fbfaf6",
    gris: "#6b665e",
    grisClaro: "#d6d1c6",
    region: "#e6e0d2",
    acento: "#b5401c",
    acentoSuave: "#f3e2d9",
    secundario: "#1f6b9c",
  };

  // ---------- Creación de elementos HTML y SVG ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  IO.SVGNS = SVGNS;

  function aplicar(el, attrs) {
    if (!attrs) return el;
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.setAttribute("class", v);
      else if (k === "text") el.textContent = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    return el;
  }

  IO.h = function (tag, attrs, parent) {
    const el = aplicar(document.createElement(tag), attrs);
    if (parent) parent.appendChild(el);
    return el;
  };

  IO.s = function (tag, attrs, parent) {
    const el = aplicar(document.createElementNS(SVGNS, tag), attrs);
    if (parent) parent.appendChild(el);
    return el;
  };

  // ---------- Números con formato español ----------
  // Coma decimal, signo menos tipográfico y sin ceros sobrantes.
  IO.num = function (x, dec) {
    if (dec === undefined) dec = 2;
    if (!isFinite(x)) return x > 0 ? "∞" : "−∞";
    let r = Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec);
    if (Object.is(r, -0) || Math.abs(r) < 1e-12) r = 0;
    let s = Math.abs(r).toFixed(dec);
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    s = s.replace(".", ",");
    return (r < 0 ? "−" : "") + s;
  };
  // Versión para KaTeX: la coma decimal va entre llaves para que no deje espacio.
  IO.numTeX = function (x, dec) {
    return IO.num(x, dec).replace(",", "{,}").replace("−", "-");
  };
  // Punto del plano: (3, 4) si son enteros; (2,5; 5) si alguna coordenada lleva decimales.
  IO.punto = function (x, y, dec) {
    const a = IO.num(x, dec), b = IO.num(y, dec);
    const sep = a.includes(",") || b.includes(",") ? "; " : ", ";
    return "(" + a + sep + b + ")";
  };

  // ---------- Fracciones exactas (para el Símplex) ----------
  function mcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
  }

  class Frac {
    constructor(n, d) {
      if (d === undefined) d = 1;
      if (n instanceof Frac) { d = n.d; n = n.n; }
      if (!Number.isInteger(n) || !Number.isInteger(d)) {
        // Convierte decimales sencillos (p. ej. 0,5) a fracción.
        const f = Frac.desdeDecimal(n / d);
        n = f.n; d = f.d;
      }
      if (d === 0) throw new Error("Fracción con denominador 0");
      if (d < 0) { n = -n; d = -d; }
      const g = mcd(n, d);
      this.n = n / g;
      this.d = d / g;
    }
    static desdeDecimal(x) {
      let d = 1;
      while (Math.abs(Math.round(x * d) - x * d) > 1e-9 && d < 1e6) d *= 10;
      return new Frac(Math.round(x * d), d);
    }
    static de(x) { return x instanceof Frac ? x : new Frac(x); }
    sum(o) { o = Frac.de(o); return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
    res(o) { o = Frac.de(o); return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
    mul(o) { o = Frac.de(o); return new Frac(this.n * o.n, this.d * o.d); }
    div(o) { o = Frac.de(o); return new Frac(this.n * o.d, this.d * o.n); }
    neg() { return new Frac(-this.n, this.d); }
    cmp(o) { o = Frac.de(o); return this.n * o.d - o.n * this.d; }
    esCero() { return this.n === 0; }
    signo() { return Math.sign(this.n); }
    valor() { return this.n / this.d; }
    texto() { return (this.n < 0 ? "−" : "") + Math.abs(this.n) + (this.d === 1 ? "" : "/" + this.d); }
    tex() {
      if (this.d === 1) return String(this.n);
      return (this.n < 0 ? "-" : "") + "\\tfrac{" + Math.abs(this.n) + "}{" + this.d + "}";
    }
  }
  IO.Frac = Frac;

  // ---------- KaTeX ----------
  IO.tex = function (el, tex, display) {
    if (window.katex) {
      window.katex.render(tex, el, { throwOnError: false, displayMode: !!display });
    } else {
      el.textContent = tex;
    }
    return el;
  };
  IO.texHTML = function (tex, display) {
    if (window.katex) return window.katex.renderToString(tex, { throwOnError: false, displayMode: !!display });
    return tex;
  };
  // Sustituye $...$ por KaTeX dentro de un texto sencillo.
  IO.conTeX = function (texto) {
    return texto.replace(/\$([^$]+)\$/g, (m, t) => IO.texHTML(t));
  };

  // ---------- Controles ----------
  // Deslizador con etiqueta (TeX) y valor visible.
  IO.deslizador = function (parent, cfg) {
    const fila = IO.h("label", { class: "io-deslizador" }, parent);
    const et = IO.h("span", { class: "io-etiqueta" }, fila);
    if (cfg.tex) IO.tex(et, cfg.tex); else et.textContent = cfg.etiqueta || "";
    if (cfg.texto) IO.h("span", { class: "io-etiqueta-texto", text: cfg.texto }, et);
    const input = IO.h("input", {
      type: "range", min: cfg.min, max: cfg.max, step: cfg.paso || 1, value: cfg.valor,
      "aria-label": cfg.aria || cfg.texto || cfg.tex || "",
    }, fila);
    const val = IO.h("span", { class: "io-valor" }, fila);
    const fmt = cfg.formato || ((v) => IO.num(v, 2));
    const pintar = () => { val.textContent = fmt(parseFloat(input.value)); };
    pintar();
    input.addEventListener("input", () => {
      pintar();
      if (cfg.alCambiar) cfg.alCambiar(parseFloat(input.value));
    });
    // Que las flechas del teclado muevan el deslizador y no la presentación.
    input.addEventListener("keydown", (e) => e.stopPropagation());
    return {
      input,
      get valor() { return parseFloat(input.value); },
      fijar(v) { input.value = v; pintar(); },
      fijarRango(min, max) { input.min = min; input.max = max; pintar(); },
    };
  };

  IO.boton = function (parent, texto, alPulsar, cls) {
    const b = IO.h("button", { type: "button", class: "io-boton" + (cls ? " " + cls : ""), text: texto }, parent);
    b.addEventListener("click", (e) => { e.stopPropagation(); alPulsar(e); });
    return b;
  };

  IO.casilla = function (parent, texto, marcada, alCambiar) {
    const l = IO.h("label", { class: "io-casilla" }, parent);
    const i = IO.h("input", { type: "checkbox" }, l);
    i.checked = !!marcada;
    IO.h("span", { text: texto }, l);
    i.addEventListener("change", () => alCambiar(i.checked));
    i.addEventListener("keydown", (e) => e.stopPropagation());
    return i;
  };

  IO.selector = function (parent, texto, opciones, valor, alCambiar) {
    const l = IO.h("label", { class: "io-selector" }, parent);
    IO.h("span", { class: "io-etiqueta-texto", text: texto }, l);
    const s = IO.h("select", {}, l);
    for (const [v, t] of opciones) {
      const o = IO.h("option", { value: v, text: t }, s);
      if (v === valor) o.selected = true;
    }
    s.addEventListener("change", () => alCambiar(s.value));
    s.addEventListener("keydown", (e) => e.stopPropagation());
    return s;
  };

  // Localiza el contenedor por id y lo vacía.
  IO.contenedor = function (id) {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) throw new Error("No existe el contenedor " + id);
    el.innerHTML = "";
    el.classList.add("io-int");
    return el;
  };

  // ---------- Navegación: secciones y subsecciones numeradas ----------
  // Convenio en el .qmd:
  //   # [1.2]{.num} Método gráfico {#id}            -> sección (número escrito a mano)
  //   ## Título {subseccion="Región factible"}      -> primera slide de una subsección
  // Las subsecciones se numeran solas dentro de cada sección (1.2.1, 1.2.2…).
  // Cada slide recibe una línea de ubicación («1.2 Método gráfico · 1.2.2 Región
  // factible») y la portada de cada sección, la lista enlazada de sus subsecciones.
  IO.navegacion = function () {
    if (IO._navegacionHecha) return;
    IO._navegacionHecha = true;
    // Portada del tema: el subtítulo pasa a ser un rótulo encima del título
    const portada = document.getElementById("title-slide");
    if (portada) {
      const tit = portada.querySelector(".title"), sub = portada.querySelector(".subtitle");
      if (tit && sub) { sub.classList.add("portada-etiqueta"); portada.insertBefore(sub, tit); }
    }
    const slides = document.querySelectorAll(".reveal .slides section.slide");
    const secciones = [];
    let sec = null, sub = null;
    const textoSinNum = (h) => {
      const c = h.cloneNode(true);
      c.querySelectorAll(".num, .miga").forEach((n) => n.remove());
      return c.innerHTML.trim();
    };
    slides.forEach((s) => {
      if (s.classList.contains("level1")) {
        const h = s.querySelector("h1");
        const n = h && h.querySelector(".num");
        sec = { el: s, num: n ? n.textContent.trim() : "", titulo: h ? textoSinNum(h) : "", subs: [] };
        // Rótulo «Tema N» sobre el título de la sección (como los rótulos de la web)
        if (sec.num && h && !s.querySelector(".seccion-etiqueta")) {
          const et = document.createElement("p");
          et.className = "seccion-etiqueta";
          et.textContent = "Tema " + sec.num.split(".")[0];
          s.insertBefore(et, h);
        }
        secciones.push(sec);
        sub = null;
        return;
      }
      if (!sec) return; // portada e índice del tema
      const nombre = s.getAttribute("data-subseccion");
      if (nombre) {
        sub = { num: (sec.num ? sec.num + "." : "") + (sec.subs.length + 1), nombre, id: s.id };
        sec.subs.push(sub);
      }
      // La frase de cierre pertenece a la sección entera, no a la última subsección.
      const subAqui = s.classList.contains("cierre") ? null : sub;
      const m = document.createElement("div");
      m.className = "miga";
      m.innerHTML =
        `<span class="miga-seccion"><span class="num">${sec.num}</span>${sec.titulo}</span>` +
        (subAqui ? `<span class="miga-sep">·</span><span class="miga-sub"><span class="num">${subAqui.num}</span>${subAqui.nombre}</span>` : "");
      s.insertBefore(m, s.firstChild);
      if (subAqui) s.setAttribute("data-subseccion-num", subAqui.num);
    });
    // Lista de subsecciones en la portada de cada sección
    secciones.forEach((sc) => {
      if (!sc.subs.length) return;
      const ol = document.createElement("ol");
      ol.className = "subsecciones";
      sc.subs.forEach((sb) => {
        const li = document.createElement("li");
        li.innerHTML = `<a href="#/${encodeURIComponent(sb.id)}"><span class="num">${sb.num}</span>${sb.nombre}</a>`;
        ol.appendChild(li);
      });
      sc.el.appendChild(ol);
    });
    if (window.Reveal && typeof window.Reveal.isReady === "function" && window.Reveal.isReady()) {
      window.Reveal.layout();
    }
  };

  // Si Reveal ya está en marcha, que vuelva a leer los fragmentos creados por JS.
  IO.sincronizarReveal = function () {
    if (window.Reveal && typeof window.Reveal.isReady === "function" && window.Reveal.isReady()) {
      window.Reveal.sync();
    }
  };
})();
