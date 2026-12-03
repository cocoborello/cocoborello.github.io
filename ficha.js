// Ficha de detalle: la ventana que se abre al tocar un número en cualquier parte de la app
// (Resumen, Inicio, Argentina). Misma forma que las fichas de Análisis: valor grande, comparación en barras,
// lectura en palabras, qué mide, una lista o escala y, si hace falta, cómo se calcula.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function dlg() {
  let d = document.getElementById("fichaDlg");
  if (!d) {
    d = document.createElement("dialog"); d.id = "fichaDlg"; d.className = "an-dlg"; d.setAttribute("aria-labelledby", "fichaT");
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    document.body.appendChild(d);
  }
  return d;
}

// barras divergentes desde el centro: [{ l, v, txt, cl: "car" | "spy" | "up" | "dn", vc }]
export function barras(F) {
  const mx = Math.max(1e-9, ...F.map((f) => Math.abs(f.v || 0)));
  return `<div class="an-pp"><div class="an-pp-f">${F.map((f) => `<div class="an-pp-r"><small title="${esc(f.l)}">${esc(f.l)}</small><div class="an-pp-t"><i class="${f.cl || (f.v >= 0 ? "up" : "dn")}" style="${f.v >= 0 ? "left:50%" : "right:50%"};width:${((Math.abs(f.v || 0) / mx) * 50).toFixed(1)}%"></i></div><b class="${f.vc || ""}">${esc(f.txt)}</b></div>`).join("")}</div></div>`;
}

// o: { titulo, valor, valorCls, chip (html), cuerpo (html), lectura (html), que, extra (html), calculo, pie, alAbrir(d) }
export function abrirFicha(o) {
  const d = dlg();
  d.innerHTML = `<div class="dlg-in"><div class="dlg-h"><h2 id="fichaT">${esc(o.titulo)}</h2><button class="x" type="button" data-cerrar-dlg aria-label="Cerrar">×</button></div>
    ${o.valor != null ? `<div class="an-d-v"><b class="${o.valorCls || ""}">${esc(o.valor)}</b>${o.chip || ""}${o.sub ? `<span class="sub">${esc(o.sub)}</span>` : ""}</div>` : ""}
    ${o.cuerpo || ""}
    ${o.lectura ? `<p class="an-d-l">${o.lectura}</p>` : ""}
    ${o.que ? `<h3>Qué es</h3><p>${esc(o.que)}</p>` : ""}
    ${o.extra || ""}
    ${o.calculo ? `<details class="an-d-c"><summary>Cómo se calcula</summary><p>${esc(o.calculo)}</p></details>` : ""}
    ${o.pie ? `<p class="note">${esc(o.pie)}</p>` : ""}</div>`;
  if (!d.open) d.showModal();
  if (o.alAbrir) requestAnimationFrame(() => o.alAbrir(d));
  return d;
}
