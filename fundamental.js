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

const CATS = [
  { k: "val", t: "Valuación", d: "¿Está cara o barata respecto de lo que gana?", m: [
    ["per", "P/E (precio / ganancia)", veces, positivo(menor(15, 35)), "Cuántos años de ganancias pagás. Menos de 15 es barato; más de 35, caro."],
    ["per_fwd", "P/E proyectado", veces, positivo(menor(15, 30)), "Igual que el P/E pero con la ganancia esperada para los próximos 12 meses."],
    ["peg", "PEG (P/E ÷ crecimiento)", (x) => nf(x, 2), positivo(menor(1, 2.2)), "Ajusta el P/E por el crecimiento. Menos de 1 suele ser atractivo."],
    ["p_ventas", "Precio / ventas", veces, menor(3, 10), "Cuánto pagás por cada dólar de ventas."],
    ["p_vl", "Precio / valor libros", veces, menor(3, 10), "Precio contra el patrimonio contable."],
    ["ev_ebitda", "EV / EBITDA", veces, positivo(menor(12, 25)), "Valor de la empresa (con deuda) contra su ganancia operativa. Menos de 12 es razonable."],
    ["fcf_yield", "Rendimiento del flujo de caja libre", pct, mayor(0.05, 0.02), "Caja libre que genera por año sobre lo que vale en bolsa. Más de 5 % es atractivo; es como el \"interés\" que te paga el negocio."],
  ] },
  { k: "ren", t: "Rentabilidad", d: "¿Es rentable con lo que vende y con los activos que tiene?", m: [
    ["margen_bruto", "Margen bruto", pct, mayor(0.4, 0.2), "Lo que queda de cada venta después del costo directo."],
    ["margen_operativo", "Margen operativo", pct, mayor(0.15, 0.05), "Lo que queda después de todos los gastos del negocio."],
    ["margen_neto", "Margen neto", pct, mayor(0.1, 0.03), "La ganancia final por cada dólar vendido."],
    ["roe", "ROE (retorno sobre patrimonio)", pct, mayor(0.15, 0.08), "Cuánto gana sobre el capital de los accionistas."],
    ["roa", "ROA (retorno sobre activos)", pct, mayor(0.07, 0.03), "Cuánto gana sobre todo lo que tiene."],
    ["margen_fcf", "Margen de flujo de caja libre", pct, mayor(0.1, 0), "Efectivo que realmente le queda después de invertir, por cada dólar vendido."],
  ] },
  { k: "cre", t: "Crecimiento", d: "¿Está creciendo?", m: [
    ["crec_ventas", "Ventas (interanual)", pcs, mayor(0.1, 0), "Cuánto crecieron las ventas contra el mismo trimestre del año pasado."],
    ["crec_ganancias", "Ganancias (interanual)", pcs, mayor(0.1, 0), "Cuánto crecieron las ganancias contra el año pasado."],
    ["crec_ventas_3a", "Ventas, promedio anual 3 años", pcs, mayor(0.08, 0), "Crecimiento anual compuesto de las ventas en los últimos años."],
    ["crec_eps_fwd", "Ganancia por acción esperada", pcs, mayor(0.1, 0), "Cuánto se espera que crezca la ganancia por acción el próximo año."],
    ["regla40", "Regla del 40 (crecimiento + margen de caja)", pct, mayor(0.4, 0.15), "Suma del crecimiento de ventas y el margen de flujo libre. Más de 40 % es una empresa que crece y a la vez genera caja."],
  ] },
  { k: "sal", t: "Salud financiera", d: "¿Puede pagar lo que debe?", m: [
    ["deuda_pn_x", "Deuda / patrimonio", veces, menor(0.5, 1.5), "Cuánta deuda tiene por cada dólar de patrimonio. Menos de 0,5 es conservador."],
    ["deuda_ebitda", "Deuda neta / EBITDA", veces, (v) => (v == null ? null : v <= 1 ? "g" : v >= 3 ? "r" : "y"), "Cuántos años de ganancia operativa necesita para pagar su deuda neta."],
    ["liquidez_corriente", "Liquidez corriente", veces, mayor(1.5, 1), "Activos de corto plazo contra deudas de corto plazo. Más de 1,5 es cómodo."],
    ["prueba_acida", "Prueba ácida", veces, mayor(1, 0.7), "Como la liquidez, pero sin contar el inventario."],
    ["caja_neta", "Caja neta (caja − deuda)", plata, (v) => (v == null ? null : v >= 0 ? "g" : "y"), "Si es positiva, tiene más plata que deuda."],
  ] },
  { k: "div", t: "Dividendos", d: "¿Reparte ganancias y es sostenible?", m: [
    ["rend_dividendo_x", "Rendimiento por dividendo", pct, (v) => (v == null ? null : v >= 0.02 ? "g" : v > 0 ? "y" : "n"), "Dividendo anual sobre el precio."],
    ["payout", "Payout (parte de la ganancia repartida)", pct, (v) => (v == null || v === 0 ? null : v <= 0.6 ? "g" : v >= 0.9 ? "r" : "y"), "Si reparte más del 90 % de lo que gana, el dividendo puede estar en riesgo."],
  ] },
  { k: "ana", t: "Analistas y mercado", d: "¿Qué esperan los analistas?", m: [
    ["potencial", "Potencial al precio objetivo", pcs, mayor(0.15, 0), "Distancia entre el precio de hoy y el precio objetivo promedio de los analistas."],
    ["recomendacion_num", "Recomendación promedio", (x) => nf(x, 1) + " / 5", menor(2, 3.2), "1 = compra fuerte · 3 = mantener · 5 = venta fuerte."],
    ["beta", "Beta (volatilidad vs. mercado)", (x) => nf(x, 2), (v) => (v == null ? null : v <= 1.2 ? "g" : v >= 1.8 ? "r" : "y"), "Mayor a 1: se mueve más que el mercado."],
    ["short", "Acciones vendidas en corto", pct, menor(0.03, 0.1), "Mucho corto indica que muchos apuestan a la baja."],
  ] },
];
const PUNTOS = { g: 1, y: 0.5, r: 0 };
const ETIQ = { g: "Bueno", y: "Normal", r: "Débil", n: "—" };

const SECTORES = { "Technology": "Tecnología", "Communication Services": "Comunicaciones", "Consumer Cyclical": "Consumo discrecional",
  "Consumer Defensive": "Consumo básico", "Healthcare": "Salud", "Financial Services": "Financieras", "Energy": "Energía", "Utilities": "Servicios públicos",
  "Industrials": "Industria", "Basic Materials": "Materiales", "Real Estate": "Inmobiliario" };
const PAISES = { "United States": "EE. UU.", "Argentina": "Argentina", "China": "China", "Taiwan": "Taiwán", "Uruguay": "Uruguay", "Brazil": "Brasil", "Canada": "Canadá", "Netherlands": "Países Bajos", "Ireland": "Irlanda", "Sweden": "Suecia", "Luxembourg": "Luxemburgo", "Cayman Islands": "Islas Caimán", "United Kingdom": "Reino Unido", "Switzerland": "Suiza" };

function derivar(f0) {
  // precio en vivo (data912 / Action "Precios en vivo"): se recalculan los múltiplos que dependen del precio
  const V = window.__vivo, pv = V && V.p && f0 && f0.t && V.p[f0.t], p0 = f0 && (f0.precio || f0.precio2);
  const f = pv && p0 ? (() => { const k = pv / p0, y = { ...f0, precio: pv, vivo: true }, deuda = (f0.ev != null && f0.capitalizacion != null) ? f0.ev - f0.capitalizacion : null;
    ["per", "per_fwd", "peg", "peg2", "p_vl", "p_ventas"].forEach((c) => { if (f0[c] != null) y[c] = f0[c] * k; });
    if (f0.capitalizacion != null) { y.capitalizacion = f0.capitalizacion * k; if (deuda != null) { y.ev = y.capitalizacion + deuda; ["ev_ebitda", "ev_ventas"].forEach((c) => { if (f0[c] != null && f0.ev) y[c] = f0[c] * (y.ev / f0.ev); }); } }
    if (f0.max_52s != null && pv > f0.max_52s) y.max_52s = pv; if (f0.min_52s != null && pv < f0.min_52s) y.min_52s = pv;
    return y; })() : f0;
  const x = { ...f };
  x.precio = f.precio || f.precio2;
  x.peg = f.peg ?? f.peg2;
  x.deuda_pn_x = f.deuda_pn != null ? f.deuda_pn / 100 : null;
  x.margen_fcf = f.fcf != null && f.ventas ? f.fcf / f.ventas : null;
  x.caja_neta = f.caja != null && f.deuda != null ? f.caja - f.deuda : null;
  x.deuda_ebitda = f.deuda != null && f.ebitda > 0 ? (f.deuda - (f.caja || 0)) / f.ebitda : null;
  x.potencial = f.objetivo_medio && x.precio ? f.objetivo_medio / x.precio - 1 : null;
  // Yahoo cambió el formato del rendimiento por dividendo (a veces 0,5 = 0,5 %)
  x.rend_dividendo_x = f.dividendo_anual && x.precio ? f.dividendo_anual / x.precio : f.rend_dividendo == null ? null : f.rend_dividendo / 100;
  x.crec_eps_fwd = f.eps > 0 && f.eps_fwd ? f.eps_fwd / f.eps - 1 : null;
  x.fcf_yield = f.fcf != null && f.capitalizacion > 0 ? f.fcf / f.capitalizacion : null;
  x.regla40 = f.crec_ventas != null && x.margen_fcf != null ? f.crec_ventas + x.margen_fcf : null;
  const v = f.anual && f.anual.ventas ? f.anual.ventas.filter((a) => a != null && a > 0) : [];
  x.crec_ventas_3a = v.length >= 3 ? Math.pow(v[v.length - 1] / v[0], 1 / (v.length - 1)) - 1 : null;
  return x;
}

function evaluar(x, sector) {
  const fin = /financ/i.test(sector || "") || sector === "Financieras";
  return CATS.map((cat) => {
    const filas = cat.m.map(([k, l, fmt, regla, h]) => {
      let c = regla(x[k]);
      if (fin && ["deuda_pn_x", "deuda_ebitda", "liquidez_corriente", "prueba_acida", "margen_bruto", "ev_ebitda"].includes(k)) c = x[k] == null ? null : "n";
      return { k, l, v: x[k], txt: x[k] == null ? "—" : fmt(x[k]), c, h };
    });
    const ev = filas.filter((f) => f.c && f.c !== "n");
    return { ...cat, filas, score: ev.length ? Math.round((ev.reduce((s, f) => s + PUNTOS[f.c], 0) / ev.length) * 100) : null };
  });
}

// puntaje total ponderado: valuación y rentabilidad 25 %, crecimiento y salud 20 %, analistas 10 %
// (los dividendos se muestran pero no suman ni restan: muchas empresas buenas no pagan)
const PESOS = { val: 0.25, ren: 0.25, cre: 0.2, sal: 0.2, ana: 0.1, div: 0 };
function totalDe(cats) {
  let s = 0, w = 0; cats.forEach((c) => { const p = PESOS[c.k] ?? 0; if (c.score != null && p) { s += c.score * p; w += p; } });
  return w >= 0.5 ? Math.round(s / w) : null;
}
const colorScore = (s) => (s == null ? "var(--mut)" : s >= 67 ? "var(--pos)" : s >= 40 ? "#f5b942" : "var(--neg)");
const textoScore = (s) => (s == null ? "Sin datos" : s >= 75 ? "Sólido" : s >= 60 ? "Bueno" : s >= 40 ? "Aceptable" : "Débil");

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
  return rows ? `<div class="tbl-wrap"><table class="mtab ft"><thead><tr><th>${esc(titulo)}</th>${t.fechas.map((d) => `<th class="n">${d.slice(0, 4)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div><p class="note">En ${ARS ? "pesos" : "US$"}. M = millones; mil M = miles de millones.</p>` : "";
}

const cache = new Map();
let descs = null;
async function datos(t, base = "data/") {
  if (!cache.has(t)) {
    const r = await fetch(`${base}fund/${encodeURIComponent(t)}.json${base === "data/" ? "?v=" + new Date().toISOString().slice(0, 10) : ""}`);
    cache.set(t, r.ok ? await r.json() : null);
  }
  if (descs === null) { try { const r = await fetch("data/descripciones.json"); descs = r.ok ? await r.json() : {}; } catch (e) { descs = {}; } }
  return cache.get(t);
}

// puntaje resumido (para el asistente)
export async function puntaje(t, base = "data/") {
  const f = await datos(t, base).catch(() => null);
  if (!f) return null;
  if (f.etf) return { etf: true, nombre: f.nombre || t };
  const cats = evaluar(derivar(f), f.sector), total = totalDe(cats);
  return { nombre: f.nombre || t, total, texto: textoScore(total), cats: cats.map((c) => ({ t: c.t, score: c.score })) };
}

// ---------- lectura rápida: ¿es oportunidad o no, y por qué? (reglas, sin IA) ----------
function lectura(t, x, f, cats, total) {
  const C = Object.fromEntries(cats.map((c) => [c.k, c.score])), val = C.val, cal = C.ren, cre = C.cre, sal = C.sal;
  const filas = cats.filter((c) => PESOS[c.k]).flatMap((c) => c.filas.filter((r) => r.c === "g" || r.c === "r").map((r) => ({ ...r, cat: c.t })));
  // una de cada categoría primero, así se ve el panorama completo y no cuatro de lo mismo
  const elegir = (c, k) => { const L = filas.filter((r) => r.c === c), out = [], cats2 = new Set(); L.forEach((r) => { if (!cats2.has(r.cat) && out.length < k) { cats2.add(r.cat); out.push(r); } }); L.forEach((r) => { if (!out.includes(r) && out.length < k) out.push(r); }); return out; };
  const fuertes = elegir("g", 4), debiles = elegir("r", 3);
  // trampas típicas que los números solos no muestran
  if (f.crec_ganancias != null && f.crec_ganancias > 1.5) debiles.push({ c: "r", txt: pcs(f.crec_ganancias, 0), l: "Ganancias que se dispararon: puede ser un pico (sobre todo en negocios cíclicos) y el P/E bajo engañar" });
  if (x.precio && f.max_52s && x.precio < f.max_52s * 0.65) debiles.push({ c: "r", txt: pcs(x.precio / f.max_52s - 1, 0), l: "Muy lejos de su máximo de 52 semanas: el mercado puede estar anticipando algo" });
  if (f.short != null && f.short >= 0.1) debiles.push({ c: "r", txt: pct(f.short), l: "Mucha venta en corto: bastantes inversores apuestan a la baja" });
  const negocio = [cal, cre, sal].filter((v) => v != null), calidad = negocio.length ? negocio.reduce((a, b) => a + b, 0) / negocio.length : null;
  let v = { t: "Para seguir de cerca", c: "y", d: "Tiene puntos a favor y en contra: no hay una señal clara para comprar ni para descartarla." };
  if (total == null || calidad == null) v = { t: "Sin datos suficientes", c: "n", d: "Faltan datos para darle una lectura confiable." };
  else if ((sal != null && sal < 30) || (f.margen_operativo != null && f.margen_operativo < 0 && (cre ?? 0) < 50)) v = { t: "Riesgosa", c: "r", d: "Su salud financiera o su rentabilidad están flojas: si las cosas salen mal, puede tener problemas para sostenerse." };
  else if (calidad >= 62 && (val ?? 0) >= 55 && total >= 62) v = { t: "Oportunidad de compra", c: "g", d: "Es un buen negocio, crece, está sano y el precio todavía es razonable para lo que gana." };
  else if (calidad >= 62 && val != null && val < 40) v = { t: "Buena empresa, pero cara", c: "y", d: "El negocio es bueno, pero el precio ya refleja mucho de eso. Conviene esperar una baja o comprar de a poco." };
  else if ((val ?? 0) >= 60 && calidad < 45) v = { t: "Barata, pero con problemas", c: "r", d: "Parece barata, pero el negocio no acompaña: puede ser una trampa de valor (barata por algo)." };
  else if (calidad >= 55 && (val ?? 0) >= 45) v = { t: "Interesante", c: "g", d: "Negocio correcto a un precio aceptable. Vale la pena mirarla con más detalle." };
  // último balance
  const q = f.trimestral || {}, n = q.fechas ? q.fechas.length : 0, yoy = (k) => (n >= 5 && q[k] && q[k][n - 1] != null && q[k][n - 5] > 0 ? q[k][n - 1] / q[k][n - 5] - 1 : null);
  const tri = n ? `T${Math.floor((+q.fechas[n - 1].slice(5, 7) - 1) / 3) + 1} ${q.fechas[n - 1].slice(0, 4)}` : null, vv = yoy("ventas"), gn = yoy("neto");
  const bal = tri && (vv != null || gn != null) ? `En su último balance (${tri}) ${vv != null ? `vendió <b class="${vv >= 0 ? "pos" : "neg"}">${pcs(vv, 0)}</b> que un año antes` : ""}${vv != null && gn != null ? " y " : ""}${gn != null ? `su ganancia neta ${gn >= 0 ? "creció" : "cayó"} <b class="${gn >= 0 ? "pos" : "neg"}">${pcs(gn, 0)}</b>` : ""}.` : "";
  // tendencia del precio
  const p = x.precio, tend = p && f.media_200 ? (p >= f.media_200 ? (f.media_50 && p >= f.media_50 ? "El precio está arriba de sus medias de 50 y 200 días: <b class=\"pos\">tendencia alcista</b>." : "El precio está arriba de la media de 200 días (tendencia de fondo alcista), pero se enfrió en el corto plazo.") : "El precio está debajo de la media de 200 días: <b class=\"neg\">tendencia bajista</b>; conviene esperar que se estabilice.") : "";
  const ana = x.potencial != null && f.analistas ? `Los ${f.analistas} analistas que la siguen ven un precio objetivo ${x.potencial >= 0 ? "arriba" : "abajo"} del actual (<b class="${x.potencial >= 0 ? "pos" : "neg"}">${pcs(x.potencial, 0)}</b>).` : "";
  // noticias de la empresa (las que bajan las Actions, con tono y hora)
  const D = window.__datos ? window.__datos() : {}, N = ((D.news && D.news.tickers && D.news.tickers[t]) || []).slice(0, 4);
  const pos = N.filter((z) => z.s === "pos").length, neg = N.filter((z) => z.s === "neg").length;
  const notas = N.length ? `<div class="lr-n"><b>Noticias recientes</b> <span class="sub">${pos > neg ? "en general positivas" : neg > pos ? "en general negativas" : "mixtas"}</span><ul>${N.map((z) => { const u = /^https:\/\//.test(z.u || "") ? z.u : null; return `<li><span class="nwl-s ${z.s === "pos" ? "pos" : z.s === "neg" ? "neg" : ""}">${z.s === "pos" ? "▲" : z.s === "neg" ? "▼" : "●"}</span> ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(z.ti)}</a>` : esc(z.ti)} <small class="sub">${esc(z.fu || "")}${window.__hace ? " · " + esc(window.__hace(z.f || "", z.h)) : ""}</small></li>`; }).join("")}</ul></div>` : "";
  const li = (L, cl) => L.map((r) => `<li><span class="fp ${cl}">${esc(r.txt)}</span> ${esc(r.l)}</li>`).join("");
  return `<section class="card lr lr-${v.c}"><div class="card-h"><div><span class="lbl">Lectura rápida</span><h2 class="lr-t">${esc(v.t)}</h2></div><span class="chip">${total ?? "—"} / 100</span></div>
    <p class="lr-d">${esc(v.d)}${x.vivo ? " Calculado con el precio de ahora." : ""}</p>
    ${fuertes.length || debiles.length ? `<div class="lr-fc">${fuertes.length ? `<div><b class="pos">A favor</b><ul>${li(fuertes, "g")}</ul></div>` : ""}${debiles.length ? `<div><b class="neg">En contra</b><ul>${li(debiles, "r")}</ul></div>` : ""}</div>` : ""}
    ${[bal, tend, ana].filter(Boolean).map((z) => `<p class="sub lr-p">${z}</p>`).join("")}${notas}
    <p class="note">Lectura automática armada con reglas a partir del puntaje, los balances, el precio y las noticias. No usa IA ni es una recomendación de compra o venta.</p></section>`;
}

export async function renderFundamental(box, t, base = "data/", sinDatos = null) {
  box.innerHTML = `<div class="empty">Cargando los datos de ${esc(t)}…</div>`;
  const f = await datos(t, base).catch(() => null);
  if (!f && sinDatos) { sinDatos(); return; }
  if (!f) { box.innerHTML = `<section class="card"><div class="empty">Todavía no hay datos fundamentales de ${esc(t)}. Se actualizan una vez por semana.</div></section>`; return; }
  ARS = f.moneda === "ARS" || String(t).endsWith(".BA");
  const x = derivar(f);
  const desc = (descs && descs[t]) || null;
  const head = `<section class="card fh"><div class="fh-top"><div><div class="ptk" style="font-size:20px">${esc(f.nombre || t)}</div><div class="sub">${[SECTORES[f.sector] || f.sector, f.industria, PAISES[f.pais] || f.pais].filter(Boolean).map(esc).join(" · ")}</div></div>
    <div class="fh-k"><span>Capitalización <b>${plata(f.capitalizacion || f.activos_etf)}</b></span>${f.empleados ? `<span>Empleados <b>${nf(f.empleados, 0)}</b></span>` : ""}${f.web ? `<span><a href="${esc(/^https?:\/\//.test(f.web) ? f.web : "https://" + f.web)}" target="_blank" rel="noopener noreferrer">Sitio web</a></span>` : ""}</div></div>
    ${desc ? `<p class="fd">${esc(desc)}</p>` : f.descripcion_en ? `<details class="fd-en"><summary>Qué hace la empresa (en inglés)</summary><p>${esc(f.descripcion_en)}</p></details>` : ""}</section>`;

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

  const cats = evaluar(x, f.sector);
  const ev = cats.filter((c) => c.score != null), total = totalDe(cats);
  const score = `<section class="card fs"><div class="fs-main"><div class="fs-ring" style="--p:${total || 0};--c:${colorScore(total)}"><b>${total ?? "—"}</b><span>de 100</span></div>
    <div><div class="lbl">Puntaje fundamental</div><div class="mid" style="color:${colorScore(total)}">${textoScore(total)}</div><p class="sub">Resume ${ev.reduce((s, c) => s + c.filas.filter((r) => r.c && r.c !== "n").length, 0)} indicadores. Pesan más la valuación y la rentabilidad (25 % cada una), después el crecimiento y la salud financiera (20 %) y los analistas (10 %). Verde = bueno, amarillo = normal, rojo = débil.</p></div></div>
    <div class="fs-cats">${cats.map((c) => `<a class="fs-c" href="#fc-${c.k}"><span>${esc(c.t)}</span><div class="bar-t"><i style="width:${c.score ?? 0}%;background:${colorScore(c.score)}"></i></div><b style="color:${colorScore(c.score)}">${c.score ?? "—"}</b></a>`).join("")}</div></section>`;

  const precio = x.precio;
  const r52 = f.max_52s && f.min_52s && precio ? ((precio - f.min_52s) / (f.max_52s - f.min_52s)) * 100 : null;
  const obj = f.objetivo_medio && precio ? `<section class="card"><div class="card-h"><h2>Precio objetivo de los analistas</h2><span class="chip">${f.analistas ? f.analistas + " analistas" : ""}</span></div>
    <div class="vs2"><div><div class="lbl">Precio hoy</div><div class="mid">${M(precio)}</div></div><div><div class="lbl">Objetivo promedio</div><div class="mid ${x.potencial >= 0 ? "pos" : "neg"}">${M(f.objetivo_medio)} <span style="font-size:15px">${pcs(x.potencial)}</span></div></div></div>
    ${f.objetivo_min && f.objetivo_max ? (() => { const lo = Math.min(f.objetivo_min, precio), hi = Math.max(f.objetivo_max, precio), p = (v) => ((v - lo) / (hi - lo || 1)) * 100; return `<div class="tgt"><div class="tgt-b"><span class="tgt-r" style="left:${p(f.objetivo_min)}%;width:${p(f.objetivo_max) - p(f.objetivo_min)}%"></span><i class="tgt-p" style="left:${p(precio)}%" title="Hoy"></i><i class="tgt-m" style="left:${p(f.objetivo_medio)}%" title="Promedio"></i></div><div class="tgt-l"><span>Mínimo ${M(f.objetivo_min)}</span><span>Máximo ${M(f.objetivo_max)}</span></div><div class="legend" style="margin-top:6px"><span><i style="background:var(--ink)"></i>Precio de hoy</span><span><i style="background:var(--accent)"></i>Objetivo promedio</span></div></div>`; })() : ""}
    ${f.recomendacion ? `<p class="sub" style="margin-top:8px">Recomendación de consenso: <span class="fp ${{ strong_buy: "g", buy: "g", hold: "y", underperform: "r", sell: "r" }[f.recomendacion] || "y"}">${esc({ strong_buy: "Compra fuerte", buy: "Compra", hold: "Mantener", underperform: "Por debajo del mercado", sell: "Venta" }[f.recomendacion] || f.recomendacion)}</span></p>` : ""}</section>` : "";

  const rango = r52 != null ? `<section class="card"><div class="card-h"><h2>Precio y medias</h2></div><div class="r52"><span>${M(f.min_52s)}</span><div class="r52b"><i style="left:${Math.max(0, Math.min(100, r52)).toFixed(1)}%"></i></div><span>${M(f.max_52s)}</span></div>
    <p class="sub" style="margin-top:6px">Rango de 52 semanas. ${f.media_50 ? `Media de 50 días: <b class="${precio >= f.media_50 ? "pos" : "neg"}">${M(f.media_50)}</b> (${precio >= f.media_50 ? "precio por encima" : "por debajo"}).` : ""} ${f.media_200 ? `Media de 200 días: <b class="${precio >= f.media_200 ? "pos" : "neg"}">${M(f.media_200)}</b> (${precio >= f.media_200 ? "tendencia de fondo alcista" : "tendencia de fondo bajista"}).` : ""}</p></section>` : "";

  const catsHTML = cats.map((c) => `<section class="card" id="fc-${c.k}"><div class="card-h"><div><h2>${esc(c.t)}</h2><span class="sub">${esc(c.d)}</span></div><span class="fsc" style="color:${colorScore(c.score)};border-color:${colorScore(c.score)}">${c.score ?? "—"}</span></div>
    <div class="fm">${c.filas.map((r) => `<div class="fm-r"><div><b>${esc(r.l)}</b><small>${esc(r.h)}</small></div><div class="fm-v"><span class="fp ${r.c || "n"}">${r.txt}</span><small>${r.c ? ETIQ[r.c] : "Sin dato"}</small></div></div>`).join("")}</div></section>`).join("");

  const est = `<section class="card"><div class="card-h"><h2>Estados contables</h2><span class="sub">últimos años</span></div>
    ${barras("Ventas y ganancia neta (anual)", f.anual && f.anual.fechas, f.anual && f.anual.ventas, "Ventas", f.anual && f.anual.neto, "Ganancia neta", true)}
    ${barras("Por trimestre", f.trimestral && f.trimestral.fechas, f.trimestral && f.trimestral.ventas, "Ventas", f.trimestral && f.trimestral.neto, "Ganancia neta", false)}
    ${tabla("Resultados", f.anual, [["ventas", "Ventas"], ["bruto", "Ganancia bruta"], ["operativo", "Resultado operativo"], ["ebitda", "EBITDA"], ["neto", "Ganancia neta"]])}
    ${tabla("Balance", f.balance, [["activos", "Activos"], ["pasivos", "Pasivos"], ["pn", "Patrimonio"], ["caja", "Caja"], ["deuda", "Deuda"]])}
    ${tabla("Flujo de fondos", f.flujos, [["flujo_operativo", "Flujo operativo"], ["capex", "Inversiones (capex)"], ["fcf", "Flujo de caja libre"], ["recompras", "Recompra de acciones"], ["dividendos", "Dividendos pagados"]])}</section>`;

  box.innerHTML = head + score + lectura(t, x, f, cats, total) + obj + rango + catsHTML + est +
    `<p class="note" style="margin:14px 2px 0">Datos de Yahoo Finance, actualizados el ${esc(String(f.actualizado || "").split("-").reverse().join("/"))}. Los colores usan referencias generales (en bancos y aseguradoras la deuda y la liquidez se leen distinto y no se puntúan). Es información para analizar, no una recomendación de compra o venta.</p>`;
}
