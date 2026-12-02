// Ficha profesional de un bono: datos, variaciones, gráficos con historial, sensibilidad, desarrollo, simulador y emisión.
const { test, expect } = require("@playwright/test");
const { abrir, solapa } = require("./ayuda");

test("al tocar un bono se abre la ficha completa con sus 5 solapas", async ({ page }) => {
  const ok = (json) => (r) => r.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
  // historial simulado de AL30D: desde 2023, precio subiendo de 30 a 50
  const h = []; for (let d = new Date("2023-01-02"), i = 0; d <= new Date("2026-12-01"); d.setDate(d.getDate() + 1)) if (d.getDay() % 6) { h.push({ date: d.toISOString().slice(0, 10), c: +(30 + i * 0.02).toFixed(2) }); i++; }
  const errores = await abrir(page, { ls: { "ag.sub": "usd" }, rutas: async (p) => { await p.route(/data912\.com\/historical\/bonds\/AL30D/, ok(h)); } });
  await solapa(page, "arg");
  await page.locator('[data-bono="AL30D"]').first().click();
  const dlg = page.locator("#agDet");
  await expect(dlg).toBeVisible();
  for (const t of ["Valor técnico", "Paridad", "Duration Macaulay", "Convexidad", "Interés corrido", "Semana TIR", "Año precio"]) await expect(dlg.locator(".bf-datos")).toContainText(t);
  await expect(dlg.locator("[data-bft]")).toHaveCount(5);
  // gráficos con el historial y variaciones por período
  await expect(dlg.locator("#bfGT svg, #bfGT canvas").first()).toBeVisible({ timeout: 15_000 });
  await expect(dlg.locator("#bfPano")).not.toHaveText("…");
  // sensibilidad: de +10 % a −10 %
  await dlg.locator('[data-bft="sen"]').click();
  await expect(dlg.locator('[data-bfp="sen"] tbody tr')).toHaveCount(21);
  await expect(dlg.locator('[data-bfp="sen"] tr.bf-hoy')).toContainText("0,00%");
  // desarrollo: todos los pagos del AL30 (desde 2021 hasta 2030)
  await dlg.locator('[data-bft="des"]').click();
  await expect(dlg.locator('[data-bfp="des"]')).toContainText("2030-07-09");
  // simulador: 1.000 nominales
  await dlg.locator('[data-bft="sim"]').click();
  await expect(dlg.locator("#bfSimR")).toContainText("Invertís hoy");
  await dlg.locator("#bfUSD").fill("5000");
  await expect(dlg.locator("#bfVN")).not.toHaveValue("1000");
  // emisión
  await dlg.locator('[data-bft="emi"]').click();
  await expect(dlg.locator('[data-bfp="emi"]')).toContainText("República Argentina");
  expect(errores).toEqual([]);
});

test("las ON con cuotas sin fecha en la ficha (YM34D de YPF) tienen TIR, duration y fecha de pago", async ({ page }) => {
  await abrir(page, { ls: { "ag.sub": "on" } });
  await solapa(page, "arg");
  const q = page.locator("#agOnQ"); await q.fill("YM34D");
  const fila = page.locator("tr", { has: page.locator('[data-on="YM34D"]') });
  await expect(fila).toBeVisible();
  const celdas = await fila.locator("td").allTextContents();
  expect(celdas[2]).toMatch(/\d+,\d%/); // TIR
  expect(celdas.join(" ")).toMatch(/\*/); // marcada como estimada
  expect(celdas.filter((c) => c.trim() === "—").length).toBe(0);
});

test("Mi renta: el simulador explica para qué sirve, separa interés y capital, y pasa lo simulado a Tus bonos", async ({ page }) => {
  const errores = await abrir(page, { ls: { "ag.sub": "mia", "ag.renta2": JSON.stringify([["AL30D", "1000"]]) } });
  await solapa(page, "arg");
  const sim = page.locator("#ag-renta");
  await expect(sim).toContainText("Para qué sirve");
  await expect(sim).toContainText("Cobrás por mes en promedio");
  await expect(sim).toContainText("Solo intereses");
  await expect(sim).toContainText("Recuperás lo invertido");
  await page.click("#agRentaYa");
  await expect(page.locator("#agRentaYaMsg")).toContainText("AL30D");
  const b = await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.anon") || "[]"));
  expect(b.find((x) => x.t === "AL30D").vn).toBeGreaterThan(1000); // US$ 1.000 a menos de US$ 100 cada 100 VN
  await expect(page.locator("#ag-mis")).toContainText("ya tenés");
  expect(errores).toEqual([]);
});
