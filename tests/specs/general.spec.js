// Recorrida general: todas las solapas sin errores, accesibilidad (WCAG 2.1 AA) y funcionamiento sin conexión.
const { test, expect } = require("@playwright/test");
// la herramienta de accesibilidad (axe) se inyecta en la página: acá se omite la política de seguridad (la prueba seguridad.spec.js sí la aplica)
test.use({ bypassCSP: true });
const fs = require("fs");
const { abrir, solapa } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

for (const tema of ["dark", "light"]) {
  test(`todas las solapas sin errores ni problemas de accesibilidad (${tema})`, async ({ page }) => {
    const errores = await abrir(page, { ls: { "cc.tema": tema } });
    for (const t of ["inicio", "coco", "mia", "graf", "arg", "news"]) {
      await solapa(page, t); await page.waitForTimeout(t === "graf" ? 2500 : 700);
      await page.addScriptTag({ content: AXE });
      const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
      const v = r.violations.map((x) => `${t}: ${x.id} (${x.nodes.length}) ${x.nodes[0] && x.nodes[0].target}`);
      expect(v, v.join("\n")).toEqual([]);
    }
    expect(errores).toEqual([]);
  });
}

test.describe("sin conexión", () => {
  test.use({ serviceWorkers: "allow" }); // esta prueba necesita el service worker
  test("sin conexión muestra los últimos datos guardados", async ({ page, context }, info) => {
    test.skip(info.project.name !== "compu", "una vez alcanza");
    await abrir(page);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15_000 }).catch(() => {});
    await page.reload(); await page.waitForTimeout(2000);
    await solapa(page, "news"); await page.waitForTimeout(800);
    const antes = await page.locator("#p-news a").count();
    await context.setOffline(true);
    await page.reload(); await page.waitForTimeout(2500);
    await expect(page.locator("#offBar")).toContainText("Sin conexión");
    await solapa(page, "news");
    expect(await page.locator("#p-news a").count()).toBe(antes);
    await context.setOffline(false);
  });
});

for (const tema of ["dark", "light"]) {
  test(`Análisis de la Cartera Nasper: recuadros, gráficos y accesibilidad (${tema})`, async ({ page }) => {
    const errores = await abrir(page, { ls: { "cc.tema": tema } });
    await solapa(page, "coco");
    await page.click('#dCoco [data-st="ana"]');
    const an = page.locator('#dCoco [data-k="anaPro"]');
    await expect(an.locator(".an-hero")).toBeVisible();
    await expect(an.locator(".an-top .an-t")).toHaveCount(4);
    expect(await an.locator(".an-grid .an-t").count()).toBeGreaterThanOrEqual(24);
    await expect(an.locator('[data-an="ev"] svg polyline').first()).toBeAttached();
    // cambiar de base de cálculo vuelve a dibujar sin errores
    const sim = an.locator('[data-ab="sim"]');
    if (await sim.isEnabled()) { await sim.click(); await expect(sim).toHaveAttribute("aria-pressed", "true"); }
    await page.addScriptTag({ content: AXE });
    const r = await page.evaluate(() => window.axe.run(document.querySelector('#dCoco [data-sp="ana"]'), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
    const v = r.violations.map((x) => `${x.id} (${x.nodes.length}) ${x.nodes[0] && x.nodes[0].target}`);
    expect(v, v.join("\n")).toEqual([]);
    // tocar un recuadro abre su ficha con explicación, escala y gráfico
    await an.locator(".an-grid button.an-t", { hasText: "Ulcer index" }).click();
    const d = page.locator("#anDlg");
    await expect(d).toBeVisible();
    await expect(d.locator("h2")).toHaveText("Ulcer index");
    await expect(d).toContainText("Qué mide");
    await expect(d.locator(".an-esc li")).toHaveCount(3);
    await expect(d.locator("[data-an-d] svg polyline").first()).toBeAttached();
    const r2 = await page.evaluate(() => window.axe.run(document.querySelector("#anDlg"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
    expect(r2.violations.map((x) => x.id)).toEqual([]);
    await d.locator("[data-cerrar-dlg]").click();
    await expect(d).toBeHidden();
    expect(errores).toEqual([]);
  });
}

test("fichas: Hoy/mes/año de Resumen y brecha de Inicio se abren con más información", async ({ page }) => {
  const errores = await abrir(page);
  await page.locator("#mkBrecha").click();
  await expect(page.locator("#fichaDlg h2")).toHaveText("Brecha cambiaria");
  await page.keyboard.press("Escape");
  await solapa(page, "coco");
  const t = page.locator("#dCoco [data-per]");
  await expect(t).toHaveCount(3);
  await t.nth(2).click();
  const d = page.locator("#fichaDlg");
  await expect(d).toBeVisible();
  await expect(d).toContainText("Qué la movió");
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document.querySelector("#fichaDlg"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((x) => `${x.id} ${x.nodes[0] && x.nodes[0].target}`)).toEqual([]);
  await d.locator("[data-cerrar-dlg]").click();
  // los períodos del gráfico Evolución siguen andando
  const b1 = page.locator('#dCoco button[data-p="0"]');
  await b1.click();
  await expect(b1).toHaveAttribute("aria-pressed", "true");
  expect(errores).toEqual([]);
});

test("idioma: la bandera pasa la app a inglés (textos, números) y vuelve a español", async ({ page }) => {
  const errores = await abrir(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("#t-mia")).toHaveText("Mi cartera");
  await page.locator("#langBtn").click();
  await page.waitForFunction(() => document.documentElement.lang === "en" && window.__mia);
  await expect(page.locator("#t-mia")).toHaveText("My portfolio");
  await expect(page.locator("#t-coco")).toContainText("Nasper");
  expect(await page.evaluate(() => window.nfAR(1234.5, 2, 2))).toBe("1,234.50");
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.locator("#prefBtn").click();
  await page.locator('[data-lang="es"]').click();
  await page.waitForFunction(() => document.documentElement.lang === "es" && window.__mia);
  await expect(page.locator("#t-mia")).toHaveText("Mi cartera");
  expect(errores).toEqual([]);
});

test("Cartera Nasper: Análisis muestra cada empresa con su gráfico, la línea de compra y el fundamental", async ({ page }) => {
  const errores = await abrir(page);
  await solapa(page, "coco");
  await page.evaluate(() => window.__sub("dCoco", "ana"));
  const emp = page.locator('#dCoco [data-k="empresas"]');
  await expect(emp.locator("[data-emp]").first()).toHaveAttribute("aria-pressed", "true");
  await expect(emp.locator(".emp-cab")).toContainText("Compró a");
  await expect(emp.locator(".emp-g canvas").first()).toBeVisible();
  await expect(emp.locator('[data-k="fund"] .fh')).toBeVisible({ timeout: 10000 });
  await emp.locator("[data-emp]").nth(1).click();
  await expect(emp.locator("[data-emp]").nth(1)).toHaveAttribute("aria-pressed", "true");
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document.querySelector('#dCoco [data-k="empresas"] .emp'), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((v) => v.id)).toEqual([]);
  expect(errores).toEqual([]);
});

test("Argentina: los recuadros y la tabla de dólares abren su ficha con gráfico", async ({ page }) => {
  const errores = await abrir(page);
  await solapa(page, "arg");
  const d = page.locator("#fichaDlg");
  await page.locator('.mk[data-agf="riesgo"]').click();
  await expect(d.locator("h2")).toHaveText("Riesgo país");
  await expect(d).toContainText("Cuánto cambió");
  await expect(d.locator(".ag-fg svg").first()).toBeVisible();
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document.querySelector("#fichaDlg"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((x) => `${x.id} ${x.nodes[0] && x.nodes[0].target}`)).toEqual([]);
  await d.locator("[data-cerrar-dlg]").click();
  // tocar cualquier parte de la fila de un dólar abre su ficha
  await page.locator("#ag-dolares tr.rf-clk td.n").first().click();
  await expect(d.locator("h2")).toContainText("Dólar");
  await expect(d).toContainText("Brecha con el oficial");
  await d.locator("[data-ir-sec]").click();
  await expect(d).not.toBeVisible();
  expect(errores).toEqual([]);
});

test("donaciones: alias en pesos y en dólares para copiar, links opcionales; nada si no hay datos", async ({ page, context }) => {
  // sin datos: no se ve nada
  let errores = await abrir(page, { rutas: (p) => p.route("**/data/donar.json*", (r) => r.fulfill({ contentType: "application/json", body: "{}" })) });
  await expect(page.locator("#donarIni .don-card")).toHaveCount(0);
  await expect(page.locator(".don-foot [data-donar]")).toBeHidden();
  // con alias y links: los que no son de Mercado Pago / Ko-fi / PayPal se ignoran
  const cfg = { alias: "prueba.alias.mp", aliasUsd: "prueba.alias.usd", mp: "https://link.mercadopago.com.ar/prueba", intl: "https://otro-sitio.com/x" };
  errores = await abrir(page, { rutas: (p) => p.route("**/data/donar.json*", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(cfg) })) });
  await page.locator("#donarIni [data-donar]").click();
  const d = page.locator("#fichaDlg");
  await expect(d.locator("h2")).toHaveText("Apoyá Nasper Capital");
  await expect(d.locator(".don-alias b")).toHaveText(["prueba.alias.mp", "prueba.alias.usd"]);
  await expect(d.locator("a.don-op")).toHaveCount(1);
  await expect(d.locator("a.don-op")).toHaveAttribute("href", cfg.mp);
  await expect(d.locator("a.don-op")).toHaveAttribute("rel", /noopener/);
  await d.locator("[data-copiar-alias]").nth(1).click();
  await expect(d.locator("[data-don-msg]")).toContainText("prueba.alias.usd");
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document.querySelector("#fichaDlg"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((x) => `${x.id} ${x.nodes[0] && x.nodes[0].target}`)).toEqual([]);
  expect(errores).toEqual([]);
});
