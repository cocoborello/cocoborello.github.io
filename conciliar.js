// "Compará con tu broker": se sube la tenencia actual (PDF de "Posición consolidada" de Balanz u otro broker, o el texto
// copiado de "Mis instrumentos") y se compara activo por activo con lo que quedó cargado en la app.
// Lo que no coincide se muestra en una tabla y se ajusta con un toque:
//   · un activo que la app da por abierto y en el broker ya no está → se cierra (venta a precio de mercado de la fecha de la tenencia)
//   · la app tiene de más → se vende la diferencia (de las compras más viejas primero)
//   · la app tiene de menos (compraste antes del período del archivo, o transferiste) → se puede sumar al precio de ese día
// El PDF se lee en el teléfono o la compu (pdf.js de Mozilla, en vendor/): no se sube a ningún lado.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const M = () => window.__mia;
const nf = (x, d = 2) => (x == null || !isFinite(x) ? "—" : Number(x).toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: d }));
const hoy = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fd = (d) => String(d).slice(0, 10).split("-").reverse().join("/");

// ---------- leer el PDF: líneas de texto en el orden en que se ven ----------
async function lineasPDF(file) {
  const pdfjs = await import("./vendor/pdfjs/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const out = [];
  for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    const filas = new Map();
    tc.items.forEach((it) => { if (!it.str || !it.str.trim()) return; const y = Math.round(it.transform[5] / 3); const f = filas.get(y) || []; f.push([it.transform[4], it.str]); filas.set(y, f); });
    [...filas.entries()].sort((a, b) => b[0] - a[0]).forEach(([, f]) => out.push(f.sort((a, b) => a[0] - b[0]).map((x) => x[1].trim()).join(" ")));
  }
  return out;
}

// ---------- números en cualquier formato (1.234,56 · 1,234.56 · 1234) ----------
function num(s) {
  s = String(s).replace(/[^\d.,\-]/g, ""); if (!/\d/.test(s)) return NaN;
  const c = s.lastIndexOf(","), p = s.lastIndexOf(".");
  if (c > -1 && p > -1) s = c > p ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (c > -1) s = /,\d{3}$/.test(s) && !/,\d{3},/.test(s) && s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (p > -1 && /^\-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.500 = mil quinientos
  return parseFloat(s);
}
const esNum = (t) => /^\(?-?[\d.,]*\d[\d.,]*\)?%?$/.test(t) && !/%$/.test(t);

// ---------- de las líneas a la tenencia: ticker → cantidad (y precio, si está) ----------
// Una línea de tenencia trae el ticker y, después, la cantidad (el primer número). Ej. de Balanz:
//   "AAPL CEDEAR APPLE INC. 120 22.150,00 2.658.000,00 12,3%"
export function tenencia(lineas, S) {
  const T = new Map(), fecha = (lineas.join(" ").match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/) || []);
  for (const l of lineas) {
    const toks = l.split(/\s+/).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      const raw = toks[i].toUpperCase().replace(/[^A-Z0-9.]/g, "").replace(/\.$/, "");
      if (!/^[A-Z][A-Z0-9]{0,6}(\.BA)?$/.test(raw) || raw.length < 1) continue;
      const tk = window.__impTicker ? window.__impTicker(raw, S) : null;
      if (!tk || !S[tk.t]) continue;
      const nums = toks.slice(i + 1).filter(esNum).map(num).filter((x) => isFinite(x));
      if (!nums.length || !(nums[0] > 0)) continue;
      const prev = T.get(tk.t);
      T.set(tk.t, { t: tk.t, raw, ratio: tk.ratio, usd: tk.usd, q: (prev ? prev.q : 0) + nums[0], px: nums[1] > 0 ? nums[1] : null, linea: l });
      break;
    }
  }
  return { T, fecha: fecha.length ? `${fecha[3]}-${fecha[2].padStart(2, "0")}-${fecha[1].padStart(2, "0")}` : null };
}

// cuántos CEDEAR (o acciones porteñas) son 1 acción de EE. UU. para cada activo
function ratioDe(x, f) {
  if (x.t.endsWith(".BA")) return 1;
  if (x.ratio) return x.ratio;
  const r = window.__ratioCedear && window.__ratioCedear(x.t); if (r) return r;
  // con el precio de la tenencia (en pesos) y el del mercado: ratio = precio EE. UU. × CCL ÷ precio del CEDEAR
  const us = M().precio(x.t, f), D = window.__datos ? window.__datos() : null, ccl = D && D.cclH && D.cclH.length ? D.cclH[D.cclH.length - 1][1] : null;
  if (x.px && us && ccl) { const e = (us * ccl) / x.px; if (e > 0.8 && e < 1.25) return 1; const sn = window.__impSnap && window.__impSnap(e); if (sn) return sn; }
  return null;
}

function comparar(res) {
  const ab = M().abiertas(), f = res.fecha && res.fecha <= hoy() ? res.fecha : hoy(), filas = [];
  const ts = new Set([...Object.keys(ab), ...res.T.keys()]);
  for (const t of ts) {
    const a = ab[t], b = res.T.get(t), app = a ? a.q : 0;
    const r = b ? ratioDe(b, f) : null, broker = b ? (r ? b.q / r : null) : 0;
    let estado, dif = null;
    if (!b) estado = "no-esta";
    else if (broker == null) estado = "sin-ratio";
    else { dif = broker - app; estado = Math.abs(dif) <= Math.max(1e-4, app * 0.005) ? "ok" : dif < 0 ? "sobra" : "falta"; }
    if (a && a.sinQ && estado !== "no-esta") estado = "ok"; // compras sin cantidad: no se puede comparar el número
    filas.push({ t, app, broker, cedear: b ? b.q : 0, ratio: r, dif, estado, f0: a ? a.f0 : null });
  }
  const orden = { "no-esta": 0, sobra: 1, falta: 2, "sin-ratio": 3, ok: 4 };
  return { f, filas: filas.sort((x, y) => orden[x.estado] - orden[y.estado] || (x.t < y.t ? -1 : 1)) };
}

const TXT = {
  "no-esta": "Ya no está en tu broker", sobra: "En la app tenés de más", falta: "En la app tenés de menos", "sin-ratio": "No sé el ratio del CEDEAR", ok: "Coincide",
};
function pintar(C, origen) {
  const box = $("concRes"), mal = C.filas.filter((x) => x.estado !== "ok" && x.estado !== "sin-ratio");
  const nq = (x) => (x == null ? "—" : nf(x, 4));
  box.innerHTML = `<p class="sub">Tenencia ${origen} al <b>${fd(C.f)}</b>: ${C.filas.filter((x) => x.cedear).length} activos reconocidos.${mal.length ? ` <b>${mal.length} no ${mal.length === 1 ? "coincide" : "coinciden"}</b> con lo cargado.` : " <b>Todo coincide</b> con lo que tenés cargado. ✓"}</p>
    <ul class="conc-l">${C.filas.map((x, i) => `<li class="conc-f conc-${x.estado}">
      <div class="conc-h"><b translate="no">${esc(x.t)}</b><span class="conc-e">${TXT[x.estado]}</span></div>
      <div class="conc-q"><span>En la app: <b>${nq(x.app)}</b> acc.</span><span>En tu broker: <b>${nq(x.broker)}</b> acc.${x.cedear && x.ratio && x.ratio !== 1 ? ` <small>(${nf(x.cedear, 4)} CEDEAR ÷ ${x.ratio})</small>` : ""}</span></div>
      ${x.estado === "falta" ? `<p class="conc-n">Te ${Math.abs(x.dif - 1) < 1e-9 ? "falta 1 acción" : `faltan ${nq(x.dif)} acciones`}: seguro las compraste antes del período del archivo.</p>` : x.estado === "sobra" ? `<p class="conc-n">Te ${Math.abs(x.dif + 1) < 1e-9 ? "sobra 1 acción" : `sobran ${nq(-x.dif)} acciones`}: falta alguna venta en el archivo.</p>` : x.estado === "no-esta" ? `<p class="conc-n">La vendiste o transferiste y el archivo no lo trae.</p>` : x.estado === "sin-ratio" ? `<p class="conc-n">Corregí el ratio al importar para poder compararlo.</p>` : ""}
      ${x.estado === "ok" || x.estado === "sin-ratio" ? "" : `<label class="conc-chk"><input type="checkbox" data-conc="${i}" ${x.estado === "falta" ? "" : "checked"}> ${x.estado === "falta" ? "Sumarlas al precio de ese día" : x.estado === "no-esta" ? "Cerrar la posición" : "Vender la diferencia"}</label>`}</li>`).join("")}</ul>
    ${mal.length ? `<p class="note">Al ajustar, las ventas y compras se anotan el <b>${fd(C.f)}</b> al precio de mercado de ese día (la app no sabe el precio real). Si sabés la fecha y el precio exactos, mejor importá el archivo que falta o cargalas a mano.</p>
    <div class="row-btns"><button type="button" class="btn primary" id="concAplicar">Ajustar lo marcado</button></div>` : ""}
    <div class="msg" id="concMsg" aria-live="polite"></div>`;
  const b = $("concAplicar"); if (!b) return;
  b.onclick = () => {
    const lista = [...box.querySelectorAll("[data-conc]")].filter((c) => c.checked).map((c) => { const x = C.filas[+c.dataset.conc];
      return x.estado === "falta" ? { t: x.t, comprar: x.dif } : { t: x.t, vender: x.estado === "no-esta" ? x.app : -x.dif, todo: x.estado === "no-esta" }; });
    if (!lista.length) { $("concMsg").textContent = "No marcaste nada para ajustar."; return; }
    const err = M().ajustar(lista, C.f);
    const C2 = comparar(ULT); pintar(C2, origen);
    $("concMsg").className = err.length ? "msg err" : "msg ok";
    $("concMsg").textContent = err.length ? "Algunos no se pudieron ajustar: " + err.join("; ") : `Listo: ajusté ${lista.length} ${lista.length === 1 ? "activo" : "activos"}. Tu cartera ahora coincide con tu broker.`;
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: "conciliar-broker", title: "ajustó con la tenencia", event: true }); } catch (e) { /* opcional */ }
  };
}

let ULT = null;
async function procesar(lineas, origen) {
  const box = $("concRes");
  if (!window.__impTicker && window.__modulo) await window.__modulo("importar.js");
  const S = M().series();
  ULT = tenencia(lineas, S);
  if (!ULT.T.size) { box.innerHTML = `<p class="msg err">No encontré activos en ese archivo. Tiene que ser la tenencia actual (en Balanz: Reportes → Posición consolidada → PDF), o copiá y pegá la lista de "Mis instrumentos".</p>`; return; }
  pintar(comparar(ULT), origen);
}

export function iniciar() {
  const fi = $("concFile"); if (!fi || fi._ok) return; fi._ok = true;
  fi.addEventListener("change", async () => {
    const f = fi.files && fi.files[0]; if (!f) return;
    $("concRes").innerHTML = `<p class="sub">Leyendo ${esc(f.name)}…</p>`;
    try {
      const lineas = /\.pdf$/i.test(f.name) || f.type === "application/pdf" ? await lineasPDF(f) : (await f.text()).split(/\r?\n/).map((l) => l.replace(/[;,\t]/g, " "));
      await procesar(lineas, /\.pdf$/i.test(f.name) ? "del PDF" : "del archivo");
    } catch (e) { $("concRes").innerHTML = `<p class="msg err">No pude leer el archivo (${esc(e.message || e)}). Probá copiando y pegando la tenencia en el cuadro de abajo.</p>`; }
    fi.value = "";
  });
  $("concLeer").onclick = () => { const t = $("concTxt").value; if (t.trim()) procesar(t.split(/\r?\n/), "que pegaste"); };
}
window.__conciliar = { tenencia, iniciar };
iniciar();
