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
