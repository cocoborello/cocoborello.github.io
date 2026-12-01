// Mapa de calor (treemap) que se puede agrandar y mover, para Mi cartera y el panel líder de Argentina.
// · El tamaño de cada cuadro es su peso (o el volumen operado) y el color, la variación.
// · Zoom con los botones + y −, la ruedita del mouse o pellizcando con dos dedos; arrastre para moverse;
//   doble toque o doble clic acerca en ese punto; botón de pantalla completa.
// · Las letras se ajustan al tamaño real de cada cuadro; en los grandes se ve además un dato extra.

export function squarify(items, x, y, w, h) {
  const out = [], tot = items.reduce((s, i) => s + i.v, 0); if (!tot) return out;
  let rest = items.map((i) => ({ ...i, a: (i.v / tot) * w * h }));
  while (rest.length) {
    const corto = Math.min(w, h); let fila = [rest[0]], peor = Infinity;
    const ratio = (f) => { const s = f.reduce((a, b) => a + b.a, 0), mx = Math.max(...f.map((i) => i.a)), mn = Math.min(...f.map((i) => i.a)); return Math.max((corto * corto * mx) / (s * s), (s * s) / (corto * corto * mn)); };
    peor = ratio(fila);
    for (let k = 1; k < rest.length; k++) { const r = ratio(fila.concat(rest[k])); if (r > peor) break; fila.push(rest[k]); peor = r; }
    const s = fila.reduce((a, b) => a + b.a, 0);
    if (w >= h) { const ww = s / h; let yy = y; fila.forEach((i) => { const hh = i.a / ww; out.push({ ...i, x, y: yy, w: ww, h: hh }); yy += hh; }); x += ww; w -= ww; }
    else { const hh = s / w; let xx = x; fila.forEach((i) => { const ww = i.a / hh; out.push({ ...i, x: xx, y, w: ww, h: hh }); xx += ww; }); y += hh; h -= hh; }
    rest = rest.slice(fila.length);
  }
  return out;
}

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// items: [{ k (dato para el toque), t (título), v (tamaño), color (css), linea1, linea2, titulo (texto del mouse) }]
// o: { alto (px), ley: [colorBajo, colorMedio, colorAlto, textoBajo, textoAlto], alTocar(k), etiqueta }
export function mapaCalor(el, items, o = {}) {
  if (!el) return;
  const L = items.filter((i) => i.v > 0);
  el.classList.add("mc");
  el.innerHTML = `<div class="mc-vista" tabindex="0" aria-label="${esc(o.etiqueta || "Mapa de calor")}: usá + y − para acercar y las flechas para moverte">
      <div class="mc-lienzo"></div>
      <div class="mc-ctl" role="group" aria-label="Zoom del mapa">
        <button type="button" data-z="+" aria-label="Acercar" title="Acercar">+</button>
        <button type="button" data-z="-" aria-label="Alejar" title="Alejar">−</button>
        <button type="button" data-z="0" aria-label="Ver todo" title="Ver todo">⟲</button>
        <button type="button" data-z="f" aria-label="Pantalla completa" title="Pantalla completa">⤢</button>
      </div></div>
    ${o.ley ? `<div class="mc-ley" aria-hidden="true"><span>${esc(o.ley[3])}</span><i style="background:linear-gradient(90deg,${o.ley[0]},${o.ley[1]},${o.ley[2]})"></i><span>${esc(o.ley[4])}</span></div>` : ""}`;
  const vista = el.querySelector(".mc-vista"), lienzo = el.querySelector(".mc-lienzo");
  if (o.alto) vista.style.setProperty("--mc-alto", o.alto + "px");
  const T = squarify(L.slice().sort((a, b) => b.v - a.v), 0, 0, 100, 100);
  lienzo.innerHTML = T.map((i, n) => `<button type="button" class="mc-t" data-n="${n}" style="left:${i.x}%;top:${i.y}%;width:${i.w}%;height:${i.h}%;background:${i.color}" title="${esc(i.titulo || i.t)}"><b>${esc(i.t)}</b><span class="mc-1">${esc(i.linea1 || "")}</span><span class="mc-2">${esc(i.linea2 || "")}</span></button>`).join("");

  // letras según el tamaño real de cada cuadro (y del zoom)
  let s = 1, tx = 0, ty = 0;
  const letras = () => {
    const W = vista.clientWidth, H = vista.clientHeight; if (!W || !H) return;
    lienzo.querySelectorAll(".mc-t").forEach((b) => {
      const i = T[+b.dataset.n], w = (i.w / 100) * W * s, h = (i.h / 100) * H * s, m = Math.min(w, h * 1.6);
      const f = Math.max(9, Math.min(34, m / 4.2));
      b.style.fontSize = (f / s).toFixed(2) + "px";
      b.classList.toggle("mc-chico", w < 38 || h < 26);
      b.classList.toggle("mc-grande", w > 110 && h > 70);
    });
  };
  const aplicar = () => {
    const W = vista.clientWidth, H = vista.clientHeight;
    s = Math.max(1, Math.min(8, s));
    tx = Math.min(0, Math.max(W - W * s, tx)); ty = Math.min(0, Math.max(H - H * s, ty));
    lienzo.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
    vista.classList.toggle("mc-zoom", s > 1.01);
    letras();
  };
  const zoomEn = (f, cx, cy) => { const n = Math.max(1, Math.min(8, s * f)); tx = cx - ((cx - tx) * n) / s; ty = cy - ((cy - ty) * n) / s; s = n; aplicar(); };
  const centro = () => [vista.clientWidth / 2, vista.clientHeight / 2];

  el.querySelectorAll("[data-z]").forEach((b) => (b.onclick = (e) => {
    e.stopPropagation(); const z = b.dataset.z;
    if (z === "+") zoomEn(1.6, ...centro()); else if (z === "-") zoomEn(1 / 1.6, ...centro());
    else if (z === "0") { s = 1; tx = ty = 0; aplicar(); }
    else pantalla();
  }));
  // pantalla completa (si el navegador no la permite, se agranda dentro de la página)
  const pantalla = () => {
    const fin = () => { el.classList.remove("mc-full"); document.body.classList.remove("mc-bloq"); s = 1; tx = ty = 0; requestAnimationFrame(aplicar); };
    if (document.fullscreenElement === el || el.classList.contains("mc-full")) { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); fin(); return; }
    el.classList.add("mc-full"); document.body.classList.add("mc-bloq");
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    const sal = () => { if (!document.fullscreenElement) { fin(); document.removeEventListener("fullscreenchange", sal); } };
    document.addEventListener("fullscreenchange", sal);
    s = 1; tx = ty = 0; requestAnimationFrame(aplicar);
  };

  // ruedita: zoom en el punto del mouse (con el mapa sin zoom, la ruedita sigue moviendo la página)
  vista.addEventListener("wheel", (e) => {
    if (s <= 1.01 && !e.ctrlKey && !el.classList.contains("mc-full") && e.deltaY > 0) return;
    if (s <= 1.01 && !e.ctrlKey && !el.classList.contains("mc-full")) return;
    e.preventDefault(); const r = vista.getBoundingClientRect(); zoomEn(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // arrastre y pellizco
  const P = new Map(); let movio = false, d0 = 0, s0 = 1, ultToque = 0;
  vista.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".mc-ctl")) return;
    P.set(e.pointerId, { x: e.clientX, y: e.clientY }); movio = false;
    if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a.x - b.x, a.y - b.y); s0 = s; }
    if (s > 1.01 || P.size === 2) vista.setPointerCapture(e.pointerId);
  });
  vista.addEventListener("pointermove", (e) => {
    const p = P.get(e.pointerId); if (!p) return;
    const r = vista.getBoundingClientRect();
    if (P.size === 2) {
      P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d0 > 0) { const n = Math.max(1, Math.min(8, (s0 * d) / d0)); zoomEn(n / s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); }
      movio = true; e.preventDefault(); return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) movio = true;
    if (s > 1.01 && movio) { tx += dx; ty += dy; P.set(e.pointerId, { x: e.clientX, y: e.clientY }); aplicar(); e.preventDefault(); }
  });
  const soltar = (e) => { P.delete(e.pointerId); if (P.size < 2) d0 = 0; };
  vista.addEventListener("pointerup", soltar); vista.addEventListener("pointercancel", soltar);
  vista.addEventListener("dblclick", (e) => { const r = vista.getBoundingClientRect(); zoomEn(2, e.clientX - r.left, e.clientY - r.top); });
  // tocar un cuadro (si no fue un arrastre) abre lo suyo; doble toque rápido en el celular acerca
  lienzo.addEventListener("click", (e) => {
    const b = e.target.closest(".mc-t"); if (!b || movio) { movio = false; return; }
    const ahora = Date.now();
    if (e.pointerType === "touch" && ahora - ultToque < 300) { const r = vista.getBoundingClientRect(); zoomEn(2, e.clientX - r.left, e.clientY - r.top); ultToque = 0; return; }
    ultToque = ahora;
    if (o.alTocar) o.alTocar(T[+b.dataset.n].k);
  });
  // teclado: + − 0 y flechas
  vista.addEventListener("keydown", (e) => {
    const m = { "+": () => zoomEn(1.4, ...centro()), "=": () => zoomEn(1.4, ...centro()), "-": () => zoomEn(1 / 1.4, ...centro()), "0": () => { s = 1; tx = ty = 0; aplicar(); },
      ArrowLeft: () => { tx += 40; aplicar(); }, ArrowRight: () => { tx -= 40; aplicar(); }, ArrowUp: () => { ty += 40; aplicar(); }, ArrowDown: () => { ty -= 40; aplicar(); } }[e.key];
    if (m && (s > 1.01 || /[+=\-0]/.test(e.key))) { e.preventDefault(); m(); }
  });
  if (window.ResizeObserver) new ResizeObserver(() => aplicar()).observe(vista);
  requestAnimationFrame(aplicar);
}
