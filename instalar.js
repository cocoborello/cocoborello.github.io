// Botón para instalar la app (PWA). En Android/Chrome usa el aviso del sistema; en iPhone muestra los pasos de Safari.
(function () {
  const $ = (id) => document.getElementById(id);
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const instalada = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const movil = /android|iphone|ipad|ipod|mobile/i.test(ua);
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  let aviso = null; // evento beforeinstallprompt de Chrome/Edge/Samsung

  function mostrar() {
    const bar = $("instBar"), menu = $("instMenu"); if (!bar) return;
    const puede = !instalada() && (aviso || movil);
    menu.hidden = !puede;
    const oculto = +(get("cc.instHide") || 0) > Date.now();
    bar.hidden = !puede || oculto;
    const fab = $("instFab"); if (fab) { fab.hidden = !puede || !movil || +(get("cc.instFab") || 0) > Date.now(); if (!fab.hidden) bar.hidden = true; }
    const sm = document.querySelector("#instFabGo small"); if (sm) sm.textContent = ios ? "gratis · 3 pasos" : "gratis · 1 toque";
  }
  async function instalar() {
    if (aviso) {
      aviso.prompt();
      const r = await aviso.userChoice.catch(() => null);
      aviso = null;
      if (r && r.outcome === "accepted") { $("instBar").hidden = true; if (window.__track) window.__track("instalar-ok"); }
      mostrar(); return;
    }
    $("instIos").hidden = !ios; $("instOtro").hidden = ios;
    $("instDlg").showModal();
    if (window.__track) window.__track("instalar-pasos");
  }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); aviso = e; mostrar(); });
  window.addEventListener("appinstalled", () => { aviso = null; mostrar(); });
  function iniciar() {
    if (!$("instBar")) return;
    $("instGo").onclick = instalar;
    $("instMenu").onclick = () => { const pop = $("prefPop"); if (pop) pop.hidden = true; instalar(); };
    $("instFabGo").onclick = instalar;
    $("instFabX").onclick = () => { put("cc.instFab", String(Date.now() + 3 * 864e5)); $("instFab").hidden = true; };
    $("instX").onclick = () => { put("cc.instHide", String(Date.now() + 14 * 864e5)); $("instBar").hidden = true; };
    mostrar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
