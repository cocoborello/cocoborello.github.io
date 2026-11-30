// Asistente flotante: responde sobre tu cartera, la Cartera Coco, el mercado y los conceptos de la app.
// Calcula todo en tu celular con los datos de la app (no envía tu cartera a ningún servidor).
import { eventos } from "./pro.js?v=202611300217";
import { puntaje } from "./fundamental.js?v=202611300217";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 1) => Number(x).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = (x, d = 1) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x * 100), d) + "%");
const pu = (x, d = 1) => (x == null || !isFinite(x) ? "—" : nf(x * 100, d) + "%");
const cl = (x) => (x == null ? "" : x >= 0 ? "pos" : "neg");
const fd = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const plata = (x, signo) => (window.money ? window.money(x, 2, { signo }) : "US$ " + nf(x, 2));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const NOREC = `<p class="as-n">Es información para analizar, no una recomendación de compra o venta.</p>`;

const PRESETS = [
  ["resumen", "Haceme un resumen de mi cartera"],
  ["extremos", "¿Cuáles son mis mejores y peores posiciones?"],
  ["riesgo", "¿Qué tan diversificada y riesgosa está?"],
  ["vscoco", "¿Cómo voy contra la Cartera Coco?"],
  ["mercado", "¿Qué pasó hoy en el mercado?"],
  ["noticias", "Noticias de mis activos"],
  ["dividendos", "¿Cuánto cobré de dividendos?"],
  ["agenda", "¿Qué eventos se vienen?"],
  ["glosario", "¿Qué es el ratio de Sharpe?"],
];

// ---------- glosario ----------
const GLOS = [
  [/sharpe/, "Ratio de Sharpe", "Mide cuánta ganancia obtuviste por cada unidad de riesgo (volatilidad), por encima de una tasa libre de riesgo. Más de 1 es bueno; más de 2, muy bueno; menos de 0, el riesgo no fue compensado."],
  [/sortino/, "Ratio de Sortino", "Como el Sharpe, pero solo cuenta la volatilidad de las caídas. Premia a las carteras que suben fuerte y caen poco."],
  [/\bbeta\b/, "Beta", "Cuánto se mueve tu cartera cuando se mueve el S&P 500. Beta 1 = igual que el mercado; 1,3 = un 30 % más movida; 0,7 = más tranquila."],
  [/\balfa\b|\balpha\b/, "Alfa", "La ganancia extra (o faltante) contra lo que se esperaba por el riesgo de mercado que tomaste (beta). Alfa positivo = le ganaste al mercado ajustando por riesgo."],
  [/drawdown|caida maxima/, "Caída máxima (drawdown)", "La peor caída desde un máximo hasta un mínimo posterior. Muestra cuánto llegaste a perder en el peor momento."],
  [/volatilidad/, "Volatilidad", "Cuánto varía el valor de la cartera, anualizado. Más volatilidad = movimientos más bruscos, para arriba y para abajo."],
  [/twr|ponderado en el tiempo/, "Rendimiento ponderado en el tiempo (TWR)", "Mide el rendimiento sin que lo distorsionen los aportes y retiros de dinero. Es el estándar de la industria para comparar carteras."],
  [/calmar/, "Ratio de Calmar", "Rendimiento anual dividido la caída máxima. Cuanto más alto, mejor premiada estuvo cada caída."],
  [/p\/?e\b|\bper\b|precio ?\/ ?ganancia/, "P/E (precio / ganancia)", "Cuántos años de ganancias pagás al precio actual. Menos de 15 suele considerarse barato y más de 35, caro, aunque depende del sector y del crecimiento."],
  [/\broe\b/, "ROE", "Retorno sobre el patrimonio: cuánto gana la empresa por cada dólar de los accionistas. Más de 15 % es muy bueno."],
  [/ebitda/, "EBITDA", "Ganancia operativa antes de intereses, impuestos, depreciaciones y amortizaciones. Sirve para comparar el negocio sin el efecto de la deuda ni la contabilidad."],
  [/cedear/, "CEDEAR", "Certificado que se opera en Argentina y representa acciones del exterior. Cada CEDEAR equivale a una fracción de la acción (el ratio), y su precio en pesos sigue al de EE. UU. y al dólar."],
  [/\bmep\b/, "Dólar MEP", "El dólar que surge de comprar un bono en pesos y venderlo en dólares. Es el que usa la app para pasar montos a pesos."],
  [/fibonacci/, "Fibonacci", "Niveles (23,6 %, 38,2 %, 50 %, 61,8 %…) entre un mínimo y un máximo donde el precio suele frenar o rebotar. La app los detecta solos en Gráficos."],
  [/elliott/, "Ondas de Elliott", "Teoría que divide las tendencias en 5 ondas a favor y 3 correcciones. La app marca automáticamente el conteo más probable."],
  [/rsi/, "RSI", "Indicador de 0 a 100 que mide la fuerza de las subas y bajas recientes. Más de 70 suele indicar sobrecompra; menos de 30, sobreventa."],
  [/macd/, "MACD", "Diferencia entre dos medias móviles exponenciales. Cuando cruza su línea de señal hacia arriba se considera una señal alcista."],
  [/dividend.*yield|rendimiento por dividendo/, "Rendimiento por dividendo", "Dividendos anuales divididos el precio de la acción. Un 3 % significa que cobrás 3 dólares al año por cada 100 invertidos."],
];

// ---------- respuestas ----------
function sinCartera(d) {
  if (!d.logged) return `<p>Para analizar tu cartera, entrá en <b>Mi cartera</b> con Google o tu email y cargá tus compras (o importá el archivo de tu broker).</p><p class="as-a"><button type="button" data-ir="mia">Ir a Mi cartera</button></p>`;
  return `<p>Todavía no cargaste compras en <b>Mi cartera</b>. Agregalas a mano o importá el archivo de tu broker y vuelvo a analizarla.</p><p class="as-a"><button type="button" data-ir="mia">Cargar compras</button></p>`;
}
const okMia = (d) => d.mia && d.mia.E && d.mia.E.length;
const tk = (t) => `<button type="button" class="as-tk" data-fund="${esc(t)}">${esc(t)}</button>`;

function resumen(d) {
  if (!okMia(d)) return sinCartera(d);
  const A = d.mia, M = A.m || {}, G = d.grupos(A), $p = d.plata(A), al = d.alertas(A);
  const sobre = M.total != null && M.totalB != null ? M.total - M.totalB : null;
  let h = `<p><b>Resumen de tu cartera</b> al ${fd(d.hoy)}:</p><ul>`;
  h += `<li>Rendimiento ${d.divon ? "con dividendos" : "solo precio"}: <b class="${cl(M.total)}">${pc(M.total)}</b> contra <b>${pc(M.totalB)}</b> del S&P 500 en las mismas fechas${sobre != null ? ` (<b class="${cl(sobre)}">${sobre >= 0 ? "le ganás" : "le perdés"} por ${nf(Math.abs(sobre * 100))} pts</b>)` : ""}.</li>`;
  if ($p) h += `<li>Valor de mercado <b>${plata($p.val)}</b>, invertido <b>${plata($p.cost)}</b>: ganancia no realizada <b class="${cl($p.val - $p.cost)}">${plata($p.val - $p.cost, true)}</b>${$p.real ? ` y realizada <b class="${cl($p.real)}">${plata($p.real, true)}</b>` : ""}.</li>`;
  h += `<li><b>${G.length}</b> ${G.length === 1 ? "posición abierta" : "posiciones abiertas"}${G.length ? `; la de mayor peso es ${tk(G[0].t)} (${pu(G[0].w)})` : ""}.</li>`;
  if (M.bestPos && M.worstPos && M.bestPos !== M.worstPos) h += `<li>Mejor: ${tk(M.bestPos.e.t)} <b class="${cl(M.bestPos.c.r)}">${pc(M.bestPos.c.r)}</b> · peor: ${tk(M.worstPos.e.t)} <b class="${cl(M.worstPos.c.r)}">${pc(M.worstPos.c.r)}</b>.</li>`;
  if (M.vol != null) h += `<li>Riesgo: volatilidad <b>${pu(M.vol)}</b> (S&P ${pu(M.volB)}), caída máxima <b class="neg">${pc(M.mdd)}</b>${M.beta != null ? `, beta <b>${nf(M.beta, 2)}</b>` : ""}.</li>`;
  else h += `<li>Las métricas de riesgo aparecen con al menos 20 ruedas de historia.</li>`;
  if (al.length) h += `<li>Alertas: ${al.map((a) => a.t).join(" · ")}</li>`;
  h += `</ul>`;
  h += `<p>${lectura(M, G)}</p>` + NOREC;
  return h;
}
function lectura(M, G) {
  const p = [];
  if (M.total != null && M.totalB != null) p.push(M.total >= M.totalB ? "Vas por encima del S&P 500" : "Por ahora vas por debajo del S&P 500");
  if (M.beta != null) p.push(M.beta > 1.15 ? "con más riesgo que el mercado (beta alta)" : M.beta < 0.85 ? "con menos riesgo que el mercado" : "con un riesgo parecido al del mercado");
  if (G.length && G[0].w > 0.35) p.push(`y con mucha concentración en ${G[0].t} (${pu(G[0].w, 0)} del total)`);
  return p.length ? `<b>En una línea:</b> ${p.join(" ")}.` : "";
}
function extremos(d) {
  if (!okMia(d)) return sinCartera(d);
  const G = d.grupos(d.mia).filter((g) => g.r != null).sort((a, b) => b.r - a.r);
  if (!G.length) return "<p>Todavía no hay precios para calcular el resultado de tus posiciones.</p>";
  const fila = (g) => `<li>${tk(g.t)} <b class="${cl(g.r)}">${pc(g.r)}</b> <span class="as-s">S&P mismo período ${pc(g.rs)}</span></li>`;
  const top = G.slice(0, 3), bot = G.slice(-3).reverse().filter((g) => !top.includes(g));
  return `<p><b>Mejores posiciones abiertas</b></p><ul>${top.map(fila).join("")}</ul>` + (bot.length ? `<p><b>Las más flojas</b></p><ul>${bot.map(fila).join("")}</ul>` : "") +
    `<p class="as-s">Tocá un ticker para ver su análisis fundamental.</p>`;
}
function riesgo(d) {
  if (!okMia(d)) return sinCartera(d);
  const A = d.mia, M = A.m || {}, G = d.grupos(A);
  const sec = {}; G.forEach((g) => { const s = d.sect[g.t] || "Otros"; sec[s] = (sec[s] || 0) + g.w; });
  const S = Object.entries(sec).sort((a, b) => b[1] - a[1]), top3 = G.slice(0, 3).reduce((s, g) => s + g.w, 0);
  let h = `<p><b>Diversificación</b></p><ul><li><b>${G.length}</b> posiciones; equivale a tener <b>${M.effN != null ? nf(M.effN, 1) : "—"}</b> posiciones del mismo peso.</li>`;
  if (G.length) h += `<li>La mayor es ${tk(G[0].t)} con <b>${pu(G[0].w)}</b>; las 3 mayores suman <b>${pu(top3)}</b>.</li>`;
  if (S.length) h += `<li>Sectores: ${S.slice(0, 4).map(([s, w]) => `${esc(s)} ${pu(w, 0)}`).join(" · ")}.</li>`;
  h += `</ul><p><b>Riesgo</b></p><ul>`;
  h += M.vol != null ? `<li>Volatilidad anual <b>${pu(M.vol)}</b> (S&P ${pu(M.volB)}).</li><li>Caída máxima <b class="neg">${pc(M.mdd)}</b> (S&P ${pc(M.mddB)}); hoy estás ${pc(M.curdd)} desde el máximo.</li>${M.beta != null ? `<li>Beta <b>${nf(M.beta, 2)}</b>: ${M.beta > 1.15 ? "tu cartera amplifica los movimientos del mercado" : M.beta < 0.85 ? "tu cartera se mueve menos que el mercado" : "se mueve parecido al mercado"}.</li>` : ""}${M.sharpe != null ? `<li>Sharpe <b>${nf(M.sharpe, 2)}</b> (S&P ${M.sharpeB != null ? nf(M.sharpeB, 2) : "—"}).</li>` : ""}`
    : `<li>Las métricas de riesgo aparecen con al menos 20 ruedas de historia.</li>`;
  h += `</ul>`;
  const obs = [];
  if (G.length && G[0].w > 0.3) obs.push(`una sola posición pesa más del 30 %`);
  if (S.length && S[0][1] > 0.5) obs.push(`más de la mitad está en ${esc(S[0][0])}`);
  if (G.length < 5) obs.push(`con menos de 5 posiciones, cada una mueve mucho el resultado`);
  if (obs.length) h += `<p><b>Para tener en cuenta:</b> ${obs.join("; ")}.</p>`;
  return h + NOREC;
}
function vscoco(d) {
  if (!okMia(d)) return sinCartera(d);
  const C = d.coco;
  if (!C || !C.E || !C.E.length) return `<p>La Cartera Coco arranca el 1/12/2026: cuando tenga sus primeras compras te muestro la comparación. Mientras tanto, tu cartera va <b class="${cl(d.mia.m.total)}">${pc(d.mia.m.total)}</b> contra <b>${pc(d.mia.m.totalB)}</b> del S&P 500.</p>`;
  const a = d.mia.m, b = C.m;
  return `<p><b>Mi cartera vs Cartera Coco</b> (cada una desde su inicio):</p><ul><li>Mi cartera: <b class="${cl(a.total)}">${pc(a.total)}</b> · S&P mismas fechas ${pc(a.totalB)}</li><li>Cartera Coco: <b class="${cl(b.total)}">${pc(b.total)}</b> · S&P mismas fechas ${pc(b.totalB)}</li>${a.vol != null && b.vol != null ? `<li>Volatilidad: ${pu(a.vol)} vs ${pu(b.vol)}</li>` : ""}${a.sharpe != null && b.sharpe != null ? `<li>Sharpe: ${nf(a.sharpe, 2)} vs ${nf(b.sharpe, 2)}</li>` : ""}</ul>
    <p class="as-s">La comparación exacta en el mismo período está en Mi cartera → Análisis.</p>`;
}
function mercado(d) {
  const R = d.res;
  if (!R || !R.resumen || !R.resumen.length) return "<p>El resumen del mercado se publica cada día hábil a la noche. Todavía no hay uno disponible.</p>";
  let h = `<p><b>${esc(R.titulo || "El mercado hoy")}</b> <span class="as-s">${fd(R.fecha)}</span></p>` + R.resumen.slice(0, 3).map((p) => `<p>${esc(p)}</p>`).join("");
  if (R.claves && R.claves.length) h += `<ul>${R.claves.slice(0, 4).map((c) => `<li>${esc(typeof c === "string" ? c : c.t || c.texto || "")}</li>`).join("")}</ul>`;
  return h + `<p class="as-a"><button type="button" data-ir="news">Ver todas las noticias</button></p>`;
}
function noticias(d) {
  if (!okMia(d)) return sinCartera(d);
  const ts = d.grupos(d.mia).map((g) => g.t), L = d.newsFor(ts).slice(0, 5);
  if (!L.length) return "<p>No hay noticias nuevas de tus empresas en los últimos días.</p>";
  return `<p><b>Lo último de tus activos</b></p><ul>${L.map((n) => `<li>${tk(n.t)} <span class="as-s">${fd(n.f)}</span><br>${/^https:\/\//.test(n.u || "") ? `<a href="${esc(n.u)}" target="_blank" rel="noopener noreferrer">${esc(n.ti)}</a>` : esc(n.ti)}</li>`).join("")}</ul>`;
}
function dividendos(d) {
  if (!okMia(d)) return sinCartera(d);
  const A = d.mia, M = A.m || {};
  const con = d.mia.E.filter((x) => (x.c.dps || 0) > 0);
  let h = `<p><b>Dividendos</b></p>`;
  if (!con.length) return h + "<p>Ninguna de tus posiciones pagó dividendos mientras la tuviste.</p>";
  const porT = {}; con.forEach((x) => { porT[x.e.t] = (porT[x.e.t] || 0) + (x.e.q || 0) * x.c.dps; });
  const tot = Object.values(porT).reduce((s, x) => s + x, 0);
  h += `<ul>${Object.entries(porT).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, v]) => `<li>${tk(t)} ${A.pond ? `<b>${plata(v)}</b>` : ""}</li>`).join("")}</ul>`;
  if (A.pond) h += `<p>Total estimado (bruto): <b>${plata(tot)}</b>.</p>`;
  return h + `<p class="as-s">Son montos brutos por acción de EE. UU.; si importaste el archivo de tu broker, en Mi cartera → Análisis ves lo cobrado de verdad.</p>`;
}
async function ticker(d, t) {
  let h = `<p><b>${esc(t)}</b>${d.nombre && d.nombre(t) && d.nombre(t) !== t ? ` · ${esc(d.nombre(t))}` : ""}</p><ul>`;
  const s = d.serie(t);
  if (s && s.length > 1) { const [f, p] = s[s.length - 1], ch = p / s[s.length - 2][1] - 1; h += `<li>Cierre del ${fd(f)}: <b>${window.money ? window.money(p, 2, { ocultable: false }) : nf(p, 2)}</b> <b class="${cl(ch)}">${pc(ch)}</b></li>`; }
  const g = okMia(d) ? d.grupos(d.mia).find((x) => x.t === t) : null;
  if (g) h += `<li>En tu cartera: <b class="${cl(g.r)}">${pc(g.r)}</b> desde la compra (S&P ${pc(g.rs)}), peso <b>${pu(g.w)}</b>.</li>`;
  let p = await puntaje(t).catch(() => null);
  if (!p) p = await puntaje(t, "https://raw.githubusercontent.com/cocoborello/cartera-coco/datos/").catch(() => null);
  if (p && p.etf) h += `<li>Es un ETF: en Fundamental ves gastos, rendimientos y composición.</li>`;
  else if (p && p.total != null) h += `<li>Puntaje fundamental: <b>${p.total}/100 · ${esc(p.texto)}</b>. ${p.cats.filter((c) => c.score != null).map((c) => `${esc(c.t)} ${c.score}`).join(" · ")}.</li>`;
  else h += `<li>Todavía no tengo su análisis fundamental completo.</li>`;
  const n = d.newsFor([t]);
  if (n.length) h += `<li>Última noticia (${fd(n[0].f)}): ${esc(n[0].ti)}</li>`;
  h += `</ul><p class="as-a"><button type="button" data-fund="${esc(t)}">Ver fundamental</button><button type="button" data-graf="${esc(t)}">Ver gráfico</button></p>`;
  return h + NOREC;
}
function agenda(d) {
  if (!okMia(d)) return sinCartera(d);
  if (!d.cal) return "<p>El calendario de resultados y dividendos se actualiza cada día hábil a la noche; todavía no está disponible.</p>";
  const L = eventos(d.grupos(d.mia).map((g) => g.t), d.cal, d.today, 45);
  if (!L.length) return "<p>No hay presentaciones de resultados ni dividendos de tus activos en los próximos 45 días.</p>";
  const N = { r: "presenta resultados", ex: "fecha ex-dividendo", pago: "paga dividendo" };
  return `<p><b>Próximos eventos de tus activos</b></p><ul>${L.slice(0, 8).map((x) => `<li><b>${fd(x.f)}</b> · ${tk(x.t)} ${N[x.k]}</li>`).join("")}</ul><p class="as-s">Para cobrar un dividendo hay que tener la acción antes de la fecha ex-dividendo.</p>`;
}
function ayuda() {
  return `<p>Puedo ayudarte con:</p><ul><li>Un resumen de tu cartera, tus mejores y peores posiciones, el riesgo y la diversificación.</li><li>La comparación con la Cartera Coco y con el S&P 500.</li><li>El resumen del mercado del día y las noticias de tus activos.</li><li>Cualquier acción: escribí el ticker (por ejemplo <b>NVDA</b>) y te doy su puntaje fundamental.</li><li>Conceptos: Sharpe, beta, alfa, P/E, ROE, CEDEAR, dólar MEP, RSI…</li></ul>`;
}

// ---------- intención ----------
const TICK_STOP = new Set(["MI", "LA", "EL", "DE", "QUE", "UN", "Y", "O", "A", "ES", "LO", "EN", "SP", "S", "P", "USD", "ARS", "MEP", "PE", "ROE", "RSI", "MACD", "ETF", "IA", "CEDEAR", "TWR", "EBITDA", "OK", "HOLA"]);
async function responder(q, k) {
  const d = window.__datos ? window.__datos() : null;
  if (!d) return "<p>Estoy cargando los datos de la app, probá de nuevo en unos segundos.</p>";
  const F = { resumen, extremos, riesgo, vscoco, mercado, noticias, dividendos, agenda };
  if (k && F[k]) return F[k](d);
  const n = norm(q);
  const m = q.match(/\$?\b([A-Z]{1,5}(?:\.[A-Z])?)\b/g);
  let cand = (m || []).map((x) => x.replace("$", "")).filter((x) => !TICK_STOP.has(x));
  if (!cand.length) { // tickers escritos en minúscula: solo si la app los conoce
    const conoc = new Set(okMia(d) ? d.grupos(d.mia).map((g) => g.t) : []);
    cand = q.split(/[^A-Za-z.]+/).map((w) => w.toUpperCase()).filter((w) => w.length >= 2 && !TICK_STOP.has(w) && (conoc.has(w) || d.serie(w)));
  }
  if (/^(hola|buenas|buen dia|buenas tardes|buenas noches)\b/.test(n)) return `<p>¡Hola! ¿En qué te ayudo?</p>` + ayuda();
  if (/(que es|que significa|explica|como se calcula|definicion)/.test(n) || (n.split(" ").length <= 3 && GLOS.some(([r]) => r.test(n)))) { const g = glosario(n); if (g) return g; }
  if (cand.length) return ticker(d, cand[0]);
  if (/resum|como va|como esta mi|como vengo|estado de mi|mi cartera/.test(n)) return resumen(d);
  if (/mejor|peor|gana|pierd|perdiendo|ganando/.test(n)) return extremos(d);
  if (/riesg|diversific|concentr|sector|volatil|beta/.test(n)) return riesgo(d);
  if (/coco|compar/.test(n)) return vscoco(d);
  if (/mercado|hoy|paso|wall street|s&p|sp500/.test(n)) return mercado(d);
  if (/noticia|novedad/.test(n)) return noticias(d);
  if (/evento|calendario|balance|resultado|agenda|se viene/.test(n)) return agenda(d);
  if (/dividend|cobr/.test(n)) return dividendos(d);
  const g = glosario(n); if (g) return g;
  return `<p>No estoy seguro de haber entendido.</p>` + ayuda();
}
function glosario(n) {
  const g = GLOS.find(([r]) => r.test(norm(n)));
  return g ? `<p><b>${esc(g[1])}</b></p><p>${esc(g[2])}</p>` : null;
}

// ---------- interfaz ----------
function msg(html, quien) {
  const box = $("asLog"), el = document.createElement("div");
  el.className = "as-m " + quien; el.innerHTML = html; box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}
async function preguntar(texto, k) {
  if (!texto.trim()) return;
  msg(esc(texto), "yo");
  const w = msg('<span class="as-dots"><i></i><i></i><i></i></span>', "ia");
  try {
    const [r] = await Promise.all([responder(texto, k), new Promise((ok) => setTimeout(ok, 350))]);
    w.innerHTML = r;
  } catch (e) { w.innerHTML = "<p>Hubo un problema al armar la respuesta. Probá de nuevo.</p>"; }
  $("asLog").scrollTop = $("asLog").scrollHeight;
  if (window.__track) window.__track("asistente-" + (k || "libre"));
}
function abrir(on) {
  const p = $("asPanel"), b = $("asFab");
  p.hidden = !on; b.setAttribute("aria-expanded", String(on)); b.classList.toggle("on", on);
  document.body.classList.toggle("as-open", on);
  if (on) {
    if (!$("asLog").childElementCount) msg(`<p>¡Hola! Soy el asistente de la app. Preguntame por tu cartera, la Cartera Coco, el mercado o cualquier acción.</p>`, "ia");
    setTimeout(() => $("asIn").focus({ preventScroll: true }), 50);
  }
}
function iniciar() {
  $("asChips").innerHTML = PRESETS.map(([k, t]) => `<button type="button" data-k="${k}">${esc(t)}</button>`).join("");
  $("asChips").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) preguntar(b.textContent, b.dataset.k === "glosario" ? null : b.dataset.k); });
  $("asFab").onclick = () => abrir($("asPanel").hidden);
  $("asX").onclick = () => abrir(false);
  $("asForm").onsubmit = (e) => { e.preventDefault(); const v = $("asIn").value; $("asIn").value = ""; preguntar(v); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("asPanel").hidden) abrir(false); });
  // botones dentro de las respuestas
  $("asLog").addEventListener("click", (e) => {
    const b = e.target.closest("[data-fund],[data-graf],[data-ir]"); if (!b) return;
    abrir(false);
    if (b.dataset.ir) { const t = document.getElementById("t-" + b.dataset.ir); if (t) t.click(); }
  });
}
iniciar();
