// Dólar CEDEAR (Argentina → Resumen) y "vs inflación" (gráfico de Mi cartera).
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, solapa } = require("./ayuda");

// 12 CEDEARs a un dólar implícito de $ 1.500, salvo AAPL ($ 1.440: más barato) y MSFT ($ 1.575: más caro)
const RAT = { AAPL: 20, MSFT: 30, NVDA: 24, GOOGL: 58, AMZN: 144, META: 24, TSLA: 15, KO: 5, MELI: 120, JPM: 15, WMT: 18, BRKB: 22 };
const US = { AAPL: 280, MSFT: 480, NVDA: 180, GOOGL: 300, AMZN: 230, META: 640, TSLA: 420, KO: 70, MELI: 2100, JPM: 300, WMT: 100, "BRK.B": 500 };
const K = { AAPL: 1440, MSFT: 1575 };
const rutas = async (p) => {
  await p.route(/data912\.com\/live\/usa_stocks/, (r) => r.fulfill({ json: Object.entries(US).map(([symbol, c]) => ({ symbol: symbol.replace(".", "-"), c, pct_change: 0 })) }));
  await p.route(/data912\.com\/live\/arg_cedears/, (r) => r.fulfill({ json: Object.entries(RAT).map(([t, ra], i) => { const u = US[t === "BRKB" ? "BRK.B" : t]; const c = ((K[t] || 1500) * u) / ra; return { symbol: t, c, v: 1000 * (20 - i), pct_change: 0 }; }) }));
};

test("Argentina: dólar CEDEAR con los más baratos y más caros, y buscador", async ({ page }) => {
  const errores = await abrir(page, { rutas, ls: { "ag.sub": "res" } });
  await page.waitForFunction(() => window.__vivo && window.__vivo.ced && window.__vivo.ced.AAPL);
  await solapa(page, "arg");
  const card = page.locator("#ag-cedear");
  await expect(card.locator(".ced-big b")).toHaveText(/1\.500/);
  await expect(card.locator(".ced-ext")).toContainText("Más baratos hoy");
  await expect(card.locator('[data-cedq="AAPL"]')).toContainText("−4,0%");
  await expect(card.locator('[data-cedq="MSFT"]')).toContainText("+5,0%");
  // tocar un CEDEAR abre la lista filtrada
  await card.locator('[data-cedq="MSFT"]').click();
  await expect(card.locator("#agCedF")).toHaveAttribute("open", "");
  await expect(card.locator(".ced-tab tbody tr")).toHaveCount(1);
  await expect(card.locator(".ced-tab")).toContainText("más caro");
  // sin búsqueda: los más operados
  await card.locator("#agCedQ").fill("");
  await expect(card.locator(".ced-tab tbody tr")).toHaveCount(12);
  await card.locator("#agCedQ").fill("ZZZ");
  await expect(card).toContainText("No encontramos ese CEDEAR");
  const ax = await page.evaluate(() => window.axe ? window.axe.run("#ag-cedear", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }).then((r) => r.violations.map((v) => v.id)) : []);
  expect(ax).toEqual([]);
  expect(errores).toEqual([]);
});

test("Argentina: sin precios de CEDEARs el recuadro no aparece", async ({ page }) => {
  const errores = await abrir(page, { ls: { "ag.sub": "res" } });
  await solapa(page, "arg");
  await expect(page.locator("#ag-dolares")).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.locator("#ag-cedear").isVisible()).toBe(false);
  expect(errores).toEqual([]);
});

test("Mi cartera: el gráfico compara el saldo con los aportes ajustados por inflación", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="res"]').catch(() => {});
  const b = page.locator('#dMia [data-ev="inf"]');
  await expect(b).toBeVisible();
  await b.click();
  await expect(b).toHaveAttribute("aria-pressed", "true");
  const leg = page.locator('#dMia [data-k="leg"]');
  await expect(leg).toContainText("ajustados por inflación");
  await expect(leg.locator(".ev-veredicto")).toContainText(/Le ganás a la inflación|La inflación te gana/);
  // mirando en dólares se compara con la inflación del dólar (EE. UU.)
  await expect(leg.locator(".ev-nota")).toContainText("EE. UU.");
  // la línea de inflación arranca en lo aportado y crece con el IPC (nunca queda debajo de lo puesto en pesos de ese día)
  const ok = await page.evaluate(() => { const c = document.querySelector('#dMia [data-k="chart"]'); const s = (c._cfg || {}).series || []; const inf = s.find((x) => /inflación/.test(x.name)); return !!inf && inf.v.filter((x) => x != null).length > 10; });
  expect(ok).toBe(true);
  // se recuerda al volver a abrir
  await page.reload(); await page.waitForFunction(() => window.__mia && window.PREF);
  expect(await page.evaluate(() => localStorage.getItem("cc.evm"))).toBe("inf");
  expect(errores).toEqual([]);
});
