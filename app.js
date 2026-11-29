// Cartera Coco Borello — motor de cálculo, gráficos y solapas.
// Rendimiento ponderado en el tiempo (TWR): cada día, la variación de la cartera es la suma de lo que
// ganó o perdió cada posición dividida por lo que valían al empezar el día. Así las compras y ventas
// no distorsionan la curva. El S&P 500 se simula con la misma plata entrando y saliendo en las mismas fechas.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nfmt = (x, d = 1) => Math.abs(x).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const sign = (x) => (x > 0 ? "+" : x < 0 ? "−" : "");
const pc = (x, d = 1) => (x == null || !isFinite(x) ? "—" : sign(x) + nfmt(x * 100, d) + "%");
const pcu = (x, d = 1) => (x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + nfmt(x * 100, d) + "%");
const pts = (x) => (x == null || !isFinite(x) ? "—" : sign(x) + nfmt(x * 100, 1) + " pts");
const dec = (x, d = 2) => (x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "") + nfmt(x, d));
const p2 = (x) => "US$ " + Number(x).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
addS("ETF de índices", "SPY QQQ DIA IWM EEM EWZ ARKK");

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

function analyze(entradas, S, hoy) {
  const at = makeAt(S);
  const pond = entradas.length > 0 && entradas.every((e) => e.q > 0);
  const E = entradas.map((e) => {
    const fin = e.pv != null, fe = fin ? e.fv : hoy, v = fin ? e.pv : at(e.t, fe), s0 = at("SPY", e.f), s1 = at("SPY", fe);
    return { e, c: { fin, fe, v, r: v != null ? v / e.px - 1 : null, rs: s0 && s1 ? s1 / s0 - 1 : null, A: pond ? e.q * e.px : 1, V: null } };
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
      const pNow = ex ? L.e.pv : (at(L.e.t, d) ?? (L.pP != null ? (L.pP / L.A) * L.e.px : L.e.px));
      const bNow = ex ? at("SPY", L.e.fv) : at("SPY", d);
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
  // posiciones
  const E = A.E.filter((x) => x.c.r != null);
  const wins = E.filter((x) => x.c.r > 0), losses = E.filter((x) => x.c.r < 0);
  M.npos = A.E.length; M.nab = A.ab.length; M.nce = A.ce.length;
  M.hit = E.length ? wins.length / E.length : null;
  M.beat = E.length ? E.filter((x) => x.c.rs != null && x.c.r > x.c.rs).length / E.length : null;
  M.avgWin = wins.length ? mean(wins.map((x) => x.c.r)) : null;
  M.avgLoss = losses.length ? mean(losses.map((x) => x.c.r)) : null;
  const gw = wins.reduce((s, x) => s + x.c.A * x.c.r, 0), gl = -losses.reduce((s, x) => s + x.c.A * x.c.r, 0);
  M.pf = gl > 0 ? gw / gl : null;
  M.payoff = M.avgWin != null && M.avgLoss ? M.avgWin / Math.abs(M.avgLoss) : null;
  M.hold = A.E.length ? Math.round(mean(A.E.map((x) => days(x.e.f, x.c.fe)))) : null;
  const ws = A.ab.map((x) => x.c.w || 0);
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
  box._cfg = cfg;
  if (!box._wired) wireTip(box);
  drawChart(box);
}
function drawChart(box) {
  const cfg = box._cfg; if (!cfg) return;
  const svg = box.querySelector("svg"), W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const n = cfg.dates.length;
  if (n < 2) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" style="font-size:13px">${esc(cfg.emptyMsg || "Sin datos todavía")}</text>`; return; }
  const sm = W < 520, m = { t: 10, r: sm ? 50 : 58, b: 22, l: 4 };
  const all = cfg.series.flatMap((s) => s.v).filter((x) => x != null && isFinite(x));
  let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  if (cfg.neg) hi = 0;
  const pad = Math.max(0.005, (hi - lo) * 0.08); lo -= pad; if (!cfg.neg) hi += pad;
  const x = (i) => m.l + (i / (n - 1)) * (W - m.l - m.r), y = (v) => m.t + ((hi - v) / (hi - lo)) * (H - m.t - m.b);
  box._x = x; box._y = y; box._m = m; box._W = W; box._H = H;
  let g = "";
  const st = niceStep(hi - lo, cfg.neg ? 2 : 4);
  for (let t = Math.ceil(lo / st) * st; t <= hi + 1e-9; t += st) {
    const tv = Math.abs(t) < st / 1e6 ? 0 : t;
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(tv)}" y2="${y(tv)}" stroke="var(--grid)" ${tv === 0 ? 'stroke-dasharray="3 4" stroke="var(--line-2)"' : ""}/>`;
    g += `<text x="${W - m.r + 8}" y="${y(tv) + 4}">${cfg.fmt(tv, 0)}</text>`;
  }
  const nl = sm ? 3 : 5, step = Math.max(1, Math.floor((n - 1) / (nl - 1)));
  const longR = days(cfg.dates[0], cfg.dates[n - 1]) > 200;
  for (let i = 0; i < n; i += step) {
    if (n - 1 - i < step * 0.6 && i !== n - 1) continue;
    g += `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? "start" : "middle"}">${longR ? fmes(cfg.dates[i]) : fd(cfg.dates[i]).slice(0, 5)}</text>`;
  }
  g += `<text x="${x(n - 1)}" y="${H - 4}" text-anchor="end">${longR ? fmes(cfg.dates[n - 1]) : fd(cfg.dates[n - 1]).slice(0, 5)}</text>`;
  const gid = "g" + Math.random().toString(36).slice(2, 7);
  cfg.series.forEach((s) => {
    const pts = s.v.map((v, i) => `${x(i).toFixed(1)},${y(v ?? 0).toFixed(1)}`);
    if (s.area) {
      g += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${cfg.neg ? 0.05 : 0.28}"/><stop offset="1" stop-color="${s.color}" stop-opacity="${cfg.neg ? 0.35 : 0}"/></linearGradient></defs>`;
      g += `<path d="M${x(0)},${y(0)} L${pts.join(" L")} L${x(n - 1)},${y(0)} Z" fill="url(#${gid})"/>`;
    }
    g += `<polyline points="${pts.join(" ")}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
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
    const cfg = box._cfg; if (!cfg || cfg.dates.length < 2) return;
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
  box.addEventListener("pointermove", (ev) => {
    const cfg = box._cfg; if (!cfg || !box._x) return;
    const r = box.getBoundingClientRect(), n = cfg.dates.length;
    const fx = (ev.clientX - r.left - box._m.l) / (box._W - box._m.l - box._m.r);
    show(Math.round(fx * (n - 1)));
  });
  box.addEventListener("pointerleave", hide);
  box.addEventListener("pointercancel", hide);
  box.addEventListener("focus", () => show(box._cfg ? box._cfg.dates.length - 1 : 0));
  box.addEventListener("blur", hide);
  box.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault(); show((box._i ?? 0) + (ev.key === "ArrowRight" ? 1 : -1));
  });
}
const ro = new ResizeObserver((es) => es.forEach((en) => drawChart(en.target)));

// ======================= TABLERO =======================
const PERIODOS = [["1M", 21], ["3M", 63], ["6M", 126], ["YTD", "ytd"], ["1A", 252], ["Todo", 0]];

function dashHTML(label) {
  return `
  <section class="card hero">
    <div class="hero-top">
      <div><div class="lbl">Rendimiento desde el inicio</div><div class="big" data-k="tot">—</div><div data-k="dif"></div></div>
      <div class="vs-box"><div class="lbl">S&amp;P 500 mismas fechas</div><div class="mid" data-k="spy">—</div><div class="sub" data-k="since"></div></div>
    </div>
    <div class="kpis" data-k="kpis"></div>
  </section>
  <div data-k="extra"></div>
  <section class="card">
    <div class="card-h"><h2>Evolución</h2><div class="seg-p" role="group" aria-label="Período" data-k="per">${PERIODOS.map(([l], i) => `<button type="button" data-p="${i}" aria-pressed="${i === 5}">${l}</button>`).join("")}</div></div>
    <div class="legend"><span><i style="background:var(--accent)"></i>${esc(label)} <b data-k="lgA"></b></span><span><i style="background:var(--spy)"></i>S&amp;P 500 <b data-k="lgB"></b></span></div>
    <div class="chart" data-k="chart" tabindex="0" aria-label="Gráfico de evolución. Usá las flechas para recorrerlo."><svg role="img"></svg><div class="tip" hidden></div></div>
    <div class="sub-h"><span>Caída desde el máximo</span><span data-k="ddNow"></span></div>
    <div class="chart small" data-k="dd" tabindex="0" aria-label="Gráfico de caída desde el máximo"><svg role="img"></svg><div class="tip" hidden></div></div>
  </section>
  <section class="card">
    <div class="card-h"><h2>Posiciones abiertas</h2><span class="chip" data-k="nab"></span></div>
    <div class="plist" data-k="pos"></div>
  </section>
  <div class="grid2" data-k="allocWrap">
    <section class="card"><div class="card-h"><h2>Peso por posición</h2><span class="sub">valor de hoy</span></div><div class="bars" data-k="alloc"></div></section>
    <section class="card"><div class="card-h"><h2>Peso por sector</h2></div><div class="bars" data-k="sect"></div></section>
  </div>
  <section class="card">
    <div class="card-h"><h2>Indicadores clave</h2><span class="sub" data-k="mNote"></span></div>
    <div class="info" data-k="mInfo" hidden></div>
    <div class="tbl-wrap"><table class="mtab" data-k="metrics"></table></div>
    <p class="note">— = todavía no hay datos suficientes (el motivo figura debajo del nombre) · n/a = no corresponde al S&amp;P 500.</p>
  </section>
  <section class="card">
    <div class="card-h"><h2>Rendimiento mensual</h2><span class="sub">cartera (S&amp;P 500 al tocar)</span></div>
    <div class="tbl-wrap" data-k="months"></div>
  </section>
  <section class="card" data-k="ceCard">
    <div class="card-h"><h2>Operaciones cerradas</h2><span class="chip" data-k="nce"></span></div>
    <div class="tbl-wrap" data-k="closed"></div>
  </section>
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
      <dt>Posiciones efectivas</dt><dd>A cuántas posiciones de igual peso equivale la cartera. Más alto = más diversificada.</dd>
    </dl>
  </details>`;
}

function renderDash(root, A, o) {
  // o: {label, emptyMsg, extra (Node), actions(x) → html, onAction(root)}
  if (!root._built) { root.innerHTML = dashHTML(o.label); root._built = true; root._per = 5; root.querySelectorAll(".chart").forEach((c) => ro.observe(c)); }
  const q = (k) => root.querySelector(`[data-k="${k}"]`);
  const M = A.m || {};
  if (o.extra && !q("extra").firstChild) q("extra").appendChild(o.extra);
  const has = A.ok;
  q("tot").textContent = has ? pc(M.total) : "—";
  q("tot").className = "big " + (has ? cls(M.total) : "");
  q("spy").textContent = has ? pc(M.totalB) : "—";
  q("since").textContent = has ? `desde el ${fd(A.dates[1] || A.dates[0])}` : "";
  const ex = has ? M.total - M.totalB : null;
  q("dif").innerHTML = has ? `<span class="delta ${ex >= 0 ? "pos" : "neg"}">${ex >= 0 ? "▲" : "▼"} ${pts(ex)} ${ex >= 0 ? "por encima" : "por debajo"} del S&amp;P</span>` : "";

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
  q("kpis").innerHTML = K.map(([l, v, h, c]) => `<div class="kpi"><small>${esc(l)}</small><b class="${c}">${esc(v)}</b><i>${esc(h)}</i></div>`).join("");

  // gráficos con período
  const drawPer = () => {
    const pi = root._per, [, p] = PERIODOS[pi], n = A.dates.length;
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
  q("per").querySelectorAll("button").forEach((b) => (b.onclick = () => { root._per = +b.dataset.p; q("per").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); drawPer(); }));
  if (has) drawPer(); else { lineChart(q("chart"), { dates: [], series: [], fmt: pc, emptyMsg: o.emptyMsg }); lineChart(q("dd"), { dates: [], series: [], fmt: pc, emptyMsg: "" }); }
  q("ddNow").textContent = has ? `hoy ${pcu(M.curdd)} · peor ${pcu(M.mdd)}` : "";

  // posiciones abiertas
  const ab = A.ab.slice().sort((a, b) => (b.c.w || 0) - (a.c.w || 0));
  const maxW = Math.max(0.0001, ...ab.map((x) => x.c.w || 0));
  q("nab").textContent = `${ab.length} ${ab.length === 1 ? "posición" : "posiciones"}`;
  q("pos").innerHTML = ab.length ? ab.map((x) => {
    const e = x.e, c = x.c, nm = e.n || nombre(e.t);
    return `<div class="prow"><div class="av">${esc(e.t.replace(/\..*/, "").slice(0, 4))}</div>
      <div><div class="ptk">${esc(e.t)}</div><div class="pnm">${esc(nm)}${SECT[e.t] ? " · " + esc(SECT[e.t]) : ""}</div></div>
      <div class="pos-r ${cls(c.r)}">${pc(c.r)}<span class="pos-s">S&amp;P ${pc(c.rs)}</span></div>
      <div class="pdet"><span>Peso <b>${c.w != null ? pcu(c.w) : "—"}</b></span><span>${e.q > 0 ? `${Number(e.q).toLocaleString("es-AR", { maximumFractionDigits: 4 })} acc. · ` : ""}Compra <b>${fds(e.f)}</b> a <b>${p2(e.px)}</b></span><span>Hoy <b>${c.v != null ? p2(c.v) : "—"}</b></span><span>${days(e.f, c.fe)} días</span></div>
      <div class="wbar"><i style="width:${((c.w || 0) / maxW) * 100}%"></i></div>${o.actions ? o.actions(x) : ""}</div>`;
  }).join("") : `<div class="empty">${esc(o.emptyPos || "Sin posiciones abiertas por ahora.")}</div>`;

  // distribución
  q("allocWrap").hidden = !ab.length;
  if (ab.length) {
    const top = ab.slice(0, 8), rest = ab.slice(8).reduce((s, x) => s + (x.c.w || 0), 0);
    const rows = top.map((x) => [x.e.t, x.c.w || 0]).concat(rest > 0 ? [["Otras", rest]] : []);
    const mx = Math.max(...rows.map((r) => r[1]));
    q("alloc").innerHTML = rows.map(([t, w]) => `<div class="bar-r"><span>${esc(t)}</span><div class="bar-t"><i style="width:${(w / mx) * 100}%"></i></div><b>${pcu(w)}</b></div>`).join("");
    const sec = {}; ab.forEach((x) => { const s = SECT[x.e.t] || "Otros"; sec[s] = (sec[s] || 0) + (x.c.w || 0); });
    const sr = Object.entries(sec).sort((a, b) => b[1] - a[1]), ms = Math.max(...sr.map((r) => r[1]));
    q("sect").innerHTML = sr.map(([s, w]) => `<div class="bar-r"><span>${esc(s)}</span><div class="bar-t"><i class="acc" style="width:${(w / ms) * 100}%"></i></div><b>${pcu(w)}</b></div>`).join("");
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
  const posTxt = (x) => (x ? `${esc(x.e.t)} ${pc(x.c.r)}` : null);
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

  // cerradas
  const ce = A.ce.slice().sort((a, b) => (a.e.fv < b.e.fv ? 1 : -1));
  q("ceCard").hidden = !ce.length;
  q("nce").textContent = `${ce.length}`;
  q("closed").innerHTML = ce.length ? `<table class="mtab"><thead><tr><th>Ticker</th><th class="n">Compra</th><th class="n">Venta</th><th class="n">Resultado</th><th class="n">S&amp;P</th><th class="n">Días</th>${o.ceActions ? "<th></th>" : ""}</tr></thead><tbody>${ce.map((x) =>
    `<tr><td><b>${esc(x.e.t)}</b><span class="h">${esc(x.e.n || nombre(x.e.t))}</span></td><td class="n s">${fds(x.e.f)}<span class="h">${p2(x.e.px)}</span></td><td class="n s">${fds(x.e.fv)}<span class="h">${p2(x.e.pv)}</span></td><td class="n ${cls(x.c.r)}">${pc(x.c.r)}</td><td class="n s">${pc(x.c.rs)}</td><td class="n s">${days(x.e.f, x.e.fv)}</td>${o.ceActions ? `<td>${o.ceActions(x)}</td>` : ""}</tr>`).join("")}</tbody></table>` : "";
  if (o.onAction) o.onAction(root);
}

// ======================= ESTADO Y DATOS =======================
let D = null, PR = null, PRS = null, NEWS = null, MIA = [], SNAP = {};
function allSeries() { const s = Object.assign({}, PRS || {}); if (D && D.series) for (const k in D.series) if (!s[k] || s[k][s[k].length - 1][0] < D.series[k][D.series[k].length - 1][0]) s[k] = D.series[k]; return s; }
function hoyMia() { return [PR && PR.actualizado, D && D.series && D.series.SPY && D.actualizado].filter(Boolean).sort().pop() || today(); }
function nombre(t) { return (PR && PR.nombres && PR.nombres[t]) || ""; }

// ---------- Cartera Coco ----------
function renderCoco() {
  if (!D) return;
  const hoy = hoyMia(), A = analyze(D.entradas || [], allSeries(), hoy), { E, ab } = A;
  const ini = D.inicio || (E.length ? D.entradas.map((e) => e.f).sort()[0] : "");
  $("upd").innerHTML = E.length
    ? `<span class="chip live">Precios al ${fd(hoy)}</span> Comenzó el ${fd(ini)} · ${E.length} ${E.length === 1 ? "entrada" : "entradas"}`
    : `<span class="chip live">En vivo</span> La cartera comienza el ${fd(D.inicio || "2026-12-01")}. Las primeras compras aparecen acá.`;
  let extra = null;
  if (!$("dCoco")._built) extra = $("cocoExtra").content.cloneNode(true);
  renderDash($("dCoco"), A, { label: "Cartera", extra, emptyMsg: "El gráfico arranca con la primera compra, desde el 1 de diciembre.", emptyPos: "Sin posiciones abiertas por ahora." });
  $("slots").innerHTML = Array.from({ length: MAX }, (_, i) => { const x = ab[i]; return x ? `<div class="slot on"><b>${esc(x.e.t)}</b><span class="${cls(x.c.r)}">${pc(x.c.r)}</span></div>` : `<div class="slot"><b style="color:var(--mut)">Libre</b><span>lugar ${i + 1}</span></div>`; }).join("");
  $("slotChip").textContent = `${ab.length} de ${MAX} ocupados`;
  $("slotTxt").textContent = "Se suman hasta 2 entradas por mes, y cada venta libera un lugar.";
}

// ---------- Mi cartera ----------
function saveMia() {
  const Au = window.__auth; if (!Au || !Au.uid) return false;
  const cur = {};
  MIA.forEach((m) => { const o = { t: m.t, f: m.f, px: m.px }; if (m.q > 0) o.q = m.q; if (m.pv != null) { o.fv = m.fv; o.pv = m.pv; } cur[m.id] = o; });
  for (const id in cur) if (JSON.stringify(cur[id]) !== JSON.stringify(SNAP[id])) Au.put(id, cur[id]).catch((e) => { $("mMsg").textContent = "No se pudo guardar: " + (e.code || e.message); });
  for (const id in SNAP) if (!cur[id]) Au.del(id).catch((e) => { $("mMsg").textContent = "No se pudo borrar: " + (e.code || e.message); });
  SNAP = JSON.parse(JSON.stringify(cur));
  return true;
}
window.__mia = {
  series: () => allSeries(), list: () => MIA, hoy: () => hoyMia(), nombre: (t) => nombre(t), logged: () => !!(window.__auth && window.__auth.uid),
  apply(entries, replace) { if (replace) MIA = []; MIA.push(...entries); const ok = saveMia(); renderMia(); renderNews(); return ok; },
};
window.__setMia = (docs) => { SNAP = {}; MIA = docs.map((d) => { SNAP[d.id] = d.data; return { id: d.id, ...d.data }; }); renderMia(); renderNews(); };

function renderMia() {
  const S = allSeries(), hoy = hoyMia(), ents = MIA.map((m) => ({ ...m, n: nombre(m.t) })), A = analyze(ents, S, hoy);
  $("mUpd").innerHTML = (A.E.length ? `<span class="chip live">Precios al ${fd(hoy)}</span> ${A.ab.length} abiertas · ${A.ce.length} cerradas` : "Agregá tu primera compra o importá el archivo de tu broker.");
  const sellUI = (x) => { const id = esc(x.e.id); return `<div class="pacts"><label>Fecha de venta<input type="date" data-vf="${id}" max="${today()}"></label><label>Precio US$<input inputmode="decimal" data-vp="${id}" placeholder="cierre"></label><button class="btn ghost sm" data-sell="${id}" type="button">Vender</button><button class="btn link" data-del="${id}" type="button">Borrar</button></div>`; };
  const ceUI = (x) => { const id = esc(x.e.id); return `<button class="btn link" data-reopen="${id}" type="button">Reabrir</button> <button class="btn link" data-del="${id}" type="button">Borrar</button>`; };
  renderDash($("dMia"), A, {
    label: "Mi cartera", emptyMsg: "Agregá tu primera compra abajo y acá ves tu curva contra el S&P 500.", emptyPos: "Todavía no agregaste compras.",
    actions: sellUI, ceActions: ceUI,
    onAction: (root) => {
      root.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Seguro? Tocá de nuevo"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "Borrar"; }, 4000); return; }
        MIA = MIA.filter((m) => m.id !== b.dataset.del); saveMia(); renderMia(); renderNews();
      }));
      root.querySelectorAll("[data-reopen]").forEach((b) => (b.onclick = () => { const m = MIA.find((m) => m.id === b.dataset.reopen); if (m) { delete m.fv; delete m.pv; saveMia(); renderMia(); renderNews(); } }));
      root.querySelectorAll("[data-sell]").forEach((b) => (b.onclick = () => {
        const id = b.dataset.sell, m = MIA.find((m) => m.id === id);
        const fi = root.querySelector(`[data-vf="${CSS.escape(id)}"]`), pi = root.querySelector(`[data-vp="${CSS.escape(id)}"]`);
        const f = fi.value || today(); let p = num(pi.value);
        if (!(p > 0)) { const c = makeAt(allSeries())(m.t, f); if (c) p = c; }
        if (!(p > 0)) { $("mMsg").textContent = "Para vender, poné el precio de venta."; return; }
        if (f < m.f) { $("mMsg").textContent = "La venta no puede ser antes de la compra."; return; }
        m.fv = f; m.pv = p; saveMia(); renderMia(); renderNews();
      }));
    },
  });
  const pl = $("dMia").querySelector('[data-k="pos"]'); if (pl) pl.id = "mAb";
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
  if (c == null) { $("mMsg").textContent = allSeries()[t] ? "No hay cierre para esa fecha." : `Todavía no tenemos precios de ${t}. Pedile a Coco que lo sume a la lista.`; return; }
  $("mP").value = String(c).replace(".", ","); $("mMsg").textContent = `Cierre de ${t} al ${fd(f)}: ${p2(c)}.`;
};
$("mAdd").onclick = () => {
  const t = $("mT").value.trim().toUpperCase().replace(/[^A-Z0-9.]/g, ""), f = $("mF").value, p = num($("mP").value), S = allSeries();
  if (!t || !f || !(p > 0)) { $("mMsg").textContent = "Completá ticker, fecha y precio."; return; }
  if (f > today()) { $("mMsg").textContent = "La fecha no puede ser futura."; return; }
  if (!S[t]) { $("mMsg").textContent = PR ? `Todavía no tenemos precios de ${t}. Pedile a Coco que lo sume a la lista.` : "Los precios todavía se están cargando. Probá en un rato."; return; }
  if (!S.SPY || S.SPY[0][0] > f) { $("mMsg").textContent = `Por ahora se pueden cargar compras desde el ${fd(S.SPY ? S.SPY[0][0] : "2023-01-03")}.`; return; }
  const q = num($("mQ").value);
  MIA.push({ id: t + "-" + f + "-" + Date.now().toString(36), t, f, px: p, ...(q > 0 ? { q } : {}) });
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
function newsHTML(list, emptyMsg) {
  if (!list.length) return `<div class="empty">${esc(emptyMsg)}</div>`;
  return list.map((n) => { const u = /^https:\/\//.test(n.u || "") ? n.u : null; return `<article class="nw"><div class="meta">${n.t ? `<span class="tk">${esc(n.t)}</span>` : ""}<span>${esc(fd(n.f || ""))}</span>${n.fu ? `<span>· ${esc(n.fu)}</span>` : ""}</div>
    <h3>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.ti)}</a>` : esc(n.ti)}</h3>${n.r ? `<p>${esc(n.r)}</p>` : ""}</article>`; }).join("");
}
function newsFor(ts) {
  if (!NEWS || !NEWS.tickers) return [];
  const seen = new Set();
  return [...new Set(ts)].flatMap((t) => (NEWS.tickers[t] || []).map((n) => ({ ...n, t }))).filter((n) => { const k = n.ti + "|" + n.f; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, 30);
}
function renderNews() {
  $("nUpd").innerHTML = NEWS ? `<span class="chip live">Actualizado ${fd(NEWS.actualizado)}</span> Lo último de cada empresa, resumido en español` : "Las noticias se renuevan cada día hábil a las 19 h.";
  const tc = D ? (D.entradas || []).filter((e) => e.pv == null).map((e) => e.t) : [], tm = MIA.filter((m) => m.pv == null).map((m) => m.t);
  $("nCoco").innerHTML = newsHTML(newsFor(tc), tc.length ? "Sin noticias nuevas de estas empresas." : "Las noticias aparecen cuando Coco tenga posiciones abiertas (desde el 1/12).");
  $("nMia").innerHTML = newsHTML(newsFor(tm), tm.length ? "Sin noticias nuevas de tus empresas en los últimos días." : "Entrá a Mi cartera y agregá compras para ver las noticias de tus empresas.");
  $("nMer").innerHTML = newsHTML(NEWS && NEWS.mercado ? NEWS.mercado.slice(0, 12) : [], "Todavía no hay noticias del mercado.");
  $("nCocoBox").hidden = !(FILT === "todas" || FILT === "coco"); $("nMiaBox").hidden = !(FILT === "todas" || FILT === "mia"); $("nMerBox").hidden = !(FILT === "todas" || FILT === "mercado");
}
document.querySelectorAll(".filt button").forEach((b) => (b.onclick = () => { FILT = b.dataset.f; document.querySelectorAll(".filt button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderNews(); }));

// ---------- solapas ----------
const TABS = ["coco", "mia", "news"];
function show(tab) {
  TABS.forEach((k) => { $("p-" + k).hidden = k !== tab; $("t-" + k).setAttribute("aria-selected", String(k === tab)); });
  LS.set("cocoCartera.tab", tab);
  if (tab === "coco") renderCoco(); if (tab === "mia") renderMia(); if (tab === "news") renderNews();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
document.querySelector(".tabs").addEventListener("keydown", (e) => {
  const t = [...document.querySelectorAll(".tab")], i = t.indexOf(document.activeElement); if (i < 0) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const j = (i + (e.key === "ArrowRight" ? 1 : -1) + t.length) % t.length; t[j].focus(); show(t[j].dataset.tab); }
});

// ---------- carga ----------
const getJSON = (f) => fetch(f + "?v=" + Date.now(), { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
function load(btn) {
  if (btn) { btn.disabled = true; $("refMsg").textContent = "Buscando los últimos precios…"; }
  const prev = hoyMia();
  return Promise.allSettled([getJSON("data/cartera.json"), getJSON("data/precios.json"), getJSON("data/noticias.json")]).then(([c, p, n]) => {
    if (c.status === "fulfilled") D = c.value; else if (!D) $("upd").textContent = "No se pudieron cargar los datos. Probá de nuevo.";
    if (p.status === "fulfilled" && p.value && p.value.fechas) {
      PR = p.value; PRS = {}; const F = PR.fechas;
      for (const t in PR.cierres) { const a = PR.cierres[t], s = []; for (let i = 0; i < F.length; i++) if (a[i] != null) s.push([F[i], a[i]]); PRS[t] = s; }
    }
    if (n.status === "fulfilled") NEWS = n.value;
    fillDatalist(); renderCoco(); renderMia(); renderNews();
    if (btn) $("refMsg").textContent = hoyMia() !== prev ? `Listo: precios al cierre del ${fd(hoyMia())}.` : `Ya tenés lo último: precios al cierre del ${fd(hoyMia())}.`;
  }).finally(() => { if (btn) btn.disabled = false; });
}
$("refresh").addEventListener("click", (e) => load(e.currentTarget));
const h = (location.hash || "").slice(1), saved = LS.get("cocoCartera.tab");
show(TABS.includes(h) ? h : TABS.includes(saved) ? saved : "coco");
load();
