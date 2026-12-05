// Mejoras del gráfico técnico: indicadores nuevos, probador de estrategias con optimizador, repetición y descarga de datos.
const { test, expect } = require("@playwright/test");
test.use({ bypassCSP: true });
const fs = require("fs");
const { abrir, solapa } = require("./ayuda");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const SP = "/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/";

async function tecnico(page, ls = {}) {
  const errores = await abrir(page, { ls: { "graf.t": "NVDA", "graf.rango": "2A", ...ls } });
  await solapa(page, "graf");
  await page.click('#gSub [data-gs="tec"]');
  await page.waitForSelector(".gcapa", { timeout: 20_000 });
  return errores;
}
const verMas = async (page) => { if (await page.locator("#gOpc").isHidden()) await page.click("#gOpcB"); };

test("indicadores nuevos: RSI estocástico, Aroon, CMF, pivotes, fuerza relativa, divergencias y Hull", async ({ page }, info) => {
  const errores = await tecnico(page, {
    "graf.ind": JSON.stringify(["srsi", "aroon", "cmf", "piv", "rs", "div"]), "graf.def2": "1", "graf.def3": "1", "graf.def4": "1",
    "graf.mas": JSON.stringify([{ id: "h1", k: "hma", n: 30, c: "#22d3ee" }]),
  });
  await expect(page.locator("#gLeg")).toContainText("HMA 30");
  await expect(page.locator("#gLeg")).toContainText(/Pivotes .* P /);
  await expect(page.locator("#gLeg")).toContainText(/vs\. S&P 500 le (gana|pierde)/);
  await expect(page.locator("#gLeg")).toContainText(/divergencia|Sin divergencias/);
  const paneles = await page.evaluate(() => document.querySelectorAll("#tvChart table tr").length);
  expect(paneles).toBeGreaterThan(3);
  if (process.env.FOTO) await page.locator("#gchartBox").screenshot({ path: SP + "ind-" + info.project.name + ".png" });
  expect(errores).toEqual([]);
});

test("probador de estrategias: resultado contra comprar y mantener, cambio de estrategia y optimizador", async ({ page }, info) => {
  const errores = await tecnico(page);
  const pr = page.locator("#gProb");
  await expect(pr).toContainText("Probador de estrategias");
  await expect(pr.locator(".prb-k")).toContainText("Comprar y mantener");
  await expect(pr.locator(".prb-v")).not.toBeEmpty();
  await pr.locator("#prbE").selectOption("rsi");
  await expect(pr.locator("[data-pq='os']")).toHaveValue("30");
  await pr.locator("#prbOpt").click();
  await expect(pr.locator("#prbOptR")).toContainText(/Probé 25 combinaciones|Ninguna combinación/);
  const usar = pr.locator("[data-usar='0']");
  if (await usar.count()) { await usar.click(); await expect(pr.locator("#prbE")).toHaveValue("rsi"); }
  await pr.locator("#prbE").selectOption("cruce");
  await expect(pr.locator("#prbMt")).toBeVisible();
  if (process.env.FOTO) await pr.screenshot({ path: SP + "prob-" + info.project.name + ".png" });
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run("#gProb", { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  expect(r.violations.map((v) => v.id + ": " + v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
  expect(errores).toEqual([]);
});

test("modo repetición: avanza vela por vela y vuelve a hoy al salir", async ({ page }) => {
  const errores = await tecnico(page);
  await verMas(page);
  await page.click("#gRepB");
  const bar = page.locator("#gRepBar");
  await expect(bar).toBeVisible();
  const antes = await page.locator("#gRepI").textContent();
  expect(antes).toMatch(/faltan \d+ velas/);
  await page.click("#gRepAde");
  await expect(page.locator("#gRepI")).not.toHaveText(antes);
  await page.click("#gRepX");
  await expect(bar).toBeHidden();
  expect(errores).toEqual([]);
});

test("descargar los datos del gráfico en CSV", async ({ page }) => {
  const errores = await tecnico(page);
  await verMas(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#gCsv")]);
  expect(dl.suggestedFilename()).toBe("NVDA-diario.csv");
  const txt = fs.readFileSync(await dl.path(), "utf8");
  expect(txt.split("\n")[0]).toMatch(/^﻿fecha;apertura;máximo;mínimo;cierre;volumen/);
  expect(txt.split("\n").length).toBeGreaterThan(100);
  expect(errores).toEqual([]);
});
