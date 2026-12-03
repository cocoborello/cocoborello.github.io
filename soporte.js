// Ayuda y soporte: el formulario se envía con FormSubmit (formsubmit.co) al email del equipo de Nasper Capital.
// La primera vez, FormSubmit le manda al dueño un email para activar el formulario.
const DEST = "damianborello90@gmail.com";
const VERSION = "2026-11-29";

const $ = (id) => document.getElementById(id);
const dlg = $("help");
const res = (t, cls) => { $("hRes").textContent = t || ""; $("hRes").className = "msg " + (cls || ""); };

function open(ev) {
  if (ev) ev.preventDefault();
  res("");
  if (!$("hMail").value && window.__userEmail) $("hMail").value = window.__userEmail;
  if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  setTimeout(() => $("hMsg").focus(), 50);
}
function close() { if (dlg.open) dlg.close(); }
$("helpOpen").onclick = open;
$("helpFoot").onclick = open;
$("helpClose").onclick = close;
$("helpCancel").onclick = close;
dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });

function tech() {
  const tab = ["coco", "mia", "graf", "news"].find((k) => !$("p-" + k).hidden) || "?";
  const sub = (document.querySelector(`#p-${tab} .subnav [aria-selected="true"]`) || {}).textContent || "";
  return [
    `Versión: ${VERSION}`,
    `Solapa: ${tab}${sub ? " / " + sub : ""}`,
    `Pantalla: ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}x`,
    `Modo: ${matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro"} · ${matchMedia("(display-mode: standalone)").matches ? "app instalada" : "navegador"}`,
    `Sesión: ${window.__auth && window.__auth.uid ? "con cuenta" : "sin cuenta"}`,
    `Navegador: ${navigator.userAgent}`,
    `Fecha: ${new Date().toLocaleString((window.LOC || "es-AR"))}`,
  ].join("\n");
}

// envío compartido (lo usa también el importador para "este archivo no se leyó bien")
window.__soporteEnviar = async (body) => {
  const r = await fetch("https://formsubmit.co/ajax/" + DEST, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ _template: "table", _captcha: "false", ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || String(j.success) !== "true") throw new Error(j.message || "HTTP " + r.status);
  return true;
};
$("helpForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("hHoney").value) return; // bot
  const tipo = (document.querySelector("input[name=tipo]:checked") || {}).value || "Otro";
  const msg = $("hMsg").value.trim(), mail = $("hMail").value.trim();
  if (msg.length < 10) { res("Contanos un poco más (al menos 10 letras).", "err"); $("hMsg").focus(); return; }
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { res("Revisá tu email.", "err"); $("hMail").focus(); return; }
  const body = {
    _subject: `[Cartera Nasper] ${tipo}: ${msg.slice(0, 60)}${msg.length > 60 ? "…" : ""}`,
    _template: "table",
    _captcha: "false",
    Tipo: tipo,
    Mensaje: msg,
    "Email de contacto": mail || "(no dejó email)",
  };
  if (mail) body._replyto = mail;
  if ($("hTech").checked) body["Datos técnicos"] = tech();
  const b = $("hSend"); b.disabled = true; res("Enviando…");
  try {
    const r = await fetch("https://formsubmit.co/ajax/" + DEST, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || String(j.success) !== "true") throw new Error(j.message || "HTTP " + r.status);
    res(mail ? "¡Gracias! Lo recibimos y te respondemos a tu email." : "¡Gracias! Lo recibimos.", "ok");
    $("hMsg").value = "";
    if (window.__track) window.__track("soporte-" + tipo);
    setTimeout(() => { b.disabled = false; }, 20000);
  } catch (err) {
    b.disabled = false;
    const mt = `mailto:${DEST}?subject=${encodeURIComponent(body._subject)}&body=${encodeURIComponent(msg + ($("hTech").checked ? "\n\n---\n" + tech() : ""))}`;
    $("hRes").className = "msg err";
    $("hRes").innerHTML = `No se pudo enviar (${String(err.message || err).replace(/[<>&]/g, "")}). Probá de nuevo o <a href="${mt}">mandalo por email</a>.`;
  }
});
