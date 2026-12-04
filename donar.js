// Donaciones con monto libre. La app no cobra ni guarda claves: muestra los alias (pesos y dólares) para transferir y abre los links
// que el dueño crea (data/donar.json): "Tu link" de Mercado Pago y un link internacional (Ko-fi o PayPal).
// Si no hay nada cargado, no se muestra la sección. Más adelante: plan premium (necesita un servidor: .claude/README.md).
import { abrirFicha } from "./ficha.js?v=202612041355";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// solo se aceptan links de estos sitios (si el archivo tuviera otra cosa, se ignora)
const MP = /^https:\/\/(mpago\.la|mpago\.li|link\.mercadopago\.com\.ar|www\.mercadopago\.com\.ar)\/[\w\-./?=&%]+$/;
const INTL = /^https:\/\/(ko-fi\.com|www\.ko-fi\.com|paypal\.me|www\.paypal\.me|www\.paypal\.com\/paypalme)\/[\w\-./?=&%]+$/;
const ALIAS = /^[a-z0-9.\-]{6,20}$/i; // así son los alias de Argentina
let C = null;

function abrir() {
  const T = (es, en) => (window.LANG === "en" ? en : es);
  const d = abrirFicha({
    titulo: "Apoyá Nasper Capital",
    cuerpo: `<p>Nasper Capital es gratis y sin publicidad. Si te sirve, podés ayudar a mantenerla con una donación única, del monto que quieras: nos ayuda a pagar los datos del mercado y a sumar funciones nuevas.</p>
      <div class="don-ops">
      ${C.alias ? `<div class="don-op don-alias"><span>En pesos, por transferencia</span><b data-no-trad>${esc(C.alias)}</b><button type="button" class="btn sm" data-copiar-alias="${esc(C.alias)}" aria-label="Copiar alias en pesos">Copiar alias</button><small>Desde cualquier banco o billetera virtual, sin comisión.</small></div>` : ""}
      ${C.aliasUsd ? `<div class="don-op don-alias"><span>En dólares, por transferencia</span><b data-no-trad>${esc(C.aliasUsd)}</b><button type="button" class="btn sm" data-copiar-alias="${esc(C.aliasUsd)}" aria-label="Copiar alias en dólares">Copiar alias</button><small>Desde tu cuenta en dólares de cualquier banco, sin comisión.</small></div>` : ""}
      ${C.mp ? `<a class="btn ghost don-op" href="${esc(C.mp)}" target="_blank" rel="noopener noreferrer"><b>Mercado Pago</b><span>Con dinero en cuenta o tarjeta, elegís el monto</span></a>` : ""}
      ${C.intl ? `<a class="btn ghost don-op" href="${esc(C.intl)}" target="_blank" rel="noopener noreferrer"><b>${T("Desde el exterior", "From abroad")}</b><span>${T("Con tarjeta internacional o PayPal", "With any card or PayPal")}</span></a>` : ""}
      </div><p class="msg" data-don-msg role="status" aria-live="polite"></p>`,
    extra: `<p class="sub">La transferencia la hacés desde tu banco o billetera: Nasper Capital no ve tus datos.</p>`,
    pie: "Es una donación voluntaria: no da acceso a nada extra ni es una inversión.",
  });
  const m = d.querySelector("[data-don-msg]");
  d.querySelectorAll("[data-copiar-alias]").forEach((b) => { b.onclick = async () => {
    const a = b.dataset.copiarAlias;
    let ok = false;
    try { await navigator.clipboard.writeText(a); ok = true; } catch (e) { /* sin portapapeles */ }
    m.textContent = ok ? T(`Alias ${a} copiado. Pegalo en tu banco o billetera para transferir.`, `Alias ${a} copied. Paste it in your bank or wallet app.`) : T("No se pudo copiar: anotá el alias " + a + ".", "Could not copy: write down the alias " + a + ".");
  }; });
}

function pintar() {
  const hay = !!(C && (C.alias || C.aliasUsd || C.mp || C.intl));
  const box = document.getElementById("donarIni");
  if (box) box.innerHTML = hay ? `<section class="card don-card"><div><h2>Apoyá Nasper Capital</h2><p class="sub">Gratis y sin publicidad. Si te sirve, podés ayudar con una donación del monto que quieras.</p></div><button type="button" class="btn" data-donar>Donar</button></section>` : "";
  document.querySelectorAll("[data-donar]").forEach((b) => { b.hidden = !hay; b.onclick = abrir; });
}

fetch("data/donar.json?v=" + new Date().toISOString().slice(0, 10), { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    d = d || {};
    C = { alias: ALIAS.test(String(d.alias || "")) ? String(d.alias) : "", aliasUsd: ALIAS.test(String(d.aliasUsd || "")) ? String(d.aliasUsd) : "", mp: MP.test(String(d.mp || "")) ? d.mp : "", intl: INTL.test(String(d.intl || "")) ? d.intl : "" };
    pintar();
  })
  .catch(() => pintar());
window.__donar = abrir;
