// Simulador: "¿cuánto tendría hoy si…?" (lo que hacen testfol.io o Portfolio Visualizer, para una acción).
// Monto inicial + aporte mensual, desde una fecha, con dos estrategias, siempre contra el S&P 500 (SPY) con los mismos aportes.
// Usa las velas diarias que ya baja la solapa Gráficos. Sin dividendos ni comisiones.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (x, d = 0) => window.nfAR(x, d, d);
const usd = (x) => "US$ " + nf(x, x >= 100 ? 0 : 2);
const pc = (v, d = 1) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v) * 100, d) + "%");
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };

let cfg = { ini: 1000, mes: 100, anios: "5", est: "bh" };
try { cfg = { ...cfg, ...JSON.parse(LS.get("sim.cfg") || "{}") }; } catch (e) { /* por defecto */ }
let chart = null;

// media móvil simple de n días (null hasta tener n datos)
function sma(c, n) {
  const out = new Array(c.length).fill(null); let s = 0;
  for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= n) s -= c[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}

// Corre la estrategia sobre la serie (fechas t, cierres c) desde el índice i0.
// bh: compra todo y mantiene. tend: invertido solo si el cierre de AYER estaba arriba de la media de 200 días (sin mirar el futuro).
export function simular(t, c, i0, { ini, mes, est }) {
  const m200 = est === "tend" ? sma(c, 200) : null;
  let acc = 0, caja = ini, puesto = ini, idx = 1, maxI = 1, dd = 0, valAnt = null, mesAnt = t[i0].slice(0, 7), ops = 0, dentro = false;
  const serie = [];
  for (let i = i0; i < t.length; i++) {
    const p = c[i];
    const antes = acc * p + caja;
    if (valAnt != null && valAnt > 0) { idx *= antes / valAnt; maxI = Math.max(maxI, idx); dd = Math.min(dd, idx / maxI - 1); }
    if (i > i0 && t[i].slice(0, 7) !== mesAnt) { caja += mes; puesto += mes; mesAnt = t[i].slice(0, 7); }
    const quiere = est === "bh" ? true : i > 0 && m200[i - 1] != null && c[i - 1] > m200[i - 1];
    if (quiere) { if (caja > 0) { acc += caja / p; caja = 0; } if (!dentro) { dentro = true; ops++; } }
    else { if (acc > 0) { caja += acc * p; acc = 0; } if (dentro) { ops++; dentro = false; } }
    const val = acc * p + caja;
    valAnt = val;
    serie.push([t[i], val, puesto]);
  }
  const anios = Math.max(1 / 12, (Date.parse(t[t.length - 1]) - Date.parse(t[i0])) / (365.25 * 864e5));
  return { serie, final: serie[serie.length - 1][1], puesto, anual: Math.pow(idx, 1 / anios) - 1, total: idx - 1, dd, ops, anios };
}

function desdeIdx(t, anios) {
  if (anios === "max") return 0;
  const d = new Date(Date.parse(t[t.length - 1]) - (+anios) * 365.25 * 864e5).toISOString().slice(0, 10);
  const i = t.findIndex((x) => x >= d);
  return Math.max(0, i);
}

// box: contenedor · t: ticker · velas(t): promesa de {t, c, …} · nombre: texto
export async function renderSimulador(box, tk, velas, nombre = "") {
  box.innerHTML = `<div class="card-h"><div><h2>Simulador: ¿cuánto tendrías hoy?</h2><p class="sub">Invirtiendo en ${esc(tk)}${nombre ? " (" + esc(nombre) + ")" : ""}, comparado con el S&amp;P 500 con la misma plata</p></div></div>
    <form class="sim-f" id="simF">
      <label><span>Monto inicial (US$)</span><input id="simIni" type="number" inputmode="decimal" min="0" step="100" value="${cfg.ini}"></label>
      <label><span>Aporte por mes (US$)</span><input id="simMes" type="number" inputmode="decimal" min="0" step="10" value="${cfg.mes}"></label>
      <label><span>Desde hace</span><select id="simAn"><option value="1">1 año</option><option value="3">3 años</option><option value="5">5 años</option><option value="10">10 años</option><option value="max">Todo el historial</option></select></label>
      <label><span>Estrategia</span><select id="simEst"><option value="bh">Comprar y mantener</option><option value="tend">Solo con tendencia a favor (media de 200 días)</option></select></label>
    </form>
    <p class="sub sim-exp" id="simExp"></p>
    <div id="simRes" aria-live="polite"><p class="sub">Calculando…</p></div>
    <div class="sim-g" id="simG" role="img" aria-label="Evolución de lo invertido"></div>
    <p class="note">Simulación con los precios de cierre de cada día, sin dividendos, impuestos ni comisiones. Los aportes entran el primer día hábil de cada mes. Lo que pasó no garantiza lo que va a pasar.</p>`;
  const $ = (id) => box.querySelector("#" + id);
  $("simAn").value = cfg.anios; $("simEst").value = cfg.est;
  let A, B;
  try { [A, B] = await Promise.all([velas(tk), tk === "SPY" ? null : velas("SPY").catch(() => null)]); }
  catch (e) { $("simRes").innerHTML = `<p class="sub">No hay historial de precios de ${esc(tk)} para simular.</p>`; return; }
  if (!A || !A.t || A.t.length < 30) { $("simRes").innerHTML = `<p class="sub">No hay historial de precios de ${esc(tk)} para simular.</p>`; return; }
  const correr = () => {
    cfg = { ini: Math.max(0, +$("simIni").value || 0), mes: Math.max(0, +$("simMes").value || 0), anios: $("simAn").value, est: $("simEst").value };
    LS.set("sim.cfg", JSON.stringify(cfg));
    $("simExp").textContent = cfg.est === "tend" ? "Tendencia a favor: estás invertido solo mientras el precio está arriba de su media de 200 días; si cae abajo, vendés y esperás en dólares. Busca esquivar las caídas largas, a cambio de perderte algunos rebotes." : "Comprar y mantener: comprás con cada aporte y no vendés nunca.";
    if (!cfg.ini && !cfg.mes) { $("simRes").innerHTML = `<p class="sub">Poné un monto inicial o un aporte por mes.</p>`; return; }
    const i0 = desdeIdx(A.t, cfg.anios);
    const desde = A.t[i0];
    const R = simular(A.t, A.c, i0, cfg);
    let S = null;
    if (B && B.t) { const j0 = B.t.findIndex((x) => x >= desde); if (j0 >= 0) S = simular(B.t, B.c, j0, { ...cfg, est: "bh" }); }
    const gan = R.final - R.puesto, corto = (Date.parse(A.t[A.t.length - 1]) - Date.parse(desde)) / 864e5 < 300;
    const vs = S ? R.final - S.final : null;
    $("simRes").innerHTML = `<div class="sim-k">
      <div><span class="lbl">Pusiste en total</span><b>${usd(R.puesto)}</b><small>desde el ${desde.split("-").reverse().join("/")}</small></div>
      <div><span class="lbl">Tendrías hoy</span><b class="${gan >= 0 ? "pos" : "neg"}">${usd(R.final)}</b><small>${gan >= 0 ? "ganaste" : "perdiste"} ${usd(Math.abs(gan))}</small></div>
      <div><span class="lbl">Rendimiento ${corto ? "total" : "por año"}</span><b class="${R.anual >= 0 ? "pos" : "neg"}">${pc(corto ? R.total : R.anual)}</b><small>sin contar el efecto de los aportes</small></div>
      <div><span class="lbl">Peor caída en el camino</span><b class="neg">${pc(R.dd)}</b><small>desde un máximo hasta el piso</small></div>
    </div>
    ${S ? `<p class="sim-vs ${vs >= 0 ? "pos" : "neg"}">Con la misma plata en el S&amp;P 500 tendrías <b>${usd(S.final)}</b> (${pc(S.anual)} por año, peor caída ${pc(S.dd)}). ${vs >= 0 ? `${esc(tk)} le ganó por <b>${usd(vs)}</b>.` : `${esc(tk)} quedó <b>${usd(-vs)}</b> abajo.`}</p>` : ""}
    ${cfg.est === "tend" ? `<p class="sub">La estrategia entró o salió ${R.ops} ${R.ops === 1 ? "vez" : "veces"}.</p>` : ""}`;
    dibujar(R, S);
  };
  const dibujar = (R, S) => {
    const el = $("simG"), LW = window.LightweightCharts;
    if (!LW) return;
    if (chart) { try { chart.remove(); } catch (e) { /* ya cerrado */ } chart = null; }
    el.innerHTML = "";
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
    chart = LW.createChart(el, { autoSize: true, layout: { background: { type: "solid", color: v("--surface") }, textColor: v("--mut"), fontFamily: "'Sofia Sans', system-ui, sans-serif", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: v("--grid") || "rgba(135,150,176,.14)" } }, rightPriceScale: { borderColor: v("--line") }, timeScale: { borderColor: v("--line") },
      handleScroll: false, handleScale: false, localization: { locale: window.LOC || "es-AR", dateFormat: "dd/MM/yy", priceFormatter: (x) => "US$ " + nf(x, 0) } });
    const sem = (s) => s.filter((_, i) => i % 3 === 0 || i === s.length - 1);
    const linea = (color, datos, titulo, estilo = 0) => { const s = chart.addSeries(LW.LineSeries, { color, lineWidth: 2, lineStyle: estilo, priceLineVisible: false, lastValueVisible: true, title: titulo }); s.setData(datos); };
    linea(v("--accent") || "#4c8dff", sem(R.serie).map(([time, val]) => ({ time, value: val })), tk);
    if (S) linea("#f5b942", sem(S.serie).map(([time, val]) => ({ time, value: val })), "S&P 500");
    linea(v("--mut") || "#8796b0", sem(R.serie).map(([time, , p]) => ({ time, value: p })), "Lo que pusiste", 2);
    chart.timeScale().fitContent();
  };
  $("simF").addEventListener("input", correr);
  $("simF").addEventListener("change", correr);
  $("simF").addEventListener("submit", (e) => e.preventDefault());
  correr();
}
