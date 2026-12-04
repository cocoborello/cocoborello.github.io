// Asistente flotante: responde sobre tu cartera, la Cartera Nasper, el mercado y los conceptos de la app.
// Calcula todo en tu celular con los datos de la app (no envía tu cartera a ningún servidor).
import { eventos, agregarAlerta, leerObjetivo } from "./pro.js?v=202612041835";
import { puntaje } from "./fundamental.js?v=202612041835";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 1) => nfAR(Number(x), d, d);
const pc = (x, d = 1) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf(Math.abs(x * 100), d) + "%");
const pu = (x, d = 1) => (x == null || !isFinite(x) ? "—" : nf(x * 100, d) + "%");
const cl = (x) => (x == null ? "" : x >= 0 ? "pos" : "neg");
const fd = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");
const plata = (x, signo) => (window.money ? window.money(x, 2, { signo }) : "US$ " + nf(x, 2));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const ICO = {buscar: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`, chequeo: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>`, sube: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg>`, billete: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>`, cal: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`, oir: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`};
const NOREC = `<p class="as-n">Es información para analizar, no una recomendación de compra o venta.</p>`;

const PRESETS = [
  ["oport", "¿Qué empresas conviene mirar hoy?"],
  ["chequeo", "Hacele un chequeo a mi cartera"],
  ["vivo", "¿Cómo está el mercado ahora?"],
  ["dolar", "¿A cuánto está el dólar?"],
  ["resumen", "Haceme un resumen de mi cartera"],
  ["extremos", "¿Cuáles son mis mejores y peores posiciones?"],
  ["riesgo", "¿Qué tan diversificada y riesgosa está?"],
  ["vscoco", "¿Cómo voy contra la Cartera Nasper?"],
  ["mercado", "¿Qué pasó hoy en el mercado?"],
  ["noticias", "Noticias de mis activos"],
  ["dividendos", "¿Cuánto cobré de dividendos?"],
  ["agenda", "¿Qué eventos se vienen?"],
  ["mes", "¿Cuánto gané este mes?"],
  ["movimientos", "¿Qué compré y vendí?"],
  ["coco", "¿Qué hizo la Cartera Nasper?"],
  ["glosario", "¿Qué es el ratio de Sharpe?"],
];
// botones para seguir la conversación según lo último que se respondió
const SIGUE = {
  resumen: [["porque", "¿Por qué gano o pierdo?"], ["riesgo", "Ver el riesgo"], ["vscoco", "Comparar con la Cartera Nasper"], ["mes", "¿Y este mes?"]],
  porque: [["extremos", "Mejores y peores"], ["riesgo", "¿Estoy diversificado?"], ["movimientos", "Mis últimas operaciones"]],
  extremos: [["porque", "¿Cuánto aporta cada una?"], ["noticias", "Noticias de mis activos"]],
  riesgo: [["sector", "Ver por sector"], ["objetivo", "¿Cómo reparto la próxima compra?"]],
  vscoco: [["coco", "¿Qué hizo la Cartera Nasper?"], ["resumen", "Resumen de mi cartera"]],
  mes: [["anio", "¿Y en el año?"], ["porque", "¿Por qué?"]],
  anio: [["mes", "¿Y este mes?"], ["resumen", "Resumen completo"]],
  movimientos: [["resumen", "Resumen de mi cartera"], ["dividendos", "Dividendos cobrados"]],
  agenda: [["dividendos", "Dividendos"], ["noticias", "Noticias"]],
  mercado: [["noticias", "Noticias de mis activos"], ["resumen", "¿Cómo afecta a mi cartera?"]],
  ticker: [["decT", "¿La compro?"], ["alertaAyuda", "Crear una alerta de precio"], ["oport", "Otras oportunidades"]],
  oport: [["chequeo", "Chequear mi cartera"], ["vivo", "¿Cómo está el mercado?"]],
  chequeo: [["oport", "¿Qué podría sumar?"], ["riesgo", "¿Estoy diversificado?"], ["porque", "¿Por qué gano o pierdo?"]],
  vivo: [["oport", "¿Qué conviene mirar?"], ["dolar", "¿Y el dólar?"], ["resumen", "¿Cómo va mi cartera?"]],
  dolar: [["vivo", "¿Cómo está Wall Street?"], ["glosMep", "¿Qué es el dólar MEP?"]],
};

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
  [/\bp\/e\b|\bpe\b|\bper\b|precio ?\/ ?ganancia/, "P/E (precio / ganancia)", "Cuántos años de ganancias pagás al precio actual. Menos de 15 suele considerarse barato y más de 35, caro, aunque depende del sector y del crecimiento."],
  [/\broe\b/, "ROE", "Retorno sobre el patrimonio: cuánto gana la empresa por cada dólar de los accionistas. Más de 15 % es muy bueno."],
  [/ebitda/, "EBITDA", "Ganancia operativa antes de intereses, impuestos, depreciaciones y amortizaciones. Sirve para comparar el negocio sin el efecto de la deuda ni la contabilidad."],
  [/cedear/, "CEDEAR", "Certificado que se opera en Argentina y representa acciones del exterior. Cada CEDEAR equivale a una fracción de la acción (el ratio), y su precio en pesos sigue al de EE. UU. y al dólar."],
  [/\bmep\b/, "Dólar MEP", "El dólar que surge de comprar un bono en pesos y venderlo en dólares. Es el que usa la app para pasar montos a pesos."],
  [/fibonacci/, "Fibonacci", "Niveles (23,6 %, 38,2 %, 50 %, 61,8 %…) entre un mínimo y un máximo donde el precio suele frenar o rebotar. La app los detecta solos en Gráficos."],
  [/elliott/, "Ondas de Elliott", "Teoría que divide las tendencias en 5 ondas a favor y 3 correcciones. La app marca automáticamente el conteo más probable."],
  [/\brsi\b/, "RSI", "Indicador de 0 a 100 que mide la fuerza de las subas y bajas recientes. Más de 70 suele indicar sobrecompra; menos de 30, sobreventa."],
  [/macd/, "MACD", "Diferencia entre dos medias móviles exponenciales. Cuando cruza su línea de señal hacia arriba se considera una señal alcista."],
  [/dividend.*yield|rendimiento por dividendo/, "Rendimiento por dividendo", "Dividendos anuales divididos el precio de la acción. Un 3 % significa que cobrás 3 dólares al año por cada 100 invertidos."],
  [/valor intrinseco|valor razonable|precio justo/, "Valor intrínseco", "Lo que debería valer una acción según lo que gana y va a ganar la empresa. La app lo estima con tres métodos (ganancias, flujo de caja descontado y analistas) y toma el del medio. Si cotiza por debajo, hay margen de seguridad."],
  [/margen de seguridad/, "Margen de seguridad", "La distancia entre el valor intrínseco y el precio. Comprar con margen (por ejemplo, 15 % debajo de lo que vale) te protege si la estimación estaba un poco equivocada."],
  [/\broic\b/, "ROIC", "Retorno sobre el capital invertido: cuánto gana el negocio por cada dólar puesto en él (deuda + capital). Si supera el 9-10 %, que es lo que cuesta ese capital, la empresa crea valor."],
  [/piotroski/, "Piotroski F-Score", "Nueve pruebas contables que comparan el último año con el anterior (ganancias, caja, deuda, liquidez, márgenes, eficiencia). 7 a 9: la empresa mejora; 0 a 3: se deteriora."],
  [/altman/, "Altman Z-Score", "Mide el riesgo de quiebra combinando liquidez, ganancias acumuladas, rentabilidad, valor de mercado y ventas. Más de 3 es zona segura; menos de 1,8, zona de riesgo."],
  [/\bpeg\b/, "PEG", "El P/E dividido el crecimiento esperado de las ganancias. Ajusta lo caro por lo que crece: menos de 1 suele ser atractivo."],
  [/flujo de caja libre|\bfcf\b|free cash/, "Flujo de caja libre", "La plata que le queda a la empresa después de pagar todo y de invertir en el negocio. Es lo que puede usar para dividendos, recompras o pagar deuda."],
  [/regla del 40/, "Regla del 40", "Crecimiento de ventas más margen de flujo de caja libre. Si suma más de 40 %, la empresa crece y genera caja a la vez; se usa mucho para tecnológicas."],
  [/\bvix\b/, "VIX", "El \"índice del miedo\": mide cuánta volatilidad esperan los inversores en el S&P 500 para los próximos 30 días. Menos de 15 es calma; más de 30, miedo."],
  [/\bccl\b|contado con liqui/, "Dólar CCL", "Contado con liquidación: el dólar que surge de comprar un activo en pesos en Argentina y venderlo en dólares afuera. Es el que se usa para calcular el precio de los CEDEARs."],
  [/brecha/, "Brecha cambiaria", "La diferencia porcentual entre un dólar financiero (MEP o CCL) y el oficial."],
  [/riesgo pais/, "Riesgo país", "La tasa extra que paga Argentina sobre los bonos del Tesoro de EE. UU., en centésimas de punto: 600 = 6 % anual más. Si baja, los bonos argentinos suben."],
  [/\btir\b/, "TIR", "Tasa interna de retorno: lo que rinde por año un bono si lo comprás hoy y lo tenés hasta el final, cobrando todos sus pagos."],
  [/paridad/, "Paridad", "El precio del bono dividido su valor técnico (lo que vale según sus condiciones). 80 % quiere decir que cotiza con un 20 % de descuento."],
  [/duration|duracion/, "Duration", "Cuántos años tarda, en promedio, en devolverte la plata un bono. También indica cuánto se mueve su precio si cambian las tasas: más duration, más movimiento."],
  [/lecap|boncap/, "LECAP y BONCAP", "Letras y bonos del Tesoro en pesos a tasa fija: comprás con descuento y al vencimiento cobrás el capital más los intereses. Sirven para ganarle a la inflación si la tasa es mayor."],
  [/\bcer\b/, "Bonos CER", "Bonos en pesos que ajustan por inflación. Su TIR real es lo que ganás por encima de la inflación."],
  [/dollar linked|dolar linked/, "Dollar linked", "Bonos en pesos que ajustan por el dólar oficial mayorista. Protegen contra una devaluación del oficial."],
  [/\bon\b|obligacion negociable/, "Obligación negociable (ON)", "Un bono que emite una empresa (YPF, Pampa, Telecom…) para financiarse. Paga intereses, en general en dólares, y se opera en la bolsa argentina."],
  [/venta en corto|short/, "Venta en corto", "Apostar a la baja: se vende una acción prestada para recomprarla más barata. Mucho corto indica que muchos esperan que baje."],
  [/dilucion/, "Dilución", "Cuando la empresa emite acciones nuevas, cada acción vieja representa una parte más chica del negocio. Lo contrario es la recompra."],
];

// ---------- respuestas ----------
function sinCartera(d) {
  if (!d.logged) return `<p>Para analizar tu cartera, entrá en <b>Mi cartera</b> con Google o tu email y cargá tus compras (o importá el archivo de tu broker).</p><p class="as-a"><button type="button" data-ir="mia">Ir a Mi cartera</button></p>`;
  return `<p>Todavía no cargaste compras en <b>Mi cartera</b>. Agregalas a mano o importá el archivo de tu broker y vuelvo a analizarla.</p><p class="as-a"><button type="button" data-ir="mia">Cargar compras</button></p>`;
}
const okMia = (d) => d.mia && d.mia.E && d.mia.E.length;
const tk = (t) => `<button type="button" class="as-tk" data-fund="${esc(t)}">${esc(t)}</button>`;

const per = (d, k) => (d.pr && d.pr.per ? d.pr.per.find((x) => x.lab === k) : null);
function resumen(d) {
  if (!okMia(d)) return sinCartera(d);
  const A = d.mia, M = A.m || {}, G = d.grupos(A), al = d.alertas(A), R = d.pr;
  let h = `<p><b>Resumen de tu cartera</b> al ${fd(d.hoy)}:</p><ul>`;
  if (R && R.r != null) {
    const ap = R.neto / R.Kt, g = R.valorHoy - ap, dif = R.r - R.b;
    h += `<li>Saldo${window.__saldoMia && (window.__saldoMia.bonos > 0 || window.__saldoMia.efectivo > 0) ? " de acciones" : ""} <b>${plata(R.valorHoy)}</b> · capital aportado <b>${plata(ap)}</b> · ${g >= 0 ? "ganancia" : "pérdida"} <b class="${cl(g)}">${plata(g, true)} (${pc(R.r)})</b>.</li>`;
    const SM = window.__saldoMia; // con bonos y efectivo, el total como en Mi cartera
    if (SM && (SM.bonos > 0 || SM.efectivo > 0)) h += `<li>Total con todo <b>${plata(SM.total)}</b>: acciones ${plata(SM.acciones)}${SM.bonos > 0 ? `, bonos y ON ${plata(SM.bonos)}` : ""}${SM.efectivo > 0 ? `, efectivo ${plata(SM.efectivo)}` : ""}.</li>`;
    h += `<li>La misma plata en el S&P 500 iría <b class="${cl(R.b)}">${pc(R.b)}</b>: ${dif >= 0 ? "le ganás" : "le perdés"} por <b class="${cl(dif)}">${nf(Math.abs(dif * 100))} pts</b>.</li>`;
    const m = per(d, "En el mes"); if (m && !m.inicio) h += `<li>Este mes: <b class="${cl(m.r)}">${pc(m.r)}</b> (S&P ${pc(m.b)}).</li>`;
  } else {
    h += `<li>Rendimiento: <b class="${cl(M.total)}">${pc(M.total)}</b> contra <b>${pc(M.totalB)}</b> del S&P 500. Para ver tu saldo y capital aportado, cargá la cantidad de acciones de cada compra.</li>`;
  }
  h += `<li><b>${G.length}</b> ${G.length === 1 ? "posición abierta" : "posiciones abiertas"}${G.length ? `; la de mayor peso es ${tk(G[0].t)} (${pu(G[0].w)})` : ""}.</li>`;
  if (M.vol != null) h += `<li>Riesgo: volatilidad <b>${pu(M.vol)}</b> (S&P ${pu(M.volB)}), caída máxima <b class="neg">${pc(M.mdd)}</b>${M.beta != null ? `, beta <b>${nf(M.beta, 2)}</b>` : ""}.</li>`;
  if (al.length) h += `<li>Alertas: ${al.map((x) => x.t).join(" · ")}</li>`;
  h += `</ul><p>${lectura(d, G)}</p>`;
  return h + NOREC;
}
function lectura(d, G) {
  const p = [], R = d.pr, M = d.mia.m || {};
  if (R && R.r != null) p.push(R.r >= R.b ? "Tu plata rinde más que si la ponías en el S&P 500" : "Por ahora tu plata rinde menos que si la ponías en el S&P 500");
  if (M.beta != null) p.push(M.beta > 1.15 ? "con más riesgo que el mercado" : M.beta < 0.85 ? "con menos riesgo que el mercado" : "con un riesgo parecido al del mercado");
  if (G.length && G[0].w > 0.35) p.push(`y con mucha concentración en ${G[0].t} (${pu(G[0].w, 0)} del total)`);
  return p.length ? `<b>En una línea:</b> ${p.join(" ")}.` : "";
}
// qué posiciones explican la ganancia o la pérdida (en plata)
function porque(d) {
  if (!okMia(d)) return sinCartera(d);
  const G = d.grupos(d.mia).filter((g) => g.qty != null && g.v != null && g.avg).map((g) => ({ g, m: g.qty * (g.v - g.avg) })).sort((a, b) => a.m - b.m);
  if (!G.length) return "<p>Para explicar la ganancia necesito la cantidad de acciones de cada compra.</p>";
  const fila = (x) => `<li>${tk(x.g.t)} <b class="${cl(x.m)}">${plata(x.m, true)}</b> <span class="as-s">${pc(x.g.r)} desde la compra</span></li>`;
  const malos = G.filter((x) => x.m < 0).slice(0, 3), buenos = G.filter((x) => x.m > 0).reverse().slice(0, 3);
  let h = `<p><b>De dónde sale tu resultado</b> (posiciones abiertas, a precio de EE. UU.):</p>`;
  if (malos.length) h += `<p>Lo que más te resta:</p><ul>${malos.map(fila).join("")}</ul>`;
  if (buenos.length) h += `<p>Lo que más te suma:</p><ul>${buenos.map(fila).join("")}</ul>`;
  const R = d.pr, M = d.mia.m || {};
  if (R && R.r != null && M.total != null && R.r < M.total - 0.02) h += `<p><b>Ojo con el momento de compra:</b> las acciones que elegiste rindieron <b>${pc(M.total)}</b>, pero tu plata <b>${pc(R.r)}</b>. Eso pasa cuando se compra más cuando los precios están altos.</p>`;
  return h + NOREC;
}
function periodo(d, cual) {
  if (!okMia(d)) return sinCartera(d);
  const x = per(d, cual === "mes" ? "En el mes" : cual === "hoy" ? "Hoy" : "En el año");
  if (!x) return "<p>Para calcular cuánto ganaste necesito la cantidad de acciones de cada compra.</p>";
  const nombre = cual === "mes" ? "este mes" : cual === "hoy" ? "en el último día" : "en el año";
  return `<p><b>${x.inicio ? "Desde que empezaste" : nombre[0].toUpperCase() + nombre.slice(1)}</b>: ${x.g != null ? `${x.g >= 0 ? "ganaste" : "perdiste"} <b class="${cl(x.g)}">${plata(Math.abs(x.g))}</b> · ` : ""}<b class="${cl(x.r)}">${pc(x.r)}</b>.</p><p>La misma plata en el S&P 500: <b class="${cl(x.b)}">${pc(x.b)}</b> → ${x.r >= x.b ? "le ganás" : "le perdés"} por <b>${nf(Math.abs((x.r - x.b) * 100))} pts</b>.</p>${x.inicio ? `<p class="as-s">Empezaste a invertir dentro de este período, así que se cuenta desde tu primera compra.</p>` : ""}`;
}
function tenencia(d, t) {
  const g = okMia(d) ? d.grupos(d.mia).find((x) => x.t === t) : null;
  if (!g) return null;
  const be = window.__btcEq && g.qty ? window.__btcEq(t, g.qty) : null;
  return `<p><b>Tu posición en ${tk(t)}</b></p><ul>${g.qty != null ? `<li><b>${nf(g.qty, g.qty < 10 ? 4 : 2)}</b> acciones de EE. UU. · valen <b>${plata(g.qty * g.v)}</b></li>` : ""}${be ? `<li>Equivale a <b>≈ ${be.txt}</b> (cada acción respalda ${nfAR(be.porAccion, 0, 6)} BTC).</li>` : ""}<li>Peso en tu cartera: <b>${pu(g.w)}</b></li><li>Precio promedio <b>${window.money(g.avg, 2, { ocultable: false })}</b> · hoy <b>${window.money(g.v, 2, { ocultable: false })}</b> → <b class="${cl(g.r)}">${pc(g.r)}</b> (S&P mismo período ${pc(g.rs)})</li></ul>`;
}
function movimientos(d) {
  if (!d.mov || !d.mov.length) return sinCartera(d);
  const L = [];
  d.mov.forEach((e) => { L.push({ f: e.f, t: e.t, k: "Compra", q: e.q, p: e.px }); if (e.fv) L.push({ f: e.fv, t: e.t, k: "Venta", q: e.q, p: e.pv }); });
  const agr = new Map(); L.forEach((x) => { const k = x.f + x.t + x.k; const y = agr.get(k) || { ...x, q: 0 }; y.q += x.q || 0; agr.set(k, y); });
  const top = [...agr.values()].sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, 8);
  return `<p><b>Tus últimas operaciones</b></p><ul>${top.map((x) => `<li><b>${fd(x.f)}</b> · ${x.k === "Compra" ? "compraste" : "vendiste"} ${tk(x.t)}${x.q ? ` <span class="as-s">${nf(x.q, x.q < 10 ? 2 : 0)} acc. EE. UU.</span>` : ""}</li>`).join("")}</ul>`;
}
function sector(d) {
  if (!okMia(d)) return sinCartera(d);
  const sec = {}; d.grupos(d.mia).forEach((g) => { const s2 = d.sect[g.t] || "Otros"; (sec[s2] = sec[s2] || { w: 0, t: [] }).w += g.w; sec[s2].t.push(g.t); });
  return `<p><b>Tu cartera por sector</b></p><ul>${Object.entries(sec).sort((a, b) => b[1].w - a[1].w).map(([k, v]) => `<li><b>${esc(k)}</b> ${pu(v.w)} <span class="as-s">${v.t.join(", ")}</span></li>`).join("")}</ul>`;
}
async function comparar(d, a, b) {
  const [pa, pb] = await Promise.all([a, b].map(async (t) => (await puntaje(t).catch(() => null)) || (await puntaje(t, `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`).catch(() => null))));
  const ret = (t) => { const s2 = d.serie(t); if (!s2 || s2.length < 250) return null; return s2[s2.length - 1][1] / s2[s2.length - 251][1] - 1; };
  const cats = (p) => (p && p.cats ? Object.fromEntries(p.cats.map((c) => [c.t, c.score])) : {});
  const ca = cats(pa), cb = cats(pb), nombres = [...new Set([...Object.keys(ca), ...Object.keys(cb)])];
  const v = (x) => (x == null ? "—" : x);
  return `<p><b>${tk(a)} vs ${tk(b)}</b></p><table class="as-t"><tr><th></th><th>${esc(a)}</th><th>${esc(b)}</th></tr>
    <tr><td>Puntaje</td><td><b>${pa && pa.total != null ? pa.total : "—"}</b></td><td><b>${pb && pb.total != null ? pb.total : "—"}</b></td></tr>
    ${nombres.map((n) => `<tr><td>${esc(n)}</td><td>${v(ca[n])}</td><td>${v(cb[n])}</td></tr>`).join("")}
    <tr><td>Último año</td><td class="${cl(ret(a))}">${pc(ret(a))}</td><td class="${cl(ret(b))}">${pc(ret(b))}</td></tr></table>` + NOREC;
}
function coco(d) {
  const L = (d.cocoMov || []).flatMap((e) => [{ f: e.f, t: e.t, k: "compró" }].concat(e.fv ? [{ f: e.fv, t: e.t, k: "vendió" }] : [])).sort((a, b) => (a.f < b.f ? 1 : -1)).slice(0, 8);
  if (!L.length) return `<p>La Cartera Nasper arranca el <b>1/12/2026</b>. Cuando haga sus primeras compras te las cuento acá.</p><p class="as-a"><button type="button" data-ir="coco">Ver la Cartera Nasper</button></p>`;
  return `<p><b>Últimos movimientos de la Cartera Nasper</b></p><ul>${L.map((x) => `<li><b>${fd(x.f)}</b> · ${x.k} ${tk(x.t)}</li>`).join("")}</ul><p class="as-a"><button type="button" data-ir="coco">Ver la Cartera Nasper</button></p>`;
}
function crearAlerta(d, q) {
  const n = norm(q), m = q.toUpperCase().match(/\b([A-Z]{1,5}(?:\.[A-Z])?)\b[^0-9]*?(\d+(?:[.,]\d+)?)/);
  const nums = q.match(/\d+(?:[.,]\d+)?/);
  const t = (q.toUpperCase().match(/\b[A-Z]{2,5}\b/g) || []).find((x) => !TICK_STOP.has(x) && !["AVISA", "AVISAME", "ALERTA", "BAJA", "SUBE", "SI", "DE", "A"].includes(x) && (d.serie(x) || (okMia(d) && d.grupos(d.mia).some((g) => g.t === x))));
  if (!t || !nums) return `<p>Para crear una alerta escribí, por ejemplo: <b>"avisame si AAPL baja de 200"</b> o <b>"alerta NVDA sube de 180"</b>.</p>`;
  const p = +nums[0].replace(",", "."), c = /sub|supera|arriba|mayor|mas de|pase/.test(n) ? ">" : "<";
  if (!agregarAlerta(d.uid, { t, c, p })) return "<p>Ya tenés 30 alertas, que es el máximo. Borrá alguna en Mi cartera → Posiciones.</p>";
  return `<p>Listo: te aviso cuando <b>${esc(t)}</b> ${c === "<" ? "baje de" : "suba de"} <b>US$ ${nf(p, 2)}</b> (con el precio de cierre de cada día). La ves en <b>Mi cartera → Alertas</b>.</p>`;
}
function planObjetivo(d, q) {
  if (!okMia(d)) return sinCartera(d);
  const obj = leerObjetivo(d.uid), G = d.grupos(d.mia);
  if (!Object.keys(obj).length) return `<p>Primero definí el peso que querés para cada activo en <b>Mi cartera → Posiciones → Objetivo y rebalanceo</b>. Después preguntame "¿cuánto compro con 500?" y te digo cómo repartirlo.</p>`;
  const nums = q.match(/\d+(?:[.,]\d+)?/); if (!nums) return `<p>Decime cuánto vas a invertir, por ejemplo: <b>"¿cuánto compro con 500 dólares?"</b>.</p>`;
  let C = +nums[0].replace(/\./g, "").replace(",", ".");
  const enPesos = /peso|\$ ?\d{4,}|ars/.test(norm(q)) || (window.PREF && window.PREF.enPesos());
  if (enPesos) C = window.PREF.desdePesos(C); else if (window.PREF && window.PREF.brokerActivo()) C = (C * window.PREF.mep) / window.PREF.ccl;
  const val = (g) => (g.qty != null && g.v != null ? g.qty * g.v : 0), V = G.reduce((s2, g) => s2 + val(g), 0), tot = V + C;
  const nec = G.map((g) => ({ g, n: Math.max(0, (tot * (+obj[g.t] || 0)) / 100 - val(g)) })), sN = nec.reduce((s2, x) => s2 + x.n, 0), k = sN > C ? C / sN : 1;
  const L = nec.filter((x) => x.n * k >= 1);
  return L.length ? `<p><b>Para acercarte a tu objetivo, comprá:</b></p><ul>${L.map((x) => `<li>${tk(x.g.t)} <b>${plata(x.n * k)}</b></li>`).join("")}</ul>` + NOREC : "<p>Ya estás en tu objetivo: repartí el aporte según tus porcentajes.</p>";
}
// lo que conviene saber al abrir el asistente
function novedades(d) {
  if (!okMia(d)) return null;
  const p = [], R = d.pr, h = per(d, "Hoy");
  if (h && h.g != null) p.push(`Último día: tu cartera <b class="${cl(h.r)}">${pc(h.r)}</b> (${plata(h.g, true)}), el S&P ${pc(h.b)}.`);
  if (R && R.r != null) p.push(`Desde que empezaste: <b class="${cl(R.r)}">${pc(R.r)}</b> contra ${pc(R.b)} de la misma plata en el S&P.`);
  if (d.cal) { const ev = eventos(d.grupos(d.mia).map((g) => g.t), d.cal, d.today, 7); if (ev.length) p.push(`Esta semana: ${ev.slice(0, 3).map((x) => `${tk(x.t)} ${x.k === "r" ? "presenta resultados" : x.k === "ex" ? "corta el dividendo" : "paga dividendo"} el ${fd(x.f).slice(0, 5)}`).join(" · ")}.`); }
  const al = d.alertas(d.mia); if (al.length) p.push(`${al.length} ${al.length === 1 ? "alerta" : "alertas"}: ${al.slice(0, 2).map((x) => x.t).join(" · ")}`);
  return p.length ? `<p><b>Novedades de tu cartera</b></p><ul>${p.map((x) => `<li>${x}</li>`).join("")}</ul>` : null;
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
  if (!C || !C.E || !C.E.length) return `<p>La Cartera Nasper arranca el 1/12/2026: cuando tenga sus primeras compras te muestro la comparación. Mientras tanto, tu plata va <b class="${cl(d.pr ? d.pr.r : d.mia.m.total)}">${pc(d.pr ? d.pr.r : d.mia.m.total)}</b> contra <b>${pc(d.pr ? d.pr.b : d.mia.m.totalB)}</b> de la misma plata en el S&P 500.</p>`;
  const a = d.mia.m, b = C.m, R = d.pr;
  return `<p><b>Mi cartera vs Cartera Nasper</b> (cada una desde su inicio):</p><ul><li>Mi cartera: <b class="${cl(R && R.r != null ? R.r : a.total)}">${pc(R && R.r != null ? R.r : a.total)}</b> · S&P con la misma plata ${pc(R && R.b != null ? R.b : a.totalB)}</li><li>Cartera Nasper: <b class="${cl(b.total)}">${pc(b.total)}</b> · S&P mismas fechas ${pc(b.totalB)}</li>${a.vol != null && b.vol != null ? `<li>Volatilidad: ${pu(a.vol)} vs ${pu(b.vol)}</li>` : ""}${a.sharpe != null && b.sharpe != null ? `<li>Sharpe: ${nf(a.sharpe, 2)} vs ${nf(b.sharpe, 2)}</li>` : ""}</ul>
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
  const V = window.__vivo, vp = V && V.p && V.p[t], va = V && V.a && V.a[t];
  if (vp > 0) h += `<li>${V.abierto ? "Ahora" : "Último precio"}: <b>${window.money ? window.money(vp, 2, { ocultable: false }) : nf(vp, 2)}</b>${va > 0 ? ` <b class="${cl(vp / va - 1)}">${pc(vp / va - 1, 2)}</b> en el día` : ""}</li>`;
  else if (s && s.length > 1) { const [f, p] = s[s.length - 1], ch = p / s[s.length - 2][1] - 1; h += `<li>Cierre del ${fd(f)}: <b>${window.money ? window.money(p, 2, { ocultable: false }) : nf(p, 2)}</b> <b class="${cl(ch)}">${pc(ch)}</b></li>`; }
  const g = okMia(d) ? d.grupos(d.mia).find((x) => x.t === t) : null;
  if (g) h += `<li>En tu cartera: <b class="${cl(g.r)}">${pc(g.r)}</b> desde la compra (S&P ${pc(g.rs)}), peso <b>${pu(g.w)}</b>.</li>`;
  let p = await puntaje(t).catch(() => null);
  if (!p) p = await puntaje(t, `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`).catch(() => null);
  if (p && p.etf) h += `<li>Es un ETF: en Fundamental ves gastos, rendimientos y composición.</li>`;
  else if (p && p.total != null) {
    h += `<li>Opinión: <b class="${p.dc === "g" ? "pos" : p.dc === "r" ? "neg" : "warn"}">${esc(p.decision)}</b> · nota <b>${p.nota}</b> (${p.total}/100).${p.valor ? ` Valor intrínseco <b>${M2(p.valor, p.ars)}</b> (${p.mos >= 0 ? `cotiza ${nf((1 - p.precio / p.valor) * 100, 0)} % por debajo` : `cotiza ${nf((p.precio / p.valor - 1) * 100, 0)} % por encima`}).` : ""}</li>`;
    h += `<li class="as-s">${p.cats.filter((c) => c.score != null).map((c) => `${esc(c.t)} ${c.score}`).join(" · ")}</li>`;
    if (p.aviso) h += `<li>${ICO.cal} ${esc(p.aviso)}</li>`;
  }
  else h += `<li>Todavía no tengo su análisis fundamental completo.</li>`;
  const n = d.newsFor([t]);
  if (n.length) h += `<li>Última noticia (${fd(n[0].f)}): ${esc(n[0].ti)}</li>`;
  h += `</ul><p class="as-a"><button type="button" data-fund="${esc(t)}">Ver fundamental</button><button type="button" data-graf="${esc(t)}">Ver gráfico</button></p>`;
  return h + NOREC;
}
// ---------- opinión de compra o venta de una acción (con la ficha fundamental) ----------
const RAMA = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
const fichaDe = async (t) => (await puntaje(t).catch(() => null)) || (await puntaje(t, RAMA).catch(() => null));
const M2 = (x, ars) => (x == null ? "—" : ars ? "$ " + nf(x, x >= 1000 ? 0 : 2) : window.money ? window.money(x, 2, { ocultable: false }) : "US$ " + nf(x, 2));
function opinionHTML(t, p, vender, g) {
  if (!p || p.total == null) return `<p>Todavía no tengo el análisis fundamental completo de ${tk(t)} para darte una opinión.</p>`;
  const col = p.dc === "g" ? "pos" : p.dc === "r" ? "neg" : "warn";
  let h = `<p class="as-dec ${col}"><b>${esc(p.decision)}</b> · nota ${p.nota} (${p.total}/100, ${esc(p.texto.toLowerCase())})</p><p>${p.desc}</p><ul>`;
  if (p.valor) h += `<li>Valor intrínseco <b>${M2(p.valor, p.ars)}</b> contra un precio de <b>${M2(p.precio, p.ars)}</b>${p.vivo ? " (en vivo)" : ""}: ${p.mos >= 0 ? `cotiza <b class="pos">${nf((1 - p.precio / p.valor) * 100, 0)} % por debajo</b> de lo que vale` : `cotiza <b class="neg">${nf((p.precio / p.valor - 1) * 100, 0)} % por encima</b> de lo que vale`}.</li>`;
  if (p.compra && !vender) h += `<li>Zona de compra: <b>${M2(p.compra, p.ars)} o menos</b> (15 % debajo de su valor).</li>`;
  if (p.pros.length) h += `<li><span class="pos">A favor:</span> ${p.pros.map((x) => `${esc(x.l.replace(/ \(.*\)$/, ""))} ${esc(x.v)}`).join(" · ")}.</li>`;
  if (p.contras.length) h += `<li><span class="neg">En contra:</span> ${p.contras.map((x) => `${esc(x.l.replace(/ \(.*\)$/, ""))} ${esc(x.v)}`).join(" · ")}.</li>`;
  if (p.aviso) h += `<li>${ICO.cal} ${esc(p.aviso)}</li>`;
  h += `</ul>`;
  if (vender) {
    if (!g) h += `<p>No la tenés en tu cartera.</p>`;
    else {
      const r = [];
      if (p.dc === "r") r.push("los números se deterioraron: tiene sentido revisar si seguís confiando en el negocio");
      else if (p.mos != null && p.mos < -0.25) r.push("ya cotiza bastante por encima de su valor: podrías tomar parte de la ganancia");
      else r.push("los fundamentos siguen sanos: no hay una razón de números para vender");
      if (g.w > 0.3) r.push(`pesa ${pu(g.w, 0)} de tu cartera, mucha concentración en una sola acción`);
      h += `<p><b>Sobre vender:</b> la tenés <b class="${cl(g.r)}">${pc(g.r)}</b> desde la compra; ${r.join("; ")}.</p>`;
    }
  }
  return h + `<p class="as-s">Convicción ${esc(p.conv.toLowerCase())}: ${p.conv === "Alta" ? "datos completos y métodos que coinciden" : p.conv === "Media" ? "datos parciales o métodos que no coinciden del todo" : "pocos datos, tomalo con pinzas"}.</p>`;
}
async function decisionTicker(d, t, vender) {
  const p = await fichaDe(t), g = okMia(d) ? d.grupos(d.mia).find((x) => x.t === t) : null;
  ULTIMO_T = t;
  return `<p><b>${esc(t)}</b>${p && p.nombre && p.nombre !== t ? ` · ${esc(p.nombre)}` : ""}</p>` + opinionHTML(t, p, vender, g) +
    `<p class="as-a"><button type="button" data-fund="${esc(t)}">Ver la ficha completa</button><button type="button" data-graf="${esc(t)}">Ver gráfico</button></p>` + NOREC;
}

// ---------- oportunidades: las empresas que sigue la app con mejor nota y precio ----------
const NO_ACC = new Set(["SPY", "QQQ", "DIA", "IWM", "EEM", "EWZ", "GLD", "SLV", "XLE", "XLF", "ARKK", "IBIT", "IVV", "VOO", "SPCX"]);
async function oportunidades(d) {
  const T = Object.keys(d.series || {}).filter((t) => !NO_ACC.has(t));
  const L = (await Promise.all(T.map(async (t) => [t, await puntaje(t).catch(() => null)]))).filter(([, p]) => p && !p.etf && p.total != null);
  if (!L.length) return "<p>Todavía no tengo los datos fundamentales cargados. Probá en unos segundos.</p>";
  const ORD = { "Comprar": 0, "Comprar de a poco": 1, "Esperar confirmación": 2, "Interesante": 3, "Esperar mejor precio": 4 };
  const buenas = L.filter(([, p]) => ORD[p.decision] != null && p.decision !== "Esperar mejor precio" && p.total >= 60)
    .sort((a, b) => ORD[a[1].decision] - ORD[b[1].decision] || (b[1].mos ?? -1) - (a[1].mos ?? -1) || b[1].total - a[1].total).slice(0, 6);
  const caras = L.filter(([, p]) => p.decision === "Esperar mejor precio").sort((a, b) => b[1].total - a[1].total).slice(0, 3);
  const evitar = L.filter(([, p]) => p.dc === "r").map(([t]) => t).slice(0, 6);
  const fila = ([t, p]) => `<li>${tk(t)} <b class="${p.dc === "g" ? "pos" : "warn"}">${esc(p.decision)}</b> · nota ${p.nota}${p.mos != null ? ` · ${p.mos >= 0 ? `<span class="pos">${nf((1 - p.precio / p.valor) * 100, 0)} % bajo su valor</span>` : `<span class="neg">${nf((p.precio / p.valor - 1) * 100, 0)} % sobre su valor</span>`}` : ""}${p.aviso ? ` · ${ICO.cal} balance cerca` : ""}</li>`;
  let h = `<p><b>Empresas para mirar hoy</b> <span class="as-s">de ${L.length} que sigue la app, con su nota fundamental y su valor intrínseco</span></p>`;
  h += buenas.length ? `<ul>${buenas.map(fila).join("")}</ul>` : "<p>Hoy ninguna junta buena nota y buen precio a la vez.</p>";
  if (caras.length) h += `<p><b>Muy buenas, pero caras</b> (esperar un mejor precio):</p><ul>${caras.map(fila).join("")}</ul>`;
  if (evitar.length) h += `<p class="as-s">Con números flojos: ${evitar.join(", ")}.</p>`;
  return h + `<p class="as-s">Tocá un ticker para ver su opinión completa.</p>` + NOREC;
}

// ---------- chequeo de la cartera con los fundamentales de cada posición ----------
async function chequeo(d) {
  if (!okMia(d)) return sinCartera(d);
  const G = d.grupos(d.mia), P = await Promise.all(G.map(async (g) => [g, await fichaDe(g.t)]));
  const ok2 = P.filter(([, p]) => p && !p.etf && p.total != null);
  if (!ok2.length) return "<p>Todavía no tengo el análisis fundamental de tus posiciones.</p>";
  const pond = ok2.reduce((s2, [g, p]) => s2 + g.w * p.total, 0) / ok2.reduce((s2, [g]) => s2 + g.w, 0);
  const nt = pond >= 80 ? "A" : pond >= 65 ? "B" : pond >= 50 ? "C" : pond >= 35 ? "D" : "E";
  const flojas = ok2.filter(([, p]) => p.dc === "r"), caras = ok2.filter(([, p]) => p.mos != null && p.mos < -0.25), fuertes = ok2.filter(([, p]) => p.dc === "g").sort((a, b) => b[1].total - a[1].total);
  const bal = ok2.filter(([, p]) => p.aviso && /Presenta/.test(p.aviso));
  let h = `<p><b>Chequeo de tu cartera</b></p><p>Nota promedio de tus empresas (ponderada por peso): <b>${nt} · ${nf(pond, 0)}/100</b>. ${pond >= 65 ? "Tenés, en general, negocios de calidad." : pond >= 50 ? "Una cartera correcta, con algunas posiciones para revisar." : "Varias posiciones con números flojos."}</p><ul>`;
  if (fuertes.length) h += `<li><span class="pos">Sólidas y a buen precio:</span> ${fuertes.slice(0, 5).map(([g]) => tk(g.t)).join(" ")}</li>`;
  if (flojas.length) h += `<li><span class="neg">Para revisar (números flojos):</span> ${flojas.map(([g, p]) => `${tk(g.t)} <span class="as-s">${esc(p.contras.map((x) => x.l.replace(/ \(.*\)$/, "")).slice(0, 2).join(", "))}</span>`).join(" ")}</li>`;
  if (caras.length) h += `<li><span class="warn">Muy por encima de su valor:</span> ${caras.map(([g, p]) => `${tk(g.t)} <span class="as-s">${nf((p.precio / p.valor - 1) * 100, 0)} % arriba</span>`).join(" ")}</li>`;
  if (bal.length) h += `<li>${ICO.cal} Presentan balance pronto: ${bal.map(([g]) => tk(g.t)).join(" ")}</li>`;
  const sin = P.filter(([, p]) => !p || p.total == null).map(([g]) => g.t).filter((t) => !NO_ACC.has(t));
  h += `</ul>${sin.length ? `<p class="as-s">Sin análisis completo: ${sin.join(", ")}.</p>` : ""}`;
  return h + NOREC;
}

// ---------- mercado y dólar en vivo ----------
function mercadoVivo(d) {
  const V = window.__vivo; if (!V || !V.p) return mercado(d);
  const P = V.p, A = V.a || {}, ch = (k) => (P[k] > 0 && A[k] > 0 ? P[k] / A[k] - 1 : null);
  const hora = V.ts ? new Date(V.ts).toLocaleTimeString((window.LOC || "es-AR"), { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  let h = `<p><b>El mercado ${V.abierto ? "ahora" : "en la última rueda"}</b> <span class="as-s">${V.abierto ? "en vivo" : "cerrado"}${hora ? " · " + hora : ""}</span></p><ul>`;
  const ix = [["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq"], ["^DJI", "Dow Jones"]].filter(([k]) => ch(k) != null);
  if (ix.length) h += `<li>${ix.map(([k, n]) => `${n} <b class="${cl(ch(k))}">${pc(ch(k), 2)}</b>`).join(" · ")}</li>`;
  if (P["^VIX"]) { const v = P["^VIX"]; h += `<li>VIX ${nf(v, 1)}: ${v < 14 ? "calma total" : v < 18 ? "tranquilo" : v < 24 ? "algo de nervios" : v < 30 ? "nervioso" : "miedo"}.</li>`; }
  const T = Object.keys(P).filter((k) => /^[A-Z][A-Z.]{0,5}$/.test(k)), cs = T.map(ch).filter((x) => x != null), su = cs.filter((x) => x > 0.0005).length;
  if (cs.length > 50) h += `<li>Suben <b class="pos">${su}</b> y bajan <b class="neg">${cs.filter((x) => x < -0.0005).length}</b> de ${cs.length} acciones: ${su / cs.length >= 0.6 ? "día de compras" : su / cs.length <= 0.4 ? "día de ventas" : "mercado dividido"}.</li>`;
  const S = [["XLK", "tecnología"], ["XLF", "financieras"], ["XLE", "energía"], ["XLV", "salud"], ["XLY", "consumo discrecional"], ["XLP", "consumo básico"], ["XLI", "industria"], ["XLB", "materiales"], ["XLU", "servicios públicos"], ["XLRE", "inmobiliario"], ["XLC", "comunicaciones"]].map(([k, n]) => [n, ch(k)]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1]);
  if (S.length > 2) h += `<li>Lo que más sube: <b>${S[0][0]}</b> ${pc(S[0][1])}; lo que más baja: <b>${S[S.length - 1][0]}</b> ${pc(S[S.length - 1][1])}.</li>`;
  if (okMia(d)) { const M = d.grupos(d.mia).map((g) => [g.t, ch(g.t)]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1]);
    if (M.length) h += `<li>En tu cartera: mejor ${tk(M[0][0])} <b class="${cl(M[0][1])}">${pc(M[0][1])}</b>${M.length > 1 ? `, peor ${tk(M[M.length - 1][0])} <b class="${cl(M[M.length - 1][1])}">${pc(M[M.length - 1][1])}</b>` : ""}.</li>`; }
  h += `</ul>`;
  const R = d.res; if (R && R.titulo) h += `<p class="as-s">Resumen de la última rueda: ${esc(R.titulo)}.</p>`;
  return h;
}
async function dolar() {
  let L = window.__dolaresVivo;
  if (!L) { try { const r = await fetch("https://dolarapi.com/v1/dolares", { cache: "no-store" }); if (r.ok) L = window.__dolaresVivo = await r.json(); } catch (e) { /* sin conexión */ } }
  let cierre = false;
  if (!L || !L.length) { // sin el servicio en vivo: el último cierre del MEP y el CCL que ya tiene la app
    const d = window.__datos ? window.__datos() : {}, u = (h) => (h && h.length ? h[h.length - 1][1] : null);
    if (u(d.mepH) || u(d.cclH)) { L = [{ casa: "bolsa", venta: u(d.mepH) }, { casa: "contadoconliqui", venta: u(d.cclH) }].filter((x) => x.venta); cierre = true; }
  }
  if (!L || !L.length) return "<p>No pude traer la cotización del dólar ahora. Probá en un rato.</p>";
  const v = (c) => (L.find((x) => x.casa === c) || {}).venta, mep = v("bolsa"), ccl = v("contadoconliqui"), of = v("oficial"), bl = v("blue"), my = v("mayorista");
  const f = (x) => (x ? "$ " + nf(x, 2) : "—");
  return `<p><b>${cierre ? "El dólar (último cierre)" : "El dólar ahora"}</b> <span class="as-s">${cierre ? "no pude traer el valor en vivo" : "precio de venta"}</span></p><ul><li>MEP <b>${f(mep)}</b> · CCL <b>${f(ccl)}</b></li><li>Oficial <b>${f(of)}</b>${my ? ` · mayorista ${f(my)}` : ""}${bl ? ` · blue ${f(bl)}` : ""}</li>${mep && of ? `<li>Brecha MEP vs. oficial: <b>${pc(mep / of - 1)}</b></li>` : ""}${mep && ccl ? `<li>El CCL está ${pc(ccl / mep - 1)} sobre el MEP (es el que usan los CEDEARs).</li>` : ""}</ul>` +
    `<p class="as-a"><button type="button" data-ir="arg">Ver la solapa Argentina</button></p>`;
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
  return `<p>Puedo ayudarte con:</p><ul><li><b>"¿Compro NVDA?"</b>, "¿vendo TSLA?", "¿cuánto vale AMD?": te doy la opinión con su valor intrínseco.</li><li><b>"¿Qué compro?"</b>: las empresas con mejor nota y precio de hoy.</li><li><b>"Chequeá mi cartera"</b>: la nota de tus empresas y cuáles revisar.</li><li><b>"¿Cómo está el mercado?"</b> y <b>"¿a cuánto está el dólar?"</b>, en vivo.</li><li>Un resumen de tu cartera, cuánto ganaste este mes o en el año, y por qué.</li><li>"¿Cuánto tengo en IBIT?", "¿qué compré y vendí?", "¿cuánto tengo en tecnología?".</li><li>"NVDA vs AMD": compara dos acciones.</li><li>"Avisame si AAPL baja de 200": crea una alerta.</li><li>"¿Cuánto compro con 500?": reparte según tu objetivo.</li><li>Tus mejores y peores posiciones, el riesgo y la diversificación.</li><li>La comparación con la Cartera Nasper y con el S&P 500.</li><li>El resumen del mercado del día y las noticias de tus activos.</li><li>Cualquier acción: escribí el ticker (por ejemplo <b>NVDA</b>) y te doy su puntaje fundamental.</li><li>Conceptos: Sharpe, beta, alfa, P/E, ROE, CEDEAR, dólar MEP, RSI…</li></ul>`;
}

// ---------- intención ----------
const TICK_STOP = new Set(["MI", "LA", "EL", "DE", "QUE", "UN", "Y", "O", "A", "ES", "LO", "EN", "SP", "S", "P", "USD", "ARS", "MEP", "PE", "ROE", "RSI", "MACD", "ETF", "IA", "CEDEAR", "TWR", "EBITDA", "OK", "HOLA"]);
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 1) return 9; const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; for (let j = 1; j <= b.length; j++) m[i][j] = i ? Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; } return m[a.length][b.length]; };
// ¿la frase tiene alguna de estas palabras (o una parecida, con un error de tipeo)?
const tiene = (n, claves) => { const pal = n.split(/[^a-z0-9ñ]+/).filter(Boolean); return claves.some((c) => (c.includes(" ") ? n.includes(c) : pal.some((w) => w.startsWith(c) || (c.length >= 5 && w.length >= 5 && lev(w.slice(0, c.length), c) <= 1)))); };
let ULTIMO = null, ULTIMO_T = null;
// palabras comunes del castellano que coinciden con un ticker (en minúscula no se toman como acción)
const PALABRAS = new Set("META CARA VALE COME LOMA MESA PARA COMO TODO BIEN CASA AUTO ALTO BAJA SUBE HOY MAS MES DIA QUE UNA UNO LAS LOS SON HAY VER DAR SOL LUZ MIA TUS SUS PAN GAS ORO RED BAR NOTA SEMANA PLAN AMOR VIDA DATO ESTA ESTO ESO ESA ESE DOS TRES CUAL CON SIN POR".split(" "));
async function responder(q, k) {
  const d = window.__datos ? window.__datos() : null;
  if (!d) return "<p>Estoy cargando los datos de la app, probá de nuevo en unos segundos.</p>";
  const F = { oport: oportunidades, chequeo, vivo: mercadoVivo, dolar, decT: (x) => (ULTIMO_T ? decisionTicker(x, ULTIMO_T, false) : oportunidades(x)), glosMep: () => glosario("mep"), resumen, extremos, riesgo, vscoco, mercado, noticias, dividendos, agenda, porque, movimientos, sector, coco, mes: (x) => periodo(x, "mes"), anio: (x) => periodo(x, "anio"), hoy: (x) => periodo(x, "hoy"), objetivo: (x) => planObjetivo(x, ""), alertaAyuda: () => crearAlerta(d, "") };
  const ir = (key) => { ULTIMO = key; return F[key](d); };
  if (k && F[k]) return ir(k);
  const n = norm(q);
  // tickers en mayúscula: palabras enteras (la "C" de "Cómo" no es Citigroup); de una sola letra, solo escritos como $C
  const m = [...q.matchAll(/(?<![\p{L}\d$])(\$?)([A-Z]{1,5}(?:\.[A-Z]{1,2})?)(?![\p{L}\d])/gu)];
  let cand = m.filter((x) => !TICK_STOP.has(x[2]) && (x[2].length >= 2 || x[1] === "$")).map((x) => x[2]);
  { // tickers escritos en minúscula: los de tu cartera, o los que sigue la app si no son palabras comunes
    const conoc = new Set(okMia(d) ? d.grupos(d.mia).map((g) => g.t) : []);
    const mins = q.split(/[^\p{L}.]+/u).filter((w) => /^[a-z.]+$/i.test(w)).map((w) => w.toUpperCase())
      .filter((w) => w.length >= 2 && !TICK_STOP.has(w) && (conoc.has(w) || (w.length >= 3 && !PALABRAS.has(w) && d.serie(w))));
    cand = [...new Set(cand.concat(mins))];
  }
  if (/^(gracias|genial|buenisimo|perfecto|joya|dale)\b/.test(n)) { ULTIMO = null; return "<p>¡De nada! Si querés, preguntame por otra acción o por tu cartera.</p>"; }
  if (/^(hola|buenas|buen dia|buenas tardes|buenas noches|que tal)\b/.test(n)) { ULTIMO = "resumen"; return `<p>¡Hola! ¿En qué te ayudo?</p>` + ayuda(); }
  if (tiene(n, ["avisa", "alerta", "notifica"])) { ULTIMO = "ticker"; return crearAlerta(d, q); }
  if (tiene(n, ["cuanto compro", "como reparto", "reparto", "rebalance", "objetivo"])) { ULTIMO = "riesgo"; return planObjetivo(d, q); }
  if (cand.length >= 2 && /\bvs\b|versus|contra|compar|o /.test(n)) { ULTIMO = "ticker"; return comparar(d, cand[0], cand[1]); }
  // "¿la compro?", "¿y su valor?": se refiere a la última acción de la que hablamos
  const quiere = tiene(n, ["compro", "comprar", "conviene", "vendo", "vender", "vale", "valor", "precio justo", "barata", "cara", "opinas", "recomend", "entro", "salgo"]);
  const vender = tiene(n, ["vendo", "vender", "salgo", "salir", "desarmo"]);
  if (!cand.length && tiene(n, ["que compro", "que conviene", "oportunidad", "barata", "recomend", "que acciones", "donde invierto", "en que invierto", "que me conviene", "que mirar", "subvaluad"])) return ir("oport");
  if (tiene(n, ["chequeo", "chequea", "revisa mi", "revisame", "salud de mi", "que vendo", "nota de mi", "analiza mi cartera"])) return ir("chequeo");
  if (!cand.length && /\b(compre|vendi|operaciones|movimientos|historial)\b/.test(n)) return ir("movimientos");
  if (!cand.length && ULTIMO_T && /\b(la|lo)\s+(compro|vendo|compraria|venderia|conviene)\b|\b(comprarla|venderla|comprarlo|venderlo)\b|\bsu (valor|precio)\b|\bcuanto vale\b|\b(esa|esta) accion\b/.test(n)) { ULTIMO = "ticker"; return decisionTicker(d, ULTIMO_T, vender); }
  if (!cand.length && !/\b(que es|que significa)\b/.test(n) && !/\b(gane|perdi|tengo|cartera|mes|ano|rindio)\b/.test(n) && tiene(n, ["dolar", "blue", "brecha", "contado con"])) return ir("dolar");
  if (tiene(n, ["como esta el mercado", "mercado ahora", "en vivo", "wall street hoy", "como abrio", "como cerro", "como viene el mercado"])) return ir("vivo");
  if (/\b(que es|que son|que significa|explica|como se calcula|definicion)\b/.test(n) || (n.split(" ").length <= 3 && GLOS.some(([r]) => r.test(n)))) { const g = glosario(n); if (g) { ULTIMO = null; return g; } }
  if (cand.length && tiene(n, ["cuanto tengo", "mi posicion", "tengo en", "cuantas"])) { const r = tenencia(d, cand[0]); if (r) { ULTIMO = "ticker"; return r; } }
  if (cand.length && quiere) { ULTIMO = "ticker"; return decisionTicker(d, cand[0], vender); }
  if (cand.length) { ULTIMO = "ticker"; ULTIMO_T = cand[0]; return (tenencia(d, cand[0]) || "") + (await ticker(d, cand[0])); }
  if (tiene(n, ["por que", "porque", "de donde", "explicame"])) return ir("porque");
  if (tiene(n, ["este mes", "el mes", "mensual"])) return ir("mes");
  if (tiene(n, ["este año", "en el año", "en el ano", "anual", "ytd"])) return ir("anio");
  if (tiene(n, ["hoy gane", "hoy perdi", "ultimo dia", "gane hoy", "perdi hoy"])) return ir("hoy");
  if (tiene(n, ["compre", "vendi", "operacion", "movimiento", "historial"])) return ir("movimientos");
  if (tiene(n, ["sector", "tecnolog", "rubro", "industria"])) return ir("sector");
  if (tiene(n, ["hizo coco", "coco compro", "coco vendio", "movimientos de coco", "que compro coco"])) return ir("coco");
  if (tiene(n, ["resum", "como va", "como esta mi", "como vengo", "estado de mi", "mi cartera", "que onda", "como voy", "saldo", "capital"])) return ir("resumen");
  if (tiene(n, ["mejor", "peor", "ganando", "perdiendo"])) return ir("extremos");
  if (tiene(n, ["riesgo", "diversific", "concentr", "volatil", "beta"])) return ir("riesgo");
  if (tiene(n, ["coco", "compar"])) return ir("vscoco");
  if (tiene(n, ["noticia", "novedad"])) return ir("noticias");
  if (tiene(n, ["evento", "calendario", "balance", "resultado", "agenda", "se viene"])) return ir("agenda");
  if (tiene(n, ["dividend", "cobre", "cobro"])) return ir("dividendos");
  if (tiene(n, ["mercado", "hoy", "paso", "wall street", "s&p", "sp500"])) return ir(window.__vivo ? "vivo" : "mercado");
  const g = glosario(n); if (g) return g;
  ULTIMO = null;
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
    const fu = (ULTIMO && SIGUE[ULTIMO]) || [];
    w.innerHTML = r + (fu.length ? `<div class="as-fu">${fu.map(([kk, t]) => `<button type="button" data-fu="${kk}">${esc(t)}</button>`).join("")}</div>` : "") + (window.speechSynthesis ? `<button type="button" class="as-oir" data-oir aria-label="Escuchar la respuesta">${ICO.oir} Escuchar</button>` : "");
  } catch (e) { w.innerHTML = "<p>Hubo un problema al armar la respuesta. Probá de nuevo.</p>"; }
  // si la respuesta es larga, se muestra desde el principio (no desde el final)
  const log = $("asLog"), arriba = w.offsetTop - log.offsetTop - 8;
  log.scrollTop = w.offsetHeight > log.clientHeight - 40 ? arriba : log.scrollHeight;
  if (window.__track) window.__track("asistente-" + (k || "libre"));
}
function abrir(on) {
  const p = $("asPanel"), b = $("asFab");
  p.hidden = !on; b.setAttribute("aria-expanded", String(on)); b.classList.toggle("on", on);
  document.body.classList.toggle("as-open", on);
  if (on) {
    if (!$("asLog").childElementCount) {
      msg(`<p>¡Hola! Soy el asistente de la app. Preguntame por tu cartera, la Cartera Nasper, el mercado o cualquier acción, por ejemplo <b>"¿compro NVDA?"</b>. También podés hablarme con el micrófono.</p>
        <div class="as-sug">${[["oport", ICO.buscar, "Qué conviene mirar hoy", "las mejores a buen precio"], ["chequeo", ICO.chequeo, "Chequeo de mi cartera", "nota y qué revisar"], ["vivo", ICO.sube, "El mercado ahora", "índices y sectores"], ["dolar", ICO.billete, "El dólar", "MEP, CCL y brecha"]]
          .map(([k, ic, t, d]) => `<button type="button" data-fu="${k}" data-q="${esc(t)}"><span class="as-sug-i" aria-hidden="true">${ic}</span><b>${esc(t)}</b><small>${esc(d)}</small></button>`).join("")}</div>`, "ia");
      const d = window.__datos ? window.__datos() : null, nv = d ? novedades(d) : null;
      if (nv) { const w = msg(nv, "ia"); w.innerHTML += `<div class="as-fu"><button type="button" data-fu="resumen">Ver el resumen completo</button><button type="button" data-fu="porque">¿Por qué?</button></div>`; }
    }
    setTimeout(() => $("asIn").focus({ preventScroll: true }), 50);
  }
}
function iniciar() {
  $("asChips").innerHTML = PRESETS.map(([k, t]) => `<button type="button" data-k="${k}">${esc(t)}</button>`).join("");
  $("asChips").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) preguntar(b.textContent, b.dataset.k === "glosario" ? null : b.dataset.k); });
  if (window.speechSynthesis) speechSynthesis.getVoices();
  $("asFab").onclick = () => abrir($("asPanel").hidden);
  $("asX").onclick = () => abrir(false);
  $("asForm").onsubmit = (e) => { e.preventDefault(); const v = $("asIn").value; $("asIn").value = ""; preguntar(v); };
  // preguntar hablando (reconocimiento de voz del navegador)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $("asMic");
  if (SR && mic) {
    mic.hidden = false;
    let rec = null;
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = "es-AR"; rec.interimResults = true; rec.maxAlternatives = 1;
      mic.classList.add("on"); $("asIn").placeholder = "Te escucho…";
      rec.onresult = (ev) => { const r = ev.results[ev.results.length - 1]; $("asIn").value = r[0].transcript; if (r.isFinal) { const v = $("asIn").value; $("asIn").value = ""; preguntar(v); } };
      rec.onend = rec.onerror = () => { mic.classList.remove("on"); $("asIn").placeholder = "Preguntá algo o escribí un ticker…"; rec = null; };
      rec.start();
    };
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("asPanel").hidden) abrir(false); });
  // botones dentro de las respuestas
  $("asLog").addEventListener("click", (e) => {
    const f = e.target.closest("[data-fu]"); if (f) { preguntar(f.dataset.q || f.textContent, f.dataset.fu); return; }
    const o = e.target.closest("[data-oir]");
    if (o) { const t = o.closest(".as-m").cloneNode(true); t.querySelectorAll(".as-fu,.as-oir,.as-n").forEach((x) => x.remove()); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.textContent.replace(/\s+/g, " ")); u.lang = "es-AR"; const v = speechSynthesis.getVoices().find((x) => /^es/.test(x.lang)); if (v) u.voice = v; speechSynthesis.speak(u); return; }
    const b = e.target.closest("[data-fund],[data-graf],[data-ir]"); if (!b) return;
    abrir(false);
    if (b.dataset.ir) { const t = document.getElementById("t-" + b.dataset.ir); if (t) t.click(); }
  });
}
iniciar();
window.__asisListo = true;
