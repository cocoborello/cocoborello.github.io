// Inicio: portada para quien no tiene cuenta, mercado de hoy, lista de seguimiento, buscador y animación de apertura.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

test("la app abre en Inicio con la portada y el mercado de hoy", async ({ page }) => {
  const errores = await abrir(page);
  await expect(page.locator("#p-inicio")).toBeVisible();
  await expect(page.locator(".portada h1")).toContainText("CEDEARs");
  await expect(page.locator("#iniLive")).toContainText("El mercado en vivo");
  await expect(page.locator("#mkTV")).toHaveCount(1); // S&P, Nasdaq y Dow en vivo (TradingView)
  await expect(page.locator("#mk-bolsa")).toContainText("Dólar MEP");
  await page.click('.portada .port-f [data-ir="graf"]');
  await expect(page.locator("#p-graf")).toBeVisible();
  expect(errores).toEqual([]);
});

test("con sesión y cartera: saldo, activos del día, accesos rápidos", async ({ page }) => {
  await abrir(page); await sesion(page);
  await page.evaluate(() => { window.__setMia([{ id: "a", data: { t: "NVDA", f: "2025-06-02", px: 120, q: 3 } }, { id: "b", data: { t: "MELI", f: "2025-06-02", px: 1900, q: 1 } }]); window.__show("inicio"); });
  await expect(page.locator(".ini-saldo")).toContainText("US$");
  await expect(page.locator(".portada")).toHaveCount(0);
  await expect(page.locator(".lst").first()).toContainText("NVDA");
  await page.click('[data-acc="importar"]');
  await expect(page.locator("#impSec")).toBeVisible();
});

test("lista de seguimiento: agregar y quitar", async ({ page }) => {
  await abrir(page);
  await page.fill("#segIn", "aapl"); await page.click("#segAdd button");
  await expect(page.locator('[data-unfav="AAPL"]')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("graf.favs")))).toContain("AAPL");
  await page.click('[data-unfav="AAPL"]');
  await expect(page.locator('[data-unfav="AAPL"]')).toHaveCount(0);
});

test("buscador global: ticker y funciones", async ({ page }) => {
  await abrir(page);
  await page.click("#buscaBtn");
  await page.fill("#buscaIn", "meli");
  await expect(page.locator("#buscaR")).toContainText("MELI");
  await page.keyboard.press("Enter");
  await expect(page.locator("#p-graf")).toBeVisible();
  // sin cuenta, "importar" lleva a entrar; con sesión, directo al importador
  await page.click("#buscaBtn"); await page.fill("#buscaIn", "importar"); await page.keyboard.press("Enter");
  await expect(page.locator("#p-mia")).toBeVisible();
  await sesion(page);
  await page.click("#buscaBtn"); await page.fill("#buscaIn", "importar"); await page.keyboard.press("Enter");
  await expect(page.locator("#impSec")).toBeVisible();
});

test("la barra de abajo navega en el celular", async ({ page }, info) => {
  test.skip(info.project.name !== "celular", "solo en el celular");
  await abrir(page);
  for (const k of ["mia", "graf", "arg", "news", "inicio"]) { await solapa(page, k); await expect(page.locator("#p-" + k)).toBeVisible(); await expect(page.locator(`.bnav [data-bnav="${k}"]`)).toHaveAttribute("aria-current", "page"); }
});

test.describe("animación de apertura", () => {
  test.use({ reducedMotion: "no-preference" });
  test("aparece una vez por sesión y se va sola", async ({ page }) => {
    await page.route("**/*", (r) => (/^http:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
    await page.goto("/index.html");
    await expect(page.locator("#splash")).toBeVisible();
    await expect(page.locator("#splash")).toHaveCount(0, { timeout: 4000 });
    await page.reload();
    await expect(page.locator("#splash")).toHaveCount(0); // dentro de los 10 minutos no se repite
    // pasados 10 minutos vuelve a aparecer, y al tocarla vibra y entra enseguida
    await page.evaluate(() => { localStorage.setItem("cc.splashT", String(Date.now() - 11 * 60e3)); window.__vibs = []; });
    await page.addInitScript(() => { navigator.vibrate = (p) => { (window.__vibs = window.__vibs || []).push(p); return true; }; });
    await page.reload();
    await expect(page.locator("#splash")).toBeVisible();
    await page.locator("#splash").click();
    await expect(page.locator("#splash")).toHaveCount(0, { timeout: 2000 });
    expect(await page.evaluate(() => window.__vibs.length)).toBeGreaterThan(0);
  });
});

test("solapa Argentina: dólares, panel líder, bonos y gráficos", async ({ page }) => {
  const errores = await abrir(page);
  await solapa(page, "arg");
  await expect(page.locator("#ag-dolares")).toContainText("Oficial");
  await expect(page.locator(".ag-hm-t").first()).toBeVisible();
  await expect(page.locator("#agGRp svg")).toBeVisible();
  await page.click('[data-bt="Bonares"]');
  await expect(page.locator("#ag-bonos")).toContainText("AL30D");
  await page.locator(".ag-hm-t").first().click();
  await expect(page.locator("#agDet svg")).toBeVisible();
  expect(errores).toEqual([]);
});

test("recorrido guiado: aparece la primera vez que entrás con tu cuenta", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { window.__auth = { uid: "nuevo", put: async () => {}, del: async () => {}, putDiv: async () => {}, delDiv: async () => {}, saveSub: async () => {} }; window.__setMia([]); window.__show("inicio"); });
  const t = page.locator("dialog.tour");
  await expect(t).toBeVisible();
  await t.locator('[data-t="sig"]').click(); await t.locator('[data-t="sig"]').click();
  await t.locator('[data-t="fin"]').first().click();
  await expect(page.locator("dialog.tour")).toHaveCount(0);
  await page.evaluate(() => window.__show("inicio"));
  await page.waitForTimeout(900);
  await expect(page.locator("dialog.tour")).toHaveCount(0); // no vuelve a aparecer
});

test("Argentina se actualiza en vivo (dólares, acciones, bonos y riesgo país)", async ({ page }) => {
  const errores = await abrir(page);
  const json = (o) => (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  await page.route("https://dolarapi.com/**", json([{ casa: "blue", compra: 1700, venta: 1725, fechaActualizacion: "2026-11-30T18:00:00.000Z" }]));
  await page.route("https://data912.com/live/arg_stocks", json([{ symbol: "GGAL", c: 9999, pct_change: 7.5, v: 1000 }]));
  await page.route("https://data912.com/live/arg_bonds", json([{ symbol: "AL30D", c: 55.5, pct_change: 1.2, v: 10 }]));
  await page.route("https://api.argentinadatos.com/**", json({ valor: 900, fecha: "2026-11-30" }));
  await solapa(page, "arg");
  await expect(page.locator(".ag-vivo")).toContainText("en vivo");
  await expect(page.locator("#ag-dolares")).toContainText("1.725");
  await expect(page.locator(".mk", { hasText: "Riesgo país" })).toContainText("900");
  await expect(page.locator('.ag-hm-t[data-acc="GGAL"]')).toContainText("+7,5%");
  await page.click('[data-bt="Bonares"]');
  await expect(page.locator("#ag-bonos")).toContainText("55,50");
  expect(errores).toEqual([]);
});
