// Solapa Gráficos: análisis técnico estilo TradingView (Lightweight Charts de TradingView, Apache-2.0)
// y análisis fundamental. La librería se carga recién al abrir la solapa.
import * as I from "./indicadores.js?v=202612051451";
import { renderFundamental } from "./fundamental.js?v=202612051451";
import { montarCapa } from "./capa.js?v=202612051451";
import { renderProbador, marcas as marcasProb } from "./probador.js?v=202612051451";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 2) => (x == null || !isFinite(x) ? "—" : nfAR(Number(x), d, d));
// las acciones argentinas locales (ALUA.BA) cotizan en pesos: se muestran en pesos, sin convertir
const M = (x, d = 2) => (st && st.t && st.t.endsWith(".BA") ? (x == null || !isFinite(x) ? "—" : "$ " + nfAR(Number(x), x >= 1000 ? 0 : d, x >= 1000 ? 0 : d)) : window.money(x, d, { ocultable: false }));
const pc = (x) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x * 100)) + "%");
const fd = (d) => String(d).slice(0, 10).split("-").reverse().join("/");
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* opcional */ } } };

// ---------- catálogo de indicadores ----------
const IND = [
  { k: "bb", g: "Tendencia y bandas", l: "Bandas de Bollinger", d: "20 períodos, 2 desvíos" },
  { k: "kc", g: "Tendencia y bandas", l: "Canal de Keltner", d: "EMA 20 ± 2 ATR" },
  { k: "dc", g: "Tendencia y bandas", l: "Canal de Donchian", d: "Máximo y mínimo de 20" },
  { k: "ichi", g: "Tendencia y bandas", l: "Ichimoku", d: "Tenkan, Kijun y nube (9, 26, 52)" },
  { k: "psar", g: "Tendencia y bandas", l: "Parabolic SAR", d: "0,02 / 0,2" },
  { k: "st", g: "Tendencia y bandas", l: "SuperTrend", d: "10 períodos, ATR × 3" },
  { k: "piv", g: "Tendencia y bandas", l: "Puntos pivote", d: "Pivote, 3 resistencias y 3 soportes del mes (o año) anterior: clásicos, Fibonacci o Camarilla" },
  { k: "ursi", g: "Osciladores", l: "Ultimate RSI (LuxAlgo)", d: "RSI que usa el rango en máximos y mínimos nuevos: menos señales falsas. Con línea de señal", pane: 1 },
  { k: "rsi", g: "Osciladores", l: "RSI 14", d: "Sobrecompra arriba de 70, sobreventa abajo de 30", pane: 1 },
  { k: "macd", g: "Osciladores", l: "MACD", d: "12, 26, 9", pane: 1 },
  { k: "stoch", g: "Osciladores", l: "Estocástico", d: "14, 3, 3", pane: 1 },
  { k: "cci", g: "Osciladores", l: "CCI 20", d: "Fuerza fuera de ±100", pane: 1 },
  { k: "willr", g: "Osciladores", l: "Williams %R", d: "14 períodos", pane: 1 },
  { k: "roc", g: "Osciladores", l: "ROC 12", d: "Variación % en 12 períodos", pane: 1 },
  { k: "srsi", g: "Osciladores", l: "RSI estocástico", d: "El estocástico aplicado al RSI: más rápido para ver giros (14, 14, 3, 3)", pane: 1 },
  { k: "div", g: "Osciladores", l: "Divergencias del RSI (automáticas)", d: "Marca en las velas cuando el precio y el RSI van para lados distintos: aviso de posible giro" },
  { k: "adx", g: "Fuerza y volatilidad", l: "ADX / DMI", d: "Tendencia fuerte arriba de 25", pane: 1 },
  { k: "atr", g: "Fuerza y volatilidad", l: "ATR 14", d: "Rango promedio verdadero", pane: 1 },
  { k: "aroon", g: "Fuerza y volatilidad", l: "Aroon", d: "Cuánto hace del último máximo y del último mínimo: tendencia nueva o agotada (25)", pane: 1 },
  { k: "rs", g: "Fuerza y volatilidad", l: "Fuerza relativa vs. S&P 500", d: "Si le gana o le pierde al mercado: la línea sube cuando rinde más que el S&P 500", pane: 1 },
  { k: "obv", g: "Volumen", l: "OBV", d: "Volumen acumulado", pane: 1 },
  { k: "mfi", g: "Volumen", l: "MFI 14", d: "RSI con volumen", pane: 1 },
  { k: "cmf", g: "Volumen", l: "Chaikin Money Flow", d: "Si el volumen entra comprando (arriba de 0) o vendiendo (abajo de 0), 20 períodos", pane: 1 },
  { k: "vp", g: "Volumen", l: "Perfil de volumen", d: "Volumen por precio del tramo que estás viendo: POC y área de valor" },
  { k: "vwap", g: "Volumen", l: "VWAP anclado", d: "Precio promedio ponderado por volumen desde el comienzo de lo que estás viendo" },
  // versiones propias del mismo concepto que los indicadores más usados de la comunidad de TradingView
  { k: "smc", g: "Comunidad (estilo TradingView)", l: "Smart Money Concepts", d: "Estructura (HH, HL, LH, LL), quiebres BOS y CHoCH, order blocks y fair value gaps: la idea del de LuxAlgo" },
  { k: "sqz", g: "Comunidad (estilo TradingView)", l: "Squeeze Momentum", d: "Volatilidad comprimida (punto rojo) y fuerza del impulso: la idea del de LazyBear", pane: 1 },
  { k: "ribbon", g: "Comunidad (estilo TradingView)", l: "Cinta de medias (EMA Ribbon)", d: "8 medias exponenciales de 20 a 55: tendencia y fuerza de un vistazo" },
  { k: "lr", g: "Comunidad (estilo TradingView)", l: "Canal de regresión lineal", d: "La tendencia de las últimas 100 velas ± 2 desvíos" },
];
const COL = { a: "#f5b942", b: "#4c8dff", c: "#c084fc", d: "#f472b6", e: "#22d3ee", up: "#2ee59d", dn: "#ff6b81", mut: "#8a97ad" };
const MA_COL = { sma20: "#f5b942", sma50: "#4c8dff", sma200: "#c084fc", ema9: "#22d3ee", ema21: "#f472b6", ema50: "#60a5fa", ema200: "#e879f9" };
const RANGOS = [["3M", 63], ["6M", 126], ["1A", 252], ["2A", 504], ["5A", 1260], ["Todo", 0]];
const TF = { D: 1, S: 5, M: 21 };
// velas de minutos y horas (solo criptos, desde Binance): segundos por vela
const INTRA = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400 };
const esIntra = (tf) => tf in INTRA;
const TZ = () => -new Date().getTimezoneOffset() * 60; // las velas se muestran en hora local
const fdt = (x) => { if (typeof x !== "number") return fd(x); const z = new Date(x * 1000); const p2 = (v) => String(v).padStart(2, "0"); return `${p2(z.getUTCDate())}/${p2(z.getUTCMonth() + 1)} ${p2(z.getUTCHours())}:${p2(z.getUTCMinutes())}`; };

const st = {
  t: LS.get("graf.t") || "", tf: LS.get("graf.tf") || "D", rango: LS.get("graf.rango") || "1A",
  ind: new Set(JSON.parse(LS.get("graf.ind") || '["macd","ursi","vp"]')),
  prom: LS.get("graf.prom") !== "0", ops: LS.get("graf.ops") !== "0", fib: LS.get("graf.fib") === "1", ell: LS.get("graf.ell") === "1", vol: LS.get("graf.vol") !== "0",
  sub: "fund", tv: false, // al tocar Gráficos se abre primero Fundamental
  tipoG: LS.get("graf.tipoG") || "velas", log: LS.get("graf.log") === "1", sr: LS.get("graf.sr") === "1", cmp: LS.get("graf.cmp") || "",
  dib: null, dibA: null, iman: LS.get("graf.iman") !== "0", colDib: LS.get("graf.colDib") || "#4c8dff",
};
// Medias móviles a medida: tipo (SMA o EMA), período y color los elige cada usuario.
const MA_PALETA = ["#f5b942", "#4c8dff", "#c084fc", "#22d3ee", "#f472b6", "#2ee59d", "#ff6b81", "#e6edf7"];
let MAS = null; try { MAS = JSON.parse(LS.get("graf.mas") || "null"); } catch (e) { MAS = null; }
if (!Array.isArray(MAS)) { // se pasan las medias fijas que tenía elegidas antes
  MAS = [];
  for (const k of [...st.ind]) { const m = /^(sma|ema)(\d+)$/.exec(k); if (m) { MAS.push({ id: Math.random().toString(36).slice(2, 8), k: m[1], n: +m[2], c: MA_COL[k] || MA_PALETA[MAS.length % MA_PALETA.length] }); st.ind.delete(k); } }
}
for (const k of [...st.ind]) if (/^(sma|ema)\d+$/.test(k)) st.ind.delete(k);
// una sola vez: el perfil de volumen y la EMA 200 pasan a estar por defecto
if (LS.get("graf.def3") !== "1") {
  st.ind.add("vp");
  if (!MAS.some((m) => m.k === "ema" && m.n === 200)) MAS.push({ id: Math.random().toString(36).slice(2, 8), k: "ema", n: 200, c: "#e879f9", w: 2 });
  LS.set("graf.def3", "1"); LS.set("graf.ind", JSON.stringify([...st.ind])); LS.set("graf.mas", JSON.stringify(MAS));
}
const nInd = () => st.ind.size + MAS.length;
// una sola vez: MACD y Ultimate RSI pasan a estar por defecto (el Ultimate RSI reemplaza al RSI común)
if (LS.get("graf.def2") !== "1") { st.ind.add("macd"); if (st.ind.has("rsi")) st.ind.delete("rsi"); st.ind.add("ursi"); LS.set("graf.def2", "1"); LS.set("graf.ind", JSON.stringify([...st.ind])); }

// ---------- configuración de cada indicador (engranaje ⚙ en su etiqueta, como en TradingView) ----------
// n = número, c = color, b = sí/no, s = opciones. Los valores por defecto son los clásicos de cada indicador.
const MAS_T = ["EMA", "SMA", "RMA", "TMA"];
const CFG = {
  smc: { t: "Smart Money Concepts", f: [["len", "Velas para un giro", "n", 5, 2, 30], ["est", "Quiebres BOS y CHoCH", "b", true], ["etq", "Etiquetas HH / HL / LH / LL", "b", true], ["ob", "Order blocks", "b", true], ["fvg", "Fair value gaps", "b", true], ["cu", "Color alcista", "c", "#2ee59d"], ["cd", "Color bajista", "c", "#ff6b81"]] },
  sqz: { t: "Squeeze Momentum", f: [["bb", "Bollinger: longitud", "n", 20, 5, 100], ["bbm", "Bollinger: desvíos", "n", 2, 1, 4], ["kc", "Keltner: longitud", "n", 20, 5, 100], ["kcm", "Keltner: multiplicador", "n", 1.5, 0.5, 4]] },
  ribbon: { t: "Cinta de medias", f: [["d", "Primera media", "n", 20, 2, 200], ["paso", "Separación", "n", 5, 1, 50], ["n", "Cantidad de medias", "n", 8, 2, 12]] },
  lr: { t: "Canal de regresión lineal", f: [["len", "Velas", "n", 100, 10, 1000], ["k", "Desvíos", "n", 2, 0.5, 4], ["c", "Color", "c", "#4c8dff"]] },
  vwap: { t: "VWAP anclado", f: [["c", "Color", "c", "#f5b942"]] },
  ursi: { t: "Ultimate RSI (LuxAlgo)", f: [["p", "Longitud", "n", 14, 2, 200], ["m", "Promedio", "s", "RMA", MAS_T], ["ps", "Línea de señal: longitud", "n", 14, 1, 200], ["ms", "Línea de señal: promedio", "s", "EMA", MAS_T], ["ob", "Sobrecompra", "n", 80, 50, 100], ["os", "Sobreventa", "n", 20, 0, 50], ["auto", "Color según la zona", "b", true], ["c", "Color de la línea", "c", "#c9d3e3"], ["cob", "Color de sobrecompra", "c", "#089981"], ["cos", "Color de sobreventa", "c", "#f23645"], ["cs", "Color de la señal", "c", "#ff5d00"], ["sig", "Mostrar la línea de señal", "b", true], ["zonas", "Pintar las zonas", "b", true]] },
  rsi: { t: "RSI", f: [["p", "Longitud", "n", 14, 2, 200], ["ob", "Sobrecompra", "n", 70, 50, 100], ["os", "Sobreventa", "n", 30, 0, 50], ["c", "Color", "c", "#c084fc"], ["mid", "Línea de 50", "b", true]] },
  macd: { t: "MACD", f: [["f", "Rápida", "n", 12, 1, 200], ["s", "Lenta", "n", 26, 2, 400], ["g", "Señal", "n", 9, 1, 100], ["cm", "Color del MACD", "c", "#4c8dff"], ["cs", "Color de la señal", "c", "#f5b942"], ["hist", "Mostrar el histograma", "b", true], ["cu", "Histograma positivo", "c", "#2ee59d"], ["cd", "Histograma negativo", "c", "#ff6b81"]] },
  stoch: { t: "Estocástico", f: [["k", "%K", "n", 14, 1, 200], ["ks", "Suavizado de %K", "n", 3, 1, 50], ["d", "%D", "n", 3, 1, 50], ["ob", "Sobrecompra", "n", 80, 50, 100], ["os", "Sobreventa", "n", 20, 0, 50], ["ck", "Color %K", "c", "#4c8dff"], ["cd", "Color %D", "c", "#f5b942"]] },
  cci: { t: "CCI", f: [["p", "Longitud", "n", 20, 2, 200], ["lv", "Niveles ±", "n", 100, 10, 400], ["c", "Color", "c", "#22d3ee"]] },
  willr: { t: "Williams %R", f: [["p", "Longitud", "n", 14, 2, 200], ["c", "Color", "c", "#f472b6"]] },
  roc: { t: "ROC", f: [["p", "Longitud", "n", 12, 1, 400], ["c", "Color", "c", "#60a5fa"]] },
  adx: { t: "ADX / DMI", f: [["p", "Longitud", "n", 14, 2, 200], ["lv", "Nivel de tendencia", "n", 25, 5, 60], ["di", "Mostrar +DI y −DI", "b", true], ["c", "Color del ADX", "c", "#f5b942"]] },
  atr: { t: "ATR", f: [["p", "Longitud", "n", 14, 1, 200], ["c", "Color", "c", "#22d3ee"]] },
  obv: { t: "OBV", f: [["c", "Color", "c", "#4c8dff"]] },
  mfi: { t: "MFI", f: [["p", "Longitud", "n", 14, 2, 200], ["ob", "Sobrecompra", "n", 80, 50, 100], ["os", "Sobreventa", "n", 20, 0, 50], ["c", "Color", "c", "#2ee59d"]] },
  bb: { t: "Bandas de Bollinger", f: [["p", "Longitud", "n", 20, 2, 400], ["k", "Desvíos", "n", 2, 0.5, 5, 0.1], ["c", "Color de las bandas", "c", "#4c8dff"], ["cm", "Color de la media", "c", "#f5b942"], ["mid", "Mostrar la media", "b", true]] },
  kc: { t: "Canal de Keltner", f: [["p", "Longitud de la EMA", "n", 20, 2, 400], ["ap", "Longitud del ATR", "n", 10, 1, 200], ["k", "Multiplicador", "n", 2, 0.5, 6, 0.1], ["c", "Color", "c", "#22d3ee"]] },
  dc: { t: "Canal de Donchian", f: [["p", "Longitud", "n", 20, 2, 400], ["c", "Color", "c", "#c084fc"], ["mid", "Mostrar la media", "b", true]] },
  ichi: { t: "Ichimoku", f: [["a", "Tenkan", "n", 9, 1, 100], ["b", "Kijun", "n", 26, 1, 200], ["d", "Senkou B", "n", 52, 1, 400], ["chik", "Mostrar Chikou", "b", true]] },
  psar: { t: "Parabolic SAR", f: [["st", "Paso", "n", 0.02, 0.001, 0.5, 0.001], ["mx", "Máximo", "n", 0.2, 0.01, 1, 0.01], ["c", "Color", "c", "#f5b942"]] },
  st: { t: "SuperTrend", f: [["p", "Longitud del ATR", "n", 10, 1, 200], ["m", "Multiplicador", "n", 3, 0.5, 10, 0.1], ["cu", "Color alcista", "c", "#2ee59d"], ["cd", "Color bajista", "c", "#ff6b81"]] },
  vp: { t: "Perfil de volumen", f: [["filas", "Filas de precio", "n", 24, 8, 120], ["va", "Área de valor (%)", "n", 70, 50, 95], ["poc", "Mostrar el POC", "b", true], ["vahl", "Mostrar VAH y VAL", "b", true], ["lab", "Mostrar los precios", "b", true], ["ancho", "Ancho (% del gráfico)", "n", 26, 10, 60], ["lado", "Lado", "s", "derecha", ["derecha", "izquierda"]], ["cc", "Volumen comprador", "c", "#2ee59d"], ["cv", "Volumen vendedor", "c", "#ff6b81"], ["cpoc", "Color del POC", "c", "#f5b942"], ["cva", "Color de VAH y VAL", "c", "#4c8dff"]] },
  srsi: { t: "RSI estocástico", f: [["rp", "Longitud del RSI", "n", 14, 2, 200], ["sp", "Longitud del estocástico", "n", 14, 2, 200], ["k", "Suavizado %K", "n", 3, 1, 50], ["d", "%D", "n", 3, 1, 50], ["ob", "Sobrecompra", "n", 80, 50, 100], ["os", "Sobreventa", "n", 20, 0, 50], ["ck", "Color %K", "c", "#22d3ee"], ["cd", "Color %D", "c", "#f5b942"]] },
  div: { t: "Divergencias del RSI", f: [["p", "Longitud del RSI", "n", 14, 2, 100], ["len", "Velas a cada lado de un giro", "n", 5, 2, 20], ["max", "Distancia máxima entre giros", "n", 60, 10, 300], ["cu", "Color alcista", "c", "#2ee59d"], ["cd", "Color bajista", "c", "#ff6b81"]] },
  aroon: { t: "Aroon", f: [["p", "Longitud", "n", 25, 5, 200], ["cu", "Color Aroon arriba", "c", "#2ee59d"], ["cd", "Color Aroon abajo", "c", "#ff6b81"]] },
  rs: { t: "Fuerza relativa vs. S&P 500", f: [["ma", "Media de la línea", "n", 50, 5, 300], ["c", "Color", "c", "#f5b942"], ["cm", "Color de la media", "c", "#8a97ad"]] },
  cmf: { t: "Chaikin Money Flow", f: [["p", "Longitud", "n", 20, 2, 200], ["cu", "Color positivo", "c", "#2ee59d"], ["cd", "Color negativo", "c", "#ff6b81"]] },
  piv: { t: "Puntos pivote", f: [["tipo", "Tipo", "s", "clasico", ["clasico", "fib", "camarilla"]], ["c", "Color del pivote", "c", "#f5b942"], ["cr", "Color de las resistencias", "c", "#ff6b81"], ["cs", "Color de los soportes", "c", "#2ee59d"]] },
  "@vol": { t: "Volumen", f: [["alto", "Alto (% del gráfico)", "n", 18, 8, 50], ["cu", "Color al subir", "c", "#2ee59d"], ["cd", "Color al bajar", "c", "#ff6b81"]] },
};
let PARAMS = {}; try { PARAMS = JSON.parse(LS.get("graf.cfg") || "{}"); } catch (e) { PARAMS = {}; }
// el perfil de volumen tenía su ajuste propio: se pasa al formato nuevo
try { const v = JSON.parse(LS.get("graf.vpcfg") || "null"); if (v && !PARAMS.vp) PARAMS.vp = { filas: v.filas, va: v.va }; } catch (e) { /* nada */ }
const P = (k) => { const o = {}; (CFG[k] ? CFG[k].f : []).forEach(([id, , , def]) => (o[id] = def)); return Object.assign(o, PARAMS[k] || {}); };
const hexA = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex; const v = parseInt(m[1], 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
let OCULTOS = new Set(); try { OCULTOS = new Set(JSON.parse(LS.get("graf.ocultos") || "[]")); } catch (e) { OCULTOS = new Set(); }
// una sola vez: el perfil de volumen y la EMA 200 (ahora por defecto) se vuelven a mostrar si estaban ocultos
if (LS.get("graf.def4") !== "1") { OCULTOS.delete("vp"); MAS.filter((m) => m.k === "ema" && m.n === 200).forEach((m) => OCULTOS.delete("ma:" + m.id)); LS.set("graf.ocultos", JSON.stringify([...OCULTOS])); LS.set("graf.def4", "1"); }
const COLORES_DIB = ["#4c8dff", "#2ee59d", "#ff6b81", "#f5b942", "#c084fc", "#e6edf7"];
let FAVS = []; try { FAVS = JSON.parse(LS.get("graf.favs") || "[]"); } catch (e) { FAVS = []; }
const save = () => { LS.set("graf.t", st.t); LS.set("graf.tf", st.tf); LS.set("graf.rango", st.rango); LS.set("graf.ind", JSON.stringify([...st.ind])); ["prom", "ops", "fib", "ell"].forEach((k) => LS.set("graf." + k, st[k] ? "1" : "0")); LS.set("graf.vol", st.vol ? "1" : "0"); LS.set("graf.sub", st.sub); LS.set("graf.tipoG", st.tipoG); LS.set("graf.log", st.log ? "1" : "0"); LS.set("graf.sr", st.sr ? "1" : "0"); LS.set("graf.cmp", st.cmp); LS.set("graf.mas", JSON.stringify(MAS)); LS.set("graf.cfg", JSON.stringify(PARAMS)); };
// dibujos del usuario, guardados por activo en este navegador
const dibKey = () => "graf.dib." + st.t + (esIntra(st.tf) ? "." + st.tf : "");
const getDib = () => { try { return JSON.parse(LS.get(dibKey()) || "[]"); } catch (e) { return []; } };
const setDib = (a) => LS.set(dibKey(), JSON.stringify(a));
const fmtTime = (x) => (typeof x === "string" || typeof x === "number" ? x : `${x.year}-${String(x.month).padStart(2, "0")}-${String(x.day).padStart(2, "0")}`);

// ---------- de dónde salen los datos de cada activo ----------
// local: activos de la base de la app (velas propias, promedio de compra, Fibonacci y Elliott)
// cripto: velas en vivo de Binance, con los mismos indicadores
// tv: cualquier otra acción o ETF → gráfico completo de TradingView
const CRIPTO = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB", XRP: "XRP", ADA: "Cardano", DOGE: "Dogecoin", AVAX: "Avalanche", DOT: "Polkadot",
  LINK: "Chainlink", LTC: "Litecoin", TRX: "TRON", TON: "Toncoin", SHIB: "Shiba Inu", UNI: "Uniswap", ATOM: "Cosmos", XLM: "Stellar", NEAR: "NEAR Protocol",
  APT: "Aptos", ARB: "Arbitrum", OP: "Optimism", SUI: "Sui", PEPE: "Pepe", POL: "Polygon", BCH: "Bitcoin Cash", HBAR: "Hedera", FIL: "Filecoin",
  ICP: "Internet Computer", RENDER: "Render", INJ: "Injective", AAVE: "Aave", ETC: "Ethereum Classic", XMR: "Monero", ALGO: "Algorand", TAO: "Bittensor", WLD: "Worldcoin" };
const esLocal = (t) => tickers().includes(t);
// base ampliada (~1.100 acciones y ETF) publicada por GitHub en la rama "datos"
const DATOS = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
let AMPLIA = { t: [], nombres: {} }, ampliaSet = new Set();
async function cargarAmplia() {
  try {
    const r = await fetch(DATOS + "universo.json", { cache: "no-store" });
    if (r.ok) { AMPLIA = await r.json(); ampliaSet = new Set(AMPLIA.t || []); }
  } catch (e) { /* sin base ampliada: se usa TradingView */ }
}
const esAmplia = (t) => ampliaSet.has(t);
function baseCripto(t) {
  const m = String(t).replace(/[-/ ]/g, "").match(/^([A-Z0-9]{2,10}?)(USDT|USDC|USD)?$/);
  if (!m) return null;
  return CRIPTO[m[1]] || m[2] ? m[1] : null;
}
const tipo = (t) => (esLocal(t) ? "local" : esAmplia(t) ? "amplia" : baseCripto(t) ? "cripto" : "tv");
const nombreDe = (t) => (esLocal(t) && window.__mia ? window.__mia.nombre(t) : esAmplia(t) ? (AMPLIA.nombres || {})[t] || "" : CRIPTO[baseCripto(t)] || "");

const cache = new Map();
async function binance(base) {
  const sym = base + "USDT", hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  for (const host of hosts) {
    try {
      let all = [], end = null;
      for (let k = 0; k < 3; k++) {
        const r = await fetch(`${host}/api/v3/klines?symbol=${sym}&interval=1d&limit=1000${end ? "&endTime=" + end : ""}`);
        if (!r.ok) throw new Error(r.status);
        const j = await r.json(); if (!j.length) break;
        all = j.concat(all); end = j[0][0] - 1; if (j.length < 1000) break;
      }
      if (all.length > 20) {
        const f = (k) => all.map((x) => +x[k]);
        return { t: all.map((x) => new Date(x[0]).toISOString().slice(0, 10)), o: f(1), h: f(2), l: f(3), c: f(4), v: f(5), fuente: "Binance (" + sym + ")" };
      }
    } catch (e) { /* probar el otro servidor */ }
  }
  throw new Error("sin datos de Binance");
}
const cacheI = new Map();
async function binanceIntra(base, iv) {
  const k = base + "|" + iv, c0 = cacheI.get(k);
  if (c0 && Date.now() - c0.at < 60000) return c0.d;
  const sym = base + "USDT";
  for (const host of ["https://data-api.binance.vision", "https://api.binance.com"]) {
    try {
      const r = await fetch(`${host}/api/v3/klines?symbol=${sym}&interval=${iv}&limit=1000`);
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      if (j.length > 20) {
        const f = (i) => j.map((x) => +x[i]), z = TZ();
        const d = { t: j.map((x) => Math.floor(x[0] / 1000) + z), o: f(1), h: f(2), l: f(3), c: f(4), v: f(5), fuente: "Binance (" + sym + ")", iv };
        cacheI.set(k, { at: Date.now(), d }); return d;
      }
    } catch (e) { /* probar el otro servidor */ }
  }
  throw new Error("sin velas intradiarias");
}
// vela de hoy con el precio en vivo (data912 / Action "Precios en vivo"): se actualiza la última vela o se agrega la del día
function conHoy(t, d) {
  const V = window.__vivo, px = V && V.p && V.p[t];
  if (!px || !d || !d.t || !d.t.length || !V.fecha) return d;
  const n = d.t.length, ult = d.t[n - 1];
  if (ult > V.fecha) return d;
  const x = { ...d, t: d.t.slice(), o: d.o.slice(), h: d.h.slice(), l: d.l.slice(), c: d.c.slice(), v: (d.v || []).slice() };
  if (ult === V.fecha) { x.c[n - 1] = px; x.h[n - 1] = Math.max(x.h[n - 1], px); x.l[n - 1] = Math.min(x.l[n - 1], px); }
  else { const o = (V.a && V.a[t]) || d.c[n - 1]; x.t.push(V.fecha); x.o.push(o); x.h.push(Math.max(o, px)); x.l.push(Math.min(o, px)); x.c.push(px); x.v.push(0); }
  x.vivo = true; return x;
}
let ultVivo = null;
document.addEventListener("vivo", async () => {
  if (!st.t || $("p-graf").hidden || st.tv || st.dib || tipo(st.t) === "cripto") return;
  const px = window.__vivo && window.__vivo.p && window.__vivo.p[st.t];
  if (!px || px === ultVivo) return;
  if (st.sub === "sim") return;
  if (st.sub === "fund") { ultVivo = px; const y = window.scrollY; fundamental(); requestAnimationFrame(() => window.scrollTo(0, y)); return; }
  const r = chart && chart.timeScale().getVisibleLogicalRange();
  await dibujar();
  if (r && chart) try { chart.timeScale().setVisibleLogicalRange(r); } catch (e) { /* rango fuera de los datos */ }
});

async function velas(t) {
  if (cache.has(t)) return cache.get(t);
  let d;
  if (tipo(t) === "cripto") d = await binance(baseCripto(t));
  else {
    const r = await fetch(tipo(t) === "amplia" ? `${DATOS}velas/${encodeURIComponent(t)}.json` : `data/velas/${encodeURIComponent(t)}.json?v=${new Date().toISOString().slice(0, 10)}`);
    if (!r.ok) throw new Error("sin velas");
    d = await r.json();
  }
  cache.set(t, d); return d;
}

// ---------- TradingView (widgets gratuitos con atribución) ----------
const TV_STUDIES = { rsi: "RSI@tv-basicstudies", macd: "MACD@tv-basicstudies", bb: "BB@tv-basicstudies", stoch: "Stochastic@tv-basicstudies", ichi: "IchimokuCloud@tv-basicstudies",
  psar: "PSAR@tv-basicstudies", atr: "ATR@tv-basicstudies", cci: "CCI@tv-basicstudies", obv: "OBV@tv-basicstudies", sma20: "MASimple@tv-basicstudies", sma50: "MASimple@tv-basicstudies",
  sma200: "MASimple@tv-basicstudies", ema9: "MAExp@tv-basicstudies", ema21: "MAExp@tv-basicstudies", ema50: "MAExp@tv-basicstudies", ema200: "MAExp@tv-basicstudies" };
const tvSym = (t) => (tipo(t) === "cripto" ? `BINANCE:${baseCripto(t)}USDT` : t);
const oscuro = () => { const r = document.documentElement.dataset.theme; return r ? r === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
function widgetTV(box, archivo, cfg, alto) {
  box.innerHTML = "";
  const w = document.createElement("div");
  w.className = "tradingview-widget-container"; w.style.height = alto || "100%"; w.style.width = "100%";
  w.innerHTML = `<div class="tradingview-widget-container__widget" style="height:calc(100% - 28px);width:100%"></div><div class="tradingview-widget-copyright"><a href="https://es.tradingview.com/symbols/${encodeURIComponent(String(cfg.symbol).replace(":", "-"))}/" rel="noopener nofollow" target="_blank">${esc(String(cfg.symbol))} en TradingView</a></div>`;
  const sc = document.createElement("script");
  sc.src = "https://s3.tradingview.com/external-embedding/" + archivo; sc.async = true; sc.type = "text/javascript";
  sc.text = JSON.stringify({ ...cfg, locale: "es", colorTheme: oscuro() ? "dark" : "light", isTransparent: true });
  w.appendChild(sc); box.appendChild(w);
}
// precio en vivo de acciones y ETF: widget gratuito de TradingView (se recrea solo si cambia el activo o el tema)
let quoteKey = "";
function precioVivo(k) {
  const box = $("gQuote"), ver = (k === "local" || k === "amplia") && !st.tv && st.sub === "tec";
  box.hidden = !ver; if (!ver) return;
  const sym = st.t.replace("-", "."), key = sym + "|" + oscuro();
  if (key === quoteKey && $("gQuoteW").childElementCount) return;
  quoteKey = key;
  const w = $("gQuoteW"); w.innerHTML = "";
  const c = document.createElement("div"); c.className = "tradingview-widget-container";
  c.innerHTML = '<div class="tradingview-widget-container__widget"></div>';
  const sc = document.createElement("script");
  sc.src = "https://s3.tradingview.com/external-embedding/embed-widget-single-quote.js"; sc.async = true; sc.type = "text/javascript";
  sc.text = JSON.stringify({ symbol: sym, width: "100%", isTransparent: true, colorTheme: oscuro() ? "dark" : "light", locale: "es" });
  c.appendChild(sc); w.appendChild(c);
}
function graficoTV() {
  if (chart) { chart.remove(); chart = null; }
  $("gchartBox").style.height = "";
  widgetTV($("tvChart"), "embed-widget-advanced-chart.js", {
    autosize: true, symbol: tvSym(st.t), interval: { "1m": "1", "5m": "5", "15m": "15", "1h": "60", "4h": "240", D: "D", S: "W", M: "M" }[st.tf] || "D", timezone: "America/Argentina/Buenos_Aires", theme: oscuro() ? "dark" : "light",
    style: "1", withdateranges: true, hide_side_toolbar: false, allow_symbol_change: true, details: false, calendar: false, save_image: true,
    studies: [...new Set([...st.ind].map((k) => TV_STUDIES[k]).concat(MAS.map((m) => (m.k === "ema" ? "MAExp@tv-basicstudies" : m.k === "wma" ? "MAWeighted@tv-basicstudies" : m.k === "hma" ? "Hull MA@tv-basicstudies" : "MASimple@tv-basicstudies"))).filter(Boolean))], support_host: "https://www.tradingview.com",
  });
  $("gLeg").innerHTML = "";
  setTimeout(wireFav, 0);
  $("gHead").innerHTML = `<div class="gq"><div><div class="gq-t">${esc(st.t)} <span>${esc(nombreDe(st.t))}</span> ${favBtn()}</div><div class="sub">Gráfico en vivo de TradingView: todos sus indicadores, Fibonacci y herramientas de dibujo (barra de la izquierda).</div></div></div>`;
}
function agrupar(d, tf) {
  if (tf === "D") return d;
  const key = (s) => { if (tf === "M") return s.slice(0, 7); const x = new Date(s + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const o = { t: [], o: [], h: [], l: [], c: [], v: [] }; let k0 = null;
  d.t.forEach((t, i) => {
    const k = key(t);
    if (k !== k0) { k0 = k; o.t.push(t); o.o.push(d.o[i]); o.h.push(d.h[i]); o.l.push(d.l[i]); o.c.push(d.c[i]); o.v.push(d.v[i]); return; }
    const j = o.t.length - 1; o.h[j] = Math.max(o.h[j], d.h[i]); o.l[j] = Math.min(o.l[j], d.l[i]); o.c[j] = d.c[i]; o.v[j] += d.v[i];
  });
  return o;
}
const futuro = (desde, n, tf) => {
  if (typeof desde === "number") return Array.from({ length: n }, (_, i) => desde + (i + 1) * (INTRA[tf] || 86400)); const out = []; const x = new Date(desde + "T12:00:00Z"); while (out.length < n) { x.setUTCDate(x.getUTCDate() + (tf === "M" ? 30 : tf === "S" ? 7 : 1)); if (tf !== "D" || (x.getUTCDay() % 6 !== 0)) out.push(x.toISOString().slice(0, 10)); } return out; };

// compras y ventas propias y de la Cartera Nasper
function operaciones(t) {
  const mias = (window.__mia ? window.__mia.list() : []).filter((m) => m.t === t);
  const coco = (window.__coco ? window.__coco() : []).filter((e) => e.t === t);
  const prom = (L) => { const ab = L.filter((m) => m.pv == null); if (!ab.length) return null; const allQ = ab.every((m) => m.q > 0); return allQ ? ab.reduce((s, m) => s + m.q * m.px, 0) / ab.reduce((s, m) => s + m.q, 0) : ab.reduce((s, m) => s + m.px, 0) / ab.length; };
  return { mias, coco, promMio: prom(mias), promCoco: prom(coco) };
}

// ---------- tema del gráfico, desde las variables de CSS ----------
function tema() {
  const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
  return { bg: v("--surface"), txt: v("--mut"), grid: v("--grid") || "rgba(135,150,176,.14)", line: v("--line"), ink: v("--ink") };
}

// ---------- armado del gráfico ----------
let chart = null, ro = null, capa = null;
let ZONAS = null; // Smart Money Concepts: cajas, quiebres y etiquetas para la capa
// ---------- elegir y borrar un dibujo (línea horizontal, rayo o vertical) ----------
// Tocás el dibujo: se marca más grueso y aparece un tachito al lado. Suprimir (o Retroceso) también lo borra; Escape lo suelta.
const tactil = () => window.matchMedia && matchMedia("(pointer: coarse)").matches;
const NOMBRE_DIB = { h: "la línea horizontal", r: "el rayo", v: "la línea vertical" };
function borrarSel() {
  if (st.selDib == null) return;
  const a = getDib(), dw = a[st.selDib]; if (!dw) { st.selDib = null; return; }
  a.splice(st.selDib, 1); setDib(a); st.selDib = null; st.selPt = null;
  $("gDrawMsg").textContent = "Dibujo borrado. Si fue sin querer, tocá Deshacer."; dibujar();
}
function barraSel(pt) {
  const box = $("gchartBox"); if (!box) return;
  let b = $("gSelBar");
  if (st.selDib == null || !pt) { if (b) b.hidden = true; return; }
  const dw = getDib()[st.selDib]; if (!dw) { if (b) b.hidden = true; return; }
  if (!b) { b = document.createElement("div"); b.id = "gSelBar"; b.className = "gsel-bar"; box.append(b); }
  b.innerHTML = `<button type="button" data-sel="del" aria-label="Borrar ${NOMBRE_DIB[dw.k] || "el dibujo"}" title="Borrar (tecla Suprimir)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" data-sel="x" aria-label="Soltar el dibujo" title="Listo (Escape)">✓</button>`;
  b.hidden = false;
  const w = box.clientWidth, h = box.clientHeight;
  b.style.left = Math.max(6, Math.min(w - 96, pt.x + 12)) + "px"; b.style.top = Math.max(6, Math.min(h - 50, pt.y - 52)) + "px";
  b.querySelector('[data-sel="del"]').onclick = (e) => { e.stopPropagation(); borrarSel(); };
  b.querySelector('[data-sel="x"]').onclick = (e) => { e.stopPropagation(); st.selDib = null; st.selPt = null; dibujar(); };
}
document.addEventListener("keydown", (e) => {
  if (st.selDib == null || /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
  const p = $("p-graf"); if (p && p.hidden) return;
  if (e.key === "Delete" || e.key === "Backspace" || e.key === "Supr") { e.preventDefault(); borrarSel(); }
  else if (e.key === "Escape") { st.selDib = null; st.selPt = null; dibujar(); }
});

async function dibujar() {
  cortarVivo();
  if (capa) { capa.quitar(); capa = null; }
  const box = $("tvChart"), msg = $("gMsg");
  if (!st.t) return;
  const k = tipo(st.t);
  modo(k);
  precioVivo(k);
  msg.textContent = "";
  if (k === "tv" || st.tv) { graficoTV(); return; }
  if (!window.LightweightCharts) return;
  let raw;
  try { raw = await velas(st.t); if (k !== "cripto") { raw = conHoy(st.t, raw); ultVivo = window.__vivo && window.__vivo.p && window.__vivo.p[st.t]; } } catch (e) {
    if (k === "cripto") { msg.textContent = `No se pudo bajar ${st.t} de Binance: se muestra el gráfico de TradingView.`; graficoTV(); return; }
    msg.textContent = `Todavía no hay gráfico de ${st.t}.`; box.innerHTML = ""; return;
  }
  if (box.querySelector(".tradingview-widget-container")) box.innerHTML = "";
  const intra = k === "cripto" && esIntra(st.tf);
  let d;
  if (intra) {
    try { d = await binanceIntra(baseCripto(st.t), st.tf); } catch (e) { msg.textContent = "No se pudieron bajar las velas de minutos: se muestran las diarias."; d = null; }
  }
  if (!d) d = agrupar(raw, esIntra(st.tf) ? "D" : st.tf);
  // modo repetición: el gráfico (y todos los indicadores) se arma solo con las velas hasta la vela elegida
  REP.max = d.t.length;
  if (REP.on && !d.iv) {
    if (REP.i == null || REP.i >= d.t.length) REP.i = Math.max(30, d.t.length - 60);
    REP.i = Math.max(30, Math.min(d.t.length - 1, REP.i));
    const k2 = REP.i + 1; d = { ...d, t: d.t.slice(0, k2), o: d.o.slice(0, k2), h: d.h.slice(0, k2), l: d.l.slice(0, k2), c: d.c.slice(0, k2), v: d.v.slice(0, k2) };
  }
  repUI(d);
  const nota = $("gNote"); if (!nota.dataset.base) nota.dataset.base = nota.textContent;
  nota.textContent = d.iv ? `Velas de ${{ "1m": "1 minuto", "5m": "5 minutos", "15m": "15 minutos", "1h": "1 hora", "4h": "4 horas" }[d.iv]} de Binance, en el horario de tu celular. La última vela se mueve en vivo; los indicadores se recalculan al volver a abrir el gráfico. Fibonacci y Elliott son una ayuda para analizar, no una recomendación.` : nota.dataset.base;
  const n = d.t.length, LW = window.LightweightCharts, T = tema();
  cabecera(raw);
  if (chart) { chart.remove(); chart = null; }
  chart = LW.createChart(box, {
    autoSize: true,
    layout: { background: { type: "solid", color: T.bg }, textColor: T.txt, fontFamily: "'Sofia Sans', system-ui, sans-serif", fontSize: 11, panes: { separatorColor: T.line, separatorHoverColor: T.line, enableResize: true } },
    grid: { vertLines: { color: T.grid }, horzLines: { color: T.grid } },
    rightPriceScale: { borderColor: T.line },
    timeScale: { borderColor: T.line, rightOffset: 8, timeVisible: !!d.iv, secondsVisible: false },
    crosshair: { mode: st.iman ? ((LW.CrosshairMode && LW.CrosshairMode.MagnetOHLC) ?? 1) : 0 },
    localization: { locale: (window.LOC || "es-AR"), dateFormat: "dd/MM/yy" },
  });
  const time = d.t, pts = (arr, off = 0) => arr.map((v, i) => (v == null || i + off < 0 ? { time: time[i] } : { time: time[i], value: v })).filter((p) => p.time);
  const line = (data, color, w = 1.5, pane = 0, extra = {}) => { const s = chart.addSeries(LW.LineSeries, { color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra }, pane); s.setData(data); if (pane > 0) s.priceScale().applyOptions({ mode: 0 }); return s; };

  const pf = precision(d.c[n - 1]);
  let velasS;
  if (st.tipoG === "linea") {
    velasS = chart.addSeries(LW.LineSeries, { color: COL.up, lineWidth: 2, priceFormat: pf }, 0);
    velasS.setData(time.map((t, i) => ({ time: t, value: d.c[i] })));
  } else if (st.tipoG === "area") {
    velasS = chart.addSeries(LW.AreaSeries, { lineColor: COL.up, topColor: "rgba(46,229,157,.32)", bottomColor: "rgba(46,229,157,0)", lineWidth: 2, priceFormat: pf }, 0);
    velasS.setData(time.map((t, i) => ({ time: t, value: d.c[i] })));
  } else {
    const src = st.tipoG === "ha" ? I.heikinAshi(d.o, d.h, d.l, d.c) : d;
    velasS = chart.addSeries(LW.CandlestickSeries, { upColor: COL.up, downColor: COL.dn, borderVisible: false, wickUpColor: COL.up, wickDownColor: COL.dn, priceFormat: pf }, 0);
    velasS.setData(time.map((t, i) => ({ time: t, open: src.o[i], high: src.h[i], low: src.l[i], close: src.c[i] })));
  }
  // escala: % al comparar, logarítmica o normal
  velasS.priceScale().applyOptions({ mode: st.cmp && st.cmp !== st.t && !d.iv ? 2 : st.log ? 1 : 0 });
  const LG = []; // valores para la leyenda
  let volS = null;
  if (st.vol) {
    const q = P("@vol"), v = volS = chart.addSeries(LW.HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false }, 0);
    v.priceScale().applyOptions({ scaleMargins: { top: 1 - q.alto / 100, bottom: 0 } });
    v.setData(time.map((t, i) => ({ time: t, value: d.v[i], color: d.c[i] >= d.o[i] ? hexA(q.cu, 0.35) : hexA(q.cd, 0.35) })));
  }

  // superpuestos
  const { o, h, l, c, v } = d;
  const on = (k) => st.ind.has(k) && !OCULTOS.has(k);
  for (const m of MAS) {
    if (OCULTOS.has("ma:" + m.id) || !(m.n >= 1) || m.n >= n) continue;
    const a = I.media(c, m.n, m.k), lab = `${m.k.toUpperCase()} ${m.n}`;
    line(pts(a), m.c, m.w || (m.n >= 100 ? 2 : 1.5), 0, { title: lab }); LG.push({ lab, a, col: m.c });
  }
  // comparar con otro activo (en %)
  if (st.cmp && st.cmp !== st.t && d.iv) $("gDrawMsg").textContent = "La comparación funciona con velas diarias, semanales o mensuales.";
  else if (st.cmp && st.cmp !== st.t) {
    try {
      const cr = agrupar(await velas(st.cmp), st.tf), mp = new Map(cr.t.map((t, i) => [t, cr.c[i]]));
      line(time.map((t) => (mp.has(t) ? { time: t, value: mp.get(t) } : { time: t })), "#f5b942", 2, 0, { title: st.cmp, lastValueVisible: true });
      LG.push({ lab: st.cmp, a: time.map((t) => mp.get(t) ?? null), col: "#f5b942", cmp: true });
    } catch (e) { $("gDrawMsg").textContent = `No hay datos de ${st.cmp} para comparar (probá con otro activo de la base o una cripto).`; }
  }
  if (on("bb")) { const q = P("bb"), b = I.bollinger(c, q.p, q.k); line(pts(b.up), hexA(q.c, 0.8), 1); if (q.mid) line(pts(b.mid), hexA(q.cm, 0.8), 1, 0, { lineStyle: 2 }); line(pts(b.lo), hexA(q.c, 0.8), 1); }
  if (on("kc")) { const q = P("kc"), k = I.keltner(h, l, c, q.p, q.ap, q.k); line(pts(k.up), hexA(q.c, 0.8), 1); line(pts(k.mid), hexA(q.c, 0.5), 1, 0, { lineStyle: 2 }); line(pts(k.lo), hexA(q.c, 0.8), 1); }
  if (on("dc")) { const q = P("dc"), k = I.donchian(h, l, q.p); line(pts(k.up), hexA(q.c, 0.85), 1); if (q.mid) line(pts(k.mid), hexA(q.c, 0.5), 1, 0, { lineStyle: 2 }); line(pts(k.lo), hexA(q.c, 0.85), 1); }
  if (on("ichi")) {
    const qi = P("ichi"), k = I.ichimoku(h, l, c, qi.a, qi.b, qi.d), fut = futuro(time[n - 1], k.shift, st.tf), tt = time.concat(fut);
    const sh = (arr) => arr.map((x, i) => ({ time: tt[i + k.shift], value: x })).filter((p) => p.time && p.value != null);
    line(pts(k.tenkan), "#22d3ee", 1, 0, { title: "Tenkan" }); line(pts(k.kijun), "#f472b6", 1, 0, { title: "Kijun" });
    line(sh(k.spanA), "rgba(46,229,157,.75)", 1); line(sh(k.spanB), "rgba(255,107,129,.75)", 1);
    if (qi.chik) line(pts(k.chikou), "rgba(138,151,173,.6)", 1);
  }
  if (on("psar")) line(pts(I.psar(h, l, P("psar").st, P("psar").mx)), P("psar").c, 1, 0, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 });
  if (on("st")) { const q = P("st"), s = I.supertrend(h, l, c, q.p, q.m); line(pts(s.line.map((x, i) => (s.dir[i] === 1 ? x : null))), q.cu, 2); line(pts(s.line.map((x, i) => (s.dir[i] === -1 ? x : null))), q.cd, 2); }
  if (on("ribbon")) { const q = P("ribbon"); for (let j = 0; j < q.n; j++) { const per = q.d + j * q.paso; if (per < n) line(pts(I.ema(c, per)), `hsl(${150 - j * 16}, 70%, ${58 - j * 2}%)`, j === 0 ? 1.6 : 1); } }
  if (on("lr")) { const q = P("lr"), r = I.regresion(c, q.len, q.k); if (r) { const mk = (off) => time.map((t, i) => (i < r.i0 ? { time: t } : { time: t, value: r.mid(i) + off })); line(mk(0), q.c, 1.5, 0, { lineStyle: 2, title: "Regresión" }); line(mk(r.sd), hexA(q.c, 0.8), 1); line(mk(-r.sd), hexA(q.c, 0.8), 1); } }
  if (on("vwap")) { const [, br] = RANGOS.find(([k]) => k === st.rango) || RANGOS[2], vn = d.iv ? Math.min(n, 160) : br ? Math.max(20, Math.round(br / TF[st.tf])) : n, a = I.vwap(h, l, c, v, Math.max(0, n - vn)); line(pts(a), P("vwap").c, 2, 0, { title: "VWAP" }); LG.push({ lab: "VWAP", a, col: P("vwap").c }); }
  // puntos pivote del período anterior (mes en velas diarias, año en semanales o mensuales)
  if (on("piv") && !d.iv) {
    const q = P("piv"), pa = I.periodoAnterior(time, h, l, c, st.tf === "D" ? 7 : 4);
    if (pa) {
      const pv = I.pivotes(pa.H, pa.L, pa.C, q.tipo), sp = time.slice(pa.i0), cola = futuro(time[n - 1], 6, st.tf);
      const tr = (val, col, tit, w = 1) => { const s3 = chart.addSeries(LW.LineSeries, { color: col, lineWidth: w, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: tit, autoscaleInfoProvider: () => null }, 0); s3.setData(sp.concat(cola).map((t2) => ({ time: t2, value: val }))); };
      tr(pv.P, q.c, "P", 2); ["R1", "R2", "R3"].forEach((k2) => tr(pv[k2], hexA(q.cr, 0.85), k2)); ["S1", "S2", "S3"].forEach((k2) => tr(pv[k2], hexA(q.cs, 0.85), k2));
      LG.push({ lab: `Pivotes ${{ clasico: "clásicos", fib: "Fibonacci", camarilla: "Camarilla" }[q.tipo] || ""} de ${pa.periodo.length === 4 ? pa.periodo : pa.periodo.split("-").reverse().join("/")}: P ${nf(pv.P, c[n - 1] < 1 ? 6 : 2)}`, a: [], solo: true, col: q.c });
    }
  }
  // Smart Money Concepts: las zonas y marcas se dibujan en la capa de arriba del gráfico
  ZONAS = null;
  if (on("smc")) {
    const q = P("smc"), z = I.smc(o, h, l, c, q.len), col = (dir) => (dir === 1 ? q.cu : q.cd);
    ZONAS = {
      cajas: [].concat(q.ob ? z.ob.map((b) => ({ i0: b.i0, top: b.top, bot: b.bot, col: col(b.dir), op: 0.16, txt: b.dir === 1 ? "OB alcista" : "OB bajista" })) : [],
        q.fvg ? z.fvg.map((b) => ({ i0: b.i0, top: b.top, bot: b.bot, col: col(b.dir), op: 0.09, txt: "FVG" })) : []),
      segs: q.est ? z.eventos.slice(-5).map((e) => ({ i0: e.i0, i1: e.i, p: e.p, col: col(e.dir), txt: e.tipo, dash: e.tipo === "BOS", abajo: e.dir === -1 })) : [],
      etq: q.etq ? z.etiquetas.slice(-8).map((e) => ({ i: e.i, p: e.p, txt: e.txt, arriba: e.arriba, col: "#8a97ad" })) : [],
    };
    LG.push({ lab: `SMC: estructura ${z.tend === 1 ? "alcista" : z.tend === -1 ? "bajista" : "sin definir"}`, a: [], solo: true, col: col(z.tend || 1) });
  }

  // paneles inferiores
  let pane = 0;
  const nivel = (s, p, col = "rgba(138,151,173,.6)") => s.createPriceLine({ price: p, color: col, lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  const panel = () => ++pane;
  // MACD primero y debajo el Ultimate RSI (el orden de los paneles sigue este orden)
  if (on("macd")) {
    const q = P("macd"), p = panel(), m = I.macd(c, q.f, q.s, q.g);
    if (q.hist) {
      const hs = chart.addSeries(LW.HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, p); hs.priceScale().applyOptions({ mode: 0 });
      hs.setData(time.map((t, i) => (m.hist[i] == null ? { time: t } : { time: t, value: m.hist[i], color: m.hist[i] >= 0 ? hexA(q.cu, i && m.hist[i] < m.hist[i - 1] ? 0.45 : 0.9) : hexA(q.cd, i && m.hist[i] > m.hist[i - 1] ? 0.45 : 0.9) })));
    }
    line(pts(m.macd), q.cm, 1.5, p, { title: "MACD", lastValueVisible: true }); line(pts(m.signal), q.cs, 1.5, p, { title: "Señal" });
    LG.push({ lab: `MACD ${q.f} ${q.s} ${q.g}`, a: m.macd, col: q.cm, d: 2 });
  }
  if (on("ursi")) {
    const q = P("ursi"), p = panel(), u = I.ultimateRsi(c, q.p, q.m, q.ps, q.ms), T2 = tema();
    const base = q.auto ? T2.txt : q.c;
    if (q.zonas) { // zonas de sobrecompra y sobreventa pintadas, como en el original
      const zb = (val, col) => { const z = chart.addSeries(LW.BaselineSeries, { baseValue: { type: "price", price: val }, topFillColor1: "transparent", topFillColor2: "transparent", bottomFillColor1: "transparent", bottomFillColor2: "transparent", topLineColor: "transparent", bottomLineColor: "transparent", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...col }, p); z.setData(pts(u.ursi)); };
      zb(q.ob, { topFillColor1: hexA(q.cob, 0.35), topFillColor2: hexA(q.cob, 0.12) });
      zb(q.os, { bottomFillColor1: hexA(q.cos, 0.12), bottomFillColor2: hexA(q.cos, 0.35) });
    }
    const s2 = chart.addSeries(LW.LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: "Ultimate RSI" }, p);
    s2.priceScale().applyOptions({ mode: 0 });
    s2.setData(time.map((t, i) => (u.ursi[i] == null ? { time: t } : { time: t, value: u.ursi[i], color: u.ursi[i] > q.ob ? q.cob : u.ursi[i] < q.os ? q.cos : base })));
    if (q.sig) line(pts(u.signal), q.cs, 1.5, p, { title: "Señal" });
    nivel(s2, q.ob, hexA(q.cob, 0.8)); nivel(s2, 50, "rgba(138,151,173,.35)"); nivel(s2, q.os, hexA(q.cos, 0.8));
    LG.push({ lab: "U-RSI", a: u.ursi, col: q.auto ? q.cob : q.c, d: 1 });
  }
  if (on("sqz")) {
    const q = P("sqz"), p = panel(), z = I.squeeze(h, l, c, q.bb, q.bbm, q.kc, q.kcm);
    const hs = chart.addSeries(LW.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, title: "Squeeze" }, p); hs.priceScale().applyOptions({ mode: 0 });
    hs.setData(time.map((t, i) => (z.val[i] == null ? { time: t } : { time: t, value: z.val[i], color: z.val[i] >= 0 ? (i && z.val[i] > z.val[i - 1] ? "#2ee59d" : "#1d8f62") : (i && z.val[i] < z.val[i - 1] ? "#ff6b81" : "#a3394b") })));
    const pt = chart.addSeries(LW.LineSeries, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, p);
    pt.setData(time.map((t, i) => (z.on[i] == null ? { time: t } : { time: t, value: 0, color: z.on[i] === 1 ? "#ff6b81" : z.on[i] === 0 ? "#2ee59d" : "#8a97ad" })));
    LG.push({ lab: "Squeeze", a: z.val, col: "#2ee59d", d: 2 });
  }
  if (on("rsi")) { const q = P("rsi"), p = panel(), a = I.rsi(c, q.p), s = line(pts(a), q.c, 1.5, p, { title: `RSI ${q.p}`, lastValueVisible: true }); nivel(s, q.ob); nivel(s, q.os); if (q.mid) nivel(s, 50, "rgba(138,151,173,.25)"); LG.push({ lab: "RSI", a, col: q.c, d: 1 }); }
  if (on("stoch")) { const q = P("stoch"), p = panel(), s = I.stoch(h, l, c, q.k, q.ks, q.d); const a = line(pts(s.k), q.ck, 1.5, p, { title: "%K", lastValueVisible: true }); line(pts(s.d), q.cd, 1.5, p, { title: "%D" }); nivel(a, q.ob); nivel(a, q.os); }
  if (on("cci")) { const q = P("cci"), p = panel(), s = line(pts(I.cci(h, l, c, q.p)), q.c, 1.5, p, { title: `CCI ${q.p}`, lastValueVisible: true }); nivel(s, q.lv); nivel(s, -q.lv); }
  if (on("willr")) { const q = P("willr"), p = panel(), s = line(pts(I.willr(h, l, c, q.p)), q.c, 1.5, p, { title: "%R", lastValueVisible: true }); nivel(s, -20); nivel(s, -80); }
  if (on("roc")) { const q = P("roc"), p = panel(), s = line(pts(I.roc(c, q.p)), q.c, 1.5, p, { title: `ROC ${q.p}`, lastValueVisible: true }); nivel(s, 0); }
  if (on("adx")) { const q = P("adx"), p = panel(), a = I.adx(h, l, c, q.p); const s = line(pts(a.adx), q.c, 2, p, { title: "ADX", lastValueVisible: true }); if (q.di) { line(pts(a.pdi), COL.up, 1, p, { title: "+DI" }); line(pts(a.mdi), COL.dn, 1, p, { title: "−DI" }); } nivel(s, q.lv); }
  if (on("atr")) { const q = P("atr"); line(pts(I.atr(h, l, c, q.p)), q.c, 1.5, panel(), { title: `ATR ${q.p}`, lastValueVisible: true }); }
  if (on("obv")) line(pts(I.obv(c, v)), P("obv").c, 1.5, panel(), { title: "OBV", lastValueVisible: true, priceFormat: { type: "volume" } });
  if (on("mfi")) { const q = P("mfi"), p = panel(), s = line(pts(I.mfi(h, l, c, v, q.p)), q.c, 1.5, p, { title: `MFI ${q.p}`, lastValueVisible: true }); nivel(s, q.ob); nivel(s, q.os); }
  if (on("srsi")) { const q = P("srsi"), p = panel(), s = I.stochRsi(c, q.rp, q.sp, q.k, q.d); const a = line(pts(s.k), q.ck, 1.5, p, { title: "%K", lastValueVisible: true }); line(pts(s.d), q.cd, 1.5, p, { title: "%D" }); nivel(a, q.ob); nivel(a, q.os); LG.push({ lab: "RSI est.", a: s.k, col: q.ck, d: 1 }); }
  if (on("aroon")) { const q = P("aroon"), p = panel(), a = I.aroon(h, l, q.p); const s = line(pts(a.up), q.cu, 1.5, p, { title: "Arriba", lastValueVisible: true }); line(pts(a.dn), q.cd, 1.5, p, { title: "Abajo", lastValueVisible: true }); nivel(s, 70); nivel(s, 30); }
  if (on("cmf")) {
    const q = P("cmf"), p = panel(), a = I.cmf(h, l, c, v, q.p);
    const hs = chart.addSeries(LW.HistogramSeries, { priceLineVisible: false, lastValueVisible: true, title: `CMF ${q.p}`, priceFormat: { type: "price", precision: 2, minMove: 0.01 } }, p);
    hs.setData(time.map((t, i) => (a[i] == null ? { time: t } : { time: t, value: a[i], color: hexA(a[i] >= 0 ? q.cu : q.cd, 0.8) })));
    LG.push({ lab: "CMF", a, col: q.cu, d: 2 });
  }
  if (on("rs") && !d.iv) {
    const q = P("rs");
    try {
      const ref = st.t === "SPY" ? null : agrupar(await velas("SPY"), st.tf);
      if (ref) {
        const mp = new Map(ref.t.map((t, i) => [t, ref.c[i]])), sp = time.map((t) => mp.get(t) ?? null);
        for (let i = 1; i < sp.length; i++) if (sp[i] == null) sp[i] = sp[i - 1];
        const br = (RANGOS.find(([k2]) => k2 === st.rango) || RANGOS[2])[1], i0 = br ? Math.max(0, n - Math.max(20, Math.round(br / TF[st.tf]))) : 0; // base 100 al comienzo de lo que se ve
        const fr = I.fuerzaRelativa(c.map((x, i) => (i < i0 ? null : x)), sp), p = panel();
        const s = line(pts(fr), q.c, 2, p, { title: "vs. S&P 500", lastValueVisible: true }); nivel(s, 100);
        line(pts(I.sma(fr, q.ma)), q.cm, 1, p, { lineStyle: 2 });
        const ult = fr[n - 1];
        LG.push({ lab: ult == null ? "Fuerza relativa" : `vs. S&P 500 ${ult >= 100 ? "le gana" : "le pierde"} ${nf(Math.abs(ult - 100), 1)}%`, a: [], solo: true, col: ult >= 100 ? COL.up : COL.dn });
      }
    } catch (e) { /* sin datos del S&P 500 */ }
  }
  const panes = chart.panes();
  $("gchartBox").style.height = panes.length > 2 ? `calc(clamp(380px, 64vh, 680px) + ${(panes.length - 2) * 120}px)` : "";
  if (panes.length > 1) { panes[0].setStretchFactor(panes.length > 3 ? 2.2 : 3); for (let i = 1; i < panes.length; i++) panes[i].setStretchFactor(1); }

  // rango visible
  const [, bars] = RANGOS.find(([k]) => k === st.rango) || RANGOS[2];
  const vis = d.iv ? Math.min(n, 160) : bars ? Math.max(20, Math.round(bars / TF[st.tf])) : n;
  const desde = Math.max(0, n - vis);

  // promedio de compra y operaciones
  const ops = operaciones(st.t), marks = [];
  if (st.prom && !(st.cmp && st.cmp !== st.t && !d.iv) && (ops.promMio || ops.promCoco)) {
    // que la escala incluya siempre los promedios, aunque estén lejos del precio actual
    const ext = [ops.promMio, ops.promCoco].filter((x) => x);
    velasS.applyOptions({ autoscaleInfoProvider: (orig) => { const r = orig(); if (!r || !r.priceRange) return r; return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...ext) * 0.98, maxValue: Math.max(r.priceRange.maxValue, ...ext) * 1.02 } }; } });
  }
  if (st.prom) {
    if (ops.promMio) velasS.createPriceLine({ price: ops.promMio, color: "#4c8dff", lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: "Tu promedio" });
    if (ops.promCoco) velasS.createPriceLine({ price: ops.promCoco, color: "#f5b942", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Prom. Nasper" });
  }
  const enBarra = (f) => { if (d.iv) return null; let k = time.findIndex((t) => t >= f); if (k < 0) return null; if (time[k] > f && k > 0 && st.tf !== "D") k--; return time[k]; };
  if (st.ops) {
    ops.mias.forEach((m) => { const t1 = enBarra(m.f); if (t1) marks.push({ time: t1, position: "belowBar", color: "#4c8dff", shape: "arrowUp", text: "C" }); if (m.pv != null) { const t2 = enBarra(m.fv); if (t2) marks.push({ time: t2, position: "aboveBar", color: "#ff6b81", shape: "arrowDown", text: "V" }); } });
    ops.coco.forEach((m) => { const t1 = enBarra(m.f); if (t1) marks.push({ time: t1, position: "belowBar", color: "#f5b942", shape: "arrowUp", text: "Nasper" }); if (m.pv != null) { const t2 = enBarra(m.fv); if (t2) marks.push({ time: t2, position: "aboveBar", color: "#f5b942", shape: "arrowDown", text: "Coco V" }); } });
  }

  // Auto Fibonacci (sobre el período elegido)
  const fibInfo = $("gFib");
  fibInfo.hidden = !st.fib;
  let autoFibCapa = null;
  if (st.fib) {
    const f = I.autoFib(h, l, vis);
    if (f) {
      // se dibuja en la capa, con cada nivel y su precio escritos (b = último extremo = 0 %)
      autoFibCapa = f.alcista ? { a: { t: time[f.li], p: f.L }, b: { t: time[f.hi], p: f.H }, x: true, e: true } : { a: { t: time[f.hi], p: f.H }, b: { t: time[f.li], p: f.L }, x: true, e: true };
      const cur = c[n - 1], niv = f.niveles.filter((x) => x.r <= 1).sort((a, b) => a.p - b.p);
      const abajo = niv.filter((x) => x.p <= cur).pop(), arriba = niv.find((x) => x.p > cur);
      fibInfo.innerHTML = `<b>Auto Fibonacci</b> · ${f.alcista ? "tramo alcista" : "tramo bajista"} del ${fd(time[f.alcista ? f.li : f.hi])} (${M(f.alcista ? f.L : f.H)}) al ${fd(time[f.alcista ? f.hi : f.li])} (${M(f.alcista ? f.H : f.L)}). ` +
        (abajo && arriba ? `Hoy está entre el <b>${nf(abajo.r * 100, 1)}%</b> (${M(abajo.p)}) y el <b>${nf(arriba.r * 100, 1)}%</b> (${M(arriba.p)}).` : "");
    } else fibInfo.textContent = "No hay un tramo claro para trazar Fibonacci en este período.";
  }

  // Auto Elliott
  const ellInfo = $("gEll");
  ellInfo.hidden = !st.ell;
  if (st.ell) {
    const a = I.atr(h, l, c).slice(desde).filter((x) => x != null), atrPct = a.length ? a.reduce((s, x) => s + x, 0) / a.length / c[n - 1] : 0.02;
    // prueba varios tamaños de giro y se queda con el conteo que termina más cerca de hoy
    let umbral = Math.min(0.25, Math.max(0.04, atrPct * 2.8)), piv = [], e = null, mejor = -1;
    for (const k of [4, 3, 2.2, 1.6]) {
      const u = Math.min(0.3, Math.max(0.03, atrPct * k));
      const pv = I.zigzag(h.slice(desde), l.slice(desde), u).map((p) => ({ ...p, i: p.i + desde }));
      const ee = I.autoElliott(pv);
      const fin = ee ? (ee.corr.length ? ee.corr[ee.corr.length - 1].i : ee.ondas[5].i) : -1;
      if (fin > mejor + (n - desde) * 0.05) { mejor = fin; e = ee; umbral = u; piv = pv; }
      if (!piv.length) { piv = pv; umbral = u; }
    }
    const zz = chart.addSeries(LW.LineSeries, { color: "rgba(138,151,173,.55)", lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
    zz.setData(piv.map((p) => ({ time: time[p.i], value: p.p })));
    if (e) {
      const ondas = e.ondas.concat(e.corr);
      const ws = chart.addSeries(LW.LineSeries, { color: "#22d3ee", lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
      ws.setData(ondas.map((p) => ({ time: time[p.i], value: p.p })));
      ondas.forEach((p) => marks.push({ time: time[p.i], position: p.t === "H" ? "aboveBar" : "belowBar", color: /[ABC]/.test(p.lab) ? "#f472b6" : "#22d3ee", shape: "circle", text: p.lab === "0" ? "" : p.lab, size: 0.6 }));
      ellInfo.innerHTML = `<b>Auto Elliott</b> · impulso ${e.up ? "alcista" : "bajista"} de 5 ondas del ${fd(time[e.ondas[0].i])} al ${fd(time[e.ondas[5].i])}` + (e.corr.length ? `, y corrección ${e.corr.map((x) => x.lab).join("-")} en curso.` : ". Después de un impulso completo suele venir una corrección A-B-C.") + ` <span class="sub">Pivotes de ${nf(umbral * 100, 0)}% o más.</span>`;
    } else ellInfo.innerHTML = `<b>Auto Elliott</b> · en este período no aparece un conteo de 5 ondas que cumpla las reglas. Se muestra el zigzag de los giros de ${nf(umbral * 100, 0)}% o más; probá con un período más largo o la vista semanal.`;
  }
  // soportes y resistencias automáticos
  const srBox = $("gSRi"); srBox.hidden = !st.sr;
  if (st.sr) {
    const a = I.atr(h, l, c).slice(desde).filter((x) => x != null), ap = a.length ? a.reduce((s2, x) => s2 + x, 0) / a.length / c[n - 1] : 0.02;
    const z = I.soportesResistencias(h, l, c, desde, Math.min(0.2, Math.max(0.03, ap * 2.2)));
    const dec = c[n - 1] < 1 ? 6 : 2;
    z.sop.forEach((x, i) => velasS.createPriceLine({ price: x.p, color: "rgba(46,229,157,.9)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: `S${i + 1}` }));
    z.res.forEach((x, i) => velasS.createPriceLine({ price: x.p, color: "rgba(255,107,129,.9)", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: `R${i + 1}` }));
    srBox.innerHTML = `<b>Soportes y resistencias</b> · zonas donde el precio rebotó varias veces en el período. ` +
      (z.sop.length ? `Soportes: ${z.sop.map((x, i) => `<b class="pos">S${i + 1}</b> ${M(x.p, dec)} (${x.n} ${x.n === 1 ? "toque" : "toques"})`).join(" · ")}. ` : "Sin soportes claros debajo. ") +
      (z.res.length ? `Resistencias: ${z.res.map((x, i) => `<b class="neg">R${i + 1}</b> ${M(x.p, dec)} (${x.n} ${x.n === 1 ? "toque" : "toques"})`).join(" · ")}.` : "Sin resistencias claras arriba (zona de máximos).");
  }
  // dibujos del usuario
  const idxDe = (tt) => { const k = time.findIndex((x) => x >= tt); return k < 0 ? n - 1 : k; };
  const dibs = getDib();
  if (st.selDib != null && !(dibs[st.selDib] && /^[hrv]$/.test(dibs[st.selDib].k))) st.selDib = null;
  dibs.forEach((dw, j) => {
    if (dw.k === "f") return; // Fibonacci lo dibuja la capa (capa.js)
    const cd = dw.c || "#4c8dff", ww = st.selDib === j ? 4 : 2; // el elegido se ve más grueso
    if (dw.k === "h") velasS.createPriceLine({ price: dw.p, color: cd, lineWidth: ww, lineStyle: 0, axisLabelVisible: true, title: "" });
    if (dw.k === "r") { const all = time.concat(futuro(time[n - 1], 8, st.tf)); const sr2 = chart.addSeries(LW.LineSeries, { color: cd, lineWidth: ww, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false }, 0); sr2.setData([{ time: all[idxDe(dw.t)], value: dw.p }, { time: all[all.length - 1], value: dw.p }]); return; }
    if (dw.k === "v") { const sv = chart.addSeries(LW.HistogramSeries, { color: cd + "aa", priceScaleId: "vline", priceLineVisible: false, lastValueVisible: false, base: 0 }, 0); sv.priceScale().applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false }); sv.setData([{ time: time[idxDe(dw.t)], value: 1 }]); return; }
    if (dw.k === "t" && false) {
      let ia = idxDe(dw.a.t), ib = idxDe(dw.b.t), pa = dw.a.p, pb = dw.b.p;
      if (ib < ia) { [ia, ib] = [ib, ia]; [pa, pb] = [pb, pa]; }
      if (ib === ia) return;
      const all = time.concat(futuro(time[n - 1], 8, st.tf)), end = all.length - 1, m = (pb - pa) / (ib - ia);
      const sl = chart.addSeries(LW.LineSeries, { color: cd, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
      sl.setData([{ time: all[ia], value: pa }, { time: all[end], value: pa + m * (end - ia) }]);
    }
  });
  $("gDX").hidden = !dibs.length; $("gDU").hidden = !dibs.length;
  dibUI();
  // el dibujo (línea horizontal, rayo o vertical) más cercano a un toque, para elegirlo o borrarlo
  const cercano = (p, tt, soloHRV) => {
    const a = getDib(), y0 = p.point.y, i0 = time.indexOf(tt); let mejor = -1, md = tactil() ? 22 : 12;
    a.forEach((dw, j) => {
      if (soloHRV && !/^[hrv]$/.test(dw.k)) return;
      let yy = null;
      if (dw.k === "h" || (dw.k === "r" && tt >= dw.t)) yy = velasS.priceToCoordinate(dw.p);
      if (dw.k === "v") { const dx = Math.abs(idxDe(dw.t) - i0) * (chart.timeScale().options().barSpacing || 6); if (dx < md) { md = dx; mejor = j; } return; }
      if (dw.k === "t" || dw.k === "f") { let ia = idxDe(dw.a.t), ib = idxDe(dw.b.t), pa = dw.a.p, pb = dw.b.p; if (ib < ia) { [ia, ib] = [ib, ia]; [pa, pb] = [pb, pa]; }
        if (dw.k === "t" && ib > ia) yy = velasS.priceToCoordinate(pa + ((pb - pa) / (ib - ia)) * (i0 - ia));
        if (dw.k === "f") [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].concat(dw.e ? [1.272, 1.618] : []).forEach((r) => { const y = velasS.priceToCoordinate(r <= 1 ? dw.b.p - (dw.b.p - dw.a.p) * r : dw.b.p + (dw.b.p - dw.a.p) * (r - 1)); if (y != null && Math.abs(y - y0) < md) { md = Math.abs(y - y0); mejor = j; } }); }
      if (yy != null && Math.abs(yy - y0) < md) { md = Math.abs(yy - y0); mejor = j; }
    });
    return mejor;
  };
  barraSel(st.selDib != null ? st.selPt : null);
  chart.subscribeClick((p) => {
    if (REP.elegir && p && p.time != null) { const k3 = time.indexOf(fmtTime(p.time)); if (k3 >= 0) { REP.i = k3; REP.elegir = false; $("gDrawMsg").textContent = "Listo: avanzá vela por vela con ▶ o tocá Reproducir."; dibujar(); } return; }
    if (!st.dib && p && p.point && p.time != null) { // sin herramienta: tocar un dibujo lo elige (tachito o tecla Suprimir para borrarlo)
      const j = cercano(p, fmtTime(p.time), true);
      if (j >= 0 || st.selDib != null) { st.selDib = j >= 0 ? j : null; st.selPt = j >= 0 ? { x: p.point.x, y: p.point.y } : null; dibujar(); }
      return;
    }
    if (!st.dib || st.dib === "t" || st.dib === "f" || !p || !p.point || p.time == null) return;
    let price = velasS.coordinateToPrice(p.point.y); if (price == null) return;
    const tt = fmtTime(p.time);
    if (st.iman) { const i = time.indexOf(tt); if (i >= 0) { const cands = st.tipoG === "linea" || st.tipoG === "area" ? [d.c[i]] : [d.o[i], d.h[i], d.l[i], d.c[i]]; price = cands.reduce((b2, x) => (Math.abs(x - price) < Math.abs(b2 - price) ? x : b2), cands[0]); } }
    if (st.dib === "e") { // borrador: el dibujo más cercano al toque
      const a = getDib(), mejor = cercano(p, tt, false);
      if (mejor < 0) { $("gDrawMsg").textContent = "No hay ningún dibujo ahí. Tocá justo sobre la línea que querés borrar."; return; }
      a.splice(mejor, 1); setDib(a); $("gDrawMsg").textContent = "Dibujo borrado. Tocá otro o apagá el borrador."; dibujar(); return;
    }
    if (st.dib === "r" || st.dib === "v") { const a = getDib(); a.push(st.dib === "r" ? { k: "r", t: tt, p: price, c: st.colDib } : { k: "v", t: tt, c: st.colDib }); setDib(a); st.dib = null; $("gDrawMsg").textContent = "Dibujo agregado."; dibujar(); return; }
    if (st.dib === "h") { const a = getDib(); a.push({ k: "h", p: price, c: st.colDib }); setDib(a); st.dib = null; $("gDrawMsg").textContent = "Línea agregada. Queda guardada para este activo."; dibujar(); }
    else if (!st.dibA) { st.dibA = { t: tt, p: price }; $("gDrawMsg").textContent = st.dib === "f" ? "Ahora tocá el otro extremo (máximo o mínimo)." : "Ahora tocá el segundo punto de la línea."; }
    else { const a = getDib(); a.push({ k: st.dib === "f" ? "f" : "t", a: st.dibA, b: { t: tt, p: price }, c: st.colDib }); setDib(a); const fue = st.dib; st.dib = null; st.dibA = null; $("gDrawMsg").textContent = fue === "f" ? "Fibonacci agregado." : "Línea de tendencia agregada."; dibujar(); }
  });

  marks.push(...marcasProb(d, desde));
  if (on("div")) {
    const q = P("div"), dv = I.divergencias(h, l, c, q.p, q.len, q.max).filter((x) => x.i >= Math.max(0, n - vis - 5));
    dv.forEach((x) => {
      marks.push({ time: time[x.i], position: x.tipo === "alcista" ? "belowBar" : "aboveBar", color: x.tipo === "alcista" ? q.cu : q.cd, shape: x.tipo === "alcista" ? "arrowUp" : "arrowDown", text: "Div" });
      const sl = chart.addSeries(LW.LineSeries, { color: hexA(x.tipo === "alcista" ? q.cu : q.cd, 0.9), lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
      sl.setData([{ time: time[x.i0], value: x.p0 }, { time: time[x.i], value: x.p }]);
    });
    const u = dv[dv.length - 1];
    LG.push({ lab: u ? `Última divergencia ${u.tipo} el ${fd(time[u.i])}` : "Sin divergencias en el período", a: [], solo: true, col: u ? (u.tipo === "alcista" ? q.cu : q.cd) : "#8a97ad" });
  }
  if (marks.length) LW.createSeriesMarkers(velasS, marks.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)));

  if (bars) chart.timeScale().setVisibleLogicalRange({ from: desde, to: n + 6 }); else chart.timeScale().fitContent();

  // indicadores activos, con × para quitarlos (como en TradingView)
  const chipsI = MAS.map((m) => ({ k: "ma:" + m.id, l: `${m.k.toUpperCase()} ${m.n}`, col: m.c })).concat([...st.ind].map((k) => { const x = IND.find((y) => y.k === k); return x ? { k, l: x.l } : null; }).filter(Boolean))
    .concat(st.fib ? [{ k: "@fib", l: "Auto Fibonacci" }] : [], st.ell ? [{ k: "@ell", l: "Auto Elliott" }] : [], st.sr ? [{ k: "@sr", l: "Soportes y resistencias" }] : [], st.vol ? [{ k: "@vol", l: "Volumen" }] : []);
  const pleg = LS.get("graf.plegar") === "1";
  $("gIndC").classList.toggle("plegado", pleg);
  $("gIndC").innerHTML = (chipsI.length ? `<button type="button" class="ichip-pl" aria-expanded="${!pleg}" title="${pleg ? "Mostrar" : "Esconder"} la lista de indicadores" aria-label="${pleg ? "Mostrar" : "Esconder"} la lista de indicadores">${pleg ? `▾ ${chipsI.length} indicadores` : "▴"}</button>` : "") + chipsI.map((c) => { const oc = OCULTOS.has(c.k); return `<span class="ichip${oc ? " off" : ""}"><button type="button" class="ichip-n" data-icg="${esc(c.k)}" title="${CFG[c.k] || c.k.startsWith("ma:") ? "Configurar" : "Indicadores"}">${c.col ? `<i class="ichip-dot" style="background:${esc(c.col)}"></i>` : ""}${esc(c.l)}</button>${c.k[0] !== "@" ? `<button type="button" class="ichip-o" data-io="${esc(c.k)}" aria-label="${oc ? "Mostrar" : "Ocultar"} ${esc(c.l)}" title="${oc ? "Mostrar" : "Ocultar"}">${oc ? "◌" : "👁"}</button>` : ""}${CFG[c.k] || c.k.startsWith("ma:") ? `<button type="button" class="ichip-g" data-icg="${esc(c.k)}" aria-label="Configurar ${esc(c.l)}" title="Configurar">⚙</button>` : ""}<button type="button" class="ichip-x" data-iq="${esc(c.k)}" aria-label="Quitar ${esc(c.l)}" title="Quitar">×</button></span>`; }).join("");
  { const pl = $("gIndC").querySelector(".ichip-pl"); if (pl) pl.onclick = (e) => { e.stopPropagation(); const p2 = LS.get("graf.plegar") !== "1"; LS.set("graf.plegar", p2 ? "1" : "0"); $("gIndC").classList.toggle("plegado", p2); pl.setAttribute("aria-expanded", String(!p2)); pl.textContent = p2 ? `▾ ${chipsI.length} indicadores` : "▴"; pl.title = pl.ariaLabel = `${p2 ? "Mostrar" : "Esconder"} la lista de indicadores`; }; }
  $("gIndC").querySelectorAll("[data-io]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.io; if (OCULTOS.has(k)) OCULTOS.delete(k); else OCULTOS.add(k); LS.set("graf.ocultos", JSON.stringify([...OCULTOS])); dibujar(); }));
  $("gIndC").querySelectorAll("[data-iq]").forEach((b) => (b.onclick = (e) => {
    e.stopPropagation(); const k = b.dataset.iq;
    if (k[0] === "@") { const m = { "@fib": "fib", "@ell": "ell", "@sr": "sr", "@vol": "vol" }[k]; st[m] = false; const btn = { fib: "gFibB", ell: "gEllB", sr: "gSR", vol: "gVol" }[m]; $(btn).setAttribute("aria-pressed", "false"); }
    else if (k.startsWith("ma:")) MAS = MAS.filter((m) => "ma:" + m.id !== k);
    else st.ind.delete(k);
    save(); $("gIndN").textContent = nInd(); dibujar();
  }));
  $("gIndC").querySelectorAll("[data-icg]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.icg; if (CFG[k] || k.startsWith("ma:")) configurar(k); else $("gIndBtn").click(); }));

  // leyenda con los valores de la vela bajo la cruz
  const leg = $("gLeg");
  const show = (i) => {
    if (i == null || i < 0 || i >= time.length) i = time.length - 1;
    const ch = i > 0 ? d.c[i] / d.c[i - 1] - 1 : null;
    const dd = d.c[n - 1] < 1 ? 6 : 2, i0 = Math.max(0, n - vis);
    leg.innerHTML = `<b>${esc(st.t)}</b> <span class="lg-d">${fdt(time[i])}</span> A <b>${nf(d.o[i], dd)}</b> M <b>${nf(d.h[i], dd)}</b> m <b>${nf(d.l[i], dd)}</b> C <b class="${ch >= 0 ? "pos" : "neg"}">${nf(d.c[i], dd)}</b> <span class="${ch >= 0 ? "pos" : "neg"}">${pc(ch)}</span>` +
      (st.prom && (ops.promMio || ops.promCoco) ? `<span class="lg-i">${ops.promMio ? `<span style="color:#4c8dff">Tu promedio ${nf(ops.promMio, dd)} (${pc(d.c[i] / ops.promMio - 1)})</span>` : ""}${ops.promCoco ? `<span style="color:#f5b942">Prom. Nasper ${nf(ops.promCoco, dd)} (${pc(d.c[i] / ops.promCoco - 1)})</span>` : ""}</span>` : "") +
      (LG.length ? `<span class="lg-i">${LG.map((x) => { if (x.solo) return `<span style="color:${x.col}">${esc(x.lab)}</span>`; const v = x.a[i]; if (v == null) return ""; if (x.cmp) { const b = x.a.slice(i0).find((y) => y != null); return `<span style="color:${x.col}">${esc(x.lab)} ${b ? pc(v / b - 1) : nf(v)}</span>`; } return `<span style="color:${x.col}">${esc(x.lab)} ${nf(v, x.d != null ? x.d : dd)}</span>`; }).join(" ")}</span>` : "");
  };
  show(n - 1);
  let mirando = false;
  chart.subscribeCrosshairMove((p) => { if (!p || !p.time) { mirando = false; return show(time.length - 1); } mirando = true; show(time.indexOf(fmtTime(p.time))); });
  if (!REP.on) vivo(raw, d, velasS, () => { if (!mirando) show(time.length - 1); }, volS);
  // capa interactiva: líneas de tendencia editables y perfil de volumen
  const ddCapa = d.c[n - 1] < 1 ? 6 : 2;
  capa = montarCapa({
    box: $("tvChart"), chart, serie: velasS, d, n, all: time.concat(futuro(time[n - 1], 400, st.tf)),
    getDib, setDib, iman: () => st.iman, tipoG: st.tipoG, colores: COLORES_DIB, color: () => st.colDib,
    dibujando: () => st.dib === "t" || st.dib === "f", modo: () => (st.dib === "t" || st.dib === "f" ? st.dib : null), autoFib: autoFibCapa,
    terminar: (m) => { if (st.dib === "t" || st.dib === "f") { st.dib = null; st.dibA = null; } dibUI(); $("gDrawMsg").textContent = m; },
    mensaje: (m) => { $("gDrawMsg").textContent = m; },
    alCambiar: (a) => { $("gDX").hidden = $("gDU").hidden = !a.length; },
    vp: { on: on("vp"), ...P("vp") }, fmt: (p) => nf(p, ddCapa), zonas: () => ZONAS,
  });
  analisis(d, raw);
  calculadora(d, velasS);
  DATOS_G = { d, ma: MAS.map((m) => ({ lab: `${m.k.toUpperCase()} ${m.n}`, a: I.media(c, m.n, m.k) })) };
  renderProbador($("gProb"), d, desde, () => dibujar(), d.iv ? "velas de " + d.iv : `${st.rango === "Todo" ? "todo el historial" : st.rango.replace("M", " meses").replace("A", st.rango === "1A" ? " año" : " años")}, velas ${{ D: "diarias", S: "semanales", M: "mensuales" }[st.tf] || ""}`);
}

// ---------- modo repetición (bar replay): ver el gráfico como estaba en una fecha y avanzar vela por vela ----------
const REP = { on: false, i: null, max: 0, play: null, vel: 1, elegir: false };
function repUI(d) {
  const b = $("gRepBar"); if (!b) return;
  b.hidden = !REP.on;
  $("gRepB").setAttribute("aria-pressed", String(REP.on));
  if (!REP.on) return;
  const k = d.t.length - 1, falta = REP.max - 1 - k;
  $("gRepI").textContent = `${fdt(d.t[k])} · ${falta ? `faltan ${falta} velas` : "llegaste a hoy"}`;
  $("gRepPlay").textContent = REP.play ? "⏸ Pausa" : "▶ Reproducir";
  $("gRepPlay").setAttribute("aria-pressed", String(!!REP.play));
}
function repPaso(k) {
  REP.i = Math.max(30, Math.min(REP.max - 1, (REP.i ?? REP.max - 1) + k));
  if (REP.i >= REP.max - 1 && REP.play) { clearInterval(REP.play); REP.play = null; }
  dibujar();
}
function repInit() {
  $("gRepB").onclick = () => {
    REP.on = !REP.on; if (REP.play) { clearInterval(REP.play); REP.play = null; }
    if (REP.on) { REP.i = null; REP.elegir = true; $("gDrawMsg").textContent = "Modo repetición: tocá en el gráfico la vela desde donde querés arrancar (o usá los botones)."; }
    else { REP.elegir = false; $("gDrawMsg").textContent = ""; }
    dibujar();
  };
  $("gRepAtr").onclick = () => repPaso(-1);
  $("gRepAde").onclick = () => repPaso(1);
  $("gRepElegir").onclick = () => { REP.elegir = true; REP.i = null; $("gDrawMsg").textContent = "Tocá en el gráfico la vela desde donde querés arrancar."; dibujar(); };
  $("gRepVel").onchange = (e) => { REP.vel = +e.target.value || 1; if (REP.play) { clearInterval(REP.play); REP.play = setInterval(() => repPaso(1), 900 / REP.vel); } };
  $("gRepPlay").onclick = () => { if (REP.play) { clearInterval(REP.play); REP.play = null; dibujar(); return; } REP.elegir = false; REP.play = setInterval(() => repPaso(1), 900 / REP.vel); dibujar(); };
  $("gRepX").onclick = () => $("gRepB").click();
}

// ---------- descargar los datos del gráfico (CSV que abre Excel en castellano) ----------
let DATOS_G = null;
function descargarCSV() {
  if (!DATOS_G) return;
  const { d, ma } = DATOS_G, num = (x, k = 4) => (x == null ? "" : String(+x.toFixed(k)).replace(".", ","));
  const cab = ["fecha", "apertura", "máximo", "mínimo", "cierre", "volumen"].concat(ma.map((m) => m.lab));
  const filas = d.t.map((t, i) => [typeof t === "number" ? new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) : t, num(d.o[i]), num(d.h[i]), num(d.l[i]), num(d.c[i]), d.v[i] ?? ""].concat(ma.map((m) => num(m.a[i]))).join(";"));
  const blob = new Blob(["\ufeff" + cab.join(";") + "\n" + filas.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${st.t}-${{ D: "diario", S: "semanal", M: "mensual" }[st.tf] || st.tf}.csv`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  $("gDrawMsg").textContent = `Descargué ${d.t.length} velas de ${st.t} con tus medias móviles.`;
}

// ---------- calculadora de posición: cuánto comprar según el riesgo que aceptás ----------
// Método de "riesgo fijo por operación": arriesgás un % del capital; la distancia entre la entrada y el stop dice
// cuántas acciones entran. Solo compras (largo). Es una ayuda para dimensionar, no una recomendación.
let CALC = { cap: null, riesgo: 1, ver: false }; try { CALC = Object.assign(CALC, JSON.parse(LS.get("graf.calc") || "{}")); } catch (e) { /* por defecto */ }
let calcT = null, calcLineas = [];
function calculadora(d, serie) {
  const box = $("gCalc"); if (!box) return;
  const n = d.c.length, ult = d.c[n - 1], dec = ult < 1 ? 6 : ult < 10 ? 3 : 2;
  const atrA = I.atr(d.h, d.l, d.c), atr = atrA[n - 1] || ult * 0.02;
  const min20 = Math.min(...d.l.slice(-20));
  if (calcT !== st.t + "|" + st.tf) { // activo nuevo: valores sugeridos
    calcT = st.t + "|" + st.tf;
    CALC.e = +ult.toFixed(dec); CALC.s = +(ult - 2 * atr).toFixed(dec); CALC.o = null;
  }
  if (CALC.cap == null) { try { const pr = window.__datos && window.__datos().pr; if (pr && pr.valorHoy > 0) CALC.cap = Math.round(pr.valorHoy); } catch (e) { /* sin cartera */ } }
  const ratio = window.__ratioCedear ? window.__ratioCedear(st.t) : null, cripto = tipo(st.t) === "cripto";
  const num = (v) => (v == null || v === "" ? "" : String(v));
  box.innerHTML = `<div class="card-h"><h2>¿Cuánto comprar?</h2><span class="sub">calculadora de posición · ${esc(st.t)}</span></div>
    <p class="sub">Elegí cuánto de tu capital aceptás perder si la operación sale mal y dónde pondrías el stop: te dice cuántas comprar.</p>
    <div class="calc-f">
      <label>Capital (US$)<input type="number" inputmode="decimal" min="0" step="any" id="cCap" value="${num(CALC.cap)}" placeholder="Ej.: 10000"></label>
      <label>Riesgo por operación (%)<input type="number" inputmode="decimal" min="0.1" max="10" step="0.1" id="cRie" value="${num(CALC.riesgo)}"></label>
      <label>Precio de entrada (US$)<input type="number" inputmode="decimal" min="0" step="any" id="cEnt" value="${num(CALC.e)}"></label>
      <label>Stop (US$)<input type="number" inputmode="decimal" min="0" step="any" id="cStp" value="${num(CALC.s)}"><span class="calc-sug">Sugeridos: <button type="button" class="chip" data-cs="atr">2 ATR · ${nf(ult - 2 * atr, dec)}</button><button type="button" class="chip" data-cs="min">mínimo 20 velas · ${nf(min20, dec)}</button></span></label>
      <label>Objetivo (US$, opcional)<input type="number" inputmode="decimal" min="0" step="any" id="cObj" value="${num(CALC.o)}" placeholder="2 veces el riesgo"></label>
    </div>
    <div id="cOut" aria-live="polite"></div>
    <label class="chk calc-ver"><input type="checkbox" id="cVer" ${CALC.ver ? "checked" : ""}> Ver entrada, stop y objetivo en el gráfico</label>
    <p class="note">Es una ayuda para dimensionar la compra, no una recomendación. El stop no se ejecuta solo: tenés que cargarlo en tu broker. Con huecos de precio (por ejemplo al abrir el mercado) la pérdida puede ser mayor.</p>`;
  const leer = () => { const v = (id) => { const x = parseFloat(String($(id).value).replace(",", ".")); return isFinite(x) ? x : null; }; CALC.cap = v("cCap"); CALC.riesgo = v("cRie"); CALC.e = v("cEnt"); CALC.s = v("cStp"); CALC.o = v("cObj"); LS.set("graf.calc", JSON.stringify({ cap: CALC.cap, riesgo: CALC.riesgo, ver: CALC.ver })); };
  const lineas = () => {
    calcLineas.forEach((l) => { try { serie.removePriceLine(l); } catch (e) { /* gráfico nuevo */ } }); calcLineas = [];
    if (!CALC.ver || !(CALC.e > 0)) return;
    const obj = CALC.o > 0 ? CALC.o : CALC.s > 0 && CALC.s < CALC.e ? CALC.e + 2 * (CALC.e - CALC.s) : null;
    [[CALC.e, "#4c8dff", "Entrada"], [CALC.s, "#ff6b81", "Stop"], [obj, "#2ee59d", "Objetivo"]].forEach(([p, c, t]) => { if (p > 0) calcLineas.push(serie.createPriceLine({ price: p, color: c, lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: t })); });
  };
  const calc = () => {
    leer(); lineas();
    const out = $("cOut"), { cap, riesgo, e, s } = CALC;
    if (!(cap > 0) || !(riesgo > 0) || !(e > 0) || !(s > 0)) { out.innerHTML = `<p class="sub">Completá capital, riesgo, entrada y stop.</p>`; return; }
    if (s >= e) { out.innerHTML = `<p class="msg err">El stop tiene que estar debajo del precio de entrada (la calculadora es para compras).</p>`; return; }
    const porAcc = e - s, riesgoUSD = (cap * riesgo) / 100;
    let q = riesgoUSD / porAcc, tope = false;
    if (q * e > cap) { q = cap / e; tope = true; }
    let ced = null;
    if (ratio && !cripto) { ced = Math.floor(q * ratio); q = ced / ratio; }
    else if (!cripto) q = Math.floor(q * 100) / 100;
    const monto = q * e, perd = q * porAcc, o = CALC.o > 0 ? CALC.o : e + 2 * porAcc, rr = (o - e) / porAcc, gan = q * (o - e), acierto = 1 / (1 + rr);
    const av = [];
    if (porAcc < atr) av.push(`El stop está a menos de 1 ATR (${nf(atr, dec)}): el movimiento normal de un día puede sacarte.`);
    if (monto / cap > 0.25) av.push(`La compra sería el ${pc(monto / cap).replace("+", "")} de tu capital: mucha concentración en un solo activo.`);
    if (riesgo > 2) av.push("Arriesgar más de 2 % por operación es agresivo: unas pocas pérdidas seguidas pesan mucho.");
    if (rr < 1.5) av.push(`La relación ganancia/riesgo es ${nf(rr, 1)} a 1: necesitás acertar más de ${nf(acierto * 100, 0)} % de las veces para no perder.`);
    if (tope) av.push("Con ese stop, el tamaño supera tu capital: se limitó a todo el capital (arriesgás menos que el % elegido).");
    if (ced === 0) av.push(`No alcanza para 1 CEDEAR (ratio ${ratio}:1): subí el riesgo o el capital, o alejá el stop.`);
    const kp = (l, v, h, c = "") => `<div class="kpi"><small>${l}</small><b class="${c}">${v}</b><i>${h}</i></div>`;
    out.innerHTML = `<div class="kpis k6 calc-k">
      ${kp(ced != null ? "CEDEAR a comprar" : cripto ? "Unidades" : "Acciones", ced != null ? nfAR(ced, 0, 0) : nf(q, cripto ? 6 : 2), ced != null ? `= ${nf(q, 2)} acciones (ratio ${ratio}:1)` : "en EE. UU.")}
      ${kp("Monto a invertir", "US$ " + nf(monto, 2), pc(monto / cap).replace("+", "") + " de tu capital")}
      ${kp("Si toca el stop", "−US$ " + nf(perd, 2), "−" + nf((perd / cap) * 100, 2) + " % del capital", "neg")}
      ${kp("Si llega al objetivo", "+US$ " + nf(gan, 2), "en " + nf(o, dec) + (CALC.o > 0 ? "" : " (2 × riesgo)"), "pos")}
      ${kp("Ganancia / riesgo", nf(rr, 1) + " a 1", "")}
      ${kp("Aciertos para empatar", nf(acierto * 100, 0) + " %", "de las operaciones")}
    </div>${av.length ? `<ul class="rk-av">${av.map((a) => `<li>${a}</li>`).join("")}</ul>` : ""}`;
  };
  box.querySelectorAll("input[type=number]").forEach((i) => (i.oninput = calc));
  box.querySelectorAll("[data-cs]").forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); $("cStp").value = (b.dataset.cs === "atr" ? ult - 2 * atr : min20).toFixed(dec); calc(); }));
  $("cVer").onchange = (ev) => { CALC.ver = ev.target.checked; calc(); };
  calc();
}

// ---------- precio en vivo (criptos, por WebSocket de Binance, sin clave) ----------
let ws = null, wsRe = null, wsTh = null;
function cortarVivo() {
  if (ws) { const s = ws; ws = null; s.onclose = null; try { s.close(); } catch (e) { /* ya cerrado */ } }
  clearTimeout(wsRe); clearTimeout(wsTh); wsRe = wsTh = null;
  const b = $("gLive"); if (b) b.hidden = true;
}
function vivo(raw, d, serie, refrescarLeyenda, volS) {
  const m = /^Binance \((\w+)\)/.exec(raw.fuente || ""); if (!m || !("WebSocket" in window)) return;
  const sym = m[1].toLowerCase(), hosts = ["wss://data-stream.binance.vision/ws/", "wss://stream.binance.com:9443/ws/"], dec = raw.c[raw.c.length - 1] < 1 ? 6 : 2;
  const iv = d.iv || "1d", z = TZ();
  let intento = 0, ultimo = 0, pend = null, prev = raw.c[raw.c.length - 1];
  const barra = (o, h, l, c, v, key) => {
    // actualiza o agrega la última vela del arreglo A
    return (A) => {
      const j = A.t.length - 1;
      if (A.t[j] === key) { A.o[j] = o; A.h[j] = h; A.l[j] = l; A.c[j] = c; A.v[j] = v; return true; }
      if (key > A.t[j]) { A.t.push(key); A.o.push(o); A.h.push(h); A.l.push(l); A.c.push(c); A.v.push(v); return true; }
      return false;
    };
  };
  const aplicar = (k) => {
    if ($("p-graf").hidden || document.hidden) { cortarVivo(); return; }
    const o = +k.o, h = +k.h, l = +k.l, c = +k.c, v = +k.v;
    if (d.iv) {
      if (!barra(o, h, l, c, v, Math.floor(k.t / 1000) + z)(d)) return;
      // la vela diaria (cabecera) toma el último precio
      const N = raw.c.length; raw.c[N - 1] = c; raw.h[N - 1] = Math.max(raw.h[N - 1], c); raw.l[N - 1] = Math.min(raw.l[N - 1], c);
    } else {
      if (!barra(o, h, l, c, v, new Date(k.t).toISOString().slice(0, 10))(raw)) return;
      if (d !== raw) { const j = d.t.length - 1; d.h[j] = Math.max(d.h[j], h); d.l[j] = Math.min(d.l[j], l); d.c[j] = c; }
    }
    const j = d.t.length - 1, tt = d.t[j];
    try {
      if (st.tipoG === "linea" || st.tipoG === "area") serie.update({ time: tt, value: d.c[j] });
      else if (st.tipoG === "ha") { const H = I.heikinAshi(d.o.slice(-300), d.h.slice(-300), d.l.slice(-300), d.c.slice(-300)), q = H.c.length - 1; serie.update({ time: tt, open: H.o[q], high: H.h[q], low: H.l[q], close: H.c[q] }); }
      else serie.update({ time: tt, open: d.o[j], high: d.h[j], low: d.l[j], close: d.c[j] });
      if (volS && d.iv) volS.update({ time: tt, value: d.v[j], color: d.c[j] >= d.o[j] ? "rgba(46,229,157,.35)" : "rgba(255,107,129,.35)" });
    } catch (e) { /* se ve al volver a abrir */ }
    // cabecera: precio y variación contra el cierre de ayer
    const N = raw.c.length, ch = raw.c[N - 1] / raw.c[N - 2] - 1, px = $("gPx"), chs = $("gCh");
    if (px) {
      px.textContent = M(c, dec);
      if (c !== prev) { px.classList.remove("tick-up", "tick-dn"); void px.offsetWidth; px.classList.add(c > prev ? "tick-up" : "tick-dn"); }
      chs.textContent = pc(ch); chs.className = ch >= 0 ? "pos" : "neg";
      if (fs) cabeceraFs();
    }
    prev = c;
    refrescarLeyenda();
  };
  const abrirWS = () => {
    const s = new WebSocket(hosts[intento % hosts.length] + sym + "@kline_" + iv); ws = s;
    s.onopen = () => { intento = 0; const b = $("gLive"); if (b) b.hidden = false; };
    s.onmessage = (ev) => {
      let k; try { k = JSON.parse(ev.data).k; } catch (e) { return; } if (!k) return;
      pend = k; const ahora = Date.now();
      if (ahora - ultimo > 400) { ultimo = ahora; aplicar(k); }
      else if (!wsTh) wsTh = setTimeout(() => { wsTh = null; ultimo = Date.now(); if (ws === s) aplicar(pend); }, 400);
    };
    s.onclose = () => { if (ws !== s) return; const b = $("gLive"); if (b) b.hidden = true; intento++; if (intento < 8) wsRe = setTimeout(abrirWS, Math.min(30000, 2000 * intento)); };
  };
  abrirWS();
}
// al volver a la app, retomar el vivo
document.addEventListener("visibilitychange", () => { if (document.hidden) cortarVivo(); else if (listo && chart && !$("p-graf").hidden && tipo(st.t) === "cripto" && !st.tv) dibujar(); });

// ---------- resumen técnico y rendimiento ----------
function gauge(v) {
  const a = v * 90, r = 90, cx = 110, cy = 104, x = cx + r * Math.sin((a * Math.PI) / 180), y = cy - r * Math.cos((a * Math.PI) / 180);
  const arc = (a1, a2, col) => { const p = (g) => [cx + r * Math.sin((g * Math.PI) / 180), cy - r * Math.cos((g * Math.PI) / 180)]; const [x1, y1] = p(a1), [x2, y2] = p(a2); return `<path d="M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}" stroke="${col}" stroke-width="14" fill="none" stroke-linecap="butt"/>`; };
  return `<svg viewBox="0 0 220 118" class="gauge" aria-hidden="true">${arc(-90, -54, "#ff6b81")}${arc(-52, -18, "rgba(255,107,129,.55)")}${arc(-16, 16, "#8a97ad")}${arc(18, 52, "rgba(46,229,157,.55)")}${arc(54, 90, "#2ee59d")}
    <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="var(--ink)"/></svg>`;
}
const etiq = (v) => (v <= -0.5 ? ["Fuertemente bajista", "neg"] : v <= -0.1 ? ["Bajista", "neg"] : v < 0.1 ? ["Neutral", ""] : v < 0.5 ? ["Alcista", "pos"] : ["Fuertemente alcista", "pos"]);
function analisis(d, raw) {
  const R = I.resumenTecnico(d.h, d.l, d.c), [lab, cl] = etiq(R.total);
  const cuenta = (x) => ({ a: x.filter((y) => y.s > 0).length, n: x.filter((y) => y.s === 0).length, b: x.filter((y) => y.s < 0).length });
  const cm = cuenta(R.medias), co = cuenta(R.osc), tfN = d.iv ? `de ${{ "1m": "1 minuto", "5m": "5 minutos", "15m": "15 minutos", "1h": "1 hora", "4h": "4 horas" }[d.iv]}` : { D: "diario", S: "semanal", M: "mensual" }[st.tf];
  const fila = (x) => `<tr><td>${esc(x.n)}</td><td class="n s">${nf(x.v, Math.abs(x.v) < 10 ? 2 : 1)}</td><td class="n ${x.s > 0 ? "pos" : x.s < 0 ? "neg" : ""}">${x.s > 0 ? "Alcista" : x.s < 0 ? "Bajista" : "Neutral"}</td></tr>`;
  $("gRes").innerHTML = `<div class="card-h"><h2>Resumen técnico</h2><span class="sub">gráfico ${tfN}</span></div>
    <div class="gres-top">${gauge(R.total)}<div><div class="mid ${cl}">${lab}</div><p class="sub">Lectura de ${R.medias.length + R.osc.length} indicadores del gráfico ${tfN}.</p></div></div>
    <div class="gres-c"><div><b>Medias móviles</b><span class="${etiq(R.pm)[1]}">${etiq(R.pm)[0]}</span><small><b class="pos">${cm.a}</b> alcistas · ${cm.n} neutrales · <b class="neg">${cm.b}</b> bajistas</small></div>
    <div><b>Osciladores</b><span class="${etiq(R.po)[1]}">${etiq(R.po)[0]}</span><small><b class="pos">${co.a}</b> alcistas · ${co.n} neutrales · <b class="neg">${co.b}</b> bajistas</small></div></div>
    <details class="fold gres-d"><summary><span>Ver el detalle de cada indicador</span></summary><div class="tbl-wrap"><table class="mtab"><thead><tr><th>Indicador</th><th class="n">Valor</th><th class="n">Señal</th></tr></thead><tbody>${R.osc.map(fila).join("")}${R.medias.map(fila).join("")}</tbody></table></div></details>
    <p class="note">Las medias marcan alcista si el precio está arriba. Es una lectura automática para analizar, no una recomendación de compra o venta.</p>`;
  // rendimiento (sobre velas diarias)
  const cr = !!raw.fuente, A = cr ? 365 : 252, c = raw.c, n = c.length, last = c[n - 1];
  const ret = (k) => (n > k ? last / c[n - 1 - k] - 1 : null);
  const y0 = raw.t.findIndex((t) => t >= raw.t[n - 1].slice(0, 4) + "-01-01"), ytd = y0 > 0 ? last / c[y0 - 1] - 1 : null;
  const P = [["1 semana", ret(cr ? 7 : 5)], ["1 mes", ret(cr ? 30 : 21)], ["3 meses", ret(cr ? 90 : 63)], ["6 meses", ret(cr ? 180 : 126)], ["En el año", ytd], ["1 año", ret(A)], ["3 años", ret(A * 3)], ["5 años", ret(A * 5)]];
  const r1 = []; for (let i = Math.max(1, n - A); i < n; i++) r1.push(Math.log(c[i] / c[i - 1]));
  const mu = r1.reduce((s2, x) => s2 + x, 0) / (r1.length || 1), vol = r1.length > 20 ? Math.sqrt(r1.reduce((s2, x) => s2 + (x - mu) ** 2, 0) / (r1.length - 1)) * Math.sqrt(A) : null;
  let pk = 0, mdd = 0; for (let i = Math.max(0, n - A); i < n; i++) { pk = Math.max(pk, c[i]); mdd = Math.min(mdd, c[i] / pk - 1); }
  const v3 = raw.v.slice(-63), c3 = c.slice(-63), volUsd = v3.length ? v3.reduce((s2, x, i) => s2 + x * c3[i], 0) / v3.length : null;
  const plata = (x) => window.moneyBig(x);
  $("gRend").innerHTML = `<div class="card-h"><h2>Rendimiento de ${esc(st.t)}</h2><span class="sub">sin dividendos</span></div>
    <div class="grend">${P.map(([k, v]) => `<div class="${v == null ? "" : v >= 0 ? "up" : "dn"}"><small>${k}</small><b>${pc(v)}</b></div>`).join("")}</div>
    <table class="mtab" style="margin-top:12px"><tr><td>Volatilidad anual (1 año)</td><td class="n">${vol == null ? "—" : nf(vol * 100, 1) + "%"}</td></tr>
    <tr><td>Caída máxima en el último año</td><td class="n neg">${nf(mdd * 100, 1)}%</td></tr>
    <tr><td>Volumen promedio diario (3 meses)</td><td class="n">${plata(volUsd)}</td></tr></table>`;
}

function precision(p) { const dec = p < 0.0001 ? 8 : p < 0.01 ? 6 : p < 1 ? 4 : p < 10 ? 3 : 2; return { type: "price", precision: dec, minMove: 1 / 10 ** dec }; }
// muestra u oculta los controles según el tipo de gráfico
function modo(k) {
  const tv = k === "tv" || st.tv;
  ["gRg", "gIndBtn", "gProm", "gOps", "gFibB", "gEllB", "gVol", "gSR", "gLog", "gCmpB", "gDraw", "gTipoL"].forEach((id) => { $(id).hidden = tv; });
  if (tv) { $("gCmpBox").hidden = true; $("gSRi").hidden = true; $("gDrawMsg").textContent = ""; }
  $("gAnal").hidden = tv || st.sub !== "tec"; $("gCalc").hidden = tv || st.sub !== "tec"; $("gProb").hidden = tv || st.sub !== "tec";
  segTf(); $("gRg").hidden = tv || esIntra(st.tf);
  $("gTvB").hidden = k === "tv"; $("gTvB").setAttribute("aria-pressed", String(!!st.tv));
  $("gProm").hidden = $("gOps").hidden = tv || k !== "local";
  $("gNote").hidden = tv; $("gNoteTv").hidden = !tv;
  if (tv) { $("gFib").hidden = true; $("gEll").hidden = true; }
}

// ---------- cabecera con el precio ----------
function cabecera(raw) {
  setTimeout(() => { if (fs) cabeceraFs(); }, 0);
  const n = raw.c.length, c = raw.c[n - 1], ch = raw.c[n - 1] / raw.c[n - 2] - 1;
  const desde = Math.max(0, n - 252), H = Math.max(...raw.h.slice(desde)), L = Math.min(...raw.l.slice(desde));
  const nom = nombreDe(st.t);
  const dec = c < 1 ? 6 : 2;
  const pos = H > L ? ((c - L) / (H - L)) * 100 : 50;
  $("gHead").innerHTML = `<div class="gq"><div><div class="gq-t">${esc(st.t)} <span>${esc(nom)}</span> ${favBtn()}</div><div class="gq-p"><span id="gPx">${M(c, c < 1 ? 6 : 2)}</span> <span id="gCh" class="${ch >= 0 ? "pos" : "neg"}">${pc(ch)}</span>${window.PREF.enPesos() ? `<small class="gq-ars">al dólar MEP · el gráfico sigue en US$</small>` : ""}</div><div class="sub"><span class="live" id="gLive" hidden><i></i>En vivo</span>${raw.vivo ? `Precio en vivo de la rueda del ${fd(raw.t[n - 1])}` : (raw.fuente ? "Datos de " + esc(raw.fuente) + " · última vela " : "Cierre del ") + fd(raw.t[n - 1])}</div></div>
    <div class="gq-r"><div class="lbl">Rango de 52 semanas</div><div class="r52"><span>${M(L, dec)}</span><div class="r52b"><i style="left:${pos.toFixed(1)}%"></i></div><span>${M(H, dec)}</span></div><div class="sub">${nf((c / H - 1) * 100, 1)}% del máximo · ${nf((c / L - 1) * 100, 1)}% sobre el mínimo</div></div></div>`;
  wireFav();
}

function dibUI() {
  $("gDH").setAttribute("aria-pressed", String(st.dib === "h")); $("gDT").setAttribute("aria-pressed", String(st.dib === "t")); $("gDF").setAttribute("aria-pressed", String(st.dib === "f")); ["gDR:r", "gDV:v", "gDE:e"].forEach((x) => { const [id, k] = x.split(":"); $(id).setAttribute("aria-pressed", String(st.dib === k)); }); $("gMag").setAttribute("aria-pressed", String(st.iman));
  $("gchartBox").classList.toggle("drawing", !!st.dib);
  if (capa) { if (st.dib !== "t" && st.dib !== "f") capa.cancelar(); capa.refrescar(); }
  if (st.dib) $("gDrawMsg").textContent = (st.dib === "e" ? "Borrador: tocá el dibujo que querés borrar." : st.dib === "r" ? "Tocá dónde empieza el rayo: sigue hacia la derecha." : st.dib === "v" ? "Tocá la fecha donde querés la línea vertical." : st.dib === "h" ? "Tocá el gráfico en el precio donde querés la línea horizontal." : st.dib === "f" ? "Fibonacci: arrastrá desde un mínimo hasta un máximo (o al revés), o tocá los dos extremos. Los niveles y sus precios se ven mientras estirás, y las puntas se pegan solas a la mecha de la vela." : "Tocá el primer punto (o arrastrá): la línea se estira con vos hasta el segundo. Después podés mover las puntas o la línea entera.") + (st.iman ? " Imán activo: se pega a la vela." : "");
}

// ---------- favoritos ----------
const favBtn = () => { const on = FAVS.includes(st.t); return `<button type="button" class="gfav ${on ? "on" : ""}" id="gFav" aria-pressed="${on}" title="${on ? "Quitar de favoritos" : "Agregar a favoritos"}">${on ? "★" : "☆"}</button>`; };
function wireFav() {
  const b = $("gFav"); if (!b) return;
  b.onclick = () => { FAVS = FAVS.includes(st.t) ? FAVS.filter((x) => x !== st.t) : [st.t].concat(FAVS).slice(0, 30); LS.set("graf.favs", JSON.stringify(FAVS)); b.outerHTML = favBtn(); wireFav(); chips(); };
}

// ---------- interfaz ----------
function tickers() {
  const S = window.__mia ? window.__mia.series() : {};
  return Object.keys(S).sort();
}
// lista de seguimiento (como una terminal): solapas Mi cartera / Favoritos / Cartera Nasper / Mercado, una fila por activo
// con precio, variación del día y, en tus activos, tu precio promedio, tu ganancia y el peso en la cartera
const MERCADO = [["SPY", "S&P 500"], ["QQQ", "Nasdaq 100"], ["DIA", "Dow Jones"], ["IWM", "Russell 2000"], ["BTC", "Bitcoin"], ["ETH", "Ethereum"], ["SOL", "Solana"], ["TSLA", ""], ["AAPL", ""], ["NVDA", ""], ["AMZN", ""], ["MELI", ""], ["GGAL", ""]];
function chips() {
  try { FAVS = JSON.parse(LS.get("graf.favs") || "[]"); } catch (e) { /* lista vacía */ } // la lista también se edita desde Inicio
  const S = window.__mia ? window.__mia.series() : {}, nom = (t) => (window.__mia && window.__mia.nombre ? window.__mia.nombre(t) : "") || "";
  const ult = (t) => { const s2 = S[t]; return s2 && s2.length ? s2[s2.length - 1][1] : null; };
  const varDia = (t) => { const s2 = S[t]; return s2 && s2.length > 1 ? s2[s2.length - 1][1] / s2[s2.length - 2][1] - 1 : null; };
  // posiciones abiertas agrupadas por activo: cantidad, precio promedio (US$ por acción) y valor
  const agrupar = (L) => { const m = new Map(); L.filter((e) => e.pv == null).forEach((e) => { const x = m.get(e.t) || { t: e.t, q: 0, c: 0, n: 0 }; x.n++; if (e.q > 0) { x.q += e.q; x.c += e.q * e.px; } m.set(e.t, x); }); return [...m.values()].map((x) => ({ ...x, avg: x.q > 0 ? x.c / x.q : null, val: x.q > 0 && ult(x.t) ? x.q * ult(x.t) : null })); };
  const mias = agrupar(window.__mia ? window.__mia.list() : []), coco = agrupar(window.__coco ? window.__coco() : []);
  const totM = mias.reduce((s2, x) => s2 + (x.val || 0), 0);
  mias.sort((a, b) => (b.val || 0) - (a.val || 0)); coco.sort((a, b) => (a.t < b.t ? -1 : 1));
  const tabs = [["mia", "Mi cartera", mias.length], ["fav", "Favoritos", FAVS.length], ["coco", "Cartera Nasper", coco.length], ["mer", "Mercado", MERCADO.length]].filter(([k, , n]) => n || k === "mer" || k === "fav");
  let tab = LS.get("graf.lista") || (mias.length ? "mia" : "mer"); if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
  const cls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
  const celdaVar = (v) => `<span class="wl-n ${cls(v)}">${v == null ? "—" : (v > 0 ? "▲ " : v < 0 ? "▼ " : "") + pc(v)}</span>`;
  const fila = (t, extra, nombre, extraTxt) => `<button type="button" data-gt="${esc(t)}" class="wl-r${t === st.t ? " on" : ""}" aria-current="${t === st.t}" aria-label="${esc(t)}${nombre || nom(t) ? " " + esc(nombre || nom(t)) : ""}: US$ ${ult(t) != null ? nf(ult(t)) : "sin precio"}, hoy ${varDia(t) == null ? "sin dato" : pc(varDia(t))}${extraTxt ? ", " + esc(extraTxt) : ""}"><span class="wl-t"><b translate="no">${esc(t)}</b><small>${esc(nombre || nom(t))}</small></span><span class="wl-n">${ult(t) != null ? "US$ " + nf(ult(t)) : "—"}<small class="wl-hoy ${cls(varDia(t))}">${varDia(t) == null ? "" : pc(varDia(t)) + " hoy"}</small></span>${celdaVar(varDia(t))}${extra || ""}</button>`;
  const pos = (x, conPeso) => { const g = x.avg && ult(x.t) ? ult(x.t) / x.avg - 1 : null;
    return `<span class="wl-n wl-x">${x.avg ? "US$ " + nf(x.avg) : "—"}</span><span class="wl-n wl-x ${cls(g)}">${g == null ? "—" : pc(g)}</span>${conPeso ? `<span class="wl-n wl-x wl-p">${x.val && totM ? nf((x.val / totM) * 100, 1) + "%" : "—"}</span>` : ""}`; };
  const cab = (cols) => `<div class="wl-h" aria-hidden="true"><span>Activo</span><span>Precio</span><span>Hoy</span>${cols}</div>`;
  let cuerpo = "";
  if (tab === "mia") cuerpo = cab(`<span class="wl-x">Tu promedio</span><span class="wl-x">Ganancia</span><span class="wl-x wl-p">Peso</span>`) + mias.map((x) => fila(x.t, pos(x, true), "", `tu promedio US$ ${nf(x.avg)}, ganancia ${x.avg && ult(x.t) ? pc(ult(x.t) / x.avg - 1) : "—"}`)).join("");
  else if (tab === "coco") cuerpo = cab(`<span class="wl-x">Promedio Nasper</span><span class="wl-x">Ganancia</span>`) + coco.map((x) => fila(x.t, pos(x, false), "", `promedio de la Cartera Nasper US$ ${nf(x.avg)}`)).join("");
  else if (tab === "fav") cuerpo = FAVS.length ? cab("") + FAVS.map((t) => fila(t)).join("") : `<p class="sub wl-vacio">Todavía no tenés favoritos. Tocá la ★ junto al nombre de un activo para sumarlo.</p>`;
  else cuerpo = cab("") + MERCADO.map(([t, n]) => fila(t, "", n)).join("");
  $("gChips").innerHTML = `<div class="wl ${tab === "mia" ? "wl-c6" : tab === "coco" ? "wl-c5" : "wl-c3"}"><div class="wl-tabs" role="tablist" aria-label="Listas de activos">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-wl="${k}" aria-selected="${k === tab}">${l}${k !== "mer" ? ` <small>${n}</small>` : ""}</button>`).join("")}</div>
    <div class="wl-g" role="group" aria-label="${esc((tabs.find(([k]) => k === tab) || [])[1] || "")}">${cuerpo}</div></div>`;
  $("gChips").querySelectorAll("[data-wl]").forEach((b) => (b.onclick = () => { LS.set("graf.lista", b.dataset.wl); chips(); }));
  $("gChips").querySelectorAll("[data-gt]").forEach((b) => (b.onclick = () => elegir(b.dataset.gt)));
}
// "Globant", "mercado libre", "apple": se busca por el nombre de la empresa si no es un ticker conocido
const SUFIJOS = /\b(s\.?a\.?|inc\.?|corp(oration)?\.?|co\.?|ltd\.?|plc|n\.?v\.?|ag|se|holdings?|group|company|class [a-z]|the|adr|ord)\b/g;
const limpioNom = (x) => norm(x).replace(SUFIJOS, " ").replace(/[^a-z0-9]/g, "");
function porNombre(q) {
  const n = limpioNom(q); if (n.length < 3) return null;
  const L = [];
  tickers().forEach((t) => L.push([t, window.__mia ? window.__mia.nombre(t) : ""]));
  Object.entries(AMPLIA.nombres || {}).forEach(([t, nm]) => L.push([t, nm]));
  const C = L.map(([t, nm]) => [t, limpioNom(nm)]).filter(([, nm]) => nm);
  const pref = (a, b) => (a[0].endsWith(".BA") - b[0].endsWith(".BA")) || (a[1].length - b[1].length) || (a[0].length - b[0].length);
  for (const f of [(nm) => nm === n, (nm) => nm.startsWith(n), (nm) => nm.includes(n)]) {
    const r = C.filter(([, nm]) => f(nm)).sort(pref);
    if (r.length) return r[0][0];
  }
  return null;
}
function elegir(t) {
  const crudo = String(t || "").trim();
  t = crudo.toUpperCase().replace(/\s+/g, ""); if (!t) return;
  if (!esLocal(t) && !esAmplia(t) && !esAmplia(t + ".BA") && !(baseCripto(t) && CRIPTO[baseCripto(t)])) { const x = porNombre(crudo); if (x) t = x; }
  if (!/^[A-Z0-9.\-/]{1,15}$/.test(t)) { $("gMsg").textContent = "No encontré esa empresa. Probá con el ticker o el nombre, por ejemplo TSLA o Globant."; return; }
  // acciones argentinas: "ALUA" → "ALUA.BA" si no cotiza en EE. UU. con ese ticker
  if (!esLocal(t) && !esAmplia(t) && esAmplia(t + ".BA")) t += ".BA";
  const b = baseCripto(t); if (b && !esLocal(t) && !esAmplia(t)) t = b;
  st.t = t; st.tv = false; st.dib = null; st.dibA = null; $("gDrawMsg").textContent = ""; save(); $("gTick").value = ""; chips();
  if (st.sub === "tec") dibujar();
  else { // en Fundamental la cabecera también cambia a la acción nueva (antes quedaba la anterior hasta volver a Técnico)
    const V = window.__vivo, px = V && V.p && V.p[t], a0 = V && V.a && V.a[t];
    $("gHead").innerHTML = `<div class="gq"><div><div class="gq-t">${esc(t)} <span>${esc(nombreDe(t))}</span> ${favBtn()}</div><div class="gq-p">${px ? `<span id="gPx">${M(px, px < 1 ? 6 : 2)}</span>${a0 ? ` <span id="gCh" class="${px >= a0 ? "pos" : "neg"}">${(px >= a0 ? "+" : "−") + nfAR(Math.abs((px / a0 - 1) * 100), 2, 2)}%</span>` : ""}` : `<span class="sub">Análisis fundamental</span>`}</div></div></div>`;
    wireFav(); if (st.sub === "sim") simulador(); else fundamental();
  }
  if (window.__track) window.__track("grafico-" + t);
}
let segTfCripto = null;
function segTf() {
  const cr = tipo(st.t) === "cripto";
  if (!cr && esIntra(st.tf)) { st.tf = "D"; save(); }
  if (segTfCripto === cr && $("gTf").childElementCount) { $("gTf").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === st.tf))); return; }
  segTfCripto = cr;
  const items = (cr ? [["1m", "1m"], ["5m", "5m"], ["15m", "15m"], ["1h", "1h"], ["4h", "4h"]] : []).concat([["D", cr ? "D" : "Diario"], ["S", cr ? "S" : "Semanal"], ["M", cr ? "M" : "Mensual"]]);
  $("gTf").innerHTML = items.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === st.tf}" title="${{ "1m": "Velas de 1 minuto", "5m": "Velas de 5 minutos", "15m": "Velas de 15 minutos", "1h": "Velas de 1 hora", "4h": "Velas de 4 horas", D: "Velas diarias", S: "Velas semanales", M: "Velas mensuales" }[k]}">${l}</button>`).join("");
  $("gTf").querySelectorAll("button").forEach((b) => (b.onclick = () => { st.tf = b.dataset.v; save(); $("gTf").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); dibujar(); }));
}
function toolbar() {
  const seg = (id, items, cur, fn) => { $(id).innerHTML = items.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === cur}">${l}</button>`).join(""); $(id).querySelectorAll("button").forEach((b) => (b.onclick = () => { fn(b.dataset.v); $(id).querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); })); };
  segTf();
  seg("gRg", RANGOS.map(([k]) => [k, k]), st.rango, (v) => { st.rango = v; save(); dibujar(); });
  const tg = (id, k) => { const b = $(id); b.setAttribute("aria-pressed", String(st[k])); b.onclick = () => { st[k] = !st[k]; b.setAttribute("aria-pressed", String(st[k])); save(); dibujar(); }; };
  tg("gProm", "prom"); tg("gOps", "ops"); tg("gFibB", "fib"); tg("gEllB", "ell"); tg("gVol", "vol"); tg("gTvB", "tv"); tg("gSR", "sr"); tg("gLog", "log");
  $("gTipo").value = st.tipoG; $("gTipo").onchange = () => { st.tipoG = $("gTipo").value; save(); dibujar(); };
  // comparar
  const cmpUI = () => { $("gCmpB").setAttribute("aria-pressed", String(!!st.cmp)); $("gCmpB").textContent = st.cmp ? `Comparando con ${st.cmp}` : "Comparar"; };
  const ponerCmp = (t) => { t = String(t || "").toUpperCase().trim(); const b = baseCripto(t); if (b && !esLocal(t) && !esAmplia(t)) t = b; st.cmp = t; save(); cmpUI(); $("gCmpBox").hidden = true; $("gDrawMsg").textContent = ""; dibujar(); };
  cmpUI();
  $("gCmpB").onclick = () => { $("gCmpBox").hidden = !$("gCmpBox").hidden; if (!$("gCmpBox").hidden) $("gCmpIn").focus(); };
  $("gCmpGo").onclick = () => ponerCmp($("gCmpIn").value);
  $("gCmpIn").addEventListener("keydown", (e) => { if (e.key === "Enter") ponerCmp($("gCmpIn").value); });
  $("gCmpBox").querySelectorAll("[data-cmp]").forEach((b) => (b.onclick = () => ponerCmp(b.dataset.cmp)));
  $("gCmpX").onclick = () => ponerCmp("");
  // dibujar
  $("gDH").onclick = () => { st.dib = st.dib === "h" ? null : "h"; st.dibA = null; if (!st.dib) $("gDrawMsg").textContent = ""; dibUI(); };
  const herr = (id, k) => ($(id).onclick = () => { st.dib = st.dib === k ? null : k; st.dibA = null; if (!st.dib) $("gDrawMsg").textContent = ""; dibUI(); });
  herr("gDR", "r"); herr("gDV", "v"); herr("gDE", "e");
  $("gDC").innerHTML = COLORES_DIB.map((c) => `<button type="button" data-col="${c}" style="--c:${c}" aria-label="Color" aria-pressed="${c === st.colDib}"></button>`).join("");
  $("gDC").querySelectorAll("[data-col]").forEach((b) => (b.onclick = () => { st.colDib = b.dataset.col; LS.set("graf.colDib", st.colDib); $("gDC").querySelectorAll("[data-col]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
  $("gDF").onclick = () => { st.dib = st.dib === "f" ? null : "f"; st.dibA = null; if (!st.dib) $("gDrawMsg").textContent = ""; dibUI(); };
  $("gMag").onclick = () => { st.iman = !st.iman; LS.set("graf.iman", st.iman ? "1" : "0"); if (chart) chart.applyOptions({ crosshair: { mode: st.iman ? ((window.LightweightCharts.CrosshairMode && window.LightweightCharts.CrosshairMode.MagnetOHLC) ?? 1) : 0 } }); dibUI(); };
  $("gDU").onclick = () => { const a = getDib(); if (!a.length) return; a.pop(); setDib(a); $("gDrawMsg").textContent = "Último dibujo borrado."; dibujar(); };
  $("gDT").onclick = () => { st.dib = st.dib === "t" ? null : "t"; st.dibA = null; if (!st.dib) $("gDrawMsg").textContent = ""; dibUI(); };
  $("gDX").onclick = () => { const b = $("gDX"); if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "¿Borrar todo? Tocá de nuevo"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "✕ Borrar dibujos"; }, 4000); return; } b.dataset.armed = ""; b.textContent = "✕ Borrar dibujos"; setDib([]); $("gDrawMsg").textContent = "Dibujos borrados."; dibujar(); };
  $("gIndN").textContent = nInd();
}
// ---------- ventana de configuración de un indicador ----------
const ETQ_OPC = { clasico: "Clásicos", fib: "Fibonacci", camarilla: "Camarilla", sma: "SMA (simple)", ema: "EMA (exponencial)", wma: "WMA (ponderada)", hma: "Hull (casi sin retraso)" };
function configurar(k) {
  let dlg = $("gCfg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "gCfg"; dlg.className = "gcfg"; dlg.setAttribute("aria-labelledby", "gCfgT"); document.body.appendChild(dlg); }
  const esMa = k.startsWith("ma:"), ma = esMa ? MAS.find((m) => "ma:" + m.id === k) : null;
  if (esMa && !ma) return;
  const def = esMa ? { t: "Media móvil", f: [["k", "Tipo", "s", "sma", ["sma", "ema", "wma", "hma"]], ["n", "Período", "n", 50, 1, 1000], ["c", "Color", "c", "#f5b942"], ["w", "Grosor", "n", 1.5, 1, 4, 0.5]] } : CFG[k];
  const val = esMa ? { w: 1.5, ...ma } : P(k);
  const campo = ([id, lab, tp, d0, a, b, paso]) => {
    const v = val[id] ?? d0, nm = `cfg-${id}`;
    if (tp === "b") return `<label class="cfg-r cfg-b"><input type="checkbox" id="${nm}" ${v ? "checked" : ""}><span>${esc(lab)}</span></label>`;
    if (tp === "c") return `<label class="cfg-r"><span>${esc(lab)}</span><input type="color" id="${nm}" value="${esc(v)}"></label>`;
    if (tp === "s") return `<label class="cfg-r"><span>${esc(lab)}</span><select id="${nm}">${a.map((o) => `<option value="${esc(o)}" ${o === v ? "selected" : ""}>${esc(ETQ_OPC[o] || (o.toUpperCase ? (o.length <= 4 ? o.toUpperCase() : o[0].toUpperCase() + o.slice(1)) : o))}</option>`).join("")}</select></label>`;
    return `<label class="cfg-r"><span>${esc(lab)}</span><input type="number" id="${nm}" inputmode="decimal" min="${a}" max="${b}" step="${paso || 1}" value="${v}"></label>`;
  };
  const tipos = { n: [], c: [], b: [], s: [] }; def.f.forEach((f) => tipos[f[2]].push(f));
  const grupo = (titulo, fs) => (fs.length ? `<fieldset><legend>${titulo}</legend>${fs.map(campo).join("")}</fieldset>` : "");
  dlg.innerHTML = `<form method="dialog" class="gcfg-in"><div class="gcfg-h"><h2 id="gCfgT">${esc(esMa ? `${ma.k.toUpperCase()} ${ma.n}` : def.t)}</h2><button type="submit" class="btn ghost sm" aria-label="Cerrar">×</button></div>
    ${grupo("Valores", tipos.n.concat(tipos.s))}${grupo("Estilo", tipos.c)}${grupo("Mostrar", tipos.b)}
    <div class="row-btns"><button type="submit" class="btn primary">Listo</button><button type="button" class="btn ghost" id="cfgReset">Restablecer</button></div>
    ${k === "ursi" ? `<p class="note">Basado en "Ultimate RSI" de LuxAlgo (licencia CC BY-NC-SA 4.0).</p>` : ""}</form>`;
  let reT = null;
  const aplicar = () => {
    const o = {};
    def.f.forEach(([id, , tp, d0, a, b]) => {
      const el = $("cfg-" + id); if (!el) return;
      if (tp === "b") o[id] = el.checked; else if (tp === "c" || tp === "s") o[id] = el.value;
      else { const x = parseFloat(String(el.value).replace(",", ".")); o[id] = isFinite(x) ? Math.min(b, Math.max(a, x)) : d0; }
    });
    if (esMa) Object.assign(ma, o); else PARAMS[k] = o;
    save(); clearTimeout(reT); reT = setTimeout(dibujar, 250); // se ve el cambio al instante
  };
  dlg.querySelectorAll("input,select").forEach((el) => { el.oninput = aplicar; el.onchange = aplicar; });
  $("cfgReset").onclick = () => { if (esMa) Object.assign(ma, { n: ma.n, w: 1.5 }); else delete PARAMS[k]; save(); dibujar(); configurar(k); };
  if (!dlg.open) dlg.showModal();
}

// indicadores favoritos (como en TradingView): arriba en la lista y como botones rápidos arriba del gráfico
const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
let FAV = new Set(); try { FAV = new Set(JSON.parse(LS.get("graf.fav") || '["macd","ursi","smc","sqz"]')); } catch (e) { FAV = new Set(); }
const guardarFav = () => LS.set("graf.fav", JSON.stringify([...FAV]));
function barraFav() {
  const box = $("gFavBar"); if (!box) return;
  const L = IND.filter((x) => FAV.has(x.k));
  box.innerHTML = L.map((x) => `<button type="button" class="tgl gfav-i" data-fq="${x.k}" aria-pressed="${st.ind.has(x.k)}" title="${esc(x.d)}">★ ${esc(x.l.replace(/ \(.*\)$/, ""))}</button>`).join("");
  box.hidden = !L.length;
  box.querySelectorAll("[data-fq]").forEach((b) => (b.onclick = () => { const k = b.dataset.fq; if (st.ind.has(k)) st.ind.delete(k); else st.ind.add(k); save(); $("gIndN").textContent = nInd(); barraFav(); dibujar(); }));
}
function panelIndicadores() {
  const grupos = [...new Set(IND.map((x) => x.g))];
  const fila = (m, i) => `<div class="ma-row" data-mi="${i}">
      <div class="seg ma-k" role="group" aria-label="Tipo de media"><button type="button" data-mk="sma" aria-pressed="${m.k === "sma"}" title="Media simple">SMA</button><button type="button" data-mk="ema" aria-pressed="${m.k === "ema"}" title="Media exponencial">EMA</button><button type="button" data-mk="wma" aria-pressed="${m.k === "wma"}" title="Media ponderada: pesa más lo reciente">WMA</button><button type="button" data-mk="hma" aria-pressed="${m.k === "hma"}" title="Media de Hull: casi sin retraso">HMA</button></div>
      <label class="ma-n"><span class="sr">Período</span><input type="number" inputmode="numeric" min="1" max="1000" step="1" value="${m.n}" aria-label="Período de la media"></label>
      <label class="ma-c" title="Color"><span class="sr">Color</span><input type="color" value="${esc(m.c)}" aria-label="Color de la media"></label>
      <button type="button" class="ma-x" aria-label="Quitar ${m.k.toUpperCase()} ${m.n}" title="Quitar">×</button></div>`;
  const medias = `<fieldset class="ma-box"><legend>Medias móviles</legend>
      <p class="sub">Elegí el tipo, el período y el color de cada una. Podés sumar las que quieras.</p>
      <div id="gMaList">${MAS.map(fila).join("") || `<p class="sub ma-vacio">Todavía no agregaste ninguna.</p>`}</div>
      <div class="ma-add"><button type="button" class="btn sm" data-ma-add="sma">+ SMA</button><button type="button" class="btn sm" data-ma-add="ema">+ EMA</button><button type="button" class="btn sm" data-ma-add="hma">+ Hull</button>
      <span class="ma-sug">Rápidas: ${[["ema", 9], ["ema", 21], ["sma", 50], ["sma", 200]].map(([k, v]) => `<button type="button" class="chip" data-ma-q="${k}:${v}">${k.toUpperCase()} ${v}</button>`).join("")}</span></div></fieldset>`;
  // cada indicador con su estrella de favorito; los favoritos van arriba y en la barra rápida
  const filaInd = (x) => `<div class="ind-r" data-busca="${esc(norm(x.l + " " + x.d + " " + x.g))}"><label class="ind"><input type="checkbox" value="${x.k}" ${st.ind.has(x.k) ? "checked" : ""}><span><b>${esc(x.l)}</b><small>${esc(x.d)}</small></span></label><button type="button" class="ind-fav" data-fav="${x.k}" aria-pressed="${FAV.has(x.k)}" aria-label="${FAV.has(x.k) ? "Quitar de" : "Agregar a"} favoritos: ${esc(x.l)}" title="Favorito">★</button></div>`;
  const favs = IND.filter((x) => FAV.has(x.k));
  $("gIndList").innerHTML = `<label class="ind-q"><span class="vh">Buscar indicador</span><input id="gIndQ" type="search" placeholder="Buscar: RSI, Smart Money, Squeeze, medias…" autocomplete="off"></label>`
    + `<fieldset class="ind-favs"><legend>★ Favoritos</legend>${favs.length ? favs.map(filaInd).join("") : `<p class="sub">Tocá la ★ de un indicador para tenerlo acá y en la barra de arriba del gráfico.</p>`}</fieldset>`
    + medias + grupos.map((g) => `<fieldset class="ind-g"><legend>${esc(g)}</legend>${IND.filter((x) => x.g === g).map(filaInd).join("")}</fieldset>`).join("");
  $("gIndList").querySelectorAll('input[type="checkbox"]').forEach((i) => (i.onchange = () => { if (i.checked) st.ind.add(i.value); else st.ind.delete(i.value); $("gIndList").querySelectorAll(`input[value="${i.value}"]`).forEach((j) => (j.checked = i.checked)); save(); $("gIndN").textContent = nInd(); barraFav(); }));
  $("gIndList").querySelectorAll("[data-fav]").forEach((b) => (b.onclick = () => { const k = b.dataset.fav; if (FAV.has(k)) FAV.delete(k); else FAV.add(k); guardarFav(); const y = $("gIndList").scrollTop; panelIndicadores(); $("gIndList").scrollTop = y; barraFav(); }));
  const q = $("gIndQ"); q.oninput = () => { const t = norm(q.value); $("gIndList").querySelectorAll(".ind-r").forEach((r) => (r.hidden = t && !r.dataset.busca.includes(t))); $("gIndList").querySelectorAll("fieldset").forEach((f) => { if (f.classList.contains("ma-box") || f.classList.contains("ind-favs")) { f.hidden = !!t; return; } f.hidden = !!t && ![...f.querySelectorAll(".ind-r")].some((r) => !r.hidden); }); };
  // medias: editar, agregar y quitar
  const L = $("gMaList");
  const otraVez = () => { save(); $("gIndN").textContent = nInd(); panelIndicadores(); };
  const nueva = (k, v) => { MAS.push({ id: Math.random().toString(36).slice(2, 8), k, n: v, c: MA_PALETA[MAS.length % MA_PALETA.length] }); otraVez(); const ins = $("gMaList").querySelectorAll(".ma-n input"); const u = ins[ins.length - 1]; if (u && !v) { u.focus(); u.select(); } };
  $("gIndList").querySelectorAll("[data-ma-add]").forEach((b) => (b.onclick = () => nueva(b.dataset.maAdd, b.dataset.maAdd === "ema" ? 20 : 50)));
  $("gIndList").querySelectorAll("[data-ma-q]").forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.maQ.split(":"); nueva(k, +v); }));
  L.querySelectorAll(".ma-row").forEach((r) => {
    const m = MAS[+r.dataset.mi]; if (!m) return;
    r.querySelectorAll("[data-mk]").forEach((b) => (b.onclick = () => { m.k = b.dataset.mk; otraVez(); }));
    const ni = r.querySelector(".ma-n input"); ni.onchange = () => { const v = Math.round(+ni.value); if (v >= 1 && v <= 1000) { m.n = v; save(); } else ni.value = m.n; };
    const ci = r.querySelector(".ma-c input"); ci.oninput = () => { m.c = ci.value; save(); };
    r.querySelector(".ma-x").onclick = () => { MAS = MAS.filter((x) => x !== m); otraVez(); };
  });
}

let listo = false, cargando = null;
function cargarLib() {
  if (window.LightweightCharts) return Promise.resolve();
  return cargando || (cargando = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "vendor/lightweight-charts.js"; s.onload = ok; s.onerror = () => { cargando = null; ko(new Error("no se pudo cargar el gráfico")); }; document.head.appendChild(s); }));
}
function sub(k) {
  st.sub = k; save();
  document.querySelectorAll("#gSub [data-gs]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.gs === k)));
  $("gTec").hidden = k !== "tec"; $("gFund").hidden = k !== "fund"; $("gSim").hidden = k !== "sim"; $("gAnal").hidden = k !== "tec"; $("gCalc").hidden = k !== "tec"; $("gProb").hidden = k !== "tec"; if (k !== "tec") $("gQuote").hidden = true;
  if (k === "tec") dibujar(); else if (k === "sim") simulador(); else fundamental();
}
function simulador() {
  import("./simulador.js?v=202612051451").then((M) => M.renderSimulador($("gSim"), st.t, velas, nombreDe(st.t))).catch(() => { $("gSim").innerHTML = `<p class="sub">No se pudo abrir el simulador. Revisá tu conexión.</p>`; });
}
function buscadorNumeros() {
  import("./buscador.js?v=202612051451").then((M) => M.abrirBuscador((t) => { elegir(t); if (st.sub !== "fund") sub("fund"); window.scrollTo({ top: 0, behavior: "smooth" }); }));
}
function fundamental() {
  const k = tipo(st.t), box = $("gFund");
  if (k === "local" || k === "amplia") { renderFundamental(box, st.t, k === "amplia" ? DATOS : "data/", () => fundamentalTV(box)); return; }
  if (k === "cripto") {
    box.innerHTML = `<section class="card"><div class="card-h"><h2>${esc(nombreDe(st.t) || st.t)}</h2></div><p class="sub">Las criptomonedas no son empresas: no tienen ganancias, balances ni dividendos, así que no tienen análisis fundamental como una acción. Para analizarlas se usan el gráfico, el volumen y los datos de la red.</p></section><section class="card"><div id="gTvInfo" style="height:430px"></div></section>`;
    widgetTV($("gTvInfo"), "embed-widget-symbol-info.js", { symbol: tvSym(st.t), width: "100%" }, "430px");
    return;
  }
  fundamentalTV(box);
}
function fundamentalTV(box) {
  box.innerHTML = `<section class="card"><p class="sub">Para ${esc(st.t)} se muestran el perfil y los estados contables de TradingView.</p></section><section class="card"><div id="gTvProf" style="height:480px"></div></section><section class="card"><div id="gTvFin" style="height:860px"></div></section>`;
  widgetTV($("gTvProf"), "embed-widget-symbol-profile.js", { symbol: st.t, width: "100%", height: "100%" }, "480px");
  widgetTV($("gTvFin"), "embed-widget-financials.js", { symbol: st.t, displayMode: "regular", width: "100%", height: "100%", largeChartUrl: "" }, "860px");
}

const esperarDatos = async () => { for (let i = 0; i < 50 && !tickers().length; i++) await new Promise((r) => setTimeout(r, 200)); };
let irPend = false; // true si se llegó desde otra solapa pidiendo Técnico o Fundamental: se respeta
async function abrir() {
  if (!irPend) { st.sub = "fund"; document.querySelectorAll("#gSub [data-gs]").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.gs === "fund"))); }
  irPend = false;
  await esperarDatos();
  if (!listo) {
    listo = true;
    const ts = tickers();
    await cargarAmplia();
    const extra = (AMPLIA.t || []).filter((t) => !ts.includes(t));
    $("gList").innerHTML = ts.map((t) => `<option value="${esc(t)}">${esc(window.__mia.nombre(t))}</option>`).join("") + extra.map((t) => `<option value="${esc(t)}">${esc((AMPLIA.nombres || {})[t] || "")}</option>`).join("") + Object.entries(CRIPTO).map(([t, n]) => `<option value="${t}">${esc(n)} (cripto)</option>`).join("");
    $("gTick").addEventListener("change", (e) => elegir(e.target.value));
    $("gTick").addEventListener("keydown", (e) => { if (e.key === "Enter") elegir(e.target.value); });
    $("gGo").onclick = () => elegir($("gTick").value);
    $("gScr").onclick = buscadorNumeros;
    repInit(); $("gCsv").onclick = descargarCSV;
    document.querySelectorAll("#gSub [data-gs]").forEach((b) => (b.onclick = () => sub(b.dataset.gs)));
    $("gIndBtn").onclick = () => { panelIndicadores(); $("gInd").showModal(); };
    barraFav();
    // "Ver más": las opciones del gráfico se pliegan (en el celular empiezan plegadas)
    { const b = $("gOpcB"), box = $("gOpc"), abrir = (on) => { box.hidden = !on; b.setAttribute("aria-expanded", String(on)); b.textContent = on ? "Ver menos ▴" : "Ver más ▾"; LS.set("graf.opc", on ? "1" : "0"); };
      abrir(LS.get("graf.opc") ? LS.get("graf.opc") === "1" : window.innerWidth >= 900); b.onclick = () => abrir(box.hidden); }
    // barra de dibujo vertical, plegable como la de TradingView (en el celular empieza plegada)
    { const b = $("gDrawTg"), bar = $("gDraw"), cb = $("gchartBox"), abrir = (on) => { bar.dataset.abierta = on ? "1" : "0"; $("gDrawIn").hidden = !on; cb.classList.toggle("dw-abierta", on); b.setAttribute("aria-expanded", String(on)); LS.set("graf.dw", on ? "1" : "0"); };
      abrir(LS.get("graf.dw") ? LS.get("graf.dw") === "1" : window.innerWidth >= 900); b.onclick = () => abrir(bar.dataset.abierta !== "1"); }
    $("gIndOk").onclick = () => { $("gInd").close(); barraFav(); dibujar(); };
    $("gIndClear").onclick = () => { st.ind.clear(); MAS = []; save(); panelIndicadores(); $("gIndN").textContent = 0; };
    toolbar();
    new MutationObserver(() => { if (chart && !$("p-graf").hidden) dibujar(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
  if (!st.t) {
    const mias = (window.__mia ? window.__mia.list() : []).filter((m) => m.pv == null).map((m) => m.t);
    const coco = (window.__coco ? window.__coco() : []).filter((e) => e.pv == null).map((e) => e.t);
    st.t = mias[0] || coco[0] || "SPY";
  }
  chips();
  try { await cargarLib(); } catch (e) { $("gMsg").textContent = "No se pudo cargar el gráfico. Revisá tu conexión y volvé a abrir la solapa."; return; }
  sub(st.sub);
}
// ---------- pantalla completa ----------
// Usa la pantalla completa del sistema donde se puede (Android, compu) y, si no (iPhone), ocupa toda la pantalla con CSS.
let fs = false;
const ICON_IN = '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>';
const ICON_OUT = '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>';
function cabeceraFs() {
  const h = $("gHead").querySelector(".gq-t"), p = $("gHead").querySelector(".gq-p");
  $("gFsH").innerHTML = `<div class="gfs-t">${h ? h.innerHTML : esc(st.t)}${p ? `<span class="gfs-p">${p.innerHTML}</span>` : ""}</div><button class="btn ghost sm" type="button" id="gFsOut"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON_OUT}</svg>Salir</button>`;
  $("gFsOut").onclick = () => pantalla(false);
}
function pantalla(on, desdeAtras) {
  if (on === fs) return;
  fs = on;
  const el = $("gTec");
  el.classList.toggle("fs", on); document.body.classList.toggle("noscroll", on);
  $("gFsB").setAttribute("aria-pressed", String(on));
  $("gFsB").querySelector("span").textContent = on ? "Salir" : "Pantalla completa";
  $("gFsX").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${on ? ICON_OUT : ICON_IN}</svg>`;
  $("gFsX").setAttribute("aria-label", on ? "Salir de pantalla completa" : "Pantalla completa");
  if (on) {
    cabeceraFs();
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      try {
        const pr = req.call(el, { navigationUI: "hide" });
        if (pr && pr.then) pr.then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); }).catch(() => {});
      } catch (e) { /* queda la versión CSS */ }
    }
    history.pushState({ gfs: 1 }, "");
    if (window.__track) window.__track("grafico-pantalla-completa");
  } else {
    const fe = document.fullscreenElement || document.webkitFullscreenElement;
    if (fe) { const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (r && r.catch) r.catch(() => {}); }
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* opcional */ }
    if (!desdeAtras && history.state && history.state.gfs) history.back();
  }
}
["fullscreenchange", "webkitfullscreenchange"].forEach((ev) => document.addEventListener(ev, () => { if (!(document.fullscreenElement || document.webkitFullscreenElement) && fs) pantalla(false); }));
window.addEventListener("popstate", () => { if (fs) pantalla(false, true); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && fs) pantalla(false); });
$("gFsB").onclick = () => pantalla(!fs);
$("gFsX").onclick = () => pantalla(!fs);

// redibuja cuando llegan (o cambian) las posiciones de la cuenta
let refT = null;
function refrescar() { clearTimeout(refT); refT = setTimeout(() => { if (listo && chart && !$("p-graf").hidden) { chips(); dibujar(); } }, 300); }
// abrir un activo desde otra solapa (alertas, posiciones, asistente)
function ir(t, k = "fund") {
  t = String(t || "").toUpperCase().trim(); if (!esLocal(t) && !esAmplia(t) && esAmplia(t + ".BA")) t += ".BA";
  const b = baseCripto(t); if (b && !esLocal(t) && !esAmplia(t)) t = b;
  st.t = t; st.tv = false; st.sub = k === "tec" || k === "sim" ? k : "fund"; st.dib = null; st.dibA = null; save(); irPend = true;
  document.querySelectorAll("#gSub [data-gs]").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.gs === st.sub)));
}
window.__graf = { abrir, refrescar, ir, buscador: buscadorNumeros };
// moneda elegida: se actualizan cabecera, textos y fundamentales
document.addEventListener("prefs", (e) => {
  if (e.detail === "tema" || !listo || $("p-graf").hidden) return;
  if (e.detail === "mep" && window.PREF.mon !== "ars") return;
  if (st.sub === "fund") fundamental(); else if (st.sub === "tec" && chart) dibujar();
});
if (!$("p-graf").hidden) abrir();
