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
  // tiempo de tenencia: ganadoras 90, 121 y 151 días (mismo peso); la perdedora, 182
  expect(m.dG).toBeCloseTo((90 + 121 + 151) / 3, 4);
  expect(m.dP).toBeCloseTo(182, 4);
  // concentración del resultado: A, B y C ganan 100 cada una → el mayor aporta un tercio
  expect(m.top.peso).toBeCloseTo(1 / 3, 6);
  // costo de operar: (comprado 4.750 + vendido 2.000) × 0,6 % en 12 meses
  expect(m.costoAnual).toBeCloseTo(6750 * 0.006, 1);
});

test("compras en máximos: cuenta las que se hicieron a menos de un 3 % del máximo del año", async ({ page }) => {
  await abrir(page);
  const m = await page.evaluate(async () => {
    const Mt = await import("./metricas.js");
    // sube de 100 a 200 en 270 días y después baja a 120: comprar en el pico es "en máximos"; comprar 230 días después, no
    const S = { X: [] }; let d = new Date("2025-01-01");
    for (let i = 0; i < 540; i++) { const v = i <= 270 ? 100 + (100 * i) / 270 : 200 - (80 * (i - 270)) / 269; S.X.push([d.toISOString().slice(0, 10), v]); d = new Date(d.getTime() + 864e5); }
    const L = [270, 500].map((i) => ({ t: "X", f: S.X[i][0], q: 1, px: S.X[i][1] }));
    return Mt.comportamiento(L, 1000, "2026-06-24", S);
  });
  expect(m.medidas).toBe(2);
  expect(m.enMax).toBe(1);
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
