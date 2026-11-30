// "Desinstala" la versión vieja de la app (la que estaba en /cartera-coco/): borra su caché, se da de baja
// y lleva cada pestaña abierta a la dirección nueva.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) {
    const resto = new URL(c.url).pathname.replace(/^\/cartera-coco\/?/, "");
    c.navigate("https://cocoborello.github.io/" + resto).catch(() => {});
  }
})()));
self.addEventListener("fetch", () => {}); // no intercepta nada
