// Idioma de la app: español (por defecto) o inglés. Se carga antes que todo para fijar el idioma y el formato de números.
// En inglés baja el diccionario i18n/en.json y traduce los textos de la página a medida que aparecen
// (texto, aria-label, placeholder, title). Las claves llevan "#" en lugar de cada número, que se vuelve a poner en orden.
// Lo que no está en el diccionario (noticias, nombres de empresas, tickers) queda como está.
(function () {
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  let L = get("cc.lang");
  if (L !== "en" && L !== "es") L = /^es\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "es") ? "es" : "en";
  const root = document.documentElement;
  window.LANG = L;
  window.LOC = L === "en" ? "en-US" : "es-AR";
  root.lang = L;
  window.setLang = (l) => { if (l === window.LANG) return; put("cc.lang", l); location.reload(); };
  window.tr = (s) => s;
  // botón de la bandera (encabezado) y fila "Idioma" de las preferencias
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("langBtn");
    if (b) {
      b.setAttribute("aria-label", L === "en" ? "Ver en español" : "View in English");
      b.addEventListener("click", () => window.setLang(L === "en" ? "es" : "en"));
    }
    document.querySelectorAll("[data-lang]").forEach((x) => {
      x.setAttribute("aria-pressed", String(x.dataset.lang === L));
      x.addEventListener("click", () => window.setLang(x.dataset.lang));
    });
  });
  if (L !== "en") return;

  // mientras llega el diccionario la página queda oculta (como mucho 2,5 s) para no mostrar el español un instante
  root.style.visibility = "hidden";
  const mostrar = () => { root.style.visibility = ""; };
  setTimeout(mostrar, 2500);

  const NUM = /[+−-]?\d[\d.,]*/g, LETRA = /[a-záéíóúñü]/i;
  const SALTAR = new Set(["SCRIPT", "STYLE", "TEXTAREA", "NOSCRIPT", "CODE", "PRE"]);
  const ATR = ["aria-label", "placeholder", "title", "alt"];
  let D = null;
  const V = ((document.currentScript && document.currentScript.src) || "").split("?v=")[1] || "1";

  function traducir(s) {
    const k = s.replace(/\s+/g, " ").trim();
    if (!k || !LETRA.test(k)) return null;
    const v = D[k.replace(NUM, "#")];
    if (v == null) {
      if (k.includes(" · ")) { const j = k.split(" · ").map((p) => traducir(p) ?? p).join(" · "); return j === k ? null : j; }
      return null;
    }
    const n = k.match(NUM) || []; let i = 0;
    return v.replace(/#/g, () => (i < n.length ? n[i++] : "#"));
  }
  window.tr = (s) => (D ? traducir(String(s)) ?? s : s);

  const fuera = (el) => !el || SALTAR.has(el.nodeName) || (el.closest && el.closest("[data-no-trad]"));
  const VECES = new WeakMap();
  function texto(n) {
    if (fuera(n.parentElement)) return;
    const c = (VECES.get(n) || 0) + 1; VECES.set(n, c); if (c > 50) return;
    const s = n.nodeValue, t = traducir(s);
    if (t != null && t !== s) { const a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0]; n.nodeValue = a + t + b; }
  }
  function atributos(el) {
    for (const a of ATR) { const s = el.getAttribute(a); if (s) { const t = traducir(s); if (t != null && t !== s) el.setAttribute(a, t); } }
  }
  function pasar(nodo) {
    if (nodo.nodeType === 3) return texto(nodo);
    if (nodo.nodeType !== 1 || fuera(nodo)) return;
    atributos(nodo);
    const w = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) texto(n); else if (!fuera(n)) atributos(n); }
  }
  function arreglos() {
    // la solapa "Cartera Nasper" se arma en dos pedazos (en el celular solo se ve el segundo)
    const t = document.getElementById("t-coco");
    if (t && !t.dataset.en) { t.dataset.en = "1"; t.innerHTML = 'Nasper<span class="tl-x"> Portfolio</span>'; }
    const m = document.querySelector('meta[name="description"]'); if (m && !m.dataset.en) { m.dataset.en = "1"; const x = traducir(m.content); if (x) m.content = x; }
    const x = traducir(document.title); if (x) document.title = x;
  }

  const obs = new MutationObserver((M) => {
    if (!D) return;
    for (const m of M) {
      if (m.type === "attributes") { if (m.target.nodeType === 1 && !fuera(m.target)) atributos(m.target); }
      else m.addedNodes.forEach(pasar);
    }
  });
  obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ATR });

  fetch("i18n/en.json?v=" + V).then((r) => r.json()).then((d) => {
    D = d;
    const listo = () => { pasar(document.documentElement); arreglos(); mostrar(); };
    if (document.readyState === "loading") { pasar(document.documentElement); document.addEventListener("DOMContentLoaded", listo); } else listo();
  }).catch(mostrar);
})();
