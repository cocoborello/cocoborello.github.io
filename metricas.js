// "Tu forma de operar": dos métricas de comportamiento sacadas del historial de operaciones de Mi cartera.
//  1. Win rate + payoff: de tus ventas, cuántas fueron con ganancia y cuánto ganás cuando ganás contra cuánto perdés
//     cuando perdés. Juntas dan la esperanza por operación (lo que, en promedio, te deja cada venta).
//  2. Frecuencia: cuántas operaciones hiciste y cuántas veces por año rota tu cartera (lo vendido en un año ÷ lo que
//     vale la cartera). Rotar mucho suma comisiones, impuestos y decisiones apuradas.
// Todo en dólares de EE. UU. por acción (como el resto de la app). Las ventas se agrupan por activo y día.

const MES = 30.4375 * 864e5;

const DIA = 864e5;
const precioEn = (sr, d) => { if (!sr || !sr.length || sr[0][0] > d) return null; let lo = 0, hi = sr.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sr[m][0] <= d) lo = m; else hi = m - 1; } return sr[lo][1]; };
export const COMISION = 0.006; // comisión + derechos + IVA típicos de un broker argentino por operación (~0,6 %)

export function comportamiento(lista, valorHoy, hoy, S = {}) {
  // ---- ventas (cada venta = un activo vendido un día, aunque haya cerrado varias compras) ----
  const ventas = new Map();
  lista.forEach((e) => {
    if (e.fv == null || !(e.q > 0) || !(e.px > 0) || !(e.pv > 0)) return;
    const k = e.t + "|" + e.fv, v = ventas.get(k) || { t: e.t, f: e.fv, g: 0, monto: 0 };
    v.g += e.q * (e.pv - e.px); v.monto += e.q * e.pv; ventas.set(k, v);
  });
  const V = [...ventas.values()], gan = V.filter((v) => v.g > 0), per = V.filter((v) => v.g < 0);
  const sumG = gan.reduce((s, v) => s + v.g, 0), sumP = -per.reduce((s, v) => s + v.g, 0);
  const avgG = gan.length ? sumG / gan.length : 0, avgP = per.length ? sumP / per.length : 0;
  const wr = V.length ? gan.length / V.length : null, payoff = avgP > 0 ? avgG / avgP : null;
  const esperanza = V.length ? (sumG - sumP) / V.length : null, pf = sumP > 0 ? sumG / sumP : sumG > 0 ? Infinity : null;

  // ---- frecuencia ----
  const ops = new Set();
  lista.forEach((e) => { if (e.f) ops.add("C|" + e.t + "|" + e.f); if (e.fv) ops.add("V|" + e.t + "|" + e.fv); });
  const f0 = lista.reduce((m, e) => (e.f && (!m || e.f < m) ? e.f : m), null);
  const meses = f0 ? Math.max(1, (new Date(hoy) - new Date(f0)) / MES) : null;
  const vendido = V.reduce((s, v) => s + v.monto, 0);
  const rot = meses && valorHoy > 0 ? (vendido / (meses / 12)) / valorHoy : null;

  // ---- efecto disposición: días que mantenés lo que termina ganando contra lo que termina perdiendo ----
  const dias = (e) => (new Date(e.fv) - new Date(e.f)) / DIA;
  const cerr = lista.filter((e) => e.fv && e.q > 0 && e.px > 0 && e.pv > 0);
  const prom = (L) => { const w = L.reduce((s2, e) => s2 + e.q * e.px, 0); return w ? L.reduce((s2, e) => s2 + dias(e) * e.q * e.px, 0) / w : null; };
  const dG = prom(cerr.filter((e) => e.pv > e.px)), dP = prom(cerr.filter((e) => e.pv < e.px));

  // ---- concentración del resultado: cuánto de lo ganado (realizado + lo que vale hoy) viene de un solo activo ----
  const porT = {};
  lista.forEach((e) => { if (!(e.q > 0) || !(e.px > 0)) return; const p = e.fv ? e.pv : precioEn(S[e.t], hoy); if (!(p > 0)) return; porT[e.t] = (porT[e.t] || 0) + e.q * (p - e.px); });
  const resT = Object.entries(porT).sort((a, b) => b[1] - a[1]), positivo = resT.filter(([, g]) => g > 0).reduce((s2, [, g]) => s2 + g, 0);
  const top = resT[0] && resT[0][1] > 0 ? { t: resT[0][0], g: resT[0][1], peso: positivo > 0 ? resT[0][1] / positivo : null } : null;

  // ---- compras en máximos: cada compra, contra el máximo del activo en el año anterior ----
  const compras = new Map(); lista.forEach((e) => { if (e.f && e.px > 0) compras.set(e.t + "|" + e.f, e); });
  let medidas = 0, enMax = 0;
  compras.forEach((e) => {
    const sr = S[e.t]; if (!sr || !sr.length) return;
    const desde = new Date(new Date(e.f) - 365 * DIA).toISOString().slice(0, 10), p = precioEn(sr, e.f); if (!(p > 0)) return;
    let mx = 0, n = 0; for (const [d, c] of sr) { if (d < desde) continue; if (d > e.f) break; if (c > mx) mx = c; n++; }
    if (n < 120 || !(mx > 0)) return; // hace falta casi un año de historia
    medidas++; if (p >= mx * 0.97) enMax++;
  });

  // ---- costo de operar: comisión estimada sobre todo lo comprado y vendido, por año ----
  const comprado = [...compras.values()].reduce((s2, e) => s2 + (e.q > 0 ? e.q * e.px : 0), 0);
  const costoAnual = meses ? ((comprado + vendido) * COMISION) / (meses / 12) : null;

  return { n: V.length, gan: gan.length, per: per.length, wr, payoff, avgG, avgP, esperanza, pf, ops: ops.size, meses, rot, vendido,
    dG, dP, nG: cerr.filter((e) => e.pv > e.px).length, nP: cerr.filter((e) => e.pv < e.px).length, top, nActivos: resT.length, medidas, enMax, costoAnual, valorHoy };
}

const escM = (x) => String(x == null ? "" : x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 0) => (x == null || !isFinite(x) ? "—" : Number(x).toLocaleString((window.LOC || "es-AR"), { minimumFractionDigits: d, maximumFractionDigits: d }));
const usd = (x) => (x == null || !isFinite(x) ? "—" : (x < 0 ? "−" : "+") + "US$ " + nf(Math.abs(x), 2));
const chip = (estado) => {
  const T = { ok: "Saludable", mirar: "Para mirar", mal: "Atención", info: "Pocos datos" };
  return `<span class="cmp-chip cmp-${estado}">${T[estado]}</span>`;
};

export function htmlComportamiento(m, oculto) {
  const $ = (x) => (oculto ? "••••" : x);
  // 1) win rate + payoff
  let e1, t1, d1;
  if (m.n < 3) {
    e1 = "info"; t1 = m.n ? `Llevás ${m.n} ${m.n === 1 ? "venta" : "ventas"}` : "Todavía no vendiste nada";
    d1 = "Con 3 ventas o más te mostramos qué porcentaje ganás y cuánto ganás cuando ganás contra cuánto perdés cuando perdés.";
  } else {
    const equilibrio = m.payoff ? 1 / (1 + m.payoff) : null; // win rate mínimo para no perder con ese payoff
    e1 = m.pf >= 1.5 ? "ok" : m.pf >= 1 ? "mirar" : "mal";
    t1 = e1 === "ok" ? "Combinación win rate + payoff sólida" : e1 === "mirar" ? "Ganás, pero con poco margen" : "Hoy tus ventas te hacen perder";
    d1 = m.per === 0
      ? `Ganaste en las ${m.n} ventas (100 %). En promedio te dejó ${$(usd(m.esperanza))} cada una.`
      : `Win rate ${nf(m.wr * 100)} % con payoff ${nf(m.payoff, 2)}× = esperanza de ${$(usd(m.esperanza))} por operación. `
        + `Cuando ganás, ganás ${$(usd(m.avgG).replace("+", ""))} en promedio; cuando perdés, perdés ${$(usd(m.avgP).replace("+", ""))}.`
        + (equilibrio != null ? ` Con ese payoff necesitás acertar más del ${nf(equilibrio * 100)} % para no perder.` : "");
  }
  const pie1 = m.n >= 3 ? `${nf(m.wr * 100)} % · payoff ${m.payoff != null ? nf(m.payoff, 2) + "×" : "sin pérdidas"} · ${m.n} ventas` : `${m.n} ventas`;
  // 2) frecuencia
  let e2, t2, d2;
  const per = m.meses != null ? `${m.ops} ${m.ops === 1 ? "operación" : "operaciones"} en ${nf(m.meses)} ${Math.round(m.meses) === 1 ? "mes" : "meses"}` : "";
  if (m.rot == null || m.ops < 2) { e2 = "info"; t2 = "Frecuencia de operaciones"; d2 = "Cuando tengas más historia te decimos cuánto rota tu cartera por año."; }
  else {
    e2 = m.rot <= 1 ? "ok" : m.rot <= 3 ? "mirar" : "mal";
    t2 = m.rot <= 0.25 ? "Cartera tranquila, de largo plazo" : m.rot <= 1 ? "Frecuencia de trades razonable" : m.rot <= 3 ? "Operás seguido" : "Rotación muy alta";
    d2 = `Tu cartera rota ${nf(m.rot, 2)}× por año (${per}). `
      + (m.rot <= 0.25 ? "Comprás y mantenés: es lo que mejor les funciona a la mayoría de los inversores."
        : m.rot <= 1 ? "Estás en el rango del inversor de mediano plazo."
        : m.rot <= 3 ? "Ojo: cada compra y venta paga comisiones e impuestos, y operar seguido suele empeorar el resultado."
        : "Vendés más de 3 veces el valor de tu cartera por año: las comisiones y los impuestos se comen buena parte del rendimiento.");
  }
  // 3) efecto disposición
  let e3, t3, d3, p3 = "";
  if (m.nG < 2 || m.nP < 2 || m.dG == null || m.dP == null) { e3 = "info"; t3 = "Cuánto aguantás cada posición"; d3 = "Con al menos 2 ventas ganadoras y 2 perdedoras te mostramos si vendés rápido lo que gana y aguantás lo que pierde (el error más común del inversor)."; }
  else {
    const r = m.dP / Math.max(1, m.dG);
    e3 = r <= 1.2 ? "ok" : r <= 2 ? "mirar" : "mal";
    t3 = r <= 1.2 ? "Dejás correr las ganancias" : r <= 2 ? "Aguantás más lo que pierde" : "Efecto disposición marcado";
    d3 = `Las que vendiste ganando las tuviste ${nf(m.dG)} días en promedio; las que vendiste perdiendo, ${nf(m.dP)} días. `
      + (r <= 1.2 ? "Bien: no te apurás a cobrar ni te aferrás a las que caen." : "Es el sesgo más común: cobrar rápido lo que sube y esperar que vuelva lo que baja. Revisá tus perdedoras con la misma vara que tus ganadoras.");
    p3 = `ganadoras ${nf(m.dG)} d · perdedoras ${nf(m.dP)} d`;
  }
  // 4) concentración del resultado
  let e4, t4, d4, p4 = "";
  if (!m.top || m.top.peso == null || m.nActivos < 2) { e4 = "info"; t4 = "Concentración del resultado"; d4 = "Cuando tengas ganancias en más de un activo te mostramos cuánto depende tu resultado de uno solo."; }
  else {
    e4 = m.top.peso <= 0.4 ? "ok" : m.top.peso <= 0.7 ? "mirar" : "mal";
    t4 = m.top.peso <= 0.4 ? "Resultado repartido" : m.top.peso <= 0.7 ? `Mucho depende de ${escM(m.top.t)}` : `Casi todo viene de ${escM(m.top.t)}`;
    d4 = `${escM(m.top.t)} aporta el ${nf(m.top.peso * 100)} % de lo que ganaste (${$(usd(m.top.g))}). ` + (m.top.peso <= 0.4 ? "Tu ganancia no depende de un solo acierto." : "Si ese activo se da vuelta, se va buena parte de tu resultado: pensá si querés tomar algo de ganancia o diversificar.");
    p4 = `${escM(m.top.t)} · ${nf(m.top.peso * 100)} % de la ganancia`;
  }
  // 5) compras en máximos
  let e5, t5, d5, p5 = "";
  if (m.medidas < 3) { e5 = "info"; t5 = "Compras en máximos"; d5 = "Con 3 compras o más (de activos con un año de historia) te decimos si solés comprar cuando ya subió mucho."; }
  else {
    const q = m.enMax / m.medidas;
    e5 = q <= 0.35 ? "ok" : q <= 0.6 ? "mirar" : "mal";
    t5 = q <= 0.35 ? "No perseguís las subas" : q <= 0.6 ? "A veces comprás en la cresta" : "Solés comprar en máximos";
    d5 = `${m.enMax} de tus ${m.medidas} compras fueron con el activo a menos de un 3 % de su máximo del último año. ` + (q <= 0.35 ? "Comprás con paciencia, no por miedo a quedarte afuera." : "Comprar después de grandes subas (FOMO) suele dar peores resultados: probá esperar retrocesos o comprar en partes.");
    p5 = `${nf(q * 100)} % en máximos · ${m.medidas} compras`;
  }
  // 6) costo de operar
  let e6, t6, d6, p6 = "";
  if (m.costoAnual == null || !(m.valorHoy > 0)) { e6 = "info"; t6 = "Costo de operar"; d6 = "Cuando tengas cartera te estimamos cuánto se llevan las comisiones por año."; }
  else {
    const pc = m.costoAnual / m.valorHoy;
    e6 = pc <= 0.005 ? "ok" : pc <= 0.015 ? "mirar" : "mal";
    t6 = pc <= 0.005 ? "Comisiones bajo control" : pc <= 0.015 ? "Las comisiones pesan" : "Las comisiones se comen tu rendimiento";
    d6 = `Con una comisión típica del ${nf(COMISION * 100, 1)} % por operación, pagás unos ${$(usd(m.costoAnual).replace("+", ""))} por año: el ${nf(pc * 100, 1)} % de tu cartera. ` + (pc <= 0.005 ? "Es poco." : "Cada punto que se va en comisiones es rendimiento que no componés: operar menos suele rendir más.");
    p6 = `≈ ${nf(pc * 100, 1)} % de la cartera por año`;
  }
  const item = (ic, tit, e, h, d, pie) => `<div class="cmp-it"><div class="cmp-top"><span class="cmp-k">${ic}${tit}</span>${chip(e)}</div><h3>${h}</h3><p>${d}</p><div class="cmp-pie">${pie}</div></div>`;
  return `<section class="card" id="cmpCard"><div class="card-h"><div><h2>Tu forma de operar</h2><span class="sub">sacado de tu historial de compras y ventas</span></div></div>
    <div class="cmp-g">
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>', "Win rate · Payoff", e1, t1, d1, pie1)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h13l-3-3M20 17H7l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>', "Frecuencia de trades", e2, t2, d2, m.rot != null ? `${nf(m.rot, 2)}× / año · ${per}` : per)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l3 2M9 2h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', "Tiempo de tenencia", e3, t3, d3, p3)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9l7 4A8 8 0 1 1 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>', "Concentración de resultado", e4, t4, d4, p4)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>', "Compras en máximos", e5, t5, d5, p5)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>', "Costo de operar", e6, t6, d6, p6)}
    </div>
    <p class="note">Win rate: el porcentaje de tus ventas con ganancia. Payoff: cuánto ganás en promedio cuando ganás dividido cuánto perdés cuando perdés. Esperanza: lo que te deja, en promedio, cada venta. Rotación: lo que vendés en un año dividido lo que vale tu cartera hoy. Las comisiones son una estimación (${nf(COMISION * 100, 1)} % por operación): tu broker puede cobrar distinto.</p></section>`;
}
