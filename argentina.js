// Solapa Argentina: lo que más mira el inversor local, con gráficos interactivos.
// Datos en data/argentina.json y data/arg/*.json (los arma el GitHub Action "Argentina", scripts/argentina.py).
import { mapaCalor } from "./mapacalor.js?v=202612012056";
import { analizar, precioA, tirCartera, liquidacion, leyDe, registrarON, BOPREAL, letra } from "./bonos.js?v=202612012056";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 2) => (x == null || !isFinite(x) ? "—" : nfAR(Number(x), d, d));
const pc = (x, d = 2) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nfAR(Math.abs(x * 100), d, d) + "%");
const cls = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
const fd = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* opcional */ } } };
const pesos = (x, d = 2) => "$ " + nf(x, x >= 1e5 ? 0 : d);
const corto = (x) => (x == null ? "—" : x >= 1e9 ? nf(x / 1e9, 1) + " mil M" : x >= 1e6 ? nf(x / 1e6, 1) + " M" : nf(x, 0));

let A = null, cargando = null;
const SERIES = {};
const serie = (k) => SERIES[k] || (SERIES[k] = fetch(`data/arg/${k}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const cargar = () => cargando || (cargando = Promise.all([
  fetch("data/argentina.json?v=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/ons.json?v=" + new Date().toISOString().slice(0, 10), { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/rentafija.json?v=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
]).then(([j, o, rf]) => {
  if (j) {
    // BOPREAL: van con los bonos en dólares (precio inicial del archivo; después, en vivo)
    const pb = Object.fromEntries(((rf && rf.bopreal) || []).map((x) => [x.t, x]));
    j.bonos = (j.bonos || []).concat(BOPREAL.map((b) => ({ t: b.t, n: b.n, tipo: "BOPREAL", p: pb[b.t] ? pb[b.t].p : null, ch: pb[b.t] ? pb[b.t].ch : null, vol: pb[b.t] ? pb[b.t].vol : null })));
    j.letras = ((rf && rf.letras) || []).map((l) => ({ ...l }));
    j.rfAct = rf && rf.actualizado;
  }
  if (j) { j.ons = ((o && o.ons) || []).map((x) => { registrarON(x); return { ...x, n: emisorCorto(x.emisor) + (x.clase ? " · " + x.clase : ""), p: x.p ?? null, ch: x.ch ?? null, vol: x.vol ?? null }; }); A = j; }
  return A;
}).finally(() => { cargando = null; }));
// "PAMPA ENERGIA S.A" → "Pampa Energía"
function emisorCorto(e) {
  const C = { "YPF S.A.": "YPF", "PAMPA ENERGIA S.A": "Pampa Energía", "TELECOM ARGENTINA S. A.": "Telecom", "VISTA ENERGY ARGENTINA S.A.U.": "Vista", "TRANSPORTADORA DE GAS DEL SUR S.A.": "TGS", "EMPRESA DISTRIB. Y COMERCIALZADORA NORTE S.A. (EDENOR S.A.)": "Edenor", "BANCO DE GALICIA Y BUENOS AIRES S.A.": "Banco Galicia", "PAN AMERICAN ENERGY, S.L. SUCURSAL ARGENTINA": "Pan American", "IRSA INVERSIONES Y REPRESENTACIONES S.A.": "IRSA" };
  if (C[e]) return C[e];
  return String(e || "").replace(/\s*(S\.?\s?A\.?\s?U?\.?|S\.R\.L\.|SOCIEDAD AN[OÓ]NIMA|S\.A\.I\.C\.)\s*$/i, "").replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).slice(0, 34);
}

// ---------- gráfico de líneas interactivo (SVG) ----------
// series: [{ n, c, d: [[fecha, valor]] }]; muestra el valor bajo el dedo o el mouse
const RANGOS = [["1M", 31], ["3M", 92], ["6M", 183], ["1A", 366], ["2A", 731]];
function grafico(box, series, o = {}) {
  const fmt = o.fmt || ((v) => nf(v)), H = o.alto || 220, P = { l: 4, r: 64, t: 10, b: 22 };
  let W = 640;
  let rango = o.rango || "1A";
  const pintar = () => {
    W = Math.max(280, Math.round(box.clientWidth || 640)); // se dibuja al ancho real: los textos no se deforman
    const dias = (RANGOS.find((r) => r[0] === rango) || RANGOS[3])[1];
    const desde = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
    const S = series.map((s) => ({ ...s, d: (s.d || []).filter((p) => p[0] >= desde && p[1] != null) })).filter((s) => s.d.length > 1);
    if (!S.length) { box.innerHTML = `<p class="sub">Todavía no hay datos para este gráfico.</p>`; return; }
    const fechas = [...new Set(S.flatMap((s) => s.d.map((p) => p[0])))].sort(), n = fechas.length, idx = new Map(fechas.map((f, i) => [f, i]));
    let mn = Infinity, mx = -Infinity; S.forEach((s) => s.d.forEach((p) => { if (p[1] < mn) mn = p[1]; if (p[1] > mx) mx = p[1]; }));
    if (o.cero) mn = Math.min(0, mn);
    const pad = (mx - mn) * 0.08 || 1; mn -= pad; mx += pad;
    const X = (i) => P.l + (i / Math.max(1, n - 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - (v - mn) / (mx - mn)) * (H - P.t - P.b);
    const ticks = [0, 0.5, 1].map((k) => mn + (mx - mn) * k);
    const meses = fechas.filter((f, i) => i === 0 || f.slice(5, 7) !== fechas[i - 1].slice(5, 7)).filter((_, i, a) => a.length <= 6 || i % Math.ceil(a.length / 6) === 0);
    const path = (s) => s.d.map((p, i) => `${i ? "L" : "M"}${X(idx.get(p[0])).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
    const area = (s) => `${path(s)}L${X(idx.get(s.d[s.d.length - 1][0])).toFixed(1)} ${H - P.b}L${X(idx.get(s.d[0][0])).toFixed(1)} ${H - P.b}Z`;
    box.innerHTML = `<div class="ag-ch">
      ${o.rangos === false ? "" : `<div class="seg-p ag-rg" role="group" aria-label="Período">${RANGOS.map(([k]) => `<button type="button" data-rg="${k}" aria-pressed="${k === rango}">${k}</button>`).join("")}</div>`}
      ${S.length > 1 ? `<div class="ag-ley">${S.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join("")}</div>` : ""}
      <div class="ag-svg"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.titulo || "Gráfico")}">
        ${ticks.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="ag-grid"/><text x="${W - P.r + 6}" y="${Y(v) + 4}" class="ag-tx">${esc(fmt(v))}</text>`).join("")}
        ${meses.map((f) => `<text x="${X(idx.get(f))}" y="${H - 6}" class="ag-tx">${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][+f.slice(5, 7) - 1]}${f.slice(5, 7) === "01" ? " " + f.slice(2, 4) : ""}</text>`).join("")}
        ${S.length === 1 && o.area !== false ? `<path d="${area(S[0])}" fill="${S[0].c}" opacity=".12"/>` : ""}
        ${S.map((s) => `<path d="${path(s)}" fill="none" stroke="${s.c}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join("")}
        <line class="ag-cx" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/>
        ${S.map((s, k) => `<circle class="ag-pt" data-k="${k}" r="4" fill="${s.c}" visibility="hidden"/>`).join("")}
      </svg><div class="ag-tip" hidden></div></div></div>`;
    box.querySelectorAll("[data-rg]").forEach((b) => (b.onclick = () => { rango = b.dataset.rg; pintar(); }));
    const svg = box.querySelector("svg"), tip = box.querySelector(".ag-tip"), cx = box.querySelector(".ag-cx"), pts = box.querySelectorAll(".ag-pt");
    const mapas = S.map((s) => new Map(s.d));
    const mover = (ev) => {
      const r = svg.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((x - P.l) / (W - P.l - P.r)) * (n - 1)))), f = fechas[i];
      cx.setAttribute("x1", X(i)); cx.setAttribute("x2", X(i)); cx.setAttribute("visibility", "visible");
      const filas = S.map((s, k) => { const v = mapas[k].get(f); const p = pts[k]; if (v == null) { p.setAttribute("visibility", "hidden"); return ""; } p.setAttribute("cx", X(i)); p.setAttribute("cy", Y(v)); p.setAttribute("visibility", "visible"); return `<span><i style="background:${s.c}"></i>${S.length > 1 ? esc(s.n) + " " : ""}<b>${esc(fmt(v))}</b></span>`; }).join("");
      const ini = S[0].d.find((p) => p[1] != null), v0 = mapas[0].get(f);
      tip.innerHTML = `<small>${fd(f)}</small>${filas}${S.length === 1 && ini && v0 != null && o.var !== false ? `<span class="${cls((v0 / ini[1] - 1) * (o.invertir ? -1 : 1))}">${pc(v0 / ini[1] - 1, 1)} en el período</span>` : ""}`;
      tip.hidden = false; const tx = (X(i) / W) * r.width; tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, tx + 10)) + "px";
    };
    const salir = () => { tip.hidden = true; cx.setAttribute("visibility", "hidden"); pts.forEach((p) => p.setAttribute("visibility", "hidden")); };
    svg.addEventListener("pointermove", mover); svg.addEventListener("pointerdown", mover); svg.addEventListener("pointerleave", salir);
  };
  pintar();
  // si cambia el ancho (girar el celular, achicar la ventana), se vuelve a dibujar
  if (window.ResizeObserver && !box._ro) { let w0 = box.clientWidth; box._ro = new ResizeObserver(() => { if (Math.abs(box.clientWidth - w0) > 30 && box.isConnected) { w0 = box.clientWidth; pintar(); } }); box._ro.observe(box); }
}

// ---------- partes de la solapa ----------
function dolar(casa) { return (A.dolares || []).find((d) => d.casa === casa); }
function tiras() {
  const m = A.merval || {}, r = A.riesgo || {}, of = dolar("oficial"), bl = dolar("blue"), mep = dolar("bolsa"), ccl = dolar("contadoconliqui");
  const T = [
    m.v && [A.mervalFuente === "panel" ? "Panel líder (índice)" : "Merval", nf(m.v, 0), pc(m.ch), cls(m.ch), "merval"],
    m.usd && ["Merval en dólares", "US$ " + nf(m.usd, 0), "al CCL", "", "merval"],
    r.v && ["Riesgo país", nf(r.v, 0) + " pb", r.ch == null ? "" : (r.ch > 0 ? "+" : r.ch < 0 ? "−" : "") + nf(Math.abs(r.ch), 0) + " pb", cls(-r.ch), "riesgo"],
    of && ["Dólar oficial", pesos(of.v, 0), "", "", "dolares"],
    bl && ["Dólar blue", pesos(bl.v, 0), of ? `brecha ${pc(bl.v / of.v - 1, 0)}` : "", "", "dolares"],
    mep && ["Dólar MEP", pesos(mep.v, 0), of ? `brecha ${pc(mep.v / of.v - 1, 0)}` : "", "", "dolares"],
    ccl && ["Dólar CCL", pesos(ccl.v, 0), of ? `brecha ${pc(ccl.v / of.v - 1, 0)}` : "", "", "dolares"],
  ].filter(Boolean);
  return `<div class="mk-row">${T.map(([n, v, s, c, ir]) => `<button type="button" class="mk" data-ag="${ir}"><span class="mk-n">${n}</span><b class="mk-v">${v}</b><span class="mk-c ${c}">${s}</span></button>`).join("")}</div>`;
}

function dolares() {
  const D = A.dolares || [], of = dolar("oficial");
  return `<section class="card" id="ag-dolares"><div class="card-h"><h2>Dólares</h2><span class="sub">compra y venta, ${D[0] && D[0].f ? "actualizado " + D[0].f.slice(11, 16) + " h" : "último dato"}</span></div>
    <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Dólar</th><th class="n">Compra</th><th class="n">Venta</th><th class="n">Brecha</th></tr></thead><tbody>
    ${D.map((d) => `<tr><td>${esc(d.n)}</td><td class="n">${d.c ? pesos(d.c, 0) : "—"}</td><td class="n"><b>${pesos(d.v, 0)}</b></td><td class="n">${of && d.casa !== "oficial" ? pc(d.v / of.v - 1, 1) : "—"}</td></tr>`).join("")}</tbody></table></div>
    <h3 class="ag-h3">Cómo vino cada dólar</h3><div id="agGDol"></div></section>`;
}

// colores sólidos con contraste suficiente para el texto blanco (WCAG AA) en todo el rango
const colPanel = (ch) => { if (ch == null) return "#4b5568"; const k = Math.min(1, Math.abs(ch) / 0.05);
  return ch >= 0 ? `rgb(${Math.round(42 - 34 * k)},${Math.round(92 + 23 * k)},${Math.round(78 - 6 * k)})` : `rgb(${Math.round(120 + 60 * k)},${Math.round(46 - 16 * k)},${Math.round(62 - 12 * k)})`; };
function panel() {
  const P = (A.panel || []).slice(), modo = LS.get("ag.panel") || "mapa";
  if (!P.length) return "";
  const col = colPanel;
  const sube = P.filter((x) => x.ch > 0).length, baja = P.filter((x) => x.ch < 0).length;
  return `<section class="card" id="ag-panel"><div class="card-h"><h2>Acciones del panel líder</h2><span class="sub">${sube} suben · ${baja} bajan · en pesos</span></div>
    <div class="seg-p" role="group" aria-label="Vista"><button type="button" data-pv="mapa" aria-pressed="${modo === "mapa"}">Mapa de calor</button><button type="button" data-pv="tabla" aria-pressed="${modo === "tabla"}">Tabla</button></div>
    ${modo === "mapa" ? `<div class="ag-hm-box" id="agHm"></div><p class="note">El tamaño de cada cuadro es el volumen operado hoy y el color, la variación del día. Acercá con + o pellizcando y arrastrá para moverte; ⤢ lo abre en pantalla completa.</p>`
      : `<div class="tbl-wrap"><table class="mtab ag-tab"><thead><tr><th>Acción</th><th class="n">Precio</th>${[["ch", "Hoy"], ["m", "Mes"], ["a", "Año"], ["vol", "Volumen"]].map(([k, l]) => `<th class="n"><button type="button" class="ag-ord" data-ord="${k}">${l}</button></th>`).join("")}</tr></thead><tbody>
        ${P.sort((a, b) => ((b[ORD] ?? -1e18) - (a[ORD] ?? -1e18))).map((x) => `<tr><td><button type="button" class="tkl" data-acc="${esc(x.t)}">${esc(x.t)}</button><small class="sub"> ${esc(x.n)}</small></td><td class="n">${pesos(x.p)}</td><td class="n ${cls(x.ch)}">${pc(x.ch, 1)}</td><td class="n ${cls(x.m)}">${pc(x.m, 1)}</td><td class="n ${cls(x.a)}">${pc(x.a, 0)}</td><td class="n">${corto(x.vol)}</td></tr>`).join("")}</tbody></table></div>`}
    <p class="note">Tocá una acción para ver su gráfico. Las que cotizan en Wall Street (ADR) también se pueden abrir en dólares en Gráficos.</p></section>`;
}
let ORD = "ch";

// ---------- renta fija en dólares (bonos.js): TIR, paridad, duration, curva y "armá tu renta" ----------
const pc1 = (x) => (x == null || !isFinite(x) ? "—" : nf(x * 100, 1) + "%");
const usd = (x, d = 0) => (x == null || !isFinite(x) ? "—" : "US$ " + nf(x, d));
let ORDB = LS.get("ag.ordb") || "tir";
function analisisBonos() { const liq = liquidacion(); return (A.bonos || []).filter((b) => b.p > 0).map((b) => ({ b, a: analizar(b.t, b.p, liq) })).filter((x) => x.a); }
function bonos() {
  const T = analisisBonos(); if (!T.length) return "";
  const tipo = LS.get("ag.bonos") || "Todos", L = T.filter((x) => tipo === "Todos" || x.b.tipo === tipo);
  const k = { tir: (x) => -x.a.tir, dur: (x) => x.a.mod, par: (x) => x.a.paridad, venc: (x) => x.a.venc }[ORDB] || ((x) => -x.a.tir);
  L.sort((p, q) => (k(p) < k(q) ? -1 : k(p) > k(q) ? 1 : 0));
  const th = (c, l, t) => `<th class="n"><button type="button" class="ag-ord${ORDB === c ? " on" : ""}" data-ordb="${c}" title="${t}">${l}</button></th>`;
  return `<section class="card" id="ag-bonos"><div class="card-h"><div><h2>Renta fija en dólares</h2><span class="sub">Globales y Bonares · en vivo · cada 100 nominales</span></div><span class="chip live">Liquidación ${fd(T[0].a.liq).slice(0, 5)}</span></div>
    <div class="seg-p" role="group" aria-label="Tipo de bono">${["Todos", "Globales", "Bonares", "BOPREAL"].map((t) => `<button type="button" data-bt="${t}" aria-pressed="${t === tipo}">${t}</button>`).join("")}</div>
    <div class="tbl-wrap"><table class="mtab rf"><thead><tr><th>Bono</th><th class="n">Precio</th>${th("tir", "TIR", "Ordenar por TIR")}${th("par", "Paridad", "Ordenar por paridad")}${th("dur", "Duration", "Ordenar por duration")}<th class="n">Próximo pago</th><th class="n">Hoy</th></tr></thead><tbody>
    ${L.map(({ b, a }) => `<tr><td><button type="button" class="tkl" data-bono="${esc(b.t)}">${esc(b.t)}</button><small class="sub"> ${esc(b.n)}</small></td><td class="n">US$ ${nf(b.p)}</td><td class="n"><b>${pc1(a.tir)}</b></td><td class="n">${pc1(a.paridad)}</td><td class="n">${nf(a.mod, 2)}</td><td class="n"><small>${fd(a.prox.f).slice(0, 5)}/${a.prox.f.slice(2, 4)} · US$ ${nf(a.prox.int + a.prox.am, 2)}</small></td><td class="n ${cls(b.ch)}">${pc(b.ch, 2)}</td></tr>`).join("")}</tbody></table></div>
    <details class="fold rf-ayuda"><summary><span>¿Qué es cada dato?</span></summary><ul>
      <li><b>TIR:</b> cuánto ganás por año, en dólares, si comprás hoy a este precio y lo tenés hasta el final cobrando todo lo que paga.</li>
      <li><b>Paridad:</b> el precio contra lo que el bono "vale" según lo que debe (valor técnico). 70 % = pagás 70 centavos por cada dólar que te deben.</li>
      <li><b>Duration:</b> cuánto se mueve el precio si cambia la tasa. Duration 4 = si la TIR baja 1 punto, el bono sube cerca de 4 %.</li>
      <li><b>Interés corrido:</b> el interés que el bono acumuló desde el último pago; ya está incluido en el precio.</li>
      <li><b>Globales</b> (GD): ley de Nueva York. <b>Bonares</b> (AL, AE): ley argentina. Pagan los mismos montos, pero los Globales suelen rendir menos por su mayor protección legal.</li>
      <li><b>BOPREAL</b>: bonos en dólares del Banco Central. La Serie 1 paga 5 % y devuelve el capital en abril y octubre de 2027; la Serie 4, 3 % y todo en octubre de 2028. Pagan en abril y octubre: sirven para completar la renta de los meses en que no pagan los Globales ni los Bonares. La Serie 1 rinde muy poco porque cotiza cerca de lo que queda por cobrar: el mercado paga sus opciones de rescate anticipado en pesos.</li></ul></details>
    <p class="note">Tocá un bono para ver su flujo de fondos, la sensibilidad a la tasa y su precio en el tiempo. Precios de BYMA en dólares (especie D), con unos minutos de demora. No es una recomendación de compra.</p></section>`;
}
// ---------- obligaciones negociables en dólares ----------
let ORDO = LS.get("ag.ordo") || "tir", FILTRO_ON = "", VER_ON = false;
function analisisONs() { const liq = liquidacion(); return (A.ons || []).filter((o) => o.p > 0).map((b) => ({ b, a: b.ok ? analizar(b.t, b.p, liq) : null })); }
function onsHTML() {
  if (!(A.ons || []).length) return "";
  return `<section class="card" id="ag-ons"><div class="card-h"><div><h2>Obligaciones negociables</h2><span class="sub">bonos de empresas en dólares · en vivo · cada 100 nominales</span></div></div>
    <div class="rf-bus"><input type="search" id="agOnQ" placeholder="Buscar empresa (YPF, Pampa, Vista…)" value="${esc(FILTRO_ON)}" aria-label="Buscar obligación negociable por empresa"></div>
    <div id="agOnT"></div>
    <p class="note">Datos de emisión de la ficha técnica de BYMA. Cuando la ficha no dice cada cuánto paga, se suponen pagos semestrales (marcados con *). Las que amortizan en cuotas sin fechas en la ficha se muestran sin TIR. No es una recomendación de compra.</p></section>`;
}
function onsTabla() {
  const box = $("agOnT"); if (!box) return;
  const q = FILTRO_ON.trim().toLowerCase();
  let L = analisisONs().filter(({ b }) => !q || (b.emisor + " " + b.n + " " + b.t).toLowerCase().includes(q));
  const k = { tir: (x) => (x.a ? -x.a.tir : 9), venc: (x) => x.b.venc, vol: (x) => -(x.b.vol || 0), dur: (x) => (x.a ? x.a.mod : 99) }[ORDO];
  L.sort((p, q2) => (k(p) < k(q2) ? -1 : k(p) > k(q2) ? 1 : 0));
  const tot = L.length; if (!VER_ON && !q) L = L.slice(0, 15);
  const th = (c, l) => `<th class="n"><button type="button" class="ag-ord${ORDO === c ? " on" : ""}" data-ordo="${c}">${l}</button></th>`;
  const meses = (a) => [...new Set(a.fut.slice(0, 4).map((x) => +x.f.slice(5, 7)))].sort((x, y) => x - y).map((m) => MES[m - 1]).join("/");
  box.innerHTML = tot ? `<div class="tbl-wrap"><table class="mtab rf"><thead><tr><th>ON</th><th class="n">Precio</th>${th("tir", "TIR")}<th class="n">Cupón</th>${th("venc", "Vence")}${th("dur", "Duration")}<th class="n">Paga en</th>${th("vol", "Hoy")}</tr></thead><tbody>
    ${L.map(({ b, a }) => `<tr><td><button type="button" class="tkl" data-on="${esc(b.t)}">${esc(b.t)}</button><small class="sub"> ${esc(b.n)}</small></td><td class="n">US$ ${nf(b.p)}</td><td class="n"><b>${a ? pc1(a.tir) : "—"}</b></td><td class="n">${b.tasa != null ? nf(b.tasa * 100, 2) + "%" : esc((b.interes_txt || "").slice(0, 18))}</td><td class="n">${fd(b.venc)}</td><td class="n">${a ? nf(a.mod, 2) : "—"}</td><td class="n"><small>${a ? meses(a) + (b.frec_est ? "*" : "") : "—"}</small></td><td class="n ${cls(b.ch)}">${pc(b.ch, 2)}</td></tr>`).join("")}</tbody></table></div>
    ${tot > 15 && !q ? `<button type="button" class="btn link" id="agOnMas">${VER_ON ? "Ver menos" : `Ver las ${tot}`}</button>` : ""}` : `<p class="sub">${q ? "Ninguna ON de esa empresa entre las más operadas." : "Cargando precios de las ON…"}</p>`;
  box.querySelectorAll("[data-on]").forEach((b) => (b.onclick = () => detalle(b.dataset.on, true)));
  box.querySelectorAll("[data-ordo]").forEach((b) => (b.onclick = () => { ORDO = b.dataset.ordo; LS.set("ag.ordo", ORDO); onsTabla(); }));
  const mas = $("agOnMas"); if (mas) mas.onclick = () => { VER_ON = !VER_ON; onsTabla(); };
}
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function curvaHTML() { return analisisBonos().length ? `<section class="card" id="ag-curva"><div class="card-h"><div><h2>Curva de rendimientos</h2><span class="sub">qué rinde cada bono según su plazo</span></div></div><div id="agCurva"></div><div id="agBrecha"></div></section>` : ""; }
function curva() {
  const box = $("agCurva"); if (!box) return;
  const T = analisisBonos(), W = Math.max(300, box.clientWidth || 600), H = W < 500 ? 250 : 290, m = { l: 46, r: 16, t: 16, b: 36 };
  const O = analisisONs().filter((x) => x.a && x.a.tir > 0 && x.a.tir < 0.25), xs = T.map((x) => x.a.mod).concat(O.map((x) => x.a.mod)), ys = T.map((x) => x.a.tir * 100).concat(O.map((x) => x.a.tir * 100)), x0 = 0, x1 = Math.ceil(Math.max(...xs) + 0.5), y0 = Math.floor(Math.min(...ys) - 1), y1 = Math.ceil(Math.max(...ys) + 1);
  const X = (v) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r), Y = (v) => m.t + ((y1 - v) / (y1 - y0)) * (H - m.t - m.b);
  let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Curva de rendimientos de los bonos en dólares">`;
  for (let v = y0; v <= y1; v += Math.max(1, Math.round((y1 - y0) / 5))) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width=".7"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${v}%</text>`;
  for (let v = 0; v <= x1; v++) g += `<text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="var(--mut)">${v}</text>`;
  g += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" font-size="11" fill="var(--mut)">duration (años)</text>`;
  [["Globales", "var(--accent)"], ["Bonares", "#f5b942"], ["BOPREAL", "#c084fc"]].forEach(([tp, col]) => {
    const P = T.filter((x) => x.b.tipo === tp).sort((p, q) => p.a.mod - q.a.mod); if (!P.length) return;
    g += `<polyline points="${P.map((x) => X(x.a.mod).toFixed(1) + "," + Y(x.a.tir * 100).toFixed(1)).join(" ")}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="${tp === "Bonares" ? "5 4" : ""}"/>`;
    P.forEach((x) => { g += `<circle cx="${X(x.a.mod)}" cy="${Y(x.a.tir * 100)}" r="5" fill="${col}" stroke="var(--surface)" stroke-width="1.5" style="cursor:pointer" data-bono="${esc(x.b.t)}"><title>${esc(x.b.t)}: TIR ${pc1(x.a.tir)} · duration ${nf(x.a.mod, 2)}</title></circle><text x="${X(x.a.mod) + 7}" y="${Y(x.a.tir * 100) - 6}" font-size="11" font-weight="700" fill="var(--ink)">${esc(x.b.t.replace(/D$/, ""))}</text>`; });
  });
  // obligaciones negociables: puntos chicos, sin línea (las que entran en la escala)
  analisisONs().filter((x) => x.a && x.a.mod <= x1 && x.a.tir * 100 >= y0 && x.a.tir * 100 <= y1).forEach((x) => { g += `<circle cx="${X(x.a.mod)}" cy="${Y(x.a.tir * 100)}" r="3.5" fill="var(--mut)" fill-opacity=".7" style="cursor:pointer" data-bono="${esc(x.b.t)}"><title>${esc(x.b.t)} ${esc(x.b.n)}: TIR ${pc1(x.a.tir)} · duration ${nf(x.a.mod, 2)}</title></circle>`; });
  box.innerHTML = g + `</svg><div class="legend"><span><i style="background:var(--accent)"></i>Globales (ley Nueva York)</span><span><i style="background:#f5b942"></i>Bonares (ley argentina)</span><span><i style="background:#c084fc"></i>BOPREAL</span><span><i style="background:var(--mut)"></i>Obligaciones negociables</span></div>`;
  box.querySelectorAll("[data-bono]").forEach((c) => (c.onclick = () => detalle(c.dataset.bono, true)));
  const par = {}; T.forEach((x) => { const s = x.a.serie; (par[s] = par[s] || {})[x.b.tipo] = x; });
  const fil = Object.values(par).filter((p) => p.Globales && p.Bonares).map((p) => `<span><b>${esc(p.Bonares.b.t.replace(/D$/, ""))}</b> rinde <b class="${p.Bonares.a.tir >= p.Globales.a.tir ? "pos" : "neg"}">${nf((p.Bonares.a.tir - p.Globales.a.tir) * 100, 2)} pts</b> más que el ${esc(p.Globales.b.t.replace(/D$/, ""))}</span>`);
  if ($("agBrecha")) $("agBrecha").innerHTML = fil.length ? `<p class="sub rf-br">Diferencia por ley (mismos pagos, distinta protección legal): ${fil.join(" · ")}</p>` : "";
}
function instrumentos() {
  const liq = liquidacion(), L = [];
  (A.bonos || []).filter((b) => b.p > 0).forEach((b) => { const a = analizar(b.t, b.p, liq); if (a) L.push({ t: b.t, n: b.n, p: b.p, a, g: b.tipo === "BOPREAL" ? "BOPREAL (Banco Central)" : "Bonos del Estado" }); });
  (A.ons || []).filter((b) => b.ok && b.p > 0).forEach((b) => { const a = analizar(b.t, b.p, liq); if (a) L.push({ t: b.t, n: b.n, p: b.p, a, g: "Obligaciones negociables" }); });
  return L;
}
function rentaFilas() { let R = []; try { R = JSON.parse(LS.get("ag.renta2") || "null"); } catch (e) { R = null; }
  if (!Array.isArray(R)) { let v = {}; try { v = JSON.parse(LS.get("ag.renta") || "{}") || {}; } catch (e) { v = {}; } R = Object.entries(v).map(([t, m]) => [t, String(m)]); }
  return R.length ? R : [["", ""]]; }
function rentaHTML() {
  if (!instrumentos().length) return "";
  return `<section class="card" id="ag-renta"><div class="card-h"><div><h2>Armá tu renta en dólares</h2><span class="sub">combiná bonos y obligaciones negociables y mirá qué cobrás cada mes</span></div></div>
    <div id="agRentaF" class="rf-filas"></div><div class="row-btns"><button type="button" class="btn ghost sm" id="agRentaMas">+ Agregar otro</button><button type="button" class="btn link" id="agRentaMes">Sugerir una renta para todos los meses</button></div>
    <div id="agRentaR"><p class="sub">Elegí un bono u ON y escribí cuántos dólares pondrías.</p></div></section>`;
}
function rentaArmar(filas) {
  const box = $("agRentaF"); if (!box) return;
  const I = instrumentos(), opt = (sel) => `<option value="">Elegí…</option>${["Bonos del Estado", "BOPREAL (Banco Central)", "Obligaciones negociables"].map((g) => `<optgroup label="${g}">${I.filter((x) => x.g === g).map((x) => `<option value="${esc(x.t)}"${x.t === sel ? " selected" : ""}>${esc(x.t)} · ${esc(x.n)} · TIR ${pc1(x.a.tir)}</option>`).join("")}</optgroup>`).join("")}`;
  box.innerHTML = filas.map(([t, m], k) => `<div class="rf-fila"><select data-rt="${k}" aria-label="Bono u obligación negociable ${k + 1}">${opt(t)}</select><input inputmode="decimal" data-rm="${k}" placeholder="US$" value="${esc(m || "")}" aria-label="Monto en dólares ${k + 1}"><button type="button" class="btn ghost sm" data-rq="${k}" aria-label="Quitar fila ${k + 1}">×</button></div>`).join("");
  const leer = () => [...box.querySelectorAll(".rf-fila")].map((f) => [f.querySelector("select").value, f.querySelector("input").value]);
  box.querySelectorAll("select,input").forEach((e) => e.addEventListener(e.tagName === "SELECT" ? "change" : "input", () => { LS.set("ag.renta2", JSON.stringify(leer())); renta(); }));
  box.querySelectorAll("[data-rq]").forEach((b) => (b.onclick = () => { const f = leer(); f.splice(+b.dataset.rq, 1); LS.set("ag.renta2", JSON.stringify(f)); rentaArmar(f.length ? f : [["", ""]]); renta(); }));
  const mas = $("agRentaMas"); if (mas) mas.onclick = () => { const f = leer(); f.push(["", ""]); rentaArmar(f); };
  const sug = $("agRentaMes"); if (sug) sug.onclick = () => { const f = sugerirMensual(); LS.set("ag.renta2", JSON.stringify(f)); rentaArmar(f); renta(); };
}
// sugerencia: un instrumento de cada mes de pago (el de mejor TIR razonable), US$ 1.000 en cada uno
function sugerirMensual() {
  const I = instrumentos().filter((x) => x.a.tir > 0.04 && x.a.tir < 0.2 && x.a.mod < 6), porMes = {};
  I.sort((p, q) => q.a.tir - p.a.tir).forEach((x) => { const ms = [...new Set(x.a.fut.slice(0, 2).map((y) => +y.f.slice(5, 7)))]; ms.forEach((m) => { if (!porMes[m]) porMes[m] = x; }); });
  const elegidos = [...new Set(Object.values(porMes))].slice(0, 8);
  return elegidos.length ? elegidos.map((x) => [x.t, "1000"]) : [["", ""]];
}
function renta() {
  const box = $("agRentaR"); if (!box) return;
  const I = Object.fromEntries(instrumentos().map((x) => [x.t, x])), F = rentaFilas();
  const pos = F.map(([t, m]) => ({ x: I[t], monto: parseFloat(String(m || "").replace(/\./g, "").replace(",", ".")) })).filter((p) => p.x && p.monto > 0).map((p) => ({ t: p.x.t, a: p.x.a, monto: p.monto, vn: (p.monto / p.x.p) * 100 }));
  if (!pos.length) { box.innerHTML = `<p class="sub">Elegí un bono u ON y escribí cuántos dólares pondrías.</p>`; return; }
  const inv = pos.reduce((s2, p) => s2 + p.monto, 0), tir = tirCartera(pos), mes = {};
  pos.forEach((p) => p.a.fut.forEach((x) => { const k = x.f.slice(0, 7); mes[k] = mes[k] || { int: 0, am: 0, f: x.f }; mes[k].int += (x.int * p.vn) / 100; mes[k].am += (x.am * p.vn) / 100; }));
  // los próximos 24 meses, incluidos los que no pagan nada (así se ven los huecos)
  const hoy = new Date(), M = [];
  for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + i, 1)), k = d.toISOString().slice(0, 7); M.push([k, mes[k] || { int: 0, am: 0, f: k + "-01" }]); }
  const total = Object.values(mes).reduce((s2, v) => s2 + v.int + v.am, 0), int12 = M.slice(0, 12).reduce((s2, [, v]) => s2 + v.int, 0), cob12 = M.slice(0, 12).filter(([, v]) => v.int + v.am > 0).length;
  const mx = Math.max(...M.map(([, v]) => v.int + v.am), 1);
  box.innerHTML = `<div class="rf-tiles"><div><span>Invertís</span><b>${usd(inv)}</b></div><div><span>TIR de tu cartera</span><b>${pc1(tir)}</b></div><div><span>Intereses próximos 12 meses</span><b class="pos">${usd(int12)}</b></div><div><span>Renta mensual promedio</span><b>${usd(int12 / 12)}</b></div><div><span>Meses con cobro (de 12)</span><b>${cob12}</b></div><div><span>Cobrás en total</span><b>${usd(total)}</b></div></div>
    <h3 class="ag-h3">Tus cobros mes a mes</h3>
    <div class="rf-cal" role="img" aria-label="Calendario de cobros de los próximos 24 meses">${M.map(([k, v]) => `<div class="rf-m${v.int + v.am ? "" : " rf-vacio"}" title="${MES[+k.slice(5) - 1]} ${k.slice(0, 4)}: interés ${usd(v.int, 2)} + capital ${usd(v.am, 2)}"><span class="rf-v">${v.int + v.am ? usd(v.int + v.am) : "—"}</span><i class="rf-b"><i class="rf-bi" style="height:${((v.int / mx) * 100).toFixed(1)}%"></i><i class="rf-ba" style="height:${((v.am / mx) * 100).toFixed(1)}%"></i></i><small>${MES[+k.slice(5) - 1]} ${k.slice(2, 4)}</small></div>`).join("")}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Interés</span><span><i style="background:var(--pos)"></i>Devolución de capital</span></div>
    <p class="note">Nominales que comprarías: ${pos.map((p) => `${esc(p.t)} ${nf(p.vn, 0)}`).join(" · ")}. ${cob12 < 12 ? "Para cobrar todos los meses, sumá instrumentos que paguen en los meses vacíos (o tocá «Sugerir una renta para todos los meses»). " : ""}Cálculo con el precio de ahora, sin comisiones; los meses de pago marcados con * en la tabla de ON son estimados.</p>`;
}
// ---------- renta fija en pesos: LECAP y BONCAP (tasa fija, pagan todo al vencimiento) ----------
function letrasAnalisis() { const liq = liquidacion(); return (A.letras || []).filter((l) => !(l.tem < 0.005)).map((l) => letra(l, l.p, liq)).filter((x) => x && x.tem > 0.003 && x.tem < 0.15).sort((a, b) => a.dias - b.dias); }
function letrasHTML() {
  const L = letrasAnalisis(); if (!L.length) return "";
  const pf = (A.plazoFijo || [])[0], inf = (A.inflacion || []).slice(-1)[0], mej = L.reduce((m, x) => (x.tem > m.tem ? x : m), L[0]);
  const pfm = pf ? pf.tna / 100 / 12 : null, infm = inf ? inf[1] / 100 : null;
  const comp = `<div class="rf-tiles"><div><span>Mejor LECAP / BONCAP (${esc(mej.t)})</span><b class="pos">${pc1(mej.tem)} por mes</b></div>${pfm != null ? `<div><span>Plazo fijo (mejor banco)</span><b>${pc1(pfm)} por mes</b></div>` : ""}${infm != null ? `<div><span>Última inflación (${fd(inf[0]).slice(3)})</span><b>${pc1(infm)} por mes</b></div>` : ""}</div>
    ${pfm != null && infm != null ? `<p class="sub">${mej.tem > infm ? `La mejor letra <b class="pos">le gana a la última inflación</b> por ${nf((mej.tem - infm) * 100, 2)} puntos por mes` : `La mejor letra <b class="neg">rinde menos que la última inflación</b>`} y ${mej.tem > pfm ? `<b class="pos">rinde más que el plazo fijo</b>` : `<b class="neg">rinde menos que el plazo fijo</b>`}. Si la inflación de los próximos meses baja, una tasa fija de hoy queda mejor; si sube, queda peor.</p>` : ""}`;
  return `<section class="card" id="ag-pesos"><div class="card-h"><div><h2>Renta fija en pesos</h2><span class="sub">LECAP y BONCAP: tasa fija, cobrás todo al vencimiento · en vivo</span></div></div>
    ${comp}
    <div class="tbl-wrap" tabindex="0" role="region" aria-label="Tabla de LECAP y BONCAP"><table class="mtab rf"><thead><tr><th>Letra</th><th class="n">Vence</th><th class="n">Días</th><th class="n">Precio</th><th class="n">Pago final</th><th class="n">TEM</th><th class="n">TNA</th><th class="n">TEA</th></tr></thead><tbody>
    ${L.map((x) => `<tr><td><b>${esc(x.t)}</b><small class="sub"> ${x.t[0] === "S" ? "LECAP" : "BONCAP"}</small></td><td class="n">${fd(x.venc)}</td><td class="n">${x.dias}</td><td class="n">$ ${nf(x.precio, 2)}</td><td class="n">$ ${nf(x.vf, 2)}</td><td class="n"><b>${pc1(x.tem)}</b></td><td class="n">${pc1(x.tna)}</td><td class="n">${pc1(x.tea)}</td></tr>`).join("")}</tbody></table></div>
    <div class="rf-calc"><label>Si invertís $ <input inputmode="decimal" id="agLetM" value="${esc(LS.get("ag.letm") || "1.000.000")}" aria-label="Monto en pesos a invertir"></label><label>en <select id="agLetT" aria-label="Letra">${L.map((x) => `<option value="${esc(x.t)}"${x.t === (LS.get("ag.lett") || mej.t) ? " selected" : ""}>${esc(x.t)} (vence ${fd(x.venc)})</option>`).join("")}</select></label><div id="agLetR"></div></div>
    <details class="fold rf-ayuda"><summary><span>¿Qué es cada dato?</span></summary><ul>
      <li><b>LECAP</b> (empiezan con S) y <b>BONCAP</b> (con T): letras y bonos del Tesoro en pesos a tasa fija. No pagan nada en el medio: al vencimiento cobrás el "pago final" cada 100 nominales.</li>
      <li><b>TEM</b>: lo que ganás por mes, ya capitalizado. Es la tasa para comparar con la inflación mensual y con el plazo fijo.</li>
      <li><b>TNA</b>: la tasa anual "de cartel", como la del plazo fijo. <b>TEA</b>: lo que ganás en un año reinvirtiendo.</li></ul></details>
    <p class="note">Pago final calculado con la tasa que publica ArgentinaDatos; las tasas se recalculan con el precio de BYMA de cada minuto (data912). Liquidación contado. No es una recomendación.</p></section>`;
}
function letrasCalc() {
  const box = $("agLetR"); if (!box) return;
  const m = parseFloat(String($("agLetM").value || "").replace(/\./g, "").replace(",", ".")), x = letrasAnalisis().find((y) => y.t === $("agLetT").value);
  LS.set("ag.letm", $("agLetM").value); if (x) LS.set("ag.lett", x.t);
  if (!(m > 0) || !x) { box.innerHTML = ""; return; }
  const cobras = (m / x.precio) * x.vf;
  box.innerHTML = `<p class="rf-res">El ${fd(x.venc)} cobrás <b class="pos">$ ${nf(cobras, 0)}</b>: ganás <b>$ ${nf(cobras - m, 0)}</b> (${pc1(x.directa)} en ${x.dias} días, ${pc1(x.tem)} por mes).</p>`;
}
function tasas() {
  const inf = (A.inflacion || []).slice(-12), pf = A.plazoFijo || [];
  if (!inf.length && !pf.length) return "";
  const tna = pf.length ? pf[0].tna : null, mensual = tna ? tna / 12 : null, ult = inf.length ? inf[inf.length - 1][1] : null;
  const mx = Math.max(...inf.map((x) => x[1]), mensual || 0, 0.1);
  return `<section class="card" id="ag-tasas"><div class="card-h"><h2>Inflación y plazo fijo</h2><span class="sub">¿le gana el plazo fijo a la inflación?</span></div>
    ${ult != null && mensual != null ? `<p class="ag-res">El mejor plazo fijo paga <b>${nf(tna, 1)} % anual</b> (≈ <b>${nf(mensual, 2)} % por mes</b>). La última inflación mensual fue <b>${nf(ult, 1)} %</b>: ${mensual > ult ? `<span class="pos">el plazo fijo le gana por ${nf(mensual - ult, 2)} puntos por mes</span>` : `<span class="neg">el plazo fijo pierde contra la inflación por ${nf(ult - mensual, 2)} puntos por mes</span>`}.</p>` : ""}
    ${inf.length ? `<div class="ag-bars" role="img" aria-label="Inflación mensual de los últimos ${inf.length} meses">${inf.map(([f, v]) => `<div class="ag-bar"><span class="ag-bv">${nf(v, 1)}</span><i style="height:calc((100% - 34px) * ${(v / mx).toFixed(3)})"></i><small>${["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"][+f.slice(5, 7) - 1]}</small></div>`).join("")}${mensual ? `<div class="ag-line" style="bottom:calc(17px + (100% - 48px) * ${(mensual / mx).toFixed(3)})"><span>plazo fijo ${nf(mensual, 2)} %/mes</span></div>` : ""}</div>` : ""}
    ${A.inflacionAnual ? `<p class="sub">Inflación de los últimos 12 meses: <b>${nf(A.inflacionAnual[1], 1)} %</b> (${fd(A.inflacionAnual[0]).slice(3)}).</p>` : ""}
    ${pf.length ? `<details class="fold"><summary><span>Tasas de plazo fijo por banco</span></summary><ul class="ag-pf">${pf.map((b) => `<li><span>${esc(b.b)}</span><b>${nf(b.tna, 1)} %</b></li>`).join("")}</ul></details>` : ""}</section>`;
}

function noticias() {
  const N = (window.__datos && window.__datos().news && window.__datos().news.argentina) || [];
  if (!N.length) return "";
  const ic = (s) => (s === "pos" ? ["▲", "pos"] : s === "neg" ? ["▼", "neg"] : ["●", ""]);
  return `<section class="card" id="ag-news"><div class="card-h"><h2>Noticias de Argentina</h2><span class="sub">dólar, riesgo país, Merval y economía</span></div>
    <ul class="nwl">${N.slice(0, 8).map((n) => { const [a, c] = ic(n.s); const u = /^https:\/\//.test(n.u || "") ? n.u : null; return `<li><span class="nwl-s ${c}">${a}</span><span>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.ti)}</a>` : esc(n.ti)}<small class="sub"> ${esc(n.fu || "")}${window.__hace ? " · " + esc(window.__hace(n.f || "", n.h)) : ""}</small></span></li>`; }).join("")}</ul></section>`;
}

// ---------- detalle de una acción o un bono ----------
async function detalle(sim, esBono) {
  const x = (esBono ? (A.bonos || []).concat(A.ons || []) : A.panel).find((y) => y.t === sim); if (!x) return;
  let dlg = $("agDet");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "agDet"; dlg.className = "gcfg ag-det"; document.body.appendChild(dlg); dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); }
  const a = esBono && x.p > 0 ? analizar(x.t, x.p) : null;
  dlg.innerHTML = `<div class="gcfg-in"><div class="gcfg-h"><h2>${esc(sim)} <small class="sub">${esc(x.n)}${a ? " · ley " + esc(a.ley) : ""}</small></h2><button type="button" class="btn ghost sm" data-cerrar aria-label="Cerrar">×</button></div>
    <p class="ag-det-p"><b>${esBono ? "US$ " + nf(x.p) : pesos(x.p)}</b> <span class="${cls(x.ch)}">${pc(x.ch)} hoy</span></p>${x.emisor ? `<p class="sub">${esc(x.emisor)} · vence el ${fd(x.venc)} · interés: ${esc(x.interes_txt || "—")} · amortización: ${esc(x.amort_txt || "—")}${x.frec_est ? " · <b>meses de pago estimados</b> (la ficha no los informa)" : ""}</p>` : ""}${a ? fichaBono(a) : x.emisor ? `<p class="note">No se pudo armar el cronograma de esta ON con la ficha de BYMA (${esc(x.motivo || "")}), así que no se calcula la TIR.</p>` : ""}
    <div id="agDetG"><p class="sub">Cargando…</p></div>
    ${!esBono ? `<div class="row-btns"><button type="button" class="btn ghost" data-fund="${esc(x.t)}.BA">Fundamentales y lectura rápida</button>${x.adr ? `<button type="button" class="btn primary" data-graf="${esc(x.adr)}">Ver ${esc(x.adr)} en dólares (Wall Street)</button>` : ""}</div>` : ""}</div>`;
  dlg.querySelector("[data-cerrar]").onclick = () => dlg.close();
  dlg.querySelectorAll("[data-graf],[data-fund]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  if (!dlg.open) dlg.showModal();
  const s = await serie(sim);
  grafico($("agDetG"), [{ n: sim, c: "#7cc4f5", d: s || [] }], { fmt: (v) => (esBono ? "US$ " + nf(v) : "$ " + nf(v, v > 1000 ? 0 : 2)), titulo: "Precio de " + sim, rango: "6M" });
}

// ficha de renta fija de un bono: datos, sensibilidad y flujo de fondos
function fichaBono(a) {
  const k = [["TIR", pc1(a.tir)], ["Paridad", pc1(a.paridad)], ["Valor técnico", nf(a.vt, 2)], ["Interés corrido", nf(a.corrido, 3)], ["Valor residual", nf(a.residual, 2) + "%"], ["Cupón actual", nf(a.tasa * 100, 3) + "% anual"],
    ["Duration modificada", nf(a.mod, 2)], ["Convexidad", nf(a.conv, 1)], ["Vida promedio", nf(a.vida, 1) + " años"], ["Rendimiento corriente", pc1(a.rendCorriente)], ["Vencimiento", fd(a.venc)], ["Cobrás en total", "US$ " + nf(a.cobra, 2)]];
  const sens = [-0.02, -0.01, -0.005, 0.005, 0.01, 0.02].map((d) => { const p = precioA(a.t, a.tir + d, a.liq); return { d, p, v: p / a.precio - 1 }; });
  const fut = a.fut.slice(0, 40), mx = Math.max(...fut.map((x) => x.int + x.am), 0.01);
  return `<div class="rf-k">${k.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join("")}</div>
    <h3 class="ag-h3">Si cambia la tasa</h3><div class="tbl-wrap"><table class="mtab"><thead><tr><th>Si la TIR…</th><th class="n">Precio</th><th class="n">Ganás / perdés</th></tr></thead><tbody>
    ${sens.map((s) => `<tr><td>${s.d < 0 ? "baja" : "sube"} ${nf(Math.abs(s.d) * 100, 1)} pts (a ${pc1(a.tir + s.d)})</td><td class="n">US$ ${nf(s.p, 2)}</td><td class="n ${cls(s.v)}">${pc(s.v, 1)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">Por ejemplo, si baja el riesgo país, baja la TIR y el bono sube. Cuanto mayor la duration, más se mueve.</p>
    <h3 class="ag-h3">Flujo de fondos (cada 100 nominales)</h3>
    <div class="rf-cal rf-cal-s" role="img" aria-label="Pagos del bono">${fut.map((x) => `<div class="rf-m" title="${fd(x.f)}: interés US$ ${nf(x.int, 3)} + capital US$ ${nf(x.am, 2)}"><i class="rf-b"><i class="rf-bi" style="height:${((x.int / mx) * 100).toFixed(1)}%"></i><i class="rf-ba" style="height:${((x.am / mx) * 100).toFixed(1)}%"></i></i><small>${MES[+x.f.slice(5, 7) - 1]} ${x.f.slice(2, 4)}</small></div>`).join("")}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Interés</span><span><i style="background:var(--pos)"></i>Devolución de capital</span></div>
    <details class="fold"><summary><span>Ver todos los pagos</span></summary><div class="tbl-wrap"><table class="mtab"><thead><tr><th>Fecha</th><th class="n">Cupón</th><th class="n">Interés</th><th class="n">Capital</th><th class="n">Total</th><th class="n">Residual</th></tr></thead><tbody>
    ${a.fut.map((x) => `<tr><td>${fd(x.f)}</td><td class="n">${nf(x.tasa * 100, 3)}%</td><td class="n">${nf(x.int, 3)}</td><td class="n">${nf(x.am, 2)}</td><td class="n"><b>${nf(x.int + x.am, 3)}</b></td><td class="n">${nf(x.res - x.am, 2)}</td></tr>`).join("")}</tbody></table></div></details>`;
}

// ---------- en vivo ----------
// Mientras la solapa está abierta, cada minuto se piden desde el navegador los dólares (DolarApi), las acciones y
// los bonos de BYMA (data912) y el riesgo país (ArgentinaDatos). Si alguna fuente no responde, queda el último dato
// que bajó el GitHub Action. Solo se vuelve a dibujar si cambió algún valor.
let VIVO = null, vivoT = 0;
const jget = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const numV = (x) => { const v = Number(x); return isFinite(v) && v > 0 ? v : null; };
async function enVivo() {
  if (!A) return false;
  const [dol, acc, bon, rp, corp, notas] = await Promise.all([
    jget("https://dolarapi.com/v1/dolares"), jget("https://data912.com/live/arg_stocks"),
    jget("https://data912.com/live/arg_bonds"), jget("https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo"), jget("https://data912.com/live/arg_corp"), jget("https://data912.com/live/arg_notes"),
  ]);
  let cambio = false, ok = false;
  const set = (o, k, v) => { if (v != null && o[k] !== v) { o[k] = v; cambio = true; } };
  if (Array.isArray(dol)) {
    ok = true;
    dol.forEach((x) => { const d = (A.dolares || []).find((y) => y.casa === x.casa); if (!d) return; set(d, "c", numV(x.compra)); set(d, "v", numV(x.venta)); if (x.fechaActualizacion) set(d, "f", String(x.fechaActualizacion).slice(0, 16)); });
  }
  const byma = (lista, filas) => {
    if (!Array.isArray(lista)) return;
    ok = true;
    const M = new Map(lista.map((x) => [String(x.symbol || "").toUpperCase(), x]));
    filas.forEach((f) => {
      const x = M.get(f.t); if (!x) return;
      const p = numV(x.c), ch = x.pct_change == null || !isFinite(+x.pct_change) ? null : +x.pct_change / 100; // data912 da el % (2,5 = 2,5 %)
      if (p == null) return;
      if (f.p0 == null && f.p && f.m != null) f.p0 = f.p; // base para correr la variación del mes y del año
      if (p !== f.p && f.p0) { if (f.m != null) set(f, "m", (1 + f.m) * (p / f.p0) - 1); if (f.a != null) set(f, "a", (1 + f.a) * (p / f.p0) - 1); f.p0 = p; }
      set(f, "p", p); set(f, "ch", ch); set(f, "vol", numV(x.v));
    });
  };
  byma(acc, A.panel || []); byma(bon, A.bonos || []); byma(corp, A.ons || []);
  if (Array.isArray(corp)) byma(corp, (A.bonos || []).filter((b) => b.tipo === "BOPREAL"));
  const todasLetras = [].concat(Array.isArray(notas) ? notas : [], Array.isArray(bon) ? bon : []); if (todasLetras.length) byma(todasLetras, A.letras || []);
  // el índice propio del panel líder se mueve con el promedio de sus acciones
  if (Array.isArray(acc) && A.mervalFuente === "panel" && A.merval && A.merval.v) {
    const chs = (A.panel || []).map((x) => x.ch).filter((x) => x != null && isFinite(x));
    if (chs.length) { const m = A.merval, ch = chs.reduce((a, b) => a + b, 0) / chs.length; if (m.base == null) m.base = m.v / (1 + (m.ch || 0)); set(m, "ch", ch); set(m, "v", m.base * (1 + ch)); }
  }
  if (rp && numV(rp.valor) && A.riesgo) {
    ok = true; const r = A.riesgo;
    if (r.base == null) r.base = (rp.fecha || "").slice(0, 10) > (r.f || "") ? r.v : r.v - (r.ch || 0); // cierre anterior
    set(r, "v", numV(rp.valor)); set(r, "ch", r.v - r.base); if (rp.fecha) set(r, "f", String(rp.fecha).slice(0, 10));
  }
  if (ok) VIVO = new Date();
  return cambio;
}
function relojVivo() {
  if (vivoT) return;
  vivoT = setInterval(async () => {
    const pan = $("p-arg"); if (!pan || pan.hidden || document.hidden || !A) return;
    const dlg = $("agDet"); if (dlg && dlg.open) return; // no mover nada mientras se mira el detalle
    const ae = document.activeElement; if (ae && (ae.closest && (ae.closest("#ag-renta") || ae.closest("#ag-pesos") || ae.id === "agOnQ"))) { if (await enVivo()) { renta(); onsTabla(); letrasCalc(); } return; }
    if (await enVivo()) render(); else { const e = $("agVivo"); if (e && VIVO) e.textContent = horaVivo(); }
  }, 60_000);
}
const horaVivo = () => `en vivo · ${VIVO.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })} h`;

// ---------- armado ----------
async function render() {
  const box = $("agBox"); if (!box || $("p-arg").hidden) return;
  if (!A) { box.innerHTML = `<p class="sub">Cargando el mercado argentino…</p>`; await cargar(); if (A) await enVivo(); }
  relojVivo();
  if (!A) { box.innerHTML = `<section class="card"><h2>Todavía no hay datos del mercado argentino</h2><p class="sub">Se actualizan solos durante la rueda de BYMA (de 11 a 17 h). Probá de nuevo en un rato.</p></section>`; return; }
  box.innerHTML = `<div class="ini-top"><h1>Argentina</h1><p class="sub">Dólar, riesgo país, Merval, acciones y bonos · ${VIVO ? `<span class="ag-vivo"><i aria-hidden="true"></i><span id="agVivo">${horaVivo()}</span></span>` : `actualizado ${esc(new Date(A.actualizado.replace("Z", ":00Z")).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }))} h`}</p></div>
    ${tiras()}
    <div class="ini-grid"><div class="ini-col">
      <section class="card" id="ag-merval"><div class="card-h"><h2>${A.mervalFuente === "panel" ? "Panel líder" : "Merval"}</h2><div class="seg-p" role="group" aria-label="Moneda del Merval"><button type="button" data-mm="ars" aria-pressed="${(LS.get("ag.mm") || "ars") === "ars"}">En pesos</button><button type="button" data-mm="usd" aria-pressed="${LS.get("ag.mm") === "usd"}">En dólares CCL</button></div></div><div id="agGMer"></div></section>
      ${panel()}${bonos()}${curvaHTML()}${onsHTML()}${rentaHTML()}${letrasHTML()}
    </div><div class="ini-col">
      <section class="card" id="ag-riesgo"><div class="card-h"><h2>Riesgo país</h2><span class="sub">puntos básicos (pb): cuanto más bajo, mejor</span></div><div id="agGRp"></div></section>
      ${dolares()}${tasas()}${noticias()}
    </div></div>
    <p class="note">Fuentes: <a href="https://dolarapi.com" target="_blank" rel="noopener noreferrer">DolarApi</a>, <a href="https://argentinadatos.com" target="_blank" rel="noopener noreferrer">ArgentinaDatos</a>, <a href="https://data912.com" target="_blank" rel="noopener noreferrer">data912</a> y Yahoo Finance. Dólares, acciones, bonos y riesgo país se actualizan solos cada minuto mientras mirás esta solapa (BYMA puede tener unos minutos de demora). No es una recomendación de inversión.</p>`;
  cablear(box);
  if ($("agHm")) { const col = colPanel; mapaCalor($("agHm"), (A.panel || []).map((x) => ({ k: x.t, t: x.t, v: Math.max(x.vol || 0, 1) ** 0.6, color: col(x.ch), linea1: pc(x.ch, 1), linea2: pesos(x.p), titulo: `${x.t} · ${x.n}: ${pc(x.ch, 1)} · volumen ${corto(x.vol)}` })),
    { alto: 440, etiqueta: "Mapa de calor del panel líder", alTocar: (t) => detalle(t, false), ley: [col(-0.05), col(0), col(0.05), "−5%", "+5%"] }); }
  // gráficos (las series se bajan aparte)
  const [mer, rp, dol] = await Promise.all([serie("MERV"), serie("riesgo-pais"), serie("dolares")]);
  const enUsd = LS.get("ag.mm") === "usd", ccl = dol && dol.contadoconliqui ? new Map(dol.contadoconliqui) : null;
  let merS = mer || [];
  if (enUsd && ccl) { let u = null; merS = merS.map(([f, v]) => { if (ccl.has(f)) u = ccl.get(f); return u ? [f, v / u] : null; }).filter(Boolean); }
  if ($("agGMer")) grafico($("agGMer"), [{ n: "Merval", c: "#7cc4f5", d: merS }], { fmt: (v) => (enUsd ? "US$ " + nf(v, A.mervalFuente === "panel" ? 2 : 0) : nf(v, 0)), titulo: "Merval" });
  if ($("agGMer") && A.mervalFuente === "panel") $("agGMer").insertAdjacentHTML("beforeend", `<p class="note">Índice propio: promedio de las acciones del panel líder (base 100). Yahoo no devolvió el Merval en esta actualización.</p>`);
  if ($("agGRp")) grafico($("agGRp"), [{ n: "Riesgo país", c: "#f5b942", d: rp || [] }], { fmt: (v) => nf(v, 0) + " pb", invertir: true, titulo: "Riesgo país" });
  if ($("agGDol") && dol) grafico($("agGDol"), [["oficial", "Oficial", "#8a97ad"], ["blue", "Blue", "#4c8dff"], ["bolsa", "MEP", "#2ee59d"], ["contadoconliqui", "CCL", "#f5b942"]].filter(([k]) => dol[k]).map(([k, n, c]) => ({ n, c, d: dol[k] })), { fmt: (v) => "$ " + nf(v, 0), titulo: "Dólares" });
}
function cablear(box) {
  box.querySelectorAll("[data-ag]").forEach((b) => (b.onclick = () => { const s = $("ag-" + b.dataset.ag); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); }));
  box.querySelectorAll("[data-pv]").forEach((b) => (b.onclick = () => { LS.set("ag.panel", b.dataset.pv); render(); }));
  box.querySelectorAll("[data-bt]").forEach((b) => (b.onclick = () => { LS.set("ag.bonos", b.dataset.bt); render(); }));
  box.querySelectorAll("[data-mm]").forEach((b) => (b.onclick = () => { LS.set("ag.mm", b.dataset.mm); render(); }));
  box.querySelectorAll("[data-ord]").forEach((b) => (b.onclick = () => { ORD = b.dataset.ord; render(); }));
  box.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => detalle(b.dataset.acc, false)));
  box.querySelectorAll("[data-bono]").forEach((b) => (b.onclick = () => detalle(b.dataset.bono, true)));
  box.querySelectorAll("[data-ordb]").forEach((b) => (b.onclick = () => { ORDB = b.dataset.ordb; LS.set("ag.ordb", ORDB); render(); }));
  const q = $("agOnQ"); if (q) q.addEventListener("input", () => { FILTRO_ON = q.value; onsTabla(); });
  curva(); onsTabla(); rentaArmar(rentaFilas()); renta();
  ["agLetM", "agLetT"].forEach((id) => { const e = $(id); if (e) e.addEventListener(id === "agLetT" ? "change" : "input", letrasCalc); }); letrasCalc();
}
window.__argentina = render;
window.__argDatos = () => cargar().then(() => A);
