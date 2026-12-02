// Fundamentales: decisión (comprar / esperar / evitar), valor razonable, puntaje por pilares y comparación con el sector.
const { test, expect } = require("@playwright/test");
// la herramienta de accesibilidad (axe) se inyecta en la página: acá se omite la política de seguridad (la prueba seguridad.spec.js sí la aplica)
test.use({ bypassCSP: true });
const fs = require("fs");
const { abrir, solapa } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const SECT = { actualizado: "2026-12-01", s: { Technology: { per_fwd: [12, 18, 25, 35, 50, 400], roic: [0.02, 0.08, 0.14, 0.25, 0.4, 400], margen_operativo: [0, 0.08, 0.18, 0.3, 0.42, 400], crec_ventas: [-0.05, 0.02, 0.08, 0.18, 0.35, 400] } } };

for (const t of ["NVDA", "JPM"]) {
  test(`ficha fundamental de ${t}: decisión, valor razonable y pilares`, async ({ page }, info) => {
    const errores = await abrir(page, { ls: { "graf.t": t } });
    await page.route("https://raw.githubusercontent.com/**/datos/sectores.json", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(SECT) }));
    await solapa(page, "graf");
    await page.click('#gSub [data-gs="fund"]');
    const dc = page.locator("#gFund .dc");
    await expect(dc).toBeVisible({ timeout: 15_000 });
    await expect(dc.locator(".lr-t")).toHaveText(/Comprar|Esperar|Evitar|Seguir|Interesante|Sin datos/);
    await expect(dc).toContainText("Convicción");
    await expect(page.locator("#gFund .fs-c")).toHaveCount(6);
    await expect(page.locator("#gFund .fs-nota")).toHaveText(/^[A-E]$/);
    if (t === "NVDA") {
      await expect(dc).toContainText("Valor intrínseco"); await expect(dc.locator(".vi .vi-r")).toHaveCount(2);
      await expect(page.locator("#gFund")).toContainText("% del sector");
    }
    // tocar un pilar abre su detalle
    await page.locator("#gFund .fs-c").nth(2).click();
    await expect(page.locator("#gFund #fc-cre")).toHaveAttribute("open", "");
    if (process.env.FOTO) await page.locator("#gFund").screenshot({ path: `/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/fund-${t}-${info.project.name}.png` });
    await page.addScriptTag({ content: AXE });
    const r = await page.evaluate(() => window.axe.run("#gFund", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
    expect(r.violations.map((v) => v.id + ": " + v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
    expect(errores).toEqual([]);
  });
}
