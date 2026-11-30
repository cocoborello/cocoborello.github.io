// Importar movimientos del broker (CSV / Excel) a "Mi cartera".
// Todo se procesa en el navegador: el archivo no se sube a ningún servidor.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fd = (d) => String(d).slice(0, 10).split("-").reverse().join("/");
const p2 = (x) => "US$ " + Number(x).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf = (x, m = 4) => Number(x).toLocaleString("es-AR", { maximumFractionDigits: m });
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
  BRKB: ["BRK.B", null], "BRK-B": ["BRK.B", null], DISN: ["DIS", null], GOOG: ["GOOG", null],
  YPFD: ["YPF", 1], PAMP: ["PAM", 25], TGSU2: ["TGS", 5], CRES: ["CRESY", 10], IRSA: ["IRS", 10],
  TECO2: ["TEO", 5], GGAL: ["GGAL", 10], BMA: ["BMA", 10], SUPV: ["SUPV", 5], CEPU: ["CEPU", 10],
  LOMA: ["LOMA", 5], EDN: ["EDN", 20], BBAR: ["BBAR", 3], VIST: ["VIST", 1],
};
const SKIPWORDS = new Set(["CEDEAR", "CEDEARS", "ACCION", "ACCIONES", "ACC", "BONO", "BONOS", "ON", "FCI", "COMPRA", "VENTA", "BOLETO", "INC", "CORP", "CO", "LTD", "SA", "S.A.", "ADR", "THE", "CLASS", "CL", "DIVIDENDO", "DIVIDENDOS", "DIVIDEND", "DIV", "EFECTIVO", "CASH", "PAGO", "EN", "DE", "POR"]);
const RATIOS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 35, 36, 39, 40, 42, 45, 46, 48, 50, 52, 55, 58, 60, 65, 70, 72, 75, 80, 90, 96, 100, 105, 120, 125, 144, 150, 160, 180, 200, 210, 240, 250, 300, 400, 500];
// ratios de CEDEAR conocidos (cuántos CEDEAR equivalen a una acción de EE. UU.)
const CEDEAR = { AAPL: 20, MSFT: 30, GOOGL: 58, AMZN: 144, META: 24, NVDA: 24, MELI: 120, TSLA: 15, KO: 5, AVGO: 39, IBIT: 10, SPCX: 50 };
// el CEDEAR cotiza al dólar CCL, que suele estar algo arriba del MEP: el ratio medido con el MEP sale ~3,5 % más bajo
const CCL_MEP = 1.035;
const snap = (r) => { if (!(r > 0)) return null; let best = null, bd = 9; for (const x of RATIOS) { const d = Math.abs(Math.log(r / x)); if (d < bd) { bd = d; best = x; } } return bd < 0.18 ? best : null; };

// ---------- lectura de archivos ----------
let XLSXp = null;
const loadXLSX = () => XLSXp || (XLSXp = new Promise((ok, ko) => {
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  s.onload = () => ok(window.XLSX); s.onerror = () => { XLSXp = null; ko(new Error("no se pudo cargar el lector de Excel")); };
  document.head.appendChild(s);
}));

async function readFile(file) {
  const name = file.name.toLowerCase();
  if (/\.xlsx?$/.test(name)) {
    const X = await loadXLSX();
    const wb = X.read(await file.arrayBuffer(), { type: "array" });
    let best = null;
    for (const sn of wb.SheetNames) {
      const rows = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: "" });
      if (!best || rows.length > best.length) best = rows;
    }
    return best || [];
  }
  const buf = await file.arrayBuffer();
  let txt = new TextDecoder("utf-8").decode(buf);
  if (txt.includes("�")) txt = new TextDecoder("windows-1252").decode(buf);
  return parseCSV(txt.replace(/^﻿/, ""));
}

function parseCSV(t) {
  const first = t.split(/\r?\n/).slice(0, 15).join("\n");
  const cand = [";", ",", "\t", "|"];
  const delim = cand.map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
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
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}

// ---------- detección de columnas ----------
const FIELDS = [
  ["fecha", "Fecha de la operación", true, [[/concert/, 5], [/fecha.*oper/, 4], [/^fecha$/, 3], [/fecha|date/, 2], [/liquid/, 1]]],
  ["ticker", "Especie / ticker", true, [[/^ticker$|^s[ií]mbolo$|^symbol$/, 5], [/ticker|s[ií]mbolo|symbol/, 4], [/especie/, 4], [/instrumento|activo|c[oó]digo|t[ií]tulo/, 2]]],
  ["tipo", "Tipo de operación", false, [[/tipo.*op/, 5], [/^operaci[oó]n$|^tipo$|^side$/, 4], [/operaci|movimiento|transac/, 3], [/descrip|concepto|detalle/, 2]]],
  ["cant", "Cantidad", true, [[/^cantidad$|^cant\.?$|^qty$|^quantity$/, 5], [/cantidad|nominal|t[ií]tulos|quantity/, 3]]],
  ["precio", "Precio", false, [[/^precio$|^price$/, 5], [/precio|price|cotiz/, 3]]],
  ["moneda", "Moneda", false, [[/moneda|currency|divisa/, 5]]],
  ["importe", "Importe / monto", false, [[/importe|monto|^total$|neto|amount/, 3]]],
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
  return { hi, head, map };
}

// ---------- números y fechas ----------
function numStyle(rows, cols) {
  let ar = 0, us = 0;
  rows.forEach((r) => cols.forEach((j) => { if (j == null) return; const s = String(r[j]).trim();
    if (/\d\.\d{3},\d+$|\d,\d{1,2}$/.test(s)) ar++; else if (/\d,\d{3}\.\d+$|\d\.\d{1,2}$/.test(s)) us++; }));
  return ar >= us ? "ar" : "us";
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
function toDate(v) {
  if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return null;
}

// ---------- tickers ----------
function pickTicker(raw, S) {
  const up = String(raw).toUpperCase().trim();
  const par = up.match(/\(([A-Z][A-Z0-9.\-]{0,9})\)/);
  const toks = (par ? [par[1]] : []).concat(up.split(/[\s,;:|/()\-–]+/));
  for (let tk of toks) {
    tk = tk.replace(/[^A-Z0-9.]/g, "");
    if (!tk || SKIPWORDS.has(tk) || !/^[A-Z]/.test(tk) || tk.length > 10) continue;
    let usd = false, t = tk, ratio = null;
    if (ALIAS[t]) [t, ratio] = ALIAS[t];
    else if (!S[t] && /[DC]$/.test(t) && t.length > 2) {
      const b = t.slice(0, -1);
      if (ALIAS[b]) { [t, ratio] = ALIAS[b]; usd = true; } else if (S[b]) { t = b; usd = true; }
    }
    return { t, usd, ratio, raw: tk };
  }
  return null;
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
const atSeries = (s, d) => { if (!s || !s.length || s[0][0] > d) return null; let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= d) lo = m; else hi = m - 1; } return s[lo][1]; };

// ---------- estado del importador ----------
let ROWS = null, DET = null, RESULT = null, MEP = null, DIVRES = [];

const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) handle(f); });
$("impFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) handle(f); e.target.value = ""; });
$("impCancel").onclick = () => { ROWS = DET = RESULT = null; $("impStep2").hidden = true; $("impMsg").textContent = ""; $("impName").textContent = "CSV o Excel"; };

async function handle(file) {
  $("impDone").textContent = "";
  if (!M() || !M().logged()) { $("impMsg").textContent = "Entrá con tu cuenta para importar."; return; }
  if (file.size > 15e6) { $("impMsg").textContent = "El archivo es muy grande (más de 15 MB)."; return; }
  $("impName").textContent = file.name;
  $("impMsg").textContent = "Leyendo el archivo…";
  try { ROWS = await readFile(file); }
  catch (e) { $("impMsg").textContent = "No se pudo leer el archivo: " + (e.message || e) + ". Probá exportarlo como CSV."; return; }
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

async function run() {
  let S = M().series(); const mp = DET.map;
  if (M().cargarSeries && mp.ticker != null) {
    const pedir = new Set();
    ROWS.slice(DET.hi + 1).forEach((r) => { const tk = pickTicker(r[mp.ticker], S); if (tk && !S[tk.t]) pedir.add(tk.t); });
    if (pedir.size) { $("impMsg").textContent = "Buscando los precios de " + [...pedir].slice(0, 8).join(", ") + "…"; S = await M().cargarSeries([...pedir]); $("impMsg").textContent = ""; }
  }
  const at = (t, d) => atSeries(S[t], d);
  const mode = document.querySelector("input[name=mode]:checked").value;
  const curSel = document.querySelector("input[name=cur]:checked").value;
  const miss = ["fecha", "ticker", "cant"].filter((k) => mp[k] == null);
  if (mp.precio == null && mp.importe == null) miss.push("precio o importe");
  if (miss.length) { show(null, `Falta elegir la columna de: ${miss.join(", ")}.`); return; }
  if (!S.SPY) { show(null, "Los precios todavía se están cargando. Probá en un rato."); return; }
  const start = S.SPY[0][0], hoy = today();
  const data = ROWS.slice(DET.hi + 1);
  const style = numStyle(data, [mp.cant, mp.precio, mp.importe]);

  // 1) interpretar filas
  const ops = [], divRows = [], skip = { otros: 0, sinPrecio: new Map(), fecha: 0, datos: 0 };
  for (const r of data) {
    const tipoTxt = norm(mp.tipo != null ? r[mp.tipo] : r.join(" "));
    if (/\bfondos?\b|money market|\bfci\b|rescate a |suscripcion desde/.test(norm(r.join(" ")))) { skip.otros++; continue; }
    // dividendos cobrados
    if (/dividend|\bdiv\b|\bdiv\./.test(tipoTxt)) {
      const tk = pickTicker(r[mp.ticker], S) || pickTicker(mp.tipo != null ? r[mp.tipo] : "", S);
      const f = toDate(r[mp.fecha]);
      const bruto = mp.importe != null ? toNum(r[mp.importe], style) : NaN;
      if (bruto < 0) { skip.otros++; continue; } // retención o impuesto sobre el dividendo
      let amt = Math.abs(bruto);
      if (!(amt > 0) && mp.precio != null && mp.cant != null) amt = Math.abs(toNum(r[mp.precio], style) * toNum(r[mp.cant], style));
      if (!tk || !f || !(amt > 0)) { skip.otros++; continue; }
      const monTxt = mp.moneda != null ? norm(r[mp.moneda]) : "";
      const cur = /peso|ars|^\$$/.test(monTxt) ? "ARS" : "USD";
      divRows.push({ t: tk.t, f, amt, cur });
      continue;
    }
    const side = /venta|vta\b|sell|rescate/.test(tipoTxt) ? "V" : /compra|cpra\b|buy|suscrip/.test(tipoTxt) ? "C" : null;
    if (!side) { skip.otros++; continue; }
    if (/caucion|dividend|renta|amortiz|deposito|extracci|transferencia|colocador|tomador/.test(tipoTxt)) { skip.otros++; continue; }
    const tk = pickTicker(r[mp.ticker], S);
    if (!tk) { skip.datos++; continue; }
    if (!S[tk.t]) { skip.sinPrecio.set(tk.raw, (skip.sinPrecio.get(tk.raw) || 0) + 1); continue; }
    const f = toDate(r[mp.fecha]);
    if (!f || f > hoy) { skip.fecha++; continue; }
    const q = Math.abs(toNum(r[mp.cant], style));
    let price = mp.precio != null ? Math.abs(toNum(r[mp.precio], style)) : NaN;
    if (!(price > 0) && mp.importe != null && q > 0) price = Math.abs(toNum(r[mp.importe], style)) / q;
    if (!(q > 0) || !(price > 0)) { skip.datos++; continue; }
    const monTxt = mp.moneda != null ? norm(r[mp.moneda]) : "";
    let cur = curSel !== "auto" ? curSel
      : /dolar|usd|u\$s|us\$|mep|cable|exterior|ext\b|^d$/.test(monTxt) ? "USD"
      : /peso|ars|^\$$/.test(monTxt) ? "ARS"
      : tk.usd ? "USD" : null;
    ops.push({ side, t: tk.t, raw: tk.raw, f, q, price, cur, ratio: tk.ratio });
  }
  if (!ops.length && !divRows.length) { show(null, "No encontré compras ni ventas de acciones o CEDEARs con precio en la app." + skipText(skip, start)); return; }

  // 1b) unir boletos partidos: misma operación, mismo activo, mismo día y misma moneda = una sola,
  //     con la cantidad total y el precio promedio ponderado.
  const filas = ops.length, merged = new Map();
  for (const o of ops) {
    const k = [o.side, o.t, o.f, o.cur || "", o.ratio || ""].join("|");
    const m = merged.get(k);
    if (!m) { merged.set(k, { ...o }); continue; }
    const q = m.q + o.q;
    m.price = (m.price * m.q + o.price * o.q) / q; m.q = q;
  }
  ops.length = 0; ops.push(...merged.values());
  const unidas = filas - ops.length;

  // 2) moneda automática por comparación con el precio en EE. UU.
  ops.forEach((o) => { if (!o.cur) { const u = at(o.t, o.f); o.cur = u && o.price / u > 2.5 ? "ARS" : "USD"; } });
  const needMEP = ops.some((o) => o.cur === "ARS") || divRows.some((d) => d.cur === "ARS");
  if (needMEP && MEP == null) { $("impMepMsg").textContent = "Buscando el dólar MEP de cada día…"; MEP = (await loadMEP()) || false; }
  const mep = (d) => (MEP ? atSeries(MEP, d) : null);
  $("impMepMsg").textContent = needMEP && !MEP ? "No pude bajar el dólar MEP histórico: los CEDEARs en pesos se pasan con el precio en EE. UU. y cada compra pesa lo mismo." : "";

  // 2b) dividendos en US$ (los en pesos se pasan con el MEP del día); se unen los del mismo activo y día
  const dmap = new Map(); let divSinMep = 0;
  divRows.forEach((d) => { const usd = d.cur === "ARS" ? (mep(d.f) ? d.amt / mep(d.f) : null) : d.amt; if (usd == null) { divSinMep++; return; } const k = d.t + "|" + d.f; dmap.set(k, { t: d.t, f: d.f, usd: (dmap.get(k)?.usd || 0) + usd }); });
  DIVRES = [...dmap.values()].map((d) => ({ ...d, usd: round(d.usd, 2) }));

  // 3) ratio y precio en US$ por acción de EE. UU.
  //    El ratio se calcula una vez por activo (mediana de todas sus operaciones) para que compras y ventas sean coherentes.
  const nice = (r) => { if (!(r > 0)) return null; const sn = snap(r); if (sn) return sn; const p = Math.pow(10, Math.floor(Math.log10(r)) - 1); return Math.round(r / p) * p; };
  const rT = {};
  ops.forEach((o) => { if (o.ratio != null) return; const u = at(o.t, o.f); if (!u) return; const m = o.cur === "USD" ? 1 : mep(o.f) * CCL_MEP; if (!m) return; (rT[o.t] = rT[o.t] || []).push((u * m) / o.price); });
  const ratioT = {};
  for (const t in rT) {
    const a = rT[t].sort((x, y) => x - y), med = a[a.length >> 1];
    if (med > 0.8 && med < 1.25) { ratioT[t] = 1; continue; }
    // si el activo tiene un ratio conocido y la medición es compatible, se usa ese
    ratioT[t] = CEDEAR[t] && Math.abs(Math.log(med / CEDEAR[t])) < 0.15 ? CEDEAR[t] : nice(med);
  }
  ops.forEach((o) => { if (o.ratio == null && ratioT[o.t]) o.ratio = ratioT[o.t]; });
  let fallback = 0;
  for (const o of ops) {
    const u = at(o.t, o.f);
    o.us = u;
    if (o.ratio == null && u) {
      if (o.cur === "USD") { const r0 = u / o.price; o.ratio = r0 > 0.8 && r0 < 1.25 ? 1 : snap(r0); }
      else { const m = mep(o.f); o.ratio = m ? snap((u * m) / o.price) : null; }
    }
    const conv = o.cur === "USD" ? (o.ratio ? o.price * o.ratio : null) : (o.ratio && mep(o.f) ? (o.price * o.ratio) / mep(o.f) : null);
    o.usd = mode === "mep" ? conv : u;
    if (mode === "mep" && conv == null) { o.usd = u; fallback++; }
    o.qU = o.ratio ? o.q / o.ratio : null; // acciones de EE. UU. equivalentes
  }

  // 4) armar lotes (FIFO): las ventas cierran las compras más viejas
  ops.sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.side === "C" ? -1 : 1));
  const lots = {}, out = []; let sinCompra = 0, viejas = 0;
  for (const o of ops) {
    lots[o.t] = lots[o.t] || [];
    if (o.side === "C") { lots[o.t].push({ ...o, rest: o.q }); continue; }
    let left = o.q;
    while (left > 1e-9 && lots[o.t].length) {
      const L = lots[o.t][0], take = Math.min(left, L.rest);
      if (!L.ghost) {
        const pv = mode === "mep" && o.usd ? o.usd : at(o.t, o.f);
        if (L.us && L.f >= start && pv) out.push(entry(L, take, { fv: o.f, pv }));
      }
      L.rest -= take; left -= take;
      if (L.rest <= 1e-9) lots[o.t].shift();
    }
    if (left > 1e-9) sinCompra++;
  }
  for (const t in lots) for (const L of lots[t]) { if (L.f < start || !L.us) { viejas++; continue; } out.push(entry(L, L.rest)); }

  RESULT = out.filter((e) => e.px > 0);
  const ab = RESULT.filter((e) => e.pv == null).length, ce = RESULT.length - ab;
  const nC = ops.filter((o) => o.side === "C").length, nV = ops.length - nC;
  const nAct = new Set(RESULT.filter((e) => e.pv == null).map((e) => e.t)).size;
  let txt = `Encontré ${nC} ${nC === 1 ? "compra" : "compras"} y ${nV} ${nV === 1 ? "venta" : "ventas"}${unidas ? ` (uní ${filas} boletos partidos en ${ops.length} operaciones: mismo activo y mismo día)` : ""}. Quedan <b>${nAct} ${nAct === 1 ? "activo" : "activos"} en cartera</b>${ab > nAct ? ` (${ab} compras)` : ""} y <b>${ce} ${ce === 1 ? "venta" : "ventas"}</b> registradas.`;
  if (viejas) txt += ` ${viejas} compra(s) anteriores al ${fd(start)} no se pueden seguir todavía y quedan afuera.`;
  if (DIVRES.length) txt += ` También encontré <b>${DIVRES.length} ${DIVRES.length === 1 ? "cobro de dividendos" : "cobros de dividendos"}</b> por <b>US$ ${DIVRES.reduce((s2, d) => s2 + d.usd, 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>.`;
  if (divSinMep) txt += ` ${divSinMep} dividendo(s) en pesos no se pudieron pasar a dólares (falta el MEP de ese día).`;
  const ya = new Set(M().list().map((e) => e.t));
  if (RESULT.some((e) => ya.has(e.t))) txt += " <b>Ya tenés cargados algunos de estos activos:</b> si es el mismo archivo (o uno más nuevo del mismo broker), usá <b>Reemplazar mi cartera</b> para no duplicar.";
  if (sinCompra) txt += ` ${sinCompra} venta(s) no tienen su compra en el archivo (seguro compraste antes del período exportado) y no se cuentan.`;
  if (fallback) txt += ` En ${fallback} operación(es) no pude calcular el valor al MEP y usé el precio en EE. UU.`;
  show(RESULT, txt + skipText(skip, start));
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
  if (s.sinPrecio.size) { const l = [...s.sinPrecio.keys()].slice(0, 12).join(", "); parts.push(`sin precios en la app: ${l}${s.sinPrecio.size > 12 ? "…" : ""} (bonos, FCI u otros activos; si es una acción, pedile a Coco que la sume)`); }
  if (s.otros) parts.push(`${s.otros} movimientos que no son compras o ventas (depósitos, dividendos, cauciones…)`);
  if (s.fecha) parts.push(`${s.fecha} filas sin fecha válida`);
  if (s.datos) parts.push(`${s.datos} filas sin especie, cantidad o precio`);
  return parts.length ? `<br>Se saltearon: ${parts.join("; ")}.` : "";
}

function show(list, html) {
  $("impSum").innerHTML = html;
  const ok = !!((list && list.length) || (list && DIVRES.length));
  $("impAdd").disabled = !ok; $("impRep").disabled = !ok;
  if (!ok) { $("impPrev").innerHTML = ""; return; }
  if (!list.length) { $("impPrev").innerHTML = ""; return; }
  // agrupado por activo, como queda en la cartera
  const g = new Map();
  list.forEach((e) => { if (!g.has(e.t)) g.set(e.t, { t: e.t, n: 0, qa: 0, ca: 0, na: 0, nc: 0, qok: true }); const o = g.get(e.t); o.n++;
    if (e.pv == null) { o.na++; if (e.q) { o.qa += e.q; o.ca += e.q * e.px; } else { o.qok = false; o.ca += e.px; } } else o.nc++; });
  const rows = [...g.values()].sort((a, b) => b.na - a.na || (a.t < b.t ? -1 : 1));
  $("impPrev").innerHTML = `<table><thead><tr><th>Ticker</th><th>Acciones abiertas</th><th>Costo prom. US$</th><th>Compras</th><th>Vendidas</th></tr></thead><tbody>${rows.map((o) =>
    `<tr><td><b>${esc(o.t)}</b></td><td>${o.na ? (o.qok ? nf(o.qa) : `${o.na} compra(s)`) : "—"}</td><td>${o.na ? p2(o.qok && o.qa ? o.ca / o.qa : o.ca / o.na) : "—"}</td><td>${o.na}</td><td>${o.nc || "—"}</td></tr>`).join("")}</tbody></table>`;
}

$("impAdd").onclick = () => {
  if (!RESULT) return;
  // misma operación = mismo activo, mismo día de compra y misma fecha de venta (el precio puede variar por boletos partidos)
  const key = (e) => `${e.t}|${e.f}|${e.fv || ""}`;
  const have = new Set(M().list().map(key));
  const nuevos = RESULT.filter((e) => !have.has(key(e)));
  const nd = M().applyDiv(DIVRES, false);
  if (!nuevos.length) { $("impDone").textContent = nd ? `Sumé ${nd} cobro(s) de dividendos. Las operaciones ya estaban en tu cartera.` : "Todo lo del archivo ya estaba en tu cartera."; if (nd) done(); return; }
  M().apply(nuevos, false);
  $("impDone").textContent = `Listo: agregué ${nuevos.length} ${nuevos.length === 1 ? "operación" : "operaciones"}${RESULT.length - nuevos.length ? ` (${RESULT.length - nuevos.length} ya estaban)` : ""}.`;
  done();
};
$("impRep").onclick = () => {
  const b = $("impRep");
  if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Seguro? Borra lo que tenías. Tocá de nuevo"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "Reemplazar mi cartera"; }, 5000); return; }
  b.dataset.armed = ""; b.textContent = "Reemplazar mi cartera";
  M().apply(RESULT, true);
  M().applyDiv(DIVRES, true);
  $("impDone").textContent = `Listo: tu cartera ahora tiene ${RESULT.length} ${RESULT.length === 1 ? "operación" : "operaciones"} del archivo.`;
  done();
};
function done() {
  $("impAdd").disabled = true; $("impRep").disabled = true;
  setTimeout(() => { if (window.__sub) window.__sub("dMia", "pos"); }, 300);
}
