import { PUSH_KEY } from "./firebase-config.js?v=202612051436";
import { abrirFicha, barras } from "./ficha.js?v=202612051436";
// Inicio: lo que un inversor quiere ver al abrir la app, en un solo lugar.
// Mercado de hoy, tu plata hoy, tus activos que más se movieron, tu lista de seguimiento, la agenda de la
// semana (resultados y dividendos), lo último de la Cartera Nasper, noticias para vos y accesos rápidos.
// También maneja la barra de navegación de abajo (celular) y el buscador global (botón 🔍 o tecla "/").

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* opcional */ } } };
const nf = (x, d = 2) => (x == null || !isFinite(x) ? "—" : nfAR(Number(x), d, d));
const pc = (x, d = 2) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nfAR(Math.abs(x * 100), d, d) + "%");
const cls = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
const fd = (d) => String(d || "").slice(0, 10).split("-").reverse().slice(0, 2).join("/");
const CRIPTO = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "BNB", "AVAX", "DOT", "LINK", "LTC", "TRX"]);
const favs = () => { try { return JSON.parse(LS.get("graf.favs") || "[]"); } catch (e) { return []; } };
const setFavs = (a) => LS.set("graf.favs", JSON.stringify(a.slice(0, 30)));

// ---------- datos auxiliares ----------
const varDia = (s) => (s && s.length > 1 ? s[s.length - 1][1] / s[s.length - 2][1] - 1 : null);
const ult = (s) => (s && s.length ? s[s.length - 1][1] : null);
function spark(s, n = 22) {
  if (!s || s.length < 3) return "";
  const v = s.slice(-n).map((x) => x[1]), mn = Math.min(...v), mx = Math.max(...v), W = 72, H = 24;
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * W).toFixed(1)},${(H - 2 - ((y - mn) / (mx - mn || 1)) * (H - 4)).toFixed(1)}`).join(" ");
  return `<svg class="spk ${v[v.length - 1] >= v[0] ? "up" : "dn"}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
// precios de criptos en vivo (Binance, sin clave), con caché de 1 minuto
const CR = {}; let crT = 0;
async function criptos(ts) {
  const faltan = ts.filter((t) => CRIPTO.has(t));
  if (!faltan.length || Date.now() - crT < 60e3) return;
  crT = Date.now();
  try {
    const q = encodeURIComponent(JSON.stringify(faltan.map((t) => t + "USDT")));
    const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${q}`);
    if (!r.ok) return;
    (await r.json()).forEach((x) => { CR[x.symbol.replace("USDT", "")] = { p: +x.lastPrice, ch: +x.priceChangePercent / 100 }; });
    render();
  } catch (e) { /* sin conexión */ }
}
// series que no están en la base principal (lista de seguimiento): se piden a la base ampliada
const pedidas = new Set();
function pedir(ts, S) {
  const M = window.__mia; if (!M || !M.cargarSeries) return;
  const f = ts.filter((t) => !S[t] && !CRIPTO.has(t) && !pedidas.has(t)); if (!f.length) return;
  f.forEach((t) => pedidas.add(t));
  M.cargarSeries(f).then(() => render()).catch(() => {});
}

// ---------- saludo y estado del mercado ----------
// ---------- horario de Wall Street: abierto/cerrado, feriados, cierres temprano y cuánto falta ----------
const FERIADOS_NY = new Set(["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]);
window.__feriadosNY = FERIADOS_NY; // también los usa app.js para saber si hoy hay rueda
const CIERRE_TEMPRANO = new Set(["2026-11-27", "2026-12-24", "2027-11-26"]); // cierra a las 13 h de Nueva York
const partesNY = (t) => { const o = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date(t)).forEach((x) => (o[x.type] = x.value)); return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second }; };
// hora de Nueva York (día y hora del reloj de allá) → instante exacto, con el horario de verano que corresponda
const nyAUtc = (y, m, d, h, mi) => { const w = Date.UTC(y, m - 1, d, h, mi); let t = w; for (let i = 0; i < 2; i++) { const p = partesNY(t); t = w - (Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - t); } return t; };
function rueda(ahora = Date.now()) {
  const p = partesNY(ahora);
  for (let k = 0; k < 12; k++) {
    const dia = new Date(Date.UTC(p.y, p.m - 1, p.d + k)), f = dia.toISOString().slice(0, 10), w = dia.getUTCDay();
    if (w === 0 || w === 6 || FERIADOS_NY.has(f)) continue;
    const [Y, M, D] = f.split("-").map(Number), abre = nyAUtc(Y, M, D, 9, 30), cierra = nyAUtc(Y, M, D, CIERRE_TEMPRANO.has(f) ? 13 : 16, 0);
    if (ahora < abre) return { abierto: false, hasta: abre, temprano: false };
    if (ahora < cierra) return { abierto: true, hasta: cierra, temprano: CIERRE_TEMPRANO.has(f) };
  }
  return { abierto: false, hasta: null };
}
function mercadoAbierto() { return rueda().abierto; }
function faltaTxt(ms) {
  const t = Math.max(0, Math.round(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), sg = t % 60, z = (x) => String(x).padStart(2, "0");
  return d ? `${d} d ${h} h ${z(m)} min` : h ? `${h} h ${z(m)} min ${z(sg)} s` : `${m} min ${z(sg)} s`;
}
function estadoRueda() {
  const el = $("mkEstado"); if (!el) return;
  const R = rueda(), hAR = R.hasta ? new Date(R.hasta).toLocaleString((window.LOC || "es-AR"), { timeZone: "America/Argentina/Buenos_Aires", weekday: R.hasta - Date.now() > 20 * 3600e3 ? "long" : undefined, hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  el.innerHTML = `<i class="dot ${R.abierto ? "on" : ""}"></i>${R.abierto ? "Wall Street abierto" : "Wall Street cerrado"}${R.hasta ? ` · <span class="mk-reloj">${R.abierto ? "cierra" : "abre"} en <b>${faltaTxt(R.hasta - Date.now())}</b></span> <span class="mk-hora">(${hAR} h de Argentina${R.temprano ? ", cierre temprano" : ""})</span>` : ""}`;
}
setInterval(() => { if (!document.hidden && $("mkEstado") && !$("p-inicio").hidden) estadoRueda(); }, 1000);
function saludo() {
  const h = new Date().getHours();
  return h < 6 ? "Buenas noches" : h < 13 ? "Buen día" : h < 20 ? "Buenas tardes" : "Buenas noches";
}

// ---------- navegación ----------
function ir(tab, sel, sub) {
  window.__show && window.__show(tab);
  setTimeout(() => {
    const raiz = tab === "mia" ? $("dMia") : null;
    if (raiz && sub) { const b = raiz.querySelector(`[data-st="${sub}"]`); if (b) b.click(); }
    const el = sel && document.querySelector(sel);
    if (el) { const sp = el.closest("[data-sp]"); if (sp && sp.hidden && raiz) { const b = raiz.querySelector(`[data-st="${sp.dataset.sp}"]`); if (b) b.click(); } el.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }, 120);
}

// ---------- mercado EN VIVO (no se vuelve a armar en cada actualización: solo cambian los números) ----------
// · S&P 500, Nasdaq 100 y Dow Jones: widget gratuito de TradingView (se mueve en vivo).
// · Bitcoin: WebSocket público de Binance (cada segundo).
// · Dólar MEP, CCL, blue y oficial: DolarApi, cada minuto.
let vivoArmado = false, ws = null, wsT = 0, dolT = null, refDol = {};
const oscuro = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : !(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches);
function armarVivo() {
  const box = $("iniLive"); if (!box) return;
  if (!vivoArmado) {
    vivoArmado = true;
    box.innerHTML = `<section class="ini-sec"><div class="ini-h"><h2>El mercado en vivo</h2><span class="sub" id="mkEstado"></span></div>
      <div class="pm-idx" id="pmIdx">${IDX.map(([k, n, g]) => `<${g ? `button type="button" data-graf="${g}"` : "div"} class="pm-i" data-pk="${esc(k)}"><span class="pm-n">${esc(n)}<i class="pm-live" aria-hidden="true"></i></span><b class="pm-v">…</b><span class="pm-c"></span><span class="pm-s"></span></${g ? "button" : "div"}>`).join("")}</div>
      <div class="pm-grid">
        <div class="pm-card" id="pmTermo"><h3>Termómetro del mercado</h3><div class="pm-cont"><p class="sub">Esperando cotizaciones…</p></div></div>
        <div class="pm-card" id="pmSect"><h3>Sectores hoy</h3><div class="pm-cont"></div></div>
        <div class="pm-card pm-mov" id="pmMov"><h3>Los que más se mueven <span class="sub">del S&amp;P 500, hoy</span></h3><div class="pm-cont"></div></div>
      </div>
      <div class="pm-fx">
        ${[["", "Dólar MEP", "bolsa"], ["", "Dólar CCL", "contadoconliqui"], ["", "Riesgo país", "rp"]].map(([t, n, k]) => `<${t ? `button type="button" data-graf="${t}"` : `button type="button" data-irarg`} class="mk" id="mk-${k}"><span class="mk-n">${n}${k === "rp" ? "" : '<i class="mk-live" aria-hidden="true"></i>'}</span><b class="mk-v">…</b><span class="mk-c"></span></button>`).join("")}
        <button type="button" class="mk pm-brecha" id="mkBrecha" aria-haspopup="dialog"><span class="mk-n">Brecha MEP vs. oficial</span><b class="mk-v">…</b><span class="mk-c sub"></span></button>
      </div></section>`;
    box.querySelectorAll("[data-irarg]").forEach((b) => (b.onclick = () => window.__show && window.__show("arg")));
    // el VIX y la brecha abren una ficha que explica qué son y cómo leerlos
    box.querySelectorAll('[data-graf="@vix"]').forEach((b) => { b.removeAttribute("data-graf"); b.setAttribute("aria-haspopup", "dialog"); b.onclick = fichaVix; });
    $("mkBrecha").onclick = fichaBrecha;
  }
  estadoRueda();
  conectarBTC(); dolares(); pintarCinta(); pintarPulso();
}

// ---------- pulso del mercado: índices, termómetro (cuántas suben), sectores y los que más se mueven ----------
const IDX = [["^GSPC", "S&P 500", "SPY"], ["^IXIC", "Nasdaq", "QQQ"], ["^DJI", "Dow Jones", "DIA"], ["^VIX", "VIX (miedo)", "@vix"], ["BTC-USD", "Bitcoin", "BTC"]];
const SECT = [["XLK", "Tecnología"], ["XLC", "Comunicaciones"], ["XLY", "Consumo discrecional"], ["XLF", "Financieras"], ["XLV", "Salud"], ["XLI", "Industria"],
  ["XLE", "Energía"], ["XLB", "Materiales"], ["XLP", "Consumo básico"], ["XLU", "Servicios públicos"], ["XLRE", "Inmobiliario"]];
const NO_ACC = new Set(["SPY", "QQQ", "DIA", "IWM", "EEM", "EWZ", "GLD", "SLV", "XLE", "XLF", "ARKK", "IBIT", "IVV", "VOO", "SPCX"]);
const humor = (vix) => (vix == null ? null : vix < 14 ? ["Calma total", "pos"] : vix < 18 ? ["Tranquilo", "pos"] : vix < 24 ? ["Algo de nervios", "warn"] : vix < 30 ? ["Nervioso", "neg"] : ["Miedo", "neg"]);
function pintarPulso() {
  const V = window.__vivo; if (!V || !V.p || !$("pmIdx")) return;
  const P = V.p, A = V.a || {}, ch = (k) => (P[k] > 0 && A[k] > 0 ? P[k] / A[k] - 1 : null), d = window.__datos ? window.__datos() : {};
  pintarIdx(".pm-i");
  // termómetro: de todas las acciones de Wall Street que cotizan hoy, cuántas suben y cuántas bajan
  const T = Object.keys(P).filter((k) => /^[A-Z][A-Z.]{0,5}$/.test(k) && !k.endsWith(".BA")), cs = T.map(ch).filter((x) => x != null);
  const sube = cs.filter((x) => x > 0.0005).length, baja = cs.filter((x) => x < -0.0005).length, n = cs.length;
  if (n > 50) {
    const ps = sube / n, h = humor(P["^VIX"]), lectura = ps >= 0.65 ? "Día de compras: suben casi todas." : ps >= 0.55 ? "Más compradores que vendedores." : ps > 0.45 ? "Mercado dividido." : ps > 0.35 ? "Más vendedores que compradores." : "Día de ventas: bajan casi todas.";
    $("pmTermo").querySelector(".pm-cont").innerHTML = `<div class="pm-br" role="img" aria-label="${sube} suben y ${baja} bajan"><i class="up" style="width:${(ps * 100).toFixed(1)}%"></i><i class="dn" style="width:${((baja / n) * 100).toFixed(1)}%"></i></div>
      <div class="pm-brl"><span class="pos">▲ ${nf(sube, 0)} suben</span><span class="neg">${nf(baja, 0)} bajan ▼</span></div>
      <p class="pm-lec"><b>${esc(lectura)}</b>${h ? ` Humor según el VIX: <b class="${h[1]}">${esc(h[0].toLowerCase())}</b>.` : ""}</p>
      <p class="note">De ${nf(n, 0)} acciones y ETF de Wall Street.</p>`;
  }
  // sectores (ETF sectoriales del S&P 500)
  const S = SECT.map(([k, nom]) => [k, nom, ch(k)]).filter((x) => x[2] != null).sort((a, b) => b[2] - a[2]);
  if (S.length) { const mx = Math.max(...S.map((x) => Math.abs(x[2]))) || 1;
    $("pmSect").querySelector(".pm-cont").innerHTML = `<ul class="pm-sl">${S.map(([k, nom, c]) => `<li><button type="button" data-graf="${k}" class="pm-sb"><span>${esc(nom)}</span><span class="pm-st"><i class="${c >= 0 ? "up" : "dn"}" style="width:${((Math.abs(c) / mx) * 50).toFixed(1)}%"></i></span><b class="${cls(c)}">${pc(c)}</b></button></li>`).join("")}</ul>`; }
  // los que más se mueven del S&P 500 (las 500 empresas, con la variación real de hoy); mientras no está la lista,
  // las grandes de Wall Street de la base (S&P 500, S&P 400 y Nasdaq 100), sin ETF ni lo que buscó cada usuario
  moversSP(P, ch, d);
}
function fichaVix() {
  const P = (window.__vivo || {}).p || {}, v = P["^VIX"], h = humor(v);
  const E = [["Calma total", "menos de 14"], ["Tranquilo", "14 a 18"], ["Algo de nervios", "18 a 24"], ["Nervioso", "24 a 30"], ["Miedo", "30 o más"]];
  abrirFicha({
    titulo: "VIX: el índice del miedo", valor: v > 0 ? nf(v, 2) : "—", sub: h ? h[0] : "esperando la cotización",
    lectura: h ? `Hoy el mercado está <b class="${h[1]}">${esc(h[0].toLowerCase())}</b>. Cuando el VIX sube, los inversores pagan más por protegerse de caídas; suele subir cuando las acciones bajan.` : "",
    que: "Mide cuánto espera el mercado que se mueva el S&P 500 en los próximos 30 días, según los precios de las opciones. No dice si va a subir o bajar: dice cuánto nervio hay.",
    extra: `<h3>Escala</h3><ul class="an-esc">${E.map(([n, r]) => `<li class="${h && h[0] === n ? "on" : ""}"><span><b>${esc(n)}</b></span><span class="sub">${esc(r)}</span>${h && h[0] === n ? "<em>hoy</em>" : ""}</li>`).join("")}</ul>
      <p class="sub">Picos históricos: 80 en la crisis de 2008 y 82 en marzo de 2020. El promedio de largo plazo ronda 19.</p>`,
    pie: "Cotización de Yahoo Finance, con unos minutos de demora.",
  });
}
function fichaBrecha() {
  const L = window.__dolaresVivo || [], v = (c) => (L.find((x) => x.casa === c) || {}).venta, of = v("oficial");
  const D = [["Blue", "blue"], ["MEP (bolsa)", "bolsa"], ["CCL", "contadoconliqui"], ["Cripto", "cripto"], ["Tarjeta", "tarjeta"]].map(([n, c]) => [n, v(c)]).filter(([, x]) => x > 0 && of > 0);
  const mep = v("bolsa"), br = mep && of ? mep / of - 1 : null;
  abrirFicha({
    titulo: "Brecha cambiaria", valor: br != null ? pc(br) : "—", sub: "MEP contra el oficial",
    cuerpo: D.length ? `<h3>Cuánto más caro que el oficial (${"$ " + nf(of, 0)})</h3>${barras(D.map(([n, x]) => ({ l: n, v: x / of - 1, txt: pc(x / of - 1), cl: "car" })))}` : "",
    lectura: br != null ? (Math.abs(br) < 0.05 ? "La brecha es <b>chica</b>: los dólares financieros están casi al precio del oficial." : br < 0.2 ? "La brecha es <b>moderada</b>." : "La brecha es <b class=\"neg\">alta</b>: el mercado paga bastante más que el oficial.") : "",
    que: "Es la diferencia entre un dólar libre (MEP, CCL, blue) y el oficial. Una brecha alta suele mostrar desconfianza o restricciones para comprar dólares; una brecha baja, un mercado más normal.",
    extra: `<p class="sub">El MEP es el que usa la app para pasar tus CEDEAR a dólares, como tu broker.</p>`,
    pie: "Cotizaciones de DolarApi, se actualizan cada minuto.",
  });
}
// recuadros de índices (y Bitcoin, que se repinta solo con cada precio de Binance)
function pintarIdx(sel) {
  const V = window.__vivo || {}, P = V.p || {}, A = V.a || {}, ch = (k) => (P[k] > 0 && A[k] > 0 ? P[k] / A[k] - 1 : null);
  document.querySelectorAll("#pmIdx " + sel).forEach((el) => {
    const k = el.dataset.pk, enVivo = k === "BTC-USD" && CR.BTC && CR.BTC.p; // Bitcoin: al segundo (Binance) si está conectado
    const v = enVivo ? CR.BTC.p : P[k], c = enVivo ? CR.BTC.ch : ch(k); if (!(v > 0)) return;
    // lucecita verde: el mercado de ese cuadro está abierto (Bitcoin, siempre; los índices, con Wall Street abierto)
    const abierto = k === "BTC-USD" || mercadoAbierto(), dot = el.querySelector(".pm-live");
    if (dot) { dot.classList.toggle("on", abierto); el.setAttribute("title", abierto ? "En vivo" : "Mercado cerrado: último valor"); }
    // si el número cambió, un destello verde o rojo (así se ve que se mueve)
    const ant = +el.dataset.v || 0;
    if (ant > 0 && v !== ant) { el.classList.remove("flash-up", "flash-dn"); void el.offsetWidth; el.classList.add(v > ant ? "flash-up" : "flash-dn"); }
    el.dataset.v = v;
    el.querySelector(".pm-v").textContent = (k === "BTC-USD" ? "US$ " : "") + nf(v, v > 1000 ? 0 : 2);
    const e = el.querySelector(".pm-c"); e.className = "pm-c " + (k === "^VIX" ? cls(c == null ? null : -c) : cls(c)); e.textContent = c == null ? "" : (c > 0 ? "▲ " : c < 0 ? "▼ " : "") + pc(c);
    el.classList.toggle("up", k === "^VIX" ? c < 0 : c > 0); el.classList.toggle("dn", k === "^VIX" ? c > 0 : c < 0);
    if (k === "^VIX") { const h = humor(v); el.querySelector(".pm-s").textContent = h ? h[0] : ""; }
  });
}
let SP500 = null;
async function moversSP(P, ch, d) {
  if (!SP500 && window.__universo) { try { const U0 = await window.__universo(); SP500 = U0 && U0.sp500 && U0.sp500.length > 400 ? { t: U0.sp500, sp: true, nom: U0.nombres || {} } : U0 && U0.p ? { t: U0.p.filter((k) => !k.endsWith(".BA") && !NO_ACC.has(k)), sp: false, nom: U0.nombres || {} } : null; } catch (e) { SP500 = null; } }
  if (!SP500) return;
  const U = SP500.t.filter((k) => !NO_ACC.has(k) && P[k] > 0 && ch(k) != null).map((k) => [k, ch(k)]).sort((a, b) => b[1] - a[1]);
  const tit = $("pmMov") && $("pmMov").querySelector("h3 .sub"); if (tit) tit.textContent = SP500.sp ? "del S&P 500, hoy" : "grandes de Wall Street, hoy";
  const nombre = (k) => (d.nombre && d.nombre(k)) || SP500.nom[k] || "";
  if (U.length >= 20) {
    const fila = ([k, c]) => `<li><button type="button" data-graf="${esc(k)}" class="pm-mb"><b>${esc(k)}</b><span class="sub">${esc(nombre(k))}</span><b class="${cls(c)}">${c > 0 ? "▲" : "▼"} ${pc(c)}</b></button></li>`;
    $("pmMov").querySelector(".pm-cont").innerHTML = `<div class="pm-m2"><div><span class="lbl pos">Suben</span><ul>${U.slice(0, 5).filter((x) => x[1] > 0).map(fila).join("") || '<li class="sub">Ninguna sube</li>'}</ul></div><div><span class="lbl neg">Bajan</span><ul>${U.slice(-5).reverse().filter((x) => x[1] < 0).map(fila).join("") || '<li class="sub">Ninguna baja</li>'}</ul></div></div>`;
  }
}
document.addEventListener("vivo", () => pintarPulso());

// ---------- cinta de cotizaciones (se mueve de derecha a izquierda, como un teleprompter) ----------
// Dólar MEP y CCL (DolarApi), las 10 acciones más grandes, índices y commodities (Action "Precios en vivo")
// y bitcoin (Binance). Se arma una vez y solo cambian los números, así la animación no se corta.
const CINTA = [["$MEP", "Dólar MEP"], ["$CCL", "Dólar CCL"],
  ["NVDA", "NVIDIA"], ["AAPL", "Apple"], ["MSFT", "Microsoft"], ["GOOGL", "Alphabet"], ["AMZN", "Amazon"], ["META", "Meta"], ["AVGO", "Broadcom"], ["TSLA", "Tesla"], ["BRK.B", "Berkshire"], ["JPM", "JPMorgan"],
  ["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq"], ["^DJI", "Dow Jones"], ["^RUT", "Russell 2000"], ["^VIX", "VIX"],
  ["GC=F", "Oro"], ["SI=F", "Plata"], ["CL=F", "Petróleo WTI"], ["BZ=F", "Brent"], ["HG=F", "Cobre"], ["NG=F", "Gas natural"], ["BTC", "Bitcoin"]];
function cintaHTML() {
  const it = CINTA.map(([k, n]) => `<span class="ct-i" data-ck="${esc(k)}"><b>${esc(n)}</b> <span class="ct-v">…</span> <span class="ct-c"></span></span>`).join("");
  return `<div class="cinta" role="marquee" aria-label="Cotizaciones del día (tocá para frenarla)" tabindex="0"><div class="cinta-in">${it}<span aria-hidden="true" class="cinta-dup">${it}</span></div></div>`;
}
// la cinta vive debajo del encabezado, en todas las solapas: se arma una vez y se actualiza sola
function armarCinta() {
  const box = $("cintaG"); if (!box || box.firstChild) return;
  box.innerHTML = cintaHTML();
  const c = box.querySelector(".cinta");
  const pausa = () => { c.classList.toggle("pausa"); };
  c.addEventListener("click", pausa); c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pausa(); } });
  pintarCinta();
}
// dólar MEP y CCL para la cinta aunque no estés en el Inicio (cada minuto, con la app a la vista)
async function dolaresCinta() {
  if (document.hidden) return;
  try { const r = await fetch("https://dolarapi.com/v1/dolares", { cache: "no-store" }); if (r.ok) { window.__dolaresVivo = await r.json(); pintarCinta(); if (window.__prefsVivo) window.__prefsVivo(); } } catch (e) { /* sin conexión */ }
}
setTimeout(() => { armarCinta(); dolaresCinta(); }, 0);
setInterval(dolaresCinta, 60e3);
function pintarCinta() {
  const V = window.__vivo || {}, P = V.p || {}, A0 = V.a || {}, L = window.__dolaresVivo || [], d = window.__datos ? window.__datos() : {};
  const ant = (h) => { const hoy = new Date().toISOString().slice(0, 10), f = (h || []).filter(([x]) => x < hoy); return f.length ? f[f.length - 1][1] : null; };
  const val = {};
  const dol = (c) => (L.find((x) => x.casa === c) || {}).venta;
  if (dol("bolsa")) val["$MEP"] = [dol("bolsa"), ant(d.mepH), (v) => "$ " + nf(v, 0)];
  if (dol("contadoconliqui")) val["$CCL"] = [dol("contadoconliqui"), ant(d.cclH), (v) => "$ " + nf(v, 0)];
  CINTA.forEach(([k]) => { if (k[0] === "$" || k === "BTC") return; if (P[k] > 0) val[k] = [P[k], A0[k], (v) => (k[0] === "^" ? nf(v, v > 1000 ? 0 : 2) : "US$ " + nf(v, v > 1000 ? 0 : 2))]; });
  if (CR.BTC && CR.BTC.p) val.BTC = [CR.BTC.p, CR.BTC.p / (1 + (CR.BTC.ch || 0)), (v) => "US$ " + nf(v, 0)];
  else if (P["BTC-USD"]) val.BTC = [P["BTC-USD"], A0["BTC-USD"], (v) => "US$ " + nf(v, 0)];
  document.querySelectorAll(".cinta .ct-i").forEach((el) => {
    const x = val[el.dataset.ck]; if (!x) return;
    const [v, a, f] = x, ch = a ? v / a - 1 : null;
    el.querySelector(".ct-v").textContent = f(v);
    const c = el.querySelector(".ct-c"); c.className = "ct-c " + cls(ch); c.textContent = ch == null ? "" : (ch > 0 ? "▲ " : ch < 0 ? "▼ " : "") + pc(ch);
  });
  document.querySelectorAll(".cinta .ct-i").forEach((el) => { el.hidden = !val[el.dataset.ck]; });
}
document.addEventListener("vivo", () => pintarCinta());
// riesgo país (en la fila de los dólares; Bitcoin ya está arriba, en "El mercado en vivo"): el último cierre que baja el
// Action a data/argentina.json y, si responde, el dato del día de ArgentinaDatos. Que baje es bueno (verde).
let RPB = null;
async function pintarRP() {
  const el = $("mk-rp"); if (!el) return;
  if (!RPB) RPB = fetch("data/argentina.json").then((r) => (r.ok ? r.json() : null)).then((d) => (d && d.riesgo) || null).catch(() => null);
  const base = await RPB; let v = base && base.v, ch = base && base.ch != null ? base.ch : null;
  try { const r = await fetch("https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo", { cache: "no-store" }); if (r.ok) { const x = await r.json(); if (x && x.valor > 0 && base && x.fecha && String(x.fecha).slice(0, 10) > base.f) { ch = x.valor - base.v; v = x.valor; } } } catch (e) { /* queda el cierre */ }
  if (!(v > 0)) return;
  el.querySelector(".mk-v").textContent = nf(v, 0) + " pb";
  const c = el.querySelector(".mk-c"); c.className = "mk-c " + (ch == null || ch === 0 ? "" : ch < 0 ? "pos" : "neg"); c.textContent = ch == null ? "puntos básicos" : `${ch < 0 ? "▼" : ch > 0 ? "▲" : ""} ${nf(Math.abs(ch), 0)} pb`;
}
function pintarMk(k, v, ch, fmt) {
  const el = $("mk-" + k); if (!el || v == null) return;
  const b = el.querySelector(".mk-v"), prev = parseFloat(el.dataset.v || "NaN");
  b.textContent = fmt(v); el.dataset.v = v;
  const c = el.querySelector(".mk-c"); c.className = "mk-c " + cls(ch); c.textContent = ch == null ? "" : pc(ch);
  if (isFinite(prev) && prev !== v) { el.classList.remove("flash-up", "flash-dn"); void el.offsetWidth; el.classList.add(v > prev ? "flash-up" : "flash-dn"); }
}
function conectarBTC() {
  if (ws && ws.readyState <= 1) return;
  try {
    ws = new WebSocket("wss://data-stream.binance.vision/ws/btcusdt@miniTicker");
    ws.onmessage = (e) => { if (Date.now() - wsT < 1000) return; wsT = Date.now(); try { const x = JSON.parse(e.data); const c = +x.c, o = +x.o; CR.BTC = { p: c, ch: o ? c / o - 1 : null }; pintarIdx('[data-pk="BTC-USD"]'); } catch (er) { /* dato raro */ } };
    ws.onclose = () => { ws = null; if (!$("p-inicio").hidden && document.visibilityState === "visible") setTimeout(conectarBTC, 5000); };
  } catch (e) { ws = null; }
}
let dolCorre = false;
// MEP y CCL del último cierre (data/mep.json y ccl.json) si DolarApi no responde: mejor un valor viejo que "…"
function dolCierre() {
  const d = window.__datos ? window.__datos() : {};
  [["bolsa", d.mepH], ["contadoconliqui", d.cclH]].forEach(([k, h]) => {
    const el = $("mk-" + k); if (!el || !h || h.length < 2 || el.dataset.v) return;
    const v = h[h.length - 1][1], a = h[h.length - 2][1]; pintarMk(k, v, a ? v / a - 1 : null, (x) => "$ " + nf(x, 0));
    el.title = "Último cierre (el valor en vivo no respondió)";
  });
}
async function dolares() {
  clearTimeout(dolT);
  if (dolCorre || $("p-inicio").hidden || document.visibilityState !== "visible") return; // una sola consulta a la vez
  dolCorre = true;
  try {
    const r = await fetch("https://dolarapi.com/v1/dolares", { cache: "no-store" });
    if (r.ok) {
      const L = await r.json(), d = window.__datos ? window.__datos() : {};
      // referencia: cierre del día hábil anterior (para la variación)
      const ant = (h) => { const f = (h || []).filter(([x]) => { const w = new Date(x + "T12:00:00Z").getUTCDay(); return w && w !== 6 && x < new Date().toISOString().slice(0, 10); }); return f.length ? f[f.length - 1][1] : null; };
      refDol.bolsa = ant(d.mepH); refDol.contadoconliqui = ant(d.cclH);
      L.forEach((x) => { const k = x.casa; if (!$("mk-" + k) || !(x.venta > 0)) return; const ref = refDol[k]; pintarMk(k, x.venta, ref ? x.venta / ref - 1 : null, (v) => "$ " + nf(v, 0)); });
      window.__dolaresVivo = L; pintarCinta(); if (window.__prefsVivo) window.__prefsVivo();
      const mep = (L.find((x) => x.casa === "bolsa") || {}).venta, of = (L.find((x) => x.casa === "oficial") || {}).venta, br = $("mkBrecha");
      if (br && mep > 0 && of > 0) { br.querySelector(".mk-v").textContent = pc(mep / of - 1); br.querySelector(".mk-c").textContent = `oficial $ ${nf(of, 0)}`; }
    }
    else dolCierre();
  } catch (e) { dolCierre(); } // sin el servicio en vivo: el último cierre que ya tiene la app
  dolCorre = false;
  pintarRP();
  clearTimeout(dolT); dolT = setTimeout(dolares, 60e3);
}
// referencia del blue y el oficial: historia que baja la solapa Argentina
fetch("data/arg/dolares.json").then((r) => (r.ok ? r.json() : null)).then((h) => { if (!h) return; const hoy = new Date().toISOString().slice(0, 10); ["blue", "oficial"].forEach((k) => { const f = (h[k] || []).filter(([x]) => x < hoy); if (f.length) refDol[k] = f[f.length - 1][1]; }); }).catch(() => {});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !$("p-inicio").hidden) { conectarBTC(); dolares(); } else if (ws) { try { ws.close(); } catch (e) { /* ya cerrado */ } } });

// ---------- tarjetas ----------
function mercado(d) {
  const S = d.series, items = [["SPY", "S&P 500"], ["QQQ", "Nasdaq"], ["DIA", "Dow Jones"]].map(([t, n]) => ({ t, n, v: ult(S[t]), ch: varDia(S[t]), s: S[t], usd: true }));
  // el dólar repite el valor del viernes los fines de semana: se compara contra el día hábil anterior
  const habil = (h) => (h || []).filter(([f]) => { const w = new Date(f + "T12:00:00Z").getUTCDay(); return w !== 0 && w !== 6; });
  const dol = (h0, n) => { const h = habil(h0); return h.length > 1 ? { n, v: h[h.length - 1][1], ch: h[h.length - 1][1] / h[h.length - 2][1] - 1, s: h, ars: true } : null; };
  items.push(dol(d.mepH, "Dólar MEP"), dol(d.cclH, "Dólar CCL"));
  if (CR.BTC) items.push({ t: "BTC", n: "Bitcoin", v: CR.BTC.p, ch: CR.BTC.ch, usd: true });
  const tile = (x) => `<${x.t ? `button type="button" data-graf="${x.t}"` : "div"} class="mk">
      <span class="mk-n">${esc(x.n)}</span><b class="mk-v">${x.ars ? "$ " + nf(x.v, 0) : nf(x.v, x.v > 1000 ? 0 : 2)}</b>
      <span class="mk-c ${cls(x.ch)}">${pc(x.ch)}</span>${spark(x.s)}</${x.t ? "button" : "div"}>`;
  const abierto = mercadoAbierto();
  return `<section class="ini-sec"><div class="ini-h"><h2>El mercado hoy</h2><span class="sub"><i class="dot ${abierto ? "on" : ""}"></i>${abierto ? "Wall Street abierto" : "Wall Street cerrado"} · cierre del ${fd(d.hoy)}</span></div>
    <div class="mk-row">${items.filter((x) => x && x.v != null).map(tile).join("")}</div></section>`;
}

function tuPlata(d) {
  if (!d.logged) {
    return `<section class="card ini-cta"><h2>Seguí tu cartera contra el S&amp;P 500</h2>
      <p>Cargá tus CEDEAR y acciones (o importá el archivo de tu broker) y mirá tu resultado real en dólares, día a día. Gratis.</p>
      <div class="row-btns"><button type="button" class="btn primary" data-ir="mia">Crear mi cuenta gratis</button><button type="button" class="btn ghost" data-ir="mia">Ya tengo cuenta</button></div></section>`;
  }
  if (!d.nOps) {
    return `<section class="card ini-cta"><h2>Cargá tu cartera en un minuto</h2>
      <p>Bajá el archivo de movimientos de Balanz, Cocos, IOL o Bull Market e importalo: la app arma tu cartera sola, con tu saldo como en el broker.</p>
      <div class="row-btns"><button type="button" class="btn primary" data-acc="importar">Importar de mi broker</button><button type="button" class="btn ghost" data-acc="cargar">Cargar una compra a mano</button></div></section>`;
  }
  return ""; // Inicio no muestra la cartera ni el saldo del usuario: eso está solo en Mi cartera
}

function seguimiento(d) {
  const F = favs(), S = d.series;
  pedir(F, S); criptos(F);
  const fila = (t) => {
    const c = CRIPTO.has(t) ? CR[t] : null, s = S[t], px = c ? c.p : ult(s), ch = c ? c.ch : varDia(s);
    return `<li><button type="button" data-graf="${esc(t)}"><span class="lst-t"><b>${esc(t)}</b><small>${esc((d.nombre && d.nombre(t)) || (CRIPTO.has(t) ? "Cripto" : ""))}</small></span>${spark(s)}<span class="lst-v"><b>${px == null ? "…" : "US$ " + nf(px, px < 1 ? 4 : 2)}</b><small class="${cls(ch)}">${pc(ch)}</small></span></button><button type="button" class="lst-x" data-unfav="${esc(t)}" aria-label="Sacar ${esc(t)} de la lista">×</button></li>`;
  };
  const sug = ["SPY", "NVDA", "MELI", "BTC", "AAPL", "GGAL"].filter((t) => !F.includes(t));
  return `<section class="card"><div class="card-h"><h2>Tu lista de seguimiento</h2><span class="sub">${F.length ? `${F.length} ${F.length === 1 ? "activo" : "activos"}` : "lo que querés mirar de cerca"}</span></div>
    ${F.length ? `<ul class="lst">${F.map(fila).join("")}</ul>` : `<p class="sub">Sumá las acciones o criptos que querés seguir: ves su precio y cómo vienen sin buscarlas cada vez.</p>`}
    <form class="seg-add" id="segAdd"><input id="segIn" list="tickList" autocomplete="off" spellcheck="false" placeholder="Agregar: AAPL, BTC…" aria-label="Agregar a tu lista"><button class="btn sm" type="submit">Agregar</button></form>
    ${sug.length ? `<div class="seg-sug"><span class="sub">Sugeridos:</span>${sug.slice(0, 5).map((t) => `<button type="button" class="chip" data-fav="${t}">+ ${t}</button>`).join("")}</div>` : ""}</section>`;
}

function agenda(d) {
  const ev = d.cal && d.cal.ev; if (!ev) return "";
  const mias = d.mia ? d.grupos(d.mia).map((g) => g.t) : [], coco = (d.cocoMov || []).filter((e) => !e.fv).map((e) => e.t), F = favs();
  const quien = (t) => (mias.includes(t) ? "tuyo" : coco.includes(t) ? "de la Cartera Nasper" : F.includes(t) ? "en seguimiento" : "");
  const hoy = d.today, lim = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10), L = [];
  [...new Set(mias.concat(coco, F))].forEach((t) => {
    const e = ev[t]; if (!e) return;
    if (e.r && e.r >= hoy && e.r <= lim) L.push({ f: e.r, t, txt: "presenta resultados" });
    if (e.ex && e.ex >= hoy && e.ex <= lim) L.push({ f: e.ex, t, txt: `último día para cobrar el dividendo${e.div ? ` (US$ ${nf(e.div, 2)} por acción)` : ""}` });
    if (e.pago && e.pago >= hoy && e.pago <= lim && mias.includes(t)) L.push({ f: e.pago, t, txt: "paga el dividendo" });
  });
  if (!L.length) return "";
  L.sort((a, b) => (a.f < b.f ? -1 : 1));
  const dia = (f) => new Intl.DateTimeFormat((window.LOC || "es-AR"), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(f + "T12:00:00Z"));
  return `<section class="card"><div class="card-h"><h2>Agenda de las próximas semanas</h2><span class="sub">de tus activos, los de la Cartera Nasper y tu lista</span></div>
    <ul class="agd">${L.slice(0, 6).map((x) => `<li><span class="agd-f">${esc(dia(x.f))}</span><span><button type="button" class="tkl" data-fund="${esc(x.t)}">${esc(x.t)}</button> ${esc(x.txt)}${quien(x.t) ? ` <small class="sub">· ${quien(x.t)}</small>` : ""}</span></li>`).join("")}</ul></section>`;
}

// recuadro de rendimiento de la Cartera Nasper: en el año, contra el S&P 500 con las mismas fechas, y hoy
function cocoRend(d) {
  const A = d.coco; if (!A || !A.P || A.P.length < 2) return "";
  const P = A.P, B = A.B, D = A.dates, L = P.length - 1, anio = String(D[L]).slice(0, 4);
  let i0 = 0; for (let i = 0; i < D.length; i++) if (D[i] < anio + "-01-01") i0 = i; // último día del año anterior (o el inicio)
  // antes de la apertura el punto de hoy repite el cierre: "último día" es la última rueda con movimiento
  const k = L >= 2 && P[L] === P[L - 1] && B[L] === B[L - 1] ? L - 1 : L;
  const r = P[L] / P[i0] - 1, b = B[L] / B[i0] - 1, dif = r - b, hoyR = P[k] / P[k - 1] - 1, hoyB = B[k] / B[k - 1] - 1;
  const desde = i0 === 0 ? `desde que arrancó (${fd(D[0])})` : `en ${anio}`;
  const ab = new Set((A.ab || []).map((x) => x.e.t)).size, cagr = A.m && A.m.cagr != null ? A.m.cagr : null;
  return `<section class="card cr"><div class="card-h"><h2>Cartera Nasper</h2><button type="button" class="btn link" data-ir="coco">Ver la cartera ›</button></div>
    <div class="cr-g">
      <div class="cr-k"><span>Rendimiento ${esc(desde)}</span><b class="${cls(r)}">${pc(r)}</b></div>
      <div class="cr-k"><span>S&amp;P 500, mismas fechas</span><b class="${cls(b)}">${pc(b)}</b></div>
      <div class="cr-k cr-dif ${dif >= 0 ? "g" : "r"}"><span>${dif >= 0 ? "Le gana al S&amp;P 500" : "Le pierde al S&amp;P 500"}</span><b>${(dif >= 0 ? "+" : "−") + nf(Math.abs(dif * 100), 2)} pts</b></div>
    </div>
    <p class="sub cr-p">Último día: <b class="${cls(hoyR)}">${pc(hoyR)}</b> (S&amp;P ${pc(hoyB)}) · ${ab} ${ab === 1 ? "posición abierta" : "posiciones abiertas"}${cagr != null ? ` · ${pc(cagr)} anual compuesto` : ""}.</p></section>`;
}

function coco(d) {
  const M = (d.cocoMov || []).flatMap((e) => [{ f: e.f, t: e.t, txt: "compró", px: e.px }].concat(e.fv ? [{ f: e.fv, t: e.t, txt: "vendió", px: e.pv }] : [])).sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, 3);
  const ini = d.cocoInicio || "2026-11-30";
  return `<section class="card"><div class="card-h"><h2>Lo último de la Cartera Nasper</h2><button type="button" class="btn link" data-ir="coco">Ver la cartera ›</button></div>
    ${M.length ? `<ul class="agd">${M.map((x) => `<li><span class="agd-f">${fd(x.f)}</span><span>Cartera Nasper <b class="${x.txt === "compró" ? "pos" : "neg"}">${x.txt}</b> <button type="button" class="tkl" data-fund="${esc(x.t)}">${esc(x.t)}</button> a US$ ${nf(x.px)}</span></li>`).join("")}</ul>`
      : `<p class="sub">La Cartera Nasper arranca el ${fd(ini)}. Cada compra y venta aparece acá y te llega en el resumen diario por email.</p>`}</section>`;
}

function noticias(d) {
  const mias = d.mia ? d.grupos(d.mia).map((g) => g.t) : [];
  let L = d.newsFor ? d.newsFor(mias.concat(favs())).slice(0, 3) : [], tit = "Noticias de tus activos";
  if (!L.length && d.news && d.news.mercado) { L = d.news.mercado.slice(0, 3); tit = "Lo más importante del mercado"; }
  if (!L.length) return "";
  const ic = (s) => (s === "pos" ? ["▲", "pos", "Positiva"] : s === "neg" ? ["▼", "neg", "Negativa"] : ["●", "", "Neutral"]);
  return `<section class="card"><div class="card-h"><h2>${tit}</h2><button type="button" class="btn link" data-ir="news">Todas ›</button></div>
    <ul class="nwl">${L.map((n) => { const [a, c, t] = ic(n.s); const u = /^https:\/\//.test(n.u || "") ? n.u : null; return `<li><span class="nwl-s ${c}" title="${t}" aria-label="${t}">${a}</span><span>${n.t ? `<b>${esc(n.t)}</b> · ` : ""}${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.ti)}</a>` : esc(n.ti)}<small class="sub"> ${esc(n.fu || "")}${window.__hace ? " · " + esc(window.__hace(n.f || "", n.h)) : ""}</small></span></li>`; }).join("")}</ul></section>`;
}

// ---------- tasas de EE. UU.: curva del Tesoro, tasa de la Fed y 10 años - 2 años (data/tasas.json) ----------
let TASAS;
function cargarTasas() {
  if (TASAS !== undefined) return;
  TASAS = null;
  fetch("data/tasas.json?v=" + new Date().toISOString().slice(0, 10)).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.hoy) { TASAS = j; if (armado) render(); } }).catch(() => {});
}
const PLZ = { "1M": "1 mes", "3M": "3 m", "6M": "6 m", "1A": "1 año", "2A": "2", "5A": "5", "10A": "10", "30A": "30 años" };
function tasas() {
  const T = TASAS; if (!T || !T.hoy) return "";
  const n = (x, d = 2) => (x == null ? "—" : window.nfAR(x, d, d));
  const P = T.plazos, H = T.hoy, A = T.hace1a || [];
  const vals = H.concat(A).filter((v) => v != null), lo = Math.floor(Math.min(...vals) * 2) / 2 - 0.25, hi = Math.ceil(Math.max(...vals) * 2) / 2 + 0.25;
  const W = 340, Hh = 150, x = (i) => 22 + (i * (W - 44)) / (P.length - 1), y = (v) => 14 + ((hi - v) / (hi - lo || 1)) * (Hh - 40);
  const linea = (S) => S.map((v, i) => (v == null ? "" : `${i && S[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join(" ");
  const iA = P.indexOf("2A"), iB = P.indexOf("10A"), sp = H[iB] != null && H[iA] != null ? H[iB] - H[iA] : null;
  const d10 = A[iB] != null && H[iB] != null ? H[iB] - A[iB] : null;
  const S = T.spread || [];
  let spark = "";
  if (S.length > 10) {
    const sv = S.map((p) => p[1]), a = Math.min(0, ...sv), b = Math.max(0, ...sv), w = 340, h = 56, sx = (i) => (i * w) / (S.length - 1), sy = (v) => 4 + ((b - v) / (b - a || 1)) * (h - 8);
    spark = `<svg class="tas-sp" viewBox="0 0 ${w} ${h}" role="img" aria-label="10 años menos 2 años, últimos 3 años: hoy ${n(sp)} puntos"><line x1="0" x2="${w}" y1="${sy(0).toFixed(1)}" y2="${sy(0).toFixed(1)}" class="tas-0"/><path d="${S.map((p, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(" ")}" class="tas-spl"/></svg>
      <div class="tas-spx"><span>${esc(String(S[0][0]).slice(0, 4))}</span><span>hoy</span></div>`;
  }
  const curva = sp == null ? "" : sp < 0 ? `<b class="neg">Curva invertida</b>: la tasa a 2 años está por encima de la de 10. En EE. UU. eso anticipó casi todas las recesiones de los últimos 50 años, con 6 a 24 meses de demora (aunque no siempre pasó).`
    : sp < 0.5 ? `<b>Curva casi plana</b>: los plazos largos pagan apenas más que los cortos. Suele aparecer cuando el mercado espera que la economía se enfríe.`
    : `<b class="pos">Curva normal</b>: los plazos largos pagan más que los cortos, como es habitual cuando se espera crecimiento.`;
  return `<section class="card tas"><div class="card-h"><h2>Tasas de EE. UU.</h2><span class="sub">bonos del Tesoro · ${esc(String(T.fecha).split("-").reverse().join("/"))}</span></div>
    <div class="tas-k">${T.fed ? `<div><span class="lbl">Tasa de la Fed</span><b>${n(T.fed.min)} – ${n(T.fed.max)} %</b></div>` : ""}<div><span class="lbl">Bono a 10 años</span><b>${n(H[iB])} %</b>${d10 != null ? `<small>${d10 > 0 ? "+" : "−"}${n(Math.abs(d10))} en 1 año</small>` : ""}</div><div><span class="lbl">10 años − 2</span><b class="${sp < 0 ? "neg" : ""}">${sp == null ? "—" : (sp > 0 ? "+" : sp < 0 ? "−" : "") + n(Math.abs(sp))}</b><small>puntos</small></div></div>
    <svg class="tas-g" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Curva de tasas: ${P.map((p, i) => `${PLZ[p] || p} ${n(H[i])} %`).join(", ")}">
      ${A.some((v) => v != null) ? `<path d="${linea(A)}" class="tas-a"/>` : ""}<path d="${linea(H)}" class="tas-h"/>
      ${H.map((v, i) => (v == null ? "" : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" class="tas-p"/><text x="${x(i).toFixed(1)}" y="${(y(v) - 7).toFixed(1)}" class="tas-v">${n(v, 1)}</text>`)).join("")}
      ${P.map((p, i) => `<text x="${x(i).toFixed(1)}" y="${Hh - 6}" class="tas-x">${esc(PLZ[p] || p)}</text>`).join("")}
    </svg>
    <div class="legend tas-l"><span><i style="background:var(--accent)"></i>Hoy</span>${A.some((v) => v != null) ? `<span><i class="tas-li"></i>Hace 1 año</span>` : ""}</div>
    <p class="sub">${curva}</p>
    ${spark ? `<div class="tas-sh"><span class="lbl">10 años − 2 años, últimos 3 años</span>${spark}</div>` : ""}
    <p class="note">Cuánto paga EE. UU. por prestarle a cada plazo. Las tasas altas encarecen el crédito y suelen pesar sobre las acciones que crecen rápido; cuando bajan, suelen ayudarlas. Fuente: Tesoro de EE. UU. y Reserva Federal (FRED).</p></section>`;
}

function accesos(d) {
  const A = [["cargar", "Cargar una compra", "M12 5v14M5 12h14"], ["importar", "Importar de mi broker", "M12 4v11m0 0-4-4m4 4 4-4M5 20h14"], ["calc", "¿Cuánto comprar?", "M7 4h10v16H7zM9.5 8h5M9.5 12h.01M12 12h.01M14.5 12h.01M9.5 15.5h.01M12 15.5h.01M14.5 15.5h.01"], ["alerta", "Crear una alerta de precio", "M12 4a5 5 0 0 1 5 5v3l1.5 3h-13L7 12V9a5 5 0 0 1 5-5zM10 18a2 2 0 0 0 4 0"]];
  return `<section class="ini-acc" aria-label="Accesos rápidos">${A.map(([k, l, p]) => `<button type="button" data-acc="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${l}</span></button>`).join("")}</section>`;
}

function pasos(d) {
  if (LS.get("cc.pasosX") === "1") return "";
  const inst = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || LS.get("cc.instOk") === "1";
  const P = [[d.logged, "Creá tu cuenta gratis", "mia"], [d.nOps > 0, "Cargá o importá tu cartera", "importar"], [favs().length >= 3, "Sumá 3 activos a tu lista de seguimiento", "seg"], [inst, "Instalá la app en tu celular", "instalar"]];
  const hechos = P.filter((x) => x[0]).length;
  if (hechos === P.length) return "";
  return `<section class="card pasos"><div class="card-h"><h2>Primeros pasos</h2><span class="sub">${hechos} de ${P.length}</span><button type="button" class="x" id="pasosX" aria-label="Ocultar primeros pasos">×</button></div>
    <div class="pasos-bar" role="progressbar" aria-label="Primeros pasos completados" aria-valuemin="0" aria-valuemax="${P.length}" aria-valuenow="${hechos}"><i style="width:${(hechos / P.length) * 100}%"></i></div>
    <ul>${P.map(([ok, l, k]) => `<li class="${ok ? "ok" : ""}"><span class="pasos-c" aria-hidden="true">${ok ? "✓" : ""}</span>${ok ? `<span>${l}</span>` : `<button type="button" class="btn link" data-paso="${k}">${l}</button>`}</li>`).join("")}</ul></section>`;
}

// ---------- portada: lo primero que ve quien todavía no tiene cuenta ----------
function portada() {
  const F = [
    ["mia", "Tu cartera contra el S&P 500", "Saldo real como en tu broker y si le ganás al mercado.", "M4 16 9 11l4 3 7-7M15 7h5v5"],
    ["graf", "Gráficos y fundamentales", "Velas, indicadores, dibujos y los números de cada empresa.", "M4 19h16M7 15V9M12 15V5M17 15v-4"],
    ["news", "Noticias en español", "Lo que mueve al mercado, marcado positivo o negativo.", "M5 5h11v14H6.5A1.5 1.5 0 0 1 5 17.5zM16 9h3v8.5a1.5 1.5 0 0 1-3 0M8 9h5M8 12.5h5"],
    ["coco", "La Cartera Nasper", "Cada compra y venta, en vivo, con su resultado.", "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"],
  ];
  return `<section class="portada">
    <svg class="port-art" viewBox="0 0 380 150" aria-hidden="true"><path class="pa" d="M0 132 L34 120 L64 126 L98 104 L126 110 L160 82 L192 90 L226 62 L256 70 L290 42 L322 50 L356 22 L380 16 L380 150 L0 150Z"/><path class="pl" d="M0 132 L34 120 L64 126 L98 104 L126 110 L160 82 L192 90 L226 62 L256 70 L290 42 L322 50 L356 22 L380 16"/></svg>
    <h1>Tu plata en CEDEARs, clara y en dólares</h1>
    <p>Seguí tu cartera contra el S&amp;P 500 con tu saldo real (dólar MEP, CCL o pesos), gráficos como en TradingView, noticias en español y la Cartera Nasper. Gratis.</p>
    <div class="row-btns"><button type="button" class="btn primary" data-ir="mia">Empezar gratis</button><button type="button" class="btn ghost" id="verSin">Mirar sin cuenta</button></div>
    <div class="port-f">${F.map(([k, t, d, ic]) => `<button type="button" data-ir="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${t}</b><span>${d}</span></button>`).join("")}</div>
  </section>`;
}

// ---------- avisos en el celular (Web Push) ----------
const OPS = [["coco", "Cuando la Cartera Nasper compra o vende"], ["mov", "Si un activo tuyo se mueve 4 % o más en el día"], ["div", "El día antes de que corten un dividendo tuyo"], ["alerta", "Cuando se cumple una de tus alertas de precio o de TIR"], ["bonos", "El día antes de que cobres un cupón o una amortización de tus bonos"]];
const pushOk = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const iosSinInstalar = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window.matchMedia && matchMedia("(display-mode: standalone)").matches) && navigator.standalone !== true;
const pushK = () => "cc.push." + ((window.__auth && window.__auth.uid) || "");
const pushOps = () => { try { return Object.assign({ coco: true, mov: true, div: true, alerta: true, bonos: true }, JSON.parse(LS.get(pushK() + ".op") || "{}")); } catch (e) { return { coco: true, mov: true, div: true, alerta: true, bonos: true }; } };
const b64u = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...b].map((c) => c.charCodeAt(0))); };
function pushDoc(sub, d) {
  const j = sub.toJSON(), uid = (window.__auth && window.__auth.uid) || "";
  let al = []; try { al = JSON.parse(LS.get("cc.palert." + uid) || "[]").slice(0, 30).map((a) => ({ t: String(a.t), c: a.c === "<" ? "<" : ">", p: +a.p, ...(a.tir != null ? { tir: +a.tir } : {}) })); } catch (e) { /* sin alertas */ }
  // tus bonos y ON (solapa Argentina → Tus bonos): van primero, así el aviso de cobro los tiene siempre
  let bon = []; try { bon = (JSON.parse(LS.get("cc.bonos." + uid) || "[]") || []).map((b) => String(b.t)); } catch (e) { /* sin bonos */ }
  const tk = [...new Set(bon.concat(d && d.mia ? d.grupos(d.mia).map((g) => g.t) : []).concat(favs()))].filter((t) => /^[A-Z0-9.\-]{1,12}$/.test(t)).slice(0, 60);
  return { sub: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, op: pushOps(), tickers: tk, alertas: al, ts: new Date().toISOString().slice(0, 10) };
}
async function activarPush(d) {
  const msg = $("avMsg");
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { msg.textContent = "No diste permiso para los avisos. Podés habilitarlo en los ajustes del navegador, en Notificaciones."; return false; }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(PUSH_KEY) }));
    await window.__auth.savePush(pushDoc(sub, d));
    LS.set(pushK(), "1"); window.__vib && window.__vib([20, 50, 20]);
    msg.textContent = "Listo: te vamos a avisar en este celular."; return true;
  } catch (e) { msg.textContent = "No se pudieron activar los avisos: " + (e.code || e.message || e) + ". Si sigue, avisanos desde Ayuda."; return false; }
}
async function desactivarPush() {
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* ya no estaba */ }
  try { await window.__auth.delPush(); } catch (e) { /* sin conexión */ }
  LS.set(pushK(), "");
}
// mantiene al día los activos y alertas de la suscripción (una vez por día como mucho)
async function sincPush(d) {
  if (!LS.get(pushK()) || !pushOk() || LS.get(pushK() + ".sinc") === new Date().toISOString().slice(0, 10)) return;
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (!sub) { LS.set(pushK(), ""); return; } await window.__auth.savePush(pushDoc(sub, d)); LS.set(pushK() + ".sinc", new Date().toISOString().slice(0, 10)); } catch (e) { /* se reintenta otro día */ }
}
// vuelve a guardar la suscripción ya (al cargar bonos o una alerta de TIR)
window.__pushResinc = () => { LS.set(pushK() + ".sinc", ""); return sincPush(window.__datos ? window.__datos() : null); };
window.__pushActivo = () => !!LS.get(pushK());
function avisos(d) {
  if (!d.logged || !window.__auth || !window.__auth.savePush) return "";
  if (!pushOk()) return "";
  const on = !!LS.get(pushK()), ops = pushOps();
  return `<section class="card av-card"><div class="card-h"><h2>Avisos en tu celular</h2>
      <label class="pref-sw av-sw"><span class="sr">Activar avisos</span><input type="checkbox" id="avOn" role="switch" ${on ? "checked" : ""}><i aria-hidden="true"></i></label></div>
    ${iosSinInstalar() ? `<p class="sub">En iPhone los avisos funcionan con la app instalada: tocá Compartir → "Agregar a pantalla de inicio" y abrila desde el ícono.</p>` : `<p class="sub">${on ? "Te avisamos aunque tengas la app cerrada." : "Activalos y enterate al momento, aunque tengas la app cerrada."}</p>`}
    <ul class="av-ops">${OPS.map(([k, l]) => `<li><label class="chk"><input type="checkbox" data-avop="${k}" ${ops[k] ? "checked" : ""} ${on ? "" : "disabled"}> ${l}</label></li>`).join("")}</ul>
    <p class="msg" id="avMsg" aria-live="polite"></p></section>`;
}
function cablearAvisos(d) {
  const sw = $("avOn"); if (!sw) return;
  sw.onchange = async () => {
    sw.disabled = true;
    if (sw.checked) { if (!(await activarPush(d))) sw.checked = false; } else { await desactivarPush(); $("avMsg").textContent = "Avisos desactivados."; }
    sw.disabled = false; document.querySelectorAll("[data-avop]").forEach((c) => (c.disabled = !sw.checked));
  };
  document.querySelectorAll("[data-avop]").forEach((c) => (c.onchange = async () => {
    const o = pushOps(); o[c.dataset.avop] = c.checked; LS.set(pushK() + ".op", JSON.stringify(o)); LS.set(pushK() + ".sinc", "");
    await sincPush(d); $("avMsg").textContent = "Guardado.";
  }));
  sincPush(d);
}

// ---------- recorrido guiado: la primera vez que alguien entra con su cuenta ----------
function recorrido() {
  const uid = (window.__auth && window.__auth.uid) || ""; if (!uid || LS.get("cc.tour." + uid)) return;
  LS.set("cc.tour." + uid, "1");
  const P = [
    ["Tu cartera, en dólares y contra el S&P 500", "Importá el archivo de movimientos de tu broker (Balanz, Cocos, IOL, Bull Market) o cargá tus compras a mano. Ves tu saldo como en el broker y si le ganás al mercado.", "M4 16 9 11l4 3 7-7M15 7h5v5", "Importar ahora", () => accion("importar")],
    ["Todo el mercado a mano", "Inicio te muestra el mercado de hoy, tus activos, tu lista de seguimiento y los dividendos que vas a cobrar. En Argentina tenés dólares, riesgo país, Merval y bonos.", "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z", null, null],
    ["Buscá cualquier cosa", "Con la lupa de arriba (o la tecla /) encontrás una acción, una cripto o lo que quieras hacer: importar, calcular cuánto comprar, crear una alerta…", "M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM16 16l4.5 4.5", null, null],
  ];
  let k = 0;
  const dlg = document.createElement("dialog"); dlg.className = "gcfg tour"; dlg.setAttribute("aria-label", "Bienvenida");
  const pintar = () => {
    const [t, d, ic, acc] = P[k];
    dlg.innerHTML = `<div class="gcfg-in"><div class="tour-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h2>${t}</h2><p>${d}</p><div class="tour-dots" aria-hidden="true">${P.map((_, i) => `<i class="${i === k ? "on" : ""}"></i>`).join("")}</div>
      <div class="row-btns">${k < P.length - 1 ? `<button type="button" class="btn primary" data-t="sig">Siguiente</button>` : `<button type="button" class="btn primary" data-t="fin">Empezar</button>`}${acc ? `<button type="button" class="btn ghost" data-t="acc">${acc}</button>` : ""}<button type="button" class="btn link" data-t="fin">Saltear</button></div></div>`;
    dlg.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { const a = b.dataset.t; if (a === "sig") { k++; pintar(); window.__vib && window.__vib(8); } else { dlg.close(); dlg.remove(); if (a === "acc") P[k][4](); } }));
  };
  document.body.appendChild(dlg); pintar(); dlg.showModal();
}

// ---------- armado ----------
let armado = false;
function render() {
  const box = $("ini"); if (!box || $("p-inicio").hidden) return;
  const d = window.__datos ? window.__datos() : null;
  if (!d || !d.listo) {
    // mientras bajan los precios: la portada (o el saludo) ya se ve, y se reserva el lugar para que nada salte
    const conCuenta = (d && d.logged) || (() => { try { return Object.keys(localStorage).some((k) => k.startsWith("firebase:authUser:")); } catch (e) { return false; } })();
    const top = $("iniTop");
    if (conCuenta && !top.querySelector(".ini-top")) top.innerHTML = `<div class="ini-top"><h1>${saludo()}</h1><p class="sub">Cargando…</p></div>`;
    else if (!conCuenta && !top.querySelector(".portada")) top.innerHTML = portada();
    if (!top._cab) { cablear(top); top._cab = true; }
    box.innerHTML = `<div class="ini-sk" aria-hidden="true"><i></i><i></i><i></i></div><p class="sub">Cargando el mercado…</p>`; armarVivo(); return;
  }
  const fecha = new Intl.DateTimeFormat((window.LOC || "es-AR"), { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  $("iniTop").innerHTML = d.logged ? `<div class="ini-top"><h1>${saludo()}</h1><p class="sub">${fecha}</p></div>` : portada();
  cablear($("iniTop")); $("iniTop")._cab = true;
  armarVivo();
  cargarTasas();
  box.innerHTML = `<div class="ini-grid"><div class="ini-col">${cocoRend(d)}${d.logged ? tuPlata(d) : ""}${seguimiento(d)}</div>
    <div class="ini-col">${accesos(d)}${pasos(d)}${avisos(d)}${agenda(d)}${tasas()}${coco(d)}${noticias(d)}</div></div>`;
  cablear(box);
  cablearAvisos(d);
  armado = true;
  if (d.logged) setTimeout(recorrido, 600);
}
function accion(k) {
  if (k === "cargar") ir("mia", "#addCard", "more");
  else if (k === "importar") ir("mia", "#impSec", "more");
  else if (k === "calc") ir("graf", "#gCalc");
  else if (k === "alerta") ir("mia", '#dMia [data-k="palert"]');
  else if (k === "instalar") { const b = $("instMenu") || $("instGo"); if (b) b.click(); }
  else if (k === "seg") { const i = $("segIn"); if (i) { i.focus(); i.scrollIntoView({ block: "center" }); } }
  else if (k === "mia") ir("mia");
}
function cablear(box) {
  box.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => ir(b.dataset.ir)));
  box.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => accion(b.dataset.acc)));
  box.querySelectorAll("[data-paso]").forEach((b) => (b.onclick = () => accion(b.dataset.paso)));
  box.querySelectorAll("[data-fav]").forEach((b) => (b.onclick = () => { setFavs([b.dataset.fav].concat(favs().filter((x) => x !== b.dataset.fav))); render(); }));
  box.querySelectorAll("[data-unfav]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); setFavs(favs().filter((x) => x !== b.dataset.unfav)); render(); }));
  const vs = $("verSin"); if (vs) vs.onclick = () => { $("iniLive").scrollIntoView({ behavior: "smooth", block: "start" }); try { window.goatcounter && window.goatcounter.count && window.goatcounter.count({ path: "mirar-sin-cuenta", title: "mirar-sin-cuenta", event: true }); } catch (e) { /* opcional */ } };
  const x = $("pasosX"); if (x) x.onclick = () => { LS.set("cc.pasosX", "1"); render(); };
  const f = $("segAdd");
  if (f) f.onsubmit = (e) => {
    e.preventDefault();
    const t = String($("segIn").value || "").toUpperCase().trim().replace(/USDT?$/, "");
    if (!/^[A-Z0-9][A-Z0-9.\-]{0,11}$/.test(t)) { $("segIn").setCustomValidity("Escribí un ticker, por ejemplo AAPL o BTC."); $("segIn").reportValidity(); return; }
    $("segIn").setCustomValidity("");
    setFavs([t].concat(favs().filter((x) => x !== t))); render();
  };
}
window.__inicio = render;
window.addEventListener("appinstalled", () => LS.set("cc.instOk", "1"));
document.addEventListener("prefs", () => { if (armado) render(); });

// ---------- barra de navegación de abajo ----------
document.querySelectorAll("[data-bnav]").forEach((b) => (b.onclick = () => window.__show && window.__show(b.dataset.bnav)));

// ---------- buscador global ----------
const enGraf = (k) => window.__irA && window.__irA(LS.get("graf.t") || "SPY", k);
const ACCIONES = [
  ["Buscar acciones por números", "buscador screener filtrar baratas dividendos crecen per analistas directivos", () => { enGraf("fund"); const go = (n) => (window.__graf && window.__graf.buscador ? window.__graf.buscador() : n > 0 && setTimeout(() => go(n - 1), 200)); go(40); }],
  ["Simulador: ¿cuánto tendría hoy?", "simulador backtest estrategia aporte mensual cuanto tendria probar", () => enGraf("sim")],
  ["Tasas de EE. UU.", "tasas bonos tesoro fed reserva federal curva recesion", () => ir("inicio", ".tas")],
  ["Cargar una compra", "cargar compra agregar operación manual", () => accion("cargar")],
  ["Importar los movimientos de mi broker", "importar balanz cocos iol bull market excel csv archivo", () => accion("importar")],
  ["Calculadora: cuánto comprar", "calculadora posición riesgo stop cuánto comprar", () => accion("calc")],
  ["Crear una alerta de precio", "alerta aviso precio", () => accion("alerta")],
  ["Ver Mi cartera", "mi cartera saldo resultado", () => ir("mia")],
  ["Riesgo de mi cartera", "riesgo var beta volatilidad diversificación", () => ir("mia", '#dMia [data-k="riesgo"]')],
  ["Noticias", "noticias diario resumen", () => ir("news")],
  ["Cartera Nasper", "coco cartera modelo", () => ir("coco")],
  ["Ver en pesos / dólar MEP / CCL", "moneda pesos dólar mep ccl ajustes", () => { $("prefBtn").click(); }],
  ["Modo día o noche", "tema claro oscuro día noche", () => { $("prefBtn").click(); }],
  ["Instalar la app", "instalar app celular", () => accion("instalar")],
  ["Ayuda y soporte", "ayuda soporte contacto problema", () => $("helpOpen").click()],
];
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function indice() {
  const vistos = new Map();
  ["tickList", "gList"].forEach((id) => { const dl = $(id); if (dl) dl.querySelectorAll("option").forEach((o) => { if (!vistos.has(o.value)) vistos.set(o.value, o.textContent || o.label || ""); }); });
  ["BTC", "ETH", "SOL", "XRP", "DOGE"].forEach((t) => vistos.has(t) || vistos.set(t, "Cripto"));
  // todas las empresas de la base ampliada (~2.900), así "Globant" encuentra GLOB aunque no se haya abierto Gráficos
  Object.entries((UNIV && UNIV.nombres) || {}).forEach(([t, nm]) => vistos.has(t) || vistos.set(t, nm || ""));
  return [...vistos.entries()];
}
let SEL = 0, RES = [], UNIV = null;
function buscar(q) {
  const n = norm(q).trim(), ul = $("buscaR");
  const T = indice(), up = q.toUpperCase().trim();
  const tk = !n ? favs().map((t) => [t, "En tu lista"]) : T.filter(([t, nm]) => t.startsWith(up) || norm(nm).includes(n)).sort((a, b) => (a[0] === up ? -1 : b[0] === up ? 1 : a[0].length - b[0].length)).slice(0, 7);
  const ac = !n ? ACCIONES.slice(0, 4) : ACCIONES.filter(([l, k]) => norm(l + " " + k).includes(n)).slice(0, 4);
  RES = tk.map(([t, nm]) => ({ l: t, s: nm, f: () => window.__irA && window.__irA(t, "tec") })).concat(ac.map(([l, , f]) => ({ l, s: "", f, a: true })));
  if (up && !tk.length && !ac.length && /^[A-Z0-9.\-]{1,10}$/.test(up)) RES.push({ l: up, s: "Ver el gráfico", f: () => window.__irA && window.__irA(up, "tec") });
  SEL = 0;
  ul.innerHTML = RES.length ? RES.map((r, i) => `<li role="option" id="br${i}" aria-selected="${i === SEL}" data-i="${i}" class="${r.a ? "acc" : ""}"><b>${esc(r.l)}</b>${r.s ? `<span>${esc(r.s)}</span>` : ""}</li>`).join("") : `<li class="vacio">No encontré nada con "${esc(q)}". Probá con el ticker (por ejemplo AAPL).</li>`;
  ul.querySelectorAll("[data-i]").forEach((li) => (li.onclick = () => elegir(+li.dataset.i)));
}
function elegir(i) { const r = RES[i]; if (!r) return; $("busca").close(); r.f(); }
function abrirBusca() {
  const dlg = $("busca"); if (!dlg || dlg.open) return;
  dlg.showModal(); const i = $("buscaIn"); i.value = ""; buscar(""); i.focus();
  if (!UNIV && window.__universo) window.__universo().then((U) => { UNIV = U || null; if (dlg.open && i.value) buscar(i.value); }).catch(() => {});
}
(function () {
  const dlg = $("busca"), i = $("buscaIn"); if (!dlg) return;
  $("buscaBtn").onclick = abrirBusca;
  dlg.querySelector(".busca-x").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  i.oninput = () => buscar(i.value);
  i.onkeydown = (e) => {
    const lis = [...$("buscaR").querySelectorAll("[data-i]")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); SEL = (SEL + (e.key === "ArrowDown" ? 1 : -1) + lis.length) % Math.max(1, lis.length); lis.forEach((li, k) => li.setAttribute("aria-selected", String(k === SEL))); if (lis[SEL]) { i.setAttribute("aria-activedescendant", lis[SEL].id); lis[SEL].scrollIntoView({ block: "nearest" }); } }
    else if (e.key === "Enter") { e.preventDefault(); elegir(SEL); }
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") && !document.querySelector("dialog[open]")) { e.preventDefault(); abrirBusca(); }
  });
})();
if (!$("p-inicio").hidden) render();
