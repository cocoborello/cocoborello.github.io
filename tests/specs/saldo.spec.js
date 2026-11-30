// Moneda: dólar MEP (como el broker), dólar CCL y pesos.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar } = require("./ayuda");

test("los tres modos de moneda convierten bien", async ({ page }) => {
  await abrir(page);
  await page.waitForFunction(() => window.PREF.mep > 0 && window.PREF.ccl > 0, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const P = window.PREF, out = { mep: P.mep, ccl: P.ccl };
    const num = (s) => +s.replace(/[^\d,\-−]/g, "").replace("−", "-").replace(",", ".");
    P.setMon3("ccl"); out.ccl100 = num(window.money(100));
    P.setMon3("mep"); out.mep100 = num(window.money(100));
    P.setMon3("ars"); out.ars100 = num(window.money(100, 2).replace(/\./g, ""));
    P.setMon3("mep");
    return out;
  });
  expect(r.ccl100).toBeCloseTo(100, 2);
  expect(r.mep100).toBeCloseTo((100 * r.ccl) / r.mep, 0);
  expect(Math.abs(r.ars100 - 100 * r.ccl)).toBeLessThan(1);
});

test("ocultar saldos tapa los montos", async ({ page }) => {
  await abrir(page);
  const t = await page.evaluate(() => { window.PREF.set("ocultar", true); const a = window.money(1234); window.PREF.set("ocultar", false); return a; });
  expect(t).toContain("••••");
});

test("Mi cartera muestra saldo y capital aportado después de importar", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="res"]').catch(() => {});
  const txt = (await page.textContent("#dMia")).replace(/\s+/g, " ");
  expect(txt).toMatch(/Capital aportado/i);
  expect(txt).toMatch(/US\$ [\d.]+,\d{2}/);
  expect(errores).toEqual([]);
});
