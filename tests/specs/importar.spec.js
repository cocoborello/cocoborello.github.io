// Importar movimientos del broker: que tome todo, que no duplique y que importar en partes dé lo mismo.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, resumen } = require("./ayuda");

test.describe("Importar movimientos", () => {
  test("toma todos los activos, compras y ventas", async ({ page }) => {
    const errores = await abrir(page); await sesion(page);
    await importar(page, "movimientos-ejemplo.csv");
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["AAPL", "KO", "MSFT", "NVDA"]);
    expect(r.AAPL.abierta).toBeGreaterThan(0);
    expect(r.AAPL.vendida).toBeGreaterThan(0);
    expect(r.AAPL.abierta).toBeCloseTo(r.AAPL.vendida, 4); // compró 40 CEDEAR y vendió 20
    for (const t of ["KO", "MSFT", "NVDA"]) expect(r[t].abierta).toBeGreaterThan(0);
    // se guardó en la "nube" (sesión simulada)
    expect(await page.evaluate(() => Object.keys(window.__nube).length)).toBe(await page.evaluate(() => window.__mia.list().length));
    expect(errores).toEqual([]);
  });

  test("lee el Excel (.xlsx) igual que el CSV", async ({ page }) => {
    await abrir(page); await sesion(page);
    await importar(page, "movimientos-ejemplo.csv");
    const csv = await resumen(page);
    await abrir(page); await sesion(page);
    await importar(page, "movimientos-ejemplo.xlsx");
    expect(await resumen(page)).toEqual(csv);
    expect(await page.evaluate(() => window.XLSX && window.XLSX.version)).toBe("0.20.3"); // la versión corregida de vendor/
  });

  test("importar el mismo archivo dos veces no duplica", async ({ page }) => {
    await abrir(page); await sesion(page);
    await importar(page, "movimientos-ejemplo.csv");
    const a = await resumen(page), n = await page.evaluate(() => window.__mia.list().length);
    await importar(page, "movimientos-ejemplo.csv");
    expect(await resumen(page)).toEqual(a);
    expect(await page.evaluate(() => window.__mia.list().length)).toBe(n);
  });

  test("importar en dos partes da lo mismo que todo junto", async ({ page }) => {
    await abrir(page); await sesion(page);
    await importar(page, "movimientos-ejemplo.csv");
    const todo = await resumen(page);
    await abrir(page); await sesion(page);
    await importar(page, "parte-1.csv");
    await importar(page, "parte-2.csv");
    expect(await resumen(page)).toEqual(todo);
  });

  test("Reemplazar deja solo lo del archivo y conserva nada viejo", async ({ page }) => {
    await abrir(page); await sesion(page);
    await page.evaluate(() => window.__mia.apply([{ id: "manual1", t: "TSLA", f: "2026-03-02", px: 200, q: 1 }], false));
    await importar(page, "parte-2.csv", "reemplazar");
    expect(Object.keys(await resumen(page)).sort()).toEqual(["KO", "MSFT"]);
  });

  test("Agregar conserva una compra cargada a mano", async ({ page }) => {
    await abrir(page); await sesion(page);
    await page.evaluate(() => window.__mia.apply([{ id: "manual1", t: "TSLA", f: "2026-03-02", px: 200, q: 1 }], false));
    await importar(page, "parte-2.csv");
    const r = await resumen(page);
    expect(r.TSLA.abierta).toBe(1);
    expect(r.KO.abierta).toBeGreaterThan(0);
  });
});
