// Indicadores técnicos. Cada función recibe arreglos de números (mismo largo) y devuelve
// arreglos del mismo largo, con null mientras no hay datos suficientes.
// Fórmulas estándar (las mismas que usa TradingView): medias de Wilder en RSI, ATR y ADX.

const N = (n) => new Array(n).fill(null);

export function sma(x, p) {
  const out = N(x.length); let s = 0, c = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] == null) continue;
    s += x[i]; c++;
    if (i >= p && x[i - p] != null) { s -= x[i - p]; c--; }
    if (i >= p - 1 && c === p) out[i] = s / p;
  }
  return out;
}

export function ema(x, p) {
  const out = N(x.length), k = 2 / (p + 1); let prev = null, s = 0, c = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]; if (v == null) continue;
    if (prev == null) { s += v; c++; if (c === p) { prev = s / p; out[i] = prev; } continue; }
    prev = v * k + prev * (1 - k); out[i] = prev;
  }
  return out;
}

function rma(x, p) { // media de Wilder
  const out = N(x.length); let prev = null, s = 0, c = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]; if (v == null) continue;
    if (prev == null) { s += v; c++; if (c === p) { prev = s / p; out[i] = prev; } continue; }
    prev = (prev * (p - 1) + v) / p; out[i] = prev;
  }
  return out;
}

function stdev(x, p, mean) {
  const out = N(x.length);
  for (let i = p - 1; i < x.length; i++) {
    if (mean[i] == null) continue;
    let s = 0; for (let j = i - p + 1; j <= i; j++) s += (x[j] - mean[i]) ** 2;
    out[i] = Math.sqrt(s / p);
  }
  return out;
}

export function bollinger(c, p = 20, k = 2) {
  const mid = sma(c, p), sd = stdev(c, p, mid);
  return { mid, up: mid.map((m, i) => (m == null ? null : m + k * sd[i])), lo: mid.map((m, i) => (m == null ? null : m - k * sd[i])) };
}

export function rsi(c, p = 14) {
  const up = N(c.length), dn = N(c.length);
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; up[i] = Math.max(d, 0); dn[i] = Math.max(-d, 0); }
  const au = rma(up, p), ad = rma(dn, p);
  return au.map((u, i) => (u == null || ad[i] == null ? null : ad[i] === 0 ? 100 : 100 - 100 / (1 + u / ad[i])));
}

export function macd(c, f = 12, s = 26, g = 9) {
  const ef = ema(c, f), es = ema(c, s);
  const m = ef.map((v, i) => (v == null || es[i] == null ? null : v - es[i]));
  const sig = ema(m, g);
  return { macd: m, signal: sig, hist: m.map((v, i) => (v == null || sig[i] == null ? null : v - sig[i])) };
}

const hiLo = (h, l, i, p) => { let H = -Infinity, L = Infinity; for (let j = i - p + 1; j <= i; j++) { if (h[j] > H) H = h[j]; if (l[j] < L) L = l[j]; } return [H, L]; };

export function stoch(h, l, c, kp = 14, ks = 3, dp = 3) {
  const raw = N(c.length);
  for (let i = kp - 1; i < c.length; i++) { const [H, L] = hiLo(h, l, i, kp); raw[i] = H === L ? 50 : ((c[i] - L) / (H - L)) * 100; }
  const k = sma(raw, ks); return { k, d: sma(k, dp) };
}

export function trueRange(h, l, c) {
  return h.map((v, i) => (i === 0 ? v - l[i] : Math.max(v - l[i], Math.abs(v - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
}
export function atr(h, l, c, p = 14) { return rma(trueRange(h, l, c), p); }

export function adx(h, l, c, p = 14) {
  const n = c.length, pdm = N(n), mdm = N(n);
  for (let i = 1; i < n; i++) {
    const u = h[i] - h[i - 1], d = l[i - 1] - l[i];
    pdm[i] = u > d && u > 0 ? u : 0; mdm[i] = d > u && d > 0 ? d : 0;
  }
  const tr = rma(trueRange(h, l, c).map((v, i) => (i === 0 ? null : v)), p), sp = rma(pdm, p), sm = rma(mdm, p);
  const pdi = tr.map((t, i) => (t ? (100 * sp[i]) / t : null)), mdi = tr.map((t, i) => (t ? (100 * sm[i]) / t : null));
  const dx = pdi.map((v, i) => (v == null || mdi[i] == null || v + mdi[i] === 0 ? null : (100 * Math.abs(v - mdi[i])) / (v + mdi[i])));
  return { adx: rma(dx, p), pdi, mdi };
}

export function cci(h, l, c, p = 20) {
  const tp = c.map((v, i) => (h[i] + l[i] + v) / 3), m = sma(tp, p), out = N(c.length);
  for (let i = p - 1; i < c.length; i++) { let md = 0; for (let j = i - p + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= p; out[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; }
  return out;
}

export function willr(h, l, c, p = 14) {
  const out = N(c.length);
  for (let i = p - 1; i < c.length; i++) { const [H, L] = hiLo(h, l, i, p); out[i] = H === L ? -50 : ((H - c[i]) / (H - L)) * -100; }
  return out;
}

export function obv(c, v) {
  const out = N(c.length); let s = 0;
  for (let i = 0; i < c.length; i++) { if (i > 0) s += c[i] > c[i - 1] ? v[i] : c[i] < c[i - 1] ? -v[i] : 0; out[i] = s; }
  return out;
}

export function mfi(h, l, c, v, p = 14) {
  const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), out = N(c.length);
  for (let i = p; i < c.length; i++) {
    let pos = 0, neg = 0;
    for (let j = i - p + 1; j <= i; j++) { const f = tp[j] * v[j]; if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; }
    out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

export function roc(c, p = 12) { return c.map((v, i) => (i < p || !c[i - p] ? null : (v / c[i - p] - 1) * 100)); }

export function donchian(h, l, p = 20) {
  const up = N(h.length), lo = N(h.length), mid = N(h.length);
  for (let i = p - 1; i < h.length; i++) { const [H, L] = hiLo(h, l, i, p); up[i] = H; lo[i] = L; mid[i] = (H + L) / 2; }
  return { up, lo, mid };
}

export function keltner(h, l, c, p = 20, ap = 10, k = 2) {
  const mid = ema(c, p), a = atr(h, l, c, ap);
  return { mid, up: mid.map((m, i) => (m == null || a[i] == null ? null : m + k * a[i])), lo: mid.map((m, i) => (m == null || a[i] == null ? null : m - k * a[i])) };
}

// Ichimoku: líneas de conversión y base, nube (adelantada 26 períodos) y Chikou (atrasada 26).
export function ichimoku(h, l, c, a = 9, b = 26, d = 52) {
  const mid = (p) => h.map((_, i) => (i < p - 1 ? null : (([H, L]) => (H + L) / 2)(hiLo(h, l, i, p))));
  const tenkan = mid(a), kijun = mid(b), sb = mid(d);
  const spanA = tenkan.map((t, i) => (t == null || kijun[i] == null ? null : (t + kijun[i]) / 2));
  return { tenkan, kijun, spanA, spanB: sb, shift: b, chikou: c.map((_, i) => (i + b < c.length ? c[i + b] : null)) };
}

// Parabolic SAR (0,02 / 0,02 / 0,2)
export function psar(h, l, step = 0.02, max = 0.2) {
  const n = h.length, out = N(n); if (n < 3) return out;
  let up = h[1] > h[0], af = step, ep = up ? h[1] : l[1], sar = up ? l[0] : h[0];
  for (let i = 1; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (up) {
      sar = Math.min(sar, l[i - 1], i > 1 ? l[i - 2] : l[i - 1]);
      if (l[i] < sar) { up = false; sar = ep; ep = l[i]; af = step; }
      else if (h[i] > ep) { ep = h[i]; af = Math.min(af + step, max); }
    } else {
      sar = Math.max(sar, h[i - 1], i > 1 ? h[i - 2] : h[i - 1]);
      if (h[i] > sar) { up = true; sar = ep; ep = h[i]; af = step; }
      else if (l[i] < ep) { ep = l[i]; af = Math.min(af + step, max); }
    }
    out[i] = sar;
  }
  return out;
}

// SuperTrend (10, 3)
export function supertrend(h, l, c, p = 10, m = 3) {
  const a = atr(h, l, c, p), n = c.length, line = N(n), dir = N(n);
  let fu = null, fl = null, d = 1;
  for (let i = 0; i < n; i++) {
    if (a[i] == null) continue;
    const hl2 = (h[i] + l[i]) / 2, bu = hl2 + m * a[i], bl = hl2 - m * a[i];
    fu = fu == null || bu < fu || c[i - 1] > fu ? bu : fu;
    fl = fl == null || bl > fl || c[i - 1] < fl ? bl : fl;
    if (d === 1 && c[i] < fl) d = -1; else if (d === -1 && c[i] > fu) d = 1;
    dir[i] = d; line[i] = d === 1 ? fl : fu;
  }
  return { line, dir };
}

// ---------- Pivotes (ZigZag) para Fibonacci y Elliott ----------
// Marca un nuevo pivote cuando el precio se da vuelta más que "umbral" (fracción, ej. 0,06 = 6 %).
export function zigzag(h, l, umbral) {
  const n = h.length, piv = [];
  if (n < 3) return piv;
  let dir = 0, ei = 0, ev = l[0], hi = 0, hv = h[0], li = 0, lv = l[0];
  for (let i = 1; i < n; i++) {
    if (dir === 0) {
      if (h[i] > hv) { hv = h[i]; hi = i; }
      if (l[i] < lv) { lv = l[i]; li = i; }
      if (hv / lv - 1 >= umbral) {
        if (li < hi) { piv.push({ i: li, p: lv, t: "L" }); dir = 1; ei = hi; ev = hv; }
        else { piv.push({ i: hi, p: hv, t: "H" }); dir = -1; ei = li; ev = lv; }
      }
      continue;
    }
    if (dir === 1) {
      if (h[i] >= ev) { ev = h[i]; ei = i; }
      else if (1 - l[i] / ev >= umbral) { piv.push({ i: ei, p: ev, t: "H" }); dir = -1; ev = l[i]; ei = i; }
    } else {
      if (l[i] <= ev) { ev = l[i]; ei = i; }
      else if (h[i] / ev - 1 >= umbral) { piv.push({ i: ei, p: ev, t: "L" }); dir = 1; ev = h[i]; ei = i; }
    }
  }
  if (dir !== 0) piv.push({ i: ei, p: ev, t: dir === 1 ? "H" : "L", ult: true }); // pivote en curso
  return piv;
}

// ---------- Auto Fibonacci ----------
// Toma el máximo y el mínimo más relevantes de los últimos "look" períodos y traza los retrocesos
// desde el último extremo (como el Auto Fib Retracement de TradingView).
export const FIB_NIVELES = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];
export function autoFib(h, l, look) {
  const n = h.length, d = Math.max(0, n - look);
  let hi = d, li = d;
  for (let i = d; i < n; i++) { if (h[i] > h[hi]) hi = i; if (l[i] < l[li]) li = i; }
  if (hi === li) return null;
  const alcista = li < hi, H = h[hi], L = l[li], rango = H - L;
  // nivel 0 = último extremo; 1 = el extremo anterior; >1 = extensiones más allá del último
  const precio = (r) => (alcista ? H - rango * r : L + rango * r);
  return { alcista, desde: Math.min(hi, li), hi, li, H, L, niveles: FIB_NIVELES.map((r) => ({ r, p: alcista ? (r <= 1 ? precio(r) : H + rango * (r - 1)) : (r <= 1 ? precio(r) : L - rango * (r - 1)) })) };
}

// ---------- Auto Elliott ----------
// Busca, entre los pivotes del ZigZag, la secuencia de 5 ondas más reciente que cumpla las reglas de Elliott:
// la onda 2 no pasa el inicio de la 1, la 3 no es la más corta, la 4 no se superpone con la 1 y la 5 supera a la 3.
// Si hay pivotes después de la onda 5, los rotula A-B-C (corrección).
export function autoElliott(piv) {
  const ok = (s, up) => {
    const v = s.map((x) => x.p), sg = up ? 1 : -1;
    const [p0, p1, p2, p3, p4, p5] = v.map((x) => x * sg);
    const w1 = p1 - p0, w3 = p3 - p2, w5 = p5 - p4;
    return w1 > 0 && w3 > 0 && w5 > 0 && p2 > p0 && p3 > p1 && p4 > p1 && p5 > p3 && w3 >= Math.min(w1, w5) && p4 < p3 && p2 < p1;
  };
  for (let k = piv.length - 6; k >= 0; k--) {
    const s = piv.slice(k, k + 6), up = s[0].t === "L";
    if (!ok(s, up)) continue;
    const ondas = s.map((x, j) => ({ ...x, lab: String(j) })); ondas[0].lab = "0";
    const corr = piv.slice(k + 6, k + 9).map((x, j) => ({ ...x, lab: "ABC"[j] }));
    // la corrección no debería pasar el inicio del impulso
    const corrOk = corr.filter((x) => (up ? x.p > s[0].p : x.p < s[0].p));
    return { up, ondas, corr: corrOk.length === corr.length ? corr : corr.slice(0, corrOk.length), fase: corr.length ? "corrección" : "impulso terminado" };
  }
  return null;
}

// ---------- Velas Heikin Ashi ----------
export function heikinAshi(o, h, l, c) {
  const n = c.length, ho = new Array(n), hc = new Array(n), hh = new Array(n), hl = new Array(n);
  for (let i = 0; i < n; i++) {
    hc[i] = (o[i] + h[i] + l[i] + c[i]) / 4;
    ho[i] = i === 0 ? (o[0] + c[0]) / 2 : (ho[i - 1] + hc[i - 1]) / 2;
    hh[i] = Math.max(h[i], ho[i], hc[i]); hl[i] = Math.min(l[i], ho[i], hc[i]);
  }
  return { o: ho, h: hh, l: hl, c: hc };
}

// ---------- Soportes y resistencias automáticos ----------
// Junta los giros (pivotes) que cayeron en precios parecidos: cuantas más veces rebotó el precio
// en una zona, más fuerte es. Devuelve hasta 3 soportes (debajo del precio) y 3 resistencias (arriba).
export function soportesResistencias(h, l, c, desde, umbral) {
  const piv = zigzag(h.slice(desde), l.slice(desde), umbral).map((p) => ({ ...p, i: p.i + desde }));
  const tol = Math.max(0.01, umbral * 0.35), lv = [];
  piv.forEach((p) => {
    const m = lv.find((x) => Math.abs(x.p / p.p - 1) <= tol);
    if (m) { m.p = (m.p * m.n + p.p) / (m.n + 1); m.n++; m.last = Math.max(m.last, p.i); }
    else lv.push({ p: p.p, n: 1, last: p.i });
  });
  const cur = c[c.length - 1], n = c.length, score = (x) => x.n * 2 + x.last / n;
  const sop = lv.filter((x) => x.p < cur * 0.995).sort((a, b) => score(b) - score(a)).slice(0, 3).sort((a, b) => b.p - a.p);
  const res = lv.filter((x) => x.p > cur * 1.005).sort((a, b) => score(b) - score(a)).slice(0, 3).sort((a, b) => a.p - b.p);
  return { sop, res };
}

// ---------- Resumen técnico (como el "Technical rating" de TradingView) ----------
// +1 = señal alcista, −1 = bajista, 0 = neutral. Devuelve el detalle y el puntaje de −1 a 1.
export function resumenTecnico(h, l, c) {
  const n = c.length, ult = (a) => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
  const precio = c[n - 1], medias = [], osc = [];
  for (const p of [10, 20, 50, 100, 200]) {
    for (const [nom, fn] of [["SMA", sma], ["EMA", ema]]) {
      const v = ult(fn(c, p));
      if (v != null) medias.push({ n: `${nom} ${p}`, v, s: precio > v ? 1 : precio < v ? -1 : 0 });
    }
  }
  const r = ult(rsi(c)); if (r != null) osc.push({ n: "RSI (14)", v: r, s: r < 30 ? 1 : r > 70 ? -1 : 0 });
  const st = stoch(h, l, c), k = ult(st.k); if (k != null) osc.push({ n: "Estocástico %K", v: k, s: k < 20 ? 1 : k > 80 ? -1 : 0 });
  const cc = ult(cci(h, l, c)); if (cc != null) osc.push({ n: "CCI (20)", v: cc, s: cc < -100 ? 1 : cc > 100 ? -1 : 0 });
  const m = macd(c), mv = ult(m.macd), ms = ult(m.signal); if (mv != null && ms != null) osc.push({ n: "MACD (12, 26)", v: mv, s: mv > ms ? 1 : -1 });
  const w = ult(willr(h, l, c)); if (w != null) osc.push({ n: "Williams %R", v: w, s: w < -80 ? 1 : w > -20 ? -1 : 0 });
  const a = adx(h, l, c), av = ult(a.adx), pd = ult(a.pdi), md = ult(a.mdi); if (av != null) osc.push({ n: "ADX (14)", v: av, s: av > 25 ? (pd > md ? 1 : -1) : 0 });
  const ro = ult(roc(c, 10)); if (ro != null) osc.push({ n: "Momentum (10)", v: ro, s: ro > 0 ? 1 : ro < 0 ? -1 : 0 });
  const prom = (x) => (x.length ? x.reduce((s, y) => s + y.s, 0) / x.length : 0);
  const pm = prom(medias), po = prom(osc);
  return { medias, osc, pm, po, total: (pm + po) / 2 };
}

// Ultimate RSI (algoritmo publicado por LuxAlgo, "Ultimate RSI [LuxAlgo]", licencia CC BY-NC-SA 4.0).
// En vez de la variación de cada vela usa el rango (máximo − mínimo de `p` velas) cuando el precio marca un
// máximo o un mínimo nuevo: así cruza la mitad (50) menos veces y da menos señales falsas.
// Promedios posibles: "EMA", "SMA", "RMA" (la de Wilder, por defecto) o "TMA" (SMA de la SMA).
export function maTipo(x, p, tipo) {
  if (tipo === "EMA") return ema(x, p);
  if (tipo === "SMA") return sma(x, p);
  if (tipo === "TMA") { const a = sma(x, p); const f = a.findIndex((v) => v != null); if (f < 0) return a; const b = sma(a.slice(f), p); return a.map((_, i) => (i < f ? null : b[i - f])); }
  return rma(x, p);
}
export function ultimateRsi(c, p = 14, tipo = "RMA", ps = 14, tipoS = "EMA") {
  const n = c.length, hi = new Array(n).fill(null), lo = new Array(n).fill(null), diff = new Array(n).fill(null);
  for (let i = p - 1; i < n; i++) { let a = -Infinity, b = Infinity; for (let j = i - p + 1; j <= i; j++) { if (c[j] > a) a = c[j]; if (c[j] < b) b = c[j]; } hi[i] = a; lo[i] = b; }
  for (let i = p; i < n; i++) { const r = hi[i] - lo[i]; diff[i] = hi[i] > hi[i - 1] ? r : lo[i] < lo[i - 1] ? -r : c[i] - c[i - 1]; }
  const f = diff.findIndex((v) => v != null);
  const sub = (arr) => (f < 0 ? arr.map(() => null) : arr.slice(f));
  const num = maTipo(sub(diff), p, tipo), den = maTipo(sub(diff).map((v) => Math.abs(v)), p, tipo);
  const u = new Array(n).fill(null);
  num.forEach((v, k) => { const d = den[k]; if (v != null && d) u[k + f] = (v / d) * 50 + 50; });
  const g = u.findIndex((v) => v != null), sig = new Array(n).fill(null);
  if (g >= 0) maTipo(u.slice(g), ps, tipoS).forEach((v, k) => (sig[k + g] = v));
  return { ursi: u, signal: sig };
}

// ================= indicadores al estilo de la comunidad de TradingView (versiones propias del mismo concepto) =================

// Smart Money Concepts: estructura del mercado (máximos y mínimos de giro), quiebres de estructura (BOS: el precio
// rompe el último giro a favor de la tendencia; CHoCH: lo rompe en contra, posible cambio de tendencia), order blocks
// (la última vela contraria antes del impulso que rompió) y fair value gaps (huecos entre la mecha de la vela 1 y la 3).
export function smc(o, h, l, c, len = 5, maxOB = 4, maxFVG = 6) {
  const n = c.length, piv = [];
  for (let i = len; i < n - len; i++) {
    let esH = true, esL = true;
    for (let k = i - len; k <= i + len; k++) { if (k === i) continue; if (h[k] > h[i]) esH = false; if (l[k] < l[i]) esL = false; }
    if (esH) piv.push({ i, p: h[i], t: "H" }); if (esL) piv.push({ i, p: l[i], t: "L" });
  }
  piv.sort((a, b) => a.i - b.i);
  const eventos = [], ob = [], etiquetas = [];
  let tend = 0, ultH = null, ultL = null, prevH = null, prevL = null, k = 0;
  for (let i = 0; i < n; i++) {
    // un giro se "confirma" len velas después
    while (k < piv.length && piv[k].i + len <= i) {
      const q = piv[k++];
      if (q.t === "H") { etiquetas.push({ i: q.i, p: q.p, txt: prevH ? (q.p > prevH.p ? "HH" : "LH") : "H", arriba: true }); prevH = q; ultH = { ...q, roto: false }; }
      else { etiquetas.push({ i: q.i, p: q.p, txt: prevL ? (q.p > prevL.p ? "HL" : "LL") : "L", arriba: false }); prevL = q; ultL = { ...q, roto: false }; }
    }
    if (ultH && !ultH.roto && c[i] > ultH.p) {
      ultH.roto = true; eventos.push({ i, i0: ultH.i, p: ultH.p, tipo: tend === -1 ? "CHoCH" : "BOS", dir: 1 }); tend = 1;
      for (let j = i - 1; j >= Math.max(ultH.i - len, 0); j--) if (c[j] < o[j]) { ob.push({ i0: j, top: h[j], bot: l[j], dir: 1 }); break; } // última vela bajista antes de la suba
    }
    if (ultL && !ultL.roto && c[i] < ultL.p) {
      ultL.roto = true; eventos.push({ i, i0: ultL.i, p: ultL.p, tipo: tend === 1 ? "CHoCH" : "BOS", dir: -1 }); tend = -1;
      for (let j = i - 1; j >= Math.max(ultL.i - len, 0); j--) if (c[j] > o[j]) { ob.push({ i0: j, top: h[j], bot: l[j], dir: -1 }); break; }
    }
  }
  // order blocks vigentes: se borran cuando el precio cierra del otro lado
  const vivos = ob.filter((z) => { for (let i = z.i0 + 1; i < n; i++) if ((z.dir === 1 && c[i] < z.bot) || (z.dir === -1 && c[i] > z.top)) return false; return true; }).slice(-maxOB);
  // fair value gaps sin rellenar
  const fvg = [];
  for (let i = 2; i < n; i++) {
    if (l[i] > h[i - 2]) fvg.push({ i0: i - 1, top: l[i], bot: h[i - 2], dir: 1 });
    if (h[i] < l[i - 2]) fvg.push({ i0: i - 1, top: l[i - 2], bot: h[i], dir: -1 });
  }
  const fvgVivos = fvg.filter((z) => { for (let i = z.i0 + 2; i < n; i++) if ((z.dir === 1 && l[i] <= z.bot) || (z.dir === -1 && h[i] >= z.top)) return false; return true; }).slice(-maxFVG);
  return { eventos, ob: vivos, fvg: fvgVivos, etiquetas, tend };
}

// Squeeze Momentum (idea de LazyBear, código abierto): "squeeze" cuando las Bollinger quedan dentro del Keltner (volatilidad
// comprimida, suele anticipar un movimiento fuerte). Histograma = regresión lineal del precio contra el centro del rango.
export function squeeze(h, l, c, bbLen = 20, bbMult = 2, kcLen = 20, kcMult = 1.5) {
  const n = c.length, bb = bollinger(c, bbLen, bbMult), ma = sma(c, kcLen), rng = sma(trueRange(h, l, c), kcLen);
  const on = [], val = [], base = [];
  for (let i = 0; i < n; i++) {
    if (bb.up[i] == null || ma[i] == null || rng[i] == null) { on.push(null); base.push(null); continue; }
    const ku = ma[i] + rng[i] * kcMult, kl = ma[i] - rng[i] * kcMult;
    on.push(bb.lo[i] > kl && bb.up[i] < ku ? 1 : bb.lo[i] < kl && bb.up[i] > ku ? 0 : 0.5);
    let hh = -Infinity, ll = Infinity; for (let k = Math.max(0, i - kcLen + 1); k <= i; k++) { if (h[k] > hh) hh = h[k]; if (l[k] < ll) ll = l[k]; }
    base.push(c[i] - ((hh + ll) / 2 + ma[i]) / 2);
  }
  for (let i = 0; i < n; i++) val.push(i < kcLen * 2 || base[i] == null ? null : linregUlt(base.slice(i - kcLen + 1, i + 1)));
  return { val, on };
}
function linregUlt(y) { // valor de la recta de regresión en el último punto
  const n = y.length; if (y.some((v) => v == null)) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sx += i; sy += y[i]; sxy += i * y[i]; sxx += i * i; }
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n; return a + b * (n - 1);
}

// Canal de regresión lineal de las últimas N velas (centro ± k desvíos), como el de TradingView
export function regresion(c, len = 100, k = 2) {
  const n = c.length, m = Math.min(len, n); if (m < 5) return null;
  const y = c.slice(n - m); let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < m; i++) { sx += i; sy += y[i]; sxy += i * y[i]; sxx += i * i; }
  const b = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1), a = (sy - b * sx) / m;
  let s2 = 0; for (let i = 0; i < m; i++) s2 += (y[i] - (a + b * i)) ** 2;
  const sd = Math.sqrt(s2 / m), i0 = n - m;
  return { i0, mid: (i) => a + b * (i - i0), sd: sd * k, pend: b };
}

// VWAP anclado: precio promedio ponderado por volumen desde una vela (por defecto, el comienzo de lo que estás viendo)
export function vwap(h, l, c, v, desde = 0) {
  let pv = 0, vv = 0; return c.map((x, i) => { if (i < desde) return null; const tp = (h[i] + l[i] + c[i]) / 3, vol = v && v[i] > 0 ? v[i] : 0; pv += tp * vol; vv += vol; return vv ? pv / vv : null; });
}

// ================= más indicadores clásicos (los de la librería TA-Lib que faltaban) =================

// media ponderada (WMA) y media de Hull (HMA: casi sin retraso)
export function wma(x, p) {
  const out = N(x.length), den = (p * (p + 1)) / 2;
  for (let i = p - 1; i < x.length; i++) {
    let s = 0, ok = true;
    for (let j = 0; j < p; j++) { const v = x[i - j]; if (v == null) { ok = false; break; } s += v * (p - j); }
    if (ok) out[i] = s / den;
  }
  return out;
}
export function hma(x, p) {
  const a = wma(x, Math.max(1, Math.round(p / 2))), b = wma(x, p), d = a.map((v, i) => (v == null || b[i] == null ? null : 2 * v - b[i]));
  return wma(d, Math.max(1, Math.round(Math.sqrt(p))));
}
export function media(x, p, k) { return k === "ema" ? ema(x, p) : k === "wma" ? wma(x, p) : k === "hma" ? hma(x, p) : sma(x, p); }

// RSI estocástico: el estocástico aplicado al RSI (más sensible que el RSI solo)
export function stochRsi(c, rp = 14, sp = 14, kp = 3, dp = 3) {
  const r = rsi(c, rp), raw = N(c.length);
  for (let i = 0; i < c.length; i++) {
    if (i < sp - 1) continue;
    let a = Infinity, b = -Infinity, ok = true;
    for (let j = i - sp + 1; j <= i; j++) { if (r[j] == null) { ok = false; break; } a = Math.min(a, r[j]); b = Math.max(b, r[j]); }
    if (ok) raw[i] = b === a ? 50 : ((r[i] - a) / (b - a)) * 100;
  }
  const k = sma(raw, kp);
  return { k, d: sma(k, dp) };
}

// Aroon: hace cuántas velas fue el máximo y el mínimo de las últimas p (100 = hoy)
export function aroon(h, l, p = 25) {
  const up = N(h.length), dn = N(h.length);
  for (let i = p; i < h.length; i++) {
    let ih = i, il = i;
    for (let j = i - p; j <= i; j++) { if (h[j] >= h[ih]) ih = j; if (l[j] <= l[il]) il = j; }
    up[i] = ((p - (i - ih)) / p) * 100; dn[i] = ((p - (i - il)) / p) * 100;
  }
  return { up, dn };
}

// Chaikin Money Flow: si el volumen entra cerrando cerca del máximo (compra) o del mínimo (venta)
export function cmf(h, l, c, v, p = 20) {
  const mfv = c.map((x, i) => { const r = h[i] - l[i]; return r > 0 ? (((x - l[i]) - (h[i] - x)) / r) * (v[i] || 0) : 0; });
  const out = N(c.length);
  for (let i = p - 1; i < c.length; i++) {
    let a = 0, b = 0; for (let j = i - p + 1; j <= i; j++) { a += mfv[j]; b += v[j] || 0; }
    out[i] = b > 0 ? a / b : null;
  }
  return out;
}

// Puntos pivote del período anterior (clásicos, Fibonacci o Camarilla) a partir de su máximo, mínimo y cierre
export function pivotes(H, L, C, tipo = "clasico") {
  const P = (H + L + C) / 3, R = H - L;
  if (tipo === "fib") return { P, R1: P + 0.382 * R, R2: P + 0.618 * R, R3: P + R, S1: P - 0.382 * R, S2: P - 0.618 * R, S3: P - R };
  if (tipo === "camarilla") return { P, R1: C + (R * 1.1) / 12, R2: C + (R * 1.1) / 6, R3: C + (R * 1.1) / 4, S1: C - (R * 1.1) / 12, S2: C - (R * 1.1) / 6, S3: C - (R * 1.1) / 4 };
  return { P, R1: 2 * P - L, R2: P + R, R3: H + 2 * (P - L), S1: 2 * P - H, S2: P - R, S3: L - 2 * (H - P) };
}
// máximo, mínimo y cierre del período (mes o año) anterior al de la última vela; t = fechas "YYYY-MM-DD"
export function periodoAnterior(t, h, l, c, largo = 7) {
  const clave = (x) => String(x).slice(0, largo), ult = clave(t[t.length - 1]);
  let fin = t.length - 1; while (fin >= 0 && clave(t[fin]) === ult) fin--;
  if (fin < 0) return null;
  const k = clave(t[fin]); let ini = fin; while (ini > 0 && clave(t[ini - 1]) === k) ini--;
  let H = -Infinity, L = Infinity; for (let i = ini; i <= fin; i++) { H = Math.max(H, h[i]); L = Math.min(L, l[i]); }
  return { H, L, C: c[fin], i0: fin + 1, periodo: k };
}

// Fuerza relativa contra otro activo (por ejemplo el S&P 500): base 100 en la primera vela con los dos datos
export function fuerzaRelativa(c, ref) {
  const out = N(c.length); let base = null;
  for (let i = 0; i < c.length; i++) {
    if (c[i] == null || !ref[i]) continue;
    const r = c[i] / ref[i]; if (base == null) base = r;
    out[i] = (r / base) * 100;
  }
  return out;
}

// Divergencias del RSI: el precio marca un mínimo más bajo y el RSI uno más alto (alcista), o al revés (bajista).
// Usa giros confirmados (len velas a cada lado) y compara cada giro con el anterior, como el de TradingView.
export function divergencias(h, l, c, p = 14, len = 5, maxDist = 60) {
  const r = rsi(c, p), n = c.length, out = [];
  const giro = (arr, i, alto) => { for (let j = i - len; j <= i + len; j++) { if (j === i || j < 0 || j >= n) continue; if (alto ? arr[j] > arr[i] : arr[j] < arr[i]) return false; } return true; };
  let ultMin = null, ultMax = null;
  for (let i = len; i < n - len; i++) {
    if (r[i] == null) continue;
    if (giro(l, i, false)) {
      if (ultMin && i - ultMin < maxDist && l[i] < l[ultMin] && r[i] > r[ultMin]) out.push({ i, i0: ultMin, tipo: "alcista", p: l[i], p0: l[ultMin] });
      ultMin = i;
    }
    if (giro(h, i, true)) {
      if (ultMax && i - ultMax < maxDist && h[i] > h[ultMax] && r[i] < r[ultMax]) out.push({ i, i0: ultMax, tipo: "bajista", p: h[i], p0: h[ultMax] });
      ultMax = i;
    }
  }
  return out;
}
