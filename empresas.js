// Cartera Nasper → Análisis → "Las empresas de la cartera": un gráfico limpio de cada empresa (sin indicadores),
// con una línea horizontal en el precio al que compró la Cartera Nasper, y debajo su análisis fundamental completo.
import { renderFundamental } from "./fundamental.js?v=202612032344";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fd = (f) => { const [y, m, d] = String(f).split("-"); return `${d}/${m}/${y.slice(2)}`; };
const usd = (v) => "US$ " + window.nfAR(v, 2, 2);
let cargando = null, chart = null;

function lib() {
  if (window.LightweightCharts) return Promise.resolve();
  return cargando || (cargando = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "vendor/lightweight-charts.js"; s.onload = ok; s.onerror = () => { cargando = null; ko(new Error("sin librería")); }; document.head.appendChild(s); }));
}
function tema() {
  const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
  return { bg: v("--surface"), txt: v("--mut"), grid: v("--grid") || "rgba(135,150,176,.14)", line: v("--line"), acc: v("--accent") || "#4c8dff" };
}

// E: entradas abiertas de la Cartera Nasper [{t, n, f, px}]
export function renderEmpresas(box, E) {
  const G = new Map();
  E.forEach((e) => { const g = G.get(e.t) || { t: e.t, n: e.n || e.t, c: [] }; g.c.push({ f: e.f, px: e.px }); G.set(e.t, g); });
  const L = [...G.values()];
  if (!L.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<section class="card emp">
    <div class="card-h"><h2>Las empresas de la cartera</h2><span class="sub">gráfico, precio de compra y fundamental</span></div>
    <div class="emp-tks" role="group" aria-label="Elegir empresa">${L.map((g, i) => `<button type="button" class="emp-tk" data-emp="${esc(g.t)}" aria-pressed="${i === 0}"><b>${esc(g.t)}</b><span>${esc(g.n)}</span></button>`).join("")}</div>
    <div class="emp-cab" data-k="cab"></div>
    <div class="emp-g" data-k="g" role="img"></div>
    <p class="note">Velas diarias del precio en EE. UU., en dólares. La línea punteada es el precio al que compró la Cartera Nasper.</p>
  </section>
  <div data-k="fund"></div>`;
  const elegir = (t) => {
    box.querySelectorAll("[data-emp]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.emp === t)));
    const g = G.get(t);
    grafico(box, g);
    renderFundamental(box.querySelector('[data-k="fund"]'), t);
  };
  box.querySelectorAll("[data-emp]").forEach((b) => (b.onclick = () => elegir(b.dataset.emp)));
  elegir(L[0].t);
}

async function grafico(box, g) {
  const el = box.querySelector('[data-k="g"]'), cab = box.querySelector('[data-k="cab"]');
  el.setAttribute("aria-label", `Gráfico de ${g.t} con el precio de compra de la Cartera Nasper`);
  let d;
  try {
    await lib();
    const r = await fetch(`data/velas/${encodeURIComponent(g.t)}.json?v=${new Date().toISOString().slice(0, 10)}`);
    if (!r.ok) throw new Error("sin velas");
    d = await r.json();
  } catch (e) { el.innerHTML = `<div class="empty">No se pudo cargar el gráfico de ${esc(g.t)}.</div>`; cab.innerHTML = ""; return; }
  const n = d.t.length, ult = d.c[n - 1];
  const prom = g.c.reduce((s, c) => s + c.px, 0) / g.c.length, r = ult / prom - 1;
  cab.innerHTML = `<div><span class="lbl">Precio hoy</span><b>${usd(ult)}</b></div>
    <div><span class="lbl">Compró a</span><b>${g.c.map((c) => usd(c.px)).join(" · ")}</b><small>${g.c.map((c) => fd(c.f)).join(" · ")}</small></div>
    <div><span class="lbl">Desde la compra</span><b class="${r >= 0 ? "pos" : "neg"}">${r >= 0 ? "+" : "−"}${window.nfAR(Math.abs(r) * 100, 1, 1)}%</b></div>`;
  if (chart) { chart.remove(); chart = null; }
  el.innerHTML = "";
  const LW = window.LightweightCharts, T = tema();
  chart = LW.createChart(el, {
    autoSize: true,
    layout: { background: { type: "solid", color: T.bg }, textColor: T.txt, fontFamily: "'Sofia Sans', system-ui, sans-serif", fontSize: 11, attributionLogo: false },
    grid: { vertLines: { visible: false }, horzLines: { color: T.grid } },
    rightPriceScale: { borderColor: T.line }, timeScale: { borderColor: T.line, rightOffset: 4 },
    handleScroll: true, handleScale: true,
    localization: { locale: window.LOC || "es-AR", dateFormat: "dd/MM/yy", priceFormatter: (v) => window.nfAR(v, 2, 2) },
  });
  const s = chart.addSeries(LW.CandlestickSeries, { upColor: "#2ee59d", downColor: "#ff6b81", borderVisible: false, wickUpColor: "#2ee59d", wickDownColor: "#ff6b81", priceLineVisible: false });
  s.setData(d.t.map((t, i) => ({ time: t, open: d.o[i], high: d.h[i], low: d.l[i], close: d.c[i] })));
  g.c.forEach((c) => s.createPriceLine({ price: c.px, color: T.acc, lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: `${window.LANG === "en" ? "Buy" : "Compra"} ${fd(c.f)}` }));
  // se ven los últimos 6 meses (y siempre la fecha de compra)
  const desde = new Date(Date.now() - 183 * 864e5).toISOString().slice(0, 10), f0 = g.c.map((c) => c.f).sort()[0];
  const ini = f0 < desde ? f0 : desde, i0 = Math.max(0, d.t.findIndex((t) => t >= ini));
  const rango = () => { try { chart.timeScale().setVisibleRange({ from: d.t[i0], to: d.t[n - 1] }); } catch (e) { /* gráfico ya cerrado */ } };
  rango();
  // si la solapa estaba oculta el gráfico mide 0: se vuelve a encuadrar la primera vez que tenga ancho
  if (!el.clientWidth) { const o = new ResizeObserver(() => { if (el.clientWidth) { o.disconnect(); requestAnimationFrame(rango); } }); o.observe(el); }
}
