// Capa interactiva sobre el gráfico (como en TradingView):
// · líneas de tendencia que se ven estirarse mientras se trazan, con dos manijas para ajustar cada extremo
//   y arrastre de la línea entera; al tocarla aparece una barrita para extenderla, cambiarle el color o borrarla;
// · retroceso de Fibonacci con los niveles y sus precios escritos, zonas sombreadas, vista previa mientras se estira,
//   manijas en los dos extremos (se pegan a la mecha más cercana) y barrita para extender, sumar objetivos o invertir;
// · perfil de volumen del tramo visible (POC, área de valor y volumen comprador/vendedor por precio).
// Se dibuja en un SVG encima del gráfico usando las coordenadas de Lightweight Charts.

const NS = "http://www.w3.org/2000/svg";
const el = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
const tactil = () => window.matchMedia && matchMedia("(pointer: coarse)").matches;

// ---------- perfil de volumen ----------
// Mismo método que los perfiles de volumen de código abierto en Pine Script (p. ej. "Fixed Range Volume Profile"):
// el volumen de cada vela se reparte entre las filas de precio que cubre su rango (máximo-mínimo) en proporción
// a cuánto de ese rango cae en cada fila; es "comprador" si la vela cerró arriba de la apertura y "vendedor" si no.
// POC = la fila con más volumen. Área de valor: desde el POC se suma la fila vecina más grande (arriba o abajo)
// hasta juntar el % pedido del volumen total (70 % por defecto).
export function perfilVolumen(d, i0, i1, filas = 24, vaPct = 70) {
  i0 = Math.max(0, i0); i1 = Math.min(d.c.length - 1, i1);
  if (i1 - i0 < 2) return null;
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i <= i1; i++) { if (d.l[i] < lo) lo = d.l[i]; if (d.h[i] > hi) hi = d.h[i]; }
  if (!(hi > lo)) return null;
  const paso = (hi - lo) / filas, comp = new Array(filas).fill(0), vend = new Array(filas).fill(0);
  let hayVol = false;
  for (let i = i0; i <= i1; i++) {
    const v = d.v && d.v[i] > 0 ? d.v[i] : 0; if (!v) continue; hayVol = true;
    const arriba = d.c[i] >= d.o[i], a = d.l[i], b = d.h[i], rango = b - a;
    const ka = Math.max(0, Math.min(filas - 1, Math.floor((a - lo) / paso))), kb = Math.max(0, Math.min(filas - 1, Math.floor((b - lo) / paso)));
    for (let k = ka; k <= kb; k++) {
      const parte = rango > 0 ? (Math.min(b, lo + (k + 1) * paso) - Math.max(a, lo + k * paso)) / rango : 1 / (kb - ka + 1);
      if (parte <= 0) continue;
      if (arriba) comp[k] += v * parte; else vend[k] += v * parte;
    }
  }
  if (!hayVol) return null;
  const tot = comp.map((x, k) => x + vend[k]), total = tot.reduce((s, x) => s + x, 0);
  let poc = 0; tot.forEach((x, k) => { if (x > tot[poc]) poc = k; });
  let dn = poc, up = poc, acum = tot[poc];
  while (acum < (total * vaPct) / 100 && (dn > 0 || up < filas - 1)) {
    const va = up < filas - 1 ? tot[up + 1] : -1, vb = dn > 0 ? tot[dn - 1] : -1;
    if (va >= vb) { up++; acum += va; } else { dn--; acum += vb; }
  }
  return { lo, hi, paso, filas, comp, vend, tot, poc, val: lo + dn * paso, vah: lo + (up + 1) * paso, dn, up, pocP: lo + (poc + 0.5) * paso };
}

// ---------- capa ----------
// ctx: { box, chart, serie, d, all (fechas con futuro), n, getDib, setDib, iman(), tipoG, colores, color(),
//        dibujando(), terminar(msg), vp: {on, filas, va}, fmt(precio), alCambiar() }
export function montarCapa(ctx) {
  const { box, chart, serie, d, all, n } = ctx;
  const ts = chart.timeScale();
  const svg = el("svg", { class: "gcapa" });
  const gZ = el("g"), gVP = el("g"), gL = el("g"), gPrev = el("g"), gA = el("g");
  svg.append(gZ, gVP, gL, gPrev, gA);
  const modo = () => (ctx.modo ? ctx.modo() : ctx.dibujando() ? "t" : null);
  const cubre = el("rect", { class: "gcapa-tapa", x: 0, y: 0, width: 0, height: 0 });
  svg.append(cubre);
  const barra = document.createElement("div"); barra.className = "gcapa-bar"; barra.hidden = true;
  box.append(svg, barra);

  let dibs = ctx.getDib(), sel = -1, arr = null, nuevo = null, raf = 0, firma = "", vivo = true;
  const t2i = (t) => { let k = all.findIndex((x) => x >= t); if (k < 0) k = all.length - 1; return k; };
  const X = (L) => ts.logicalToCoordinate(L), Y = (p) => serie.priceToCoordinate(p);
  const dim = () => { let h = box.clientHeight; try { h = chart.panes()[0].getHeight(); } catch (e) { /* versión sin paneles */ } return { w: ts.width(), h }; };

  // punto del gráfico bajo el puntero (con imán a la vela si está activo; Fibonacci se pega siempre a la mecha)
  function punto(ev, fib) {
    const r = svg.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    let L = ts.coordinateToLogical(x); if (L == null) return null;
    L = Math.max(0, Math.min(all.length - 1, Math.round(L)));
    let p = serie.coordinateToPrice(y); if (p == null) return null;
    if (fib && !ctx.iman() && L < n) {
      const c = [d.h[L], d.l[L]], mejor = Math.abs(Y(c[0]) - y) < Math.abs(Y(c[1]) - y) ? c[0] : c[1];
      if (Math.abs(Y(mejor) - y) < 28) p = mejor;
    } else if (ctx.iman() && L < n) {
      const c = ctx.tipoG === "linea" || ctx.tipoG === "area" ? [d.c[L]] : [d.o[L], d.h[L], d.l[L], d.c[L]];
      const mejor = c.reduce((b, v) => (Math.abs(v - p) < Math.abs(b - p) ? v : b), c[0]);
      if (Math.abs(Y(mejor) - y) < 36) p = mejor;
    }
    return { L, p, x, y };
  }
  const aDato = (q) => ({ t: all[q.L], p: q.p });

  // ---------- dibujo ----------
  function linea(g, a, b, dw, j) {
    const xa = X(t2i(a.t)), xb = X(t2i(b.t)), ya = Y(a.p), yb = Y(b.p);
    if ([xa, xb, ya, yb].some((v) => v == null)) return;
    let x2 = xb, y2 = yb;
    if (dw.x && xb !== xa) { const { w } = dim(); const m = (yb - ya) / (xb - xa); x2 = xb >= xa ? w : 0; y2 = ya + m * (x2 - xa); }
    const col = dw.c || "#4c8dff";
    if (j != null) {
      const hit = el("line", { x1: xa, y1: ya, x2, y2, class: "gcapa-hit", "data-j": j, "stroke-width": tactil() ? 28 : 14 });
      g.append(hit);
    }
    g.append(el("line", { x1: xa, y1: ya, x2, y2, stroke: col, "stroke-width": j === sel ? 2.6 : 2, "stroke-linecap": "round", class: "gcapa-l" }));
    if (j == null || j === sel) {
      [[xa, ya, "a"], [xb, yb, "b"]].forEach(([x, y, k]) => {
        g.append(el("circle", { cx: x, cy: y, r: tactil() ? 7 : 5.5, class: "gcapa-h", stroke: col, "data-j": j == null ? "" : j, "data-k": k }));
        if (j != null) g.append(el("circle", { cx: x, cy: y, r: tactil() ? 22 : 12, class: "gcapa-hh", "data-j": j, "data-k": k }));
      });
    }
  }

  // ---------- Fibonacci ----------
  // b = último extremo (0 %), a = el extremo anterior (100 %). Los objetivos (127,2 % y 161,8 %) siguen más allá de b.
  const FIB = [[0, "#8a97ad"], [0.236, "#ff6b81"], [0.382, "#f5b942"], [0.5, "#2ee59d"], [0.618, "#22d3ee"], [0.786, "#4c8dff"], [1, "#8a97ad"]];
  const FIBX = [[1.272, "#c084fc"], [1.618, "#f472b6"]];
  const fibNiveles = (dw) => FIB.concat(dw.e ? FIBX : []).map(([r, col]) => ({ r, col, p: r <= 1 ? dw.b.p - (dw.b.p - dw.a.p) * r : dw.b.p + (dw.b.p - dw.a.p) * (r - 1) }));
  const pct = (r) => (r * 100).toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 1 }) + "%";
  const entre = (dw) => {
    const ret = fibNiveles(dw).filter((v) => v.r <= 1).sort((p, q) => p.p - q.p), hoy = d.c[n - 1];
    return { hoy, abajo: ret.filter((v) => v.p <= hoy).pop(), arriba: ret.find((v) => v.p > hoy) };
  };
  function fibo(g, dw, j, auto) {
    const xa = X(t2i(dw.a.t)), xb = X(t2i(dw.b.t)), ya = Y(dw.a.p), yb = Y(dw.b.p);
    if ([xa, xb, ya, yb].some((v) => v == null)) return;
    const { w } = dim(), x1 = Math.min(xa, xb), x2 = dw.x ? w : Math.max(xa, xb, x1 + 40);
    const nv = fibNiveles(dw), { abajo, arriba } = entre(dw);
    // zonas entre niveles; más marcada la zona donde está el precio de hoy
    for (let k = 0; k < nv.length - 1; k++) {
      const u = nv[k], v = nv[k + 1], yu = Y(u.p), yv = Y(v.p); if (yu == null || yv == null) continue;
      const aca = abajo && arriba && ((u === abajo && v === arriba) || (u === arriba && v === abajo));
      g.append(el("rect", { x: x1, y: Math.min(yu, yv), width: Math.max(0, x2 - x1), height: Math.abs(yv - yu), fill: v.col, "fill-opacity": aca ? 0.16 : 0.06, class: "gcapa-fz" }));
    }
    if (!auto) g.append(el("line", { x1: xa, y1: ya, x2: xb, y2: yb, stroke: "#8a97ad", "stroke-width": 1, "stroke-dasharray": "4 4", opacity: 0.8 }));
    nv.forEach((v) => {
      const y = Y(v.p); if (y == null) return;
      if (j != null) g.append(el("line", { x1, y1: y, x2, y2: y, class: "gcapa-hit", "data-j": j, "stroke-width": tactil() ? 20 : 10 }));
      g.append(el("line", { x1, y1: y, x2, y2: y, stroke: v.col, "stroke-width": v.r === 0.5 || v.r === 0.618 ? 1.8 : 1.1, "stroke-dasharray": v.r > 1 ? "6 4" : "", class: "gcapa-l" }));
      const t = el("text", { x: x1 + 5, y: y - 4, fill: v.col, class: "gcapa-t gcapa-ft" });
      t.textContent = `${pct(v.r)} · ${ctx.fmt(v.p)}`;
      g.append(t);
    });
    if (!auto && (j == null || j === sel)) {
      [[xa, ya, "a"], [xb, yb, "b"]].forEach(([x, y, k]) => {
        g.append(el("circle", { cx: x, cy: y, r: tactil() ? 7 : 5.5, class: "gcapa-h", stroke: "#22d3ee" }));
        if (j != null) g.append(el("circle", { cx: x, cy: y, r: tactil() ? 22 : 12, class: "gcapa-hh", "data-j": j, "data-k": k }));
      });
    }
  }
  function fibTexto(dw) {
    const { hoy, abajo, arriba } = entre(dw), tramo = dw.b.p >= dw.a.p ? "alcista" : "bajista";
    return `Fibonacci de un tramo ${tramo}: ` + (abajo && arriba ? `el precio de hoy (${ctx.fmt(hoy)}) está entre el ${pct(abajo.r)} (${ctx.fmt(abajo.p)}) y el ${pct(arriba.r)} (${ctx.fmt(arriba.p)}).` : `el precio de hoy (${ctx.fmt(hoy)}) está fuera del tramo.`) + " Arrastrá las puntas para ajustarlo o cualquier nivel para moverlo entero.";
  }

  function perfil() {
    gVP.replaceChildren();
    const o = ctx.vp; if (!o.on) return;
    const r = ts.getVisibleLogicalRange(); if (!r) return;
    const P = perfilVolumen(d, Math.ceil(r.from), Math.floor(r.to), o.filas, o.va); if (!P) return;
    const { w } = dim(), ancho = Math.min(w * (o.ancho || 26) / 100, 420), mx = Math.max(...P.tot), izq = o.lado === "izquierda";
    const rgba = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex; const v = parseInt(m[1], 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
    for (let k = 0; k < P.filas; k++) {
      const y1 = Y(P.lo + (k + 1) * P.paso), y0 = Y(P.lo + k * P.paso); if (y1 == null || y0 == null) continue;
      const h = Math.max(1, y0 - y1 - 1), dentro = k >= P.dn && k <= P.up, op = dentro ? 0.42 : 0.18;
      const wc = (P.comp[k] / mx) * ancho, wv = (P.vend[k] / mx) * ancho;
      // comprador pegado al borde y vendedor a continuación (como el perfil de TradingView)
      const xc = izq ? 0 : w - wc - wv, xv = izq ? wc : w - wv;
      gVP.append(el("rect", { x: xc, y: y1, width: wc, height: h, fill: rgba(o.cc, op) }));
      gVP.append(el("rect", { x: xv, y: y1, width: wv, height: h, fill: rgba(o.cv, op) }));
    }
    const yp = Y(P.pocP), yh = Y(P.vah), yl = Y(P.val);
    if (o.poc && yp != null) gVP.append(el("line", { x1: 0, x2: w, y1: yp, y2: yp, stroke: o.cpoc, "stroke-width": 1.6 }));
    if (o.vahl) [yh, yl].forEach((y) => { if (y != null) gVP.append(el("line", { x1: 0, x2: w, y1: y, y2: y, stroke: rgba(o.cva, 0.75), "stroke-width": 1, "stroke-dasharray": "5 4" })); });
    if (o.lab) {
      const tx = (y, txt, col) => { if (y == null) return; const t = el("text", { x: izq ? w - 6 : 6, y: y - 4, fill: col, class: "gcapa-t", "text-anchor": izq ? "end" : "start" }); t.textContent = txt; gVP.append(t); };
      if (o.poc) tx(yp, `POC ${ctx.fmt(P.pocP)}`, o.cpoc);
      if (o.vahl) { tx(yh, `VAH ${ctx.fmt(P.vah)}`, o.cva); tx(yl + 14, `VAL ${ctx.fmt(P.val)}`, o.cva); }
    }
  }

  // ---------- zonas y marcas de indicadores (Smart Money: order blocks, FVG, BOS/CHoCH, HH/HL…) ----------
  function zonas() {
    gZ.replaceChildren();
    const Z = ctx.zonas ? ctx.zonas() : null; if (!Z) return;
    const { w } = dim(), txt = (x, y, t, col, anchor = "start") => { const e = el("text", { x, y, fill: col, class: "gcapa-t gcapa-z", "text-anchor": anchor }); e.textContent = t; gZ.append(e); };
    (Z.cajas || []).forEach((z) => {
      const x0 = X(z.i0), y1 = Y(z.top), y2 = Y(z.bot); if (x0 == null || y1 == null || y2 == null) return;
      const x1 = z.i1 != null ? X(z.i1) : w; if (x1 == null) return;
      gZ.append(el("rect", { x: x0, y: Math.min(y1, y2), width: Math.max(1, x1 - x0), height: Math.max(1, Math.abs(y2 - y1)), fill: z.col, "fill-opacity": z.op || 0.16, stroke: z.col, "stroke-opacity": 0.5, "stroke-width": 1 }));
      if (z.txt) txt(Math.max(x0 + 4, 4), Math.min(y1, y2) + 12, z.txt, z.col);
    });
    (Z.segs || []).forEach((g) => {
      const x0 = X(g.i0), x1 = X(g.i1), y = Y(g.p); if (x0 == null || x1 == null || y == null) return;
      gZ.append(el("line", { x1: x0, x2: x1, y1: y, y2: y, stroke: g.col, "stroke-width": 1.4, "stroke-dasharray": g.dash ? "5 4" : "" }));
      if (g.txt) txt((x0 + x1) / 2, y + (g.abajo ? 13 : -4), g.txt, g.col, "middle");
    });
    (Z.etq || []).forEach((g) => { const x = X(g.i), y = Y(g.p); if (x == null || y == null) return; txt(x, g.arriba ? y - 6 : y + 14, g.txt, g.col, "middle"); });
  }

  function pintar() {
    const { w, h } = dim();
    svg.setAttribute("width", w); svg.setAttribute("height", h); svg.style.width = w + "px"; svg.style.height = h + "px";
    cubre.setAttribute("width", w); cubre.setAttribute("height", h);
    svg.classList.toggle("creando", ctx.dibujando());
    gL.replaceChildren(); gPrev.replaceChildren();
    gA.replaceChildren();
    if (ctx.autoFib) fibo(gA, ctx.autoFib, null, true);
    dibs.forEach((dw, j) => { if (dw.k === "t") linea(gL, dw.a, dw.b, dw, j); else if (dw.k === "f" && dw.a && dw.b) fibo(gL, dw, j); });
    const esFib = modo() === "f";
    if (nuevo && nuevo.b) { if (esFib) fibo(gPrev, { a: nuevo.a, b: nuevo.b, x: true }, null); else linea(gPrev, nuevo.a, nuevo.b, { c: ctx.color() }, null); }
    else if (nuevo) { const x = X(t2i(nuevo.a.t)), y = Y(nuevo.a.p); if (x != null && y != null) gPrev.append(el("circle", { cx: x, cy: y, r: 6, class: "gcapa-h", stroke: esFib ? "#22d3ee" : ctx.color() })); }
    perfil(); zonas();
    ubicarBarra();
  }
  // redibuja solo cuando cambia algo (zoom, desplazamiento, escala o tamaño)
  function bucle() {
    if (!vivo) return;
    const r = ts.getVisibleLogicalRange(), { w, h } = dim();
    const f = [r && r.from.toFixed(2), r && r.to.toFixed(2), w, h, Y(d.c[n - 1]), Y(d.c[0])].join("|");
    if (f !== firma) { firma = f; pintar(); }
    raf = requestAnimationFrame(bucle);
  }

  // ---------- barrita de la línea elegida ----------
  function ubicarBarra() {
    if (sel < 0 || !dibs[sel] || arr) { barra.hidden = true; return; }
    const dw = dibs[sel], xa = X(t2i(dw.a.t)), xb = X(t2i(dw.b.t));
    let ya = Y(dw.a.p), yb = Y(dw.b.p);
    if ([xa, xb, ya, yb].some((v) => v == null)) { barra.hidden = true; return; }
    if (dw.k === "f") { const ys = fibNiveles(dw).map((v) => Y(v.p)).filter((v) => v != null); ya = Math.min(...ys); yb = Math.max(...ys); }
    barra.hidden = false;
    const { w, h } = dim(), bw = barra.offsetWidth || 220;
    const x = Math.max(6, Math.min(w - bw - 6, (xa + xb) / 2 - bw / 2)), y = Math.min(ya, yb) - 52;
    barra.style.left = x + "px"; barra.style.top = Math.max(6, y < 6 ? Math.max(ya, yb) + 16 : y) + "px";
    if (Math.max(ya, yb) + 60 > h && y < 6) barra.style.top = "6px";
  }
  function armarBarra() {
    const dw = dibs[sel]; if (!dw) return;
    if (dw.k === "f") {
      barra.innerHTML = `<button type="button" data-a="x" aria-pressed="${!!dw.x}" title="Llevar los niveles hasta hoy y más allá">⟶ Extender</button>` +
        `<button type="button" data-a="e" aria-pressed="${!!dw.e}" title="Sumar los objetivos 127,2 % y 161,8 %">Objetivos</button>` +
        `<button type="button" data-a="inv" title="Invertir: dar vuelta el 0 % y el 100 %">⇅ Invertir</button>` +
        `<button type="button" data-a="del" title="Borrar el Fibonacci" aria-label="Borrar el Fibonacci">🗑</button>`;
      barra.querySelector('[data-a="x"]').onclick = () => { dw.x = !dw.x; guardar(); armarBarra(); pintar(); };
      barra.querySelector('[data-a="e"]').onclick = () => { dw.e = !dw.e; guardar(); armarBarra(); pintar(); };
      barra.querySelector('[data-a="inv"]').onclick = () => { [dw.a, dw.b] = [dw.b, dw.a]; guardar(); pintar(); avisarSel(); };
      barra.querySelector('[data-a="del"]').onclick = () => { dibs.splice(sel, 1); sel = -1; guardar(); pintar(); ctx.terminar("Fibonacci borrado."); };
      return;
    }
    barra.innerHTML = `<button type="button" data-a="x" aria-pressed="${!!dw.x}" title="Extender la línea hacia adelante">⟶ Extender</button>` +
      ctx.colores.map((c) => `<button type="button" class="gcapa-c" data-c="${c}" style="--c:${c}" aria-label="Color" aria-pressed="${c === dw.c}"></button>`).join("") +
      `<button type="button" data-a="del" title="Borrar la línea" aria-label="Borrar la línea">🗑</button>`;
    barra.querySelector('[data-a="x"]').onclick = () => { dw.x = !dw.x; guardar(); armarBarra(); pintar(); };
    barra.querySelector('[data-a="del"]').onclick = () => { dibs.splice(sel, 1); sel = -1; guardar(); pintar(); ctx.terminar("Línea borrada."); };
    barra.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { dw.c = b.dataset.c; guardar(); armarBarra(); pintar(); }));
  }
  const guardar = () => { ctx.setDib(dibs); ctx.alCambiar && ctx.alCambiar(dibs); };
  function elegir(j) { sel = j; if (j >= 0) armarBarra(); pintar(); }
  function avisarSel() { const dw = dibs[sel]; if (dw && dw.k === "f" && ctx.mensaje) ctx.mensaje(fibTexto(dw)); }

  // ---------- puntero ----------
  const bloquear = (si) => chart.applyOptions({ handleScroll: !si, handleScale: !si });
  svg.addEventListener("pointerdown", (ev) => {
    const tg = ev.target;
    if (ctx.dibujando()) {
      const q = punto(ev, modo() === "f"); if (!q) return;
      ev.preventDefault(); svg.setPointerCapture(ev.pointerId); bloquear(true);
      if (!nuevo) nuevo = { a: aDato(q), b: null, x0: q.x, y0: q.y, paso: 1 };
      else { nuevo.b = aDato(q); nuevo.paso = 2; }
      arr = { tipo: "nuevo" }; pintar(); return;
    }
    const j = tg.dataset && tg.dataset.j !== undefined && tg.dataset.j !== "" ? +tg.dataset.j : -1;
    if (j < 0 || !dibs[j]) return;
    ev.preventDefault(); ev.stopPropagation(); svg.setPointerCapture(ev.pointerId); bloquear(true);
    const q = punto(ev); if (!q) return;
    const dw = dibs[j];
    if (sel !== j) { sel = j; armarBarra(); avisarSel(); }
    if (tg.dataset.k) arr = { tipo: "punta", j, k: tg.dataset.k };
    else arr = { tipo: "toda", j, q0: q, a0: { ...dw.a }, b0: { ...dw.b }, La: t2i(dw.a.t), Lb: t2i(dw.b.t) };
    barra.hidden = true; pintar();
  });
  svg.addEventListener("pointermove", (ev) => {
    if (ctx.dibujando() && nuevo) { const q = punto(ev, modo() === "f"); if (q && (arr || nuevo.paso === 1)) { nuevo.b = aDato(q); pintar(); } return; }
    if (!arr) return;
    const q = punto(ev); if (!q) return;
    const dw = dibs[arr.j];
    if (arr.tipo === "punta") dw[arr.k] = aDato(dw.k === "f" ? punto(ev, true) || q : q);
    else if (arr.tipo === "toda") {
      const dL = q.L - arr.q0.L, pr = serie.coordinateToPrice(q.y), p0 = serie.coordinateToPrice(arr.q0.y), dp = pr - p0;
      const La = Math.max(0, Math.min(all.length - 1, arr.La + dL)), Lb = Math.max(0, Math.min(all.length - 1, arr.Lb + dL));
      dw.a = { t: all[La], p: arr.a0.p + dp }; dw.b = { t: all[Lb], p: arr.b0.p + dp };
    }
    pintar();
  });
  const soltar = (ev) => {
    if (ev && svg.hasPointerCapture && svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
    bloquear(false);
    if (arr && arr.tipo === "nuevo" && nuevo) {
      const fib = modo() === "f", q = ev ? punto(ev, fib) : null;
      const movio = q && Math.hypot(q.x - nuevo.x0, q.y - nuevo.y0) > 12;
      if (q && (nuevo.paso === 2 || movio)) {
        nuevo.b = aDato(q);
        if (t2i(nuevo.b.t) !== t2i(nuevo.a.t) || Math.abs(nuevo.b.p - nuevo.a.p) > 0) {
          dibs.push(fib ? { k: "f", a: nuevo.a, b: nuevo.b, x: true } : { k: "t", a: nuevo.a, b: nuevo.b, c: ctx.color() }); sel = dibs.length - 1; guardar(); armarBarra();
          nuevo = null; arr = null; ctx.terminar(fib ? fibTexto(dibs[sel]) : "Línea de tendencia agregada. Arrastrá las puntas para ajustarla o la línea para moverla."); pintar(); return;
        }
      }
      arr = null; ctx.mensaje && ctx.mensaje(fib ? "Ahora marcá el otro extremo (el máximo o el mínimo): los niveles te siguen hasta que lo toques." : "Ahora marcá el segundo punto: la línea te sigue hasta que lo toques."); pintar(); return;
    }
    if (arr) { arr = null; guardar(); pintar(); avisarSel(); }
  };
  svg.addEventListener("pointerup", soltar);
  svg.addEventListener("pointercancel", soltar);
  // tocar el gráfico fuera de una línea la deselecciona
  const fuera = () => { if (sel >= 0 && !arr) elegir(-1); };
  chart.subscribeClick(fuera);
  const tecla = (e) => {
    if (sel >= 0 && (e.key === "Delete" || e.key === "Backspace") && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) { e.preventDefault(); dibs.splice(sel, 1); sel = -1; guardar(); pintar(); }
    if (e.key === "Escape") { if (nuevo) { nuevo = null; arr = null; ctx.terminar(""); } elegir(-1); }
  };
  document.addEventListener("keydown", tecla);

  raf = requestAnimationFrame(bucle);
  return {
    recargar() { dibs = ctx.getDib(); if (sel >= dibs.length) sel = -1; firma = ""; },
    cancelar() { nuevo = null; arr = null; firma = ""; },
    refrescar() { firma = ""; },
    quitar() { vivo = false; cancelAnimationFrame(raf); document.removeEventListener("keydown", tecla); try { chart.unsubscribeClick(fuera); } catch (e) { /* gráfico ya borrado */ } svg.remove(); barra.remove(); },
  };
}
