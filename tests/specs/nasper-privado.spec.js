// Cartera Nasper: los montos en dólares (cuenta, invertido por compra y ganancia) los ve solo quien la gestiona
// (cuenta admins/{uid}). Vienen de Firestore (nasperPriv/montos), nunca del data/cartera.json público.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

test("sin cuenta de administrador no aparece ningún monto de la Cartera Nasper", async ({ page }) => {
  const errores = await abrir(page); await sesion(page); await solapa(page, "coco");
  await page.click('#dCoco [data-st="pos"]').catch(() => {});
  await expect(page.locator("#nasperPriv")).toHaveCount(0);
  await expect(page.locator("#dCoco .npriv")).toHaveCount(0);
  expect(errores).toEqual([]);
});

test("el que gestiona la cartera ve su cuenta, lo invertido y la ganancia de cada posición, y los puede cargar", async ({ page }) => {
  const errores = await abrir(page); await sesion(page); await solapa(page, "coco");
  const E = await page.evaluate(() => fetch("data/cartera.json").then((r) => r.json()).then((c) => c.entradas.filter((e) => e.pv == null)));
  test.skip(!E.length, "la cartera no tiene posiciones abiertas");
  const k = `${E[0].t}|${E[0].f}`;
  await page.evaluate((k) => { window.__guardado = null; window.__nasperPrivPut = (o) => { window.__guardado = o; return Promise.resolve(); };
    window.__nasperPriv = { m: { [k]: 1000 }, ef: 250 }; window.__setNasperPriv(); }, k);
  await page.click('#dCoco [data-st="pos"]').catch(() => {});
  const box = page.locator("#nasperPriv");
  await expect(box).toContainText("Solo vos lo ves");
  await expect(box).toContainText("Efectivo");
  await expect(page.locator("#dCoco .npriv").first()).toContainText(/Invertiste|Cargá/);
  await expect(page.locator("#dCoco .npriv", { hasText: /Invertiste / })).toHaveCount(1);
  // cargar montos: "1.500,50" en pesos argentinos de escribir, y el efectivo con punto decimal
  await box.locator("summary").click();
  await box.locator(`[data-np="${k}"]`).fill("1.500,50");
  await box.locator('input[name="ef"]').fill("300.5");
  await box.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.__guardado)).toMatchObject({ m: { [k]: 1500.5 }, ef: 300.5 });
  await expect(page.locator("#nasperPriv")).toContainText("Guardado");
  // al salir de la cuenta, desaparece
  await page.evaluate(() => { window.__nasperPriv = null; window.__setNasperPriv(); });
  await expect(page.locator("#nasperPriv")).toHaveCount(0);
  expect(errores).toEqual([]);
});
