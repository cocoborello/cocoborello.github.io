// Funciones profesionales del tablero: mapa de calor, calendario de resultados y dividendos,
// objetivo y rebalanceo, alertas de precio propias, riesgo por activo, valuación al 31/12 y reporte en PDF.
// Todo se calcula en el navegador; el objetivo y las alertas se guardan en este dispositivo.
import { renderAnalisis } from "./analisis.js?v=202612051436";
import { mapaCalor } from "./mapacalor.js?v=202612051436";

const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };
const nf = (x, d = 1) => nfAR(Number(x), d, d);
const ultimo = (s) => (s && s.length ? s[s.length - 1] : null);
const precioAl = (s, f) => { if (!s) return null; let p = null; for (const [d, v] of s) { if (d > f) break; p = v; } return p; };
const varDia = (s) => (s && s.length > 1 ? s[s.length - 1][1] / s[s.length - 2][1] - 1 : null);
const dias = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
const enPesos = () => !!(window.PREF && window.PREF.enPesos && window.PREF.enPesos());

export function renderPro(root, A, o, X) {
  const mia = !!o.money;
  heat(X.q("heat"), A, X);
  calendario(X.q("cal"), A, X, mia);
  if (mia) { objetivo(X.q("obj"), A, X); alertasCard(X.q("palert"), X); valuacion(X.q("val31"), A, X); }
  riesgo(X.q("riesgo"), A, X);
  try { renderAnalisis(X.q("anaPro"), A, o, X); } catch (e) { console.error("analisis", e); }
  X.q("pdf").onclick = () => reporte(A, o, X);
}

// ---------- mapa de calor (treemap): ver mapacalor.js ----------
// colores sólidos (texto blanco legible en modo día y noche): de gris a verde o rojo según la variación
function colorVar(v, escala) {
  if (v == null) return "#4b5568";
  const k = Math.min(1, Math.abs(v) / escala), mix = (a, b) => Math.round(a + (b - a) * (0.25 + 0.75 * k));
  const [r, g, b] = v >= 0 ? [mix(75, 8), mix(85, 122), mix(104, 74)] : [mix(75, 178), mix(85, 34), mix(104, 54)];
  return `rgb(${r},${g},${b})`;
}
function heat(el, A, X) {
  if (!el) return;
  const G = X.G.filter((g) => g.w > 0);
  if (G.length < 2) { el.innerHTML = ""; return; }
  const modo = LS.get("cc.heat") || "dia";
  const val = (g) => (modo === "dia" ? varDia(X.S[g.t]) : g.r);
  const esc = modo === "dia" ? 0.04 : 0.4;
  const px = (t) => { const s = X.S[t]; return s && s.length ? s[s.length - 1][1] : null; };
  el.innerHTML = `<section class="card"><div class="card-h"><h2>Mapa de calor</h2><div class="seg-p" role="group" aria-label="Color según"><button type="button" data-hm="dia" aria-pressed="${modo === "dia"}">Hoy</button><button type="button" data-hm="tot" aria-pressed="${modo === "tot"}">Desde la compra</button></div></div>
    <div class="hm-box"></div>
    <p class="note">El tamaño es el peso de cada posición y el color, ${modo === "dia" ? "la variación de hoy (en vivo con el mercado abierto)" : "el resultado desde la compra"}. Tocá un cuadro para ver su gráfico; acercá con + o pellizcando y arrastrá para moverte.</p></section>`;
  mapaCalor(el.querySelector(".hm-box"), G.map((g) => { const r = val(g), p = px(g.t); return { k: g.t, t: g.t, v: g.w, color: colorVar(r, esc), linea1: X.pc(r), linea2: `${X.pcu(g.w)} de la cartera${p ? " · US$ " + (p >= 1000 ? Math.round(p).toLocaleString((window.LOC || "es-AR")) : p.toLocaleString((window.LOC || "es-AR"), { maximumFractionDigits: 2 })) : ""}`, titulo: `${g.t}: ${X.pc(r)} · peso ${X.pcu(g.w)}` }; }),
    { alto: G.length <= 3 ? 240 : G.length <= 6 ? 320 : 420, etiqueta: "Mapa de calor de tu cartera", alTocar: (t) => (window.__irA ? window.__irA(t, "tec") : null), ley: [colorVar(-esc, esc), colorVar(0, esc), colorVar(esc, esc), "−" + Math.round(esc * 100) + "%", "+" + Math.round(esc * 100) + "%"] });
  el.querySelectorAll("[data-hm]").forEach((b) => (b.onclick = () => { LS.set("cc.heat", b.dataset.hm); heat(el, A, X); }));
}

// ---------- calendario de resultados y dividendos ----------
export function eventos(tickers, CAL, hoy, hasta = 60) {
  const ev = (CAL && CAL.ev) || {}, out = [];
  [...new Set(tickers)].forEach((t) => {
    const e = ev[t]; if (!e) return;
    if (e.r) out.push({ t, f: e.r, k: "r" });
    if (e.ex) out.push({ t, f: e.ex, k: "ex", div: e.div });
    if (e.pago && e.pago !== e.ex) out.push({ t, f: e.pago, k: "pago", div: e.div });
  });
  return out.filter((x) => x.f >= hoy && dias(hoy, x.f) <= hasta).sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.t < b.t ? -1 : 1));
}
const EVN = { r: ["Presenta resultados", "r"], ex: ["Fecha ex-dividendo", "ex"], pago: ["Paga dividendo", "pago"] };
function calendario(el, A, X, mia) {
  if (!el) return;
  const ts = X.G.map((g) => g.t);
  if (!ts.length) { el.innerHTML = ""; return; }
  const L = eventos(ts, X.CAL, X.today);
  const cuando = (f) => { const n = dias(X.today, f); return n === 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`; };
  el.innerHTML = `<section class="card"><div class="card-h"><h2>Próximos eventos</h2><span class="sub">resultados y dividendos · 60 días</span></div>
    ${!X.CAL ? `<div class="empty">El calendario se actualiza cada día hábil a la noche: aparece después de la próxima actualización.</div>`
      : L.length ? `<ul class="cal">${L.map((x) => `<li class="cal-${EVN[x.k][1]}"><div class="cal-d"><b>${x.f.slice(8, 10)}</b><span>${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][+x.f.slice(5, 7) - 1]}</span></div>
        <div><button type="button" class="tkl" data-fund="${X.esc(x.t)}">${X.esc(x.t)}</button> · ${EVN[x.k][0]}${x.div && x.k !== "r" ? ` <span class="sub">(último: US$ ${nf(x.div, 2)} por acción)</span>` : ""}<div class="sub">${cuando(x.f)}</div></div></li>`).join("")}</ul>`
      : `<div class="empty">No hay presentaciones de resultados ni dividendos en los próximos 60 días.</div>`}
    <p class="note">Fechas de Yahoo Finance; las empresas a veces las confirman o cambian sobre la marcha.${mia ? " También te las avisamos en el email diario." : ""}</p></section>`;
}

// ---------- objetivo y rebalanceo ----------
function objetivo(el, A, X) {
  if (!el) return;
  const G = X.G;
  if (!G.length) { el.innerHTML = ""; return; }
  const key = "cc.obj." + (X.uid || "anon");
  let obj = {}; try { obj = JSON.parse(LS.get(key) || "{}"); } catch (e) { obj = {}; }
  const tieneObj = G.some((g) => obj[g.t] != null);
  const val = (g) => (g.qty != null && g.v != null ? g.qty * g.v : null);
  const V = G.reduce((s, g) => s + (val(g) || 0), 0), conPlata = A.pond && V > 0;
  const suma = G.reduce((s, g) => s + (+obj[g.t] || 0), 0);
  const filas = G.map((g) => { const t = obj[g.t] != null ? +obj[g.t] / 100 : null, d = t == null ? null : g.w - t; return { g, t, d }; });
  const aporteTxt = LS.get(key + ".ap") || "";
  el.innerHTML = `<section class="card"><div class="card-h"><h2>Objetivo y rebalanceo</h2><span class="sub">peso que querés para cada activo</span></div>
    <div class="tbl-wrap"><table class="mtab obj"><thead><tr><th>Activo</th><th class="n">Hoy</th><th class="n">Objetivo</th><th class="n">Desvío</th></tr></thead><tbody>
    ${filas.map(({ g, t, d }) => `<tr><td><b>${X.esc(g.t)}</b></td><td class="n">${X.pcu(g.w)}</td><td class="n"><label class="obj-in"><input type="number" inputmode="decimal" min="0" max="100" step="0.5" data-obj="${X.esc(g.t)}" value="${t == null ? "" : +(t * 100).toFixed(1)}" aria-label="Objetivo de ${X.esc(g.t)} en %"><span>%</span></label></td><td class="n ${d == null ? "" : Math.abs(d) < 0.02 ? "" : d > 0 ? "neg" : "pos"}">${d == null ? "—" : (d > 0 ? "+" : d < 0 ? "−" : "") + nf(Math.abs(d * 100), 1) + " pts"}</td></tr>`).join("")}
    </tbody><tfoot><tr><td>Total</td><td class="n">100%</td><td class="n ${tieneObj && Math.abs(suma - 100) > 0.5 ? "neg" : ""}">${tieneObj ? nf(suma, 1) + "%" : "—"}</td><td></td></tr></tfoot></table></div>
    <div class="row-btns"><button class="btn ghost sm" type="button" data-oa="igual">Mismo peso para todos</button><button class="btn ghost sm" type="button" data-oa="hoy">Usar los pesos de hoy</button>${tieneObj ? `<button class="btn link" type="button" data-oa="borrar">Borrar objetivo</button>` : ""}</div>
    ${tieneObj && Math.abs(suma - 100) > 0.5 ? `<p class="msg err">Los objetivos suman ${nf(suma, 1)}%: tienen que sumar 100%.</p>` : ""}
    ${tieneObj && Math.abs(suma - 100) <= 0.5 ? (conPlata ? `<div class="obj-ap"><label>¿Cuánto vas a invertir? <span class="sub">(${enPesos() ? "en pesos" : "en dólares"})</span><input type="number" inputmode="decimal" min="0" step="any" id="objAp" value="${X.esc(aporteTxt)}" placeholder="Ej.: ${enPesos() ? "500000" : "500"}"></label></div><div id="objPlan"></div>`
      : `<p class="note">Para calcular cuánto comprar de cada uno, cargá la cantidad de acciones en todas tus compras.</p>`) : ""}
    <p class="note">El desvío es la diferencia entre el peso de hoy y tu objetivo (+ = tenés de más). El objetivo se guarda en este dispositivo. Es una herramienta de cálculo, no una recomendación.</p></section>`;
  const guardar = (o2) => { LS.set(key, JSON.stringify(o2)); objetivo(el, A, X); };
  el.querySelectorAll("[data-obj]").forEach((i) => (i.onchange = () => { const v = i.value === "" ? null : Math.max(0, Math.min(100, +String(i.value).replace(",", "."))); const o2 = { ...obj }; if (v == null || isNaN(v)) delete o2[i.dataset.obj]; else o2[i.dataset.obj] = v; guardar(o2); }));
  el.querySelectorAll("[data-oa]").forEach((b) => (b.onclick = () => {
    if (b.dataset.oa === "borrar") return guardar({});
    const o2 = {}; G.forEach((g) => { o2[g.t] = b.dataset.oa === "igual" ? +(100 / G.length).toFixed(2) : +(g.w * 100).toFixed(1); }); guardar(o2);
  }));
  const ap = el.querySelector("#objAp");
  if (ap) {
    const plan = () => {
      LS.set(key + ".ap", ap.value);
      let C = +String(ap.value).replace(",", "."); const box = el.querySelector("#objPlan");
      if (!(C > 0)) { box.innerHTML = rebalanceoTotal(G, obj, V, X, val); return; }
      if (enPesos()) C = window.PREF.desdePesos(C); else if (window.PREF.brokerActivo()) C = C * window.PREF.mep / window.PREF.ccl;
      const tot = V + C, nec = G.map((g) => ({ g, n: Math.max(0, tot * (+obj[g.t] || 0) / 100 - (val(g) || 0)) }));
      const sN = nec.reduce((s, x) => s + x.n, 0), k = sN > C ? C / sN : 1;
      const compras = nec.filter((x) => x.n * k >= 1).map((x) => ({ ...x, m: x.n * k }));
      box.innerHTML = compras.length ? `<p class="obj-h">Para acercarte a tu objetivo con ese aporte, comprá:</p><ul class="obj-l">${compras.map((x) => `<li><b>${X.esc(x.g.t)}</b> <span>${X.usd(x.m)}</span>${x.g.v ? ` <small>≈ ${nf(x.m / x.g.v, x.m / x.g.v < 10 ? 2 : 0)} acciones de EE. UU.</small>` : ""}</li>`).join("")}</ul>${sN > C ? `<p class="note">Con ese aporte no alcanza para llegar del todo al objetivo; se reparte entre los activos que están más abajo.</p>` : ""}`
        : `<p class="note">Ya estás en tu objetivo: repartí el aporte según los porcentajes.</p>`;
    };
    ap.oninput = plan; plan();
  }
}
function rebalanceoTotal(G, obj, V, X, val) {
  const L = G.map((g) => ({ g, m: V * (+obj[g.t] || 0) / 100 - (val(g) || 0) })).filter((x) => Math.abs(x.m) >= 1).sort((a, b) => b.m - a.m);
  if (!L.length) return `<p class="note">Estás en tu objetivo.</p>`;
  return `<p class="obj-h">Sin aportar plata nueva, para volver al objetivo:</p><ul class="obj-l">${L.map((x) => `<li><b>${X.esc(x.g.t)}</b> <span class="${x.m > 0 ? "pos" : "neg"}">${x.m > 0 ? "Comprar" : "Vender"} ${X.usd(Math.abs(x.m))}</span></li>`).join("")}</ul><p class="note">O escribí arriba cuánto vas a invertir y te digo cómo repartirlo sin vender nada.</p>`;
}

// ---------- alertas de precio propias ----------
const keyAl = (uid) => "cc.palert." + (uid || "anon");
function leerAl(uid) { try { return JSON.parse(LS.get(keyAl(uid)) || "[]"); } catch (e) { return []; } }
export function agregarAlerta(uid, a) { const L = leerAl(uid); if (L.length >= 30) return false; LS.set(keyAl(uid), JSON.stringify(L.concat(a))); document.dispatchEvent(new CustomEvent("palert")); return true; }
export const leerObjetivo = (uid) => { try { return JSON.parse(LS.get("cc.obj." + (uid || "anon")) || "{}"); } catch (e) { return {}; } };
export function alertasPropias(S, uid) {
  return leerAl(uid).map((a) => { const u = ultimo(S[a.t]); if (!u) return null; const p = u[1]; const ok = a.c === "<" ? p <= a.p : p >= a.p; return ok ? { k: a.c === "<" ? "neg" : "pos", ic: "🔔", tk: a.t, t: `<b>${a.t}</b> ${a.c === "<" ? "bajó de" : "superó"} tu alerta de US$ ${nf(a.p, 2)}: cerró en US$ ${nf(p, 2)}.` } : null; }).filter(Boolean);
}
function alertasCard(el, X) {
  if (!el) return;
  const L = leerAl(X.uid);
  const opts = Object.keys(X.S).sort();
  el.innerHTML = `<section class="card"><div class="card-h"><h2>Alertas de precio</h2><span class="sub">te avisamos arriba, en Alertas</span></div>
    <form class="pal-f" id="palF"><input id="palT" list="palList" placeholder="Ticker" maxlength="10" autocapitalize="characters" aria-label="Ticker" required>
      <select id="palC" aria-label="Condición"><option value="<">baja de</option><option value=">">sube de</option></select>
      <label class="pal-p"><span>US$</span><input id="palP" type="number" inputmode="decimal" step="any" min="0" placeholder="Precio" aria-label="Precio en dólares" required></label>
      <button class="btn primary sm" type="submit">Agregar</button><datalist id="palList">${opts.map((t) => `<option value="${X.esc(t)}">`).join("")}</datalist></form>
    <div class="msg" id="palMsg"></div>
    ${L.length ? `<ul class="pal">${L.map((a, i) => { const u = ultimo(X.S[a.t]), p = u ? u[1] : null, ok = p != null && (a.c === "<" ? p <= a.p : p >= a.p), dist = p ? a.p / p - 1 : null;
      return `<li class="${ok ? "on" : ""}"><div><button type="button" class="tkl" data-graf="${X.esc(a.t)}">${X.esc(a.t)}</button> ${a.c === "<" ? "baja de" : "sube de"} <b>US$ ${nf(a.p, 2)}</b><div class="sub">${p == null ? "Sin precio en la base de la app (se controla con los activos que la app sigue cada día)." : ok ? `<b class="${a.c === "<" ? "neg" : "pos"}">Activada</b> · último cierre US$ ${nf(p, 2)}` : `Último cierre US$ ${nf(p, 2)} · le falta ${a.c === "<" ? "bajar" : "subir"} ${nf(Math.abs(dist * 100), 1)}%`}</div></div><button class="btn link" type="button" data-pald="${i}" aria-label="Borrar alerta">Borrar</button></li>`; }).join("")}</ul>`
      : `<div class="empty">Todavía no tenés alertas. Ejemplo: AAPL baja de 200.</div>`}
    <p class="note">Se controlan con el precio de cierre de cada día hábil. Las alertas se guardan en este dispositivo.</p></section>`;
  const save = (L2) => { LS.set(keyAl(X.uid), JSON.stringify(L2)); alertasCard(el, X); document.dispatchEvent(new CustomEvent("palert")); };
  el.querySelector("#palF").onsubmit = (e) => {
    e.preventDefault();
    const t = el.querySelector("#palT").value.toUpperCase().trim(), p = +String(el.querySelector("#palP").value).replace(",", "."), c = el.querySelector("#palC").value;
    if (!/^[A-Z0-9.\-]{1,10}$/.test(t) || !(p > 0)) { el.querySelector("#palMsg").textContent = "Escribí un ticker y un precio válidos."; return; }
    if (L.length >= 30) { el.querySelector("#palMsg").textContent = "Máximo 30 alertas."; return; }
    save(L.concat({ t, c, p }));
  };
  el.querySelectorAll("[data-pald]").forEach((b) => (b.onclick = () => save(L.filter((_, i) => i !== +b.dataset.pald))));
}

// ---------- riesgo por activo ----------
function riesgo(el, A, X) {
  if (!el) return;
  const G = X.G.filter((g) => g.w > 0 && X.S[g.t] && X.S[g.t].length > 60);
  if (G.length < 2) { el.innerHTML = ""; return; }
  // retornos diarios del último año, en fechas comunes
  const maps = G.map((g) => new Map(X.S[g.t])), fechas = X.S[G[0].t].map((x) => x[0]).slice(-253).filter((f) => maps.every((m) => m.has(f)));
  if (fechas.length < 40) { el.innerHTML = ""; return; }
  const R = G.map((g, i) => { const m = maps[i]; const r = []; for (let k = 1; k < fechas.length; k++) r.push(Math.log(m.get(fechas[k]) / m.get(fechas[k - 1]))); return r; });
  const n = R[0].length, mu = R.map((r) => r.reduce((s, x) => s + x, 0) / n);
  const cov = R.map((a, i) => R.map((b, j) => { let s = 0; for (let k = 0; k < n; k++) s += (a[k] - mu[i]) * (b[k] - mu[j]); return (s / (n - 1)) * 252; }));
  const tw = G.reduce((s, g) => s + g.w, 0), w = G.map((g) => g.w / tw);
  const Sw = cov.map((row) => row.reduce((s, c, j) => s + c * w[j], 0)), vp = w.reduce((s, wi, i) => s + wi * Sw[i], 0);
  const filas = G.map((g, i) => ({ t: g.t, w: w[i], vol: Math.sqrt(cov[i][i]), ap: vp > 0 ? (w[i] * Sw[i]) / vp : null })).sort((a, b) => b.ap - a.ap);
  const cor = (i, j) => cov[i][j] / Math.sqrt(cov[i][i] * cov[j][j]);
  const nG = Math.min(G.length, 10), mx = filas[0].ap || 1;
  const prom = (() => { let s = 0, c = 0; for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { s += cor(i, j); c++; } return c ? s / c : null; })();
  const extra = riesgoCartera(G, R, w, fechas, Math.sqrt(vp), X);
  el.innerHTML = extra + `<section class="card"><div class="card-h"><h2>Riesgo por activo</h2><span class="sub">último año · ${fechas.length} ruedas</span></div>
    <p class="sub">Volatilidad estimada de la cartera: <b>${X.pcu(Math.sqrt(vp))}</b> anual. Correlación promedio entre tus activos: <b>${prom == null ? "—" : nf(prom, 2)}</b> ${prom == null ? "" : prom > 0.6 ? "(alta: se mueven muy parecido)" : prom > 0.3 ? "(moderada)" : "(baja: buena diversificación)"}.</p>
    <div class="tbl-wrap"><table class="mtab rk"><thead><tr><th>Activo</th><th class="n">Peso</th><th class="n">Volatilidad</th><th>Aporte al riesgo</th></tr></thead><tbody>
    ${filas.map((f) => `<tr><td><button type="button" class="tkl" data-fund="${X.esc(f.t)}">${X.esc(f.t)}</button></td><td class="n">${X.pcu(f.w)}</td><td class="n">${X.pcu(f.vol)}</td><td><div class="rk-b"><span>${X.pcu(f.ap)}</span><div class="rk-t"><i style="width:${Math.max(2, (f.ap / mx) * 100)}%" class="${f.ap > f.w * 1.25 ? "hi" : ""}"></i></div></div></td></tr>`).join("")}</tbody></table></div>
    <p class="note">"Aporte al riesgo" es qué parte de los movimientos de la cartera viene de cada activo. Si es bastante mayor que su peso (barra naranja), ese activo suma más riesgo del que parece.</p>
    <details class="fold"><summary><span>Ver las correlaciones entre tus activos</span></summary>
    <div class="tbl-wrap"><table class="corr"><thead><tr><th></th>${G.slice(0, nG).map((g) => `<th>${X.esc(g.t)}</th>`).join("")}</tr></thead><tbody>
    ${G.slice(0, nG).map((g, i) => `<tr><th>${X.esc(g.t)}</th>${G.slice(0, nG).map((h, j) => { const c = cor(i, j); return `<td style="background:${i === j ? "var(--surface-3)" : c >= 0 ? `rgba(255,107,129,${Math.min(0.85, Math.abs(c))})` : `rgba(46,229,157,${Math.min(0.85, Math.abs(c))})`}">${i === j ? "—" : nf(c, 2)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note">1 = se mueven igual; 0 = no tienen relación; negativo = se mueven en sentido contrario. Cuanto más bajas, mejor diversificada está la cartera.</p></details></section>`;
}

// ---------- riesgo de la cartera: día malo (VaR), escenarios de caída y diversificación ----------
// Método histórico (sin suponer una distribución): con los retornos reales del último año y los pesos de hoy.
function riesgoCartera(G, R, w, fechas, volP, X) {
  const n = R[0].length;
  const simple = R.map((r) => r.map((x) => Math.exp(x) - 1));
  const rp = []; for (let k = 0; k < n; k++) { let s2 = 0; for (let i = 0; i < w.length; i++) s2 += w[i] * simple[i][k]; rp.push(s2); }
  const ord = rp.slice().sort((a, b) => a - b), corte = Math.max(1, Math.floor(n * 0.05));
  const var95 = -ord[corte - 1], es = -ord.slice(0, corte).reduce((a, b) => a + b, 0) / corte;
  const kMin = rp.indexOf(ord[0]), fPeor = fechas[kMin + 1];
  // beta de cada activo contra el S&P 500 (SPY), mismas fechas
  const spyM = X.S.SPY ? new Map(X.S.SPY) : null;
  let betaP = null, spyPeor = null;
  if (spyM && fechas.every((f) => spyM.has(f))) {
    const b = []; for (let k = 1; k < fechas.length; k++) b.push(spyM.get(fechas[k]) / spyM.get(fechas[k - 1]) - 1);
    const mb = b.reduce((a, c) => a + c, 0) / n, vb = b.reduce((a, c) => a + (c - mb) ** 2, 0);
    if (vb > 0) {
      const betas = simple.map((r) => { const m = r.reduce((a, c) => a + c, 0) / n; let cv = 0; for (let k = 0; k < n; k++) cv += (r[k] - m) * (b[k] - mb); return cv / vb; });
      betaP = betas.reduce((a, bi, i) => a + bi * w[i], 0);
    }
    spyPeor = b[kMin];
  }
  // valor de la cartera (si se conocen las cantidades) para pasar los % a plata
  const V = G.every((g) => g.qty > 0 && g.v > 0) ? G.reduce((a, g) => a + g.qty * g.v, 0) : null;
  const plata = (pct) => (V ? ` <span class="rk-usd">(${window.money(-pct * V, 0)})</span>` : "");
  const efect = 1 / w.reduce((a, x) => a + x * x, 0);
  const volsP = G.map((_, i) => { const r = simple[i], m = r.reduce((a, c) => a + c, 0) / n; return Math.sqrt((r.reduce((a, c) => a + (c - m) ** 2, 0) / (n - 1)) * 252); });
  const dr = volP > 0 ? volsP.reduce((a, v, i) => a + v * w[i], 0) / volP : null;
  const mayor = G.reduce((m, g, i) => (w[i] > m.w ? { t: g.t, w: w[i] } : m), { t: "", w: 0 });
  const top3 = w.slice().sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0);
  const kpi = (l, v, h, c = "") => `<div class="kpi"><small>${l}</small><b class="${c}">${v}</b><i>${h}</i></div>`;
  const avisos = [];
  if (mayor.w > 0.25) avisos.push(`<b>${X.esc(mayor.t)}</b> pesa ${X.pcu(mayor.w)} de la cartera: si le va mal, arrastra a todo el resto.`);
  if (top3 > 0.6 && G.length > 3) avisos.push(`Tus 3 activos más grandes suman ${X.pcu(top3)} del total.`);
  if (betaP != null && betaP > 1.25) avisos.push(`Tu cartera se mueve más que el mercado (beta ${nf(betaP, 2)}): en las bajas del S&P tiende a caer más.`);
  if (efect < G.length / 2 && G.length >= 4) avisos.push(`Tenés ${G.length} activos, pero por cómo están repartidos equivalen a <b>${nf(efect, 1)}</b> posiciones del mismo tamaño.`);
  if (!avisos.length) avisos.push("No hay concentraciones fuertes: ningún activo domina la cartera.");
  const ESC = [-0.05, -0.1, -0.2, -0.3];
  return `<section class="card"><div class="card-h"><h2>Riesgo de tu cartera</h2><span class="sub">con los pesos de hoy · último año</span></div>
    <div class="kpis k6">
      ${kpi("Un día malo", "−" + X.pcu(var95), V ? window.money(-var95 * V, 0) : "1 de cada 20 ruedas", "neg")}
      ${kpi("Días muy malos", "−" + X.pcu(es), "promedio del peor 5 %", "neg")}
      ${kpi("Peor día del año", X.pc(ord[0]), fPeor ? X.fd(fPeor) + (spyPeor != null ? " · S&P " + X.pc(spyPeor) : "") : "", "neg")}
      ${kpi("Beta de la cartera", betaP == null ? "—" : nf(betaP, 2), betaP == null ? "" : betaP > 1.1 ? "más movida que el S&P" : betaP < 0.9 ? "más tranquila que el S&P" : "parecida al S&P")}
      ${kpi("Apuestas efectivas", nf(efect, 1), `de ${G.length} activos`)}
      ${kpi("Diversificación", dr == null ? "—" : "×" + nf(dr, 2), dr == null ? "" : dr > 1.3 ? "buena" : dr > 1.1 ? "moderada" : "baja")}
    </div>
    ${betaP != null ? `<h3 class="rk-h">Si el S&amp;P 500 cae…</h3>
    <div class="tbl-wrap"><table class="mtab rk-esc"><thead><tr><th>Caída del S&amp;P</th><th class="n">Tu cartera, estimado</th></tr></thead><tbody>
      ${ESC.map((c) => `<tr><td>${X.pc(c)}</td><td class="n neg">${X.pc(betaP * c)}${plata(-betaP * c)}</td></tr>`).join("")}
    </tbody></table></div>` : ""}
    <ul class="rk-av">${avisos.map((a) => `<li>${a}</li>`).join("")}</ul>
    <details class="fold"><summary><span>¿Cómo leer estos números?</span></summary>
    <dl class="gl">
      <dt>Un día malo (VaR 95 %)</dt><dd>En 19 de cada 20 ruedas la cartera no debería caer más que esto. Se calcula con lo que pasó realmente el último año, con tus pesos de hoy.</dd>
      <dt>Días muy malos</dt><dd>Cuando sí pasa ese 1 día de cada 20, cuánto se cae en promedio (en la jerga, "expected shortfall").</dd>
      <dt>Beta y escenarios</dt><dd>Beta 1,3 = si el S&amp;P baja 10 %, la cartera tiende a bajar 13 %. Es una estimación: en las crisis las acciones suelen moverse todavía más juntas.</dd>
      <dt>Apuestas efectivas</dt><dd>Cuántas posiciones del mismo tamaño equivalen a tu reparto. 10 activos con uno que pesa 60 % se comportan como 2 o 3.</dd>
      <dt>Diversificación</dt><dd>Cuánto baja el riesgo por combinar activos que no se mueven igual. ×1,0 = nada; arriba de ×1,3, buena.</dd>
    </dl></details></section>`;
}

// ---------- valuación al 31/12 ----------
let MEP = null;
async function mepSerie() { if (MEP) return MEP; try { const pr = window.PREF && window.PREF.serieP && window.PREF.serieP.mep; if (pr) MEP = await pr; else { const r = await fetch("data/mep.json"); MEP = r.ok ? await r.json() : []; } } catch (e) { MEP = []; } return MEP; }
let CCLS = null;
async function cclSerie() { if (CCLS) return CCLS; try { const pr = window.PREF && window.PREF.serieP && window.PREF.serieP.ccl; if (pr) CCLS = await pr; else { const r = await fetch("data/ccl.json"); CCLS = r.ok ? await r.json() : []; } } catch (e) { CCLS = []; } return CCLS; }
function valuacion(el, A, X) {
  if (!el) return;
  if (!A.pond || !A.E.length) { el.innerHTML = ""; return; }
  const primera = A.E.map((x) => x.e.f).sort()[0], anio = +X.today.slice(0, 4);
  const anios = []; for (let y = anio - 1; y >= +primera.slice(0, 4); y--) anios.push(y);
  if (X.today.slice(5) === "12-31") anios.unshift(anio);
  if (!anios.length) { el.innerHTML = `<section class="card"><div class="card-h"><h2>Valuación al 31/12</h2></div><div class="empty">Tus compras empiezan en ${primera.slice(0, 4)}: la primera valuación de fin de año va a estar disponible el 31/12/${primera.slice(0, 4)}.</div></section>`; return; }
  const sel = +(LS.get("cc.val31") || anios[0]); const y = anios.includes(sel) ? sel : anios[0], F = `${y}-12-31`;
  const pos = {};
  A.E.forEach((x) => { const e = x.e; if (e.f <= F && (!e.fv || e.fv > F)) pos[e.t] = (pos[e.t] || 0) + (e.q || 0); });
  const filas = Object.entries(pos).filter(([, q]) => q > 0).map(([t, q]) => { const p = precioAl(X.S[t], F); return { t, q, p, v: p == null ? null : q * p }; }).sort((a, b) => (b.v || 0) - (a.v || 0));
  const tot = filas.reduce((s, f) => s + (f.v || 0), 0);
  const fmtQ = (q) => (window.PREF && window.PREF.ocultar ? "••" : nfAR(Number(q), 0, 4));
  el.innerHTML = `<section class="card"><div class="card-h"><h2>Valuación al 31/12</h2>${anios.length > 1 ? `<div class="seg-p" role="group" aria-label="Año">${anios.slice(0, 4).map((a) => `<button type="button" data-va="${a}" aria-pressed="${a === y}">${a}</button>`).join("")}</div>` : `<span class="sub">${y}</span>`}</div>
    <div class="vs2"><div><div class="lbl">Total en dólares</div><div class="mid" id="v31usd">${X.usd(tot)}</div></div><div><div class="lbl">En pesos para Bienes Personales</div><div class="mid" id="v31ars">…</div><div class="sub" id="v31mep"></div></div></div>
    <div class="row-btns"><button type="button" class="btn sm" id="v31csv">Descargar para el contador (Excel/CSV)</button></div>
    <div class="tbl-wrap"><table class="mtab"><thead><tr><th>Activo</th><th class="n">CEDEAR</th><th class="n">Acciones EE. UU.</th><th class="n">Valor</th></tr></thead><tbody id="v31tb">
    ${filas.map((f) => { const r = window.__ratioCedear ? window.__ratioCedear(f.t) : null; return `<tr><td><b>${X.esc(f.t)}</b><span class="h">precio 31/12: ${f.p == null ? "—" : "US$ " + nf(f.p, 2)}${r ? ` · ratio ${r}:1` : ""}</span></td><td class="n">${r ? fmtQ(Math.round(f.q * r)) : "—"}</td><td class="n">${fmtQ(f.q)}</td><td class="n">${f.v == null ? "—" : X.usd(f.v)}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="note">Ayuda para la declaración de Bienes Personales: posiciones que tenías al cierre del ${X.fd(F)} valuadas al último precio en EE. UU. de ese año, más el efectivo que tenías cargado a esa fecha (los pesos por su valor; los dólares al MEP) y, si la valuación es de hoy, tus bonos. Para CEDEARs, la valuación oficial es su cotización en pesos al 31/12, que puede diferir algo de esta estimación con el MEP. No es asesoramiento impositivo: consultalo con tu contador.</p></section>`;
  el.querySelectorAll("[data-va]").forEach((b) => (b.onclick = () => { LS.set("cc.val31", b.dataset.va); valuacion(el, A, X); }));
  // Los CEDEAR se valúan a su cotización en pesos al 31/12, que equivale a su valor en dólares por el CCL de ese día
  // Bonos y efectivo: el efectivo, con lo que tenías cargado a esa fecha (la app guarda un registro cada vez que lo
  // cambiás); los bonos, solo si la valuación es de hoy (la app no tiene la fecha en que compraste cada bono).
  const EF = window.__efectivoAl ? window.__efectivoAl(F) : { hay: false }, deHoy = F === X.today;
  Promise.all([cclSerie(), mepSerie(), deHoy && window.__misBonosCartera ? window.__misBonosCartera().catch(() => null) : null]).then(([C, MP, BN]) => {
    const m = [...C].reverse().find((x) => x.fecha <= F), mp = [...(MP || [])].reverse().find((x) => x.fecha <= F && x.venta > 0), a = el.querySelector("#v31ars"); if (!a) return;
    if (!m) { a.textContent = "—"; return; }
    const tb = el.querySelector("#v31tb"), oc = window.PREF && window.PREF.ocultar, extra = [];
    const mepF = mp ? mp.venta : m.venta / 1.035;
    if (EF.hay && EF.ARS > 0) extra.push({ t: "Efectivo en pesos", d: "$ " + nf(EF.ARS, 2), usd: EF.ARS / m.venta, ars: EF.ARS });
    if (EF.hay && EF.USD > 0) extra.push({ t: "Efectivo en dólares", d: "US$ " + nf(EF.USD, 2) + " · MEP $ " + nf(mepF, 2), usd: (EF.USD * mepF) / m.venta, ars: EF.USD * mepF });
    if (BN && BN.valCCL > 0) extra.push({ t: `Bonos, letras y ON (${BN.n})`, d: "a precio de hoy", usd: BN.valCCL, ars: BN.valCCL * m.venta });
    if (tb && extra.length) tb.insertAdjacentHTML("beforeend", extra.map((x) => `<tr><td><b>${X.esc(x.t)}</b><span class="h">${oc ? "••" : x.d}</span></td><td class="n">—</td><td class="n">—</td><td class="n">${X.usd(x.usd)}</td></tr>`).join(""));
    const totU = tot + extra.reduce((s2, x) => s2 + x.usd, 0), totA = tot * m.venta + extra.reduce((s2, x) => s2 + x.ars, 0);
    if (extra.length) { const u = el.querySelector("#v31usd"); if (u) u.textContent = X.usd(totU); }
    a.textContent = oc ? "$ ••••" : "$ " + nf(totA, 0);
    el.querySelector("#v31mep").textContent = `aprox. con el CCL del ${X.fd(m.fecha)}: $ ${nf(m.venta, 2)}`;
    const b = el.querySelector("#v31csv");
    if (b) b.onclick = () => {
      const n2 = (x, d) => (x == null ? "" : Number(x).toFixed(d).replace(".", ","));
      const L = [["Especie", "Cantidad de CEDEAR", "Ratio", "Acciones EE. UU. equivalentes", "Precio en EE. UU. al " + X.fd(F) + " (US$)", "Valor en US$", "CCL al " + X.fd(m.fecha), "Valor aprox. en $"]];
      filas.forEach((f) => { const r = window.__ratioCedear ? window.__ratioCedear(f.t) : null; L.push([f.t, r ? Math.round(f.q * r) : "", r || "", n2(f.q, 4), n2(f.p, 2), n2(f.v, 2), n2(m.venta, 2), n2(f.v == null ? null : f.v * m.venta, 2)]); });
      extra.forEach((x) => L.push([x.t + " (" + x.d + ")", "", "", "", "", n2(x.usd, 2), n2(m.venta, 2), n2(x.ars, 2)]));
      L.push(["Total", "", "", "", "", n2(totU, 2), n2(m.venta, 2), n2(totA, 2)]);
      L.push([]); L.push(["Valuación aproximada para Bienes Personales. Verificá con la constancia de saldos de tu broker al 31/12 (la cotización oficial de cada CEDEAR en pesos)."]);
      const csv = "\ufeff" + L.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a2 = document.createElement("a"); a2.href = url; a2.download = `bienes-personales-${y}.csv`; document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
  });
}

// ---------- reporte en PDF (vista para imprimir o guardar como PDF) ----------
function svgCurva(A) {
  const n = A.dates.length; if (n < 2) return "";
  const W = 720, H = 220, P = 28, step = Math.max(1, Math.floor(n / 240)), idx = []; for (let i = 0; i < n; i += step) idx.push(i); if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const ys = idx.flatMap((i) => [A.P[i] - 1, A.B[i] - 1]), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), sy = (v) => H - P - ((v - lo) / (hi - lo || 1)) * (H - 2 * P), sx = (k) => P + (k / (idx.length - 1)) * (W - 2 * P);
  const path = (arr) => idx.map((i, k) => `${k ? "L" : "M"}${sx(k).toFixed(1)} ${sy(arr[i] - 1).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block"><line x1="${P}" x2="${W - P}" y1="${sy(0)}" y2="${sy(0)}" stroke="#cfd6e2" stroke-dasharray="4 4"/><path d="${path(A.B)}" fill="none" stroke="#8a97ad" stroke-width="2"/><path d="${path(A.P)}" fill="none" stroke="#0b9b65" stroke-width="2.6"/>
    <text x="${P}" y="14" font-size="11" fill="#5d6b84">${A.dates[0].split("-").reverse().join("/")}</text><text x="${W - P}" y="14" font-size="11" fill="#5d6b84" text-anchor="end">${A.dates[n - 1].split("-").reverse().join("/")}</text></svg>`;
}
function reporte(A, o, X) {
  const w = window.open("", "_blank");
  if (!w) { alert("Tu navegador bloqueó la ventana del reporte. Permití las ventanas emergentes para esta página y probá de nuevo."); return; }
  const M = A.m || {}, L = A.dates.length - 1, hoyF = A.dates[L] || X.today;
  const per = (ini) => { let j = 0; for (let k = 0; k <= L; k++) if (A.dates[k] < ini) j = k; return [A.P[L] / A.P[j] - 1, A.B[L] / A.B[j] - 1]; };
  const [ya, yb] = per(hoyF.slice(0, 4) + "-01-01"), [ma, mb] = per(hoyF.slice(0, 7) + "-01");
  const val = X.G.reduce((s, g) => s + (g.qty != null && g.v != null ? g.qty * g.v : 0), 0), cost = A.ab.reduce((s, x) => s + (x.e.q || 0) * x.e.px, 0);
  // con el saldo de Mi cartera a mano (precio del broker, bonos y efectivo), el reporte muestra los mismos números
  const SM = o.money && window.__saldoMia && window.__saldoMia.acciones > 0 ? window.__saldoMia : null, valA = SM ? SM.acciones : val;
  const c = (v) => (v == null ? "" : v >= 0 ? "pos" : "neg");
  const kpi = (l, v, s2, k = "") => `<div class="k"><small>${l}</small><b class="${k}">${v}</b>${s2 ? `<i>${s2}</i>` : ""}</div>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reporte ${X.esc(o.label)} · ${X.fd(hoyF)}</title>
  <style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#0b1324;font:13px/1.5 "Sofia Sans",system-ui,-apple-system,"Segoe UI",sans-serif}.pg{max-width:800px;margin:0 auto;padding:28px}
  header{display:flex;align-items:center;gap:14px;border-bottom:3px solid #2ee59d;padding-bottom:14px}header img{width:54px;height:54px;border-radius:50%}h1{margin:0;font-size:22px}header p{margin:2px 0 0;color:#5d6b84}
  h2{font-size:15px;margin:22px 0 8px;text-transform:uppercase;letter-spacing:.06em;color:#0b9b65}.ks{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.k{border:1px solid #e2e8f1;border-radius:10px;padding:10px}.k small{display:block;color:#5d6b84;font-size:11px}.k b{font-size:18px}.k i{display:block;font-style:normal;color:#5d6b84;font-size:11px}
  .pos{color:#0a8a5a}.neg{color:#d6364f}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid #e2e8f1;text-align:left}th{font-size:11px;color:#5d6b84;text-transform:uppercase}td.n,th.n{text-align:right}
  .leg span{margin-right:14px;color:#5d6b84}.leg i{display:inline-block;width:12px;height:3px;margin-right:5px;vertical-align:middle}.foot{margin-top:24px;color:#5d6b84;font-size:11px;border-top:1px solid #e2e8f1;padding-top:10px}
  .bar{position:sticky;top:0;background:#0b1324;color:#fff;padding:10px 16px;display:flex;gap:10px;align-items:center;justify-content:space-between}.bar button{background:#2ee59d;border:0;border-radius:10px;padding:10px 16px;font-weight:800;font-size:14px}
  @media print{.bar{display:none}.pg{padding:0}@page{margin:14mm}}@media(max-width:560px){.ks{grid-template-columns:repeat(2,1fr)}}</style></head><body>
  <div class="bar"><span>Para guardarlo, elegí "Guardar como PDF" al imprimir.</span><button type="button" id="impr">Imprimir / Guardar PDF</button></div>
  <div class="pg"><header><img src="${location.origin + location.pathname.replace(/[^/]*$/, "")}logo-256.png" alt=""><div><h1>${X.esc(o.label === "Cartera" ? "Cartera Nasper" : o.label)} · Reporte</h1><p>Nasper Capital · al ${X.fd(hoyF)} · ${X.divon ? "con dividendos" : "solo precio"}</p></div></header>
  ${o.money && A.pond && val ? `<h2>Saldo</h2><div class="ks">${kpi(SM ? "Acciones y CEDEARs" : "Valor de mercado", X.usd(valA))}${kpi("Capital aportado", X.usd(cost))}${kpi("Ganancia no realizada", X.usdS(valA - cost), cost ? X.pc((valA - cost) / cost) : "", c(valA - cost))}${kpi("Posiciones", String(X.G.length))}</div>
  ${SM && (SM.bonos > 0 || SM.efectivo > 0) ? `<div class="ks" style="margin-top:8px">${SM.bonos > 0 ? kpi("Bonos, letras y ON", X.usd(SM.bonos)) : ""}${SM.efectivo > 0 ? kpi("Efectivo", X.usd(SM.efectivo), [SM.E.ARS > 0 ? "$ " + nf(SM.E.ARS, 2) : "", SM.E.USD > 0 ? "US$ " + nf(SM.E.USD, 2) : ""].filter(Boolean).join(" + ")) : ""}${kpi("Saldo total", X.usd(SM.total), "como en Mi cartera")}</div>` : ""}` : ""}
  <h2>Rendimiento contra el S&amp;P 500</h2><div class="ks">${kpi("Desde el inicio", X.pc(M.total), "S&P " + X.pc(M.totalB), c(M.total))}${kpi("En el año", X.pc(ya), "S&P " + X.pc(yb), c(ya))}${kpi("En el mes", X.pc(ma), "S&P " + X.pc(mb), c(ma))}${kpi("Anualizado", M.cagr != null ? X.pc(M.cagr) : "—", M.cagrB != null ? "S&P " + X.pc(M.cagrB) : "", c(M.cagr))}</div>
  <div style="margin-top:12px">${svgCurva(A)}</div><div class="leg"><span><i style="background:#0b9b65"></i>${X.esc(o.label)}</span><span><i style="background:#8a97ad"></i>S&amp;P 500</span></div>
  <h2>Riesgo</h2><div class="ks">${kpi("Volatilidad", X.pcu(M.vol), M.volB != null ? "S&P " + X.pcu(M.volB) : "")}${kpi("Caída máxima", X.pcu(M.mdd), M.mddB != null ? "S&P " + X.pcu(M.mddB) : "", "neg")}${kpi("Sharpe", X.dec(M.sharpe), M.sharpeB != null ? "S&P " + X.dec(M.sharpeB) : "")}${kpi("Beta", X.dec(M.beta), M.alpha != null ? "alfa " + X.pc(M.alpha) : "")}</div>
  <h2>Posiciones abiertas</h2><table><thead><tr><th>Activo</th><th class="n">Peso</th><th class="n">Precio prom.</th><th class="n">Hoy</th><th class="n">Resultado</th><th class="n">S&amp;P mismo período</th></tr></thead><tbody>
  ${X.G.map((g) => `<tr><td><b>${X.esc(g.t)}</b> <span style="color:#5d6b84">${X.esc(g.n || "")}</span></td><td class="n">${X.pcu(g.w)}</td><td class="n">${X.p2(g.avg)}</td><td class="n">${g.v != null ? X.p2(g.v) : "—"}</td><td class="n ${c(g.r)}">${X.pc(g.r)}</td><td class="n">${X.pc(g.rs)}</td></tr>`).join("")}</tbody></table>
  <div class="foot">Rendimiento ponderado en el tiempo (TWR) con precios de cierre en EE. UU. (Yahoo Finance). Rendimientos pasados no garantizan resultados futuros. Este reporte es informativo y no constituye una recomendación de inversión. Generado con la app Nasper Capital · ${location.host}${location.pathname}</div></div></body></html>`;
  w.document.open(); w.document.write(html); w.document.close();
  const bi = w.document.getElementById("impr"); if (bi) bi.addEventListener("click", () => w.print()); // sin código suelto en el HTML (política de seguridad)
  if (window.__track) window.__track("reporte-pdf");
}
