// Service worker de Cartera Nasper: hace que la app abra rápido y se pueda ver sin internet.
// · Páginas (index.html): primero la red (siempre la última versión); sin conexión, la copia guardada.
// · Código, estilos e imágenes del sitio: se guardan al usarlos. Los que llevan ?v=… cambian de nombre en cada
//   versión, así que nunca se muestra uno viejo; al guardar uno nuevo se borra la versión anterior.
// · Datos (data/*.json): primero la red; sin conexión, el último dato guardado (precios, noticias, dólar…).
// · La librería de Firebase (versión fija en la URL) se guarda para poder abrir "Mi cartera" sin internet.
// · Todo lo demás de otros sitios (inicio de sesión, base de datos, TradingView, Binance…) pasa directo.
const CACHE = "cartera-coco-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const sinQuery = (u) => { const x = new URL(u); x.search = ""; return x.href; };

async function guardar(req, res, clave) {
  if (!res || !res.ok || (res.type !== "basic" && res.type !== "cors")) return;
  const c = await caches.open(CACHE);
  if (new URL(req.url).search) {
    // borra otras versiones del mismo archivo
    for (const k of await c.keys(clave, { ignoreSearch: true })) if (k.url !== clave) await c.delete(k);
  }
  await c.put(clave, res);
}

async function redPrimero(req, clave, fresco) {
  try {
    // páginas: se pregunta siempre al servidor (el navegador guardaba hasta 10 minutos la versión anterior)
    const res = fresco ? await fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : await fetch(req);
    if (res.ok) { const copia = res.clone(); guardar(req, copia, clave).catch(() => {}); }
    return res;
  } catch (e) {
    const c = await caches.open(CACHE);
    const r = await c.match(clave) || await c.match(clave, { ignoreSearch: true });
    if (r) return r;
    throw e;
  }
}

async function cachePrimero(req) {
  const c = await caches.open(CACHE);
  const r = await c.match(req.url);
  if (r) return r;
  const res = await fetch(req);
  if (res.ok) { const copia = res.clone(); guardar(req, copia, req.url).catch(() => {}); }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    if (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) e.respondWith(cachePrimero(req));
    return;
  }
  const ruta = url.pathname;
  if (req.mode === "navigate" || ruta.endsWith("/") || ruta.endsWith(".html")) {
    // "/" y "/index.html" son la misma página: se guarda una sola copia
    const clave = sinQuery(req.url).replace(/\/$/, "/index.html");
    e.respondWith(redPrimero(req, clave, true));
  } else if (ruta.includes("/data/") || ruta.endsWith("manifest.json")) {
    // los datos llevan ?v=<hora> para no usar el caché del navegador: se guardan sin eso
    e.respondWith(redPrimero(req, sinQuery(req.url), true));
  } else if (url.search.includes("v=") || /\.(png|webp|svg|ico|js|css)$/.test(ruta)) {
    // con ?v= el nombre es único por versión → cache primero; sin versión (vendor, imágenes) → red primero
    e.respondWith(url.search.includes("v=") ? cachePrimero(req) : redPrimero(req, req.url));
  }
});

// ---------- avisos en el celular (Web Push) ----------
// El aviso llega como JSON { title, body, url, tag } desde el GitHub Action "Avisos".
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (er) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Nasper Capital", {
    body: d.body || "", tag: d.tag || "cc", renotify: true, icon: "icon-tr-192.png", badge: "icon-tr-96.png",
    vibrate: [30, 70, 30, 70, 70], data: { url: d.url || "./" }, lang: "es-AR",
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.navigate && c.navigate(url).catch(() => {}); return; }
    await self.clients.openWindow(url);
  })());
});
