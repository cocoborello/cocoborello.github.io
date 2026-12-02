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

// Siempre en línea con el mercado: qué rueda usa la app según el día y la hora de Nueva York
for (const [cuando, esperado, nombre] of [
  ["2026-12-01T16:00:00Z", { fecha: "2026-12-01", abierto: true }, "martes 11 h de Nueva York: rueda abierta"],
  ["2026-12-01T22:30:00Z", { fecha: "2026-12-01", abierto: false }, "martes 17:30: cerrada, con el cierre del día"],
  ["2026-12-05T15:00:00Z", { fecha: "2026-12-04", abierto: false }, "sábado: el cierre del viernes"],
  ["2026-11-26T17:00:00Z", { fecha: "2026-11-25", abierto: false }, "Acción de Gracias (feriado): el cierre del día anterior"],
  ["2026-12-02T13:00:00Z", { fecha: "2026-12-01", abierto: false }, "antes de la apertura: el cierre de ayer"],
]) {
  test(`horario de Wall Street — ${nombre}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(cuando));
    await abrir(page);
    await page.waitForFunction(() => window.__ruedaNY && window.__feriadosNY);
    expect(await page.evaluate(() => window.__ruedaNY())).toEqual(esperado);
  });
}

test("el saldo de hoy usa el dólar MEP de hoy (en vivo), no el del cierre anterior", async ({ page }) => {
  await abrir(page);
  await page.waitForFunction(() => window.PREF && window.__datos);
  const r = await page.evaluate(() => {
    window.PREF.setMon3("mep");
    const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    window.__dolaresVivo = [{ casa: "bolsa", venta: 1000 }, { casa: "contadoconliqui", venta: 1100 }];
    return window.__datos().kd ? window.__datos().kd(hoy) : null;
  });
  expect(r).toBeCloseTo(1.1, 5);
});
