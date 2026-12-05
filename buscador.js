// Buscador de acciones por números (lo que en Bloomberg es EQS y en Finviz el "screener"): filtra las ~2.900 empresas
// de la base ampliada por valuación, crecimiento, rentabilidad, dividendos, analistas, directivos y tendencia.
// Los datos vienen de screener.json (rama "datos"), que arma scripts/universo_amplio.py todos los días.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nfAR = (x, a, b) => (window.nfAR ? window.nfAR(x, a, b) : Number(x).toFixed(b));
const RAMA = `https://raw.githubusercontent.com/cocoborello/${(location.pathname.startsWith("/cartera-coco") ? "cartera-coco" : "cocoborello.github.io")}/datos/`;
const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } } };

const SECT = { Technology: "Tecnología", "Communication Services": "Comunicaciones", "Consumer Cyclical": "Consumo discrecional", "Consumer Defensive": "Consumo básico",
  Healthcare: "Salud", "Financial Services": "Finanzas", Industrials: "Industria", Energy: "Energía", "Basic Materials": "Materiales", "Real Estate": "Inmobiliario", Utilities: "Servicios públicos" };

// filtros: [clave, etiqueta, columna, opciones [texto, mínimo, máximo]]
const FILTROS = [
  ["cap", "Tamaño", "cap", [["Grandes (más de US$ 10 mil M)", 1e10, null], ["Medianas y grandes (más de US$ 2 mil M)", 2e9, null], ["Gigantes (más de US$ 200 mil M)", 2e11, null], ["Chicas (menos de US$ 2 mil M)", null, 2e9]]],
  ["pf", "PER estimado (años de ganancia que pagás)", "pf", [["Barata: menos de 12", 0, 12], ["Menos de 15", 0, 15], ["Menos de 20", 0, 20], ["Menos de 30", 0, 30]]],
  ["cv", "Crecimiento de ventas (último año)", "cv", [["Crece: más de 0 %", 0, null], ["Más de 10 %", 0.1, null], ["Más de 20 %", 0.2, null], ["Más de 40 %", 0.4, null]]],
  ["mn", "Margen neto (de cada US$ 100 que vende, cuánto gana)", "mn", [["Gana plata: más de 0 %", 0, null], ["Más de 10 %", 0.1, null], ["Más de 20 %", 0.2, null]]],
  ["roe", "ROE (rentabilidad sobre lo que pusieron los dueños)", "roe", [["Más de 10 %", 0.1, null], ["Más de 15 %", 0.15, null], ["Más de 25 %", 0.25, null]]],
  ["dpn", "Deuda sobre patrimonio", "dpn", [["Poca: menos de 50 %", null, 50], ["Menos de 100 %", null, 100], ["Menos de 200 %", null, 200]]],
  ["div", "Dividendo anual", "div", [["Paga dividendo", 0.0001, null], ["Más de 2 %", 0.02, null], ["Más de 3 %", 0.03, null], ["Más de 5 %", 0.05, null]]],
  ["pot", "Potencial según los analistas", "pot", [["Más de 0 %", 0, null], ["Más de 15 %", 0.15, null], ["Más de 30 %", 0.3, null]]],
  ["rec", "Opinión de los analistas", "rec", [["Compra o compra fuerte", null, 2.2], ["Compra fuerte", null, 1.6]]],
  ["ins", "Directivos (últimos 12 meses)", "ins", [["Compraron más de lo que vendieron", 1, null], ["Compraron algo o no vendieron", 0, null]]],
  ["r1a", "Rendimiento del último año", "r1a", [["Subió", 0, null], ["Subió más de 20 %", 0.2, null], ["Subió más de 50 %", 0.5, null], ["Bajó", null, 0], ["Bajó más de 20 %", null, -0.2]]],
  ["dmax", "Distancia del máximo de 52 semanas", "dmax", [["Cerca del máximo (a menos de 5 %)", -0.05, null], ["Más de 10 % abajo", null, -0.1], ["Más de 30 % abajo", null, -0.3], ["Más de 50 % abajo", null, -0.5]]],
  ["m200", "Tendencia (precio vs. media de 200 días)", "m200", [["Alcista: arriba de la media", 0, null], ["Bajista: abajo de la media", null, 0]]],
];
// listas armadas: un toque y listo
const LISTAS = [
  ["baratas", "Baratas y rentables", "PER estimado menor a 15, ROE mayor a 15 % y margen neto mayor a 10 %.", { pf: 1, roe: 1, mn: 1, cap: 1 }],
  ["crecen", "Crecen rápido", "Ventas creciendo más de 20 % por año y que ya ganan plata.", { cv: 2, mn: 0, cap: 1 }],
  ["dividendos", "Buenos dividendos", "Pagan más de 3 % al año, con poca deuda.", { div: 2, dpn: 2, cap: 1 }],
  ["directivos", "Directivos comprando", "Los que más conocen la empresa compraron con su plata.", { ins: 0 }],
  ["oferta", "Caídas con buen negocio", "Más de 30 % abajo de su máximo, pero ganan plata y tienen ROE mayor a 10 %.", { dmax: 2, mn: 0, roe: 0, cap: 1 }],
  ["analistas", "Favoritas de los analistas", "Recomendación de compra y más de 15 % de potencial.", { rec: 0, pot: 1, cap: 1 }],
  ["tendencia", "En tendencia alcista", "Arriba de su media de 200 días y subieron más de 20 % en un año.", { m200: 0, r1a: 1, cap: 1 }],
];
const ORDEN = [["cap", "Más grandes primero", -1], ["pf", "PER más bajo", 1], ["cv", "Más crecimiento", -1], ["mn", "Mayor margen", -1], ["roe", "Mayor ROE", -1],
  ["div", "Mayor dividendo", -1], ["pot", "Más potencial", -1], ["r1a", "Más subieron en 1 año", -1], ["dmax", "Más lejos del máximo", 1], ["ins", "Más compras de directivos", -1]];

let DATA = null, cargando = null;
async function datos() {
  if (DATA) return DATA;
  if (!cargando) cargando = fetch(RAMA + "screener.json").then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.cols) throw new Error("sin datos");
    const i = Object.fromEntries(j.cols.map((c, k) => [c, k]));
    DATA = { act: j.actualizado, filas: j.filas.map((f) => Object.fromEntries(Object.keys(i).map((c) => [c, f[i[c]]]))) };
    return DATA;
  }).catch((e) => { cargando = null; throw e; });
  return cargando;
}

const pc = (v, d = 0) => (v == null ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + nfAR(Math.abs(v) * 100, d, d) + "%");
const pc0 = (v, d = 0) => (v == null ? "—" : nfAR(v * 100, d, d) + "%");
const capT = (v) => (v == null ? "—" : v >= 1e12 ? `${nfAR(v / 1e12, 1, 1)} billón${v >= 2e12 ? "es" : ""}` : v >= 1e9 ? `${nfAR(v / 1e9, 1, 1)} mil M` : `${nfAR(v / 1e6, 0, 0)} M`);
const clr = (v) => (v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "");

let st = { lista: null, f: {}, sector: "", ced: true, etf: false, orden: "cap", n: 40, q: "" };
try { const g = JSON.parse(LS.get("scr.st") || "null"); if (g) st = { ...st, ...g, n: 40 }; } catch (e) { /* estado por defecto */ }
const guardar = () => LS.set("scr.st", JSON.stringify({ lista: st.lista, f: st.f, sector: st.sector, ced: st.ced, etf: st.etf, orden: st.orden }));

function filtrar() {
  const q = st.q.toLowerCase().trim();
  let L = DATA.filas.filter((r) => {
    if (!st.etf && r.etf) return false;
    if (st.ced && !r.ce) return false;
    if (String(r.t).endsWith(".BA")) return false; // las argentinas tienen su propia solapa
    if (st.sector && r.s !== st.sector) return false;
    if (q && !(r.t.toLowerCase().startsWith(q) || String(r.n || "").toLowerCase().includes(q))) return false;
    for (const [k, , col, ops] of FILTROS) {
      const o = st.f[k]; if (o == null || !ops[o]) continue;
      const [, lo, hi] = ops[o], v = r[col];
      if (v == null) return false;
      if (lo != null && v < lo) return false;
      if (hi != null && v > hi) return false;
    }
    return true;
  });
  const [ok, , dir] = ORDEN.find((o) => o[0] === st.orden) || ORDEN[0];
  L.sort((a, b) => (a[ok] == null) - (b[ok] == null) || dir * ((a[ok] ?? 0) - (b[ok] ?? 0)));
  return L;
}

let dlg = null, onElegir = null;
function armar() {
  dlg = document.createElement("dialog");
  dlg.id = "scr"; dlg.className = "scr"; dlg.setAttribute("aria-labelledby", "scrT");
  dlg.innerHTML = `<div class="dlg-in scr-in">
    <div class="dlg-h"><div><h2 id="scrT">Buscar acciones por números</h2><p class="sub" id="scrAct">Cargando…</p></div><button class="x" type="button" id="scrX" aria-label="Cerrar">×</button></div>
    <div class="scr-listas" role="group" aria-label="Listas armadas">${LISTAS.map(([k, l]) => `<button type="button" class="scr-l" data-lista="${k}" aria-pressed="false">${esc(l)}</button>`).join("")}</div>
    <p class="sub scr-ld" id="scrLd"></p>
    <details class="scr-f" id="scrF"><summary><span>Filtros</span> <span class="chip" id="scrN">0</span></summary>
      <div class="scr-g">
        <label class="scr-c"><span>Sector</span><select id="scrSec"><option value="">Todos</option>${Object.entries(SECT).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("")}</select></label>
        ${FILTROS.map(([k, l, , ops]) => `<label class="scr-c"><span>${esc(l)}</span><select data-f="${k}"><option value="">Cualquiera</option>${ops.map(([t], i) => `<option value="${i}">${esc(t)}</option>`).join("")}</select></label>`).join("")}
      </div>
      <button type="button" class="btn ghost sm" id="scrLimpiar">Limpiar filtros</button>
    </details>
    <div class="scr-chk"><label><input type="checkbox" id="scrCed"> Solo las que se compran como CEDEAR en Argentina</label><label><input type="checkbox" id="scrEtf"> Incluir ETF (fondos que cotizan)</label></div>
    <div class="scr-bar"><input id="scrQ" type="search" placeholder="Filtrar por nombre o ticker" aria-label="Filtrar por nombre o ticker" autocomplete="off">
      <label class="scr-o"><span class="vh">Ordenar</span><select id="scrOrd" aria-label="Ordenar">${ORDEN.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("")}</select></label></div>
    <p class="scr-cnt" id="scrCnt" aria-live="polite"></p>
    <div class="tbl-wrap scr-tw" tabindex="0" role="region" aria-label="Resultados"><table class="mtab scr-t"><thead><tr><th>Empresa</th><th class="n">Tamaño</th><th class="n">PER est.</th><th class="n">Ventas</th><th class="n">Margen</th><th class="n">Dividendo</th><th class="n">1 año</th><th class="n">Potencial</th></tr></thead><tbody id="scrR"></tbody></table></div>
    <button type="button" class="btn ghost sm scr-mas" id="scrMas" hidden>Ver más</button>
    <p class="note">Tocá una empresa para ver su análisis fundamental. Datos de Yahoo Finance, se actualizan todos los días. "Ventas" es cuánto crecieron en el último año; "1 año" cuánto subió o bajó el precio. Es información para investigar, no una recomendación.</p>
  </div>`;
  document.body.appendChild(dlg);
  const $ = (id) => dlg.querySelector("#" + id);
  $("scrX").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelectorAll("[data-lista]").forEach((b) => (b.onclick = () => {
    const L = LISTAS.find((x) => x[0] === b.dataset.lista);
    if (st.lista === L[0]) { st.lista = null; st.f = {}; } else { st.lista = L[0]; st.f = { ...L[3] }; }
    st.n = 40; guardar(); sync(); pintar();
  }));
  dlg.querySelectorAll("[data-f]").forEach((s) => (s.onchange = () => { if (s.value === "") delete st.f[s.dataset.f]; else st.f[s.dataset.f] = +s.value; st.lista = null; st.n = 40; guardar(); sync(); pintar(); }));
  $("scrSec").onchange = (e) => { st.sector = e.target.value; st.n = 40; guardar(); pintar(); };
  $("scrCed").onchange = (e) => { st.ced = e.target.checked; st.n = 40; guardar(); pintar(); };
  $("scrEtf").onchange = (e) => { st.etf = e.target.checked; st.n = 40; guardar(); pintar(); };
  $("scrOrd").onchange = (e) => { st.orden = e.target.value; guardar(); pintar(); };
  $("scrQ").oninput = (e) => { st.q = e.target.value; st.n = 40; pintar(); };
  $("scrLimpiar").onclick = () => { st.f = {}; st.lista = null; st.sector = ""; st.n = 40; guardar(); sync(); pintar(); };
  $("scrMas").onclick = () => { st.n += 60; pintar(); };
  $("scrR").addEventListener("click", (e) => { const tr = e.target.closest("[data-t]"); if (tr) elegir(tr.dataset.t); });
  $("scrR").addEventListener("keydown", (e) => { const tr = e.target.closest("[data-t]"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); elegir(tr.dataset.t); } });
}
function elegir(t) { dlg.close(); if (onElegir) onElegir(t); }
function sync() {
  const $ = (id) => dlg.querySelector("#" + id);
  dlg.querySelectorAll("[data-lista]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lista === st.lista)));
  dlg.querySelectorAll("[data-f]").forEach((s) => (s.value = st.f[s.dataset.f] != null ? String(st.f[s.dataset.f]) : ""));
  $("scrSec").value = st.sector; $("scrCed").checked = st.ced; $("scrEtf").checked = st.etf; $("scrOrd").value = st.orden;
  const L = LISTAS.find((x) => x[0] === st.lista);
  $("scrLd").textContent = L ? L[2] : "Elegí una lista armada o usá los filtros.";
  $("scrN").textContent = String(Object.keys(st.f).length + (st.sector ? 1 : 0));
}
function pintar() {
  const $ = (id) => dlg.querySelector("#" + id);
  if (!DATA) return;
  const L = filtrar(), V = L.slice(0, st.n);
  $("scrCnt").textContent = L.length === 1 ? "1 empresa" : `${nfAR(L.length, 0, 0)} empresas`;
  $("scrR").innerHTML = V.length ? V.map((r) => `<tr data-t="${esc(r.t)}" tabindex="0" role="button" aria-label="Ver ${esc(r.n || r.t)}">
      <td><b>${esc(r.t)}</b><small>${esc(r.n || "")}</small></td><td class="n">${capT(r.cap)}</td><td class="n">${r.pf != null && r.pf > 0 ? nfAR(r.pf, 1, 1) : "—"}</td>
      <td class="n ${clr(r.cv)}">${pc(r.cv)}</td><td class="n ${clr(r.mn)}">${pc0(r.mn)}</td><td class="n">${r.div ? pc0(r.div, 1) : "—"}</td>
      <td class="n ${clr(r.r1a)}">${pc(r.r1a)}</td><td class="n ${clr(r.pot)}">${pc(r.pot)}</td></tr>`).join("")
    : `<tr><td colspan="8" class="scr-vacio">Ninguna empresa cumple todo eso. Probá sacando algún filtro.</td></tr>`;
  $("scrMas").hidden = L.length <= st.n;
}

export async function abrirBuscador(cb) {
  onElegir = cb || null;
  if (!dlg) armar();
  sync();
  if (!dlg.open) dlg.showModal();
  const $ = (id) => dlg.querySelector("#" + id);
  try {
    await datos();
    $("scrAct").textContent = `${nfAR(DATA.filas.length, 0, 0)} empresas y ETF · datos del ${String(DATA.act || "").split("-").reverse().join("/")}`;
    pintar();
  } catch (e) {
    $("scrAct").textContent = "No se pudieron cargar los datos. Revisá tu conexión y probá de nuevo.";
  }
}
