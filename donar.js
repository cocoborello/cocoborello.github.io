// Donaciones con Mercado Pago. La app no cobra ni guarda claves: abre los links de pago que el dueño crea en su
// cuenta de Mercado Pago (data/donar.json). Si no hay links, no se muestra nada.
// Más adelante: plan premium con suscripciones (necesita un servidor: ver .claude/README.md).
import { abrirFicha } from "./ficha.js?v=202612040243";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// solo se aceptan links de Mercado Pago (si el archivo tuviera otra cosa, se ignora)
const MP = /^https:\/\/(mpago\.la|mpago\.li|link\.mercadopago\.com\.ar|www\.mercadopago\.com\.ar)\/[\w\-./?=&%]+$/;
let L = [];

function abrir() {
  const T = (es, en) => (window.LANG === "en" ? en : es);
  abrirFicha({
    titulo: "Apoyá Nasper Capital",
    cuerpo: `<p>Nasper Capital es gratis y sin publicidad. Si te sirve, podés ayudar a mantenerla con una donación única: nos ayuda a pagar los datos del mercado y a sumar funciones nuevas.</p>
      <div class="don-ops">${L.map((x) => `<a class="btn${x.destacado ? "" : " ghost"} don-op" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><b data-no-trad>${esc(x.monto)}</b><span>${esc(x.texto || T("Donar con Mercado Pago", "Donate with Mercado Pago"))}</span></a>`).join("")}</div>`,
    extra: `<p class="sub">Se abre Mercado Pago en una pestaña nueva: podés pagar con dinero en cuenta, tarjeta de débito o crédito. Nasper Capital no ve los datos de tu tarjeta.</p>`,
    pie: "Es una donación voluntaria: no da acceso a nada extra ni es una inversión.",
  });
}

function pintar() {
  const box = document.getElementById("donarIni");
  if (box) box.innerHTML = L.length ? `<section class="card don-card"><div><h2>Apoyá Nasper Capital</h2><p class="sub">Gratis y sin publicidad. Si te sirve, podés ayudar con una donación única por Mercado Pago.</p></div><button type="button" class="btn" data-donar>Donar</button></section>` : "";
  document.querySelectorAll("[data-donar]").forEach((b) => { b.hidden = !L.length; b.onclick = abrir; });
}

fetch("data/donar.json?v=" + new Date().toISOString().slice(0, 10), { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => { L = ((d && d.links) || []).filter((x) => x && MP.test(String(x.url || "")) && x.monto); pintar(); })
  .catch(() => pintar());
window.__donar = abrir;
