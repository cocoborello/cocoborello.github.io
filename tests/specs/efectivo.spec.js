// Efectivo por cartera, ganancia por fila en la misma base que el saldo y valuación al 31/12 con el efectivo.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, solapa } = require("./ayuda");

test.beforeEach(() => { test.skip(test.info().project.name !== "compu", "lógica, no pantalla"); });
const num = (t) => +String(t).replace(/[^\d,\-−]/g, "").replace("−", "-").replace(",", ".");

test("cada cartera tiene su efectivo y \"Todas\" los suma", async ({ page }) => {
  await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  const r = await page.evaluate(() => {
    localStorage.setItem("cc.carts.prueba", JSON.stringify(["Cocos"]));
    window.__efectivoGuardar({ ARS: 100000, USD: 50 }, "Principal");
    window.__efectivoGuardar({ ARS: 20000, USD: 0 }, "Cocos");
    const todas = window.__efectivoLeer();
    localStorage.setItem("cc.cart.prueba", "Cocos"); const cocos = window.__efectivoLeer(), dest = window.__efectivoDestino();
    localStorage.setItem("cc.cart.prueba", ""); 
    return { todas, cocos, dest, princ: window.__efectivoLeer("Principal"), destTodas: window.__efectivoDestino() };
  });
  expect(r.todas).toEqual({ ARS: 120000, USD: 50 });
  expect(r.cocos).toEqual({ ARS: 20000, USD: 0 });
  expect(r.princ).toEqual({ ARS: 100000, USD: 50 });
  expect(r.dest).toBe("Cocos");
  expect(r.destTodas).toBe("Principal");
  // lo que llega de la cuenta (otro dispositivo) arma lo mismo, con el historial
  const n = await page.evaluate(() => {
    window.__setEfectivo([{ mon: "ARS", monto: 7, h: { "2026-12-01": 5, "2026-12-02": 7 } }, { mon: "USD", monto: 1, h: { "2026-12-02": 1 } }, { mon: "ARS", monto: 3, c: "Cocos" }]);
    return { todas: window.__efectivoLeer(), al1: window.__efectivoAl("2026-12-01") };
  });
  expect(n.todas).toEqual({ ARS: 10, USD: 1 });
  expect(n.al1).toEqual({ ARS: 5, USD: 0, hay: true });
});

test("las ganancias de las filas más lo ganado en ventas dan la ganancia del saldo", async ({ page }) => {
  await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="pos"]').catch(() => {});
  const r = await page.evaluate((src) => {
    const num = new Function("return " + src)();
    const sal = document.querySelector('#dMia [data-k="saldo"]');
    const spans = [...sal.querySelectorAll(".saldo-d > span")], g = num(spans[1].querySelector("b").textContent);
    const real = sal.querySelector(".sal-real") ? num(sal.querySelector(".sal-real").textContent.split(" de ")[0]) : 0;
    const filas = [...document.querySelectorAll("#mAb .prow:not(.ef):not(.bono) .pc-g")].map((x) => x.textContent.split("·")[0]).filter((t) => /\d/.test(t)).reduce((s, t) => s + num(t), 0);
    return { g, real, filas };
  }, num.toString());
  expect(Math.abs(r.filas + r.real - r.g)).toBeLessThan(0.05 * 6); // redondeo de cada fila al centavo
});

test("valuación al 31/12: suma el efectivo que tenías cargado a esa fecha", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-31T18:00:00Z"));
  await abrir(page, { ls: { "cc.ef.prueba": JSON.stringify({ carts: { Principal: { ARS: 999, USD: 0, h: { "2026-12-01": [175000, 100], "2027-01-05": [999, 0] } } } }) } });
  await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="ana"]').catch(() => {});
  const v = page.locator('#dMia [data-k="val31"]');
  await expect(v).toContainText("Efectivo en pesos", { timeout: 10_000 });
  await expect(v).toContainText("$ 175.000");
  await expect(v).toContainText("US$ 100");
});
