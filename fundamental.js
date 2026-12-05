// Análisis fundamental de un activo: puntaje, métricas en verde / amarillo / rojo y estados contables.
// Los umbrales son referencias generales para empresas no financieras; cada sector tiene sus particularidades.

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 2) => (x == null || !isFinite(x) ? "—" : nfAR(Number(x), d, d));
const pct = (x, d = 1) => (x == null || !isFinite(x) ? "—" : nf(x * 100, d) + "%");
const pcs = (x, d = 1) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x * 100), d) + "%");
const veces = (x) => (x == null || !isFinite(x) ? "—" : nf(x, 1) + "x");
// montos y precios en la moneda elegida (US$ o pesos al MEP)
// las acciones argentinas locales (ALUA.BA) vienen en pesos: se muestran en pesos, sin convertir
let ARS = false;
const plata = (x) => (ARS ? (x == null || !isFinite(x) ? "—" : "$ " + corto(x)) : window.moneyBig(x));
const M = (x, d = 2) => (ARS ? (x == null || !isFinite(x) ? "—" : "$ " + nf(x, x >= 1000 ? 0 : d)) : window.money(x, d, { ocultable: false }));
const corto = (x) => { if (x == null || !isFinite(x)) return "—"; const a = Math.abs(x), s = x < 0 ? "−" : ""; return a >= 1e9 ? `${s}${nf(a / 1e9, 1)} mil M` : a >= 1e6 ? `${s}${nf(a / 1e6, 0)} M` : `${s}${nf(a, 0)}`; };

// regla: [verde si..., rojo si...] → devuelve "g" | "y" | "r" | null
const menor = (g, r) => (v) => (v == null ? null : v <= g ? "g" : v >= r ? "r" : "y");
const mayor = (g, r) => (v) => (v == null ? null : v >= g ? "g" : v <= r ? "r" : "y");
const positivo = (fn) => (v) => (v == null ? null : v <= 0 ? "r" : fn(v));

const pp = (x) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x * 100), 1) + " pp");
const entre = (a, b) => (v) => (v == null ? null : v >= a && v <= b ? "g" : "y");

// Cada métrica: [clave, nombre, formato, regla (verde / amarillo / rojo), explicación, comparación con el sector ("+" más es mejor, "-" menos es mejor)]
const CATS = [
  { k: "cal", t: "Calidad del negocio", d: "¿Es un buen negocio, que gana plata de verdad y la reinvierte bien?", m: [
    ["roic", "ROIC (retorno sobre el capital invertido)", pct, mayor(0.15, 0.07), "Cuánto gana el negocio por cada dólar invertido en él (deuda + capital de los accionistas). Si supera el 9-10 %, que es lo que cuesta ese capital, la empresa crea valor; es la métrica preferida de los inversores profesionales.", "+"],
    ["roe", "ROE (retorno sobre patrimonio)", pct, mayor(0.15, 0.08), "Cuánto gana sobre el capital de los accionistas.", "+"],
    ["margen_bruto", "Margen bruto", pct, mayor(0.4, 0.2), "Lo que queda de cada venta después del costo directo. Alto = poder para fijar precios.", "+"],
    ["margen_operativo", "Margen operativo", pct, mayor(0.15, 0.05), "Lo que queda después de todos los gastos del negocio.", "+"],
    ["margen_fcf", "Margen de flujo de caja libre", pct, mayor(0.1, 0), "Efectivo que realmente le queda después de invertir, por cada dólar vendido.", "+"],
    ["calidad_ganancias", "Calidad de las ganancias (caja ÷ ganancia)", veces, mayor(1, 0.8), "Flujo operativo dividido la ganancia neta. Si es 1 o más, las ganancias están respaldadas por plata que entra de verdad y no solo por números contables."],
    ["sbc_ventas", "Pago en acciones a empleados ÷ ventas", pct, menor(0.03, 0.1), "Parte de las ventas que se paga con acciones nuevas. Es un costo que no se ve en la caja pero diluye al accionista; típico de las tecnológicas."],
    ["piotroski", "Piotroski F-Score", (v, x) => (x && x.pio_txt) || `${v} / 9`, mayor(7, 3), "9 pruebas contables (rentabilidad, deuda, liquidez, eficiencia) comparando el último año con el anterior. 7 a 9 = empresa que mejora; 0 a 3 = empresa que se deteriora."],
  ] },
  { k: "val", t: "Valuación", d: "¿El precio es razonable para lo que gana y lo que va a ganar?", m: [
    ["mos", "Margen de seguridad (vs. valor intrínseco)", pcs, mayor(0.15, -0.1), "Cuánto más barato que su valor intrínseco (ver arriba) cotiza hoy: 1 − precio ÷ valor. Positivo: cotiza por debajo de lo que vale."],
    ["per_fwd", "P/E proyectado", veces, positivo(menor(15, 30)), "Cuántos años de la ganancia esperada para los próximos 12 meses pagás.", "-"],
    ["per", "P/E (precio ÷ ganancia)", veces, positivo(menor(15, 35)), "Cuántos años de ganancias actuales pagás.", "-"],
    ["peg", "PEG (P/E ÷ crecimiento)", (x) => nf(x, 2), positivo(menor(1, 2.2)), "Ajusta el P/E por el crecimiento. Menos de 1 suele ser atractivo."],
    ["ev_ebitda", "EV / EBITDA", veces, positivo(menor(12, 25)), "Valor de la empresa (con su deuda) contra su ganancia operativa.", "-"],
    ["fcf_yield", "Rendimiento del flujo de caja libre", pct, mayor(0.05, 0.02), "Caja libre que genera por año sobre lo que vale en bolsa. Más de 5 % es atractivo: es como el \"interés\" que te paga el negocio.", "+"],
    ["p_ventas", "Precio / ventas", veces, menor(3, 10), "Cuánto pagás por cada dólar de ventas.", "-"],
  ] },
  { k: "cre", t: "Crecimiento", d: "¿Crece, y crece cada vez mejor?", m: [
    ["crec_ventas", "Ventas (interanual)", pcs, mayor(0.1, 0), "Cuánto crecieron las ventas contra el mismo trimestre del año pasado.", "+"],
    ["crec_ventas_3a", "Ventas, promedio anual 3 años", pcs, mayor(0.08, 0), "Crecimiento anual compuesto de las ventas en los últimos años."],
    ["crec_ganancias", "Ganancias (interanual)", pcs, mayor(0.1, 0), "Cuánto crecieron las ganancias contra el año pasado."],
    ["crec_eps_fwd", "Ganancia por acción esperada", pcs, mayor(0.1, 0), "Cuánto se espera que crezca la ganancia por acción el próximo año."],
    ["exp_margen", "Expansión del margen operativo", pp, mayor(0.01, -0.02), "Cuánto mejoró el margen operativo contra el año anterior (en puntos). Si crece vendiendo más y ganando más por cada venta, el negocio escala."],
    ["regla40", "Regla del 40 (crecimiento + margen de caja)", pct, mayor(0.4, 0.15), "Suma del crecimiento de ventas y el margen de flujo libre. Más de 40 % es una empresa que crece y a la vez genera caja."],
    ["rev_eps", "Revisión de estimaciones (90 días)", pcs, mayor(0.03, -0.03), "Cuánto cambió la ganancia que esperan los analistas para el año próximo en los últimos 3 meses. Que la suban es una de las señales más fuertes de que al negocio le va mejor de lo previsto."],
  ] },
  { k: "sol", t: "Solidez financiera", d: "¿Aguanta un mal año? ¿Puede pagar lo que debe?", m: [
    ["deuda_ebitda", "Deuda neta / EBITDA", veces, (v) => (v == null ? null : v <= 1 ? "g" : v >= 3 ? "r" : "y"), "Cuántos años de ganancia operativa necesita para pagar su deuda neta. Negativo = tiene más caja que deuda.", "-"],
    ["cobertura", "Cobertura de intereses", veces, mayor(8, 3), "Cuántas veces la ganancia operativa cubre los intereses de la deuda. Menos de 3 es ajustado."],
    ["altman", "Altman Z-Score (riesgo de quiebra)", (x) => nf(x, 1), mayor(3, 1.8), "Combina liquidez, ganancias acumuladas, rentabilidad, valor de mercado y ventas. Más de 3 = zona segura; menos de 1,8 = zona de riesgo."],
    ["liquidez_corriente", "Liquidez corriente", veces, mayor(1.5, 1), "Activos de corto plazo contra deudas de corto plazo. Más de 1,5 es cómodo."],
    ["dilucion", "Dilución (cambio de acciones en el año)", pcs, menor(0, 0.03), "Si la cantidad de acciones sube, tu porción de la empresa se achica. Negativo = recompra acciones (bueno para vos)."],
    ["caja_neta", "Caja neta (caja − deuda)", plata, (v) => (v == null ? null : v >= 0 ? "g" : "y"), "Si es positiva, tiene más plata que deuda."],
  ] },
  { k: "mom", t: "Tendencia y momentum", d: "¿El mercado ya está acompañando o todavía no?", m: [
    ["vs200", "Precio vs. media de 200 días", pcs, mayor(0.03, -0.05), "Arriba de la media de 200 días = tendencia de fondo alcista. Comprar contra la tendencia suele salir caro."],
    ["vs50", "Precio vs. media de 50 días", pcs, mayor(0.02, -0.05), "Tendencia de corto plazo."],
    ["dist_max", "Distancia al máximo de 52 semanas", pcs, mayor(-0.1, -0.35), "Cerca del máximo = fuerza. Muy lejos puede ser oportunidad o señal de problemas."],
    ["rev_neta", "Analistas que suben vs. bajan estimaciones (30 días)", (v, x) => `${x.rev_sube ?? 0} ↑ · ${x.rev_baja ?? 0} ↓`, mayor(0.3, -0.3), "Cuántos analistas subieron y cuántos bajaron su estimación de ganancias en el último mes."],
  ] },
  { k: "mer", t: "Analistas y accionistas", d: "¿Qué esperan los analistas y cómo trata la empresa a sus accionistas?", m: [
    ["potencial", "Potencial al precio objetivo", pcs, mayor(0.15, 0), "Distancia entre el precio de hoy y el precio objetivo promedio de los analistas."],
    ["recomendacion_num", "Recomendación promedio", (x) => nf(x, 1) + " / 5", menor(2, 3.2), "1 = compra fuerte · 3 = mantener · 5 = venta fuerte."],
    ["ret_accionista", "Retorno al accionista (dividendos + recompras)", pct, mayor(0.04, 0), "Plata que la empresa devolvió a sus accionistas en el último año, sobre lo que vale en bolsa."],
    ["insider_neto", "Compras netas de los directivos (6 meses)", pcs, (v) => (v == null ? null : v > 0 ? "g" : v <= -0.1 ? "r" : "y"), "Si los que manejan la empresa compran acciones con su plata, es buena señal. Vender es más común (cobran en acciones) y pesa menos."],
    ["short", "Acciones vendidas en corto", pct, menor(0.03, 0.1), "Mucho corto indica que muchos apuestan a la baja."],
    ["beta", "Beta (volatilidad vs. mercado)", (x) => nf(x, 2), (v) => (v == null ? null : v <= 1.2 ? "g" : v >= 1.8 ? "r" : "y"), "Mayor a 1: se mueve más que el mercado (sube y baja más fuerte)."],
  ] },
  { k: "div", t: "Dividendos", d: "¿Reparte ganancias y es sostenible? (se muestra, no suma ni resta)", m: [
    ["rend_dividendo_x", "Rendimiento por dividendo", pct, (v) => (v == null ? null : v >= 0.02 ? "g" : v > 0 ? "y" : "n"), "Dividendo anual sobre el precio."],
    ["payout", "Payout (parte de la ganancia repartida)", pct, (v) => (v == null || v === 0 ? null : v <= 0.6 ? "g" : v >= 0.9 ? "r" : "y"), "Si reparte más del 90 % de lo que gana, el dividendo puede estar en riesgo."],
  ] },
];
// en bancos y aseguradoras estas métricas no se leen igual: se muestran pero no se puntúan
const NO_FIN = ["roic", "margen_bruto", "margen_fcf", "calidad_ganancias", "fcf_yield", "ev_ebitda", "deuda_ebitda", "cobertura", "altman", "liquidez_corriente"];
const PUNTOS = { g: 1, y: 0.5, r: 0 };
const ETIQ = { g: "Bueno", y: "Normal", r: "Débil", n: "—" };

const SECTORES = { "Technology": "Tecnología", "Communication Services": "Comunicaciones", "Consumer Cyclical": "Consumo discrecional",
  "Consumer Defensive": "Consumo básico", "Healthcare": "Salud", "Financial Services": "Financieras", "Energy": "Energía", "Utilities": "Servicios públicos",
  "Industrials": "Industria", "Basic Materials": "Materiales", "Real Estate": "Inmobiliario" };
const PAISES = { "United States": "EE. UU.", "Argentina": "Argentina", "China": "China", "Taiwan": "Taiwán", "Uruguay": "Uruguay", "Brazil": "Brasil", "Canada": "Canadá", "Netherlands": "Países Bajos", "Ireland": "Irlanda", "Sweden": "Suecia", "Luxembourg": "Luxemburgo", "Cayman Islands": "Islas Caimán", "United Kingdom": "Reino Unido", "Switzerland": "Suiza" };

const ult = (a, i = 1) => (Array.isArray(a) && a.length >= i ? a[a.length - i] : null);
const ok = (v) => v != null && isFinite(v);

function derivar(f0) {
  // precio en vivo (data912 / Action "Precios en vivo"): se recalculan los múltiplos que dependen del precio
  const V = window.__vivo, pv = V && V.p && f0 && f0.t && V.p[f0.t], p0 = f0 && (f0.precio || f0.precio2);
  const mm0 = !f0 || !f0.moneda_fin || !f0.moneda || f0.moneda_fin === f0.moneda;
  const f = pv && p0 ? (() => { const k = pv / p0, y = { ...f0, precio: pv, vivo: true }, deuda = mm0 && f0.ev != null && f0.capitalizacion != null ? f0.ev - f0.capitalizacion : null;
    ["per", "per_fwd", "peg", "peg2", "p_vl", "p_ventas"].forEach((c) => { if (f0[c] != null) y[c] = f0[c] * k; });
    if (f0.capitalizacion != null) { y.capitalizacion = f0.capitalizacion * k; if (deuda != null) { y.ev = y.capitalizacion + deuda; ["ev_ebitda", "ev_ventas"].forEach((c) => { if (f0[c] != null && f0.ev) y[c] = f0[c] * (y.ev / f0.ev); }); } }
    if (f0.max_52s != null && pv > f0.max_52s) y.max_52s = pv; if (f0.min_52s != null && pv < f0.min_52s) y.min_52s = pv;
    return y; })() : f0;
  const x = { ...f };
  const p = (x.precio = f.precio || f.precio2);
  // si los balances están en otra moneda que la acción (ADR de Taiwán, China, Brasil…) los cocientes con la capitalización no sirven
  const mismaMoneda = !f.moneda_fin || !f.moneda || f.moneda_fin === f.moneda;
  if (!mismaMoneda) { x.p_ventas = null; x.ev_ebitda = null; x.ev_ventas = null; } // Yahoo los calcula mezclando monedas (TSM: 0,4 en vez de 12)
  x.peg = f.peg ?? f.peg2;
  x.deuda_pn_x = f.deuda_pn != null ? f.deuda_pn / 100 : null;
  x.margen_fcf = f.fcf != null && f.ventas ? f.fcf / f.ventas : null;
  x.caja_neta = mismaMoneda && f.caja != null && f.deuda != null ? f.caja - f.deuda : null;
  x.deuda_ebitda = f.deuda != null && f.ebitda > 0 ? (f.deuda - (f.caja || 0)) / f.ebitda : null;
  x.potencial = f.objetivo_medio && p ? f.objetivo_medio / p - 1 : null;
  // Yahoo cambió el formato del rendimiento por dividendo (a veces 0,5 = 0,5 %)
  x.rend_dividendo_x = f.dividendo_anual && p ? f.dividendo_anual / p : f.rend_dividendo == null ? null : f.rend_dividendo / 100;
  x.crec_eps_fwd = f.eps > 0 && f.eps_fwd ? f.eps_fwd / f.eps - 1 : null;
  x.fcf_yield = mismaMoneda && f.fcf != null && f.capitalizacion > 0 ? f.fcf / f.capitalizacion : null;
  x.regla40 = f.crec_ventas != null && x.margen_fcf != null ? f.crec_ventas + x.margen_fcf : null;
  const A = f.anual || {}, B = f.balance || {}, F = f.flujos || {};
  const v = A.ventas ? A.ventas.filter((a) => a != null && a > 0) : [];
  x.crec_ventas_3a = v.length >= 3 ? Math.pow(v[v.length - 1] / v[0], 1 / (v.length - 1)) - 1 : null;
  // ROIC = ganancia operativa después de impuestos ÷ (patrimonio + deuda − caja)
  const op = ult(A.operativo), pn = ult(B.pn), tasa0 = ult(A.tasa_impuesto), tasa = ok(tasa0) && tasa0 >= 0 && tasa0 <= 0.5 ? tasa0 : 0.21;
  const ic = ok(pn) ? pn + (ult(B.deuda) || 0) - (ult(B.caja) || 0) : null;
  x.roic = ok(op) && ic > 0 ? (op * (1 - tasa)) / ic : null;
  const ne = ult(A.neto), fo = ult(F.flujo_operativo);
  x.calidad_ganancias = ok(fo) && ne > 0 ? fo / ne : null;
  x.sbc_ventas = ok(ult(F.sbc)) && ult(v) ? ult(F.sbc) / ult(v) : null;
  const mo = (i) => (ok(ult(A.operativo, i)) && ult(A.ventas, i) > 0 ? ult(A.operativo, i) / ult(A.ventas, i) : null);
  x.exp_margen = ok(mo(1)) && ok(mo(2)) ? mo(1) - mo(2) : null;
  const int = ult(A.intereses);
  x.cobertura = ok(op) && ok(int) && Math.abs(int) > 0 ? op / Math.abs(int) : null;
  const sh = B.acciones && B.acciones.filter(ok).length >= 2 ? B.acciones.filter(ok) : A.acciones_dil ? A.acciones_dil.filter(ok) : [];
  x.dilucion = sh.length >= 2 && ult(sh, 2) > 0 ? ult(sh) / ult(sh, 2) - 1 : null;
  x.rev_eps = f.rev_eps_1a ?? f.rev_eps_0a ?? null;
  x.rev_neta = (f.rev_sube || 0) + (f.rev_baja || 0) > 0 ? ((f.rev_sube || 0) - (f.rev_baja || 0)) / ((f.rev_sube || 0) + (f.rev_baja || 0)) : null;
  x.vs200 = p && f.media_200 ? p / f.media_200 - 1 : null;
  x.vs50 = p && f.media_50 ? p / f.media_50 - 1 : null;
  x.dist_max = p && f.max_52s ? p / f.max_52s - 1 : null;
  const dv = ult(F.dividendos), rc = ult(F.recompras);
  x.ret_accionista = mismaMoneda && f.capitalizacion > 0 && (ok(dv) || ok(rc)) ? (Math.abs(dv || 0) + Math.abs(rc || 0)) / f.capitalizacion : null;
  // Altman Z (empresas no financieras)
  const ta = ult(B.activos), tl = ult(B.pasivos), wc = ok(ult(B.activo_corriente)) && ok(ult(B.pasivo_corriente)) ? ult(B.activo_corriente) - ult(B.pasivo_corriente) : null;
  x.altman = mismaMoneda && ta > 0 && tl > 0 && ok(wc) && ok(ult(B.ganancias_retenidas)) && ok(op) && f.capitalizacion > 0 && ult(v)
    ? 1.2 * wc / ta + 1.4 * ult(B.ganancias_retenidas) / ta + 3.3 * op / ta + 0.6 * f.capitalizacion / tl + ult(v) / ta : null;
  PIO_TXT = ""; x.piotroski = piotroski(A, B, F); x.pio_txt = PIO_TXT;
  return x;
}

// Piotroski F-Score: 9 pruebas, comparando el último año con el anterior
let PIO_TXT = "";
function piotroski(A, B, F) {
  const r = (a, i) => ult(a, i), d = (a, b) => (ok(a) && ok(b) && b !== 0 ? a / b : null);
  const T = [];
  const ne = r(A.neto, 1), fo = r(F.flujo_operativo, 1), ta1 = r(B.activos, 1), ta2 = r(B.activos, 2);
  T.push(ok(ne) ? ne > 0 : null);
  T.push(ok(fo) ? fo > 0 : null);
  const roa1 = d(ne, ta1), roa2 = d(r(A.neto, 2), ta2); T.push(ok(roa1) && ok(roa2) ? roa1 > roa2 : null);
  T.push(ok(fo) && ok(ne) ? fo > ne : null);
  const lev1 = d(r(B.deuda_lp, 1) ?? r(B.deuda, 1), ta1), lev2 = d(r(B.deuda_lp, 2) ?? r(B.deuda, 2), ta2); T.push(ok(lev1) && ok(lev2) ? lev1 <= lev2 : null);
  const cr1 = d(r(B.activo_corriente, 1), r(B.pasivo_corriente, 1)), cr2 = d(r(B.activo_corriente, 2), r(B.pasivo_corriente, 2)); T.push(ok(cr1) && ok(cr2) ? cr1 > cr2 : null);
  const s1 = r(B.acciones, 1) ?? r(A.acciones_dil, 1), s2 = r(B.acciones, 2) ?? r(A.acciones_dil, 2); T.push(ok(s1) && ok(s2) ? s1 <= s2 * 1.005 : null);
  const gm1 = d(r(A.bruto, 1), r(A.ventas, 1)), gm2 = d(r(A.bruto, 2), r(A.ventas, 2)); T.push(ok(gm1) && ok(gm2) ? gm1 > gm2 : null);
  const at1 = d(r(A.ventas, 1), ta1), at2 = d(r(A.ventas, 2), ta2); T.push(ok(at1) && ok(at2) ? at1 > at2 : null);
  const hechas = T.filter((z) => z !== null);
  if (hechas.length < 7) return null;
  const pasa = hechas.filter(Boolean).length;
  PIO_TXT = hechas.length === 9 ? `${pasa} / 9` : `${pasa} de ${hechas.length}`; // con pruebas faltantes no se inventa el /9
  return Math.round((pasa / hechas.length) * 9);
}

// posición dentro de su sector (0 = la peor, 1 = la mejor), con los percentiles 10-25-50-75-90 de la base ampliada
function percentil(v, q) {
  if (!ok(v) || !q) return null;
  const P = [0.1, 0.25, 0.5, 0.75, 0.9], Q = q.slice(0, 5);
  if (v <= Q[0]) return 0.05; if (v >= Q[4]) return 0.95;
  for (let i = 0; i < 4; i++) if (v <= Q[i + 1]) return P[i] + ((P[i + 1] - P[i]) * (v - Q[i])) / ((Q[i + 1] - Q[i]) || 1);
  return 0.5;
}

function evaluar(x, sector, SEC) {
  const fin = /financ/i.test(sector || "");
  const ref = SEC && SEC.s && (SEC.s[sector] || null);
  return CATS.map((cat) => {
    const filas = cat.m.map(([k, l, fmt, regla, h, dir]) => {
      const v = x[k];
      let c = regla(v), pts = c && c !== "n" ? PUNTOS[c] : null, rel = null;
      if (pts != null && dir && ref && ref[k] && !(["per", "per_fwd", "ev_ebitda"].includes(k) && v <= 0)) {
        const pc = percentil(v, ref[k]);
        if (pc != null) { rel = dir === "+" ? pc : 1 - pc; pts = 0.5 * pts + 0.5 * rel; c = pts >= 0.67 ? "g" : pts <= 0.33 ? "r" : "y"; }
      }
      if (fin && NO_FIN.includes(k)) { c = v == null ? null : "n"; pts = null; }
      return { k, l, v, txt: v == null ? "—" : k === "rev_neta" || k === "piotroski" ? fmt(v, x) : fmt(v), c, pts, rel, h };
    });
    const ev = filas.filter((f) => f.pts != null);
    return { ...cat, filas, n: ev.length, score: ev.length >= 2 ? Math.round((ev.reduce((s, f) => s + f.pts, 0) / ev.length) * 100) : null };
  });
}

// puntaje total ponderado. Los dividendos se muestran pero no suman ni restan: muchas empresas buenas no pagan.
const PESOS = { cal: 0.25, val: 0.25, cre: 0.2, sol: 0.15, mom: 0.1, mer: 0.05, div: 0 };
function totalDe(cats) {
  let s = 0, w = 0; cats.forEach((c) => { const p = PESOS[c.k] ?? 0; if (c.score != null && p) { s += c.score * p; w += p; } });
  return w >= 0.5 ? Math.round(s / w) : null;
}
const colorScore = (s) => (s == null ? "var(--mut)" : s >= 65 ? "var(--pos)" : s >= 45 ? "var(--warn)" : "var(--neg)");
const nota = (s) => (s == null ? "—" : s >= 80 ? "A" : s >= 65 ? "B" : s >= 50 ? "C" : s >= 35 ? "D" : "E");
const textoScore = (s) => (s == null ? "Sin datos" : s >= 80 ? "Excelente" : s >= 65 ? "Sólida" : s >= 50 ? "Aceptable" : s >= 35 ? "Floja" : "Débil");

// ---------- valor intrínseco: tres métodos independientes y su mediana ----------
function valorRazonable(x, f, SEC) {
  const p = x.precio; if (!p) return null;
  // crecimiento: la mediana de los datos razonables (un salto de +668 % en la ganancia esperada no sirve para proyectar)
  const g0 = [x.crec_eps_fwd, x.crec_ventas_3a, f.crec_ventas].filter((v) => ok(v) && Math.abs(v) < 1).sort((a, b) => a - b);
  const gm = g0.length ? (g0.length % 2 ? g0[(g0.length - 1) / 2] : (g0[g0.length / 2 - 1] + g0[g0.length / 2]) / 2) : 0.05;
  const g = Math.max(-0.05, Math.min(0.25, gm));
  const M = [];
  // 1) por ganancias: ganancia esperada × un P/E justo según su crecimiento (y el de su sector)
  if (f.eps_fwd > 0) {
    let pe = Math.max(10, Math.min(28, 10 + 80 * Math.max(g, 0))); // se aplica a la ganancia esperada: el techo es más bajo
    const ref = SEC && SEC.s && SEC.s[f.sector] && SEC.s[f.sector].per_fwd;
    if (ref) pe = (pe + Math.max(8, Math.min(40, ref[2]))) / 2;
    M.push({ k: "Por ganancias", d: `ganancia esperada × P/E justo de ${nf(pe, 1)}`, v: f.eps_fwd * pe });
  }
  // 2) flujo de caja descontado a 10 años (el crecimiento se va frenando hasta el 3 %; después crece 2,5 % para siempre)
  if (x.fcf_yield > 0) {
    const r = Math.max(0.075, Math.min(0.12, 0.085 + 0.02 * ((f.beta || 1) - 1))), g1 = Math.max(0, Math.min(0.2, g));
    let k = 1, s = 0;
    for (let i = 1; i <= 10; i++) { k *= 1 + g1 + ((0.03 - g1) * (i - 1)) / 9; s += k / Math.pow(1 + r, i); }
    s += (k * 1.025) / (r - 0.025) / Math.pow(1 + r, 10);
    M.push({ k: "Flujo de caja descontado", d: `tasa ${nf(r * 100, 1)} %, crecimiento inicial ${nf(g1 * 100, 0)} %`, v: p * x.fcf_yield * s });
  }
  // 3) consenso de los analistas
  if (f.objetivo_medio && (f.analistas || 0) >= 3) M.push({ k: "Analistas", d: `promedio de ${f.analistas} analistas`, v: f.objetivo_medio });
  const V = M.map((m) => m.v).filter((v) => v > 0).sort((a, b) => a - b);
  if (!V.length) return null;
  // con tres métodos, la mediana; con dos, el más bajo (prudente); con uno, ese
  const vr = V.length === 3 ? V[1] : V[0];
  // margen de seguridad = cuánto más barato que su valor cotiza (1 − precio / valor); potencial = cuánto podría subir
  return { metodos: M, vr, lo: V[0], hi: V[V.length - 1], mos: 1 - p / vr, pot: vr / p - 1, disp: V.length > 1 ? (V[V.length - 1] - V[0]) / vr : null };
}

// ---------- decisión: ¿comprar, esperar o evitar? (reglas, sin IA) ----------
function decidir(x, f, cats, total, VR) {
  const C = Object.fromEntries(cats.map((c) => [c.k, c.score]));
  const fin = /financ/i.test(f.sector || ""), mos = VR ? VR.mos : null, tend = x.vs200;
  const cobertura = cats.filter((c) => PESOS[c.k]).reduce((s, c) => s + c.n, 0) / cats.filter((c) => PESOS[c.k]).reduce((s, c) => s + c.filas.length, 0);
  const conv = total == null ? "Baja" : cobertura >= 0.7 && (VR?.disp ?? 1) < 0.6 ? "Alta" : cobertura >= 0.5 ? "Media" : "Baja";
  const p = x.precio, compra = VR ? VR.vr * 0.85 : null;
  let d;
  if (total == null) d = { t: "Sin datos suficientes", c: "n", ic: "·", d: "Faltan datos para dar una opinión confiable." };
  else if ((C.sol != null && C.sol < 30) || (!fin && x.altman != null && x.altman < 1.8 && (C.cal ?? 0) < 55))
    d = { t: "Evitar por ahora", c: "r", ic: "✕", d: "La salud financiera está floja: si el negocio tiene un mal año puede tener problemas para pagar sus deudas." };
  else if ((C.cal ?? 50) < 40 && (C.cre ?? 50) < 40)
    d = { t: "Evitar por ahora", c: "r", ic: "✕", d: "El negocio gana poco y no crece. Aunque parezca barata, puede ser una trampa de valor." };
  else if (total >= 65 && mos != null && mos >= 0.1 && (tend == null || tend > -0.03))
    d = { t: "Comprar", c: "g", ic: "▲", d: `Buen negocio, sano y creciendo, que cotiza ${pc0(mos)} por debajo de su valor intrínseco, y el mercado ya acompaña.` };
  else if (total >= 60 && mos != null && mos >= 0 && tend != null && tend <= -0.03)
    d = { t: "Esperar confirmación", c: "y", ic: "◷", d: `Los números son buenos y el precio es razonable, pero la acción está en tendencia bajista. Conviene esperar que recupere la media de 200 días (${M(f.media_200)}) o entrar de a poco.` };
  else if (total >= 60 && mos != null && mos >= -0.05)
    d = { t: "Comprar de a poco", c: "g", ic: "◑", d: "Buena empresa a un precio cercano a lo que vale. Tiene sentido entrar en partes, para promediar si baja." };
  else if (total >= 55 && mos != null && mos < -0.05)
    d = { t: "Esperar mejor precio", c: "y", ic: "◷", d: `Muy buen negocio, pero hoy está ${pc0(VR.pot < 0 ? x.precio / VR.vr - 1 : 0)} por encima de su valor intrínseco: el precio ya descuenta mucho de lo bueno.` };
  else if (total >= 55)
    d = { t: "Interesante", c: "y", ic: "◐", d: mos == null ? "Tiene más cosas a favor que en contra, pero no hay datos suficientes para estimar su valor intrínseco."
      : tend != null && tend <= -0.03 ? `Tiene más cosas a favor que en contra y cotiza ${pc0(mos)} por debajo de su valor intrínseco, pero está en tendencia bajista: conviene esperar que se estabilice.`
      : "Tiene más cosas a favor que en contra; vale la pena mirarla con más detalle antes de decidir." };
  else d = { t: "Seguir de cerca", c: "y", ic: "◐", d: "Tiene puntos a favor y en contra: no hay una señal clara para comprar ni para descartarla." };
  // balance cerca: mejor esperar el resultado
  // fecha del balance: si el último ya pasó, Yahoo corre balance_ini al próximo; se comparan días de calendario
  const hoyD = new Date().toISOString().slice(0, 10), diaDe = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
  const ts = f.balance_ts, ini = f.balance_ini, bal = ts && diaDe(ts) <= hoyD && (!ini || ts > ini || diaDe(ini) < hoyD) ? ts : (ini && diaDe(ini) >= hoyD ? ini : ts || ini);
  const dias = bal ? Math.round((new Date(diaDe(bal) + "T12:00:00Z") - new Date(hoyD + "T12:00:00Z")) / 864e5) : null;
  let aviso = null;
  if (dias != null && dias >= 0 && dias <= 10) { aviso = `Presenta su balance ${dias === 0 ? "hoy" : dias === 1 ? "mañana" : "en " + dias + " días"} (${fechaTs(bal)}): el precio puede moverse fuerte. Si vas a comprar, considerá esperar el resultado.`; if (d.t === "Comprar") d = { ...d, t: "Comprar de a poco" }; }
  else if (dias != null && dias < 0 && dias >= -7 && f.actualizado && f.actualizado < new Date(bal * 1000).toISOString().slice(0, 10)) aviso = `Presentó su balance el ${fechaTs(bal)}; los números de esta ficha se actualizan en las próximas horas.`;
  return { ...d, conv, compra: compra && p && compra < p ? compra : null, aviso, dias };
}
const pc0 = (x) => nf(Math.abs(x * 100), 0) + " %";
const fechaTs = (s) => { const d = new Date(s * 1000); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
function barras(titulo, fechas, serieA, nomA, serieB, nomB, anual) {
  if (!fechas || !serieA) return "";
  // se descartan los períodos que Yahoo todavía no tiene cargados
  const ok = fechas.map((_, i) => serieA[i] != null);
  fechas = fechas.filter((_, i) => ok[i]); serieA = serieA.filter((_, i) => ok[i]); if (serieB) serieB = serieB.filter((_, i) => ok[i]);
  const vals = serieA.concat(serieB || []).filter((v) => v != null);
  if (!vals.length) return "";
  const mx = Math.max(...vals.map(Math.abs)) || 1, H = 120;
  const lab = (d) => (anual ? d.slice(0, 4) : `T${Math.floor((+d.slice(5, 7) - 1) / 3) + 1} ${d.slice(2, 4)}`);
  const cols = fechas.map((d, i) => {
    const a = serieA[i], b = serieB ? serieB[i] : null, ga = i > 0 && serieA[i - 1] ? a / serieA[i - 1] - 1 : null;
    const bar = (v, cl) => (v == null ? `<i class="fb-v" style="height:2px;opacity:.3"></i>` : `<i class="fb-v ${cl} ${v < 0 ? "neg-b" : ""}" style="height:${Math.max(3, (Math.abs(v) / mx) * H)}px" title="${corto(v)}"></i>`);
    return `<div class="fb-c"><div class="fb-bars">${bar(a, "a")}${serieB ? bar(b, "b") : ""}</div><div class="fb-l">${lab(d)}</div><div class="fb-g ${ga == null ? "" : ga >= 0 ? "pos" : "neg"}">${ga == null ? "&nbsp;" : pcs(ga, 0)}</div></div>`;
  }).join("");
  return `<div class="fb"><div class="fb-h"><b>${esc(titulo)}</b><span class="legend"><span><i style="background:var(--blue)"></i>${esc(nomA)}</span>${serieB ? `<span><i style="background:var(--accent)"></i>${esc(nomB)}</span>` : ""}</span></div><div class="fb-row">${cols}</div><p class="note">El % debajo de cada ${anual ? "año" : "trimestre"} es la variación de ${esc(nomA.toLowerCase())} contra el período anterior.</p></div>`;
}

function tabla(titulo, t, filas) {
  if (!t || !t.fechas) return "";
  const rows = filas.filter(([k]) => t[k]).map(([k, l]) => `<tr><td>${esc(l)}</td>${t[k].map((v) => `<td class="n ${v < 0 ? "neg" : ""}">${corto(v)}</td>`).join("")}</tr>`).join("");
  return rows ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="${esc(titulo)}"><table class="mtab ft"><thead><tr><th>${esc(titulo)}</th>${t.fechas.map((d) => `<th class="n">${d.slice(0, 4)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div><p class="note">En ${ARS ? "pesos" : "US$"}. M = millones; mil M = miles de millones.</p>` : "";
}


const cache = new Map();
let descs = null, SEC = undefined;
const RAMA = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
async function sectores() {
  if (SEC === undefined) { try { const r = await fetch(RAMA + "sectores.json"); SEC = r.ok ? await r.json() : null; } catch (e) { SEC = null; } }
  return SEC;
}
async function datos(t, base = "data/") {
  const ck = base + t; // la misma acción puede estar en data/ o en la base ampliada (rama datos)
  if (!cache.has(ck)) {
    const r = await fetch(`${base}fund/${encodeURIComponent(t)}.json${base === "data/" ? "?v=" + new Date().toISOString().slice(0, 10) : ""}`);
    cache.set(ck, r.ok ? await r.json() : null);
  }
  if (descs === null) { try { const r = await fetch("data/descripciones.json"); descs = r.ok ? await r.json() : {}; } catch (e) { descs = {}; } }
  await sectores();
  return cache.get(ck);
}

// puntaje resumido (para el asistente)
export async function puntaje(t, base = "data/") {
  const f = await datos(t, base).catch(() => null);
  if (!f) return null;
  if (f.etf) return { etf: true, nombre: f.nombre || t };
  const x = derivar(f), VR = valorRazonable(x, f, SEC); x.mos = VR ? VR.mos : null; // el margen de seguridad también puntúa en Valuación
  const cats = evaluar(x, f.sector, SEC), total = totalDe(cats), D = decidir(x, f, cats, total, VR);
  const rs = cats.filter((c) => PESOS[c.k]).flatMap((c) => c.filas.filter((r) => r.pts != null && (r.c === "g" || r.c === "r")));
  const pros = rs.filter((r) => r.c === "g").sort((a, b) => b.pts - a.pts).slice(0, 3).map((r) => ({ l: r.l, v: r.txt }));
  const contras = rs.filter((r) => r.c === "r").sort((a, b) => a.pts - b.pts).slice(0, 3).map((r) => ({ l: r.l, v: r.txt }));
  return { nombre: f.nombre || t, sector: SECTORES[f.sector] || f.sector, total, nota: nota(total), texto: textoScore(total), decision: D.t, dc: D.c, desc: D.d, conv: D.conv, compra: D.compra, aviso: D.aviso,
    precio: x.precio, vivo: !!x.vivo, valor: VR && VR.vr, lo: VR && VR.lo, hi: VR && VR.hi, mos: VR && VR.mos, pros, contras, ars: f.moneda === "ARS" || String(t).endsWith(".BA"),
    cats: cats.filter((c) => PESOS[c.k]).map((c) => ({ t: c.t, score: c.score })) };
}

// ---------- valor intrínseco: medidor barata / justa / cara, los números y cada método ----------
function valorCard(t, x, VR, D, kpi) {
  if (!VR) return "";
  const p = x.precio, prem = p / VR.vr - 1, k = Math.max(-0.5, Math.min(0.5, prem)), ang = k * 180; // −50 % → izquierda, +50 % → derecha
  const R = 80, cx = 100, cy = 96, pt = (deg, r = R) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const arco = (d0, d1, col) => { const [x0, y0] = pt(d0), [x1, y1] = pt(d1); return `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${col}" stroke-width="16" fill="none"/>`; };
  const [nx, ny] = pt(ang, R - 22);
  const estado = prem <= -0.2 ? ["Barata", "pos"] : prem <= -0.05 ? ["Algo barata", "pos"] : prem < 0.05 ? ["Precio justo", ""] : prem < 0.2 ? ["Algo cara", "neg"] : ["Cara", "neg"];
  return `<section class="card vrc"><div class="card-h"><div><h2>Valor intrínseco</h2><span class="sub">lo que vale ${esc(t)} según sus números, contra lo que cotiza</span></div><span class="chip">${esc(estado[0])}</span></div>
    <div class="vrc-top">
      <svg class="vrc-g" viewBox="0 0 200 112" role="img" aria-label="${esc(t)} cotiza ${esc(pcs(prem, 0))} ${prem < 0 ? "por debajo" : "por encima"} de su valor intrínseco: ${esc(estado[0].toLowerCase())}">
        ${arco(-90, -54, "var(--pos)")}${arco(-54, -18, "color-mix(in srgb, var(--pos) 55%, var(--warn))")}${arco(-18, 18, "var(--warn)")}${arco(18, 54, "color-mix(in srgb, var(--neg) 55%, var(--warn))")}${arco(54, 90, "var(--neg)")}
        <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="var(--ink)"/>
        <text x="16" y="110" class="vrc-tx">Barata</text><text x="184" y="110" text-anchor="end" class="vrc-tx">Cara</text>
      </svg>
      <div class="vrc-n"><div><span>Cotiza hoy</span><b>${M(p)}</b></div><div><span>Debería valer</span><b class="${VR.vr >= p ? "pos" : "neg"}">${M(VR.vr)}</b><small>rango ${M(VR.lo)} a ${M(VR.hi)}</small></div><div><span>${VR.pot >= 0 ? "Podría subir" : "Tendría que bajar"}</span><b class="${VR.pot >= 0 ? "pos" : "neg"}">${pcs(VR.pot, 0)}</b><small>hasta su valor intrínseco</small></div></div>
    </div>
    <div class="dc-kpi">${kpi}</div>
    <div class="tbl-wrap"><table class="mtab vrc-m"><thead><tr><th>Método</th><th class="n">Valor</th><th class="n">Contra hoy</th></tr></thead><tbody>${VR.metodos.map((m) => `<tr><td><b>${esc(m.k)}</b><small class="sub" style="display:block">${esc(m.d)}</small></td><td class="n">${M(m.v)}</td><td class="n ${m.v >= p ? "pos" : "neg"}">${pcs(m.v / p - 1, 0)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">El valor intrínseco es la mediana de ${VR.metodos.length} métodos independientes. Es una estimación: sirve para comparar, no es un precio objetivo.</p></section>`;
}

// ---------- tarjeta de decisión: veredicto, a favor / en contra, chequeos profesionales ----------
function lectura(t, x, f, cats, total, VR, D) {
  const filas = cats.filter((c) => PESOS[c.k]).flatMap((c) => c.filas.filter((r) => r.c === "g" || r.c === "r").map((r) => ({ ...r, cat: c.t })));
  // una de cada categoría primero, así se ve el panorama completo y no cuatro de lo mismo
  const elegir = (c, k) => { const L = filas.filter((r) => r.c === c).sort((a, b) => (c === "g" ? b.pts - a.pts : a.pts - b.pts)), out = [], cs = new Set(); L.forEach((r) => { if (!cs.has(r.cat) && out.length < k) { cs.add(r.cat); out.push(r); } }); L.forEach((r) => { if (!out.includes(r) && out.length < k) out.push(r); }); return out; };
  const fuertes = elegir("g", 5), debiles = elegir("r", 4);
  // trampas típicas que los números solos no muestran
  if (f.crec_ganancias != null && f.crec_ganancias > 1.5) debiles.push({ c: "r", txt: pcs(f.crec_ganancias, 0), l: "Ganancias que se dispararon: puede ser un pico (sobre todo en negocios cíclicos) y el P/E bajo engañar" });
  if (f.short != null && f.short >= 0.1) debiles.push({ c: "r", txt: pct(f.short), l: "Mucha venta en corto: bastantes inversores apuestan a la baja" });
  // chequeos profesionales
  const fin = /financ/i.test(f.sector || "");
  const chk = [
    x.piotroski != null && { t: "Piotroski F-Score", v: x.pio_txt || `${x.piotroski}/9`, c: x.piotroski >= 7 ? "g" : x.piotroski <= 3 ? "r" : "y", d: x.piotroski >= 7 ? "sus números mejoran año a año" : x.piotroski <= 3 ? "sus números se deterioran" : "sin cambios fuertes" },
    !fin && x.altman != null && { t: "Altman Z", v: nf(x.altman, 1), c: x.altman >= 3 ? "g" : x.altman < 1.8 ? "r" : "y", d: x.altman >= 3 ? "zona segura" : x.altman < 1.8 ? "zona de riesgo" : "zona gris" },
    !fin && x.roic != null && { t: "ROIC vs. costo del capital", v: pct(x.roic, 0), c: x.roic >= 0.12 ? "g" : x.roic < 0.07 ? "r" : "y", d: x.roic >= 0.12 ? "crea valor" : x.roic < 0.07 ? "no cubre lo que cuesta su capital" : "apenas cubre su costo" },
    x.regla40 != null && { t: "Regla del 40", v: pct(x.regla40, 0), c: x.regla40 >= 0.4 ? "g" : x.regla40 < 0.15 ? "r" : "y", d: x.regla40 >= 0.4 ? "crece y genera caja" : "por debajo del 40 %" },
    x.dilucion != null && { t: "Acciones en circulación", v: pcs(x.dilucion, 1), c: x.dilucion <= 0 ? "g" : x.dilucion >= 0.03 ? "r" : "y", d: x.dilucion <= 0 ? "recompra acciones" : "emite acciones nuevas" },
    x.rev_eps != null && { t: "Estimaciones de los analistas", v: pcs(x.rev_eps, 1), c: x.rev_eps >= 0.03 ? "g" : x.rev_eps <= -0.03 ? "r" : "y", d: x.rev_eps >= 0.03 ? "las están subiendo" : x.rev_eps <= -0.03 ? "las están bajando" : "estables" },
  ].filter(Boolean);
  // último balance
  const q = f.trimestral || {}, n = q.fechas ? q.fechas.length : 0, yoy = (k) => (n >= 5 && q[k] && q[k][n - 1] != null && q[k][n - 5] > 0 ? q[k][n - 1] / q[k][n - 5] - 1 : null);
  const tri = n ? `T${Math.floor((+q.fechas[n - 1].slice(5, 7) - 1) / 3) + 1} ${q.fechas[n - 1].slice(0, 4)}` : null, vv = yoy("ventas"), gn = yoy("neto");
  const bal = tri && (vv != null || gn != null) ? `En su último balance (${tri}) ${vv != null ? `vendió <b class="${vv >= 0 ? "pos" : "neg"}">${pcs(vv, 0)}</b> que un año antes` : ""}${vv != null && gn != null ? " y " : ""}${gn != null ? `su ganancia neta ${gn >= 0 ? "creció" : "cayó"} <b class="${gn >= 0 ? "pos" : "neg"}">${pcs(gn, 0)}</b>` : ""}.` : "";
  // noticias de la empresa (las que bajan las Actions, con tono y hora)
  const DD = window.__datos ? window.__datos() : {}, N = ((DD.news && DD.news.tickers && DD.news.tickers[t]) || []).slice(0, 4);
  const pos = N.filter((z) => z.s === "pos").length, neg = N.filter((z) => z.s === "neg").length;
  const notas = N.length ? `<div class="lr-n"><b>Noticias recientes</b> <span class="sub">${pos > neg ? "en general positivas" : neg > pos ? "en general negativas" : "mixtas"}</span><ul>${N.map((z) => { const u = /^https:\/\//.test(z.u || "") ? z.u : null; return `<li><span class="nwl-s ${z.s === "pos" ? "pos" : z.s === "neg" ? "neg" : ""}">${z.s === "pos" ? "▲" : z.s === "neg" ? "▼" : "●"}</span> ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(z.ti)}</a>` : esc(z.ti)} <small class="sub">${esc(z.fu || "")}${window.__hace ? " · " + esc(window.__hace(z.f || "", z.h)) : ""}</small></li>`; }).join("")}</ul></div>` : "";
  const li = (L, cl) => L.map((r) => `<li><span class="fp ${cl}">${esc(r.txt)}</span> ${esc(r.l)}${r.rel != null ? ` <small class="sub">· mejor que el ${Math.round(r.rel * 100)} % de su sector</small>` : ""}</li>`).join("");
  const p = x.precio;
  const kpi = [
    VR && `<div class="dc-k"><span>Margen de seguridad</span><b class="${VR.mos >= 0 ? "pos" : "neg"}">${pcs(VR.mos, 0)}</b><small>${VR.mos >= 0 ? "cotiza por debajo de su valor" : "cotiza por encima de su valor"}</small></div>`,
    `<div class="dc-k"><span>${D.compra ? "Zona de compra" : "Precio de hoy"}</span><b>${D.compra ? "≤ " + M(D.compra) : M(p)}</b><small>${D.compra ? `${pcs(D.compra / p - 1, 0)} desde hoy (15 % bajo su valor)` : x.vivo ? "en vivo" : "último cierre"}</small></div>`,
    `<div class="dc-k"><span>Convicción</span><b>${D.conv}</b><small>${D.conv === "Alta" ? "datos completos y métodos que coinciden" : D.conv === "Media" ? "datos parciales o métodos dispares" : "pocos datos: tomalo con pinzas"}</small></div>`,
  ].filter(Boolean).join("");
  lectura.valor = valorCard(t, x, VR, D, kpi);
  return `<section class="card lr dc lr-${D.c}"><div class="card-h"><div><span class="lbl">Qué hacer con ${esc(t)}</span><h2 class="lr-t"><span class="dc-ic" aria-hidden="true">${D.ic}</span> ${esc(D.t)}</h2></div><span class="chip">Nota ${nota(total)} · ${total ?? "—"}/100</span></div>
    <p class="lr-d sub">${x.vivo ? "Calculado con el precio de ahora. " : ""}El porqué está en el resumen de arriba; acá, el detalle a favor y en contra.</p>
    ${D.aviso ? `<p class="dc-av"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg> ${esc(D.aviso)}</p>` : ""}
    ${VR ? "" : `<div class="dc-kpi">${kpi}</div>`}
    ${fuertes.length || debiles.length ? `<div class="lr-fc">${fuertes.length ? `<div><b class="pos">A favor</b><ul>${li(fuertes, "g")}</ul></div>` : ""}${debiles.length ? `<div><b class="neg">En contra</b><ul>${li(debiles, "r")}</ul></div>` : ""}</div>` : ""}
    ${chk.length ? `<div class="dc-chk">${chk.map((c) => `<div class="dc-c ${c.c}"><span>${esc(c.t)}</span><b>${esc(c.v)}</b><small>${esc(c.d)}</small></div>`).join("")}</div>` : ""}
    ${bal ? `<p class="sub lr-p">${bal}</p>` : ""}${notas}
    <p class="note">Opinión automática armada con reglas (sin IA) a partir de ${cats.filter((c) => PESOS[c.k]).reduce((s, c) => s + c.n, 0)} indicadores, los balances, el precio${SEC ? ", la comparación con su sector" : ""} y las noticias. Es información para analizar, no una recomendación de compra o venta.</p></section>`;
}
// ---------- quién compra y quién vende: directivos (formulario 4 de la SEC) y grandes fondos ----------
function cargo(c) {
  const s = String(c || "");
  return /chief executive|\bceo\b/i.test(s) ? "Director ejecutivo (CEO)" : /chief financial|\bcfo\b/i.test(s) ? "Director financiero (CFO)"
    : /chief operating|\bcoo\b/i.test(s) ? "Director de operaciones" : /chief technology|\bcto\b/i.test(s) ? "Director de tecnología"
    : /beneficial owner|10%/i.test(s) ? "Accionista con más del 10 %" : /general counsel/i.test(s) ? "Jefe legal"
    : /chairman/i.test(s) ? "Presidente del directorio" : /president/i.test(s) ? "Presidente" : /director/i.test(s) ? "Miembro del directorio" : "Directivo";
}
function quienCompra(f) {
  if (f.etf || (!f.ins_res && !f.fondos && !f.fci && f.insiders == null)) return "";
  const R = f.ins_res || null, ops = f.ins_ops || [];
  let lectura = "";
  if (R) {
    if (!R.c && !R.v) lectura = "En el último año los directivos no compraron ni vendieron acciones en el mercado.";
    else if (R.c && R.cv >= R.vv) lectura = `Los directivos <b class="pos">compraron más de lo que vendieron</b>. Suele ser buena señal: nadie conoce mejor la empresa, y compran con su propia plata.`;
    else if (R.c) lectura = "Hubo compras y ventas de directivos. Pesan más las compras: las ventas suelen ser para pagar impuestos o diversificar.";
    else lectura = `Los directivos <b>solo vendieron</b>. Es común (cobran parte del sueldo en acciones y las venden), así que no es una mala señal por sí sola; preocupa más si venden muchos a la vez.`;
  }
  const filaOp = (o) => `<tr><td><b>${esc(o.q)}</b><small class="qcv-c">${esc(cargo(o.c))} · ${esc(o.f.split("-").reverse().join("/"))}</small></td><td class="n"><span class="fp ${o.t === "c" ? "g" : "r"}">${o.t === "c" ? "Compró" : "Vendió"}</span><small class="qcv-c">${o.v ? plata(o.v) : nf(o.n, 0) + " acc."}</small></td></tr>`;
  const fondos = (f.fondos || []).slice(0, 8);
  const filaF = (h) => `<tr><td>${esc(h.n)}</td><td class="n">${h.p != null ? pct(h.p, 2) : "—"}</td><td class="n ${h.d > 0 ? "pos" : h.d < 0 ? "neg" : ""}">${h.d == null ? "—" : (h.d > 0 ? "+" : h.d < 0 ? "−" : "") + nf(Math.abs(h.d) * 100, 1) + "%"}</td></tr>`;
  return `<section class="card qcv"><div class="card-h"><h2>Quién compra y quién vende</h2><span class="sub">directivos y grandes fondos</span></div>
    ${f.insiders != null || f.institucionales != null ? `<div class="vs2"><div><div class="lbl">En manos de directivos</div><div class="mid">${pct(f.insiders)}</div></div><div><div class="lbl">En manos de fondos</div><div class="mid">${pct(f.institucionales)}</div></div></div>` : ""}
    ${R ? `<h3 class="qcv-h">Directivos, últimos 12 meses</h3><div class="qcv-res"><span class="fp g">${R.c} ${R.c === 1 ? "compra" : "compras"}${R.cv ? " · " + plata(R.cv) : ""}</span><span class="fp r">${R.v} ${R.v === 1 ? "venta" : "ventas"}${R.vv ? " · " + plata(R.vv) : ""}</span></div><p class="sub">${lectura}</p>` : ""}
    ${ops.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Compras y ventas de directivos"><table class="mtab qcv-t"><thead><tr><th>Quién y cuándo</th><th class="n">Operación y monto</th></tr></thead><tbody>${ops.slice(0, 8).map(filaOp).join("")}</tbody></table></div>` : ""}
    ${fondos.length ? `<h3 class="qcv-h">Los fondos más grandes que son dueños</h3><div class="tbl-wrap" tabindex="0" role="region" aria-label="Fondos dueños"><table class="mtab qcv-t"><thead><tr><th>Fondo</th><th class="n">De la empresa</th><th class="n">Cambio en el trimestre</th></tr></thead><tbody>${fondos.map(filaF).join("")}</tbody></table></div>` : ""}
    <p class="note">Fuente: lo que directivos y fondos informan a la SEC, el regulador de EE. UU. (formularios 4 y 13F, vía Yahoo Finance). Los fondos informan una vez por trimestre, con hasta 45 días de demora.</p></section>`;
}

export async function renderFundamental(box, t, base = "data/", sinDatos = null) {
  box.innerHTML = `<div class="empty">Cargando los datos de ${esc(t)}…</div>`;
  const f = await datos(t, base).catch(() => null);
  if (!f && sinDatos) { sinDatos(); return; }
  if (!f) { box.innerHTML = `<section class="card"><div class="empty">Todavía no hay datos fundamentales de ${esc(t)}. Se cargan en los próximos días.</div></section>`; return; }
  ARS = f.moneda === "ARS" || String(t).endsWith(".BA");
  const x = derivar(f);
  // "qué hace la empresa": en castellano (la nuestra o la traducida); en inglés solo si la web está en inglés
  const EN = window.LANG === "en";
  const desc = EN ? f.descripcion_en || (descs && descs[t]) || null
    : (descs && descs[t]) || f.descripcion_es || (f.sector ? `${f.nombre || t} es una empresa del sector ${(SECTORES[f.sector] || f.sector).toLowerCase()}${f.pais ? ` con sede en ${PAISES[f.pais] || f.pais}` : ""}.` : null);
  const head = `<section class="card fh"><div class="fh-top"><div><div class="ptk" style="font-size:20px">${esc(f.nombre || t)}</div><div class="sub">${[SECTORES[f.sector] || f.sector, f.industria, PAISES[f.pais] || f.pais].filter(Boolean).map(esc).join(" · ")}</div></div>
    <div class="fh-k"><span>Capitalización <b>${plata(f.capitalizacion || f.activos_etf)}</b></span>${f.empleados ? `<span>Empleados <b>${nf(f.empleados, 0)}</b></span>` : ""}${f.web ? `<span><a href="${esc(/^https?:\/\//.test(f.web) ? f.web : "https://" + f.web)}" target="_blank" rel="noopener noreferrer">Sitio web</a></span>` : ""}</div></div>
    ${desc ? `<p class="fd">${esc(desc)}</p>` : ""}</section>`;

  if (f.etf) {
    const gastos = f.gastos_etf ?? f.gastos_etf2;
    const g = gastos == null ? null : gastos > 0.05 ? gastos / 100 : gastos;
    const fr = (v) => (v == null ? null : Math.abs(v) > 1.5 ? v / 100 : v); // Yahoo a veces da % y a veces fracción
    f.rend_ytd = fr(f.rend_ytd); f.rend_3a = fr(f.rend_3a); f.rend_5a = fr(f.rend_5a); f.rend_etf = fr(f.rend_etf);
    const filas = [["Patrimonio administrado", plata(f.activos_etf), null], ["Gastos anuales", pct(g, 2), g == null ? null : g <= 0.002 ? "g" : g >= 0.007 ? "r" : "y"], ["Rendimiento por dividendos", pct(f.rend_etf), null],
      ["Rendimiento en el año", pcs(f.rend_ytd), f.rend_ytd == null ? null : f.rend_ytd >= 0 ? "g" : "r"], ["Promedio anual 3 años", pcs(f.rend_3a), f.rend_3a == null ? null : f.rend_3a >= 0.07 ? "g" : f.rend_3a <= 0 ? "r" : "y"],
      ["Promedio anual 5 años", pcs(f.rend_5a), f.rend_5a == null ? null : f.rend_5a >= 0.07 ? "g" : f.rend_5a <= 0 ? "r" : "y"], ["Beta", nf(f.beta, 2), null], ["Gestora", esc(f.gestora || "—"), null], ["Categoría", esc(f.categoria || "—"), null]];
    box.innerHTML = head + `<section class="card"><div class="card-h"><h2>Datos del ETF</h2></div><table class="mtab etft">${filas.map(([l, v, c]) => `<tr><td>${l}</td><td class="n">${c ? `<span class="fp ${c}">${v}</span>` : v}</td></tr>`).join("")}</table>
      <p class="note">Es un fondo que replica un índice o una canasta de activos: no tiene ganancias ni balances propios como una empresa.</p></section>`;
    return;
  }

  const VR = valorRazonable(x, f, SEC); x.mos = VR ? VR.mos : null; // el margen de seguridad también puntúa en Valuación
  const cats = evaluar(x, f.sector, SEC), total = totalDe(cats), D = decidir(x, f, cats, total, VR);
  const pil = cats.filter((c) => PESOS[c.k]), nInd = pil.reduce((s, c) => s + c.n, 0);
  // resumen de POR QUÉ tiene esa nota: el veredicto, los pilares que la sostienen y los que la bajan
  const ord = pil.filter((c) => c.score != null).sort((a, b) => b.score - a.score), altos = ord.filter((c) => c.score >= 65).slice(0, 3), bajos = ord.filter((c) => c.score < 45).slice(-3).reverse();
  const resumen = `<div class="fs-res lr-${D.c}"><div class="fs-ver"><span class="dc-ic" aria-hidden="true">${D.ic}</span> <b>${esc(D.t)}</b></div><p>${D.d}</p>
    <p class="sub">${altos.length ? `La sostienen <b>${altos.map((c) => `${esc(c.t.toLowerCase())} (${c.score})`).join(", ")}</b>.` : "Ningún pilar se destaca."} ${bajos.length ? `La bajan <b>${bajos.map((c) => `${esc(c.t.toLowerCase())} (${c.score})`).join(", ")}</b>.` : "Ningún pilar está flojo."}${VR ? ` Según sus números vale ${M(VR.vr)} y cotiza ${M(x.precio)}.` : ""}</p></div>`;
  const score = `<section class="card fs"><div class="fs-main"><div class="fs-ring" style="--p:${total || 0};--c:${colorScore(total)}"><b>${total ?? "—"}</b><span>de 100</span></div>
    <div><div class="lbl">Puntaje fundamental</div><div class="mid" style="color:${colorScore(total)}"><span class="fs-nota" style="border-color:${colorScore(total)}">${nota(total)}</span> ${textoScore(total)}</div><p class="sub">Resume ${nInd} indicadores clásicos y modernos en 6 pilares${SEC && SEC.s && SEC.s[f.sector] ? `, comparando cada uno con las demás empresas de ${esc(SECTORES[f.sector] || f.sector)}` : ""}. Pesan más la calidad del negocio y la valuación (25 % cada una), después el crecimiento (20 %), la solidez (15 %), la tendencia (10 %) y analistas y accionistas (5 %).</p></div></div>
    <div class="fs-cats">${pil.map((c) => `<a class="fs-c" href="#fc-${c.k}"><span>${esc(c.t)} <small>${Math.round(PESOS[c.k] * 100)} %</small></span><div class="bar-t"><i style="width:${c.score ?? 0}%;background:${colorScore(c.score)}"></i></div><b style="color:${colorScore(c.score)}">${c.score ?? "—"}</b></a>`).join("")}</div>
    <p class="note fs-act">${[f.ult_trimestre ? `Último balance: ${fechaTs(f.ult_trimestre)}/${new Date(f.ult_trimestre * 1000).getFullYear()}` : "", f.actualizado ? `datos del ${esc(String(f.actualizado).split("-").reverse().join("/"))}` : "", x.vivo ? "precio en vivo" : "precio de cierre", (f.balance_ini || f.balance_ts) && D.dias != null && D.dias >= 0 ? `próximo balance: ${fechaTs(f.balance_ini || f.balance_ts)}` : ""].filter(Boolean).join(" · ")}</p></section>`;

  const precio = x.precio;
  const r52 = f.max_52s && f.min_52s && precio ? ((precio - f.min_52s) / (f.max_52s - f.min_52s)) * 100 : null;
  const obj = f.objetivo_medio && precio ? `<section class="card"><div class="card-h"><h2>Precio objetivo de los analistas</h2><span class="chip">${f.analistas ? f.analistas + " analistas" : ""}</span></div>
    <div class="vs2"><div><div class="lbl">Precio hoy</div><div class="mid">${M(precio)}</div></div><div><div class="lbl">Objetivo promedio</div><div class="mid ${x.potencial >= 0 ? "pos" : "neg"}">${M(f.objetivo_medio)} <span style="font-size:15px">${pcs(x.potencial)}</span></div></div></div>
    ${f.objetivo_min && f.objetivo_max ? (() => { const lo = Math.min(f.objetivo_min, precio), hi = Math.max(f.objetivo_max, precio), p = (v) => ((v - lo) / (hi - lo || 1)) * 100; return `<div class="tgt"><div class="tgt-b"><span class="tgt-r" style="left:${p(f.objetivo_min)}%;width:${p(f.objetivo_max) - p(f.objetivo_min)}%"></span><i class="tgt-p" style="left:${p(precio)}%" title="Hoy"></i><i class="tgt-m" style="left:${p(f.objetivo_medio)}%" title="Promedio"></i></div><div class="tgt-l"><span>Mínimo ${M(f.objetivo_min)}</span><span>Máximo ${M(f.objetivo_max)}</span></div><div class="legend" style="margin-top:6px"><span><i style="background:var(--ink)"></i>Precio de hoy</span><span><i style="background:var(--accent)"></i>Objetivo promedio</span></div></div>`; })() : ""}
    ${f.recomendacion ? `<p class="sub" style="margin-top:8px">Recomendación de consenso: <span class="fp ${{ strong_buy: "g", buy: "g", hold: "y", underperform: "r", sell: "r" }[f.recomendacion] || "y"}">${esc({ strong_buy: "Compra fuerte", buy: "Compra", hold: "Mantener", underperform: "Por debajo del mercado", sell: "Venta" }[f.recomendacion] || f.recomendacion)}</span></p>` : ""}</section>` : "";

  const rango = r52 != null ? `<section class="card"><div class="card-h"><h2>Precio y medias</h2></div><div class="r52"><span>${M(f.min_52s)}</span><div class="r52b"><i style="left:${Math.max(0, Math.min(100, r52)).toFixed(1)}%"></i></div><span>${M(f.max_52s)}</span></div>
    <p class="sub" style="margin-top:6px">Rango de 52 semanas. ${f.media_50 ? `Media de 50 días: <b class="${precio >= f.media_50 ? "pos" : "neg"}">${M(f.media_50)}</b> (${precio >= f.media_50 ? "precio por encima" : "por debajo"}).` : ""} ${f.media_200 ? `Media de 200 días: <b class="${precio >= f.media_200 ? "pos" : "neg"}">${M(f.media_200)}</b> (${precio >= f.media_200 ? "tendencia de fondo alcista" : "tendencia de fondo bajista"}).` : ""}</p></section>` : "";

  const catsHTML = cats.map((c) => `<details class="card fcat" id="fc-${c.k}"${c.k === "cal" || c.k === "val" ? " open" : ""}><summary class="card-h"><div><h2>${esc(c.t)}</h2><span class="sub">${esc(c.d)}</span></div><span class="fsc" style="color:${colorScore(c.score)};border-color:${colorScore(c.score)}">${c.score ?? "—"}</span></summary>
    <div class="fm">${c.filas.map((r) => `<div class="fm-r"><div><b>${esc(r.l)}</b><small>${esc(r.h)}</small></div><div class="fm-v"><span class="fp ${r.c || "n"}">${r.txt}</span><small>${r.c ? ETIQ[r.c] : "Sin dato"}${r.rel != null ? ` · supera al ${Math.round(r.rel * 100)} % del sector` : ""}</small></div></div>`).join("")}</div></details>`).join("");

  const est = `<section class="card"><div class="card-h"><h2>Estados contables</h2><span class="sub">últimos años</span></div>
    ${barras("Ventas y ganancia neta (anual)", f.anual && f.anual.fechas, f.anual && f.anual.ventas, "Ventas", f.anual && f.anual.neto, "Ganancia neta", true)}
    ${barras("Por trimestre", f.trimestral && f.trimestral.fechas, f.trimestral && f.trimestral.ventas, "Ventas", f.trimestral && f.trimestral.neto, "Ganancia neta", false)}
    ${tabla("Resultados", f.anual, [["ventas", "Ventas"], ["bruto", "Ganancia bruta"], ["operativo", "Resultado operativo"], ["ebitda", "EBITDA"], ["neto", "Ganancia neta"]])}
    ${tabla("Balance", f.balance, [["activos", "Activos"], ["pasivos", "Pasivos"], ["pn", "Patrimonio"], ["caja", "Caja"], ["deuda", "Deuda"]])}
    ${tabla("Flujo de fondos", f.flujos, [["flujo_operativo", "Flujo operativo"], ["capex", "Inversiones (capex)"], ["fcf", "Flujo de caja libre"], ["recompras", "Recompra de acciones"], ["dividendos", "Dividendos pagados"]])}</section>`;

  const qcv = quienCompra(f);
  const lec = lectura(t, x, f, cats, total, VR, D);
  box.innerHTML = head + score.replace('<div class="fs-cats">', resumen + '<div class="fs-cats">') + lec + (lectura.valor || "") + obj + qcv + rango + catsHTML + est +
    `<p class="note" style="margin:14px 2px 0">Datos de Yahoo Finance, actualizados el ${esc(String(f.actualizado || "").split("-").reverse().join("/"))}. Los colores combinan referencias generales con la comparación contra su sector (en bancos y aseguradoras la deuda y la liquidez se leen distinto y no se puntúan). Es información para analizar, no una recomendación de compra o venta.</p>`;
  // los accesos a cada pilar abren su tarjeta (sin tocar la dirección de la página)
  box.querySelectorAll(".fs-c").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); const d = box.querySelector(a.getAttribute("href")); if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); } }));
}
