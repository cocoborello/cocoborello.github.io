// Argentina → Acciones: resumen del mercado, índice en pesos y en dólares, sectores, ADR vs. BYMA, ranking en dólares y tabla completa.
const fs = require("fs");
const { test, expect } = require("@playwright/test");
// la herramienta de accesibilidad (axe) se inyecta en la página: acá se omite la política de seguridad (la prueba seguridad.spec.js sí la aplica)
test.use({ bypassCSP: true });
const { abrir, solapa } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

test("la sección de acciones muestra el mercado completo", async ({ page }) => {
  const errores = await abrir(page, { ls: { "ag.sub": "acc", "ag.panel": "tabla" } });
  await solapa(page, "arg");
  await page.evaluate(() => { window.__vivo = { ts: new Date().toISOString(), fecha: "2026-12-01", abierto: true, p: { GGAL: 33, YPF: 38, BMA: 70, PAM: 62, TGS: 30 }, a: { GGAL: 34, YPF: 37 } }; });
  await page.click('[data-ags="res"]'); await page.click('[data-ags="acc"]');
  await expect(page.locator("#ag-accres")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#ag-accres")).toContainText("en dólares (CCL)");
  await expect(page.locator("#agAccG svg")).toBeVisible();
  await expect(page.locator("#ag-accsec .ag-secl li").first()).toBeVisible();
  await expect(page.locator("#ag-adr")).toContainText("Dólar implícito");
  await expect(page.locator("#ag-accrk")).toContainText(/Las que más ganaron|Las que menos perdieron/);
  await expect(page.locator("#ag-panel th")).toContainText(["Año en US$"]);
  // MIRG tuvo un desdoblamiento 10 a 1: el rendimiento del año no puede dar −90 %
  const celda = page.locator("#ag-panel tr", { hasText: "MIRG" }).locator("td").nth(4);
  await expect.poll(async () => parseFloat((await celda.textContent()).replace("−", "-").replace(".", "").replace(",", ".")), { timeout: 15_000 }).toBeGreaterThan(-80);
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run('[data-agp="acc"]', { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((v) => v.id + ": " + v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
  expect(errores).toEqual([]);
});
