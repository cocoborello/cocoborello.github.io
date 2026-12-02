// "Tu forma de operar": dos métricas de comportamiento sacadas del historial de operaciones de Mi cartera.
//  1. Win rate + payoff: de tus ventas, cuántas fueron con ganancia y cuánto ganás cuando ganás contra cuánto perdés
//     cuando perdés. Juntas dan la esperanza por operación (lo que, en promedio, te deja cada venta).
//  2. Frecuencia: cuántas operaciones hiciste y cuántas veces por año rota tu cartera (lo vendido en un año ÷ lo que
//     vale la cartera). Rotar mucho suma comisiones, impuestos y decisiones apuradas.
// Todo en dólares de EE. UU. por acción (como el resto de la app). Las ventas se agrupan por activo y día.

const MES = 30.4375 * 864e5;

export function comportamiento(lista, valorHoy, hoy) {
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

  return { n: V.length, gan: gan.length, per: per.length, wr, payoff, avgG, avgP, esperanza, pf, ops: ops.size, meses, rot, vendido };
}

const nf = (x, d = 0) => (x == null || !isFinite(x) ? "—" : Number(x).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }));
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
  const item = (ic, tit, e, h, d, pie) => `<div class="cmp-it"><div class="cmp-top"><span class="cmp-k">${ic}${tit}</span>${chip(e)}</div><h3>${h}</h3><p>${d}</p><div class="cmp-pie">${pie}</div></div>`;
  return `<section class="card" id="cmpCard"><div class="card-h"><div><h2>Tu forma de operar</h2><span class="sub">sacado de tu historial de compras y ventas</span></div></div>
    <div class="cmp-g">
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>', "Win rate · Payoff", e1, t1, d1, pie1)}
      ${item('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h13l-3-3M20 17H7l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>', "Frecuencia de trades", e2, t2, d2, m.rot != null ? `${nf(m.rot, 2)}× / año · ${per}` : per)}
    </div>
    <p class="note">Win rate: el porcentaje de tus ventas con ganancia. Payoff: cuánto ganás en promedio cuando ganás dividido cuánto perdés cuando perdés. Esperanza: lo que te deja, en promedio, cada venta. Rotación: lo que vendés en un año dividido lo que vale tu cartera hoy.</p></section>`;
}
