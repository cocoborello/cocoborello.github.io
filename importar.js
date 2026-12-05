// Importar movimientos del broker (CSV / Excel) a "Mi cartera".
// Todo se procesa en el navegador: el archivo no se sube a ningún servidor.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fd = (d) => String(d).slice(0, 10).split("-").reverse().join("/");
const p2 = (x) => "US$ " + nfAR(Number(x), 2, 2);
const nf = (x, m = 4) => nfAR(Number(x), 0, m);
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const M = () => window.__mia;

// ---------- planilla modelo ----------
$("tplDl").onclick = (e) => {
  e.preventDefault();
  const csv = "fecha;ticker;operacion;cantidad;precio;moneda\n05/01/2026;AAPL;Compra;20;16500,50;Pesos\n12/02/2026;NVDA;Compra;3;140,25;Dólares\n20/03/2026;AAPL;Venta;10;17800;Pesos\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = "planilla-mi-cartera.csv";
  document.body.appendChild(a); a.click(); a.remove();
};

// ---------- tickers locales y CEDEAR con otro código ----------
// código en BYMA -> [ticker en EE. UU., ratio fijo o null si se detecta solo]
const ALIAS = {
  BRKB: ["BRK.B", null], "BRK-B": ["BRK.B", null], AKOB: ["AKO.B", null], NOKA: ["NOK", null], DISN: ["DIS", null], GOOG: ["GOOG", null],
  YPFD: ["YPF", 1], PAMP: ["PAM", 25], TGSU2: ["TGS", 5], CRES: ["CRESY", 10], IRSA: ["IRS", 10],
  TECO2: ["TEO", 5], GGAL: ["GGAL", 10], BMA: ["BMA", 10], SUPV: ["SUPV", 5], CEPU: ["CEPU", 10],
  LOMA: ["LOMA", 5], EDN: ["EDN", 20], BBAR: ["BBAR", 3], VIST: ["VIST", 3],
};
// El ratio de ALIAS es solo una referencia: igual se comprueba contra el precio pagado (antes se usaba a ciegas y
// VIST, que figuraba 1:1, mostraba el triple). Ver ratioT más abajo.
const SKIPWORDS = new Set(["CEDEAR", "CEDEARS", "ACCION", "ACCIONES", "ACC", "BONO", "BONOS", "ON", "FCI", "COMPRA", "VENTA", "BOLETO", "INC", "CORP", "CO", "LTD", "SA", "S.A.", "ADR", "THE", "CLASS", "CL", "DIVIDENDO", "DIVIDENDOS", "DIVIDEND", "DIV", "EFECTIVO", "CASH", "PAGO", "EN", "DE", "POR"]);
const RATIOS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 35, 36, 39, 40, 42, 45, 46, 48, 50, 52, 55, 58, 60, 65, 70, 72, 75, 80, 90, 96, 100, 105, 120, 125, 144, 150, 160, 180, 200, 210, 240, 250, 300, 400, 500, 600, 700, 750, 800, 1000];
// ratios de CEDEAR conocidos (cuántos CEDEAR equivalen a una acción de EE. UU.)
const CEDEAR = { AAPL: 20, MSFT: 30, GOOGL: 58, AMZN: 144, META: 24, NVDA: 24, MELI: 120, TSLA: 15, KO: 5, AVGO: 39, IBIT: 10, SPCX: 50 };
for (const k in ALIAS) { const [t, r] = ALIAS[k]; if (r && !CEDEAR[t]) CEDEAR[t] = r; } // ratios de referencia de las acciones argentinas con ADR
// ratios de TODOS los CEDEARs de BYMA, calculados cada día con el mercado (scripts/ratios_cedear.py → data/ratios.json).
// Incluye los programas "al revés" (1 CEDEAR = varias acciones: ABEV 1/3, ARCO 1/2, CAAP 1/4…).
// mercados de afuera (cuenta internacional): sus dólares son dólares de afuera, no MEP
const FUERA = /^(nyse|nasdaq|nyse arca|nysearca|arca|amex|nyse american|otc|otc markets|bats|cboe|pershing|exterior|mercado exterior|internacional|cuenta internacional|usa|eeuu|ee\.? ?uu\.?|estados unidos|us)$/;
const FRAC = [0.1, 0.125, 0.2, 0.25, 1 / 3, 0.5];
const RATP = fetch("data/ratios.json").then((r) => (r.ok ? r.json() : null)).then((j) => { const R = (j && j.r) || {}; for (const t in R) { const v = +R[t]; if (!CEDEAR[t] && v > 0 && v <= 1100 && (v >= 1 || FRAC.some((f) => Math.abs(v / f - 1) < 0.01))) CEDEAR[t] = v; } }).catch(() => {});
// un ratio menor que 1 solo vale si es el del programa de ese CEDEAR (tabla del mercado)
const fracOk = (r, t) => !!(t && CEDEAR[t] > 0 && CEDEAR[t] < 0.8 && r > 0 && Math.abs(Math.log(r / CEDEAR[t])) < 0.15);
// el CEDEAR cotiza al dólar CCL, que suele estar algo arriba del MEP: el ratio medido con el MEP sale ~3,5 % más bajo
const CCL_MEP = 1.035;
// factores con los que se corrige un ratio que quedó mal (ver "red de seguridad" en el paso 3)
const RAT_SEG = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30];
const snap = (r) => { if (!(r > 0)) return null; let best = null, bd = 9; for (const x of RATIOS) { const d = Math.abs(Math.log(r / x)); if (d < bd) { bd = d; best = x; } } return bd < 0.18 ? best : null; };

// ---------- lectura de archivos ----------
let XLSXp = null;
// Primero la copia propia en vendor/ (SheetJS 0.20.3, versión corregida, la baja un GitHub Action desde el sitio
// oficial). Ya no se usa la 0.18.5 de npm como respaldo: tiene fallas conocidas con archivos armados a propósito.
const script = (src, integ) => new Promise((ok, ko) => {
  const s = document.createElement("script"); s.src = src;
  if (integ) { s.integrity = integ; s.crossOrigin = "anonymous"; } // si el archivo no es el esperado, no se ejecuta
  s.onload = () => (window.XLSX ? ok(window.XLSX) : ko(new Error("sin XLSX"))); s.onerror = () => { s.remove(); ko(new Error("no se pudo cargar")); };
  document.head.appendChild(s);
});
const loadXLSX = () => XLSXp || (XLSXp = script("vendor/xlsx.full.min.js")
  .catch((e) => { XLSXp = null; throw new Error("no se pudo cargar el lector de Excel"); }));

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (/\.xlsx?$/.test(name)) {
    const X = await loadXLSX();
    const wb = X.read(await file.arrayBuffer(), { type: "array" });
    // la hoja buena es la que tiene un encabezado de operaciones (fecha, especie, cantidad…), no la más larga:
    // muchos Excel traen antes una hoja de "Resumen" o "Saldos"
    let best = null, bs = -1;
    for (const sn of wb.SheetNames) {
      const rows = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: "" });
      const d = rows.length ? detect(rows) : null, sc = d ? Object.keys(d.map).length * 1e6 + rows.length : rows.length;
      if (sc > bs) { bs = sc; best = rows; }
    }
    return best || [];
  }
  const buf = await file.arrayBuffer();
  let txt = new TextDecoder("utf-8").decode(buf);
  if (txt.includes("�")) txt = new TextDecoder("windows-1252").decode(buf);
  return parseCSV(txt.replace(/^﻿/, ""));
}

// cuántas columnas da un renglón con ese separador (lo que va entre comillas no cuenta)
const campos = (l, d) => { let n = 1, q = false; for (const c of l) { if (c === '"') q = !q; else if (c === d && !q) n++; } return n; };
function parseCSV(t) {
  // el separador es el que da la MISMA cantidad de columnas (2 o más) en más renglones; contar caracteres engaña cuando
  // la descripción trae muchas comas en un archivo separado por punto y coma
  const lineas = t.split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 60);
  const cand = [";", ",", "\t", "|"];
  const puntaje = (d) => { const cnt = {}; lineas.forEach((l) => { const n = campos(l, d); if (n > 1) cnt[n] = (cnt[n] || 0) + 1; }); const best = Object.entries(cnt).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]; return best ? best[1] * 1000 + +best[0] : 0; };
  const delim = cand.map((d) => [d, puntaje(d)]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const out = rows.filter((r) => r.some((x) => String(x).trim() !== ""));
  out.delim = delim;
  return out;
}

// ---------- detección de columnas ----------
const FIELDS = [
  ["fecha", "Fecha de la operación", true, [[/concert/, 5], [/fecha.*oper/, 4], [/^operad[oa]$|^fecha operad/, 4], [/^fecha$/, 3], [/fecha|date/, 2], [/liquid/, 1]]],
  ["ticker", "Especie / ticker", true, [[/^ticker$|^s[ií]mbolo$|^symbol$/, 5], [/ticker|s[ií]mbolo|symbol/, 4], [/especie/, 4], [/instrumento|activo|c[oó]digo|t[ií]tulo/, 2]]],
  ["tipo", "Tipo de operación", false, [[/tipo.*op/, 5], [/^operaci[oó]n$|^tipo$|^side$|^op\.?$|^c\/v$|^cv$|^operac\.?$|^tipo op\.?$|^action$|^transaction type$/, 4], [/operaci|movimiento|transac/, 3], [/descrip|concepto|detalle/, 2]]],
  // IOL trae "Cantidad" (pedida) y "Cantidad Operada" (la que se ejecutó): manda la operada
  ["cant", "Cantidad", true, [[/cant.*(operad|ejecutad)/, 6], [/^cantidad$|^cant\.?$|^qty$|^quantity$/, 5], [/cantidad|nominal|t[ií]tulos|quantity/, 3]]],
  ["precio", "Precio", false, [[/precio.*(operad|ejecutad)/, 6], [/^precio$|^price$/, 5], [/precio|price|cotiz/, 3], [/^px\.?$|^p\.?\s?u\.?$|valor unit|unit(ario)? price|^unitario$/, 3]]],
  ["moneda", "Moneda", false, [[/moneda|currency|divisa/, 5], [/^mon\.?$|^ccy$|^cur\.?$/, 4]]],
  ["importe", "Importe / monto", false, [[/(monto|importe|total).*(operad|ejecutad)/, 6], [/importe|monto|^total$|neto|amount/, 3]]],
];
const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

function detect(rows) {
  let hi = -1, hs = 0;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const s = rows[i].reduce((a, c) => a + (FIELDS.some(([, , , rx]) => rx.some(([r]) => r.test(norm(c)))) ? 1 : 0), 0);
    if (s > hs) { hs = s; hi = i; }
  }
  if (hs < 2) return null;
  const head = rows[hi].map((c, j) => String(c).trim() || "Columna " + (j + 1));
  const map = {}, used = new Set();
  const scores = [];
  FIELDS.forEach(([k, , , rx]) => head.forEach((h, j) => { const n = norm(h); for (const [r, sc] of rx) if (r.test(n)) { scores.push([sc, k, j]); break; } }));
  scores.sort((a, b) => b[0] - a[0]);
  for (const [, k, j] of scores) if (!(k in map) && !used.has(j)) { map[k] = j; used.add(j); }
  // importe en dos columnas (Débito / Crédito, Debe / Haber): se arma una sola, crédito positivo y débito negativo
  if (map.importe == null) {
    const jd = head.findIndex((h) => /^(debitos?|debe|cargo|egresos?)$/.test(norm(h).replace(/[^a-z]/g, ""))), jc = head.findIndex((h) => /^(creditos?|haber|abono|ingresos?)$/.test(norm(h).replace(/[^a-z]/g, "")));
    if (jd >= 0 && jc >= 0) {
      const j = head.length; head.push("Importe (crédito − débito)");
      for (let i = hi + 1; i < rows.length; i++) { const r = rows[i], c = String(r[jc] ?? "").trim(), d = String(r[jd] ?? "").trim(); r[j] = c && !/^0+([.,]0+)?$/.test(c) ? c : d ? (typeof r[jd] === "number" ? -r[jd] : "-" + d) : ""; }
      map.importe = j;
    }
  }
  return { hi, head, map };
}

// ---------- números y fechas ----------
function numStyle(rows, cols, delim) {
  let ar = 0, us = 0;
  rows.forEach((r) => cols.forEach((j) => { if (j == null) return; const s = String(r[j]).trim();
    if (/\d\.\d{3},\d+$|\d,\d{1,2}$|\d,\d{4,}$/.test(s)) ar++; else if (/\d,\d{3}\.\d+$|\d\.\d{1,2}$|^-?\d+\.\d{4,}$/.test(s)) us++; }));
  numStyle.empate = ar === us;
  if (ar === us) return delim === "," ? "us" : "ar"; // si las columnas van separadas por coma, la coma no puede ser el decimal
  return ar > us ? "ar" : "us";
}
function toNum(v, style) {
  if (typeof v === "number") return v;
  let s = String(v).trim().replace(/[^\d.,()\-]/g, "");
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s) || s.startsWith("-");
  s = s.replace(/[()\-]/g, "");
  if (style === "ar") s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = parseFloat(s);
  return neg ? -n : n;
}
// meses en castellano e inglés (abreviados o completos)
const MESES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
const mesDe = (w) => MESES[norm(w).slice(0, 3)] || null;
const iso = (y, m, d) => { y = String(y).length === 2 ? "20" + y : String(y); if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null; return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };
// orden de las fechas escritas con números: día/mes (Argentina) o mes/día (EE. UU.). Se decide mirando TODO el archivo:
// si algún primer número pasa de 12 es día/mes; si algún segundo número pasa de 12, es mes/día.
let ORDEN_FECHA = "dm";
function ordenFechas(vals) {
  let dm = 0, md = 0;
  vals.forEach((v) => { const m = String(v).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if (!m) return; if (+m[1] > 12) dm++; if (+m[2] > 12) md++; });
  return md > 0 && dm === 0 ? "md" : "dm";
}
function toDate(v) {
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return toDate(+s); // número de Excel guardado como texto
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return ORDEN_FECHA === "md" ? iso(m[3], +m[1], +m[2]) : iso(m[3], +m[2], +m[1]);
  // 16-mar-2026 · 16 mar 2026 · 16 de marzo de 2026 · 16-Mar-26
  m = s.match(/^(\d{1,2})[\s\-/.]*(?:de\s+)?([A-Za-zÁÉÍÓÚáéíóú]{3,})\.?[\s\-/.,]*(?:de(?:l)?\s+)?(\d{2,4})\b/);
  if (m && mesDe(m[2])) return iso(m[3], mesDe(m[2]), +m[1]);
  // Mar 16, 2026 · March 16 2026
  m = s.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m && mesDe(m[1])) return iso(m[3], mesDe(m[1]), +m[2]);
  return null;
}

// ---------- tickers ----------
function pickTicker(raw, S) {
  // si la celda trae varias palabras ("BCBA:AAPL", "CEDEAR APPLE (AAPL)"), gana la que la app conoce; si ninguna, la primera posible
  const todos = pickTicker1(raw, S, true);
  return todos.find((x, i) => (i === 0 || x.raw.length >= 3) && (S[x.t] || ALIAS[x.raw] || x.usd)) || todos[0] || null;
}
// renta fija o fondo escrito con el nombre del emisor ("ON PAMPA ENERGIA CL.27 01/04/29", "Obligaciones Negociables YPF",
// "Pampa Energía ON Clase 27", "TELECOM 8,5 % VTO. 20/01/36", "FCI Galicia Ahorro"): nunca es la acción de esa empresa.
// "ON" solo (o "CEDEAR ON SEMICONDUCTOR") es la acción ON Semiconductor.
function esRentaFijaTxt(up) {
  up = String(up || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  if (!/\s/.test(up) || /^(CEDEAR|CEDEARS|ACCION|ACCIONES|ACC\.?|ADR|ETF)\b/.test(up)) return false;
  return /^(ON|O\.N\.?|ONS)\s/.test(up) || /\sON(\s+(CL|CLASE|SERIE|S)\b|\s*$)/.test(up)
    || /\b(OBLIG|OBLIGACION|OBLIGACIONES|BONO|BONOS|LETRA|LETRAS|LECAP|LECAPS|BONCAP|BONTE|BONCER|BOPREAL|FIDEICOMISO|VDF|FCI|FONDO|FONDOS|CAUCION)\b/.test(up)
    || /\bVALOR(ES)? DE DEUDA\b|\bNEGOCIABLE/.test(up)
    || /\b(VTO|VENC|VENCE|V)\.?\s*\d{1,2}\/\d{1,2}\/\d{2,4}/.test(up)
    || /\bCL(ASE)?\.?\s*\d+\b/.test(up) && /\d{1,2}\/\d{1,2}\/\d{2,4}|\d\s*%/.test(up)
    || /\d([.,]\d+)?\s*%/.test(up);
}
function pickTicker1(raw, S) {
  const out = [];
  const up = String(raw).toUpperCase().trim();
  // "ON PAMPA ENERGIA CL.27 (MGCTO)": el código entre paréntesis (el último) es el ticker y manda; el nombre no se
  // usa para adivinar (si no, una ON de Pampa terminaba como 7.000 acciones de PAM)
  const pars = [...up.matchAll(/\(([A-Z][A-Z0-9.\-]{0,9})\)/g)].map((m) => m[1]).filter((x) => !SKIPWORDS.has(x.replace(/[^A-Z0-9]/g, "")));
  const par = pars.length ? [null, pars[pars.length - 1]] : null;
  // renta fija (ON, bonos, letras): nunca se adivina una acción por el nombre de la empresa emisora
  const rentaFija = esRentaFijaTxt(up);
  const toks = par ? [par[1]] : up.split(/[\s,;:|/()\-–]+/);
  for (let tk of toks) {
    tk = tk.replace(/[^A-Z0-9.]/g, "").replace(/\.(BA|BCBA|BYMA)$/, "").replace(/\.+$/, ""); // MSFT.BA → MSFT · "DIV." → "DIV"
    if (!tk || SKIPWORDS.has(tk) || !/^[A-Z]/.test(tk) || tk.length > 10) continue;
    // "CEDEAR APPLE INC": nombre de empresa en vez de ticker
    if (rentaFija && !par && out.length) break; // de "ON YPF CLASE 5" alcanza con la primera palabra posible
    if (!S[tk] && !ALIAS[tk] && tk.length >= 4 && !rentaFija) { const n = nombreA(S)[tk]; if (n) { out.push({ t: n, usd: false, ratio: null, raw: tk }); continue; } }
    let usd = false, t = tk, ratio = null;
    if (ALIAS[t]) t = ALIAS[t][0]; // el ratio se mide con el precio (el de la tabla es solo referencia)
    else if (!S[t] && /[DC]$/.test(t) && t.length >= 2) { // VD = Visa en dólares MEP · BA.C, BMA.D = con punto
      const b = /\.[DC]$/.test(t) ? t.slice(0, -2) : t.slice(0, -1), tipo = t.endsWith("C") ? "C" : "D"; // D = dólar MEP · C = dólar cable
      if (ALIAS[b]) { t = ALIAS[b][0]; usd = tipo; } else if (S[b]) { t = b; usd = tipo; }
    }
    out.push(rentaFija ? { t, usd, ratio, raw: tk, renta: true } : { t, usd, ratio, raw: tk });
  }
  return out;
}

// nombre de empresa → ticker ("APPLE" → AAPL), con la primera palabra del nombre de cada activo que tiene la app
let NOMBRES_IDX = null, NOMBRES_N = 0;
const GENERICAS = new Set(["BANCO", "GRUPO", "FIRST", "AMERICAN", "GENERAL", "INTERNATIONAL", "UNITED", "NATIONAL", "GLOBAL", "ISHARES", "SPDR", "VANGUARD", "INVESCO", "ETF", "TRUST", "FUND", "HOLDINGS", "COMPANIA", "EMPRESA", "TELECOM"]);
function nombreA(S) {
  const ks = Object.keys(S || {});
  if (NOMBRES_IDX && NOMBRES_N === ks.length) return NOMBRES_IDX;
  const D = window.__datos ? window.__datos() : null, nom = D && D.nombre ? D.nombre : () => "";
  const cnt = {}, idx = {};
  ks.forEach((t) => { const w = String(nom(t) || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[\s,.()&\-]+/)[0];
    if (!w || w.length < 4 || SKIPWORDS.has(w) || GENERICAS.has(w) || w === t) return; cnt[w] = (cnt[w] || 0) + 1; idx[w] = t; });
  for (const w in idx) if (cnt[w] > 1) delete idx[w]; // si el nombre lo comparten dos activos, no se adivina
  NOMBRES_N = ks.length; return (NOMBRES_IDX = idx);
}

// ---------- dólar MEP ----------
let MEPp = null;
const loadMEP = () => MEPp || (MEPp = (async () => {
  const parse = (arr) => arr.filter((x) => x && x.fecha && x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  for (const u of ["https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa", "data/mep.json"]) {
    try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) { const s = parse(await r.json()); if (s.length > 50) return s; } } catch (e) { /* siguiente */ }
  }
  return null;
})());
let CCLp = null;
const loadCCL = () => CCLp || (CCLp = (async () => {
  for (const u of ["https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui", "data/ccl.json"]) {
    try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) { const s = (await r.json()).filter((x) => x && x.fecha && x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]).sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (s.length > 50) return s; } } catch (e) { /* siguiente */ }
  }
  return null;
})());
const atSeries = (s, d) => { if (!s || !s.length || s[0][0] > d) return null; let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= d) lo = m; else hi = m - 1; } return s[lo][1]; };

// ---------- estado del importador ----------
let RINFO_G = {};
let ROWS = null, DET = null, RESULT = null, MERGED = null, MEP = null, CCL = null, DIVRES = [], RATIO_OVR = {}, PEND = [], BONOSIMP = [], BONOSVENDIDOS = [];

// ---------- acciones de la bolsa porteña y bonos ----------
// METR, BYMA, TXAR…: no son CEDEARs, son acciones argentinas. La app las sigue como "METR.BA" (en dólares al CCL del día).
// METRD (en dólares MEP) o METRC (cable) es la misma acción.
function localDe(tk, S) {
  if (!tk || /\./.test(tk.t)) return null;
  const t = tk.raw || tk.t;
  if (/[DC]$/.test(t) && t.length > 3 && S[t.slice(0, -1) + ".BA"]) return { t: t.slice(0, -1) + ".BA", usd: t.endsWith("C") ? "C" : "D", ratio: 1, raw: t };
  if (S[t + ".BA"]) return { t: t + ".BA", usd: false, ratio: 1, raw: t };
  return null;
}
// bonos y ON que la solapa Argentina sigue (AL30 → AL30D, DNC3O → DNC3D, BA37D → BPA7D)
const BOPREAL_ALIAS = { BPOA7: "BPA7D", BPOB7: "BPB7D", BPOC7: "BPC7D", BPOD7: "BPD7D", BPOA8: "BPA8D", BPOB8: "BPB8D" };
let BONOS_IDX = null;
async function cargarBonos() {
  if (BONOS_IDX) return BONOS_IDX;
  try {
    if (!window.__argDatos && window.__modulo) await window.__modulo("argentina.js");
    const A = window.__argDatos ? await window.__argDatos() : null, idx = {};
    ((A && A.bonos) || []).forEach((b) => { if (b.p > 0) idx[b.t] = { p: b.p, n: b.n || b.t }; });
    ((A && A.ons) || []).forEach((b) => { if (b.ok && b.p > 0) idx[b.t] = { p: b.p, n: b.emisor || b.n || b.t }; });
    // renta fija en pesos (letras, CER, dólar linked): se reconoce para explicarla, pero no se suma
    const pesos = new Set([...(A && A.letras) || [], ...(A && A.cer) || [], ...(A && A.dl) || []].map((x) => x.t));
    // todo lo demás que cotiza hoy en BYMA (bonos en pesos, letras, CER, ON en pesos…), al instante desde data912
    const vivo = {};
    const Ls = await Promise.all(["arg_bonds", "arg_notes", "arg_corp"].map((k) => fetch("https://data912.com/live/" + k).then((r) => (r.ok ? r.json() : [])).catch(() => [])));
    Ls.forEach((L) => (Array.isArray(L) ? L : []).forEach((x) => { if (x && x.symbol && x.c > 0) vivo[x.symbol] = x.c; }));
    BONOS_IDX = { idx, pesos, vivo };
  } catch (e) { BONOS_IDX = { idx: {}, pesos: new Set(), vivo: {} }; }
  return BONOS_IDX;
}
// bono, letra u ON que no sigue la solapa Argentina pero cotiza hoy: se valúa con su precio de mercado.
// Moneda: más de 1.000 cada 100 nominales = pesos; terminado en D o C (y barato) = dólares; si no, pesos (letras, CER, dólar linked).
function bonoMercado(raw) {
  if (!BONOS_IDX) return null;
  const t = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), p = BONOS_IDX.vivo[t];
  if (!(p > 0)) return null;
  return { t, p, mon: p > 1000 ? "ARS" : /[DC]$/.test(t) ? "USD" : "ARS" };
}
// último día que cotizó (para avisar que un bono ya venció)
const ultimoDia = (t) => fetch("https://data912.com/historical/bonds/" + encodeURIComponent(t)).then((r) => (r.ok ? r.json() : null)).then((v) => (Array.isArray(v) && v.length && v[v.length - 1].date ? v[v.length - 1].date : null)).catch(() => null);
function bonoDe(raw) {
  if (!BONOS_IDX) return null;
  const t = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), I = BONOS_IDX.idx;
  for (const c of [BOPREAL_ALIAS[t], t, t + "D", t.replace(/[OCD]$/, "") + "D"]) if (c && I[c]) return c;
  return null;
}
// parece renta fija aunque la app no la siga (TX26, PR17, DICP, LECAP…): mejor explicarlo que pedir su precio
const pareceRentaFija = (t, fila) => (BONOS_IDX && BONOS_IDX.pesos.has(t)) || /^(TX|TZX|TV|TY|TO|TC|PR|DICP|DIP0|PARP|CUAP|BPY|BPO|BP[A-D]\d|S\d{2}[A-Z]\d|T\d{2}[A-Z]\d|X\d{2}[A-Z]\d|LEC|BONCAP|BONTE|BONCER|GD|AL|AE)\d*[A-Z0-9]*$/.test(t) && /\d/.test(t) || /\bbono|obligac|letra|lecap|boncap|\bon\b|\bcer\b|bopreal/.test(fila);
function guardarBonosImp(reemplazar) {
  if (!BONOSIMP.length && !BONOSVENDIDOS.length && !reemplazar) return 0;
  try {
    const uid = (window.__auth && window.__auth.uid) || "anon", k = "cc.bonos." + uid;
    let L = []; try { L = JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { L = []; }
    if (!Array.isArray(L)) L = [];
    // el archivo manda: si el bono ya estaba cargado, se actualizan sus nominales y su precio de compra; si el archivo
    // dice que lo vendiste todo, se borra. Con "Reemplazar", los bonos importados antes que el archivo no trae se borran
    // (los que cargaste a mano se conservan).
    const enArch = new Set(BONOSIMP.map((b) => b.t));
    L = L.filter((x) => !BONOSVENDIDOS.includes(x.t) && !(reemplazar && x.imp && !enArch.has(x.t)));
    BONOSIMP.forEach((b) => { const i = L.findIndex((x) => x.t === b.t); if (i >= 0) L[i] = { ...L[i], ...b }; else L.push(b); });
    if (window.__bonosGuardar) window.__bonosGuardar(L); else localStorage.setItem(k, JSON.stringify(L.filter((b) => b.t && b.vn > 0)));
    if (window.__pushActivo && window.__pushActivo() && window.__pushResinc) window.__pushResinc();
    return BONOSIMP.length;
  } catch (e) { return 0; }
}

const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => { const F = [...e.dataTransfer.files]; if (F.length) handleMany(F); });
$("impFile").addEventListener("change", (e) => { const F = [...e.target.files]; if (F.length) handleMany(F); e.target.value = ""; });
window.__impHandle = (f) => handleMany(f instanceof File ? [f] : [...f]); // para lo que se eligió antes de que llegara este código

function conciliar(REF, S, ops) {
  const clave = (raw) => {
    const tk = pickTicker(raw, S); if (!tk) return null;
    if (!tk.renta && S[tk.t]) return tk.t;
    if (!tk.renta) { const lo = localDe(tk, S); if (lo && S[lo.t]) return lo.t; }
    const r = tk.raw || tk.t, b = bonoDe(r) || (bonoMercado(r) || {}).t; return b || null; // pesos, dólares, fondos: no se comparan
  };
  const ten = {}, crudo = {}; REF.forEach(({ raw, q }) => { const k = clave(raw); if (k) { ten[k] = (ten[k] || 0) + q; crudo[k] = crudo[k] || raw; } });
  const rat = {}; ops.forEach((o) => { if (o.ratio && !o.bloq) rat[o.t] = o.ratio; });
  const app = {}; (RESULT || []).filter((e) => e.pv == null && e.q > 0).forEach((e) => { app[e.t] = (app[e.t] || 0) + e.q * (rat[e.t] || 1); });
  BONOSIMP.forEach((b) => { app[b.t] = (app[b.t] || 0) + b.vn; });
  const ks = [...new Set(Object.keys(ten).concat(Object.keys(app)))].sort();
  if (!ks.length) return "";
  const n0 = (x) => (x || 0).toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 2 });
  const igual = (a, b) => Math.abs(a - b) <= Math.max(0.6, 0.005 * Math.max(a, b));
  const ok = [], sobra = [], falta = [];
  ks.forEach((k) => { const a = app[k] || 0, b = ten[k] || 0; if (igual(a, b)) ok.push(k); else if (a > b) sobra.push(k); else falta.push(k); });
  const esBono = (k) => !S[k] && (!!(BONOS_IDX && BONOS_IDX.idx[k]) || !!bonoMercado(crudo[k] || k));
  // cuánto completar: en acciones, lo que tiene el broker menos lo que dejan los movimientos (compras − ventas, sin las
  // entradas ya completadas). Así una venta de esos títulos anteriores al archivo también queda cubierta, en una vuelta.
  const neto = {}; ops.forEach((o) => { if (o.bloq || o.relleno) return; neto[o.t] = (neto[o.t] || 0) + (o.side === "C" ? o.q : -o.q); });
  const dif = {};
  falta.filter((k) => ten[k] > 0).forEach((k) => {
    const bono = esBono(k), raw = crudo[k] || k;
    if (bono) { dif[k] = { q: ten[k] - (app[k] || 0), raw, bono, suma: true }; return; }
    const q = ten[k] - (neto[k] || 0), ya = TEN_FILL && TEN_FILL[k] ? TEN_FILL[k].q : 0;
    if (q > 0 && Math.abs(q - ya) > 1e-6) dif[k] = { q, raw, bono };
  });
  CONC = { ok: ok.length, sobra, falta, dif };
  if (!sobra.length && !falta.length) return `<div class="imp-ok">✓ <b>Coincide con la tenencia de tu broker</b>: ${ok.length} de ${ks.length} ${ks.length === 1 ? "activo" : "activos"} con la misma cantidad.</div>`;
  let t = `<div class="imp-pend imp-conc"><b>Comparé con la tenencia de tu broker:</b> ${ok.length} de ${ks.length} coinciden.`;
  if (sobra.length) t += `<br><b>La app tendría más que tu broker</b> (revisá antes de guardar): ${sobra.slice(0, 8).map((k) => `${esc(k)}: la app ${n0(app[k])}, tu broker ${n0(ten[k])}`).join(" · ")}${sobra.length > 8 ? "…" : ""}. Puede faltar una venta en los archivos o haber una fila mal leída: avisanos con el botón de abajo.`;
  if (falta.length && TEN_FILL) t += `<br><b>Tu broker tiene más</b> y no lo pude completar: ${falta.slice(0, 8).map((k) => `${esc(k)}: la app ${n0(app[k])}, tu broker ${n0(ten[k])}`).join(" · ")}${falta.length > 8 ? "…" : ""} (falta su precio o su ratio).`;
  else if (falta.length) t += `<br><b>Tu broker tiene más</b>: ${falta.slice(0, 8).map((k) => `${esc(k)}: la app ${n0(app[k])}, tu broker ${n0(ten[k])}`).join(" · ")}${falta.length > 8 ? "…" : ""}. Suele ser porque esas compras son anteriores a los archivos: elegí también el archivo de movimientos de antes (todos juntos).`;
  return t + "</div>";
}
let CONC = null;
// Títulos que tu broker tiene y los movimientos no muestran (te los transfirieron desde otro broker: el CSV de
// movimientos de Cocos, por ejemplo, no trae esas entradas). Con la tenencia se completan solos, como una entrada
// por transferencia al precio de mercado del primer día del archivo. { t: { q, raw, bono } } en unidades del broker.
let TEN_FILL = null, TEN_IT = 0;

// ---------- varios archivos a la vez ----------
// Cocos baja un archivo por año; otros, por mes o por rango. Se eligen todos juntos y se importan como uno solo
// (las filas que se repiten porque dos archivos se pisan se cuentan una vez). Si entre ellos hay un reporte de
// TENENCIA (lo que tenés hoy), no se importa: se usa para comparar cantidad por cantidad (conciliación).
let REF_TEN = null; // [{ raw, q, mon }] de la tenencia del broker
const esTenenciaDet = (d) => !!d && d.map.ticker != null && d.map.cant != null && (d.map.fecha == null || esTenencia(d.head, d.map));
const fdIso = (d) => (d ? d.split("-").reverse().join("/") : "");
async function handleMany(files) {
  files = files.filter(Boolean);
  REF_TEN = null; EF_USR = null; TEN_FILL = null; TEN_IT = 0;
  if (files.length <= 1) return handle(files[0]);
  $("impDone").textContent = "";
  if (!M() || !M().logged()) { $("impMsg").textContent = "Entrá con tu cuenta para importar."; return; }
  if (files.length > 30) { $("impMsg").textContent = "Elegí hasta 30 archivos por vez."; return; }
  if (files.some((f) => f.size > 15e6)) { $("impMsg").textContent = "Algún archivo es muy grande (más de 15 MB)."; return; }
  $("impName").textContent = `${files.length} archivos`; RATIO_OVR = {};
  $("impMsg").textContent = `Leyendo ${files.length} archivos…`;
  const L = [];
  for (const f of files) {
    let rows; try { rows = seccionesIB(await readFile(f)); } catch (e) { $("impMsg").textContent = `No se pudo leer ${f.name}: ${e.message || e}. Probá exportarlo como CSV.`; return; }
    const d = detect(rows);
    if (!d) { $("impMsg").textContent = `En ${f.name} no encontré las columnas (fecha, especie, cantidad…).`; $("impStep2").hidden = true; return; }
    L.push({ f, rows, d });
  }
  const ten = L.filter((x) => esTenenciaDet(x.d)), mov = L.filter((x) => !esTenenciaDet(x.d));
  if (!mov.length) { $("impMsg").textContent = "Todos los archivos son de tenencia (lo que tenés hoy). Para cargar tu cartera hacen falta los de movimientos u operaciones; la tenencia sirve para comparar."; $("impStep2").hidden = true; return; }
  const firma = (d) => d.head.map((h) => norm(h)).join("|");
  if (new Set(mov.map((x) => firma(x.d))).size > 1) {
    $("impMsg").textContent = "Estos archivos tienen columnas distintas (¿son de brokers distintos?). Importá cada broker por separado, cada uno en su propia cartera (el selector de carteras está arriba de Mi cartera) y vas a ver el total en \"Todas\".";
    $("impStep2").hidden = true; return;
  }
  const base = mov[0], out = base.rows.slice(0, base.d.hi + 1), visto = new Map();
  out.delim = base.rows.delim;
  let rep = 0;
  mov.forEach((x, i) => x.rows.slice(x.d.hi + 1).forEach((r) => {
    if (!r || !r.some((c) => String(c ?? "").trim())) return;
    const k = JSON.stringify(r.map((c) => String(c ?? "").trim())), o = visto.get(k);
    if (o != null && o !== i) { rep++; return; } // la misma fila en otro archivo (períodos que se pisan)
    visto.set(k, i); out.push(r);
  }));
  ROWS = out; DET = detect(ROWS);
  if (!DET) { $("impMsg").textContent = "No encontré las columnas (fecha, especie, cantidad…)."; $("impStep2").hidden = true; return; }
  REF_TEN = ten.length ? leerTenencia(ten) : null;
  $("impMsg").textContent = `Leí ${ROWS.length - DET.hi - 1} filas de ${mov.length} ${mov.length === 1 ? "archivo" : "archivos"} de movimientos${rep ? ` (${rep} repetidas entre archivos, contadas una vez)` : ""}${ten.length ? ` y la tenencia de ${ten.map((x) => x.f.name).join(", ")} para comparar` : ""}.`;
  buildMap();
  $("impStep2").hidden = false;
  run();
}
function leerTenencia(L) {
  const out = [];
  L.forEach(({ rows, d }) => {
    const data = rows.slice(d.hi + 1), st = numStyle(data, [d.map.cant], rows.delim);
    data.forEach((r) => { if (!r) return; const raw = String(r[d.map.ticker] ?? "").trim(), q = Math.abs(toNum(r[d.map.cant], st));
      if (raw && q > 0 && isFinite(q) && !/^total/i.test(raw)) out.push({ raw, q }); });
  });
  return out.length ? out : null;
}
$("impCancel").onclick = () => { ROWS = DET = RESULT = null; EF_USR = null; TEN_FILL = null; TEN_IT = 0; $("impStep2").hidden = true; $("impMsg").textContent = ""; $("impName").textContent = "CSV o Excel · podés elegir varios"; };

async function handle(file) {
  if (!file) return;
  $("impDone").textContent = "";
  if (!M() || !M().logged()) { $("impMsg").textContent = "Entrá con tu cuenta para importar."; return; }
  if (file.size > 15e6) { $("impMsg").textContent = "El archivo es muy grande (más de 15 MB)."; return; }
  $("impName").textContent = file.name; RATIO_OVR = {};
  $("impMsg").textContent = "Leyendo el archivo…";
  try { ROWS = await readFile(file); }
  catch (e) { $("impMsg").textContent = "No se pudo leer el archivo: " + (e.message || e) + ". Probá exportarlo como CSV."; return; }
  ROWS = seccionesIB(ROWS);
  DET = detect(ROWS);
  if (!DET) { $("impMsg").textContent = "No encontré las columnas (fecha, especie, cantidad…). Probá con otro formato o con la planilla modelo."; $("impStep2").hidden = true; return; }
  $("impMsg").textContent = `Leí ${ROWS.length - DET.hi - 1} filas.`;
  buildMap();
  $("impStep2").hidden = false;
  run();
}

function buildMap() {
  $("impMap").innerHTML = FIELDS.map(([k, label, req]) => `<label>${esc(label)}${req ? "" : " (opcional)"}<select data-map="${k}"><option value="">— no está —</option>${DET.head.map((h, j) => `<option value="${j}"${DET.map[k] === j ? " selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`).join("");
  document.querySelectorAll("[data-map]").forEach((s) => s.onchange = () => { DET.map[s.dataset.map] = s.value === "" ? undefined : +s.value; run(); });
}
document.querySelectorAll("input[name=cur],input[name=mode]").forEach((r) => r.addEventListener("change", () => ROWS && run()));

// Interactive Brokers manda un solo CSV con secciones ("Trades", "Dividends"…), cada una con su encabezado. Se deja
// la de operaciones y los dividendos se pasan a sus columnas (si no, los dividendos se perdían).
function seccionesIB(rows) {
  if (!rows || rows.filter((r) => r && String(r[1]).trim() === "Header").length < 2) return rows;
  const hT = rows.find((r) => r && /^trades$/i.test(String(r[0]).trim()) && String(r[1]).trim() === "Header");
  if (!hT) return rows;
  const head = hT.map((c) => norm(c)), col = (rx) => head.findIndex((h) => rx.test(h));
  const cSym = col(/^symbol$/), cFecha = col(/^date\/time$|^date$/), cQ = col(/^quantity$/), cPx = col(/price/), cCur = col(/^currency$/);
  const out = [hT];
  rows.forEach((r) => {
    if (!r || String(r[1]).trim() !== "Data") return;
    const sec = String(r[0]).trim().toLowerCase();
    if (sec === "trades") { out.push(r); return; }
    if (sec === "dividends" && cSym >= 0 && cFecha >= 0 && cQ >= 0 && cPx >= 0) {
      const [, , cur, fecha, desc, monto] = r, m = /^([A-Z][A-Z0-9.]{0,6})\s*\(/.exec(String(desc || "").trim());
      if (!m || !fecha || /total/i.test(String(cur))) return;
      const x = new Array(hT.length).fill(""); x[0] = "Dividends"; x[1] = "Dividend"; x[cSym] = m[1]; x[cFecha] = fecha; x[cQ] = 1; x[cPx] = monto; if (cCur >= 0) x[cCur] = cur;
      out.push(x);
    }
  });
  return out;
}

// Reportes que NO son movimientos:
//  · de resultados o ganancias (una fila por lote, con fecha y precio de compra y de venta): cada fila se abre en una
//    compra y, si tiene fecha de venta, una venta. Antes todo quedaba como compra y la cartera mostraba lo ya vendido.
//  · de tenencia (lo que tenés a una fecha, sin compras ni ventas): se avisa que conviene importar los movimientos.
function lotesRealizados(head, mp) {
  const h = head.map((x) => norm(x)), idx = (rx) => h.findIndex((x) => rx.test(x));
  const fc = idx(/fecha.*(compra|apertura|entrada|ingreso|adquisici)/), fv = idx(/fecha.*(venta|cierre|salida|egreso|enajenaci)/);
  const pc = idx(/(precio|cotiz|px).*(compra|apertura|entrada|ingreso|adquisici)|^ppc$|precio promedio|costo unit/), pv = idx(/(precio|cotiz|px).*(venta|cierre|salida|egreso)/);
  if (fc < 0 || fv < 0 || mp.tipo != null) return null;
  return { fc, fv, pc, pv };
}
function expandirLotes(data, mp, L, n) {
  const F = n, P = n + 1, T = n + 2, out = [];
  data.forEach((r) => {
    if (!r || !String(r[L.fc] ?? "").trim()) { out.push(r); return; }
    const c = r.slice(); c[F] = r[L.fc]; c[P] = L.pc >= 0 ? r[L.pc] : r[mp.precio]; c[T] = "Compra"; out.push(c);
    if (String(r[L.fv] ?? "").trim()) { const v = r.slice(); v[F] = r[L.fv]; v[P] = L.pv >= 0 ? r[L.pv] : ""; v[T] = "Venta"; out.push(v); }
  });
  return { data: out, mp: { ...mp, fecha: F, precio: P, tipo: T, importe: undefined } };
}
const esTenencia = (head, mp) => mp.tipo == null && head.some((x) => /tenencia|valuaci|valorizad|valor actual|valor de mercado|variaci|precio promedio|^ppc$|resultado no realizado|% cartera/.test(norm(x)));

async function run() {
  await RATP;
  let S = M().series(); let mp = DET.map;
  if (M().cargarSeries && mp.ticker != null) {
    const pedir = new Set();
    ROWS.slice(DET.hi + 1).forEach((r) => { const tk = pickTicker(r[mp.ticker], S); if (tk && !tk.renta && !S[tk.t]) { pedir.add(tk.t);
      // también la acción de la bolsa porteña (METR → METR.BA; METRD → METR.BA)
      if (!/\./.test(tk.t)) { const b = tk.raw || tk.t; pedir.add(b + ".BA"); if (/[DC]$/.test(b) && b.length > 3) { pedir.add(b.slice(0, -1) + ".BA"); pedir.add(b.slice(0, -1)); } }
      // la especie en dólares con punto (BA.C, CAR.D, BMA.D): se busca la de base
      if (/\.[DC]$/.test(tk.raw || tk.t)) { const b = (tk.raw || tk.t).slice(0, -2); pedir.add(ALIAS[b] ? ALIAS[b][0] : b); } } });
    (REF_TEN || []).forEach(({ raw }) => { const tk = pickTicker(raw, S); if (tk && !tk.renta && !S[tk.t]) pedir.add(tk.t); });
    if (pedir.size) { $("impMsg").textContent = "Buscando en la bolsa los precios de " + [...pedir].filter((t) => !t.endsWith(".BA")).slice(0, 8).join(", ") + "…"; S = await M().cargarSeries([...pedir]); $("impMsg").textContent = ""; }
    if ([...pedir].some((t) => !S[t] && !t.endsWith(".BA"))) await cargarBonos();
  }
  const at = (t, d) => atSeries(S[t], d);
  const mode = document.querySelector("input[name=mode]:checked").value;
  const curSel = document.querySelector("input[name=cur]:checked").value;
  const miss = ["fecha", "ticker", "cant"].filter((k) => mp[k] == null);
  if (mp.precio == null && mp.importe == null) miss.push("precio o importe");
  if (miss.length) { show(null, `Falta elegir la columna de: ${miss.join(", ")}.` + (miss.includes("fecha") && esTenencia(DET.head, mp) ? " <div class=\"imp-pend\"><b>Este archivo parece un reporte de tenencia</b> (lo que tenés hoy, sin las compras y ventas). Para que la app sepa cuánto pagaste y cuándo, exportá desde tu broker los <b>movimientos</b> u <b>operaciones</b> (en Cocos: Actividad; en Balanz: Movimientos; en IOL: Operaciones).</div>" : "")); return; }
  if (!S.SPY) { // los precios todavía no llegaron: se reintenta solo apenas estén (hasta ~1 minuto)
    run.espera = (run.espera || 0) + 1;
    show(null, run.espera < 75 ? "Cargando los precios… la vista previa aparece sola en unos segundos." : "No pude cargar los precios. Revisá tu conexión y volvé a elegir el archivo.");
    if (run.espera < 75) { clearTimeout(run.t); run.t = setTimeout(() => ROWS && run(), 800); }
    return;
  }
  run.espera = 0;
  const start = S.SPY[0][0], hoy = today();
  let data = ROWS.slice(DET.hi + 1);
  const LOTES = lotesRealizados(DET.head, mp), TENENCIA = !LOTES && esTenencia(DET.head, mp);
  // broker del exterior (Schwab, Interactive Brokers…: columnas en inglés): sus dólares son dólares de afuera (como el
  // cable), no dólar MEP. Si no, el costo quedaba ~3 % más bajo.
  const EXTERIOR = DET.head.some((h) => /^(symbol|quantity|qty|price|t\. price|action|date|date\/time|trade date|amount|proceeds|currency)$/.test(norm(h)))
    && !DET.head.some((h) => /fecha|cantidad|precio|especie|operaci|moneda|importe|monto|tipo|ticker|activo|instrumento|cotizaci/.test(norm(h)));
  if (LOTES) ({ data, mp } = expandirLotes(data, mp, LOTES, Math.max(DET.head.length, ...data.map((r) => (r ? r.length : 0)))));
  ORDEN_FECHA = ordenFechas(data.map((r) => r[mp.fecha]));
  let style = numStyle(data, [mp.cant, mp.precio, mp.importe], ROWS.delim);
  // Empate: los números no dicen si "18.293" es dieciocho mil o dieciocho (solo enteros con punto o coma cada 3 cifras).
  // Se decide con el mercado: en qué lectura el precio de cada fila da el ratio conocido del CEDEAR (o uno posible).
  if (numStyle.empate && mp.precio != null && data.some((r) => /^\d{1,3}([.,]\d{3})+$/.test(String(r[mp.precio] ?? "").trim()))) {
    if (MEP == null) MEP = (await loadMEP()) || false;
    if (CCL == null) CCL = (await loadCCL()) || false;
    const APR0 = ratiosGuardados();
    const puntos = (st) => { let p = 0; data.slice(0, 60).forEach((r) => {
      const tk = pickTicker(r[mp.ticker], S), f = toDate(r[mp.fecha]), px = Math.abs(toNum(r[mp.precio], st)); if (!tk || tk.renta || !f || !(px > 0)) return;
      const u = at(tk.t, f), c = CCL ? atSeries(CCL, f) : null, m = MEP ? atSeries(MEP, f) : null; if (!(u > 0)) return;
      const conocido = tk.ratio || CEDEAR[tk.t] || APR0[tk.t];
      const rs = [c ? (u * c) / px : null, c && m ? (u * c) / m / px : null, u / px].filter((x) => x > 0);
      if (conocido && rs.some((x) => Math.abs(Math.log(x / conocido)) < 0.12)) p += 2;
      else if (rs.some((x) => x > 0.8 && x < 1.25 || RATIOS.some((k) => Math.abs(Math.log(x / k)) < 0.04))) p += 1;
    }); return p; };
    const pa = puntos("ar"), pu = puntos("us");
    if (pa !== pu) style = pa > pu ? "ar" : "us";
  }

  // 1) interpretar filas
  const ops = [], divRows = [], bops = [], transfC = [], skip = { otros: 0, sinPrecio: new Map(), pend: new Set(), rentaPesos: new Set(), fecha: 0, datos: 0 };
  for (const r of data) {
    const tipoTxt = norm(mp.tipo != null ? r[mp.tipo] : r.join(" "));
    const filaTxt = norm(r.join(" "));
    if (/\bfondos?\b|money market|\bfci\b|rescate a |suscripcion desde/.test(filaTxt)) { skip.otros++; continue; }
    if (/\b(cancelad[ao]s?|rechazad[ao]s?|anulad[ao]s?)\b/.test(filaTxt)) { skip.otros++; continue; } // órdenes que no se ejecutaron
    // dividendos cobrados
    if (/dividend|\bdiv\b|\bdiv\./.test(tipoTxt)) {
      const tk = pickTicker(r[mp.ticker], S) || pickTicker(mp.tipo != null ? r[mp.tipo] : "", S);
      const f = toDate(r[mp.fecha]);
      const bruto = mp.importe != null ? toNum(r[mp.importe], style) : NaN;
      if (bruto < 0) { skip.otros++; continue; } // retención o impuesto sobre el dividendo
      let amt = Math.abs(bruto);
      if (!(amt > 0) && mp.precio != null && mp.cant != null) amt = Math.abs(toNum(r[mp.precio], style) * toNum(r[mp.cant], style));
      if (!tk || tk.renta || !f || !(amt > 0)) { skip.otros++; continue; }
      const monTxt = mp.moneda != null ? norm(r[mp.moneda]) : "";
      const cur = /peso|ars|^a?r?\$$/.test(monTxt) ? "ARS" : "USD"; // mismo criterio que en las compras ("AR$" también es pesos)
      divRows.push({ t: tk.t, f, amt, cur, mon: monTxt });
      continue;
    }
    let side = /venta|vta\b|sell|rescate/.test(tipoTxt) ? "V" : /compra|cpra\b|buy|suscrip/.test(tipoTxt) ? "C" : null;
    if (!side && mp.tipo != null) { const t1 = tipoTxt.trim(); if (/^(v|vta|s|sld)\.?$/.test(t1)) side = "V"; else if (/^(c|cpa|b)\.?$/.test(t1)) side = "C"; } // "C" / "V"
    // transferencia de títulos a otro broker (egreso) o desde otro broker (ingreso): cuenta como venta o compra al
    // precio de mercado de ese día (el archivo no trae precio). Sin esto, lo transferido quedaba abierto para siempre.
    let transf = false;
    const esTit = /transfer|egreso|ingreso|retiro de t|recepci|entrega de t|custodia|deposito de t|alta de t|baja de t/.test(tipoTxt) && !/fondos|dinero|efectivo|pesos|dolares|cuenta bancaria|cbu|ratio|split|canje|cambio|conversi/.test(tipoTxt);
    if (!side && esTit && mp.cant != null && r[mp.ticker]) {
      const qn = toNum(r[mp.cant], style);
      if (qn && isFinite(qn)) { side = qn < 0 || /egreso|retiro|salida|envio|a otro/.test(tipoTxt) ? "V" : "C"; transf = true; }
    }
    if (!side && mp.cant != null && !esTit && !/caucion|dividend|renta|amortiz|deposito|extracci|transferencia|colocador|tomador|ratio|split|canje|retencion|impuesto|comision|ingreso|egreso|recepci|entrega|custodia|liquidaci/.test(tipoTxt)) {
      const qn = toNum(r[mp.cant], style); // "Operación de mercado" con cantidad 40 o −20: el signo dice si es compra o venta
      if (qn && isFinite(qn)) side = qn < 0 ? "V" : "C";
    }
    // BONOS: un ingreso por canje (el de deuda de 2020, de donde viene el DICP de mucha gente), una licitación o una
    // transferencia es una tenencia real aunque no sea una compra: entra con sus nominales (sin precio de compra)
    let bonoMov = false;
    if (!side && mp.cant != null && r[mp.ticker] && /canje|licitaci|suscrip|colocaci|ingreso|egreso|alta|baja|recepci|transfer|entrega/.test(tipoTxt) && !/fondos|dinero|efectivo|cbu|cuenta bancaria|ratio|split/.test(tipoTxt)) {
      const t0 = pickTicker(r[mp.ticker], S), raw = t0 && (t0.raw || t0.t);
      if (raw && !S[t0.t] && (bonoDe(raw) || bonoMercado(raw))) { const qn = toNum(r[mp.cant], style); if (qn && isFinite(qn)) { side = qn < 0 || /egreso|baja|salida|entrega|a otro/.test(tipoTxt) ? "V" : "C"; bonoMov = true; } }
    }
    if (!side) { skip.otros++; continue; }
    if (!transf && !bonoMov && /caucion|dividend|renta|amortiz|deposito|extracci|transferencia|colocador|tomador/.test(tipoTxt)) { skip.otros++; continue; }
    let tk = pickTicker(r[mp.ticker], S);
    if (!tk) { skip.datos++; continue; }
    if (!S[tk.t] && !tk.renta) { const lo = localDe(tk, S); if (lo) tk = lo; }
    if (!S[tk.t] || tk.renta) { // ¿bono u obligación negociable? va a "Tus bonos y ON" (solapa Argentina)
      const bt = bonoDe(tk.raw || tk.t), f = toDate(r[mp.fecha]);
      const bg = bt ? null : bonoMercado(tk.raw || tk.t);
      if (bt || bg) {
        const q = Math.abs(toNum(r[mp.cant], style));
        let price = mp.precio != null ? Math.abs(toNum(r[mp.precio], style)) : NaN;
        if (!(price > 0) && mp.importe != null && q > 0) price = Math.abs(toNum(r[mp.importe], style)) / q;
        const monTxt = mp.moneda != null ? norm(r[mp.moneda]) : "";
        const cur = curSel === "ARS" ? "ARS" : curSel === "USD" || curSel === "USC" ? "USD" : /peso|ars|^a?r?\$$/.test(monTxt) ? "ARS" : /dolar|usd|u\$s|us\$|mep|cable|^[dc]$/.test(monTxt) ? "USD" : /[DC]$/.test(tk.raw || "") ? "USD" : null;
        if (q > 0 && f) { bops.push({ t: bt || bg.t, gen: bg, side, q, price: price > 0 ? price : null, cur, f, mov: bonoMov || transf }); continue; }
      }
      if (tk.renta || pareceRentaFija(tk.raw || tk.t, filaTxt)) { skip.rentaPesos.add(tk.raw || tk.t); continue; }
    }
    if (!S[tk.t]) { skip.sinPrecio.set(tk.t, (skip.sinPrecio.get(tk.t) || 0) + 1); if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(tk.t) && !/bono|obligac|letra|caucion|\bon\b|fci|fondo/.test(norm(r.join(" ")))) skip.pend.add(tk.t); continue; }
    const f = toDate(r[mp.fecha]);
    if (!f || f > hoy) { skip.fecha++; continue; }
    const q = Math.abs(toNum(r[mp.cant], style));
    let price = mp.precio != null ? Math.abs(toNum(r[mp.precio], style)) : NaN;
    if (!(price > 0) && mp.importe != null && q > 0) price = Math.abs(toNum(r[mp.importe], style)) / q;
    // la columna "precio" trae el total de la operación (igual al importe, con más de un título): se divide por la cantidad
    if (price > 0 && q > 1 && mp.importe != null) { const im0 = Math.abs(toNum(r[mp.importe], style)); if (im0 > 0 && Math.abs(price / im0 - 1) < 0.03) price = im0 / q; }
    if (transf) { // se decide después de leer todo el archivo (puede ser el reflejo de un boleto)
      if (q > 0) { const u0 = at(tk.t, f); if (u0) { transfC.push({ side, t: tk.t, raw: tk.raw, f, q, price: u0, cur: "USC", ratio: tk.ratio, imp: null, transf: true }); continue; } }
      skip.otros++; continue;
    }
    if (!(q > 0) || !(price > 0)) { skip.datos++; continue; }
    const monTxt = mp.moneda != null ? norm(r[mp.moneda]) : "";
    // cuenta internacional del mismo broker (Balanz, Cocos…): la fila dice el mercado de afuera (NYSE, NASDAQ, Exterior)
    const afuera = !tk.usd && r.some((c) => FUERA.test(norm(String(c == null ? "" : c)).trim()));
    let cur = curSel !== "auto" ? curSel
      : /cable|exterior|\bext\b|\bccl\b|^c$/.test(monTxt) ? "USC" // dólar cable (afuera): ya vale como dólar CCL
      : /dolar|usd|u\$s|us\$|mep|^d$/.test(monTxt) ? (tk.usd === "C" || ((EXTERIOR || afuera) && !tk.usd) ? "USC" : "USD")
      : /peso|ars|^a?r?\$$/.test(monTxt) ? "ARS"
      : tk.usd === "C" ? "USC" : tk.usd ? "USD" : afuera ? "USC" : null;
    const imp = mp.importe != null ? Math.abs(toNum(r[mp.importe], style)) : NaN; // con comisiones e impuestos
    // bonos y ON cotizan cada 100 nominales: el importe da cantidad × precio ÷ 100. Una acción nunca: se decide con el mercado
    const por100 = imp > 0 && Math.abs(Math.log(imp / ((q * price) / 100))) < Math.log(1.04);
    ops.push({ side, t: tk.t, raw: tk.raw, f, q, price, cur, ratio: tk.ratio, imp: imp > 0 && !por100 ? imp : null, mon: monTxt, por100, txt: String(r[mp.ticker] || ""), tkUsd: tk.usd || null });
  }
  // movimientos de títulos (ingreso / egreso / transferencia): muchos brokers anotan, además del boleto, la entrada o
  // salida de los títulos de esa misma compra o venta. Ese reflejo NO es otra operación: si hay un boleto del mismo
  // activo, del mismo lado y por la misma cantidad en esos días, se ignora. Si no lo hay, es una transferencia real.
  const dias = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  let reflejos = 0;
  for (const x of transfC) {
    const igual = (q) => Math.abs(q - x.q) <= Math.max(1e-6, x.q * 0.001);
    const cerca = ops.filter((o) => !o.transf && o.t === x.t && o.side === x.side && dias(o.f, x.f) <= 7);
    const porDia = {}; cerca.forEach((o) => { porDia[o.f] = (porDia[o.f] || 0) + o.q; }); // boletos partidos del mismo día
    if (cerca.some((o) => igual(o.q)) || Object.values(porDia).some(igual)) { reflejos++; skip.otros++; continue; }
    ops.push(x);
  }
  const RELLENO = [];
  if (TEN_FILL) {
    const f0 = ops.map((o) => o.f).concat(bops.map((b) => b.f)).sort()[0] || hoy;
    for (const [t, x] of Object.entries(TEN_FILL)) {
      if (!(x.q > 0)) continue;
      if (x.bono) { const g = BONOS_IDX && BONOS_IDX.idx[t] ? null : bonoMercado(x.raw); if (!g && !(BONOS_IDX && BONOS_IDX.idx[t])) continue;
        bops.push({ t, gen: g, side: "C", q: x.q, price: null, cur: null, f: f0, mov: false }); RELLENO.push(t); continue; }
      const tk = pickTicker(x.raw, S), u0 = at(t, f0) || at(t, hoy); if (!u0) continue;
      ops.push({ side: "C", t, raw: (tk && tk.raw) || x.raw, f: f0, q: x.q, price: u0, cur: "USC", ratio: tk ? tk.ratio : undefined, imp: null, transf: true, relleno: true }); RELLENO.push(t);
    }
  }
  // bonos: el ingreso/egreso de títulos que acompaña a un boleto del mismo bono es su reflejo, no otra operación
  for (let i = bops.length - 1; i >= 0; i--) {
    const x = bops[i]; if (!x.mov) continue;
    if (bops.some((o) => !o.mov && o.t === x.t && o.side === x.side && Math.abs(o.q - x.q) <= Math.max(1e-6, x.q * 0.001) && dias(o.f, x.f) <= 7)) { bops.splice(i, 1); skip.otros++; }
  }
  BONOSIMP = []; BONOSVENDIDOS = [];
  // bonos que ya no cotizan (TX26 venció): se avisa la fecha en vez de "no lo sigue"
  skip.vencidos = {};
  if (skip.rentaPesos.size) await Promise.all([...skip.rentaPesos].slice(0, 15).map(async (t) => { const d = await ultimoDia(t); if (d && d < hoy) { skip.vencidos[t] = d; skip.rentaPesos.delete(t); } }));
  if (bops.length) {
    if (bops.some((b) => b.cur !== (b.gen ? b.gen.mon : "USD")) && MEP == null) MEP = (await loadMEP()) || false;
    const mepB = (d) => (MEP ? atSeries(MEP, d) : null), acc = {};
    bops.sort((a, b) => (a.f < b.f ? -1 : 1)).forEach((b) => {
      const mon = b.gen ? b.gen.mon : "USD", a = (acc[b.t] = acc[b.t] || { vn: 0, costo: 0, gen: b.gen }), hoyP = b.gen ? b.gen.p : BONOS_IDX.idx[b.t].p;
      if (b.side === "V") { const sale = Math.min(b.q, a.vn); if (a.vn > 0) a.costo *= 1 - sale / a.vn; a.vn -= sale; return; }
      // precio cada 100 nominales en la moneda del bono (pesos → dólares o al revés con el MEP del día); si vino "por 1 nominal" se lleva a 100
      let px = b.price;
      const cur = b.cur || (px > 1000 ? "ARS" : mon);
      if (px && cur !== mon) { const m = mepB(b.f); px = m ? (mon === "USD" ? px / m : px * m) : (px / hoyP > 20 ? null : px); }
      if (px) { const x1 = Math.abs(Math.log(px / hoyP)), x100 = Math.abs(Math.log((px * 100) / hoyP)); if (x100 < x1) px *= 100; }
      a.vn += b.q; a.costo += px ? (b.q * px) / 100 : NaN;
    });
    BONOSIMP = Object.entries(acc).filter(([, a]) => a.vn > 0.5).map(([t, a]) => ({ t, vn: Math.round(a.vn), pc: isFinite(a.costo) && a.costo > 0 ? round((a.costo / a.vn) * 100, 2) : null, imp: 1, ...(a.gen ? { g: 1, mon: a.gen.mon } : {}) }));
    BONOSVENDIDOS = Object.entries(acc).filter(([, a]) => a.vn <= 0.5).map(([t]) => t); // el archivo dice que ya no los tenés
  }
  const bonosTxt = BONOSIMP.length ? ` <br>También encontré <b>${BONOSIMP.length} ${BONOSIMP.length === 1 ? "bono, letra u ON" : "bonos, letras y ON"}</b> (${BONOSIMP.map((b) => `${esc(b.t)}: ${b.vn.toLocaleString((window.LOC || "es-AR"))} nominales${b.mon === "ARS" ? " en pesos" : ""}`).join(", ")}). Al guardar se suman a <b>Tus bonos y ON</b>, en la solapa Argentina → Mi renta, donde ves cuánto valen hoy y cuándo cobrás.` : "";
  if (!ops.length && !divRows.length) {
    if (BONOSIMP.length) { RESULT = []; DIVRES = []; MERGED = fifo(combinar(M().list(), [])); PEND = [...skip.pend]; show([], "No encontré compras ni ventas de acciones o CEDEARs." + bonosTxt + (PEND.length ? `<div class="imp-pend"><b>${esc(PEND.join(", "))}</b>: no ${PEND.length === 1 ? "encontré su precio" : "encontré sus precios"} en ninguna bolsa. Revisá que el código esté bien escrito.</div>` : "") + skipText(skip, start)); return; }
    const pd = [...skip.pend], red = pd.length && window.__sinBaseAmplia && window.__sinBaseAmplia();
    show(null, "No encontré compras ni ventas de acciones o CEDEARs con precio en la app." + (red ? `<div class="imp-pend"><b>${esc(pd.join(", "))}</b>: no pude bajar ${pd.length === 1 ? "su precio" : "sus precios"} porque falló la conexión. Volvé a importar el archivo en un rato.</div>` : "") + skipText(skip, start)); return;
  }

  // 1b) unir boletos partidos: misma operación, mismo activo, mismo día y misma moneda = una sola,
  //     con la cantidad total y el precio promedio ponderado.
  const filas = ops.length, merged = new Map();
  for (const o of ops) {
    const k = [o.side, o.t, o.f, o.cur || "", o.ratio || "", o.por100 ? "100" : ""].join("|"); // una fila "cada 100 nominales" no se mezcla
    const m = merged.get(k);
    if (!m) { merged.set(k, { ...o }); continue; }
    const q = m.q + o.q;
    m.price = (m.price * m.q + o.price * o.q) / q; m.q = q;
    m.imp = m.imp != null && o.imp != null ? m.imp + o.imp : null;
  }
  ops.length = 0; ops.push(...merged.values());
  const unidas = filas - ops.length;

  // 2) moneda automática por comparación con el precio en EE. UU.
  ops.forEach((o) => { if (!o.cur) { const u = at(o.t, o.f); o.cur = u && o.price / u > 2.5 ? "ARS" : EXTERIOR ? "USC" : "USD"; } });
  const needMEP = ops.some((o) => o.cur === "ARS" || o.cur === "USD") || divRows.length > 0;
  if (needMEP && MEP == null) { $("impMepMsg").textContent = "Buscando el dólar MEP de cada día…"; MEP = (await loadMEP()) || false; }
  if (needMEP && CCL == null) CCL = (await loadCCL()) || false;
  const ccl = (d) => (CCL ? atSeries(CCL, d) : null);
  const mep = (d) => (MEP ? atSeries(MEP, d) : null);
  // "Dólares" sin decir el mercado: si el precio es justo el de Wall Street ese día (y no ~5 % arriba, como cotiza en
  // dólar MEP un CEDEAR 1:1), la compra se hizo afuera, en dólares de afuera. Como MEP, el costo quedaba ~5 % bajo.
  ops.forEach((o) => {
    if (o.cur !== "USD" || o.tkUsd || o.transf || curSel !== "auto") return;
    const u = at(o.t, o.f), k = ccl(o.f) && mep(o.f) ? ccl(o.f) / mep(o.f) : null;
    if (u > 0 && k && Math.abs(Math.log(k)) > 0.03 && Math.abs(Math.log(o.price / u)) < 0.03 && Math.abs(Math.log(o.price / u)) + 0.01 < Math.abs(Math.log(o.price / (u * k)))) o.cur = "USC";
  });
  // red de seguridad contra montos exagerados: con la moneda del archivo, el ratio del CEDEAR (cuántos CEDEAR hacen
  // una acción de afuera) tiene que dar un valor posible (de 1 a 500). Si da menos de 1, el precio es demasiado alto
  // para esa moneda: pasó con precios en pesos rotulados "dólares" (cada CEDEAR quedaba como 1.400 acciones) y con
  // la columna precio trayendo el total. Se prueba la otra moneda y, si no, el precio dividido por la cantidad.
  const monedaCorregida = new Set(), totalCorregido = new Set(), precio100 = new Set();
  {
    const multC = (o, cur) => (cur === "USC" ? 1 : cur === "USD" ? (ccl(o.f) && mep(o.f) ? ccl(o.f) / mep(o.f) : CCL_MEP) : ccl(o.f) || (mep(o.f) ? mep(o.f) * CCL_MEP : null));
    const rDe = (o, cur, px) => { const u = at(o.t, o.f), m = multC(o, cur); return u && m && px > 0 ? (u * m) / px : null; };
    const ok = (o, r) => r != null && (r > 0.8 && r < 1.25 || !!snap(r) || (CEDEAR[o.t] && Math.abs(Math.log(r / CEDEAR[o.t])) < 0.15));
    const imposible = (r, o) => r != null && ((r < 0.8 && !fracOk(r, o && o.t)) || r > 1100);
    // precio cada 100 nominales en una "acción": si el activo tiene un ratio conocido y precio ÷ 100 cierra con el
    // mercado, fue el precio exportado ×100; si no, es un bono u ON con el nombre de la empresa → no se carga como acción
    for (let i = ops.length - 1; i >= 0; i--) { const o = ops[i]; if (!o.por100 || o.transf) continue;
      const rc = o.ratio || CEDEAR[o.t], r1 = rDe(o, o.cur, o.price / 100);
      if (rc && r1 && Math.abs(Math.log(r1 / rc)) < Math.log(1.25)) { o.price /= 100; o.imp = o.q * o.price; precio100.add(o.t); continue; }
      skip.rentaPesos.add((o.txt.match(/\(([A-Z0-9]{2,10})\)\s*$/) || [])[1] || o.raw || o.t); ops.splice(i, 1); }
    ops.forEach((o) => {
      if (o.transf) return; // también si la moneda se eligió a mano: un ratio imposible es imposible
      // con ratio fijo (acciones porteñas, ADR conocidos) se compara contra ese; si no, contra cualquier ratio posible
      const fijo = o.ratio, mal = (r) => r != null && (fijo ? Math.abs(Math.log(r / fijo)) > Math.log(2.5) : imposible(r, o));
      const bien = (r) => r != null && (fijo ? Math.abs(Math.log(r / fijo)) < Math.log(1.5) : ok(o, r));
      const r = rDe(o, o.cur, o.price); if (!mal(r)) return;
      const alt = ["ARS", "USD", "USC"].find((c) => c !== o.cur && bien(rDe(o, c, o.price)));
      if (alt) { o.cur0 = o.cur; o.cur = alt; o.curCorr = 1; monedaCorregida.add(o.t); return; }
      const rc = fijo || CEDEAR[o.t] || ratiosGuardados()[o.t]; // el total solo se reconoce si da justo el ratio conocido
      if (r < rc && o.q > 1 && rc && Math.abs(Math.log((r * o.q) / rc)) < 0.1) { o.price /= o.q; if (o.imp && Math.abs(o.imp / (o.price * o.q * o.q) - 1) < 0.05) o.imp /= o.q; totalCorregido.add(o.t); }
    });
  }
  $("impMepMsg").textContent = needMEP && !MEP ? "No pude bajar el dólar MEP histórico: los CEDEARs en pesos se pasan con el precio en EE. UU. y cada compra pesa lo mismo." : "";

  // 2b) dividendos en US$ (los en pesos se pasan con el MEP del día); se unen los del mismo activo y día

  // 3) ratio y precio en US$ por acción de EE. UU.
  //    El ratio se calcula una vez por activo (mediana de todas sus operaciones) para que compras y ventas sean coherentes.
  // cuántas "unidades de la moneda del boleto" vale 1 dólar de afuera ese día: pesos → CCL; dólar MEP → CCL/MEP
  // (un CEDEAR en MEP cuesta precio_EEUU × CCL ÷ ratio ÷ MEP); dólar cable → 1
  const mult = (o) => o.cur === "USC" ? 1 : o.cur === "USD" ? (ccl(o.f) && mep(o.f) ? ccl(o.f) / mep(o.f) : CCL_MEP) : ccl(o.f) || (mep(o.f) ? mep(o.f) * CCL_MEP : null);
  const nice = (r) => { if (!(r > 0)) return null; const sn = snap(r); if (sn) return sn; const p = Math.pow(10, Math.floor(Math.log10(r)) - 1); return Math.round(r / p) * p; };
  const rT = {};
  ops.forEach((o) => { if (o.ratio != null || o.transf) return; const u = at(o.t, o.f); if (!u) return; const m = mult(o); if (!m) return; (rT[o.t] = rT[o.t] || []).push((u * m) / o.price); });
  const ratioT = {};
  for (const t in rT) {
    const a = rT[t].sort((x, y) => x - y), med = a[a.length >> 1];
    if (med > 0.8 && med < 1.25) { ratioT[t] = 1; continue; }
    // si el activo tiene un ratio conocido y la medición es compatible, se usa ese
    ratioT[t] = CEDEAR[t] && Math.abs(Math.log(med / CEDEAR[t])) < 0.15 ? CEDEAR[t] : nice(med);
  }
  // ratios aprendidos en importaciones anteriores: se reusan para que todos los archivos usen el mismo
  const APR = ratiosGuardados();
  for (const t in ratioT) if (APR[t] && !(CEDEAR[t] === ratioT[t]) && Math.abs(Math.log(ratioT[t] / APR[t])) < 0.15) { ratioT[t] = APR[t]; }
  for (const t in RATIO_OVR) ratioT[t] = RATIO_OVR[t];
  ops.forEach((o) => {
    if (RATIO_OVR[o.t]) { o.ratio = RATIO_OVR[o.t]; return; }
    if (o.ratio != null || !ratioT[o.t]) return;
    o.ratio = ratioT[o.t];
    if (o.transf) return;
    // si esta operación da un ratio el doble (o la mitad) que el resto, hubo un cambio de ratio: se usa el suyo
    const u = at(o.t, o.f), m = mult(o);
    if (u && m) { const e = (u * m) / o.price, sn = snap(e); if (sn && Math.abs(Math.log(e / o.ratio)) > Math.log(1.6)) o.ratio = sn; }
  });
  const RINFO = (RINFO_G = {}); // para mostrar y corregir en la vista previa
  ops.forEach((o) => { if (!o.t.endsWith(".BA") && (o.cur === "ARS" || (o.ratio && o.ratio !== 1))) RINFO[o.t] = { r: o.ratio, med: rT[o.t] ? rT[o.t].sort((x, y) => x - y)[rT[o.t].length >> 1] : null, ovr: !!RATIO_OVR[o.t], conocido: CEDEAR[o.t] === o.ratio, apr: !RATIO_OVR[o.t] && APR[o.t] === o.ratio && CEDEAR[o.t] !== o.ratio }; });
  let fallback = 0;
  const ratioCorregido = new Set();
  for (const o of ops) {
    const u = at(o.t, o.f);
    o.us = u;
    if (o.transf) { // transferencia de títulos: al precio de mercado de ese día, con el ratio del activo
      o.ratio = o.ratio || RATIO_OVR[o.t] || ratioT[o.t] || CEDEAR[o.t] || APR[o.t] || (o.t.endsWith(".BA") ? 1 : null);
      o.usd = o.ratio ? u : null; o.qU = o.ratio ? o.q / o.ratio : null; continue;
    }
    if (o.ratio == null && u) {
      if (o.cur === "USD" || o.cur === "USC") { const r0 = (u * mult(o)) / o.price; o.ratio = r0 > 0.8 && r0 < 1.25 ? 1 : snap(r0); }
      else { const m = mep(o.f); o.ratio = m ? snap((u * m) / o.price) : null; }
    }
    // por CEDEAR, con comisiones (venta: lo que cobraste neto). Si el importe no se parece al precio (más de 25 %),
    // es de otra cosa (lo pedido y no lo operado, un total de varias filas…): se usa el precio
    const pagado = o.imp && o.q && Math.abs(Math.log(o.imp / o.q / o.price)) < Math.log(1.25) ? o.imp / o.q : o.price;
    const cc = ccl(o.f) || (mep(o.f) ? mep(o.f) * CCL_MEP : null);
    // dólar MEP: se lleva a dólar CCL (lo que vale afuera) · dólar cable: ya está afuera · pesos: al CCL del día
    const convDe = (r) => (!r ? null : o.cur === "USC" ? pagado * r : o.cur === "USD" ? (mep(o.f) && cc ? (pagado * r * mep(o.f)) / cc : pagado * r) : cc ? (pagado * r) / cc : null);
    let conv = convDe(o.ratio);
    // Red de seguridad para TODOS los activos: si con ese ratio el costo por acción queda 2, 3, 5… veces lejos del
    // precio de mercado de ese día, el ratio está mal (pasó con VIST, que figuraba 1:1 y es 3:1). Se corrige solo.
    if (conv > 0 && u > 0 && !RATIO_OVR[o.t]) {
      const e = u / conv, k = RAT_SEG.find((x) => Math.abs(Math.log(e / x)) < 0.1), k2 = RAT_SEG.find((x) => Math.abs(Math.log(1 / e / x)) < 0.1);
      if (k) { o.ratio *= k; conv = convDe(o.ratio); ratioCorregido.add(o.t); }
      else if (k2 && o.ratio / k2 >= 1 - 1e-9) { o.ratio /= k2; conv = convDe(o.ratio); ratioCorregido.add(o.t); }
      if ((k || k2) && RINFO_G[o.t]) RINFO_G[o.t].r = o.ratio; // la tabla de la vista previa muestra el corregido
    }
    o.usd = mode === "mep" ? conv : u;
    if (mode === "mep" && conv == null) { o.usd = u; fallback++; }
    o.qU = o.ratio ? o.q / o.ratio : null; // acciones de EE. UU. equivalentes
  }

  // 3b) dividendos en US$ (los en pesos se pasan con el MEP del día); se unen los del mismo activo y día.
  // Control: un cobro no puede ser más del 12 % de lo que valía la tenencia (ni los dividendos extraordinarios llegan); si el archivo no tiene columna de moneda, más del 3 % (un dividendo trimestral rara vez pasa el 2 %). Si el archivo no dice la moneda
  // (o dice dólares) y el monto solo cierra en pesos, es en pesos (antes un dividendo de $ 134.000 quedaba US$ 134.000).
  const dmap = new Map(); let divSinMep = 0; const divPesos = new Set();
  // acciones de EE. UU. que se tenían (archivo + lo ya cargado de antes). El dividendo se paga semanas después de la
  // fecha de corte: se toma lo máximo que se tuvo en los 90 días anteriores (aunque ya se haya vendido).
  const restar = (f, n) => new Date(Date.parse(f) - n * 864e5).toISOString().slice(0, 10);
  const tenencia = (t, f) => Math.max(tenencia1(t, f), tenencia1(t, restar(f, 30)), tenencia1(t, restar(f, 60)), tenencia1(t, restar(f, 90)));
  const tenencia1 = (t, f) => {
    let q = 0; ops.forEach((o) => { if (o.t === t && o.f < f && o.qU > 0) q += o.side === "C" ? o.qU : -o.qU; });
    M().list().forEach((e) => { if (e.t === t && e.q > 0 && e.f < f && !(e.fv && e.fv < f)) q += e.q; });
    return Math.max(0, q);
  };
  // si en las compras la columna moneda vino cruzada (dice pesos y era dólares, o al revés), en los dividendos con esa
  // misma etiqueta también: se usa la moneda corregida cuando la mayoría de las operaciones de esa etiqueta se corrigió
  // (se agrupa por lo que dice la etiqueta: pesos o dólares, escrito de cualquier forma)
  const clase = (c) => (c === "USC" ? "USD" : c);
  const etq = {}; ops.forEach((o) => { if (!o.mon || o.transf || (o.cur0 || o.cur) === "USC") return; const k = clase(o.cur0 || o.cur); const e = (etq[k] = etq[k] || { n: 0, c: {} }); e.n++; if (o.curCorr) e.c[o.cur] = (e.c[o.cur] || 0) + 1; }); // el cable va aparte
  const etqCur = (m) => { const e = etq[m]; const [c, n] = (e ? Object.entries(e.c) : []).sort((a, b) => b[1] - a[1])[0] || []; if (c && n * 2 > e.n) return clase(c);
    // la otra etiqueta no tiene operaciones pero ésta vino cruzada (dólares que eran pesos): las etiquetas están invertidas
    const otra = m === "ARS" ? "USD" : "ARS", eo = etq[otra];
    if (!e && eo && (eo.c[m] || 0) * 2 > eo.n) return otra;
    return null; };
  divRows.forEach((d) => {
    let cur = d.cur;
    const ce = d.mon ? etqCur(clase(d.cur)) : null; if (ce && ce !== cur) { cur = ce; if (ce === "ARS") divPesos.add(d.t); }
    if (cur !== "ARS" && !ce) { const u = at(d.t, d.f), q = tenencia(d.t, d.f), m = mep(d.f); if (u > 0 && q > 0 && m && d.amt > (d.mon ? 0.12 : 0.03) * q * u && (d.amt / m <= 0.05 * q * u || d.amt > 20 * q * u)) { cur = "ARS"; divPesos.add(d.t); } }
    const usd = cur === "ARS" ? (mep(d.f) ? d.amt / mep(d.f) : null) : d.amt; if (usd == null) { divSinMep++; return; } const k = d.t + "|" + d.f; dmap.set(k, { t: d.t, f: d.f, usd: (dmap.get(k)?.usd || 0) + usd }); });
  DIVRES = [...dmap.values()].map((d) => ({ ...d, usd: round(d.usd, 2) }));

  // 4) operaciones normalizadas en acciones de EE. UU. y US$ (compras: precio de compra; ventas: precio de venta)
  const nuevas = [];
  let viejas = 0;
  // ÚLTIMO CONTROL antes de cargar nada (que no se repita lo de una cartera de US$ 877.000 por un archivo mal leído):
  //  · ratio imposible (menos de 1 CEDEAR por acción o más de 1100): la cantidad saldría inventada → no se carga y se avisa;
  //  · costo a más de 3 veces (o menos de un tercio) del precio de mercado de ese día: ninguna operación real pasa a
  //    ese precio → se usa el precio de mercado de ese día y se avisa.
  const bloqueadas = [], aMercado = [];
  for (const o of ops) {
    if (o.transf || o.qU == null) continue;
    if (!ratioPosible(o.ratio, o.t)) { o.bloq = 1; bloqueadas.push(`${o.t} el ${fd(o.f)}`); continue; }
    if (mode === "mep" && o.us > 0 && o.usd > 0 && Math.abs(Math.log(o.usd / o.us)) > Math.log(3)) { o.usd = o.us; aMercado.push(`${o.t} el ${fd(o.f)}`); }
  }
  for (const o of ops) {
    if (o.bloq) continue;
    const px = o.side === "C" ? o.usd : (mode === "mep" && o.usd ? o.usd : at(o.t, o.f));
    if (!px || !o.us) { if (o.side === "C" && o.f < start) viejas++; continue; }
    if (o.side === "C" && o.f < start) { viejas++; continue; }
    nuevas.push({ side: o.side, t: o.t, f: o.f, q: o.qU, px, sinQ: o.qU == null });
  }
  // reemplazar: solo el archivo · agregar: lo que ya tenés + el archivo, sin duplicar
  const R1 = fifo(nuevas), R2 = fifo(combinar(M().list(), nuevas));
  const out = R1.entries, sinCompra = R1.sinCompra;
  MERGED = R2;
  RESULT = out.filter((e) => e.px > 0);
  PEND = [...skip.pend];
  const ab = RESULT.filter((e) => e.pv == null).length, ce = RESULT.length - ab;
  const nC = ops.filter((o) => o.side === "C").length, nV = ops.length - nC;
  const nAct = new Set(RESULT.filter((e) => e.pv == null).map((e) => e.t)).size;
  // AVISO PRINCIPAL: el archivo empieza tarde. Si se venden acciones que el archivo nunca compró, faltan movimientos
  // de antes (otro año u otro rango de fechas, o títulos transferidos). Sin eso el saldo da menos que en el broker.
  let faltaTxt = "";
  if (!REF_TEN && (MERGED && MERGED.sinCompra || !M().list().length)) {
    const sal = {}, antes = new Set();
    [...ops].sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.side === "C" ? -1 : 1)).forEach((o) => { if (o.bloq || o.relleno) return;
      sal[o.t] = (sal[o.t] || 0) + (o.side === "C" ? o.q : -o.q); if (sal[o.t] < -1e-6) { antes.add(o.t); sal[o.t] = 0; } });
    const f0 = ops.map((o) => o.f).sort()[0];
    if (antes.size && f0) faltaTxt = `<div class="imp-falta"><b>⚠ Faltan movimientos anteriores al ${fd(f0)}.</b> Vendiste ${esc([...antes].slice(0, 6).join(", "))}${antes.size > 6 ? "…" : ""} y el archivo no tiene cuándo los compraste, así que tu saldo va a dar <b>menos que en tu broker</b>. Bajá también los movimientos de antes (desde que abriste la cuenta) y elegí <b>todos los archivos juntos</b>.</div>`;
  }
  let txt = faltaTxt + `Encontré ${nC} ${nC === 1 ? "compra" : "compras"} y ${nV} ${nV === 1 ? "venta" : "ventas"}${unidas ? ` (uní ${filas} boletos partidos en ${ops.length} operaciones: mismo activo y mismo día)` : ""}. Quedan <b>${nAct} ${nAct === 1 ? "activo" : "activos"} en cartera</b>${ab > nAct ? ` (${ab} compras)` : ""} y <b>${ce} ${ce === 1 ? "venta" : "ventas"}</b> registradas.`;
  if (viejas) txt += ` ${viejas} compra(s) anteriores al ${fd(start)} no se pueden seguir todavía y quedan afuera.`;
  if (DIVRES.length) txt += ` También encontré <b>${DIVRES.length} ${DIVRES.length === 1 ? "cobro de dividendos" : "cobros de dividendos"}</b> por <b>US$ ${DIVRES.reduce((s2, d) => s2 + d.usd, 0).toLocaleString((window.LOC || "es-AR"), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>.`;
  if (divPesos.size) txt += ` <span class="sub">Los dividendos de ${esc([...divPesos].join(", "))} los tomé en pesos (en dólares daban más que lo que valía la tenencia).</span>`;
  if (divSinMep) txt += ` ${divSinMep} dividendo(s) en pesos no se pudieron pasar a dólares (falta el MEP de ese día).`;
  const ya = new Set(M().list().map((e) => e.t));
  const abM = MERGED.entries.filter((e) => e.pv == null), actM = new Set(abM.map((e) => e.t)).size;
  if (M().list().length) txt += `<div class="imp-merge"><b>Si tocás "Agregar a mi cartera"</b>, se combina con lo que ya tenés (${M().list().length} ${M().list().length === 1 ? "operación" : "operaciones"}): las operaciones repetidas no se duplican y las ventas nuevas cierran tus compras anteriores. Quedarías con <b>${actM} ${actM === 1 ? "activo" : "activos"}</b> en cartera${MERGED.sinCompra ? ` (${MERGED.sinCompra} venta(s) sin su compra ni en el archivo ni en tu cartera)` : ""}. <b>"Reemplazar"</b> borra lo anterior y deja solo lo del archivo.</div>`;
  const dist = combinar.distintas || [];
  if (dist.length && M().list().length) txt += `<div class="imp-pend"><b>Ojo:</b> en ${dist.length === 1 ? "una operación" : dist.length + " operaciones"} (${esc(dist.slice(0, 4).join(", "))}${dist.length > 4 ? "…" : ""}) tu cartera ya tiene una compra o venta del mismo activo y día con otra cantidad, y "Agregar" toma la del archivo. <b>Si son de dos brokers distintos</b>, importá cada uno en su propia cartera (arriba de Mi cartera, en el selector de carteras) y vas a ver el total en "Todas".</div>`;
  if (sinCompra && !M().list().length) txt += ` ${sinCompra} venta(s) no tienen su compra en el archivo (seguro compraste antes del período exportado) y no se cuentan: si la compra está en un archivo anterior (Cocos, por ejemplo, da uno por año), <b>cancelá y elegí los dos archivos juntos</b>. Si esos títulos te los transfirieron desde otro broker, el archivo de movimientos no los muestra: <b>elegí también el reporte de tenencia de tu broker</b> (lo que tenés hoy) y la app completa sola lo que falta.`;
  if (PEND.length && window.__sinBaseAmplia && window.__sinBaseAmplia()) txt += `<div class="imp-pend"><b>${esc(PEND.join(", "))}</b>: no pude bajar ${PEND.length === 1 ? "su precio" : "sus precios"} porque falló la conexión. Cancelá y volvé a importar el archivo en un rato (con <b>"Agregar"</b> no se duplica nada).</div>`;
  else if (PEND.length) txt += `<div class="imp-pend"><b>${esc(PEND.join(", "))}</b>: no ${PEND.length === 1 ? "encontré su precio" : "encontré sus precios"} en ninguna bolsa (ni en EE. UU. ni en BYMA). Revisá que el código esté bien escrito; si es un activo nuevo, lo anotamos para sumarlo y podés volver a importar el archivo más adelante con <b>"Agregar"</b> (no se duplica nada).</div>`;
  // control de importes: una compra que quedó lejos del precio de mercado de ese día suele ser un error del archivo
  // (precio por 100 nominales, moneda equivocada, ratio que cambió). No se toca: se avisa para revisarla.
  const raros = mode === "mep" ? ops.filter((o) => o.side === "C" && !o.bloq && o.us > 0 && o.usd > 0 && Math.abs(Math.log(o.usd / o.us)) > Math.log(1.35)) : [];
  if (raros.length) txt += `<div class="imp-pend"><b>Revisá ${raros.length === 1 ? "esta compra" : "estas compras"}:</b> el costo quedó muy distinto del precio de ese día. ${raros.slice(0, 5).map((o) => `${esc(o.t)} el ${fd(o.f)}: te quedó a US$ ${o.usd.toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 2 })} por acción y ese día cotizaba US$ ${o.us.toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 2 })}`).join("; ")}${raros.length > 5 ? "…" : ""}. Si el ratio del CEDEAR no es el correcto, corregilo en la tabla de abajo.</div>`;
  // cuánto vale hoy lo que queda en cartera y cuánto costó: para comparar con el broker ANTES de guardar
  { let vh = 0, kt = 0, ok = true; RESULT.filter((e) => e.pv == null && e.q > 0).forEach((e) => { const u = at(e.t, hoy); if (u > 0) vh += e.q * u; else ok = false; kt += e.q * e.px; });
    if (vh > 0) txt += `<div class="imp-val">Lo que queda en cartera vale hoy <b>US$ ${vh.toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 0 })}</b>${ok ? "" : " (sin contar activos sin precio)"} y costó US$ ${kt.toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 0 })}. <b>Comparalo con tu broker antes de guardar</b>: si no se parece, no lo guardes y avisanos con el botón de abajo.</div>`; }
  // CONCILIACIÓN: si junto con los movimientos vino la tenencia del broker (lo que tenés hoy), se compara activo por
  // activo en las unidades del broker (CEDEARs, acciones o nominales). Es el control más fuerte: un archivo mal leído
  // no puede pasar en silencio.
  if (REF_TEN) {
    const c0 = conciliar(REF_TEN, S, ops);
    // lo que falta se completa solo (hasta 4 vueltas: una venta de esos títulos anteriores también se los lleva)
    if (CONC && Object.keys(CONC.dif).length && TEN_IT < 4) {
      TEN_FILL = TEN_FILL || {}; TEN_IT++;
      for (const [k, d] of Object.entries(CONC.dif)) { const x = (TEN_FILL[k] = TEN_FILL[k] || { q: 0, raw: d.raw, bono: d.bono }); x.q = d.suma ? x.q + d.q : d.q; }
      return run();
    }
    if (RELLENO.length) txt += `<div class="imp-pend"><b>Completé con la tenencia de tu broker</b> lo que los movimientos no muestran (te lo transfirieron desde otro broker o lo tenías desde antes del archivo): ${esc([...new Set(RELLENO)].join(", "))}. Entró como una transferencia al precio de mercado del ${fd(ops.map((o) => o.f).sort()[0] || hoy)}; si sabés cuánto pagaste, editalo en Mi cartera.</div>`;
    txt += c0;
  }
  if (LOTES) txt += ` <span class="sub">El archivo es un reporte de resultados (cada fila con su compra y su venta): lo abrí en compras y ventas.</span>`;
  if (TENENCIA) txt += `<div class="imp-pend"><b>Este archivo parece un reporte de tenencia</b> (lo que tenés a una fecha), no tus movimientos: cada fila queda como una compra de esa fecha a ese precio, así que no vas a ver tu ganancia real. Para eso exportá los <b>movimientos</b> u <b>operaciones</b> de tu broker.</div>`;
  if (bloqueadas.length) txt += `<div class="imp-pend"><b>No cargué ${bloqueadas.length === 1 ? "esta operación" : "estas operaciones"}:</b> ${esc(bloqueadas.slice(0, 6).join(", "))}${bloqueadas.length > 6 ? "…" : ""}. Con el precio y la moneda del archivo la cantidad de acciones no cierra con el mercado de ese día (suele ser la moneda o el precio mal exportados). Revisá esas filas o cargalas a mano.</div>`;
  if (aMercado.length) txt += `<div class="imp-pend"><b>Precio corregido:</b> en ${esc(aMercado.slice(0, 6).join(", "))}${aMercado.length > 6 ? "…" : ""} el precio del archivo estaba a más del triple (o menos de un tercio) del mercado de ese día. Usé el precio de mercado de ese día; si pagaste otro, editalo en Mi cartera.</div>`;
  // ¿qué período cubre el archivo? Si termina hace rato, seguro faltan movimientos (por ejemplo, ventas posteriores)
  { const fs2 = ops.map((o) => o.f).concat(divRows.map((d2) => d2.f)).sort(), f1 = fs2[fs2.length - 1];
    if (f1) { const dias = (new Date(hoy) - new Date(f1)) / 864e5;
      txt += dias > 60 ? `<div class="imp-pend"><b>Este archivo va del ${fd(fs2[0])} al ${fd(f1)}.</b> Si compraste o vendiste después, esas operaciones no están: cancelá y elegí también el archivo de los movimientos posteriores, <b>todos juntos</b> (no se duplica nada).</div>`
        : ` <span class="sub">El archivo va del ${fd(fs2[0])} al ${fd(f1)}.</span>`; } }
  if (monedaCorregida.size) txt += ` <span class="sub">En ${esc([...monedaCorregida].join(", "))} el archivo dice una moneda pero el precio es de otra (por ejemplo, pesos rotulados como dólares): usé la que coincide con el precio de mercado de ese día.</span>`;
  if (precio100.size) txt += ` <span class="sub">En ${esc([...precio100].join(", "))} el precio venía multiplicado por 100 (el importe lo confirma): lo dividí por 100.</span>`;
  if (totalCorregido.size) txt += ` <span class="sub">En ${esc([...totalCorregido].join(", "))} la columna de precio traía el total de la operación: lo dividí por la cantidad.</span>`;
  if (ratioCorregido.size) txt += ` <span class="sub">Ajusté el ratio de ${esc([...ratioCorregido].join(", "))} con el precio que pagaste (la tabla de ratios no coincidía).</span>`;
  txt += bonosTxt;
  if (fallback) txt += ` En ${fallback} operación(es) no pude calcular el valor al MEP y usé el precio en EE. UU.`;
  show(RESULT, txt + skipText(skip, start));
}

// ---------- "este archivo no se leyó bien": la FORMA del archivo, sin datos de la persona ----------
// Se manda: tipo de archivo, separador, nombres de columnas y qué tomó la app de cada una, y hasta 30 renglones con
// los números cambiados por 9. Las columnas que la app no usa (titular, cuenta, observaciones…) se tapan con "A".
// No se manda nada de lo que está arriba del encabezado (nombre, comitente, CUIT…).
const tapar9 = (s) => String(s).replace(/\d/g, "9");
const VOCAB = new Set("fondos fondo compra venta cpra vta boleto boletos dividendo dividendos div renta rentas amortizacion amortiz deposito depositos extraccion transferencia transf caucion colocadora colocador tomadora tomador suscripcion rescate fci fondo cedear cedears accion acciones bono bonos on letra lecap retencion impuesto impuestos iva comision derechos mercado ingreso egreso titulos titulo de del a en por la el los las y o pesos dolares dolar mep cable ccl us$ u$s $ ars usd operacion operaciones liquidacion concertacion cancelada anulada ejecutada parcial terminada split ratio cambio canje efectivo cuenta corriente pago cobro cupon buy sell dividend fee tax transfer deposit withdrawal".split(" "));
function huellaArchivo() {
  if (!ROWS || !DET) return "";
  const mp = DET.map, rol = {}, S0 = M().series(); for (const k in mp) if (mp[k] != null) rol[mp[k]] = k;
  const celda = (v, j) => {
    const s = v == null ? "" : String(v).trim(), r = rol[j];
    if (r === "ticker") return s.replace(/\d{5,}/g, (x) => tapar9(x)).slice(0, 40); // los tickers se mandan (AL30, METR…)
    if (r === "moneda") return tapar9(s).slice(0, 20);
    if (r === "tipo") return s.split(/(\s+|\/|-|,|;|\(|\))/).map((w) => { const n = norm(w).replace(/[^a-z$]/g, "");
      if (!w.trim() || /^[\s/\-,;()]+$/.test(w)) return w; // separadores
      if (/^[A-Z][A-Z0-9.]{0,6}$/.test(w) && (S0[w] || S0[w.slice(0, -1)] || ALIAS[w] || /\d/.test(w))) return w; // tickers que la app conoce (AAPL, MELID) o con números (AL30)
      if (VOCAB.has(n)) return w; // palabras de operaciones
      return tapar9(w).replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "A"); // cualquier otra cosa (nombres, CBU…) se tapa
    }).join("").slice(0, 120);
    if (r) return (typeof v === "number" ? "[n] " : "") + tapar9(s).slice(0, 30);
    return tapar9(s).replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "A").slice(0, 20);
  };
  const datos = ROWS.slice(DET.hi + 1), muestra = datos.length > 30 ? datos.slice(0, 26).concat([["…"]], datos.slice(-3)) : datos;
  const lineas = [
    `Archivo: ${ROWS.delim ? "CSV/texto, separador " + JSON.stringify(ROWS.delim) : "Excel"} · ${datos.length} renglones de datos · ${DET.hi} renglones antes del encabezado (no se envían)`,
    `Fechas leídas como: ${ORDEN_FECHA === "md" ? "mes/día" : "día/mes"}`,
    `Columnas: ${DET.head.map((h, j) => `[${j + 1}] ${String(h).slice(0, 40)}${rol[j] ? " → " + rol[j] : ""}`).join(" | ")}`,
    "",
    ...muestra.map((r) => r.length === 1 && r[0] === "…" ? "…" : r.map(celda).join(" | ")),
    "",
    "Lo que entendió la app:",
    ($("impSum").textContent || "").replace(/\s+/g, " ").trim().replace(/(US\$|U\$S|\$)\s?-?[\d.,]+/g, "$1 9.999").replace(/\b\d{1,3}(\.\d{3})+(,\d+)?\b|\b\d+,\d+\b/g, "9.999").slice(0, 1500),
  ];
  return lineas.join("\n");
}
function iniciarMal() {
  const box = $("impMal"); if (!box || box._ok) return; box._ok = true;
  box.addEventListener("toggle", () => { if (box.open) $("impMalVer").textContent = huellaArchivo(); });
  $("impMalGo").onclick = async () => {
    const txt = huellaArchivo(); if (!txt) return;
    const nota = $("impMalTxt").value.trim(), mail = $("impMalMail").value.trim();
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { $("impMalRes").className = "msg err"; $("impMalRes").textContent = "Revisá tu email."; return; }
    const b = $("impMalGo"); b.disabled = true; $("impMalRes").className = "msg"; $("impMalRes").textContent = "Enviando…";
    try {
      if (!window.__soporteEnviar) throw new Error("sin conexión con soporte");
      await window.__soporteEnviar({ _subject: "[Nasper Capital] Archivo que no se leyó bien", Tipo: "Importador", "Qué esperaba": nota || "(no escribió)", "Email de contacto": mail || "(no dejó email)", ...(mail ? { _replyto: mail } : {}), "Formato del archivo": txt });
      $("impMalRes").className = "msg ok"; $("impMalRes").textContent = "¡Gracias! Con esto lo vamos a reproducir y arreglar." + (mail ? " Te avisamos a tu email." : "");
      if (window.__track) window.__track("importar-mal");
    } catch (err) { b.disabled = false; $("impMalRes").className = "msg err"; $("impMalRes").textContent = "No se pudo enviar (" + String(err.message || err) + "). Probá de nuevo en un rato."; }
  };
}
iniciarMal();
window.__huellaArchivo = huellaArchivo;

// ratios de CEDEAR que ya usó este usuario (se guardan en el dispositivo al confirmar una importación)
const RKEY = () => "cc.ratios." + ((window.__auth && window.__auth.uid) || "anon");
// ratio de CEDEAR conocido (tabla o aprendido de tus importaciones), para la calculadora de Gráficos
window.__ratioCedear = (t) => { const a = ratiosGuardados(); return a[t] || CEDEAR[t] || null; };
// un ratio de CEDEAR va de 1 a 1100 (1 = la acción misma). Lo guardado fuera de eso viene de una importación con la
// moneda o el precio mal leídos y no se vuelve a usar (si no, el error se repetiría en cada archivo nuevo).
const ratioPosible = (r, t) => typeof r === "number" && isFinite(r) && ((r >= 0.8 && r <= 1100) || fracOk(r, t));
function ratiosGuardados() { try { const R = JSON.parse(localStorage.getItem(RKEY()) || "{}"), out = {}; for (const t in R) if (ratioPosible(R[t], t)) out[t] = R[t]; return out; } catch (e) { return {}; } }
function guardarRatios() { try { const R = ratiosGuardados(); for (const t in RINFO_G) if (ratioPosible(RINFO_G[t].r, t)) R[t] = RINFO_G[t].r; localStorage.setItem(RKEY(), JSON.stringify(R)); if (window.__ratiosCambiaron) window.__ratiosCambiaron(); } catch (e) { /* sin almacenamiento */ } }

// Ventas contra compras más viejas (FIFO), en acciones de EE. UU. Devuelve las posiciones como se guardan en la cartera.
const EPS = 1e-4; // restos de redondeo (menos de una diezmilésima de acción) no son posiciones
function fifo(ops) {
  const L = [...ops].sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.side === "C" ? -1 : 1));
  const lots = {}, entries = [], sueltas = [];
  let sinCompra = 0;
  for (const o of L) {
    if (o.sinQ) { if (o.side === "C") sueltas.push({ t: o.t, f: o.f, px: o.px }); continue; } // sin cantidad: queda como compra suelta
    lots[o.t] = lots[o.t] || [];
    if (o.side === "C") { lots[o.t].push({ ...o, rest: o.q }); continue; }
    let left = o.q;
    while (left > EPS && lots[o.t].length) {
      const B = lots[o.t][0], take = Math.min(left, B.rest);
      entries.push({ t: o.t, f: B.f, px: B.px, q: take, fv: o.f, pv: o.px });
      B.rest -= take; left -= take;
      if (B.rest <= EPS) lots[o.t].shift();
    }
    if (left > Math.max(1e-6, o.q * 0.005)) sinCompra++;
  }
  for (const t in lots) for (const B of lots[t]) if (B.rest > EPS) entries.push({ t, f: B.f, px: B.px, q: B.rest });
  const fin = entries.filter((e) => !(e.q < EPS)).concat(sueltas).map((e) => { const x = { t: e.t, f: e.f, px: round(e.px, 4) }; if (e.q != null) x.q = round(e.q, 6); if (e.fv) { x.fv = e.fv; x.pv = round(e.pv, 4); } x.id = idDe(x); return x; });
  // ids únicos aunque coincidan dos posiciones idénticas
  const vistos = new Map(); fin.forEach((x) => { const n = vistos.get(x.id) || 0; vistos.set(x.id, n + 1); if (n) x.id += "-" + n; });
  return { entries: fin, sinCompra };
}
// id estable: la misma posición conserva su id entre importaciones (no se reescribe en la nube)
function idDe(e) {
  const k = `${e.t}|${e.f}|${e.q ?? ""}|${e.px}|${e.fv || ""}|${e.pv ?? ""}`;
  let h = 5381; for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) >>> 0;
  return `${e.t.replace(/[^A-Z0-9]/g, "")}-${e.f}-${h.toString(36)}`;
}
// ¿la operación vino de un archivo importado? Las importadas tienen id "TICKER-fecha-hash" (hash de hasta 7 letras,
// ver idDe); las cargadas a mano, "TICKER-fecha-sello de tiempo" (8 o más). Una venta parcial agrega "-v…" al final.
const esImportada = (id) => /-imp-/.test(String(id || "")) || /^[A-Z0-9.]+-\d{4}-\d{2}-\d{2}-[a-z0-9]{1,7}(-|$)/.test(String(id || ""));
// Combina tu cartera actual con las operaciones del archivo.
// Por cada activo, día y tipo (compra o venta), lo que trae el archivo reemplaza lo guardado: si el archivo repite operaciones
// (archivos que se pisan en fechas o el mismo archivo dos veces) no se duplican, y las ventas nuevas cierran compras viejas.
function combinar(actual, nuevas) {
  const ops = [];
  // El archivo manda en su período: para cada activo que trae, lo que se había IMPORTADO antes con fecha dentro del
  // período del archivo se reemplaza por lo del archivo. Así una importación vieja (con otra fecha, la de liquidación,
  // u otro ratio) no deja compras duplicadas que después ninguna venta cierra. Lo cargado a mano se conserva siempre.
  const desde = nuevas.length ? nuevas.reduce((m, o) => (o.f < m ? o.f : m), nuevas[0].f) : null, hasta = nuevas.length ? nuevas.reduce((m, o) => (o.f > m ? o.f : m), nuevas[0].f) : null;
  const enArchivo = new Set(nuevas.map((o) => o.t));
  // solo DENTRO del período del archivo (desde su primera hasta su última operación): un archivo viejo no toca lo posterior
  // ¿Es el archivo del MISMO broker que lo ya importado? Si repite al menos una operación (mismo activo, lado y
  // cantidad, con hasta 3 días de diferencia por la fecha de liquidación), sí: entonces el archivo manda en su período.
  // Si no repite ninguna, es otro broker (o fechas que no se pisan): se suma sin borrar nada.
  const dd = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  const viejas = []; actual.forEach((e) => { if (!esImportada(e.id) || !(e.q > 0)) return; viejas.push({ s: "C", t: e.t, f: e.f, q: e.q }); if (e.fv) viejas.push({ s: "V", t: e.t, f: e.fv, q: e.q }); });
  const sumaV = new Map(); viejas.forEach((o) => { const k = `${o.s}|${o.t}|${o.f}`; sumaV.set(k, { ...o, q: (sumaV.get(k)?.q || 0) + o.q }); });
  const mismaFuente = nuevas.some((n) => n.q > 0 && [...sumaV.values()].some((o) => o.s === n.side && o.t === n.t && dd(o.f, n.f) <= 3 && Math.abs(o.q - n.q) <= Math.max(1e-6, 0.01 * n.q)));
  combinar.mismaFuente = mismaFuente;
  const pisa = (e, f) => mismaFuente && desde && enArchivo.has(e.t) && esImportada(e.id) && f >= desde && f <= hasta;
  combinar.reemplazadas = 0;
  // la compra y la venta de cada lote se miran por separado, cada una con SU fecha: una compra dentro del período
  // la trae el archivo, pero si su venta es posterior al archivo, esa venta se conserva (y al revés)
  actual.forEach((e) => {
    if (!(e.q > 0)) { if (pisa(e, e.f)) combinar.reemplazadas++; else ops.push({ side: "C", t: e.t, f: e.f, q: null, px: e.px, sinQ: true }); return; }
    if (pisa(e, e.f)) combinar.reemplazadas++; else ops.push({ side: "C", t: e.t, f: e.f, q: e.q, px: e.px });
    if (e.fv && !pisa(e, e.fv)) ops.push({ side: "V", t: e.t, f: e.fv, q: e.q, px: e.pv });
  });
  const agr = (L) => { const m = new Map(); L.forEach((o) => { if (o.sinQ) return; const k = `${o.side}|${o.t}|${o.f}`; const x = m.get(k) || { side: o.side, t: o.t, f: o.f, q: 0, v: 0 }; x.q += o.q; x.v += o.q * o.px; m.set(k, x); }); return m; };
  const A = agr(ops), N = agr(nuevas), out = [];
  const keys = new Set([...A.keys(), ...N.keys()]);
  // si el archivo trae esa operación (mismo activo, día y tipo), manda el archivo: corrige datos viejos o mal calculados
  // si la cantidad guardada es distinta, puede ser otra cuenta del mismo activo y día: se avisa (cada broker en su cartera)
  combinar.distintas = [];
  keys.forEach((k) => {
    const a = A.get(k), n = N.get(k), x = n || a;
    if (a && n && Math.abs(a.q - n.q) > Math.max(1e-6, 0.01 * Math.max(a.q, n.q))) combinar.distintas.push(`${n.t} ${fd(n.f)}`);
    out.push({ side: x.side, t: x.t, f: x.f, q: x.q, px: x.v / x.q });
  });
  // compras sin cantidad (cargadas a mano): se conservan si el archivo no trae ese mismo activo y día
  ops.filter((o) => o.sinQ && !N.has(`C|${o.t}|${o.f}`)).forEach((o) => out.push(o));
  nuevas.filter((o) => o.sinQ).forEach((o) => out.push(o));
  return out;
}

function entry(L, qty, close) {
  const e = { id: `${L.t}-${L.f}-imp-${Math.random().toString(36).slice(2, 8)}`, t: L.t, f: L.f, px: round(L.usd, 4) };
  if (L.qU) e.q = round(qty / L.ratio, 6);
  if (close) { e.fv = close.fv; e.pv = round(close.pv, 4); }
  return e;
}
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

function skipText(s, start) {
  const parts = [];
  const lista = (L) => L.slice(0, 12).map(esc).join(", ") + (L.length > 12 ? "…" : "");
  const rp = [...(s.rentaPesos || [])], sp = [...s.sinPrecio.keys()].filter((t) => !s.pend.has(t) && !rp.includes(t));
  const ven = Object.entries(s.vencidos || {});
  if (ven.length) parts.push(ven.slice(0, 8).map(([t, d]) => `${esc(t)} (cotizó por última vez el ${fd(d)})`).join(", ") + `: ${ven.length === 1 ? "ya venció o dejó" : "ya vencieron o dejaron"} de cotizar, así que no ${ven.length === 1 ? "se suma" : "se suman"}`);
  if (rp.length) parts.push(`${lista(rp)}: bonos, ON, fondos u otros activos que la app no sigue (no se cargan como acciones)`);
  if (sp.length) parts.push(`${lista(sp)}: activos sin precio en la app`);
  if (s.otros) parts.push(`${s.otros} ${s.otros === 1 ? "movimiento" : "movimientos"} de dinero que no son compras ni ventas (depósitos, cobros de cupones, cauciones, impuestos…): no hace falta importarlos`);
  if (s.fecha) parts.push(`${s.fecha} filas sin fecha válida`);
  if (s.datos) parts.push(`${s.datos} filas sin especie, cantidad o precio (suelen ser renglones de saldo o de dinero)`);
  return parts.length ? `<br>Lo que no entró:<ul class="imp-skip">${parts.map((x) => `<li>${x}</li>`).join("")}</ul>` : "";
}

// Pasos del importador (después de elegir los archivos): 2 = revisá lo leído (resumen corto, ajustes plegados) · 3 = efectivo y guardar
function paso(n) {
  $("impPaso2").hidden = n !== 2; $("impPaso3").hidden = n !== 3;
  if (n === 3) { $("impEf").innerHTML = cajaEfectivo(); const t = $("impEfTit"); if (t) t.focus({ preventScroll: true }); $("impStep2").scrollIntoView({ behavior: "smooth", block: "start" }); }
}
$("impNext").onclick = () => { if (!$("impNext").disabled) paso(3); };
$("impBack").onclick = () => paso(2);
// El resumen: arriba una línea con lo que se va a cargar y los avisos que hay que mirar; el resto (cómo se leyó cada
// cosa, lo que no entró) queda plegado para no cargar la pantalla.
function resumenCorto(html, ok) {
  if (!ok) return html;
  const tmp = document.createElement("div"); tmp.innerHTML = html;
  const avisos = [...tmp.querySelectorAll(".imp-falta, .imp-ok, .imp-pend, .imp-val")]; avisos.forEach((x) => x.remove());
  const abiertos = new Set((RESULT || []).filter((e) => e.pv == null && e.q > 0).map((e) => e.t)), ventas = (RESULT || []).filter((e) => e.pv != null).length;
  const partes = [abiertos.size ? `<b>${abiertos.size} ${abiertos.size === 1 ? "activo" : "activos"}</b> en cartera` : "", ventas ? `${ventas} ${ventas === 1 ? "venta" : "ventas"}` : "", DIVRES.length ? `${DIVRES.length} ${DIVRES.length === 1 ? "cobro" : "cobros"} de dividendos` : "", BONOSIMP.length ? `${BONOSIMP.length} ${BONOSIMP.length === 1 ? "bono u ON" : "bonos y ON"}` : ""].filter(Boolean);
  const det = tmp.innerHTML.trim();
  return `<p class="imp-h">✓ <b>Leí tu archivo:</b> ${partes.join(" · ") || "listo para cargar"}.</p>${avisos.map((x) => x.outerHTML).join("")}${det ? `<details class="fold imp-det"><summary><span>Cómo se leyó el archivo</span></summary><div class="sub">${det}</div></details>` : ""}`;
}
function show(list, html) {
  const ok = !!((list && list.length) || (list && DIVRES.length) || (list && BONOSIMP.length));
  $("impSum").innerHTML = resumenCorto(html, ok);
  paso(2);
  $("impAdd").disabled = !ok; $("impRep").disabled = !ok || !(RESULT && RESULT.length); $("impNext").disabled = !ok;
  if (!ok) { $("impPrev").innerHTML = ""; return; }
  if (!list.length) { $("impPrev").innerHTML = ""; return; }
  // agrupado por activo, como queda en la cartera
  const g = new Map();
  list.forEach((e) => { if (!g.has(e.t)) g.set(e.t, { t: e.t, n: 0, qa: 0, ca: 0, na: 0, nc: 0, qok: true }); const o = g.get(e.t); o.n++;
    if (e.pv == null) { o.na++; if (e.q) { o.qa += e.q; o.ca += e.q * e.px; } else { o.qok = false; o.ca += e.px; } } else o.nc++; });
  const rows = [...g.values()].sort((a, b) => b.na - a.na || (a.t < b.t ? -1 : 1));
  const hayR = Object.keys(RINFO_G).length;
  $("impPrev").innerHTML = `<table><thead><tr><th>Ticker</th>${hayR ? "<th>Ratio CEDEAR</th>" : ""}<th>Acciones abiertas</th><th>Costo prom. US$</th><th>Compras</th><th>Vendidas</th></tr></thead><tbody>${rows.map((o) => { const R = RINFO_G[o.t];
    return `<tr><td><b>${esc(o.t)}</b></td>${hayR ? `<td>${R ? `<label class="ratio-in" title="Cuántos CEDEAR equivalen a 1 acción de EE. UU."><input type="number" min="0.1" max="1100" step="any" inputmode="decimal" data-ratio="${esc(o.t)}" value="${R.r || ""}" aria-label="Ratio de ${esc(o.t)}"><span>:1</span></label>${R.ovr ? `<small class="ok">corregido</small>` : R.apr ? `<small class="ok">el que usaste antes</small>` : R.conocido ? `<small class="ok">verificado</small>` : `<small>calculado</small>`}` : "—"}</td>` : ""}<td>${o.na ? (o.qok ? nf(o.qa) : `${o.na} compra(s)`) : "—"}</td><td>${o.na ? p2(o.qok && o.qa ? o.ca / o.qa : o.ca / o.na) : "—"}</td><td>${o.na}</td><td>${o.nc || "—"}</td></tr>`; }).join("")}</tbody></table>
    ${hayR ? `<p class="note">El <b>ratio</b> es cuántos CEDEAR equivalen a 1 acción de EE. UU. (en tu broker figura como "1 VN = 50 CEDEAR"). Si alguno no coincide, corregilo acá y se recalcula todo.</p>` : ""}`;
  document.querySelectorAll("[data-ratio]").forEach((i) => (i.onchange = () => { const v = +String(i.value).replace(",", "."); if (ratioPosible(v, i.dataset.ratio)) RATIO_OVR[i.dataset.ratio] = v; else { delete RATIO_OVR[i.dataset.ratio]; if (i.value !== "") { i.setCustomValidity("El ratio va de 1 a 1100"); i.reportValidity(); setTimeout(() => i.setCustomValidity(""), 3000); return; } } run(); }));
}

// ---------- efectivo (pesos y dólares sin invertir) ----------
let EF_USR = null; // lo que escribió la persona en el cuadro (sobrevive a recalcular con otro ratio)
const monEf = (t) => (/usd|dolar|u\$s|us\$|mep|ccl|cable|ext/.test(norm(t)) ? "USD" : "ARS");
function efectivoDelArchivo() {
  const out = {}; let de = "";
  // 1) tenencia del broker: la fila "Pesos" / "Dólares"
  (REF_TEN || []).forEach(({ raw, q }) => { const n = norm(raw).replace(/[^a-z$ ]/g, "").trim();
    if (/^(pesos?( argentinos?)?|ars|\$|efectivo( en)? pesos|disponible( en)? pesos)$/.test(n)) out.ARS = q;
    else if (/^(dolar(es)?( mep| ccl| cable| estadounidenses?)?|usd|us|u\$s|us\$|efectivo( en)? dolares|disponible( en)? dolares)$/.test(n)) out.USD = q; });
  if (out.ARS != null || out.USD != null) de = "la tenencia";
  // 2) movimientos con columna de saldo: el saldo de la última fecha, por moneda
  else if (DET && ROWS) {
    const js = DET.head.findIndex((h) => /^saldo/.test(norm(h)));
    if (js >= 0) {
      const data = ROWS.slice(DET.hi + 1).filter((r) => r && String(r[js] ?? "").trim() !== ""), st = numStyle(data, [js], ROWS.delim), jf = DET.map.fecha, jm = DET.map.moneda;
      const fs = data.map((r) => (jf != null ? toDate(r[jf]) : null));
      const desc = fs.length > 1 && fs[0] && fs[fs.length - 1] && fs[0] > fs[fs.length - 1]; // archivo del más nuevo al más viejo
      const ult = {};
      data.forEach((r, i) => { const v = toNum(r[js], st); if (!isFinite(v)) return; const m = jm != null ? monEf(r[jm]) : "ARS", f = fs[i] || "";
        const u = ult[m]; if (!u || f > u.f || (f === u.f && !desc)) ult[m] = { f, v }; });
      for (const m in ult) out[m] = Math.max(0, ult[m].v);
      if (Object.keys(ult).length) de = "la columna de saldo";
    }
  }
  return de ? { ARS: out.ARS, USD: out.USD, de } : null;
}
function cajaEfectivo() {
  const dest = window.__efectivoDestino ? window.__efectivoDestino() : undefined, act = (window.__efectivoLeer && window.__efectivoLeer(dest)) || { ARS: 0, USD: 0 }, arch = efectivoDelArchivo();
  const v = (m) => (EF_USR && EF_USR[m] != null ? EF_USR[m] : arch && arch[m] != null ? arch[m] : act[m] || "");
  const val = (x) => (x === "" || x == null ? "" : String(Math.round(+x * 100) / 100));
  return `<div class="imp-ef">
    <div class="form ef-f"><label>Pesos ($)<input type="number" min="0" step="any" inputmode="decimal" data-imp-ef="ARS" value="${val(v("ARS"))}" placeholder="0"></label>
    <label>Dólares (US$)<input type="number" min="0" step="any" inputmode="decimal" data-imp-ef="USD" value="${val(v("USD"))}" placeholder="0"></label></div>
    ${arch && !EF_USR ? `<span class="sub ef-arch">Lo tomé de ${esc(arch.de)} del archivo: <b>revisalo</b> antes de guardar.</span>` : `<span class="sub">Lo podés cambiar cuando quieras desde Mi cartera.</span>`}</div>`;
}
$("impEf").addEventListener("input", (e) => { const i = e.target.closest && e.target.closest("[data-imp-ef]"); if (!i) return;
  EF_USR = EF_USR || {}; document.querySelectorAll("#impEf [data-imp-ef]").forEach((x) => (EF_USR[x.dataset.impEf] = x.value === "" ? "" : +x.value)); });
function guardarEfectivo() {
  const ins = document.querySelectorAll("#impEf [data-imp-ef]"); if (!ins.length || !window.__efectivoGuardar) return;
  const o = {}; ins.forEach((x) => { const n = +String(x.value).replace(",", "."); o[x.dataset.impEf] = isFinite(n) && n > 0 ? n : 0; });
  const dest = window.__efectivoDestino ? window.__efectivoDestino() : undefined, a = (window.__efectivoLeer && window.__efectivoLeer(dest)) || {};
  // siempre se guarda (aunque no haya cambiado): así queda en la cuenta desde la importación, con la fecha de hoy en el historial
  void a; window.__efectivoGuardar(o, dest);
}

// guardar y avisar con lo que confirmó la nube
async function guardar(entries, divs, reemplazar) {
  const btns = [$("impAdd"), $("impRep")]; btns.forEach((x) => (x.disabled = true));
  $("impDone").className = "msg"; $("impDone").textContent = "Guardando en tu cuenta…";
  guardarRatios();
  try { guardarEfectivo(); } catch (e) { /* el efectivo es opcional */ }
  const nd = M().applyDiv(divs, reemplazar), nb = guardarBonosImp(reemplazar);
  const r = await Promise.resolve(M().apply(entries, true));
  if (PEND.length) M().pedir(PEND);
  const g = M().resumenGuardado ? M().resumenGuardado() : null;
  if (r && r.ok === false) {
    $("impDone").className = "msg err";
    $("impDone").innerHTML = `<b>No se pudo guardar todo en tu cuenta</b> (${r.fallas} de ${r.total} cambios fallaron: ${esc(String(r.error))}). Revisá tu conexión y volvé a tocar el botón. Si sigue, avisanos desde Ayuda con esta captura.`;
    btns.forEach((x) => (x.disabled = false));
    return;
  }
  $("impDone").className = "msg ok";
  try { window.__auth && window.__auth.importo && window.__auth.importo(); } catch (e) { /* opcional */ }
  try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: reemplazar ? "importar-reemplazar" : "importar-agregar", title: "importó un archivo", event: true }); } catch (e) { /* opcional */ }
  $("impDone").innerHTML = `<b>✓ Guardado en tu cuenta:</b> ${g ? `${g.activos} activos en cartera (${esc(g.tickers.join(", "))}) y ${g.ops} operaciones` : "listo"}${nd ? ` · ${nd} cobro(s) de dividendos` : ""}${nb ? ` · ${nb} ${nb === 1 ? "bono u ON" : "bonos y ON"} en Argentina → Mi renta` : ""}.`;
  done();
}
$("impAdd").onclick = () => { if (RESULT && MERGED) guardar(MERGED.entries, DIVRES, false); };
$("impRep").onclick = () => {
  if (!RESULT) return;
  if (!confirm("¿Reemplazar tu cartera? Se borra lo que tenías cargado y queda solo lo de este archivo.")) return;
  guardar(RESULT, DIVRES, true);
};
function done() {
  $("impAdd").disabled = true; $("impRep").disabled = true;
  // mostrar lo que quedó guardado, para comparar con el broker
  setTimeout(() => { const c = document.getElementById("revCard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 600);
}
