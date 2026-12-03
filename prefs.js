// Preferencias de visualización, comunes a toda la app: moneda (US$ o pesos al dólar MEP),
// modo día/noche y ocultar saldos. Se carga antes que el resto para aplicar el tema sin parpadeo.
(function () {
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const P = (window.PREF = { mon: get("cc.mon") === "ars" ? "ars" : "usd", tema: get("cc.tema") || "", ocultar: get("cc.ocultar") === "1", val: get("cc.val") === "usa" ? "usa" : "broker", mep: null, mepF: null, ccl: null, cclF: null });
  const root = document.documentElement;

  function aplicarTema() {
    if (P.tema === "light" || P.tema === "dark") root.dataset.theme = P.tema; else delete root.dataset.theme;
    const oscuro = P.tema ? P.tema === "dark" : !(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = oscuro ? "#070b14" : "#f4f6fb";
  }
  aplicarTema();

  // Formateadores de números en caché: toLocaleString arma uno nuevo en cada llamada y es lento en celulares.
  const NFC = {};
  window.nfAR = (v, min, max) => { const k = min + "," + max; return (NFC[k] || (NFC[k] = new Intl.NumberFormat((window.LOC || "es-AR"), { minimumFractionDigits: min, maximumFractionDigits: max }))).format(v); };
  const fx = (v, d) => window.nfAR(Number(v), d, d);
  // Los CEDEAR cotizan en pesos al dólar CCL (cable). Por eso:
  //  · en pesos, los montos se pasan con el CCL (da lo mismo que muestra el broker en pesos);
  //  · en dólares "como tu broker", el saldo es el valor en pesos dividido por el MEP (lo que hace Balanz, Cocos, IOL…).
  P.tc = () => P.ccl || P.mep;
  P.enPesos = () => P.mon === "ars" && !!P.tc();
  P.simbolo = () => (P.enPesos() ? "$" : "US$");
  P.factor = (precio) => (P.enPesos() ? P.tc() : !precio && P.val === "broker" && P.ccl && P.mep ? P.ccl / P.mep : 1);
  P.desdePesos = (x) => x / (P.tc() || 1);
  P.brokerActivo = () => !P.enPesos() && P.val === "broker" && !!(P.ccl && P.mep);

  // Monto en dólares → texto en la moneda elegida. ocultable:false para precios de mercado (no son saldos).
  window.money = function (x, d = 2, o = {}) {
    if (x == null || !isFinite(x)) return "—";
    const pre = P.simbolo() + " ";
    if (o.ocultable !== false && P.ocultar) return pre + "••••";
    const v = x * P.factor(o.ocultable === false);
    if (P.enPesos() && d === 2 && Math.abs(v) >= 1000) d = 0; // en pesos, sin centavos en montos grandes
    const sg = o.signo ? (v > 0 ? "+" : v < 0 ? "−" : "") : v < 0 ? "−" : "";
    return sg + pre + fx(Math.abs(v), d);
  };
  // Montos grandes abreviados (capitalización, volumen, deuda…)
  window.moneyBig = function (x, o = {}) {
    if (x == null || !isFinite(x)) return "—";
    const v = x * P.factor(true), a = Math.abs(v), s = v < 0 ? "−" : "", pre = P.simbolo() + " ";
    if (o.ocultable && P.ocultar) return pre + "••••";
    if (a >= 1e12) return `${s}${pre}${fx(a / 1e12, 2)} billones`;
    if (a >= 1e9) return `${s}${pre}${fx(a / 1e9, 1)} mil M`;
    if (a >= 1e6) return `${s}${pre}${fx(a / 1e6, 1)} M`;
    return `${s}${pre}${fx(a, 0)}`;
  };

  // opción única de moneda: dólar MEP (como el broker), dólar CCL (= precio en EE. UU.) o pesos
  P.mon3 = () => (P.mon === "ars" ? "ars" : P.val === "usa" ? "ccl" : "mep");
  P.setMon3 = (m) => { if (m === "ars") { P.set("mon", "ars"); return; } P.val = m === "ccl" ? "usa" : "broker"; put("cc.val", P.val); P.set("mon", "usd"); };
  P.ultimoDolar = () => (P.val === "usa" ? "ccl" : "mep");
  P.set = function (k, v) {
    P[k] = v;
    put("cc." + k, k === "ocultar" ? (v ? "1" : "0") : v);
    if (k === "tema") aplicarTema();
    document.dispatchEvent(new CustomEvent("prefs", { detail: k }));
  };

  // dólar MEP y CCL del último día disponible
  // La serie completa queda en P.serieP para que el resto de la app la reuse sin volver a bajarla.
  P.serieP = {};
  const ultimoDe = (f, k) => (P.serieP[k] = fetch(f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })).then((a) => {
    const u = a && a.length ? a[a.length - 1] : null;
    if (u && u.venta > 0) { P[k] = u.venta; P[k + "F"] = u.fecha; document.dispatchEvent(new CustomEvent("prefs", { detail: "mep" })); }
  }).catch(() => {});
  ultimoDe("data/mep.json", "mep"); ultimoDe("data/ccl.json", "ccl");

  // ---------- panel de ajustes del encabezado ----------
  function iniciarUI() {
    const btn = document.getElementById("prefBtn"), pop = document.getElementById("prefPop");
    if (!btn || !pop) return;
    const sync = () => {
      const tg = document.getElementById("monTg"); if (tg) tg.setAttribute("aria-checked", String(P.mon !== "ars"));
      const tu = document.getElementById("monTgU"); if (tu) tu.textContent = P.val === "usa" ? "CCL" : "MEP";
      document.querySelectorAll("[data-mon3]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mon3 === P.mon3())));
      const h = document.getElementById("prefMonH");
      if (h) h.textContent = { mep: "Como lo muestra tu broker: el valor de los CEDEAR en pesos dividido por el dólar MEP.", ccl: "Al precio de cada acción en EE. UU. (es el valor en pesos dividido por el CCL).", ars: "En pesos: los CEDEAR cotizan al dólar CCL." }[P.mon3()];
      document.querySelectorAll("#prefPop [data-pref]").forEach((b) => {
        const [k, v] = b.dataset.pref.split(":");
        const actual = k === "tema" ? (P.tema || (root.matches && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) : P[k];
        b.setAttribute("aria-pressed", String(String(actual) === v));
      });
      const sw = document.getElementById("prefOcultar"); sw.checked = P.ocultar;
      const n = document.getElementById("prefMep");
      n.textContent = P.mep ? `Dólar MEP $ ${fx(P.mep, 2)}${P.ccl ? ` · CCL $ ${fx(P.ccl, 2)}` : ""} (${P.mepF.split("-").reverse().join("/")}). Los rendimientos (%) se calculan siempre en dólares contra el S&P 500.` : "Cargando el dólar…";
      const ver = document.getElementById("prefVer"), sc = document.querySelector('script[src*="app.js?v="]');
      if (ver && sc) { const v = (sc.getAttribute("src").split("v=")[1] || ""); ver.textContent = v.length >= 12 ? `Versión de la app: ${v.slice(6, 8)}/${v.slice(4, 6)} ${v.slice(8, 10)}:${v.slice(10, 12)}` : ""; }
      const eye = document.getElementById("eyeBtn");
      if (eye) { eye.setAttribute("aria-pressed", String(P.ocultar)); eye.title = eye.ariaLabel = P.ocultar ? "Mostrar saldos" : "Ocultar saldos"; eye.classList.toggle("on", P.ocultar); }
      btn.querySelector(".pref-mon").textContent = P.mon === "ars" ? "$" : "US$";
    };
    btn.onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute("aria-expanded", String(!pop.hidden)); sync(); };
    document.addEventListener("click", (e) => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { pop.hidden = true; btn.focus(); } });
    const tg = document.getElementById("monTg"); if (tg) tg.onclick = () => P.setMon3(P.mon === "ars" ? P.ultimoDolar() : "ars");
    document.querySelectorAll("[data-mon3]").forEach((b) => (b.onclick = () => P.setMon3(b.dataset.mon3)));
    document.querySelectorAll("#prefPop [data-pref]").forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.pref.split(":"); P.set(k, v); }));
    document.getElementById("prefOcultar").onchange = (e) => P.set("ocultar", e.target.checked);
    const eye = document.getElementById("eyeBtn"); if (eye) eye.onclick = () => P.set("ocultar", !P.ocultar);
    document.addEventListener("prefs", sync);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarUI); else iniciarUI();
})();

// ---------- vibración al tocar (respuesta física): barra de abajo, solapas y secciones ----------
// Android: navigator.vibrate (solo después de un toque, que es justo cuando se usa). iPhone (Safari 18+): un interruptor
// nativo escondido da un "toque" del motor de vibración. Se respeta "reducir movimiento" y la preferencia cc.vibrar=0.
(function () {
  let sw = null;
  const ios = () => { if (!sw) { const l = document.createElement("label"), i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); l.style.cssText = "position:fixed;left:-99px;top:-99px;opacity:0;pointer-events:none"; l.setAttribute("aria-hidden", "true"); i.tabIndex = -1; l.appendChild(i); document.body.appendChild(l); sw = l; } sw.click(); };
  window.__vibrar = (ms = 8) => {
    try { if (localStorage.getItem("cc.vibrar") === "0") return; } catch (e) { /* sin almacenamiento */ }
    try { const u = navigator.userActivation; if (navigator.vibrate) { if (!u || u.hasBeenActive) navigator.vibrate(ms); return; } if (/iP(hone|ad|od)/.test(navigator.userAgent)) ios(); } catch (e) { /* sin vibración */ }
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-bnav],.tab,[data-st],[data-ags],[data-gs],.as-fab,.as-sug button,[data-fu]")) window.__vibrar(8);
  }, true);
})();
