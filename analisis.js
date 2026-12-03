// Solapa "Análisis" de Mi cartera y de la Cartera Nasper: panorama con semáforo, gráficos y recuadros de métricas.
// Dos bases de cálculo:
//  · "Historia real": los retornos diarios de la cartera desde la primera compra (necesita ~1 mes de historia).
//  · "Pesos de hoy · último año": cómo se habría movido la cartera actual en el último año (sirve desde el primer día).
// Métricas (además de las clásicas): Omega, Ulcer, VaR y CVaR al 95 %, tail ratio, factor de recuperación,
// ganancia/dolor, asimetría, volatilidad móvil, aporte al rendimiento y riesgo/retorno por activo.
const TD = 252, RF = 0.04, rfd = RF / TD;
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const fin = (x) => x != null && isFinite(x);
const precioAl = (s, f) => { if (!s) return null; let p = null; for (const [d, v] of s) { if (d > f) break; p = v; } return p; };

// ---------- cálculo ----------
function curva(r) { const P = [1]; r.forEach((x) => P.push(P[P.length - 1] * (1 + x))); return P; }
function caidas(P) { let pk = P[0], mdd = 0, largo = 0, cur = 0; const dd = P.map((v) => { if (v >= pk) { pk = v; cur = 0; } else cur++; largo = Math.max(largo, cur); const x = v / pk - 1; mdd = Math.min(mdd, x); return x; }); return { dd, mdd, cur: dd[dd.length - 1], largo }; }
function percentil(ord, p) { if (!ord.length) return null; const i = (ord.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return ord[a] + (ord[b] - ord[a]) * (i - a); }

export function calcular(r, b) {
  const n = r.length, M = { n };
  if (!n) return M;
  const P = curva(r), B = curva(b), D = caidas(P), DB = caidas(B);
  Object.assign(M, { P, B, dd: D.dd, ddB: DB.dd, total: P[n] - 1, totalB: B[n] - 1, mdd: D.mdd, mddB: DB.mdd, curdd: D.cur, curddB: DB.cur, largo: D.largo, largoB: DB.largo });
  const yrs = n / TD;
  M.cagr = n >= 63 ? Math.pow(1 + M.total, 1 / yrs) - 1 : null; M.cagrB = n >= 63 ? Math.pow(1 + M.totalB, 1 / yrs) - 1 : null;
  M.best = Math.max(...r); M.worst = Math.min(...r); M.bestB = Math.max(...b); M.worstB = Math.min(...b);
  M.pctUp = r.filter((x) => x > 0).length / n; M.pctUpB = b.filter((x) => x > 0).length / n;
  const gp = (a) => { const neg = -a.filter((x) => x < 0).reduce((s, x) => s + x, 0); return neg > 0 ? a.reduce((s, x) => s + x, 0) / neg : null; };
  M.gain = gp(r); M.gainB = gp(b);
  const ulcer = (dd) => Math.sqrt(mean(dd.map((x) => x * x)));
  M.ulcer = ulcer(D.dd); M.ulcerB = ulcer(DB.dd);
  M.recup = M.mdd < 0 ? M.total / Math.abs(M.mdd) : null; M.recupB = M.mddB < 0 ? M.totalB / Math.abs(M.mddB) : null;
  if (n < 20) return M;
  const mr = mean(r), mb = mean(b), sr = sd(r), sb = sd(b);
  M.vol = sr * Math.sqrt(TD); M.volB = sb * Math.sqrt(TD);
  M.sharpe = sr > 0 ? ((mr - rfd) / sr) * Math.sqrt(TD) : null; M.sharpeB = sb > 0 ? ((mb - rfd) / sb) * Math.sqrt(TD) : null;
  const dsd = (a) => Math.sqrt(mean(a.map((x) => Math.min(0, x - rfd) ** 2)));
  M.sortino = dsd(r) > 0 ? ((mr - rfd) / dsd(r)) * Math.sqrt(TD) : null; M.sortinoB = dsd(b) > 0 ? ((mb - rfd) / dsd(b)) * Math.sqrt(TD) : null;
  const ann = M.cagr != null ? M.cagr : Math.pow(1 + mr, TD) - 1, annB = M.cagrB != null ? M.cagrB : Math.pow(1 + mb, TD) - 1;
  M.calmar = M.mdd < 0 ? ann / Math.abs(M.mdd) : null; M.calmarB = M.mddB < 0 ? annB / Math.abs(M.mddB) : null;
  const omega = (a) => { const up = a.reduce((s, x) => s + Math.max(0, x - rfd), 0), dn = a.reduce((s, x) => s + Math.max(0, rfd - x), 0); return dn > 0 ? up / dn : null; };
  M.omega = omega(r); M.omegaB = omega(b);
  const o = r.slice().sort((x, y) => x - y), oB = b.slice().sort((x, y) => x - y), k = Math.max(1, Math.floor(n * 0.05));
  M.var95 = -percentil(o, 0.05); M.var95B = -percentil(oB, 0.05);
  M.cvar95 = -mean(o.slice(0, k)); M.cvar95B = -mean(oB.slice(0, k));
  const tail = (s) => { const lo = Math.abs(percentil(s, 0.05)); return lo > 0 ? percentil(s, 0.95) / lo : null; };
  M.tail = tail(o); M.tailB = tail(oB);
  const skew = (a, m, s) => (s > 0 ? mean(a.map((x) => ((x - m) / s) ** 3)) : null);
  M.skew = skew(r, mr, sr); M.skewB = skew(b, mb, sb);
  let cov = 0, vb = 0; for (let i = 0; i < n; i++) { cov += (r[i] - mr) * (b[i] - mb); vb += (b[i] - mb) ** 2; }
  cov /= n - 1; vb /= n - 1;
  M.beta = vb > 0 ? cov / vb : null;
  M.alpha = M.beta != null ? (mr - rfd - M.beta * (mb - rfd)) * TD : null;
  M.corr = sr > 0 && sb > 0 ? cov / (sr * sb) : null;
  const ex = r.map((x, i) => x - b[i]), te = sd(ex);
  M.te = te * Math.sqrt(TD); M.ir = te > 0 ? (mean(ex) * TD) / M.te : null;
  const uR = [], uB = [], dR = [], dB = [];
  for (let i = 0; i < n; i++) { if (b[i] > 0) { uR.push(r[i]); uB.push(b[i]); } else if (b[i] < 0) { dR.push(r[i]); dB.push(b[i]); } }
  M.upcap = uB.length ? mean(uR) / mean(uB) : null; M.dncap = dB.length ? mean(dR) / mean(dB) : null;
  // volatilidad móvil de 20 ruedas
  M.rv = []; M.rvB = [];
  for (let i = 19; i < n; i++) { M.rv.push(sd(r.slice(i - 19, i + 1)) * Math.sqrt(TD)); M.rvB.push(sd(b.slice(i - 19, i + 1)) * Math.sqrt(TD)); }
  return M;
}

// base "historia real": días con la cartera invertida
function baseReal(A) {
  const idx = A.inv.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  return { r: idx.map((i) => A.rp[i]), b: idx.map((i) => A.rb[i]), fechas: [A.dates[Math.max(0, idx[0] - 1)]].concat(idx.map((i) => A.dates[i])) };
}
// base "pesos de hoy · último año"
function baseSim(X) {
  const G = X.G.filter((g) => g.w > 0 && X.S[g.t] && X.S[g.t].length > 30), spy = X.S.SPY;
  if (!G.length || !spy || spy.length < 40) return null;
  const sw = G.reduce((s, g) => s + g.w, 0), w = G.map((g) => g.w / sw);
  const fechas = spy.slice(-253).map((x) => x[0]);
  const px = G.map((g) => fechas.map((f) => precioAl(X.S[g.t], f)));
  const desde = Math.max(...px.map((s) => s.findIndex((v) => v != null))); // todos con precio
  if (desde < 0 || fechas.length - desde < 25) return null;
  const F = fechas.slice(desde), Ps = px.map((s) => s.slice(desde)), Sp = new Map(spy), r = [], b = [];
  for (let k = 1; k < F.length; k++) {
    let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * (Ps[i][k] / Ps[i][k - 1] - 1);
    r.push(s); b.push(Sp.get(F[k]) / Sp.get(F[k - 1]) - 1);
  }
  return { r, b, fechas: F, G, w };
}

// ---------- dibujo ----------
const roSvg = new ResizeObserver((es) => es.forEach((e) => e.target._pintar && e.target._pintar(e.target)));
const NIV = { b: ["bueno", "Bueno"], n: ["normal", "Normal"], f: ["flojo", "Flojo"] };
function nivel(v, bueno, normal, menorEsMejor) { if (!fin(v)) return null; if (menorEsMejor) return v <= bueno ? "b" : v <= normal ? "n" : "f"; return v >= bueno ? "b" : v >= normal ? "n" : "f"; }
function chip(nv) { return nv ? `<span class="an-chip ${NIV[nv][0]}">${NIV[nv][1]}</span>` : ""; }

// cuánto ganó la cartera y cuánto el S&P 500 en la última semana, mes, 3 meses, 6 meses y año
function periodos(r, b, o, X) {
  const n = r.length, P = [["Última semana", 5], ["Último mes", 21], ["3 meses", 63], ["6 meses", 126], ["1 año", 252]].filter(([, k]) => k <= n);
  if (n < 5) return `<div class="empty">Aparece con al menos una semana de historia.</div>`;
  if (n > 5 && !P.some(([, k]) => k === n) && n < 252) P.push(["Todo", n]);
  const acum = (a, k) => a.slice(n - k).reduce((p, x) => p * (1 + x), 1) - 1;
  const F = P.map(([l, k]) => ({ l, c: acum(r, k), s: acum(b, k) })), mx = Math.max(1e-6, ...F.flatMap((f) => [Math.abs(f.c), Math.abs(f.s)]));
  const barra = (v, cl) => `<div class="an-pp-t"><i class="${cl}" style="${v >= 0 ? "left:50%" : "right:50%"};width:${((Math.abs(v) / mx) * 50).toFixed(1)}%"></i></div>`;
  const gana = F.filter((f) => f.c > f.s).length;
  return `<div class="an-pp">${F.map((f) => `<div class="an-pp-f"><div class="an-pp-h"><span>${f.l}</span><span class="an-pp-d ${f.c >= f.s ? "pos" : "neg"}">${f.c >= f.s ? "le gana" : "pierde"} por ${X.pc(Math.abs(f.c - f.s), 1).replace(/^[+−-]/, "").replace("%", " pts")}</span></div>
      <div class="an-pp-r"><small>${X.esc(o.label)}</small>${barra(f.c, "car")}<b class="${X.cls(f.c)}">${X.pc(f.c, 1)}</b></div>
      <div class="an-pp-r"><small>S&amp;P 500</small>${barra(f.s, "spy")}<b>${X.pc(f.s, 1)}</b></div></div>`).join("")}</div>
    <p class="note">La cartera le ganó al S&amp;P 500 en ${gana} de ${F.length} períodos.</p>`;
}
function histo(r, b, X, W) {
  const lim = Math.max(0.01, percentil(r.concat(b).map(Math.abs).sort((x, y) => x - y), 0.98)), nb = W < 420 ? 13 : 17, H = 190, m = { l: 8, r: 8, t: 10, b: 26 };
  const cnt = (a) => { const c = new Array(nb).fill(0); a.forEach((x) => { const i = Math.max(0, Math.min(nb - 1, Math.floor(((x + lim) / (2 * lim)) * nb))); c[i]++; }); return c.map((v) => v / a.length); };
  const cr = cnt(r), cb = cnt(b), mx = Math.max(...cr, ...cb), bw = (W - m.l - m.r) / nb, y = (v) => H - m.b - (v / mx) * (H - m.t - m.b);
  let g = "";
  cr.forEach((v, i) => { const c = (i + 0.5) / nb * 2 * lim - lim; g += `<rect x="${(m.l + i * bw + 2).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${(H - m.b - y(v)).toFixed(1)}" rx="3" fill="${c >= 0 ? "var(--pos)" : "var(--neg)"}" fill-opacity=".75"/>`; });
  g += `<polyline points="${cb.map((v, i) => `${(m.l + (i + 0.5) * bw).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--spy)" stroke-width="2" stroke-dasharray="5 4"/>`;
  g += `<line x1="${W / 2}" x2="${W / 2}" y1="${m.t}" y2="${H - m.b}" stroke="var(--line-2)" stroke-dasharray="3 4"/>`;
  [-lim, -lim / 2, 0, lim / 2, lim].forEach((t, i) => { g += `<text x="${m.l + (i / 4) * (W - m.l - m.r)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${X.pc(t, 1)}</text>`; });
  return `<svg class="an-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribución de los retornos diarios">${g}</svg>`;
}

function dispersion(sim, X, W) {
  const spy = X.S.SPY, F = sim.fechas, Sp = new Map(spy);
  const pts = sim.G.map((g, i) => {
    const s = F.map((f) => precioAl(X.S[g.t], f)), rr = []; for (let k = 1; k < s.length; k++) rr.push(s[k] / s[k - 1] - 1);
    return { t: g.t, w: sim.w[i], vol: sd(rr) * Math.sqrt(TD), ret: s[s.length - 1] / s[0] - 1 };
  });
  const rS = []; for (let k = 1; k < F.length; k++) rS.push(Sp.get(F[k]) / Sp.get(F[k - 1]) - 1);
  pts.push({ t: "S&P 500", w: 0, vol: sd(rS) * Math.sqrt(TD), ret: Sp.get(F[F.length - 1]) / Sp.get(F[0]) - 1, spy: true });
  const H = Math.round(Math.min(320, Math.max(220, W * 0.62))), m = { l: 46, r: 16, t: 14, b: 34 };
  const vx = Math.max(...pts.map((p) => p.vol)) * 1.12, rlo = Math.min(0, ...pts.map((p) => p.ret)), rhi = Math.max(0.05, ...pts.map((p) => p.ret)), pad = (rhi - rlo) * 0.12;
  const x = (v) => m.l + (v / vx) * (W - m.l - m.r), y = (v) => m.t + ((rhi + pad - v) / (rhi - rlo + 2 * pad)) * (H - m.t - m.b);
  let g = `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-2)" stroke-dasharray="3 4"/>`;
  for (let i = 0; i <= 3; i++) { const v = (vx / 4) * i; g += `<text x="${x(v)}" y="${H - 12}" text-anchor="${i === 0 ? "start" : "middle"}">${X.pcu(v, 0)}</text>`; }
  [rlo, 0, rhi].forEach((v) => { g += `<text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${X.pc(v, 0)}</text>`; });
  g += `<text x="${W - m.r}" y="${H - 12}" text-anchor="end" class="an-ax">volatilidad →</text>`;
  pts.sort((a, b) => b.w - a.w).forEach((p) => {
    const rad = p.spy ? 7 : 7 + Math.sqrt(p.w) * 22, cx = x(p.vol), cy = y(p.ret);
    g += p.spy ? `<rect x="${cx - 7}" y="${cy - 7}" width="14" height="14" rx="3" fill="var(--spy)"/>` : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${p.ret >= 0 ? "var(--pos)" : "var(--neg)"}" fill-opacity=".28" stroke="${p.ret >= 0 ? "var(--pos)" : "var(--neg)"}" stroke-width="1.5"/>`;
    g += `<text x="${(cx + (p.spy ? 11 : rad + 4)).toFixed(1)}" y="${(cy + 4).toFixed(1)}" class="an-lbl">${X.esc(p.t)}</text>`;
  });
  return `<svg class="an-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Riesgo y retorno de cada activo en el último año">${g}</svg>`;
}

function aportes(A, X) {
  const E = A.E.filter((x) => x.c.r != null && x.c.A > 0);
  if (!E.length) return `<div class="empty">Aparece cuando haya posiciones.</div>`;
  const tot = E.reduce((s, x) => s + x.c.A, 0), por = new Map();
  E.forEach((x) => por.set(x.e.t, (por.get(x.e.t) || 0) + (x.c.A * x.c.r) / tot));
  const L = [...por].sort((a, b) => b[1] - a[1]), mx = Math.max(...L.map((x) => Math.abs(x[1])), 1e-6), ver = L.length > 10 ? L.slice(0, 5).concat(L.slice(-5)) : L;
  return `<div class="an-ap">${ver.map(([t, v]) => `<div class="an-ap-f"><button type="button" class="tkl" data-fund="${X.esc(t)}">${X.esc(t)}</button><div class="an-ap-t"><i class="${v >= 0 ? "pos" : "neg"}" style="${v >= 0 ? "left:50%" : `right:50%`};width:${((Math.abs(v) / mx) * 50).toFixed(1)}%"></i></div><b class="${X.cls(v)}">${X.pc(v, 1).replace("%", " pts")}</b></div>`).join("")}</div>
    <p class="note">Cuántos puntos del rendimiento total aportó cada activo${L.length > 10 ? " (los 5 que más sumaron y los 5 que más restaron)" : ""}. ${A.pond ? "Cada compra pesa según la plata que pusiste." : "Cada compra pesa igual, como en el rendimiento de la cartera."}</p>`;
}

// ---------- fichas de cada métrica (se abren tocando el recuadro) ----------
// q: qué mide · c: cómo se calcula · u: [bueno, normal, menorEsMejor] · g: gráfico relacionado · m: 1 si más alto es mejor, -1 si más bajo
const INFO = {
  "Rendimiento": { q: "Cuánto ganó o perdió la cartera en el período, comparado con haber puesto la misma plata en el S&P 500.", c: "Se encadenan los rendimientos de cada rueda: (1 + r₁) × (1 + r₂) × … − 1. Si hay más de 3 meses de historia se pasa a tasa anual.", g: "ev", m: 1 },
  "Total": { q: "Lo que ganó o perdió la cartera desde el comienzo del período, sin pasarlo a tasa anual.", c: "Producto de (1 + rendimiento de cada rueda) − 1.", g: "ev", m: 1 },
  "Anualizado": { q: "El rendimiento llevado a un año (CAGR): cuánto habría ganado por año a ese ritmo, si se mantuviera parejo.", c: "(1 + rendimiento total) ^ (252 / ruedas) − 1. Se muestra con al menos 3 meses de historia porque con menos exagera.", g: "ev", m: 1 },
  "Mejor día": { q: "La rueda en que más subió la cartera.", c: "El mayor rendimiento diario del período.", m: 1 },
  "Peor día": { q: "La rueda en que más cayó la cartera.", c: "El menor rendimiento diario del período.", m: 1 },
  "Días en suba": { q: "En qué porcentaje de las ruedas la cartera terminó arriba. Más de la mitad es normal en un mercado que sube.", c: "Ruedas con rendimiento positivo ÷ total de ruedas.", m: 1 },
  "Ganancia / dolor": { q: "Cuánta ganancia neta hubo por cada peso de bajas sufridas. Si es negativa, las bajas pesaron más que las subas.", c: "Suma de todos los rendimientos diarios ÷ suma de las bajas (en positivo).", u: [0.15, 0.05], m: 1 },
  "Volatilidad": { q: "Cuánto se mueve la cartera para arriba y para abajo en un año típico. Más volatilidad = más sustos, aunque también puede traer más ganancia.", c: "Desvío estándar de los rendimientos diarios × √252.", g: "rv", m: -1 },
  "Peor caída": { q: "La mayor baja desde un pico hasta el piso siguiente (drawdown máximo). Te dice cuánto llegaste a perder en el peor momento.", c: "Para cada día: valor ÷ máximo anterior − 1. Se toma el peor.", g: "dd", m: 1 },
  "Caída actual": { q: "Cuánto está la cartera hoy por debajo de su mejor momento. Cero significa que está en máximos.", c: "Valor de hoy ÷ máximo histórico − 1.", g: "dd", m: 1 },
  "Ulcer index": { q: "Mide cuán hondas y cuán largas fueron las caídas. Dos carteras pueden tener la misma peor caída, pero la que tarda más en recuperarse tiene más Ulcer.", c: "Raíz del promedio de las caídas al cuadrado.", u: [0.05, 0.1, true], g: "dd", m: -1 },
  "Un día malo (VaR 95)": { q: "En 19 de cada 20 ruedas la cartera no cayó más que esto. Es una idea de cuánto podés perder en un día malo \"normal\".", c: "Percentil 5 de los rendimientos diarios.", m: -1 },
  "Días muy malos (CVaR)": { q: "El promedio del peor 5 % de las ruedas: cuánto se pierde cuando el día es realmente malo.", c: "Promedio de los rendimientos diarios por debajo del percentil 5.", m: -1 },
  "Sharpe": { q: "Cuánto rendimiento extra da la cartera por cada unidad de riesgo que tomás. Arriba de 1 es bueno; negativo quiere decir que rindió menos que un plazo fijo en dólares.", c: "(Rendimiento promedio − tasa libre de riesgo del 4 % anual) ÷ volatilidad, anualizado.", u: [1, 0.5], m: 1 },
  "Sortino": { q: "Como el Sharpe, pero solo cuenta como riesgo los movimientos para abajo (las subas fuertes no se castigan).", c: "(Rendimiento promedio − tasa libre de riesgo) ÷ desvío de las bajas, anualizado.", u: [1.5, 0.75], m: 1 },
  "Calmar": { q: "Rendimiento anual dividido la peor caída. Responde: ¿valió la pena el peor momento?", c: "Rendimiento anualizado ÷ |caída máxima|.", u: [1, 0.5], g: "dd", m: 1 },
  "Omega": { q: "Compara todo lo que se ganó por encima de un plazo fijo con todo lo que se perdió por debajo. Mayor a 1 = ganaron las subas.", c: "Suma de (r − tasa libre) cuando es positiva ÷ suma de (tasa libre − r) cuando es positiva.", u: [1.5, 1.1], m: 1 },
  "Tail ratio": { q: "Compara el tamaño de los mejores días con el de los peores. Mayor a 1 = los días buenos son más grandes que los malos.", c: "Percentil 95 de los rendimientos ÷ |percentil 5|.", u: [1.1, 0.9], m: 1 },
  "Factor de recuperación": { q: "Cuántas veces la ganancia total cubre la peor caída. Si es negativo, todavía no se recuperó lo perdido.", c: "Rendimiento total ÷ |caída máxima|.", u: [2, 1], g: "dd", m: 1 },
  "Beta": { q: "Cuánto se mueve la cartera cuando se mueve el S&P 500. Beta 1,2: si el S&P sube 10 %, la cartera tiende a subir 12 % (y lo mismo al bajar).", c: "Covarianza(cartera, S&P) ÷ varianza(S&P), con rendimientos diarios.", g: "ev" },
  "Alfa anual": { q: "El rendimiento que la cartera logró por encima (o por debajo) de lo esperable para su beta. Es el \"plus\" de haber elegido esas acciones.", c: "(Promedio cartera − tasa libre − beta × (promedio S&P − tasa libre)) × 252.", g: "ev", m: 1 },
  "Correlación": { q: "Qué tan parecido se mueve la cartera al S&P: 1 = igual, 0 = sin relación. Una correlación baja diversifica.", c: "Correlación de Pearson entre los rendimientos diarios.", g: "ev" },
  "Information ratio": { q: "Cuánto le sacás de diferencia al S&P por cada unidad de \"desvío\" respecto de él. Mide si la diferencia es constante o de casualidad.", c: "Promedio anual de (cartera − S&P) ÷ tracking error anual.", u: [0.5, 0], g: "ev", m: 1 },
  "Captura alcista": { q: "Los días en que el S&P sube, qué parte de esa suba acompaña la cartera. 120 % = sube más que el índice.", c: "Promedio de la cartera en días de suba del S&P ÷ promedio del S&P esos días.", u: [1, 0.8], m: 1 },
  "Captura bajista": { q: "Los días en que el S&P baja, qué parte de esa baja sufre la cartera. Menos de 100 % = cae menos que el índice.", c: "Promedio de la cartera en días de baja del S&P ÷ promedio del S&P esos días.", u: [0.9, 1.1, true], m: -1 },
  "Abiertas / cerradas": { q: "Cuántas posiciones tenés hoy y cuántas ya vendiste por completo." },
  "En ganancia": { q: "Qué porcentaje de las posiciones está en ganancia (en dólares) respecto de su precio de compra.", u: [0.6, 0.45] },
  "Le ganan al S&P": { q: "Qué porcentaje de las posiciones rindió más que el S&P 500 desde su fecha de compra.", u: [0.6, 0.45] },
  "Profit factor": { q: "Ganancias de las posiciones en verde divididas las pérdidas de las que están en rojo. Mayor a 1 = gana más de lo que pierde.", c: "Suma de ganancias ÷ suma de pérdidas, por posición.", u: [2, 1] },
  "Posiciones efectivas": { q: "Cuántas posiciones \"de verdad\" tenés según los pesos. Si una ocupa casi todo, aunque tengas 10 equivale a pocas.", c: "1 ÷ suma de los pesos al cuadrado (índice de Herfindahl invertido)." },
  "Mayor peso": { q: "Qué parte de la cartera ocupa la posición más grande. Más de 35 % es mucha concentración en una sola acción.", u: [0.2, 0.35, true] },
};
INFO["Volatilidad anual"] = INFO.Volatilidad; INFO["Caída máxima"] = INFO["Peor caída"];
const info = (l) => INFO[l] || (/^Rendimiento/.test(l) ? INFO.Rendimiento : {});
const ESC = { b: "Bueno", n: "Normal", f: "Flojo" };

function tile(t, X, i) {
  // t: {l, v, f, b, nv, h, falta}
  const ab = ` type="button" data-ti="${i}" aria-haspopup="dialog"`;
  if (!fin(t.v)) return `<button class="an-t vacio"${ab} aria-label="${X.esc(t.l)}: sin datos. Ver qué es"><small>${t.l}</small><b>—</b><i>${t.falta || "sin datos suficientes"}</i></button>`;
  const vb = fin(t.b) ? `<i>S&amp;P ${t.f(t.b)}</i>` : t.h ? `<i>${t.h}</i>` : "";
  return `<button class="an-t"${ab} aria-label="${X.esc(t.l)}: ${X.esc(t.f(t.v))}. Ver detalle"><div class="an-t-h"><small>${t.l}</small>${chip(t.nv)}</div><b class="${t.c || ""}">${t.f(t.v)}</b>${vb}</button>`;
}

function dlg() {
  let d = document.getElementById("anDlg");
  if (!d) {
    d = document.createElement("dialog"); d.id = "anDlg"; d.className = "an-dlg"; d.setAttribute("aria-labelledby", "anDlgT");
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    document.body.appendChild(d);
  }
  return d;
}

// lectura en palabras de la métrica frente al S&P
function lectura(t, I, X) {
  const p = [];
  if (fin(t.b) && I.m) {
    const mejor = I.m > 0 ? t.v > t.b : t.v < t.b, igual = Math.abs(t.v - t.b) < 1e-9;
    p.push(igual ? "Está igual que el S&P 500." : `Está <b class="${mejor ? "pos" : "neg"}">${mejor ? "mejor" : "peor"}</b> que el S&P 500 (${X.esc(t.f(t.v))} contra ${X.esc(t.f(t.b))}).`);
  }
  if (t.h) p.push(X.esc(t.h.charAt(0).toUpperCase() + t.h.slice(1)) + ".");
  if (t.nv) p.push(`Según la escala de abajo, el valor es <b>${ESC[t.nv].toLowerCase()}</b>.`);
  return p.join(" ");
}

function abrirDetalle(t, ctx, X) {
  const I = info(t.l), d = dlg(), ok = fin(t.v);
  const bar = (v, mx, cl) => `<div class="an-pp-t"><i class="${cl}" style="${v >= 0 ? "left:50%" : "right:50%"};width:${((Math.abs(v) / mx) * 50).toFixed(1)}%"></i></div>`;
  const comp = ok && fin(t.b) ? (() => { const mx = Math.max(1e-9, Math.abs(t.v), Math.abs(t.b)); return `<div class="an-pp"><div class="an-pp-f">
      <div class="an-pp-r"><small>${X.esc(ctx.label)}</small>${bar(t.v, mx, "car")}<b class="${t.c || ""}">${X.esc(t.f(t.v))}</b></div>
      <div class="an-pp-r"><small>S&amp;P 500</small>${bar(t.b, mx, "spy")}<b>${X.esc(t.f(t.b))}</b></div></div></div>`; })() : "";
  let escala = "";
  if (I.u) {
    const [bu, no, menos] = I.u, f = t.f && ok ? t.f : (x) => String(x);
    const rng = menos ? [["b", `hasta ${f(bu)}`], ["n", `de ${f(bu)} a ${f(no)}`], ["f", `más de ${f(no)}`]] : [["b", `${f(bu)} o más`], ["n", `de ${f(no)} a ${f(bu)}`], ["f", `menos de ${f(no)}`]];
    escala = `<h3>Escala</h3><ul class="an-esc">${rng.map(([k, txt]) => `<li class="${t.nv === k ? "on" : ""}">${chip(k)}<span>${X.esc(txt)}</span>${t.nv === k ? "<em>tu cartera</em>" : ""}</li>`).join("")}</ul>`;
  }
  const gt = { ev: "Cartera vs S&P 500", dd: "Caída desde el máximo", rv: "Volatilidad móvil (20 ruedas)" }[I.g];
  const graf = ok && gt && ctx.serie(I.g) ? `<h3>${gt}</h3><div class="chart small" data-an-d tabindex="0" aria-label="${gt}"><svg role="img"></svg><div class="tip" hidden></div></div>` : "";
  d.innerHTML = `<div class="dlg-in"><div class="dlg-h"><h2 id="anDlgT">${X.esc(t.l)}</h2><button class="x" type="button" data-cerrar-dlg aria-label="Cerrar">×</button></div>
    <div class="an-d-v">${ok ? `<b class="${t.c || ""}">${X.esc(t.f(t.v))}</b>${chip(t.nv)}` : `<b>—</b><span class="sub">Se calcula ${X.esc(t.falta || "cuando haya datos suficientes")}.</span>`}</div>
    ${comp}
    ${ok ? `<p class="an-d-l">${lectura(t, I, X)}</p>` : ""}
    ${I.q ? `<h3>Qué mide</h3><p>${X.esc(I.q)}</p>` : ""}
    ${escala}${graf}
    ${I.c ? `<details class="an-d-c"><summary>Cómo se calcula</summary><p>${X.esc(I.c)}</p></details>` : ""}
    <p class="note">${X.esc(ctx.base)}</p></div>`;
  d.showModal();
  const box = d.querySelector("[data-an-d]");
  if (box) { const cfg = ctx.serie(I.g); requestAnimationFrame(() => { X.lineChart(box, cfg); X.ro.observe(box); }); }
}

export function renderAnalisis(el, A, o, X) {
  if (!el) return;
  if (!A.ok) { el.innerHTML = ""; return; }
  const real = baseReal(A), sim = baseSim(X), nReal = real.r.length;
  const puedeReal = nReal >= 20;
  let base = LS.get("cc.anaBase." + (o.money ? "mia" : "coco")) || (nReal >= 63 || !sim ? "real" : "sim");
  if (base === "sim" && !sim) base = "real";
  if (base === "real" && !puedeReal && sim) base = "sim";
  const B = base === "sim" ? sim : real, M = calcular(B.r, B.b);
  const { pc, pcu, dec, cls, esc } = X;
  const d2 = (x) => dec(x, 2), pc0 = (x) => pcu(x, 0);
  const falta20 = `con 20 ruedas (faltan ${Math.max(0, 20 - B.r.length)})`, falta63 = `con 63 ruedas (faltan ${Math.max(0, 63 - B.r.length)})`;
  const mejor = (a, b, menos) => (fin(a) && fin(b) ? ((menos ? a < b : a > b) ? "b" : Math.abs(a - b) < 1e-9 ? "n" : "f") : null);
  const anual = fin(M.cagr) ? M.cagr : null;
  const H = [
    { l: base === "sim" ? "Rendimiento del año" : anual != null ? "Rendimiento anual" : "Rendimiento total", v: anual ?? M.total, b: anual != null ? M.cagrB : M.totalB, f: pc, c: cls(anual ?? M.total), nv: mejor(anual ?? M.total, anual != null ? M.cagrB : M.totalB) },
    { l: "Volatilidad", v: M.vol, b: M.volB, f: pcu, nv: mejor(M.vol, M.volB, true), falta: falta20 },
    { l: "Sharpe", v: M.sharpe, b: M.sharpeB, f: d2, nv: nivel(M.sharpe, 1, 0.5), falta: falta20 },
    { l: "Peor caída", v: M.mdd, b: M.mddB, f: pcu, c: M.mdd < 0 ? "neg" : "", nv: mejor(M.mdd, M.mddB) },
  ];
  const GR = [
    ["Rendimiento", [
      { l: "Total", v: M.total, b: M.totalB, f: pc, c: cls(M.total) },
      { l: "Anualizado", v: M.cagr, b: M.cagrB, f: pc, c: cls(M.cagr), falta: falta63 },
      { l: "Mejor día", v: M.best, b: M.bestB, f: pc, c: "pos" },
      { l: "Peor día", v: M.worst, b: M.worstB, f: pc, c: "neg" },
      { l: "Días en suba", v: M.pctUp, b: M.pctUpB, f: pc0, nv: mejor(M.pctUp, M.pctUpB) },
      { l: "Ganancia / dolor", v: M.gain, b: M.gainB, f: d2, nv: nivel(M.gain, 0.15, 0.05), tt: "Suma de todos los días dividida por la suma de los días en baja." },
    ]],
    ["Riesgo", [
      { l: "Volatilidad anual", v: M.vol, b: M.volB, f: pcu, nv: mejor(M.vol, M.volB, true), falta: falta20 },
      { l: "Caída máxima", v: M.mdd, b: M.mddB, f: pcu, c: M.mdd < 0 ? "neg" : "" },
      { l: "Caída actual", v: M.curdd, b: M.curddB, f: pcu, c: M.curdd < 0 ? "neg" : "" },
      { l: "Ulcer index", v: M.ulcer, b: M.ulcerB, f: (x) => pcu(x, 1), nv: nivel(M.ulcer, 0.05, 0.1, true), tt: "Mide cuán hondas y largas fueron las caídas." },
      { l: "Un día malo (VaR 95)", v: M.var95, b: M.var95B, f: (x) => "−" + pcu(x), c: "neg", falta: falta20, tt: "En 19 de cada 20 ruedas no se cayó más que esto." },
      { l: "Días muy malos (CVaR)", v: M.cvar95, b: M.cvar95B, f: (x) => "−" + pcu(x), c: "neg", falta: falta20, tt: "Promedio del peor 5 % de las ruedas." },
    ]],
    ["Eficiencia", [
      { l: "Sharpe", v: M.sharpe, b: M.sharpeB, f: d2, nv: nivel(M.sharpe, 1, 0.5), falta: falta20 },
      { l: "Sortino", v: M.sortino, b: M.sortinoB, f: d2, nv: nivel(M.sortino, 1.5, 0.75), falta: falta20 },
      { l: "Calmar", v: M.calmar, b: M.calmarB, f: d2, nv: nivel(M.calmar, 1, 0.5), falta: falta20 },
      { l: "Omega", v: M.omega, b: M.omegaB, f: d2, nv: nivel(M.omega, 1.5, 1.1), falta: falta20, tt: "Ganancias sobre la tasa libre de riesgo divididas por las pérdidas debajo de ella." },
      { l: "Tail ratio", v: M.tail, b: M.tailB, f: d2, nv: nivel(M.tail, 1.1, 0.9), falta: falta20, tt: "Tamaño de los mejores días (5 %) frente a los peores." },
      { l: "Factor de recuperación", v: M.recup, b: M.recupB, f: d2, nv: nivel(M.recup, 2, 1), falta: "sin caídas todavía" },
    ]],
    ["Frente al S&P 500", [
      { l: "Beta", v: M.beta, f: d2, h: M.beta > 1.1 ? "más movida que el S&P" : M.beta < 0.9 ? "más tranquila que el S&P" : "parecida al S&P", falta: falta20 },
      { l: "Alfa anual", v: M.alpha, f: pc, c: cls(M.alpha), nv: fin(M.alpha) ? (M.alpha > 0.02 ? "b" : M.alpha > -0.02 ? "n" : "f") : null, h: "ajustado por beta", falta: falta20 },
      { l: "Correlación", v: M.corr, f: d2, h: M.corr > 0.8 ? "se mueve como el S&P" : M.corr > 0.5 ? "bastante parecida" : "bastante distinta", falta: falta20 },
      { l: "Information ratio", v: M.ir, f: d2, nv: nivel(M.ir, 0.5, 0), h: "extra por unidad de diferencia", falta: falta20 },
      { l: "Captura alcista", v: M.upcap, f: pc0, nv: nivel(M.upcap, 1, 0.8), h: "de las subas del S&P", falta: falta20 },
      { l: "Captura bajista", v: M.dncap, f: pc0, nv: nivel(M.dncap, 0.9, 1.1, true), h: "de las bajas del S&P", falta: falta20 },
    ]],
  ];
  const Mp = A.m || {};
  GR.push(["Posiciones", [
    { l: "Abiertas / cerradas", v: Mp.nab, f: () => `${Mp.nab} / ${Mp.nce}` },
    { l: "En ganancia", v: Mp.hit, f: pc0, nv: nivel(Mp.hit, 0.6, 0.45) },
    { l: "Le ganan al S&P", v: Mp.beat, f: pc0, nv: nivel(Mp.beat, 0.6, 0.45) },
    { l: "Profit factor", v: Mp.pf, f: d2, nv: nivel(Mp.pf, 2, 1), falta: "sin posiciones en pérdida" },
    { l: "Posiciones efectivas", v: Mp.effN, f: (x) => dec(x, 1), h: "diversificación real" },
    { l: "Mayor peso", v: Mp.maxW, f: pcu, nv: nivel(Mp.maxW, 0.2, 0.35, true) },
  ]]);
  const T = [], reg = (t) => T.push(t) - 1;
  const fBase = base === "sim" ? `pesos de hoy · último año · ${B.r.length} ruedas` : `desde la primera compra · ${B.r.length} ruedas`;
  el.innerHTML = `<section class="card an-hero">
      <div class="card-h"><h2>Panorama</h2><div class="seg-p" role="group" aria-label="Base de cálculo">
        <button type="button" data-ab="real" aria-pressed="${base === "real"}"${puedeReal ? "" : ` disabled title="Se activa con 20 ruedas de historia (faltan ${20 - nReal})"`}>Historia real</button>
        <button type="button" data-ab="sim" aria-pressed="${base === "sim"}"${sim ? "" : " disabled"}>Pesos de hoy · 1 año</button></div></div>
      <p class="sub an-base">${esc(fBase)}${base === "sim" && !puedeReal ? ` · la historia real se activa con 20 ruedas (faltan ${20 - nReal})` : ""}</p>
      <div class="an-top">${H.map((t) => tile(t, X, reg(t))).join("")}</div>
    </section>
    <div class="an-charts">
      <section class="card"><div class="card-h"><h2>Cartera vs S&amp;P 500</h2><span class="sub">${base === "sim" ? "último año" : "desde la primera compra"}</span></div>
        <div class="legend"><span><i style="background:var(--accent)"></i>${esc(o.label)} <b class="${cls(M.total)}">${pc(M.total)}</b></span><span><i style="background:var(--spy)"></i>S&amp;P 500 <b>${pc(M.totalB)}</b></span></div>
        <div class="chart" data-an="ev" tabindex="0" aria-label="Rendimiento acumulado contra el S&P 500"><svg role="img"></svg><div class="tip" hidden></div></div></section>
      <section class="card"><div class="card-h"><h2>Caída desde el máximo</h2><span class="sub">peor ${pcu(M.mdd)}${M.largo ? ` · ${M.largo} ruedas la más larga` : ""}</span></div>
        <div class="chart" data-an="dd" tabindex="0" aria-label="Caída desde el máximo"><svg role="img"></svg><div class="tip" hidden></div></div></section>
      <section class="card"><div class="card-h"><h2>Cartera vs S&amp;P por período</h2><span class="sub">${base === "sim" ? "pesos de hoy" : "historia real"}</span></div>${periodos(B.r, B.b, o, X)}</section>
      <section class="card"><div class="card-h"><h2>Volatilidad móvil</h2><span class="sub">20 ruedas, anualizada</span></div>
        ${M.rv && M.rv.length > 1 ? `<div class="legend"><span><i style="background:var(--accent)"></i>${esc(o.label)} <b>${pcu(M.rv[M.rv.length - 1])}</b></span><span><i style="background:var(--spy)"></i>S&amp;P 500 <b>${pcu(M.rvB[M.rvB.length - 1])}</b></span></div><div class="chart small" data-an="rv" tabindex="0" aria-label="Volatilidad móvil"><svg role="img"></svg><div class="tip" hidden></div></div>` : `<div class="empty">Aparece con 21 ruedas de historia.</div>`}</section>
      <section class="card"><div class="card-h"><h2>Aporte al rendimiento</h2><span class="sub">por activo</span></div>${aportes(A, X)}</section>
      <section class="card"><div class="card-h"><h2>Riesgo y retorno por activo</h2><span class="sub">último año · tamaño = peso</span></div>${sim ? `<div class="an-sv" data-sv="disp"></div>` : `<div class="empty">Aparece cuando haya posiciones abiertas con precios del último año.</div>`}
        <p class="note">Arriba a la izquierda es lo ideal: mucho retorno con poco movimiento. El cuadrado gris es el S&amp;P 500.</p></section>
    </div>
    ${GR.map(([t, L]) => `<section class="card an-g"><div class="card-h"><h2>${esc(t)}</h2></div><div class="an-grid">${L.map((x) => tile(x, X, reg(x))).join("")}</div></section>`).join("")}`;
  el.querySelectorAll("[data-ab]").forEach((b) => (b.onclick = () => { if (b.disabled) return; LS.set("cc.anaBase." + (o.money ? "mia" : "coco"), b.dataset.ab); renderAnalisis(el, A, o, X); }));
  // los dibujos SVG se arman al ancho real de la caja (así el texto se lee igual en el celular y en la compu)
  const pintar = (box) => { const W = Math.round(box.clientWidth); if (!W || box._w === W) return; box._w = W; box.innerHTML = box.dataset.sv === "histo" ? histo(B.r, B.b, X, W) : dispersion(sim, X, W); };
  el.querySelectorAll("[data-sv]").forEach((box) => { pintar(box); roSvg.observe(box); box._pintar = pintar; });
  const F = B.fechas;
  const CFG = {
    ev: () => ({ dates: F, fmt: (v, d) => pc(v, d), series: [{ name: "S&P 500", v: M.B.map((v) => v - 1), color: "var(--spy)", w: 1.75 }, { name: o.label, v: M.P.map((v) => v - 1), color: "var(--accent)", w: 2.5, area: true }] }),
    dd: () => ({ dates: F, fmt: (v, d) => pcu(v, d), neg: true, series: [{ name: "S&P 500", v: M.ddB, color: "var(--spy)", w: 1.25 }, { name: o.label, v: M.dd, color: "var(--neg)", w: 1.75, area: true }] }),
    rv: () => (M.rv && M.rv.length > 1 ? { dates: F.slice(F.length - M.rv.length), fmt: (v, d) => pcu(v, d), series: [{ name: "S&P 500", v: M.rvB, color: "var(--spy)", w: 1.5 }, { name: o.label, v: M.rv, color: "var(--accent)", w: 2.25 }] } : null),
  };
  const ch = (k) => { const box = el.querySelector(`[data-an="${k}"]`), cfg = CFG[k](); if (!box || !cfg) return; X.lineChart(box, cfg); X.ro.observe(box); };
  ["ev", "dd", "rv"].forEach(ch);
  const ctx = { label: o.label, base: fBase, serie: (k) => (CFG[k] ? CFG[k]() : null) };
  el.querySelectorAll("[data-ti]").forEach((b) => (b.onclick = () => abrirDetalle(T[+b.dataset.ti], ctx, X)));
}
