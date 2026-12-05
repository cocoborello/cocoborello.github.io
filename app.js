// Nasper Capital — motor de cálculo, gráficos y solapas.
// Rendimiento ponderado en el tiempo (TWR): cada día, la variación de la cartera es la suma de lo que
// ganó o perdió cada posición dividida por lo que valían al empezar el día. Así las compras y ventas
// no distorsionan la curva. El S&P 500 se simula con la misma plata entrando y saliendo en las mismas fechas.

import { renderPro, alertasPropias } from "./pro.js?v=202612051436";
import { renderEmpresas } from "./empresas.js?v=202612051436";
import { abrirFicha, barras } from "./ficha.js?v=202612051436";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nfmt = (x, d = 1) => nfAR(Math.abs(x), d, d);
const sign = (x) => (x > 0 ? "+" : x < 0 ? "−" : "");
const pc = (x, d = 1) => (x == null || !isFinite(x) ? "—" : sign(x) + nfmt(x * 100, d) + "%");
const pcu = (x, d = 1) => (x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + nfmt(x * 100, d) + "%");
const pts = (x) => (x == null || !isFinite(x) ? "—" : sign(x) + nfmt(x * 100, 1) + " pts");
const dec = (x, d = 2) => (x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + nfmt(x, d));
// precios de mercado: se convierten a pesos si se elige, pero no se ocultan
const p2 = (x) => window.money(x, 2, { ocultable: false });
const fd = (d) => String(d).slice(0, 10).split("-").reverse().join("/");
const fds = (d) => { const [y, m, dd] = String(d).split("-"); return `${dd}/${m}/${y.slice(2)}`; };
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fmes = (d) => { const [y, m] = String(d).split("-"); return `${MES[+m - 1]} ${y.slice(2)}`; };
const cls = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
const days = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
const num = (x) => { x = String(x).trim(); return x.includes(",") ? parseFloat(x.replace(/\./g, "").replace(",", ".")) : parseFloat(x); };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const MAX = 6, RF = 0.04, TD = 252;

const SECT = {};
const addS = (s, l) => l.split(" ").forEach((t) => (SECT[t] = s));
addS("Tecnología", "AAPL MSFT NVDA AMD INTC AVGO TSM QCOM MU ORCL CRM ADBE SHOP PLTR MSTR");
addS("Comunicaciones", "GOOGL GOOG META NFLX SPOT DIS T VZ TEO");
addS("Consumo discrecional", "AMZN TSLA MELI BABA JD PDD MCD NKE SBUX");
addS("Consumo básico", "KO PEP WMT COST PG CRESY");
addS("Salud", "JNJ PFE MRK ABBV LLY UNH");
addS("Financieras", "PYPL COIN NU V MA JPM BAC GS C WFC BRK.B GGAL BMA SUPV BBAR XLF");
addS("Energía", "XOM CVX YPF TGS VIST XLE");
addS("Servicios públicos", "PAM CEPU EDN");
addS("Industria", "UBER BA CAT GE");
addS("Materiales", "LOMA");
addS("Inmobiliario", "IRS");
addS("Metales", "GLD SLV");
addS("ETF de índices", "SPY QQQ DIA IWM EEM EWZ ARKK IVV VOO VTI");
addS("Cripto", "IBIT ETHA FBTC GBTC");
addS("Tecnología", "IREN");
addS("Industria", "SPCX LMT RTX");

// ======================= MOTOR =======================
function makeAt(series) {
  return (t, d) => {
    const s = series[t];
    if (!s || !s.length || s[0][0] > d) return null;
    let lo = 0, hi = s.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= d) lo = m; else hi = m - 1; }
    return s[lo][1];
  };
}

// Dividendos por acción (fecha ex-dividendo → monto). cd(t, a, b) = suma de los cobrados con fecha en (a, b].
let DIVS = null, DIVON = LS.get("cc.div") !== "0", DIVM = [];
let DIVR = {}; // historia cruda de dividendos por acción (fecha ex, monto)
function setDivs(raw) {
  DIVS = {}; DIVR = raw || {};
  for (const t in raw || {}) { let acc = 0; const d = [], c = []; raw[t].forEach(([f, v]) => { acc += v; d.push(f); c.push(acc); }); DIVS[t] = { d, c }; }
}
// Proyección de dividendos de los próximos 12 meses: lo que cada empresa pagó en los últimos 12 meses,
// por las acciones que tenés hoy, repetido con la misma cadencia (el cobro llega ~2 semanas después de la fecha ex).
// Neto: en los CEDEAR se retiene un 30 % en EE. UU.
function proyDiv(A) {
  if (!A || !A.ab || !A.ab.length) return null;
  const hoy = today(), d0 = new Date(hoy + "T12:00:00Z"), hace = new Date(d0 - 365 * 864e5).toISOString().slice(0, 10);
  const meses = Array.from({ length: 12 }, (_, i) => { const x = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i, 1)); return x.toISOString().slice(0, 7); });
  const porMes = meses.map(() => 0), filas = [], prox = [];
  for (const g of groupLots(A.ab, false)) {
    const h = (DIVR[g.t] || []).filter(([f]) => f > hace && f <= hoy);
    if (!h.length || !(g.qty > 0)) continue;
    const anual = h.reduce((s2, [, v]) => s2 + v, 0) * g.qty;
    h.forEach(([f, v]) => {
      const cobro = new Date(new Date(f + "T12:00:00Z").getTime() + 379 * 864e5).toISOString().slice(0, 10); // +1 año +2 semanas
      const k = meses.indexOf(cobro.slice(0, 7)); if (k >= 0) porMes[k] += v * g.qty;
      prox.push({ t: g.t, f: cobro, usd: v * g.qty });
    });
    const cal = CAL && CAL.ev && CAL.ev[g.t];
    if (cal && cal.pago && cal.pago >= hoy && cal.div) prox.push({ t: g.t, f: cal.pago, usd: cal.div * g.qty, seguro: true });
    filas.push({ t: g.t, n: g.n, qty: g.qty, dps: anual / g.qty, anual, rend: g.v ? anual / (g.qty * g.v) : null, pagos: h.length });
  }
  if (!filas.length) return { anual: 0, porMes, meses, filas, prox: [] };
  const anual = filas.reduce((s2, x) => s2 + x.anual, 0), valor = A.ab.reduce((s2, x) => s2 + (x.e.q > 0 && x.c.v ? x.e.q * x.c.v : 0), 0);
  // si la empresa ya anunció el pago (calendario), ese dato manda sobre la estimación del mismo mes
  const vistos = new Set(), P = prox.filter((x) => x.f >= hoy).sort((a, b) => (b.seguro ? 1 : 0) - (a.seguro ? 1 : 0)).filter((x) => { const k = x.t + x.f.slice(0, 7); if (vistos.has(k)) return false; vistos.add(k); return true; }).sort((a, b) => (a.f < b.f ? -1 : 1));
  return { anual, neto: anual * 0.7, rend: valor ? anual / valor : null, porMes, meses, filas: filas.sort((a, b) => b.anual - a.anual), prox: P.slice(0, 6) };
}
function htmlProyDiv(P) {
  if (!P) return "";
  if (!P.filas.length) return `<h3>Lo que vas a cobrar</h3><p class="sub">Ninguna de tus empresas pagó dividendos en el último año.</p>`;
  const mx = Math.max(...P.porMes, 0.01), mes = (m) => ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][+m.slice(5, 7) - 1];
  return `<h3>Lo que vas a cobrar en los próximos 12 meses</h3>
    <div class="kpis k6 dv-k"><div class="kpi"><small>Por año (bruto)</small><b class="pos">${usd(P.anual)}</b><i>${P.rend != null ? pc(P.rend).replace("+", "") + " de lo que vale tu cartera" : ""}</i></div>
      <div class="kpi"><small>Neto aprox.</small><b>${usd(P.neto)}</b><i>con la retención del 30 %</i></div>
      <div class="kpi"><small>Por mes, en promedio</small><b>${usd(P.neto / 12)}</b><i>neto</i></div></div>
    <div class="dv-bars" role="img" aria-label="Dividendos estimados por mes">${P.porMes.map((v, i) => `<div class="dv-bar" title="${mes(P.meses[i])}: ${usd(v)} bruto"><span>${v > 0 ? window.money(v, 0) : ""}</span><i style="height:calc((100% - 34px) * ${(v / mx).toFixed(3)})"></i><small>${mes(P.meses[i])}</small></div>`).join("")}</div>
    ${P.prox.length ? `<p class="sub"><b>Próximos cobros:</b> ${P.prox.map((x) => `${esc(x.t)} ${fds(x.f)} (${usd(x.usd)}${x.seguro ? "" : ", estimado"})`).join(" · ")}</p>` : ""}
    <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Activo</th><th class="n">Por acción al año</th><th class="n">Rinde</th><th class="n">Te deja al año</th></tr></thead><tbody>
    ${P.filas.map((x) => `<tr><td><b>${esc(x.t)}</b><span class="h">${x.pagos} ${x.pagos === 1 ? "pago" : "pagos"} al año</span></td><td class="n s">${p2(x.dps)}</td><td class="n">${x.rend != null ? pc(x.rend).replace("+", "") : "—"}</td><td class="n pos">${usd(x.anual)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">Estimación con lo que pagó cada empresa en el último año: las empresas pueden subir, bajar o cortar sus dividendos.</p>`;
}
function cd(t, a, b) {
  if (!DIVS || !DIVS[t] || !(b > a)) return 0;
  const { d, c } = DIVS[t];
  const cum = (x) => { let lo = 0, hi = d.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m] <= x) { k = m; lo = m + 1; } else hi = m - 1; } return k < 0 ? 0 : c[k]; };
  return cum(b) - cum(a);
}

// ficha de "Hoy", "En el mes" y "En el año": cartera contra S&P y qué posiciones la movieron en ese período
function fichaPeriodo(x, f0, A, o) {
  const S = allSeries(), at = makeAt(S), hoyF = A.dates[A.dates.length - 1], por = {};
  A.ab.forEach(({ e, c }) => {
    const desdeF = e.f > f0 ? e.f : f0, p0 = e.f > f0 ? e.px : at(e.t, f0), p1 = c.v;
    if (!(p0 > 0) || !(p1 > 0)) return;
    const k = por[e.t] || (por[e.t] = { t: e.t, peso: 0, r: p1 / p0 - 1, nueva: e.f > f0 });
    k.peso += A.pond ? e.q * p1 : 1; if (desdeF > f0) k.nueva = true;
  });
  const L = Object.values(por), tot = L.reduce((s, k) => s + k.peso, 0) || 1;
  L.forEach((k) => { k.w = k.peso / tot; k.ap = k.w * k.r; });
  L.sort((a, b) => b.ap - a.ap);
  const dif = x.r - x.b, top = L.length > 10 ? L.slice(0, 5).concat(L.slice(-5)) : L;
  const mejor = L[0], peor = L[L.length - 1];
  const lect = `${dif >= 0 ? `<b class="pos">Le ganás al S&amp;P 500</b>` : `<b class="neg">Le perdés al S&amp;P 500</b>`} por ${nfmt(Math.abs(dif * 100))} puntos.${mejor && mejor.ap > 0 ? ` Lo que más sumó fue <b>${esc(mejor.t)}</b> (${pc(mejor.r)}).` : ""}${peor && peor.ap < 0 ? ` Lo que más restó fue <b>${esc(peor.t)}</b> (${pc(peor.r)}).` : ""}`;
  const graf = A.dates.indexOf(f0);
  abrirFicha({
    titulo: `${o.label === "Cartera" ? "Cartera Nasper" : o.label} · ${x.lab.toLowerCase()}`, valor: pc(x.r), valorCls: cls(x.r), sub: x.inicio ? "desde el inicio" : `desde el ${fds(f0)}`,
    cuerpo: barras([{ l: o.label, v: x.r, txt: pc(x.r), cl: "car", vc: cls(x.r) }, { l: "S&P 500", v: x.b, txt: pc(x.b), cl: "spy" }]),
    lectura: lect,
    extra: (L.length ? `<h3>Qué la movió</h3><p class="sub">Cuánto subió o bajó cada posición abierta en el período${L.length > 10 ? " (las 5 que más sumaron y las 5 que más restaron)" : ""}${A.pond ? "; el orden es por lo que aportó según su peso" : ""}.</p>
      ${barras(top.map((k) => ({ l: k.t + (k.nueva ? " *" : ""), v: k.r, txt: pc(k.r), vc: cls(k.r) })))}${L.some((k) => k.nueva) ? `<p class="note">* Comprada dentro del período: cuenta desde la compra.</p>` : ""}` : "")
      + (graf >= 0 && A.dates.length - graf > 3 ? `<h3>Cómo vino en el período</h3><div class="chart small" data-fch tabindex="0" aria-label="Cartera contra S&amp;P 500 en el período"><svg role="img"></svg><div class="tip" hidden></div></div>` : ""),
    pie: `Precios en dólares al ${fds(hoyF)}. Las posiciones vendidas no se muestran.`,
    alAbrir: (d) => { const box = d.querySelector("[data-fch]"); if (!box) return; const P0 = A.P[graf], B0 = A.B[graf];
      lineChart(box, { dates: A.dates.slice(graf), fmt: (v, dd) => pc(v, dd), series: [{ name: "S&P 500", v: A.B.slice(graf).map((v) => v / B0 - 1), color: "var(--spy)", w: 1.75 }, { name: o.label, v: A.P.slice(graf).map((v) => v / P0 - 1), color: "var(--accent)", w: 2.5, area: true }] }); ro.observe(box); },
  });
}

function analyze(entradas, S, hoy, div = DIVON) {
  const at = makeAt(S);
  const pond = entradas.length > 0 && entradas.every((e) => e.q > 0);
  const E = entradas.map((e) => {
    const fin = e.pv != null, fe = fin ? e.fv : hoy, v = fin ? e.pv : at(e.t, fe), s0 = at("SPY", e.f), s1 = at("SPY", fe);
    const dps = cd(e.t, e.f, fe), dS = div ? cd("SPY", e.f, fe) : 0;
    return { e, c: { fin, fe, v, dps, r: v != null ? (v + (div ? dps : 0)) / e.px - 1 : null, rs: s0 && s1 ? (s1 + dS) / s0 - 1 : null, A: pond ? e.q * e.px : 1, V: null } };
  });
  const out = { E, ab: E.filter((x) => !x.c.fin), ce: E.filter((x) => x.c.fin), pond, dates: [], P: [], B: [], rp: [], rb: [], inv: [], ok: false };
  if (!entradas.length || !S.SPY || !S.SPY.length) return out;

  const f0 = entradas.map((e) => e.f).sort()[0];
  const spy = S.SPY;
  let k0 = spy.findIndex(([d]) => d >= f0);
  if (k0 < 0) return out;
  if (k0 > 0) k0--; // día base, antes de la primera compra
  const grid = [];
  for (let k = k0; k < spy.length && spy[k][0] <= hoy; k++) grid.push(spy[k][0]);
  if (grid.length < 1) return out;

  const lots = E.map((x) => {
    const e = x.e;
    const fvEff = e.pv != null ? (grid.find((d) => d >= e.fv) || grid[grid.length - 1]) : null;
    return { x, e, A: x.c.A, s0: at("SPY", e.f), fvEff, pP: null, pB: null, done: false };
  });
  let cp = 1, cb = 1;
  grid.forEach((d) => {
    let nP = 0, dP = 0, nB = 0, dB = 0, act = false;
    for (const L of lots) {
      if (L.done || d < L.e.f || !L.s0) continue;
      const ex = L.fvEff != null && d >= L.fvEff;
      const base = ex ? L.e.pv : (at(L.e.t, d) ?? L.lastPx ?? L.e.px);
      if (!ex) L.lastPx = base;
      const hasta = ex ? L.e.fv : d;
      const pNow = base + (div ? cd(L.e.t, L.e.f, hasta) : 0);
      const bNow = (ex ? at("SPY", L.e.fv) : at("SPY", d)) + (div ? cd("SPY", L.e.f, hasta) : 0);
      const vp = (L.A * pNow) / L.e.px, vb = (L.A * bNow) / L.s0;
      const sp = L.pP ?? L.A, sb = L.pB ?? L.A;
      nP += vp - sp; dP += sp; nB += vb - sb; dB += sb;
      L.pP = vp; L.pB = vb; act = true;
      if (ex) L.done = true;
    }
    const rp = dP ? nP / dP : 0, rb = dB ? nB / dB : 0;
    cp *= 1 + rp; cb *= 1 + rb;
    out.dates.push(d); out.rp.push(rp); out.rb.push(rb); out.inv.push(act); out.P.push(cp); out.B.push(cb);
  });
  // pesos actuales de las abiertas
  const open = lots.filter((L) => !L.done && L.pP != null);
  const tot = open.reduce((a, L) => a + L.pP, 0);
  open.forEach((L) => { L.x.c.V = L.pP; L.x.c.w = tot ? L.pP / tot : 0; });
  out.ok = out.dates.length > 1;
  out.m = metrics(out);
  return out;
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };

function metrics(A) {
  const idx = A.inv.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const r = idx.map((i) => A.rp[i]), b = idx.map((i) => A.rb[i]), n = r.length;
  const last = A.P.length - 1;
  const M = { n, total: A.P[last] - 1, totalB: A.B[last] - 1 };
  const yrs = n / TD;
  M.cagr = n >= 63 ? Math.pow(1 + M.total, 1 / yrs) - 1 : null;
  M.cagrB = n >= 63 ? Math.pow(1 + M.totalB, 1 / yrs) - 1 : null;
  const ok = n >= 20, rfd = RF / TD;
  const mr = mean(r), mb = mean(b), sr = sd(r), sb = sd(b);
  M.vol = ok ? sr * Math.sqrt(TD) : null; M.volB = ok ? sb * Math.sqrt(TD) : null;
  M.sharpe = ok && sr > 0 ? ((mr - rfd) / sr) * Math.sqrt(TD) : null;
  M.sharpeB = ok && sb > 0 ? ((mb - rfd) / sb) * Math.sqrt(TD) : null;
  const dsd = (a) => Math.sqrt(mean(a.map((x) => Math.min(0, x - rfd) ** 2)));
  M.sortino = ok && dsd(r) > 0 ? ((mr - rfd) / dsd(r)) * Math.sqrt(TD) : null;
  M.sortinoB = ok && dsd(b) > 0 ? ((mb - rfd) / dsd(b)) * Math.sqrt(TD) : null;
  const ddOf = (P) => { let pk = 1, mdd = 0; const dd = P.map((v) => { pk = Math.max(pk, v); const x = v / pk - 1; mdd = Math.min(mdd, x); return x; }); return { dd, mdd, cur: dd[dd.length - 1] }; };
  const dP = ddOf(A.P), dB = ddOf(A.B);
  A.dd = dP.dd; A.ddB = dB.dd;
  M.mdd = dP.mdd; M.mddB = dB.mdd; M.curdd = dP.cur; M.curddB = dB.cur;
  M.calmar = M.cagr != null && M.mdd < 0 ? M.cagr / Math.abs(M.mdd) : null;
  M.calmarB = M.cagrB != null && M.mddB < 0 ? M.cagrB / Math.abs(M.mddB) : null;
  if (ok) {
    let cov = 0, vb = 0; for (let i = 0; i < n; i++) { cov += (r[i] - mr) * (b[i] - mb); vb += (b[i] - mb) ** 2; }
    cov /= n - 1; vb /= n - 1;
    M.beta = vb > 0 ? cov / vb : null;
    M.alpha = M.beta != null ? (mr - rfd - M.beta * (mb - rfd)) * TD : null;
    M.corr = sr > 0 && sb > 0 ? cov / (sr * sb) : null;
    const ex = r.map((x, i) => x - b[i]); const te = sd(ex);
    M.te = te * Math.sqrt(TD); M.ir = te > 0 ? (mean(ex) * TD) / M.te : null;
    const upR = [], upB = [], dnR = [], dnB = [];
    for (let i = 0; i < n; i++) { if (b[i] > 0) { upR.push(r[i]); upB.push(b[i]); } else if (b[i] < 0) { dnR.push(r[i]); dnB.push(b[i]); } }
    M.upcap = upB.length ? mean(upR) / mean(upB) : null; M.dncap = dnB.length ? mean(dnR) / mean(dnB) : null;
  }
  M.best = n ? Math.max(...r) : null; M.worst = n ? Math.min(...r) : null;
  M.bestB = n ? Math.max(...b) : null; M.worstB = n ? Math.min(...b) : null;
  M.pctUp = n ? r.filter((x) => x > 0).length / n : null; M.pctUpB = n ? b.filter((x) => x > 0).length / n : null;
  // posiciones: se cuentan por activo (varias compras del mismo CEDEAR son una sola posición)
  const G = new Map();
  A.E.forEach((x) => {
    const t = x.e.t, g = G.get(t) || { e: { t }, c: { r: null, rs: null }, ab: false, inv: 0, gan: 0, invS: 0, ganS: 0, w: 0 };
    if (!x.c.fin) { g.ab = true; g.w += x.c.w || 0; }
    if (x.c.r != null) { g.inv += x.c.A; g.gan += x.c.A * x.c.r; if (x.c.rs != null) { g.invS += x.c.A; g.ganS += x.c.A * x.c.rs; } }
    G.set(t, g);
  });
  const GL = [...G.values()];
  GL.forEach((g) => { g.c.r = g.inv > 0 ? g.gan / g.inv : null; g.c.rs = g.invS > 0 ? g.ganS / g.invS : null; });
  const E = GL.filter((g) => g.c.r != null);
  const wins = E.filter((g) => g.c.r > 0), losses = E.filter((g) => g.c.r < 0);
  M.npos = GL.length; M.nab = GL.filter((g) => g.ab).length; M.nce = GL.filter((g) => !g.ab).length;
  M.hit = E.length ? wins.length / E.length : null;
  const conS = E.filter((g) => g.c.rs != null);
  M.beat = conS.length ? conS.filter((g) => g.c.r > g.c.rs).length / conS.length : null;
  M.avgWin = wins.length ? mean(wins.map((g) => g.c.r)) : null;
  M.avgLoss = losses.length ? mean(losses.map((g) => g.c.r)) : null;
  const gw = wins.reduce((s, g) => s + g.gan, 0), gl = -losses.reduce((s, g) => s + g.gan, 0);
  M.pf = gl > 0 ? gw / gl : null;
  M.payoff = M.avgWin != null && M.avgLoss ? M.avgWin / Math.abs(M.avgLoss) : null;
  M.hold = A.E.length ? Math.round(mean(A.E.map((x) => days(x.e.f, x.c.fe)))) : null;
  const ws = GL.filter((g) => g.ab).map((g) => g.w);
  M.maxW = ws.length ? Math.max(...ws) : null;
  M.effN = ws.length ? 1 / ws.reduce((s, w) => s + w * w, 0) : null;
  const srt = E.slice().sort((a, b2) => b2.c.r - a.c.r);
  M.bestPos = srt[0] || null; M.worstPos = srt[srt.length - 1] || null;
  return M;
}

function monthly(A) {
  const map = new Map();
  A.dates.forEach((d, i) => {
    if (i === 0) return;
    const k = d.slice(0, 7);
    const o = map.get(k) || { p: 1, b: 1, inv: false };
    o.p *= 1 + A.rp[i]; o.b *= 1 + A.rb[i]; o.inv = o.inv || A.inv[i];
    map.set(k, o);
  });
  const years = {};
  for (const [k, o] of map) { if (!o.inv) continue; const [y, m] = k.split("-"); (years[y] = years[y] || {})[+m] = { p: o.p - 1, b: o.b - 1 }; }
  return years;
}

// ======================= GRÁFICOS =======================
function niceStep(range, n) { const raw = range / n, mag = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || raw; }

function lineChart(box, cfg) {
  // cfg: {dates, series:[{name,v,color,w,area}], fmt, emptyMsg, neg}
  // otro período (otras fechas): se vuelve a ver todo; si solo se actualizaron los precios, el zoom queda
  const ant = box._cfg; if (!ant || ant.dates.length !== cfg.dates.length || ant.dates[0] !== cfg.dates[0]) { box._view = null; box._yv = null; }
  box._cfg = cfg;
  if (!box._wired) wireTip(box);
  drawChart(box);
}
function drawChart(box) {
  const cfg0 = box._cfg; if (!cfg0) return;
  const svg = box.querySelector("svg"), W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  // zoom: se dibuja solo la ventana visible (box._view = [desde, hasta], índices de cfg0); el eje vertical se ajusta a ella
  const N = cfg0.dates.length; let [a, b] = box._view || [0, N - 1]; a = Math.max(0, a); b = Math.min(N - 1, b);
  const zoom = N > 1 && (a > 0 || b < N - 1);
  const cfg = !zoom ? cfg0 : { ...cfg0, dates: cfg0.dates.slice(a, b + 1), series: cfg0.series.map((s) => ({ ...s, v: s.v.slice(a, b + 1) })), extraTip: cfg0.extraTip ? (i) => cfg0.extraTip(i + a) : null };
  box._cfgV = cfg; box._a = zoom ? a : 0; box.classList.toggle("zoom", zoom || !!box._yv);
  const zr = box.querySelector(".ch-zoom [data-z='0']"); if (zr) zr.hidden = !zoom && !box._yv;
  const zc = box.querySelector(".ch-zoom"); if (zc) zc.hidden = N < 8;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  if (!svg.getAttribute("aria-label")) { svg.setAttribute("role", "img"); svg.setAttribute("aria-label", box.getAttribute("aria-label") || "Gráfico"); }
  const n = cfg.dates.length;
  let em = box.querySelector(".ch-empty");
  if (n < 2) { svg.innerHTML = ""; if (!em) { em = document.createElement("div"); em.className = "ch-empty"; box.appendChild(em); } em.textContent = cfg.emptyMsg || "Sin datos todavía"; box.classList.add("vacio"); return; }
  if (em) em.remove(); box.classList.remove("vacio");
  const sm = W < 520, m = { t: 10, r: sm ? 50 : 58, b: 22, l: 4 };
  const all = cfg.series.flatMap((s) => s.v).filter((x) => x != null && isFinite(x));
  // con zoom, la escala es la de lo que se ve (sin forzar el cero): así se notan las diferencias
  let lo = zoom && !cfg.neg ? Math.min(...all) : Math.min(0, ...all), hi = zoom && !cfg.neg ? Math.max(...all) : Math.max(0, ...all);
  if (cfg.neg) hi = 0;
  const pad = Math.max(zoom ? Math.abs(hi) * 0.002 : 0.005, (hi - lo) * 0.08); lo -= pad; if (!cfg.neg) hi += pad;
  if (box._yv) [lo, hi] = box._yv; // escala vertical movida o estirada a mano (arrastrando el gráfico o el eje)
  box._lo = lo; box._hi = hi;
  const x = (i) => m.l + (i / (n - 1)) * (W - m.l - m.r), y = (v) => m.t + ((hi - v) / (hi - lo)) * (H - m.t - m.b);
  box._x = x; box._y = y; box._m = m; box._W = W; box._H = H;
  let g = "";
  const st = niceStep(hi - lo, cfg.neg ? 2 : 4);
  const ticks = []; for (let t = Math.ceil(lo / st) * st; t <= hi + 1e-9; t += st) ticks.push(Math.abs(t) < st / 1e6 ? 0 : t);
  // con zoom el paso es chico: si dos líneas quedan con la misma etiqueta, se suman decimales
  const fa = cfg.fmtAxis || cfg.fmt; let dd = 0, labs = ticks.map((tv) => fa(tv, 0, st));
  while (dd < 2 && new Set(labs).size < labs.length) { dd++; labs = ticks.map((tv) => fa(tv, dd, st)); }
  ticks.forEach((tv, k) => {
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(tv)}" y2="${y(tv)}" stroke="var(--grid)" ${tv === 0 ? 'stroke-dasharray="3 4" stroke="var(--line-2)"' : ""}/>`;
    g += `<text x="${W - m.r + 8}" y="${y(tv) + 4}">${labs[k]}</text>`;
  });
  const nl = sm ? 3 : 5, step = Math.max(1, Math.floor((n - 1) / (nl - 1)));
  const longR = days(cfg.dates[0], cfg.dates[n - 1]) > 200;
  for (let i = 0; i < n; i += step) {
    if (i !== n - 1 && (n - 1 - i < step * 0.6 || x(n - 1) - x(i) < 56)) continue;
    if (i === n - 1) continue; // la última fecha se dibuja aparte
    g += `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? "start" : "middle"}">${longR ? fmes(cfg.dates[i]) : fd(cfg.dates[i]).slice(0, 5)}</text>`;
  }
  g += `<text x="${x(n - 1)}" y="${H - 4}" text-anchor="end">${longR ? fmes(cfg.dates[n - 1]) : fd(cfg.dates[n - 1]).slice(0, 5)}</text>`;
  const gid = "g" + Math.random().toString(36).slice(2, 7);
  cfg.series.forEach((s) => {
    const pts = s.v.map((v, i) => `${x(i).toFixed(1)},${y(v ?? 0).toFixed(1)}`);
    if (s.area) {
      g += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${cfg.neg ? 0.05 : 0.28}"/><stop offset="1" stop-color="${s.color}" stop-opacity="${cfg.neg ? 0.35 : 0}"/></linearGradient></defs>`;
      const y0 = y(Math.max(lo, Math.min(hi, 0)));
      g += `<path d="M${x(0)},${y0} L${pts.join(" L")} L${x(n - 1)},${y0} Z" fill="url(#${gid})"/>`;
    }
    g += `<polyline points="${pts.join(" ")}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>`;
  });
  if (!cfg.neg) {
    // etiquetas directas al final
    const ends = cfg.series.map((s) => ({ s, v: s.v[n - 1], yy: y(s.v[n - 1]) })).sort((a, b) => a.yy - b.yy);
    for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 14) ends[i].yy = ends[i - 1].yy + 14;
    ends.forEach((e) => { g += `<circle cx="${x(n - 1)}" cy="${y(e.v)}" r="3.5" fill="${e.s.color}" stroke="var(--surface)" stroke-width="2"/>`; });
  }
  g += `<g class="hov"></g>`;
  svg.innerHTML = g;
}
function wireTip(box) {
  box._wired = true;
  const tip = box.querySelector(".tip");
  const show = (i) => {
    const cfg = box._cfgV || box._cfg; if (!cfg || cfg.dates.length < 2) return;
    const n = cfg.dates.length; i = Math.max(0, Math.min(n - 1, i)); box._i = i;
    const x = box._x, y = box._y, hov = box.querySelector(".hov"); if (!hov) return;
    let h = `<line x1="${x(i)}" x2="${x(i)}" y1="${box._m.t}" y2="${box._H - box._m.b}" stroke="var(--line-2)"/>`;
    cfg.series.forEach((s) => { const v = s.v[i]; if (v != null) h += `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`; });
    hov.innerHTML = h;
    tip.innerHTML = `<div class="d">${fd(cfg.dates[i])}</div>` + cfg.series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${cfg.fmt(s.v[i], 1)}</b></div>`).join("") + (cfg.extraTip ? cfg.extraTip(i) : "");
    tip.hidden = false;
    const tw = tip.offsetWidth, px = x(i);
    tip.style.left = Math.max(0, Math.min(box._W - tw, px + (px > box._W / 2 ? -tw - 12 : 12))) + "px";
  };
  const hide = () => { tip.hidden = true; const hov = box.querySelector(".hov"); if (hov) hov.innerHTML = ""; };
  // ---------- zoom y desplazamiento ----------
  // celular: pellizcar (dos dedos) acerca/aleja y con zoom un dedo arrastra; compu: Ctrl + rueda (o pellizcar el touchpad)
  // y arrastrar con el mouse; botones + / − / ver todo; teclas + y −. Doble toque o doble clic: ver todo.
  const total = () => (box._cfg ? box._cfg.dates.length : 0);
  const vista = () => box._view || [0, total() - 1];
  const fraccion = (cx) => { const r = box.getBoundingClientRect(); return Math.max(0, Math.min(1, (cx - r.left - (box._m ? box._m.l : 0)) / ((box._W || r.width) - (box._m ? box._m.l + box._m.r : 0)))); };
  const poner = (a, b) => {
    const N = total(); if (N < 8) return;
    const minW = Math.min(N - 1, 6); let w = Math.max(minW, Math.min(N - 1, b - a));
    a = Math.round(a); a = Math.max(0, Math.min(N - 1 - Math.round(w), a)); const b2 = Math.min(N - 1, a + Math.round(w));
    box._view = a <= 0 && b2 >= N - 1 ? null : [a, b2]; hide(); drawChart(box);
  };
  const zoomEn = (f, k) => { const [a, b] = vista(), w = b - a, nw = w / k, c = a + f * w; poner(c - f * nw, c - f * nw + nw); };
  const zc = document.createElement("div"); zc.className = "ch-zoom";
  zc.innerHTML = `<button type="button" data-z="+" aria-label="Acercar el gráfico">+</button><button type="button" data-z="-" aria-label="Alejar el gráfico">−</button><button type="button" data-z="0" aria-label="Ver todo el período" hidden>↺</button><span class="ch-ayuda" aria-hidden="true"><span class="fino">Ctrl + rueda: zoom · arrastrá para mover · arrastrá los ejes para estirar · doble clic: volver</span><span class="tactil">Pellizcá para zoom · doble toque: volver</span></span>`;
  zc.addEventListener("pointerdown", (e) => e.stopPropagation());
  zc.querySelectorAll("button").forEach((bt) => (bt.onclick = (e) => { e.stopPropagation(); const z = bt.dataset.z; if (z === "0") { box._yv = null; poner(0, total() - 1); drawChart(box); } else zoomEn(1, z === "+" ? 2 : 0.5); }));
  box.appendChild(zc);
  const P = new Map(); let gest = null, ultToque = 0;
  const reset = () => { box._yv = null; poner(0, total() - 1); drawChart(box); };
  // ¿dónde se tocó? eje de precios (derecha), eje de fechas (abajo) o el gráfico
  const zona = (ev) => { const r = box.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, m = box._m || { r: 50, b: 22 }; return x > (box._W || r.width) - m.r ? "ejeY" : y > (box._H || r.height) - m.b ? "ejeX" : "plot"; };
  const altoPlot = () => (box._H || 1) - (box._m ? box._m.t + box._m.b : 0), anchoP = () => (box._W || 1) - (box._m ? box._m.l + box._m.r : 0);
  box.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    if (ev.target.closest(".ch-zoom, .ch-alto")) return;
    P.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const [a, b] = vista(), z = zona(ev);
    if (P.size === 2) { const [p1, p2] = [...P.values()]; gest = { tipo: "pinza", d0: Math.abs(p1.x - p2.x) || 1, f: fraccion((p1.x + p2.x) / 2), c0: (p1.x + p2.x) / 2, a, b }; hide(); }
    // con el mouse se arrastra siempre (como en TradingView); con el dedo, solo con zoom (si no, el dedo hace scroll de la página)
    else if (P.size === 1 && (ev.pointerType === "mouse" || box._view || box._yv)) {
      gest = { tipo: z === "plot" ? "mover" : z, x0: ev.clientX, y0: ev.clientY, a, b, lo: box._lo, hi: box._hi, movio: false };
      try { box.setPointerCapture(ev.pointerId); } catch (e) { /* nada */ }
    }
    if (ev.pointerType !== "mouse") { const t = Date.now(); if (t - ultToque < 300 && P.size === 1 && (box._view || box._yv)) { reset(); gest = null; } ultToque = t; }
  });
  const fin = (ev) => { P.delete(ev.pointerId); if (P.size < 2 && gest && gest.tipo === "pinza") gest = null; if (!P.size) { gest = null; box.classList.remove("arrastra"); } };
  box.addEventListener("pointerup", fin); box.addEventListener("pointercancel", fin);
  box.addEventListener("dblclick", (ev) => { if (!ev.target.closest(".ch-zoom, .ch-alto")) reset(); });
  box.addEventListener("pointermove", (ev) => {
    if (P.has(ev.pointerId)) P.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (gest && gest.tipo === "pinza" && P.size === 2) {
      const [p1, p2] = [...P.values()], k = (Math.abs(p1.x - p2.x) || 1) / gest.d0, w = gest.b - gest.a, nw = w / k;
      const corr = -(((p1.x + p2.x) / 2 - gest.c0) / anchoP()) * nw, c = gest.a + gest.f * w;
      poner(c - gest.f * nw + corr, c - gest.f * nw + corr + nw); ev.preventDefault(); return;
    }
    if (gest && P.size === 1) {
      const dx = ev.clientX - gest.x0, dy = ev.clientY - gest.y0; if (Math.abs(dx) > 3 || Math.abs(dy) > 3) gest.movio = true;
      if (gest.movio) {
        ev.preventDefault(); box.classList.add("arrastra"); hide();
        if (gest.tipo === "mover") {
          const w = gest.b - gest.a; if (box._view) { const di = (-dx / anchoP()) * w; poner(gest.a + di, gest.b + di); }
          if (Math.abs(dy) > 3 && gest.lo != null) { const dv = (dy / altoPlot()) * (gest.hi - gest.lo); box._yv = [gest.lo + dv, gest.hi + dv]; drawChart(box); }
        } else if (gest.tipo === "ejeY" && gest.lo != null) { // arrastrar el eje de precios: arriba estira, abajo achica
          const k = Math.exp(dy / 160), c = (gest.lo + gest.hi) / 2, h = ((gest.hi - gest.lo) / 2) * k; box._yv = [c - h, c + h]; drawChart(box);
        } else if (gest.tipo === "ejeX") { // arrastrar el eje de fechas: a la derecha acerca, a la izquierda aleja (anclado a la derecha)
          const w = (gest.b - gest.a) / Math.exp(dx / 160); poner(gest.b - w, gest.b);
        }
        return;
      }
    }
    box.classList.remove("arrastra");
    const cfg = box._cfgV || box._cfg; if (!cfg || !box._x) return;
    const r = box.getBoundingClientRect(), n = cfg.dates.length;
    box.dataset.zona = zona(ev);
    const fx = (ev.clientX - r.left - box._m.l) / (box._W - box._m.l - box._m.r);
    show(Math.round(fx * (n - 1)));
  });
  // rueda sola: la página sigue bajando (no se traba sobre el gráfico). Ctrl/⌘ + rueda o pellizco del touchpad: zoom.
  // rueda de costado o Shift + rueda (con zoom): moverse en el tiempo
  const aviso = document.createElement("div"); aviso.className = "ch-aviso"; aviso.setAttribute("aria-hidden", "true");
  aviso.textContent = /Mac|iPhone|iPad/.test(navigator.platform || "") ? "Usá ⌘ o Ctrl + rueda para hacer zoom" : "Usá Ctrl + rueda para hacer zoom";
  box.appendChild(aviso); let tAviso = 0;
  box.addEventListener("wheel", (ev) => {
    if (total() < 8) return;
    const lado = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.shiftKey ? ev.deltaY : 0;
    if (lado) { if (!box._view) return; ev.preventDefault(); const [a, b] = vista(); const di = (lado / (box._W || 1)) * (b - a); poner(a + di, b + di); return; }
    if (!ev.ctrlKey && !ev.metaKey) { aviso.classList.add("on"); clearTimeout(tAviso); tAviso = setTimeout(() => aviso.classList.remove("on"), 1200); return; }
    const [a, b] = vista(); if (ev.deltaY > 0 && !box._view && !box._yv) return; // ya se ve todo
    ev.preventDefault(); aviso.classList.remove("on");
    if (zona(ev) === "ejeY" && box._lo != null) { const k = Math.exp(ev.deltaY * 0.004), c = (box._lo + box._hi) / 2, h = ((box._hi - box._lo) / 2) * k; box._yv = [c - h, c + h]; drawChart(box); return; }
    zoomEn(fraccion(ev.clientX), Math.exp(-ev.deltaY * 0.006));
    if (b - a === vista()[1] - vista()[0] && ev.deltaY > 0 && box._yv) { box._yv = null; drawChart(box); }
  }, { passive: false });
  // agarradera de abajo: el panel se hace más alto o más bajo (se recuerda)
  const kAlto = "cc.chAlto." + (box.dataset.k || box.id || "g");
  try { const h0 = +localStorage.getItem(kAlto); if (h0 >= 120 && h0 <= 900) box.style.height = h0 + "px"; } catch (e) { /* sin almacenamiento */ }
  const ag = document.createElement("div"); ag.className = "ch-alto"; ag.tabIndex = 0; ag.setAttribute("role", "separator"); ag.setAttribute("aria-orientation", "horizontal"); ag.setAttribute("aria-label", "Alto del gráfico: arrastrá o usá las flechas arriba y abajo");
  ag.setAttribute("aria-valuemin", "120"); ag.setAttribute("aria-valuemax", "900");
  const marcar = () => ag.setAttribute("aria-valuenow", String(Math.round(box.clientHeight) || 240)); marcar();
  const alto = (h) => { h = Math.max(120, Math.min(900, Math.round(h))); box.style.height = h + "px"; marcar(); try { localStorage.setItem(kAlto, String(h)); } catch (e) { /* nada */ } drawChart(box); };
  ag.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); const y0 = ev.clientY, h0 = box.clientHeight; ag.setPointerCapture(ev.pointerId);
    const mv = (e) => alto(h0 + e.clientY - y0), up = () => { ag.removeEventListener("pointermove", mv); ag.removeEventListener("pointerup", up); ag.removeEventListener("pointercancel", up); };
    ag.addEventListener("pointermove", mv); ag.addEventListener("pointerup", up); ag.addEventListener("pointercancel", up); });
  ag.addEventListener("keydown", (ev) => { if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); ev.stopPropagation(); alto(box.clientHeight + (ev.key === "ArrowDown" ? 30 : -30)); } });
  ag.addEventListener("dblclick", (ev) => { ev.stopPropagation(); box.style.height = ""; marcar(); try { localStorage.removeItem(kAlto); } catch (e) { /* nada */ } drawChart(box); });
  box.appendChild(ag);
  box.addEventListener("pointerleave", (ev) => { if (!P.size) hide(); });
  box.addEventListener("pointercancel", hide);
  box.addEventListener("focus", () => { const c = box._cfgV || box._cfg; show(c ? c.dates.length - 1 : 0); });
  box.addEventListener("blur", hide);
  box.addEventListener("keydown", (ev) => {
    if (ev.key === "+" || ev.key === "=") { ev.preventDefault(); zoomEn(0.5, 1.5); return; }
    if (ev.key === "-" || ev.key === "_") { ev.preventDefault(); zoomEn(0.5, 1 / 1.5); return; }
    if (ev.key === "0" || ev.key === "Escape") { if (box._view || box._yv) { ev.preventDefault(); box._yv = null; poner(0, total() - 1); drawChart(box); } return; }
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault(); show((box._i ?? 0) + (ev.key === "ArrowRight" ? 1 : -1));
  });
}
const setHdr = () => document.documentElement.style.setProperty("--hdr", document.querySelector(".top").offsetHeight + "px");
// en la compu el encabezado (marca, solapas y cinta) se compacta al bajar la página, para que no tape el contenido
{ const top = document.querySelector(".top"); let min = false;
  const chequear = () => { const y = window.scrollY, quiere = window.innerWidth >= 900 && (min ? y > 8 : y > 48); if (quiere !== min) { min = quiere; top.classList.toggle("min", min); } };
  window.addEventListener("scroll", chequear, { passive: true }); window.addEventListener("resize", chequear); }
new ResizeObserver(setHdr).observe(document.querySelector(".top"));
const ro = new ResizeObserver((es) => es.forEach((en) => drawChart(en.target)));

// cantidades y saldos: respetan "Ocultar saldos" y la moneda elegida
const nq = (x) => (window.PREF && PREF.ocultar ? "••" : nfAR(Number(x), 0, 4));
// IBIT (ETF de bitcoin de BlackRock): cada acción respalda una fracción fija de bitcoin, ≈ 0,00057 BTC, que baja muy de a poco
// por la comisión del fondo. Se mide en vivo (precio de IBIT ÷ precio del bitcoin); si el dato no cierra, se usa la referencia.
const BTC_ETF = { IBIT: 0.000568 };
function btcPorAccion(t) {
  const base = BTC_ETF[t]; if (!base) return null;
  const P = VIVO && VIVO.p, e = P && P[t], b = (P && P["BTC-USD"]) || null, r = e && b ? e / b : null;
  return r && Math.abs(r / base - 1) < 0.08 ? r : base;
}
const btcTxt = (q) => { if (window.PREF && PREF.ocultar) return "•• BTC"; const sats = Math.round(q * 1e8); return `${nfAR(q, 0, q < 1 ? 6 : 4)} BTC${q < 0.01 ? ` (${nfAR(sats, 0, 0)} sats)` : ""}`; };
window.__btcEq = (t, q) => { const r = btcPorAccion(t); return r && q > 0 ? { btc: q * r, porAccion: r, txt: btcTxt(q * r) } : null; };
const usd = (x) => window.money(x, 2);
const usdS = (x) => window.money(x, 2, { signo: true });
const rnd = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

// Junta lotes del mismo activo (abiertas) o del mismo activo y misma venta (cerradas).
function groupLots(list, closed) {
  const m = new Map();
  for (const x of list) { const k = closed ? `${x.e.t}|${x.e.fv}|${x.e.pv}` : x.e.t; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m.values()].map((lots) => {
    lots.sort((a, b) => (a.e.f < b.e.f ? -1 : 1));
    const e0 = lots[0].e, allQ = lots.every((x) => x.e.q > 0);
    const W = (x) => (allQ ? x.e.q * x.e.px : 1);
    const qty = allQ ? lots.reduce((s, x) => s + x.e.q, 0) : null;
    const avg = allQ ? lots.reduce((s, x) => s + x.e.q * x.e.px, 0) / qty : mean(lots.map((x) => x.e.px));
    const dpsW = allQ ? lots.reduce((s, x) => s + x.e.q * x.c.dps, 0) / qty : mean(lots.map((x) => x.c.dps || 0));
    const v = lots[0].c.v, r = v != null ? (v + (DIVON ? dpsW : 0)) / avg - 1 : null;
    const rsL = lots.filter((x) => x.c.rs != null);
    const rs = rsL.length ? rsL.reduce((s, x) => s + W(x) * x.c.rs, 0) / rsL.reduce((s, x) => s + W(x), 0) : null;
    return { t: e0.t, n: e0.n || nombre(e0.t), lots, qty, avg, v, r, rs, dpsW, w: lots.reduce((s, x) => s + (x.c.w || 0), 0), f0: e0.f, fe: lots[0].c.fe, fv: e0.fv, pv: e0.pv };
  });
}
function lotsHTML(g, act) {
  const n = g.lots.length;
  return `<details class="lots"><summary>Ver las ${n} compras</summary><div class="tbl-wrap"><table class="mtab"><thead><tr><th>Fecha</th><th class="n">Acc.</th><th class="n">Precio</th><th class="n">Result.</th>${act ? "<th></th>" : ""}</tr></thead><tbody>${g.lots.map((x) =>
    `<tr><td>${fds(x.e.f)}</td><td class="n s">${x.e.q > 0 ? nq(x.e.q) : "—"}</td><td class="n s">${p2(x.e.px)}</td><td class="n ${cls(x.c.r)}">${pc(x.c.r)}</td>${act ? `<td class="n">${act(x)}</td>` : ""}</tr>`).join("")}</tbody></table></div></details>`;
}

// ======================= TABLERO =======================
const PERIODOS = [["1M", 21], ["3M", 63], ["6M", 126], ["YTD", "ytd"], ["1A", 252], ["Todo", 0]];

function dashHTML(label, subs) {
  return `
  <section class="card hero">
    <div class="saldo" data-k="saldo" hidden></div>
    <div class="hero-top">
      <div><div class="lbl" data-k="totL">Rendimiento desde el inicio</div><div class="big" data-k="tot">—</div><div data-k="dif"></div></div>
      <div class="vs-box"><div class="lbl">S&amp;P 500 mismas fechas</div><div class="mid" data-k="spy">—</div><div class="sub" data-k="since"></div></div>
    </div>
    <div class="per" data-k="per"></div>
    <div data-k="kpis" hidden></div>
    <button type="button" class="ver-ana" data-k="verAna" hidden><span><b>Análisis completo</b><small>30 métricas con semáforo y 6 gráficos: riesgo, caídas, eficiencia y frente al S&amp;P 500</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
    <div class="hero-foot"><div class="seg-p" role="group" aria-label="Cómo se calcula" data-k="divtg"><button type="button" data-dv="0">Solo precio</button><button type="button" data-dv="1">Con dividendos</button></div><span class="hero-acts"><button class="btn ghost sm" type="button" data-k="share"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12m0-12-4 4m4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>Compartir</button><button class="btn ghost sm" type="button" data-k="pdf"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6"/></svg>Reporte PDF</button></span></div>
  </section>
  <div data-k="alerts"></div>
  <nav class="subnav" role="tablist" aria-label="Secciones de la cartera" data-k="subnav">${subs.map(([k, l]) => `<button type="button" role="tab" data-st="${k}" aria-selected="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON_SUB[k] || ICON_SUB.more}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(l)}</span></button>`).join("")}</nav>
  <div class="sp" data-sp="res">
  <div data-k="extra"></div>
  <section class="card">
    <div class="card-h"><h2>Evolución</h2><div class="seg-p" role="group" aria-label="Período" data-k="per">${PERIODOS.map(([l], i) => `<button type="button" data-p="${i}" aria-pressed="${i === 5}">${l}</button>`).join("")}</div></div>
    <div class="seg-p evm" data-k="evm" role="group" aria-label="Qué mostrar" hidden><button type="button" data-ev="plata">Saldo vs capital aportado</button><button type="button" data-ev="pct">Rendimiento %</button><button type="button" data-ev="inf">vs inflación</button></div>
    <div class="legend" data-k="leg"><span><i style="background:var(--accent)"></i>${esc(label)} <b data-k="lgA"></b></span><span><i style="background:var(--spy)"></i>S&amp;P 500 <b data-k="lgB"></b></span></div>
    <div class="chart" data-k="chart" tabindex="0" aria-label="Gráfico de evolución. Usá las flechas para recorrerlo."><svg role="img"></svg><div class="tip" hidden></div></div>
    <div class="sub-h"><span>Caída desde el máximo</span><span data-k="ddNow"></span></div>
    <div class="chart small" data-k="dd" tabindex="0" aria-label="Gráfico de caída desde el máximo"><svg role="img"></svg><div class="tip" hidden></div></div>
  </section>
  <div data-k="heat"></div>
  <div data-k="cal"></div>
  <div data-k="money"></div>
  </div>
  <div class="sp" data-sp="pos" hidden>
  <section class="card">
    <div class="card-h"><h2>Posiciones abiertas</h2><span class="chip" data-k="nab"></span></div>
    <div class="plist" data-k="pos"></div>
  </section>
  <div class="grid2" data-k="allocWrap">
    <section class="card"><div class="card-h"><h2>Peso por posición</h2><span class="sub">valor de hoy</span></div><div class="bars" data-k="alloc"></div></section>
    <section class="card"><div class="card-h"><h2>Peso por sector</h2></div><div class="bars" data-k="sect"></div></section>
  </div>
  <section class="card" data-k="ceCard">
    <div class="card-h"><h2>Operaciones cerradas</h2><span class="chip" data-k="nce"></span></div>
    <div class="tbl-wrap" data-k="closed"></div>
  </section>
  <section class="card" data-k="divCard">
    <div class="card-h"><h2>Dividendos</h2><span class="sub" data-k="divSub"></span></div>
    <div data-k="divBody"></div>
  </section>
  <div data-k="obj"></div>
  <div data-k="palert"></div>
  </div>
  <div class="sp" data-sp="ana" hidden>
  <div data-k="empresas"></div>

  <div data-k="anaPro"></div>
  <section class="card">
    <div class="card-h"><h2>Rendimiento mensual</h2><span class="sub">cartera (S&amp;P 500 al tocar)</span></div>
    <div class="tbl-wrap" data-k="months" tabindex="0" role="region" aria-label="Tabla de rendimiento mensual"></div>
  </section>
  <div data-k="riesgo"></div>
  <div data-k="extraAna"></div>
  <div data-k="val31"></div>
  <details class="card fold an-tabla">
    <summary><span>Tabla completa de indicadores</span> <span class="sub" data-k="mNote"></span></summary>
    <div class="info" data-k="mInfo" hidden></div>
    <div class="tbl-wrap" tabindex="0" role="region" aria-label="Tabla completa de indicadores"><table class="mtab" data-k="metrics"></table></div>
    <p class="note">— = todavía no hay datos suficientes (el motivo figura debajo del nombre) · n/a = no corresponde al S&amp;P 500.</p>
  </details>
  <details class="card fold">
    <summary><span>Cómo leer los indicadores</span></summary>
    <dl class="gl">
      <dt>Rendimiento y anualizado (CAGR)</dt><dd>Cuánto ganó la cartera desde la primera compra, y a qué tasa anual equivale. El anualizado se muestra con 3 meses o más de historia.</dd>
      <dt>Volatilidad</dt><dd>Cuánto se mueve la cartera en un año típico. Más alta = más sube y baja.</dd>
      <dt>Ratio de Sharpe</dt><dd>Ganancia por encima de una tasa sin riesgo (4 % anual) por cada unidad de volatilidad. Arriba de 1 es bueno; arriba de 2, muy bueno.</dd>
      <dt>Ratio de Sortino</dt><dd>Como el Sharpe, pero solo castiga las caídas, no las subas.</dd>
      <dt>Caída máxima (drawdown)</dt><dd>La peor baja desde un máximo hasta un mínimo. Muestra cuánto dolió el peor momento.</dd>
      <dt>Ratio de Calmar</dt><dd>Rendimiento anual dividido por la caída máxima: cuánto se gana por cada punto de caída.</dd>
      <dt>Beta</dt><dd>Cuánto se mueve la cartera cuando se mueve el S&amp;P 500. Beta 1,2 = si el S&amp;P sube 1 %, la cartera tiende a subir 1,2 %.</dd>
      <dt>Alfa</dt><dd>Rendimiento extra por año que no se explica por el movimiento del mercado (ajustado por beta). Positivo = valor agregado por la selección.</dd>
      <dt>Correlación</dt><dd>Qué tan parecido se mueve con el S&amp;P 500, de −1 a 1.</dd>
      <dt>Tracking error e information ratio</dt><dd>Cuánto se aparta la cartera del S&amp;P 500, y cuánta ganancia extra da por cada unidad de esa diferencia.</dd>
      <dt>Captura alcista y bajista</dt><dd>En los días que el S&amp;P sube, qué parte de esa suba captura la cartera; en los que baja, qué parte de la baja sufre. Ideal: alcista arriba de 100 % y bajista abajo de 100 %.</dd>
      <dt>Profit factor</dt><dd>Lo ganado en las posiciones ganadoras dividido por lo perdido en las perdedoras. Arriba de 1, gana más de lo que pierde.</dd>
      <dt>¿Por qué algunos dicen "—"?</dt><dd>Varios indicadores necesitan historia para ser confiables: los de riesgo (volatilidad, Sharpe, beta, alfa y otros) se muestran con 20 ruedas, cerca de 1 mes; el anualizado y el Calmar, con 63 ruedas, unos 3 meses. Otros dependen de que haya posiciones en pérdida o en ganancia. Cada uno explica su motivo en la tabla.</dd>
      <dt>Historia real o pesos de hoy</dt><dd>"Historia real" usa lo que pasó desde la primera compra. "Pesos de hoy · 1 año" calcula cómo se habría movido la cartera actual en el último año: sirve aunque la cartera sea nueva.</dd>
      <dt>Omega</dt><dd>Todo lo ganado por encima de la tasa sin riesgo dividido por todo lo perdido por debajo. Arriba de 1, gana más de lo que pierde; arriba de 1,5, muy bien.</dd>
      <dt>Ulcer index</dt><dd>Mide el "dolor" de las caídas: cuán hondas fueron y cuánto duraron. Más bajo es mejor.</dd>
      <dt>VaR y CVaR al 95 %</dt><dd>Un día malo: en 19 de cada 20 ruedas no se cayó más que el VaR. El CVaR es el promedio de las ruedas que sí fueron peores.</dd>
      <dt>Tail ratio</dt><dd>Compara los mejores días con los peores (el 5 % de cada punta). Arriba de 1, las subas fuertes son más grandes que las bajas fuertes.</dd>
      <dt>Factor de recuperación</dt><dd>Rendimiento total dividido por la caída máxima: cuántas veces se recuperó lo perdido en el peor momento.</dd>
      <dt>Ganancia / dolor</dt><dd>La suma de todos los días dividida por la suma de los días en baja. Positivo y alto = la cartera avanzó mucho más de lo que retrocedió.</dd>
      <dt>Volatilidad móvil</dt><dd>La volatilidad de las últimas 20 ruedas, día por día: muestra si la cartera está más tranquila o más movida que antes.</dd>
      <dt>Posiciones efectivas</dt><dd>A cuántas posiciones de igual peso equivale la cartera. Más alto = más diversificada.</dd>
    </dl>
  </details>
  </div>
  <div class="sp" data-sp="more" data-k="more" hidden></div>`;
}

// íconos de las sub-solapas (Resumen, Posiciones, Análisis, Cargar/Estrategia)
const ICON_SUB = { res: "M4 13h4v7H4zM10 8h4v12h-4zM16 4h4v16h-4z", pos: "M4 6h16M4 12h16M4 18h10", ana: "M4 18l5-6 4 3 7-9M15 6h5v5", more: "M12 5v14M5 12h14" };
// lleva la pantalla al comienzo de la sub-solapa (debajo de la barra fija)
function irASub(root) {
  const bar = root.querySelector("[data-st]") && root.querySelector("[data-st]").parentElement, sp = root.querySelector("[data-sp]:not([hidden])");
  const ref = sp || bar; if (!ref) return;
  const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 0, alto = bar ? bar.getBoundingClientRect().height : 0;
  const y = ref.getBoundingClientRect().top + window.scrollY - hdr - alto - 12;
  window.scrollTo({ top: Math.max(0, y), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function showSub(root, k, user) {
  if (!root.querySelector(`[data-sp="${k}"]`)) k = "res";
  root.querySelectorAll("[data-sp]").forEach((p) => (p.hidden = p.dataset.sp !== k));
  root.querySelectorAll("[data-st]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.st === k)));
  root._sub = k;
  if (user) {
    LS.set("cc.sub." + root.id, k);
    // la barra de sub-solapas es fija: se toma como referencia el final del resumen
    const hero = root.querySelector(".hero"), y = hero.getBoundingClientRect().bottom + window.scrollY + 14 - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 0) - 4;
    if (window.scrollY > y) window.scrollTo({ top: y });
  }
}
window.__sub = (id, k) => { const r = $(id); if (r && r._built) showSub(r, k, true); };

function renderDash(root, A, o) {
  // o: {label, emptyMsg, extra (Node), actions(x) → html, onAction(root)}
  if (!root._built) {
    const subs = [["res", "Resumen"], ["pos", "Posiciones"], ["ana", "Análisis"]].concat(o.more ? [["more", o.more.label]] : []);
    root.innerHTML = dashHTML(o.label, subs); root._built = true; root._per = 5;
    root.querySelectorAll(".chart").forEach((c) => ro.observe(c));
    if (o.more) o.more.ids.forEach((id) => { const n = $(id); if (n) root.querySelector('[data-k="more"]').appendChild(n); });
    root.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => showSub(root, b.dataset.st, true)));
    showSub(root, LS.get("cc.sub." + root.id) || (o.defSub ? o.defSub() : "res"), false);
  }
  const q = (k) => root.querySelector(`[data-k="${k}"]`);
  const M = A.m || {};
  if (o.extra) { const slot = q(o.extraIn === "ana" ? "extraAna" : "extra"); if (!slot.firstChild) slot.appendChild(o.extra); }
  const has = A.ok;
  const PR_ = o.money ? plataReal(A) : null; // Mi cartera: resultado de tu plata real
  const totR = PR_ && PR_.r != null ? PR_.r : M.total, totB = PR_ && PR_.b != null ? PR_.b : M.totalB;
  q("tot").textContent = has ? pc(totR) : "—";
  q("tot").className = "big " + (has ? cls(totR) : "");
  q("spy").textContent = has ? pc(totB) : "—";
  q("since").textContent = has ? (PR_ ? `la misma plata, en las mismas fechas` : `desde el ${fd(A.dates[1] || A.dates[0])}`) : "";
  const vsL = root.querySelector(".vs-box .lbl"); if (vsL) vsL.textContent = PR_ ? "Si la ponías en el S&P 500" : "S&P 500 mismas fechas";
  const ex = has ? totR - totB : null;
  root.querySelector(".hero").classList.toggle("vacio", !has);
  // la caída desde el máximo ahora vive en Análisis: el Resumen queda más liviano
  q("dd").hidden = true; if (q("dd").previousElementSibling) q("dd").previousElementSibling.hidden = true;
  q("verAna").hidden = !has; q("verAna").onclick = () => { showSub(root, "ana", true); irASub(root); };
  q("dif").innerHTML = !has ? `<div class="hero-empty"><b>${esc(o.label === "Cartera" ? "Todavía no hay operaciones" : "Tu cartera está vacía")}</b><span>${esc(o.emptyMsg || "")}</span></div>` : has ? `<span class="delta ${ex >= 0 ? "pos" : "neg"}">${ex >= 0 ? "▲" : "▼"} ${pts(ex)} ${ex >= 0 ? "por encima" : "por debajo"} del S&amp;P</span>` : "";

  // rendimiento por período: hoy, este mes y en el año, contra el S&P 500
  const perEl = q("per");
  if (has && A.dates.length > 1) {
    const L = A.dates.length - 1, hoyF = A.dates[L];
    const desde = (ini) => { let i = -1; for (let k = 0; k <= L; k++) if (A.dates[k] < ini) i = k; return i; };
    const per = (i0, lab) => { const inicio = i0 < 0; const j = inicio ? 0 : i0; const r = A.P[L] / A.P[j] - 1, b = A.B[L] / A.B[j] - 1; return { lab, r, b, inicio }; };
    const P = PR_ ? PR_.per : [per(L - 1, "Hoy"), per(desde(hoyF.slice(0, 7) + "-01"), "En el mes"), per(desde(hoyF.slice(0, 4) + "-01-01"), "En el año")];
    perEl.innerHTML = P.map((x, i) => `<button type="button" class="per-c" data-per="${i}" aria-haspopup="dialog" aria-label="${esc(x.lab)}: ${pc(x.r)}, S&amp;P ${pc(x.b)}. Ver qué la movió"><span class="lbl">${esc(x.lab)}${x.inicio ? " <small>(desde el inicio)</small>" : ""}</span><b class="${cls(x.r)}">${pc(x.r)}</b><span class="per-s">S&amp;P <b class="${cls(x.b)}">${pc(x.b)}</b><span class="per-x"> · ${x.r - x.b >= 0 ? "le ganás" : "le perdés"} por ${nfmt(Math.abs((x.r - x.b) * 100))} pts</span></span></button>`).join("");
    const ini = [A.dates[L - 1], A.dates[Math.max(0, desde(hoyF.slice(0, 7) + "-01"))], A.dates[Math.max(0, desde(hoyF.slice(0, 4) + "-01-01"))]];
    perEl.querySelectorAll("[data-per]").forEach((b) => (b.onclick = () => fichaPeriodo(P[+b.dataset.per], ini[+b.dataset.per], A, o)));
    perEl.hidden = false;
  } else { perEl.innerHTML = ""; perEl.hidden = true; }
  // saldo de la cartera (Mi cartera, con cantidades cargadas)
  const sal = q("saldo");
  if (o.money && has && A.pond && A.ab.length) {
    const S0 = allSeries(); let val = 0, cost = 0, prev = 0;
    A.ab.forEach((x) => { const e = x.e, v = x.c.v ?? e.px, s2 = S0[e.t]; val += e.q * v; cost += e.q * e.px; const pv = s2 && s2.length > 1 && e.f < s2[s2.length - 1][0] ? s2[s2.length - 2][1] : v; prev += e.q * pv; });
    if (PR_) { val = PR_.valorHoy; cost = PR_.neto / PR_.Kt; if (PR_.valorAyer != null) prev = PR_.valorAyer; } // capital aportado = lo que pusiste menos lo que sacaste vendiendo
    const dHoy = val - prev, g = val - cost;
    const como = PREF.enPesos() ? "en pesos (CEDEAR al dólar CCL), como tu broker" : PREF.brokerActivo() ? "en dólar MEP, como tu broker" : "en dólar CCL (precio en EE. UU.)";
    // con bonos u ON, el número grande pasa a ser el total (como en el broker) y estas líneas dicen "de acciones" (ver pintarBonosMia)
    sal.innerHTML = `<div><div class="lbl">Saldo de tu cartera<span class="sal-con"></span></div><div class="saldo-v">${usd(val)}</div><div class="saldo-c">${como} · <button type="button" class="tkl" data-cambiar-val>cambiar</button></div></div>
      <div class="saldo-d"><span>Hoy<span class="sal-acc"></span> <b class="${cls(dHoy)}">${usdS(dHoy)}</b> <small class="${cls(dHoy)}">${prev ? pc(dHoy / prev) : ""}</small></span><span>Ganancia<span class="sal-acc"></span> <b class="${cls(g)}">${usdS(g)}</b> <small class="${cls(g)}">${cost ? pc(g / cost) : ""}</small>${PR_ && Math.abs(PR_.realizado) >= 0.5 ? ` <small class="sal-real">(${usdS(PR_.realizado)} de ventas ya hechas; el resto, de lo que tenés)</small>` : ""}</span><span>Capital aportado<span class="sal-acc"></span> <b>${usd(cost)}</b></span></div>`;
    sal.hidden = false; sal.dataset.v = String(val);
    const cb = sal.querySelector("[data-cambiar-val]"); if (cb) cb.onclick = () => document.getElementById("prefBtn").click();
  } else if (o.money && has && !A.pond) {
    sal.innerHTML = `<div class="saldo-x">Para ver el <b>saldo de tu cartera</b>, cargá la cantidad de acciones en todas tus compras (o importá el archivo de tu broker).</div>`; sal.hidden = false;
  } else { sal.innerHTML = ""; sal.hidden = true; }

  const falta = (min) => Math.max(0, min - (M.n || 0));
  const faltaTxt = (min) => `faltan ${falta(min)} ruedas`;
  const K = [
    ["Anualizado", M.cagr != null ? pc(M.cagr) : "—", M.cagr != null ? `S&P ${pc(M.cagrB)}` : has ? faltaTxt(63) : "", cls(M.cagr)],
    ["Volatilidad", pcu(M.vol), M.volB != null ? `S&P ${pcu(M.volB)}` : has ? faltaTxt(20) : "", ""],
    ["Sharpe", dec(M.sharpe), M.sharpeB != null ? `S&P ${dec(M.sharpeB)}` : has ? faltaTxt(20) : "", ""],
    ["Caída máxima", has ? pcu(M.mdd) : "—", has ? `S&P ${pcu(M.mddB)}` : "", M.mdd < 0 ? "neg" : ""],
    ["Beta", dec(M.beta), M.corr != null ? `correl. ${dec(M.corr)}` : has ? faltaTxt(20) : "", ""],
    ["Alfa anual", M.alpha != null ? pc(M.alpha) : "—", M.alpha != null ? "vs S&P, ajustado" : has ? faltaTxt(20) : "", cls(M.alpha)],
  ];
  q("totL").textContent = PR_ ? `Resultado de tu plata · ${{ mep: "en dólar MEP", ccl: "en dólar CCL", ars: "en pesos" }[PREF.mon3()]}` : "Rendimiento desde el inicio · " + (DIVON ? "con dividendos" : "solo precio");
  q("divtg").querySelectorAll("button").forEach((b) => {
    b.setAttribute("aria-pressed", String((b.dataset.dv === "1") === DIVON));
    b.onclick = () => { DIVON = b.dataset.dv === "1"; LS.set("cc.div", DIVON ? "1" : "0"); renderCoco(); renderMia(); track("dividendos-" + (DIVON ? "si" : "no")); };
  });
  q("share").hidden = !has;
  q("share").onclick = () => shareImage(o.label, A);
  q("pdf").hidden = !has;
  // funciones profesionales: mapa de calor, calendario, objetivo, alertas de precio, riesgo, valuación, reporte
  try {
    renderPro(root, A, o, { q, lineChart, ro, S: allSeries(), G: groupLots(A.ab, false).sort((a, b) => b.w - a.w), CAL, SECT, nombre, esc, pc, pcu, usd, usdS, p2, fd, fds, cls, dec, uid: window.__auth && window.__auth.uid, divon: DIVON, today: today() });
  } catch (e) { console.error("pro", e); }
  q("alerts").innerHTML = o.alertsHTML ? o.alertsHTML(A) : "";
  if (o.onAlerts) o.onAlerts(root);
  q("kpis").innerHTML = K.map(([l, v, h, c]) => `<div class="kpi"><small>${esc(l)}</small><b class="${c}">${esc(v)}</b><i>${esc(h)}</i></div>`).join("");

  // gráficos con período
  const evm = q("evm");
  // qué muestra el gráfico: "plata" (saldo vs capital aportado), "pct" (rendimiento %) o "inf" (vs inflación)
  const evModo = () => { const m = LS.get("cc.evm") || "plata"; return !PR_ || PREF.ocultar ? "pct" : ["plata", "pct", "inf"].includes(m) ? m : "plata"; };
  const modoPlata = () => evModo() === "plata", modoInf = () => evModo() === "inf";
  evm.hidden = !PR_;
  const marcarEv = () => evm.querySelectorAll("[data-ev]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.ev === evModo())));
  marcarEv();
  evm.querySelectorAll("[data-ev]").forEach((b) => { b.onclick = () => { LS.set("cc.evm", b.dataset.ev); marcarEv(); drawPer(); }; });
  if (!root._leg0) root._leg0 = q("leg").innerHTML; // leyenda original (rendimiento %)
  const leg0 = root._leg0;
  const drawPer = () => {
    const pi = root._per, [, p] = PERIODOS[pi], n = A.dates.length;
    if (modoInf() && !ipcP) cargarIPC().then(() => { if (ipcDe()) drawPer(); else { LS.set("cc.evm", "plata"); marcarEv(); drawPer(); } });
    const II = modoInf() ? ipcDe() : null;
    if (II) {
      const deDonde = II === IPC.ars ? "del INDEC (estás mirando en pesos)" : "de EE. UU. (estás mirando en dólares)";
      let j0 = 0;
      if (p === "ytd") { const y = (A.dates[n - 1] || "").slice(0, 4); j0 = Math.max(0, A.dates.findIndex((d) => d >= y + "-01-01") - 1); } else if (p) j0 = Math.max(0, n - 1 - p);
      const fechas = A.dates.slice(j0), D = PR_.diario(fechas), L = fechas.length - 1, fI = D.infl[L];
      const corto = (v) => { const x = v * PREF.factor(false), a = Math.abs(x), Lc = window.LOC || "es-AR"; return a >= 1e6 ? `${(x / 1e6).toLocaleString(Lc, { maximumFractionDigits: 1 })} M` : a >= 1e3 ? `${(x / 1e3).toLocaleString(Lc, { maximumFractionDigits: 1 })} mil` : `${Math.round(x)}`; };
      if (fI == null) {
        q("leg").innerHTML = `<span class="sub">Para comparar con la inflación hacen falta los datos del INDEC desde tu primera compra (hoy tenemos desde ${II.ini.split("-").reverse().join("/")}). Probá con un período más corto.</span>`;
        lineChart(q("chart"), { dates: fechas, fmt: (v) => usd(v), fmtAxis: corto, emptyMsg: o.emptyMsg, series: [{ name: "Saldo", v: D.saldo, color: "var(--accent)", w: 2.5, area: true }] });
      } else {
        const g = D.saldo[L] - fI;
        q("leg").innerHTML = `<span><i style="background:var(--accent)"></i>Saldo <b class="${cls(g)}">${usd(D.saldo[L])}</b></span><span><i style="background:#c084fc"></i>Tus aportes ajustados por inflación <b>${usd(fI)}</b></span><span class="ev-veredicto ${cls(g)}">${g >= 0 ? "Le ganás a la inflación" : "La inflación te gana"} por <b>${usd(Math.abs(g))}</b>${fI ? ` (${pc(g / fI)})` : ""}</span>`;
        lineChart(q("chart"), { dates: fechas, fmt: (v) => usd(v), fmtAxis: corto, emptyMsg: o.emptyMsg,
          series: [{ name: "Aportes ajustados por inflación", v: D.infl, color: "#c084fc", w: 2, dash: "6 5" }, { name: "Saldo", v: D.saldo, color: "var(--accent)", w: 2.5, area: true }],
          extraTip: (i) => { const x = D.infl[i]; if (x == null) return ""; const d = D.saldo[i] - x; return `<div class="d" style="margin-top:2px">${d >= 0 ? "Le ganás a la inflación por" : "La inflación te gana por"} <b class="${cls(d)}">${usd(Math.abs(d))}</b></div>`; } });
        q("leg").insertAdjacentHTML("beforeend", `<span class="sub ev-nota"${II.ult < today().slice(0, 7) ? ' title="Los meses que todavía no se publicaron se estiman con la última inflación conocida."' : ""}>Línea violeta: lo que pusiste, ajustado por la inflación ${deDonde}.</span>`);
      }
      lineChart(q("dd"), { dates: A.dates.slice(j0), fmt: (v, d) => pcu(v, d), neg: true, emptyMsg: "",
        series: [{ name: "S&P 500", v: (A.ddB || []).slice(j0), color: "var(--spy)", w: 1.25 }, { name: o.label, v: (A.dd || []).slice(j0), color: "var(--neg)", w: 1.75, area: true }] });
      return;
    }
    if (modoPlata() || modoInf()) {
      let j0 = 0;
      if (p === "ytd") { const y = (A.dates[n - 1] || "").slice(0, 4); j0 = Math.max(0, A.dates.findIndex((d) => d >= y + "-01-01") - 1); } else if (p) j0 = Math.max(0, n - 1 - p);
      const fechas = A.dates.slice(j0), D = PR_.diario(fechas), L = fechas.length - 1;
      // eje abreviado; con zoom (paso chico entre líneas) lleva más decimales para que no se repitan ("1 mil", "1 mil")
      const corto = (v, _d, st) => { const x = v * PREF.factor(false), a = Math.abs(x), sf = st ? Math.abs(st * PREF.factor(false)) : null, L = window.LOC || "es-AR";
        return a >= 1e6 ? `${(x / 1e6).toLocaleString(L, { maximumFractionDigits: sf && sf < 1e5 ? 2 : 1 })} M` : a >= 1e3 ? `${(x / 1e3).toLocaleString(L, { maximumFractionDigits: sf && sf < 100 ? 2 : sf && sf < 1000 ? 1 : 0 })} mil` : `${Math.round(x)}`; };
      const g = D.saldo[L] - D.aportado[L];
      q("leg").innerHTML = `<span><i style="background:var(--accent)"></i>Saldo <b class="${cls(g)}">${usd(D.saldo[L])}</b></span><span><i style="background:#f5b942"></i>Capital aportado <b>${usd(D.aportado[L])}</b></span><span><i style="background:var(--spy)"></i>Misma plata en el S&amp;P 500 <b>${usd(D.spy[L])}</b></span>`;
      lineChart(q("chart"), { dates: fechas, fmt: (v) => usd(v), fmtAxis: corto, emptyMsg: o.emptyMsg,
        series: [{ name: "S&P 500 (misma plata)", v: D.spy, color: "var(--spy)", w: 1.75 }, { name: "Capital aportado", v: D.aportado, color: "#f5b942", w: 2, dash: "6 5" }, { name: "Saldo", v: D.saldo, color: "var(--accent)", w: 2.5, area: true }],
        extraTip: (i) => { const d = D.saldo[i] - D.aportado[i]; return `<div class="d" style="margin-top:2px">${d >= 0 ? "Ganás" : "Perdés"} <b class="${cls(d)}">${usd(Math.abs(d))}</b>${D.aportado[i] ? ` (${pc(d / D.aportado[i])})` : ""}</div>`; } });
      lineChart(q("dd"), { dates: A.dates.slice(j0), fmt: (v, d) => pcu(v, d), neg: true, emptyMsg: "",
        series: [{ name: "S&P 500", v: (A.ddB || []).slice(j0), color: "var(--spy)", w: 1.25 }, { name: o.label, v: (A.dd || []).slice(j0), color: "var(--neg)", w: 1.75, area: true }] });
      return;
    }
    q("leg").innerHTML = leg0;
    let i0 = 0;
    if (p === "ytd") { const y = (A.dates[n - 1] || "").slice(0, 4); i0 = Math.max(0, A.dates.findIndex((d) => d >= y + "-01-01") - 1); }
    else if (p) i0 = Math.max(0, n - 1 - p);
    const sl = (a) => a.slice(i0);
    const P0 = A.P[i0], B0 = A.B[i0];
    const vp = sl(A.P).map((v) => v / P0 - 1), vb = sl(A.B).map((v) => v / B0 - 1);
    q("lgA").textContent = vp.length ? pc(vp[vp.length - 1]) : ""; q("lgA").className = cls(vp[vp.length - 1]);
    q("lgB").textContent = vb.length ? pc(vb[vb.length - 1]) : "";
    lineChart(q("chart"), { dates: sl(A.dates), fmt: (v, d) => pc(v, d), emptyMsg: o.emptyMsg,
      series: [{ name: "S&P 500", v: vb, color: "var(--spy)", w: 1.75 }, { name: o.label, v: vp, color: "var(--accent)", w: 2.5, area: true }],
      extraTip: (i) => `<div class="d" style="margin-top:2px">Diferencia <b>${pts(vp[i] - vb[i])}</b></div>` });
    lineChart(q("dd"), { dates: sl(A.dates), fmt: (v, d) => pcu(v, d), neg: true, emptyMsg: "",
      series: [{ name: "S&P 500", v: sl(A.ddB || []), color: "var(--spy)", w: 1.25 }, { name: o.label, v: sl(A.dd || []), color: "var(--neg)", w: 1.75, area: true }] });
  };
  const perB = root.querySelectorAll('[data-k="per"] button[data-p]');
  perB.forEach((b) => (b.onclick = () => { root._per = +b.dataset.p; perB.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); drawPer(); }));
  if (has) drawPer(); else { lineChart(q("chart"), { dates: [], series: [], fmt: pc, emptyMsg: o.emptyMsg }); lineChart(q("dd"), { dates: [], series: [], fmt: pc, emptyMsg: "" }); }
  q("ddNow").textContent = has ? `hoy ${pcu(M.curdd)} · peor ${pcu(M.mdd)}` : "";

  // posiciones abiertas, agrupadas por activo (varias compras del mismo ticker = una posición)
  const GP = groupLots(A.ab, false).sort((a, b) => b.w - a.w);
  const maxW = Math.max(0.0001, ...GP.map((g) => g.w));
  q("nab").textContent = `${GP.length} ${GP.length === 1 ? "posición" : "posiciones"}`;
  q("pos").innerHTML = GP.length ? GP.map((g) => {
    // cada posición: lo que vale y cuánto ganás o perdés (grande), y debajo el detalle
    // en Mi cartera "como tu broker" (MEP o pesos), cada fila con el mismo precio que el saldo: el del CEDEAR en BYMA
    const vB = g.v != null && o.money && (PREF.brokerActivo() || PREF.enPesos()) ? precioBroker(g.t, g.v) || g.v : g.v;
    // la ganancia de cada fila en la MISMA base que el saldo: cada compra con el dólar de ese día (ver plataReal). Así las
    // filas suman la ganancia de lo que tenés, y con lo ya ganado por ventas da la "Ganancia" de arriba.
    const cG = PR_ && g.qty != null ? g.lots.reduce((s2, x) => s2 + x.e.q * x.e.px * Kd(x.e.f), 0) / PR_.Kt : null;
    const val = g.qty != null && vB != null ? g.qty * vB : null, gan = val != null && cG ? val - cG : val != null && g.avg ? g.qty * (vB - g.avg) : null;
    const rF = cG && gan != null ? gan / cG : g.r;
    const V = VIVO, pa = V && V.a && V.a[g.t], hoyR = pa > 0 && g.v != null && V.fecha >= (A.dates[A.dates.length - 1] || "") ? g.v / pa - 1 : null;
    const dif = g.r != null && g.rs != null ? g.r - g.rs : null, btc = g.qty > 0 && BTC_ETF[g.t] ? btcPorAccion(g.t) : null;
    return `<div class="prow pc ${rF > 0 ? "gana" : rF < 0 ? "pierde" : ""}"><div class="av">${esc(g.t.replace(/\..*/, "").slice(0, 4))}</div>
      <div><button type="button" class="ptk tkl" data-fund="${esc(g.t)}" title="Ver el análisis fundamental de ${esc(g.t)}">${esc(g.t)} <span class="tkl-i">›</span></button><div class="pnm">${esc(g.n)}${SECT[g.t] ? " · " + esc(SECT[g.t]) : ""}</div></div>
      <div class="pc-v">${val != null ? `<b class="pc-val">${usd(val)}</b>` : ""}<span class="pc-g ${cls(rF)}">${gan != null ? `${usdS(gan)} · ` : ""}${pc(rF)}</span></div>
      <div class="pc-info">
        ${g.qty != null ? `<span class="pc-chip"><b>${nq(g.qty)}</b> acc.</span>` : ""}${btc ? `<span class="pc-chip btc-eq" title="Cada acción de ${esc(g.t)} respalda ≈ ${nfAR(btc, 0, 6)} BTC">₿ <b>${btcTxt(g.qty * btc)}</b></span>` : ""}<span class="pc-chip">Peso <b>${pcu(g.w)}</b></span>${hoyR != null ? `<span class="pc-chip ${cls(hoyR)}">Hoy <b>${pc(hoyR)}</b></span>` : ""}
      </div>
      <div class="pc-px"><span>${g.lots.length > 1 ? "Costo prom." : "Compraste a"} <b>${p2(g.avg)}</b></span><span class="pc-fl" aria-hidden="true">→</span><span>Hoy <b>${g.v != null ? p2(g.v) : "—"}</b></span></div>
      ${dif != null ? `<div class="pc-sp ${dif >= 0 ? "pos" : "neg"}">${dif >= 0 ? "Le ganás" : "Le perdés"} al S&amp;P 500 por <b>${nfmt(Math.abs(dif * 100), 1)} pts</b> <span class="sub">(S&amp;P ${pc(g.rs)} en el mismo período)</span></div>` : ""}
      <div class="pdet"><span>Desde ${fds(g.f0)} · ${days(g.f0, g.fe)} días</span></div>
      <div class="wbar"><i style="width:${(g.w / maxW) * 100}%"></i></div>${g.lots.length > 1 ? lotsHTML(g, o.lotActions) : ""}${o.groupActions ? o.groupActions(g) : ""}</div>`;
  }).join("")
    : `<div class="empty">${esc(o.emptyPos || "Sin posiciones abiertas por ahora.")}</div>`;

  // distribución
  q("allocWrap").hidden = !GP.length;
  if (GP.length) {
    const top = GP.slice(0, 8), rest = GP.slice(8).reduce((s, g) => s + g.w, 0);
    const rows = top.map((g) => [g.t, g.w]).concat(rest > 0 ? [["Otras", rest]] : []);
    const mx = Math.max(...rows.map((r) => r[1]));
    q("alloc").innerHTML = rows.map(([t, w]) => `<div class="bar-r"><span>${esc(t)}</span><div class="bar-t"><i style="width:${(w / mx) * 100}%"></i></div><b>${pcu(w)}</b></div>`).join("");
    const sec = {}; GP.forEach((g) => { const s = SECT[g.t] || "Otros"; sec[s] = (sec[s] || 0) + g.w; });
    const sr = Object.entries(sec).sort((a, b) => b[1] - a[1]), ms = Math.max(...sr.map((r) => r[1]));
    q("sect").innerHTML = sr.map(([s, w]) => `<div class="bar-r"><span>${esc(s)}</span><div class="bar-t"><i class="acc" style="width:${(w / ms) * 100}%"></i></div><b>${pcu(w)}</b></div>`).join("");
  }

  // tu plata en dólares (solo si todas las compras tienen cantidad)
  const mon = q("money");
  if (o.money && A.E.length) {
    if (A.pond) {
      let val = 0, cost = 0, real = 0, costC = 0;
      const Kt0 = Kd(A.dates[A.dates.length - 1]), kk = (d) => Kd(d) / Kt0;
      A.E.forEach((x) => { const e = x.e; if (x.c.fin) { real += e.q * (e.pv * kk(e.fv) - e.px * kk(e.f)); costC += e.q * e.px * kk(e.f); } else { cost += e.q * e.px * kk(e.f); val += e.q * (x.c.v ?? e.px); } });
      const brD = (o.broker || []).reduce((s2, d) => s2 + d.usd, 0);
      const estD = A.E.reduce((s2, x) => s2 + x.e.q * (x.c.dps || 0), 0);
      const divs = (o.broker || []).length ? brD : estD;
      const un = val - cost, tot = un + real + divs;
      const T = [["Valor de mercado", usd(val), "posiciones abiertas", ""], ["Costo de tus posiciones", usd(cost), "lo que pagaste por lo que tenés hoy", ""],
        ["Ganancia no realizada", usdS(un), cost ? pc(un / cost) : "", cls(un)], ["Ganancia realizada", usdS(real), costC ? pc(real / costC) + " sobre lo vendido" : "por ventas", cls(real)],
        ["Dividendos", usdS(divs), (o.broker || []).length ? "cobrados según tu broker" : "estimado bruto", cls(divs)],
        ["Ganancia total", usdS(tot), "con dividendos", cls(tot)]];
      mon.innerHTML = `<section class="card"><div class="card-h"><h2>Detalle de tu capital</h2><span class="sub">${PREF.enPesos() ? "al dólar MEP de hoy" : "precios en EE. UU."}, sin comisiones</span></div><div class="kpis k6">${T.map(([l, v, h, c]) => `<div class="kpi"><small>${esc(l)}</small><b class="${c}">${esc(v)}</b><i>${esc(h)}</i></div>`).join("")}</div></section>`;
    } else mon.innerHTML = `<div class="info">Para ver tu <b>capital en dólares</b> (valor de mercado, invertido y ganancia en US$) cargá la cantidad de acciones en todas tus compras, o importá el archivo de tu broker.</div>`;
  } else mon.innerHTML = "";

  // dividendos
  {
    const G2 = groupLots(A.E, false).map((g) => {
      const allQ = g.lots.every((x) => x.e.q > 0);
      const cash = allQ ? g.lots.reduce((s2, x) => s2 + x.e.q * (x.c.dps || 0), 0) : null;
      const cost = allQ ? g.lots.reduce((s2, x) => s2 + x.e.q * x.e.px, 0) : null;
      const yoc = allQ ? (cost ? cash / cost : 0) : mean(g.lots.map((x) => (x.c.dps || 0) / x.e.px));
      return { t: g.t, n: g.n, dps: mean(g.lots.map((x) => x.c.dps || 0)), cash, yoc };
    }).filter((g) => g.dps > 0).sort((a, b) => b.yoc - a.yoc);
    const tot = A.pond ? G2.reduce((s2, g) => s2 + (g.cash || 0), 0) : null;
    const br = o.broker || [];
    const brTot = br.reduce((s2, d) => s2 + d.usd, 0);
    q("divSub").textContent = DIVS ? "brutos, según Yahoo Finance" : "cargando…";
    let h = "";
    if (has && o.aporte != null) h += `<div class="vs2"><div><div class="lbl">Aporte al rendimiento</div><div class="mid ${cls(o.aporte)}">${pts(o.aporte)}</div><div class="sub">${DIVON ? "ya incluido arriba" : "no incluido: elegí “Con dividendos”"}</div></div><div><div class="lbl">${A.pond ? "Cobrados (estimado)" : "Empresas que pagaron"}</div><div class="mid">${A.pond ? usd(tot) : G2.length}</div><div class="sub">${A.pond ? "brutos, antes de impuestos" : "mientras estuvieron en cartera"}</div></div></div>`;
    h += G2.length ? `<div class="tbl-wrap"><table class="mtab"><thead><tr><th>Activo</th><th class="n">Por acción</th><th class="n">S/ costo</th>${A.pond ? '<th class="n">Cobrado</th>' : ""}</tr></thead><tbody>${G2.map((g) =>
      `<tr><td><b>${esc(g.t)}</b><span class="h">${esc(g.n)}</span></td><td class="n s">${p2(g.dps)}</td><td class="n pos">${pc(g.yoc)}</td>${A.pond ? `<td class="n">${usd(g.cash)}</td>` : ""}</tr>`).join("")}</tbody></table></div>`
      : `<div class="empty">${A.E.length ? "Ninguna de las empresas pagó dividendos mientras estuvo en cartera." : "Aparecen cuando haya posiciones."}</div>`;
    if (br.length) {
      const byT = {}; br.forEach((d) => { byT[d.t] = byT[d.t] || { usd: 0, n: 0, last: "" }; byT[d.t].usd += d.usd; byT[d.t].n++; if (d.f > byT[d.t].last) byT[d.t].last = d.f; });
      const byY = {}; br.forEach((d) => { const y = d.f.slice(0, 4); byY[y] = (byY[y] || 0) + d.usd; });
      h += `<h3>Cobrados según tu broker</h3><p class="sub">Total <b>${usd(brTot)}</b> en ${br.length} ${br.length === 1 ? "pago" : "pagos"} · ${Object.keys(byY).sort().reverse().map((y) => `${y}: ${usd(byY[y])}`).join(" · ")}</p>
        <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Activo</th><th class="n">Pagos</th><th class="n">Último</th><th class="n">Total</th></tr></thead><tbody>${Object.entries(byT).sort((a, b) => b[1].usd - a[1].usd).map(([t, d]) =>
          `<tr><td><b>${esc(t)}</b></td><td class="n s">${d.n}</td><td class="n s">${fds(d.last)}</td><td class="n pos">${usd(d.usd)}</td></tr>`).join("")}</tbody></table></div>`;
    } else if (o.money) h += `<p class="note">Si importás el archivo de movimientos de tu broker, acá también aparecen los dividendos que cobraste de verdad (netos).</p>`;
    h += o.money ? `<p class="note">Los dividendos de Yahoo Finance son brutos por acción de EE. UU. En los CEDEARs se retiene un 30 % en EE. UU., así que lo que cobrás es menos.</p>` : `<p class="note">Dividendos brutos por acción, en dólares.</p>`;
    if (o.money) h = htmlProyDiv(proyDiv(A)) + (h ? `<h3>Lo que ya cobraste</h3>` + h : "");
    q("divBody").innerHTML = h;
  }

  // indicadores
  q("mNote").textContent = has ? `${M.n} ruedas de historia · ${A.pond ? "ponderado por lo invertido" : "cada compra pesa igual"}` : "";
  const info = q("mInfo");
  if (!has) { info.hidden = false; info.innerHTML = "<b>Todavía no hay indicadores.</b> Aparecen solos con la primera compra y se completan a medida que pasan los días."; }
  else if (M.n < 63) {
    info.hidden = false;
    info.innerHTML = `<b>¿Por qué algunos indicadores dicen "—"?</b> Hay <b>${M.n}</b> ${M.n === 1 ? "rueda" : "ruedas"} (días de mercado) de historia. ` +
      (M.n < 20 ? `Los indicadores de riesgo (volatilidad, Sharpe, Sortino, beta, alfa, correlación, tracking error y capturas) aparecen con <b>20 ruedas</b>, más o menos 1 mes: faltan <b>${falta(20)}</b>. ` : "") +
      `El anualizado y el Calmar aparecen con <b>63 ruedas</b>, unos 3 meses: faltan <b>${falta(63)}</b>. Con menos días esos números engañan: un par de días muy buenos o muy malos los dispararían.`;
  } else info.hidden = true;

  const NA = '<span title="No aplica: este indicador se mide contra el S&P 500">n/a</span>';
  // [etiqueta, valor de la cartera (texto o null), S&P (texto), aclaración, clase, motivo si falta]
  const need20 = `Falta: se calcula con 20 ruedas (≈1 mes). Faltan ${falta(20)}.`;
  const need63 = `Falta: se calcula con 63 ruedas (≈3 meses). Faltan ${falta(63)}.`;
  const R = (l, a, b, h, ca, why) => {
    const miss = a == null || a === "—";
    const hint = miss && why ? why : h;
    return `<tr><td>${esc(l)}${hint ? `<span class="h${miss && why ? " why" : ""}">${esc(hint)}</span>` : ""}</td><td class="n ${miss ? "s" : ca || ""}">${miss ? "—" : a}</td><td class="n s">${b}</td></tr>`;
  };
  const v = (x, f) => (x == null || !isFinite(x) ? null : f(x));
  const G = (t) => `<tr class="grp"><td colspan="3">${esc(t)}</td></tr>`;
  const posTxt = (x) => (x ? `<button type="button" class="tkl" data-fund="${esc(x.e.t)}">${esc(x.e.t)}</button> ${pc(x.c.r)}` : null);
  const noLoss = "Todavía ninguna posición está en pérdida.", noWin = "Todavía ninguna posición está en ganancia.";
  q("metrics").innerHTML = has ? `<thead><tr><th>Indicador</th><th class="n">${esc(o.label)}</th><th class="n">S&amp;P 500</th></tr></thead><tbody>` +
    G("Rendimiento") +
    R("Rendimiento total", v(M.total, pc), pc(M.totalB), "", cls(M.total)) +
    R("Anualizado (CAGR)", v(M.cagr, pc), pc(M.cagrB), "", cls(M.cagr), need63) +
    R("Mejor día", v(M.best, pc), pc(M.bestB)) + R("Peor día", v(M.worst, pc), pc(M.worstB)) +
    R("Días en suba", v(M.pctUp, pcu), pcu(M.pctUpB)) +
    G("Riesgo") +
    R("Volatilidad anual", v(M.vol, pcu), pcu(M.volB), "", "", need20) +
    R("Caída máxima", v(M.mdd, pcu), pcu(M.mddB), "", M.mdd < 0 ? "neg" : "") +
    R("Caída actual", v(M.curdd, pcu), pcu(M.curddB)) +
    R("Ratio de Sharpe", v(M.sharpe, dec), dec(M.sharpeB), "tasa libre de riesgo 4 %", "", need20) +
    R("Ratio de Sortino", v(M.sortino, dec), dec(M.sortinoB), "", "", need20) +
    R("Ratio de Calmar", v(M.calmar, dec), dec(M.calmarB), "", "", M.cagr == null ? need63 : "Sin caídas todavía: no hay contra qué dividir.") +
    G("Frente al S&P 500") +
    R("Beta", v(M.beta, dec), "1,00", "", "", need20) + R("Alfa anual (Jensen)", v(M.alpha, pc), NA, "", cls(M.alpha), need20) +
    R("Correlación", v(M.corr, dec), "1,00", "", "", need20) + R("Tracking error", v(M.te, pcu), NA, "", "", need20) +
    R("Information ratio", v(M.ir, dec), NA, "", "", need20) +
    R("Captura alcista", v(M.upcap, (x) => pcu(x, 0)), "100%", "días que el S&P sube", "", need20) +
    R("Captura bajista", v(M.dncap, (x) => pcu(x, 0)), "100%", "días que el S&P baja", "", need20) +
    G("Posiciones") +
    R("Abiertas / cerradas", `${M.nab} / ${M.nce}`, NA) +
    R("En ganancia", v(M.hit, (x) => pcu(x, 0)), NA) + R("Le ganan al S&P", v(M.beat, (x) => pcu(x, 0)), NA) +
    R("Ganancia promedio", v(M.avgWin, pc), NA, "", "pos", noWin) + R("Pérdida promedio", v(M.avgLoss, pc), NA, "", "neg", noLoss) +
    R("Ganancia / pérdida promedio", v(M.payoff, dec), NA, "", "", M.avgWin == null ? noWin : noLoss) +
    R("Profit factor", v(M.pf, dec), NA, "", "", M.avgLoss == null ? noLoss + " Sin pérdidas no hay contra qué dividir." : "") +
    R("Mejor posición", posTxt(M.bestPos), NA) + R("Peor posición", posTxt(M.worstPos), NA) +
    R("Días promedio en cartera", M.hold != null ? String(M.hold) : null, NA) +
    R("Mayor peso", v(M.maxW, pcu), NA, "", "", "Sin posiciones abiertas.") +
    R("Posiciones efectivas", v(M.effN, (x) => dec(x, 1)), NA, "diversificación real", "", "Sin posiciones abiertas.") +
    "</tbody>" : "";
  q("metrics").hidden = !has;

  // mensual
  const Y = has ? monthly(A) : {};
  const ys = Object.keys(Y).sort().reverse();
  const cell = (o2) => {
    if (!o2) return `<td class="na">·</td>`;
    const a = Math.min(1, Math.abs(o2.p) / 0.08) * 0.36 + 0.06;
    const bg = o2.p >= 0 ? `rgba(46,229,157,${a.toFixed(2)})` : `rgba(255,107,129,${a.toFixed(2)})`;
    return `<td style="background:${bg}" title="Cartera ${pc(o2.p)} · S&P ${pc(o2.b)}">${pc(o2.p)}</td>`;
  };
  q("months").innerHTML = ys.length ? `<table class="heat"><thead><tr><th class="y">Año</th>${MES.map((m) => `<th>${m}</th>`).join("")}<th>Año</th></tr></thead><tbody>${ys.map((y) => {
    const tot = Object.values(Y[y]).reduce((s, o2) => ({ p: s.p * (1 + o2.p), b: s.b * (1 + o2.b) }), { p: 1, b: 1 });
    return `<tr><th class="y">${y}</th>${MES.map((_, i) => cell(Y[y][i + 1])).join("")}<td class="tot ${cls(tot.p - 1)}" title="S&P ${pc(tot.b - 1)}">${pc(tot.p - 1)}<br><span class="sub" style="font-weight:500">S&P ${pc(tot.b - 1)}</span></td></tr>`;
  }).join("")}</tbody></table>` : `<div class="empty">Aparece cuando haya al menos un mes de historia.</div>`;

  // cerradas, agrupadas por activo y venta
  const CE = groupLots(A.ce, true).sort((a, b) => (a.fv < b.fv ? 1 : -1));
  q("ceCard").hidden = !CE.length;
  q("nce").textContent = `${CE.length}`;
  q("closed").innerHTML = CE.length ? `<table class="mtab"><thead><tr><th>Ticker</th><th class="n">Compra</th><th class="n">Venta</th><th class="n">Resultado</th><th class="n">S&amp;P</th><th class="n">Días</th>${o.ceActions ? "<th></th>" : ""}</tr></thead><tbody>${CE.map((g) =>
    `<tr><td><b>${esc(g.t)}</b><span class="h">${g.qty != null ? nq(g.qty) + " acc." : esc(g.n)}${g.lots.length > 1 ? ` · ${g.lots.length} compras` : ""}</span></td><td class="n s">${fds(g.f0)}<span class="h">${p2(g.avg)}</span></td><td class="n s">${fds(g.fv)}<span class="h">${p2(g.pv)}</span></td><td class="n ${cls(g.r)}">${pc(g.r)}</td><td class="n s">${pc(g.rs)}</td><td class="n s">${days(g.f0, g.fv)}</td>${o.ceActions ? `<td>${o.ceActions(g)}</td>` : ""}</tr>`).join("")}</tbody></table>` : "";
  if (o.onAction) o.onAction(root);
}

// ---------- contador de visitas (GoatCounter: anónimo, sin cookies) ----------
function track(name) { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: name, title: name, event: true }); } catch (e) { /* opcional */ } }

// ---------- alertas ----------
function priceAlerts(A, S) {
  const out = [];
  groupLots(A.ab, false).forEach((g) => {
    const s2 = S[g.t];
    if (s2 && s2.length > 1) { const [d1, p1] = s2[s2.length - 1], p0 = s2[s2.length - 2][1], ch = p1 / p0 - 1; if (Math.abs(ch) >= 0.05) out.push({ k: ch < 0 ? "neg" : "pos", ic: ch < 0 ? "▼" : "▲", t: `<b>${esc(g.t)}</b> ${ch < 0 ? "cayó" : "subió"} ${pc(ch)} en el último cierre (${fds(d1)}).` }); }
    if (g.r != null && g.r <= -0.15) out.push({ k: "neg", ic: "!", tk: g.t, t: `<b>${esc(g.t)}</b> está ${pc(g.r)} desde la compra.` });
  });
  return out;
}
function alertsCard(items, extraBtn) {
  if (!items.length) return "";
  return `<section class="card alerts"><div class="card-h"><h2>Alertas</h2><span class="chip">${items.length}</span></div><ul class="al">${items.map((a) => a.tk ? `<li class="${a.k} clk"><button type="button" data-fund="${esc(a.tk)}"><span class="ic">${a.ic}</span><span>${a.t}</span><span class="al-go">Ver fundamental ›</span></button></li>` : `<li class="${a.k}"><span class="ic">${a.ic}</span><span>${a.t}</span></li>`).join("")}</ul>${extraBtn || ""}<p class="note">Avisos automáticos: movimientos de 5 % o más en un día y caídas de 15 % o más desde la compra.</p></section>`;
}

// ---------- compartir imagen ----------
async function shareImage(label, A) {
  const M = A.m || {}; if (!A.ok) return;
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), F = (w, px) => `${w} ${px}px 'Sofia Sans', system-ui, sans-serif`;
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#0a1226"); bg.addColorStop(1, "#050810"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W, 0, 0, W, 0, 700); glow.addColorStop(0, "rgba(46,229,157,.18)"); glow.addColorStop(1, "rgba(46,229,157,0)"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  try { const img = new Image(); img.src = "logo-256.png"; await img.decode(); g.drawImage(img, 68, 68, 124, 124); } catch (e) { /* sin logo */ }
  g.fillStyle = "#e9eef7"; g.font = F(800, 46); g.fillText("Nasper Capital", 220, 118);
  g.fillStyle = "#8796b0"; g.font = F(500, 30); g.fillText(label + (DIVON ? " · con dividendos" : ""), 220, 162);
  g.fillStyle = "#8796b0"; g.font = F(600, 28); g.fillText(`RENDIMIENTO DESDE EL ${fd(A.dates[1] || A.dates[0])}`, 68, 300);
  g.fillStyle = M.total >= 0 ? "#2ee59d" : "#ff6b81"; g.font = F(800, 150); g.fillText(pc(M.total), 60, 450);
  const ex = M.total - M.totalB; g.font = F(700, 38); g.fillStyle = ex >= 0 ? "#2ee59d" : "#ff6b81"; g.fillText(`${ex >= 0 ? "▲" : "▼"} ${pts(ex)} vs S&P 500 (${pc(M.totalB)})`, 68, 520);
  // gráfico
  const x0 = 68, y0 = 590, cw = W - 136, chh = 420, n = A.P.length;
  const vp = A.P.map((v) => v - 1), vb = A.B.map((v) => v - 1), all = vp.concat(vb);
  let lo = Math.min(0, ...all), hi = Math.max(0, ...all); const pad = (hi - lo) * 0.08 || 0.01; lo -= pad; hi += pad;
  const X = (i) => x0 + (i / (n - 1)) * cw, Y = (v) => y0 + ((hi - v) / (hi - lo)) * chh;
  g.strokeStyle = "rgba(135,150,176,.25)"; g.lineWidth = 2; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(x0, Y(0)); g.lineTo(x0 + cw, Y(0)); g.stroke(); g.setLineDash([]);
  const line = (v, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = "round"; g.beginPath(); v.forEach((y, i) => (i ? g.lineTo(X(i), Y(y)) : g.moveTo(X(i), Y(y)))); g.stroke(); };
  const ar = g.createLinearGradient(0, y0, 0, y0 + chh); ar.addColorStop(0, "rgba(46,229,157,.30)"); ar.addColorStop(1, "rgba(46,229,157,0)");
  g.fillStyle = ar; g.beginPath(); g.moveTo(X(0), Y(0)); vp.forEach((y, i) => g.lineTo(X(i), Y(y))); g.lineTo(X(n - 1), Y(0)); g.closePath(); g.fill();
  line(vb, "#8a97ad", 4); line(vp, "#2ee59d", 6);
  g.font = F(600, 26); g.fillStyle = "#2ee59d"; g.fillText("● " + label, x0, y0 + chh + 50); g.fillStyle = "#8a97ad"; g.fillText("● S&P 500", x0 + 330, y0 + chh + 50);
  // indicadores
  const K = [["Anualizado", M.cagr != null ? pc(M.cagr) : "—"], ["Sharpe", dec(M.sharpe)], ["Caída máx.", pcu(M.mdd)]];
  K.forEach(([l, v], i) => { const bx = 68 + i * 320; g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(bx, 1100, 296, 120); g.fillStyle = "#8796b0"; g.font = F(500, 26); g.fillText(l, bx + 24, 1146); g.fillStyle = "#e9eef7"; g.font = F(800, 40); g.fillText(v, bx + 24, 1196); });
  g.fillStyle = "#8796b0"; g.font = F(500, 26); g.fillText(location.host, 68, 1290);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  const file = new File([blob], "cartera-coco.png", { type: "image/png" });
  const text = `${label}: ${pc(M.total)} (${pts(ex)} vs S&P 500). Mirala en https://naspercapital.ar/`;
  track("compartir");
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cartera-coco.png"; document.body.appendChild(a); a.click(); a.remove();
}

// ======================= ESTADO Y DATOS =======================
let D = null, PR = null, PRS = null, NEWS = null, RES = null, MIA = [], SNAP = {}, CAL = null;
const LAST = { mia: null, coco: null }; // últimos análisis, para el asistente
// precios de la base amplia (~1.200 acciones y ETF, rama "datos") para activos de Mi cartera que no están en la base principal
// la base ampliada vive en la rama "datos" del repositorio (se llamaba cartera-coco; ahora cocoborello.github.io)
const DATOS = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
const EXTRA = {}, EXTRA_P = new Map(); let AMP = null;
let AMP_FALLO = 0;
window.__sinBaseAmplia = () => !AMP && AMP_FALLO > 0; // no se pudo bajar la lista de ~2.900 acciones de EE. UU.
async function universoAmplio() {
  if (AMP) return AMP;
  // si no se pudo bajar (sin conexión, red bloqueada), no se guarda: se reintenta a los 30 segundos
  if (AMP_FALLO && Date.now() - AMP_FALLO < 30000) return {};
  try { const r = await fetch(DATOS + "universo.json"); if (r.ok) { AMP = await r.json(); AMP_FALLO = 0; return AMP; } } catch (e) { /* sin conexión */ }
  AMP_FALLO = Date.now(); return {};
}
// data912 (gratis, desde el navegador, al instante): historial diario de TODAS las acciones de BYMA, todos los CEDEARs
// y los bonos. Se usa para lo que no está en la base de la app, así nadie tiene que esperar al robot de la noche.
const D912 = "https://data912.com/historical/";
const d912 = (tipo, t) => fetch(D912 + tipo + "/" + encodeURIComponent(t)).then((r) => (r.ok ? r.json() : null)).then((v) => (Array.isArray(v) && v.length > 5 && v[0].date ? v : null)).catch(() => null);
const RATIOS_COMUNES = [0.1, 0.125, 0.2, 0.25, 1 / 3, 0.5, 1, 2, 3, 7, 11, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 36, 40, 45, 48, 50, 60, 64, 72, 75, 80, 90, 100, 120, 125, 144, 150, 180, 200, 216, 250, 300, 400, 500];
// precio de hoy en EE. UU. de las ~3.000 acciones que trae data912 (una sola vez por visita)
let USAP = null;
const usaHoy = () => USAP || (USAP = fetch("https://data912.com/live/usa_stocks").then((r) => (r.ok ? r.json() : [])).then((L) => Object.fromEntries((Array.isArray(L) ? L : []).filter((x) => x && x.symbol && x.c > 0).map((x) => [x.symbol, x.c]))).catch(() => ({})));
window.__universo = () => universoAmplio(); // para el Inicio: lista del S&P 500
// Último recurso para un CEDEAR sin historial en ningún lado (los de Brasil, uno recién listado): su precio de hoy en
// BYMA. Queda en dólares "por acción de EE. UU." con el ratio del programa (data/ratios.json), así cuando llegue el
// historial de verdad (base amplia) sigue cuadrando; los que no cotizan en EE. UU. (PETR3, BAYN) van por CEDEAR.
// La serie es plana (sin historia): alcanza para cargarlo y valuarlo hoy, en vez de decir "no encontré su precio".
let CEDHOY = null; const SIN_HIST = new Set();
window.__sinHistorial = (t) => SIN_HIST.has(t);
// historial de cualquier acción o ETF de EE. UU. (data912 usa_stocks: {ticker, dates, prices}); BRK.B va como BRK-B
const usaHist = (t) => fetch(D912 + "usa_stocks/" + encodeURIComponent(t.replace(".", "-"))).then((r) => (r.ok ? r.json() : null)).then((v) => {
  if (!v || !Array.isArray(v.dates) || !Array.isArray(v.prices) || v.dates.length < 6) return null;
  const ini = PR && PR.fechas ? PR.fechas[0] : "2023-01-01", out = [];
  v.dates.forEach((d, i) => { const c = +v.prices[i]; if (d >= ini && c > 0) out.push([String(d).slice(0, 10), c]); });
  return out.length > 5 ? out : null;
}).catch(() => null);
// precio de hoy de todo BYMA (CEDEARs y acciones), una vez por visita
const vivoBYMA = () => CEDHOY || (CEDHOY = Promise.all(["arg_cedears", "arg_stocks"].map((x) => fetch("https://data912.com/live/" + x).then((r) => (r.ok ? r.json() : [])).catch(() => []))).then(([C, A]) => ({ c: Object.fromEntries((Array.isArray(C) ? C : []).filter((x) => x && x.symbol && x.c > 0).map((x) => [x.symbol, +x.c])), a: Object.fromEntries((Array.isArray(A) ? A : []).filter((x) => x && x.symbol && x.c > 0).map((x) => [x.symbol + ".BA", +x.c])) })));
async function ultimoRecurso(t) {
  const local = t.endsWith(".BA");
  const L = await vivoBYMA(), c = local ? L.a[t] : L.c[t], k = cclHoy();
  if (!Object.keys(L.c).length && !Object.keys(L.a).length) { CEDHOY = null; return; }
  if (local) { if (c > 0 && k) { const v = c / k; EXTRA[t] = ((PR && PR.fechas) || []).map((d) => [d, v]).concat([[today(), v]]); SIN_HIST.add(t); } return; }
  // sin ratio conocido: va "por CEDEAR" solo si no está en la base amplia (así nunca se mezcla con velas por acción)
  const U = await universoAmplio(), enBase = !!(U && U.t && U.t.includes(t));
  const r = (window.__ratioCedear && window.__ratioCedear(t)) || (!enBase && AMP ? 1 : null);
  if (!(c > 0) || !k || !r) return;
  const v = (c / k) * r, F = (PR && PR.fechas) || [], hoyD = today();
  const out = F.map((d) => [d, v]); if (!out.length || out[out.length - 1][0] < hoyD) out.push([hoyD, v]);
  EXTRA[t] = out; SIN_HIST.add(t);
}
function cargarExtra(ts) {
  const falt = [...new Set(ts)].filter((t) => t && !(PRS && PRS[t]) && !EXTRA[t]);
  if (!falt.length) return Promise.resolve(false);
  // lo de la bolsa porteña (en pesos) necesita el CCL histórico para pasarse a dólares: si todavía no llegó, se espera
  const cclListo = !(CCLH && CCLH.length)
    ? Promise.resolve(serieDolar("ccl")).then((v) => { if (!(CCLH && CCLH.length) && Array.isArray(v)) CCLH = v.filter((y) => y.venta > 0).map((y) => [String(y.fecha).slice(0, 10), +y.venta]).sort((x, y) => (x[0] < y[0] ? -1 : 1)); }).catch(() => {})
    : Promise.resolve();
  const ini = () => (PR && PR.fechas ? PR.fechas[0] : "2023-01-01");
  // pesos → dólares con el CCL de cada día (igual que un CEDEAR: así se suma al resto en US$ y se compara con el S&P 500)
  const enUSD = (fechas, cierres, mult = 1) => { const out = []; fechas.forEach((d, i) => { if (d >= ini() && cierres[i] > 0) { const k = precioEn(CCLH, d); if (k) out.push([d, (cierres[i] / k) * mult]); } }); return out; };
  return Promise.all([universoAmplio(), cclListo]).then(([U]) => {
    const set = new Set(U.t || []);
    return Promise.all(falt.map((t) => {
      if (EXTRA_P.has(t)) return EXTRA_P.get(t);
      const local = t.endsWith(".BA");
      const deBase = set.has(t) ? fetch(DATOS + "velas/" + encodeURIComponent(t) + ".json").then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
      EXTRA_P.set(t, deBase.then(async (v) => {
        if (local && !(CCLH && CCLH.length)) { EXTRA_P.delete(t); return; } // sin CCL todavía: se reintenta después
        // acción porteña de la base (Yahoo): si su último cierre no se parece al precio de hoy en BYMA, el historial está
        // mal (pasó con GAMI.BA: 15,5 en vez de 360) y se usa el de data912
        if (v && v.t && local && v.c.length) { const L = await vivoBYMA(), p = L.a[t], u = v.c[v.c.length - 1]; if (p > 0 && u > 0 && Math.abs(Math.log(p / u)) > Math.log(1.5)) v = null; }
        if (v && v.t) {
          const out = local ? enUSD(v.t, v.c) : v.t.map((d, i) => [d, v.c[i]]).filter(([d, c]) => d >= ini() && c > 0);
          if (out.length > 5) { EXTRA[t] = out; return; }
        }
        if (!/^[A-Z0-9]{1,6}(\.BA|\.[A-Z])?$/.test(t)) return; // AKO.B: clase B
        // acción o ETF de EE. UU. que no está en la base (VT, JEPI, VXUS…: lo que se compra en una cuenta internacional):
        // historial diario de data912, en dólares por acción, sin pasar por el CCL
        // (no si el código es una acción porteña sin CEDEAR: AGRO es Agrometal en BYMA y Adecoagro en Nueva York)
        if (!local) { const B = await vivoBYMA(), soloLocal = !!B.a[t + ".BA"] && !B.c[t]; if (!soloLocal) { const u = await usaHist(t); if (u) { EXTRA[t] = u; return; } } }
        if (!(CCLH && CCLH.length)) return;
        // no está en la base: se busca al instante en data912
        if (local) { const h = await d912("stocks", t.slice(0, -3)); if (h) { const out = enUSD(h.map((x) => x.date), h.map((x) => x.c)); if (out.length > 5) EXTRA[t] = out; } return EXTRA[t] ? undefined : ultimoRecurso(t); }
        const h = await d912("cedears", t); if (!h) return ultimoRecurso(t);
        // CEDEAR: precio en pesos ÷ CCL = dólares por CEDEAR. Si tenemos el precio en EE. UU. de hoy, se lleva a "por acción"
        // con el ratio (así cuadra con la cotización en vivo); si no, queda por CEDEAR.
        const out = enUSD(h.map((x) => x.date), h.map((x) => x.c)); if (out.length <= 5) return;
        const us = (VIVO && VIVO.p && VIVO.p[t]) || (await usaHoy())[t], ult = out[out.length - 1][1];
        let r = 1;
        if (us > 0 && ult > 0) { const e = us / ult; r = RATIOS_COMUNES.reduce((b, x) => (Math.abs(Math.log(x / e)) < Math.abs(Math.log(b / e)) ? x : b), 1); if (Math.abs(Math.log(r / e)) > 0.12) r = null; }
        if (r == null) return ultimoRecurso(t); // no cuadra con el precio de EE. UU.: mejor no inventar ese ratio
        EXTRA[t] = out.map(([d, c]) => [d, c * r]);
      }).catch(() => {}).then(() => { if (!EXTRA[t]) EXTRA_P.delete(t); })); // si no llegó (conexión), se reintenta la próxima vez
      return EXTRA_P.get(t);
    })).then(() => true);
  });
}
// ---------- tu plata real (como la muestra tu broker) ----------
// Cada compra y venta se convierte con el dólar de ese día; el valor de hoy, con el de hoy.
// K(d): cuántas unidades de la moneda elegida vale 1 dólar "de EE. UU." el día d
//   dólar CCL → 1 · dólar MEP → CCL/MEP (lo que hace el broker: pesos ÷ MEP) · pesos → CCL
let MEPH = null, CCLH = null;
const atH = (H, d) => { if (!H || !H.length || H[0][0] > d) return H && H.length ? H[0][1] : null; let lo = 0, hi = H.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (H[m][0] <= d) lo = m; else hi = m - 1; } return H[lo][1]; };
// dólar MEP y CCL de hoy en vivo (DolarApi), para que el saldo de hoy use el dólar de hoy y no el del cierre anterior
// dólar MEP "como el broker": el que sale de los bonos en vivo (AL30 en pesos ÷ AL30D en dólares, y GD30), que es el que
// usan Balanz, Cocos e IOL para pasar la tenencia a dólares. DolarApi puede estar unos pesos arriba o abajo (0,5 % =
// US$ 70 en una cartera de US$ 13.000): ese era el resto de la diferencia con el saldo del broker.
let MEPB = null;
function mepBonos(L) {
  if (!Array.isArray(L)) return; const m = {}; L.forEach((x) => { if (x && x.symbol && +x.c > 0) m[x.symbol] = +x.c; });
  const v = [["AL30", "AL30D"], ["GD30", "GD30D"]].map(([a, d]) => (m[a] && m[d] ? m[a] / m[d] : null)).filter((x) => x > 100);
  if (!v.length) return; const x = v.length === 2 ? (v[0] + v[1]) / 2 : v[0];
  const ref = dolarApi("bolsa") || PREF.mep; if (ref && Math.abs(Math.log(x / ref)) > 0.05) return; // un dato raro: queda DolarApi
  MEPB = x; window.__mepBonos = x; prefsVivo();
}
// Los montos se muestran con PREF.mep y PREF.ccl (prefs.js), que arrancan con el cierre de AYER (data/mep.json). Con los
// precios de hoy eso mezclaba dólares de dos días: si el MEP se movió, el saldo "como tu broker" quedaba corrido (justo
// lo que se veía contra Balanz). Apenas llegan los dólares de hoy, pasan a ser los de PREF.
function prefsVivo() {
  const c = dolarApi("contadoconliqui"), m = dolarVivo("bolsa"); let cambio = false;
  if (c > 0 && PREF.ccl !== c && (!PREF.ccl || Math.abs(Math.log(c / PREF.ccl)) < 0.15)) { PREF.ccl = c; PREF.cclF = today(); cambio = true; }
  if (m > 0 && PREF.mep !== m && (!PREF.mep || Math.abs(Math.log(m / PREF.mep)) < 0.15)) { PREF.mep = m; PREF.mepF = today(); cambio = true; }
  if (cambio) document.dispatchEvent(new CustomEvent("prefs", { detail: "mep" }));
}
window.__prefsVivo = prefsVivo;
const dolarApi = (casa) => { const L = window.__dolaresVivo, x = Array.isArray(L) ? L.find((y) => y.casa === casa) : null; return x && x.venta > 0 ? +x.venta : null; };
const dolarVivo = (casa) => (casa === "bolsa" && MEPB) || dolarApi(casa);
function Kd(d) {
  const v = PREF.mon3 ? PREF.mon3() : "ccl", hoyD = d >= today();
  const c = (hoyD && dolarVivo("contadoconliqui")) || atH(CCLH, d), m = (hoyD && dolarVivo("bolsa")) || atH(MEPH, d);
  if (v === "ccl") return 1;
  if (v === "mep") return c && m ? c / m : 1;
  return c || (m ? m * 1.035 : PREF.tc() || 1);
}
const precioEn = (s, d) => { if (!s || !s.length) return null; let lo = 0, hi = s.length - 1; if (s[0][0] > d) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= d) lo = m; else hi = m - 1; } return s[lo][1]; };
// "vs inflación" de Mi cartera. Se compara con la inflación de la moneda en la que mirás la cartera:
// · en dólares (MEP o CCL): la inflación del dólar, el índice de precios de EE. UU. (data/inflacion-usa.json);
// · en pesos: la del INDEC (data/arg/inflacion.json, o los últimos 24 meses de data/argentina.json).
// Índice: se encadenan las tasas mensuales; dentro de un mes se reparte día por día. Los meses que todavía no se
// publicaron se estiman con la última tasa conocida.
const IPC = { usa: null, ars: null }; let ipcP = null;
function armarIPC(s) {
  if (!Array.isArray(s) || !s.length) return null;
  const M = s.filter((x) => Array.isArray(x) && /^\d{4}-\d{2}/.test(x[0]) && isFinite(x[1])).map(([f, r]) => [String(f).slice(0, 7), +r / 100]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!M.length) return null;
  const fin = {}; let I = 1; M.forEach(([m, r]) => { I *= 1 + r; fin[m] = I; });
  return { fin, ini: M[0][0], ult: M[M.length - 1][0], rUlt: M[M.length - 1][1], tasa: Object.fromEntries(M) };
}
const cargarIPC = () => ipcP || (ipcP = Promise.all([
  getJSON("data/inflacion-usa.json").catch(() => null),
  getJSON("data/arg/inflacion.json").catch(() => null).then((s) => (Array.isArray(s) && s.length > 24 ? s : getJSON("data/argentina.json").then((a) => a && a.inflacion).catch(() => null))),
]).then(([u, a]) => { IPC.usa = armarIPC(u); IPC.ars = armarIPC(a); return IPC; }));
const ipcDe = () => (PREF.mon3 && PREF.mon3() === "ars" ? IPC.ars : IPC.usa); // la inflación de la moneda que estás mirando
const mesAnt = (m) => { let [y, n] = m.split("-").map(Number); n--; if (!n) { n = 12; y--; } return `${y}-${String(n).padStart(2, "0")}`; };
const mesesEntre = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
function ipcEn(I, d) {
  if (!I || !d) return null;
  const m = d.slice(0, 7); if (m < I.ini) return null;
  const dim = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(), fr = Math.min(1, +d.slice(8, 10) / dim);
  if (m <= I.ult) { const prev = m === I.ini ? 1 : I.fin[mesAnt(m)]; return prev * (1 + I.tasa[m]) ** fr; }
  return I.fin[I.ult] * (1 + I.rUlt) ** (mesesEntre(I.ult, m) - 1 + fr); // estimado: meses sin dato publicado
}
const cclEn = (d) => (d >= today() && dolarVivo("contadoconliqui")) || atH(CCLH, d);
// Resultado de tu plata: lo que pusiste vs lo que vale hoy, y la misma plata (mismas fechas) en el S&P 500.
function plataReal(A) {
  if (!A.ok || !A.pond || !A.E.length) return null;
  const S = allSeries(), spy = S.SPY, hoy = A.dates[A.dates.length - 1];
  if (!spy) return null;
  const E = A.E.map((x) => x.e).filter((e) => e.q > 0);
  const flujos = [];
  E.forEach((e) => { flujos.push({ f: e.f, v: e.q * e.px * Kd(e.f) }); if (e.fv) flujos.push({ f: e.fv, v: -e.q * e.pv * Kd(e.fv) }); });
  flujos.sort((a, b) => (a.f < b.f ? -1 : 1));
  // hoy, con el saldo "como tu broker" (MEP o pesos): cada CEDEAR a su precio en pesos de BYMA (ver precioBroker)
  const comoBroker = PREF.brokerActivo() || PREF.enPesos();
  const valor = (d) => E.reduce((s2, e) => { if (e.f > d || (e.fv && e.fv <= d)) return s2; let p = precioEn(S[e.t], d) ?? e.px; if (d === hoy && comoBroker) p = precioBroker(e.t, p) || p; return s2 + e.q * p * Kd(d); }, 0);
  const spyUnid = (d) => flujos.reduce((u, x) => (x.f <= d ? u + x.v / ((precioEn(spy, x.f) || 1) * Kd(x.f)) : u), 0);
  const spyValor = (d) => spyUnid(d) * (precioEn(spy, d) || 0) * Kd(d);
  const dias = (a, b) => (new Date(b) - new Date(a)) / 864e5;
  // Dietz modificado entre a y b (flujos ponderados por el tiempo que estuvieron invertidos)
  const dietz = (a, b, V) => {
    const Va = V(a), Vb = V(b), F = flujos.filter((x) => x.f > a && x.f <= b), T = dias(a, b) || 1;
    const neto = F.reduce((s2, x) => s2 + x.v, 0), base = Va + F.reduce((s2, x) => s2 + x.v * (dias(x.f, b) / T), 0);
    return base > 0 ? (Vb - Va - neto) / base : null;
  };
  const neto = flujos.reduce((s2, x) => s2 + x.v, 0), comprado = flujos.filter((x) => x.v > 0).reduce((s2, x) => s2 + x.v, 0);
  const Vh = valor(hoy), Sh = spyValor(hoy), Kt = Kd(hoy);
  // ganancia total (lo que vale hoy + lo que ya cobraste por ventas − lo que pusiste) sobre todo lo que compraste:
  // así una venta no infla el rendimiento (antes se dividía por lo puesto neto de ventas)
  const rTot = (V) => (comprado > 0 ? (V - neto) / comprado : null);
  const ini = flujos[0].f, antes = (d) => { const i = A.dates.findIndex((x) => x >= d); return i > 0 ? A.dates[i - 1] : null; };
  const periodo = (desde, lab) => { const a = antes(desde); if (!a || a < ini) return { lab, inicio: true, r: rTot(Vh), b: rTot(Sh), g: (Vh - neto) / Kt }; return { lab, r: dietz(a, hoy, valor), b: dietz(a, hoy, spyValor), g: (valor(hoy) - valor(a) - flujos.filter((x) => x.f > a && x.f <= hoy).reduce((s2, x) => s2 + x.v, 0)) / Kt }; };
  return {
    Kt, hoy, ini, neto, comprado, Vh, Sh,
    r: rTot(Vh), b: rTot(Sh),
    per: [periodo(A.dates[A.dates.length - 1], "Hoy"), periodo(hoy.slice(0, 7) + "-01", "En el mes"), periodo(hoy.slice(0, 4) + "-01-01", "En el año")],
    // montos expresados en "dólares de EE. UU. de hoy": money() les aplica el dólar elegido
    usd: (x) => x / Kt,
    costoAbierto: E.filter((e) => !e.fv).reduce((s2, e) => s2 + e.q * e.px * Kd(e.f), 0) / Kt,
    realizado: E.filter((e) => e.fv).reduce((s2, e) => s2 + e.q * (e.pv * Kd(e.fv) - e.px * Kd(e.f)), 0) / Kt,
    valorHoy: Vh / Kt,
    diario: (fechas) => {
      let ap = 0, k = 0, u = 0, real = 0, sinIPC = false; const out = { saldo: [], aportado: [], spy: [], infl: [] };
      const I = ipcDe(), enPesos = I && I === IPC.ars;
      fechas.forEach((d) => {
        while (k < flujos.length && flujos[k].f <= d) {
          const x = flujos[k]; ap += x.v; u += x.v / ((precioEn(spy, x.f) || 1) * Kd(x.f));
          // "vs inflación": cada aporte (o retiro) llevado a moneda de hoy con la inflación. En pesos: pasado a pesos con
          // el CCL de ese día y ajustado por el INDEC. En dólares: ajustado por la inflación de EE. UU.
          const i0 = ipcEn(I, x.f), c0 = enPesos ? cclEn(x.f) : 1; if (i0 && c0) real += ((x.v / Kd(x.f)) * c0) / i0; else sinIPC = true;
          k++;
        }
        out.saldo.push(valor(d) / Kt); out.aportado.push(ap / Kt); out.spy.push((u * (precioEn(spy, d) || 0) * Kd(d)) / Kt);
        const i1 = ipcEn(I, d), c1 = enPesos ? cclEn(d) : 1; out.infl.push(!sinIPC && i1 && c1 ? ((real * i1) / c1) * Kd(d) / Kt : null);
      });
      return out;
    },
    valorAyer: (() => { const a = antes(hoy); return a ? (valor(a) + flujos.filter((x) => x.f === hoy).reduce((s2, x) => s2 + x.v, 0)) / Kt : null; })(),
  };
}

function allSeries() { const s = Object.assign({}, EXTRA, PRS || {}); if (D && D.series) for (const k in D.series) if (!s[k] || s[k][s[k].length - 1][0] < D.series[k][D.series[k].length - 1][0]) s[k] = D.series[k]; return conVivo(s); }
function hoyMia() { return [PR && PR.actualizado, D && D.series && D.series.SPY && D.actualizado, VIVO && VIVO.fecha].filter(Boolean).sort().pop() || today(); }

// ---------- precios en vivo ----------
// El Action "Precios en vivo" deja cada 5 minutos el último precio de cada acción en vivo.json (rama datos).
// Ese precio pasa a ser el punto de hoy de cada serie: Mi cartera, Cartera Nasper, el Inicio y los gráficos se
// recalculan con la cotización que está corriendo. Se vuelve a pedir cada minuto mientras la app está a la vista.
let VIVO = null, CEDV = null;
// Precio de HOY de un CEDEAR como lo valúa el broker: su cotización en pesos en BYMA × ratio ÷ CCL de hoy (en dólares
// "de EE. UU.", la base de la app; el dólar MEP lo aplica money()). Así el saldo en MEP es pesos ÷ MEP, igual que el broker,
// aunque el CEDEAR vaya atrasado o adelantado respecto de Wall Street (pasa en la apertura). El ratio sale de lo que se
// guardó al importar; si no está, se deduce del precio de EE. UU. solo cuando no hay duda. Si algo no cierra, null.
const RAT_FINOS = [0.1, 0.125, 0.2, 0.25, 1 / 3, 0.5, 1, 2, 3, 7, 11, 33, 44, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 35, 36, 39, 40, 42, 45, 46, 48, 50, 52, 55, 58, 60, 64, 65, 70, 72, 75, 80, 90, 96, 100, 105, 120, 125, 144, 150, 160, 180, 200, 210, 216, 240, 250, 300, 400, 500, 600, 700, 750, 800, 1000];
let RAT_USR = null, RAT_USR_K = "";
function precioBroker(t, us) {
  const c = CEDV && CEDV[t], k = cclHoy(); if (!(c > 0) || !(us > 0) || !k) return null;
  const key = "cc.ratios." + ((window.__auth && window.__auth.uid) || "anon");
  if (RAT_USR_K !== key || !RAT_USR) { try { RAT_USR = JSON.parse(LS.get(key) || "{}") || {}; } catch (e) { RAT_USR = {}; } RAT_USR_K = key; }
  let r = +RAT_USR[t] || 0;
  if (!r) { const e = us / (c / k); r = RAT_FINOS.reduce((b, x) => (Math.abs(Math.log(x / e)) < Math.abs(Math.log(b / e)) ? x : b), 1); if (Math.abs(Math.log(r / e)) > 0.02) return null; }
  const px = (c * r) / k;
  return Math.abs(Math.log(px / us)) < 0.06 ? px : null;
}
window.addEventListener("storage", () => { RAT_USR = null; });
window.__ratiosCambiaron = () => { RAT_USR = null; };
// CCL de hoy: el de DolarApi si está, si no el último del historial
const cclHoy = () => { const L = window.__dolaresVivo, x = Array.isArray(L) ? L.find((d) => d.casa === "contadoconliqui") : null; return (x && x.venta > 0 && x.venta) || (CCLH && CCLH.length ? CCLH[CCLH.length - 1][1] : null); };
function conVivo(s) {
  if (!VIVO || !VIVO.p || !VIVO.fecha) return s;
  for (const t in VIVO.p) {
    const a = s[t]; let px = VIVO.p[t]; if (!a || !a.length || !(px > 0)) continue;
    if (t.endsWith(".BA")) { const k = cclHoy(); if (!k) continue; px = px / k; } // en vivo de BYMA (pesos) → dólares al CCL de hoy
    const u = a[a.length - 1];
    if (u[0] === VIVO.fecha) { if (u[1] !== px) s[t] = a.slice(0, -1).concat([[VIVO.fecha, px]]); }
    else if (u[0] < VIVO.fecha) s[t] = a.concat([[VIVO.fecha, px]]);
  }
  return s;
}
// Fecha de la rueda de Nueva York (antes de las 9:30 o el fin de semana, la última rueda) y si está abierta.
function ruedaNY() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day)), min = (+p.hour % 24) * 60 + +p.minute, dow = d.getUTCDay();
  const fer = window.__feriadosNY, esFer = (x) => !!(fer && fer.has(x.toISOString().slice(0, 10)));
  const abierto = dow >= 1 && dow <= 5 && !esFer(d) && min >= 570 && min < 960;
  if (dow === 0 || dow === 6 || esFer(d) || min < 570) { do d.setUTCDate(d.getUTCDate() - 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || esFer(d)); }
  return { fecha: d.toISOString().slice(0, 10), abierto };
}
window.__ruedaNY = ruedaNY;
let vivoGH = null, vivo912 = null;
// Dos fuentes: data912 (desde el navegador, cada minuto: acciones de EE. UU.) y vivo.json del Action
// (índices, commodities y lo que data912 no tenga). Gana el precio más nuevo.
async function cargarVivo() {
  const [gh, d9, ar, ce] = await Promise.all([
    fetch(DATOS + "vivo.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("https://data912.com/live/usa_stocks", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("https://data912.com/live/arg_stocks", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("https://data912.com/live/arg_cedears", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch("https://data912.com/live/arg_bonds", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((L) => { mepBonos(L); }).catch(() => null),
  ]);
  // CEDEARs en pesos de BYMA: con eso se valúa el saldo "como tu broker" (ver precioBroker)
  if (Array.isArray(ce)) { const m = {}, vol = {}; ce.forEach((x) => { const t = String((x && x.symbol) || ""); if (/^[A-Z]{1,6}$/.test(t) && +x.c > 0) { m[t] = +x.c; if (+x.v > 0) vol[t] = +x.v * +x.c; } }); if (Object.keys(m).length) { CEDV = m; window.__cedVol = vol; } }
  // acciones argentinas en pesos: se guardan como ALUA.BA (gráficos y fundamentales de BYMA)
  if (Array.isArray(ar) && Array.isArray(d9)) ar.forEach((x) => { if (x && x.symbol) d9.push({ ...x, symbol: x.symbol + ".BA" }); });
  if (gh && gh.p && gh.fecha) vivoGH = gh;
  if (Array.isArray(d9) && d9.length) {
    const R = ruedaNY(), p = {}, a = {};
    d9.forEach((x) => { const t = String(x.symbol || "").toUpperCase().replace(/^([A-Z]+)[-/]([A-Z])$/, "$1.$2"), c = +x.c, ch = +x.pct_change; if (!t || !(c > 0)) return; p[t] = c; if (isFinite(ch) && ch > -100) a[t] = +(c / (1 + ch / 100)).toFixed(4); });
    vivo912 = { ts: new Date().toISOString().slice(0, 19) + "Z", fecha: R.fecha, abierto: R.abierto, p, a };
  }
  // data912 manda; lo que no tiene (índices, sectores, oro…) sale del motor "Tiempo real", cada activo con su propio
  // último precio y su cierre anterior: con Wall Street cerrado se ven los últimos valores en vez de quedar vacío
  let v = vivoGH;
  if (vivoGH && !vivo912) { // sin data912: lo del motor, y lo que solo tiene cierre anterior se muestra con ese valor (sin variación)
    const p = { ...vivoGH.p }; for (const k in vivoGH.a || {}) if (!(k in p)) p[k] = vivoGH.a[k];
    v = { ...vivoGH, p, a: Object.fromEntries(Object.entries(vivoGH.a || {}).filter(([k]) => k in (vivoGH.p || {}))) };
  }
  if (vivo912) {
    const p = { ...vivo912.p }, a = { ...vivo912.a };
    if (vivoGH && vivoGH.p && (Date.now() - new Date(vivoGH.ts || 0)) < 5 * 864e5) for (const k in vivoGH.p) if (!(k in p)) { p[k] = vivoGH.p[k]; if (vivoGH.a && vivoGH.a[k] != null) a[k] = vivoGH.a[k]; }
    // antes de la apertura el motor puede tener solo el cierre anterior: se muestra ese valor (sin variación)
    if (vivoGH && vivoGH.a) for (const k in vivoGH.a) if (!(k in p)) p[k] = vivoGH.a[k]; // sin variación (no hay cierre anterior a ese)
    v = { ts: vivo912.ts, fecha: vivo912.fecha, abierto: vivo912.abierto, p, a, fuente: "data912" };
  }
  if (!v || !v.p || !v.fecha) return false;
  const antes = VIVO ? JSON.stringify(VIVO.p) + JSON.stringify(VIVO.ced || null) : "";
  v.ced = CEDV; VIVO = v; window.__vivo = v;
  if (JSON.stringify(v.p) + JSON.stringify(v.ced || null) === antes) return false;
  document.dispatchEvent(new CustomEvent("vivo", { detail: v })); return true;
}
const horaVivo = () => { if (!VIVO || !VIVO.ts) return ""; const d = new Date(VIVO.ts); return isNaN(d) ? "" : d.toLocaleTimeString((window.LOC || "es-AR"), { hour: "2-digit", minute: "2-digit", hour12: false }); };
// etiqueta de la fecha de los precios: "En vivo · 15:05" con el mercado abierto, si no "Precios al dd/mm/aaaa"
const chipPrecios = (hoy) => VIVO && VIVO.abierto && VIVO.fecha === hoy && (Date.now() - new Date(VIVO.ts)) < 40 * 60e3
  ? `<span class="chip live" title="Cotización de la rueda de hoy, se actualiza sola cada pocos minutos">En vivo · ${horaVivo()} h</span>`
  : `<span class="chip live" title="${VIVO && VIVO.fecha === hoy ? "Último precio de la rueda" : "Precio de cierre"}">Precios al ${fd(hoy)}${VIVO && VIVO.fecha === hoy && !VIVO.abierto ? " (cierre)" : ""}</span>`;
setInterval(async () => {
  if (document.hidden) return;
  const n = await noticias(); if (n && n.actualizado !== (NEWS && NEWS.actualizado)) { NEWS = n; renderNews(); reIni(); }
}, 3 * 60e3);
// noticias: las del motor "Tiempo real" (rama datos, cada 10 minutos) o las de la página; gana la más nueva
async function noticias() {
  const [a, b] = await Promise.all([fetch(DATOS + "noticias.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null), getJSON("data/noticias.json").catch(() => null)]);
  const ok = [a, b].filter((x) => x && x.actualizado && x.mercado);
  return ok.sort((x, y) => (x.actualizado < y.actualizado ? 1 : -1))[0] || null;
}
let vivoTick = 0;
setInterval(async () => {
  if (document.hidden || !PR) return;
  // con Wall Street y BYMA cerrados los precios no cambian: se consulta cada 10 minutos en vez de cada minuto
  const et = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hour12: false }).format(new Date())) % 24;
  const habil = ![0, 6].includes(new Date().getUTCDay()), rueda = habil && et >= 8 && et < 17;
  if (!rueda && vivoTick++ % 10) return;
  if (await cargarVivo()) { LAST.mia = null; LAST.coco = null; renderCoco(); renderMia(); reIni(); }
}, 60e3);
let ultCarga = Date.now();
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || !PR) return;
  // si la app quedó abierta (o en segundo plano) más de media hora, se vuelve a bajar todo: cierres del día, dólar, Cartera Nasper
  if (Date.now() - ultCarga > 30 * 60e3) { ultCarga = Date.now(); await load(); await cargarVivo(); LAST.mia = null; LAST.coco = null; renderCoco(); renderMia(); reIni(); return; }
  if (await cargarVivo()) { LAST.mia = null; LAST.coco = null; renderCoco(); renderMia(); reIni(); }
});
setInterval(() => { if (!document.hidden && PR && Date.now() - ultCarga > 30 * 60e3) { ultCarga = Date.now(); load(); } }, 5 * 60e3);
// ---------- deslizar hacia abajo para actualizar ----------
// El gesto del navegador recargaba toda la página (y volvía la animación de apertura). Ahora se frena con CSS
// (overscroll-behavior) y el mismo gesto vuelve a bajar precios, dólar y datos sin recargar nada.
let actualizando = false;
window.__actualizar = async () => {
  if (actualizando || !PR) return false; actualizando = true;
  try { ultCarga = Date.now(); await load(); await cargarVivo(); LAST.mia = null; LAST.coco = null; renderCoco(); renderMia(); reIni(); document.dispatchEvent(new CustomEvent("actualizado")); return true; }
  catch (e) { return false; } finally { actualizando = false; }
};
(() => {
  const el = document.createElement("div"); el.className = "ptr"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.innerHTML = '<i aria-hidden="true"></i><span></span>';
  document.body.appendChild(el);
  const txt = el.querySelector("span"), UMBRAL = 80;
  let y0 = null, dy = 0;
  const pinta = (d) => { const k = Math.min(1, d / UMBRAL); el.classList.toggle("ver", d > 8); el.style.transform = `translate(-50%, ${Math.round(-60 + 76 * k)}px)`; txt.textContent = d >= UMBRAL ? "Soltá para actualizar" : "Deslizá para actualizar"; };
  const ocultar = () => { el.classList.remove("ver", "carga"); el.style.transform = ""; };
  addEventListener("touchstart", (e) => {
    y0 = null; dy = 0;
    if (actualizando || e.touches.length !== 1 || window.scrollY > 0 || document.querySelector("dialog[open]")) return;
    if (e.target.closest && e.target.closest("canvas, .tv-lightweight-charts, input, textarea, select, [data-no-ptr], .splash")) return;
    y0 = e.touches[0].clientY;
  }, { passive: true });
  addEventListener("touchmove", (e) => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy <= 0 || window.scrollY > 0) { y0 = null; ocultar(); return; } pinta(dy * 0.6); }, { passive: true });
  addEventListener("touchend", async () => {
    if (y0 == null) return; const d = dy * 0.6; y0 = null;
    if (d < UMBRAL) { ocultar(); return; }
    el.classList.add("carga"); el.style.transform = "translate(-50%, 16px)"; txt.textContent = "Actualizando precios…";
    const ok = await window.__actualizar();
    txt.textContent = ok ? "✓ Precios al día" : "No se pudo actualizar"; el.classList.remove("carga");
    setTimeout(ocultar, 1100);
  }, { passive: true });
})();
function nombre(t) { return (PR && PR.nombres && PR.nombres[t]) || (AMP && AMP.nombres && AMP.nombres[t]) || ""; }

// ---------- Cartera Nasper ----------
function renderCoco() {
  if (!D) return;
  const hoy = hoyMia(), A = analyze(D.entradas || [], allSeries(), hoy), { E, ab } = A;
  LAST.coco = A;
  const ini = D.inicio || (E.length ? D.entradas.map((e) => e.f).sort()[0] : "");
  $("upd").innerHTML = E.length
    ? `${chipPrecios(hoy)} Desde el ${fd(ini)} · ${E.length} ${E.length === 1 ? "entrada" : "entradas"}`
    : `<span class="chip live">En vivo</span> La cartera comienza el ${fd(D.inicio || "2026-11-30")}. Las primeras compras aparecen acá.`;
  let extra = null;
  if (!$("dCoco")._built) extra = $("cocoExtra").content.cloneNode(true);
  const S = allSeries(), A0 = DIVON && A.ok ? analyze(D.entradas || [], S, hoy, false) : null;
  // novedades: compras y ventas de la Cartera Nasper desde la última visita
  const keys = (D.entradas || []).map((e) => `${e.t}|${e.f}|${e.fv || ""}`);
  let seen = null; try { seen = JSON.parse(LS.get("cc.seenOps") || "null"); } catch (e) { seen = null; }
  if (!seen) { seen = keys; LS.set("cc.seenOps", JSON.stringify(keys)); }
  const nuevas = (D.entradas || []).filter((e) => !seen.includes(`${e.t}|${e.f}|${e.fv || ""}`));
  const PV = window.__nasperPriv; // montos privados (solo la cuenta que gestiona la cartera)
  renderDash($("dCoco"), A, { label: "Cartera", extra, groupActions: PV ? (g) => nasperPrivFila(g, PV) : null, aporte: A0 ? A.m.total - A0.m.total : null,
    alertsHTML: (A2) => alertsCard(nuevas.map((e) => ({ k: "info", ic: "★", t: e.fv ? `La Cartera Nasper <b>vendió ${esc(e.t)}</b> el ${fds(e.fv)} a ${p2(e.pv)}.` : `La Cartera Nasper <b>compró ${esc(e.t)}</b> el ${fds(e.f)} a ${p2(e.px)}.` })).concat(priceAlerts(A2, S)),
      nuevas.length ? `<button class="btn ghost sm" type="button" data-seen>Marcar novedades como vistas</button>` : ""),
    onAlerts: (root) => { const b = root.querySelector("[data-seen]"); if (b) b.onclick = () => { LS.set("cc.seenOps", JSON.stringify(keys)); renderCoco(); }; },
    more: { label: "Estrategia", ids: ["howCard", "instalar"] }, emptyMsg: "El gráfico arranca con la primera compra, desde el 30 de noviembre.", emptyPos: "Sin posiciones abiertas por ahora." });
  { const sl = $("dCoco").querySelector('[data-k="empresas"]'), abE = (D.entradas || []).filter((e) => e.fv == null), k = abE.map((e) => e.t + e.f).join();
    if (sl && sl.dataset.k2 !== k) { sl.dataset.k2 = k; renderEmpresas(sl, abE); } }
  $("slots").innerHTML = Array.from({ length: MAX }, (_, i) => { const x = ab[i]; return x ? `<div class="slot on"><b>${esc(x.e.t)}</b><span class="${cls(x.c.r)}">${pc(x.c.r)}</span></div>` : `<div class="slot"><b style="color:var(--mut)">Libre</b><span>lugar ${i + 1}</span></div>`; }).join("");
  nasperPrivCuenta(A, PV);
  $("slotChip").textContent = `${ab.length} de ${MAX} ocupados`;
  $("slotTxt").textContent = "Hasta 2 incorporaciones por mes. Cada venta libera una posición.";
}

// ---------- Cartera Nasper: montos privados del que la gestiona ----------
// Cuánto hay en la cuenta (efectivo) y cuánto se invirtió en cada compra, en dólares. Se ve solo con una cuenta
// admins/{uid}; los datos viven en Firestore (nasperPriv/montos), nunca en data/cartera.json (público).
const kLote = (e) => `${e.t}|${e.f}`;
// los montos se muestran tal cual se cargaron (dólares de la cuenta), sin pasarlos al MEP o a pesos; el ojito los oculta
const npU = (x, signo) => (PREF.ocultar ? "US$ ••••" : (signo && x > 0 ? "+" : x < 0 ? "−" : "") + "US$ " + nfAR(Math.abs(x || 0), 2, 2));
function nasperPrivFila(g, PV) {
  const L = g.lots.map((x) => ({ e: x.e, m: +(PV.m || {})[kLote(x.e)] || 0 })), inv = L.reduce((s2, x) => s2 + x.m, 0);
  const val = g.v != null ? L.reduce((s2, x) => s2 + (x.e.px > 0 ? (x.m * g.v) / x.e.px : 0), 0) : null, gan = val != null ? val - inv : null;
  return `<div class="npriv"><span class="npriv-t">Solo vos</span>${inv > 0
    ? `<span>Invertiste <b>${npU(inv)}</b></span><span>Hoy vale <b>${val != null ? npU(val) : "—"}</b></span><span class="${cls(gan)}">Vas ${gan >= 0 ? "ganando" : "perdiendo"} <b>${gan != null ? npU(gan, 1) : "—"}</b></span>`
    : `<span class="sub">Cargá cuánto invertiste en "Tu cuenta" (arriba).</span>`}</div>`;
}
function nasperPrivCuenta(A, PV) {
  const card = $("dCoco").querySelector('[data-k="pos"]'), host = card && card.closest(".card");
  let box = $("nasperPriv");
  if (!PV || !host) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement("div"); box.id = "nasperPriv"; box.className = "card npriv-card"; host.parentNode.insertBefore(box, host); }
  const m = PV.m || {}, ef = +PV.ef || 0;
  let inv = 0, val = 0, real = 0;
  (D.entradas || []).forEach((e) => { const x = +m[kLote(e)] || 0; if (!x || !(e.px > 0)) return;
    if (e.pv != null) { real += (x * e.pv) / e.px - x; return; }
    const a = (A.ab || []).find((y) => y.e.t === e.t && y.e.f === e.f), r = a && a.c ? a.c.r : null;
    inv += x; val += r != null ? x * (1 + r) : x; });
  const abiertas = (D.entradas || []).filter((e) => e.pv == null);
  box.innerHTML = `<div class="card-h"><h2>Tu cuenta</h2><span class="chip">Solo vos lo ves</span></div>
    <div class="npriv-grid"><div><span>Total en la cuenta</span><b>${npU(ef + val)}</b></div><div><span>Efectivo</span><b>${npU(ef)}</b></div>
    <div><span>Invertido hoy</span><b>${npU(inv)}</b></div><div><span>Vale hoy</span><b>${npU(val)}</b></div>
    <div><span>Ganancia de lo que tenés</span><b class="${cls(val - inv)}">${npU(val - inv, 1)}</b></div><div><span>Ganancia de ventas</span><b class="${cls(real)}">${npU(real, 1)}</b></div></div>
    <details class="npriv-ed"><summary>Cargar montos</summary><form id="npForm">
      <label>Efectivo en la cuenta (US$)<input inputmode="decimal" name="ef" value="${ef || ""}"></label>
      ${(D.entradas || []).map((e) => `<label>${esc(e.t)} · ${e.pv != null ? "vendida" : "compra"} del ${fds(e.f)} (US$ invertidos)<input inputmode="decimal" data-np="${esc(kLote(e))}" value="${m[kLote(e)] || ""}"></label>`).join("")}
      <button class="btn primary sm" type="submit">Guardar</button> <span class="sub" id="npMsg" role="status"></span></form></details>`;
  // 1.500,50 · 1500,5 · 1500.5 · 1.500 → número (con coma, la coma es el decimal; sin coma, un punto con 1 o 2 decimales también)
  const num = (v) => { let t = String(v || "").trim().replace(/[^\d.,]/g, "");
    t = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, "");
    const n = +t; return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
  $("npForm").onsubmit = (ev) => {
    ev.preventDefault(); const f = ev.target, m2 = {};
    f.querySelectorAll("[data-np]").forEach((i) => { const n = num(i.value); if (n) m2[i.dataset.np] = n; });
    const o = { m: m2, ef: num(f.ef.value), ts: new Date().toISOString() };
    if (!window.__nasperPrivPut) return;
    $("npMsg").textContent = "Guardando…";
    window.__nasperPrivPut(o).then(() => { window.__nasperPriv = o; renderCoco(); const b = $("npMsg"); if (b) b.textContent = "Guardado."; })
      .catch((e2) => { $("npMsg").textContent = "No se pudo guardar: " + (e2.code || e2.message) + ". ¿Publicaste las reglas nuevas de Firebase?"; });
  };
  if (!abiertas.length && !(D.entradas || []).length) box.hidden = true;
}
window.__setNasperPriv = () => { if (D) renderCoco(); };

// ---------- Mi cartera ----------
// ---------- varias carteras (por ejemplo Balanz y la Cartera Naspers) ----------
// Cada operación puede tener "c" (nombre de la cartera); sin "c" es la cartera "Principal".
// La cartera elegida (o "Todas", que las consolida) se recuerda en este dispositivo.
const UIDK = () => (window.__auth && window.__auth.uid) || "anon";
const cartDe = (m) => m.c || "Principal";
const cartSel = () => LS.get("cc.cart." + UIDK()) || "";
const enCart = (m) => { const c = cartSel(); return !c || cartDe(m) === c; };
const MIAv = () => MIA.filter(enCart);
function carteras() {
  const s = new Set(["Principal"].concat(MIA.map(cartDe)));
  try { JSON.parse(LS.get("cc.carts." + UIDK()) || "[]").forEach((x) => s.add(x)); } catch (e) { /* nada */ }
  return [...s];
}
function renderCarts() {
  const box = $("cartBar"); if (!box) return;
  const L = carteras(), sel = cartSel();
  let res = "";
  if (!sel && L.length > 1 && PR) { // consolidado: cuánto hay en cada una
    const S = allSeries(), hoy = hoyMia();
    const filas = L.map((c) => { const E = MIA.filter((m) => cartDe(m) === c); if (!E.length) return null; const A = analyze(E.map((m) => ({ ...m, n: nombre(m.t) })), S, hoy), P = plataReal(A); return P ? { c, v: P.valorHoy, r: P.r } : null; }).filter(Boolean);
    const tot = filas.reduce((a, x) => a + (x.v || 0), 0);
    if (filas.length > 1) res = `<div class="cart-res">${filas.map((x) => `<button type="button" data-cart="${esc(x.c)}"><span>${esc(x.c)}</span><b>${usd(x.v)}</b><small class="${cls(x.r)}">${pc(x.r)}</small><i style="width:${tot ? (x.v / tot) * 100 : 0}%"></i></button>`).join("")}</div>`;
  }
  box.innerHTML = `<div class="cart-chips" role="group" aria-label="Elegir cartera"><span class="sub">Cartera:</span>
    <button type="button" class="chip" data-cart="" aria-pressed="${!sel}">Todas</button>
    ${L.map((c) => `<button type="button" class="chip" data-cart="${esc(c)}" aria-pressed="${sel === c}">${esc(c)}</button>`).join("")}
    <button type="button" class="chip cart-new" id="cartNew">＋ Nueva</button></div>${res}
    <form class="cart-form" id="cartForm" hidden><input id="cartIn" maxlength="24" autocomplete="off" placeholder="Nombre, por ejemplo Balanz…" aria-label="Nombre de la nueva cartera"><button class="btn sm primary" type="submit">Crear</button><button class="btn sm ghost" type="button" id="cartNo">Cancelar</button></form>
    ${sel ? `<p class="note cart-nota">Estás viendo <b>${esc(sel)}</b>. Lo que cargues o importes ahora va a esta cartera, y "Reemplazar" solo toca esta.</p>` : ""}`;
  box.querySelectorAll("[data-cart]").forEach((b) => (b.onclick = () => { LS.set("cc.cart." + UIDK(), b.dataset.cart); renderMia(); if (window.__inicio) window.__inicio(); }));
  $("cartNew").onclick = () => { $("cartForm").hidden = false; $("cartIn").focus(); };
  $("cartNo").onclick = () => { $("cartForm").hidden = true; };
  $("cartForm").onsubmit = (e) => {
    e.preventDefault();
    const n = $("cartIn").value.trim().replace(/[<>"']/g, "").replace(/\s+/g, " ").slice(0, 24); if (!n) return;
    // "Alejo cocos" y "Alejo Cocos" son la misma: si ya existe (sin mirar mayúsculas), se abre esa en vez de crear otra
    const ya = carteras().find((c) => c.toLowerCase() === n.toLowerCase());
    if (ya) { LS.set("cc.cart." + UIDK(), ya); renderMia(); $("mMsg").textContent = `Ya tenías la cartera "${ya}": te la abrí.`; return; }
    let L2 = []; try { L2 = JSON.parse(LS.get("cc.carts." + UIDK()) || "[]"); } catch (er) { /* nada */ }
    if (!L2.includes(n)) L2.push(n); LS.set("cc.carts." + UIDK(), JSON.stringify(L2)); LS.set("cc.cart." + UIDK(), n); renderMia();
    $("mMsg").textContent = `Listo: creaste la cartera "${n}". Importá o cargá sus operaciones desde "Cargar".`;
  };
}

function saveMia() {
  const Au = window.__auth; if (!Au || !Au.uid) return false;
  const cur = {};
  MIA.forEach((m) => { const o = { t: m.t, f: m.f, px: m.px }; if (m.q > 0) o.q = m.q; if (m.pv != null) { o.fv = m.fv; o.pv = m.pv; } if (m.c && m.c !== "Principal") o.c = m.c; cur[m.id] = o; });
  const tareas = [];
  for (const id in cur) if (JSON.stringify(cur[id]) !== JSON.stringify(SNAP[id])) tareas.push(Au.put(id, cur[id]));
  for (const id in SNAP) if (!cur[id]) tareas.push(Au.del(id));
  SNAP = JSON.parse(JSON.stringify(cur));
  // se devuelve una promesa que dice si la nube aceptó TODO (para avisar de verdad si algo falló)
  const p = Promise.allSettled(tareas).then((r) => { const mal = r.filter((x) => x.status === "rejected"); if (mal.length) { const e = mal[0].reason || {}; $("mMsg").textContent = `No se pudieron guardar ${mal.length} de ${r.length} cambios: ${e.code || e.message || e}.`; } return { ok: !mal.length, total: r.length, fallas: mal.length, error: mal.length ? (mal[0].reason && (mal[0].reason.code || mal[0].reason.message)) || "error" : null }; });
  return p;
}
window.__mia = {
  pedir(ts) { const p = new Set(pendientes()); ts.forEach((t) => p.add(t)); LS.set(PEND_K(), JSON.stringify([...p].slice(0, 20))); if (typeof syncSubTickers === "function") syncSubTickers(); return !!(SUB && SUB.mia !== false); },
  pendientes: () => pendientes(),
  series: () => allSeries(), cargarSeries: (ts) => cargarExtra(ts).then(() => allSeries()), list: () => MIAv(), hoy: () => hoyMia(), nombre: (t) => nombre(t), logged: () => !!(window.__auth && window.__auth.uid),
  apply(entries, replace) {
    const c = cartSel(); if (c && c !== "Principal") entries.forEach((e) => { if (!e.c) e.c = c; });
    if (replace) MIA = MIA.filter((m) => !enCart(m)); // "Reemplazar" solo toca la cartera que estás viendo
    MIA.push(...entries); const ok = saveMia(); renderMia(); renderNews(); return ok; },
  resumenGuardado: () => ({ ops: MIAv().length, activos: new Set(MIAv().filter((m) => !m.fv).map((m) => m.t)).size, tickers: [...new Set(MIAv().filter((m) => !m.fv).map((m) => m.t))].sort() }),
  applyDiv(list, replace) {
    const Au = window.__auth; if (!Au || !Au.putDiv) return 0;
    if (replace) DIVM.forEach((d) => Au.delDiv(d.id).catch(() => {}));
    const have = new Set((replace ? [] : DIVM).map((d) => d.t + "|" + d.f));
    const nuevos = list.filter((d) => !have.has(d.t + "|" + d.f));
    nuevos.forEach((d) => Au.putDiv(`${d.t.replace(/\./g, "-")}-${d.f}`, { t: d.t, f: d.f, usd: d.usd }).catch((e) => { $("mMsg").textContent = "No se pudieron guardar los dividendos: " + (e.code || e.message) + ". Falta actualizar las reglas de Firebase."; }));
    DIVM = (replace ? [] : DIVM).concat(nuevos.map((d) => ({ id: `${d.t.replace(/\./g, "-")}-${d.f}`, ...d })));
    renderMia();
    return nuevos.length;
  },
};
window.__setDiv = (docs) => { DIVM = docs.map((d) => ({ id: d.id, ...d.data })).filter((d) => d.t && d.f && d.usd > 0); renderMia(); };
window.__setMia = (docs) => { if (docs.length && !LS.get("cc.sub.dMia") && $("dMia")._built) showSub($("dMia"), "res", false); SNAP = {}; MIA = docs.map((d) => { SNAP[d.id] = d.data; return { id: d.id, ...d.data }; }); renderMia(); renderNews();
  cargarExtra(MIA.map((m) => m.t)).then((nuevo) => { if (nuevo) { renderMia(); if (window.__graf && window.__graf.refrescar) window.__graf.refrescar(); } }); if (window.__graf && window.__graf.refrescar) window.__graf.refrescar(); };

// Compras partidas: mismo activo y mismo día (o misma venta) cargadas por separado.
// La cartera es parte de la clave: nunca se juntan (ni se mueven) compras de dos carteras distintas.
function dupKey(m) { return cartDe(m) + "|" + (m.pv == null ? `o|${m.t}|${m.f}` : `c|${m.t}|${m.f}|${m.fv}|${m.pv}`); }
function countDups() { const c = new Map(); MIA.forEach((m) => c.set(dupKey(m), (c.get(dupKey(m)) || 0) + 1)); let n = 0; c.forEach((v) => { if (v > 1) n += v; }); return n; }
function unify() {
  const g = new Map(); MIA.forEach((m) => { const k = dupKey(m); if (!g.has(k)) g.set(k, []); g.get(k).push(m); });
  const out = [];
  for (const L of g.values()) {
    if (L.length === 1) { out.push(L[0]); continue; }
    const allQ = L.every((m) => m.q > 0), base = { ...L[0] };
    if (allQ) { const q = L.reduce((s2, m) => s2 + m.q, 0); base.px = rnd(L.reduce((s2, m) => s2 + m.q * m.px, 0) / q, 4); base.q = rnd(q, 6); }
    else { base.px = rnd(mean(L.map((m) => m.px)), 4); delete base.q; }
    out.push(base);
  }
  const antes = MIA.length; MIA = out; saveMia(); return antes - out.length;
}
function armed(b, label, fn) {
  if (b.dataset.armed !== "1") { b.dataset.armed = "1"; const t = b.textContent; b.textContent = label; setTimeout(() => { b.dataset.armed = ""; b.textContent = t; }, 4000); return; }
  fn();
}
function sellFIFO(t, f, qty, p) {
  const lots = MIA.filter((m) => m.t === t && m.pv == null && m.f <= f && enCart(m)).sort((a, b) => (a.f < b.f ? -1 : 1));
  if (!lots.length) return "No hay compras de " + t + " anteriores a esa fecha.";
  const allQ = lots.every((m) => m.q > 0);
  if (!allQ || !(qty > 0)) { lots.forEach((m) => { m.fv = f; m.pv = p; }); return null; }
  const total = lots.reduce((s2, m) => s2 + m.q, 0);
  if (qty > total + 1e-9) return `Tenés ${nq(total)} acciones de ${t} compradas hasta esa fecha: no podés vender ${nq(qty)}.`;
  let rem = qty;
  for (const m of lots) {
    if (rem <= 1e-9) break;
    if (m.q <= rem + 1e-9) { m.fv = f; m.pv = p; rem -= m.q; }
    else { MIA.push({ ...m, id: m.id + "-v" + Date.now().toString(36), q: rnd(rem, 6), fv: f, pv: p }); m.q = rnd(m.q - rem, 6); rem = 0; }
  }
  return null;
}

// lo que está guardado en la cuenta, activo por activo (para comparar con el broker)
function renderRevision() {
  const box = $("revTbl"); if (!box) return;
  let R = {}; try { R = JSON.parse(LS.get("cc.ratios." + ((window.__auth && window.__auth.uid) || "anon")) || "{}"); } catch (e) { R = {}; }
  const g = {};
  MIAv().forEach((m) => { const x = g[m.t] || (g[m.t] = { q: 0, n: 0, f0: m.f, sinQ: 0, ce: 0 }); x.n++; if (m.f < x.f0) x.f0 = m.f; if (m.fv) { x.ce++; return; } if (m.q > 0) x.q += m.q; else x.sinQ++; });
  const L = Object.entries(g).sort((a, b) => b[1].q - a[1].q);
  $("revN").textContent = `${MIAv().length} ${MIAv().length === 1 ? "operación" : "operaciones"} · ${L.filter(([, x]) => x.q > 0 || x.sinQ).length} activos abiertos`;
  const nq2 = (x) => nfAR(x, 0, 4);
  box.innerHTML = L.length ? `<table class="mtab"><thead><tr><th>Activo</th><th class="n">Acciones EE. UU.</th><th class="n">CEDEAR</th><th class="n">Desde</th></tr></thead><tbody>${L.map(([t, x]) => `<tr><td><b>${esc(t)}</b>${x.ce ? `<span class="h">${x.ce} ${x.ce === 1 ? "venta" : "ventas"} cerradas</span>` : ""}</td><td class="n">${x.q > 0 ? nq2(x.q) : x.sinQ ? "sin cantidad" : "vendido"}</td><td class="n">${x.q > 0 && R[t] ? nq2(Math.round(x.q * R[t])) + `<span class="h">ratio ${R[t]}:1</span>` : "—"}</td><td class="n">${fds(x.f0)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">No tenés nada cargado.</div>`;
  const b = $("revBorrar"); b.disabled = !MIAv().length;
  b.onclick = () => {
    if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Seguro? Se borra todo. Tocá de nuevo"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "Borrar toda mi cartera"; }, 5000); return; }
    b.dataset.armed = ""; b.textContent = "Borrar toda mi cartera";
    window.__mia.apply([], true); if (!cartSel()) window.__mia.applyDiv([], true);
    $("revMsg").textContent = "Listo, tu cartera quedó vacía. Ahora importá el historial completo de tu broker con \"Reemplazar\".";
  };
}
function renderMia() {
  renderRevision();
  renderCarts();
  const S = allSeries(), hoy = hoyMia(), ents = MIAv().map((m) => ({ ...m, n: nombre(m.t) })), A = analyze(ents, S, hoy);
  LAST.mia = A;
  const nT = new Set(A.ab.map((x) => x.e.t)).size;
  $("mUpd").innerHTML = (A.E.length ? `${chipPrecios(hoy)} ${nT} ${nT === 1 ? "activo" : "activos"} en cartera · ${MIA.length} ${MIA.length === 1 ? "operación" : "operaciones"}` : "Agregá tu primera compra o importá el archivo de tu broker.");
  const nd = countDups();
  $("mDup").hidden = !nd;
  if (nd) $("mDup").innerHTML = `<b>Tenés ${nd} compras partidas</b> (mismo activo y mismo día, como los boletos que Balanz separa). Unificarlas no cambia el resultado: suma las cantidades y promedia el precio. <button class="btn primary sm" id="mDupGo" type="button">Unificar compras</button>`;
  if (nd) $("mDupGo").onclick = () => { const k = unify(); renderMia(); renderNews(); $("mMsg").textContent = `Listo: uní las compras partidas. Quedaron ${MIA.length} operaciones (${k} menos).`; };
  revisarRatios();
  const td = today();
  let vsNode = null;
  if (!$("dMia")._built) vsNode = $("miaExtra").content.cloneNode(true);
  renderDash($("dMia"), A, {
    label: "Mi cartera", money: true, extra: vsNode, extraIn: "ana", broker: DIVM,
    aporte: DIVON && A.ok ? A.m.total - analyze(ents, S, hoy, false).m.total : null,
    alertsHTML: (A2) => alertsCard(priceAlerts(A2, S).concat(alertasPropias(allSeries(), window.__auth && window.__auth.uid))),
    more: { label: "Cargar", ids: ["addCard", "impSec", "revCard", "bkCard"] }, defSub: () => (MIAv().length ? "res" : "more"),
    emptyMsg: "Agregá tu primera compra abajo y acá ves tu curva contra el S&P 500.", emptyPos: "Todavía no agregaste compras.",
    groupActions: (g) => { const t = esc(g.t); return `<details class="sellbox"><summary>Vender o borrar</summary><div class="pacts"><label>Fecha de venta<input type="date" data-gf="${t}" max="${td}" value="${td}"></label>${g.qty != null ? `<label>Acciones (de ${nq(g.qty)})<input inputmode="decimal" data-gq="${t}" placeholder="todas"></label>` : ""}<label>Precio US$<input inputmode="decimal" data-gp="${t}" placeholder="cierre del día"></label><button class="btn primary sm" data-gsell="${t}" type="button">Vender</button><button class="btn link" data-gdel="${t}" type="button">Borrar posición</button></div></details>`; },
    lotActions: (x) => `<button class="btn link" data-del="${esc(x.e.id)}" type="button">Borrar</button>`,
    ceActions: (g) => { const ids = esc(g.lots.map((x) => x.e.id).join(",")); return `<button class="btn link" data-reopen="${ids}" type="button">Reabrir</button> <button class="btn link" data-del="${ids}" type="button">Borrar</button>`; },
    onAction: (root) => {
      const after = (msg) => { saveMia(); renderMia(); renderNews(); if (msg) $("mMsg").textContent = msg; };
      root.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => armed(b, "¿Seguro? Tocá de nuevo", () => { const ids = new Set(b.dataset.del.split(",")); MIA = MIA.filter((m) => !ids.has(m.id)); after("Borrado."); })));
      root.querySelectorAll("[data-gdel]").forEach((b) => (b.onclick = () => armed(b, "¿Borrar todas las compras? Tocá de nuevo", () => { const t = b.dataset.gdel; MIA = MIA.filter((m) => !(m.t === t && m.pv == null)); after(`Borré la posición de ${t}.`); })));
      root.querySelectorAll("[data-reopen]").forEach((b) => (b.onclick = () => { const ids = new Set(b.dataset.reopen.split(",")); MIA.forEach((m) => { if (ids.has(m.id)) { delete m.fv; delete m.pv; } }); after("Reabierta."); }));
      root.querySelectorAll("[data-gsell]").forEach((b) => (b.onclick = () => {
        const t = b.dataset.gsell, sel = (k) => root.querySelector(`[data-${k}="${CSS.escape(t)}"]`);
        const f = sel("gf").value || td, qi = sel("gq"), qty = qi ? num(qi.value) : NaN;
        let p = num(sel("gp").value);
        if (!(p > 0)) { const c = makeAt(allSeries())(t, f); if (c) p = c; }
        if (!(p > 0)) { $("mMsg").textContent = "Poné el precio de venta."; return; }
        if (f > td) { $("mMsg").textContent = "La fecha no puede ser futura."; return; }
        const err = sellFIFO(t, f, qty, p);
        if (err) { $("mMsg").textContent = err; return; }
        after(`Venta de ${t} registrada a ${p2(p)} el ${fd(f)}.`);
      }));
    },
  });
  const pl = $("dMia").querySelector('[data-k="pos"]'); if (pl) pl.id = "mAb";
  renderBonosMia(pl);
  renderVsCoco(A);
  renderComportamiento(A);
  if (window.__auth && window.__auth.uid) syncSubTickers();
}

// ---------- control de ratio: compras guardadas "por CEDEAR" en vez de "por acción de EE. UU." ----------
// Si el costo por acción de una compra es 2, 3, 5… veces MENOR que el precio de mercado de ese día (y eso se repite en
// todas sus compras), casi seguro se guardó con el ratio del CEDEAR equivocado (le pasó a VIST, que figuraba 1:1 y es 3:1).
// Se ofrece corregir: cantidad ÷ k y costo × k (la plata invertida no cambia).
const RAT_K = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30];
function revisarRatios() {
  const box = $("mRat"); if (!box) return;
  const at = makeAt(allSeries()), por = {};
  MIAv().forEach((m) => { if (!(m.q > 0) || !(m.px > 0)) return; const u = at(m.t, m.f); if (!(u > 0)) return; (por[m.t] = por[m.t] || []).push({ m, e: u / m.px }); });
  const malos = [];
  for (const t in por) {
    const L = por[t], es = L.map((x) => x.e).sort((a, b) => a - b), med = es[es.length >> 1];
    const k = RAT_K.find((x) => Math.abs(Math.log(med / x)) < 0.12);
    if (k && L.every((x) => Math.abs(Math.log(x.e / k)) < 0.25)) malos.push({ t, k, L });
  }
  box.hidden = !malos.length; if (!malos.length) return;
  box.innerHTML = `<b>Revisá ${malos.length === 1 ? "este activo" : "estos activos"}:</b> ${malos.map((x) => `${esc(x.t)} figura con un costo ${x.k} veces menor que el precio de mercado de cuando compraste. Seguro el CEDEAR es de <b>${x.k} por acción</b> y quedó cargado 1 a 1.`).join(" ")} <button class="btn primary sm" type="button" id="mRatGo">Corregir</button>`;
  $("mRatGo").onclick = () => {
    malos.forEach((x) => x.L.forEach(({ m }) => { m.q = rnd(m.q / x.k, 6); m.px = rnd(m.px * x.k, 4); if (m.pv != null) m.pv = rnd(m.pv * x.k, 4); }));
    saveMia(); renderMia(); renderNews(); reIni();
    $("mMsg").textContent = `Listo: corregí ${malos.map((x) => `${x.t} (${x.k} CEDEAR = 1 acción)`).join(", ")}. La plata invertida no cambia.`;
  };
}

// ---------- tu forma de operar: win rate + payoff y frecuencia (metricas.js) ----------
function renderComportamiento(A) {
  const vs = $("vsCard"); if (!vs) return;
  const viejo = $("cmpCard");
  if (!A || !A.E || !A.E.length) { if (viejo) viejo.remove(); return; }
  modulo("metricas.js").then((Mt) => {
    const P = plataReal(A), val = P ? P.Vh / P.Kt : null;
    const m = Mt.comportamiento(A.E.map((x) => x.e), val, hoyMia(), allSeries());
    const html = Mt.htmlComportamiento(m, PREF.ocultar === true);
    const v2 = $("cmpCard"); if (v2) v2.outerHTML = html; else vs.insertAdjacentHTML("beforebegin", html);
  }).catch(() => {});
}

// ---------- bonos y ON: un solo lugar para guardarlos (este dispositivo + tu cuenta) ----------
// Se guardan en el dispositivo (cc.bonos.<uid>, para que anden sin conexión) y en la cuenta (users/<uid>/bonos),
// para verlos en todos lados. La primera vez que la cuenta los recibe, se suben los que ya estaban en el teléfono.
const BK = () => "cc.bonos." + ((window.__auth && window.__auth.uid) || "anon");
const idBono = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
const bonoLimpio = (b) => { const o = { t: String(b.t).slice(0, 12), vn: +b.vn }; if (b.pc > 0) o.pc = +b.pc; if (b.g) o.g = 1; if (b.mon === "ARS" || b.mon === "USD") o.mon = b.mon; if (b.imp) o.imp = 1; return o; };
window.__bonosLeer = () => { try { const v = JSON.parse(localStorage.getItem(BK()) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
window.__bonosNube = null; // null: todavía no se sabe · true: la cuenta guarda bonos · false: las reglas no lo permiten
window.__bonosGuardar = (L0, todos) => {
  const L = (L0 || []).filter((b) => b && b.t && b.vn > 0).map(bonoLimpio), prev = todos ? [] : window.__bonosLeer(); // todos: subir todo (la primera vez)
  try { localStorage.setItem(BK(), JSON.stringify(L)); } catch (e) { /* sin almacenamiento */ }
  const Au = window.__auth;
  if (Au && Au.putBono && window.__bonosNube !== false) {
    const ids = new Set(L.map((b) => idBono(b.t)));
    L.forEach((b) => { const p = prev.find((x) => idBono(x.t) === idBono(b.t)); if (!p || JSON.stringify(bonoLimpio(p)) !== JSON.stringify(b)) Au.putBono(idBono(b.t), b).catch(() => { window.__bonosNube = false; }); });
    prev.forEach((b) => { if (!ids.has(idBono(b.t))) Au.delBono(idBono(b.t)).catch(() => {}); });
  }
  return L.length;
};
window.__setBonos = (docs) => {
  window.__bonosNube = true;
  const loc = window.__bonosLeer(), kS = "cc.bonosSync." + ((window.__auth && window.__auth.uid) || "anon");
  let yaSync = false; try { yaSync = localStorage.getItem(kS) === "1"; localStorage.setItem(kS, "1"); } catch (e) { /* nada */ }
  // primera vez: se suben los del teléfono. Después la cuenta manda (si quedó vacía, es porque los borraste en otro lado)
  if (!docs.length && loc.length && !yaSync) { window.__bonosGuardar(loc, true); return; }
  try { localStorage.setItem(BK(), JSON.stringify(docs.filter((b) => b && b.t && b.vn > 0).map(bonoLimpio))); } catch (e) { /* nada */ }
  if (D) renderMia();
  if (window.__argMisBonos) window.__argMisBonos();
};

// ---------- bonos y ON en Mi cartera ----------
// Los que el usuario cargó en Argentina → Mi renta o vinieron en el archivo de su broker (cc.bonos.<uid>).
// Se valúan con los precios de la solapa Argentina; solo se carga ese módulo si hay bonos.
// ---------- efectivo en la cuenta del broker (pesos y dólares) ----------
// Lo escribe el usuario al importar (o la app lo toma del archivo, si trae el saldo) y lo puede corregir en Mi cartera.
// Es POR CARTERA (cada broker tiene su efectivo); "Todas" los suma. Además se lleva un historial con fecha (el último
// monto de cada día) para la valuación al 31/12 de Bienes Personales.
// En el dispositivo: cc.ef.<uid> = { carts: { Principal: { ARS, USD, h: { "aaaa-mm-dd": [ARS, USD] } }, … } }.
// En la cuenta: users/<uid>/efectivo/{ARS|USD} para la Principal y {cartera}~{ARS|USD} para las otras: { mon, monto, c?, h? }.
const EK = () => "cc.ef." + ((window.__auth && window.__auth.uid) || "anon");
const efNum = (x) => Math.max(0, +x || 0);
const efLimpio = (o) => ({ ARS: efNum(o && o.ARS), USD: efNum(o && o.USD) });
function efTodo() {
  let o = null; try { o = JSON.parse(localStorage.getItem(EK()) || "null"); } catch (e) { o = null; }
  if (o && !o.carts && ("ARS" in o || "USD" in o)) o = { carts: { Principal: { ...efLimpio(o), h: {} } } }; // formato viejo: todo era de la Principal
  return o && o.carts ? o : { carts: {} };
}
const efGrabar = (T) => { try { localStorage.setItem(EK(), JSON.stringify(T)); } catch (e) { /* sin almacenamiento */ } };
// a qué cartera va lo que se carga ahora (con "Todas" elegida, a la Principal, como las operaciones importadas)
window.__efectivoDestino = () => cartSel() || "Principal";
window.__efectivoTodo = () => efTodo(); // para "descargar mis datos"
// cuánto efectivo hay: de una cartera, o de las que se están mirando (con "Todas", la suma)
window.__efectivoLeer = (c) => {
  const T = efTodo().carts, L = c ? [c] : cartSel() ? [cartSel()] : Object.keys(T), E = { ARS: 0, USD: 0 };
  L.forEach((k) => { const x = T[k]; if (x) { E.ARS += efNum(x.ARS); E.USD += efNum(x.USD); } });
  return E;
};
// el efectivo que había a una fecha (el último registro hasta ese día), para la valuación al 31/12
window.__efectivoAl = (F) => {
  const T = efTodo().carts, L = cartSel() ? [cartSel()] : Object.keys(T), E = { ARS: 0, USD: 0, hay: false };
  L.forEach((k) => { const h = (T[k] && T[k].h) || {}, f = Object.keys(h).filter((d) => d <= F).sort().pop(); if (f) { E.ARS += efNum(h[f][0]); E.USD += efNum(h[f][1]); E.hay = true; } });
  return E;
};
const efHoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
window.__efectivoGuardar = (o, c) => {
  c = c || window.__efectivoDestino();
  const E = efLimpio(o), T = efTodo(), x = T.carts[c] || { h: {} };
  x.ARS = E.ARS; x.USD = E.USD; x.h = x.h || {}; x.h[efHoy()] = [E.ARS, E.USD];
  const ks = Object.keys(x.h).sort(); while (ks.length > 120) delete x.h[ks.shift()]; // con 120 registros alcanza para años
  T.carts[c] = x; efGrabar(T);
  efSubir(c, x);
  if (D) renderMia();
  return E;
};
// sube a la cuenta el efectivo de una cartera tal como está en el dispositivo (monto e historial)
function efSubir(c, x) {
  const Au = window.__auth; if (!Au || !Au.putEf || !x) return;
  ["ARS", "USD"].forEach((mon) => {
    const h = {}; for (const d in x.h || {}) h[d] = x.h[d][mon === "ARS" ? 0 : 1];
    const doc = { mon, monto: efNum(x[mon]), h }; if (c !== "Principal") doc.c = c;
    Au.putEf(c === "Principal" ? mon : encodeURIComponent(c) + "~" + mon, doc).catch(() => {});
  });
}
window.__setEfectivo = (docs) => {
  // lo que está en el dispositivo y todavía no llegó a la cuenta (por ejemplo, cargado antes de que las reglas lo
  // permitieran, o sin conexión) se sube; lo que ya está en la cuenta manda
  const enCuenta = new Set((docs || []).map((d) => (d && typeof d.c === "string" && d.c ? d.c : "Principal")));
  const L = efTodo().carts;
  for (const c in L) if (!enCuenta.has(c) && (efNum(L[c].ARS) > 0 || efNum(L[c].USD) > 0)) efSubir(c, L[c]);
  if (!docs || !docs.length) return; // la cuenta todavía no tiene: queda lo del dispositivo (y se acaba de subir)
  const T = { carts: {} };
  docs.forEach((d) => {
    if (!d || (d.mon !== "ARS" && d.mon !== "USD")) return;
    const c = typeof d.c === "string" && d.c ? d.c : "Principal", x = T.carts[c] || (T.carts[c] = { ARS: 0, USD: 0, h: {} }), i = d.mon === "ARS" ? 0 : 1;
    x[d.mon] = efNum(d.monto);
    if (d.h && typeof d.h === "object") for (const f in d.h) { if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) continue; const r = x.h[f] || (x.h[f] = [0, 0]); r[i] = efNum(d.h[f]); }
  });
  const prev = JSON.stringify(efTodo());
  for (const c in L) if (!T.carts[c] && (efNum(L[c].ARS) > 0 || efNum(L[c].USD) > 0)) T.carts[c] = L[c]; // recién subido: se conserva
  efGrabar(T);
  if (D && prev !== JSON.stringify(T)) renderMia();
};
// efectivo en la base de la app (dólar CCL): pesos ÷ CCL de hoy; dólares MEP × MEP ÷ CCL
function efectivoCCL() {
  const E = window.__efectivoLeer(); if (!(E.ARS > 0 || E.USD > 0)) return 0;
  const c = dolarVivo("contadoconliqui") || (CCLH && CCLH.length ? CCLH[CCLH.length - 1][1] : null), m = dolarVivo("bolsa") || (MEPH && MEPH.length ? MEPH[MEPH.length - 1][1] : null);
  if (!c) return 0;
  return E.ARS / c + (m ? (E.USD * m) / c : E.USD);
}
// montos de plata: sin decimales si es entero; si no, siempre con los dos (13.688,80 y no 13.688,8)
const nfMon = (x, d = 0) => { const v = +x || 0, ent = Math.abs(v - Math.round(v)) < 0.005; return v.toLocaleString((window.LOC || "es-AR"), { minimumFractionDigits: d && !ent ? d : 0, maximumFractionDigits: d && !ent ? d : 0 }); };

// ---------- bonos, ON y efectivo en Mi cartera ----------
// Los bonos que el usuario cargó en Argentina → Mi renta o vinieron en el archivo de su broker (cc.bonos.<uid>), se
// valúan con los precios de la solapa Argentina (solo se carga ese módulo si hay bonos). El efectivo, con el dólar de hoy.
function renderBonosMia(pl) {
  if (!pl) return;
  const root = $("dMia"), chip = root && root.querySelector('[data-k="nab"]'), sal = root && root.querySelector('[data-k="saldo"]');
  // saldo con o sin bonos y efectivo: el número grande y los rótulos "de acciones"
  const conTotal = (tot, que) => { if (!sal) return; const v = sal.querySelector(".saldo-v"); if (v) v.textContent = usd(tot != null ? tot : +sal.dataset.v || 0);
    sal.querySelectorAll(".sal-con").forEach((x) => (x.textContent = tot != null ? ` (${que})` : ""));
    sal.querySelectorAll(".sal-acc").forEach((x) => (x.textContent = tot != null ? " de acciones" : "")); };
  const limpiar = () => { const v = pl.querySelector("#miaBonos"); if (v) v.remove(); const ve = pl.querySelector("#miaEf"); if (ve) ve.remove(); const sb = sal && sal.querySelector(".saldo-bonos"); if (sb) { sb.remove(); conTotal(null); } };
  // el efectivo declarado también es una posición: va al final de la lista, en pesos y en dólares, con su peso en el total
  const pintarEf = (tot) => {
    const ve = pl.querySelector("#miaEf"); if (ve) ve.remove();
    if (!(ef > 0)) return;
    const c = dolarVivo("contadoconliqui") || (CCLH && CCLH.length ? CCLH[CCLH.length - 1][1] : null), m = dolarVivo("bolsa") || (MEPH && MEPH.length ? MEPH[MEPH.length - 1][1] : null);
    const filas = [];
    if (E.ARS > 0) { const v = c ? E.ARS / c : 0; filas.push({ av: "$", n: "Pesos", d: "Efectivo en pesos", main: "$ " + nfMon(E.ARS, 2), eq: PREF.enPesos() ? "" : `≈ ${usd(v)}`, w: tot > 0 ? v / tot : 0 }); }
    if (E.USD > 0) { const v = c && m ? (E.USD * m) / c : E.USD; filas.push({ av: "US$", n: "Dólares", d: "Efectivo en dólares", main: "US$ " + nfMon(E.USD, 2), eq: PREF.enPesos() ? `≈ ${usd(v)}` : "", w: tot > 0 ? v / tot : 0 }); }
    pl.insertAdjacentHTML("beforeend", `<div id="miaEf" class="plist-grupo"><div class="plist-h"><h3>Efectivo</h3><span class="sub">pesos y dólares sin invertir en tu broker</span></div>
      ${filas.map((x) => `<div class="prow pc ef"><div class="av av-e" aria-hidden="true">${x.av}</div><div><span class="ptk">${x.n}</span><div class="pnm">${x.d}</div></div>
        <div class="pc-v"><b class="pc-val">${x.main}</b>${x.eq ? `<span class="pc-g sub">${x.eq}</span>` : ""}</div>
        <div class="pc-info"><span class="pc-chip">Peso <b>${pcu(x.w)}</b></span></div></div>`).join("")}
      <div class="row-btns"><button type="button" class="btn ghost sm" data-ef-edit>Cambiar el efectivo</button></div></div>`);
    pl.querySelector("#miaEf [data-ef-edit]").onclick = () => editarEfectivo();
    const vac = pl.querySelector(".empty"); if (vac && !pl.querySelector(".prow:not(.ef)")) vac.remove();
  };
  const ef = efectivoCCL(), E = window.__efectivoLeer();
  const pintarSaldo = (vB) => {
    const vA = sal && !sal.hidden ? +sal.dataset.v || 0 : 0, tot = vA + vB + ef, pA = tot > 0 ? vA / tot : 0, pB = tot > 0 ? vB / tot : 0, pE = tot > 0 ? ef / tot : 0;
    pintarEf(tot);
    window.__saldoMia = { acciones: vA, bonos: vB, efectivo: ef, total: tot, E }; // para el reporte en PDF (mismos números que la pantalla)
    if (chip && ef > 0 && !/efectivo/.test(chip.textContent)) chip.textContent += " · efectivo";
    if (!sal || sal.hidden) return;
    if (!(vB > 0 || ef > 0)) { // sin bonos ni efectivo: solo el acceso para sumar la plata sin invertir
      sal.insertAdjacentHTML("beforeend", `<div class="saldo-bonos ef-solo"><button type="button" class="tkl" data-ef-edit>+ Sumar el efectivo de tu broker (pesos o dólares sin invertir)</button></div>`);
      sal.querySelector("[data-ef-edit]").onclick = () => editarEfectivo(); return;
    }
    conTotal(tot, ["acciones", vB > 0 ? "bonos" : "", ef > 0 ? "efectivo" : ""].filter(Boolean).join(" + "));
    const efTxt = [E.ARS > 0 ? "$ " + nfMon(E.ARS) : "", E.USD > 0 ? "US$ " + nfMon(E.USD, 2) : ""].filter(Boolean).join(" + ");
    sal.insertAdjacentHTML("beforeend", `<div class="saldo-bonos"><span>Acciones y CEDEARs <b>${usd(vA)}</b></span>${vB > 0 ? `<span>Bonos, letras y ON <b>${usd(vB)}</b></span>` : ""}${ef > 0 ? `<span>Efectivo <b>${usd(ef)}</b> <small>(${efTxt}) · <button type="button" class="tkl" data-ef-edit>cambiar</button></small></span>` : ""}<span>Total con todo <b>${usd(tot)}</b></span>${ef > 0 ? "" : `<span><button type="button" class="tkl" data-ef-edit>+ Sumar efectivo</button></span>`}
      <div class="comp" role="img" aria-label="Composición: ${pcu(pA)} en acciones${vB > 0 ? `, ${pcu(pB)} en renta fija` : ""}${ef > 0 ? `, ${pcu(pE)} en efectivo` : ""}"><div class="comp-bar"><i class="comp-a" style="width:${(pA * 100).toFixed(1)}%"></i>${vB > 0 ? `<i class="comp-b" style="width:${(pB * 100).toFixed(1)}%"></i>` : ""}${ef > 0 ? `<i class="comp-e" style="width:${(pE * 100).toFixed(1)}%"></i>` : ""}</div>
      <div class="comp-l"><span><i class="comp-a"></i>Acciones ${pcu(pA)}</span>${vB > 0 ? `<span><i class="comp-b"></i>Renta fija ${pcu(pB)}</span>` : ""}${ef > 0 ? `<span><i class="comp-e"></i>Efectivo ${pcu(pE)}</span>` : ""}</div></div>
      <p class="note">El saldo de arriba suma ${["acciones", vB > 0 ? "bonos" : "", ef > 0 ? "efectivo" : ""].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " y $1")}. "Hoy", la ganancia y las métricas de rendimiento, riesgo y comparación con el S&amp;P 500 son solo de tus acciones${vB > 0 ? "; los bonos tienen las suyas (TIR, cobros) en Posiciones" : ""}.</p></div>`);
    const b = sal.querySelector("[data-ef-edit]"); if (b) b.onclick = () => editarEfectivo();
  };
  let L = []; try { L = JSON.parse(localStorage.getItem("cc.bonos." + ((window.__auth && window.__auth.uid) || "anon")) || "[]"); } catch (e) { L = []; }
  if (!Array.isArray(L) || !L.some((b) => b && b.t && b.vn > 0)) { limpiar(); pintarSaldo(0); return; }
  modulo("argentina.js").then(() => window.__misBonosCartera && window.__misBonosCartera()).then((r) => {
    limpiar(); if (!r) { pintarSaldo(0); return; }
    // los bonos van en la MISMA lista de posiciones abiertas, después de las acciones
    const vacio = pl.querySelector(".empty"); if (vacio) vacio.remove();
    pl.insertAdjacentHTML("beforeend", r.html);
    const b = pl.querySelector("[data-ir-bonos]");
    if (b) b.onclick = () => { try { localStorage.setItem("ag.sub", "mia"); } catch (e) { /* opcional */ } show("arg"); setTimeout(() => { const c = document.getElementById("ag-mis"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 500); };
    if (chip) { const nA = pl.querySelectorAll(".prow:not(.bono)").length; chip.textContent = `${nA} ${nA === 1 ? "acción" : "acciones"} · ${r.n} ${r.n === 1 ? "bono" : "bonos"}`; }
    pintarSaldo(r.valCCL > 0 ? r.valCCL : 0);
  }).catch(() => {});
}
// cambiar el efectivo desde Mi cartera (la misma ficha que al importar)
function editarEfectivo() {
  const c = window.__efectivoDestino(), E = window.__efectivoLeer(c);
  const d = abrirFichaEf();
  // con varias carteras, la ficha dice de cuál es (con "Todas" elegida se edita la Principal)
  const varias = carteras().length > 1;
  d.querySelector("#efTit").textContent = varias ? `Efectivo de la cartera ${c}` : "Efectivo en tu cuenta del broker";
  d.dataset.cart = c;
  d.querySelector("[data-ef-ars]").value = E.ARS ? String(E.ARS) : "";
  d.querySelector("[data-ef-usd]").value = E.USD ? String(E.USD) : "";
}
function abrirFichaEf() {
  let d = document.getElementById("efDlg");
  if (!d) {
    document.body.insertAdjacentHTML("beforeend", `<dialog id="efDlg" class="an-dlg" aria-labelledby="efTit"><form method="dialog" class="dlg-in"><div class="dlg-h"><h2 id="efTit">Efectivo en tu cuenta del broker</h2><button class="x" type="submit" value="no" aria-label="Cerrar">×</button></div>
      <p class="sub">La plata que tenés disponible sin invertir. Se suma a tu saldo, como en el broker.</p>
      <div class="form ef-f"><label>Pesos ($)<input type="number" inputmode="decimal" min="0" step="any" data-ef-ars placeholder="0"></label>
      <label>Dólares (US$)<input type="number" inputmode="decimal" min="0" step="any" data-ef-usd placeholder="0"></label></div>
      <div class="row-btns"><button type="submit" class="btn primary" value="ok">Guardar</button><button type="submit" class="btn ghost" value="no">Cancelar</button></div></form></dialog>`);
    d = document.getElementById("efDlg");
    d.addEventListener("close", () => { if (d.returnValue !== "ok") return; window.__efectivoGuardar({ ARS: parseFloat(d.querySelector("[data-ef-ars]").value) || 0, USD: parseFloat(d.querySelector("[data-ef-usd]").value) || 0 }, d.dataset.cart || undefined); });
  }
  d.returnValue = ""; d.showModal();
  return d;
}

// ---------- Mi cartera vs Cartera Nasper (mismo período) ----------
function renderVsCoco(A) {
  const body = $("vsBody"), more = $("vsMore"); if (!body) return;
  const ch = $("vsChart"); if (!ch._obs) { ro.observe(ch); ch._obs = true; }
  const pill = $("dMia").querySelector('[data-k="dif"]');
  const msg = (t) => { body.innerHTML = `<div class="info">${t}</div>`; more.hidden = true; $("vsSince").textContent = ""; };
  const cocoIni = (D && D.inicio) || "2026-11-30";
  if (!A.ok) return msg("Agregá compras a tu cartera y acá vas a ver cómo te va contra la Cartera Nasper en el mismo período.");
  if (!D || !(D.entradas || []).length) return msg(`La Cartera Nasper arranca el <b>${fd(cocoIni)}</b>. Desde ese día vas a ver acá cómo te va contra ella, día por día y en el mismo período.`);
  const AC = analyze(D.entradas, allSeries(), hoyMia());
  if (!AC.ok) return msg("La Cartera Nasper todavía no tiene un día completo de precios. La comparación aparece con el próximo cierre.");
  const w0 = A.dates[0] > AC.dates[0] ? A.dates[0] : AC.dates[0];
  const iA = new Map(A.dates.map((d, i) => [d, i])), iC = new Map(AC.dates.map((d, i) => [d, i]));
  const dates = A.dates.filter((d) => d >= w0 && iC.has(d));
  if (dates.length < 2) return msg("Falta al menos un día de mercado en común entre las dos carteras. La comparación aparece con el próximo cierre.");
  const ia = dates.map((d) => iA.get(d)), ic = dates.map((d) => iC.get(d));
  const pa = ia.map((i) => A.P[i] / A.P[ia[0]] - 1), pk = ic.map((i) => AC.P[i] / AC.P[ic[0]] - 1);
  const ra = ia.slice(1).map((i) => A.rp[i]), rk = ic.slice(1).map((i) => AC.rp[i]), n = ra.length;
  const ta = pa[pa.length - 1], tk = pk[pk.length - 1], dif = ta - tk;
  const ok = n >= 20, rfd = RF / TD;
  const vol = (r) => (ok ? sd(r) * Math.sqrt(TD) : null);
  const shp = (r) => (ok && sd(r) > 0 ? ((mean(r) - rfd) / sd(r)) * Math.sqrt(TD) : null);
  const mdd = (p) => { let pkv = 1, m = 0; p.forEach((v) => { pkv = Math.max(pkv, 1 + v); m = Math.min(m, (1 + v) / pkv - 1); }); return m; };
  let corr = null;
  if (ok) { const ma = mean(ra), mk = mean(rk); let c = 0, va = 0, vk = 0; for (let i = 0; i < n; i++) { c += (ra[i] - ma) * (rk[i] - mk); va += (ra[i] - ma) ** 2; vk += (rk[i] - mk) ** 2; } corr = va > 0 && vk > 0 ? c / Math.sqrt(va * vk) : null; }
  const mine = new Map(); A.ab.forEach((x) => mine.set(x.e.t, (mine.get(x.e.t) || 0) + (x.c.w || 0)));
  const coco = new Set(AC.ab.map((x) => x.e.t));
  const comunes = [...mine.keys()].filter((t) => coco.has(t)), wCom = comunes.reduce((s2, t) => s2 + mine.get(t), 0);

  $("vsSince").textContent = `desde el ${fds(dates[1] || dates[0])} · ${n} ${n === 1 ? "rueda" : "ruedas"}`;
  body.innerHTML = `<div class="vs2"><div><div class="lbl">Mi cartera</div><div class="mid ${cls(ta)}">${pc(ta)}</div></div><div><div class="lbl">Cartera Nasper</div><div class="mid ${cls(tk)}">${pc(tk)}</div></div></div>
    <span class="delta ${dif >= 0 ? "pos" : "neg"}">${dif >= 0 ? "▲" : "▼"} ${pts(dif)} ${dif >= 0 ? "por encima" : "por debajo"} de la Cartera Nasper</span>`;
  more.hidden = false;
  $("vsLa").textContent = pc(ta); $("vsLa").className = cls(ta); $("vsLb").textContent = pc(tk);
  lineChart(ch, { dates, fmt: (v, d) => pc(v, d), emptyMsg: "",
    series: [{ name: "Cartera Nasper", v: pk, color: "var(--blue)", w: 1.75 }, { name: "Mi cartera", v: pa, color: "var(--accent)", w: 2.5, area: true }],
    extraTip: (i) => `<div class="d" style="margin-top:2px">Diferencia <b>${pts(pa[i] - pk[i])}</b></div>` });
  const why = `Falta: se calcula con 20 ruedas en común (≈1 mes). Faltan ${Math.max(0, 20 - n)}.`;
  const row = (l, a, b, ca, cb, h) => `<tr><td>${esc(l)}${h ? `<span class="h${a === "—" ? " why" : ""}">${esc(h)}</span>` : ""}</td><td class="n ${ca || ""}">${a}</td><td class="n ${cb || ""}">${b}</td></tr>`;
  $("vsTab").innerHTML = `<thead><tr><th>Mismo período</th><th class="n">Mi cartera</th><th class="n">Cartera Nasper</th></tr></thead><tbody>` +
    row("Rendimiento", pc(ta), pc(tk), cls(ta), cls(tk)) +
    row("Volatilidad anual", pcu(vol(ra)), pcu(vol(rk)), "", "", ok ? "" : why) +
    row("Ratio de Sharpe", dec(shp(ra)), dec(shp(rk)), "", "", ok ? "" : why) +
    row("Caída máxima", pcu(mdd(pa)), pcu(mdd(pk)), mdd(pa) < 0 ? "neg" : "", mdd(pk) < 0 ? "neg" : "") +
    `<tr><td>Correlación entre las dos${ok ? `<span class="h">1 = se mueven igual · 0 = sin relación</span>` : `<span class="h why">${esc(why)}</span>`}</td><td class="n" colspan="2">${dec(corr)}</td></tr>` +
    `<tr><td>Activos en común<span class="h">${comunes.length ? esc(comunes.join(", ")) : "ninguno por ahora"}</span></td><td class="n" colspan="2">${comunes.length ? `${comunes.length} · ${pcu(wCom)} de tu cartera` : "0"}</td></tr>` +
    `</tbody>`;
  if (pill) pill.insertAdjacentHTML("beforeend", ` <span class="delta ${dif >= 0 ? "pos" : "neg"}">${dif >= 0 ? "▲" : "▼"} ${pts(dif)} vs Cartera Nasper</span>`);
}

function fillDatalist() {
  const S = allSeries(), ks = Object.keys(S).sort();
  $("tickList").innerHTML = ks.map((k) => `<option value="${esc(k)}">${esc(nombre(k))}</option>`).join("");
  if (PR && PR.fechas && PR.fechas.length) $("mF").min = PR.fechas[0];
  $("mF").max = today();
}
$("mF").value = today();
$("mUse").onclick = () => {
  const t = $("mT").value.trim().toUpperCase(), f = $("mF").value;
  if (!t || !f) { $("mMsg").textContent = "Elegí ticker y fecha primero."; return; }
  const c = makeAt(allSeries())(t, f);
  if (c == null) { $("mMsg").textContent = allSeries()[t] ? "No hay cierre para esa fecha." : `Todavía no tenemos precios de ${t}. Pedinos que lo sumemos a la lista.`; return; }
  $("mP").value = String(c).replace(".", ","); $("mMsg").textContent = `Cierre de ${t} al ${fd(f)}: ${p2(c)}.`;
};
$("mAdd").onclick = () => {
  const t = $("mT").value.trim().toUpperCase().replace(/[^A-Z0-9.]/g, ""), f = $("mF").value, p = num($("mP").value), S = allSeries();
  if (!t || !f || !(p > 0)) { $("mMsg").textContent = "Completá ticker, fecha y precio."; return; }
  if (f > today()) { $("mMsg").textContent = "La fecha no puede ser futura."; return; }
  if (!S[t]) { $("mMsg").textContent = PR ? `Todavía no tenemos precios de ${t}. Pedinos que lo sumemos a la lista.` : "Los precios todavía se están cargando. Probá en un rato."; return; }
  if (!S.SPY || S.SPY[0][0] > f) { $("mMsg").textContent = `Por ahora se pueden cargar compras desde el ${fd(S.SPY ? S.SPY[0][0] : "2023-01-03")}.`; return; }
  const q = num($("mQ").value);
  const cs = cartSel();
  MIA.push({ id: t + "-" + f + "-" + Date.now().toString(36), t, f, px: p, ...(q > 0 ? { q } : {}), ...(cs && cs !== "Principal" ? { c: cs } : {}) });
  $("mMsg").textContent = saveMia() ? `Listo: ${t} agregada.` : "Entrá con tu cuenta para guardar.";
  $("mT").value = ""; $("mP").value = ""; $("mQ").value = ""; renderMia(); renderNews();
};
$("bkCopy").onclick = async () => {
  const code = "CC1:" + btoa(unescape(encodeURIComponent(JSON.stringify(MIA)))); $("bkTxt").value = code;
  try { await navigator.clipboard.writeText(code); $("bkMsg").textContent = "Código copiado."; } catch (e) { $("bkTxt").select(); $("bkMsg").textContent = "Copiá el código del recuadro."; }
};
$("bkRest").onclick = () => {
  try {
    const s = $("bkTxt").value.trim(); if (!s.startsWith("CC1:")) throw 0;
    const arr = JSON.parse(decodeURIComponent(escape(atob(s.slice(4))))); if (!Array.isArray(arr)) throw 0;
    const ok = arr.filter((m) => m && typeof m.t === "string" && /^\d{4}-\d\d-\d\d$/.test(m.f) && m.px > 0).map((m) => ({ id: String(m.id || m.t + "-" + m.f), t: m.t.slice(0, 12), f: m.f, px: +m.px, ...(m.q > 0 ? { q: +m.q } : {}), ...(m.pv > 0 && /^\d{4}-\d\d-\d\d$/.test(m.fv) ? { fv: m.fv, pv: +m.pv } : {}) }));
    MIA = ok; saveMia(); renderMia(); renderNews(); $("bkMsg").textContent = `Restaurada: ${ok.length} ${ok.length === 1 ? "operación" : "operaciones"}.`;
  } catch (e) { $("bkMsg").textContent = "Ese código no sirve. Revisá que esté completo."; }
};

// ---------- Noticias ----------
let FILT = "todas";
// tono de la nota: viene calculado por GitHub; si falta, un léxico corto acá
const TONO_P = /\b(sube|suben|subió|alza|avanza|repunta|rebota|récord|record|máximo|ganancias?|crece|supera|mejora|impulsa|dispara|acuerdo|aprueba|recompra|rises?|jumps?|surges?|soars?|rally|beats?|upgrade|gains?)\b/i;
const TONO_N = /\b(cae|caen|cayó|baja|bajan|bajó|desploma|derrumbe|hunde|pierde|pérdidas?|retrocede|recorte|despidos|crisis|temor|incertidumbre|débil|advierte|multa|sanciones|aranceles|quiebra|recesión|falls?|drops?|plunges?|slumps?|tumbles?|sinks?|downgrade|weak|warns?|layoffs|selloff)\b/i;
const tonoDe = (n) => n.s || (TONO_P.test(n.ti) && !TONO_N.test(n.ti) ? "pos" : TONO_N.test(n.ti) && !TONO_P.test(n.ti) ? "neg" : "neu");
const TONO_TXT = { pos: ["▲", "Positiva"], neg: ["▼", "Negativa"], neu: ["●", "Neutral"] };
// cuándo salió: "hoy 11:05", "ayer 18:30" o "28/11 10:00" (hora de tu celular); sin hora, "hoy", "ayer" o "hace N días"
const hace = (f, h) => {
  if (h) { const t = new Date(h); if (!isNaN(t)) { const loc = (x) => x.toLocaleDateString("en-CA"), hh = t.toLocaleTimeString((window.LOC || "es-AR"), { hour: "2-digit", minute: "2-digit", hour12: false }), y = new Date(Date.now() - 864e5);
    const min = Math.round((Date.now() - t) / 6e4); if (min >= 0 && min < 60) return min <= 1 ? "recién" : `hace ${min} min`;
    return loc(t) === loc(new Date()) ? `hoy ${hh}` : loc(t) === loc(y) ? `ayer ${hh}` : `${t.toLocaleDateString((window.LOC || "es-AR"), { day: "2-digit", month: "2-digit" })} ${hh}`; } }
  const d = Math.round((new Date(today()) - new Date(f)) / 864e5); return d <= 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`; };
window.__hace = hace;
function newsHTML(list, emptyMsg) {
  if (!list.length) return `<div class="empty">${esc(emptyMsg)}</div>`;
  return list.map((n) => { const u = /^https:\/\//.test(n.u || "") ? n.u : null, s2 = tonoDe(n), [ic, tx] = TONO_TXT[s2];
    return `<article class="nw t-${s2}"><div class="meta"><span class="sn ${s2}" title="Noticia ${tx.toLowerCase()}">${ic} ${tx}</span>${n.t ? `<button type="button" class="tk" data-fund="${esc(n.t)}">${esc(n.t)}</button>` : ""}<span class="src">${esc(n.fu || "")}</span><span>· ${esc(hace(n.f || "", n.h))}</span></div>
    <h3>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.ti)}</a>` : esc(n.ti)}</h3>${n.r ? `<p>${esc(n.r)}</p>` : ""}</article>`; }).join("");
}
const XCUENTAS = [["DeItaone", "Walter Bloomberg", "Titulares del mercado al instante"], ["unusual_whales", "Unusual Whales", "Flujo de opciones y movimientos raros"], ["KobeissiLetter", "The Kobeissi Letter", "Macro y mercados, explicado"],
  ["charliebilello", "Charlie Bilello", "Datos y gráficos del mercado"], ["LizAnnSonders", "Liz Ann Sonders", "Estratega jefa de Schwab"], ["markets", "Bloomberg Markets", "Noticias de mercados"],
  ["WSJmarkets", "WSJ Markets", "The Wall Street Journal"], ["Reuters", "Reuters", "Agencia de noticias"], ["ambitocom", "Ámbito", "Economía y finanzas, Argentina"], ["cronistacom", "El Cronista", "Finanzas y mercados, Argentina"]];
function newsFor(ts) {
  if (!NEWS || !NEWS.tickers) return [];
  const seen = new Set();
  return [...new Set(ts)].flatMap((t) => (NEWS.tickers[t] || []).map((n) => ({ ...n, t }))).filter((n) => { const k = n.ti + "|" + n.f; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, 30);
}
function renderNews() {
  renderMail();
  const rb = $("resBox");
  if (rb) {
    rb.hidden = !(RES && RES.resumen && RES.resumen.length);
    if (!rb.hidden) $("resBody").innerHTML = `<p class="sub">${esc(fd(RES.fecha))}${RES.titulo ? " · <b>" + esc(RES.titulo) + "</b>" : ""}</p>` + RES.resumen.map((p) => `<p class="res-p">${esc(p)}</p>`).join("") + (RES.claves && RES.claves.length ? `<ul class="res-k">${RES.claves.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>` : "") + `<p class="note">Resumen escrito por IA a partir de las noticias del día. Puede tener errores: no es una recomendación.</p>`;
  }
  $("nUpd").innerHTML = NEWS ? `<span class="chip live">Actualizado ${esc(/T/.test(NEWS.actualizado) ? hace(NEWS.actualizado.slice(0, 10), NEWS.actualizado) : fd(NEWS.actualizado))}</span> CNBC, MarketWatch, Yahoo Finance, Ámbito, El Cronista, Infobae y cientos de medios más` : "Las noticias se renuevan cada 10 minutos.";
  const tc = D ? (D.entradas || []).filter((e) => e.pv == null).map((e) => e.t) : [], tm = MIA.filter((m) => m.pv == null).map((m) => m.t);
  const sec = (k) => (NEWS && NEWS[k]) || [];
  const mia = newsFor(tm), cocoN = newsFor(tc), mer = sec("mercado"), mac = sec("macro"), arg = sec("argentina"), cri = sec("cripto");
  // termómetro: el tono de todo lo que se publicó
  const todas = [...mer, ...mac, ...arg, ...cri, ...Object.values((NEWS && NEWS.tickers) || {}).flat()].filter((n) => n.f && (new Date(today()) - new Date(n.f)) / 864e5 <= 2);
  const cuenta = { pos: 0, neg: 0, neu: 0 }; todas.forEach((n) => cuenta[tonoDe(n)]++);
  const tot = todas.length, term = $("nTerm");
  term.hidden = tot < 5;
  if (tot >= 5) {
    const pp = cuenta.pos / tot, pn = cuenta.neg / tot, est = pp - pn > 0.12 ? ["Optimista", "pos"] : pn - pp > 0.12 ? ["Pesimista", "neg"] : ["Mixto", "neu"];
    const tm2 = mia.length ? { pos: mia.filter((n) => tonoDe(n) === "pos").length, neg: mia.filter((n) => tonoDe(n) === "neg").length } : null;
    term.innerHTML = `<div class="term-h"><div><div class="lbl">Termómetro del mercado</div><b class="term-e ${est[1]}">${est[0]}</b></div><span class="sub">${tot} noticias de los últimos 2 días</span></div>
      <div class="term-b" aria-hidden="true"><i class="pos" style="width:${pp * 100}%"></i><i class="neu" style="width:${(cuenta.neu / tot) * 100}%"></i><i class="neg" style="width:${pn * 100}%"></i></div>
      <div class="term-l"><span class="pos">▲ ${cuenta.pos} positivas</span><span>● ${cuenta.neu} neutrales</span><span class="neg">▼ ${cuenta.neg} negativas</span></div>
      ${tm2 ? `<p class="sub term-m">En <b>tu cartera</b>: <b class="pos">${tm2.pos} positivas</b> y <b class="neg">${tm2.neg} negativas</b>.</p>` : ""}`;
  }
  // nota destacada: la más reciente del mercado (o de tu cartera)
  const top = [...mia.filter((n) => tonoDe(n) !== "neu"), ...mer, ...mac][0];
  $("nTop").innerHTML = top && FILT === "todas" ? (() => { const s2 = tonoDe(top), [ic, tx] = TONO_TXT[s2], u = /^https:\/\//.test(top.u || "") ? top.u : null;
    return `<article class="card nw-top t-${s2}"><div class="meta"><span class="lbl">Destacada</span><span class="sn ${s2}">${ic} ${tx}</span>${top.t ? `<span class="tk">${esc(top.t)}</span>` : ""}<span class="src">${esc(top.fu || "")} · ${esc(hace(top.f, top.h))}</span></div>
      <h2>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(top.ti)}</a>` : esc(top.ti)}</h2>${top.r ? `<p>${esc(top.r)}</p>` : ""}${u ? `<a class="btn primary sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Leer la nota</a>` : ""}</article>`; })() : "";
  const resumenTono = (L) => { const p2 = L.filter((n) => tonoDe(n) === "pos").length, n2 = L.filter((n) => tonoDe(n) === "neg").length; return L.length ? `▲ ${p2} · ▼ ${n2}` : ""; };
  $("nMiaT").textContent = resumenTono(mia); $("nCocoT").textContent = resumenTono(cocoN);
  $("nMia").innerHTML = newsHTML(mia.slice(0, 12), tm.length ? "Sin noticias nuevas de tus empresas en los últimos días." : "Entrá a Mi cartera y cargá tus compras para ver las noticias de tus empresas.");
  $("nCoco").innerHTML = newsHTML(cocoN.slice(0, 12), tc.length ? "Sin noticias nuevas de estas empresas." : "Las noticias aparecen cuando la Cartera Nasper tenga posiciones abiertas (desde el 30/11).");
  $("nMer").innerHTML = newsHTML(mer.filter((n) => n !== top).slice(0, 10), "Todavía no hay noticias del mercado.");
  $("nMac").innerHTML = newsHTML(mac.filter((n) => n !== top).slice(0, 10), "Todavía no hay noticias de economía y política.");
  $("nArg").innerHTML = newsHTML(arg.slice(0, 10), "Todavía no hay noticias de Argentina.");
  $("nCri").innerHTML = newsHTML(cri.slice(0, 8), "Todavía no hay noticias de cripto.");
  $("nX").innerHTML = XCUENTAS.map(([h, n, d]) => `<a class="xa" href="https://x.com/${h}" target="_blank" rel="noopener noreferrer"><span class="xa-i" aria-hidden="true">𝕏</span><span><b>${esc(n)}</b><small>@${esc(h)} · ${esc(d)}</small></span></a>`).join("");
  document.querySelectorAll("#p-news [data-sec]").forEach((el) => { const ok = el.dataset.sec.split(" ").includes(FILT); if (el.id === "resBox") el.hidden = !ok || !(RES && RES.resumen && RES.resumen.length); else el.hidden = !ok; });
}
document.querySelectorAll(".filt button").forEach((b) => (b.onclick = () => { FILT = b.dataset.f; document.querySelectorAll(".filt button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderNews(); }));

// ---------- resumen diario por email ----------
let SUB; // undefined: sin sesión · null: sin suscripción · objeto: suscripción guardada
// activos que el usuario importó y la app todavía no tiene: se piden para que GitHub baje sus precios esa noche
const PEND_K = () => "cc.pend." + ((window.__auth && window.__auth.uid) || "anon");
const pendientes = () => { try { return JSON.parse(LS.get(PEND_K()) || "[]"); } catch (e) { return []; } };
const miaTickers = () => {
  const S = allSeries(), p = pendientes().filter((t) => !S[t]);
  if (p.length !== pendientes().length) LS.set(PEND_K(), JSON.stringify(p)); // los que ya tienen precio dejan de estar pendientes
  return [...new Set(MIA.filter((m) => m.pv == null).map((m) => m.t).concat(p))].sort();
};
// Envío por email en pausa hasta configurar la cuenta bot y Gmail (ver scripts/emails.py). Poner en true para activarlo.
const MAIL_ON = true;
function renderMail() {
  $("mailSoon").hidden = MAIL_ON;
  if (!MAIL_ON) { $("mailOff").hidden = true; $("mailOn").hidden = true; return; }
  const logged = !!(window.__auth && window.__auth.uid);
  $("mailOff").hidden = logged; $("mailOn").hidden = !logged;
  if (!logged) return;
  $("mailAddr").textContent = window.__userEmail || "tu email";
  $("mailSw").checked = !!(SUB && SUB.on);
  $("mailMia").checked = SUB ? SUB.mia !== false : true;
  $("mailMia").disabled = !$("mailSw").checked;
}
async function saveSub(msg) {
  const Au = window.__auth; if (!Au || !Au.saveSub) return;
  if (!window.__userEmail) { $("mailMsg").textContent = "Tu cuenta no tiene email. Entrá con Google o con email y contraseña."; $("mailMsg").className = "msg err"; return; }
  if (window.__userEmailOk === false) { if (msg !== "") { $("mailMsg").textContent = "Primero confirmá tu email: te mandamos un link a tu casilla al crear la cuenta. Después volvé a activar el resumen."; $("mailMsg").className = "msg err"; } return false; }
  const on = $("mailSw").checked, mia = $("mailMia").checked;
  const o = { email: window.__userEmail, on, mia, tickers: mia ? miaTickers().slice(0, 60) : [], ts: today() };
  try {
    await Au.saveSub(o); SUB = o;
    if (msg !== "") { $("mailMsg").textContent = msg || (on ? "Listo: te mandamos el resumen cada día hábil, apenas cierra Wall Street." : "Listo: ya no te vamos a mandar el resumen."); $("mailMsg").className = "msg ok"; }
    track(on ? "email-alta" : "email-baja");
    return true;
  } catch (e) { $("mailMsg").textContent = "No se pudo guardar: " + (e.code || e.message) + ". Avisanos desde Ayuda."; $("mailMsg").className = "msg err"; return false; }
}
function syncSubTickers() { if (MAIL_ON && SUB && SUB.mia !== false && JSON.stringify(miaTickers().slice(0, 60)) !== JSON.stringify(SUB.tickers || [])) saveSub(""); }
window.__setSub = (d) => {
  SUB = d; renderMail();
  if (d) syncSubTickers();
  // suscripción guardada antes de las reglas de seguridad nuevas: se vuelve a guardar igual, una vez
  if (d && MAIL_ON && String(d.ts || "") < "2026-11-30" && window.__userEmail) saveSub("");
  // primera vez que entra: queda suscripto al resumen diario, con aviso y baja de un toque
  if (MAIL_ON && d === null && window.__userEmail && window.__userEmailOk !== false && !LS.get("cc.autoSub." + window.__auth.uid)) {
    $("mailSw").checked = true; $("mailMia").checked = true;
    saveSub("").then((ok) => { renderMail(); if (ok) { LS.set("cc.autoSub." + window.__auth.uid, "1"); showSubNotice(); } });
  }
};
function showSubNotice() {
  const n = $("subNotice"); if (!n) return;
  n.hidden = false;
  n.innerHTML = `<span>📩 Te suscribimos al <b>resumen diario por email</b> (${esc(window.__userEmail || "")}): lo que pasó en el mercado y las noticias de tu cartera, cada día hábil, apenas cierra Wall Street.</span><span class="row-links"><button class="btn link" type="button" id="subNo">Darme de baja</button><button class="btn link" type="button" id="subOk">Entendido</button></span>`;
  $("subOk").onclick = () => { n.hidden = true; };
  $("subNo").onclick = async () => { $("mailSw").checked = false; await saveSub(""); renderMail(); n.innerHTML = "<span>Listo, no te vamos a mandar el resumen. Si cambiás de idea, activalo en Noticias.</span>"; setTimeout(() => (n.hidden = true), 5000); };
}
$("mailSw").onchange = async () => { $("mailMia").disabled = !$("mailSw").checked; await saveSub(); renderMail(); };
$("mailMia").onchange = () => saveSub("Listo, guardado.");
$("mailLogin").onclick = () => show("mia");
window.__track = (n) => track(n);
window.__coco = () => (D && D.entradas) || [];

// ---------- solapas ----------
const TABS = ["inicio", "coco", "mia", "graf", "arg", "news"];
const reIni = () => { if (window.__inicio && !$("p-inicio").hidden) window.__inicio(); };
// ---------- código de cada solapa: se baja cuando hace falta (o en un rato libre después de abrir) ----------
const VER = new URL(import.meta.url).search; // misma versión (?v=) que app.js
const MODS = {};
const modulo = (f) => MODS[f] || (MODS[f] = import(`./${f}${VER}`).catch((e) => { delete MODS[f]; throw e; }));
window.__modulo = modulo;
const DIFERIDOS = ["importar.js", "asistente.js", "graficos.js", "argentina.js"];
window.addEventListener("load", () => setTimeout(() => {
  const sig = (i) => { if (i >= DIFERIDOS.length) return; modulo(DIFERIDOS[i]).catch(() => {}).finally(() => (window.requestIdleCallback || setTimeout)(() => sig(i + 1))); };
  sig(0);
}, 2500));
// el asistente y el importador responden aunque su código todavía no haya llegado
$("asFab").addEventListener("click", () => { if (!window.__asisListo) modulo("asistente.js").then(() => $("asFab").click()); });
$("impFile").addEventListener("change", (e) => { const F = [...e.target.files]; if (!window.__impHandle && F.length) modulo("importar.js").then(() => window.__impHandle && window.__impHandle(F)); });

function show(tab) {
  TABS.forEach((k) => { $("p-" + k).hidden = k !== tab; $("t-" + k).setAttribute("aria-selected", String(k === tab)); });
  LS.set("cocoCartera.tab", tab); track("solapa-" + tab);
  document.querySelectorAll("[data-bnav]").forEach((b) => b.setAttribute("aria-current", b.dataset.bnav === tab ? "page" : "false"));
  if (tab === "inicio" && window.__inicio) window.__inicio();
  if (tab === "arg") { if (window.__argentina) window.__argentina(); else modulo("argentina.js").then(() => { if (!$("p-arg").hidden && window.__argentina) window.__argentina(); }); }
  if (tab === "mia" && !window.__impHandle) modulo("importar.js").catch(() => {});
  if (tab === "coco") renderCoco(); if (tab === "mia") renderMia(); if (tab === "news") renderNews();
  // al tocar la solapa, Mi cartera y la Cartera Nasper empiezan siempre por el Resumen (Mi cartera vacía: por Cargar)
  if (tab === "mia" && $("dMia")._built) showSub($("dMia"), MIAv().length ? "res" : "more", false);
  if (tab === "coco" && $("dCoco") && $("dCoco")._built) showSub($("dCoco"), "res", false);
  if (tab === "graf") { if (window.__graf) window.__graf.abrir(); else modulo("graficos.js").catch(() => {}); modulo("importar.js").catch(() => {}); } // al llegar se abre solo · importar: ratios de CEDEAR para la calculadora
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
// tocar un ticker (alertas, posiciones, análisis) abre su análisis fundamental
window.__show = (t) => show(t);
window.__irA = (t, k = "fund") => { if (!t) return; if (!window.__graf) { modulo("graficos.js").then(() => window.__irA(t, k)); return; } window.__graf.ir(t, k); show("graf"); };
document.addEventListener("click", (e) => { const b = e.target.closest("[data-fund],[data-graf]"); if (!b || b.closest("#gChips")) return; e.preventDefault(); window.__irA(b.dataset.fund || b.dataset.graf, b.dataset.fund ? "fund" : "tec"); });
document.addEventListener("palert", () => renderMia());
// datos para el asistente
window.__datos = () => {
  const plata = (A) => { if (!A || !A.pond) return null; let val = 0, cost = 0, real = 0; A.E.forEach((x) => { const e = x.e; if (x.c.fin) real += e.q * (e.pv - e.px); else { cost += e.q * e.px; val += e.q * (x.c.v ?? e.px); } }); return { val, cost, real }; };
  if (!LAST.mia && MIA.length && PR) LAST.mia = analyze(MIAv().map((m) => ({ ...m, n: nombre(m.t) })), allSeries(), hoyMia());
  if (!LAST.coco && D && PR) LAST.coco = analyze(D.entradas || [], allSeries(), hoyMia());
  return { logged: !!(window.__auth && window.__auth.uid), listo: !!PR, mia: LAST.mia, coco: LAST.coco, mepH: MEPH, cclH: CCLH, series: allSeries(), cocoInicio: D && D.inicio, hoy: hoyMia(), cal: CAL, today: today(),
    pr: LAST.mia ? plataReal(LAST.mia) : null, divProy: LAST.mia ? proyDiv(LAST.mia) : null, mov: MIA, cocoMov: D ? D.entradas || [] : [], uid: window.__auth && window.__auth.uid, res: RES, news: NEWS, sect: SECT, divon: DIVON,
    grupos: (A) => (A ? groupLots(A.ab, false).sort((a, b) => b.w - a.w) : []), alertas: (A) => (A ? priceAlerts(A, allSeries()) : []), plata, plataReal, kd: Kd, newsFor, nombre, serie: (t) => allSeries()[t] || null, nOps: MIA.length };
};
// el logo lleva al inicio (Cartera Nasper)
$("brandHome").addEventListener("click", (e) => { e.preventDefault(); const d = document.querySelector("dialog[open]"); if (d) d.close(); show("inicio"); if (location.hash) history.replaceState(null, "", location.pathname); });
document.querySelector(".tabs").addEventListener("keydown", (e) => {
  const t = [...document.querySelectorAll(".tab")], i = t.indexOf(document.activeElement); if (i < 0) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const j = (i + (e.key === "ArrowRight" ? 1 : -1) + t.length) % t.length; t[j].focus(); show(t[j].dataset.tab); }
});

// ---------- carga ----------
// "no-cache": el navegador pregunta si el archivo cambió y, si no, usa su copia (no vuelve a bajar todo en cada visita)
const getJSON = (f) => fetch(f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
// El dólar MEP y CCL ya los bajó prefs.js al abrir: se reusan (solo se vuelven a pedir al tocar Actualizar).
const serieDolar = (k, btn) => (!btn && window.PREF && PREF.serieP && PREF.serieP[k]) || getJSON(`data/${k}.json`);
// cede el turno al navegador (para que atienda toques y pinte) entre tareas pesadas
const ceder = () => new Promise((r) => (window.scheduler && window.scheduler.yield ? window.scheduler.yield().then(r) : setTimeout(r, 0)));
function load(btn) {
  if (btn) { btn.disabled = true; $("refMsg").textContent = "Buscando los últimos precios…"; }
  const prev = hoyMia();
  return Promise.allSettled([getJSON("data/cartera.json"), getJSON("data/precios.json"), noticias(), getJSON("data/dividendos.json"), getJSON("data/resumen.json"), getJSON("data/calendario.json"), serieDolar("mep", btn), serieDolar("ccl", btn), cargarVivo()]).then(async ([c, p, n, dv, rs, cal, mh, ch]) => {
    const hist = (x) => (x.status === "fulfilled" && Array.isArray(x.value) ? x.value.filter((y) => y.venta > 0).map((y) => [String(y.fecha).slice(0, 10), +y.venta]).sort((a, b) => (a[0] < b[0] ? -1 : 1)) : null);
    MEPH = hist(mh) || MEPH; CCLH = hist(ch) || CCLH;
    if (cal.status === "fulfilled" && cal.value && cal.value.ev) CAL = cal.value;
    if (rs.status === "fulfilled") RES = rs.value;
    if (dv.status === "fulfilled" && dv.value && dv.value.div) setDivs(dv.value.div);
    if (c.status === "fulfilled") D = c.value; else if (!D) $("upd").textContent = "No se pudieron cargar los datos. Probá de nuevo.";
    if (p.status === "fulfilled" && p.value && p.value.fechas) {
      PR = p.value; PRS = {}; const F = PR.fechas;
      for (const t in PR.cierres) { const a = PR.cierres[t], s = []; for (let i = 0; i < F.length; i++) if (a[i] != null) s.push([F[i], a[i]]); PRS[t] = s; }
    }
    if (n.status === "fulfilled" && n.value) NEWS = n.value;
    // se dibuja primero la solapa que estás mirando y las demás después, en tandas cortas: así el teléfono no se traba
    // (antes todo de una sola vez: ~200 ms sin responder a los toques en un celular común)
    const visible = ["coco", "mia", "news"].find((k) => !$("p-" + k).hidden) || "inicio";
    const pasos = { coco: renderCoco, mia: renderMia, news: renderNews, inicio: reIni };
    const orden = [visible].concat(["inicio", "mia", "coco", "news"].filter((k) => k !== visible));
    fillDatalist();
    for (const k of orden) { pasos[k](); await ceder(); }
    if (visible !== "inicio") reIni();
    if (btn) $("refMsg").textContent = VIVO && VIVO.fecha === hoyMia() && VIVO.abierto ? `Listo: precios en vivo de las ${horaVivo()} h.` : hoyMia() !== prev ? `Listo: precios al ${fd(hoyMia())}.` : `Ya tenés lo último: precios al ${fd(hoyMia())}.`;
  }).finally(() => { if (btn) btn.disabled = false; });
}
$("refresh").addEventListener("click", (e) => load(e.currentTarget));
// moneda, tema u ocultar saldos: se vuelve a dibujar todo con la nueva preferencia
document.addEventListener("prefs", (e) => {
  if (e.detail === "tema") { if (D) { renderCoco(); renderMia(); } return; }
  if (e.detail === "mep" && PREF.mon !== "ars" && PREF.val !== "broker") return;
  $("cocoEye").textContent = PREF.enPesos() ? "Cartera modelo · En pesos (dólar MEP)" : "Cartera modelo · En dólares";
  if (D) { renderCoco(); renderMia(); }
});
// la app SIEMPRE abre en Inicio (celular o compu). Solo un link o un acceso directo del ícono que apunta a una solapa
// (./#mia, ./#graf, ./#news) abre directo ahí.
const h = (location.hash || "").slice(1);
show(TABS.includes(h) ? h : "inicio");
{ const sm = window.__setMia; window.__setMia = (d) => { sm(d); reIni(); }; }
load();

// botones que antes tenían el código adentro del HTML (la política de seguridad no permite código suelto)
document.addEventListener("click", (e) => { const b = e.target.closest("[data-cerrar-dlg]"); if (b) { const d = b.closest("dialog"); if (d) d.close(); } });
{ const b = $("prefHelp"); if (b) b.addEventListener("click", () => { $("prefPop").hidden = true; $("helpOpen").click(); }); }

// ---------- al llegar al final de una sección, seguir deslizando pasa a la siguiente (Mi cartera, Cartera Nasper, Argentina) ----------
{
  const pill = document.createElement("button");
  pill.type = "button"; pill.className = "sig-sec"; pill.hidden = true;
  pill.innerHTML = `<span class="sig-t">Seguí bajando</span><b class="sig-n"></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><i class="sig-p"></i>`;
  document.body.appendChild(pill);
  // la sección siguiente del panel que se está viendo (botones de sub-solapa en orden)
  const siguiente = () => {
    const panel = [...document.querySelectorAll(".panel")].find((p) => !p.hidden && p.offsetParent !== null);
    if (!panel || !["p-mia", "p-coco", "p-arg"].includes(panel.id)) return null;
    const B = [...panel.querySelectorAll("[data-st], [data-ags]")].filter((b) => b.offsetParent !== null);
    const i = B.findIndex((b) => b.getAttribute("aria-selected") === "true");
    return i >= 0 && i < B.length - 1 ? { panel, btn: B[i + 1] } : null;
  };
  const alFinal = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 6;
  let sig = null, carga = 0, tRueda = 0, y0 = null;
  const pintar = () => { pill.style.setProperty("--p", Math.min(1, carga).toFixed(3)); };
  const actualizar = () => {
    sig = alFinal() && !document.body.classList.contains("as-open") && !document.querySelector("dialog[open]") ? siguiente() : null;
    if (sig) { pill.querySelector(".sig-n").textContent = sig.btn.textContent.trim(); pill.setAttribute("aria-label", "Ir a " + sig.btn.textContent.trim()); }
    pill.hidden = !sig; document.body.classList.toggle("sig-on", !!sig); if (!sig) { carga = 0; pintar(); }
  };
  const pasar = () => {
    if (!sig) return; const { panel, btn } = sig; carga = 0; pintar(); pill.hidden = true;
    btn.click(); if (window.__vibrar) window.__vibrar(12);
    // arrancar la sección nueva desde arriba (debajo del encabezado y las sub-solapas)
    requestAnimationFrame(() => {
      const cont = panel.querySelector("[data-sp]:not([hidden]), .ag-p:not([hidden])"), nav = panel.querySelector(".subnav");
      if (!cont) return; const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 0;
      const y = cont.getBoundingClientRect().top + window.scrollY - hdr - (nav ? nav.offsetHeight : 0) - 10;
      if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
      setTimeout(actualizar, 300);
    });
  };
  pill.addEventListener("click", pasar);
  window.addEventListener("scroll", actualizar, { passive: true });
  window.addEventListener("resize", actualizar);
  document.addEventListener("click", () => setTimeout(actualizar, 50));
  // celular: seguir empujando hacia arriba con el dedo estando al final
  window.addEventListener("touchstart", (e) => { y0 = alFinal() && sig ? e.touches[0].clientY : null; carga = 0; }, { passive: true });
  window.addEventListener("touchmove", (e) => { if (y0 == null || !sig) return; carga = Math.max(0, (y0 - e.touches[0].clientY) / 140); pintar(); if (carga >= 1) { y0 = null; pasar(); } }, { passive: true });
  window.addEventListener("touchend", () => { y0 = null; if (carga < 1) { carga = 0; pintar(); } }, { passive: true });
  // compu: seguir girando la rueda estando al final
  window.addEventListener("wheel", (e) => {
    if (!sig || e.deltaY <= 0 || !alFinal()) return;
    clearTimeout(tRueda); carga += Math.min(e.deltaY, 120) / 420; pintar();
    if (carga >= 1) pasar(); else tRueda = setTimeout(() => { carga = 0; pintar(); }, 500);
  }, { passive: true });
}
