// Solapa Argentina: lo que más mira el inversor local, con gráficos interactivos.
// Datos en data/argentina.json y data/arg/*.json (los arma el GitHub Action "Argentina", scripts/argentina.py).
import { mapaCalor } from "./mapacalor.js?v=202612051436";
import { abrirFicha, barras } from "./ficha.js?v=202612051436";
import { puntaje } from "./fundamental.js?v=202612051436";
import { analizar, precioA, tirCartera, liquidacion, leyDe, registrarON, BOPREAL, letra, flujos } from "./bonos.js?v=202612051436";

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
    j.cer = ((rf && rf.cer) || []).map((l) => ({ ...l })); j.dl = ((rf && rf.dl) || []).map((l) => ({ ...l }));
    j.uva = rf && (rf.uva_lag || rf.uva); j.a3500 = rf && rf.a3500;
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
const RANGOS = [["1M", 31], ["3M", 92], ["6M", 183], ["1A", 366], ["2A", 731], ["Todo", 99999]];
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
    // con más de ~2 años en pantalla, el eje marca los años (2021, 2022…); si no, los meses
    const largo = fechas.length > 1 && (new Date(fechas[fechas.length - 1]) - new Date(fechas[0])) / 864e5 > 700;
    const meses = largo ? fechas.filter((f, i) => i > 0 && f.slice(0, 4) !== fechas[i - 1].slice(0, 4)).filter((_, i, a) => a.length <= 7 || i % Math.ceil(a.length / 7) === 0)
      : fechas.filter((f, i) => i === 0 || f.slice(5, 7) !== fechas[i - 1].slice(5, 7)).filter((_, i, a) => a.length <= 6 || i % Math.ceil(a.length / 6) === 0);
    const path = (s) => s.d.map((p, i) => `${i ? "L" : "M"}${X(idx.get(p[0])).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
    const area = (s) => `${path(s)}L${X(idx.get(s.d[s.d.length - 1][0])).toFixed(1)} ${H - P.b}L${X(idx.get(s.d[0][0])).toFixed(1)} ${H - P.b}Z`;
    box.innerHTML = `<div class="ag-ch">
      ${o.rangos === false ? "" : `<div class="seg-p ag-rg" role="group" aria-label="Período">${RANGOS.map(([k]) => `<button type="button" data-rg="${k}" aria-pressed="${k === rango}">${k}</button>`).join("")}</div>`}
      ${S.length > 1 ? `<div class="ag-ley">${S.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join("")}</div>` : ""}
      <div class="ag-svg"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.titulo || "Gráfico")}">
        ${ticks.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" class="ag-grid"/><text x="${W - P.r + 6}" y="${Y(v) + 4}" class="ag-tx">${esc(fmt(v))}</text>`).join("")}
        ${meses.map((f) => `<text x="${X(idx.get(f))}" y="${H - 6}" class="ag-tx">${largo ? f.slice(0, 4) : ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][+f.slice(5, 7) - 1] + (f.slice(5, 7) === "01" ? " " + f.slice(2, 4) : "")}</text>`).join("")}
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
    m.v && [A.mervalFuente === "panel" ? "Panel líder (índice)" : "Merval", nf(m.v, A.mervalFuente === "panel" ? 2 : 0), pc(m.ch), cls(m.ch), "merval"],
    m.usd && ["Merval en dólares", "US$ " + nf(m.usd, 0), "al CCL", "", "merval"],
    r.v && ["Riesgo país", nf(r.v, 0) + " pb", r.ch == null ? "" : (r.ch > 0 ? "+" : r.ch < 0 ? "−" : "") + nf(Math.abs(r.ch), 0) + " pb", cls(-r.ch), "riesgo"],
    of && ["Dólar oficial", pesos(of.v, 0), "", "", "oficial"],
    bl && ["Dólar blue", pesos(bl.v, 0), of ? `brecha ${pc(bl.v / of.v - 1, 0)}` : "", "", "blue"],
    mep && ["Dólar MEP", pesos(mep.v, 0), of ? `brecha ${pc(mep.v / of.v - 1, 0)}` : "", "", "bolsa"],
    ccl && ["Dólar CCL", pesos(ccl.v, 0), of ? `brecha ${pc(ccl.v / of.v - 1, 0)}` : "", "", "contadoconliqui"],
  ].filter(Boolean);
  // cada recuadro abre su ficha (gráfico, cuánto cambió, qué es); la flechita avisa que se puede tocar
  return `<p class="rf-hint ag-hint" id="agMkAyuda"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.2L4.6 15a1.5 1.5 0 0 1 2.3-1.9L9 15"/></svg>Tocá cualquier recuadro o dólar para ver su ficha: gráfico, cuánto cambió y qué significa.</p><div class="mk-row ag-mk">${T.map(([n, v, s, c, k]) => `<button type="button" class="mk" data-agf="${k}" aria-describedby="agMkAyuda"><span class="mk-n">${n}</span><b class="mk-v">${v}</b><span class="mk-c ${c}">${s}</span><span class="mk-ir" aria-hidden="true">›</span></button>`).join("")}</div>`;
}

function dolares() {
  const D = A.dolares || [], of = dolar("oficial");
  return `<section class="card" id="ag-dolares"><div class="card-h"><h2>Dólares</h2><span class="sub">compra y venta, ${D[0] && D[0].f ? "actualizado " + D[0].f.slice(11, 16) + " h" : "último dato"}</span></div>
    <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Dólar</th><th class="n">Compra</th><th class="n">Venta</th><th class="n">Brecha</th></tr></thead><tbody>
    ${D.map((d) => `<tr class="rf-clk"><td><button type="button" class="tkl tkl-b" data-agf="${esc(d.casa)}">${esc(d.n)}<span aria-hidden="true">›</span></button></td><td class="n">${d.c ? pesos(d.c, 0) : "—"}</td><td class="n"><b>${pesos(d.v, 0)}</b></td><td class="n">${of && d.casa !== "oficial" ? pc(d.v / of.v - 1, 1) : "—"}</td></tr>`).join("")}</tbody></table></div>
    <h3 class="ag-h3">Cómo vino cada dólar</h3><div id="agGDol"></div></section>`;
}

// ---------- dólar CEDEAR: a qué dólar cotiza cada CEDEAR en BYMA ----------
// Dólar implícito = precio del CEDEAR en pesos × ratio ÷ precio de la acción en Wall Street. Si un CEDEAR cotiza a un
// dólar más bajo que el resto, comprarlo sale más barato (y venderlo, peor). Precios: los mismos en vivo que usa la app
// (window.__vivo: CEDEARs de BYMA y acciones de EE. UU.); ratios: data/ratios.json (sale del mercado todos los días).
let RAT = null, cedQ = "", cedAbierto = false;
const ratiosP = () => fetch("data/ratios.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => (j && j.r) || {}).catch(() => ({}));
const ALIAS_US = { BRKB: "BRK.B", DISN: "DIS", NOKA: "NOK" };
const CED_N = 40, CED_UMBRAL = 0.01; // promedio: los 40 más operados · "más barato / más caro": a más de 1 % del promedio
function dolarCedear() {
  const V = window.__vivo, ced = V && V.ced, us = V && V.p, vol = window.__cedVol || {};
  if (!ced || !us || !RAT) return null;
  const L = [];
  for (const t in ced) { const r = RAT[t], u = us[ALIAS_US[t] || t], c = ced[t]; if (r > 0 && u > 0 && c > 0) L.push({ t, k: (c * r) / u, monto: vol[t] || 0 }); }
  const liq = L.filter((x) => x.monto > 0).sort((a, b) => b.monto - a.monto).slice(0, CED_N), base = liq.length >= 10 ? liq : L;
  if (base.length < 10) return null;
  const ks = base.map((x) => x.k).sort((a, b) => a - b), med = ks.length % 2 ? ks[ks.length >> 1] : (ks[ks.length / 2 - 1] + ks[ks.length / 2]) / 2;
  // lo que se aleja más de 15 % es un dato viejo o un ratio que cambió ese día: no se muestra
  const ok = L.filter((x) => Math.abs(Math.log(x.k / med)) < 0.15); ok.forEach((x) => { x.d = x.k / med - 1; });
  const S = new Set(ok.map((x) => x.t));
  return { med, L: ok, top: base.filter((x) => S.has(x.t)) };
}
const cedTxt = (d) => (d <= -CED_UMBRAL ? ["más barato", "pos"] : d >= CED_UMBRAL ? ["más caro", "neg"] : ["en el promedio", ""]);
function cedearHTML() {
  return `<section class="card" id="ag-cedear" hidden><div class="card-h"><div><h2>Dólar CEDEAR</h2><span class="sub">a qué dólar cotizan en BYMA las acciones de afuera</span></div></div>
    <div id="agCedR"></div>
    <details class="fold" id="agCedF"${cedAbierto ? " open" : ""}><summary><span>Ver cada CEDEAR</span></summary>
      <div class="rf-bus"><input type="search" id="agCedQ" placeholder="Buscar un CEDEAR (por ejemplo AAPL)" aria-label="Buscar un CEDEAR" value="${esc(cedQ)}" autocomplete="off"></div>
      <div id="agCedT"></div></details></section>`;
}
function pintarCedear() {
  const R = $("agCedR"); if (!R) return;
  const D = dolarCedear(), sec = $("ag-cedear");
  if (!D) { sec.hidden = true; return; } // sin precios todavía (o sin datos): no se muestra; aparece apenas llegan
  sec.hidden = false;
  const ccl = cclHoy(), dif = ccl ? D.med / ccl - 1 : null;
  const bar = D.top.filter((x) => x.d <= -CED_UMBRAL).sort((a, b) => a.d - b.d).slice(0, 3), car = D.top.filter((x) => x.d >= CED_UMBRAL).sort((a, b) => b.d - a.d).slice(0, 3);
  const chip = (x) => `<button type="button" class="chip ced-chip" data-cedq="${esc(x.t)}">${esc(x.t)} <b class="${cedTxt(x.d)[1]}">${pc(x.d, 1)}</b></button>`;
  R.innerHTML = `<p class="ced-big"><b>${pesos(D.med, 0)}</b>${dif != null ? `<span class="sub">${Math.abs(dif) < 0.0005 ? "igual que el" : pc(dif, 1) + " contra el"} dólar CCL (${pesos(ccl, 0)})</span>` : ""}</p>
    <p class="sub">Es el promedio de los ${D.top.length} CEDEARs más operados hoy. Un CEDEAR que cotiza a un dólar más bajo sale <b>más barato</b> que el resto; uno más alto, <b>más caro</b>.</p>
    ${bar.length || car.length ? `<div class="ced-ext">${bar.length ? `<div><span class="sub">Más baratos hoy</span>${bar.map(chip).join("")}</div>` : ""}${car.length ? `<div><span class="sub">Más caros hoy</span>${car.map(chip).join("")}</div>` : ""}</div>` : ""}`;
  R.querySelectorAll("[data-cedq]").forEach((b) => (b.onclick = () => { const f = $("agCedF"), q = $("agCedQ"); cedQ = b.dataset.cedq; cedAbierto = true; if (f) f.open = true; if (q) q.value = cedQ; cedTabla(); }));
  cedTabla();
}
function cedTabla() {
  const box = $("agCedT"), D = dolarCedear(); if (!box || !D) return;
  const q = cedQ.trim().toUpperCase(), mias = new Set((window.__mia && window.__mia.resumenGuardado ? window.__mia.resumenGuardado().tickers : []) || []);
  let F;
  if (q) F = D.L.filter((x) => x.t.startsWith(q)).sort((a, b) => (a.t === q ? -1 : b.t === q ? 1 : b.monto - a.monto)).slice(0, 40);
  else { const top = new Set(D.top.map((x) => x.t)); F = D.L.filter((x) => mias.has(x.t)).concat(D.top.filter((x) => !mias.has(x.t))).filter((x, i, a) => a.indexOf(x) === i && (top.has(x.t) || mias.has(x.t))); }
  if (!F.length) { box.innerHTML = `<p class="sub">No encontramos ese CEDEAR, o hoy no se pudo calcular (sin precio en BYMA o en Wall Street).</p>`; return; }
  box.innerHTML = `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Dólar de cada CEDEAR"><table class="mtab ced-tab"><thead><tr><th>CEDEAR</th><th class="n">Dólar</th><th class="n">Contra el promedio</th></tr></thead><tbody>
    ${F.map((x) => { const [txt, c] = cedTxt(x.d); return `<tr><td><b translate="no">${esc(x.t)}</b>${mias.has(x.t) ? ` <span class="ced-mia">en tu cartera</span>` : ""}</td><td class="n">${pesos(x.k, 0)}</td><td class="n"><span class="${c}">${pc(x.d, 1)}</span> <small class="sub">${txt}</small></td></tr>`; }).join("")}</tbody></table></div>
    ${q ? "" : `<p class="note">${mias.size ? "Primero los de tu cartera; después, " : ""}los ${D.top.length} más operados hoy. Buscá cualquier otro por su código.</p>`}`;
}
document.addEventListener("vivo", () => { if ($("agCedR")) pintarCedear(); });

// ---------- fichas de los recuadros (dólares, riesgo país, Merval) ----------
const QUE_DOLAR = {
  oficial: "Es el dólar que venden los bancos (el minorista del Banco Nación). Es la referencia: los demás dólares se comparan contra él para medir la brecha.",
  blue: "Es el dólar informal, el que se compra en cuevas y arbolitos, fuera del sistema. No es legal operarlo, pero su precio muestra cuánto vale el dólar en la calle.",
  bolsa: "Es el dólar que se consigue comprando un bono en pesos y vendiéndolo en dólares, de forma legal y desde cualquier broker. Es el que usa la app para pasar tus CEDEAR a dólares.",
  contadoconliqui: "Es como el MEP, pero los dólares quedan en una cuenta del exterior. Lo usan empresas e inversores para sacar dinero del país, y con él se calcula cuánto valen en dólares las acciones argentinas.",
  mayorista: "Es el dólar con el que operan los bancos y las empresas entre sí, el que se usa para importar y exportar. Se mueve dentro de la banda que fija el Banco Central.",
  cripto: "Es el precio del dólar comprando monedas digitales atadas al dólar (como USDT) con pesos, en plataformas cripto. Opera todos los días, a toda hora.",
  tarjeta: "Es lo que pagás en pesos por cada dólar que gastás con tarjeta en el exterior o en servicios como Netflix: el oficial más los impuestos.",
};
const COL_DOLAR = { oficial: "#8a97ad", blue: "#4c8dff", bolsa: "#2ee59d", contadoconliqui: "#f5b942" };
// "hace n días" en formato de fecha (enFecha está más abajo)
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
// malo: si subir es malo (riesgo país); pb: la diferencia en puntos básicos en lugar del porcentaje
function cambios(d, ult, malo, pb) {
  const F = [["1 semana", 7], ["1 mes", 30], ["3 meses", 91], ["6 meses", 183], ["1 año", 365]].map(([l, n]) => { const v0 = enFecha(d, hace(n)); return v0 ? { l, v: pb ? ult - v0 : ult / v0 - 1 } : null; }).filter(Boolean);
  const txt = (v) => (pb ? (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), 0) + " pb" : pc(v, 1));
  return F.length ? `<h3>Cuánto cambió</h3>${barras(F.map((f) => ({ ...f, txt: txt(f.v), cl: (malo ? -f.v : f.v) >= 0 ? "up" : "dn", vc: cls(malo ? -f.v : f.v) })))}` : "";
}
function rangoAnio(d, ult, fmt) {
  const U = d.filter((p) => p[0] >= hace(365) && p[1] != null).map((p) => p[1]); if (U.length < 5) return "";
  const mn = Math.min(...U, ult), mx = Math.max(...U, ult), k = mx > mn ? (ult - mn) / (mx - mn) : 0.5;
  return `<h3>Dónde está dentro del último año</h3><div class="ag-rgo"><div class="ag-rgo-t"><i style="left:${(k * 100).toFixed(1)}%"></i></div><div class="ag-rgo-l"><span>mínimo <b>${esc(fmt(mn))}</b></span><span>máximo <b>${esc(fmt(mx))}</b></span></div></div>`;
}
const T = (es, en) => (window.LANG === "en" ? en : es); // frases con datos adentro: se escriben en los dos idiomas
const irSeccion = (id) => `<p><button type="button" class="btn ghost sm" data-ir-sec="${id}">Ver la sección completa</button></p>`;
const conIr = (d) => { d.querySelectorAll("[data-ir-sec]").forEach((b) => (b.onclick = () => { d.close(); const s = $(b.dataset.irSec); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); })); };
async function fichaAg(k) {
  if (!A) return;
  const [mer, rp, dol] = await Promise.all([serie("MERV"), serie("riesgo-pais"), serie("dolares")]);
  if (k === "riesgo") {
    const r = A.riesgo || {}, d = rp || [], v = r.v, d30 = enFecha(d, hace(30));
    const nivel = v < 500 ? T("<b class=\"pos\">bajo</b> para la Argentina: el mercado confía en que el país va a pagar", "<b class=\"pos\">low</b> for Argentina: the market trusts the country will pay") : v < 1000 ? T("<b>intermedio</b>: el mercado todavía pide un premio alto para prestarle al país", "<b>medium</b>: the market still asks for a high premium to lend to the country") : T("<b class=\"neg\">alto</b>: el mercado duda de que el país pueda pagar su deuda", "<b class=\"neg\">high</b>: the market doubts the country can pay its debt");
    abrirFicha({
      titulo: "Riesgo país", valor: nf(v, 0) + " pb", valorCls: "", sub: r.ch != null ? `${r.ch > 0 ? "+" : r.ch < 0 ? "−" : ""}${nf(Math.abs(r.ch), 0)} ${T("pb en el último dato", "bp in the latest reading")}` : "",
      cuerpo: `<div class="ag-fg" data-fg></div>${cambios(d, v, true, true)}${rangoAnio(d, v, (x) => nf(x, 0) + " pb")}`,
      lectura: T(`Está en un nivel ${nivel}.${d30 ? ` En el último mes ${v < d30 ? `<span class="pos">bajó ${nf(d30 - v, 0)} pb</span>` : v > d30 ? `<span class="neg">subió ${nf(v - d30, 0)} pb</span>` : "no cambió"}.` : ""} Para invertir: cuando baja, suelen subir los bonos y las acciones argentinas.`,
        `It is at a ${nivel} level.${d30 ? ` Over the last month it ${v < d30 ? `<span class="pos">fell ${nf(d30 - v, 0)} bp</span>` : v > d30 ? `<span class="neg">rose ${nf(v - d30, 0)} bp</span>` : "did not change"}.` : ""} For investors: when it falls, Argentine bonds and stocks usually rise.`),
      que: "Es cuánto más interés paga la Argentina que el Tesoro de EE. UU. por pedir prestado. 100 puntos básicos (pb) son 1 % por año. Cuanto más bajo, más barato le sale financiarse al país y a sus empresas.",
      extra: `<p class="sub">Referencias: debajo de 500 pb el país puede volver a pedir prestado en el mundo; Brasil suele estar cerca de 200 pb y Chile cerca de 100 pb.</p>${irSeccion("ag-riesgo")}`,
      pie: "Índice EMBI de JP Morgan, vía ArgentinaDatos. Se actualiza una vez por día.",
      alAbrir: (dl) => { conIr(dl); const g = dl.querySelector("[data-fg]"); if (g) grafico(g, [{ n: "Riesgo país", c: "#f5b942", d }], { fmt: (x) => nf(x, 0) + " pb", invertir: true, titulo: "Riesgo país", alto: 180 }); },
    });
    return;
  }
  if (k === "merval") {
    const m = A.merval || {}, d = mer || [], panelP = A.mervalFuente === "panel", nom = panelP ? "Panel líder (índice)" : "Merval", dec = panelP ? 2 : 0;
    const ccl = dol && dol.contadoconliqui ? dol.contadoconliqui : null, ult = m.v || (d.length ? d[d.length - 1][1] : null);
    let usdA = null; if (ccl) { const f0 = hace(365), m0 = enFecha(d, f0), c0 = enFecha(ccl, f0), c1 = ccl.length ? ccl[ccl.length - 1][1] : null; if (m0 && c0 && c1) usdA = (ult / c1) / (m0 / c0) - 1; }
    const P = A.panel || [], sube = P.filter((x) => x.ch > 0).length, baja = P.filter((x) => x.ch < 0).length;
    abrirFicha({
      titulo: nom, valor: nf(ult, dec), valorCls: "", chip: `<span class="chip ${cls(m.ch)}">${pc(m.ch)} hoy</span>`,
      cuerpo: `<div class="ag-fg" data-fg></div>${cambios(d, ult, false)}${rangoAnio(d, ult, (x) => nf(x, dec))}`,
      lectura: T(`${m.a != null ? `En el año va <b class="${cls(m.a)}">${pc(m.a, 1)}</b> en pesos` : ""}${usdA != null ? ` y <b class="${cls(usdA)}">${pc(usdA, 1)}</b> en dólares (al CCL) en los últimos 12 meses` : ""}.${P.length ? ` Hoy suben ${sube} y bajan ${baja} de las ${P.length} acciones del panel.` : ""} En la Argentina conviene mirarlo en dólares: en pesos casi siempre sube por la inflación.`,
        `${m.a != null ? `Year to date it is <b class="${cls(m.a)}">${pc(m.a, 1)}</b> in pesos` : ""}${usdA != null ? ` and <b class="${cls(usdA)}">${pc(usdA, 1)}</b> in dollars (at the CCL rate) over the last 12 months` : ""}.${P.length ? ` Today ${sube} of the ${P.length} leading stocks are up and ${baja} are down.` : ""} In Argentina it is better to look at it in dollars: in pesos it almost always rises because of inflation.`),
      que: panelP ? "Es el índice de las acciones líderes de la bolsa porteña. Como Yahoo no devolvió el Merval, la app arma uno propio con el promedio de las acciones del panel líder (base 100)." : "Es el índice principal de la bolsa porteña: sigue a las acciones más operadas. Cuando sube, en promedio suben las acciones argentinas.",
      extra: irSeccion("ag-merval"),
      pie: "Precios de BYMA vía data912 y Yahoo Finance, con unos minutos de demora.",
      alAbrir: (dl) => { conIr(dl); const g = dl.querySelector("[data-fg]"); if (g) grafico(g, [{ n: nom, c: "#7cc4f5", d }], { fmt: (x) => nf(x, dec), titulo: nom, alto: 180 }); },
    });
    return;
  }
  // un dólar
  const x = dolar(k); if (!x) return;
  const tit = { oficial: "Dólar oficial", blue: "Dólar blue", bolsa: "Dólar MEP (bolsa)", contadoconliqui: "Dólar CCL (contado con liqui)", mayorista: "Dólar mayorista", cripto: "Dólar cripto", tarjeta: "Dólar tarjeta" }[k] || "Dólar " + x.n;
  const of = dolar("oficial"), d = (dol && dol[k]) || [], ult = x.v, inf = (A.inflacion || []).slice(-1)[0];
  const otros = (A.dolares || []).filter((o) => o.casa !== "oficial" && o.v > 0);
  const d30 = enFecha(d, hace(30)), m30 = d30 ? ult / d30 - 1 : null, br = of && k !== "oficial" ? ult / of.v - 1 : null;
  abrirFicha({
    titulo: tit,
    valor: pesos(ult, 0), sub: x.c ? T(`compra ${pesos(x.c, 0)} · venta ${pesos(ult, 0)}`, `buy ${pesos(x.c, 0)} · sell ${pesos(ult, 0)}`) : T("precio de venta", "sell price"),
    cuerpo: `${d.length > 1 ? `<div class="ag-fg" data-fg></div>${cambios(d, ult, false)}${rangoAnio(d, ult, (v) => pesos(v, 0))}` : ""}
      ${of && otros.length ? `<h3>Brecha con el oficial (${pesos(of.v, 0)})</h3>${barras(otros.map((o) => ({ l: o.n, v: o.v / of.v - 1, txt: pc(o.v / of.v - 1, 1), cl: o.casa === k ? "car" : "spy" })))}` : ""}`,
    lectura: [br != null ? T(`Está <b>${pc(br, 1)}</b> ${br >= 0 ? "arriba" : "abajo"} del oficial${Math.abs(br) < 0.05 ? ": una brecha chica" : br < 0.2 ? ": una brecha moderada" : ": una brecha alta"}.`, `It is <b>${pc(br, 1)}</b> ${br >= 0 ? "above" : "below"} the official rate${Math.abs(br) < 0.05 ? ": a small gap" : br < 0.2 ? ": a moderate gap" : ": a wide gap"}.`) : "",
      m30 != null ? T(`En el último mes ${m30 >= 0 ? "subió" : "bajó"} <b>${pc(m30, 1)}</b>${inf ? ` (la última inflación mensual fue ${nf(inf[1], 1)} %)` : ""}.`, `Over the last month it ${m30 >= 0 ? "rose" : "fell"} <b>${pc(m30, 1)}</b>${inf ? ` (latest monthly inflation was ${nf(inf[1], 1)}%)` : ""}.`) : "",
      x.c ? T(`Entre compra y venta hay ${pesos(ult - x.c, 0)}: lo que se pierde si comprás y vendés enseguida.`, `There are ${pesos(ult - x.c, 0)} between buy and sell: what you lose if you buy and sell right away.`) : ""].filter(Boolean).join(" "),
    que: QUE_DOLAR[k] || "",
    extra: irSeccion("ag-dolares"),
    pie: T(`Cotización de DolarApi${x.f ? `, actualizada ${fd(x.f)} ${x.f.slice(11, 16)} h` : ""}.`, `Quote from DolarApi${x.f ? `, updated ${fd(x.f)} ${x.f.slice(11, 16)}` : ""}.`),
    alAbrir: (dl) => { conIr(dl); const g = dl.querySelector("[data-fg]"); if (g) grafico(g, [{ n: tit, c: COL_DOLAR[k] || "#7cc4f5", d }], { fmt: (v) => pesos(v, 0), titulo: tit, alto: 180 }); },
  });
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
      : `<div class="tbl-wrap"><table class="mtab ag-tab"><thead><tr><th>Acción</th><th class="n">Precio</th>${[["ch", "Hoy"], ["m", "Mes"], ["a", "Año"], ["au", "Año en US$"], ["dm", "Desde el máximo"], ["vol", "Volumen"], ["nt", "Nota"]].map(([k, l]) => `<th class="n"><button type="button" class="ag-ord${ORD === k ? " on" : ""}" data-ord="${k}">${l}</button></th>`).join("")}</tr></thead><tbody>
        ${P.sort((a, b) => ((b[ORD] ?? -1e18) - (a[ORD] ?? -1e18))).map((x) => `<tr><td><button type="button" class="tkl" data-acc="${esc(x.t)}">${esc(x.t)}</button><small class="sub"> ${esc(x.n)}</small></td><td class="n">${pesos(x.p)}</td><td class="n ${cls(x.ch)}">${pc(x.ch, 1)}</td><td class="n ${cls(x.m)}">${pc(x.m, 1)}</td><td class="n ${cls(x.a)}">${pc(x.a, 0)}</td><td class="n ${cls(x.au)}"><b>${pc(x.au, 0)}</b></td><td class="n ${x.dm != null && x.dm > -0.05 ? "pos" : ""}">${x.dm == null ? "—" : x.dm > -0.005 ? "en máximo" : pc(x.dm, 0)}</td><td class="n">${corto(x.vol)}</td><td class="n">${x.nota ? `<button type="button" class="ag-nota n-${x.nota.c}" data-fnd="${esc(x.nota.t)}" title="${esc(x.nota.decision)} · ${x.nota.total}/100">${x.nota.nota}</button>` : "—"}</td></tr>`).join("")}</tbody></table></div>
      <p class="note"><b>Año en US$</b>: cuánto rindió en dólares (precio dividido el CCL). <b>Desde el máximo</b>: distancia al precio más alto del último año. <b>Nota</b>: puntaje fundamental de la A a la E (tocala para ver la ficha).</p>`}
    <p class="note">Tocá una acción para ver su gráfico. Las que cotizan en Wall Street (ADR) también se pueden abrir en dólares en Gráficos.</p></section>`;
}
let ORD = "ch";

// ---------- acciones: el mercado completo (en dólares, por sector, ADR, notas fundamentales) ----------
const ADR_RATIO = { GGAL: 10, BMA: 10, BBAR: 3, SUPV: 5, YPFD: 1, PAMP: 25, TGSU2: 5, CEPU: 10, EDN: 20, LOMA: 5, CRES: 10, IRSA: 10, TECO2: 5 };
const RAMA = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
let HACC = null, cargandoH = null, notasPedidas = false;
const cclHoy = () => { const d = dolar("contadoconliqui"); return d && d.v; };
// desdoblamientos que Yahoo no ajustó (MIRG 10 a 1): si el precio salta por un múltiplo casi entero, se corrige lo anterior
function ajustarSplits(h) {
  const s = h.map((x) => [x[0], x[1]]);
  for (let i = s.length - 1; i > 0; i--) { const a = s[i - 1][1], b = s[i][1]; if (!a || !b) continue;
    // solo saltos de 3x o más y casi exactos (3 %): una caída real de 45 % en un día no es un desdoblamiento 2 a 1
    for (const r0 of [a / b, b / a]) { const r = Math.round(r0); if (r >= 3 && Math.abs(r0 / r - 1) < 0.03) { const k = a > b ? 1 / r : r; for (let j = 0; j < i; j++) s[j][1] *= k; break; } } }
  return s;
}
const enFecha = (S, f) => { let v = null; for (let i = S.length - 1; i >= 0; i--) if (S[i][0] <= f) { v = S[i][1]; break; } return v; };
function histAcc() {
  if (HACC) return Promise.resolve(HACC);
  return cargandoH || (cargandoH = (async () => {
    const [dol, mer] = await Promise.all([serie("dolares"), serie("MERV")]);
    const H = {}; await Promise.all((A.panel || []).map(async (x) => { const h = await serie(x.t); if (Array.isArray(h) && h.length > 30) H[x.t] = ajustarSplits(h); }));
    HACC = { H, ccl: (dol && dol.contadoconliqui) || [], mer: mer || [] }; return HACC;
  })());
}
// estadísticas de cada acción con su historia: rendimiento en dólares, distancia al máximo, volatilidad
function statsAcc() {
  if (!HACC) return;
  const C = HACC.ccl, cH = cclHoy() || (C.length ? C[C.length - 1][1] : null);
  (A.panel || []).forEach((x) => {
    const h = HACC.H[x.t]; if (!h || !x.p) return;
    const atras = (n) => (h.length > n ? h[h.length - 1 - n] : null);
    const usd = (n) => { const q = atras(n); if (!q || !cH) return null; const c0 = enFecha(C, q[0]); return c0 ? (x.p / cH) / (q[1] / c0) - 1 : null; };
    x.au = usd(252) ?? usd(h.length - 1); x.mu = usd(21);
    const q = atras(252); if (q && q[1] > 0) x.a = x.p / q[1] - 1; // año en pesos, con la historia ajustada
    const u = h.slice(-252).map((z) => z[1]), mx = Math.max(x.p, ...u); x.dm = x.p / mx - 1;
    const r = []; for (let i = 1; i < u.length; i++) if (u[i - 1] > 0 && u[i] > 0) r.push(Math.log(u[i] / u[i - 1]));
    const mu = r.reduce((a, b) => a + b, 0) / (r.length || 1); x.vola = r.length > 20 ? Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / (r.length - 1) * 252) : null;
  });
}
// notas fundamentales: la ficha de la acción local (ALUA.BA) o, si no está, la de su ADR
async function notasAcc() {
  if (notasPedidas) return; notasPedidas = true;
  await Promise.all((A.panel || []).map(async (x) => {
    let p = await puntaje(x.t + ".BA", RAMA).catch(() => null), t = x.t + ".BA";
    if ((!p || p.total == null) && x.adr) { t = x.adr; p = (await puntaje(x.adr).catch(() => null)) || (await puntaje(x.adr, RAMA).catch(() => null)); }
    if (p && p.total != null) { x.nota = { t, nota: p.nota, total: p.total, decision: p.decision, c: p.dc }; x.nt = p.total; }
  }));
}
async function accCompletar() {
  await histAcc(); statsAcc();
  const caja = $("agAccX"); if (caja) { caja.innerHTML = accExtra(); accGrafico(); caja.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => detalle(b.dataset.acc, false))); }
  refrescarPanel();
  if (!notasPedidas) { await notasAcc(); refrescarPanel(); }
}
// vuelve a dibujar solo la tabla del panel (con los datos en dólares y las notas), sin tocar el resto de la solapa
function refrescarPanel() {
  const el = $("ag-panel"); if (!el || (LS.get("ag.panel") || "mapa") !== "tabla") return;
  const tmp = document.createElement("div"); tmp.innerHTML = panel(); const nuevo = tmp.firstElementChild; if (!nuevo) return;
  el.replaceWith(nuevo);
  nuevo.querySelectorAll("[data-pv]").forEach((b) => (b.onclick = () => { LS.set("ag.panel", b.dataset.pv); render(); }));
  nuevo.querySelectorAll("[data-ord]").forEach((b) => (b.onclick = () => { ORD = b.dataset.ord; render(); }));
  nuevo.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => detalle(b.dataset.acc, false)));
  nuevo.querySelectorAll("[data-fnd]").forEach((b) => (b.onclick = () => window.__irA && window.__irA(b.dataset.fnd, "fund")));
}
function accExtra() {
  const P = A.panel || []; if (!P.length) return "";
  const m = A.merval || {}, C = HACC ? HACC.ccl : [], cH = cclHoy(), c1 = C.length ? C[C.length - 1][1] : null;
  const cclCh = cH && c1 ? cH / c1 - 1 : null, mUsd = m.ch != null && cclCh != null ? (1 + m.ch) / (1 + cclCh) - 1 : null;
  let mAnioUsd = null;
  if (HACC && HACC.mer.length > 30 && m.v && cH) { const M = HACC.mer, q = M[Math.max(0, M.length - 253)], c0 = enFecha(C, q[0]); if (c0) mAnioUsd = (m.v / cH) / (q[1] / c0) - 1; }
  const sube = P.filter((x) => x.ch > 0).length, baja = P.filter((x) => x.ch < 0).length, ig = P.length - sube - baja;
  const conCh = P.filter((x) => x.ch != null).sort((a, b) => b.ch - a.ch), mejor = conCh[0], peor = conCh[conCh.length - 1];
  const masOp = P.filter((x) => x.vol && x.p).sort((a, b) => b.vol * b.p - a.vol * a.p)[0];
  const kpi = (n, v, s, c = "") => `<div class="dc-k"><span>${n}</span><b class="${c}">${v}</b><small>${s}</small></div>`;
  const nombreIdx = A.mervalFuente === "panel" ? "Panel líder" : "Merval";
  let h = `<section class="card" id="ag-accres"><div class="card-h"><div><h2>El mercado de acciones hoy</h2><span class="sub">las ${P.length} acciones del panel líder de BYMA</span></div></div>
    <div class="dc-kpi">
      ${kpi(nombreIdx + " hoy", pc(m.ch, 2), mUsd != null ? `en dólares (CCL): <b class="${cls(mUsd)}">${pc(mUsd, 2)}</b>` : "en pesos", cls(m.ch))}
      ${kpi(nombreIdx + " en el año", pc(m.a, 0), mAnioUsd != null ? `en dólares (CCL): <b class="${cls(mAnioUsd)}">${pc(mAnioUsd, 0)}</b>` : "en pesos", cls(m.a))}
      ${kpi("Suben / bajan", `<span class="pos">${sube}</span> / <span class="neg">${baja}</span>`, sube > baja * 1.5 ? "día de compras" : baja > sube * 1.5 ? "día de ventas" : `mercado dividido${ig ? ` · ${ig} sin cambios` : ""}`)}
      ${mejor ? kpi("La que más sube", esc(mejor.t), `<b class="${cls(mejor.ch)}">${pc(mejor.ch, 1)}</b> · ${esc(mejor.n)}`) : ""}
      ${peor && peor !== mejor ? kpi("La que más baja", esc(peor.t), `<b class="${cls(peor.ch)}">${pc(peor.ch, 1)}</b> · ${esc(peor.n)}`) : ""}
      ${masOp ? kpi("La más operada", esc(masOp.t), `${esc(masOp.n)} · <b class="${cls(masOp.ch)}">${pc(masOp.ch, 1)}</b>`) : ""}
    </div>
    <h3 class="ag-h3">${nombreIdx}: en pesos y en dólares</h3><p class="sub">Base 100 hace dos años. En dólares es lo que ganó (o perdió) alguien que mide su plata en CCL.</p><div id="agAccG"></div></section>`;
  // sectores
  const S = {}; P.forEach((x) => { const k = x.sec || "Otros"; (S[k] = S[k] || []).push(x); });
  const prom = (L, k) => { const v = L.map((x) => x[k]).filter((z) => z != null && isFinite(z)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const SL = Object.entries(S).map(([k, L]) => ({ k, L, ch: prom(L, "ch"), au: prom(L, "au") })).filter((x) => x.ch != null).sort((a, b) => b.ch - a.ch);
  const mx = Math.max(...SL.map((x) => Math.abs(x.ch)), 0.001);
  h += `<section class="card" id="ag-accsec"><div class="card-h"><div><h2>Por sector</h2><span class="sub">promedio de sus acciones</span></div></div>
    <ul class="ag-secl">${SL.map((x) => `<li><div class="ag-sec-h"><b>${esc(x.k)}</b><span class="pm-st"><i class="${x.ch >= 0 ? "up" : "dn"}" style="width:${((Math.abs(x.ch) / mx) * 50).toFixed(1)}%"></i></span><b class="n ${cls(x.ch)}">${pc(x.ch, 1)}</b></div>
      <div class="ag-sec-s">${x.au != null ? `<span class="sub">Año en US$ <b class="${cls(x.au)}">${pc(x.au, 0)}</b> ·</span>` : ""} ${x.L.map((y) => `<button type="button" class="tkl" data-acc="${esc(y.t)}">${esc(y.t)}</button>`).join(" ")}</div></li>`).join("")}</ul></section>`;
  // ADR: Buenos Aires vs. Wall Street
  const V = window.__vivo || {}, VP = V.p || {}, VA = V.a || {};
  const ADR = P.filter((x) => x.adr && ADR_RATIO[x.t] && VP[x.adr] > 0 && x.p > 0).map((x) => { const u = VP[x.adr], imp = (x.p * ADR_RATIO[x.t]) / u; return { x, u, chU: VA[x.adr] > 0 ? u / VA[x.adr] - 1 : null, imp, dif: cH ? imp / cH - 1 : null }; });
  if (ADR.length) {
    const promImp = ADR.reduce((a, b) => a + b.imp, 0) / ADR.length;
    h += `<section class="card" id="ag-adr"><div class="card-h"><div><h2>Buenos Aires vs. Wall Street</h2><span class="sub">las que también cotizan en Nueva York (ADR)</span></div></div>
      <div class="tbl-wrap" tabindex="0" role="region" aria-label="Comparación con los ADR"><table class="mtab ag-adrt"><thead><tr><th>Acción</th><th class="n">Hoy NY</th><th class="n">Hoy BA</th><th class="n">Dólar implícito</th></tr></thead><tbody>
      ${ADR.sort((a, b) => (a.dif ?? 0) - (b.dif ?? 0)).map((r) => `<tr><td><button type="button" class="tkl" data-acc="${esc(r.x.t)}">${esc(r.x.t)}</button><small class="sub" style="display:block">${esc(r.x.adr)} US$ ${nf(r.u, 2)}</small></td><td class="n ${cls(r.chU)}">${pc(r.chU, 1)}</td><td class="n ${cls(r.x.ch)}">${pc(r.x.ch, 1)}</td><td class="n"><b>${pesos(r.imp, 0)}</b><small class="${r.dif == null ? "sub" : r.dif < -0.01 ? "pos" : r.dif > 0.01 ? "neg" : "sub"}" style="display:block">${r.dif == null ? "" : r.dif < -0.01 ? `${pc(r.dif, 1)} · barata en BA` : r.dif > 0.01 ? `${pc(r.dif, 1)} · cara en BA` : "en línea con el CCL"}</small></td></tr>`).join("")}</tbody></table></div>
      <p class="note"><b>Dólar implícito</b>: el tipo de cambio que surge de comparar el precio en pesos con el del ADR en dólares. Si es menor que el CCL (${cH ? pesos(cH, 0) : "—"}), la acción está más barata en Buenos Aires que en Nueva York. Promedio de todas: ${pesos(promImp, 0)}. Los precios de NY ${V.abierto ? "son en vivo" : "son del último cierre"}.</p></section>`;
  }
  // los mejores y peores en dólares en el último año, y las más volátiles
  const conU = P.filter((x) => x.au != null).sort((a, b) => b.au - a.au);
  if (conU.length >= 6) {
    const fila = (x) => `<li><button type="button" class="pm-mb" data-acc="${esc(x.t)}"><b>${esc(x.t)}</b><span class="sub">${esc(x.n)}</span><b class="${cls(x.au)}">${pc(x.au, 0)}</b></button></li>`;
    const vol = P.filter((x) => x.vola != null).sort((a, b) => a.vola - b.vola);
    h += `<section class="card" id="ag-accrk"><div class="card-h"><div><h2>En dólares, el último año</h2><span class="sub">rendimiento medido en CCL</span></div></div>
      <div class="pm-m2"><div><span class="lbl pos">${conU[0].au > 0 ? "Las que más ganaron" : "Las que menos perdieron"}</span><ul>${conU.slice(0, 5).map(fila).join("")}</ul></div><div><span class="lbl neg">${conU[conU.length - 1].au < 0 ? "Las que más perdieron" : "Las que menos ganaron"}</span><ul>${conU.slice(-5).reverse().map(fila).join("")}</ul></div></div>
      ${vol.length > 4 ? `<p class="sub" style="margin-top:10px">Más tranquilas (menos volátiles): ${vol.slice(0, 3).map((x) => `<b>${esc(x.t)}</b> ${pc(x.vola, 0)}`).join(" · ")}. Más movidas: ${vol.slice(-3).reverse().map((x) => `<b>${esc(x.t)}</b> ${pc(x.vola, 0)}`).join(" · ")} <span class="note">(volatilidad anual)</span>.</p>` : ""}</section>`;
  }
  return h;
}
function accGrafico() {
  const g = $("agAccG"); if (!g || !HACC || HACC.mer.length < 30) return;
  const M = HACC.mer, C = HACC.ccl, b = M[0][1], cb = enFecha(C, M[0][0]) || (C[0] && C[0][1]);
  const usd = cb ? M.map(([f, v]) => { const c = enFecha(C, f); return c ? [f, ((v / c) / (b / cb)) * 100] : null; }).filter(Boolean) : [];
  grafico(g, [{ n: "En pesos", c: "#7cc4f5", d: M.map(([f, v]) => [f, (v / b) * 100]) }, { n: "En dólares (CCL)", c: "#2ee59d", d: usd }], { fmt: (v) => nf(v, 0), titulo: "Índice en pesos y en dólares", rango: "2A" });
}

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
    <p class="rf-hint"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.2L4.6 15a1.5 1.5 0 0 1 2.3-1.9L9 15"/></svg>Tocá cualquier bono para ver sus métricas: flujo de fondos, TIR, duration y precio en el tiempo.</p>
    <div class="tbl-wrap"><table class="mtab rf"><thead><tr><th>Bono</th><th class="n">Precio</th>${th("tir", "TIR", "Ordenar por TIR")}${th("par", "Paridad", "Ordenar por paridad")}${th("dur", "Duration", "Ordenar por duration")}<th class="n">Próximo pago</th><th class="n">Hoy</th></tr></thead><tbody>
    ${L.map(({ b, a }) => `<tr class="rf-clk"><td><button type="button" class="tkl tkl-b" data-bono="${esc(b.t)}">${esc(b.t)}<span aria-hidden="true">›</span></button><small class="sub"> ${esc(b.n)}</small></td><td class="n">US$ ${nf(b.p)}</td><td class="n"><b>${pc1(a.tir)}</b></td><td class="n">${pc1(a.paridad)}</td><td class="n">${nf(a.mod, 2)}</td><td class="n"><small>${fd(a.prox.f).slice(0, 5)}/${a.prox.f.slice(2, 4)} · US$ ${nf(a.prox.int + a.prox.am, 2)}</small></td><td class="n ${cls(b.ch)}">${pc(b.ch, 2)}</td></tr>`).join("")}</tbody></table></div>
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
    <p class="note">Datos de emisión de la ficha técnica de BYMA. Cuando la ficha no dice cada cuánto paga interés, se suponen pagos semestrales; cuando dice en cuántas cuotas devuelve el capital pero no cuándo, se suponen cuotas anuales que terminan al vencimiento (las dos cosas, marcadas con *). Las de tasa escalonada o sin datos suficientes se muestran sin TIR. No es una recomendación de compra.</p></section>`;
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
  box.innerHTML = tot ? `<p class="rf-hint"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.2L4.6 15a1.5 1.5 0 0 1 2.3-1.9L9 15"/></svg>Tocá cualquier ON para ver sus métricas: flujo de fondos, TIR, duration y precio en el tiempo.</p><div class="tbl-wrap"><table class="mtab rf"><thead><tr><th>ON</th><th class="n">Precio</th>${th("tir", "TIR")}<th class="n">Cupón</th>${th("venc", "Vence")}${th("dur", "Duration")}<th class="n">Paga en</th>${th("vol", "Hoy")}</tr></thead><tbody>
    ${L.map(({ b, a }) => `<tr class="rf-clk"><td><button type="button" class="tkl tkl-b" data-on="${esc(b.t)}">${esc(b.t)}<span aria-hidden="true">›</span></button><small class="sub"> ${esc(b.n)}</small></td><td class="n">US$ ${nf(b.p)}</td><td class="n"><b>${a ? pc1(a.tir) : "—"}</b></td><td class="n">${b.tasa != null ? nf(b.tasa * 100, 2) + "%" : esc((b.interes_txt || "").slice(0, 18))}</td><td class="n">${fd(b.venc)}</td><td class="n">${a ? nf(a.mod, 2) : "—"}</td><td class="n"><small>${a ? meses(a) + (b.frec_est || b.amort_est ? "*" : "") : "—"}</small></td><td class="n ${cls(b.ch)}">${pc(b.ch, 2)}</td></tr>`).join("")}</tbody></table></div>
    ${tot > 15 && !q ? `<button type="button" class="btn link" id="agOnMas">${VER_ON ? "Ver menos" : `Ver las ${tot}`}</button>` : ""}` : `<p class="sub">${q ? "Ninguna ON de esa empresa entre las más operadas." : "Cargando precios de las ON…"}</p>`;
  box.querySelectorAll("[data-on]").forEach((b) => (b.onclick = () => detalle(b.dataset.on, true)));
  box.querySelectorAll("[data-ordo]").forEach((b) => (b.onclick = () => { ORDO = b.dataset.ordo; LS.set("ag.ordo", ORDO); onsTabla(); }));
  const mas = $("agOnMas"); if (mas) mas.onclick = () => { VER_ON = !VER_ON; onsTabla(); };
}
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function curvaHTML() { return analisisBonos().length ? `<section class="card" id="ag-curva"><div class="card-h"><div><h2>Curva de rendimientos</h2><span class="sub">qué rinde cada bono según su plazo (duration)</span></div></div>
    <div class="seg-p rf-capas" role="group" aria-label="Qué mostrar en la curva">${CAPAS.map(([k, l, c]) => `<button type="button" data-capa="${k}" aria-pressed="${capasOn().includes(k)}"><i style="background:${c}"></i>${l}</button>`).join("")}</div>
    <div id="agCurva"></div><p class="sub rf-tip" id="agCurvaTip">Tocá un punto para ver el bono.</p><div id="agBrecha"></div></section>` : ""; }
const CAPAS = [["Globales", "Globales", "var(--accent)"], ["Bonares", "Bonares", "#f5b942"], ["BOPREAL", "BOPREAL", "#c084fc"], ["ON", "ON", "#8a97ad"]];
const capasOn = () => { try { const v = JSON.parse(LS.get("ag.capas") || "null"); return Array.isArray(v) && v.length ? v : ["Globales", "Bonares"]; } catch (e) { return ["Globales", "Bonares"]; } };
function curva() {
  const box = $("agCurva"); if (!box || !box.offsetParent) return;
  const on = capasOn(), W = Math.max(300, box.clientWidth || 600), angosto = W < 520, H = angosto ? 330 : 360, m = { l: 44, r: 14, t: 18, b: 40 };
  const col = Object.fromEntries(CAPAS.map(([k, , c]) => [k, c]));
  const P = analisisBonos().filter((x) => on.includes(x.b.tipo)).map((x) => ({ t: x.b.t, n: x.b.n, g: x.b.tipo, x: x.a.mod, y: x.a.tir * 100 }))
    .concat(on.includes("ON") ? analisisONs().filter((x) => x.a && x.a.tir > -0.05 && x.a.tir < 0.3).map((x) => ({ t: x.b.t, n: x.b.n, g: "ON", x: x.a.mod, y: x.a.tir * 100 })) : []);
  if (!P.length) { box.innerHTML = `<p class="sub">Elegí qué mostrar con los botones de arriba.</p>`; return; }
  const ys = P.map((p) => p.y), xs = P.map((p) => p.x);
  const paso = (r) => (r > 14 ? 4 : r > 7 ? 2 : 1), y0r = Math.min(...ys), y1r = Math.max(...ys), st = paso(y1r - y0r), y0 = Math.floor((y0r - 0.6) / st) * st, y1 = Math.ceil((y1r + 0.6) / st) * st, x1 = Math.max(2, Math.ceil(Math.max(...xs) + 0.4));
  const X = (v) => m.l + (v / x1) * (W - m.l - m.r), Y = (v) => m.t + ((y1 - v) / (y1 - y0)) * (H - m.t - m.b);
  let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Curva de rendimientos: TIR según la duration de cada bono">`;
  for (let v = y0; v <= y1 + 1e-9; v += st) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width=".7"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${v}%</text>`;
  for (let v = 0; v <= x1; v++) g += `<text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="var(--mut)">${v}</text>`;
  g += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" font-size="11" fill="var(--mut)">${angosto ? "duration (años)" : "duration en años (más a la derecha, más largo y más sensible a la tasa)"}</text>`;
  // líneas solo para las familias de bonos del Estado (mismos pagos, distinta ley)
  ["Globales", "Bonares"].filter((k) => on.includes(k)).forEach((k) => { const L = P.filter((p) => p.g === k).sort((a, b) => a.x - b.x); if (L.length > 1) g += `<polyline points="${L.map((p) => X(p.x).toFixed(1) + "," + Y(p.y).toFixed(1)).join(" ")}" fill="none" stroke="${col[k]}" stroke-width="2.2" stroke-opacity=".85" stroke-dasharray="${k === "Bonares" ? "6 4" : ""}"/>`; });
  // puntos: primero las ON (chicas, atrás) y después los bonos
  const orden = P.slice().sort((a, b) => (a.g === "ON" ? 0 : 1) - (b.g === "ON" ? 0 : 1));
  orden.forEach((p) => { const r = p.g === "ON" ? 4 : 6.5; g += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${r}" fill="${col[p.g]}" fill-opacity="${p.g === "ON" ? 0.65 : 1}" stroke="var(--surface)" stroke-width="1.5" class="rf-pt" data-pt="${esc(p.t)}"><title>${esc(p.t)} · ${esc(p.n)}: TIR ${nf(p.y, 1)}% · duration ${nf(p.x, 2)}</title></circle>`; });
  // etiquetas sin pisarse: se prueba arriba, abajo, derecha e izquierda; si no entra, queda solo el punto (se ve al tocarlo)
  const ocup = [], choca = (b) => ocup.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y) || b.x < m.l || b.x + b.w > W - 2 || b.y < 2 || b.y + b.h > H - m.b;
  P.forEach((p) => ocup.push({ x: X(p.x) - 6, y: Y(p.y) - 6, w: 12, h: 12 }));
  orden.filter((p) => p.g !== "ON").sort((a, b) => a.x - b.x).forEach((p) => {
    const tx = p.t.replace(/D$/, ""), w = tx.length * 7 + 4, h = 13, cx = X(p.x), cy = Y(p.y);
    const op = [[cx - w / 2, cy - 22], [cx - w / 2, cy + 9], [cx + 9, cy - h / 2], [cx - w - 9, cy - h / 2]].map(([x, y]) => ({ x, y, w, h }));
    const b = op.find((o) => !choca(o)); if (!b) return; ocup.push(b);
    g += `<text x="${(b.x + w / 2).toFixed(1)}" y="${(b.y + 10).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)" pointer-events="none">${esc(tx)}</text>`;
  });
  box.innerHTML = g + "</svg>";
  box.querySelectorAll("[data-pt]").forEach((c) => (c.onclick = () => { const p = P.find((q) => q.t === c.dataset.pt); const tip = $("agCurvaTip");
    if (tip && p) tip.innerHTML = `<b>${esc(p.t)}</b> ${esc(p.n)} · TIR <b>${nf(p.y, 1)}%</b> · duration ${nf(p.x, 2)} · <button type="button" class="btn link" id="agCurvaVer">Ver ficha</button>`;
    const v = $("agCurvaVer"); if (v) v.onclick = () => detalle(p.t, true); }));
  // diferencia por ley: tabla compacta
  const T = analisisBonos(), par = {}; T.forEach((x) => { if (x.b.tipo === "Globales" || x.b.tipo === "Bonares") (par[x.a.serie] = par[x.a.serie] || {})[x.b.tipo] = x; });
  const fil = Object.values(par).filter((p) => p.Globales && p.Bonares).sort((a, b) => a.Globales.a.mod - b.Globales.a.mod);
  if ($("agBrecha")) $("agBrecha").innerHTML = fil.length ? `<h3 class="ag-h3">Ley Nueva York contra ley argentina</h3><p class="sub">Mismos pagos, distinta protección legal: cuánto más rinde el Bonar que su Global gemelo.</p>
    <div class="tbl-wrap" tabindex="0" role="region" aria-label="Diferencia de TIR por ley"><table class="mtab rf"><thead><tr><th>Plazo</th><th class="n">Global (NY)</th><th class="n">Bonar (AR)</th><th class="n">Diferencia</th></tr></thead><tbody>
    ${fil.map((p) => `<tr><td>${esc(p.Globales.b.n.replace("Global ", ""))}</td><td class="n">${pc1(p.Globales.a.tir)}</td><td class="n">${pc1(p.Bonares.a.tir)}</td><td class="n"><b>${nf((p.Bonares.a.tir - p.Globales.a.tir) * 100, 2)} pts</b></td></tr>`).join("")}</tbody></table></div>` : "";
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
  return `<section class="card" id="ag-renta"><div class="card-h"><div><h2>Simulador de renta en dólares</h2><span class="sub">para planear una compra: no se guarda en tu cartera</span></div></div>
    <p class="rf-para"><b>Para qué sirve:</b> elegí uno o más bonos u ON y escribí <b>cuántos dólares pondrías</b> en cada uno. Te muestra cuántos nominales comprarías, cuánto cobrarías cada mes (interés y devolución de capital), la TIR de todo junto y cuándo recuperás lo invertido. Con «Sugerir» arma una combinación que paga todos los meses.</p>
    <div id="agRentaF" class="rf-filas"></div><div class="row-btns"><button type="button" class="btn ghost sm" id="agRentaMas">+ Agregar otro</button><button type="button" class="btn link" id="agRentaMes">Sugerir una renta para todos los meses</button></div>
    <div id="agRentaR"><p class="sub">Elegí un bono u ON y escribí cuántos dólares pondrías.</p></div></section>`;
}
function rentaArmar(filas) {
  const box = $("agRentaF"); if (!box) return;
  const I = instrumentos(), opt = (sel) => `<option value="">Elegí…</option>${["Bonos del Estado", "BOPREAL (Banco Central)", "Obligaciones negociables"].map((g) => `<optgroup label="${g}">${I.filter((x) => x.g === g).map((x) => `<option value="${esc(x.t)}"${x.t === sel ? " selected" : ""}>${esc(x.t)} · ${esc(x.n)} · TIR ${pc1(x.a.tir)}</option>`).join("")}</optgroup>`).join("")}`;
  box.innerHTML = filas.map(([t, m], k) => `<div class="rf-fila"><select data-rt="${k}" aria-label="Bono u obligación negociable ${k + 1}">${opt(t)}</select><input inputmode="decimal" data-rm="${k}" placeholder="US$ a invertir" value="${esc(m || "")}" aria-label="Monto en dólares ${k + 1}"><button type="button" class="btn ghost sm" data-rq="${k}" aria-label="Quitar fila ${k + 1}">×</button></div>`).join("");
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
// calendario de cobros de un conjunto de posiciones [{ t, a (análisis), vn, monto }]
function calendario(pos) {
  const mes = {};
  pos.forEach((p) => p.a.fut.forEach((x) => { const k = x.f.slice(0, 7); mes[k] = mes[k] || { int: 0, am: 0, f: x.f, q: [] }; mes[k].int += (x.int * p.vn) / 100; mes[k].am += (x.am * p.vn) / 100; mes[k].q.push(p.t); }));
  const hoy = new Date(), M = [];
  for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + i, 1)), k = d.toISOString().slice(0, 7); M.push([k, mes[k] || { int: 0, am: 0, f: k + "-01", q: [] }]); }
  const total = Object.values(mes).reduce((s2, v) => s2 + v.int + v.am, 0), int12 = M.slice(0, 12).reduce((s2, [, v]) => s2 + v.int, 0), cob12 = M.slice(0, 12).filter(([, v]) => v.int + v.am > 0).length;
  const mx = Math.max(...M.map(([, v]) => v.int + v.am), 1);
  const html = `<div class="rf-cal" role="img" aria-label="Calendario de cobros de los próximos 24 meses">${M.map(([k, v]) => `<div class="rf-m${v.int + v.am ? "" : " rf-vacio"}" title="${MES[+k.slice(5) - 1]} ${k.slice(0, 4)}: interés ${usd(v.int, 2)} + capital ${usd(v.am, 2)}${v.q.length ? " · " + [...new Set(v.q)].join(", ") : ""}"><span class="rf-v">${v.int + v.am ? usd(v.int + v.am) : "—"}</span><i class="rf-b"><i class="rf-bi" style="height:${((v.int / mx) * 100).toFixed(1)}%"></i><i class="rf-ba" style="height:${((v.am / mx) * 100).toFixed(1)}%"></i></i><small>${MES[+k.slice(5) - 1]} ${k.slice(2, 4)}</small></div>`).join("")}</div>
    <div class="legend"><span><i style="background:var(--accent)"></i>Interés</span><span><i style="background:var(--pos)"></i>Devolución de capital</span></div>`;
  const prox = pos.flatMap((p) => p.a.fut.slice(0, 1).map((x) => ({ t: p.t, f: x.f, v: ((x.int + x.am) * p.vn) / 100 }))).sort((a, b) => (a.f < b.f ? -1 : 1))[0];
  const am12 = M.slice(0, 12).reduce((s2, [, v]) => s2 + v.am, 0);
  // cuándo lo cobrado (interés + capital) iguala lo invertido
  const inv = pos.reduce((s2, p) => s2 + (p.monto || 0), 0); let acum = 0, recupera = null;
  if (inv > 0) for (const k of Object.keys(mes).sort()) { acum += mes[k].int + mes[k].am; if (acum >= inv) { recupera = mes[k].f; break; } }
  return { html, total, int12, cob12, prox, am12, recupera };
}
function renta() {
  const box = $("agRentaR"); if (!box) return;
  setTimeout(() => { const b = $("agRentaYa"); if (!b) return; b.onclick = () => {
    const I = Object.fromEntries(instrumentos().map((x) => [x.t, x]));
    const nuevos = rentaFilas().map(([t, m]) => ({ x: I[t], monto: parseFloat(String(m || "").replace(/\./g, "").replace(",", ".")) })).filter((p) => p.x && p.monto > 0).map((p) => ({ t: p.x.t, vn: Math.round((p.monto / p.x.p) * 100), pc: p.x.p }));
    const L = misBonos().filter((b2) => !nuevos.some((n) => n.t === b2.t)).concat(nuevos);
    guardarB(L); misBonosArmar(); misBonosCalc();
    $("agRentaYaMsg").textContent = `Listo: ${nuevos.map((n) => `${n.t} (${nf(n.vn, 0)} nominales)`).join(", ")} en «Tus bonos y ON» y en Mi cartera.`;
  }; }, 0);
  const I = Object.fromEntries(instrumentos().map((x) => [x.t, x])), F = rentaFilas();
  const pos = F.map(([t, m]) => ({ x: I[t], monto: parseFloat(String(m || "").replace(/\./g, "").replace(",", ".")) })).filter((p) => p.x && p.monto > 0).map((p) => ({ t: p.x.t, a: p.x.a, monto: p.monto, vn: (p.monto / p.x.p) * 100 }));
  if (!pos.length) { box.innerHTML = `<p class="sub">Elegí un bono u ON y escribí cuántos dólares pondrías.</p>`; return; }
  const inv = pos.reduce((s2, p) => s2 + p.monto, 0), tir = tirCartera(pos), C = calendario(pos), { total, int12, cob12 } = C;
  const { am12, recupera } = C;
  box.innerHTML = `<div class="rf-tiles"><div><span>Invertís</span><b>${usd(inv)}</b></div><div><span>TIR de todo junto</span><b>${pc1(tir)}</b></div>
    <div><span>Cobrás por mes en promedio</span><b class="pos">${usd((int12 + am12) / 12)}</b><small>interés + capital, próximos 12 meses</small></div><div><span>Solo intereses</span><b>${usd(int12 / 12)} por mes</b><small>${usd(int12)} en 12 meses</small></div>
    <div><span>Meses con cobro</span><b>${cob12} de 12</b></div><div><span>Cobrás en total</span><b>${usd(total)}</b><small>hasta el último vencimiento</small></div>
    <div><span>Recuperás lo invertido</span><b>${recupera ? fd(recupera).slice(3) : "—"}</b><small>cuando lo cobrado iguala lo puesto</small></div></div>
    <h3 class="ag-h3">Tus cobros mes a mes</h3>${C.html}
    <div class="row-btns"><button type="button" class="btn ghost sm" id="agRentaYa">Ya los compré: pasarlos a «Tus bonos y ON»</button><span class="msg" id="agRentaYaMsg" aria-live="polite"></span></div>
    <p class="note">Nominales que comprarías: ${pos.map((p) => `${esc(p.t)} ${nf(p.vn, 0)}`).join(" · ")}. ${cob12 < 12 ? "Para cobrar todos los meses, sumá instrumentos que paguen en los meses vacíos (o tocá «Sugerir una renta para todos los meses»). " : ""}Los bonos del Estado devuelven el capital en cuotas: por eso «cobrás por mes» es bastante más que «solo intereses» (parte de lo que cobrás es tu propia plata que vuelve). Cálculo con el precio de ahora, sin comisiones; los meses de pago marcados con * en la tabla de ON son estimados.</p>`;
}
// ---------- renta fija en pesos: LECAP y BONCAP (tasa fija, pagan todo al vencimiento) ----------
function letrasAnalisis() { const liq = liquidacion(); return (A.letras || []).filter((l) => !(l.tem < 0.005)).map((l) => letra(l, l.p, liq)).filter((x) => x && x.tem > 0.003 && x.tem < 0.15).sort((a, b) => a.dias - b.dias); }
function letrasHTML() {
  const L = letrasAnalisis(); if (!L.length) return "";
  const pf = (A.plazoFijo || [])[0], inf = (A.inflacion || []).slice(-1)[0], mej = L.reduce((m, x) => (x.tem > m.tem ? x : m), L[0]);
  const pfm = pf ? pf.tna / 100 / 12 : null, infm = inf ? inf[1] / 100 : null;
  const comp = `<div class="rf-tiles"><div><span>Mejor LECAP / BONCAP (${esc(mej.t)})</span><b class="pos">${pc1(mej.tem)} por mes</b></div>${pfm != null ? `<div><span>Plazo fijo (mejor banco)</span><b>${pc1(pfm)} por mes</b></div>` : ""}${infm != null ? `<div><span>Última inflación (${fd(inf[0]).slice(3)})</span><b>${pc1(infm)} por mes</b></div>` : ""}</div>
    ${pfm != null && infm != null ? `<p class="sub">${mej.tem > infm ? `La mejor letra <b class="pos">le gana a la última inflación</b> por ${nf((mej.tem - infm) * 100, 2)} puntos por mes` : `La mejor letra <b class="neg">rinde menos que la última inflación</b>`} y ${mej.tem > pfm ? `<b class="pos">rinde más que el plazo fijo</b>` : `<b class="neg">rinde menos que el plazo fijo</b>`}. Si la inflación de los próximos meses baja, una tasa fija de hoy queda mejor; si sube, queda peor.</p>` : ""}`;
  return `<section class="card" id="ag-pesos"><div class="card-h"><div><h2>Renta fija en pesos</h2><span class="sub">LECAP y BONCAP (tasa fija), CER (inflación) y dollar linked · en vivo</span></div></div>
    ${comp}
    <div class="tbl-wrap" tabindex="0" role="region" aria-label="Tabla de LECAP y BONCAP"><table class="mtab rf"><thead><tr><th>Letra</th><th class="n">Vence</th><th class="n">Días</th><th class="n">Precio</th><th class="n">Pago final</th><th class="n">TEM</th><th class="n">TNA</th><th class="n">TEA</th></tr></thead><tbody>
    ${L.map((x) => `<tr><td><b>${esc(x.t)}</b><small class="sub"> ${x.t[0] === "S" ? "LECAP" : "BONCAP"}</small></td><td class="n">${fd(x.venc)}</td><td class="n">${x.dias}</td><td class="n">$ ${nf(x.precio, 2)}</td><td class="n">$ ${nf(x.vf, 2)}</td><td class="n"><b>${pc1(x.tem)}</b></td><td class="n">${pc1(x.tna)}</td><td class="n">${pc1(x.tea)}</td></tr>`).join("")}</tbody></table></div>
    <p class="rf-para"><b>Calculadora:</b> escribí cuántos pesos pondrías y elegí una letra: te dice cuánto cobrás al vencimiento y cuánto ganás, para comparar con un plazo fijo.</p>
    <div class="rf-calc"><label>Si invertís $ <input inputmode="decimal" id="agLetM" value="${esc(LS.get("ag.letm") || "1.000.000")}" aria-label="Monto en pesos a invertir"></label><label>en <select id="agLetT" aria-label="Letra">${L.map((x) => `<option value="${esc(x.t)}"${x.t === (LS.get("ag.lett") || mej.t) ? " selected" : ""}>${esc(x.t)} (vence ${fd(x.venc)})</option>`).join("")}</select></label><div id="agLetR"></div></div>
    ${cerDlHTML(L)}
    <details class="fold rf-ayuda"><summary><span>¿Qué es cada dato?</span></summary><ul>
      <li><b>Bonos CER</b> (TZX…): ajustan por inflación. La <b>TIR real</b> es lo que ganás por encima de la inflación. <b>Inflación que espera el mercado</b>: la que tendría que haber para que una LECAP y un CER del mismo plazo rindan lo mismo; si creés que va a ser mayor, conviene el CER.</li>
      <li><b>Dollar linked</b> (D…): pagan en pesos lo que valen sus dólares al tipo de cambio oficial mayorista. <b>Devaluación que espera el mercado</b>: la suba del dólar oficial que empata con una LECAP del mismo plazo; si creés que el dólar va a subir más, conviene el dollar linked.</li>
      <li><b>LECAP</b> (empiezan con S) y <b>BONCAP</b> (con T): letras y bonos del Tesoro en pesos a tasa fija. No pagan nada en el medio: al vencimiento cobrás el "pago final" cada 100 nominales.</li>
      <li><b>TEM</b>: lo que ganás por mes, ya capitalizado. Es la tasa para comparar con la inflación mensual y con el plazo fijo.</li>
      <li><b>TNA</b>: la tasa anual "de cartel", como la del plazo fijo. <b>TEA</b>: lo que ganás en un año reinvirtiendo.</li></ul></details>
    <p class="note">Pago final calculado con la tasa que publica ArgentinaDatos; las tasas se recalculan con el precio de BYMA de cada minuto (data912). Liquidación contado. No es una recomendación.</p></section>`;
}
// bonos CER cero cupón y letras dollar linked, comparados con la LECAP de plazo más parecido
function cerDlHTML(L) {
  const liq = liquidacion(), dias = (v) => Math.round((new Date(v + "T12:00:00Z") - new Date(liq + "T12:00:00Z")) / 864e5);
  const par = (d) => L.length ? L.reduce((m, x) => (Math.abs(x.dias - d) < Math.abs(m.dias - d) ? x : m), L[0]) : null;
  const C = (A.uva ? (A.cer || []) : []).filter((b) => b.p > 5 && b.base > 0).map((b) => { const d = dias(b.venc), vt = (100 * A.uva) / b.base; if (!(d > 0)) return null; const r = Math.pow(vt / b.p, 365 / d) - 1, l = par(d); return { ...b, d, vt, r, l, inf: l ? Math.pow((1 + l.tea) / (1 + r), 1 / 12) - 1 : null }; }).filter(Boolean);
  const T = (A.a3500 ? (A.dl || []) : []).filter((b) => b.p > 0).map((b) => { const d = dias(b.venc), pu = b.p / A.a3500; if (!(d > 0)) return null; const r = Math.pow(100 / pu, 365 / d) - 1, l = par(d); return { ...b, d, pu, r, l, dev: l ? Math.pow((1 + l.tea) / (1 + r), 1 / 12) - 1 : null }; }).filter(Boolean);
  if (!C.length && !T.length) return "";
  const tab = (titulo, ayuda, cab, filas, aria) => filas ? `<h3 class="ag-h3">${titulo}</h3><p class="sub">${ayuda}</p><div class="tbl-wrap" tabindex="0" role="region" aria-label="${aria}"><table class="mtab rf"><thead><tr>${cab}</tr></thead><tbody>${filas}</tbody></table></div>` : "";
  return tab("Bonos CER (ajustan por inflación)", "TIR real: lo que ganás por encima de la inflación. A la derecha, la inflación mensual que espera el mercado hasta ese plazo.",
      `<th>Bono</th><th class="n">Vence</th><th class="n">Precio</th><th class="n">Valor ajustado</th><th class="n">TIR real</th><th class="n">Inflación esperada</th>`,
      C.map((x) => `<tr><td><b>${esc(x.t)}</b></td><td class="n">${fd(x.venc)}</td><td class="n">$ ${nf(x.p, 2)}</td><td class="n">$ ${nf(x.vt, 2)}</td><td class="n"><b class="${cls(x.r)}">${pc1(x.r)}</b></td><td class="n">${x.inf != null ? pc1(x.inf) + " por mes" : "—"}</td></tr>`).join(""), "Tabla de bonos CER")
    + tab("Dollar linked (ajustan por el dólar oficial)", `Dólar oficial mayorista: $ ${nf(A.a3500, 2)}. Tasa en dólares: lo que ganás además de la suba del dólar oficial. A la derecha, la devaluación mensual que espera el mercado.`,
      `<th>Letra</th><th class="n">Vence</th><th class="n">Precio</th><th class="n">En US$ oficiales</th><th class="n">Tasa en US$</th><th class="n">Devaluación esperada</th>`,
      T.map((x) => `<tr><td><b>${esc(x.t)}</b></td><td class="n">${fd(x.venc)}</td><td class="n">$ ${nf(x.p, 0)}</td><td class="n">US$ ${nf(x.pu, 2)}</td><td class="n"><b class="${cls(x.r)}">${pc1(x.r)}</b></td><td class="n">${x.dev != null ? pc1(x.dev) + " por mes" : "—"}</td></tr>`).join(""), "Tabla de letras dollar linked");
}
function letrasCalc() {
  const box = $("agLetR"); if (!box) return;
  const m = parseFloat(String($("agLetM").value || "").replace(/\./g, "").replace(",", ".")), x = letrasAnalisis().find((y) => y.t === $("agLetT").value);
  LS.set("ag.letm", $("agLetM").value); if (x) LS.set("ag.lett", x.t);
  if (!(m > 0) || !x) { box.innerHTML = ""; return; }
  const cobras = (m / x.precio) * x.vf;
  box.innerHTML = `<p class="rf-res">El ${fd(x.venc)} cobrás <b class="pos">$ ${nf(cobras, 0)}</b>: ganás <b>$ ${nf(cobras - m, 0)}</b> (${pc1(x.directa)} en ${x.dias} días, ${pc1(x.tem)} por mes).</p>`;
}
// ---------- tus bonos y ON: lo que ya tenés (nominales), con su valor en vivo y tu calendario de cobros real ----------
const uidB = () => (window.__auth && window.__auth.uid) || "anon";
function misBonos() { try { const v = JSON.parse(LS.get("cc.bonos." + uidB()) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
// los bonos "de mercado" (en pesos, letras, ON fuera de la lista: vienen del archivo del broker) no están en el editor de arriba:
// se conservan siempre al guardar lo que se edita ahí
const conMercado = (L) => L.filter((b) => b.t && b.vn > 0 && !b.g).concat(misBonos().filter((b) => b.g && !L.some((x) => x.t === b.t)));
const guardarB = (L) => (window.__bonosGuardar ? window.__bonosGuardar(L) : LS.set("cc.bonos." + uidB(), JSON.stringify(L)));
function guardarMisBonos(L) { guardarB(conMercado(L)); if (window.__pushActivo && window.__pushActivo() && window.__pushResinc) window.__pushResinc(); }
function misBonosHTML() {
  if (!instrumentos().length) return "";
  return `<section class="card" id="ag-mis"><div class="card-h"><div><h2>Tus bonos y ON</h2><span class="sub">los que ya tenés: se suman a Mi cartera</span></div></div>
    <p class="rf-para"><b>Para qué sirve:</b> registrar los bonos y ON que <b>ya tenés</b>. Elegí el bono y escribí cuántos <b>nominales</b> tenés (en tu broker figura como "cantidad" o "VN") y, si querés, a cuánto los compraste cada 100 nominales. Te muestra cuánto valen hoy, tu ganancia, el próximo cobro y el calendario de pagos. Si importás el archivo de tu broker, se cargan solos.</p>
    <div id="agMisF" class="rf-filas"></div><div class="row-btns"><button type="button" class="btn ghost sm" id="agMisMas">+ Agregar bono u ON</button></div>
    <div id="agMisR"></div><div id="agMisM"></div>
    <details class="fold" id="agMisPes"><summary><span>Agregar un bono, letra u ON en pesos (DICP, TX28, S29E7…)</span></summary>
      <p class="sub">Escribí el código como figura en tu broker. Se valúa con su precio de hoy en BYMA.</p>
      <div class="rf-fila rf-fila3"><input id="agPesT" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Código (ej. DICP)" aria-label="Código del bono"><input id="agPesV" inputmode="decimal" placeholder="Nominales" aria-label="Nominales"><input id="agPesP" inputmode="decimal" placeholder="Compra $ c/100 (opcional)" aria-label="Precio de compra cada 100 nominales, opcional"><button type="button" class="btn ghost sm" id="agPesGo">Agregar</button></div>
      <div class="msg" id="agPesMsg" aria-live="polite"></div>
    </details>
    <p class="note">Se guardan en tu cuenta (y en este dispositivo). Con los avisos activados (Inicio → Avisos) te avisamos el día antes de cada cobro.</p></section>`;
}
function misBonosArmar() {
  const box = $("agMisF"); if (!box) return;
  const I = instrumentos(), L0 = misBonos().filter((b) => !b.g), L = L0.length ? L0 : [{ t: "", vn: "" }];
  const opt = (sel) => `<option value="">Elegí…</option>${["Bonos del Estado", "BOPREAL (Banco Central)", "Obligaciones negociables"].map((g) => `<optgroup label="${g}">${I.filter((x) => x.g === g).map((x) => `<option value="${esc(x.t)}"${x.t === sel ? " selected" : ""}>${esc(x.t)} · ${esc(x.n)}</option>`).join("")}</optgroup>`).join("")}`;
  box.innerHTML = L.map((b, k) => `<div class="rf-fila rf-fila3"><select data-mt="${k}" aria-label="Bono u ON ${k + 1}">${opt(b.t)}</select><input inputmode="decimal" data-mv="${k}" placeholder="Nominales (VN)" value="${b.vn ? esc(b.vn) : ""}" aria-label="Nominales ${k + 1}"><input inputmode="decimal" data-mp="${k}" placeholder="Compra US$ (opcional)" value="${b.pc ? esc(b.pc) : ""}" aria-label="Precio de compra cada 100 nominales ${k + 1}"><button type="button" class="btn ghost sm" data-mq="${k}" aria-label="Quitar ${k + 1}">×</button></div>`).join("");
  const num = (v) => parseFloat(String(v || "").replace(/\./g, "").replace(",", "."));
  const leer = () => [...box.querySelectorAll(".rf-fila")].map((f) => ({ t: f.querySelector("select").value, vn: num(f.querySelector("[data-mv]").value), pc: num(f.querySelector("[data-mp]").value) || null }));
  box.querySelectorAll("select,input").forEach((e) => e.addEventListener(e.tagName === "SELECT" ? "change" : "change", () => { guardarMisBonos(leer()); misBonosCalc(); }));
  box.querySelectorAll("input").forEach((e) => e.addEventListener("input", () => { LS.set("cc.bonos." + uidB(), JSON.stringify(conMercado(leer()))); misBonosCalc(); })); // mientras escribís, solo en el dispositivo; al terminar (change) se guarda en la cuenta
  box.querySelectorAll("[data-mq]").forEach((b) => (b.onclick = () => { const f = leer(); f.splice(+b.dataset.mq, 1); guardarMisBonos(f); misBonosArmar(); misBonosCalc(); }));
  const mas = $("agMisMas"); if (mas) mas.onclick = () => { const k = box.querySelectorAll(".rf-fila").length, f = document.createElement("div"); f.innerHTML = `<div class="rf-fila rf-fila3"><select data-mt="${k}" aria-label="Bono u ON ${k + 1}">${opt("")}</select><input inputmode="decimal" data-mv="${k}" placeholder="Nominales (VN)" aria-label="Nominales ${k + 1}"><input inputmode="decimal" data-mp="${k}" placeholder="Compra US$ (opcional)" aria-label="Precio de compra cada 100 nominales ${k + 1}"><button type="button" class="btn ghost sm" data-mq="${k}" aria-label="Quitar ${k + 1}">×</button></div>`; const fila = f.firstElementChild; box.appendChild(fila);
    fila.querySelectorAll("select,input").forEach((e) => e.addEventListener("change", () => { guardarMisBonos(leer()); misBonosCalc(); }));
    fila.querySelector("[data-mq]").onclick = () => { fila.remove(); guardarMisBonos(leer()); misBonosCalc(); }; };
}
// ---------- bonos de mercado (en pesos, letras, CER, ON en pesos…) ----------
// Precio en vivo de todo lo que cotiza en BYMA (data912), una vez por visita.
let VIVOB = null, VIVOB_T = 0;
// se vuelve a pedir cada 3 minutos, así Mi cartera sigue al mercado mientras está abierto
const vivoBonos = () => (VIVOB && Date.now() - VIVOB_T < 3 * 60e3 ? VIVOB : ((VIVOB_T = Date.now()), (VIVOB = Promise.all(["arg_bonds", "arg_notes", "arg_corp"].map((k) => fetch("https://data912.com/live/" + k).then((r) => (r.ok ? r.json() : [])).catch(() => [])))
  .then((Ls) => { const o = {}; Ls.forEach((L) => (Array.isArray(L) ? L : []).forEach((x) => { if (x && x.symbol && x.c > 0) o[x.symbol] = { p: x.c, ch: x.pct_change }; })); return o; }))));
const mepHoy = () => { const d = (A.dolares || []).find((x) => x.casa === "bolsa"); return d && d.v > 0 ? d.v : null; };
// lo que sabemos de cada uno: letras y CER de la solapa (vencimiento, tasa), o el tipo por el código
function infoMercado(t) {
  const f = [...(A.letras || []), ...(A.cer || []), ...(A.dl || [])].find((x) => x.t === t);
  if (f) return { venc: f.venc, tea: f.tea, tipo: (A.cer || []).includes(f) ? "Bono CER (ajusta por inflación)" : (A.dl || []).includes(f) ? "Dólar linked" : "Letra en pesos (tasa fija)" };
  return { tipo: /O$/.test(t) ? "Obligación negociable en pesos" : /^(TZX|TX|DICP|PARP|CUAP|TC)/.test(t) ? "Bono CER (ajusta por inflación)" : /^(S|T|X)\d{2}[A-Z]\d$/.test(t) ? "Letra en pesos" : /^(BPO|BA\d|BB\d|BC\d|BD\d)/.test(t) ? "BOPREAL en pesos" : "Bono" };
}
async function posMercado() {
  const G = misBonos().filter((b) => b.g && b.vn > 0); if (!G.length) return [];
  const V = await vivoBonos(), mep = mepHoy();
  return G.map((b) => { const v = V[b.t], p = v ? v.p : null, mon = b.mon || "ARS", monto = p ? (b.vn * p) / 100 : null, costo = b.pc ? (b.vn * b.pc) / 100 : null;
    const usdV = monto == null ? null : mon === "USD" ? monto : mep ? monto / mep : null;
    return { ...b, mon, p, ch: v ? v.ch : null, monto, costo, usdV, info: infoMercado(b.t) }; });
}
const enMon = (x, mon, d = 0) => (x == null ? "—" : mon === "USD" ? usd(x, d) : "$ " + nf(x, d));
function filaMercado(x) {
  const r = x.costo && x.monto ? x.monto / x.costo - 1 : null;
  return `<li class="mb-fila"><div class="mb-n"><b translate="no">${esc(x.t)}</b><span>${esc(x.info.tipo)}${x.info.venc ? ` · vence ${fd(x.info.venc)}` : ""}${x.info.tea ? ` · TEA ${pc1(x.info.tea)}` : ""}</span></div><div class="mb-q"><span>${nf(x.vn, 0)} nominales a ${x.p ? enMon(x.p, x.mon, 2) : "sin precio hoy"}</span>${x.pc ? `<span>compra ${enMon(x.pc, x.mon, 2)}</span>` : ""}</div><div class="mb-v"><b>${enMon(x.monto, x.mon)}</b>${x.mon === "ARS" && x.usdV ? `<span class="sub">≈ ${usd(x.usdV)} MEP</span>` : ""}${r != null ? `<span class="${cls(r)}">${r > 0 ? "+" : ""}${pc1(r)}${x.mon === "ARS" ? " en pesos" : ""}</span>` : ""}</div></li>`;
}
function pesosArmar() {
  const b = $("agPesGo"); if (!b || b._ok) return; b._ok = true;
  const num = (v) => parseFloat(String(v || "").replace(/\./g, "").replace(",", "."));
  b.onclick = async () => {
    const t = String($("agPesT").value || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), vn = num($("agPesV").value), pc = num($("agPesP").value);
    const msg = (x, c) => { $("agPesMsg").className = "msg " + (c || ""); $("agPesMsg").textContent = x; };
    if (!t) return msg("Escribí el código del bono.", "err");
    if (!(vn > 0)) return msg("Escribí cuántos nominales tenés.", "err");
    msg("Buscando " + t + " en BYMA…");
    const V = await vivoBonos(), v = V[t];
    if (!v) return msg(`No encontré ${t} cotizando hoy en BYMA. Revisá el código (si es un bono en dólares, elegilo en la lista de arriba).`, "err");
    const mon = v.p > 1000 ? "ARS" : /[DC]$/.test(t) ? "USD" : "ARS";
    const L = misBonos().filter((x) => x.t !== t).concat([{ t, vn, ...(pc > 0 ? { pc } : {}), g: 1, mon }]);
    guardarB(L);
    ["agPesT", "agPesV", "agPesP"].forEach((id) => ($(id).value = ""));
    msg(`Listo: ${t} agregado (${nf(vn, 0)} nominales). También aparece en Mi cartera.`, "ok");
    mercadoCalc();
  };
}
async function mercadoCalc() {
  pesosArmar();
  const box = $("agMisM"); if (!box) return;
  const P = await posMercado();
  if (!P.length) { box.innerHTML = ""; return; }
  const tot = P.reduce((s2, x) => s2 + (x.usdV || 0), 0);
  box.innerHTML = `<h3 class="ag-h3">Bonos, letras y ON a precio de mercado</h3><p class="sub">Vinieron del archivo de tu broker. Se valúan con su último precio en BYMA${mepHoy() ? `; los en pesos se pasan al MEP de hoy (${"$ " + nf(mepHoy(), 0)})` : ""}. En total ≈ <b>${usd(tot)}</b>.</p>
    <ul class="mb-lista">${P.map((x) => filaMercado(x).replace("</li>", `<button type="button" class="btn ghost sm mb-quitar" data-mgq="${esc(x.t)}" aria-label="Quitar ${esc(x.t)}">×</button></li>`)).join("")}</ul>`;
  box.querySelectorAll("[data-mgq]").forEach((b) => (b.onclick = () => { guardarB(misBonos().filter((x) => x.t !== b.dataset.mgq)); mercadoCalc(); }));
}
function misBonosCalc() {
  mercadoCalc();
  const box = $("agMisR"); if (!box) return;
  const I = Object.fromEntries(instrumentos().map((x) => [x.t, x]));
  const pos = misBonos().filter((b) => I[b.t] && b.vn > 0).map((b) => ({ t: b.t, a: I[b.t].a, vn: b.vn, monto: (b.vn * I[b.t].p) / 100, costo: b.pc ? (b.vn * b.pc) / 100 : null }));
  if (!pos.length) { box.innerHTML = `<p class="sub">Elegí un bono u ON y escribí cuántos nominales tenés.</p>`; return; }
  const val = pos.reduce((s2, p) => s2 + p.monto, 0), cos = pos.every((p) => p.costo) ? pos.reduce((s2, p) => s2 + p.costo, 0) : null, c = calendario(pos), tir = tirCartera(pos);
  box.innerHTML = `<div class="rf-tiles"><div><span>Valen hoy</span><b>${usd(val)}</b></div>${cos ? `<div><span>Resultado (sin cupones cobrados)</span><b class="${cls(val - cos)}">${usd(val - cos)}</b></div>` : ""}<div><span>Próximo cobro</span><b>${c.prox ? fd(c.prox.f).slice(0, 5) + " · " + usd(c.prox.v) : "—"}</b></div><div><span>Intereses próximos 12 meses</span><b class="pos">${usd(c.int12)}</b></div><div><span>TIR al precio de hoy</span><b>${pc1(tir)}</b></div></div>
    <h3 class="ag-h3">Tu calendario de cobros</h3>${c.html}`;
}

function tasas() {
  const inf = (A.inflacion || []).slice(-12), pf = A.plazoFijo || [];
  if (!inf.length && !pf.length) return "";
  const tna = pf.length ? pf[0].tna : null, mensual = tna ? tna / 12 : null, ult = inf.length ? inf[inf.length - 1][1] : null;
  const mx = Math.max(...inf.map((x) => x[1]), mensual || 0, 0.1);
  return `<section class="card" id="ag-tasas"><div class="card-h"><h2>Inflación y plazo fijo</h2><span class="sub">¿le gana el plazo fijo a la inflación?</span></div>
    ${ult != null && mensual != null ? `<p class="ag-res">El mejor plazo fijo paga <b>${nf(tna, 1)} % anual</b> (≈ <b>${nf(mensual, 2)} % por mes</b>). La última inflación mensual fue <b>${nf(ult, 1)} %</b>: ${mensual > ult ? `<span class="pos">el plazo fijo le gana por ${nf(mensual - ult, 2)} puntos por mes</span>` : `<span class="neg">el plazo fijo pierde contra la inflación por ${nf(ult - mensual, 2)} puntos por mes</span>`}.</p>` : ""}
    ${inf.length ? `<div class="ag-bars" role="img" aria-label="Inflación mensual de los últimos ${inf.length} meses">${inf.map(([f, v]) => `<div class="ag-bar${mensual ? (v > mensual ? " sobre" : " bajo") : ""}"><span class="ag-bv">${nf(v, 1)}</span><i style="height:calc((100% - 34px) * ${(v / mx).toFixed(3)})"></i><small>${["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"][+f.slice(5, 7) - 1]}</small></div>`).join("")}${mensual ? `<div class="ag-line" style="bottom:calc(17px + (100% - 48px) * ${(mensual / mx).toFixed(3)})"><span>plazo fijo ${nf(mensual, 2)} %/mes</span></div>` : ""}</div>` : ""}
    ${inf.length && mensual ? `<div class="legend ag-ley"><span><i style="background:color-mix(in srgb, var(--neg) 75%, transparent)"></i>la inflación le ganó al plazo fijo</span><span><i style="background:color-mix(in srgb, var(--accent) 70%, transparent)"></i>el plazo fijo le ganó</span><span><i class="ag-ley-pf"></i>plazo fijo: ${nf(mensual, 2)} % por mes</span></div>` : ""}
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
    <p class="ag-det-p"><b>${esBono ? "US$ " + nf(x.p) : pesos(x.p)}</b> <span class="${cls(x.ch)}">${pc(x.ch)} hoy</span></p>${x.emisor ? `<p class="sub">${esc(x.emisor)} · vence el ${fd(x.venc)} · interés: ${esc(x.interes_txt || "—")} · amortización: ${esc(x.amort_txt || "—")}${x.frec_est ? " · <b>meses de pago estimados</b> (la ficha no los informa)" : ""}${x.amort_est ? " · <b>fechas de las cuotas de capital estimadas</b> (la ficha dice cuántas cuotas, no cuándo: se suponen anuales hasta el vencimiento)" : ""}</p>` : ""}${a ? fichaPro(x, a) : x.emisor ? `<p class="note">No se pudo armar el cronograma de esta ON con la ficha de BYMA (${esc(x.motivo || "")}), así que no se calcula la TIR.</p>` : ""}
    <div id="agDetG"><p class="sub">Cargando…</p></div>
    ${!esBono ? `<div class="row-btns"><button type="button" class="btn ghost" data-fund="${esc(x.t)}.BA">Fundamentales y lectura rápida</button>${x.adr ? `<button type="button" class="btn primary" data-graf="${esc(x.adr)}">Ver ${esc(x.adr)} en dólares (Wall Street)</button>` : ""}</div>` : ""}</div>`;
  dlg.querySelector("[data-cerrar]").onclick = () => dlg.close();
  const ok = dlg.querySelector("#agTirOk"); if (ok && a) ok.onclick = () => {
    const v = parseFloat(String(dlg.querySelector("#agTirObj").value || "").replace(",", ".")) / 100, m = dlg.querySelector("#agTirMsg");
    if (!(v > -0.5 && v < 2)) { m.textContent = "Escribí la TIR en %, por ejemplo 12,5."; return; }
    const p = precioA(a.t, v, a.liq); if (!(p > 0)) { m.textContent = "No se pudo calcular el precio para esa TIR."; return; }
    // TIR más baja = precio más alto: el aviso salta cuando el precio supera (o baja de) el que corresponde a esa TIR
    const al = { t: a.t, c: v < a.tir ? ">" : "<", p: +p.toFixed(2), tir: +(v * 100).toFixed(2) }, uid = (window.__auth && window.__auth.uid) || "anon";
    let L = []; try { L = JSON.parse(LS.get("cc.palert." + uid) || "[]") || []; } catch (e) { L = []; }
    L = L.filter((x) => !(x.t === al.t && x.tir === al.tir)).concat([al]).slice(-30); LS.set("cc.palert." + uid, JSON.stringify(L));
    if (window.__pushResinc) window.__pushResinc();
    m.textContent = `Listo: te avisamos cuando ${a.t} llegue a ${nf(al.tir, 2)} % de TIR (precio US$ ${nf(al.p, 2)}).` + (window.__pushActivo && window.__pushActivo() ? "" : " Activá los avisos en Inicio → Avisos para recibirlo en el celular.");
  };
  dlg.querySelectorAll("[data-graf],[data-fund]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  if (!dlg.open) dlg.showModal();
  if (a) { fichaProCablear(dlg, x, a); return; }
  const s = await serie(sim);
  grafico($("agDetG"), [{ n: sim, c: "#7cc4f5", d: s || [] }], { fmt: (v) => (esBono ? "US$ " + nf(v) : "$ " + nf(v, v > 1000 ? 0 : 2)), titulo: "Precio de " + sim, rango: "6M" });
}

// ---------- ficha profesional de un bono (como las terminales de renta fija) ----------
// Datos (técnicos y variaciones por período) + solapas: Gráficos (precio, TIR, paridad, duration con todo el
// historial), Sensibilidad (precio ±10 % → TIR), Desarrollo (todos los pagos), Simulador (cuánto cobrás con N
// láminas) y Emisión. El historial sale de data912 (desde 2021) o, si no responde, del guardado de la app.
const HIST = {};
const historial = (t) => HIST[t] || (HIST[t] = fetch("https://data912.com/historical/bonds/" + encodeURIComponent(t)).then((r) => (r.ok ? r.json() : null))
  .then((v) => (Array.isArray(v) && v.length > 20 && v[0].date ? v.filter((x) => x.c > 0).map((x) => [x.date, +x.c]) : null)).catch(() => null)
  .then((h) => h || serie(t)).then((h) => (Array.isArray(h) ? h : [])));
const liqDe = (d) => liquidacion(new Date(d + "T12:00:00Z"));
function fichaPro(x, a) {
  const tipo = x.emisor ? "Obligación negociable" : /^BP/.test(x.t) ? "BOPREAL (Banco Central)" : "Soberano";
  const dato = (l, v, id) => `<div><span>${l}</span><b${id ? ` id="${id}"` : ""}>${v}</b></div>`;
  const per = [["sem", "Semana"], ["mes", "Mes"], ["sml", "Semestre"], ["ytd", "1° de enero"], ["ano", "Año"]];
  return `<div class="bf-datos">
      <div class="bf-col">${dato("Símbolo", esc(x.t))}${dato("Emisor", esc(x.emisor || (tipo === "Soberano" ? "República Argentina" : tipo === "BOPREAL (Banco Central)" ? "Banco Central" : "—")))}${dato("Tipo", esc(tipo))}${dato("Ley", esc(a.ley))}${dato("Mercado", "BYMA")}${dato("Moneda", "US$")}${dato("Volumen", x.vol ? nf(x.vol, 0) : "—")}${dato("Precio", "US$ " + nf(a.precio, 2))}${dato("Variación", `<span class="${cls(x.ch)}">${pc(x.ch)}</span>`)}</div>
      <div class="bf-col">${dato("Valor técnico", nf(a.vt, 2))}${dato("Valor residual", nf(a.residual, 2) + "%")}${dato("Paridad", pc1(a.paridad))}${dato("TIR", pc1(a.tir))}${dato("Duration Macaulay", nf(a.mac, 2))}${dato("Duration modificada", nf(a.mod, 2))}${dato("Convexidad", nf(a.conv, 2))}${dato("Interés corrido", nf(a.corrido, 3))}${dato("Cupón", nf(a.tasa * 100, 3) + "%")}</div>
      <div class="bf-col">${per.map(([k, l]) => dato(l + " TIR", "…", "bfT" + k)).join("")}${per.map(([k, l]) => dato(l + " precio", "…", "bfP" + k)).join("")}</div>
    </div>
    <div class="rf-alerta"><label>Avisame cuando la TIR llegue a <input inputmode="decimal" id="agTirObj" placeholder="${nf(a.tir * 100 + (a.tir > 0.1 ? -1 : 1), 1)}" aria-label="TIR objetivo en por ciento"> %</label><button type="button" class="btn ghost sm" id="agTirOk">Avisame</button><span class="msg" id="agTirMsg" aria-live="polite"></span></div>
    <div class="bf-tabs" role="tablist" aria-label="Detalle del bono">${[["gra", "Gráficos"], ["sen", "Sensibilidad"], ["des", "Desarrollo"], ["sim", "Simulador"], ["emi", "Emisión"]].map(([k, l], i) => `<button type="button" role="tab" data-bft="${k}" aria-selected="${i === 0}">${l}</button>`).join("")}</div>
    <div class="bf-p" data-bfp="gra"><div class="bf-g4"><div><h3 class="bf-h">Precio</h3><div id="bfGP"><p class="sub">Cargando historial…</p></div></div><div><h3 class="bf-h">TIR</h3><div id="bfGT"></div></div><div><h3 class="bf-h">Paridad</h3><div id="bfGR"></div></div><div><h3 class="bf-h">Duration Macaulay</h3><div id="bfGD"></div></div></div></div>
    <div class="bf-p" data-bfp="sen" hidden>${sensibilidadHTML(a)}</div>
    <div class="bf-p" data-bfp="des" hidden>${desarrolloHTML(a)}</div>
    <div class="bf-p" data-bfp="sim" hidden><div class="bf-sim"><label>Nominales (láminas VN) <input id="bfVN" inputmode="decimal" value="1000"></label><span class="sub">o</span><label>Quiero invertir US$ <input id="bfUSD" inputmode="decimal" placeholder="ej. 5000"></label></div><div id="bfSimR"></div></div>
    <div class="bf-p" data-bfp="emi" hidden>${emisionHTML(x, a, tipo)}</div>`;
}
function sensibilidadHTML(a) {
  const filas = []; for (let k = 10; k >= -10; k--) { const p = a.precio * (1 + k / 100), b = analizar(a.t, p, a.liq); if (b) filas.push({ k, p, tir: b.tir, v: b.tir / a.tir - 1 }); }
  return `<div class="tbl-wrap"><table class="mtab bf-t"><thead><tr><th class="n">Precio</th><th class="n">Variación precio</th><th class="n">TIR</th><th class="n">Variación TIR</th></tr></thead><tbody>
    ${filas.map((f) => `<tr${f.k === 0 ? ' class="bf-hoy"' : ""}><td class="n">${nf(f.p, 2)}</td><td class="n">${nf(f.k, 2)}%</td><td class="n">${nf(f.tir * 100, 2)}</td><td class="n ${cls(-f.v)}">${f.k === 0 ? "0,00%" : (f.v > 0 ? "+" : "") + nf(f.v * 100, 2) + "%"}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">Si el bono sube, su TIR baja (y al revés). Cuanto más larga la duration (${nf(a.mod, 2)}), más se mueve el precio cuando cambia la tasa.</p>`;
}
function desarrolloHTML(a) {
  const F = flujos(a.serie);
  return `<div class="tbl-wrap bf-scroll"><table class="mtab bf-t"><thead><tr><th>Fecha</th><th class="n">Valor residual</th><th class="n">Interés</th><th class="n">Capital</th><th class="n">Cupón</th></tr></thead><tbody>
    ${F.map((f) => `<tr class="${f.f <= a.liq ? "bf-pago" : a.prox && f.f === a.prox.f ? "bf-hoy" : ""}"><td>${f.f}</td><td class="n">${nf(f.res, 2)}</td><td class="n">${nf(f.int, 2)}</td><td class="n">${nf(f.am, 2)}</td><td class="n"><b>${nf(f.int + f.am, 2)}</b></td></tr>`).join("")}</tbody></table></div>
    <p class="note">Cada 100 nominales originales, en dólares. En gris, los pagos que ya se hicieron; resaltado, el próximo.</p>`;
}
function emisionHTML(x, a, tipo) {
  const F = flujos(a.serie), fila = (l, v) => `<tr><th>${l}</th><td>${v}</td></tr>`;
  return `<div class="tbl-wrap"><table class="mtab bf-emi"><tbody>
    ${fila("Emisor", esc(x.emisor || (tipo === "Soberano" ? "República Argentina" : "Banco Central de la República Argentina")))}${fila("Tipo", esc(tipo))}${fila("Ley", esc(a.ley))}
    ${x.clase ? fila("Clase", esc(x.clase)) : ""}${fila("Emisión", esc(fd(x.emision || "2020-09-04")))}${fila("Vencimiento", fd(a.venc))}
    ${fila("Interés", esc(x.interes_txt || "Escalonado (step-up), pagadero cada 6 meses (9 de enero y 9 de julio)"))}${fila("Amortización", esc(x.amort_txt || `En cuotas: ${F.filter((f) => f.am > 0).length} pagos de capital desde el ${fd((F.find((f) => f.am > 0) || {}).f || a.venc)}`))}
    ${x.isin ? fila("ISIN", esc(x.isin)) : ""}${fila("Moneda de pago", "Dólares")}${fila("Pagos que quedan", String(a.fut.length))}${fila("Cobrás en total (c/100)", "US$ " + nf(a.cobra, 2))}
    </tbody></table></div>`;
}
function simular(dlg, a) {
  const num = (v) => parseFloat(String(v || "").replace(/\./g, "").replace(",", "."));
  const vnI = dlg.querySelector("#bfVN"), usI = dlg.querySelector("#bfUSD"), out = dlg.querySelector("#bfSimR");
  const pintar = (vn) => {
    if (!(vn > 0)) { out.innerHTML = `<p class="sub">Escribí cuántos nominales o cuántos dólares.</p>`; return; }
    const inv = (vn * a.precio) / 100, f = a.fut.map((p) => ({ f: p.f, int: (p.int * vn) / 100, am: (p.am * vn) / 100 })), tot = f.reduce((s2, p) => s2 + p.int + p.am, 0);
    out.innerHTML = `<div class="rf-tiles"><div><span>Invertís hoy</span><b>US$ ${nf(inv, 2)}</b></div><div><span>Cobrás en total</span><b class="pos">US$ ${nf(tot, 2)}</b></div><div><span>Ganancia al vencimiento</span><b class="${cls(tot - inv)}">US$ ${nf(tot - inv, 2)}</b></div><div><span>TIR</span><b>${pc1(a.tir)}</b></div></div>
      <div class="tbl-wrap bf-scroll"><table class="mtab bf-t"><thead><tr><th>Fecha</th><th class="n">Interés</th><th class="n">Capital</th><th class="n">Total</th></tr></thead><tbody>${f.map((p) => `<tr><td>${fd(p.f)}</td><td class="n">${nf(p.int, 2)}</td><td class="n">${nf(p.am, 2)}</td><td class="n"><b>${nf(p.int + p.am, 2)}</b></td></tr>`).join("")}</tbody></table></div>
      <p class="note">${nf(vn, 0)} nominales a US$ ${nf(a.precio, 2)} cada 100. Sin comisiones ni impuestos; supone que el emisor paga todo en fecha.</p>`;
  };
  vnI.oninput = () => { usI.value = ""; pintar(num(vnI.value)); };
  usI.oninput = () => { const u = num(usI.value); const vn = u > 0 ? Math.floor((u / a.precio) * 100) : 0; if (vn) vnI.value = String(vn); pintar(vn); };
  pintar(num(vnI.value));
}
async function fichaProCablear(dlg, x, a) {
  dlg.querySelectorAll("[data-bft]").forEach((b) => (b.onclick = () => {
    dlg.querySelectorAll("[data-bft]").forEach((y) => y.setAttribute("aria-selected", String(y === b)));
    dlg.querySelectorAll("[data-bfp]").forEach((p) => { p.hidden = p.dataset.bfp !== b.dataset.bft; });
    if (b.dataset.bft === "gra") window.dispatchEvent(new Event("resize"));
  }));
  simular(dlg, a);
  const h = await historial(x.t); if (!dlg.open) return;
  if (!h.length) { dlg.querySelector("#bfGP").innerHTML = `<p class="sub">Sin historial para ${esc(x.t)}.</p>`; return; }
  // TIR, paridad y duration de cada día (con la liquidación de ese día); hasta ~500 puntos
  const paso = Math.max(1, Math.ceil(h.length / 500)), M = [];
  h.forEach(([d, c], i) => { if (i % paso && i !== h.length - 1) return; const b = analizar(x.t, c, liqDe(d)); if (b) M.push([d, c, b.tir, b.paridad, b.mac]); });
  const ser = (j, col) => [{ n: x.t, c: col, d: M.map((m) => [m[0], m[j]]) }];
  grafico(dlg.querySelector("#bfGP"), ser(1, "#7cc4f5"), { fmt: (v) => nf(v, 2), titulo: "Precio", rango: "Todo", alto: 170 });
  grafico(dlg.querySelector("#bfGT"), ser(2, "#f5b942").map((s2) => ({ ...s2, d: s2.d.map(([d, v]) => [d, v * 100]) })), { fmt: (v) => nf(v, 1) + "%", titulo: "TIR", rango: "Todo", alto: 170 });
  grafico(dlg.querySelector("#bfGR"), ser(3, "#2ee59d").map((s2) => ({ ...s2, d: s2.d.map(([d, v]) => [d, v * 100]) })), { fmt: (v) => nf(v, 1) + "%", titulo: "Paridad", rango: "Todo", alto: 170 });
  grafico(dlg.querySelector("#bfGD"), ser(4, "#b18cff"), { fmt: (v) => nf(v, 2), titulo: "Duration Macaulay", rango: "Todo", alto: 170 });
  // variaciones por período (precio y TIR), contra hoy
  const hoyD = M[M.length - 1][0], atras = (dias) => { const lim = new Date(new Date(hoyD) - dias * 864e5).toISOString().slice(0, 10); let r = null; for (const m of M) { if (m[0] <= lim) r = m; else break; } return r; };
  const ytd = () => { const lim = hoyD.slice(0, 4) + "-01-01"; let r = null; for (const m of M) { if (m[0] < lim) r = m; else break; } return r; };
  const ref = { sem: atras(7), mes: atras(30), sml: atras(182), ytd: ytd(), ano: atras(365) };
  for (const k in ref) {
    const r = ref[k], eT = dlg.querySelector("#bfT" + k), eP = dlg.querySelector("#bfP" + k);
    if (!r) { if (eT) eT.textContent = "—"; if (eP) eP.textContent = "—"; continue; }
    const vT = a.tir / r[2] - 1, vP = a.precio / r[1] - 1;
    if (eT) { eT.textContent = (vT > 0 ? "+" : "") + nf(vT * 100, 2) + "%"; eT.className = cls(-vT); }
    if (eP) { eP.textContent = (vP > 0 ? "+" : "") + nf(vP * 100, 2) + "%"; eP.className = cls(vP); }
  }
}

// ficha de renta fija de un bono: datos, sensibilidad y flujo de fondos
function fichaBono(a) {
  const k = [["TIR", pc1(a.tir)], ["Paridad", pc1(a.paridad)], ["Valor técnico", nf(a.vt, 2)], ["Interés corrido", nf(a.corrido, 3)], ["Valor residual", nf(a.residual, 2) + "%"], ["Cupón actual", nf(a.tasa * 100, 3) + "% anual"],
    ["Duration modificada", nf(a.mod, 2)], ["Convexidad", nf(a.conv, 1)], ["Vida promedio", nf(a.vida, 1) + " años"], ["Rendimiento corriente", pc1(a.rendCorriente)], ["Vencimiento", fd(a.venc)], ["Cobrás en total", "US$ " + nf(a.cobra, 2)]];
  const sens = [-0.02, -0.01, -0.005, 0.005, 0.01, 0.02].map((d) => { const p = precioA(a.t, a.tir + d, a.liq); return { d, p, v: p / a.precio - 1 }; });
  const fut = a.fut.slice(0, 40), mx = Math.max(...fut.map((x) => x.int + x.am), 0.01);
  return `<div class="rf-k">${k.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join("")}</div>
    <div class="rf-alerta"><label>Avisame cuando la TIR llegue a <input inputmode="decimal" id="agTirObj" placeholder="${nf(a.tir * 100 + (a.tir > 0.1 ? -1 : 1), 1)}" aria-label="TIR objetivo en por ciento"> %</label><button type="button" class="btn ghost sm" id="agTirOk">Crear aviso</button><span id="agTirMsg" class="sub"></span></div>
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
  const todasLetras = [].concat(Array.isArray(notas) ? notas : [], Array.isArray(bon) ? bon : []); if (todasLetras.length) { byma(todasLetras, A.letras || []); byma(todasLetras, A.cer || []); byma(todasLetras, A.dl || []); }
  if (Array.isArray(dol)) { const my = dol.find((x) => x.casa === "mayorista"); if (my && numV(my.venta)) A.a3500 = numV(my.venta); }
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
    const ae = document.activeElement; if (ae && (ae.closest && (ae.closest("#ag-renta") || ae.closest("#ag-pesos") || ae.closest("#ag-mis") || ae.id === "agOnQ" || ae.id === "agCedQ"))) { if (await enVivo()) { renta(); onsTabla(); letrasCalc(); misBonosCalc(); } return; }
    if (await enVivo()) render(); else { const e = $("agVivo"); if (e && VIVO) e.textContent = horaVivo(); }
  }, 60_000);
}
// "deslizar hacia abajo para actualizar" (app.js): con la solapa abierta, también se piden ya los datos de Argentina
document.addEventListener("actualizado", async () => { const pan = $("p-arg"); if (!pan || pan.hidden || !A) return; if (await enVivo()) render(); });
const horaVivo = () => `en vivo · ${VIVO.toLocaleTimeString((window.LOC || "es-AR"), { hour: "2-digit", minute: "2-digit", hour12: false })} h`;

// ---------- armado ----------
// sub-solapas de Argentina (así no queda todo en una sola página)
const AG_SUBS = [["res", "Resumen"], ["acc", "Acciones"], ["usd", "Bonos US$"], ["on", "ON"], ["pes", "En pesos"], ["mia", "Mi renta"]];
const agSub = () => { const k = LS.get("ag.sub"); return AG_SUBS.some(([x]) => x === k) ? k : "res"; };
function mostrarSub(k) {
  LS.set("ag.sub", k);
  document.querySelectorAll("[data-ags]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.ags === k)));
  document.querySelectorAll("[data-agp]").forEach((p) => { p.hidden = p.dataset.agp !== k; });
  if (k === "usd") curva();
  if (k === "acc") accCompletar();
  const nav = document.querySelector(".ag-subnav"); if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: "start" });
}
async function render() {
  const box = $("agBox"); if (!box || $("p-arg").hidden) return;
  if (!A) { box.innerHTML = `<p class="sub">Cargando el mercado argentino…</p>`; await cargar(); if (A) await enVivo(); }
  relojVivo();
  if (!RAT) RAT = await ratiosP();
  if (A && HACC) statsAcc();
  if (!A) { box.innerHTML = `<section class="card"><h2>Todavía no hay datos del mercado argentino</h2><p class="sub">Se actualizan solos durante la rueda de BYMA (de 11 a 17 h). Probá de nuevo en un rato.</p></section>`; return; }
  box.innerHTML = `<div class="ini-top"><h1>Argentina</h1><p class="sub">Dólar, riesgo país, Merval, acciones y bonos · ${VIVO ? `<span class="ag-vivo"><i aria-hidden="true"></i><span id="agVivo">${horaVivo()}</span></span>` : `actualizado ${esc(new Date(A.actualizado.replace("Z", ":00Z")).toLocaleString((window.LOC || "es-AR"), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }))} h`}</p></div>
    <nav class="subnav ag-subnav" role="tablist" aria-label="Secciones de Argentina">${AG_SUBS.map(([k, l]) => `<button type="button" role="tab" data-ags="${k}" aria-selected="${k === agSub()}">${l}</button>`).join("")}</nav>
    <div class="ag-p" data-agp="res"${agSub() === "res" ? "" : " hidden"}>${tiras()}
    <div class="ini-grid"><div class="ini-col">
      ${dolares()}${cedearHTML()}
      <section class="card" id="ag-riesgo"><div class="card-h"><h2>Riesgo país</h2><span class="sub">puntos básicos (pb): cuanto más bajo, mejor</span></div><div id="agGRp"></div></section>
    </div><div class="ini-col">
      <section class="card" id="ag-merval"><div class="card-h"><h2>${A.mervalFuente === "panel" ? "Panel líder" : "Merval"}</h2><div class="seg-p" role="group" aria-label="Moneda del Merval"><button type="button" data-mm="ars" aria-pressed="${(LS.get("ag.mm") || "ars") === "ars"}">En pesos</button><button type="button" data-mm="usd" aria-pressed="${LS.get("ag.mm") === "usd"}">En dólares CCL</button></div></div><div id="agGMer"></div></section>
      ${tasas()}${noticias()}
    </div></div></div>
    <div class="ag-p" data-agp="acc"${agSub() === "acc" ? "" : " hidden"}><div id="agAccX">${HACC ? accExtra() : `<section class="card"><p class="sub">Calculando el mercado de acciones…</p></section>`}</div>${panel()}</div>
    <div class="ag-p" data-agp="usd"${agSub() === "usd" ? "" : " hidden"}>${bonos()}${curvaHTML()}</div>
    <div class="ag-p" data-agp="on"${agSub() === "on" ? "" : " hidden"}>${onsHTML()}</div>
    <div class="ag-p" data-agp="pes"${agSub() === "pes" ? "" : " hidden"}>${letrasHTML()}</div>
    <div class="ag-p" data-agp="mia"${agSub() === "mia" ? "" : " hidden"}>${misBonosHTML()}${rentaHTML()}</div>
    <p class="note">Fuentes: <a href="https://dolarapi.com" target="_blank" rel="noopener noreferrer">DolarApi</a>, <a href="https://argentinadatos.com" target="_blank" rel="noopener noreferrer">ArgentinaDatos</a>, <a href="https://data912.com" target="_blank" rel="noopener noreferrer">data912</a> y Yahoo Finance. Dólares, acciones, bonos y riesgo país se actualizan solos cada minuto mientras mirás esta solapa (BYMA puede tener unos minutos de demora). No es una recomendación de inversión.</p>`;
  cablear(box);
  if (agSub() === "acc") { if (HACC) accGrafico(); accCompletar(); }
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
  box.querySelectorAll("[data-ags]").forEach((b) => (b.onclick = () => mostrarSub(b.dataset.ags)));
  box.querySelectorAll("[data-agf]").forEach((b) => (b.onclick = () => fichaAg(b.dataset.agf)));
  box.querySelectorAll("[data-pv]").forEach((b) => (b.onclick = () => { LS.set("ag.panel", b.dataset.pv); render(); }));
  box.querySelectorAll("[data-bt]").forEach((b) => (b.onclick = () => { LS.set("ag.bonos", b.dataset.bt); render(); }));
  box.querySelectorAll("[data-mm]").forEach((b) => (b.onclick = () => { LS.set("ag.mm", b.dataset.mm); render(); }));
  box.querySelectorAll("[data-ord]").forEach((b) => (b.onclick = () => { ORD = b.dataset.ord; render(); }));
  box.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => detalle(b.dataset.acc, false)));
  box.querySelectorAll("[data-fnd]").forEach((b) => (b.onclick = () => window.__irA && window.__irA(b.dataset.fnd, "fund")));
  box.querySelectorAll("[data-bono]").forEach((b) => (b.onclick = () => detalle(b.dataset.bono, true)));
  box.querySelectorAll("[data-capa]").forEach((b) => (b.onclick = () => { let on = capasOn(); on = on.includes(b.dataset.capa) ? on.filter((x) => x !== b.dataset.capa) : on.concat(b.dataset.capa); LS.set("ag.capas", JSON.stringify(on)); b.setAttribute("aria-pressed", String(on.includes(b.dataset.capa))); curva(); }));
  box.querySelectorAll("[data-ordb]").forEach((b) => (b.onclick = () => { ORDB = b.dataset.ordb; LS.set("ag.ordb", ORDB); render(); }));
  const q = $("agOnQ"); if (q) q.addEventListener("input", () => { FILTRO_ON = q.value; onsTabla(); });
  const cq = $("agCedQ"); if (cq) cq.addEventListener("input", () => { cedQ = cq.value; cedTabla(); });
  const cf = $("agCedF"); if (cf) cf.addEventListener("toggle", () => { cedAbierto = cf.open; });
  pintarCedear();
  curva(); onsTabla(); rentaArmar(rentaFilas()); renta(); misBonosArmar(); misBonosCalc();
  ["agLetM", "agLetT"].forEach((id) => { const e = $(id); if (e) e.addEventListener(id === "agLetT" ? "change" : "input", letrasCalc); }); letrasCalc();
}
window.__argentina = render;
window.__argDatos = () => cargar().then(() => A);
window.__argMisBonos = () => { if ($("agMisF")) { misBonosArmar(); misBonosCalc(); } }; // cuando llegan bonos de la cuenta
// "Tus bonos y ON" también en Mi cartera (los que cargaste a mano o vinieron en el archivo de tu broker)
window.__misBonosCartera = () => cargar().then(async () => {
  const I = Object.fromEntries(instrumentos().map((x) => [x.t, x]));
  const pos = misBonos().filter((b) => !b.g && I[b.t] && b.vn > 0).map((b) => ({ t: b.t, n: I[b.t].n, g: I[b.t].g, p: I[b.t].p, a: I[b.t].a, vn: b.vn, pc: b.pc || null, monto: (b.vn * I[b.t].p) / 100, costo: b.pc ? (b.vn * b.pc) / 100 : null }));
  const PM = await posMercado();
  if (!pos.length && !PM.length) return null;
  // todo a dólar CCL (la base del resto de la cartera): los bonos en dólares cotizan al MEP; los en pesos, ÷ CCL
  const dol = (c) => { const d = (A.dolares || []).find((x) => x.casa === c); return d && d.v > 0 ? d.v : null; };
  const mep = dol("bolsa"), ccl = dol("contadoconliqui");
  const aCCL = (x, mon) => (x == null ? null : mon === "ARS" ? (ccl ? x / ccl : null) : mep && ccl ? (x * mep) / ccl : x);
  const c = pos.length ? calendario(pos) : null, tir = pos.length ? tirCartera(pos) : null;
  const V = await vivoBonos();
  const fila = (x, mon) => {
    const r = x.costo && x.monto ? x.monto / x.costo - 1 : null, gan = x.costo && x.monto ? x.monto - x.costo : null;
    const cho = V[x.t] && isFinite(V[x.t].ch) ? V[x.t].ch / 100 : null;
    const prox = x.a && x.a.fut && x.a.fut[0] ? x.a.fut[0].f : null, venc = (x.a && x.a.venc) || (x.info && x.info.venc) || null;
    const tipo = mon === "ARS" ? (x.info ? x.info.tipo : "En pesos") : x.g === "Obligaciones negociables" ? "Obligación negociable · en dólares" : x.g === "BOPREAL (Banco Central)" ? "BOPREAL · en dólares" : "Bono en dólares";
    const p = mon === "ARS" ? x.p : x.p, M = (v, d = 0) => enMon(v, mon, d);
    return `<div class="prow pc bono ${r > 0 ? "gana" : r < 0 ? "pierde" : ""}"><div class="av av-b" aria-hidden="true">${esc(x.t.slice(0, 4))}</div>
      <div><span class="ptk" translate="no">${esc(x.t)}</span><div class="pnm">${esc(x.n ? x.n + " · " + tipo : tipo)}</div></div>
      <div class="pc-v"><b class="pc-val">${M(x.monto)}</b>${mon === "ARS" && x.usdV ? `<span class="pc-g sub">≈ ${usd(x.usdV)} MEP</span>` : ""}${r != null ? `<span class="pc-g ${cls(r)}">${gan != null ? (gan >= 0 ? "+" : "−") + M(Math.abs(gan)).replace("−", "") + " · " : ""}${r > 0 ? "+" : ""}${pc1(r)}</span>` : ""}</div>
      <div class="pc-info"><span class="pc-chip"><b>${nf(x.vn, 0)}</b> nominales</span>${cho != null ? `<span class="pc-chip">Hoy <b class="${cls(cho)}">${cho > 0 ? "+" : ""}${pc1(cho)}</b></span>` : ""}${x.a && x.a.tir != null ? `<span class="pc-chip">TIR <b>${pc1(x.a.tir)}</b></span>` : x.info && x.info.tea ? `<span class="pc-chip">TEA <b>${pc1(x.info.tea)}</b></span>` : ""}${prox ? `<span class="pc-chip">Próximo cobro <b>${fd(prox).slice(0, 5)}</b></span>` : ""}</div>
      <div class="pc-px"><span>${x.pc ? `Compraste a <b>${M(x.pc, 2)}</b>` : "Sin precio de compra"}</span><span class="pc-fl" aria-hidden="true">→</span><span>Hoy <b>${p ? M(p, 2) : "—"}</b></span></div>
      <div class="pdet"><span>precios cada 100 nominales${venc ? ` · vence ${fd(venc)}` : ""}</span></div></div>`;
  };
  const filas = pos.sort((x, y) => y.monto - x.monto).map((x) => fila(x, "USD")).concat(PM.sort((x, y) => (y.usdV || 0) - (x.usdV || 0)).map((x) => fila(x, x.mon)));
  const valCCL = pos.reduce((s2, x) => s2 + (aCCL(x.monto, "USD") || 0), 0) + PM.reduce((s2, x) => s2 + (aCCL(x.monto, x.mon) || 0), 0);
  const html = `<div id="miaBonos" class="plist-grupo"><div class="plist-h"><h3>Bonos, letras y ON</h3><span class="sub">${filas.length} ${filas.length === 1 ? "posición" : "posiciones"}${c && c.prox ? ` · próximo cobro ${fd(c.prox.f).slice(0, 5)} (${usd(c.prox.v)})` : ""}${c ? ` · intereses 12 meses ${usd(c.int12)}` : ""}${tir != null ? ` · TIR en dólares ${pc1(tir)}` : ""}</span></div>
    ${filas.join("")}
    ${c ? `<details class="fold"><summary><span>Calendario de cobros (bonos en dólares)</span></summary>${c.html}</details>` : ""}
    <div class="row-btns"><button type="button" class="btn ghost sm" data-ir-bonos>Agregar o editar en Argentina → Mi renta</button></div></div>`;
  return { html, valCCL, n: filas.length };
});

// en las tablas de bonos, ON y dólares, tocar cualquier parte de la fila abre la ficha del bono
document.addEventListener("click", (e) => {
  const tr = e.target.closest && e.target.closest("tr.rf-clk"); if (!tr || e.target.closest("button,a,input")) return;
  const b = tr.querySelector("[data-bono],[data-on],[data-agf]"); if (b) b.click();
});
