// Funciones agregadas después: dividendos, Bienes Personales, modo demo, avisos en el celular.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

const CARTERA = [["KO", 50, 60], ["MSFT", 10, 420], ["AAPL", 20, 190], ["NVDA", 30, 120]];
async function cargar(page) {
  await page.evaluate((L) => window.__setMia(L.map(([t, q, px], i) => ({ id: "x" + i, data: { t, f: "2025-06-02", px, q } }))), CARTERA);
}

test("dividendos: proyección de los próximos 12 meses en Mi cartera e Inicio", async ({ page }) => {
  const errores = await abrir(page); await sesion(page); await cargar(page);
  await solapa(page, "mia"); await page.click('#dMia [data-st="pos"]');
  const card = page.locator('#dMia [data-k="divCard"]');
  await expect(card).toContainText("Lo que vas a cobrar en los próximos 12 meses");
  await expect(card.locator(".dv-bar")).toHaveCount(12);
  await expect(card).toContainText("KO");
  const p = await page.evaluate(() => window.__datos().divProy);
  expect(p.anual).toBeGreaterThan(0);
  expect(p.neto).toBeCloseTo(p.anual * 0.7, 6);
  await solapa(page, "inicio");
  await expect(page.locator("#ini")).not.toContainText("Tus dividendos"); // los montos del usuario están solo en Mi cartera
  expect(errores).toEqual([]);
});

test("Bienes Personales: descarga el archivo para el contador", async ({ page }) => {
  await abrir(page); await sesion(page); await cargar(page);
  await solapa(page, "mia"); await page.click('#dMia [data-st="ana"]');
  const boton = page.locator("#v31csv");
  await expect(boton).toBeVisible({ timeout: 10_000 });
  const [descarga] = await Promise.all([page.waitForEvent("download"), boton.click()]);
  expect(descarga.suggestedFilename()).toMatch(/^bienes-personales-\d{4}\.csv$/);
  const txt = require("fs").readFileSync(await descarga.path(), "utf8");
  expect(txt).toContain("Especie");
  expect(txt).toContain("KO");
  expect(txt).toContain("Total");
});

test("modo demo: cartera de ejemplo sin cuenta ni nube", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.route("**/*", (r) => (/^http:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.goto("/index.html?demo");
  await page.evaluate(() => localStorage.setItem("cc.splashOff", "1"));
  await page.reload();
  await expect(page.locator(".demo-bar")).toContainText("Modo demo");
  await page.evaluate(() => window.__show("mia"));
  await expect(page.locator("#mUpd")).toContainText("activos en cartera");
  expect(await page.evaluate(() => window.__mia.list().length)).toBeGreaterThan(10);
  expect(await page.evaluate(() => !!(window.__auth && window.__auth.demo))).toBe(true);
  // la demo también trae bonos (dentro de Posiciones abiertas)
  await page.click('#dMia [data-st="pos"]').catch(() => {});
  await expect(page.locator("#miaBonos .prow.bono").first()).toBeVisible({ timeout: 15_000 });
  expect(errores).toEqual([]);
});

test("avisos en el celular: la tarjeta aparece con sesión y guarda las opciones", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    localStorage.setItem("cc.tour.prueba", "1");
    window.__auth = { uid: "prueba", put: async () => {}, del: async () => {}, putDiv: async () => {}, delDiv: async () => {}, saveSub: async () => {}, savePush: async (o) => { window.__push = o; }, delPush: async () => {} };
    window.__setMia([]); window.__show("inicio");
  });
  const card = page.locator(".av-card");
  await expect(card).toContainText("Avisos en tu celular");
  await expect(card.locator("[data-avop]")).toHaveCount(5);
  await expect(card.locator('[data-avop="coco"]')).toBeDisabled(); // apagado hasta activar
});

test("calculadora de posición: cuenta CEDEAR con el ratio", async ({ page }, info) => {
  test.skip(info.project.name !== "compu", "una vez alcanza");
  await abrir(page, { ls: { "graf.t": "NVDA" } });
  await solapa(page, "graf"); await page.click('#gSub [data-gs="tec"]');
  await page.waitForSelector("#cCap", { timeout: 20_000 });
  await page.fill("#cCap", "10000"); await page.fill("#cRie", "1"); await page.fill("#cEnt", "100"); await page.fill("#cStp", "90");
  await page.dispatchEvent("#cStp", "input");
  // 100 US$ de riesgo / 10 por acción = 10 acciones; NVDA tiene ratio 24 → 240 CEDEAR
  await expect(page.locator("#cOut")).toContainText("CEDEAR a comprar");
  await expect(page.locator("#cOut")).toContainText("240");
});

test("precios en vivo: Mi cartera se recalcula con la cotización de la rueda", async ({ page }) => {
  const hoy = new Date().toISOString().slice(0, 10);
  const vivo = { ts: new Date().toISOString().slice(0, 19) + "Z", fecha: hoy, abierto: true, p: { SPY: 999, AAPL: 999, MSFT: 999, NVDA: 999 }, a: {} };
  const errores = await abrir(page, { rutas: (p) => p.route("**/datos/vivo.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(vivo) })) });
  await sesion(page);
  await page.evaluate((d) => window.__setMia([{ id: "a1", data: { t: "AAPL", f: "2026-06-01", px: 100, q: 2 } }]), null);
  await page.waitForFunction(() => window.__vivo && window.__vivo.p.AAPL === 999);
  const r = await page.evaluate(() => { const d = window.__datos(); const s = d.series.AAPL; return { ult: s[s.length - 1], hoy: d.hoy }; });
  expect(r.ult).toEqual([hoy, 999]);
  expect(r.hoy).toBe(hoy);
  await solapa(page, "mia");
  await expect(page.locator("#mUpd")).toContainText("En vivo");
  expect(errores).toEqual([]);
});
