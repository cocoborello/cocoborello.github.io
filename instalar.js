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
    // el botón flotante aparece en el celular siempre que se pueda instalar, y en la compu cuando Chrome/Edge permiten
    // instalarla directo con un toque (sin pasos)
    const fab = $("instFab"); if (fab) { fab.hidden = !puede || !(movil || aviso) || +(get("cc.instFab") || 0) > Date.now(); if (!fab.hidden) bar.hidden = true; }
    const sm = document.querySelector("#instFabGo small"); if (sm) sm.textContent = ios ? "gratis · 4 pasos" : aviso ? "gratis · descarga directa" : "gratis · 1 toque";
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
    if (ios) {
      // Chrome, Firefox o Edge de iPhone: también se instala desde su botón Compartir; Instagram/Facebook: hay que pasar a Safari
      const nav = /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS/.test(ua) ? "Edge" : /Instagram/.test(ua) ? "Instagram" : /FBAN|FBAV/.test(ua) ? "Facebook" : "";
      const p1 = $("instIosApp");
      if (p1 && nav && /Chrome|Firefox|Edge/.test(nav)) p1.innerHTML = `Estás en <b>${nav}</b>: podés seguir acá mismo. Su botón Compartir está arriba a la derecha, en la barra de la dirección.`;
      else if (p1 && nav) p1.innerHTML = `Estás dentro de <b>${nav}</b>: tocá <b>···</b> (arriba a la derecha) y elegí <b>"Abrir en navegador"</b> o <b>"Abrir en Safari"</b>. O copiá el link y pegalo en Safari.`;
    }
    $("instDlg").showModal();
    if (window.__track) window.__track("instalar-pasos");
  }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); aviso = e; mostrar(); });
  window.__instalar = { estado: () => ({ aviso: !!aviso, instalada: instalada() }), abrir: () => instalar() };
  window.addEventListener("appinstalled", () => { aviso = null; mostrar(); });
  function iniciar() {
    if (!$("instBar")) return;
    $("instGo").onclick = instalar;
    $("instMenu").onclick = () => { const pop = $("prefPop"); if (pop) pop.hidden = true; instalar(); };
    $("instFabGo").onclick = instalar;
    const cp = $("instCopiar");
    if (cp) cp.onclick = async () => {
      const url = location.origin + "/";
      try { await navigator.clipboard.writeText(url); cp.textContent = "✓ Link copiado: pegalo en Safari"; }
      catch (e) { cp.textContent = url; }
    };
    $("instFabX").onclick = () => { put("cc.instFab", String(Date.now() + 3 * 864e5)); $("instFab").hidden = true; };
    $("instX").onclick = () => { put("cc.instHide", String(Date.now() + 14 * 864e5)); $("instBar").hidden = true; };
    mostrar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();

// Aviso de versión nueva y de "sin conexión".
(function () {
  const ver = () => { const s = document.querySelector('script[src*="app.js?v="]'); return s ? s.getAttribute("src").split("v=")[1] : ""; };
  function barra(id, html, clase) {
    let b = document.getElementById(id);
    if (!html) { if (b) b.remove(); return null; }
    if (!b) { b = document.createElement("div"); b.id = id; b.className = "net-bar " + clase; b.setAttribute("role", "status"); document.body.appendChild(b); }
    b.innerHTML = html; return b;
  }
  let ultimo = 0;
  async function buscarVersion() {
    if (Date.now() - ultimo < 5 * 60e3 || !navigator.onLine) return;
    ultimo = Date.now();
    try {
      const html = await (await fetch("index.html?chk=" + Date.now(), { cache: "no-store" })).text();
      const m = html.match(/app\.js\?v=(\d+)/), actual = ver();
      if (m && actual && m[1] > actual) {
        const b = barra("updBar", '<span>Hay una versión nueva de la app.</span><button type="button" class="btn sm primary">Actualizar</button><button type="button" class="nb-x" aria-label="Después">×</button>', "upd");
        b.querySelector(".primary").onclick = () => location.reload();
        b.querySelector(".nb-x").onclick = () => barra("updBar", "");
      }
    } catch (e) { /* sin conexión */ }
  }
  const red = () => barra("offBar", navigator.onLine ? "" : "<span>Sin conexión: estás viendo los últimos datos guardados.</span>", "off");
  window.addEventListener("online", () => { red(); buscarVersion(); });
  window.addEventListener("offline", red);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") buscarVersion(); });
  setInterval(buscarVersion, 30 * 60e3);
  window.__chkVer = () => { ultimo = 0; return buscarVersion(); };
  window.addEventListener("load", () => { red(); ultimo = Date.now(); });
})();

// Vibración (háptica) en el celular. Android solo deja vibrar después de que la persona toca la pantalla,
// y el iPhone no lo permite desde una web: ahí simplemente no pasa nada.
(function () {
  // (no depende de "reducir movimiento": una vibración no es una animación)
  const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no soportado */ } };
  window.__vib = vib;
  // pulso de bienvenida con el primer toque cada vez que se abre la app (si se tocó la apertura, ya vibró ahí)
  document.addEventListener("pointerdown", function bienvenida(e) {
    document.removeEventListener("pointerdown", bienvenida, true);
    if (e.target && e.target.closest && e.target.closest("#splash")) return;
    vib([30, 70, 30, 70, 70]);
  }, true);
  // toque cortito al cambiar de solapa o usar un acceso rápido
  document.addEventListener("click", (e) => { if (e.target.closest(".bnav button, .tab, .ini-acc button, [data-fav], #segAdd button, .subnav button")) vib(8); }, true);
})();
