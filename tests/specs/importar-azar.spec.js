// Pruebas de propiedades del importador (idea de "add-property-based-testing" de aitmpl.com):
// se generan muchos archivos de broker AL AZAR, de los que sabemos la respuesta correcta, y se verifica que
// siempre se cumpla:
//   1. cada activo queda con la cantidad justa (compras − ventas, en acciones de EE. UU.) y nada se inventa;
//   2. el costo de cada compra cuadra con el precio de mercado de ese día (sin importes 10× o 100×);
//   3. volver a importar el mismo archivo con "Agregar" no duplica nada;
//   4. las filas que no son compras ni ventas (depósitos, FCI, cauciones, canceladas, impuestos) no cuentan;
//   5. dividendos, acciones porteñas y bonos van a su lugar;
//   6. la app no tira errores.
// Los archivos cambian de formato en cada caso: separador, números con coma o punto, fechas, nombres de columnas,
// orden de columnas, comillas, BOM, renglones de total, ticker escrito de varias formas, pesos o dólares MEP.
// Semilla fija para que sea repetible; SEMILLA=123 CASOS=200 npx playwright test importar-azar para explorar más.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { abrir, sesion, solapa } = require("./ayuda");

const DATA = path.join(__dirname, "..", "..", "data");
const PR = JSON.parse(fs.readFileSync(path.join(DATA, "precios.json"), "utf8"));
const serie = (f) => Object.fromEntries(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).filter((x) => x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]));
const CCL = serie("ccl.json"), MEP = serie("mep.json");
const SEMILLA = +(process.env.SEMILLA || 20261202), CASOS = +(process.env.CASOS || 36);

// CEDEARs con su ratio real (cuántos CEDEAR = 1 acción de EE. UU.)
const CED = { AAPL: 20, MSFT: 30, KO: 5, NVDA: 24, MELI: 120, TSLA: 15, AMZN: 144, GOOGL: 58, META: 24, JPM: 15, WMT: 18, DIS: 12, XOM: 10, PG: 15, V: 18, NFLX: 48, AMD: 10, PEP: 18, MCD: 24, BABA: 9 };
// acciones argentinas con ADR: se compran en BYMA con su ticker local (PAMP, TGSU2, YPFD…) y su ratio contra el ADR
const LOCALES = { PAM: ["PAMP", 25], TGS: ["TGSU2", 5], YPF: ["YPFD", 1], GGAL: ["GGAL", 10], BMA: ["BMA", 10], CEPU: ["CEPU", 10], SUPV: ["SUPV", 5], LOMA: ["LOMA", 5], EDN: ["EDN", 20], BBAR: ["BBAR", 3], TEO: ["TECO2", 5], IRS: ["IRSA", 10], CRESY: ["CRES", 10], VIST: ["VIST", 3] };
for (const t in LOCALES) CED[t] = LOCALES[t][1];
const tkLocal = (t) => (LOCALES[t] ? LOCALES[t][0] : t);
const fechas = PR.fechas.filter((d) => d >= "2024-02-01" && d <= "2026-11-20" && CCL[d] && MEP[d]);
const cierre = (t, d) => PR.cierres[t][PR.fechas.indexOf(d)];

function azar(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function generar(seed) {
  const R = azar(seed), uno = (L) => L[Math.floor(R() * L.length)], si = (p) => R() < p;
  const fmt = {
    sep: uno([",", ";", "\t", ";"]),
    num: uno(["es", "en", "plano-punto", "plano-coma"]),
    fecha: uno(["d/m/a", "a-m-d", "d/m/aa", "d-m-a", "d/m/a h"]),
    bom: si(0.3), comillas: si(0.5), total: si(0.3), vacias: si(0.3),
    conImporte: si(0.6), conMoneda: si(0.7), estado: si(0.25),
    sinPrecio: si(0.15), signo: si(0.15), reflejos: si(0.35),
    // auditoría de montos exagerados: moneda mal rotulada en todo el archivo, columna precio con el total,
    // columnas de más (comisión, saldo, liquidación), cantidades grandes (separador de miles), dólar cable, dividendos en pesos
    malRot: si(0.12), precioTotal: si(0.12), extra: si(0.4), grande: si(0.3), cable: si(0.3), divPesos: si(0.4),
  };
  if (fmt.sinPrecio) fmt.conImporte = true;
  if (!fmt.conMoneda) fmt.malRot = false;
  if (!fmt.conImporte || fmt.sinPrecio) fmt.precioTotal = false;
  if (fmt.sep === "," && (fmt.num === "es" || fmt.num === "plano-coma" || fmt.num === "en")) fmt.comillas = true;
  const tks = Object.keys(CED).sort(() => R() - 0.5).slice(0, 1 + Math.floor(R() * 4)).filter((t) => PR.cierres[t]);
  const filas = [], modelo = {}, divs = new Set(), divAmt = {};
  const G0 = (m) => m.compras.length ? Math.max(0.1, m.abierta + m.vendida) : 0; // acciones que llegó a tener
  const comision = fmt.conImporte ? 1.006 : 1;
  for (const t of tks) {
    const r = CED[t], n = 1 + Math.floor(R() * 4);
    const ds = Array.from({ length: n }, () => uno(fechas)).sort();
    let tengo = 0;
    for (const d of ds) {
      const us = cierre(t, d); if (!(us > 0)) continue;
      const venta = tengo > 0 && si(0.3);
      const q = venta ? Math.max(1, Math.floor(tengo * (0.3 + R() * 0.7))) : (r * (1 + Math.floor(R() * 6)) + (si(0.3) ? Math.floor(R() * r) : 0)) * (fmt.grande ? 10 + Math.floor(R() * 40) : 1);
      const enCable = fmt.cable && !LOCALES[t] && si(0.4), enMep = !enCable && si(0.35);
      const px = enCable ? us / r : enMep ? (us * CCL[d]) / r / MEP[d] : (us * CCL[d]) / r;
      const suf = enCable ? "C" : enMep ? "D" : "";
      filas.push({ d, tipo: venta ? "V" : "C", t, tkTxt: suf && !fmt.conMoneda ? tkLocal(t) + suf : tkLocal(t), q, px, mon: enCable ? "USC" : enMep ? "USD" : "ARS", imp: q * px * (venta ? 1 / comision : comision) });
      if (fmt.reflejos) filas.push({ d: uno(fechas.filter((x) => x >= d).slice(0, 4)) || d, tipo: "X", txt: venta ? "Egreso de títulos" : "Ingreso de títulos", t: null, tkTxt: enMep && !fmt.conMoneda ? tkLocal(t) + "D" : tkLocal(t), q: venta ? -q : q, px: 0, mon: "ARS", imp: 0 });
      tengo += venta ? -q : q;
      const m = (modelo[t] = modelo[t] || { abierta: 0, vendida: 0, compras: [] });
      if (venta) m.vendida += q / r; else m.compras.push({ d, us });
      m.abierta = tengo / r;
    }
  }
  // acciones de la bolsa porteña y CEDEARs que no están en la base (se buscan al instante en data912, simulado)
  const bonos = {};
  for (const [t, clave, pesos, r] of [["METR", "METR.BA", 2000, 1], ["ZJMA", "ZJMA", 9000, 2]]) {
    if (!si(0.3)) continue;
    const ds = Array.from({ length: 1 + Math.floor(R() * 3) }, () => uno(fechas.filter((d) => d >= "2026-09-01"))).sort();
    let tengo = 0;
    for (const d of ds) {
      const venta = tengo > 0 && si(0.3), q = venta ? Math.max(1, Math.floor(tengo / 2)) : 10 * (1 + Math.floor(R() * 20));
      filas.push({ d, tipo: venta ? "V" : "C", t: clave, tkTxt: t, q, px: pesos, mon: "ARS", imp: q * pesos * (venta ? 1 / comision : comision) });
      tengo += venta ? -q : q;
      const m = (modelo[clave] = modelo[clave] || { abierta: 0, vendida: 0, compras: [] });
      if (venta) m.vendida += q / r; else m.compras.push({ d, us: (pesos / CCL[d]) * r });
      m.abierta = tengo / r;
    }
  }
  // bonos y letras: van a "Tus bonos y ON" (no a la cartera de acciones)
  for (const [t, clave, px, mon] of [["AL30", "AL30D", null, "ARS"], ["GD30D", "GD30D", 50.1, "USD"], ["TX28", "TX28", 1400, "ARS"], ["S29E7", "S29E7", 105.5, "ARS"]]) {
    if (!si(0.25)) continue;
    const d = uno(fechas.filter((x) => x >= "2026-06-01")), q = 100 * (1 + Math.floor(R() * 50));
    const p = px || 49 * MEP[d];
    filas.push({ d, tipo: "C", t: null, bono: clave, tkTxt: t, q, px: p, mon, imp: (q * p) / 100 });
    bonos[clave] = (bonos[clave] || 0) + q;
  }
  // dividendos en dólares de algún activo que se tenga
  const conAcc = Object.keys(modelo).filter((t) => modelo[t].compras.length && PR.cierres[t]);
  if (conAcc.length && si(0.5)) { const t = uno(conAcc), d = uno(fechas.filter((x) => x > modelo[t].compras[0].d)) || null; if (d) {
    // dividendo realista: ~0,3 % del valor de lo que se tiene (como mucho la mitad de un 1 % trimestral)
    const acc = filas.filter((f) => f.t === t && f.d < d && (f.tipo === "C" || f.tipo === "V")).reduce((x, f) => x + (f.tipo === "C" ? 1 : -1) * f.q / CED[t], 0), usd = Math.max(0.01, Math.round(acc * cierre(t, d) * 0.003 * 100) / 100);
    const enPesos = fmt.divPesos && MEP[d];
    filas.push({ d, tipo: "DIV", t, tkTxt: t, q: 0, px: 0, mon: enPesos ? "ARS" : "USD", imp: enPesos ? Math.round(usd * MEP[d] * 100) / 100 : usd }); divs.add(t + "|" + d); divAmt[t + "|" + d] = usd; } }
  // ON / bono / fondo con el nombre de una empresa de la cartera (caso real de Cocos: "ON PAMPA ENERGIA CL.27 (MGCTO)"
  // se leía como 7.000 acciones de PAM). Peor caso: el precio es el del CEDEAR ese día. Nunca puede entrar como acción.
  if (tks.length && si(0.5)) {
    const t = uno(tks), d = uno(fechas), us = cierre(t, d);
    if (us > 0) {
      const nom = String((PR.nombres || {})[t] || t).toUpperCase().split(/[\s,.]+/)[0] || t, cod = (t.slice(0, 3) + "XO").replace(/[^A-Z]/g, "X");
      const variantes = [`ON ${nom} CL.27 01/04/29 USD (${cod})`, `OBLIGACIONES NEGOCIABLES ${nom} CLASE 5`, `${nom} ON Clase 12`, `${nom} 8,5 % VTO. 20/01/36`, `BONO ${nom} 2030`];
      const desnudo = fmt.conImporte && !fmt.sinPrecio && !fmt.precioTotal; // solo el importe ÷ 100 la delata
      const tkTxt = desnudo && si(0.3) ? tkLocal(t) : uno(variantes), enMep = si(0.5);
      const q = 1000 * (1 + Math.floor(R() * 9)), px = enMep ? (us * CCL[d]) / CED[t] / MEP[d] : (us * CCL[d]) / CED[t];
      filas.push({ d, tipo: "C", t: null, tkTxt, q, px, mon: enMep ? "USD" : "ARS", imp: (q * px) / 100, renta: true });
    }
  }
  // ruido: lo que no es compra ni venta no tiene que contar nunca
  const ruido = [["Depósito de fondos", "", "ARS"], ["Caución colocadora", "", "ARS"], ["Suscripción FCI", "FCI PREMIER RENTA", "ARS"], ["Retención impuesto", "", "ARS"], ["Transferencia", "", "USD"], ["Rescate FCI", "FCI BALANZ AHORRO", "ARS"]];
  const nr = Math.floor(R() * 5);
  for (let i = 0; i < nr; i++) { const [tipo, tk, mon] = uno(ruido); filas.push({ d: uno(fechas), tipo: "X", txt: tipo, t: null, tkTxt: tk, q: si(0.5) ? Math.floor(R() * 100000) : 0, px: 0, mon, imp: Math.round(R() * 1e6) }); }
  // órdenes canceladas: no cuentan
  if (fmt.estado && tks.length && si(0.7)) { const t = uno(tks), d = uno(fechas), us = cierre(t, d); if (us > 0) filas.push({ d, tipo: "C", t, tkTxt: t, q: CED[t] * 3, px: (us * CCL[d]) / CED[t], mon: "ARS", imp: 1, cancelada: true }); }
  filas.sort((a, b) => (a.d < b.d ? -1 : 1));
  return { fmt, filas, modelo, divs, divAmt, bonos, seed };
}

// ---------- escribir el archivo ----------
function numero(x, fmt, dec = 2) {
  const s = Math.abs(x).toFixed(dec), [e, f] = s.split("."), neg = x < 0 ? "-" : "";
  if (fmt.num === "es") return neg + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (dec ? "," + f : "");
  if (fmt.num === "en") return neg + e.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + f : "");
  if (fmt.num === "plano-coma") return neg + e + (dec ? "," + f : "");
  return neg + s;
}
function fecha(d, fmt) {
  const [a, m, di] = d.split("-");
  return { "d/m/a": `${di}/${m}/${a}`, "a-m-d": d, "d/m/aa": `${+di}/${+m}/${a.slice(2)}`, "d-m-a": `${di}-${m}-${a}`, "d/m/a h": `${di}/${m}/${a} 11:32` }[fmt.fecha];
}
const COLS = {
  fecha: ["Fecha", "Fecha Concertación", "Fecha de operación", "Concertación", "Fecha Operación"],
  tipo: ["Tipo", "Tipo de Operación", "Operación", "Tipo Operación", "Movimiento"],
  ticker: ["Ticker", "Especie", "Símbolo", "Instrumento", "Activo"],
  cant: ["Cantidad", "Cant.", "Cantidad Operada", "Nominales", "Cantidad VN"],
  precio: ["Precio", "Precio Unitario", "Cotización", "Precio Operado", "Px"],
  importe: ["Importe", "Monto", "Monto Neto", "Importe Neto", "Total"],
  moneda: ["Moneda", "Mon.", "Moneda Liquidación", "Divisa", "Moneda"],
  estado: ["Estado", "Estado Orden", "Situación", "Estado", "Status"],
  comision: ["Comisión", "Comisiones", "Arancel", "Derechos de Mercado", "Gastos"],
  saldo: ["Saldo", "Saldo Pesos", "Saldo Disponible", "Saldo Acumulado", "Saldo"],
  liq: ["Fecha Liquidación", "Liquidación", "Fecha de Liquidación", "Fecha Liq.", "Fecha Liquidación"],
  cuenta: ["Cuenta", "Comitente", "Nro. Cuenta", "Cuenta Comitente", "Titular"],
};
function escribir(G, R) {
  const { fmt } = G, uno = (L) => L[Math.floor(R() * L.length)];
  const cols = ["fecha", "tipo", "ticker", "cant"].concat(fmt.sinPrecio ? [] : ["precio"], fmt.conImporte ? ["importe"] : [], fmt.conMoneda ? ["moneda"] : [], fmt.estado ? ["estado"] : [], fmt.extra ? ["comision", "saldo", "liq", "cuenta"] : []);
  const orden = [cols[0]].concat(cols.slice(1).sort(() => R() - 0.5));
  const q = (v) => { v = String(v); return fmt.comillas || v.includes(fmt.sep) ? `"${v.replace(/"/g, '""')}"` : v; };
  const tipoTxt = (f) => f.tipo === "X" ? f.txt : fmt.signo && (f.tipo === "C" || f.tipo === "V") ? "Operación de mercado" : f.tipo === "DIV" ? uno(["Dividendo", "Dividendos en efectivo", "Pago de dividendos"]) : f.tipo === "C" ? uno(["Compra", "COMPRA", "Cpra", "Compra Contado", "Boleto de Compra"]) : uno(["Venta", "VENTA", "Vta", "Venta Contado", "Boleto de Venta"]);
  const tkTxt = (f) => !f.t || f.t !== f.tkTxt.replace(/D$/, "") && f.t !== f.tkTxt ? f.tkTxt : uno([f.tkTxt, f.tkTxt, `${f.tkTxt} - CEDEAR`, `CEDEAR (${f.tkTxt})`]);
  const lineas = [orden.map((c) => q(uno(COLS[c]))).join(fmt.sep)];
  for (const f of G.filas) {
    const v = {
      fecha: fecha(f.d, fmt), tipo: tipoTxt(f), ticker: tkTxt(f),
      cant: f.q ? numero(fmt.signo && f.tipo === "V" ? -f.q : f.q, fmt, 0) : "", precio: f.px ? numero(f.px, fmt, f.px < 100 ? 4 : 2) : "",
      importe: numero(f.tipo === "V" || f.tipo === "DIV" ? f.imp : -f.imp, fmt, 2),
      moneda: ((m) => m === "USC" ? uno(["Dólar Cable", "USD Cable", "Cable", "Dólares (exterior)", "USD CCL"])
        : m === "USD" ? uno(["Dólares", "USD", "U$S", "Dolar MEP", "Dólar MEP", "US$", "u$s", "USD MEP", "Dólar Bolsa", "Dólares MEP"])
        : uno(["Pesos", "ARS", "$", "AR$", "$ ARS", "Peso Argentino", "Pesos Argentinos"]))(fmt.malRot && f.mon !== "USC" ? (f.mon === "USD" ? "ARS" : "USD") : f.mon),
      comision: f.imp ? numero(f.imp * 0.005, fmt, 2) : "", saldo: numero(1e5 + R() * 9e6, fmt, 2), liq: fecha(f.d, fmt), cuenta: "Cuenta 99999",
      estado: f.cancelada ? uno(["Cancelada", "Anulada", "Rechazada"]) : "Ejecutada",
    };
    if (f.tipo === "DIV" && !fmt.conImporte) { v.cant = "1"; v.precio = numero(f.imp, fmt, 2); }
    if (fmt.precioTotal && (f.tipo === "C" || f.tipo === "V") && f.q && f.px) v.precio = numero(f.q * f.px, fmt, 2);
    lineas.push(orden.map((c) => q(v[c])).join(fmt.sep));
    if (fmt.vacias && R() < 0.1) lineas.push("");
  }
  if (fmt.total) lineas.push([q("Total"), ...orden.slice(1).map(() => q(""))].join(fmt.sep));
  return (fmt.bom ? "﻿" : "") + lineas.join("\r\n") + "\r\n";
}

async function subir(page, nombre, texto, modo = "agregar") {
  await page.evaluate(() => { document.getElementById("impDone").textContent = ""; });
  await page.setInputFiles("#impFile", { name: nombre, mimeType: "text/csv", buffer: Buffer.from(texto, "utf8") });
  await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontré|Falta elegir/.test(document.getElementById("impSum").textContent), null, { timeout: 20_000 });
  const sum = await page.locator("#impSum").textContent();
  if (await page.locator("#impAdd").isDisabled()) return sum;
  await page.click("#impNext"); await page.click(modo === "agregar" ? "#impAdd" : "#impRep");
  await page.waitForFunction(() => /Guardado/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 });
  return sum;
}
const estado = (page) => page.evaluate(() => {
  const o = {};
  for (const e of window.__mia.list()) { const k = e.t; o[k] = o[k] || { abierta: 0, vendida: 0, lotes: [] }; if (e.pv == null) { o[k].abierta += e.q || 0; o[k].lotes.push({ f: e.f, px: e.px }); } else o[k].vendida += e.q || 0; }
  return { pos: o, n: window.__mia.list().length, divs: Object.keys(window.__divs || {}).length, divL: Object.values(window.__divs || {}) };
});

test("una compra con importe irregular (precio ×100) se avisa", async ({ page }) => {
  await abrir(page); await sesion(page);
  await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
  const d = fechas[100], us = cierre("AAPL", d), px = (us * CCL[d]) / 20;
  const d2 = fechas[300], px2 = (cierre("AAPL", d2) * CCL[d2]) / 20;
  const csv = `Fecha;Tipo;Ticker;Cantidad;Precio;Moneda\n${d};Compra;AAPL;40;${px.toFixed(2).replace(".", ",")};Pesos\n${d2};Compra;AAPL;40;${(px2 * 100).toFixed(2).replace(".", ",")};Pesos\n${fechas[400]};Compra;AAPL;20;${((cierre("AAPL", fechas[400]) * CCL[fechas[400]]) / 20).toFixed(2).replace(".", ",")};Pesos\n`;
  await page.setInputFiles("#impFile", { name: "raro.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  // a más del triple del mercado: se usa el precio de mercado de ese día y se avisa
  await expect(page.locator("#impSum")).toContainText(/Precio corregido: en AAPL/);
});

test.describe("Importador con archivos al azar", () => {

  test.setTimeout(30_000 + CASOS * 9_000);

  test(`${CASOS} archivos distintos cumplen todas las propiedades`, async ({ page }) => {
    test.skip(test.info().project.name !== "compu", "una sola pasada alcanza (es lógica, no pantalla)");
    const ok = (json) => (r) => r.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
    const velas = (px) => { const L = []; for (let d = new Date("2026-08-01"); d <= new Date("2026-12-01"); d.setDate(d.getDate() + 1)) if (d.getDay() % 6) L.push({ date: d.toISOString().slice(0, 10), c: px }); return L; };
    const rutas = async (p) => {
      await p.route(/raw\.githubusercontent\.com\/.*\/datos\/universo\.json/, ok({ t: [] }));
      await p.route(/data912\.com\/historical\//, ok({ Error: "no tengo ese ticker" }));
      await p.route(/data912\.com\/historical\/stocks\/METR$/, ok(velas(2000)));
      await p.route(/data912\.com\/historical\/cedears\/ZJMA$/, ok(velas(9000)));
      await p.route(/data912\.com\/live\/usa_stocks/, ok([{ symbol: "ZJMA", c: (9000 / 1752.6) * 2 }]));
      await p.route(/data912\.com\/live\/arg_bonds/, ok([{ symbol: "TX28", c: 1429.5 }, { symbol: "AL30", c: 81920 }]));
      await p.route(/data912\.com\/live\/arg_notes/, ok([{ symbol: "S29E7", c: 107.42 }]));
      await p.route(/data912\.com\/live\/arg_corp/, ok([]));
    };
    const errores = await abrir(page, { rutas }); await sesion(page);
    const consola = [];
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_|gstatic\.com|binance|WebSocket connection/.test(m.text())) consola.push(m.text()); });
    await solapa(page, "mia");
    await page.click('#dMia [data-st="more"]').catch(() => {});
    const fallas = [];
    for (let k = 0; k < CASOS; k++) {
      const seed = SEMILLA + k, G = generar(seed), texto = escribir(G, azar(seed * 7 + 1));
      await page.evaluate(() => { window.__setMia([]); window.__setDiv([]); window.__divs = {}; window.__auth.putDiv = async (id, o) => { window.__divs[id] = o; }; for (const k2 of Object.keys(localStorage)) if (/^cc\.(ratios|bonos)\./.test(k2)) localStorage.removeItem(k2); });
      const nombre = `caso-${seed}.csv`;
      const err = (m) => fallas.push(`[semilla ${seed}] ${m}\nformato: ${JSON.stringify(G.fmt)}\n${texto.split("\r\n").slice(0, 8).join("\n")}`);
      let sum;
      try { sum = await subir(page, nombre, texto); } catch (e) { err("no terminó de importar: " + e.message.split("\n")[0]); continue; }
      if (/Revisá (esta|estas) compra/.test(sum)) err("avisó importes raros en un archivo correcto: " + sum.replace(/\s+/g, " ").slice(0, 300));
      const A = await estado(page);
      // 1) cantidades justas, nada inventado
      const esperados = Object.keys(G.modelo);
      for (const t of Object.keys(A.pos)) if (!G.modelo[t]) err(`apareció ${t}, que no está en el archivo`);
      for (const t of esperados) {
        const m = G.modelo[t], a = A.pos[t];
        if (!a) { err(`falta ${t} (resumen: ${sum.replace(/\s+/g, " ").slice(0, 300)})`); continue; }
        if (Math.abs(a.abierta - m.abierta) > 1e-3) err(`${t}: quedan ${a.abierta} y tenían que quedar ${m.abierta}`);
        if (Math.abs(a.vendida - m.vendida) > 1e-3) err(`${t}: vendidas ${a.vendida} y eran ${m.vendida}`);
        // 2) costo coherente con el mercado de ese día (con o sin ~0,6 % de comisiones)
        for (const l of a.lotes) { const c = m.compras.find((x) => x.d === l.f); if (c && Math.abs(l.px / c.us - 1) > 0.02) err(`${t} ${l.f}: costo US$ ${l.px} y el mercado cerró en ${c.us.toFixed(2)} (importe irregular)`); }
      }
      // conciliación de saldos: el total de la cartera = la suma de cada posición; ningún activo aparece dos veces
      const C = await page.evaluate(() => {
        const D = window.__datos(), A = D.mia; if (!A || !A.ok) return null;
        const G = D.grupos(A), P = D.plataReal(A), ts = G.map((g) => g.t);
        if (!P) return { sinTotal: true, dup: [] };
        return { suma: G.reduce((s2, g) => s2 + (g.qty != null && g.v != null ? g.qty * g.v : 0), 0), total: P ? P.Vh / P.Kt : null, dup: ts.filter((t, i) => ts.indexOf(t) !== i) };
      });
      if (C && C.sinTotal && G.filas.some((f) => f.tipo === "C")) err("no se pudo calcular el total de la cartera");
      if (C && C.dup.length) err(`activo repetido en la cartera: ${C.dup.join(", ")}`);
      if (C && C.total != null && Math.abs(C.total - C.suma) > Math.max(0.02, C.suma * 1e-6)) err(`el total de la cartera (US$ ${C.total.toFixed(2)}) no es la suma de las posiciones (US$ ${C.suma.toFixed(2)})`);
      // 5) bonos y letras en "Tus bonos y ON", con sus nominales
      const bon = await page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]").map((b) => [b.t, b.vn])));
      for (const t of new Set([...Object.keys(bon), ...Object.keys(G.bonos)])) if (bon[t] !== G.bonos[t]) err(`bono ${t}: ${bon[t]} nominales y eran ${G.bonos[t]}`);
      // dividendos
      if (A.divs !== G.divs.size) err(`dividendos: ${A.divs} y eran ${G.divs.size}`);
      if (process.env.DEBUGSUM) console.log(seed, sum.replace(/\s+/g, " ").slice(0, 1500), JSON.stringify(A.divL));
      for (const d of A.divL) { const e = G.divAmt[d.t + "|" + d.f]; if (e != null && Math.abs(d.usd / e - 1) > 0.03 && Math.abs(d.usd - e) > 0.02) err(`dividendo ${d.t} ${d.f}: US$ ${d.usd} y era US$ ${e}`); }
      // 3) volver a importar con "Agregar" no duplica
      if (esperados.length || Object.keys(G.bonos).length) {
        await subir(page, nombre, texto).catch(() => {});
        const B = await estado(page);
        if (B.n !== A.n) err(`reimportar cambió la cantidad de operaciones: ${A.n} → ${B.n}`);
        for (const t of esperados) if (B.pos[t] && Math.abs(B.pos[t].abierta - A.pos[t].abierta) > 1e-6) err(`reimportar duplicó ${t}: ${A.pos[t].abierta} → ${B.pos[t].abierta}`);
        if (B.divs !== A.divs) err(`reimportar duplicó dividendos: ${A.divs} → ${B.divs}`);
        const bon2 = await page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]").map((b) => [b.t, b.vn])));
        for (const t in bon) if (bon2[t] !== bon[t]) err(`reimportar cambió el bono ${t}: ${bon[t]} → ${bon2[t]}`);
      }
      if (fallas.length > 6) break;
    }
    expect(fallas, fallas.join("\n\n")).toEqual([]);
    expect(errores.concat(consola)).toEqual([]);
  });
});
