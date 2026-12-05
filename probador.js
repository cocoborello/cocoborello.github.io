// Probador de estrategias sobre el gráfico (lo que en TradingView es el "Strategy Tester" y en Python vectorbt o
// backtesting.py): una regla de compra y venta probada sobre las velas que estás viendo, contra comprar y mantener.
// Sin mirar el futuro: la señal sale con el cierre de una vela y la operación se hace en la apertura de la siguiente.
// Solo compras (sin ventas en corto). Incluye comisión por operación y stop opcional. Más un optimizador que prueba
// todas las combinaciones de parámetros, con el aviso de que lo que mejor anduvo en el pasado no garantiza nada.
import * as I from "./indicadores.js?v=202612051451";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 1) => window.nfAR(x, d, d);
const pc = (v, d = 1) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v) * 100, d) + "%");
const fd = (t) => (typeof t === "number" ? new Date(t * 1000).toISOString().slice(0, 10) : String(t)).slice(0, 10).split("-").reverse().join("/");
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };

// estrategias: nombre, explicación, parámetros [clave, etiqueta, defecto, mín, máx], señales(d, q) → arreglo con 1 (comprar), -1 (vender) o 0
const cruce = (a, b, i) => a[i - 1] != null && b[i - 1] != null && a[i] != null && b[i] != null && a[i - 1] <= b[i - 1] && a[i] > b[i];
export const ESTR = {
  cruce: { t: "Cruce de medias", d: "Compra cuando la media rápida cruza hacia arriba a la lenta y vende cuando la cruza hacia abajo.",
    p: [["f", "Media rápida", 20, 2, 300], ["s", "Media lenta", 50, 3, 400]], tipo: true,
    sen: (d, q) => { const a = I.media(d.c, q.f, q.mt), b = I.media(d.c, q.s, q.mt); return d.c.map((_, i) => (i && cruce(a, b, i) ? 1 : i && cruce(b, a, i) ? -1 : 0)); },
    grid: () => { const G = []; for (const f of [5, 10, 20, 30, 50]) for (const s of [50, 100, 150, 200]) if (f < s) G.push({ f, s }); return G; } },
  ma: { t: "Precio contra su media", d: "Compra cuando el precio cierra arriba de la media y vende cuando cierra abajo (la clásica de 200 días).",
    p: [["n", "Media", 200, 5, 400]], tipo: true,
    sen: (d, q) => { const m = I.media(d.c, q.n, q.mt); return d.c.map((x, i) => (!i || m[i] == null || m[i - 1] == null ? 0 : d.c[i - 1] <= m[i - 1] && x > m[i] ? 1 : d.c[i - 1] >= m[i - 1] && x < m[i] ? -1 : 0)); },
    grid: () => [20, 50, 100, 150, 200].map((n) => ({ n })) },
  rsi: { t: "RSI: sobreventa y sobrecompra", d: "Compra cuando el RSI sale de la sobreventa (cruza hacia arriba el nivel bajo) y vende cuando sale de la sobrecompra.",
    p: [["os", "Sobreventa", 30, 5, 50], ["ob", "Sobrecompra", 70, 50, 95], ["p", "Longitud", 14, 2, 50]],
    sen: (d, q) => { const r = I.rsi(d.c, q.p); return d.c.map((_, i) => (!i || r[i] == null || r[i - 1] == null ? 0 : r[i - 1] <= q.os && r[i] > q.os ? 1 : r[i - 1] >= q.ob && r[i] < q.ob ? -1 : 0)); },
    grid: (q) => { const G = []; for (const os of [20, 25, 30, 35, 40]) for (const ob of [60, 65, 70, 75, 80]) G.push({ os, ob, p: q.p }); return G; } },
  macd: { t: "MACD contra su señal", d: "Compra cuando el MACD cruza hacia arriba su línea de señal y vende cuando la cruza hacia abajo.",
    p: [["f", "Rápida", 12, 2, 100], ["s", "Lenta", 26, 3, 200], ["g", "Señal", 9, 2, 50]],
    sen: (d, q) => { const m = I.macd(d.c, q.f, q.s, q.g); return d.c.map((_, i) => (i && cruce(m.macd, m.signal, i) ? 1 : i && cruce(m.signal, m.macd, i) ? -1 : 0)); },
    grid: () => [[8, 21, 5], [12, 26, 9], [5, 35, 5], [19, 39, 9], [8, 17, 9], [10, 30, 7]].map(([f, s, g]) => ({ f, s, g })) },
  st: { t: "SuperTrend", d: "Compra cuando el SuperTrend se pone alcista (verde) y vende cuando se pone bajista (rojo).",
    p: [["p", "Longitud del ATR", 10, 2, 100], ["m", "Multiplicador", 3, 1, 8]],
    sen: (d, q) => { const s = I.supertrend(d.h, d.l, d.c, q.p, q.m); return d.c.map((_, i) => (!i ? 0 : s.dir[i - 1] === -1 && s.dir[i] === 1 ? 1 : s.dir[i - 1] === 1 && s.dir[i] === -1 ? -1 : 0)); },
    grid: () => { const G = []; for (const p of [7, 10, 14, 20]) for (const m of [2, 3, 4]) G.push({ p, m }); return G; } },
  don: { t: "Ruptura de máximos (tortugas)", d: "Compra cuando el precio cierra en el máximo de las últimas velas y vende cuando cierra en el mínimo de un período más corto.",
    p: [["e", "Velas para entrar", 20, 5, 200], ["s", "Velas para salir", 10, 3, 100]],
    sen: (d, q) => { const n = d.c.length, out = new Array(n).fill(0); for (let i = Math.max(q.e, q.s); i < n; i++) { let mx = -Infinity, mn = Infinity; for (let j = i - q.e; j < i; j++) mx = Math.max(mx, d.h[j]); for (let j = i - q.s; j < i; j++) mn = Math.min(mn, d.l[j]); out[i] = d.c[i] > mx ? 1 : d.c[i] < mn ? -1 : 0; } return out; },
    grid: () => { const G = []; for (const e of [20, 40, 55, 100]) for (const s of [10, 20]) if (s < e) G.push({ e, s }); return G; } },
  bb: { t: "Rebote en Bollinger", d: "Compra cuando el precio cierra debajo de la banda inferior (barato para lo habitual) y vende cuando vuelve a la media.",
    p: [["p", "Longitud", 20, 5, 100], ["k", "Desvíos", 2, 1, 4]],
    sen: (d, q) => { const b = I.bollinger(d.c, q.p, q.k); return d.c.map((x, i) => (b.lo[i] == null ? 0 : x < b.lo[i] ? 1 : x > b.mid[i] ? -1 : 0)); },
    grid: () => { const G = []; for (const p of [10, 20, 30]) for (const k of [1.5, 2, 2.5]) G.push({ p, k }); return G; } },
};

export let CFG = { est: "cruce", q: {}, mt: "ema", stop: 0, com: 0.5, ver: true };
try { CFG = { ...CFG, ...JSON.parse(LS.get("graf.prob") || "{}") }; } catch (e) { /* por defecto */ }
const guardar = () => LS.set("graf.prob", JSON.stringify(CFG));
const params = (est, q = {}) => { const E = ESTR[est] || ESTR.cruce, o = {}; E.p.forEach(([k, , def]) => (o[k] = q[k] != null ? q[k] : def)); return o; };

// Corre una estrategia desde la vela i0. Devuelve operaciones, curva y estadísticas.
export function correr(d, i0, est, q, { stop = 0, com = 0.5 } = {}) {
  const E = ESTR[est], n = d.c.length, sen = E.sen(d, q), cm = com / 100, sl = stop / 100;
  const o = d.o || d.c;
  let cap = 1, enPos = false, ent = 0, fEnt = null, acc = 0, maxC = 1, dd = 0, barrasDentro = 0;
  const ops = [], curva = [];
  for (let i = i0 + 1; i < n; i++) {
    // la señal del cierre de ayer se ejecuta en la apertura de hoy
    const s = sen[i - 1];
    if (!enPos && s === 1) { enPos = true; ent = o[i]; fEnt = i; acc = (cap * (1 - cm)) / ent; cap = 0; }
    else if (enPos && s === -1) { const val = acc * o[i] * (1 - cm); ops.push({ i0: fEnt, i1: i, pe: ent, ps: o[i], r: val / ((acc * ent) / (1 - cm)) - 1 }); cap = val; acc = 0; enPos = false; }
    if (enPos && sl > 0 && d.l[i] <= ent * (1 - sl)) { // stop: sale al precio del stop (o a la apertura si abrió más abajo)
      const px = Math.min(o[i], ent * (1 - sl)), val = acc * px * (1 - cm);
      ops.push({ i0: fEnt, i1: i, pe: ent, ps: px, r: val / ((acc * ent) / (1 - cm)) - 1, stop: true }); cap = val; acc = 0; enPos = false;
    }
    if (enPos) barrasDentro++;
    const eq = enPos ? acc * d.c[i] : cap;
    curva.push(eq); maxC = Math.max(maxC, eq); dd = Math.min(dd, eq / maxC - 1);
  }
  const fin = curva.length ? curva[curva.length - 1] : 1;
  const abierta = enPos ? { i0: fEnt, pe: ent, r: d.c[n - 1] / ent - 1 } : null;
  const todas = ops.concat(abierta ? [{ ...abierta, i1: null, ps: d.c[n - 1] }] : []);
  const gan = todas.filter((x) => x.r > 0), per = todas.filter((x) => x.r <= 0);
  const sg = gan.reduce((a, x) => a + x.r, 0), sp = -per.reduce((a, x) => a + x.r, 0);
  // comprar y mantener desde la misma vela
  let mxB = 1, ddB = 0; const base = o[i0 + 1] || d.c[i0], bh = [];
  for (let i = i0 + 1; i < n; i++) { const e = d.c[i] / base; bh.push(e); mxB = Math.max(mxB, e); ddB = Math.min(ddB, e / mxB - 1); }
  return { ops, abierta, curva, bh, total: fin - 1, bhTotal: (bh[bh.length - 1] || 1) - 1, dd, ddB, n: todas.length, ganadoras: todas.length ? gan.length / todas.length : null,
    pf: sp > 0 ? sg / sp : gan.length ? Infinity : null, prom: todas.length ? todas.reduce((a, x) => a + x.r, 0) / todas.length : null,
    mejor: todas.length ? Math.max(...todas.map((x) => x.r)) : null, peor: todas.length ? Math.min(...todas.map((x) => x.r)) : null, dentro: (n - i0 - 1) ? barrasDentro / (n - i0 - 1) : 0 };
}

// marcas de compra y venta para el gráfico
export function marcas(d, i0) {
  if (!CFG.ver || !ESTR[CFG.est]) return [];
  const q = { ...params(CFG.est, CFG.q), mt: CFG.mt }, R = correr(d, i0, CFG.est, q, CFG), M = [];
  R.ops.forEach((x) => { M.push({ time: d.t[x.i0], position: "belowBar", color: "#22d3ee", shape: "arrowUp", text: "E" }); M.push({ time: d.t[x.i1], position: "aboveBar", color: x.r > 0 ? "#2ee59d" : "#ff6b81", shape: "arrowDown", text: (x.stop ? "Stop " : "") + pc(x.r, 0) }); });
  if (R.abierta) M.push({ time: d.t[R.abierta.i0], position: "belowBar", color: "#22d3ee", shape: "arrowUp", text: "E (abierta)" });
  return M;
}

function linea(vals, w, h, a, b) { return vals.map((v, i) => `${i ? "L" : "M"}${((i / Math.max(1, vals.length - 1)) * w).toFixed(1)} ${(h - 4 - ((v - a) / (b - a || 1)) * (h - 8)).toFixed(1)}`).join(" "); }

// tarjeta del probador. el: <section>, d: velas (ya agrupadas), i0: primera vela visible, redibujar(): vuelve a dibujar el gráfico (para las marcas)
export function renderProbador(el, d, i0, redibujar, rango = "") {
  const E = ESTR[CFG.est] || ESTR.cruce, q = { ...params(CFG.est, CFG.q), mt: CFG.mt };
  const R = d.c.length - i0 > 30 ? correr(d, i0, CFG.est, q, CFG) : null;
  let veredicto = "";
  if (R) {
    const dif = R.total - R.bhTotal;
    veredicto = !R.n ? "La regla no dio ninguna señal de compra en este período. Probá con otro período o con otros parámetros."
      : dif >= 0 ? `<b class="pos">Le ganó a comprar y mantener</b> por ${pc(dif)} ${R.dd > R.ddB ? "y con una caída máxima menor" : "aunque con caídas más fuertes"}.`
      : R.dd > R.ddB + 0.05 ? `<b>Ganó menos que comprar y mantener</b> (${pc(dif)}), pero con caídas más suaves: menos ganancia a cambio de menos susto.`
      : `<b class="neg">Le fue peor que comprar y mantener</b> (${pc(dif)}). En este activo y período, no tocar nada rindió más.`;
  }
  const W = 320, H = 70;
  let svg = "";
  if (R && R.curva.length > 2) {
    const a = Math.min(...R.curva, ...R.bh), b = Math.max(...R.curva, ...R.bh);
    svg = `<svg class="prb-g" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolución de la estrategia (${pc(R.total)}) contra comprar y mantener (${pc(R.bhTotal)})"><path d="${linea(R.bh, W, H, a, b)}" class="prb-bh"/><path d="${linea(R.curva, W, H, a, b)}" class="prb-eq"/></svg>
      <div class="legend"><span><i style="background:var(--accent)"></i>Estrategia</span><span><i style="background:#8a97ad"></i>Comprar y mantener</span></div>`;
  }
  const ultimas = R ? R.ops.slice(-8).reverse() : [];
  el.innerHTML = `<div class="card-h"><div><h2>Probador de estrategias</h2><p class="sub">¿Esta regla le hubiera ganado a comprar y mantener?${rango ? ` Se prueba sobre lo que estás viendo (${esc(rango)}).` : ""}</p></div></div>
    <div class="prb-f">
      <label class="prb-c prb-e"><span>Estrategia</span><select id="prbE">${Object.entries(ESTR).map(([k, x]) => `<option value="${k}" ${k === CFG.est ? "selected" : ""}>${esc(x.t)}</option>`).join("")}</select></label>
      ${E.tipo ? `<label class="prb-c"><span>Tipo de media</span><select id="prbMt">${[["sma", "Simple"], ["ema", "Exponencial"], ["wma", "Ponderada"], ["hma", "Hull"]].map(([k, l]) => `<option value="${k}" ${k === CFG.mt ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
      ${E.p.map(([k, l, , mn, mx]) => `<label class="prb-c"><span>${esc(l)}</span><input type="number" inputmode="decimal" data-pq="${k}" min="${mn}" max="${mx}" step="${k === "k" || k === "m" ? 0.5 : 1}" value="${q[k]}"></label>`).join("")}
      <label class="prb-c"><span>Stop de pérdida % (0 = sin stop)</span><input type="number" inputmode="decimal" id="prbStop" min="0" max="50" step="1" value="${CFG.stop}"></label>
      <label class="prb-c"><span>Comisión % por operación</span><input type="number" inputmode="decimal" id="prbCom" min="0" max="5" step="0.1" value="${CFG.com}"></label>
    </div>
    <p class="sub prb-d">${esc(E.d)}</p>
    <label class="prb-ver"><input type="checkbox" id="prbVer" ${CFG.ver ? "checked" : ""}> Mostrar las entradas (E) y salidas en el gráfico</label>
    ${R ? `<div class="prb-k">
      <div><span class="lbl">Estrategia</span><b class="${R.total >= 0 ? "pos" : "neg"}">${pc(R.total)}</b><small>peor caída ${pc(R.dd)}</small></div>
      <div><span class="lbl">Comprar y mantener</span><b class="${R.bhTotal >= 0 ? "pos" : "neg"}">${pc(R.bhTotal)}</b><small>peor caída ${pc(R.ddB)}</small></div>
      <div><span class="lbl">Operaciones</span><b>${R.n}</b><small>${R.ganadoras == null ? "—" : nf(R.ganadoras * 100, 0) + "% ganadoras"}</small></div>
      <div><span class="lbl">Ganancia / pérdida</span><b>${R.pf == null ? "—" : R.pf === Infinity ? "solo ganó" : nf(R.pf, 2)}</b><small>${R.pf == null ? "sin operaciones" : "lo ganado ÷ lo perdido"}</small></div>
      <div><span class="lbl">Tiempo invertido</span><b>${nf(R.dentro * 100, 0)}%</b><small>el resto, en dólares</small></div>
    </div>
    <p class="prb-v">${veredicto}${R.abierta ? ` Hoy la estrategia está <b>comprada</b> desde el ${fd(d.t[R.abierta.i0])} (${pc(R.abierta.r)}).` : R.n ? " Hoy la estrategia está <b>afuera</b> (en dólares)." : ""}</p>
    ${svg}
    ${ultimas.length ? `<details class="prb-ops"><summary>Últimas operaciones</summary><div class="tbl-wrap" tabindex="0" role="region" aria-label="Operaciones de la estrategia"><table class="mtab"><thead><tr><th>Entrada</th><th>Salida</th><th class="n">Resultado</th></tr></thead><tbody>${ultimas.map((x) => `<tr><td>${fd(d.t[x.i0])}<small> a ${nf(x.pe, 2)}</small></td><td>${fd(d.t[x.i1])}<small> a ${nf(x.ps, 2)}${x.stop ? " (stop)" : ""}</small></td><td class="n ${x.r >= 0 ? "pos" : "neg"}">${pc(x.r)}</td></tr>`).join("")}</tbody></table></div></details>` : ""}
    <div class="prb-opt"><button type="button" class="btn ghost sm" id="prbOpt">Buscar la mejor configuración</button><div id="prbOptR"></div></div>` : `<p class="sub">Hacen falta más velas: elegí un período más largo.</p>`}
    <p class="note">Señal con el cierre de cada vela y operación en la apertura de la siguiente (sin mirar el futuro). Solo compras, sin dividendos ni impuestos. Lo que funcionó en el pasado no garantiza que funcione en el futuro: es para entender el comportamiento del activo, no una recomendación.</p>`;
  const $ = (id) => el.querySelector("#" + id);
  const cambio = () => {
    const est = $("prbE").value;
    if (est !== CFG.est) { CFG.est = est; CFG.q = {}; }
    else el.querySelectorAll("[data-pq]").forEach((i) => { const v = +i.value; if (isFinite(v) && i.value !== "") CFG.q[i.dataset.pq] = v; });
    if ($("prbMt")) CFG.mt = $("prbMt").value;
    CFG.stop = Math.max(0, Math.min(50, +$("prbStop").value || 0)); CFG.com = Math.max(0, Math.min(5, +$("prbCom").value || 0)); CFG.ver = $("prbVer").checked;
    guardar(); redibujar();
  };
  el.querySelectorAll("select, input").forEach((x) => x.addEventListener("change", cambio));
  const bo = $("prbOpt");
  if (bo) bo.onclick = () => {
    const G = E.grid(q), res = G.map((g) => { const qq = { ...q, ...g }; const r = correr(d, i0, CFG.est, qq, CFG); return { g, r }; }).filter((x) => x.r.n > 0).sort((a, b) => b.r.total - a.r.total);
    const top = res.slice(0, 5), et = (g) => E.p.filter(([k]) => k in g).map(([k, l]) => `${l.toLowerCase()} ${nf(g[k], g[k] % 1 ? 1 : 0)}`).join(", ");
    $("prbOptR").innerHTML = top.length ? `<p class="sub">Probé ${G.length} combinaciones en este período. Las 5 que más ganaron:</p>
      <div class="tbl-wrap" tabindex="0" role="region" aria-label="Mejores combinaciones"><table class="mtab"><thead><tr><th>Parámetros</th><th class="n">Resultado</th><th class="n">Peor caída</th><th class="n">Oper.</th><th></th></tr></thead><tbody>${top.map((x, j) => `<tr><td>${esc(et(x.g))}</td><td class="n ${x.r.total >= 0 ? "pos" : "neg"}">${pc(x.r.total)}</td><td class="n neg">${pc(x.r.dd)}</td><td class="n">${x.r.n}</td><td><button type="button" class="btn link sm" data-usar="${j}">Usar</button></td></tr>`).join("")}</tbody></table></div>
      <p class="note">Ojo con el sobreajuste: la combinación que mejor anduvo en un período suele andar peor en el siguiente. Preferí las que ganan en varios períodos y activos, no solo en este.</p>`
      : `<p class="sub">Ninguna combinación dio operaciones en este período.</p>`;
    $("prbOptR").querySelectorAll("[data-usar]").forEach((b) => (b.onclick = () => { CFG.q = { ...CFG.q, ...top[+b.dataset.usar].g }; guardar(); redibujar(); }));
  };
}
