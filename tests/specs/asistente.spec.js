// Asistente (sin IA): opinión de compra o venta, oportunidades, chequeo de la cartera, mercado y dólar en vivo, glosario.
const fs = require("fs");
const { test, expect } = require("@playwright/test");
// la herramienta de accesibilidad (axe) se inyecta en la página: acá se omite la política de seguridad (la prueba seguridad.spec.js sí la aplica)
test.use({ bypassCSP: true });
const { abrir, sesion } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function preguntar(page, q) {
  const n = await page.locator("#asLog .as-m.ia").count();
  await page.fill("#asIn", q); await page.press("#asIn", "Enter");
  const r = page.locator("#asLog .as-m.ia").nth(n);
  await expect(r.locator(".as-dots")).toHaveCount(0, { timeout: 20_000 });
  return r;
}

test("el asistente opina, busca oportunidades, chequea la cartera y explica conceptos", async ({ page }, info) => {
  test.setTimeout(90_000);
  const errores = await abrir(page); await sesion(page);
  await page.route("https://dolarapi.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify([{ casa: "oficial", venta: 1450 }, { casa: "bolsa", venta: 1660 }, { casa: "contadoconliqui", venta: 1747 }, { casa: "blue", venta: 1500 }]) }));
  await page.evaluate(() => { window.__setMia([{ id: "a", data: { t: "NVDA", f: "2025-06-02", px: 120, q: 3 } }, { id: "b", data: { t: "MELI", f: "2025-06-02", px: 1900, q: 1 } }, { id: "c", data: { t: "KO", f: "2025-06-02", px: 60, q: 10 } }]); });
  await page.click("#asFab");
  await expect(page.locator("#asPanel")).toBeVisible();

  let r = await preguntar(page, "¿Compro NVDA?");
  await expect(r.locator(".as-dec")).toBeVisible();
  await expect(r).toContainText("Valor intrínseco");
  if (process.env.FOTO) await r.screenshot({ path: `/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/asis-nvda-${info.project.name}.png` });
  r = await preguntar(page, "¿y la vendo?");
  await expect(r).toContainText("Sobre vender");
  r = await preguntar(page, "¿Qué compro?");
  await expect(r).toContainText("Empresas para mirar hoy");
  if (process.env.FOTO) await r.screenshot({ path: `/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/asis-oport-${info.project.name}.png` });
  r = await preguntar(page, "chequeá mi cartera");
  await expect(r).toContainText("Chequeo de tu cartera");
  await expect(r).toContainText("Nota promedio");
  r = await preguntar(page, "¿a cuánto está el dólar?");
  await expect(r).toContainText("1.660");
  await expect(r).toContainText("Brecha");
  r = await preguntar(page, "¿qué es el ROIC?");
  await expect(r).toContainText("capital invertido");
  r = await preguntar(page, "¿cuánto vale AMD?");
  await expect(r.locator(".as-dec")).toBeVisible();
  // frases que antes caían en el lugar equivocado
  r = await preguntar(page, "¿Cómo voy?");
  await expect(r).toContainText("Resumen de tu cartera");
  r = await preguntar(page, "¿Dónde invierto?");
  await expect(r).toContainText("Empresas para mirar hoy");
  r = await preguntar(page, "¿Qué está pasando con el dólar?");
  await expect(r).toContainText("El dólar ahora");
  r = await preguntar(page, "mi diversificación");
  await expect(r).not.toContainText("RSI");
  r = await preguntar(page, "NVDA");
  r = await preguntar(page, "¿Qué compré y vendí?");
  await expect(r).toContainText("Tus últimas operaciones");
  r = await preguntar(page, "¿Qué pasa mañana?");
  await expect(r).not.toContainText("Mastercard");

  if (process.env.FOTO) await page.locator("#asPanel").screenshot({ path: `/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/asis-${info.project.name}.png` });
  await page.addScriptTag({ content: AXE });
  const ax = await page.evaluate(() => window.axe.run("#asPanel", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(ax.violations.map((v) => v.id + ": " + v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
  expect(errores).toEqual([]);
});
