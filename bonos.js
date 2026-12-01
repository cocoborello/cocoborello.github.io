// Renta fija: Globales (ley Nueva York) y Bonares (ley argentina) de la reestructuración 2020.
// Con el precio en vivo calcula TIR, paridad, valor técnico, interés corrido, duration, convexidad,
// flujo de fondos, sensibilidad a la tasa y el calendario de cobros de una cartera armada por el usuario.
//
// Condiciones de emisión (pagan el 9 de enero y el 9 de julio; interés 30/360 sobre el valor residual):
//   29: cupón 1 %; amortiza 10 cuotas iguales desde el 9/1/2025.
//   30: cupón 0,125 % → 0,5 % (jul-21) → 0,75 % (jul-23) → 1,75 % (jul-27); amortiza 4 % el 9/7/2024 y 12 cuotas de 8 % desde el 9/1/2025.
//   35: 0,125 % → 1,125 % (jul-21) → 1,5 % (jul-22) → 3,625 % (jul-23) → 4,125 % (jul-24) → 4,75 % (jul-27) → 5 % (jul-28); 10 cuotas desde el 9/1/2031.
//   38: 0,125 % → 2 % (jul-21) → 3,875 % (jul-22) → 4,25 % (jul-23) → 5 % (jul-24); 22 cuotas desde el 9/7/2027.
//   41: 0,125 % → 2,5 % (jul-21) → 3,5 % (jul-22) → 4,875 % (jul-29); 28 cuotas desde el 9/1/2028.
//   46: 0,125 % → 1,125 % (jul-21) → 1,5 % (jul-22) → 3,625 % (jul-23) → 4,125 % (jul-24) → 4,375 % (jul-27) → 5 % (jul-28); 44 cuotas desde el 9/1/2025.
// Verificado contra los pagos informados (9/1/2026: GD29 0,40 % + 10 %; GD30 0,30 % + 8 %; GD35 2,06 %; GD38 2,5 %; GD41 1,75 %; GD46 1,97 % + 2,27 %).

const ISO = (d) => d.toISOString().slice(0, 10);
const D = (s) => new Date(s + "T12:00:00Z");
function semestres(desde, n) { const out = [], d = D(desde); for (let i = 0; i < n; i++) { out.push(ISO(d)); d.setUTCMonth(d.getUTCMonth() + 6); } return out; }
const cuotas = (desde, n, pct = 100 / n) => semestres(desde, n).map((f) => [f, pct]);

const SERIES = {
  "29": { venc: "2029-07-09", amort: cuotas("2025-01-09", 10), cupon: [["2020-09-04", 0.01]] },
  "30": { venc: "2030-07-09", amort: [["2024-07-09", 4], ...cuotas("2025-01-09", 12, 8)], cupon: [["2020-09-04", 0.00125], ["2021-07-09", 0.005], ["2023-07-09", 0.0075], ["2027-07-09", 0.0175]] },
  "35": { venc: "2035-07-09", amort: cuotas("2031-01-09", 10), cupon: [["2020-09-04", 0.00125], ["2021-07-09", 0.01125], ["2022-07-09", 0.015], ["2023-07-09", 0.03625], ["2024-07-09", 0.04125], ["2027-07-09", 0.0475], ["2028-07-09", 0.05]] },
  "38": { venc: "2038-01-09", amort: cuotas("2027-07-09", 22), cupon: [["2020-09-04", 0.00125], ["2021-07-09", 0.02], ["2022-07-09", 0.03875], ["2023-07-09", 0.0425], ["2024-07-09", 0.05]] },
  "41": { venc: "2041-07-09", amort: cuotas("2028-01-09", 28), cupon: [["2020-09-04", 0.00125], ["2021-07-09", 0.025], ["2022-07-09", 0.035], ["2029-07-09", 0.04875]] },
  "46": { venc: "2046-07-09", amort: cuotas("2025-01-09", 44), cupon: [["2020-09-04", 0.00125], ["2021-07-09", 0.01125], ["2022-07-09", 0.015], ["2023-07-09", 0.03625], ["2024-07-09", 0.04125], ["2027-07-09", 0.04375], ["2028-07-09", 0.05]] },
};
export const serieDe = (t) => { if (SERIES["ON:" + t]) return "ON:" + t; const m = /^(?:GD|AL|AE)(\d{2})/.exec(String(t || "")); return m && SERIES[m[1]] ? m[1] : null; };
export const leyDe = (t) => (SERIES["ON:" + t] ? SERIES["ON:" + t].etiqueta || "obligación negociable" : /^GD/.test(t) ? "Nueva York" : "Argentina");

// obligaciones negociables (data/ons.json, armado con la ficha técnica de BYMA): tasa fija, pagos cada 12/frec meses
// contados hacia atrás desde el vencimiento, amortización según la ficha
function masMeses(iso, n) { const d = D(iso), dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(dia, fin)); return ISO(d); }
export function registrarON(o) {
  if (!o || !o.ok || !o.t || !o.venc || !o.emision || !(o.tasa >= 0) || !o.frec) return false;
  const paso = Math.round(12 / o.frec), fechas = new Set();
  for (let f = o.venc, i = 0; f > o.emision && i < 400; i++, f = masMeses(o.venc, -paso * i)) fechas.add(f);
  (o.amort || []).forEach(([f]) => fechas.add(f));
  SERIES["ON:" + o.t] = { venc: o.venc, amort: o.amort, cupon: [[o.emision, o.tasa]], fechas: [...fechas].sort(), inicio: o.emision, etiqueta: o.etiqueta };
  delete CACHE["ON:" + o.t];
  return true;
}

const tasaEn = (S, inicioPeriodo) => { let r = S.cupon[0][1]; S.cupon.forEach(([f, x]) => { if (f <= inicioPeriodo) r = x; }); return r; };
// 30/360 (convención de estos bonos)
function dias360(a, b) { const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number); return (y2 - y1) * 360 + (m2 - m1) * 30 + (Math.min(d2, 30) - Math.min(d1, 30)); }

// todos los pagos del bono, cada 100 nominales originales: { f, int, am, res (residual antes del pago) }
const CACHE = {};
export function flujos(serie) {
  if (CACHE[serie]) return CACHE[serie];
  const S = SERIES[serie], am = Object.fromEntries(S.amort), out = [];
  let res = 100, prev = S.inicio || "2020-09-04";
  for (const f of S.fechas || semestres("2021-01-09", 60)) {
    if (f > S.venc) break;
    const r = tasaEn(S, prev), int = res * r * dias360(prev, f) / 360, a = am[f] || 0;
    out.push({ f, int, am: a, res, tasa: r });
    res -= a; prev = f;
  }
  return (CACHE[serie] = out);
}

// fecha de liquidación: contado (T+1 hábil)
export function liquidacion(hoy = new Date()) { const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate(), 12)); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return ISO(d); }
const anios = (a, b) => (D(b) - D(a)) / (365 * 864e5);

// valor presente de los flujos futuros a una TIR efectiva anual
function vp(F, liq, y) { return F.reduce((s, x) => s + (x.int + x.am) / Math.pow(1 + y, anios(liq, x.f)), 0); }

// análisis completo de un bono a un precio (cada 100 nominales originales, precio "sucio" como cotiza en BYMA)
export function analizar(t, precio, liq = liquidacion()) {
  const serie = serieDe(t); if (!serie || !(precio > 0)) return null;
  const S = SERIES[serie], todos = flujos(serie), fut = todos.filter((x) => x.f > liq);
  if (!fut.length) return null;
  const ult = todos.filter((x) => x.f <= liq).pop(), desde = ult ? ult.f : S.inicio || "2020-09-04";
  const residual = fut[0].res, tasa = tasaEn(S, desde);
  const corrido = residual * tasa * dias360(desde, liq) / 360, vt = residual + corrido;
  // TIR por bisección
  let lo = -0.5, hi = 3;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (vp(fut, liq, m) > precio) lo = m; else hi = m; }
  const tir = (lo + hi) / 2;
  const pv = fut.map((x) => ({ ...x, t: anios(liq, x.f), v: (x.int + x.am) / Math.pow(1 + tir, anios(liq, x.f)) }));
  const tot = pv.reduce((s, x) => s + x.v, 0), mac = pv.reduce((s, x) => s + x.t * x.v, 0) / tot, mod = mac / (1 + tir);
  const conv = pv.reduce((s, x) => s + x.v * x.t * (x.t + 1), 0) / (tot * Math.pow(1 + tir, 2));
  const vida = fut.reduce((s, x) => s + anios(liq, x.f) * x.am, 0) / residual; // vida promedio del capital
  const cobra = fut.reduce((s, x) => s + x.int + x.am, 0);
  return { t, serie, ley: leyDe(t), precio, liq, residual, tasa, corrido, vt, paridad: precio / vt, tir, mac, mod, conv, vida, venc: S.venc,
    prox: fut[0], fut, cobra, rendCorriente: (residual * tasa) / precio };
}

// precio que corresponde a otra TIR (para la sensibilidad)
export function precioA(t, y, liq = liquidacion()) { const s = serieDe(t); if (!s) return null; return vp(flujos(s).filter((x) => x.f > liq), liq, y); }

// TIR de una cartera: lo que pagás hoy contra todo lo que vas a cobrar
export function tirCartera(posiciones, liq = liquidacion()) {
  const costo = posiciones.reduce((s, p) => s + p.monto, 0); if (!(costo > 0)) return null;
  const F = []; posiciones.forEach((p) => p.a.fut.forEach((x) => F.push({ f: x.f, int: (x.int * p.vn) / 100, am: (x.am * p.vn) / 100 })));
  let lo = -0.5, hi = 3; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (vp(F, liq, m) > costo) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// BOPREAL (Banco Central), especie en dólares MEP (D). Ficha técnica de BYMA:
//   Serie 1 (A, B, C y D): 5 % anual, paga el 30/4 y el 31/10; amortiza 50 % el 30/4/2027 y 50 % el 31/10/2027.
//     Los tramos A, B y C además se pueden rescatar antes en pesos (opción del tenedor); acá se calcula hasta el vencimiento.
//   Serie 4 A: 3 % anual, paga el 30/4 y el 31/10; todo al vencimiento, el 31/10/2028.
export const BOPREAL = [
  ...["A", "B", "C", "D"].map((k) => ({ t: `BP${k}7D`, n: `BOPREAL Serie 1 ${k}`, emision: "2024-04-30", venc: "2027-10-31", tasa: 0.05, frec: 2, amort: [["2027-04-30", 50], ["2027-10-31", 50]], ok: true, etiqueta: "Banco Central (BOPREAL)" })),
  { t: "BPA8D", n: "BOPREAL Serie 4 A", emision: "2025-06-24", venc: "2028-10-31", tasa: 0.03, frec: 2, amort: [["2028-10-31", 100]], ok: true, etiqueta: "Banco Central (BOPREAL)" },
];
BOPREAL.forEach((o) => registrarON(o));

// LECAP / BONCAP (pesos): pagan todo junto al vencimiento. Con el pago final cada 100 nominales y el precio de hoy:
export function letra(l, precio, liq = liquidacion()) {
  const dias = Math.round((D(l.venc) - D(liq)) / 864e5); if (!(dias > 0) || !(precio > 0) || !(l.vf > 0)) return null;
  const r = l.vf / precio;
  return { t: l.t, venc: l.venc, dias, precio, vf: l.vf, tna: (r - 1) * 365 / dias, tea: Math.pow(r, 365 / dias) - 1, tem: Math.pow(r, 30 / dias) - 1, directa: r - 1 };
}
