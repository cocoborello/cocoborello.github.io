// Entrena el modelo de columnas del importador (importar-ml.js) con archivos de broker SINTÉTICOS.
// No usa archivos de nadie: genera miles de archivos inventados con los nombres de columna, formatos de número,
// fechas, monedas y movimientos que usan los brokers y bancos argentinos (y algunos del exterior), con columnas
// extra que confunden (saldo, comisión, fecha de liquidación, cuenta, número de boleto, ISIN…) y a veces sin
// nombre de columna, para que también aprenda de los VALORES.
// Uso: node scripts/ml/entrenar.mjs   (escribe los pesos en importar-ml.js y muestra la precisión)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FUENTE = path.join(RAIZ, "importar-ml.js");
const src = fs.readFileSync(FUENTE, "utf8");
const { rasgos, CLASES } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

// ---------- azar con semilla (repetible) ----------
let semilla = 20261204;
const R = () => { semilla |= 0; semilla = (semilla + 0x6d2b79f5) | 0; let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const uno = (L) => L[Math.floor(R() * L.length)], si = (p) => R() < p, ent = (a, b) => a + Math.floor(R() * (b - a + 1));

// ---------- nombres de columna ----------
const NOMBRES = {
  fecha: ["Fecha", "Fecha Concertación", "Concertación", "Fecha de operación", "Fecha Operación", "F. Concert.", "Fecha Op.", "Date", "Trade Date", "Fecha y hora", "Fecha Transacción", "Día", "Fecha Ejecución", "Fec. Oper.", "Date/Time", "Fecha de Concertación", "Fecha Operacion", "FECHA", "Fecha Alta"],
  ticker: ["Ticker", "Especie", "Símbolo", "Instrumento", "Activo", "Symbol", "Código", "Papel", "Título", "Cod. Especie", "Abreviatura", "Ticker BYMA", "Security", "ESPECIE", "Simbolo", "Código Especie", "Instrumento/Especie", "Activo financiero"],
  tipo: ["Tipo", "Tipo de Operación", "Operación", "Movimiento", "Tipo Operación", "Concepto", "Descripción", "Comprobante", "Action", "Type", "Transaction Type", "Detalle", "C/V", "Op.", "Tipo Mov.", "Tipo de Movimiento", "OPERACION", "Operacion"],
  cant: ["Cantidad", "Cant.", "Cantidad Operada", "Nominales", "Cantidad VN", "Quantity", "Qty", "VN", "Títulos", "Cant. Nominal", "Unidades", "Shares", "Valor Nominal", "Cantidad Nominal", "CANTIDAD", "Cant", "Cantidad Ejecutada"],
  precio: ["Precio", "Precio Unitario", "Cotización", "Precio Operado", "Px", "Price", "T. Price", "Precio por unidad", "P.U.", "Precio Ejecutado", "Valor unitario", "Cotiz.", "PRECIO", "Precio Ejecución", "Precio Concertado", "Unit Price"],
  moneda: ["Moneda", "Mon.", "Moneda Liquidación", "Divisa", "Currency", "Ccy", "Moneda de Liquidación", "Mda.", "MONEDA", "Moneda Op."],
  importe: ["Importe", "Monto", "Monto Neto", "Importe Neto", "Total", "Monto total", "Amount", "Proceeds", "Importe Bruto", "Neto", "Monto Bruto", "Importe Total", "Total Operación", "Net Amount", "IMPORTE", "Monto Operado", "Importe en pesos"],
};
const OTROS = [
  ["Saldo", "saldo"], ["Saldo Disponible", "saldo"], ["Saldo Acumulado", "saldo"], ["Saldo Pesos", "saldo"], ["Balance", "saldo"],
  ["Comisión", "chico"], ["Comisiones", "chico"], ["Arancel", "chico"], ["Derechos de Mercado", "chico"], ["IVA", "chico"], ["Gastos", "chico"], ["Fees & Comm", "chico"], ["Comm/Fee", "chico"],
  ["Fecha Liquidación", "fecha"], ["Liquidación", "fecha"], ["Fecha de Liquidación", "fecha"], ["Fecha Liq.", "fecha"], ["Settle Date", "fecha"], ["Fecha Vto.", "fecha"],
  ["Cuenta", "cuenta"], ["Comitente", "cuenta"], ["Nro. Cuenta", "cuenta"], ["Titular", "nombre"], ["Nombre", "nombre"],
  ["Nro. Boleto", "nro"], ["Número", "nro"], ["Boleto", "nro"], ["Referencia", "nro"], ["ID", "nro"], ["Nro. Orden", "nro"],
  ["Estado", "estado"], ["Estado Orden", "estado"], ["Status", "estado"], ["Mercado", "mercado"], ["Plazo", "plazo"], ["ISIN", "isin"],
  ["Observaciones", "texto"], ["Descripción del activo", "nombreact"], ["Nombre del activo", "nombreact"], ["Description", "nombreact"],
  ["Basis", "saldo"], ["Realized P/L", "chico"], ["Resultado", "chico"], ["Code", "code"], ["Sector", "texto"], ["Hora", "hora"],
];

// ---------- valores ----------
const TICKERS = ["AAPL", "MSFT", "GOOGL", "AMZN", "TSLA", "NVDA", "KO", "MELI", "META", "JPM", "GGAL", "YPFD", "PAMP", "TGSU2", "BMA", "ALUA", "TXAR", "METR", "AL30", "AL30D", "GD30", "GD30D", "TX28", "S29E7", "KOD", "AAPLD", "SPY", "QQQ", "VIST", "CEPU", "BRKB", "DISN", "XOM", "WMT", "BABA", "AMD", "IBIT", "COME", "EDN", "LOMA"];
const NOMBRE_TK = { AAPL: "Apple Inc", MSFT: "Microsoft Corp", GOOGL: "Alphabet Inc", AMZN: "Amazon.com Inc", TSLA: "Tesla Inc", NVDA: "NVIDIA Corp", KO: "Coca-Cola Co", MELI: "MercadoLibre Inc", GGAL: "Grupo Financiero Galicia", YPFD: "YPF S.A.", AL30: "Bono Rep. Argentina 2030" };
const nombreTk = (t) => NOMBRE_TK[t] || t + " S.A.";
const TIPOS_OP = ["Compra", "Venta", "COMPRA", "VENTA", "Cpra", "Vta", "Boleto de Compra", "Boleto de Venta", "Compra Contado", "Venta Contado", "Buy", "Sell", "BUY", "SELL", "Operación de mercado", "Compra Cedear", "Venta Cedear", "C", "V"];
const TIPOS_OTROS = ["Dividendo", "Dividendos en efectivo", "Caución colocadora", "Caución tomadora", "Depósito de fondos", "Suscripción FCI", "Rescate FCI", "Transferencia", "Retención impuesto", "Ingreso de títulos", "Egreso de títulos", "Renta y amortización", "Débito Impuesto Ley 25413", "Qualified Dividend", "MoneyLink Transfer", "Crédito por venta", "Cobro de cupón"];
const MON_ARS = ["Pesos", "ARS", "$", "AR$", "$ ARS", "Peso Argentino", "PESOS"], MON_USD = ["Dólares", "USD", "U$S", "Dolar MEP", "Dólar MEP", "US$", "u$s", "USD MEP", "Dólar Cable", "USD CCL", "Cable", "DOLARES"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n) => String(n).padStart(2, "0");
function fechaTxt(fmt) {
  const a = ent(2022, 2026), m = ent(1, 12), d = ent(1, 28), h = `${p2(ent(9, 17))}:${p2(ent(0, 59))}`;
  return {
    dma: `${p2(d)}/${p2(m)}/${a}`, amd: `${a}-${p2(m)}-${p2(d)}`, dmaa: `${d}/${m}/${String(a).slice(2)}`, dmah: `${p2(d)}/${p2(m)}/${a} ${h}`,
    iso: `${a}-${p2(m)}-${p2(d)}T${h}:00`, mda: `${p2(m)}/${p2(d)}/${a}`, mes: `${p2(d)}-${MESES[m - 1]}-${a}`, ing: `${MON[m - 1]} ${d}, ${a}`,
    serial: 44000 + ent(0, 2000), ibk: `${a}-${p2(m)}-${p2(d)}, ${h}:00`, dmg: `${p2(d)}-${p2(m)}-${a}`,
  }[fmt];
}
function num(x, estilo, dec) {
  if (estilo === "numero") return Math.round(x * 10 ** dec) / 10 ** dec; // Excel: celda numérica
  const s = Math.abs(x).toFixed(dec), [e, f] = s.split("."), neg = x < 0 ? "-" : "";
  if (estilo === "ar") return neg + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (dec ? "," + f : "");
  if (estilo === "en") return neg + e.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + f : "");
  if (estilo === "plano-coma") return neg + e + (dec ? "," + f : "");
  if (estilo === "usd") return (x < 0 ? "-$" : "$") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + f : "");
  return neg + s;
}
function tickerTxt(t, deco) {
  return { solo: t, cedear: `${t} - CEDEAR`, par: `CEDEAR (${t})`, largo: `${nombreTk(t).toUpperCase()} - CEDEAR (${t})`, marca: `${nombreTk(t).split(" ")[0]} (${t})`, prefijo: `CEDEAR ${t}`, sufijo: `${t} CEDEAR` }[deco];
}

// un archivo: columnas con su clase y sus valores
function archivo() {
  const fFecha = uno(["dma", "dma", "amd", "dmaa", "dmah", "iso", "mda", "mes", "ing", "serial", "ibk", "dmg"]);
  const estilo = uno(["ar", "ar", "en", "plano", "plano-coma", "numero", "usd"]);
  const deco = uno(["solo", "solo", "solo", "cedear", "par", "largo", "marca", "prefijo", "sufijo"]);
  const n = ent(2, 60), filas = [];
  const conSigno = si(0.3), enUSD = si(0.3);
  // como en una cartera real: pocos activos que se repiten (a veces uno solo)
  const cartera = Array.from({ length: ent(1, 8) }, () => uno(TICKERS));
  for (let i = 0; i < n; i++) {
    const op = si(0.7), t = uno(cartera), venta = si(0.35);
    const q = op ? (si(0.1) ? Math.round(R() * 300) / 100 + 0.01 : ent(1, si(0.3) ? 20000 : 500)) : null;
    const px = op ? (enUSD || si(0.2) ? Math.round((1 + R() * 600) * 10000) / 10000 : Math.round((500 + R() * 60000) * 100) / 100) : null;
    filas.push({ op, t, venta, q, px, mon: enUSD ? uno(MON_USD) : si(0.8) ? uno(MON_ARS) : uno(MON_USD), imp: op ? px * q * (1 + R() * 0.01) * (venta ? 1 : -1) : (si(0.5) ? -1 : 1) * Math.round(R() * 2e6 * 100) / 100, tipoOtro: uno(TIPOS_OTROS) });
  }
  const cols = [];
  const vacio = (f, v) => (f.op ? v : "");
  cols.push(["fecha", filas.map(() => fechaTxt(fFecha))]);
  cols.push(["ticker", filas.map((f) => (f.op || si(0.4) ? tickerTxt(f.t, deco) : ""))]);
  const tipoDescr = si(0.15);
  if (si(0.85)) cols.push(["tipo", filas.map((f) => (f.op ? (tipoDescr ? `${f.venta ? "VENTA" : "COMPRA"} CEDEAR ${nombreTk(f.t).toUpperCase()}` : f.venta ? uno(TIPOS_OP.filter((x, i) => i % 2 === 1)) : uno(TIPOS_OP.filter((x, i) => i % 2 === 0))) : f.tipoOtro))]);
  cols.push(["cant", filas.map((f) => vacio(f, num(conSigno && f.venta ? -f.q : f.q, estilo === "usd" ? "en" : estilo, Number.isInteger(f.q) ? 0 : 2)))]);
  if (si(0.85)) cols.push(["precio", filas.map((f) => vacio(f, num(f.px, estilo, f.px < 100 ? uno([2, 4]) : 2)))]);
  if (si(0.65)) cols.push(["moneda", filas.map((f) => f.mon)]);
  if (si(0.7)) cols.push(["importe", filas.map((f) => num(f.imp, estilo, 2))]);
  const nOtros = ent(0, 5);
  for (let k = 0; k < nOtros; k++) {
    const [nombre, clase] = uno(OTROS);
    const val = (f) => ({
      saldo: () => num(R() * 9e6, estilo, 2), chico: () => num(R() * 3000 * (si(0.2) ? -1 : 1), estilo, 2), fecha: () => fechaTxt(fFecha), cuenta: () => (si(0.5) ? `Cuenta ${ent(1000, 99999)}` : String(ent(1000, 99999))),
      nombre: () => uno(["PEREZ JUAN", "GOMEZ MARIA", "Titular Prueba", "AAAA AAAA"]), nro: () => String(ent(100000, 9999999)), estado: () => uno(["Ejecutada", "Ejecutada", "Cancelada", "Parcial", "Filled"]),
      mercado: () => uno(["BYMA", "MAE", "A3", "NYSE"]), plazo: () => uno(["CI", "24hs", "48hs", "T+1"]), isin: () => "US" + String(ent(1e9, 9e9)) + ent(10, 99),
      texto: () => uno(["", "", "Orden web", "Por app", "Tecnología", "Energía"]), nombreact: () => nombreTk(f.t), code: () => uno(["O", "C", "O;P", ""]), hora: () => `${p2(ent(9, 17))}:${p2(ent(0, 59))}`,
    }[clase]());
    cols.push(["otro", filas.map(val), nombre]);
  }
  // nombres: a veces en mayúsculas, sin tildes o directamente sin nombre (para que aprenda de los valores)
  const sinNombre = si(0.12);
  return cols.map(([clase, valores, nombre]) => {
    let h = nombre || uno(NOMBRES[clase]);
    if (si(0.15)) h = h.toUpperCase(); if (si(0.15)) h = h.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (sinNombre || si(0.04)) h = "";
    return { clase, nombre: h, valores };
  });
}

// ---------- datos ----------
const N = +(process.env.ARCHIVOS || 8000), NV = 1500;
const ej = [], val = [];
for (let i = 0; i < N + NV; i++) for (const c of archivo()) (i < N ? ej : val).push({ y: CLASES.indexOf(c.clase), x: rasgos(c.nombre, c.valores), vacio: !c.nombre });

// ---------- regresión logística multinomial (descenso por gradiente estocástico, L2) ----------
const K = CLASES.length, W = new Map(), b = new Array(K).fill(0);
const peso = (k) => { let w = W.get(k); if (!w) { w = new Float64Array(K); W.set(k, w); } return w; };
const prob = (x) => { const z = b.slice(); for (const k of x) { const w = W.get(k); if (w) for (let c = 0; c < K; c++) z[c] += w[c]; } const mx = Math.max(...z), e = z.map((v) => Math.exp(v - mx)), s = e.reduce((a, v) => a + v, 0); return e.map((v) => v / s); };
const EPOCAS = 12, L2 = 1e-5;
for (let ep = 0; ep < EPOCAS; ep++) {
  const lr = 0.15 / (1 + ep * 0.5);
  for (let i = ej.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [ej[i], ej[j]] = [ej[j], ej[i]]; }
  for (const { x, y } of ej) {
    const p = prob(x);
    for (let c = 0; c < K; c++) { const g = p[c] - (c === y ? 1 : 0); b[c] -= lr * g; for (const k of x) { const w = peso(k); w[c] -= lr * (g + L2 * w[c]); } }
  }
}

// ---------- precisión con archivos que el modelo no vio ----------
const medir = (L) => { let ok = 0; const pc = CLASES.map(() => [0, 0]); for (const { x, y } of L) { const p = prob(x), yy = p.indexOf(Math.max(...p)); pc[y][1]++; if (yy === y) { ok++; pc[y][0]++; } } return { total: ok / L.length, pc }; };
const m = medir(val), mv = medir(val.filter((e) => e.vacio));
console.log(`columnas de entrenamiento: ${ej.length} · de prueba: ${val.length}`);
console.log(`precisión (archivos nuevos): ${(m.total * 100).toFixed(2)} %`);
console.log(`precisión solo con los valores (columnas sin nombre): ${(mv.total * 100).toFixed(2)} %`);
console.log(CLASES.map((c, i) => `${c}: ${(100 * m.pc[i][0] / Math.max(1, m.pc[i][1])).toFixed(1)} %`).join(" · "));

// ---------- guardar (pesos redondeados; se descartan los insignificantes) ----------
const w = {};
for (const [k, v] of W) { if (Math.max(...v.map(Math.abs)) < 0.02) continue; w[k] = Array.from(v, (x) => Math.round(x * 1000) / 1000); }
const modelo = { v: 1, entrenado: new Date().toISOString().slice(0, 10), precision: Math.round(m.total * 10000) / 100, b: b.map((x) => Math.round(x * 1000) / 1000), w };
const txt = src.replace(/\/\/ MODELO-INICIO[\s\S]*\/\/ MODELO-FIN/, `// MODELO-INICIO\nexport const MODELO = ${JSON.stringify(modelo)};\n// MODELO-FIN`);
fs.writeFileSync(FUENTE, txt);
console.log(`pesos: ${Object.keys(w).length} rasgos · ${(Buffer.byteLength(txt) / 1024).toFixed(0)} KB · guardado en importar-ml.js`);
