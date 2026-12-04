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

// "Como tu broker": hoy cada CEDEAR vale su cotización en pesos de BYMA ÷ MEP, aunque vaya atrasado o adelantado respecto
// de Wall Street (en la apertura de Nueva York pasa seguido: la app mostraba distinto que Balanz).
test("saldo como tu broker: el CEDEAR se valúa con su precio en pesos de BYMA, no con el de Wall Street", async ({ page }) => {
  const fs = require("fs"), path = require("path"), D = path.join(__dirname, "..", "..", "data");
  const US = JSON.parse(fs.readFileSync(path.join(D, "precios.json"), "utf8")).cierres.AAPL.slice(-1)[0];
  const CCLd = JSON.parse(fs.readFileSync(path.join(D, "ccl.json"), "utf8")).filter((x) => x.venta > 0).slice(-1)[0].venta;
  const R = 20, X = Math.round(((US * CCLd) / R) * 1.03); // el CEDEAR en pesos, 3 % arriba de lo que da Wall Street
  await abrir(page, { ls: { "cc.ratios.prueba": JSON.stringify({ AAPL: R }) }, rutas: async (p) => {
    await p.route(/data912\.com\/live\/usa_stocks/, (r) => r.fulfill({ json: [{ symbol: "AAPL", c: US, pct_change: 0 }] }));
    await p.route(/data912\.com\/live\/arg_cedears/, (r) => r.fulfill({ json: [{ symbol: "AAPL", c: X, pct_change: 0 }] }));
  } });
  await sesion(page);
  await page.waitForFunction(() => window.PREF.mep > 0 && window.PREF.ccl > 0 && window.__vivo && window.__vivo.ced, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const P = window.PREF; P.setMon3("mep"); P.set("val", "broker");
    window.__dolaresVivo = [{ casa: "bolsa", venta: P.mep }, { casa: "contadoconliqui", venta: P.ccl }];
    window.__mia.apply([{ t: "AAPL", f: "2026-06-01", px: 190, q: 2 }], true);
    window.__show("mia");
    return { mep: P.mep, ccl: P.ccl };
  });
  await page.waitForFunction(() => !document.querySelector('#dMia [data-k="saldo"]').hidden);
  const v = await page.locator('#dMia [data-k="saldo"] .saldo-v').textContent();
  const num = +v.replace(/[^\d,]/g, "").replace(",", ".");
  const broker = (2 * R * X) / r.mep, wall = (2 * US * r.ccl) / r.mep;
  expect(Math.abs(broker - wall) / wall).toBeGreaterThan(0.02); // los dos precios son distintos de verdad
  expect(num).toBeCloseTo(broker, 0);
});

// El MEP con el que el broker pasa la tenencia a dólares sale de los bonos (AL30 ÷ AL30D): DolarApi puede estar unos
// pesos arriba (con 1.659 contra 1.651 de Balanz, la app mostraba ~US$ 90 menos en una cartera de US$ 13.000).
test("saldo como tu broker: usa el dólar MEP de los bonos en vivo (AL30/AL30D, GD30/GD30D)", async ({ page }) => {
  const fs = require("fs"), path = require("path"), D = path.join(__dirname, "..", "..", "data");
  const US = JSON.parse(fs.readFileSync(path.join(D, "precios.json"), "utf8")).cierres.AAPL.slice(-1)[0];
  const CCLd = JSON.parse(fs.readFileSync(path.join(D, "ccl.json"), "utf8")).filter((x) => x.venta > 0).slice(-1)[0].venta;
  const MEPd = JSON.parse(fs.readFileSync(path.join(D, "mep.json"), "utf8")).filter((x) => x.venta > 0).slice(-1)[0].venta;
  const R = 20, X = Math.round((US * CCLd) / R), MB = Math.round(MEPd * 0.99); // los bonos dan un MEP 1 % más bajo
  await abrir(page, { ls: { "cc.ratios.prueba": JSON.stringify({ AAPL: R }) }, rutas: async (p) => {
    await p.route(/data912\.com\/live\/usa_stocks/, (r) => r.fulfill({ json: [{ symbol: "AAPL", c: US, pct_change: 0 }] }));
    await p.route(/data912\.com\/live\/arg_cedears/, (r) => r.fulfill({ json: [{ symbol: "AAPL", c: X, pct_change: 0 }] }));
    await p.route(/data912\.com\/live\/arg_bonds/, (r) => r.fulfill({ json: [{ symbol: "AL30", c: MB * 50 }, { symbol: "AL30D", c: 50 }, { symbol: "GD30", c: MB * 52 }, { symbol: "GD30D", c: 52 }] }));
  } });
  await sesion(page);
  await page.waitForFunction(() => window.__mepBonos > 0 && window.__vivo && window.__vivo.ced, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const P = window.PREF; P.setMon3("mep"); P.set("val", "broker");
    window.__dolaresVivo = [{ casa: "bolsa", venta: P.mep }, { casa: "contadoconliqui", venta: P.ccl }];
    window.__mia.apply([{ t: "AAPL", f: "2026-06-01", px: 190, q: 2 }], true);
    window.__show("mia");
    return { mepB: window.__mepBonos };
  });
  expect(r.mepB).toBeCloseTo(MB, 3);
  await page.waitForFunction(() => !document.querySelector('#dMia [data-k="saldo"]').hidden);
  const v = await page.locator('#dMia [data-k="saldo"] .saldo-v').textContent();
  expect(+v.replace(/[^\d,]/g, "").replace(",", ".")).toBeCloseTo((2 * R * X) / MB, 0);
});
