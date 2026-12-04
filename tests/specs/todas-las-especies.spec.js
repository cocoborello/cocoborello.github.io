// Cualquier CEDEAR o acción que cotice en BYMA tiene que entrar al importar: nunca "no encontré su precio".
// Casos: AAP (sin historial en ningún lado: entra con su precio de hoy y el ratio de data/ratios.json), ABEV (programa
// "al revés": 1 CEDEAR = 3 acciones, ratio 1/3) y PETR3 (de Brasil: no cotiza en EE. UU., va por CEDEAR).
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar } = require("./ayuda");

const json = (o, status = 200) => (r) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
const dias = (n) => { const out = []; const d = new Date("2026-12-03T12:00:00Z"); while (out.length < n) { if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return out; };

test("CEDEARs sin historial, al revés y de Brasil entran con su precio", async ({ page }) => {
  await abrir(page, { rutas: async (p) => {
    await p.route("https://data912.com/historical/cedears/ABEV", json(dias(30).map((date) => ({ date, o: 14650, h: 14650, l: 14650, c: 14650, v: 1000 }))));
    await p.route("https://data912.com/historical/**", (r) => (r.request().url().endsWith("/ABEV") ? r.fallback() : json({ Error: "no tengo ese ticker" }, 404)(r)));
    await p.route("https://data912.com/live/arg_cedears", json([{ symbol: "AAP", c: 5450 }, { symbol: "ABEV", c: 14650 }, { symbol: "PETR3", c: 9800 }]));
    await p.route("https://data912.com/live/arg_stocks", json([]));
    await p.route("https://data912.com/live/usa_stocks", json([{ symbol: "ABEV", c: 2.795 }]));
    await p.route(/raw\.githubusercontent\.com\/.*universo\.json/, json({ t: [], p: [] }));
    await p.route("**/data/ratios.json", json({ actualizado: "2026-12-04", r: { AAP: 14, ABEV: 1 / 3 } }));
  } });
  await sesion(page);
  await page.evaluate(() => { window.__dolaresVivo = [{ casa: "contadoconliqui", venta: 1747 }, { casa: "bolsa", venta: 1659 }]; });
  await importar(page, "brokers/byma-raros.csv");
  const L = await page.evaluate(() => window.__mia.list());
  const de = (t) => L.filter((e) => e.t === t);
  // AAP: 10 CEDEARs con ratio 14 → 10/14 acciones; PETR3: 5 CEDEARs; ABEV: 3 CEDEARs al revés → 9 acciones
  expect(de("AAP").reduce((s, e) => s + e.q, 0)).toBeCloseTo(10 / 14, 4);
  expect(de("PETR3").reduce((s, e) => s + e.q, 0)).toBeCloseTo(5, 4);
  expect(de("ABEV").reduce((s, e) => s + e.q, 0)).toBeCloseTo(9, 3);
  // y el costo en dólares cuadra con lo pagado en pesos ÷ CCL
  const costo = L.reduce((s, e) => s + e.q * e.px, 0);
  expect(costo).toBeGreaterThan((147450 / 1747) * 0.9);
  expect(costo).toBeLessThan((147450 / 1747) * 1.1);
});

// Cuenta internacional del mismo broker (Balanz, Cocos…): acciones y ETF comprados directo en EE. UU. Tienen que entrar
// aunque no estén en la base de la app (historial a pedido de data912) y con su costo en dólares de afuera, no MEP
// (si no, el costo quedaba ~5 % más bajo: una ganancia inventada).
test("cuenta internacional: ETF de EE. UU. fuera de la base entran, en dólares de afuera", async ({ page }) => {
  const hist = (p) => ({ ticker: "X", dates: dias(30), prices: dias(30).map(() => p) });
  await abrir(page, { rutas: async (p) => {
    await p.route("https://data912.com/historical/usa_stocks/VT", json(hist(152.25)));
    await p.route("https://data912.com/historical/usa_stocks/JEPI", json(hist(56.79)));
    await p.route("https://data912.com/historical/**", (r) => (/usa_stocks\/(VT|JEPI)$/.test(r.request().url()) ? r.fallback() : json({ detail: "Ticker no encontrado" }, 404)(r)));
    await p.route("https://data912.com/live/**", json([]));
    await p.route(/raw\.githubusercontent\.com\/.*universo\.json/, json({ t: [], p: [] }));
  } });
  await sesion(page);
  await importar(page, "brokers/cuenta-internacional.csv");
  const L = await page.evaluate(() => window.__mia.list());
  const vt = L.filter((e) => e.t === "VT"), jp = L.filter((e) => e.t === "JEPI");
  expect(vt.reduce((s, e) => s + e.q, 0)).toBeCloseTo(10, 4);
  expect(vt[0].px).toBeCloseTo(152.25, 2); // lo que pagó, sin pasar por el MEP
  expect(jp.reduce((s, e) => s + e.q, 0)).toBeCloseTo(4, 4);
  expect(jp[0].px).toBeCloseTo(56.79, 2);
});
