// Lo "de Bloomberg y TradingView pago", gratis: buscador de acciones por números, simulador, quién compra y quién vende, tasas de EE. UU.
const { test, expect } = require("@playwright/test");
test.use({ bypassCSP: true });
const fs = require("fs");
const { abrir, solapa } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const J = (b) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
const axe = async (page, sel) => {
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate((s) => window.axe.run(s, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }), sel);
  return r.violations.map((v) => v.id + ": " + v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "));
};

const COLS = ["t", "n", "s", "pa", "etf", "ce", "cap", "px", "per", "pf", "peg", "pvl", "eve", "mb", "mo", "mn", "roe", "cv", "cg", "dpn", "beta", "rec", "an", "div", "pot", "dmax", "m200", "ins", "r1m", "r6m", "r1a", "rytd"];
const fila = (o) => COLS.map((c) => (c in o ? o[c] : null));
const SCR = { actualizado: "2026-12-05", cols: COLS, filas: [
  fila({ t: "GLOB", n: "Globant S.A.", s: "Technology", ce: 1, cap: 2e9, pf: 7.5, mn: 0.04, roe: 0.05, cv: -0.01, div: 0, pot: 0.13, dmax: -0.36, m200: 0.13, r1a: -0.4, rec: 2.3, an: 21 }),
  fila({ t: "KO", n: "Coca-Cola Co", s: "Consumer Defensive", ce: 1, cap: 3e11, pf: 22, mn: 0.23, roe: 0.4, cv: 0.03, dpn: 150, div: 0.031, pot: 0.08, dmax: -0.05, m200: 0.02, r1a: 0.1, rec: 2.1, an: 20 }),
  fila({ t: "META", n: "Meta Platforms", s: "Communication Services", ce: 1, cap: 1.6e12, pf: 13, mn: 0.3, roe: 0.25, cv: 0.2, dpn: 30, div: 0.003, pot: 0.2, dmax: -0.12, m200: 0.05, r1a: 0.3, rec: 1.5, an: 60, ins: -5 }),
  fila({ t: "TINY", n: "Empresa sin CEDEAR", s: "Technology", ce: 0, cap: 3e8, pf: 9, mn: 0.15, roe: 0.3 }),
] };

test("buscador por números: listas armadas, filtros, CEDEAR y abre la ficha", async ({ page }) => {
  const errores = await abrir(page, { ls: { "graf.t": "SPY" } });
  await page.route("https://raw.githubusercontent.com/**/datos/screener.json", (r) => r.fulfill(J(SCR)));
  await solapa(page, "graf");
  await page.click("#gScr");
  const d = page.locator("dialog#scr");
  await expect(d).toBeVisible();
  await expect(d.locator("#scrCnt")).toHaveText("3 empresas"); // solo CEDEAR por defecto
  await d.locator("#scrCed").uncheck();
  await expect(d.locator("#scrCnt")).toHaveText("4 empresas");
  await d.locator("#scrCed").check();
  await d.locator('[data-lista="baratas"]').click(); // PER < 15, ROE > 15 %, margen > 10 %, > US$ 2 mil M
  await expect(d.locator("#scrCnt")).toHaveText("1 empresa");
  await expect(d.locator("#scrR")).toContainText("META");
  await d.locator('[data-lista="baratas"]').click(); // se saca
  await d.locator("#scrF > summary").click();
  await d.locator('select[data-f="div"]').selectOption("2"); // más de 3 %
  await expect(d.locator("#scrCnt")).toHaveText("1 empresa");
  await expect(d.locator("#scrR")).toContainText("KO");
  if (process.env.FOTO) await page.screenshot({ path: "/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/scr-" + test.info().project.name + ".png" });
  expect(await axe(page, "dialog#scr")).toEqual([]);
  await d.locator('#scrR [data-t="KO"]').click();
  await expect(d).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("graf.t"))).toBe("KO");
  await expect(page.locator('#gSub [data-gs="fund"]')).toHaveAttribute("aria-selected", "true");
  expect(errores).toEqual([]);
});

test("simulador: cuánto tendría hoy, contra el S&P 500, con las dos estrategias", async ({ page }) => {
  const errores = await abrir(page, { ls: { "graf.t": "NVDA" } });
  await solapa(page, "graf");
  await page.click('#gSub [data-gs="sim"]');
  const s = page.locator("#gSim");
  await expect(s).toBeVisible();
  await expect(s.locator("#simRes")).toContainText("Tendrías hoy", { timeout: 15_000 });
  await expect(s.locator("#simRes")).toContainText("S&P 500");
  await s.locator("#simEst").selectOption("tend");
  await expect(s.locator("#simRes")).toContainText(/entró o salió \d+/);
  await s.locator("#simIni").fill("0"); await s.locator("#simMes").fill("0"); await s.locator("#simMes").dispatchEvent("input");
  await expect(s.locator("#simRes")).toContainText("Poné un monto");
  await s.locator("#simMes").fill("200"); await s.locator("#simMes").dispatchEvent("input");
  await expect(s.locator("#simRes")).toContainText("Pusiste en total");
  if (process.env.FOTO) { await page.waitForTimeout(600); await s.screenshot({ path: "/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/sim-" + test.info().project.name + ".png" }); }
  expect(await axe(page, "#gSim")).toEqual([]);
  expect(errores).toEqual([]);
});

test("quién compra y quién vende: directivos y fondos en la ficha fundamental", async ({ page }) => {
  const errores = await abrir(page, { ls: { "graf.t": "NVDA" } });
  await page.route("**/data/fund/NVDA.json*", async (r) => {
    const f = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "data", "fund", "NVDA.json"), "utf8"));
    Object.assign(f, { insiders: 0.04, institucionales: 0.68,
      ins_res: { c: 1, v: 2, cv: 500000, vv: 120000 },
      ins_ops: [{ f: "2026-11-20", q: "Jen-Hsun Huang", c: "Chief Executive Officer", t: "v", n: 100000, v: 100000 }, { f: "2026-10-02", q: "Mark Stevens", c: "Director", t: "c", n: 3000, v: 500000 }],
      fondos: [{ n: "Vanguard Group Inc", p: 0.089, d: 0.012, f: "2026-09-30" }, { n: "Blackrock Inc.", p: 0.074, d: -0.004, f: "2026-09-30" }] });
    await r.fulfill(J(f));
  });
  await solapa(page, "graf");
  const q = page.locator("#gFund .qcv");
  await expect(q).toBeVisible({ timeout: 15_000 });
  await expect(q).toContainText("compraron más de lo que vendieron");
  await expect(q).toContainText("Director ejecutivo (CEO)");
  await expect(q).toContainText("Vanguard Group Inc");
  if (process.env.FOTO) await q.screenshot({ path: "/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/qcv-" + test.info().project.name + ".png" });
  expect(await axe(page, "#gFund .qcv")).toEqual([]);
  expect(errores).toEqual([]);
});

test("tasas de EE. UU. en el Inicio: curva, Fed y 10 años - 2 años", async ({ page }) => {
  const T = { actualizado: "2026-12-05", fecha: "2026-12-04", plazos: ["1M", "3M", "6M", "1A", "2A", "5A", "10A", "30A"], hoy: [3.9, 3.85, 3.7, 3.55, 3.4, 3.55, 3.95, 4.55],
    hace1a: [4.4, 4.35, 4.2, 4.05, 4.1, 4.15, 4.3, 4.6], f1a: "2025-12-04", fed: { min: 3.5, max: 3.75 }, spread: Array.from({ length: 40 }, (_, i) => [`2024-${String(1 + (i % 12)).padStart(2, "0")}-01`, -0.4 + i * 0.025]) };
  const errores = await abrir(page, { rutas: (p) => p.route("**/data/tasas.json*", (r) => r.fulfill(J(T))) });
  const c = page.locator("#ini .tas");
  await expect(c).toBeVisible({ timeout: 15_000 });
  await expect(c).toContainText("3,50 – 3,75 %");
  await expect(c).toContainText("Curva normal");
  await expect(c.locator("svg.tas-g circle")).toHaveCount(8);
  if (process.env.FOTO) await c.screenshot({ path: "/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/tas-" + test.info().project.name + ".png" });
  expect(await axe(page, "#ini .tas")).toEqual([]);
  expect(errores).toEqual([]);
});
