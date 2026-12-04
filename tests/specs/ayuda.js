// Ayudas comunes: abrir la app sin conexión a servicios externos y con una sesión simulada.
const path = require("path");

const FIXT = (f) => path.join(__dirname, "..", "fixtures", f);

// Abre la app. Todo lo que no sea el servidor local se corta (Firebase, TradingView, fuentes, Binance…),
// así las pruebas no dependen de internet ni tocan datos reales.
async function abrir(page, { ls = {}, hash = "", rutas = null } = {}) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.route("**/*", (r) => (/^http:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  if (rutas) await rutas(page); // respuestas simuladas de servicios externos (tienen prioridad sobre el corte)
  await page.goto("/index.html" + hash);
  await page.evaluate((o) => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); localStorage.setItem("cc.splashOff", "1"); }, ls); // la apertura tiene su propia prueba
  await page.reload();
  await page.waitForFunction(() => window.__mia && window.PREF);
  return errores;
}

// Sesión simulada: lo que se "guarda en la nube" queda en memoria de la página.
async function sesion(page) {
  await page.evaluate(() => {
    try { localStorage.setItem("cc.tour.prueba", "1"); } catch (e) { /* nada */ } // el recorrido guiado tiene su propia prueba
    window.__nube = {};
    window.__auth = { uid: "prueba", put: async (id, o) => { window.__nube[id] = o; }, del: async (id) => { delete window.__nube[id]; }, putDiv: async () => {}, delDiv: async () => {}, saveSub: async () => {} };
    window.__setMia([]);
    document.getElementById("miaApp").hidden = false; document.getElementById("miaAuth").hidden = true;
  });
}

// Cambia de solapa como lo haría la persona: barra de abajo en el celular, solapas de arriba en la compu.
async function solapa(page, k) {
  const abajo = page.locator(`.bnav [data-bnav="${k}"]`);
  const arriba = page.locator("#t-" + k);
  if (await abajo.isVisible()) await abajo.click();
  else if (await arriba.isVisible()) await arriba.click();
  else await page.evaluate((x) => window.__show(x), k); // en el celular, Coco se abre desde Inicio
  // Gráficos y Argentina bajan su código al abrirlos: se espera a que esté, como lo haría una persona
  const listo = { graf: "__graf", arg: "__argentina", mia: "__impHandle" }[k];
  if (listo) await page.waitForFunction((n) => !!window[n], listo, { timeout: 15_000 });
}

// Sube un archivo en "Cargar" y toca Agregar (o Reemplazar).
async function importar(page, archivo, modo = "agregar") {
  await solapa(page, "mia");
  await page.click('#dMia [data-st="more"]').catch(() => {});
  await page.setInputFiles("#impFile", FIXT(archivo));
  await page.waitForFunction(() => !document.getElementById("impAdd").disabled, null, { timeout: 20_000 });
  if (modo === "reemplazar") { page.once("dialog", (d) => d.accept()); await page.click("#impNext"); await page.click("#impRep"); }
  else { await page.click("#impNext"); await page.click("#impAdd"); }
  await page.waitForFunction(() => /Guardado|guardad/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 }).catch(() => {});
}

// Resumen de lo cargado: por activo, cantidad abierta y vendida.
const resumen = (page) => page.evaluate(() => {
  const o = {};
  for (const e of window.__mia.list()) { o[e.t] = o[e.t] || { abierta: 0, vendida: 0 }; if (e.pv == null) o[e.t].abierta += e.q || 0; else o[e.t].vendida += e.q || 0; }
  for (const k in o) { o[k].abierta = +o[k].abierta.toFixed(4); o[k].vendida = +o[k].vendida.toFixed(4); }
  return o;
});

module.exports = { abrir, sesion, importar, resumen, solapa, FIXT };
