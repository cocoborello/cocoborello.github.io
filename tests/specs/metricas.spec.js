// "Tu forma de operar": win rate + payoff y frecuencia, con un historial inventado de resultado conocido.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar } = require("./ayuda");

test("win rate, payoff, esperanza y rotación dan lo que tienen que dar", async ({ page }) => {
  await abrir(page);
  const m = await page.evaluate(async () => {
    const Mt = await import("./metricas.js");
    // 3 ventas ganadoras de +100 cada una y 1 perdedora de −50; vendido en total 2.000 en 12 meses; cartera vale 4.000
    const L = [
      { t: "A", f: "2025-12-01", q: 1, px: 400, fv: "2026-03-01", pv: 500 },
      { t: "B", f: "2025-12-01", q: 1, px: 400, fv: "2026-04-01", pv: 500 },
      { t: "C", f: "2025-12-01", q: 1, px: 400, fv: "2026-05-01", pv: 500 },
      { t: "D", f: "2025-12-01", q: 1, px: 550, fv: "2026-06-01", pv: 500 },
      { t: "E", f: "2026-01-01", q: 10, px: 300 },
    ];
    return Mt.comportamiento(L, 4000, "2026-12-01");
  });
  expect(m.n).toBe(4);
  expect(m.wr).toBeCloseTo(0.75, 6);
  expect(m.payoff).toBeCloseTo(2, 6); // gana 100 de promedio, pierde 50
  expect(m.esperanza).toBeCloseTo((300 - 50) / 4, 6);
  expect(m.rot).toBeCloseTo(2000 / 4000, 2); // 2.000 vendidos en un año ÷ 4.000
  expect(m.ops).toBe(9); // 5 compras (A-E) + 4 ventas
});

test("la tarjeta aparece en Mi cartera después de importar", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await importar(page, "brokers/balanz-movimientos.csv");
  await page.click('#dMia [data-st="ana"]').catch(() => {});
  await expect(page.locator("#cmpCard")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#cmpCard")).toContainText("Win rate");
  await expect(page.locator("#cmpCard")).toContainText("Frecuencia de trades");
  expect(errores).toEqual([]);
});
