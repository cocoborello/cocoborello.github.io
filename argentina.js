// Solapa Argentina: lo que más mira el inversor local, con gráficos interactivos.
// Datos en data/argentina.json y data/arg/*.json (los arma el GitHub Action "Argentina", scripts/argentina.py).
import { mapaCalor } from "./mapacalor.js?v=202612011956";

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
const cargar = () => cargando || (cargando = fetch("data/argentina.json?v=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => (A = j)).catch(() => null).finally(() => { cargando = null; }));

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

function bonos() {
  const B = A.bonos || []; if (!B.length) return "";
  const tipo = LS.get("ag.bonos") || "Globales", L = B.filter((b) => b.tipo === tipo);
  return `<section class="card" id="ag-bonos"><div class="card-h"><h2>Bonos en dólares</h2><span class="sub">precio cada 100 nominales, en dólares (especie D)</span></div>
    <div class="seg-p" role="group" aria-label="Tipo de bono">${["Globales", "Bonares"].map((t) => `<button type="button" data-bt="${t}" aria-pressed="${t === tipo}">${t}</button>`).join("")}</div>
    <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Bono</th><th class="n">Precio</th><th class="n">Hoy</th><th class="n">Mes</th><th class="n">Volumen</th></tr></thead><tbody>
    ${L.map((b) => `<tr><td><button type="button" class="tkl" data-bono="${esc(b.t)}">${esc(b.t)}</button><small class="sub"> ${esc(b.n)}</small></td><td class="n">US$ ${nf(b.p)}</td><td class="n ${cls(b.ch)}">${pc(b.ch, 2)}</td><td class="n ${cls(b.m)}">${pc(b.m, 1)}</td><td class="n">${corto(b.vol)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">${tipo === "Globales" ? "Globales: ley de Nueva York." : "Bonares: ley argentina."} Tocá un bono para ver su precio en el tiempo. No es una recomendación de compra.</p></section>`;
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
  const x = (esBono ? A.bonos : A.panel).find((y) => y.t === sim); if (!x) return;
  let dlg = $("agDet");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "agDet"; dlg.className = "gcfg ag-det"; document.body.appendChild(dlg); dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); }
  dlg.innerHTML = `<div class="gcfg-in"><div class="gcfg-h"><h2>${esc(sim)} <small class="sub">${esc(x.n)}</small></h2><button type="button" class="btn ghost sm" data-cerrar aria-label="Cerrar">×</button></div>
    <p class="ag-det-p"><b>${esBono ? "US$ " + nf(x.p) : pesos(x.p)}</b> <span class="${cls(x.ch)}">${pc(x.ch)} hoy</span></p>
    <div id="agDetG"><p class="sub">Cargando…</p></div>
    ${!esBono ? `<div class="row-btns"><button type="button" class="btn ghost" data-fund="${esc(x.t)}.BA">Fundamentales y lectura rápida</button>${x.adr ? `<button type="button" class="btn primary" data-graf="${esc(x.adr)}">Ver ${esc(x.adr)} en dólares (Wall Street)</button>` : ""}</div>` : ""}</div>`;
  dlg.querySelector("[data-cerrar]").onclick = () => dlg.close();
  dlg.querySelectorAll("[data-graf],[data-fund]").forEach((b) => b.addEventListener("click", () => dlg.close()));
  if (!dlg.open) dlg.showModal();
  const s = await serie(sim);
  grafico($("agDetG"), [{ n: sim, c: "#7cc4f5", d: s || [] }], { fmt: (v) => (esBono ? "US$ " + nf(v) : "$ " + nf(v, v > 1000 ? 0 : 2)), titulo: "Precio de " + sim, rango: "6M" });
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
  const [dol, acc, bon, rp] = await Promise.all([
    jget("https://dolarapi.com/v1/dolares"), jget("https://data912.com/live/arg_stocks"),
    jget("https://data912.com/live/arg_bonds"), jget("https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo"),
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
  byma(acc, A.panel || []); byma(bon, A.bonos || []);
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
      ${panel()}${bonos()}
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
}
window.__argentina = render;
window.__argDatos = () => cargar().then(() => A);
