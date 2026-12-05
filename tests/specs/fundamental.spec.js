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
    await expect(page.locator("#gFund")).toContainText("Convicción");
    await expect(page.locator("#gFund .fs-c")).toHaveCount(6);
    await expect(page.locator("#gFund .fs-nota")).toHaveText(/^[A-E]$/);
    // lo primero: el puntaje general con el resumen de por qué tiene esa nota; después "Qué hacer"
    await expect(page.locator("#gFund > section.card").nth(1)).toHaveClass(/\bfs\b/);
    await expect(page.locator("#gFund .fs .fs-res")).toContainText(/La sostienen|Ningún pilar se destaca/);
    if (t === "NVDA") {
      const vr = page.locator("#gFund .vrc"); // el valor intrínseco va más abajo, en su propia tarjeta con el medidor
      await expect(vr).toContainText("Valor intrínseco"); await expect(vr.locator("svg.vrc-g")).toBeVisible(); await expect(vr.locator(".vrc-m tbody tr")).toHaveCount(3);
      expect(await page.evaluate(() => { const c = [...document.querySelectorAll("#gFund > section.card")]; return c.indexOf(document.querySelector("#gFund .vrc")) > c.indexOf(document.querySelector("#gFund .dc")); })).toBe(true);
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

test("buscar por nombre: \"Globant\" abre la ficha de GLOB (base ampliada) y el buscador general la encuentra", async ({ page }) => {
  const errores = await abrir(page, { ls: { "graf.t": "SPY" } });
  const J = (b) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
  const GLOB = { t: "GLOB", etf: false, actualizado: "2026-12-05", nombre: "Globant S.A.", sector: "Technology", industria: "Information Technology Services", pais: "Luxembourg",
    moneda: "USD", descripcion_en: "Globant provides technology services.", descripcion_es: "Globant brinda servicios de tecnología.", precio: 60, capitalizacion: 2.7e9, per: 20, per_fwd: 10, margen_operativo: 0.1, margen_neto: 0.07, roe: 0.08, crec_ventas: 0.02, ventas: 2.4e9, ganancia_neta: 1.6e8, fcf: 2e8, caja: 1.5e8, deuda: 7e8 };
  await page.route("https://raw.githubusercontent.com/**/datos/universo.json", (r) => r.fulfill(J({ actualizado: "2026-12-05", t: ["GLOB", "MELI"], p: [], sp500: [], nombres: { GLOB: "Globant S.A.", MELI: "MercadoLibre, Inc." } })));
  await page.route("https://raw.githubusercontent.com/**/datos/sectores.json", (r) => r.fulfill(J(SECT)));
  await page.route("https://raw.githubusercontent.com/**/datos/fund/GLOB.json", (r) => r.fulfill(J(GLOB)));
  await page.route("https://raw.githubusercontent.com/**/datos/velas/GLOB.json", (r) => r.fulfill(J({ t: ["2026-12-03", "2026-12-04"], o: [60, 61], h: [62, 62], l: [59, 60], c: [61, 60], v: [1, 1] })));
  await solapa(page, "graf");
  // al tocar Gráficos se abre primero Fundamental
  await expect(page.locator('#gSub [data-gs="fund"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#gFund")).toBeVisible();
  await page.fill("#gTick", "Globant");
  await page.click("#gGo");
  await expect(page.locator("#gFund")).toContainText("Globant S.A.", { timeout: 15_000 });
  // qué hace la empresa: en castellano, nunca en inglés
  await expect(page.locator("#gFund .fd")).toHaveText("Globant brinda servicios de tecnología.");
  await expect(page.locator("#gFund")).not.toContainText("provides technology services");
  expect(await page.evaluate(() => localStorage.getItem("graf.t"))).toBe("GLOB");
  // el buscador general (lupa) también encuentra "mercado libre" por el nombre
  await page.evaluate(() => document.getElementById("buscaBtn").click());
  await page.fill("#buscaIn", "mercadolibre");
  await expect(page.locator("#buscaR")).toContainText("MELI");
  expect(errores).toEqual([]);
});
