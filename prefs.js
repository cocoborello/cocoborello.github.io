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

  const fx = (v, d) => Number(v).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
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

  P.set = function (k, v) {
    P[k] = v;
    put("cc." + k, k === "ocultar" ? (v ? "1" : "0") : v);
    if (k === "tema") aplicarTema();
    document.dispatchEvent(new CustomEvent("prefs", { detail: k }));
  };

  // dólar MEP y CCL del último día disponible
  const ultimoDe = (f, k) => fetch(f, { cache: "no-cache" }).then((r) => r.json()).then((a) => {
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
      document.querySelectorAll("#prefPop [data-pref]").forEach((b) => {
        const [k, v] = b.dataset.pref.split(":");
        const actual = k === "tema" ? (P.tema || (root.matches && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) : P[k];
        b.setAttribute("aria-pressed", String(String(actual) === v));
      });
      const sw = document.getElementById("prefOcultar"); sw.checked = P.ocultar;
      const n = document.getElementById("prefMep");
      n.textContent = P.mep ? `Dólar MEP $ ${fx(P.mep, 2)}${P.ccl ? ` · CCL $ ${fx(P.ccl, 2)}` : ""} (${P.mepF.split("-").reverse().join("/")}). En pesos se usa el CCL, que es el dólar al que cotizan los CEDEAR. "Como tu broker" muestra el valor en pesos dividido por el MEP, igual que Balanz, Cocos o IOL. Los rendimientos (%) se calculan siempre en dólares.` : "Cargando el dólar…";
      const eye = document.getElementById("eyeBtn");
      if (eye) { eye.setAttribute("aria-pressed", String(P.ocultar)); eye.title = eye.ariaLabel = P.ocultar ? "Mostrar saldos" : "Ocultar saldos"; eye.classList.toggle("on", P.ocultar); }
      btn.querySelector(".pref-mon").textContent = P.mon === "ars" ? "$" : "US$";
    };
    btn.onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute("aria-expanded", String(!pop.hidden)); sync(); };
    document.addEventListener("click", (e) => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { pop.hidden = true; btn.focus(); } });
    const tg = document.getElementById("monTg"); if (tg) tg.onclick = () => P.set("mon", P.mon === "ars" ? "usd" : "ars");
    document.querySelectorAll("#prefPop [data-pref]").forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.pref.split(":"); P.set(k, v); }));
    document.getElementById("prefOcultar").onchange = (e) => P.set("ocultar", e.target.checked);
    const eye = document.getElementById("eyeBtn"); if (eye) eye.onclick = () => P.set("ocultar", !P.ocultar);
    document.addEventListener("prefs", sync);
    sync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarUI); else iniciarUI();
})();
